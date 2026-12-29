'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimiter } = require('../src/contactHandler.js');
const { handleMcpDemo } = require('../src/mcpDemoHandler.js');

test('valid scenario executes server-side JWT check, passes all 4 stages, and returns JSON-RPC + audit event', () => {
  const res = handleMcpDemo({
    body: { stack: 'python', scenario: 'valid', tool: 'get_service_health' },
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.jsonBody.simulatedStatus, 200);
  assert.equal(res.jsonBody.simulatedStatusText, 'OK');
  assert.equal(res.jsonBody.wwwAuthenticate, null);
  assert.equal(res.jsonBody.jwt.signatureVerified, true);
  assert.equal(res.jsonBody.pipeline.length, 4);
  assert.ok(res.jsonBody.pipeline.every((s) => s.status === 'pass'));
  assert.equal(res.jsonBody.mcpResponse.jsonrpc, '2.0');
  assert.equal(res.jsonBody.auditEvent.status, 'ok');
  assert.equal(res.jsonBody.auditEvent.tool_name, 'get_service_health');
  assert.equal(res.jsonBody.auditEvent.runtime, 'python-fastmcp');
});

test('expired scenario returns HTTP 200 with simulatedStatus 401 and stops at signature_exp', () => {
  const res = handleMcpDemo({
    body: { stack: 'dotnet', scenario: 'expired', tool: 'check_dlq_backlog' },
  });

  assert.equal(res.status, 200);
  assert.equal(res.jsonBody.simulatedStatus, 401);
  assert.ok(res.jsonBody.wwwAuthenticate.includes('invalid_token'));
  assert.deepEqual(
    res.jsonBody.pipeline.map((s) => s.status),
    ['pass', 'fail', 'skipped', 'skipped']
  );
  assert.equal(res.jsonBody.auditEvent.error_type, 'TokenExpiredError');
  assert.equal(res.jsonBody.auditEvent.runtime, 'dotnet10-aspnetcore-mcp');
});

test('scope scenario returns HTTP 200 with simulatedStatus 403 and stops at scope_role', () => {
  const res = handleMcpDemo({
    body: { stack: 'python', scenario: 'scope', tool: 'list_expiring_secrets' },
  });

  assert.equal(res.status, 200);
  assert.equal(res.jsonBody.simulatedStatus, 403);
  assert.ok(res.jsonBody.wwwAuthenticate.includes('insufficient_scope'));
  assert.deepEqual(
    res.jsonBody.pipeline.map((s) => s.status),
    ['pass', 'pass', 'fail', 'skipped']
  );
  assert.equal(res.jsonBody.auditEvent.error_type, 'InsufficientScopeError');
});

test('invalid stack, scenario, or tool returns HTTP 400', () => {
  assert.equal(handleMcpDemo({ body: { stack: 'ruby' } }).status, 400);
  assert.equal(handleMcpDemo({ body: { scenario: 'admin' } }).status, 400);
  assert.equal(handleMcpDemo({ body: { tool: 'drop_database' } }).status, 400);
});

test('per-IP rate limiter returns 429 with Retry-After and decrements remaining header', () => {
  const perIp = createRateLimiter({ windowMs: 600000, maxRequests: 2 });
  const r1 = handleMcpDemo({
    body: { stack: 'python', scenario: 'valid', tool: 'get_service_health' },
    perIpLimiter: perIp,
    perIpLimit: 2,
    clientId: '203.0.113.1',
  });
  assert.equal(r1.status, 200);
  assert.equal(r1.headers['X-RateLimit-Remaining'], '1');

  const r2 = handleMcpDemo({
    body: { stack: 'python', scenario: 'valid', tool: 'get_service_health' },
    perIpLimiter: perIp,
    perIpLimit: 2,
    clientId: '203.0.113.1',
  });
  assert.equal(r2.status, 200);
  assert.equal(r2.headers['X-RateLimit-Remaining'], '0');

  const r3 = handleMcpDemo({
    body: { stack: 'python', scenario: 'valid', tool: 'get_service_health' },
    perIpLimiter: perIp,
    perIpLimit: 2,
    clientId: '203.0.113.1',
  });
  assert.equal(r3.status, 429);
  assert.equal(r3.headers['Retry-After'], '600');
});

test('global cap returns 429 across distinct IPs', () => {
  const globalLim = createRateLimiter({ windowMs: 600000, maxRequests: 2 });
  assert.equal(handleMcpDemo({ body: {}, globalLimiter: globalLim, clientId: 'ip-1' }).status, 200);
  assert.equal(handleMcpDemo({ body: {}, globalLimiter: globalLim, clientId: 'ip-2' }).status, 200);
  assert.equal(handleMcpDemo({ body: {}, globalLimiter: globalLim, clientId: 'ip-3' }).status, 429);
});
