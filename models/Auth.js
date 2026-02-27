const mongoose = require("mongoose");

const authSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email format"],
    },
    phone: {
      type: String, // Changed from Number to String to support all formats
      required: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ["customer", "superadmin", "organization_owner"],
      required: true,
    },
    emailNotificationsEnabled: {
      type: Boolean,
      default: true,
    },
    isVerified: {
      type: Boolean,
      default: false, // Users must verify email before login
    },
    verificationOTP: {
      type: String,
      default: null,
    },
    otpExpiry: {
      type: Date,
      default: null,
    }, // OTP Expiry time
    resetToken: {
      type: String, // Stores token for password reset if needed
      default: null,
    },
    stripeCustomerId: {
      type: String, // Stripe customer ID for payment
      default: null,
    },
    // Reference to StripeConnect model instead of embedding the data
    hasStripeConnect: {
      type: Boolean,
      default: false,
    },
    image:{
      type: String, // Image URL
      default: null,
    },
    googleAuth: {
      access_token: String,
      refresh_token: String,
      token_type: String,
      expiry_date: Number,
      scope: String
    },
    googleCalendarEnabled: {
      type: Boolean,
      default: false,
    },
    tokens: [
      {
        token: {
          type: String,
          required: true,
        },
      },
    ], // Stores multiple tokens for multi-session login
  },
  {
    timestamps: true,
  }
);

const Auth = mongoose.model("Auth", authSchema);
module.exports = Auth;
