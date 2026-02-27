const mongoose = require("mongoose");
require("./db/mongoose"); // Your DB connection
const bcrypt = require("bcrypt");
const Auth = require("./models/Auth"); // Adjust path if needed

const seedSuperAdmin = async () => {
  try {
    console.log("Seed Starting");
    const email = "superadmin@example.com";
    const password = "superadmin";

    // Check if the super admin already exists
    const existingSuperAdmin = await Auth.findOne({
      email,
      role: "superadmin",
    });
    if (existingSuperAdmin) {
      console.log("Super Admin already exists");
      return;
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 8);

    // Create a new super admin user
    const newSuperAdmin = new Auth({
      name: "Super Admin",
      email,
      password: hashedPassword,
      role: "superadmin",
      phone: "0000000000",
      isVerified: true, // Mark the super admin as verified directly
    });

    // Save the super admin to the database
    await newSuperAdmin.save();
    console.log("Super Admin created successfully");
  } catch (error) {
    console.error("Error creating Super Admin:", error.message);
  } finally {
    console.log("Seed Finnish");
    await mongoose.connection.close();
    process.exit(0);
  }
};

// Run the script
seedSuperAdmin();
