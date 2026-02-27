const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    role: {
      type: String,
      enum: ["admin", "barber"],
      required: true,
    },
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Location", // Reference to the Location table
      required: true,
    },
    services: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Service", // Reference to the Service table
      },
    ],
    image: {
      type: String, // URL to the image
      default: null,
    },
    phone: {
      type: String, // Changed from Number to String to support all formats
      trim: true,
    },
    password: {
      type: String, // Empty at creation
      trim: true,
    },
    emailNotificationsEnabled: {
      type: Boolean,
      default: true,
    },
    invitationToken: {
      type: String, // Stores the secure token
      default: null,
    },
    tokenExpiry: {
      type: Date, // Expiration for token
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User", // Organization Owner who created this user
      required: true,
    },
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Location", // Reference to the Location table
    },
    resetToken: {
      type: String, // Stores token for password reset if needed
      default: null,
    },
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
module.exports = User;
