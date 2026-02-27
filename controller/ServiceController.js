const Service = require("../models/Service");
const mongoose = require("mongoose");

//  Create a new service
const createService = async (req, res) => {
  try {
    const { name, category, description, locations, duration, price } =
      req.body;
    if (!locations || locations.length === 0) {
      return res.status(400).json({ message: "Locations are required" });
    }
    if (!price) {
      return res.status(400).json({ message: "Price is required" });
    }
    const newService = new Service({
      name,
      category,
      description,
      locations,
      duration,
      price,
      createdBy: req.user.createdBy || req.user._id,
    });
    await newService.save();
    res
      .status(201)
      .json({ message: "Service created successfully", newService });
  } catch (error) {
    console.error("Error in createService:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const createServiceBySuperadmin = async (req, res) => {
  try {
    const { name, category, description, locations, duration, price,organizationOwnerId} =
      req.body;
    if (!locations || locations.length === 0) {
      return res.status(400).json({ message: "Locations are required" });
    }
    if (!price) {
      return res.status(400).json({ message: "Price is required" });
    }
    const newService = new Service({
      name,
      category,
      description,
      locations,
      duration,
      price,
      createdBy: organizationOwnerId,
    });
    await newService.save();
    res
      .status(201)
      .json({ message: "Service created successfully", newService });
  } catch (error) {
    console.error("Error in createService:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// Get all services
const getServices = async (req, res) => {
  try {
    const services = await Service.find();
    res.status(200).json(services);
  } catch (error) {
    console.error("Error in getServices:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const getServicesByOwner = async (req, res) => {
  try {
    const { organizationOwnerId } = req.params;  // Get the organization owner ID from request params
    const { role, _id: userId } = req.user;  // Get the role and userId of the authenticated user

    let services;

    // If the user is a SuperAdmin, return services for the specific organization owner (ownerId from params)
    if (role === "superadmin") {
      services = await Service.find({ createdBy:new mongoose.Types.ObjectId(organizationOwnerId) })  // SuperAdmin sees services for the given ownerId
        .populate("locations", "name address")
        .populate("createdBy", "name email");
    } else if (role === "organization_owner") {
      // If the user is an Organization Owner, return their own services
      services = await Service.find({ createdBy: userId })  // Only return services created by the current org owner
        .populate("locations", "name address")
        .populate("createdBy", "name email");
    } else if (role === "admin") {
      // If the user is an Admin, return services created by their assigned Organization Owner
      services = await Service.find({ createdBy: mongoose.Types.ObjectId(organizationOwnerId) })  // Admin sees services of their organization owner
        .populate("locations", "name address")
        .populate("createdBy", "name email");
    } else {
      return res.status(403).json({ message: "Access denied." });
    }

    // If no services found, return a 404 error
    if (!services || services.length === 0) {
      return res.status(404).json({ message: "No services found for this organization owner." });
    }

    res.status(200).json(services);  // Send the services as the response
  } catch (error) {
    console.error("Error in getServicesByOwner:", error);
    res.status(500).json({ message: "Server error" });
  }
};


//Get service for a specific location
const getServiceByLocation = async (req, res) => {
  try {
    const { locationId } = req.params;
    const services = await Service.find({ locations: locationId }).populate(
      "locations",
      "name address"
    );
    res.status(200).json(services);
  } catch (error) {
    console.error("Error in getServiceByLocation:", error);
    res.status(500).json({ message: "Server error" });
  }
};



const updateService = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, category, description,price, locations, duration } = req.body;
    const service = await Service.findById(id);
    if (!service) return res.status(404).json({ message: "Service not found" });
    service.name = name || service.name;
    service.category = category || service.category;
    service.description = description || service.description;
    service.locations = locations || service.locations;
    service.duration = duration || service.duration;
    service.price = price || service.price;
    await service.save();
    res.status(200).json({ message: "Service updated successfully" });
  } catch (error) {
    console.error("Error in updateService:", error);
    res.status(500).json({ message: "Server error" });
  }
};

const deleteService = async (req, res) => {
  try {
    const service = await Service.findByIdAndDelete(req.params.id);
    if (!service) return res.status(404).json({ message: "Service not found" });
    res.status(200).json({ message: "Service deleted successfully" });
  } catch (error) {
    console.error("Error in deleteService:", error);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  createService,
  getServices,
  getServiceByLocation,
  updateService,
  getServicesByOwner,
  deleteService,
  createServiceBySuperadmin,
};
