const express = require("express");
const router = express.Router();
const {
    getSubscriptionsForAdmin,
    getOrganizationTransactions,
    getTransactionStats,
    getTransactionById,
    getAdminOrganizationTransactions,
    getOrganizationTransactionsWithDetails
  }= require("../controller/TransactionController");
const roleMiddleware = require("../middleware/Role");
const auth = require("../middleware/Auth");



// Get all subscription transactions (super admin only)
router.get("/admin-transactions",auth,roleMiddleware(["superadmin"]),getSubscriptionsForAdmin);

// Get organization transactions (for organization owner)
router.get("/organization-transactions",auth,roleMiddleware(["organization_owner", "superadmin","admin"]),getOrganizationTransactions);

// Get admin's organization transactions (admin only - restricted to their org)
router.get("/admin-organization-transactions",auth,roleMiddleware(["admin"]),getAdminOrganizationTransactions);

// Get transaction statistics
router.get("/admin-stats",auth,roleMiddleware(["superadmin"]),getTransactionStats);

// Get transaction by ID - Fix the path
router.get("/transactions/:transactionId",auth,getTransactionById);

// Get organization transactions with details (for organization owner)
router.get("/organization-transactions-details", auth, roleMiddleware(["organization_owner", "superadmin"]), getOrganizationTransactionsWithDetails);

module.exports = router; 