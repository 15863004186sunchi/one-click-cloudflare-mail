import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

import {
  buildForwardPayload,
  getMailDomain,
  getSenderAddress,
  getSenderDomain,
} from "../src/config.js";

test("uses the root mail domain by default for forwarded emails", () => {
  const env = { MAIL_DOMAIN: "happycode.ccwu.cc" };

  assert.equal(getMailDomain(env), "happycode.ccwu.cc");
  assert.equal(getSenderDomain(env), "happycode.ccwu.cc");
  assert.equal(getSenderAddress(env), "mailbox@happycode.ccwu.cc");
});

test("supports overriding sender domain explicitly", () => {
  const env = {
    MAIL_DOMAIN: "happycode.ccwu.cc",
    SEND_DOMAIN: "tx.happycode.ccwu.cc",
  };

  assert.equal(getSenderDomain(env), "tx.happycode.ccwu.cc");
  assert.equal(getSenderAddress(env), "mailbox@tx.happycode.ccwu.cc");
});

test("formats resend payload with expected forwarding metadata", () => {
  const payload = buildForwardPayload(
    { MAIL_DOMAIN: "happycode.ccwu.cc" },
    {
      from: "noreply@example.org",
      to: "alpha@happycode.ccwu.cc",
      subject: "Verification code",
      body: "123456",
      target: "owner@gmail.com",
    },
  );

  assert.deepEqual(payload, {
    from: "mailbox@happycode.ccwu.cc",
    to: ["owner@gmail.com"],
    subject: "[Forwarded] Verification code",
    text: "Original recipient: alpha@happycode.ccwu.cc\nOriginal sender: noreply@example.org\n\n123456",
  });
});

test("README documents the root domain default for Resend sending", () => {
  const readmePath = path.join(process.cwd(), "README.md");
  const readme = fs.readFileSync(readmePath, "utf8");
  const resendDomainLine = "Resend \u53d1\u4fe1\u57df\u540d\uff1a`<\u4f60\u7684\u57df\u540d>`";
  const legacyResendDomainLine = "Resend \u53d1\u4fe1\u57df\u540d\uff1a`send.<\u4f60\u7684\u57df\u540d>`";

  assert.match(readme, /Cloudflare Email Routing/);
  assert.match(readme, new RegExp(resendDomainLine));
  assert.doesNotMatch(readme, new RegExp(legacyResendDomainLine.replace(".", "\\.")));
});

test("worker and ui modules keep readable source text", () => {
  const workerPath = path.join(process.cwd(), "src", "worker.js");
  const worker = fs.readFileSync(workerPath, "utf8");
  const uiPath = path.join(process.cwd(), "src", "ui.js");
  const ui = fs.readFileSync(uiPath, "utf8");

  assert.match(worker, /Cloudflare Worker temp mail service/);
  assert.match(worker, /extractReadableEmailBody/);
  assert.match(worker, /cf-access-authenticated-user-email/);
  assert.match(worker, /renderAppHtml\(\{ userEmail \}\)/);
  assert.match(ui, /pageTitle: "\u4e34\u65f6\u90ae\u7bb1"/);
  assert.match(ui, /batchTab: "\u6279\u6b21\u7ba1\u7406"/);
  assert.match(ui, /logout: "\u9000\u51fa\u767b\u5f55"/);
  assert.match(ui, /signedInAs:/);
});

test("deploy script defaults to the root domain for Resend sending", () => {
  const scriptPath = path.join(process.cwd(), "deploy.ps1");
  const script = fs.readFileSync(scriptPath, "utf8");

  assert.match(script, /\[string\]\$SendSubdomain = ""/);
  assert.match(script, /\$sendDomain = \$script:Domain/);
});

test("deploy script normalizes Resend record names for sub-zone domains", () => {
  const command = [
    ". ./deploy.ps1 -Domain 'happycode.ccwu.cc' -SkipMain;",
    "$result = @();",
    "$result += Get-DnsRecordFqdn -RecordName 'send.happycode';",
    "$result += Get-DnsRecordFqdn -RecordName 'resend._domainkey.happycode';",
    "$result += Get-DnsRecordFqdn -RecordName '@';",
    "$result -join \"`n\"",
  ].join(" ");

  const output = execFileSync(
    "powershell",
    ["-NoProfile", "-Command", command],
    {
      cwd: process.cwd(),
      encoding: "utf8",
    },
  ).trim();

  assert.equal(
    output,
    [
      "send.happycode.ccwu.cc",
      "resend._domainkey.happycode.ccwu.cc",
      "happycode.ccwu.cc",
    ].join("\n"),
  );
});

test("deploy script does not use PowerShell reserved $host variable", () => {
  const scriptPath = path.join(process.cwd(), "deploy.ps1");
  const script = fs.readFileSync(scriptPath, "utf8");

  assert.doesNotMatch(script, /function Ensure-PlaceholderDnsRecord\(\$host\)/);
  assert.doesNotMatch(script, /Ensure-PlaceholderDnsRecord -host /);
});

test("deploy script wraps Cloudflare list responses before checking Count", () => {
  const scriptPath = path.join(process.cwd(), "deploy.ps1");
  const script = fs.readFileSync(scriptPath, "utf8");

  assert.match(script, /\$existing = @\(Invoke-CloudflareApi -Method GET -Path \$query\)/);
  assert.match(
    script,
    /\$existing = @\(Invoke-CloudflareApi -Method GET -Path "\/zones\/\$script:CloudflareZoneId\/dns_records\?type=\$\(\$record.type\)&name=\$fqdn"\)/,
  );
});

test("deploy script can automate Cloudflare Access setup", () => {
  const scriptPath = path.join(process.cwd(), "deploy.ps1");
  const script = fs.readFileSync(scriptPath, "utf8");

  assert.match(script, /\[switch\]\$EnableAccess/);
  assert.match(script, /\[string\[\]\]\$AccessAllowedEmails = @\(\)/);
  assert.match(script, /\[switch\]\$AccessUseOtp/);
  assert.match(script, /\/accounts\/\$script:CloudflareAccountId\/access\$Path/);
  assert.match(script, /Ensure-AccessOrganization/);
  assert.match(script, /\/accounts\/\$script:CloudflareAccountId\/access\/organizations/);
  assert.match(script, /Invoke-AccessApi -Method GET -Path "\/apps"/);
  assert.match(script, /Invoke-AccessApi -Method GET -Path "\/identity_providers"/);
});

test("deploy script writes wrangler config without workers.dev side doors", () => {
  const scriptPath = path.join(process.cwd(), "deploy.ps1");
  const script = fs.readFileSync(scriptPath, "utf8");

  assert.match(script, /workers_dev = false/);
  assert.match(script, /preview_urls = false/);
});

test("deploy script derives a stable default Access auth domain", () => {
  const command = [
    ". ./deploy.ps1 -Domain 'example.com' -SkipMain;",
    "Get-DefaultAccessAuthDomain -domain 'example.com' -accountId '1234567890abcdef1234567890abcdef'",
  ].join(" ");

  const output = execFileSync(
    "powershell",
    ["-NoProfile", "-Command", command],
    {
      cwd: process.cwd(),
      encoding: "utf8",
    },
  ).trim();

  assert.equal(output, "tempmail-example-com-12345678.cloudflareaccess.com");
});

test("repository includes a reusable tempmail deployment skill", () => {
  const skillPath = path.join(
    process.cwd(),
    "skills",
    "cloudflare-tempmail-deploy",
    "SKILL.md",
  );
  const skill = fs.readFileSync(skillPath, "utf8");

  assert.match(skill, /^---[\s\S]*name: cloudflare-tempmail-deploy/m);
  assert.match(skill, /Use when .*Cloudflare.*Resend.*Email Routing/i);
  assert.match(skill, /deploy\.ps1/);
  assert.match(skill, /CLOUDFLARE_API_TOKEN/);
  assert.match(skill, /ACCESS_ALLOW_EMAILS/);
});

test("deployment runbook documents prerequisites sources and commands", () => {
  const docPath = path.join(process.cwd(), "docs", "cloudflare-tempmail-deploy.md");
  const doc = fs.readFileSync(docPath, "utf8");

  assert.match(doc, /前置准备/);
  assert.match(doc, /Cloudflare API Token/);
  assert.match(doc, /Resend API Key/);
  assert.match(doc, /Account ID/);
  assert.match(doc, /Zone ID/);
  assert.match(doc, /\\deploy\.ps1 -Domain/);
  assert.match(doc, /-EnableAccess/);
  assert.match(doc, /注意事项/);
});
