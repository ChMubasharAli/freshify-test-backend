const express = require("express");
const router = express.Router();
const auth = require("../middleware/Auth");
const roleMiddleware = require("../middleware/Role");
const {
  createPlan,
  updatePlan,
  getAllPlans,
  getPlan,
} = require("../controller/SubscriptionPlanController");

// Protected routes - only accessible by super admin
router.post(
  "/subscription-plans",
  auth,
  roleMiddleware("superadmin"),
  createPlan
);
router.put(
  "/subscription-plans/:id",
  auth,
  roleMiddleware("superadmin"),
  updatePlan
);

// These routes can be accessed by all authenticated users
router.get("/subscription-plans", auth, getAllPlans);
router.get("/subscription-plans/:id", auth, getPlan);

module.exports = router;
