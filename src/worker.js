import { buildForwardPayload } from "./config.js";
import { extractReadableEmailBody } from "./email.js";
import { renderAppHtml } from "./ui.js";

/**
 * Cloudflare Worker temp mail service.
 *
 * KV layout:
 *   inbox:{address}      -> JSON array for inbox items with TTL cleanup
 *   route:{address}      -> { batchId, target } for forwarding routes
 *   batch:info:{batchId} -> { id, target, created, size, addresses[] }
 *
 * API:
 *   GET    /                         Frontend page
 *   POST   /api/generate             Generate a random mailbox
 *   GET    /api/inbox/{address}      Read inbox
 *   DELETE /api/inbox/{address}      Clear inbox
 *   POST   /api/batch/create         Create a batch
 *   GET    /api/batch/{batchId}      Read batch details
 *   PUT    /api/batch/{batchId}/target Update forwarding target
 *   DELETE /api/batch/{batchId}      Delete a batch
 */

// Name lists used to generate more natural-looking mailbox prefixes.
const FIRST_NAMES = [
  "james", "john", "robert", "michael", "william", "david", "richard", "joseph", "thomas", "charles",
  "mary", "patricia", "jennifer", "linda", "barbara", "elizabeth", "susan", "jessica", "sarah", "karen",
  "christopher", "daniel", "matthew", "anthony", "mark", "donald", "paul", "steven", "andrew", "kenneth",
  "joshua", "kevin", "brian", "george", "timothy", "ronald", "edward", "jason", "jeffrey", "ryan",
  "jacob", "gary", "nicholas", "eric", "jonathan", "amanda", "melissa", "deborah", "stephanie", "sharon",
];

const LAST_NAMES = [
  "smith", "johnson", "williams", "brown", "jones", "garcia", "miller", "davis", "rodriguez", "martinez",
  "anderson", "taylor", "thomas", "jackson", "white", "harris", "martin", "thompson", "robinson", "clark",
  "lewis", "lee", "walker", "hall", "allen", "young", "hernandez", "king", "wright", "scott",
  "adams", "baker", "gonzalez", "nelson", "carter", "mitchell", "perez", "roberts", "turner", "phillips",
  "campbell", "parker", "evans", "edwards", "collins", "stewart", "morris", "sanchez", "rogers", "reed",
];

// Cloudflare Email Routing -> Worker
export default {
  async email(message, env) {
    const to = message.to;
    const from = message.from;
    const subject = message.headers.get("subject") || "(no subject)";
    const date = new Date().toISOString();

    // Parse the email body into readable text before storing or forwarding it.
    let body = "";
    try {
      body = await extractReadableEmailBody(await new Response(message.raw).arrayBuffer());
    } catch (_) {
      body = "(failed to read email body)";
    }

    // Forward when a dedicated route exists for this address.
    const route = await env.MAIL_KV.get(`route:${to}`, { type: "json" });
    if (route?.target) {
      await forwardViaResend(env, { from, to, subject, body, target: route.target });
      console.log(`[forward] ${to} -> ${route.target}`);
    }

    // Always store a local inbox copy for the web UI.
    const ttl = parseInt(env.MAIL_TTL || "3600", 10);
    const key = `inbox:${to}`;
    const existing = (await env.MAIL_KV.get(key, { type: "json" })) || [];
    existing.unshift({ id: crypto.randomUUID(), from, subject, date, body });
    await env.MAIL_KV.put(key, JSON.stringify(existing.slice(0, 20)), { expirationTtl: ttl });
  },

  // HTTP page and JSON APIs.
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (method === "OPTIONS") return new Response(null, { headers: cors });
    if (path.startsWith("/api/")) return handleApi(path, method, request, env, cors);

    const userEmail = getAccessUserEmail(request);
    return new Response(renderAppHtml({ userEmail }), {
      headers: { "Content-Type": "text/html;charset=UTF-8" },
    });
  },
};

function getAccessUserEmail(request) {
  return (
    request.headers.get("cf-access-authenticated-user-email") ||
    request.headers.get("Cf-Access-Authenticated-User-Email") ||
    ""
  ).trim();
}

// Send a second-hop email through Resend.
async function forwardViaResend(env, { from, to, subject, body, target }) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("[resend] RESEND_API_KEY not configured");
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(buildForwardPayload(env, { from, to, subject, body, target })),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[resend] ${response.status} ${detail || "failed to forward email"}`);
  }
}

// API router.
async function handleApi(path, method, request, env, cors) {
  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json", ...cors },
    });

  if (path === "/api/generate" && method === "POST") {
    return json({ address: `${randomName()}@${env.MAIL_DOMAIN || "example.com"}` });
  }

  const inboxMatch = path.match(/^\/api\/inbox\/(.+)$/);
  if (inboxMatch) {
    const addr = decodeURIComponent(inboxMatch[1]);
    if (method === "GET") {
      const mails = (await env.MAIL_KV.get(`inbox:${addr}`, { type: "json" })) || [];
      return json({ address: addr, mails });
    }
    if (method === "DELETE") {
      await env.MAIL_KV.delete(`inbox:${addr}`);
      return json({ ok: true });
    }
  }

  // Batch creation for bulk generated forwarding addresses.
  if (path === "/api/batch/create" && method === "POST") {
    const body = await request.json().catch(() => ({}));
    const target = (body.target || "").trim();
    const size = Math.min(parseInt(body.size || "200", 10), 500);
    if (!target) return json({ error: "missing target parameter" }, 400);

    const domain = env.MAIL_DOMAIN || "example.com";
    const batchId = genBatchId();
    const addresses = generateAddresses(size, domain);

    await Promise.all(addresses.map((addr) =>
      env.MAIL_KV.put(`route:${addr}`, JSON.stringify({ batchId, target }))
    ));

    const info = { id: batchId, target, created: new Date().toISOString(), size, addresses };
    await env.MAIL_KV.put(`batch:info:${batchId}`, JSON.stringify(info));

    return json({ ok: true, batch: info });
  }

  const batchGet = path.match(/^\/api\/batch\/([^/]+)$/);
  if (batchGet) {
    const batchId = batchGet[1];
    if (method === "GET") {
      const info = await env.MAIL_KV.get(`batch:info:${batchId}`, { type: "json" });
      if (!info) return json({ error: "batch not found" }, 404);
      return json(info);
    }
    if (method === "DELETE") {
      const info = await env.MAIL_KV.get(`batch:info:${batchId}`, { type: "json" });
      if (info) {
        await Promise.all(info.addresses.map((addr) => env.MAIL_KV.delete(`route:${addr}`)));
        await env.MAIL_KV.delete(`batch:info:${batchId}`);
      }
      return json({ ok: true });
    }
  }

  const batchTarget = path.match(/^\/api\/batch\/([^/]+)\/target$/);
  if (batchTarget && method === "PUT") {
    const batchId = batchTarget[1];
    const body = await request.json().catch(() => ({}));
    const newTarget = (body.target || "").trim();
    if (!newTarget) return json({ error: "missing target parameter" }, 400);

    const info = await env.MAIL_KV.get(`batch:info:${batchId}`, { type: "json" });
    if (!info) return json({ error: "batch not found" }, 404);

    info.target = newTarget;
    await Promise.all(info.addresses.map((addr) =>
      env.MAIL_KV.put(`route:${addr}`, JSON.stringify({ batchId, target: newTarget }))
    ));
    await env.MAIL_KV.put(`batch:info:${batchId}`, JSON.stringify(info));
    return json({ ok: true, target: newTarget });
  }

  return new Response("Not Found", { status: 404, headers: cors });
}

// Generate a short batch id.
function genBatchId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((byte) => byte.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 6)
    .toUpperCase();
}

// Generate N realistic-looking email addresses.
function generateAddresses(size, domain) {
  const used = new Set();
  const result = [];
  const combos = [];

  for (const first of FIRST_NAMES) {
    for (const last of LAST_NAMES) {
      combos.push([first, last]);
    }
  }

  shuffle(combos);

  for (const [first, last] of combos) {
    if (result.length >= size) break;

    const patterns = [
      `${first}.${last}`,
      `${first}${last}`,
      `${first[0]}.${last}`,
      `${first}.${last[0]}${Math.floor(Math.random() * 90 + 10)}`,
    ];

    for (const pattern of patterns) {
      const addr = `${pattern}@${domain}`;
      if (!used.has(pattern)) {
        used.add(pattern);
        result.push(addr);
        break;
      }
    }
  }

  // Append numeric suffixes when we need more unique addresses.
  let idx = 1;
  while (result.length < size) {
    const [first, last] = combos[idx % combos.length];
    const pattern = `${first}.${last}${idx}`;
    if (!used.has(pattern)) {
      used.add(pattern);
      result.push(`${pattern}@${domain}`);
    }
    idx++;
  }

  return result;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function randomName() {
  const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
  const last = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  const num = Math.floor(Math.random() * 90 + 10);
  return Math.random() > 0.5 ? `${first}.${last}` : `${first}${last}${num}`;
}
