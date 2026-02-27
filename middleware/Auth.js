const jwt = require("jsonwebtoken");
const Auth = require("../models/Auth");
const User = require("../models/User"); // Import the other User model

const auth = async (req, res, next) => {
  try {
    const authHeader = req.header("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.log("Missing or malformed Authorization header");
      return res.status(401).json({ message: "Please authenticate" });
    }

    const token = authHeader.replace("Bearer ", "");
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // First try to find the user in the Auth table
    let user = await Auth.findOne({ _id: decoded.id });

    // If not found in Auth, try the User table
    if (!user) {
      user = await User.findOne({ _id: decoded.id });
    }

    if (!user) {
      console.log("User not found for token:", decoded);
      return res.status(401).json({ message: "User not found" });
    }

    // Verify the role matches what's in the token
    if (user.role !== decoded.role) {
      console.log("Role mismatch:", user.role, decoded.role);
      return res.status(403).json({ message: "Access denied. Role mismatch." });
    }

    // Ensure the user has verified their email (if applicable)
    if (user.isVerified !== undefined && !user.isVerified) {
      return res
        .status(403)
        .json({ message: "Email not verified. Please verify your email." });
    }

    req.user = user;
    req.token = token;
    next();
  } catch (e) {
    console.error("Authentication error:", e.message);

    if (e.name === "TokenExpiredError") {
      return res
        .status(401)
        .json({ message: "Session expired. Please log in again." });
    }

    res.status(401).json({ message: "Invalid authentication token" });
  }
};

module.exports = auth;