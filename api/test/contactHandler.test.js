'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  escapeHtml,
  sanitizeHeaderValue,
  createRateLimiter,
  handleContactSubmission,
} = require('../src/contactHandler.js');

const VALID_CONFIG = {
  connectionString: 'endpoint=https://example.communication.azure.com/;accesskey=fake',
  senderAddress: 'DoNotReply@example.azurecomm.net',
  recipientEmail: 'owner@example.com',
};

test('escapeHtml escapes special characters', () => {
  assert.equal(escapeHtml('<script>"a"&\'b\'</script>'), '&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;');
});

test('sanitizeHeaderValue strips CR and LF characters', () => {
  assert.equal(sanitizeHeaderValue('Alice\r\nBcc: evil@example.com'), 'Alice Bcc: evil@example.com');
});

test('valid submission stores lead backup, sends escaped HTML email with replyTo, and returns 200', async () => {
  let stored = null;
  let captured = null;
  const result = await handleContactSubmission({
    body: {
      name: 'Jane Smith\r\nInjected',
      email: 'jane@company.co.uk',
      offer: 'Azure Alerting, IaC & Health Check',
      message: 'Hello <team>\nSecond line',
    },
    config: VALID_CONFIG,
    storeLead: async (lead) => {
      stored = lead;
    },
    sendEmail: async (msg) => {
      captured = msg;
    },
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.jsonBody, { ok: true });
  assert.ok(stored);
  assert.equal(stored.email, 'jane@company.co.uk');
  assert.ok(captured);
  assert.equal(captured.senderAddress, VALID_CONFIG.senderAddress);
  assert.deepEqual(captured.recipients.to, [{ address: VALID_CONFIG.recipientEmail }]);
  assert.deepEqual(captured.replyTo, [{ address: 'jane@company.co.uk', displayName: 'Jane Smith Injected' }]);
  assert.ok(captured.content.subject.startsWith('Rock Automaton enquiry: '));
  assert.equal(captured.content.subject.includes('\r'), false);
  assert.equal(captured.content.subject.includes('\n'), false);
  assert.ok(captured.content.html.includes('&lt;team&gt;<br>Second line'));
});

test('honeypot returns 200 silently without storing lead or sending email', async () => {
  let stored = false;
  let called = false;
  const result = await handleContactSubmission({
    body: {
      name: 'Bot',
      email: 'bot@example.com',
      message: 'Buy stuff',
      _gotcha: 'filled',
    },
    config: VALID_CONFIG,
    storeLead: async () => {
      stored = true;
    },
    sendEmail: async () => {
      called = true;
    },
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.jsonBody, { ok: true });
  assert.equal(stored, false);
  assert.equal(called, false);
});

test('lead backup failure does not block email delivery', async () => {
  let logged = '';
  let sent = false;
  const result = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: VALID_CONFIG,
    storeLead: async () => {
      throw new Error('table unavailable');
    },
    sendEmail: async () => {
      sent = true;
    },
    log: (msg) => {
      logged = msg;
    },
  });

  assert.equal(result.status, 200);
  assert.equal(sent, true);
  assert.ok(logged.includes('table unavailable'));
});

test('lead backup still runs when email delivery fails with 502', async () => {
  let stored = false;
  let logged = '';
  const result = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: VALID_CONFIG,
    storeLead: async () => {
      stored = true;
    },
    sendEmail: async () => {
      throw new Error('upstream timeout');
    },
    log: (msg) => {
      logged = msg;
    },
  });

  assert.equal(stored, true);
  assert.equal(result.status, 502);
  assert.ok(logged.includes('upstream timeout'));
});

test('invalid and oversized payloads return 400', async () => {
  const missing = await handleContactSubmission({
    body: {},
    config: VALID_CONFIG,
    sendEmail: async () => {},
  });
  assert.equal(missing.status, 400);

  const badEmail = await handleContactSubmission({
    body: { name: 'Jane', email: 'not-an-email', message: 'Hi' },
    config: VALID_CONFIG,
    sendEmail: async () => {},
  });
  assert.equal(badEmail.status, 400);

  const tooLong = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'x'.repeat(5001) },
    config: VALID_CONFIG,
    sendEmail: async () => {},
  });
  assert.equal(tooLong.status, 400);
});

test('missing config returns 503', async () => {
  const result = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: {},
    sendEmail: async () => {},
  });
  assert.equal(result.status, 503);
});

test('rate limiter allows up to maxRequests, returns 429 on burst, and resets after window', async () => {
  let clock = 1000;
  const limiter = createRateLimiter({ windowMs: 10000, maxRequests: 2, now: () => clock });

  const req = {
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: VALID_CONFIG,
    rateLimiter: limiter,
    clientId: '203.0.113.10',
    sendEmail: async () => {},
  };

  assert.equal((await handleContactSubmission(req)).status, 200);
  assert.equal((await handleContactSubmission(req)).status, 200);
  assert.equal((await handleContactSubmission(req)).status, 429);

  clock += 10001;
  assert.equal((await handleContactSubmission(req)).status, 200);
});
