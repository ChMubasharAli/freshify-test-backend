const express = require('express');
const router = express.Router();
const { createLocation, getLocations, getLocationById, getLocationsByOwner, updateLocation, deleteLocation, createLocationBySuperAdmin } = require('../controller/LocationController');
const auth = require('../middleware/Auth');
const roleMiddleware = require('../middleware/Role');

// Fix: Remove square brackets and use parentheses for function calls
router.post('/create-location', auth, roleMiddleware(["organization_owner","admin"]), createLocation);
router.post('/create-location-by-superadmin', auth, createLocationBySuperAdmin);
router.get('/get-locations', auth, roleMiddleware(["superadmin","organization_owner","admin"]),getLocations);
router.get('/get-location/:id', auth,roleMiddleware(["superadmin","organization_owner","admin"]), getLocationById);
router.get('/get-locations-by-owner/:ownerId', auth, roleMiddleware(["superadmin","organization_owner","admin","customer"]), getLocationsByOwner);
router.patch('/update-location/:id', auth, roleMiddleware(["superadmin","organization_owner","admin"]), updateLocation);
router.delete('/delete-location/:id', auth, roleMiddleware(["superadmin","organization_owner"]), deleteLocation);

// Public route - no authentication required
router.get('/public/locations/:ownerId', getLocationsByOwner);

module.exports = router;