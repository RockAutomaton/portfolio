'use strict';

const { app } = require('@azure/functions');
const { EmailClient } = require('@azure/communication-email');
const { handleContactSubmission } = require('../contactHandler.js');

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
    };

    const result = await handleContactSubmission({
      body,
      config,
      sendEmail: async (emailMessage) => {
        const client = new EmailClient(config.connectionString);
        const poller = await client.beginSend(emailMessage);
        const response = await poller.pollUntilDone();
        if (response.status && response.status !== 'Succeeded') {
          throw new Error(`Delivery status: ${response.status}`);
        }
      },
      log: (msg) => context.error(msg),
    });

    return result;
  },
});
