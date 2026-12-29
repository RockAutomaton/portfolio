'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { handleHealthCheck } = require('../src/healthHandler.js');

const HEALTHY_CONFIG = {
  connectionString: 'endpoint=https://example.communication.azure.com/;accesskey=fake',
  senderAddress: 'DoNotReply@example.azurecomm.net',
  recipientEmail: 'owner@example.com',
  storageConnectionString: 'DefaultEndpointsProtocol=https;AccountName=fake;AccountKey=fake;',
};

test('returns ok when ACS is configured and Table Storage probe succeeds', async () => {
  let tick = 100;
  const now = () => {
    const val = tick;
    tick += 14;
    return val;
  };

  const res = await handleHealthCheck({
    config: HEALTHY_CONFIG,
    checkStorage: async () => {},
    now,
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.jsonBody.status, 'ok');
  assert.equal(res.jsonBody.service, 'rock-automaton-portfolio');
  assert.equal(res.jsonBody.region, 'uksouth');
  assert.deepEqual(res.jsonBody.checks, {
    acsConfigured: true,
    tableStorage: 'ok',
  });
  assert.equal(res.jsonBody.latencyMs, 14);
  assert.equal(JSON.stringify(res.jsonBody).includes('fake'), false);
  assert.equal(JSON.stringify(res.jsonBody).includes('owner@example.com'), false);
});

test('returns degraded when Table Storage probe fails', async () => {
  const res = await handleHealthCheck({
    config: HEALTHY_CONFIG,
    checkStorage: async () => {
      throw new Error('storage down');
    },
  });

  assert.equal(res.status, 200);
  assert.equal(res.jsonBody.status, 'degraded');
  assert.equal(res.jsonBody.checks.acsConfigured, true);
  assert.equal(res.jsonBody.checks.tableStorage, 'degraded');
});

test('returns degraded with unconfigured storage when env vars are missing', async () => {
  const res = await handleHealthCheck({ config: {} });

  assert.equal(res.status, 200);
  assert.equal(res.jsonBody.status, 'degraded');
  assert.equal(res.jsonBody.checks.acsConfigured, false);
  assert.equal(res.jsonBody.checks.tableStorage, 'unconfigured');
});
