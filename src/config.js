export function getMailDomain(env = {}) {
  return env.MAIL_DOMAIN || "example.com";
}

export function getSenderDomain(env = {}) {
  return env.SEND_DOMAIN || getMailDomain(env);
}

export function getSenderAddress(env = {}) {
  return `mailbox@${getSenderDomain(env)}`;
}

export function buildForwardPayload(env = {}, { from, to, subject, body, target }) {
  return {
    from: getSenderAddress(env),
    to: [target],
    subject: `[Forwarded] ${subject}`,
    text: `Original recipient: ${to}\nOriginal sender: ${from}\n\n${body}`,
  };
}
