const mongoose = require("mongoose");

const TransactionSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "successful", "failed", "canceled"],
      default: "pending",
    },
    type: {
      type: String,
      enum: ["subscription", "booking"],
      required: true,
    },
    location: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Location",
  
    },
    professional: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    
    },
    organizationOwnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auth",
      required: function() {
        return this.type === "booking";
      }
    },
    stripeSessionId: {
      type: String,
      required: true,
    },
    stripeSubscriptionId: {
      type: String,
      sparse: true,
      required: function() {
        return this.type === "subscription";
      }
    },
    createdAt: {
      type: Date,
      default: Date.now,
    }
  },
  { timestamps: true }
);

// Index to efficiently query transactions by type and organizationOwnerId
TransactionSchema.index({ type: 1, organizationOwnerId: 1 });

const Transaction = mongoose.model("Transaction", TransactionSchema);
module.exports = Transaction; 