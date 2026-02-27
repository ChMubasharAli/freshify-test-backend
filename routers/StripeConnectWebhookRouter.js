const express = require('express');
const router = express.Router();
const { handleWebhook } = require('../controller/StripeConnectWebhookController');

// Webhook endpoint for Connect events - no auth required as it's called by Stripe
router.post("/", handleWebhook);

module.exports = router; 