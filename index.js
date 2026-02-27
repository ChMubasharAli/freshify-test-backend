const express = require("express");
require("dotenv").config();
require("./db/mongoose");
const {
  setupCompletionCronJob,
  setupPingCronJob,
} = require("./utils/cronJobs");

const app = express();
const port = process.env.PORT || 3000;
const cors = require("cors");
const authRouter = require("./routers/AuthRouter");
const locationRouter = require("./routers/LocationRouter");
const serviceRouter = require("./routers/ServiceRouter");
const userRouter = require("./routers/UserRouter");
const paymentRouter = require("./routers/PaymentRouter");
const stripeConnectRouter = require("./routers/StripeConnectRouter");
const connectWebhookRouter = require("./routers/StripeConnectWebhookRouter");
const GoogleRouter = require("./routers/GoogleRouter");
const BookingRouter = require("./routers/BookingRouter");
const UnavailabilityRouter = require("./routers/UnavailabilityRouter");
const SettingsRouter = require("./routers/SettingsRouter");
const TransactionRouter = require("./routers/TransactionRouter");
const SubscriptionPlanRouter = require("./routers/SubscriptionPlanRouter");
const notificationRouter = require("./routers/notificationRouter");
app.use(cors());

// Special middleware for Stripe webhooks - must be before express.json()
app.use("/api/connect/webhook", express.raw({ type: "application/json" }));

// Regular middleware for all other routes
app.use(express.json());

app.use("/api", authRouter);
app.use("/api", locationRouter);
app.use("/api", serviceRouter);
app.use("/api", userRouter);
app.use("/api", paymentRouter);
app.use("/api", stripeConnectRouter);
app.use("/api/connect/webhook", connectWebhookRouter);
app.use("/api", GoogleRouter);
app.use("/api", BookingRouter);
app.use("/api", UnavailabilityRouter);
app.use("/api", SettingsRouter);
app.use("/api", TransactionRouter);
app.use("/api", SubscriptionPlanRouter);
app.use("/api", notificationRouter);

app.get("/", (req, res) => {
  res.send("Welcome to the authentication API");
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);

  // Initialize cron jobs
  setupCompletionCronJob();
  setupPingCronJob();
});
