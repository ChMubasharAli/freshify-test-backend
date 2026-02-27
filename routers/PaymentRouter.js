const express = require('express');
const router = express.Router();
const { 
  subscribe, 
  subscriptionSuccess, 
  cancelSubscription, 
  handleWebhook,
  createCustomerPayment,
  paymentSuccess,
  invoice,
  downloadCustomerReceipt,
  customerPaymentReceipts
  
} = require('../controller/PaymentController');
const auth = require('../middleware/Auth');
const roleMiddleware = require('../middleware/Role');

// Subscription routes
router.post("/subscribe",auth, subscribe);
router.get("/success", subscriptionSuccess);
router.post("/cancel-subscription", auth, roleMiddleware(["organization_owner"]), cancelSubscription);
router.get("/invoices", invoice);

// Customer payment route
router.post("/customer-payment", createCustomerPayment);
router.post("/payment-success", paymentSuccess); 
router.post("/download-customer-receipt/:paymentId", auth ,downloadCustomerReceipt);
router.get("/customer-payment-receipts",auth, customerPaymentReceipts);

// Webhook route
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  handleWebhook
);

module.exports = router;
