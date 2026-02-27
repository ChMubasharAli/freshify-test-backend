const Transaction = require("../models/Transaction");
const Auth = require("../models/Auth");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Location = require("../models/Location");
const User = require("../models/User");

// Get all transactions for super admin (only subscriptions)
const getSubscriptionsForAdmin = async (req, res) => {
  try {
    // Check if user is super admin
    console.log("User role:", req.user ? req.user.role : "No user");
    
    if (req.user.role !== "superadmin") {
      return res.status(403).json({ message: "Access denied. Only super admin can view all subscriptions." });
    }

    // Get all subscription transactions - handle both schema formats
    console.log("Querying for subscription transactions");
    
    // Query for both type='subscription' and transactionType='subscription'
    const subscriptions = await Transaction.find({
      $or: [
        { type: { $regex: new RegExp("^subscription$", "i") } },
        { transactionType: { $regex: new RegExp("^subscription$", "i") } }
      ]
    }).sort({ createdAt: -1 });
    
    console.log("Found subscription transactions:", subscriptions.length);

    // Transform data to a consistent format for the client
    const transformedTransactions = subscriptions.map(transaction => {
      const data = transaction.toObject();
      
      // Create a consistent structure regardless of which schema version it is
      return {
        id: data.id || data._id,
        type: data.type || data.transactionType || "subscription",
        name: data.name || (data.fromUser ? "User: " + data.fromUser : "Subscription User"),
        email: data.email || "Not available",
        amount: data.amount || 0,
        status: data.status || "unknown",
        createdAt: data.createdAt,
        stripeSessionId: data.stripeSessionId || (data.metadata && data.metadata.sessionId) || "",
        stripeSubscriptionId: data.stripeSubscriptionId || (data.metadata && data.metadata.subscriptionId) || ""
      };
    });

    res.json({ success: true, transactions: transformedTransactions });
  } catch (error) {
    console.error("Error getting subscriptions:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get transactions for organization owner (only booking payments)
const getOrganizationTransactions = async (req, res) => {
  try {
    // Get transactions for this organization owner only
    const transactions = await Transaction.find({ 
      type: "booking",
      organizationOwnerId: req.user._id  // Add filter by organizationOwnerId
    }).sort({ createdAt: -1 });

    // Get all bookings for this organization
    const bookings = await Booking.find({ organizationOwnerId: req.user._id });
    
    // Create maps for different possible relationships between transactions and bookings
    const bookingBySessionId = {};
    const bookingByEmail = {};
    const bookingByAmount = {};
    
    bookings.forEach(booking => {
      // Map by StripeInvoiceLink if it exists
      if (booking.StripeInvoiceLink) {
        bookingBySessionId[booking.StripeInvoiceLink] = booking;
      }
      
      // Also map by email for secondary matching
      if (booking.email) {
        if (!bookingByEmail[booking.email]) {
          bookingByEmail[booking.email] = [];
        }
        bookingByEmail[booking.email].push(booking);
      }
      
      // Map by amount as another fallback
      const amount = booking.totalPrice;
      if (amount) {
        if (!bookingByAmount[amount]) {
          bookingByAmount[amount] = [];
        }
        bookingByAmount[amount].push(booking);
      }
    });

    // Transform data to a consistent format for the client
    const transformedTransactions = transactions.map(transaction => {
      const data = transaction.toObject();
      
      // Try to find the matching booking using different criteria
      // First try direct match by stripeSessionId
      let relatedBooking = bookingBySessionId[data.stripeSessionId];
      
      // If no match, try by email
      if (!relatedBooking && data.email && bookingByEmail[data.email]) {
        // If multiple bookings with same email, use the closest one by date
        const emailBookings = bookingByEmail[data.email];
        if (emailBookings.length === 1) {
          relatedBooking = emailBookings[0];
        } else if (emailBookings.length > 1) {
          // Find the booking closest to the transaction date
          const txDate = new Date(data.createdAt);
          let closestBooking = null;
          let smallestDiff = Infinity;
          
          emailBookings.forEach(booking => {
            const bookingDate = new Date(booking.createdAt);
            const timeDiff = Math.abs(txDate - bookingDate);
            if (timeDiff < smallestDiff) {
              smallestDiff = timeDiff;
              closestBooking = booking;
            }
          });
          
          relatedBooking = closestBooking;
        }
      }
      
      // If still no match, try by amount
      if (!relatedBooking && bookingByAmount[data.amount]) {
        const amountBookings = bookingByAmount[data.amount];
        if (amountBookings.length === 1) {
          relatedBooking = amountBookings[0];
        } else if (amountBookings.length > 1) {
          // Find the booking closest to the transaction date
          const txDate = new Date(data.createdAt);
          let closestBooking = null;
          let smallestDiff = Infinity;
          
          amountBookings.forEach(booking => {
            const bookingDate = new Date(booking.createdAt);
            const timeDiff = Math.abs(txDate - bookingDate);
            if (timeDiff < smallestDiff) {
              smallestDiff = timeDiff;
              closestBooking = booking;
            }
          });
          
          relatedBooking = closestBooking;
        }
      }
      
      return {
        id: data.id || data._id,
        type: data.type,
        name: data.name,
        email: data.email,
        amount: data.amount,
        status: data.status,
        createdAt: data.createdAt,
        stripeSessionId: data.stripeSessionId,
        // Add booking date, start and end time if available
        bookingDate: relatedBooking ? relatedBooking.bookingDate : null,
        startTime: relatedBooking ? relatedBooking.bookingTime : null,
        endTime: relatedBooking ? relatedBooking.endTime : null
      };
    });
    
    res.json({ success: true, transactions: transformedTransactions });
  } catch (error) {
    console.error("Error getting organization transactions:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};
// Get transaction statistics for organization owner
const getTransactionStats = async (req, res) => {
  try {
    const organizationOwnerId = req.user._id;

    // Get total number of transactions
    const totalCount = await Transaction.countDocuments({ 
      type: "booking", 
      organizationOwnerId 
    });

    // Get total amount received
    const totalAmountResult = await Transaction.aggregate([
      { 
        $match: { 
          type: "booking", 
          organizationOwnerId: organizationOwnerId, 
          status: "successful" 
        } 
      },
      { 
        $group: { 
          _id: null, 
          total: { $sum: "$amount" } 
        } 
      }
    ]);
    
    const totalAmount = totalAmountResult.length > 0 ? totalAmountResult[0].total : 0;

    // Get recent transactions (last 5)
    const recentTransactions = await Transaction.find({ 
      type: "booking", 
      organizationOwnerId 
    })
    .sort({ createdAt: -1 })
    .limit(5);

    res.json({
      success: true,
      stats: {
        totalCount,
        totalAmount,
        recentTransactions
      }
    });
  } catch (error) {
    console.error("Error getting transaction stats:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get transaction by ID
const getTransactionById = async (req, res) => {
  try {
    const { transactionId } = req.params;
    
    // Find transaction
    const transaction = await Transaction.findOne({ id: transactionId });
    
    if (!transaction) {
      return res.status(404).json({ message: "Transaction not found" });
    }
    
    // Check access permission
    if (transaction.type === "subscription" && req.user.role !== "superadmin") {
      return res.status(403).json({ message: "Access denied" });
    }
    
    if (transaction.type === "booking" && 
        transaction.organizationOwnerId.toString() !== req.user._id.toString() &&
        req.user.role !== "superadmin") {
      return res.status(403).json({ message: "Access denied" });
    }
    
    res.json({ success: true, transaction });
  } catch (error) {
    console.error("Error getting transaction:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get transactions for admin (only for their organization)
const getAdminOrganizationTransactions = async (req, res) => {
  try {
    // Get the admin user
    const adminUser = req.user;
    
    if (adminUser.role !== "admin") {
      return res.status(403).json({ message: "Access denied. Only admins can use this endpoint." });
    }
    
    // Get the organization owner ID from the admin user's createdBy field
    const organizationOwnerId = adminUser.createdBy;
    
    if (!organizationOwnerId) {
      return res.status(400).json({ message: "Admin is not associated with any organization" });
    }
    
    // Find booking transactions for this organization
    const transactions = await Transaction.find({ 
      type: "booking",
      organizationOwnerId: organizationOwnerId
    }).sort({ createdAt: -1 });
    
    // Get all bookings for this organization
    const bookings = await Booking.find({ organizationOwnerId: organizationOwnerId });
    
    // Get all locations for this organization
    const locations = await Location.find({ createdBy: organizationOwnerId });
    
    // Get all barbers for this organization
    const barbers = await User.find({ 
      role: "barber",
      createdBy: organizationOwnerId 
    });
    
    // Create maps for different possible relationships
    const bookingBySessionId = {};
    const bookingByEmail = {};
    const bookingByAmount = {};
    const locationMap = {};
    const barberMap = {};
    
    // Map locations by ID
    locations.forEach(location => {
      locationMap[location._id.toString()] = location.name;
    });
    
    // Map barbers by ID
    barbers.forEach(barber => {
      barberMap[barber._id.toString()] = barber.name;
    });
    
    // Map bookings
    bookings.forEach(booking => {
      // Map by StripeInvoiceLink if it exists
      if (booking.StripeInvoiceLink) {
        bookingBySessionId[booking.StripeInvoiceLink] = booking;
      }
      
      // Also map by email for secondary matching
      if (booking.email) {
        if (!bookingByEmail[booking.email]) {
          bookingByEmail[booking.email] = [];
        }
        bookingByEmail[booking.email].push(booking);
      }
      
      // Map by amount as another fallback
      const amount = booking.totalPrice;
      if (amount) {
        if (!bookingByAmount[amount]) {
          bookingByAmount[amount] = [];
        }
        bookingByAmount[amount].push(booking);
      }
    });

    // Transform data to a consistent format for the client
    const transformedTransactions = transactions.map(transaction => {
      const data = transaction.toObject();
      
      // Try to find the matching booking using different criteria
      // First try direct match by stripeSessionId
      let relatedBooking = bookingBySessionId[data.stripeSessionId];
      
      // If no match, try by email
      if (!relatedBooking && data.email && bookingByEmail[data.email]) {
        const emailBookings = bookingByEmail[data.email];
        if (emailBookings.length === 1) {
          relatedBooking = emailBookings[0];
        } else if (emailBookings.length > 1) {
          // Find the booking closest to the transaction date
          const txDate = new Date(data.createdAt);
          let closestBooking = null;
          let smallestDiff = Infinity;
          
          emailBookings.forEach(booking => {
            const bookingDate = new Date(booking.createdAt);
            const timeDiff = Math.abs(txDate - bookingDate);
            if (timeDiff < smallestDiff) {
              smallestDiff = timeDiff;
              closestBooking = booking;
            }
          });
          
          relatedBooking = closestBooking;
        }
      }
      
      // If still no match, try by amount
      if (!relatedBooking && bookingByAmount[data.amount]) {
        const amountBookings = bookingByAmount[data.amount];
        if (amountBookings.length === 1) {
          relatedBooking = amountBookings[0];
        } else if (amountBookings.length > 1) {
          // Find the booking closest to the transaction date
          const txDate = new Date(data.createdAt);
          let closestBooking = null;
          let smallestDiff = Infinity;
          
          amountBookings.forEach(booking => {
            const bookingDate = new Date(booking.createdAt);
            const timeDiff = Math.abs(txDate - bookingDate);
            if (timeDiff < smallestDiff) {
              smallestDiff = timeDiff;
              closestBooking = booking;
            }
          });
          
          relatedBooking = closestBooking;
        }
      }
      
      return {
        id: data.id || data._id,
        type: data.type,
        name: data.name,
        email: data.email,
        amount: data.amount,
        status: data.status,
        createdAt: data.createdAt,
        stripeSessionId: data.stripeSessionId,
        // Add booking date, start and end time if available
        bookingDate: relatedBooking ? relatedBooking.bookingDate : null,
        startTime: relatedBooking ? relatedBooking.bookingTime : null,
        endTime: relatedBooking ? relatedBooking.endTime : null,
        // Add location and barber details
        locationName: data.location ? locationMap[data.location.toString()] || "Unknown Location" : "Unknown Location",
        barberName: data.professional ? barberMap[data.professional.toString()] || "Unknown Barber" : "Unknown Barber"
      };
    });
    
    res.json({ success: true, transactions: transformedTransactions });
  } catch (error) {
    console.error("Error getting admin location and barber transactions:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get transactions for organization owner (only booking payments) with location and professional info
const getOrganizationTransactionsWithDetails = async (req, res) => {
  try {
    // Get transactions for this organization owner only
    const transactions = await Transaction.find({ 
      type: "booking",
      organizationOwnerId: req.user._id  // Filter by organizationOwnerId
    })
      .populate("professional", "name") // Populate professional to get barber name
      .populate("location", "name") // Populate location to get location name
      .sort({ createdAt: -1 });

    // Get all bookings for this organization
    const bookings = await Booking.find({ organizationOwnerId: req.user._id })
      .populate("professionalId", "name") // Populate professionalId to get barber name
      .populate("location", "name"); // Populate location to get location name

    // Get all locations for this organization
    const locations = await Location.find({ createdBy: req.user._id }, "name");
    const locationNames = locations.map(location => location.name);

    // Get all barbers for this organization
    const barbers = await User.find({ 
      role: "barber",
      createdBy: req.user._id 
    }, "name");
    const barberNames = barbers.map(barber => barber.name);
    
    // Create maps for different possible relationships between transactions and bookings
    const bookingBySessionId = {};
    const bookingByEmail = {};
    const bookingByAmount = {};
    
    bookings.forEach(booking => {
      // Map by StripeInvoiceLink if it exists
      if (booking.StripeInvoiceLink) {
        bookingBySessionId[booking.StripeInvoiceLink] = booking;
      }
      
      // Also map by email for secondary matching
      if (booking.email) {
        if (!bookingByEmail[booking.email]) {
          bookingByEmail[booking.email] = [];
        }
        bookingByEmail[booking.email].push(booking);
      }
      
      // Map by amount as another fallback
      const amount = booking.totalPrice;
      if (amount) {
        if (!bookingByAmount[amount]) {
          bookingByAmount[amount] = [];
        }
        bookingByAmount[amount].push(booking);
      }
    });

    // Transform data to a consistent format for the client
    const transformedTransactions = transactions.map(transaction => {
      const data = transaction.toObject();
      
      // Try to find the matching booking using different criteria
      // First try direct match by stripeSessionId
      let relatedBooking = bookingBySessionId[data.stripeSessionId];
      
      // If no match, try by email
      if (!relatedBooking && data.email && bookingByEmail[data.email]) {
        // If multiple bookings with same email, use the closest one by date
        const emailBookings = bookingByEmail[data.email];
        if (emailBookings.length === 1) {
          relatedBooking = emailBookings[0];
        } else if (emailBookings.length > 1) {
          // Find the booking closest to the transaction date
          const txDate = new Date(data.createdAt);
          let closestBooking = null;
          let smallestDiff = Infinity;
          
          emailBookings.forEach(booking => {
            const bookingDate = new Date(booking.createdAt);
            const timeDiff = Math.abs(txDate - bookingDate);
            if (timeDiff < smallestDiff) {
              smallestDiff = timeDiff;
              closestBooking = booking;
            }
          });
          
          relatedBooking = closestBooking;
        }
      }
      
      // If still no match, try by amount
      if (!relatedBooking && bookingByAmount[data.amount]) {
        const amountBookings = bookingByAmount[data.amount];
        if (amountBookings.length === 1) {
          relatedBooking = amountBookings[0];
        } else if (amountBookings.length > 1) {
          // Find the booking closest to the transaction date
          const txDate = new Date(data.createdAt);
          let closestBooking = null;
          let smallestDiff = Infinity;
          
          amountBookings.forEach(booking => {
            const bookingDate = new Date(booking.createdAt);
            const timeDiff = Math.abs(txDate - bookingDate);
            if (timeDiff < smallestDiff) {
              smallestDiff = timeDiff;
              closestBooking = booking;
            }
          });
          
          relatedBooking = closestBooking;
        }
      }
      
      // Determine locationName and barberName, preferring Transaction data but falling back to Booking
      const locationName = data.location && data.location.name 
        ? data.location.name 
        : (relatedBooking && relatedBooking.location && relatedBooking.location.name 
          ? relatedBooking.location.name 
          : "Unknown Location");
      
      const barberName = data.professional && data.professional.name 
        ? data.professional.name 
        : (relatedBooking && relatedBooking.professionalId && relatedBooking.professionalId.name 
          ? relatedBooking.professionalId.name 
          : "Unknown Barber");
      
      // Debug logging to inspect fields
      console.log(`Transaction ${data.id}:`, {
        transactionLocation: data.location,
        transactionProfessional: data.professional,
        bookingLocation: relatedBooking ? relatedBooking.location : null,
        bookingProfessionalId: relatedBooking ? relatedBooking.professionalId : null
      });

      return {
        id: data.id || data._id,
        type: data.type,
        name: data.name,
        email: data.email,
        amount: data.amount,
        status: data.status,
        createdAt: data.createdAt,
        stripeSessionId: data.stripeSessionId,
        bookingDate: relatedBooking ? relatedBooking.bookingDate : null,
        startTime: relatedBooking ? relatedBooking.bookingTime : null,
        endTime: relatedBooking ? relatedBooking.endTime : null,
        locationName,
        barberName
      };
    });
    
    res.json({ 
      success: true, 
      transactions: transformedTransactions,
      locations: locationNames,
      barbers: barberNames
    });
  } catch (error) {
    console.error("Error getting organization transactions with details:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

module.exports = {
  getSubscriptionsForAdmin,
  getOrganizationTransactions,
  getTransactionStats,
  getTransactionById,
  getAdminOrganizationTransactions,
  getOrganizationTransactionsWithDetails
}; 