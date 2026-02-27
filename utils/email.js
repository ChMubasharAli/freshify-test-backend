const nodemailer = require("nodemailer");
const Auth = require("../models/Auth");
const User = require("../models/User");
const { createBookingNotifications } = require("./notifications");
const {
  bookingCompletedTemplate,
  bookingCancelledTemplate,
  bookingRescheduledTemplate,
} = require("./emailTemplates");

// Set up nodemailer transporter
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: "info@freshify.nl",
    pass: "tbpd nchh faju owtt",
  },
});

const sendEmail = async (email, subject, body) => {
  const mailOptions = {
    from: "info@freshify.nl",
    to: email,
    subject: subject,
    html: body, // Email content in HTML format
  };
  await transporter.sendMail(mailOptions);
};

// Updated function that also creates notifications
const sendBookingEmail = async (type, data, organizationOwnerId) => {
  try {
    // Map booking action types
    const notificationType =
      type === "completed" ? "booking_created" : `booking_${type}`;

    // Create notifications in database
    await createBookingNotifications(notificationType, {
      ...data,
      organizationOwnerId,
      bookingId: data.bookingId,
    });

    // Continue with existing email functionality
    let subject;
    let professionalSubject;
    let adminSubject;

    switch (type) {
      case "completed":
        subject = "Booking Confirmation";
        professionalSubject = "New Booking Alert";
        adminSubject = "New Booking Notification";
        break;
      case "cancelled":
        subject = "Booking Cancelled";
        professionalSubject = "Booking Cancellation Notice";
        adminSubject = "Booking Cancellation Notification";
        break;
      case "rescheduled":
        subject = "Booking Rescheduled";
        professionalSubject = "Booking Rescheduling Notice";
        adminSubject = "Booking Rescheduling Notification";
        break;
      default:
        throw new Error("Invalid email type");
    }

    // Send email to customer
    try {
      if (data.userId) {
        // Registered customer - check preferences
        const customer = await Auth.findById(data.userId);
        if (customer?.emailNotificationsEnabled) {
          const customerTemplate = getEmailTemplate(type, data, "customer");
          await sendEmail(data.customerEmail, subject, customerTemplate);
          console.log(`Email sent to customer: ${data.customerEmail}`);
        }
      } else {
        // Non-registered customer - send by default
        const customerTemplate = getEmailTemplate(type, data, "customer");
        await sendEmail(data.customerEmail, subject, customerTemplate);
        console.log(
          `Email sent to non-registered customer: ${data.customerEmail}`
        );
      }
    } catch (error) {
      console.error("Error sending customer email:", error);
    }

    // Send email to professional/barber
    try {
      if (data.professionalId) {
        const professional = await User.findById(data.professionalId);
        if (professional?.emailNotificationsEnabled) {
          const barberTemplate = getEmailTemplate(type, data, "barber");
          await sendEmail(
            professional.email,
            professionalSubject,
            barberTemplate
          );
          console.log(`Email sent to barber: ${professional.email}`);
        }
      }
    } catch (error) {
      console.error("Error sending barber email:", error);
    }

    // Send email to organization admin
    try {
      if (organizationOwnerId) {
        // Find admin associated with this organization owner
        const admin = await User.findOne({
          createdBy: organizationOwnerId,
          role: "admin",
        });

        if (admin?.emailNotificationsEnabled) {
          const adminTemplate = getEmailTemplate(type, data, "admin");
          await sendEmail(admin.email, adminSubject, adminTemplate);
          console.log(`Email sent to admin: ${admin.email}`);
        }
      }
    } catch (error) {
      console.error("Error sending admin email:", error);
    }

    console.log(`Booking ${type} notifications and emails processed`);
  } catch (error) {
    console.error("Error in sendBookingEmail:", error);
    // Don't throw error to prevent breaking the booking flow
  }
};

// Helper function to get the appropriate email template
const getEmailTemplate = (type, data, role) => {
  switch (type) {
    case "completed":
      return bookingCompletedTemplate(data, role);
    case "cancelled":
      return bookingCancelledTemplate(data, role);
    case "rescheduled":
      return bookingRescheduledTemplate(data, role);
    default:
      throw new Error("Invalid email type");
  }
};

module.exports = {
  sendEmail,
  sendBookingEmail,
};
