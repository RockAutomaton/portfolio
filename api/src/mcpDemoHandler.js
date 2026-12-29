'use strict';

const crypto = require('node:crypto');

const ALLOWED_STACKS = new Set(['python', 'dotnet']);
const ALLOWED_SCENARIOS = new Set(['valid', 'expired', 'scope']);
const ALLOWED_TOOLS = new Set([
  'get_service_health',
  'check_dlq_backlog',
  'list_expiring_secrets',
]);

const EPHEMERAL_SECRET = crypto.randomBytes(32);

const STACK_META = {
  python: {
    runtime: 'python-fastmcp',
    sourceUrl:
      'https://github.com/RockAutomaton/azure-entra-fastmcp-starter/blob/main/src/entra_fastmcp/auth.py',
    kqlQuery: [
      'ContainerAppConsoleLogs_CL',
      '| where Log_s has "mcp_"',
      '| extend audit = parse_json(Log_s)',
      '| project',
      '    TimeGenerated,',
      '    user_sub = tostring(audit.user_sub),',
      '    tool_name = tostring(audit.tool_name),',
      '    latency_ms = todouble(audit.latency_ms),',
      '    token_count = toint(audit.token_count),',
      '    status = tostring(audit.status),',
      '    error_type = tostring(audit.error_type)',
      '| order by TimeGenerated desc',
    ].join('\n'),
  },
  dotnet: {
    runtime: 'dotnet10-aspnetcore-mcp',
    sourceUrl:
      'https://github.com/RockAutomaton/azure-entra-mcp-dotnet-starter/blob/main/src/EntraMcpStarter/Auth/EntraJwtSetup.cs',
    kqlQuery: [
      'ContainerAppConsoleLogs_CL',
      '| where Log_s has "AuditEvent"',
      '| extend audit = parse_json(Log_s)',
      '| project',
      '    TimeGenerated,',
      '    user_sub = tostring(audit.user_sub),',
      '    tool_name = tostring(audit.tool_name),',
      '    latency_ms = todouble(audit.latency_ms),',
      '    token_count = toint(audit.token_count),',
      '    status = tostring(audit.status),',
      '    error_type = tostring(audit.error_type)',
      '| order by TimeGenerated desc',
    ].join('\n'),
  },
};

const TOOL_RESULTS = {
  get_service_health: {
    arguments: { region: 'uksouth' },
    result: {
      service: 'orders-api',
      region: 'uksouth',
      status: 'healthy',
      replicas: { active: 3, desired: 3 },
      p95_latency_ms: 38.4,
      error_rate_pct: 0.02,
    },
    tokenCount: 168,
  },
  check_dlq_backlog: {
    arguments: { namespace: 'sb-prod-uksouth', maxItems: 5 },
    result: {
      namespace: 'sb-prod-uksouth',
      queue: 'invoice-events',
      dead_letter_count: 2,
      oldest_age_minutes: 17,
      recommended_action: 'Inspect poison payload correlationId before replay',
    },
    tokenCount: 214,
  },
  list_expiring_secrets: {
    arguments: { vault: 'kv-prod-uksouth', withinDays: 30 },
    result: {
      vault: 'kv-prod-uksouth',
      expiring_within_days: 30,
      items: [
        { name: 'tls-partner-gateway', type: 'certificate', days_remaining: 11 },
        { name: 'erp-webhook-signing', type: 'secret', days_remaining: 24 },
      ],
    },
    tokenCount: 192,
  },
};

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input) {
  const normalized = input.replaceAll('-', '+').replaceAll('_', '/');
  const pad = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(pad), 'base64').toString('utf8');
}

function signDemoJwt(header, claims, secret = EPHEMERAL_SECRET) {
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return `${signingInput}.${signature}`;
}

function verifyDemoJwt(token, secret = EPHEMERAL_SECRET, nowSec = Math.floor(Date.now() / 1000)) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) {
    return { signatureValid: false, expired: false, error: 'MalformedTokenError' };
  }
  const [encodedHeader, encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  const signatureValid = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!signatureValid) {
    return { signatureValid: false, expired: false, error: 'InvalidSignatureError' };
  }

  const header = JSON.parse(base64UrlDecode(encodedHeader));
  const claims = JSON.parse(base64UrlDecode(encodedPayload));
  const expired = typeof claims.exp !== 'number' || claims.exp <= nowSec;
  return {
    signatureValid: true,
    expired,
    header,
    claims,
    error: expired ? 'TokenExpiredError' : null,
  };
}

function handleMcpDemo({
  body,
  perIpLimiter,
  globalLimiter,
  clientId,
  perIpLimit = 15,
  windowMinutes = 10,
  now = () => Date.now(),
  secret = EPHEMERAL_SECRET,
} = {}) {
  const startedAt = now();
  const baseHeaders = {
    'Cache-Control': 'no-store',
  };

  if (typeof globalLimiter === 'function') {
    const globalRate = globalLimiter('__global__');
    if (globalRate && globalRate.allowed === false) {
      return {
        status: 429,
        headers: {
          ...baseHeaders,
          'Retry-After': String(windowMinutes * 60),
          'X-RateLimit-Limit': String(perIpLimit),
          'X-RateLimit-Remaining': '0',
        },
        jsonBody: {
          error: 'Demo global execution cap reached. Please wait a few minutes and try again.',
          rateLimit: { limit: perIpLimit, remaining: 0, windowMinutes },
        },
      };
    }
  }

  let ipRemaining = perIpLimit;
  if (typeof perIpLimiter === 'function') {
    const ipRate = perIpLimiter(clientId || 'unknown');
    if (ipRate && typeof ipRate.remaining === 'number') {
      ipRemaining = ipRate.remaining;
    }
    if (ipRate && ipRate.allowed === false) {
      return {
        status: 429,
        headers: {
          ...baseHeaders,
          'Retry-After': String(windowMinutes * 60),
          'X-RateLimit-Limit': String(perIpLimit),
          'X-RateLimit-Remaining': '0',
        },
        jsonBody: {
          error: 'Demo rate limit reached (15 runs per 10 minutes). Please wait and try again.',
          rateLimit: { limit: perIpLimit, remaining: 0, windowMinutes },
        },
      };
    }
  }

  if (!body || typeof body !== 'object') {
    return {
      status: 400,
      headers: baseHeaders,
      jsonBody: { error: 'Request body must be a JSON object.' },
    };
  }

  const stack = typeof body.stack === 'string' ? body.stack : 'python';
  const scenario = typeof body.scenario === 'string' ? body.scenario : 'valid';
  const tool = typeof body.tool === 'string' ? body.tool : 'get_service_health';

  if (!ALLOWED_STACKS.has(stack)) {
    return { status: 400, headers: baseHeaders, jsonBody: { error: 'Unsupported stack.' } };
  }
  if (!ALLOWED_SCENARIOS.has(scenario)) {
    return { status: 400, headers: baseHeaders, jsonBody: { error: 'Unsupported scenario.' } };
  }
  if (!ALLOWED_TOOLS.has(tool)) {
    return { status: 400, headers: baseHeaders, jsonBody: { error: 'Unsupported tool.' } };
  }

  const nowSec = Math.floor(startedAt / 1000);
  const stackMeta = STACK_META[stack];
  const toolSpec = TOOL_RESULTS[tool];

  const header = { alg: 'HS256', typ: 'JWT', kid: 'demo-entra-key-1' };
  const claims = {
    iss: 'https://login.microsoftonline.com/00000000-demo-tenant/v2.0',
    aud: 'api://rock-automaton-mcp',
    tid: '00000000-demo-tenant',
    oid: scenario === 'scope' ? '3b91e04c-22a8-4f10-8a11' : '7f4c2a1b-91d4-4e20-9c31',
    scp: scenario === 'scope' ? 'user.read' : 'mcp.invoke',
    iat: scenario === 'expired' ? nowSec - 7200 : nowSec - 60,
    exp: scenario === 'expired' ? nowSec - 1800 : nowSec + 3540,
  };

  const token = signDemoJwt(header, claims, secret);
  const verified = verifyDemoJwt(token, secret, nowSec);
  const scopes = String(claims.scp || '')
    .split(/\s+/)
    .filter(Boolean);
  const hasRequiredScope = scopes.includes('mcp.invoke');

  const mcpRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: tool,
      arguments: toolSpec.arguments,
    },
  };

  const pipeline = [
    {
      id: 'bearer',
      label: '1. Bearer JWT',
      status: 'pass',
      detail: 'Authorization header parsed',
    },
  ];

  let simulatedStatus = 200;
  let simulatedStatusText = 'OK';
  let wwwAuthenticate = null;
  let verdict = '';
  let mcpResponse = null;
  let auditEvent = null;

  if (!verified.signatureValid || verified.expired) {
    simulatedStatus = 401;
    simulatedStatusText = 'Unauthorized';
    wwwAuthenticate =
      'Bearer error="invalid_token", error_description="The token expired at exp claim"';
    verdict =
      'Middleware rejected the bearer token before reaching the MCP tool handler because the exp claim is in the past. WWW-Authenticate header returned.';
    pipeline.push(
      {
        id: 'signature_exp',
        label: '2. Signature & Exp',
        status: 'fail',
        detail: 'JWT expired (exp < now)',
      },
      {
        id: 'scope_role',
        label: '3. Scope / Role',
        status: 'skipped',
        detail: 'Not evaluated',
      },
      {
        id: 'tool_audit',
        label: '4. Tool & Audit',
        status: 'skipped',
        detail: 'Handler blocked',
      }
    );
    mcpResponse = {
      error: 'invalid_token',
      error_description: 'The bearer token has expired.',
    };
    auditEvent = {
      event: 'mcp_auth_rejected',
      user_sub: 'unauthenticated',
      tool_name: 'mcp_endpoint',
      latency_ms: Math.max(0.4, Number(((now() - startedAt) + 0.8).toFixed(1))),
      token_count: 0,
      status: 'unauthorized',
      error_type: verified.error || 'TokenExpiredError',
      runtime: stackMeta.runtime,
    };
  } else if (!hasRequiredScope) {
    simulatedStatus = 403;
    simulatedStatusText = 'Forbidden';
    wwwAuthenticate =
      'Bearer error="insufficient_scope", scope="mcp.invoke"';
    verdict =
      'Signature and expiry are valid for this tenant, but the required scp claim (mcp.invoke) is missing. Request denied before invoking the tool.';
    pipeline.push(
      {
        id: 'signature_exp',
        label: '2. Signature & Exp',
        status: 'pass',
        detail: 'HMAC-SHA256 verified',
      },
      {
        id: 'scope_role',
        label: '3. Scope / Role',
        status: 'fail',
        detail: 'Missing scp: mcp.invoke',
      },
      {
        id: 'tool_audit',
        label: '4. Tool & Audit',
        status: 'skipped',
        detail: 'Handler blocked',
      }
    );
    mcpResponse = {
      error: 'insufficient_scope',
      error_description: 'Required scope "mcp.invoke" not found in token claims.',
    };
    auditEvent = {
      event: 'mcp_authz_denied',
      user_sub: `entra-oid-${claims.oid.slice(0, 13)}`,
      tool_name: tool,
      latency_ms: Math.max(0.6, Number(((now() - startedAt) + 1.2).toFixed(1))),
      token_count: 0,
      status: 'forbidden',
      error_type: 'InsufficientScopeError',
      runtime: stackMeta.runtime,
    };
  } else {
    verdict =
      'Signature, expiry, issuer, audience, and mcp.invoke scope verified server-side. MCP tool executed and structured JSON audit event emitted.';
    pipeline.push(
      {
        id: 'signature_exp',
        label: '2. Signature & Exp',
        status: 'pass',
        detail: 'HMAC-SHA256 verified',
      },
      {
        id: 'scope_role',
        label: '3. Scope / Role',
        status: 'pass',
        detail: 'scp: mcp.invoke present',
      },
      {
        id: 'tool_audit',
        label: '4. Tool & Audit',
        status: 'pass',
        detail: `${tool} executed`,
      }
    );
    mcpResponse = {
      jsonrpc: '2.0',
      id: 1,
      result: {
        content: [
          {
            type: 'text',
            text: JSON.stringify(toolSpec.result, null, 2),
          },
        ],
        isError: false,
      },
    };
    auditEvent = {
      event: 'mcp_tool_call',
      user_sub: `entra-oid-${claims.oid.slice(0, 13)}`,
      tool_name: tool,
      latency_ms: Math.max(1.2, Number(((now() - startedAt) + 2.4).toFixed(1))),
      token_count: toolSpec.tokenCount,
      status: 'ok',
      error_type: null,
      runtime: stackMeta.runtime,
    };
  }

  const serverLatencyMs = Math.max(0, Math.round(now() - startedAt));

  return {
    status: 200,
    headers: {
      ...baseHeaders,
      'X-RateLimit-Limit': String(perIpLimit),
      'X-RateLimit-Remaining': String(ipRemaining),
    },
    jsonBody: {
      simulatedStatus,
      simulatedStatusText,
      wwwAuthenticate,
      verdict,
      stack,
      scenario,
      tool,
      runtime: stackMeta.runtime,
      sourceUrl: stackMeta.sourceUrl,
      pipeline,
      jwt: {
        header,
        claims,
        signatureVerified: verified.signatureValid,
      },
      mcpRequest,
      mcpResponse,
      auditEvent,
      kqlQuery: stackMeta.kqlQuery,
      serverLatencyMs,
      rateLimit: {
        limit: perIpLimit,
        remaining: ipRemaining,
        windowMinutes,
      },
    },
  };
}

module.exports = {
  ALLOWED_STACKS,
  ALLOWED_SCENARIOS,
  ALLOWED_TOOLS,
  signDemoJwt,
  verifyDemoJwt,
  handleMcpDemo,
};
