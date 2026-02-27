const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const Payment = require("../models/Payment");
const CustomerPayment = require("../models/CustomerPayment");
const Transaction = require("../models/Transaction");
const Auth = require("../models/Auth");
const StripeConnect = require("../models/StripeConnect");
const SubscriptionPlan = require("../models/SubscriptionPlan");
const PDFDocument = require("pdfkit");
const { createPaymentNotifications } = require("../utils/notifications");
const Notification = require("../models/Notification");
const subscribe = async (req, res) => {
  try {
    const { plan } = req.body;

    if (!plan) {
      return res.status(400).json({ message: "Please provide a plan" });
    }

    let customerId = req.user.stripeCustomerId;
    if (!customerId) {
      // ✅ Create a new customer in Stripe
      const customer = await stripe.customers.create({
        email: req.user.email,
      });

      customerId = customer.id; // ✅ Ensure it's a string
      await Auth.findByIdAndUpdate(req.user._id, {
        stripeCustomerId: customerId,
      });
    }

    // ✅ Ensure `customerId` is a string before passing it to Stripe
    if (typeof customerId !== "string") {
      throw new Error(
        "Invalid customerId: Expected a string, got " + typeof customerId
      );
    }

    const subscriptionPlan = await SubscriptionPlan.findOne({
      name: plan,
      isActive: true,
    });

    if (!subscriptionPlan) {
      return res.status(400).json({ message: "Invalid or inactive plan" });
    }

    const priceId = subscriptionPlan.stripePriceId;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId, // ✅ Ensure it's a string
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${process.env.BASE_URL}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.BASE_URL}/cancel`,
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error("❌ Error creating subscription session:", error);
    res.status(500).json({
      message: "Error creating subscription session",
      error: error.message,
    });
  }
};

// ✅ HANDLE SUCCESSFUL PAYMENT
const subscriptionSuccess = async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) {
      return res.status(400).json({ message: "Session ID is required" });
    }
    // :white_check_mark: Retrieve session details from Stripe
    const session = await stripe.checkout.sessions.retrieve(session_id, {
      expand: ["subscription", "customer"],
    });
    // Log the complete session data for debugging
    // console.log(":white_check_mark: Stripe Session Data:", session);
    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }
    // :white_check_mark: Extract `customerId` and ensure it's a string
    let customerId = session.customer;
    if (typeof customerId === "object" && customerId.id) {
      customerId = customerId.id; // :white_check_mark: Extract only the ID
    }
    if (!customerId || typeof customerId !== "string") {
      console.error(":x: Error: Invalid customer ID:", customerId);
      return res
        .status(400)
        .json({ message: "Invalid customer ID in session data" });
    }
    // :white_check_mark: Retrieve customer email correctly
    let customerEmail = session.customer_email;
    if (!customerEmail) {
      const customer = await stripe.customers.retrieve(customerId);
      customerEmail = customer.email || null;
    }
    if (!customerEmail) {
      console.error(":x: Error: No customer email found.");
      return res
        .status(400)
        .json({ message: "Customer email not found in session data" });
    }
    // :white_check_mark: Determine plan name based on amount
    let planname;
    switch (session.amount_total) {
      case 2000:
        planname = "freshify";
        break;

      default:
        planname = "unknown"; // Fallback for unexpected amounts
    }
    // :white_check_mark: Find organization owner by email
    const organizationOwner = await Auth.findOne({ email: customerEmail });
    if (!organizationOwner) {
      console.error(
        ":x: Organization Owner not found for email:",
        customerEmail
      );
      return res.status(404).json({ message: "Organization Owner not found" });
    }
    // :white_check_mark: Assign Stripe customer ID to the organization owner
    organizationOwner.stripeCustomerId = customerId;
    // :white_check_mark: Extract Subscription Details
    const subscriptionIdFromSession = session.subscription?.id || "N/A";
    const plan = planname || "N/A"; // Fix: Extract plan name from invoice
    const amount = session.amount_total / 100 || 0; // Convert to euros
    const currency = session.currency || "eur";
    const paymentStatus = session.payment_status || "paid";
    // Log extracted details for debugging
    console.log(":white_check_mark: Extracted Subscription Details:", {
      subscriptionIdFromSession,
      plan,
      amount,
      currency,
      paymentStatus,
    });
    // :white_check_mark: Save Payment in Database
    const newPayment = new Payment({
      organizationOwner: organizationOwner._id,
      stripeSessionId: session.id,
      stripeSubscriptionId: subscriptionIdFromSession,
      plan: plan,
      amount: amount,
      currency: currency,
      paymentStatus: paymentStatus,
    });
    await newPayment.save();

    // Save data in Transaction model
    const newTransaction = new Transaction({
      id: session.id,
      name: organizationOwner.name || "Subscription User",
      email: customerEmail,
      amount: amount,
      status: paymentStatus === "paid" ? "successful" : paymentStatus,
      type: "subscription",
      stripeSessionId: session.id,
      stripeSubscriptionId: subscriptionIdFromSession,
    });
    await newTransaction.save();

    await organizationOwner.save();

    res.json({ message: "Subscription successful", payment: newPayment });
  } catch (error) {
    console.error(":x: Error in subscriptionSuccess:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Implement proper subscription cancellation functionality
const cancelSubscription = async (req, res) => {
  try {
    // Get the authenticated user
    const userId = req.user._id;

    // Find the organization owner's active subscription
    const payment = await Payment.findOne(
      {
        organizationOwner: userId,
        paymentStatus: "paid",
      },
      {},
      { sort: { createdAt: -1 } }
    );

    if (!payment) {
      return res
        .status(404)
        .json({
          message: "No active subscription found for this organization owner",
        });
    }

    // Get the Stripe subscription ID
    const subscriptionId = payment.stripeSubscriptionId;

    if (!subscriptionId || subscriptionId === "N/A") {
      return res.status(400).json({ message: "Invalid subscription ID" });
    }

    // Cancel the subscription in Stripe
    const canceledSubscription = await stripe.subscriptions.cancel(
      subscriptionId
    );

    if (canceledSubscription.status === "canceled") {
      // Update the payment record in the database
      payment.paymentStatus = "canceled";
      await payment.save();

      // Update the transaction record if it exists
      await Transaction.findOneAndUpdate(
        { stripeSubscriptionId: subscriptionId },
        { status: "canceled" }
      );

      return res.json({
        message: "Subscription successfully canceled",
        subscriptionId: subscriptionId,
      });
    } else {
      return res.status(400).json({
        message: "Failed to cancel subscription",
        status: canceledSubscription.status,
      });
    }
  } catch (error) {
    console.error("❌ Error in cancelSubscription:", error);
    res.status(500).json({
      message: "Error canceling subscription",
      error: error.message,
    });
  }
};

// Add this route below your existing routes in the router file
const invoice = async (req, res) => {
  try {
    // Fetch only payments with paymentStatus = 'paid'
    const payments = await Payment.find({ paymentStatus: "paid" })
      .populate("organizationOwner", "name email role")
      .sort({ createdAt: -1 });

    const paymentsWithInvoices = await Promise.all(
      payments.map(async (payment) => {
        let invoicePdfUrl = null;

        if (
          payment.stripeSubscriptionId &&
          payment.stripeSubscriptionId !== "N/A"
        ) {
          try {
            // Attempt to fetch the invoice PDF URL from Stripe
            const invoices = await stripe.invoices.list({
              subscription: payment.stripeSubscriptionId,
              limit: 1,
            });

            if (invoices.data.length > 0) {
              invoicePdfUrl = invoices.data[0].invoice_pdf;
            }
          } catch (error) {
            // Log and skip this payment if the subscription ID is invalid or if there's another error
            console.error(
              `❌ Error fetching invoice for subscription ${payment.stripeSubscriptionId}:`,
              error
            );
            invoicePdfUrl = null; // No invoice URL found, but we proceed with the payment.
          }
        }

        return {
          ...payment.toObject(),
          invoicePdfUrl,
        };
      })
    );

    res.status(200).json({ invoices: paymentsWithInvoices });
  } catch (error) {
    console.error("❌ Error fetching invoices:", error);
    res.status(500).json({ message: "Server error fetching invoices" });
  }
};

// ✅ HANDLE WEBHOOK EVENTS
const handleWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    console.log(`Received event type: ${event.type}`);
  } catch (err) {
    console.error(`Webhook signature verification failed: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  try {
    switch (event.type) {
      case "customer.subscription.updated":
        await handleSubscriptionUpdate(event.data.object);
        break;
      case "invoice.payment_succeeded":
        await handleSubscriptionRenewal(event.data.object);
        break;
      case "payment_intent.succeeded":
        await handlePaymentIntentSucceeded(event.data.object);
        break;
      case "checkout.session.completed":
        await handleCheckoutSessionCompleted(event.data.object);
        break;
      default:
        console.log(`Unhandled event type: ${event.type}`);
    }
    res.json({ received: true });
  } catch (error) {
    console.error(`Error processing webhook event: ${error.message}`);
    res.status(500).send("Webhook handler error.");
  }
};

// ✅ HANDLE SUBSCRIPTION UPDATES
const handleSubscriptionUpdate = async (subscription) => {
  try {
    const customerId = subscription.customer;
    const user = await Auth.findOne({ stripeCustomerId: customerId });

    if (!user) {
      throw new Error(`User with Stripe customer ID ${customerId} not found.`);
    }

    console.log(`Subscription updated for user ${user._id}`);
  } catch (error) {
    console.error(`Error handling subscription update: ${error.message}`);
  }
};

// ✅ HANDLE SUBSCRIPTION RENEWALS
const handleSubscriptionRenewal = async (invoice) => {
  try {
    const subscriptionId = invoice.subscription;
    const customerId = invoice.customer;

    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const expiryDate = new Date(subscription.current_period_end * 1000);

    const user = await Auth.findOne({ stripeCustomerId: customerId });

    if (!user) {
      throw new Error(`User with Stripe customer ID ${customerId} not found.`);
    }

    console.log(`Subscription renewal handled for user ${user._id}`);
  } catch (error) {
    console.error(`Error handling subscription renewal: ${error.message}`);
  }
};

// ✅ Handle successful payment intent
const handlePaymentIntentSucceeded = async (paymentIntent) => {
  try {
    // Find the customer payment record
    const customerPayment = await CustomerPayment.findOne({
      paymentIntentId: paymentIntent.id,
    });
    if (!customerPayment) {
      console.log(
        `Customer payment not found for payment intent ID: ${paymentIntent.id}`
      );
      return;
    }

    // Update payment status
    customerPayment.status = "succeeded";

    // Add any additional metadata from the payment intent
    if (paymentIntent.metadata) {
      customerPayment.metadata = {
        ...customerPayment.metadata,
        ...paymentIntent.metadata,
      };
    }

    await customerPayment.save();
    console.log(
      `Updated customer payment ${customerPayment._id} status to succeeded`
    );

    // Get merchant user details to create transaction
    const merchantUser = await Auth.findById(customerPayment.merchantUser);
    if (merchantUser) {
      // Create transaction record
      const newTransaction = new Transaction({
        id: paymentIntent.id,
        name: paymentIntent.metadata?.customerName || "Customer",
        email: paymentIntent.metadata?.customerEmail || "customer@example.com",
        amount: customerPayment.amount,
        status: "successful",
        type: "booking",
        organizationOwnerId: customerPayment.merchantUser,
        stripeSessionId: customerPayment.checkoutSessionId || "",
      });
      await newTransaction.save();
    }
  } catch (error) {
    console.error(`Error handling payment intent succeeded: ${error.message}`);
  }
};

// ✅ Handle completed checkout session
const handleCheckoutSessionCompleted = async (session) => {
  try {
    // For one-time payments
    if (session.mode === "payment") {
      // Find the customer payment record
      const customerPayment = await CustomerPayment.findOne({
        checkoutSessionId: session.id,
      });
      if (!customerPayment) {
        console.log(
          `Customer payment not found for checkout session ID: ${session.id}`
        );
        return;
      }

      // Update payment status
      customerPayment.status = "succeeded";

      // Add payment intent ID if available
      if (session.payment_intent) {
        customerPayment.paymentIntentId = session.payment_intent;
      }

      await customerPayment.save();
      console.log(
        `Updated customer payment ${customerPayment._id} status to succeeded`
      );

      // Get customer details if available
      let customerName = "Customer";
      let customerEmail = "customer@example.com";

      if (session.customer_details) {
        customerName = session.customer_details.name || customerName;
        customerEmail = session.customer_details.email || customerEmail;
      }

      // Create transaction record
      const newTransaction = new Transaction({
        id: session.id,
        name: customerName,
        email: customerEmail,
        amount: customerPayment.amount,
        status: "successful",
        type: "booking",
        organizationOwnerId: customerPayment.merchantUser,
        stripeSessionId: session.id,
      });
      await newTransaction.save();
    }
    // For subscriptions, we're already handling them separately
  } catch (error) {
    console.error(
      `Error handling checkout session completed: ${error.message}`
    );
  }
};

// ✅ Handle customer payment with commission split
const createCustomerPayment = async (req, res) => {
  try {
    const { price, merchantAccountId, description, quantity = 1 } = req.body;

    // Input validations
    if (!price || typeof price !== "number" || price <= 0) {
      return res.status(400).json({ message: "Valid price is required" });
    }

    if (!merchantAccountId) {
      return res
        .status(400)
        .json({ message: "Merchant account ID is required" });
    }

    if (!quantity || typeof quantity !== "number" || quantity <= 0) {
      return res.status(400).json({ message: "Valid quantity is required" });
    }

    // Check if merchant account exists
    const merchantConnectAccount = await StripeConnect.findOne({
      stripeAccountId: merchantAccountId,
    });
    if (!merchantConnectAccount) {
      return res.status(404).json({ message: "Merchant account not found" });
    }

    // Calculate amounts
    const serviceAmountInCents = Math.round(price * 100); // e.g., 60 * 100 = 6000 cents
    const platformFeePerService = 70; // €0.70 in cents
    const totalPlatformFee = platformFeePerService * quantity; // e.g., 70 * 2 = 140 cents
    const totalServiceAmount = serviceAmountInCents * quantity; // e.g., 6000 * 2 = 12000 cents
    const baseAmountInCents = totalServiceAmount + totalPlatformFee; // e.g., 12000 + 140 = 12140 cents

    // Calculate Stripe fee (single transaction)
    const stripeFeePercentage = 0.0325; // 3.25%
    const stripeFixedFeeInCents = 25; // €0.25
    const baseStripeFee = baseAmountInCents * stripeFeePercentage; // e.g., 12140 * 0.0325 ≈ 394.55 cents
    const adjustedStripeFee =
      (baseStripeFee + stripeFixedFeeInCents) / (1 - stripeFeePercentage); // e.g., (394.55 + 25) / (1 - 0.0325) ≈ 434.256 cents
    const totalStripeFee = Math.ceil(adjustedStripeFee); // e.g., Math.ceil(434.256) = 435 cents

    const totalAmountInCents = baseAmountInCents + totalStripeFee; // e.g., 12140 + 435 = 12575 cents

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: description || "Service Fee",
            },
            unit_amount: serviceAmountInCents, // e.g., 6000 cents
          },
          quantity: quantity, // e.g., 2
        },
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: `Platform Fee (€0.70 × ${quantity} services)`,
            },
            unit_amount: platformFeePerService, // e.g., 70 cents
          },
          quantity: quantity, // e.g., 2
        },
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: `Processing Fee`,
            },
            unit_amount: totalStripeFee, // e.g., 435 cents (total for transaction)
          },
          quantity: 1, // Single transaction-level fee
        },
      ],
      mode: "payment",
      payment_intent_data: {
        transfer_data: {
          destination: merchantAccountId,
          amount: totalServiceAmount, // Amount transferred to merchant, e.g., 12000 cents
        },
      },
      success_url: `${process.env.BASE_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.BASE_URL}/payment-cancel`,
    });

    // Save payment details
    const customerPayment = new CustomerPayment({
      checkoutSessionId: session.id,
      paymentIntentId: `temp_${new Date().getTime()}_${Math.random()
        .toString(36)
        .substring(2, 15)}`,
      merchantAccount: merchantAccountId,
      merchantUser: merchantConnectAccount.user,
      amount: totalAmountInCents / 100, // e.g., 125.75 EUR
      platformFee: totalPlatformFee / 100, // e.g., 1.40 EUR
      merchantAmount: totalServiceAmount / 100, // e.g., 120.00 EUR
      quantity: quantity,
      status: "pending",
      metadata: {
        description: description || "Customer payment",
        servicePrice: serviceAmountInCents / 100, // e.g., 60 EUR
        quantity: quantity, // e.g., 2
        totalServiceAmount: totalServiceAmount / 100, // e.g., 120 EUR
        platformFeePerService: platformFeePerService / 100, // e.g., 0.70 EUR
        totalPlatformFee: totalPlatformFee / 100, // e.g., 1.40 EUR
        totalStripeFee: totalStripeFee / 100, // e.g., 4.35 EUR
      },
    });

    await customerPayment.save();

    // Return response
    res.json({
      url: session.url,
      breakdown: {
        servicePrice: serviceAmountInCents / 100, // e.g., 60 EUR
        quantity: quantity, // e.g., 2
        totalServiceAmount: totalServiceAmount / 100, // e.g., 120 EUR
        platformFeePerService: platformFeePerService / 100, // e.g., 0.70 EUR
        totalPlatformFee: totalPlatformFee / 100, // e.g., 1.40 EUR
        totalStripeFee: totalStripeFee / 100, // e.g., 4.35 EUR
        totalAmount: totalAmountInCents / 100, // e.g., 125.75 EUR
      },
    });
  } catch (error) {
    console.error("❌ Error creating checkout session:", error);
    res.status(500).json({
      message: "Error creating checkout session",
      error: error.message,
    });
  }
};

// ✅ HANDLE CUSTOMER PAYMENT SUCCESS
const paymentSuccess = async (req, res) => {
  try {
    const { session_id } = req.query; // session_id from query
    const { userId } = req.body; // userId from the request body

    // Check if session_id is provided in query parameters
    if (!session_id) {
      return res.status(400).json({ message: "Session ID is required" });
    }

    // Retrieve session details from Stripe
    const session = await stripe.checkout.sessions.retrieve(session_id, {
      expand: ["payment_intent", "customer"],
    });

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    // Find the customer payment record
    const customerPayment = await CustomerPayment.findOne({
      checkoutSessionId: session.id,
    });
    if (!customerPayment) {
      return res.status(404).json({ message: "Payment record not found" });
    }

    // If webhook hasn't processed it yet, update the payment status
    if (
      session.payment_status === "paid" &&
      customerPayment.status !== "succeeded"
    ) {
      customerPayment.status = "succeeded";
      if (session.payment_intent) {
        customerPayment.paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent.id;
      }
      await customerPayment.save();

      // Get customer details
      let customerName = "Customer";
      let customerEmail = "customer@example.com";

      if (session.customer_details) {
        customerName = session.customer_details.name || customerName;
        customerEmail = session.customer_details.email || customerEmail;
      } else if (session.customer) {
        const customerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer.id;
        const customer = await stripe.customers.retrieve(customerId);
        customerName = customer.name || customerName;
        customerEmail = customer.email || customerEmail;
      }

      // Create transaction record if not already created by webhook
      const existingTransaction = await Transaction.findOne({ id: session.id });
      if (!existingTransaction) {
        const newTransaction = new Transaction({
          id: session.id,
          name: customerName,
          email: customerEmail,
          amount: customerPayment.amount,
          status: "successful",
          type: "booking",
          organizationOwnerId: customerPayment.merchantUser,
          stripeSessionId: session.id,
        });
        await newTransaction.save();
      }
    }

    // Handle notification for the user
    if (userId) {
      const user = await Auth.findById(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      const notification = new Notification({
        userId: user._id,
        userType: "customer",
        title: "Payment successful",
        message: `Your payment has been successful ${customerPayment.amount}`,
        type: "payment_success",
        bookingId: customerPayment.bookingId,
      });

      await notification.save();
    }

    // Respond with success message
    res.json({
      success: true,
      message: "Payment successful",
      payment: {
        id: customerPayment._id,
        amount: customerPayment.amount,
        status: customerPayment.status,
        date: customerPayment.createdAt,
      },
    });
  } catch (error) {
    console.error("❌ Error in paymentSuccess:", error);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Change route to POST and remove :userId from the path

// ✅ Get customer payment receipts for organization owner and admin
const customerPaymentReceipts = async (req, res) => {
  try {
    const userId = req.user._id;
    const userRole = req.user.role;

    // Build query based on user role
    let query = { status: "succeeded" };
    if (userRole !== "admin") {
      query.merchantUser = userId; // Only show own payments for organization owners
    }

    // Fetch customer payments with merchant user details
    const payments = await CustomerPayment.find(query)
      .populate("merchantUser", "name email")
      .sort({ createdAt: -1 });

    // Format the receipts
    const receipts = payments.map((payment) => ({
      id: payment._id,
      amount: payment.amount,
      merchantAmount: payment.merchantAmount,
      platformFee: payment.platformFee,
      date: payment.createdAt,
      merchantName: payment.merchantUser?.name || "Unknown",
      merchantEmail: payment.merchantUser?.email || "Unknown",
      description: payment.metadata?.description || "Customer booking",
      paymentId: payment.paymentIntentId || payment.checkoutSessionId,
    }));

    res.status(200).json({
      success: true,
      receipts: receipts,
    });
  } catch (error) {
    console.error("❌ Error fetching customer receipts:", error);
    res.status(500).json({
      success: false,
      message: "Error fetching receipts",
    });
  }
};

// ✅ Download customer payment receipt as PDF
const downloadCustomerReceipt = async (req, res) => {
  try {
    const { paymentId } = req.params;
    const userId = req.user._id;
    const userRole = req.user.role;

    console.log(
      `PDF download requested for payment: ${paymentId} by user: ${userId}`
    );

    // Build query based on user role and payment identifier
    let query = { status: "succeeded" };

    // Check if paymentId is MongoDB ObjectId or Stripe payment intent ID
    if (paymentId.startsWith("pi_") || paymentId.startsWith("cs_")) {
      // It's a Stripe payment intent ID or checkout session ID
      query.$or = [
        { paymentIntentId: paymentId },
        { checkoutSessionId: paymentId },
      ];
    } else {
      // It's a MongoDB ObjectId
      query._id = paymentId;
    }

    if (userRole !== "admin") {
      query.merchantUser = userId; // Only allow own payments for organization owners
    }

    // Find the payment
    const payment = await CustomerPayment.findOne(query).populate(
      "merchantUser",
      "name email"
    );

    if (!payment) {
      console.log(`Payment not found for ID: ${paymentId}`);
      return res.status(404).json({ message: "Payment not found" });
    }

    console.log(`Generating PDF for payment: ${payment._id}`);

    // Create PDF
    const doc = new PDFDocument();

    // Set response headers for PDF download
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="receipt-${payment._id}.pdf"`
    );

    // Handle PDF errors
    doc.on("error", (err) => {
      console.error("PDF generation error:", err);
      if (!res.headersSent) {
        res.status(500).json({ message: "Error generating PDF" });
      }
    });

    // Pipe PDF to response
    doc.pipe(res);

    // Add content to PDF
    doc.fontSize(20).text("Payment Receipt", 50, 50);
    doc.fontSize(12);

    // Receipt details
    doc.text(`Receipt ID: ${payment._id}`, 50, 100);
    doc.text(`Date: ${payment.createdAt.toDateString()}`, 50, 120);
    doc.text(`Merchant: ${payment.merchantUser?.name || "Unknown"}`, 50, 140);
    doc.text(`Email: ${payment.merchantUser?.email || "Unknown"}`, 50, 160);

    doc.text("Payment Details:", 50, 200);
    doc.text(`Service Amount: €${payment.merchantAmount}`, 70, 220);
    doc.text(`Platform Fee: €${payment.platformFee}`, 70, 240);
    doc.text(`Total Amount: €${payment.amount}`, 70, 260);
    doc.text(`Payment Status: ${payment.status}`, 70, 280);

    if (payment.metadata?.description) {
      doc.text(`Description: ${payment.metadata.description}`, 50, 320);
    }

    doc.text(
      `Payment ID: ${payment.paymentIntentId || payment.checkoutSessionId}`,
      50,
      360
    );

    // Finalize PDF
    doc.end();

    console.log(`PDF generated successfully for payment: ${payment._id}`);
  } catch (error) {
    console.error("❌ Error generating PDF receipt:", error);
    if (!res.headersSent) {
      res
        .status(500)
        .json({
          message: "Error generating PDF receipt",
          error: error.message,
        });
    }
  }
};

module.exports = {
  subscribe,
  subscriptionSuccess,
  cancelSubscription,
  handleWebhook,
  createCustomerPayment,
  paymentSuccess,
  invoice,
  downloadCustomerReceipt,
  customerPaymentReceipts,
};
