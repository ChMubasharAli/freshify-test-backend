const express = require('express');
const router = express.Router();
const { register, login, verifyOTP, updatePersonalInfoFromSuperAdmin, requestPasswordReset, resetPassword,resendOTP,logout,updatePersonalInfo ,deleteUser,getAllOrganizationOwners
    ,getOrganizationOwner, deleteUserByOwner, updateEmailPreferences,getEmailPreferences
} = require('../controller/AuthController');
const auth = require('../middleware/Auth');
const role= require('../middleware/Role');
// Registration and OTP verification
router.post('/register', register);
router.post('/verify-otp', verifyOTP);
router.post("/resend-otp", resendOTP);

// Login and logout
router.post('/login', login);
router.post('/logout', auth, logout);

// Password reset endpoints
router.post('/forgot-password', requestPasswordReset);
router.post('/reset-password/:token', resetPassword);

router.patch('/update-info', auth, updatePersonalInfo);  // Using PATCH to update user info

// Email notification preferences
router.patch('/email-preferences', auth, updateEmailPreferences);
router.get('/email-preferences', auth, getEmailPreferences);

// ✅ Route for deleting the organization
router.delete('/delete-organization', auth, deleteUser);  // Using DELETE to remove organization

router.delete('/delete-organizationbyowner/:user', auth, deleteUserByOwner);  // Using DELETE to remove organization

router.get("/get-organizationowners", getAllOrganizationOwners);

router.get("/get-organizationowner/:ownerId", getOrganizationOwner);


router.patch('/update-infoadmin/', auth,  updatePersonalInfoFromSuperAdmin);  // Using PATCH to update user info


module.exports = router;
