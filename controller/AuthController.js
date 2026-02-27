const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const {sendEmail} = require("../utils/email");
const Auth = require("../models/Auth");
const Payment = require("../models/Payment"); // Add Payment model import
const Location = require("../models/Location"); // Add Location model import
const Service = require("../models/Service"); // Add Service model import
require("dotenv").config(); // Import dotenv at the top
// REGISTER CONTROLLER
const register = async (req, res) => {
  try {
    const { name, email, phone, password, role } = req.body;

    console.log("🔹 Register request received:");
    console.log({ name, email, phone, role });

    // Validate role allowed
    const allowedRoles = ["organization_owner", "admin", "barber", "customer"];
    if (!allowedRoles.includes(role)) {
      console.error(`❌ Invalid role: ${role}`);
      return res.status(400).json({ message: `Invalid role: ${role}` });
    }
    console.log(`✅ Role validated: ${role}`);

    // Check if user already exists
    const existingUser = await Auth.findOne({ email });
    if (existingUser) {
      console.warn(`⚠️ Email already registered: ${email}`);
      return res.status(400).json({ message: "Email already registered" });
    }
    console.log(`✅ Email not registered yet: ${email}`);

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    console.log("✅ Password hashed successfully");

    // Generate 4-digit OTP
    const otp = Math.floor(1000 + Math.random() * 9000);
    const otpExpiry = Date.now() + 10 * 60 * 1000;
    console.log(`✅ OTP generated: ${otp} (expires at ${new Date(otpExpiry).toISOString()})`);

    // Create user object
    const newUser = new Auth({
      name,
      email,
      phone,
      password: hashedPassword,
      role,
      verificationOTP: otp,
      otpExpiry,
    });
    console.log("✅ New user object created");

    // Send OTP email
    const emailContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
        body { font-family: 'Roboto', Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #000000; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .footer { text-align: center; padding: 20px; color: #666; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h2>Email Verification</h2>
        </div>
        <div class="content">
          <p>Your verification code is: <strong>${otp}</strong></p>
          <p>This code will expire in 10 minutes.</p>
          <p>Please use this code to verify your email address.</p>
        </div>
        <div class="footer">
          <p>Thank you for using our service</p>
        </div>
      </div>
    </body>
    </html>
    `;
    
    try {
      await sendEmail(email, "Email Verification Code", emailContent);
      console.log(`✅ Verification email sent to: ${email}`);
    } catch (emailError) {
      console.error(`❌ Error sending verification email to ${email}:`, emailError);
      return res.status(500).json({ message: "Error sending verification email." });
    }

    // Save user to database
    await newUser.save();
    console.log("✅ New user saved to database");

    // Prepare user response without sensitive info
    const userResponse = newUser.toObject();
    delete userResponse.password;
    delete userResponse.verificationOTP;
    delete userResponse.otpExpiry;

    res.status(201).json({
      message: "Registration successful! Check your email for the verification code.",
      user: {
        ...userResponse,
        hasStripeConnect: false,
      },
    });
    console.log(`✅ Registration successful for email: ${email}`);
  } catch (error) {
    console.error("❌ Register error:", error);
    res.status(500).json({
      message: "Server error during registration",
      error: error.message,
      stack: error.stack,
    });
  }
};

//  OTP CONTROLLER
const verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;

    // Find user by email
    const user = await Auth.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    // Check if OTP is valid and not expired
    if (user.verificationOTP !== otp || Date.now() > user.otpExpiry) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Mark user as verified
    user.isVerified = true;
    user.verificationOTP = null; // Clear OTP after verification
    user.otpExpiry = null;
    await user.save();

    // Generate JWT token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET, // Make sure you have a JWT secret in your environment variables
      { expiresIn: "1h" } // You can set the expiration time as per your requirement
    );

    // Convert user to plain object and remove password
    const userObj = user.toObject();
    delete userObj.password; // Exclude the password field

    // Change _id to id
    userObj.id = userObj._id;
    delete userObj._id;

    // Send response with token and user data
    res.json({
      message: "Email verified successfully. You can now log in!",
      token,
      user: userObj, // Send the modified user object
    });
  } catch (error) {
    console.error("Error in verifyOTP:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const resendOTP = async (req, res) => {
  try {
    const { email } = req.body;

    // Find user by email
    const user = await Auth.findOne({ email });

    if (!user) return res.status(404).json({ message: "User not found" });

    // Generate new 4-digit OTP
    const newOtp = Math.floor(1000 + Math.random() * 9000);
    const newOtpExpiry = Date.now() + 10 * 60 * 1000; // OTP expires in 10 minutes

    // Update user with new OTP and expiry time
    user.verificationOTP = newOtp;
    user.otpExpiry = newOtpExpiry;
    await user.save();

    // Send OTP email
    const emailContent = `
<!DOCTYPE html>
<html>
<head>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
    body { font-family: 'Roboto', Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background-color: #000000; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background-color: #f9f9f9; }
    .footer { text-align: center; padding: 20px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h2>New Verification Code</h2>
    </div>
    <div class="content">
      <p>Your new verification code is: <strong>${newOtp}</strong></p>
      <p>This code will expire in 10 minutes.</p>
      <p>Please use this code to verify your email address.</p>
    </div>
    <div class="footer">
      <p>Thank you for using our service</p>
    </div>
  </div>
</body>
</html>
`;

await sendEmail(email, "Resend OTP - New Verification Code", emailContent);

res.status(200).json({ message: "New OTP sent successfully." });
  } catch (error) {
    console.error("Error in resendOTP:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Function to check subscription status for organization owner
const checkSubscriptionStatus = async (userId) => {
  try {
    // Find the latest payment with "paid" status for this organization owner
    const latestPayment = await Payment.findOne(
      { 
        organizationOwner: userId,
        paymentStatus: "paid"
      },
      {},
      { sort: { createdAt: -1 } }
    );

    // Return payment status
    if (latestPayment) {
      return "paid";
    } else {
      return "unpaid";
    }
  } catch (error) {
    console.error("Error checking subscription:", error);
    return "error";
  }
};

// LOGIN CONTROLLER (UPDATED TO STORE MULTIPLE TOKENS)
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await Auth.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });
    if (!user.isVerified)
      return res.status(400).json({ message: "Email not verified" });

    // Check if password is correct
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    // Create JWT token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    // Store token in the tokens array (multi-session support)
    user.tokens.push({ token });
    await user.save();

    // Check subscription status for organization owners
    let subscriptionStatus = "not_applicable";
    try {
      if (user.role === "organization_owner") {
        subscriptionStatus = await checkSubscriptionStatus(user._id);
      }
    } catch (subscriptionError) {
      console.error("Error checking subscription:", subscriptionError);
      subscriptionStatus = "error";
    }

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
      subscriptionStatus
    });
  } catch (error) {
    console.error("Error in loginUser:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// LOGOUT CONTROLLER (REMOVES ONLY CURRENT TOKEN)
const logout = async (req, res) => {
  try {
    req.user.tokens = req.user.tokens.filter((t) => t.token !== req.token);
    await req.user.save();
    res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout Error:", error);
    res.status(500).json({ message: "Server error. Please try again later." });
  }
};

// REQUEST PASSWORD RESET (SENDS RESET LINK)
const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;

    // Check if user exists
    const user = await Auth.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    // Generate a unique token
    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenExpiry = Date.now() + 10 * 60 * 1000; // Token expires in 10 minutes

    // Save token & expiry in database
    user.resetToken = resetToken;
    user.otpExpiry = resetTokenExpiry;
    await user.save();

    // Send password reset email
    const resetLink = `${process.env.BASE_URL}/NewPassword/${resetToken}`;
    const emailContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
        body { font-family: 'Roboto', Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #000000; color: white; padding: 20px; text-align: center; }
        .content { padding: 20px; background-color: #f9f9f9; }
        .footer { text-align: center; padding: 20px; color: #666; }
        a { color: #0066cc; text-decoration: none; }
        a:hover { text-decoration: underline; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h2>Password Reset</h2>
        </div>
        <div class="content">
          <p>Click the link below to reset your password:</p>
          <p><a href="${resetLink}">Reset Password</a></p>
          <p>This link expires in 10 minutes.</p>
          <p>If you did not request a password reset, please ignore this email.</p>
        </div>
        <div class="footer">
          <p>Thank you for using our service</p>
        </div>
      </div>
    </body>
    </html>
    `;
    
    await sendEmail(email, "Password Reset Link", emailContent);
    
    res.json({
      message: "Password reset link sent to email. Check your inbox.",
    });
  } catch (error) {
    console.error("Error in requestPasswordReset:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// RESET PASSWORD CONTROLLER
const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { newPassword } = req.body;

    // Find user by reset token
    const user = await Auth.findOne({
      resetToken: token,
      otpExpiry: { $gt: Date.now() },
    });
    if (!user)
      return res.status(400).json({ message: "Invalid or expired reset link" });

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update user password & clear reset token
    user.password = hashedPassword;
    user.resetToken = null;
    user.otpExpiry = null;
    await user.save();

    res.json({
      message:
        "Password reset successful. You can now log in with your new password.",
      role: user.role, // Add the user's role to the response
    });
  } catch (error) {
    console.error("Error in resetPassword:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const updatePersonalInfo = async (req, res) => {
  try {
    const { name, phone, image, password } = req.body;
    const organizationOwner = req.user; // Get organization owner from authenticated user
    // Ensure the user exists
    if (!organizationOwner) {
      return res.status(404).json({ message: "Organization Owner not found" });
    }

    // Update the fields only if they are provided
    organizationOwner.name = name || organizationOwner.name;
    organizationOwner.phone = phone || organizationOwner.phone;
    organizationOwner.image = image || organizationOwner.image;

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10); // Hash the new password
      organizationOwner.password = hashedPassword;
    }

    // Save the updated information
    await organizationOwner.save();

    res.json({
      message: "Personal information updated successfully",
      user: {
        name: organizationOwner.name,
        phone: organizationOwner.phone,
        image: organizationOwner.image,
      },
    });
  } catch (error) {
    console.error("Error in updatePersonalInfo:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const updatePersonalInfoFromSuperAdmin = async (req, res) => {
  try {
    const { name, phone, image, password, organizationOwnerId } = req.body;
    // const organizationOwner = req.user; // Get organization owner from authenticated user
    const organizationOwner = await Auth.findById(organizationOwnerId);

    // Ensure the user exists
    if (!organizationOwner) {
      return res.status(404).json({ message: "Organization Owner not found" });
    }

    // Update the fields only if they are provided
    organizationOwner.name = name || organizationOwner.name;
    organizationOwner.phone = phone || organizationOwner.phone;
    organizationOwner.image = image || organizationOwner.image;

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10); // Hash the new password
      organizationOwner.password = hashedPassword;
    }

    // Save the updated information
    await organizationOwner.save();

    res.json({
      message: "Personal information updated successfully",
      user: {
        name: organizationOwner.name,
        phone: organizationOwner.phone,
        image: organizationOwner.image,
      },
    });
  } catch (error) {
    console.error("Error in updatePersonalInfo:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const deleteUser = async (req, res) => {
  try {
    const user = req.user; // Get the authenticated user from `req.user` (set by `auth` middleware)

    // If the user is not found, return a 404 error
    if (!user) {
      return res.status(404).json({ message: "user not found" });
    }

    // Delete the authenticated user (barber/admin)
    await user.deleteOne();

    res.json({ message: "Your account has been successfully deleted." });
  } catch (error) {
    console.error("Error in deleteOwnAccount:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const deleteUserByOwner = async (req, res) => {
  try {
    const user = req.params.user; 

    const userToDelete = await Auth.findById(user);
    if (!userToDelete) {
      return res.status(404).json({ message: "User not found" });
    }
   

    // Delete the authenticated user (barber/admin)
    await userToDelete.deleteOne();

    res.json({ message: "Your account has been successfully deleted." });
  } catch (error) {
    console.error("Error in deleteOwnAccount:", error);
    res.status(500).json({ message: "Server error" });
  }
};


const getAllOrganizationOwners = async (req, res) => {
  try {
    const organizationOwners = await Auth.find({
      role: "organization_owner",
    }).select('-tokens');  // Excluding the 'tokens' field from the response;

    const ownersWithLocationsAndSubscription = await Promise.all(
      organizationOwners.map(async (owner) => {
        const locations = await Location.find({ createdBy: owner._id })
          .select('name address  googleLink');
        const services = await Service.find({ createdBy: owner._id }).select('name price');

        const ownerObj = owner.toObject();
        ownerObj.locations = locations;
        ownerObj.services = services;

        try {
          ownerObj.subscriptionStatus = await checkSubscriptionStatus(owner._id);
        } catch (subscriptionError) {
          console.error(`Error checking subscription for owner ${owner._id}:`, subscriptionError);
          ownerObj.subscriptionStatus = "error";
        }

        return ownerObj;
      })
    );

    res.json(ownersWithLocationsAndSubscription);
  } catch (error) {
    console.error("Error in getAllOrganizationOwners:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getOrganizationOwner = async (req, res) => {
  try {
    const ownerId = req.params.ownerId;

    const organizationOwner = await Auth.findById(ownerId).select('-tokens');
    if (!organizationOwner) {
      return res.status(404).json({ message: "Organization owner not found" });
    }

    const locations = await Location.find({ createdBy: ownerId }).select('name address');
    const services = await Service.find({ createdBy: ownerId }).select('name price');

    const response = organizationOwner.toObject();
    response.locations = locations;
    response.services = services;

    // Add subscription status
    try {
      response.subscriptionStatus = await checkSubscriptionStatus(ownerId);
    } catch (subscriptionError) {
      console.error("Error checking subscription:", subscriptionError);
      response.subscriptionStatus = "error";
    }

    res.status(200).json(response);
  } catch (error) {
    console.error("Error in getOrganizationOwnerById:", error);
    res.status(500).json({ message: "Server error" });
  }
};


const updateEmailPreferences = async (req, res) => {
  try {
    const userId = req.user._id;
    const { enabled } = req.body;

    // Validate input
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ message: "Enabled must be a boolean value" });
    }

    const user = await Auth.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Update email notifications setting
    user.emailNotificationsEnabled = enabled;
    await user.save();

    res.json({
      message: "Email notification preferences updated successfully",
      emailNotificationsEnabled: user.emailNotificationsEnabled
    });
  } catch (error) {
    console.error("Error in updateEmailPreferences:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const getEmailPreferences = async (req, res) => {
  try {
    const userId = req.user._id; // Use authenticated user ID from auth middleware

    const user = await Auth.findById(userId).select("emailNotificationsEnabled");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      emailNotificationsEnabled: user.emailNotificationsEnabled,
    });
  } catch (error) {
    console.error("Error in getEmailPreferences:", error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  register,
  login,
  verifyOTP,
  requestPasswordReset,
  resetPassword,
  resendOTP,
  deleteUser,
  deleteUserByOwner,
  updatePersonalInfo,
  logout,
  getAllOrganizationOwners,
  getOrganizationOwner,
  updatePersonalInfoFromSuperAdmin,
  updateEmailPreferences,
  getEmailPreferences
};
