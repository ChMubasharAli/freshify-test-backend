const express = require('express');
const router = express.Router();
const { 
  createConnectAccount,
  getConnectAccountStatus,
  refreshConnectAccountLink,
  handleConnectWebhook,
  handleConnectSuccess,
  getPayoutPageLink,
  getAccountSettingsLink
} = require('../controller/StripeConnectController');
const auth = require('../middleware/Auth');
const roleMiddleware = require('../middleware/Role');

// Stripe Connect routes
router.post("/connect/create", auth, roleMiddleware("organization_owner"), createConnectAccount);
router.get("/connect/status", auth, roleMiddleware("organization_owner"), getConnectAccountStatus);
router.get("/connect/payout",auth,roleMiddleware("organization_owner"),getPayoutPageLink);
router.get("/connect/account-settings", auth, getAccountSettingsLink);

// The refresh endpoint can be accessed both from API and directly from browser
// When called from browser during Stripe redirect, there's no auth
router.get("/connect/refresh", refreshConnectAccountLink);

// Success endpoint for handling redirects after successful onboarding
router.get("/connect/success", handleConnectSuccess);

// For authenticated API requests, use this route
router.get("/connect/refresh-link", auth, roleMiddleware("organization_owner"), refreshConnectAccountLink);

// The webhook route is handled in index.js with the raw body parser

module.exports = router; 