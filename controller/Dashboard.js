const User = require("../models/User");
const Booking = require("../models/Booking");
const mongoose = require("mongoose");
const Location = require("../models/Location");

const dashboard = async (req, res) => {
  try {
    const { id } = req.params;
    const organizationOwnerId = new mongoose.Types.ObjectId(id);
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);
    const startOfWeek = new Date(now);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);
    
    // Change this to get current week instead of last 7 days
    const startOfCurrentWeek = new Date(now);
    startOfCurrentWeek.setDate(startOfCurrentWeek.getDate() - startOfCurrentWeek.getDay());
    startOfCurrentWeek.setHours(0, 0, 0, 0);
    const endOfCurrentWeek = new Date(startOfCurrentWeek);
    endOfCurrentWeek.setDate(endOfCurrentWeek.getDate() + 6);
    endOfCurrentWeek.setHours(23, 59, 59, 999);
    
    const [
      salesData,
      totalOrdersCount,
      topPerformers,
      popularServices,
      orderThisWeek,
      ordersToday,
      locationsByUser,
      weeklySalesRaw,
      allLocations,
      topCustomers
    ] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            status: "completed",
          },
        },
        {
          $group: {
            _id: null,
            totalSales: { $sum: "$totalPrice" },
            completedOrders: { $sum: 1 },
          },
        },
      ]),
      Booking.countDocuments({
        organizationOwnerId,
      }),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            status: "completed",
          },
        },
        { $group: { _id: "$professionalId", count: { $sum: "$totalPrice" } } },
        { $sort: { count: -1 } },
        { $limit: 2 },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "_id",
            as: "professional",
          },
        },
        { $unwind: "$professional" },
        {
          $project: {
            name: "$professional.name",
            count: 1,
            _id: 0,
          },
        },
      ]),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            status: "completed",
          },
        },
        { $unwind: "$services" },
        { $unwind: "$services" },
        { $match: { "services": { $ne: null } } },
        { 
          $group: { 
            _id: "$services", 
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: "$totalPrice" }
          } 
        },
        { $sort: { totalOrders: -1 } },
        { $limit: 3 },
        {
          $lookup: {
            from: "services",
            let: { serviceId: { $toObjectId: "$_id" } },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$serviceId"] } } }
            ],
            as: "serviceInfo"
          }
        },
        { $unwind: "$serviceInfo" },
        { 
          $project: { 
            service: "$serviceInfo.name", 
            totalOrders: 1,
            totalRevenue: 1,
            _id: 0 
          } 
        }
      ]),
      Booking.countDocuments({
        organizationOwnerId,
        createdAt: { $gte: startOfWeek, $lte: endOfWeek },
      }),
      Booking.countDocuments({
        organizationOwnerId,
        createdAt: { $gte: startOfDay, $lte: endOfDay },
      }),
      User.aggregate([
        {
          $lookup: {
            from: "locations",
            localField: "location",
            foreignField: "_id",
            as: "locationInfo",
          },
        },
        { $unwind: "$locationInfo" },
        {
          $match: {
            "locationInfo.createdBy": organizationOwnerId,
          },
        },
        {
          $group: {
            _id: "$locationInfo.name",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 3 },
        {
          $project: {
            location: "$_id",
            count: 1,
            _id: 0,
          },
        },
      ]),
      // Fixed weekly sales aggregation
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            status: "completed",
            // Use current week instead of last 7 days for better data visibility
            createdAt: {
              $gte: startOfCurrentWeek,
              $lte: endOfCurrentWeek,
            },
          },
        },
        {
          $lookup: {
            from: "locations",
            localField: "location",
            foreignField: "_id",
            as: "locationInfo",
          },
        },
        { $unwind: { path: "$locationInfo", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            date: "$createdAt",
            locationName: { $ifNull: ["$locationInfo.name", "Unknown Location"] },
            totalPrice: 1,
          },
        },
        {
          $group: {
            _id: {
              dayOfWeek: { $dayOfWeek: "$date" },
              location: "$locationName",
            },
            total: { $sum: "$totalPrice" },
          },
        },
        {
          $group: {
            _id: "$_id.dayOfWeek",
            sales: {
              $push: {
                location: "$_id.location",
                total: "$total",
              },
            },
          },
        },
        { $sort: { "_id": 1 } }
      ]),
      Location.find({ createdBy: organizationOwnerId }).distinct("name"),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            status: "completed",
          },
        },
        {
          $group: {
            _id: {
              userId: "$userId",
              name: "$name"
            },
            totalSpent: { $sum: "$totalPrice" },
            orderCount: { $sum: 1 }
          }
        },
        { $sort: { totalSpent: -1 } },
        { $limit: 3 },
        {
          $project: {
            name: "$_id.name",
            totalSpent: 1,
            orderCount: 1,
            _id: 0
          }
        }
      ])
    ]);
    
    // Add debug logging
    console.log("Date ranges:");
    console.log("Current week start:", startOfCurrentWeek);
    console.log("Current week end:", endOfCurrentWeek);
    console.log("Weekly Sales Raw Data:", JSON.stringify(weeklySalesRaw, null, 2));
    console.log("All Locations:", allLocations);
    
    // Check if we have any completed bookings at all
    const allCompletedBookings = await Booking.find({
      organizationOwnerId,
      status: "completed"
    }).select('createdAt location totalPrice').populate('location', 'name');
    
    console.log("All completed bookings:", allCompletedBookings.map(b => ({
      date: b.createdAt,
      location: b.location?.name,
      price: b.totalPrice
    })));
    
    // If current week has no sales, get data from last 30 days
    let finalWeeklySalesRaw = weeklySalesRaw;
    if (weeklySalesRaw.length === 0) {
      console.log("No sales in current week, fetching last 30 days data...");
      const startOfLast30Days = new Date(now);
      startOfLast30Days.setDate(startOfLast30Days.getDate() - 30);
      startOfLast30Days.setHours(0, 0, 0, 0);
      
      finalWeeklySalesRaw = await Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            status: "completed",
            createdAt: {
              $gte: startOfLast30Days,
              $lte: now,
            },
          },
        },
        {
          $lookup: {
            from: "locations",
            localField: "location",
            foreignField: "_id",
            as: "locationInfo",
          },
        },
        { $unwind: { path: "$locationInfo", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            date: "$createdAt",
            locationName: { $ifNull: ["$locationInfo.name", "Unknown Location"] },
            totalPrice: 1,
          },
        },
        {
          $group: {
            _id: {
              dayOfWeek: { $dayOfWeek: "$date" },
              location: "$locationName",
            },
            total: { $sum: "$totalPrice" },
          },
        },
        {
          $group: {
            _id: "$_id.dayOfWeek",
            sales: {
              $push: {
                location: "$_id.location",
                total: "$total",
              },
            },
          },
        },
        { $sort: { "_id": 1 } }
      ]);
      
      console.log("Last 30 days weekly sales data:", JSON.stringify(finalWeeklySalesRaw, null, 2));
    }
    
    const dayMap = {
      1: "Sun",
      2: "Mon",
      3: "Tue",
      4: "Wed",
      5: "Thu",
      6: "Fri",
      7: "Sat",
    };
    const daysOfWeekOrder = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const filledData = daysOfWeekOrder.map((day) => ({
      day,
      ...Object.fromEntries(allLocations.map((l) => [l, 0])),
    }));
    
    finalWeeklySalesRaw.forEach((dayData) => {
      const dayAbbr = dayMap[dayData._id];
      const dayEntry = filledData.find((d) => d.day === dayAbbr);
      if (dayEntry) {
        dayData.sales.forEach((sale) => {
          if (allLocations.includes(sale.location)) {
            dayEntry[sale.location] = sale.total;
          } else {
            // If location not in allLocations, add it dynamically
            if (!dayEntry.hasOwnProperty(sale.location)) {
              // Add this location to all days
              filledData.forEach(day => {
                if (!day.hasOwnProperty(sale.location)) {
                  day[sale.location] = 0;
                }
              });
            }
            dayEntry[sale.location] = sale.total;
          }
        });
      }
    });
    
    const totalSales = salesData[0]?.totalSales || 0;
    const completedOrders = salesData[0]?.completedOrders || 0;
    const averageSalesPrice = completedOrders > 0 ? totalSales / completedOrders : 0;
    
    res.status(200).json({
      TotalSales: totalSales,
      AverageSalesPrice: averageSalesPrice,
      TopPerformer: topPerformers,
      PopularServices: popularServices,
      MostSoldService: popularServices[0] || {
        service: "",
        totalOrders: 0,
        totalRevenue: 0
      },
      TotalOrders: totalOrdersCount,
      OrderThisWeek: orderThisWeek,
      OrdersToday: ordersToday,
      LocationsByUser: locationsByUser,
      WeeklyLocationSales: filledData,
      TopCustomers: topCustomers
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};


const adminDashboard = async (req, res) => {
  try {
    const { id, locationId } = req.params;
    const organizationOwnerId = new mongoose.Types.ObjectId(id);
    const locationObjectId = new mongoose.Types.ObjectId(locationId);

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);
    const startOfWeek = new Date(now);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    // Align with dashboard's current week logic
    const startOfCurrentWeek = new Date(now);
    startOfCurrentWeek.setDate(startOfCurrentWeek.getDate() - startOfCurrentWeek.getDay());
    startOfCurrentWeek.setHours(0, 0, 0, 0);
    const endOfCurrentWeek = new Date(startOfCurrentWeek);
    endOfCurrentWeek.setDate(endOfCurrentWeek.getDate() + 6);
    endOfCurrentWeek.setHours(23, 59, 59, 999);

    const [
      salesData,
      totalOrdersCount,
      topPerformers,
      popularServices,
      orderThisWeek,
      ordersToday,
      topCustomers,
      weeklySalesRaw,
      location
    ] = await Promise.all([
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            location: locationObjectId,
            status: "completed",
          },
        },
        {
          $group: {
            _id: null,
            totalSales: { $sum: "$totalPrice" },
            completedOrders: { $sum: 1 },
          },
        },
      ]),
      Booking.countDocuments({
        organizationOwnerId,
        location: locationObjectId,
      }),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            location: locationObjectId,
            status: "completed",
          },
        },
        { $group: { _id: "$professionalId", count: { $sum: "$totalPrice" } } },
        { $sort: { count: -1 } },
        { $limit: 2 },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "_id",
            as: "professional",
          },
        },
        { $unwind: "$professional" },
        {
          $project: {
            name: "$professional.name",
            count: 1,
            _id: 0,
          },
        },
      ]),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            location: locationObjectId,
            status: "completed",
          },
        },
        { $unwind: "$services" },
        { $unwind: "$services" },
        { $match: { services: { $ne: null } } },
        {
          $group: {
            _id: "$services",
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: "$totalPrice" },
          },
        },
        { $sort: { totalOrders: -1 } },
        { $limit: 3 },
        {
          $lookup: {
            from: "services",
            let: { serviceId: { $toObjectId: "$_id" } },
            pipeline: [{ $match: { $expr: { $eq: ["$_id", "$$serviceId"] } } }],
            as: "serviceInfo",
          },
        },
        { $unwind: "$serviceInfo" },
        {
          $project: {
            service: "$serviceInfo.name",
            totalOrders: 1,
            totalRevenue: 1,
            _id: 0,
          },
        },
      ]),
      Booking.countDocuments({
        organizationOwnerId,
        location: locationObjectId,
        createdAt: { $gte: startOfWeek, $lte: endOfWeek },
      }),
      Booking.countDocuments({
        organizationOwnerId,
        location: locationObjectId,
        createdAt: { $gte: startOfDay, $lte: endOfDay },
      }),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            location: locationObjectId,
            status: "completed",
          },
        },
        {
          $group: {
            _id: {
              userId: "$userId",
              name: "$name",
            },
            totalSpent: { $sum: "$totalPrice" },
            orderCount: { $sum: 1 },
          },
        },
        { $sort: { totalSpent: -1 } },
        { $limit: 3 },
        {
          $project: {
            name: "$_id.name",
            totalSpent: 1,
            orderCount: 1,
            _id: 0,
          },
        },
      ]),
      Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            location: locationObjectId,
            status: "completed",
            createdAt: {
              $gte: startOfCurrentWeek,
              $lte: endOfCurrentWeek,
            },
          },
        },
        {
          $project: {
            date: "$createdAt",
            totalPrice: 1,
          },
        },
        {
          $group: {
            _id: { $dayOfWeek: "$date" },
            total: { $sum: "$totalPrice" },
          },
        },
        { $sort: { "_id": 1 } },
      ]),
      Location.findById(locationObjectId),
    ]);

    // Debug logging
    console.log("Date ranges:");
    console.log("Current week start:", startOfCurrentWeek);
    console.log("Current week end:", endOfCurrentWeek);
    console.log("Weekly Sales Raw Data:", JSON.stringify(weeklySalesRaw, null, 2));

    // Check all completed bookings for debugging
    const allCompletedBookings = await Booking.find({
      organizationOwnerId,
      location: locationObjectId,
      status: "completed",
    }).select("createdAt location totalPrice").populate("location", "name");

    console.log(
      "All completed bookings:",
      allCompletedBookings.map((b) => ({
        date: b.createdAt,
        location: b.location?.name,
        price: b.totalPrice,
      }))
    );

    // Fallback to last 30 days if no sales in current week
    let finalWeeklySalesRaw = weeklySalesRaw;
    if (weeklySalesRaw.length === 0) {
      console.log("No sales in current week, fetching last 30 days data...");
      const startOfLast30Days = new Date(now);
      startOfLast30Days.setDate(startOfLast30Days.getDate() - 30);
      startOfLast30Days.setHours(0, 0, 0, 0);

      finalWeeklySalesRaw = await Booking.aggregate([
        {
          $match: {
            organizationOwnerId,
            location: locationObjectId,
            status: "completed",
            createdAt: {
              $gte: startOfLast30Days,
              $lte: now,
            },
          },
        },
        {
          $project: {
            date: "$createdAt",
            totalPrice: 1,
          },
        },
        {
          $group: {
            _id: { $dayOfWeek: "$date" },
            total: { $sum: "$totalPrice" },
          },
        },
        { $sort: { "_id": 1 } },
      ]);

      console.log("Last 30 days weekly sales data:", JSON.stringify(finalWeeklySalesRaw, null, 2));
    }

    const dayMap = {
      1: "Sun",
      2: "Mon",
      3: "Tue",
      4: "Wed",
      5: "Thu",
      6: "Fri",
      7: "Sat",
    };

    const daysOfWeekOrder = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const locationName = location ? location.name : "Unknown Location";

    // Initialize weekly sales data
    const weeklySales = daysOfWeekOrder.map((day) => ({
      day,
      [locationName]: 0,
    }));

    // Fill in the actual sales data
    finalWeeklySalesRaw.forEach((dayData) => {
      const dayAbbr = dayMap[dayData._id];
      const dayEntry = weeklySales.find((d) => d.day === dayAbbr);
      if (dayEntry) {
        dayEntry[locationName] = dayData.total;
      }
    });

    const totalSales = salesData[0]?.totalSales || 0;
    const completedOrders = salesData[0]?.completedOrders || 0;
    const averageSalesPrice = completedOrders > 0 ? totalSales / completedOrders : 0;

    res.status(200).json({
      TotalSales: totalSales,
      AverageSalesPrice: averageSalesPrice,
      TopPerformer: topPerformers,
      PopularServices: popularServices,
      MostSoldService: popularServices[0] || {
        service: "",
        totalOrders: 0,
        totalRevenue: 0,
      },
      TotalOrders: totalOrdersCount,
      OrderThisWeek: orderThisWeek,
      OrdersToday: ordersToday,
      TopCustomers: topCustomers,
      WeeklyLocationSales: weeklySales,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

const getMostSoldService = async (req, res) => {
  try {
    const { id } = req.params;
    const organizationOwnerId = new mongoose.Types.ObjectId(id);

    const popularServices = await Booking.aggregate([
      {
        $match: {
          organizationOwnerId,
          status: "completed",
        },
      },
      { $unwind: "$services" },
      { $unwind: "$services" },
      { $match: { "services": { $ne: null } } },
      { 
        $group: { 
          _id: "$services", 
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: "$totalPrice" }
        } 
      },
      { $sort: { totalOrders: -1 } },
      { $limit: 1 },
      {
        $lookup: {
          from: "services",
          let: { serviceId: { $toObjectId: "$_id" } },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$serviceId"] } } }
          ],
          as: "serviceInfo"
        }
      },
      { $unwind: "$serviceInfo" },
      { 
        $project: { 
          service: "$serviceInfo.name", 
          totalOrders: 1,
          totalRevenue: 1,
          _id: 0 
        } 
      }
    ]);

    res.status(200).json({
      MostSoldService: popularServices[0] || {
        service: "",
        totalOrders: 0,
        totalRevenue: 0
      }
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

const getAdminMostSoldService = async (req, res) => {
  try {
    const { id, locationId } = req.params;
    const organizationOwnerId = new mongoose.Types.ObjectId(id);
    const locationObjectId = new mongoose.Types.ObjectId(locationId);

    // Add debug logging
    console.log('Searching for bookings with:', {
      organizationOwnerId: organizationOwnerId.toString(),
      locationId: locationObjectId.toString()
    });

    // First check if any bookings exist
    const bookingsCount = await Booking.countDocuments({
      organizationOwnerId,
      location: locationObjectId,
    });

    console.log('Total bookings found:', bookingsCount);

    // Check completed bookings
    const completedBookingsCount = await Booking.countDocuments({
      organizationOwnerId,
      location: locationObjectId,
      status: "completed",
    });

    console.log('Completed bookings found:', completedBookingsCount);

    const popularServices = await Booking.aggregate([
      {
        $match: {
          organizationOwnerId,
          location: locationObjectId,
          status: "completed",
        },
      },
      { $unwind: "$services" },
      { $unwind: "$services" },
      { $match: { "services": { $ne: null } } },
      { 
        $group: { 
          _id: "$services", 
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: "$totalPrice" }
        } 
      },
      { $sort: { totalOrders: -1 } },
      { $limit: 1 },
      {
        $lookup: {
          from: "services",
          let: { serviceId: { $toObjectId: "$_id" } },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$serviceId"] } } }
          ],
          as: "serviceInfo"
        }
      },
      { $unwind: "$serviceInfo" },
      { 
        $project: { 
          service: "$serviceInfo.name", 
          totalOrders: 1,
          totalRevenue: 1,
          _id: 0 
        } 
      }
    ]);

    // Log the aggregation results
    console.log('Aggregation results:', popularServices);

    res.status(200).json({
      MostSoldService: popularServices[0] || {
        service: "",
        totalOrders: 0,
        totalRevenue: 0
      }
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

const getLocationTopPerformers = async (req, res) => {
  try {
    const { id, locationId } = req.params;
    const organizationOwnerId = new mongoose.Types.ObjectId(id);
    const locationObjectId = new mongoose.Types.ObjectId(locationId);

    const topPerformers = await Booking.aggregate([
      {
        $match: {
          organizationOwnerId,
          location: locationObjectId,
          status: "completed",
        },
      },
      {
        $group: {
          _id: "$professionalId",
          totalRevenue: { $sum: "$totalPrice" },
          totalOrders: { $sum: 1 }
        }
      },
      { $sort: { totalRevenue: -1 } },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "professional"
        }
      },
      { $unwind: "$professional" },
      {
        $project: {
          name: "$professional.name",
          totalRevenue: 1,
          totalOrders: 1,
          _id: 0
        }
      }
    ]);

    res.status(200).json({
      topPerformers: topPerformers
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

const getOrganizationTopPerformers = async (req, res) => {
  try {
    const { id } = req.params;
    const organizationOwnerId = new mongoose.Types.ObjectId(id);

    const topPerformers = await Booking.aggregate([
      {
        $match: {
          organizationOwnerId,
          status: "completed",
        },
      },
      {
        $group: {
          _id: "$professionalId",
          totalRevenue: { $sum: "$totalPrice" },
          totalOrders: { $sum: 1 }
        }
      },
      { $sort: { totalRevenue: -1 } },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "professional"
        }
      },
      { $unwind: "$professional" },
      {
        $lookup: {
          from: "locations",
          localField: "professional.location",
          foreignField: "_id",
          as: "locationInfo"
        }
      },
      { $unwind: "$locationInfo" },
      {
        $project: {
          name: "$professional.name",
          location: "$locationInfo.name",
          totalRevenue: 1,
          totalOrders: 1,
          _id: 0
        }
      }
    ]);

    res.status(200).json({
      topPerformers: topPerformers
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  dashboard,
  adminDashboard,
  getMostSoldService,
  getAdminMostSoldService,
  getLocationTopPerformers,
  getOrganizationTopPerformers
};