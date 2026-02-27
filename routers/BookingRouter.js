const {
    createBooking,
    getAllBookings,
    getBookingById,
    rescheduleBooking,
    isSeen,
    cancelBooking,
    changeStatus,
    getUnavailableSlots,
    checkCustomerExists
  } = require("../controller/BookingController");
  const auth = require("../middleware/Auth");
  const express = require("express");
  const router = express.Router();
  router.post("/create-booking", createBooking);
  router.post("/get-all-bookings", auth, getAllBookings);
  router.get("/get-booking/:id", getBookingById);
  router.put("/reschedule-booking/:id", rescheduleBooking);
  router.put("/is-seen/:id", isSeen);
  router.put("/cancel-booking/:id", cancelBooking);
  router.put("/change-status/:id", changeStatus);
  router.get('/unavailable-slots/:professionalId/:bookingDate', getUnavailableSlots);
  router.post('/check-customer-exists', checkCustomerExists);

  module.exports = router;