const cron = require("node-cron");
const Booking = require("../models/Booking");
const { default: mongoose } = require("mongoose");
const uri = process.env.MONGO_URI; // Replace with your real URI

// Setup cron job to run every minute to check for completed bookings
const setupCompletionCronJob = () => {
  console.log("Setting up booking completion cron job - runs every minute");

  // Run every minute for real-time updates
  cron.schedule("* * * * *", async () => {
    try {
      const now = new Date();
      console.log("Running booking completion check at:", now.toISOString());

      // Find bookings that should be completed
      // Check both 'scheduled' and 'pending' bookings that are not cancelled
      const bookings = await Booking.find({
        status: { $in: ["scheduled", "pending"] }, // Only these statuses can be auto-completed
        isCancelled: false,
        // Remove paymentMethod filter - check all bookings regardless of payment method
      });

      console.log(`Found ${bookings.length} bookings to check for completion`);

      let completedCount = 0;
      const completedBookings = [];

      for (const booking of bookings) {
        try {
          // Create booking end datetime by combining date and end time
          const bookingDate = new Date(booking.bookingDate);

          // Parse the end time (format: "HH:MM")
          const [hours, minutes] = booking.endTime.split(":").map(Number);

          // Set the end time on the booking date
          const bookingEndDateTime = new Date(bookingDate);
          bookingEndDateTime.setHours(hours, minutes, 0, 0);

          console.log(
            `Booking ${
              booking._id
            }: End time = ${bookingEndDateTime.toISOString()}, Current time = ${now.toISOString()}`
          );

          // If booking has ended (current time is past the booking end time)
          if (now > bookingEndDateTime) {
            console.log(`Marking booking ${booking._id} as completed`);

            booking.status = "completed";
            await booking.save();

            completedCount++;
            completedBookings.push({
              id: booking._id,
              organizationOwnerId: booking.organizationOwnerId,
              endTime: bookingEndDateTime,
              totalPrice: booking.totalPrice,
            });
          }
        } catch (bookingError) {
          console.error(
            `Error processing booking ${booking._id}:`,
            bookingError
          );
        }
      }

      if (completedCount > 0) {
        console.log(
          `✅ Auto-completed ${completedCount} bookings:`,
          completedBookings
        );

        // Log the organization owners who got new completed bookings
        const organizationOwners = [
          ...new Set(
            completedBookings.map((b) => b.organizationOwnerId.toString())
          ),
        ];
        console.log(
          `📊 Organizations with new completed bookings: ${organizationOwners.join(
            ", "
          )}`
        );
      } else {
        console.log("No bookings to complete at this time");
      }
    } catch (error) {
      console.error("❌ Error in booking completion cron job:", error);
    }
  });
};
const pingDb = async () => {
  try {
    if (mongoose.connection.readyState !== 1) {
      console.log("⚠️ Mongoose not connected. Reconnecting...");
      await mongoose.connect(uri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
      });
    }

    await mongoose.connection.db.command({ ping: 1 });
    console.log("✅ Pinged MongoDB via Mongoose at", new Date().toISOString());
  } catch (err) {
    console.error("❌ Ping failed:", err.message);
  }
};

// Ping cron job every minute
const setupPingCronJob = () => {
  console.log("📡 Setting up MongoDB ping cron job (every day)");

  cron.schedule("0 3 * * *", () => {
    pingDb();
  });
};

module.exports = {
  setupCompletionCronJob,
  setupPingCronJob,
};
