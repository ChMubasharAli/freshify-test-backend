# Freshify Backend API

This repository contains the backend API for the Freshify application.

## API Documentation

### Authentication Endpoints

- `POST /api/auth/signup`: Register a new user
- `POST /api/auth/signin`: Log in an existing user
- `GET /api/auth/me`: Get current user information

### Payment Endpoints

#### Subscription Management

- `POST /api/payment/subscribe`: Subscribe to a plan
  - Requires authentication
  - Body: `{ "plan": "starter" | "pro" | "premium" }`
  - Returns a Stripe checkout URL to complete the subscription process

- `GET /api/payment/success`: Handle successful subscription
  - Query parameters: `session_id` (Stripe session ID)
  - Updates the database with subscription information

- `POST /api/payment/cancel-subscription`: Cancel an active subscription
  - Requires authentication as an organization owner
  - Cancels the subscription in Stripe and updates the database
  - Returns: 
    ```json
    {
      "message": "Subscription successfully canceled",
      "subscriptionId": "sub_xxxxx"
    }
    ```

#### Customer Payments

- `POST /api/payment/customer-payment`: Create a checkout session for customer payment
- `GET /api/payment/payment-success`: Handle successful customer payment

### Organization Management

- Various endpoints for managing organizations, users, and roles

## Development

### Requirements

- Node.js 14+
- MongoDB
- Stripe API keys

### Setup

1. Clone the repository
2. Install dependencies with `npm install`
3. Set up environment variables
4. Run the server with `npm start`

## Environment Variables

- `MONGO_URI`: MongoDB connection string
- `JWT_SECRET`: Secret for JWT token generation
- `STRIPE_SECRET_KEY`: Stripe API secret key
- `STRIPE_WEBHOOK_SECRET`: Stripe webhook secret
- `BASE_URL`: Base URL for the application 