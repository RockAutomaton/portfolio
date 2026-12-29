'use strict';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeHeaderValue(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function validateContactPayload(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const honeypot = typeof body._gotcha === 'string' ? body._gotcha.trim() : '';
  if (honeypot.length > 0) {
    return { ok: true, spam: true };
  }

  const name = typeof body.name === 'string' ? sanitizeHeaderValue(body.name) : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const offer =
    typeof body.offer === 'string' && body.offer.trim().length > 0
      ? sanitizeHeaderValue(body.offer)
      : 'General Enquiry';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length === 0 || name.length > 120) {
    return { ok: false, error: 'Please provide a valid name (1–120 characters).' };
  }

  if (email.length === 0 || email.length > 254 || !EMAIL_RE.test(email)) {
    return { ok: false, error: 'Please provide a valid email address.' };
  }

  if (offer.length > 120) {
    return { ok: false, error: 'Topic must be 120 characters or fewer.' };
  }

  if (message.length === 0 || message.length > 5000) {
    return { ok: false, error: 'Please provide a message (1–5000 characters).' };
  }

  return { ok: true, spam: false, data: { name, email, offer, message } };
}

async function handleContactSubmission({ body, config, sendEmail, log }) {
  const validation = validateContactPayload(body);
  if (!validation.ok) {
    return { status: 400, jsonBody: { error: validation.error } };
  }

  if (validation.spam) {
    return { status: 200, jsonBody: { ok: true } };
  }

  const { connectionString, senderAddress, recipientEmail } = config || {};
  if (!connectionString || !senderAddress || !recipientEmail) {
    return { status: 503, jsonBody: { error: 'Contact form is not configured.' } };
  }

  const { name, email, offer, message } = validation.data;
  const subject = `Portfolio enquiry: ${offer} (${name})`;
  const plainText = [
    `Name: ${name}`,
    `Email: ${email}`,
    `Topic: ${offer}`,
    '',
    message,
  ].join('\n');

  const html = [
    '<h3>New portfolio enquiry</h3>',
    `<p><strong>Name:</strong> ${escapeHtml(name)}</p>`,
    `<p><strong>Email:</strong> ${escapeHtml(email)}</p>`,
    `<p><strong>Topic:</strong> ${escapeHtml(offer)}</p>`,
    '<p><strong>Message:</strong></p>',
    `<p>${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>`,
  ].join('\n');

  const emailMessage = {
    senderAddress,
    recipients: {
      to: [{ address: recipientEmail }],
    },
    replyTo: [{ address: email, displayName: name }],
    content: {
      subject,
      plainText,
      html,
    },
  };

  try {
    await sendEmail(emailMessage);
    return { status: 200, jsonBody: { ok: true } };
  } catch (err) {
    if (typeof log === 'function') {
      log(`ACS email delivery failed: ${err && err.message ? err.message : 'unknown error'}`);
    }
    return { status: 502, jsonBody: { error: 'Unable to deliver message right now.' } };
  }
}

module.exports = {
  escapeHtml,
  sanitizeHeaderValue,
  validateContactPayload,
  handleContactSubmission,
};
