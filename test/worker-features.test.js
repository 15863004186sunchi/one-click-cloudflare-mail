import test from "node:test";
import assert from "node:assert/strict";

import {
  extractReadableEmailBody,
} from "../src/email.js";
import {
  getLocaleMessages,
  normalizeLocale,
  renderAppHtml,
} from "../src/ui.js";

const multipartEmail = [
  "From: sunchi@geeksun.onmicrosoft.com",
  "To: melissa.mitchell@291235.xyz",
  "Subject: ttt",
  "MIME-Version: 1.0",
  'Content-Type: multipart/alternative; boundary="_000_KUZPR02MB906563099E122740128CC75F802D2KUZPR02MB9065apcp_"',
  "",
  "--_000_KUZPR02MB906563099E122740128CC75F802D2KUZPR02MB9065apcp_",
  'Content-Type: text/plain; charset="iso-8859-1"',
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "ttt",
  "",
  "--_000_KUZPR02MB906563099E122740128CC75F802D2KUZPR02MB9065apcp_",
  'Content-Type: text/html; charset="iso-8859-1"',
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "<html>",
  "<body>",
  '<div style=3D"font-family: Aptos, sans-serif;">',
  "ttt</div>",
  "</body>",
  "</html>",
  "",
  "--_000_KUZPR02MB906563099E122740128CC75F802D2KUZPR02MB9065apcp_--",
  "",
].join("\r\n");

test("extracts a clean text body from multipart forwarded emails", async () => {
  const raw = new TextEncoder().encode(multipartEmail).buffer;

  const body = await extractReadableEmailBody(raw);

  assert.equal(body, "ttt");
});

test("falls back to html text when no plain text part exists", async () => {
  const htmlOnlyEmail = [
    "From: test@example.com",
    "To: user@example.com",
    "Subject: Hello",
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="utf-8"',
    "Content-Transfer-Encoding: quoted-printable",
    "",
    "<html><body><p>Hello <strong>world</strong></p></body></html>",
  ].join("\r\n");

  const body = await extractReadableEmailBody(new TextEncoder().encode(htmlOnlyEmail).buffer);

  assert.equal(body, "Hello world");
});

test("normalizes locale values to the supported language set", () => {
  assert.equal(normalizeLocale("zh-CN"), "zh");
  assert.equal(normalizeLocale("zh"), "zh");
  assert.equal(normalizeLocale("en-US"), "en");
  assert.equal(normalizeLocale("fr-FR"), "en");
});

test("returns translated labels for both supported locales", () => {
  assert.equal(getLocaleMessages("zh").pageTitle, "临时邮箱");
  assert.equal(getLocaleMessages("en").pageTitle, "Temp Mail");
  assert.equal(getLocaleMessages("zh").logout, "退出登录");
  assert.equal(getLocaleMessages("en").logout, "Log out");
});

test("renders the app shell with the access session summary and logout entrypoint", () => {
  const html = renderAppHtml({ userEmail: "geeksunchi@gmail.com" });

  assert.match(html, /id="langToggle"/);
  assert.match(html, /data-lang="zh"/);
  assert.match(html, /data-lang="en"/);
  assert.match(html, /const I18N = /);
  assert.match(html, /geeksunchi@gmail\.com/);
  assert.match(html, /\/cdn-cgi\/access\/logout/);
  assert.match(html, /data-i18n="logout"/);
  assert.match(html, /data-i18n="signedInAs"/);
  assert.match(html, /临时邮箱/);
  assert.match(html, /Temp Mail/);
});
