require('dotenv').config();  // Add this line at the top

const { google } = require("googleapis");
const Auth = require("../models/Auth");

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.REDIRECT_URI
);

// Function to generate OAuth URL
const googleAuth = async (req, res) => {
  try {
    console.log("REDIRECT_URI being used:", process.env.REDIRECT_URI);
    const url = oauth2Client.generateAuthUrl({
      access_type: "offline", // Request offline access to get refresh tokens
      prompt: "consent", // Always prompt for consent
      scope: ["https://www.googleapis.com/auth/calendar"], // The scope you need access to
      state: req.user ? req.user._id.toString() : null, // Pass user ID as state parameter
    });
    res.json({ url });
  } catch (error) {
    console.error("Error generating auth URL:", error);
    res.status(500).json({ message: "Error generating auth URL" });
  }
};

// Google callback handler
const googleCallback = async (req, res) => {
  console.log("Google callback received:", req.query);
  const { code, state } = req.query; // Get the authorization code and user ID from the query

  if (!code) {
    return res.status(400).json({ message: "Authorization code is required" });
  }

  try {
    // Exchange the authorization code for tokens
    const { tokens } = await oauth2Client.getToken(code);
    
    // If state contains user ID, store tokens in that user's document
    if (state) {
      const user = await Auth.findById(state);
      if (user) {
        user.googleAuth = tokens;
        user.googleCalendarEnabled = true;
        await user.save();
      }
    }

    // Redirect to frontend after successful authentication
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/google-auth-success`);
  } catch (error) {
    console.error("Error retrieving access token", error);
    res.status(500).json({ error: "Failed to retrieve access token" });
  }
};

// Helper function to set up authenticated calendar client
const getCalendarClient = async (userId) => {
  const user = await Auth.findById(userId);
  if (!user || !user.googleAuth) {
    throw new Error("User not authenticated with Google");
  }

  // Check if token is expired and refresh if needed
  if (user.googleAuth.expiry_date < Date.now()) {
    oauth2Client.setCredentials(user.googleAuth);
    const { credentials } = await oauth2Client.refreshAccessToken();
    
    // Update stored tokens
    user.googleAuth = credentials;
    await user.save();
  }

  oauth2Client.setCredentials(user.googleAuth);
  return google.calendar({ version: "v3", auth: oauth2Client });
};

// Create calendar event
const createEvent = async (booking) => {
  try {
    // If booking has userId, use that user's calendar
    if (booking.userId) {
      const calendar = await getCalendarClient(booking.userId);
      
      // Calculate end time (1 hour after start time by default)
      const startDateTime = new Date(`${booking.bookingDate.toISOString().split('T')[0]}T${booking.bookingTime}`);
      const endDateTime = new Date(startDateTime.getTime() + 60 * 60 * 1000);
      
      // Create event details
      const eventDetails = {
        summary: `Appointment: ${booking.services.flat().join(", ")}`,
        location: booking.location,
        description: `Your appointment has been booked.`,
        start: {
          dateTime: startDateTime.toISOString(),
          timeZone: "UTC",
        },
        end: {
          dateTime: endDateTime.toISOString(),
          timeZone: "UTC",
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'email', minutes: 60 },
            { method: 'popup', minutes: 30 },
          ],
        },
      };
      
      // Insert event into calendar
      const result = await calendar.events.insert({
        calendarId: "primary",
        resource: eventDetails,
        sendUpdates: "all", // Send notifications to attendees
      });
      
      // Store event ID in booking
      booking.googleCalendarEventId = result.data.id;
      await booking.save();
      
      return result.data;
    }
    
    throw new Error("User ID not provided in booking");
  } catch (err) {
    console.error("Google Calendar Error:", err);
    throw new Error(`Failed to create calendar event: ${err.message}`);
  }
};

// Update calendar event
const updateEvent = async (booking) => {
  try {
    if (!booking.googleCalendarEventId) {
      throw new Error("No Google Calendar event ID associated with this booking");
    }
    
    if (booking.userId) {
      const calendar = await getCalendarClient(booking.userId);
      
      // Calculate updated times
      const startDateTime = new Date(`${booking.bookingDate.toISOString().split('T')[0]}T${booking.bookingTime}`);
      const endDateTime = new Date(startDateTime.getTime() + 60 * 60 * 1000);
      
      // Create updated event details
      const eventDetails = {
        summary: `Appointment: ${booking.services.flat().join(", ")}`,
        location: booking.location,
        description: `Your appointment has been updated.`,
        start: {
          dateTime: startDateTime.toISOString(),
          timeZone: "UTC",
        },
        end: {
          dateTime: endDateTime.toISOString(),
          timeZone: "UTC",
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'email', minutes: 60 },
            { method: 'popup', minutes: 30 },
          ],
        },
      };
      
      // Update event
      const result = await calendar.events.update({
        calendarId: "primary",
        eventId: booking.googleCalendarEventId,
        resource: eventDetails,
        sendUpdates: "all",
      });
      
      return result.data;
    }
    
    throw new Error("User ID not provided in booking");
  } catch (err) {
    console.error("Google Calendar Error:", err);
    throw new Error(`Failed to update calendar event: ${err.message}`);
  }
};

// Delete calendar event
const deleteEvent = async (booking) => {
  try {
    if (!booking.googleCalendarEventId) {
      throw new Error("No Google Calendar event ID associated with this booking");
    }
    
    if (booking.userId) {
      const calendar = await getCalendarClient(booking.userId);
      
      // Delete event
      await calendar.events.delete({
        calendarId: "primary",
        eventId: booking.googleCalendarEventId,
        sendUpdates: "all",
      });
      
      // Remove event ID from booking
      booking.googleCalendarEventId = null;
      await booking.save();
      
      return { message: "Event deleted successfully" };
    }
    
    throw new Error("User ID not provided in booking");
  } catch (err) {
    console.error("Google Calendar Error:", err);
    throw new Error(`Failed to delete calendar event: ${err.message}`);
  }
};

// Check if user has Google Calendar enabled
const checkGoogleAuth = async (req, res) => {
  try {
    const userId = req.user._id;
    const user = await Auth.findById(userId);
    
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    return res.status(200).json({
      googleCalendarEnabled: user.googleCalendarEnabled || false
    });
  } catch (error) {
    console.error("Error checking Google auth:", error);
    res.status(500).json({ message: "Error checking Google auth status" });
  }
};

// Disconnect Google account
const disconnectGoogle = async (req, res) => {
  try {
    const userId = req.user._id;
    const user = await Auth.findById(userId);
    
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    user.googleAuth = null;
    user.googleCalendarEnabled = false;
    await user.save();
    
    return res.status(200).json({ message: "Google account disconnected successfully" });
  } catch (error) {
    console.error("Error disconnecting Google account:", error);
    res.status(500).json({ message: "Error disconnecting Google account" });
  }
};

module.exports = {
  googleAuth,
  googleCallback,
  createEvent,
  updateEvent,
  deleteEvent,
  checkGoogleAuth,
  disconnectGoogle,
};