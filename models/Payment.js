const mongoose = require("mongoose");

const PaymentSchema = new mongoose.Schema(
  {
    organizationOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth", // Reference to the Auth model
      required: true,
    },
    stripeSessionId: {
      type: String,
      required: true,
      unique: true,
    },
    stripeSubscriptionId: {
      type: String,
      required: true,
      unique: true,
    },
    plan: {
      type: String,
      required: true,
      enum: ["freshify","unknown"], // Add plans if needed
    },
    amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: "EUR",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "canceled"],
      default: "pending",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const Payment = mongoose.model("Payment", PaymentSchema);
module.exports = Payment;
