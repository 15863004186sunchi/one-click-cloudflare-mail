import PostalMime from "postal-mime";

const FALLBACK_BODY = "(empty email body)";

export async function extractReadableEmailBody(rawEmail) {
  const parser = new PostalMime();
  const email = await parser.parse(toArrayBuffer(rawEmail));
  const body = pickBestBody(email);

  return body || FALLBACK_BODY;
}

function pickBestBody(email = {}) {
  return normalizeBodyText(email.text) || normalizeBodyText(htmlToText(email.html));
}

function toArrayBuffer(rawEmail) {
  if (rawEmail instanceof ArrayBuffer) {
    return rawEmail;
  }

  if (ArrayBuffer.isView(rawEmail)) {
    return rawEmail.buffer.slice(
      rawEmail.byteOffset,
      rawEmail.byteOffset + rawEmail.byteLength,
    );
  }

  throw new TypeError("Expected raw email content as an ArrayBuffer or typed array");
}

function normalizeBodyText(value = "") {
  const text = String(value)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

function htmlToText(html = "") {
  if (!html) {
    return "";
  }

  return decodeHtmlEntities(
    String(html)
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
      .replace(/<li>/gi, "- ")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " "),
  );
}

function decodeHtmlEntities(value) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, token) => {
    if (token[0] === "#") {
      const isHex = token[1]?.toLowerCase() === "x";
      const number = Number.parseInt(token.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isNaN(number) ? entity : String.fromCodePoint(number);
    }

    return NAMED_HTML_ENTITIES[token.toLowerCase()] || entity;
  });
}

const NAMED_HTML_ENTITIES = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: "\"",
};
