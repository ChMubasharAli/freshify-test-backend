const express = require("express");
const {
  inviteUser,
  getAllUsers,
  getUserById,
  getUsersByOrganization,
  updateUser,
  deleteUser,
  setPassword,
  loginUser,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  deleteAccount,
  getBarbers,
  getBarbersbyLocation,
  inviteUserBySuperAdmin,
  getServicesByBarberId,
  getPublicLocationsByOwner,
  getPublicBarbersByLocation,
  getPublicServicesByBarber,
  updateEmailPreferences,
  getEmailPreferences
} = require("../controller/UserController");
const auth = require("../middleware/Auth");
const roleMiddleware = require("../middleware/Role");
const {
  dashboard, 
  adminDashboard, 
  getMostSoldService, 
  getAdminMostSoldService,
  getLocationTopPerformers,
  getOrganizationTopPerformers
} = require("../controller/Dashboard");
const router = express.Router();

// Organization Owner can create Barbers/Admins
router.post(
  "/invite-user",
  auth,
  roleMiddleware(["organization_owner","admin"]),
  inviteUser
);
router.post(
  "/invite-user-by-superadmin",
  auth,
  inviteUserBySuperAdmin
);

// Set Password for Invited Users (Barbers & Admins)
router.post("/set-password", setPassword);

// Admin & Organization Owner can view all users
router.get(
  "/get-users",
  auth,
  roleMiddleware(["superadmin","organization_owner","admin"]),
  getAllUsers
);

// Admin & Organization Owner can view a user by ID
router.get(
  "/get-user/:id",
  auth,
  roleMiddleware(["superadmin","organization_owner"]),
  getUserById
);
router.get(
  "/get-users-by-owner/:ownerId",
  auth,
  roleMiddleware(["superadmin","organization_owner", "admin"]),
  getUsersByOrganization
);

// Route to get barbers created by an admin or organization owner
router.get(
  "/get-barbers",  
  auth,  
  roleMiddleware(["superadmin","organization_owner", "admin"]), 
  getBarbers
);

router.get(
  "/get-barbers-by-location/:locationId",  
  getBarbersbyLocation
);

// Organization Owner can update Barbers/Admins
router.patch(
  "/update-user/:id",
  auth,
  roleMiddleware(["superadmin","organization_owner", "barber", "admin"]),
  updateUser
);

// Organization Owner can delete Barbers/Admins
router.delete(
  "/delete-user/:id",
  auth,
  roleMiddleware(["superadmin","organization_owner", "barber", "admin"]),
  deleteUser
);
router.delete("/delete-account", auth, deleteAccount);

// Login for Admin & Barber
router.post("/login-user", loginUser);

// Logout for Admin & Barber (Authenticated Users)
router.post("/logout-user", auth, logoutUser);

// Forgot Password (Request Reset Link)
router.post("/forgot-password-user", requestPasswordReset);

// Reset Password using Token
router.post("/reset-password-user/:token", resetPassword);
router.get("/dashboard/:id", auth, roleMiddleware(["organization_owner"]), dashboard);
router.get("/dashboard/admin/:id/:locationId", auth, roleMiddleware(["admin"]), adminDashboard);

router.get(
  "/get-services-by-barber/:barberId",
  getServicesByBarberId
);

// Public routes (no authentication required)
router.get('/public/locations/:ownerId', getPublicLocationsByOwner);
router.get('/public/barbers/location/:locationId', getPublicBarbersByLocation);
router.get('/public/services/barber/:barberId', getPublicServicesByBarber);

// Public routes - no authentication required
router.get('/public/barbers/location/:locationId', getBarbersbyLocation);
router.get('/public/services/barber/:barberId', getServicesByBarberId);

// Most sold service routes
router.get("/most-sold-service/:id", auth, roleMiddleware(["organization_owner"]), getMostSoldService);
router.get("/most-sold-service/admin/:id/:locationId", auth, roleMiddleware(["admin"]), getAdminMostSoldService);

// Top performers routes
router.get("/top-performers/:id", auth, roleMiddleware(["organization_owner"]), getOrganizationTopPerformers);
router.get("/top-performers/admin/:id/:locationId", auth, roleMiddleware(["admin"]), getLocationTopPerformers);

// Email notification preferences with userId in params
router.get("/users/:userId/email-preferences", auth, getEmailPreferences);
router.patch("/users/:userId/email-preferences", auth, updateEmailPreferences);
module.exports = router;
