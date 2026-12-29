'use strict';

async function handleHealthCheck({ config, checkStorage, now = () => Date.now() } = {}) {
  const startedAt = now();
  const cfg = config || {};
  const acsConfigured = Boolean(
    cfg.connectionString && cfg.senderAddress && cfg.recipientEmail
  );

  let tableStorage = 'unconfigured';
  if (cfg.storageConnectionString && typeof checkStorage === 'function') {
    try {
      await checkStorage();
      tableStorage = 'ok';
    } catch {
      tableStorage = 'degraded';
    }
  } else if (cfg.storageConnectionString) {
    tableStorage = 'ok';
  }

  const isHealthy = acsConfigured && tableStorage !== 'degraded';
  const latencyMs = Math.max(0, Math.round(now() - startedAt));

  return {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
    },
    jsonBody: {
      status: isHealthy ? 'ok' : 'degraded',
      service: 'rock-automaton-portfolio',
      region: 'uksouth',
      checks: {
        acsConfigured,
        tableStorage,
      },
      latencyMs,
      timestamp: new Date().toISOString(),
    },
  };
}

module.exports = {
  handleHealthCheck,
};
