const crypto = require("crypto");
const bcrypt = require("bcrypt");
const User = require("../models/User");
const {sendEmail} = require("../utils/email");
const jwt = require("jsonwebtoken");
require("dotenv").config();
const Unavailability = require('../models/BarberUnavailability');
const Location = require('../models/Location');
//Invite Barber/Admin (Only Organization Owner)
const inviteUser = async (req, res) => {
  try {
    const { name, email, role, location, services, image, phone } = req.body;

    // ✅ Only allow barbers and admins to be invited
    if (!["barber", "admin"].includes(role)) {
      return res.status(400).json({
        message:
          "Invalid role. Organization owners can only invite barbers and admins.",
      });
    }

    // Check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    // Generate a secure token
    const invitationToken = crypto.randomBytes(32).toString("hex");
    const tokenExpiry = Date.now() + 24 * 60 * 60 * 1000; // Token expires in 24 hours

    // Create user without password
    const newUser = new User({
      name,
      email,
      role,
      location,
      services,
      createdBy: req.user.createdBy || req.user._id,
      invitationToken,
      image,
      phone,
      tokenExpiry,
    });

    // Send email with invitation link
const invitationLink = `${process.env.BASE_URL}/OrganizationOwnerSentPassword/${invitationToken}`;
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
      <h2>You're Invited!</h2>
    </div>
    <div class="content">
      <p>Hello ${name},</p>
      <p>Your organization has invited you to join as a ${role}. Click the link below to set your password:</p>
      <p><a href="${invitationLink}">Set Your Password</a></p>
      <p>This link expires in 24 hours.</p>
      <p>If you did not expect this invitation, please ignore this email.</p>
    </div>
    <div class="footer">
      <p>Thank you for joining our platform</p>
    </div>
  </div>
</body>
</html>
`;

try {
  await sendEmail(email, "You're Invited - Set Your Password", emailContent);
} catch (emailError) {
      // Handle email failure
      return res.status(500).json({ message: "Error sending invitation email." });
    }

    // If email is sent successfully, save the user in the database
    await newUser.save();

    // Send response with message and user data
    res.status(201).json({
      message: "Invitation sent successfully. Check your email.",
      user: newUser,
    });
  } catch (error) {
    console.error("Error in inviteUser:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const inviteUserBySuperAdmin = async (req, res) => {
  try {
    const { name, email, role, location, services, image, phone ,organizationOwnerId} = req.body;

    // ✅ Only allow barbers and admins to be invited
    if (!["barber", "admin"].includes(role)) {
      return res.status(400).json({
        message:
          "Invalid role. Organization owners can only invite barbers and admins.",
      });
    }

    // Check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    // Generate a secure token
    const invitationToken = crypto.randomBytes(32).toString("hex");
    const tokenExpiry = Date.now() + 24 * 60 * 60 * 1000; // Token expires in 24 hours

    // Create user without password
    const newUser = new User({
      name,
      email,
      role,
      location,
      services,
      createdBy: organizationOwnerId,
      invitationToken,
      image,
      phone,
      tokenExpiry,
    });

    const invitationLink = `${process.env.BASE_URL}/OrganizationOwnerSentPassword/${invitationToken}`;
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
          <h2>You're Invited!</h2>
        </div>
        <div class="content">
          <p>Hello ${name},</p>
          <p>Your organization has invited you to join as a ${role}. Click the link below to set your password:</p>
          <p><a href="${invitationLink}">Set Your Password</a></p>
          <p>This link expires in 24 hours.</p>
          <p>If you did not expect this invitation, please ignore this email.</p>
        </div>
        <div class="footer">
          <p>Thank you for joining our platform</p>
        </div>
      </div>
    </body>
    </html>
    `;
    
    try {
      await sendEmail(email, "You're Invited - Set Your Password", emailContent);
    } catch (emailError) {
      // Handle email failure
      return res.status(500).json({ message: "Error sending invitation email." });
    }

    // If email is sent successfully, save the user in the database
    await newUser.save();

    // Send response with message and user data
    res.status(201).json({
      message: "Invitation sent successfully. Check your email.",
      user: newUser,
    });
  } catch (error) {
    console.error("Error in inviteUser:", error);
    res.status(500).json({ message: "Server error" });
  }
};

//Get All Users (Admins & Organization Owners)
const getAllUsers = async (req, res) => {
  try {
    const users = await User.find()
      .populate("location", "name address")
      .populate("services", "name category");
    res.json(users);
  } catch (error) {
    console.error("Error in getAllUsers:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Modified for public access
const getUsersByOrganization = async (req, res) => {
  try {
    const { ownerId } = req.params;

     // Find all users created by this organization owner
     const users = await User.find({ createdBy: ownerId })
       .populate("location", "name address")
       .populate("services", "name category");

    res.status(200).json(users);
  } catch (error) {
    console.error("Error in getUsersByOrganization:", error);
    res.status(500).json({ message: "Server error" });
  }
};
//Get User by ID (Admins & Organization Owners)
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id)
      .populate("location", "name address")
      .populate("services", "name category");
    if (!user) return res.status(404).json({ message: "User not found" });

    res.json(user);
  } catch (error) {
    console.error("Error in getUserById:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getBarbers= async (req, res) => {
  try {
    // If `req.user._id` is the admin or organization owner, use it to find the barbers they created.
    const creatorId = req.user.createdBy || req.user._id;

    // Find all barbers created by this user (admin or organization owner)
    const barbers = await User.find({
      role: "barber",  // Only fetch users with role "barber"
      createdBy: creatorId,  // Match the creatorId (admin/organization owner)
    })
      .populate("location", "name address")  // Optionally populate location
      .populate("services", "name category");  // Optionally populate services

    if (barbers.length === 0) {
      return res.status(404).json({ message: "No barbers found created by you" });
    }

    res.status(200).json(barbers);
  } catch (error) {
    console.error("Error in getBarbersCreatedByAdminOrOwner:", error);
    res.status(500).json({ message: "Server error" });
  }
}; 

// Modified for public access
const getBarbersbyLocation = async (req, res) => {
  try {
    const { locationId } = req.params;
    const barbers = await User.find({ role: "barber", location: locationId })
      .populate("location", "name address")
      .populate("services", "name category")
      .select("name email services location"); // Only return necessary fields

    if (!barbers.length) {
      return res.status(404).json({ message: "No barbers found for this location" });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const barberIds = barbers.map((b) => b._id);
    const unavailabilities = await Unavailability.find({
      professionalId: { $in: barberIds },
      date: { $gte: today },
    }).select("professionalId date startTime endTime");

    const barbersWithAvailability = barbers.map(barber => {
      const unavails = unavailabilities.filter((u) => u.professionalId.equals(barber._id));

      const isDayAvailable = (date, unavails) => {
        const dayUnavails = unavails.filter((u) => new Date(u.date).setHours(0, 0, 0, 0) === date.getTime());
        if (!dayUnavails.length) return true;

        const booked = dayUnavails.map((u) => ({
          start: parseInt(u.startTime.split(":")[0]) * 60 + parseInt(u.startTime.split(":")[1]),
          end: parseInt(u.endTime.split(":")[0]) * 60 + parseInt(u.endTime.split(":")[1]),
        }));

        let lastEnd = 9 * 60; // 09:00
        for (const slot of booked.sort((a, b) => a.start - b.start)) {
          if (slot.start > lastEnd) return true;
          lastEnd = Math.max(lastEnd, slot.end);
        }
        return lastEnd < 17 * 60; // Before 17:00
      };

      let availability = "today";
      if (!isDayAvailable(today, unavails)) {
        if (!isDayAvailable(tomorrow, unavails)) {
          let nextDate = new Date(tomorrow);
          nextDate.setDate(nextDate.getDate() + 1);
          for (let i = 0; i < 30; i++) {
            if (isDayAvailable(nextDate, unavails)) {
              availability = nextDate.toISOString().split("T")[0];
              break;
            }
            nextDate.setDate(nextDate.getDate() + 1);
          }
          if (availability === "today") availability = "Not available soon";
        } else {
          availability = "tomorrow";
        }
      }

      return { 
        ...barber.toObject(),
        availability,
      };
    });

    res.status(200).json(barbersWithAvailability);
  } catch (error) {
    console.error("Error in getBarbersbyLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Modified for public access
const getServicesByBarberId = async (req, res) => {
  try {
    const { barberId } = req.params;

    const barber = await User.findById(barberId)
      .populate("services", "name category description price duration")
      .populate("location", "name address")
      .select("services"); // Only return necessary fields

    if (!barber) {
      return res.status(404).json({ message: "Barber not found" });
    }

    if (!barber.services || barber.services.length === 0) {
      return res.status(404).json({ message: "No services found for this barber." });
    }

    res.status(200).json(barber.services);
  } catch (error) {
    console.error("Error in getServicesByBarberId:", error);
    res.status(500).json({ message: "Server error" });
  }
};

//Update Barber/Admin (Only Organization Owner)
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, location, services } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.name = name || user.name;
    user.email = email || user.email;
    user.location = location || user.location;
    user.services = services || user.services;

    await user.save();
    res.json({ message: "User updated successfully", user });
  } catch (error) {
    console.error("Error in updateUser:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Delete Barber/Admin (Only Organization Owner)
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    await user.deleteOne();
    res.json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("Error in deleteUser:", error);
    res.status(500).json({ message: "Server error" });
  }
};
// LOGIN CONTROLLER
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user and populate location details
    const user = await User.findOne({
      email,
      role: { $in: ["admin", "barber"] },
    }).populate({
      path: "location",
      select: "name address"
    }).populate({
      path: "createdBy",
      model: "Auth",
      select: "_id"
    });

    if (!user) return res.status(404).json({ message: "User not found" });

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(400).json({ message: "Invalid credentials" });

    // Generate JWT token
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone || null,
        location: user.location || null,
        organizationOwnerId: user.createdBy || null,
      },
    });
  } catch (error) {
    console.error("Error in loginUser:", error);
    res.status(500).json({ message: "Server error" });
  }
};


//LOGOUT CONTROLLER (Removes only the current token)
const logoutUser = async (req, res) => {
  try {
    req.user.tokens = req.user.tokens.filter((t) => t.token !== req.token);
    await req.user.save();
    res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout Error:", error);
    res.status(500).json({ message: "Server error. Please try again later." });
  }
};

//REQUEST PASSWORD RESET (Sends Reset Link)
const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;

    // Find user (admin/barber)
    const user = await User.findOne({
      email,
      role: { $in: ["admin", "barber"] },
    });
    if (!user) return res.status(404).json({ message: "User not found" });

    // Generate a secure reset token
    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenExpiry = Date.now() + 10 * 60 * 1000; // Token expires in 10 minutes

    // Save token & expiry in the database
    user.resetToken = resetToken;
    user.tokenExpiry = resetTokenExpiry;
    await user.save();

    // Send password reset email
    const resetLink = `${process.env.BASE_URL}/OrganizationOwnerUserNewPassword/${resetToken}`;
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
      <p>Thank you for using our platform</p>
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

//RESET PASSWORD CONTROLLER

const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { newPassword } = req.body;

    console.log("Received token:", token);

    // Find user by reset token & check if token is still valid
    const user = await User.findOne({
      resetToken: token,
      tokenExpiry: { $gt: Date.now() }, // Ensures token is not expired
    });

    console.log("User found:", user);

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired reset link" });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update user password & remove reset token
    user.password = hashedPassword;
    user.resetToken = null;
    user.tokenExpiry = null;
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

//SET PASSWORD FOR INVITED USERS
const setPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    // Find user by invitation token
    const user = await User.findOne({
      invitationToken: token,
      tokenExpiry: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired token." });
    }

    // Hash the new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update user with new password & remove the token
    user.password = hashedPassword;
    user.invitationToken = null;
    user.tokenExpiry = null;
    await user.save();

    res
      .status(200)
      .json({ message: "Password set successfully. You can now log in." });
  } catch (error) {
    console.error("Error in setPassword:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const deleteAccount = async (req, res) => {
  try {
    const user = req.user; // Get the authenticated user from `req.user` (set by `auth` middleware)

    // Delete the authenticated user (barber/admin)
    await user.deleteOne();

    res.json({ message: "Your account has been successfully deleted." });
  } catch (error) {
    console.error("Error in deleteOwnAccount:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Public endpoint to get locations by owner
const getPublicLocationsByOwner = async (req, res) => {
  try {
    const { ownerId } = req.params;
    const locations = await Location.find({ createdBy: ownerId });

    if (!locations || locations.length === 0) {
      return res.status(404).json({ message: "No locations found for this organization owner." });
    }

    res.status(200).json(locations);
  } catch (error) {
    console.error("Error in getPublicLocationsByOwner:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Public endpoint to get barbers by location
const getPublicBarbersByLocation = async (req, res) => {
  try {
    const { locationId } = req.params;
    const barbers = await User.find({ role: "barber", location: locationId })
      .populate("location", "name address")
      .populate("services", "name category")
      .select("-password -invitationToken -tokenExpiry -resetToken"); // Exclude sensitive fields

    if (!barbers.length) {
      return res.status(404).json({ message: "No barbers found for this location" });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const barberIds = barbers.map((b) => b._id);
    const unavailabilities = await Unavailability.find({
      professionalId: { $in: barberIds },
      date: { $gte: today },
    }).select("professionalId date startTime endTime");

    const barbersWithAvailability = barbers.map(barber => {
      const unavails = unavailabilities.filter((u) => u.professionalId.equals(barber._id));

      const isDayAvailable = (date, unavails) => {
        const dayUnavails = unavails.filter((u) => new Date(u.date).setHours(0, 0, 0, 0) === date.getTime());
        if (!dayUnavails.length) return true;

        const booked = dayUnavails.map((u) => ({
          start: parseInt(u.startTime.split(":")[0]) * 60 + parseInt(u.startTime.split(":")[1]),
          end: parseInt(u.endTime.split(":")[0]) * 60 + parseInt(u.endTime.split(":")[1]),
        }));

        let lastEnd = 9 * 60; // 09:00
        for (const slot of booked.sort((a, b) => a.start - b.start)) {
          if (slot.start > lastEnd) return true;
          lastEnd = Math.max(lastEnd, slot.end);
        }
        return lastEnd < 17 * 60; // Before 17:00
      };

      let availability = "today";
      if (!isDayAvailable(today, unavails)) {
        if (!isDayAvailable(tomorrow, unavails)) {
          let nextDate = new Date(tomorrow);
          nextDate.setDate(nextDate.getDate() + 1);
          for (let i = 0; i < 30; i++) {
            if (isDayAvailable(nextDate, unavails)) {
              availability = nextDate.toISOString().split("T")[0];
              break;
            }
            nextDate.setDate(nextDate.getDate() + 1);
          }
          if (availability === "today") availability = "Not available soon";
        } else {
          availability = "tomorrow";
        }
      }

      return { ...barber.toObject(), availability };
    });

    res.status(200).json(barbersWithAvailability);
  } catch (error) {
    console.error("Error in getPublicBarbersByLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Public endpoint to get services by barber
const getPublicServicesByBarber = async (req, res) => {
  try {
    const { barberId } = req.params;

    const barber = await User.findById(barberId)
      .populate("services", "name category description price duration")
      .populate("location", "name address")
      .select("-password -invitationToken -tokenExpiry -resetToken"); // Exclude sensitive fields

    if (!barber) {
      return res.status(404).json({ message: "Barber not found" });
    }

    if (!barber.services || barber.services.length === 0) {
      return res.status(404).json({ message: "No services found for this barber." });
    }

    res.status(200).json(barber.services);
  } catch (error) {
    console.error("Error in getPublicServicesByBarber:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getEmailPreferences = async (req, res) => {
  try {
    const { userId } = req.params;
    const requester = await User.findById(req.user._id); // Check requester's role

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Ensure requester is an admin
    if (!requester || !["admin"].includes(requester.role)) {
      return res.status(403).json({
        message: "Access denied. Only admins can view user preferences.",
      });
    }

    const user = await User.findById(userId).select("emailNotificationsEnabled name role");

    if (!user) {
      return res.status(404).json({
        message: "User not found. Make sure you're using a valid barber or admin ID.",
      });
    }

    // Verify target user is a barber or admin
    if (!["barber", "admin"].includes(user.role)) {
      return res.status(403).json({
        message: "Access denied. This endpoint is only for barbers and admins.",
      });
    }

    res.json({
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        emailNotificationsEnabled: user.emailNotificationsEnabled,
      },
    });
  } catch (error) {
    console.error("Error in getEmailPreferences:", error);
    if (error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid user ID format",
        providedId: req.params.userId,
      });
    }
    res.status(500).json({ message: "Server error" });
  }
};

const updateEmailPreferences = async (req, res) => {
  try {
    const { userId } = req.params;
    const { enabled } = req.body;
    const requester = await User.findById(req.user._id); // Check requester's role

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Ensure requester is an admin
    if (!requester || !["admin"].includes(requester.role)) {
      return res.status(403).json({
        message: "Access denied. Only admins can update user preferences.",
      });
    }

    // Validate the enabled parameter
    if (typeof enabled !== "boolean") {
      return res.status(400).json({
        message: "enabled must be a boolean value in request body",
        example: { enabled: true },
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found. Make sure you're using a valid barber or admin ID.",
      });
    }

    // Verify target user is a barber or admin
    if (!["barber", "admin"].includes(user.role)) {
      return res.status(403).json({
        message: "Access denied. This endpoint is only for barbers and admins.",
      });
    }

    // Update email notifications setting
    user.emailNotificationsEnabled = enabled;
    await user.save();

    return res.json({
      message: "Email notification preferences updated successfully",
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        emailNotificationsEnabled: user.emailNotificationsEnabled,
      },
    });
  } catch (error) {
    console.error("Error in updateEmailPreferences:", error);
    if (error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid user ID format",
        providedId: req.params.userId,
      });
    }
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  inviteUser,
  getAllUsers,
  getUserById,
  getUsersByOrganization,
  updateUser,
  deleteUser,
  deleteAccount,
  setPassword,
  loginUser,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  getBarbers,
  getBarbersbyLocation,
  inviteUserBySuperAdmin,
  getServicesByBarberId,
  // Add new public endpoints
  getPublicLocationsByOwner,
  getPublicBarbersByLocation,
  getPublicServicesByBarber,
  updateEmailPreferences,
  getEmailPreferences 
};
