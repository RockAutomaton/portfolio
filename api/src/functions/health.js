'use strict';

const { app } = require('@azure/functions');
const { TableClient } = require('@azure/data-tables');
const { handleHealthCheck } = require('../healthHandler.js');

const STORAGE_TIMEOUT_MS = 2500;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Storage probe timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

app.http('health', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'health',
  handler: async () => {
    const config = {
      connectionString: process.env.COMMUNICATION_SERVICES_CONNECTION_STRING,
      senderAddress: process.env.ACS_SENDER_ADDRESS,
      recipientEmail: process.env.CONTACT_RECIPIENT_EMAIL,
      storageConnectionString: process.env.CONTACT_LEADS_STORAGE_CONNECTION_STRING,
      tableName: process.env.CONTACT_LEADS_TABLE_NAME || 'contactleads',
    };

    const checkStorage = config.storageConnectionString
      ? async () => {
          const tableClient = TableClient.fromConnectionString(
            config.storageConnectionString,
            config.tableName
          );
          const probe = tableClient
            .listEntities({ queryOptions: { top: 1 } })
            .byPage({ maxPageSize: 1 })
            .next();
          await withTimeout(probe, STORAGE_TIMEOUT_MS);
        }
      : undefined;

    return handleHealthCheck({ config, checkStorage });
  },
});
