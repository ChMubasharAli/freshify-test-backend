const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const SubscriptionPlan = require('../models/SubscriptionPlan');

exports.createPlan = async (req, res) => {
    try {
        const { name, price, currency, interval, description } = req.body;

        // First create a product in Stripe (only for first time)
        const product = await stripe.products.create({
            name: name,
            description: description
        });

        // Then create a price for the product
        const stripePrice = await stripe.prices.create({
            unit_amount: price * 100, // Convert to cents
            currency: currency || 'eur', // Default to EUR
            recurring: { interval: interval || 'month' },
            product: product.id
        });

        // Create plan in database
        const plan = new SubscriptionPlan({
            name,
            stripePriceId: stripePrice.id,
            price,
            currency: currency || 'eur', // Default to EUR
            interval: interval || 'month',
            description
        });

        await plan.save();

        res.status(201).json({
            success: true,
            data: plan
        });
    } catch (error) {
        console.error('Error creating subscription plan:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating subscription plan',
            error: error.message
        });
    }
};

exports.updatePlan = async (req, res) => {
    try {
        const { id } = req.params;
        const { price, currency, interval, description, isActive } = req.body;

        const plan = await SubscriptionPlan.findById(id);
        if (!plan) {
            return res.status(404).json({
                success: false,
                message: 'Subscription plan not found'
            });
        }

        // Get the existing price to get the product ID
        const existingPrice = await stripe.prices.retrieve(plan.stripePriceId);

        // Create new price for the existing product
        const stripePrice = await stripe.prices.create({
            unit_amount: price * 100,
            currency: currency || plan.currency || 'eur', // Default to EUR if no currency specified
            recurring: { interval: interval || plan.interval },
            product: existingPrice.product, // Use existing product ID
            transfer_lookup_key: true,
            lookup_key: plan.name.toLowerCase()
        });

        // Archive the old price
        await stripe.prices.update(plan.stripePriceId, { active: false });

        // Update plan in database
        plan.stripePriceId = stripePrice.id;
        if (price) plan.price = price;
        if (currency) plan.currency = currency || 'eur'; // Default to EUR
        if (interval) plan.interval = interval;
        if (description) plan.description = description;
        if (typeof isActive !== 'undefined') plan.isActive = isActive;

        await plan.save();

        res.status(200).json({
            success: true,
            data: plan
        });
    } catch (error) {
        console.error('Error updating subscription plan:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating subscription plan',
            error: error.message
        });
    }
};

exports.getAllPlans = async (req, res) => {
    try {
        const plans = await SubscriptionPlan.find();
        res.status(200).json({
            success: true,
            data: plans
        });
    } catch (error) {
        console.error('Error fetching subscription plans:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching subscription plans',
            error: error.message
        });
    }
};

exports.getPlan = async (req, res) => {
    try {
        const { id } = req.params;
        const plan = await SubscriptionPlan.findById(id);
        
        if (!plan) {
            return res.status(404).json({
                success: false,
                message: 'Subscription plan not found'
            });
        }

        res.status(200).json({
            success: true,
            data: plan
        });
    } catch (error) {
        console.error('Error fetching subscription plan:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching subscription plan',
            error: error.message
        });
    }
}; 