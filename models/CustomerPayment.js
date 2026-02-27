const mongoose = require('mongoose');

const customerPaymentSchema = new mongoose.Schema(
  {
    paymentIntentId: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
    },
    checkoutSessionId: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
    },
    merchantAccount: {
      type: String,
      required: true,
    },
    merchantUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Auth',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    platformFee: {
      type: Number,
      required: true,
    },
    merchantAmount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'eur',
    },
     quantity: {
      type: Number,
      default: 1,
      required: true,
    },

    status: {
      type: String,
      default: 'pending',
    },
    metadata: {
      type: Object,
      default: {},
    }
  },
  {
    timestamps: true,
  }
);

const CustomerPayment = mongoose.model('CustomerPayment', customerPaymentSchema);
module.exports = CustomerPayment; 