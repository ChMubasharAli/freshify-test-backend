const mongoose = require('mongoose');

const stripeConnectSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auth',
      required: true,
      unique: true,
    },
    stripeAccountId: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ['pending', 'complete', 'rejected'],
      default: 'pending',
    },
    charges_enabled: {
      type: Boolean,
      default: false,
    },
    payouts_enabled: {
      type: Boolean,
      default: false,
    },
    details_submitted: {
      type: Boolean,
      default: false,
    },
    requirements_due: {
      type: Array,
      default: [],
    },
    country: {
      type: String,
      default: 'US',
    },
    business_type: {
      type: String,
      enum: ['individual', 'company', 'non_profit', 'government_entity'],
      default: 'individual',
    },
    capabilities: {
      card_payments: {
        type: Boolean,
        default: false,
      },
      transfers: {
        type: Boolean,
        default: false,
      },
    },
    external_accounts: {
      type: Array,
      default: [],
    },
    metadata: {
      type: Object,
      default: {},
    },
    last_updated: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const StripeConnect = mongoose.model('StripeConnect', stripeConnectSchema);
module.exports = StripeConnect; 