const cron = require("node-cron");
const { MongoClient } = require("mongodb");

// MongoDB Connection URI
const uri = "YOUR_ATLAS_CONNECTION_URI"; // Replace with your real URI

// Pinging function
async function pingDb() {
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db("admin"); // or your actual DB name
    await db.command({ ping: 1 });
    console.log("✅ Pinged MongoDB at", new Date().toISOString());
  } catch (err) {
    console.error("❌ Ping failed:", err.message);
  } finally {
    await client.close();
  }
}

// 🔁 MongoDB ping every minute
cron.schedule("* * * * *", () => {
  console.log("🔁 Running MongoDB ping at", new Date().toISOString());
  pingDb();
});
