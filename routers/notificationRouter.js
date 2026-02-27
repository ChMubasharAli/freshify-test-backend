const express = require("express");
const router = express.Router();
const auth = require("../middleware/Auth");
const {
  getNotifications,
  markAsRead,
  getUnreadCount,
  markAllAsRead
} = require("../controller/NotificationController");

// Get user notifications
router.get("/notifications", auth, getNotifications);

// Get unread count
router.get("/notifications/unread-count", auth, getUnreadCount);

// Mark notification as read
router.patch("/notifications/:id/read", auth, markAsRead);

//Mark all notification as read
router.patch("/notification/read-all",auth,markAllAsRead)

module.exports = router; 