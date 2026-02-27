const Notification = require("../models/Notification");
const Auth = require("../models/Auth");
const User = require("../models/User");

const createBookingNotifications = async (type, bookingData) => {
  try {
    console.log('=== DEBUG: Notification Data ===');
    console.log('Type:', type);
    console.log('BookingData received:', JSON.stringify(bookingData, null, 2));
    console.log('================================');

    // Validate type
    const validTypes = ["booking_created", "booking_cancelled", "booking_rescheduled"];
    if (!validTypes.includes(type)) {
      throw new Error(`Invalid notification type: ${type}`);
    }

    // Validate required fields
    if (!bookingData) {
      throw new Error('BookingData is required');
    }

    const {
      userId,
      customerEmail,
      customerName,
      professionalId,
      organizationOwnerId,
      bookingId,
      serviceName,
      serviceDate,
      serviceTime,
      shopName,
      newServiceDate,
      newServiceTime,
    } = bookingData;

    // Log warning if bookingId is missing
    if (!bookingId) {
      console.warn('BookingId is missing from bookingData. Notifications will be created without bookingId.');
    }

    // Validate required fields for notifications
    if (!serviceName) {
      console.error('Missing serviceName in bookingData:', { serviceName });
      throw new Error('serviceName is required');
    }

    // For rescheduling, prefer newServiceDate and newServiceTime, fall back to serviceDate and serviceTime
    let actualDate = type === 'booking_rescheduled' ? (newServiceDate || serviceDate) : serviceDate;
    let actualTime = type === 'booking_rescheduled' ? (newServiceTime || serviceTime) : serviceTime;

    // Log date/time selection for debugging
    console.log('=== DEBUG: Date/Time Selection ===');
    console.log('Type:', type);
    console.log('serviceDate:', serviceDate);
    console.log('serviceTime:', serviceTime);
    console.log('newServiceDate:', newServiceDate);
    console.log('newServiceTime:', newServiceTime);
    console.log('actualDate:', actualDate);
    console.log('actualTime:', actualTime);
    console.log('================================');

    // Validate date/time fields
    if (!actualDate || !actualTime) {
      console.error('Missing date/time fields for notification:', {
        type,
        serviceDate,
        serviceTime,
        newServiceDate,
        newServiceTime,
        actualDate,
        actualTime,
      });
      throw new Error('serviceDate/serviceTime or newServiceDate/newServiceTime are required');
    }

    const notifications = [];

    // Create notification for customer (only if they are registered)
    if (userId) {
      try {
        const customer = await Auth.findById(userId);
        if (customer) {
          notifications.push({
            userId: userId,
            userType: "customer",
            title: getNotificationTitle(type, "customer"),
            message: getNotificationMessage(type, "customer", { ...bookingData, serviceDate: actualDate, serviceTime: actualTime }),
            type: type,
            bookingId: bookingId || null,
          });
          console.log(`Customer notification prepared for userId: ${userId}`);
        } else {
          console.warn(`Customer not found in Auth model for userId: ${userId}`);
        }
      } catch (error) {
        console.error(`Error finding customer ${userId}:`, error);
      }
    } else {
      console.log('No userId provided, skipping customer notification');
    }

    // Create notification for professional/barber (User model)
    if (professionalId) {
      try {
        const professional = await User.findById(professionalId);
        if (professional) {
          notifications.push({
            userId: professionalId,
            userType: "professional",
            title: getNotificationTitle(type, "professional"),
            message: getNotificationMessage(type, "professional", { ...bookingData, serviceDate: actualDate, serviceTime: actualTime }),
            type: type,
            bookingId: bookingId || null,
          });
          console.log(`Professional notification prepared for userId: ${professionalId}`);
        } else {
          console.warn(`Professional not found for professionalId: ${professionalId}`);
        }
      } catch (error) {
        console.error(`Error finding professional ${professionalId}:`, error);
      }
    } else {
      console.log('No professionalId provided, skipping professional notification');
    }

    // Create notification for admin (User model)
    if (organizationOwnerId) {
      try {
        const admin = await User.findOne({
          createdBy: organizationOwnerId,
          role: "admin",
        });
        if (admin) {
          notifications.push({
            userId: admin._id,
            userType: "admin",
            title: getNotificationTitle(type, "admin"),
            message: getNotificationMessage(type, "admin", { ...bookingData, serviceDate: actualDate, serviceTime: actualTime }),
            type: type,
            bookingId: bookingId || null,
          });
          console.log(`Admin notification prepared for userId: ${admin._id}`);
        } else {
          console.warn(`Admin not found for organizationOwnerId: ${organizationOwnerId}`);
        }
      } catch (error) {
        console.error(`Error finding admin for organization ${organizationOwnerId}:`, error);
      }
    } else {
      console.log('No organizationOwnerId provided, skipping admin notification');
    }

    // Save all notifications to database
    if (notifications.length > 0) {
      console.log('About to save notifications:', notifications.map((n) => ({
        userId: n.userId,
        userType: n.userType,
        bookingId: n.bookingId,
        title: n.title,
        message: n.message,
      })));

      await Notification.insertMany(notifications);
      console.log(`Successfully created ${notifications.length} notifications for ${type}`);
      console.log('Notification details:', notifications.map((n) => ({
        userType: n.userType,
        title: n.title,
        message: n.message,
      })));

      return { success: true, count: notifications.length };
    } else {
      console.warn('No notifications to create - no valid recipients found');
      return { success: true, count: 0 };
    }
  } catch (error) {
    console.error("Error creating notifications:", error);
    throw error; // Propagate to sendBookingEmail for logging
  }
};

const getNotificationTitle = (type, userType) => {
  const titles = {
    booking_created: {
      customer: "Booking Confirmed",
      professional: "New Booking",
      admin: "New Booking",
    },
    booking_cancelled: {
      customer: "Booking Cancelled",
      professional: "Booking Cancelled",
      admin: "Booking Cancelled",
    },
    booking_rescheduled: {
      customer: "Booking Rescheduled",
      professional: "Booking Rescheduled",
      admin: "Booking Rescheduled",
    },
  };
  return titles[type]?.[userType] || "Booking Update";
};

const getNotificationMessage = (type, userType, data) => {
  console.log('=== DEBUG: Message Data ===');
  console.log('Available fields:', Object.keys(data));
  console.log('serviceDate:', data.serviceDate);
  console.log('serviceTime:', data.serviceTime);
  console.log('newServiceDate:', data.newServiceDate);
  console.log('newServiceTime:', data.newServiceTime);
  console.log('===========================');

  const {
    customerName,
    serviceName,
    serviceDate,
    serviceTime,
    shopName,
    newServiceDate,
    newServiceTime,
  } = data;

  let actualDate = type === 'booking_rescheduled' ? (newServiceDate || serviceDate) : serviceDate;
  let actualTime = type === 'booking_rescheduled' ? (newServiceTime || serviceTime) : serviceTime;

  actualDate = actualDate || 'Unknown Date';
  actualTime = actualTime || 'Unknown Time';

  console.log('Final actualDate:', actualDate);
  console.log('Final actualTime:', actualTime);

  const messages = {
    booking_created: {
      customer: `Your booking for ${serviceName} has been confirmed for ${actualDate} at ${actualTime}.`,
      professional: `New booking: ${customerName} booked ${serviceName} for ${actualDate} at ${actualTime}.`,
      admin: `New booking: ${customerName} booked ${serviceName} for ${actualDate} at ${actualTime}.`,
    },
    booking_cancelled: {
      customer: `Your booking for ${serviceName} on ${actualDate} has been cancelled.`,
      professional: `Booking cancelled: ${customerName}'s ${serviceName} appointment on ${actualDate}.`,
      admin: `Booking cancelled: ${customerName}'s ${serviceName} appointment on ${actualDate}.`,
    },
    booking_rescheduled: {
      customer: `Your booking for ${serviceName} has been moved to ${actualDate} at ${actualTime}.`,
      professional: `Booking rescheduled: ${customerName}'s ${serviceName} appointment moved to ${actualDate} at ${actualTime}.`,
      admin: `Booking rescheduled: ${customerName}'s ${serviceName} appointment moved to ${actualDate} at ${actualTime}.`,
    },
  };

  return messages[type]?.[userType] || "Your booking has been updated.";
};

module.exports = {
  createBookingNotifications,
};