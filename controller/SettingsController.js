const Settings = require("../models/Settings");

const getSettings = async (req, res) => {
    try {
      const { organizationOwnerId } = req.params;
      
      if (!organizationOwnerId) {
        return res.status(400).json({ message: "Organization owner ID is required" });
      }

      let settings = await Settings.findOne({ organizationOwnerId }).select("bookingWindowMonths timeRestrictionHours");
      
      // If no settings exist, return default values
      if (!settings) {
        return res.json({
          bookingWindowMonths: 2, // Default value
          timeRestrictionHours: 2, // Default value
        });
      }
      
      res.json({ 
        bookingWindowMonths: settings.bookingWindowMonths,
        timeRestrictionHours: settings.timeRestrictionHours
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  };

  const updateSettings = async (req, res) => {
    try {
      const { organizationOwnerId } = req.params;
      const { bookingWindowMonths, timeRestrictionHours } = req.body;
      
      if (!organizationOwnerId) {
        return res.status(400).json({ message: "Organization owner ID is required" });
      }

      // Check if at least one parameter is provided
      if (bookingWindowMonths === undefined && timeRestrictionHours === undefined) {
        return res.status(400).json({ message: "No settings provided to update" });
      }
      
      // Validate bookingWindowMonths only if provided
      if (bookingWindowMonths !== undefined && (bookingWindowMonths < 1 || bookingWindowMonths > 12)) {
        return res.status(400).json({ message: "Invalid booking window" });
      }
      
      // Validate timeRestrictionHours only if provided
      if (timeRestrictionHours !== undefined && (timeRestrictionHours < 1 || timeRestrictionHours > 24)) {
        return res.status(400).json({ message: "Invalid time restriction hours" });
      }
  
      let settings = await Settings.findOne({ organizationOwnerId });
      
      if (!settings) {
        // Create new settings with defaults for any missing fields
        const newSettings = {
          organizationOwnerId,
          updatedBy: req.user._id
        };
        
        // Use provided values or defaults
        if (bookingWindowMonths !== undefined) {
          newSettings.bookingWindowMonths = bookingWindowMonths;
        } else {
          newSettings.bookingWindowMonths = 2; // Default
        }
        
        if (timeRestrictionHours !== undefined) {
          newSettings.timeRestrictionHours = timeRestrictionHours;
        } else {
          newSettings.timeRestrictionHours = 2; // Default
        }
        
        settings = new Settings(newSettings);
      } else {
        // Update only the fields that were provided
        if (bookingWindowMonths !== undefined) {
          settings.bookingWindowMonths = bookingWindowMonths;
        }
        
        if (timeRestrictionHours !== undefined) {
          settings.timeRestrictionHours = timeRestrictionHours;
        }
        
        settings.updatedBy = req.user._id;
      }
  
      await settings.save();
      
      // Return only the updated fields
      const response = { message: "Settings updated" };
      
      if (bookingWindowMonths !== undefined) {
        response.bookingWindowMonths = settings.bookingWindowMonths;
      }
      
      if (timeRestrictionHours !== undefined) {
        response.timeRestrictionHours = settings.timeRestrictionHours;
      }
      
      res.json(response);
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  };
module.exports = { getSettings, updateSettings };