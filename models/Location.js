const mongoose = require("mongoose");

const locationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    longitude: {
      type:Number, // Optional: For future use
      default: 0.0,
    },
    latitude: {
      type:Number, // Optional: For future use
      default: 0.0,
    },
    image: {
      type: String, // Frontend uploads to Cloudinary & sends URL
      default: "",
    },
    address: {
      type: String,
      required: true,
    },
    googleLink: {
      type: String, // Optional Google Places link
      default: "",
    },
    enableCashPayments: {
      type: Boolean,
      default: false,
    },
    workingHours: [
      {
        week: {
          type: Number,
          required: true,
          default: 1,
        },
        day: {
          type: String,
          enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
          required: true,
        },
        start: { type: String, default: "" },
        end: { type: String, default: "" },
        closed: { type: Boolean, default: false },
      }
    ],
    description: {
      type: String,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,// Organization Owner
      ref: "Auth",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const Location = mongoose.model("Location", locationSchema);
module.exports = Location;
