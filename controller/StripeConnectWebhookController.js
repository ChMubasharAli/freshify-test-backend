const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const StripeConnect = require("../models/StripeConnect");
const Auth = require("../models/Auth");

/**
 * Main webhook handler for Stripe Connect events
 */
const handleWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  let event;

  try {
    // Verify the webhook signature
    event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    console.log(`Received Connect webhook event: ${event.type}`);
  } catch (err) {
    console.error(`Webhook signature verification failed: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    // Process different webhook events
    switch (event.type) {
      // Account lifecycle events
      case "account.updated":
        await handleAccountUpdated(event.data.object);
        break;
      case "account.application.authorized":
        await handleAccountAuthorized(event.data.object);
        break;
      case "account.application.deauthorized":
        await handleAccountDeauthorized(event.data.object);
        break;
      
      // Capability events
      case "capability.updated":
        await handleCapabilityUpdated(event.data.object);
        break;
      
      // Person events
      case "person.created":
      case "person.updated":
      case "person.deleted":
        await handlePersonEvent(event.type, event.data.object);
        break;
      
      // External account events
      case "external_account.created":
      case "external_account.updated":
      case "external_account.deleted":
        await handleExternalAccountEvent(event.type, event.data.object);
        break;
      
      // Payout events
      case "payout.created":
      case "payout.updated":
      case "payout.paid":
      case "payout.failed":
        await handlePayoutEvent(event.type, event.data.object);
        break;
      
      default:
        console.log(`Unhandled webhook event type: ${event.type}`);
    }

    // Return a 200 response to Stripe
    res.json({ received: true });
  } catch (error) {
    console.error(`Error processing webhook event: ${error.message}`);
    res.status(500).send(`Webhook processing error: ${error.message}`);
  }
};

/**
 * Handle account.updated events
 */
const handleAccountUpdated = async (account) => {
  try {
    console.log(`Processing account.updated for account ${account.id}`);
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: account.id });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${account.id}`);
      return;
    }

    // Find associated user
    const user = await Auth.findById(connectRecord.user);
    if (!user) {
      console.error(`No user found for Connect record: ${connectRecord._id}`);
      return;
    }

    console.log(`Found Connect record ${connectRecord._id} for user ${user.email}`);
    
    // Determine account status
    let status = 'pending';
    if (account.charges_enabled && account.payouts_enabled && account.details_submitted) {
      status = 'complete';
    } else if (account.requirements?.disabled_reason && account.requirements.disabled_reason.startsWith('rejected')) {
      status = 'rejected';
    }
    
    // Collect requirements that are due
    const requirementsDue = [
      ...(account.requirements?.currently_due || []),
      ...(account.requirements?.past_due || [])
    ];
    
    // Update the Connect record
    await StripeConnect.findByIdAndUpdate(connectRecord._id, {
      status,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
      details_submitted: account.details_submitted,
      requirements_due: requirementsDue,
      capabilities: {
        card_payments: account.capabilities?.card_payments?.enabled || false,
        transfers: account.capabilities?.transfers?.enabled || false,
      },
      business_type: account.business_type,
      metadata: account.metadata || {},
      last_updated: new Date()
    });
    
    console.log(`Updated Connect record ${connectRecord._id} with status: ${status}`);
    
    // Log detailed account information for debugging
    console.log(`Account details: charges_enabled=${account.charges_enabled}, payouts_enabled=${account.payouts_enabled}`);
    console.log(`Requirements: ${JSON.stringify(account.requirements)}`);
  } catch (error) {
    console.error(`Error handling account.updated: ${error.message}`);
    throw error;
  }
};

/**
 * Handle account.application.authorized events
 */
const handleAccountAuthorized = async (account) => {
  try {
    console.log(`Processing account.application.authorized for account ${account.id}`);
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: account.id });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${account.id}`);
      return;
    }
    
    // Update the Connect record
    await StripeConnect.findByIdAndUpdate(connectRecord._id, {
      last_updated: new Date(),
      'metadata.authorized': true,
      'metadata.authorization_date': new Date()
    });
    
    console.log(`Updated Connect record ${connectRecord._id} with authorization status`);
  } catch (error) {
    console.error(`Error handling account authorization: ${error.message}`);
    throw error;
  }
};

/**
 * Handle account.application.deauthorized events
 */
const handleAccountDeauthorized = async (account) => {
  try {
    console.log(`Processing account.application.deauthorized for account ${account.id}`);
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: account.id });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${account.id}`);
      return;
    }
    
    // Update the Connect record as rejected
    await StripeConnect.findByIdAndUpdate(connectRecord._id, {
      status: 'rejected',
      charges_enabled: false,
      payouts_enabled: false,
      details_submitted: false,
      'metadata.deauthorized': true,
      'metadata.deauthorization_date': new Date(),
      last_updated: new Date()
    });
    
    console.log(`Updated Connect record ${connectRecord._id} as deauthorized`);
  } catch (error) {
    console.error(`Error handling account deauthorization: ${error.message}`);
    throw error;
  }
};

/**
 * Handle capability.updated events
 */
const handleCapabilityUpdated = async (capability) => {
  try {
    console.log(`Processing capability.updated for account ${capability.account} capability: ${capability.id}`);
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: capability.account });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${capability.account}`);
      return;
    }
    
    // Get the capability name and status
    const capabilityName = capability.id.replace(/^acap_/, '');
    const isEnabled = capability.status === 'active';
    
    // Update the capability status in the Connect record
    const updateData = {
      last_updated: new Date()
    };
    
    // Update specific capability field
    if (capabilityName === 'card_payments') {
      updateData['capabilities.card_payments'] = isEnabled;
    } else if (capabilityName === 'transfers') {
      updateData['capabilities.transfers'] = isEnabled;
    } else {
      // For other capabilities, store in metadata
      updateData[`metadata.capabilities.${capabilityName}`] = capability.status;
    }
    
    await StripeConnect.findByIdAndUpdate(connectRecord._id, updateData);
    
    console.log(`Updated capability ${capabilityName} to ${capability.status} for Connect record ${connectRecord._id}`);
  } catch (error) {
    console.error(`Error handling capability.updated: ${error.message}`);
    throw error;
  }
};

/**
 * Handle person events
 */
const handlePersonEvent = async (eventType, person) => {
  try {
    console.log(`Processing ${eventType} for account ${person.account} person: ${person.id}`);
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: person.account });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${person.account}`);
      return;
    }
    
    // Store a summary of the person data
    const personSummary = {
      id: person.id,
      first_name: person.first_name,
      last_name: person.last_name,
      email: person.email,
      relationship: person.relationship,
      verification_status: person.verification?.status,
      updated: new Date()
    };
    
    // Get existing persons data or initialize empty array
    const metadata = connectRecord.metadata || {};
    let persons = metadata.persons || [];
    
    if (eventType === 'person.deleted') {
      // Remove the person from the array
      persons = persons.filter(p => p.id !== person.id);
    } else {
      // Update or add the person
      const existingIndex = persons.findIndex(p => p.id === person.id);
      if (existingIndex >= 0) {
        persons[existingIndex] = personSummary;
      } else {
        persons.push(personSummary);
      }
    }
    
    // Update the Connect record
    await StripeConnect.findByIdAndUpdate(connectRecord._id, {
      'metadata.persons': persons,
      last_updated: new Date()
    });
    
    console.log(`Updated persons data for Connect record ${connectRecord._id}`);
  } catch (error) {
    console.error(`Error handling person event: ${error.message}`);
    throw error;
  }
};

/**
 * Handle external account events
 */
const handleExternalAccountEvent = async (eventType, externalAccount) => {
  try {
    console.log(`Processing ${eventType} for account ${externalAccount.account}`);
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: externalAccount.account });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${externalAccount.account}`);
      return;
    }
    
    // Get existing external accounts or initialize empty array
    let externalAccounts = connectRecord.external_accounts || [];
    
    if (eventType === 'external_account.deleted') {
      // Remove the account from the array
      externalAccounts = externalAccounts.filter(a => a.id !== externalAccount.id);
    } else {
      // Create a summary of the external account
      const accountSummary = {
        id: externalAccount.id,
        object: externalAccount.object,
        last4: externalAccount.last4,
        bank_name: externalAccount.bank_name,
        country: externalAccount.country,
        currency: externalAccount.currency,
        status: externalAccount.status,
        default_for_currency: externalAccount.default_for_currency,
        updated: new Date()
      };
      
      // Update or add the account
      const existingIndex = externalAccounts.findIndex(a => a.id === externalAccount.id);
      if (existingIndex >= 0) {
        externalAccounts[existingIndex] = accountSummary;
      } else {
        externalAccounts.push(accountSummary);
      }
    }
    
    // Update the Connect record
    await StripeConnect.findByIdAndUpdate(connectRecord._id, {
      external_accounts: externalAccounts,
      last_updated: new Date()
    });
    
    console.log(`Updated external accounts for Connect record ${connectRecord._id}`);
  } catch (error) {
    console.error(`Error handling external account event: ${error.message}`);
    throw error;
  }
};

/**
 * Handle payout events
 */
const handlePayoutEvent = async (eventType, payout) => {
  try {
    console.log(`Processing ${eventType} for account ${payout.destination}`);
    
    // Since payouts have destination (not account), we need to find the account
    // through a Stripe API call if necessary
    let accountId = null;
    
    // For Standard accounts, the payout destination is a bank account
    // We need to find the associated Stripe account
    try {
      const bankAccount = await stripe.accounts.retrieveExternalAccount(
        payout.destination.split('_')[0],  // Extract the account part from ba_XXX
        payout.destination
      );
      accountId = bankAccount.account;
    } catch (error) {
      console.error(`Error retrieving external account: ${error.message}`);
      return;
    }
    
    if (!accountId) {
      console.error(`Could not determine account ID for payout ${payout.id}`);
      return;
    }
    
    // Find the Connect record with this account ID
    const connectRecord = await StripeConnect.findOne({ stripeAccountId: accountId });
    if (!connectRecord) {
      console.error(`No Connect record found for account ID: ${accountId}`);
      return;
    }
    
    // Get existing payouts data or initialize empty array
    const metadata = connectRecord.metadata || {};
    let payouts = metadata.payouts || [];
    
    // Create a summary of the payout
    const payoutSummary = {
      id: payout.id,
      amount: payout.amount,
      currency: payout.currency,
      arrival_date: new Date(payout.arrival_date * 1000),
      status: payout.status,
      type: payout.type,
      method: payout.method,
      updated: new Date(),
      event_type: eventType
    };
    
    // Update or add the payout
    const existingIndex = payouts.findIndex(p => p.id === payout.id);
    if (existingIndex >= 0) {
      payouts[existingIndex] = payoutSummary;
    } else {
      payouts.push(payoutSummary);
    }
    
    // Trim the array to keep only the last 10 payouts
    if (payouts.length > 10) {
      payouts = payouts.sort((a, b) => 
        new Date(b.updated) - new Date(a.updated)
      ).slice(0, 10);
    }
    
    // Update the Connect record
    await StripeConnect.findByIdAndUpdate(connectRecord._id, {
      'metadata.payouts': payouts,
      last_updated: new Date()
    });
    
    console.log(`Updated payouts data for Connect record ${connectRecord._id}`);
  } catch (error) {
    console.error(`Error handling payout event: ${error.message}`);
    throw error;
  }
};

module.exports = {
  handleWebhook
}; 