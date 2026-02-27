const Unavailability = require('../models/BarberUnavailability');

// Create new unavailability slot for a barber
const createUnavailability = async (req, res) => {
  const { professionalId, date, startTime, endTime } = req.body;

  try {
    const newUnavailability = new Unavailability({
      professionalId,
      date,
      startTime,
      endTime,
    });

    const savedUnavailability = await newUnavailability.save();
    res.status(201).json({
      message: 'Unavailability created successfully.',
      unavailability: savedUnavailability,
    });
  } catch (error) {
    console.error("Error creating unavailability:", error);
    res.status(500).json({ message: "Error creating unavailability" });
  }
};

// Update an existing unavailability slot
const updateUnavailability = async (req, res) => {
  const { unavailabilityId } = req.params;
  const { startTime, endTime, date } = req.body;

  try {
    // Find the unavailability record using its unique ID
    const unavailability = await Unavailability.findById(unavailabilityId);

    if (!unavailability) {
      return res.status(404).json({ message: "Unavailability slot not found" });
    }

    // Update fields if new values are provided; otherwise, keep existing values
    unavailability.startTime = startTime !== undefined ? startTime : unavailability.startTime;
    unavailability.endTime = endTime !== undefined ? endTime : unavailability.endTime;
    unavailability.date = date !== undefined ? date : unavailability.date;

    // Save the updated unavailability
    const updatedUnavailability = await unavailability.save();

    res.status(200).json({
      message: "Unavailability updated successfully",
      unavailability: updatedUnavailability,
    });
  } catch (error) {
    console.error("Error updating unavailability:", error);
    res.status(500).json({ message: "Error updating unavailability" });
  }
};


// Get all unavailability slots for a specific barber on a given date
const getUnavailabilityByDate = async (req, res) => {
  const { professionalId, date } = req.params;

  try {
    const unavailability = await Unavailability.find({
      professionalId,
      date: new Date(date),  // Convert to date object to match
    });

    if (!unavailability) {
      return res.status(404).json({ message: "No unavailability found for this date." });
    }

    res.status(200).json({ unavailability });
  } catch (error) {
    console.error("Error fetching unavailability:", error);
    res.status(500).json({ message: "Error fetching unavailability" });
  }
};
const getUnavailabilityByProfessional = async (req, res) => {
  const { professionalId } = req.params;

  try {
    const unavailability = await Unavailability.find({
      professionalId,
    });

    if (!unavailability || unavailability.length === 0) {
      return res.status(404).json({ message: "No unavailability found for this professional." });
    }

    res.status(200).json({ unavailability });
  } catch (error) {
    console.error("Error fetching unavailability:", error);
    res.status(500).json({ message: "Error fetching unavailability" });
  }
};

const deleteUnavailability = async (req, res) => {
  const { unavailabilityId } = req.params;

  try {
    const unavailability = await Unavailability.findByIdAndDelete(unavailabilityId);

    if (!unavailability) {
      return res.status(404).json({ message: "Unavailability slot not found" });
    }
    res.status(200).json({ message: "Unavailability slot deleted successfully" });
  } catch (error) {
    console.error("Error deleting unavailability:", error);
    res.status(500).json({ message: "Error deleting unavailability" });
  }
};


module.exports = {
  createUnavailability,
  updateUnavailability,
  getUnavailabilityByDate,
  getUnavailabilityByProfessional,
  deleteUnavailability,
};
