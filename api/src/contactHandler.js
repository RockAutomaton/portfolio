'use strict';

const crypto = require('node:crypto');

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

function normalizeClientIp(rawHeader) {
  if (!rawHeader || typeof rawHeader !== 'string') return 'unknown';
  const first = rawHeader.split(',')[0].trim();
  if (!first) return 'unknown';
  // Bracketed IPv6 with optional port: [2001:db8::1]:443
  if (first.startsWith('[')) {
    const end = first.indexOf(']');
    return end > 1 ? first.slice(1, end) : first;
  }
  // IPv4 with optional ephemeral port: 203.0.113.10:54321
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(first)) {
    return first.slice(0, first.lastIndexOf(':'));
  }
  return first;
}

function defaultHashKey(value) {
  return crypto.createHash('sha256').update(String(value || 'unknown')).digest('hex').slice(0, 32);
}

function createRateLimiter({ windowMs = 10 * 60 * 1000, maxRequests = 5, now = Date.now } = {}) {
  const buckets = new Map();

  return function check(key) {
    const id = key || 'unknown';
    const ts = now();
    const cutoff = ts - windowMs;
    const recent = (buckets.get(id) || []).filter((t) => t > cutoff);

    if (recent.length >= maxRequests) {
      buckets.set(id, recent);
      return { allowed: false, remaining: 0 };
    }

    recent.push(ts);
    buckets.set(id, recent);

    if (buckets.size > 1000) {
      for (const [entryKey, times] of buckets.entries()) {
        if (times.every((t) => t <= cutoff)) {
          buckets.delete(entryKey);
        }
      }
    }

    return { allowed: true, remaining: maxRequests - recent.length };
  };
}

function createTableRateLimiter({
  tableClient,
  windowMs = 10 * 60 * 1000,
  maxRequests = 5,
  fallbackLimiter = createRateLimiter({ windowMs, maxRequests }),
  hashKey = defaultHashKey,
  now = Date.now,
  log,
} = {}) {
  return async function check(key) {
    if (!tableClient) {
      return fallbackLimiter(key);
    }

    const rowKey = hashKey(key || 'unknown');
    const ts = now();
    const cutoff = ts - windowMs;

    try {
      let existing = [];
      try {
        const entity = await tableClient.getEntity('rl', rowKey);
        if (entity && typeof entity.timestampsJson === 'string') {
          const parsed = JSON.parse(entity.timestampsJson);
          if (Array.isArray(parsed)) {
            existing = parsed.filter((t) => typeof t === 'number' && Number.isFinite(t));
          }
        }
      } catch (err) {
        if (!err || err.statusCode !== 404) {
          throw err;
        }
      }

      const recent = existing.filter((t) => t > cutoff);
      if (recent.length >= maxRequests) {
        return { allowed: false, remaining: 0 };
      }

      recent.push(ts);
      await tableClient.upsertEntity(
        {
          partitionKey: 'rl',
          rowKey,
          timestampsJson: JSON.stringify(recent),
          updatedAt: new Date(ts).toISOString(),
        },
        'Replace'
      );

      return { allowed: true, remaining: maxRequests - recent.length };
    } catch (err) {
      if (typeof log === 'function') {
        log(`Table rate limiter unavailable, using memory fallback: ${err && err.message ? err.message : 'unknown error'}`);
      }
      return fallbackLimiter(key);
    }
  };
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

async function handleContactSubmission({
  body,
  config,
  sendEmail,
  sendAutoReply,
  storeLead,
  rateLimiter,
  clientId,
  log,
}) {
  if (typeof rateLimiter === 'function') {
    try {
      const rate = await rateLimiter(clientId);
      if (rate && rate.allowed === false) {
        return {
          status: 429,
          jsonBody: { error: 'Too many requests. Please wait a few minutes and try again.' },
        };
      }
    } catch (err) {
      if (typeof log === 'function') {
        log(`Rate limiter check failed (failing open): ${err && err.message ? err.message : 'unknown error'}`);
      }
    }
  }

  const validation = validateContactPayload(body);
  if (!validation.ok) {
    return { status: 400, jsonBody: { error: validation.error } };
  }

  if (validation.spam) {
    return { status: 200, jsonBody: { ok: true } };
  }

  const { name, email, offer, message } = validation.data;
  const submittedAt = new Date().toISOString();

  if (typeof storeLead === 'function') {
    try {
      await storeLead({ name, email, offer, message, submittedAt });
    } catch (err) {
      if (typeof log === 'function') {
        log(`Lead backup storage failed: ${err && err.message ? err.message : 'unknown error'}`);
      }
    }
  }

  const { connectionString, senderAddress, recipientEmail, enableAutoReply } = config || {};
  if (!connectionString || !senderAddress || !recipientEmail) {
    return { status: 503, jsonBody: { error: 'Contact form is not configured.' } };
  }

  const subject = `Rock Automaton enquiry: ${offer} (${name})`;
  const plainText = [
    `Name: ${name}`,
    `Email: ${email}`,
    `Topic: ${offer}`,
    '',
    message,
  ].join('\n');

  const html = [
    '<h3>New Rock Automaton enquiry</h3>',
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
  } catch (err) {
    if (typeof log === 'function') {
      log(`ACS email delivery failed: ${err && err.message ? err.message : 'unknown error'}`);
    }
    return { status: 502, jsonBody: { error: 'Unable to deliver message right now.' } };
  }

  if (enableAutoReply !== false) {
    const autoReplySender = typeof sendAutoReply === 'function' ? sendAutoReply : sendEmail;
    const ackMessage = {
      senderAddress,
      recipients: {
        to: [{ address: email, displayName: name }],
      },
      content: {
        subject: `Thanks for getting in touch — Rock Automaton (${offer})`,
        plainText: [
          `Hi ${name},`,
          '',
          `Thanks for your message regarding "${offer}".`,
          'I reply within one UK working day with a straight answer on scope, availability, and whether I can help.',
          '',
          '— Ethan C · Rock Automaton',
          'Wiltshire, UK · https://github.com/RockAutomaton',
        ].join('\n'),
        html: [
          `<p>Hi ${escapeHtml(name)},</p>`,
          `<p>Thanks for your message regarding <strong>${escapeHtml(offer)}</strong>.</p>`,
          '<p>I reply within one UK working day with a straight answer on scope, availability, and whether I can help.</p>',
          '<p>— Ethan C · Rock Automaton<br><span style="color:#666">Wiltshire, UK · github.com/RockAutomaton</span></p>',
        ].join('\n'),
      },
    };

    try {
      await autoReplySender(ackMessage);
    } catch (err) {
      if (typeof log === 'function') {
        log(`Auto-reply delivery failed: ${err && err.message ? err.message : 'unknown error'}`);
      }
    }
  }

  return { status: 200, jsonBody: { ok: true } };
}

module.exports = {
  escapeHtml,
  sanitizeHeaderValue,
  normalizeClientIp,
  createRateLimiter,
  createTableRateLimiter,
  validateContactPayload,
  handleContactSubmission,
};
