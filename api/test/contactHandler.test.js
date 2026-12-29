'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  escapeHtml,
  sanitizeHeaderValue,
  normalizeClientIp,
  createRateLimiter,
  createTableRateLimiter,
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

test('normalizeClientIp strips ephemeral ports from IPv4 and bracketed IPv6 headers', () => {
  assert.equal(normalizeClientIp('203.0.113.10:54321, 10.0.0.1:443'), '203.0.113.10');
  assert.equal(normalizeClientIp('[2001:db8::1]:54321'), '2001:db8::1');
  assert.equal(normalizeClientIp('2001:db8::1'), '2001:db8::1');
  assert.equal(normalizeClientIp(''), 'unknown');
});

test('valid submission stores lead backup, sends escaped HTML email + auto-reply without raw message echo, and returns 200', async () => {
  let stored = null;
  const sentMessages = [];
  const result = await handleContactSubmission({
    body: {
      name: 'Jane Smith\r\nInjected',
      email: 'jane@company.co.uk',
      offer: 'Azure Alerting, IaC & Health Check',
      message: 'Hello <team>\nSecret project detail',
    },
    config: VALID_CONFIG,
    storeLead: async (lead) => {
      stored = lead;
    },
    sendEmail: async (msg) => {
      sentMessages.push(msg);
    },
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.jsonBody, { ok: true });
  assert.ok(stored);
  assert.equal(stored.email, 'jane@company.co.uk');
  assert.equal(sentMessages.length, 2);

  const [enquiry, ack] = sentMessages;
  assert.equal(enquiry.senderAddress, VALID_CONFIG.senderAddress);
  assert.deepEqual(enquiry.recipients.to, [{ address: VALID_CONFIG.recipientEmail }]);
  assert.deepEqual(enquiry.replyTo, [{ address: 'jane@company.co.uk', displayName: 'Jane Smith Injected' }]);
  assert.ok(enquiry.content.subject.startsWith('Rock Automaton enquiry: '));
  assert.equal(enquiry.content.subject.includes('\r'), false);
  assert.equal(enquiry.content.subject.includes('\n'), false);
  assert.ok(enquiry.content.html.includes('&lt;team&gt;<br>Secret project detail'));

  assert.equal(ack.senderAddress, VALID_CONFIG.senderAddress);
  assert.deepEqual(ack.recipients.to, [{ address: 'jane@company.co.uk', displayName: 'Jane Smith Injected' }]);
  assert.ok(ack.content.subject.includes('Rock Automaton'));
  assert.ok(ack.content.plainText.includes('Azure Alerting, IaC & Health Check'));
  assert.equal(ack.content.plainText.includes('Secret project detail'), false);
  assert.equal(ack.content.html.includes('Secret project detail'), false);
});

test('honeypot returns 200 silently without storing lead, sending email, or sending auto-reply', async () => {
  let stored = false;
  let sentCount = 0;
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
      sentCount += 1;
    },
  });

  assert.equal(result.status, 200);
  assert.deepEqual(result.jsonBody, { ok: true });
  assert.equal(stored, false);
  assert.equal(sentCount, 0);
});

test('lead backup failure does not block email delivery', async () => {
  let logged = '';
  let sent = false;
  const result = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: { ...VALID_CONFIG, enableAutoReply: false },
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

test('auto-reply failure is non-blocking and still returns 200', async () => {
  let logged = '';
  let enquirySent = false;
  const result = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: VALID_CONFIG,
    sendEmail: async () => {
      enquirySent = true;
    },
    sendAutoReply: async () => {
      throw new Error('ack throttled');
    },
    log: (msg) => {
      logged = msg;
    },
  });

  assert.equal(result.status, 200);
  assert.equal(enquirySent, true);
  assert.ok(logged.includes('ack throttled'));
});

test('lead backup still runs when email delivery fails with 502 and auto-reply is skipped', async () => {
  let stored = false;
  let ackSent = false;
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
    sendAutoReply: async () => {
      ackSent = true;
    },
    log: (msg) => {
      logged = msg;
    },
  });

  assert.equal(stored, true);
  assert.equal(ackSent, false);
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
    config: { ...VALID_CONFIG, enableAutoReply: false },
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

test('async rate limiter supports 429 and fails open on error', async () => {
  let logged = '';
  const throwingLimiter = async () => {
    throw new Error('storage timeout');
  };

  const allowedOnErr = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: { ...VALID_CONFIG, enableAutoReply: false },
    rateLimiter: throwingLimiter,
    clientId: '203.0.113.99',
    sendEmail: async () => {},
    log: (msg) => {
      logged = msg;
    },
  });
  assert.equal(allowedOnErr.status, 200);
  assert.ok(logged.includes('storage timeout'));

  const blockingLimiter = async () => ({ allowed: false, remaining: 0 });
  const blocked = await handleContactSubmission({
    body: { name: 'Jane', email: 'jane@example.com', message: 'Hello' },
    config: { ...VALID_CONFIG, enableAutoReply: false },
    rateLimiter: blockingLimiter,
    clientId: '203.0.113.99',
    sendEmail: async () => {},
  });
  assert.equal(blocked.status, 429);
});

test('createTableRateLimiter persists sliding window with hashed keys and falls back on error', async () => {
  const store = new Map();
  let clock = 10000;
  const mockTable = {
    async getEntity(pk, rk) {
      const val = store.get(`${pk}:${rk}`);
      if (!val) {
        const err = new Error('Not found');
        err.statusCode = 404;
        throw err;
      }
      return val;
    },
    async upsertEntity(entity) {
      store.set(`${entity.partitionKey}:${entity.rowKey}`, entity);
    },
  };

  const limiter = createTableRateLimiter({
    tableClient: mockTable,
    windowMs: 10000,
    maxRequests: 2,
    now: () => clock,
  });

  assert.deepEqual(await limiter('203.0.113.5'), { allowed: true, remaining: 1 });
  assert.deepEqual(await limiter('203.0.113.5'), { allowed: true, remaining: 0 });
  assert.deepEqual(await limiter('203.0.113.5'), { allowed: false, remaining: 0 });

  // Verify raw IP is not stored as a key
  for (const key of store.keys()) {
    assert.equal(key.includes('203.0.113.5'), false);
  }

  clock += 10001;
  assert.deepEqual(await limiter('203.0.113.5'), { allowed: true, remaining: 1 });

  // Fallback when table throws
  let logged = '';
  const brokenTable = {
    async getEntity() {
      throw new Error('ECONNRESET');
    },
    async upsertEntity() {
      throw new Error('ECONNRESET');
    },
  };
  const fallbackLimiter = createRateLimiter({ windowMs: 10000, maxRequests: 1, now: () => clock });
  const resilient = createTableRateLimiter({
    tableClient: brokenTable,
    windowMs: 10000,
    maxRequests: 1,
    fallbackLimiter,
    now: () => clock,
    log: (msg) => {
      logged = msg;
    },
  });
  assert.deepEqual(await resilient('198.51.100.1'), { allowed: true, remaining: 0 });
  assert.deepEqual(await resilient('198.51.100.1'), { allowed: false, remaining: 0 });
  assert.ok(logged.includes('ECONNRESET'));
});
