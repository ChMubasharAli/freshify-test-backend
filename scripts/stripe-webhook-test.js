/**
 * This script helps test Stripe Connect webhooks locally.
 * 
 * Usage:
 * 1. Install the Stripe CLI: https://stripe.com/docs/stripe-cli
 * 2. Run this script with: node scripts/stripe-webhook-test.js
 * 3. In a separate terminal, trigger test events:
 *    stripe trigger account.updated
 */

require('dotenv').config();
const express = require('express');
const app = express();
const PORT = 3456;

// Import the webhook controller
const { handleWebhook } = require('../controller/StripeConnectWebhookController');

// Raw body parsing for webhooks
app.post('/webhook', express.raw({ type: 'application/json' }), handleWebhook);

// Start the server
app.listen(PORT, () => {
  console.log(`
  ┌───────────────────────────────────────────────────┐
  │                                                   │
  │   Stripe Connect Webhook Test Server              │
  │                                                   │
  │   Listening on port ${PORT}                         │
  │                                                   │
  │   Run these commands in a separate terminal:      │
  │                                                   │
  │   1. stripe listen --forward-to localhost:${PORT}/webhook │
  │                                                   │
  │   2. stripe trigger account.updated              │
  │      stripe trigger account.application.authorized│
  │      stripe trigger capability.updated           │
  │                                                   │
  └───────────────────────────────────────────────────┘
  `);
}); 