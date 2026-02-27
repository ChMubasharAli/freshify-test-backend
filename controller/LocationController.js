const Location = require("../models/Location");

const defaultWorkingHours = [
  { day: "monday", week: 1, start: "", end: "", closed: false },
  { day: "tuesday", week: 1, start: "", end: "", closed: false },
  { day: "wednesday", week: 1, start: "", end: "", closed: false },
  { day: "thursday", week: 1, start: "", end: "", closed: false },
  { day: "friday", week: 1, start: "", end: "", closed: false },
  { day: "saturday", week: 1, start: "", end: "", closed: false },
  { day: "sunday", week: 1, start: "", end: "", closed: false },
]


const createLocation = async (req, res) => {
  try {
    const { name, address, googleLink, enableCashPayments,longitude,latitude, workingHours, description, image } = req.body;

    // Ensure only organization owners can create locations
    if (req.user.role !== "organization_owner") {
      return res.status(403).json({ message: "Access denied. Only organization owners can create locations." });
    }

    const newLocation = new Location({
      name,
      address,
      googleLink,
      enableCashPayments,
      workingHours: Array.isArray(workingHours) && workingHours.length > 0 ? workingHours : defaultWorkingHours,
      description,
      longitude,
      latitude,
      image,
      createdBy: req.user._id, // ✅ Store organization owner ID
    });

    await newLocation.save();

    res.status(201).json({ 
      message: "Location created successfully", 
      location: newLocation // ✅ Return full location data
    });
  } catch (error) {
    console.error("Error in createLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const createLocationBySuperAdmin = async (req, res) => {
  try {
    const { name, address, googleLink, enableCashPayments,longitude,latitude, workingHours, description, image,organizationOwnerId } = req.body;

   
    const newLocation = new Location({
      name,
      address,
      googleLink,
      enableCashPayments,
      workingHours: Array.isArray(workingHours) && workingHours.length > 0 ? workingHours : defaultWorkingHours,
      description,
      image,
      longitude,
      latitude,
      createdBy: organizationOwnerId, // ✅ Store organization owner ID
    });

    await newLocation.save();

    res.status(201).json({ 
      message: "Location created successfully", 
      location: newLocation // ✅ Return full location data
    });
  } catch (error) {
    console.error("Error in createLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getLocations = async (req, res) => {
  try {
    const locations = await Location.find();
    res.json(locations);
  } catch (error) {
    console.error("Error in getLocations:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getLocationById = async (req, res) => {
  try {
    const location = await Location.findById(req.params.id);
    if (!location)
      return res.status(404).json({ message: "Location not found" });
    res.json(location);
  } catch (error) {
    console.error("Error in getLocationById:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getLocationsByOwner = async (req, res) => {
  try {
    const { ownerId } = req.params; // Organization Owner's ID from request params
    
    // Check if this is a public request (no auth) or an authenticated request
    if (!req.user) {
      // Public access - just return the locations for the owner
      const locations = await Location.find({ createdBy: ownerId });
      
      if (!locations || locations.length === 0) {
        return res.status(404).json({ message: "No locations found for this organization owner." });
      }
      
      return res.status(200).json(locations);
    }

    // For authenticated requests, proceed with role-based logic
    const { role, _id: userId } = req.user;

    let locations;

    if (role === "superadmin") {
      locations = await Location.find({ createdBy: ownerId });
    } else if (role === "organization_owner") {
      locations = await Location.find({ createdBy: userId });
    } else if (role === "admin" || role === "customer") {
      locations = await Location.find({ createdBy: ownerId });
    } else {
      return res.status(403).json({ message: "Access denied." });
    }

    if (!locations || locations.length === 0) {
      return res.status(404).json({ message: "No locations found for this organization owner." });
    }

    res.status(200).json(locations);
  } catch (error) {
    console.error("Error in getLocationsByOwner:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const updateLocation = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      address,
      googleLink,
      enableCashPayments,
      workingHours,
      description,
      longitude,
      latitude,
      image,
    } = req.body;

    const location = await Location.findById(id);
    if (!location)
      return res.status(404).json({ message: "Location not found" });

    // Manually update only the provided fields
    location.name = name || location.name;
    location.address = address || location.address;
    location.googleLink = googleLink || location.googleLink;
    location.longitude = longitude ||   location.longitude;
    location.latitude = latitude ||  location.latitude;
    location.enableCashPayments =
      enableCashPayments !== undefined
        ? enableCashPayments
        : location.enableCashPayments;
        location.workingHours =
        Array.isArray(workingHours) && workingHours.length > 0
          ? workingHours
          : location.workingHours;
         location.description = description || location.description;
    location.image = image || location.image;

    await location.save();
    res.json({ message: "Location updated successfully", location });
  } catch (error) {
    console.error("Error in updateLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const deleteLocation = async (req, res) => {
  try {
    const location = await Location.findByIdAndDelete(req.params.id);
    if (!location)
      return res.status(404).json({ message: "Location not found" });
    res.status(200).json({ message: "Location deleted successfully" });
  } catch (error) {
    console.error("Error in deleteLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  createLocation,
  getLocations,
  getLocationById,
  updateLocation,
  getLocationsByOwner,
  deleteLocation,
  createLocationBySuperAdmin
};
