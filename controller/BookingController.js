const Booking = require("../models/Booking");
const User = require("../models/User");
const Auth = require("../models/Auth");
const Unavailability = require("../models/BarberUnavailability");
const Location = require("../models/Location");
const Settings = require("../models/Settings");
const StripeConnect = require("../models/StripeConnect");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const { createEvent, updateEvent, deleteEvent } = require("./GoogleController");
const Service = require("../models/Service");
const { sendBookingEmail } = require("../utils/email");

const createBooking = async (req, res) => {
  const {
    userId,
    name,
    email,
    phone,
    organizationOwnerId,
    location,
    professionalId,
    services,
    bookingDate,
    bookingTime,
    endTime,
    bookingWeek,
    totalPrice,
    paymentMethod,
  } = req.body;
  try {

    // if(email){
    //   const user = await Auth.findOne({
    //     email:email
    //   });
    //   if(user){
    //     return res.status(400).json({ message: "User exists. Login First" });
    //   }
    // }

    let userDetails = { name, email, phone };
    if (userId) {
      const user = await Auth.findById(userId);
      if (user) {
        userDetails = { name: user.name, email: user.email, phone: user.phone };
      } else {
        return res.status(400).json({ message: "User not found" });
      }
    }

    // Calculate total duration from services
    const serviceDocs = await Service.find({ _id: { $in: services } });
    const totalDuration = serviceDocs.reduce((total, service) => total + (service.duration || 0), 0);

    const rescheduleExpiryTime = new Date();
    rescheduleExpiryTime.setHours(rescheduleExpiryTime.getHours() + 3);
    
    const newBooking = new Booking({
      userId: userId || null,
      name: userDetails.name,
      email: userDetails.email,
      phone: userDetails.phone,
      organizationOwnerId,
      location,
      professionalId,
      services,
      totalDuration,
      bookingDate,
      bookingTime,
      endTime,
      bookingWeek,
      totalPrice,
      paymentMethod,
      isSeen: false,
      rescheduleExpiryTime,
      status: "pending",
    });
    await newBooking.save();

    // Add to Google Calendar if user has authorized
    if (userId) {
      try {
        const user = await Auth.findById(userId);
        if (user && user.googleCalendarEnabled) {
          const event = await createEvent(newBooking);
          console.log("Google Calendar event created:", event.id);
        }
      } catch (googleError) {
        console.error("Error creating Google Calendar event:", googleError);
        // Don't fail the booking if Google Calendar fails
      }
    }

    // Get merchantId from StripeConnect using the organizationOwnerId
    let merchantId = null;
    try {
      const stripeConnect = await StripeConnect.findOne({ user: organizationOwnerId });
      if (stripeConnect) {
        merchantId = stripeConnect.stripeAccountId;
      }
    } catch (stripeError) {
      console.error("Error fetching Stripe Connect account:", stripeError);
      // Don't fail the booking if Stripe Connect lookup fails
    }

    // Fetch additional data for email
    const [locationDoc, professional, admin] = await Promise.all([
      Location.findById(location),
      User.findById(professionalId),
      Auth.findById(organizationOwnerId),
    ]);

    // Send booking confirmation email
    const emailData = {
      userId: userId,
      customerName: userDetails.name,
      customerEmail: userDetails.email,
      barberName: professional ? professional.name : 'Your Professional',
      shopName: locationDoc ? locationDoc.name : 'Our Shop',
      location: locationDoc ? `${locationDoc.address}`: '',
      serviceDate: bookingDate,
      serviceTime: bookingTime,
      serviceName: serviceDocs.map(s => s.name).join(', '),
      adminEmail: admin ? admin.email : null,
      professionalId: professionalId
    };

    await sendBookingEmail('completed', emailData, organizationOwnerId);

    return res.status(201).json({
      message: "Booking successful",
      booking: newBooking,
      merchantId
    });
  } catch (err) {
    console.error("Error booking appointment:", err);
    return res.status(500).json({ message: "Error booking appointment" });
  }
};
const checkCustomerExists = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    // Check if a user with the email exists in your Auth collection
    const user = await Auth.findOne({ email: email.toLowerCase().trim() });

    if (user) {
      return res.status(200).json({ exists: true, message: "User exists" });
    } else {
      return res.status(200).json({ exists: false, message: "User does not exist" });
    }
  } catch (error) {
    console.error("Error checking customer existence:", error);
    return res.status(500).json({ message: "Server error checking user" });
  }
};


const getAllBookings = async (req, res) => {
  try {
    const { role } = req.body;
    let bookings;
    
    if (role === "superadmin") {
      // Superadmin can access all bookings
      bookings = await Booking.find({}).populate('professionalId', 'name');
    } else if (role === "organization_owner") {
      bookings = await Booking.find({
        organizationOwnerId: req.user._id,
      }).populate('professionalId', 'name');
    } else if (role === "admin") {
      // Fixed: Admin might not have organizationOwnerId directly in req.user
      // Instead, we should use the user's own organizationOwnerId field
      bookings = await Booking.find({
        organizationOwnerId: req.user.organizationOwnerId,
      }).populate('professionalId', 'name');
      
      // If the above doesn't return results, it could be that bookings store 
      // the organizationId differently
      if (!bookings.length) {
        bookings = await Booking.find({
          organizationId: req.user.organizationOwnerId,
        }).populate('professionalId', 'name');
      }
    } else if (role === "barber") {
      bookings = await Booking.find({ professionalId: req.user._id })
        .populate('professionalId', 'name');
    } else if (role === "customer") {
      bookings = await Booking.find({ email: req.user.email })
        .populate('professionalId', 'name');
    } else {
      return res.status(403).json({ message: "Access denied." });
    }
    
    // Get all unique location IDs from bookings
    const locationIds = [...new Set(bookings.map(booking => booking.location))];
    
    // Fetch all location details in one query
    const locationDetails = await Location.find({ _id: { $in: locationIds } });
    
    // Create a map for quick location lookup
    const locationMap = {};
    locationDetails.forEach(location => {
      locationMap[location._id] = location;
    });
    
    // Enhance bookings with location details
    const enhancedBookings = bookings.map(booking => {
      const bookingObj = booking.toObject();
      if (locationMap[booking.location]) {
        bookingObj.locationDetails = locationMap[booking.location];
      }
      return bookingObj;
    });
    
    res.status(200).json(enhancedBookings);
  } catch (error) {
    console.error("Error in getAllBookings:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    
    // Fetch location details
    const locationDetails = await Location.findById(booking.location);
    
    // Combine booking with location details
    const bookingWithLocation = booking.toObject();
    if (locationDetails) {
      bookingWithLocation.locationDetails = locationDetails;
    }
    
    res.json(bookingWithLocation);
  } catch (error) {
    console.error("Error in getBookingById:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const rescheduleBooking = async (req, res) => {
  try {
    const { bookingTime, bookingDate, bookingWeek, professionalId, endTime, location } = req.body;
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    
    // Get time restriction setting
    const settings = await Settings.findOne({});
    const timeRestrictionHours = settings ? settings.timeRestrictionHours : 2; // Default to 2 hours
    
    // Check if booking is within the allowed time frame
    const bookingDateTime = new Date(`${booking.bookingDate}T${booking.bookingTime}`);
    const currentTime = new Date();
    const timeBeforeBooking = (bookingDateTime - currentTime) / (1000 * 60 * 60); // Convert to hours
    
    if (timeBeforeBooking < timeRestrictionHours) {
      return res.status(400).json({ 
        message: `Cannot reschedule bookings less than ${timeRestrictionHours} hours before appointment time` 
      });
    }
    
    // Store old values before updating
    const oldBooking = { ...booking.toObject() };
    
    // Update booking
    booking.bookingTime = bookingTime || booking.bookingTime;
    booking.bookingDate = bookingDate || booking.bookingDate;
    booking.bookingWeek = bookingWeek || booking.bookingWeek;
    booking.professionalId = professionalId || booking.professionalId;
    booking.endTime = endTime || booking.endTime;
    booking.location = location || booking.location;
    
    await booking.save();
    
    // Update Google Calendar event if exists
    if (booking.userId && booking.googleCalendarEventId) {
      try {
        const user = await Auth.findById(booking.userId);
        if (user && user.googleCalendarEnabled) {
          await updateEvent(booking);
          console.log("Google Calendar event updated");
        }
      } catch (googleError) {
        console.error("Error updating Google Calendar event:", googleError);
        // Don't fail the booking update if Google Calendar fails
      }
    }

    // Fetch additional data for email
    const [locationDoc, professional, admin] = await Promise.all([
      Location.findById(booking.location),
      User.findById(booking.professionalId),
      Auth.findById(booking.organizationOwnerId),
    ]);

    // Send booking rescheduled email
    const emailData = {
      userId: booking.userId,
      customerName: booking.name,
      customerEmail: booking.email,
      barberName: professional ? professional.name : 'Your Professional',
      shopName: locationDoc ? locationDoc.name : 'Our Shop',
      location: locationDoc ? `${locationDoc.address}, ${locationDoc.city}` : '',
      newServiceDate: booking.bookingDate,
      newServiceTime: booking.bookingTime,
      oldServiceDate: oldBooking.bookingDate,
      oldServiceTime: oldBooking.bookingTime,
      serviceName: (await Service.find({ _id: { $in: booking.services } })).map(s => s.name).join(', '),
      adminEmail: admin ? admin.email : null,
      professionalId: booking.professionalId
    };

    await sendBookingEmail('rescheduled', emailData, booking.organizationOwnerId);
    
    res.json({ message: "Booking rescheduled successfully" });
  } catch (error) {
    console.error("Error in rescheduleBooking:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const isSeen = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await Booking.findById(id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    booking.isSeen = true;
    booking.status="scheduled"
    await booking.save();
    res.json({ message: "Booking seen successfully" });
  } catch (error) {
    console.error("Error in isSeen:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const cancelBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await Booking.findById(id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    
    // Get time restriction setting
    const settings = await Settings.findOne({});
    const timeRestrictionHours = settings ? settings.timeRestrictionHours : 2; // Default to 2 hours
    
    // Check if booking is within the allowed time frame
    const bookingDateTime = new Date(`${booking.bookingDate}T${booking.bookingTime}`);
    const currentTime = new Date();
    const timeBeforeBooking = (bookingDateTime - currentTime) / (1000 * 60 * 60); // Convert to hours
    
    if (timeBeforeBooking < timeRestrictionHours) {
      return res.status(400).json({ 
        message: `Cannot cancel bookings less than ${timeRestrictionHours} hours before appointment time` 
      });
    }
    
    booking.isCancelled = true;
    booking.status = "cancelled";
    
    // Delete Google Calendar event if exists
    if (booking.userId && booking.googleCalendarEventId) {
      try {
        const user = await Auth.findById(booking.userId);
        if (user && user.googleCalendarEnabled) {
          await deleteEvent(booking);
          console.log("Google Calendar event deleted");
        }
      } catch (googleError) {
        console.error("Error deleting Google Calendar event:", googleError);
        // Don't fail the booking cancellation if Google Calendar fails
      }
    }

    // Fetch additional data for email
    const [locationDoc, professional, admin] = await Promise.all([
      Location.findById(booking.location),
      User.findById(booking.professionalId),
      Auth.findById(booking.organizationOwnerId),
    ]);

    // Send booking cancelled email
    const emailData = {
      userId: booking.userId,
      customerName: booking.name,
      customerEmail: booking.email,
      barberName: professional ? professional.name : 'Your Professional',
      shopName: locationDoc ? locationDoc.name : 'Our Shop',
      location: locationDoc ? `${locationDoc.address}, ${locationDoc.city}` : '',
      serviceDate: booking.bookingDate,
      serviceTime: booking.bookingTime,
      serviceName: (await Service.find({ _id: { $in: booking.services } })).map(s => s.name).join(', '),
      adminEmail: admin ? admin.email : null,
      professionalId: booking.professionalId
    };

    await sendBookingEmail('cancelled', emailData, booking.organizationOwnerId);
    
    await booking.save();
    res.json({ message: "Booking canceled successfully" });
  } catch (error) {
    console.error("Error in cancelBooking:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const changeStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const booking = await Booking.findById(id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    booking.status = status;
    await booking.save();
    res.json({ message: "Booking status changed successfully" });
  } catch (error) {
    console.error("Error in changeStatus:", error);
    res.status(500).json({ message: "Server error" });
  }
};
const getUnavailableSlots = async (req, res) => {
  try {
    const { professionalId, bookingDate, bookingWeek } = req.params;

    if (!professionalId || !bookingDate) {
      return res.status(400).json({ message: "Missing required parameters" });
    }

    const start = new Date(bookingDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(bookingDate);
    end.setHours(23, 59, 59, 999);

    // Query for bookings
    const query = {
      professionalId,
      bookingDate: { $gte: start, $lte: end },
      isCancelled: false,
    };
    
    if (bookingWeek) {
      query.bookingWeek = parseInt(bookingWeek);
    }

    const bookings = await Booking.find(query);
    
    // Standardize time format for booked slots and calculate end times
    const bookedSlots = bookings.map((b) => {
      const startTime = standardizeTimeFormat(b.bookingTime);
      
      // Calculate end time using stored totalDuration
      const [hours, minutes] = startTime.split(':').map(Number);
      const startDateTime = new Date();
      startDateTime.setHours(hours, minutes, 0, 0);
      const endDateTime = new Date(startDateTime.getTime() + b.totalDuration * 60 * 1000);
      const endTime = `${endDateTime.getHours().toString().padStart(2, '0')}:${endDateTime.getMinutes().toString().padStart(2, '0')}`;
      
      return {
        startTime,
        endTime
      };
    });
    
    // Query for unavailability slots
    const unavailabilityData = await Unavailability.find({
      professionalId,
      date: { $gte: start, $lte: end }
    });
    
    // Format unavailable periods with standardized time formats and remove duplicates
    const unavailableTimeRanges = new Map();
    
    unavailabilityData.forEach(record => {
      const startTime = standardizeTimeFormat(record.startTime);
      const endTime = standardizeTimeFormat(record.endTime);
      const key = `${startTime}-${endTime}`;
      
      // Only add if this exact time range doesn't exist yet
      if (!unavailableTimeRanges.has(key)) {
        unavailableTimeRanges.set(key, {
          startTime,
          endTime,
          date: record.date
        });
      }
    });
    
    const unavailablePeriods = Array.from(unavailableTimeRanges.values());
    
    return res.status(200).json({ 
      bookedSlots,
      unavailablePeriods
    });
  } catch (error) {
    console.error("Error in getUnavailableSlots:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Helper function to standardize time formats
function standardizeTimeFormat(timeString) {
  // Handle 12-hour format with AM/PM
  if (timeString.toLowerCase().includes('am') || timeString.toLowerCase().includes('pm')) {
    const [time, period] = timeString.split(' ');
    let [hours, minutes] = time.split(':').map(num => parseInt(num, 10));
    
    // Convert to 24-hour format
    if (period.toLowerCase() === 'pm' && hours < 12) {
      hours += 12;
    } else if (period.toLowerCase() === 'am' && hours === 12) {
      hours = 0;
    }
    
    // Format as HH:MM
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  } 
  
  // Handle times already in formats like "01:00", "14:00"
  if (timeString.includes(':')) {
    const [hours, minutes] = timeString.split(':').map(num => parseInt(num, 10));
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  }
  
  // Handle times in format like "01" or "14"
  if (timeString.match(/^\d{1,2}$/)) {
    const hours = parseInt(timeString, 10);
    return `${hours.toString().padStart(2, '0')}:00`;
  }
  
  // Return the original if we can't parse it
  return timeString;
}

module.exports = {
  createBooking,
  getAllBookings,
  getBookingById,
  rescheduleBooking,
  isSeen,
  cancelBooking,
  changeStatus,
  getUnavailableSlots,
  checkCustomerExists
};