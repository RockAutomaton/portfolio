'use strict';

const crypto = require('node:crypto');
const { app } = require('@azure/functions');
const { EmailClient } = require('@azure/communication-email');
const { TableClient } = require('@azure/data-tables');
const {
  createRateLimiter,
  createTableRateLimiter,
  handleContactSubmission,
  normalizeClientIp,
} = require('../contactHandler.js');

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 5;
const fallbackRateLimiter = createRateLimiter({ windowMs: WINDOW_MS, maxRequests: MAX_REQUESTS });

function getClientId(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return normalizeClientIp(forwarded);
  }
  return request.headers.get('x-ms-client-principal-id') || 'unknown';
}

app.http('contact', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'contact',
  handler: async (request, context) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return {
        status: 400,
        jsonBody: { error: 'Invalid JSON request body.' },
      };
    }

    const config = {
      connectionString: process.env.COMMUNICATION_SERVICES_CONNECTION_STRING,
      senderAddress: process.env.ACS_SENDER_ADDRESS,
      recipientEmail: process.env.CONTACT_RECIPIENT_EMAIL,
      storageConnectionString: process.env.CONTACT_LEADS_STORAGE_CONNECTION_STRING,
      tableName: process.env.CONTACT_LEADS_TABLE_NAME || 'contactleads',
      rateLimitTableName: process.env.CONTACT_RATE_LIMIT_TABLE_NAME || 'ratelimits',
      enableAutoReply: process.env.ENABLE_AUTO_REPLY !== 'false',
    };

    const rateLimiter = config.storageConnectionString
      ? createTableRateLimiter({
          tableClient: TableClient.fromConnectionString(
            config.storageConnectionString,
            config.rateLimitTableName
          ),
          windowMs: WINDOW_MS,
          maxRequests: MAX_REQUESTS,
          fallbackLimiter: fallbackRateLimiter,
          log: (msg) => context.warn(msg),
        })
      : fallbackRateLimiter;

    const storeLead = config.storageConnectionString
      ? async (lead) => {
          const tableClient = TableClient.fromConnectionString(
            config.storageConnectionString,
            config.tableName
          );
          const partitionKey = lead.submittedAt.slice(0, 7);
          const rowKey = `${Date.now()}-${crypto.randomUUID()}`;
          await tableClient.createEntity({
            partitionKey,
            rowKey,
            name: lead.name,
            email: lead.email,
            offer: lead.offer,
            message: lead.message,
            submittedAt: lead.submittedAt,
          });
        }
      : undefined;

    const emailClient = config.connectionString ? new EmailClient(config.connectionString) : null;
    const sendEmail = async (emailMessage) => {
      const poller = await emailClient.beginSend(emailMessage);
      const response = await poller.pollUntilDone();
      if (response.status && response.status !== 'Succeeded') {
        throw new Error(`Delivery status: ${response.status}`);
      }
    };

    return handleContactSubmission({
      body,
      config,
      rateLimiter,
      clientId: getClientId(request),
      storeLead,
      sendEmail,
      log: (msg) => context.error(msg),
    });
  },
});
