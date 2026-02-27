const express = require('express');
const router = express.Router();
const { getSettings, updateSettings } = require('../controller/SettingsController');
const auth = require('../middleware/Auth');
const roleMiddleware = require('../middleware/Role');

// Public route for getting organization settings
router.get('/get-months/:organizationOwnerId', getSettings);

// Protected route for updating organization settings
router.put('/update-months/:organizationOwnerId', auth, updateSettings);

// // Legacy routes (kept for backward compatibility)
// router.get('/get-months', getSettings);
// router.put('/update-months', auth, updateSettings);

module.exports = router;
