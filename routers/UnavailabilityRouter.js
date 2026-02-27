const express = require('express');
const router = express.Router();

const {
  createUnavailability,
  updateUnavailability,  // Added updateUnavailability
  getUnavailabilityByDate,
  deleteUnavailability,
  getUnavailabilityByProfessional,
} = require('../controller/UnavailabilityController');
const auth = require('../middleware/Auth');
const roleMiddleware = require('../middleware/Role');

// Route to create unavailability slot for a barber
router.post('/create-unavailability', createUnavailability);

// Route to update unavailability slot
router.put('/update-unavailability/:unavailabilityId', updateUnavailability);

// Route to get unavailability slots for a barber on a specific date
router.get('/get-unavailability/:professionalId/:date', getUnavailabilityByDate);

// Route to get unavailability slots for a barber
router.get('/get-unavailability/:professionalId', getUnavailabilityByProfessional);



// Route to delete unavailability slot
router.delete('/delete-unavailability/:unavailabilityId', deleteUnavailability);


module.exports = router;
