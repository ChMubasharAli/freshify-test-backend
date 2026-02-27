const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const Auth = require("../models/Auth");
const StripeConnect = require("../models/StripeConnect");

// Create a Connect account for an organization owner
const createConnectAccount = async (req, res) => {
  try {
    console.log("Starting Connect account creation");
    // Check if user is authenticated and is an organization owner
    if (req.user.role !== "organization_owner") {
      return res
        .status(403)
        .json({
          message: "Only organization owners can create Connect accounts",
        });
    }

    // Check if the user has already subscribed
    if (!req.user.stripeCustomerId) {
      return res
        .status(400)
        .json({
          message:
            "You must subscribe to a plan before setting up Stripe Connect",
        });
    }

    // Get data from frontend
    const { email, country, business_type } = req.body;
    console.log("Request body:", req.body);

    // Use email from request body or fallback to user's email
    const accountEmail = email || req.user.email;
    console.log("Using email:", accountEmail);

    // Check if user already has a Connect account in our database
    const existingConnect = await StripeConnect.findOne({ user: req.user._id });

    if (existingConnect) {
      console.log(
        "User already has Connect record:",
        existingConnect.stripeAccountId
      );

      try {
        // Try to retrieve the account to see if it's valid
        const existingAccount = await stripe.accounts.retrieve(
          existingConnect.stripeAccountId
        );
        console.log("Retrieved existing account:", existingAccount.id);

        // Generate new account link for existing account
        return await generateAccountLink(req, res, existingAccount.id);
      } catch (error) {
        console.log(
          "Error retrieving existing account, creating new one:",
          error.message
        );
        // If account can't be retrieved, delete the old record and continue
        await StripeConnect.findByIdAndDelete(existingConnect._id);
      }
    }

    // Create a Standard Connect account
    const account = await stripe.accounts.create({
      type: "standard",
      country,
      business_type,
      capabilities: {
        card_payments: { requested: true },
        transfers: { requested: true },
      },
    });
    console.log("Created Stripe account:", account.id);

    // Create a new StripeConnect record
    const stripeConnect = new StripeConnect({
      user: req.user._id,
      stripeAccountId: account.id,
      status: "pending",
      country,
      business_type,
      capabilities: {
        card_payments: account.capabilities?.card_payments?.requested || false,
        transfers: account.capabilities?.transfers?.requested || false,
      },
      last_updated: new Date(),
    });

    await stripeConnect.save();
    console.log("Created new StripeConnect record");

    // Update Auth to indicate user has a Connect account
    await Auth.findByIdAndUpdate(req.user._id, {
      hasStripeConnect: true,
    });
    console.log("Updated user record to indicate Stripe Connect exists");

    // Generate account link and return it
    return await generateAccountLink(req, res, account.id);
  } catch (error) {
    console.error("Error creating Connect account:", error);

    // Special error handling for Connect activation issues
    if (error.message && error.message.includes("signed up for Connect")) {
      return res.status(400).json({
        message: "Your Stripe account needs Connect activation",
        error:
          "You need to activate Stripe Connect in your Stripe Dashboard first. Go to https://dashboard.stripe.com/connect and complete the Connect activation process.",
        stripeConnectUrl: "https://dashboard.stripe.com/connect",
      });
    }

    res
      .status(500)
      .json({
        message: "Error creating Connect account",
        error: error.message,
      });
  }
};

// Helper function to generate account link
const generateAccountLink = async (req, res, accountId) => {
  try {
    // Use absolute URLs to avoid any issues with URL construction
    const refreshUrl = "https://freshify.nl/connect/refresh";
    const returnUrl = "https://freshify.nl/connect_success";

    console.log("Using absolute URLs for redirects:");
    console.log("Refresh URL:", refreshUrl);
    console.log("Return URL:", returnUrl);

    // Generate an account link for onboarding with a longer expiration time
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: refreshUrl,
      return_url: `${returnUrl}?account_id=${accountId}`,
      type: "account_onboarding",
      collect: "eventually_due", // Only collect what's required
    });

    console.log("Generated account link for account:", accountId);
    console.log("Account link URL:", accountLink.url);

    // Return the URL where the user should be redirected to complete onboarding
    return res.json({
      accountId: accountId,
      url: accountLink.url,
    });
  } catch (error) {
    console.error("Error generating account link:", error);
    return res
      .status(500)
      .json({ message: "Error generating account link", error: error.message });
  }
};

// Check Connect account status
const getConnectAccountStatus = async (req, res) => {
  try {
    if (!req.user.hasStripeConnect) {
      return res
        .status(404)
        .json({ message: "No Connect account found for this user" });
    }

    // Find the user's Connect record
    const connectRecord = await StripeConnect.findOne({ user: req.user._id });

    if (!connectRecord) {
      return res
        .status(404)
        .json({ message: "No Connect account found for this user" });
    }

    const account = await stripe.accounts.retrieve(
      connectRecord.stripeAccountId
    );
    console.log("Retrieved account status:", account.id);
    console.log("Charges enabled:", account.charges_enabled);
    console.log("Payouts enabled:", account.payouts_enabled);
    console.log("Details submitted:", account.details_submitted);
    console.log("Requirements:", JSON.stringify(account.requirements));

    // Update the Connect account status in our database
    await updateConnectAccountStatus(connectRecord._id, account);

    // Get the updated record
    const updatedRecord = await StripeConnect.findById(connectRecord._id);

    res.json({
      accountId: account.id,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
      details_submitted: account.details_submitted,
      requirements: account.requirements,
      status: updatedRecord.status,
      requirements_due: updatedRecord.requirements_due,
    });
  } catch (error) {
    console.error("Error retrieving Connect account:", error);
    res
      .status(500)
      .json({
        message: "Error retrieving Connect account status",
        error: error.message,
      });
  }
};

// Handle the success redirect from Stripe Connect onboarding
const handleConnectSuccess = async (req, res) => {
  try {
    console.log("Handling Connect success redirect");

    // Get account_id from query parameter
    const accountId = req.query.account_id;

    if (!accountId) {
      return res.status(400).json({ message: "No account ID provided" });
    }

    console.log("Checking status for account ID:", accountId);

    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({
      stripeAccountId: accountId,
    });

    if (!connectRecord) {
      console.error("No Connect record found with this account ID");
      return res
        .status(404)
        .json({ message: "No Connect record found with this account ID" });
    }

    // Retrieve the account from Stripe to get the latest status
    const account = await stripe.accounts.retrieve(accountId);

    // Update the Connect account status in our database
    await updateConnectAccountStatus(connectRecord._id, account);

    // Get the updated record
    const updatedRecord = await StripeConnect.findById(connectRecord._id);

    // Respond with appropriate message
    res.json({
      message: "Account status retrieved successfully",
      accountId: accountId,
      status: updatedRecord.status,
      details: {
        charges_enabled: account.charges_enabled,
        payouts_enabled: account.payouts_enabled,
        details_submitted: account.details_submitted,
      },
    });
  } catch (error) {
    console.error("Error handling Connect success:", error);
    res
      .status(500)
      .json({
        message: "Error checking Connect account status",
        error: error.message,
      });
  }
};

// Refresh Connect account onboarding link
const refreshConnectAccountLink = async (req, res) => {
  try {
    console.log("Refreshing Connect account link");

    // Allow account ID to be passed as a query parameter for refresh route
    const accountId = req.query.account_id;

    if (!accountId) {
      console.error("No account ID found for refresh");

      // If authenticated request but no account ID, try to find user's connect account
      if (req.user) {
        const connectRecord = await StripeConnect.findOne({
          user: req.user._id,
        });
        if (connectRecord) {
          return await generateAccountLink(
            req,
            res,
            connectRecord.stripeAccountId
          );
        }
      }

      return res
        .status(404)
        .json({
          message:
            "No Connect account ID found. Please provide account_id parameter.",
        });
    }

    console.log("Refreshing account ID:", accountId);

    // Use absolute URLs to avoid any issues with URL construction
    const refreshUrl = "https://freshify.nl/connect/refresh";
    const returnUrl = "https://freshify.nl/connect_success";

    console.log("Using absolute URLs for redirects:");
    console.log("Refresh URL:", refreshUrl);
    console.log("Return URL:", returnUrl);

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${refreshUrl}?account_id=${accountId}`,
      return_url: `${returnUrl}?account_id=${accountId}`,
      type: "account_onboarding",
      collect: "eventually_due", // Only collect what's required
    });

    console.log("New account link URL:", accountLink.url);

    // For API calls, respond with JSON
    if (
      req.headers["content-type"] === "application/json" ||
      req.get("accept") === "application/json"
    ) {
      return res.json({ url: accountLink.url });
    }

    // For browser requests, redirect directly
    return res.redirect(accountLink.url);
  } catch (error) {
    console.error("Error refreshing Connect account link:", error);
    res
      .status(500)
      .json({
        message: "Error refreshing Connect account link",
        error: error.message,
      });
  }
};

// Handle Stripe Connect webhook events
const handleConnectWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    console.log(`Received Connect webhook event: ${event.type}`);
  } catch (err) {
    console.error(`Webhook signature verification failed: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    // Handle specific Connect account events
    switch (event.type) {
      case "account.updated":
        await handleAccountUpdate(event.data.object);
        break;
      case "account.application.authorized":
        await handleAccountAuthorized(event.data.object);
        break;
      case "account.application.deauthorized":
        await handleAccountDeauthorized(event.data.object);
        break;
      default:
        console.log(`Unhandled Connect webhook event type: ${event.type}`);
    }

    res.json({ received: true });
  } catch (error) {
    console.error(`Error processing Connect webhook: ${error.message}`);
    res.status(500).send("Connect webhook handler error");
  }
};

// Determine Connect account status from account object
const determineConnectStatus = (account) => {
  if (
    account.charges_enabled &&
    account.payouts_enabled &&
    account.details_submitted
  ) {
    return "complete";
  } else if (
    account.requirements?.disabled_reason === "rejected.fraud" ||
    account.requirements?.disabled_reason === "rejected.terms_of_service" ||
    account.requirements?.disabled_reason === "rejected.listed" ||
    account.requirements?.disabled_reason === "rejected.other"
  ) {
    return "rejected";
  } else {
    return "pending";
  }
};

// Update Connect account status in the database
const updateConnectAccountStatus = async (connectRecordId, account) => {
  try {
    const status = determineConnectStatus(account);

    // Get requirements that are due
    const requirements_due = [
      ...(account.requirements?.currently_due || []),
      ...(account.requirements?.past_due || []),
    ];

    // Update the Connect record with details from Stripe
    await StripeConnect.findByIdAndUpdate(connectRecordId, {
      status,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
      details_submitted: account.details_submitted,
      requirements_due,
      capabilities: {
        card_payments: account.capabilities?.card_payments?.enabled || false,
        transfers: account.capabilities?.transfers?.enabled || false,
      },
      last_updated: new Date(),
    });

    console.log(
      `Updated Connect status for record ${connectRecordId} to ${status}`
    );
    return status;
  } catch (error) {
    console.error(`Error updating Connect status: ${error.message}`);
    throw error;
  }
};

// Handle account update events
const handleAccountUpdate = async (account) => {
  try {
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({
      stripeAccountId: account.id,
    });
    if (!connectRecord) {
      console.error(`No Connect record found with account ID: ${account.id}`);
      return;
    }

    console.log(
      `Connect account ${account.id} updated for record ${connectRecord._id}`
    );
    console.log(
      `Account status: charges_enabled=${account.charges_enabled}, payouts_enabled=${account.payouts_enabled}`
    );

    // Update the Connect account status
    const status = await updateConnectAccountStatus(connectRecord._id, account);
    console.log(
      `Connect record ${connectRecord._id} status updated to ${status}`
    );
  } catch (error) {
    console.error(`Error handling account update: ${error.message}`);
  }
};

// Handle account authorized events
const handleAccountAuthorized = async (account) => {
  try {
    console.log(`Connect account ${account.id} has been authorized`);

    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({
      stripeAccountId: account.id,
    });
    if (!connectRecord) {
      console.error(`No Connect record found with account ID: ${account.id}`);
      return;
    }

    // Update the Connect account status
    await updateConnectAccountStatus(connectRecord._id, account);
  } catch (error) {
    console.error(`Error handling account authorization: ${error.message}`);
  }
};

// Handle account deauthorized events
const handleAccountDeauthorized = async (account) => {
  try {
    console.log(`Connect account ${account.id} has been deauthorized`);

    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({
      stripeAccountId: account.id,
    });
    if (connectRecord) {
      // Mark the Connect account as rejected
      await StripeConnect.findByIdAndUpdate(connectRecord._id, {
        status: "rejected",
        charges_enabled: false,
        payouts_enabled: false,
        details_submitted: false,
        requirements_due: [],
        last_updated: new Date(),
      });
      console.log(
        `Updated Connect status for record ${connectRecord._id} to rejected`
      );
    }
  } catch (error) {
    console.error(`Error handling account deauthorization: ${error.message}`);
  }
};

const getPayoutPageLink = async (req, res) => {
  try {
    const connectRecord = await StripeConnect.findOne({ user: req.user._id });
    if (!connectRecord) {
      return res
        .status(404)
        .json({ message: "No Stripe Connect account found" });
    }

    // Verify account status
    if (!connectRecord.payouts_enabled || !connectRecord.details_submitted) {
      const accountLink = await stripe.accountLinks.create({
        account: connectRecord.stripeAccountId,
        refresh_url: "https://freshify.nl/connect/refresh",
        return_url: "https://freshify.nl/connect_success",
        type: "account_onboarding",
      });
      return res.status(400).json({
        message: "Account setup incomplete. Please complete onboarding.",
        onboardingUrl: accountLink.url,
      });
    }

    // Check account type
    const account = await stripe.accounts.retrieve(
      connectRecord.stripeAccountId
    );
    let payoutUrl;
    let message;

    if (account.controller.stripe_dashboard.type === "express") {
      const loginLink = await stripe.accounts.createLoginLink(
        connectRecord.stripeAccountId,
        {
          redirect_url: `https://connect.stripe.com/express/${connectRecord.stripeAccountId}/payouts`,
        }
      );
      payoutUrl = loginLink.url;
      message = "Redirecting to your Stripe Express payouts page.";
    } else if (account.controller.stripe_dashboard.type === "full") {
      payoutUrl = "https://dashboard.stripe.com/payouts";
      message = "Please log in to your Stripe account to view your payouts.";
    } else {
      return res.status(400).json({
        message:
          "Custom accounts cannot access a payouts dashboard directly. Contact support or use the platform dashboard.",
      });
    }

    return res.json({ payoutUrl, message });
  } catch (error) {
    console.error("Error getting payout URL:", error);
    return res
      .status(500)
      .json({ message: "Failed to get payout URL", error: error.message });
  }
};

const getAccountSettingsLink = async (req, res) => {
  try {
    const connectRecord = await StripeConnect.findOne({ user: req.user._id });
    if (!connectRecord) {
      return res
        .status(404)
        .json({ message: "No Stripe Connect account found" });
    }

    // Verify account status
    if (!connectRecord.payouts_enabled || !connectRecord.details_submitted) {
      const accountLink = await stripe.accountLinks.create({
        account: connectRecord.stripeAccountId,
        refresh_url: "https://freshify.nl/connect/refresh",
        return_url: "https://freshify.nl/connect_success",
        type: "account_onboarding",
      });
      return res.status(400).json({
        message: "Account setup incomplete. Please complete onboarding.",
        onboardingUrl: accountLink.url,
      });
    }

    // Check account type
    const account = await stripe.accounts.retrieve(
      connectRecord.stripeAccountId
    );
    let settingsUrl;
    let message;

    if (account.controller.stripe_dashboard.type === "express") {
      const loginLink = await stripe.accounts.createLoginLink(
        connectRecord.stripeAccountId,
        {
          redirect_url: `https://connect.stripe.com/express/${connectRecord.stripeAccountId}/settings/account`,
        }
      );
      settingsUrl = loginLink.url;
      message = "Redirecting to your Stripe Express account settings.";
    } else if (account.controller.stripe_dashboard.type === "full") {
      settingsUrl = "https://dashboard.stripe.com/settings/account";
      message =
        "Please log in to your Stripe account to view your account settings.";
    } else {
      return res.status(400).json({
        message:
          "Custom accounts cannot access account settings directly. Contact support or use the platform dashboard.",
      });
    }

    return res.json({ settingsUrl, message });
  } catch (error) {
    console.error("Error getting account settings URL:", error);
    return res
      .status(500)
      .json({
        message: "Failed to get account settings URL",
        error: error.message,
      });
  }
};

module.exports = {
  createConnectAccount,
  getConnectAccountStatus,
  refreshConnectAccountLink,
  handleConnectWebhook,
  handleConnectSuccess,
  getPayoutPageLink,
  getAccountSettingsLink,
};
