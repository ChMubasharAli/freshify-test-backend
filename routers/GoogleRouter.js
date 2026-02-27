const express = require("express");
const router = express.Router();
const auth = require("../middleware/Auth");

const {
  googleAuth,
  googleCallback,
  createEvent,
  updateEvent,
  deleteEvent,
  checkGoogleAuth,
  disconnectGoogle
} = require('../controller/GoogleController');

// Public routes
router.get("/auth/google/callback", googleCallback); // Google callback URL

// Protected routes (require authentication)
router.get("/auth/google", auth, googleAuth); // Redirect to Google for authentication
router.get("/google/check-auth", auth, checkGoogleAuth); // Check if Google Calendar is enabled
router.post("/google/disconnect", auth, disconnectGoogle); // Disconnect Google account

module.exports = router;