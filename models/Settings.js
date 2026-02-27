const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    organizationOwnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      required: true,
    },
    emailNotifications: {
      type: Boolean,
      default: true,
    },
    bookingWindowMonths: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      default: 2,
    },
    timeRestrictionHours: {
      type: Number,
      required: true,
      min: 1,
      max: 24,
      default: 2,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      required: true,
    },
  },
  { timestamps: true }
);

// Create a compound index for faster lookups
settingsSchema.index({ organizationOwnerId: 1 });

const Settings = mongoose.model("Settings", settingsSchema);
module.exports = Settings;