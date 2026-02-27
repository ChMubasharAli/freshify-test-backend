const mongoose = require('mongoose');
const bookingSchema = new mongoose.Schema({
    userId: {
        type: String,
        required: false
    },
    name:{
        type: String,
        trim: true,
    },
    email:{
        type: String,
        trim: true,
        lowercase: true,
    },
    phone:{
        type: String,
        trim: true,
    },
    organizationOwnerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Auth', 
        required: true,
    },
    location: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Location',
        required: true,
    },
    professionalId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User', 
        required: true,
    },
    googleCalendarEventId: {  // Add this field to store the Google Calendar event ID
        type: String, // You could use String or ObjectId depending on your preference
        default: null,
    },
    services: [{
        type: Array,
        required: true,
    }],
    totalDuration: {
        type: Number,
        required: true,
    },
    bookingDate: {
        type: Date,
        required: true,
    },
    bookingTime: {
        type: String,
        required: true,
    },
    endTime: {
        type: String,
        required: true,
    },
    bookingWeek: {
        type: Number,
        required: true,
    },
    totalPrice: {
        type: Number,
        required: true,
    },
    StripeInvoiceLink: {
        type: String,
        ref: 'Payment', 
    },
    paymentMethod: {
        type: String,
        enum: ['online', 'cash'], 
        required: true,
    },
    isSeen: {
        type: Boolean,
        default: false, 
    },
    rescheduleExpiryTime: {
        type: Date,
        default: null, 
    },
    status: {
        type: String,
        enum: ['scheduled', 'pending', 'completed', 'cancelled'], 
        default: 'pending',
    },
    isCancelled: {
        type: Boolean,
        default: false, 
    },
}, {
    timestamps: true, 
});
const Booking = mongoose.model('Booking', bookingSchema);
module.exports = Booking;