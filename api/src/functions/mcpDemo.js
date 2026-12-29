'use strict';

const { app } = require('@azure/functions');
const { createRateLimiter, normalizeClientIp } = require('../contactHandler.js');
const { handleMcpDemo } = require('../mcpDemoHandler.js');

const WINDOW_MINUTES = 10;
const WINDOW_MS = WINDOW_MINUTES * 60 * 1000;
const PER_IP_LIMIT = 15;
const GLOBAL_LIMIT = 120;
const MAX_BODY_BYTES = 512;

const perIpLimiter = createRateLimiter({ windowMs: WINDOW_MS, maxRequests: PER_IP_LIMIT });
const globalLimiter = createRateLimiter({ windowMs: WINDOW_MS, maxRequests: GLOBAL_LIMIT });

function getClientId(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return normalizeClientIp(forwarded);
  }
  return request.headers.get('x-ms-client-principal-id') || 'unknown';
}

app.http('mcp-demo', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'mcp-demo',
  handler: async (request) => {
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_BODY_BYTES) {
      return {
        status: 413,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { error: 'Request payload too large (max 512 bytes).' },
      };
    }

    let raw;
    try {
      raw = await request.text();
    } catch {
      return {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { error: 'Could not read request body.' },
      };
    }

    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
      return {
        status: 413,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { error: 'Request payload too large (max 512 bytes).' },
      };
    }

    let body;
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { error: 'Invalid JSON request body.' },
      };
    }

    return handleMcpDemo({
      body,
      perIpLimiter,
      globalLimiter,
      clientId: getClientId(request),
      perIpLimit: PER_IP_LIMIT,
      windowMinutes: WINDOW_MINUTES,
    });
  },
});
