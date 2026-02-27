const bookingCompletedTemplate = (data, role = "customer") => {
  const {
    customerName,
    barberName,
    shopName,
    location,
    serviceDate,
    serviceTime,
    serviceName,
  } = data;

  const commonStyles = `
  @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
  body { font-family: 'Roboto', Arial, sans-serif; line-height: 1.6; color: #333; }
  .container { max-width: 600px; margin: 0 auto; padding: 20px; }
  .header { background-color: #000000; color: white; padding: 20px; text-align: center; }
  .content { padding: 20px; background-color: #f9f9f9; }
  .footer { text-align: center; padding: 20px; color: #666; }
  .button-container {
    text-align: center; /* Center the buttons */
    margin-top: 20px;
  }
  .button { 
    background-color: #000000; /* Black background */
    color: white !important; /* White text, enforced for all states */
    padding: 10px 20px; 
    text-align: center; 
    border: none; /* Remove border */
    border-radius: 5px; 
    display: inline-block; 
    margin: 5px; /* Add spacing between buttons */
    font-weight: 500;
    text-decoration: none; /* Remove underline from links */
  }
  .button.cancel { 
    background-color: #000000; /* Keep cancel button black as well */
  }
  .button:hover, .button:visited, .button:link, .button:active {
    color: white !important; /* Ensure text is white for all link states */
    text-decoration: none; /* Remove underline for all link states */
  }
`;

  const templates = {
    customer: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Booking Confirmation</h2>
          </div>
          <div class="content">
            <p>Dear ${customerName},</p>
            <p>Your booking has been successfully confirmed!</p>
            <h3>Booking Details:</h3>
            <ul>
              <li>Service: ${serviceName}</li>
              <li>Barber: ${barberName}</li>
              <li>Shop: ${shopName}</li>
              <li>Location: ${location}</li>
              <li>Date: ${serviceDate}</li>
              <li>Time: ${serviceTime}</li>
            </ul>
            <p>We look forward to serving you!</p>
            <div class="button-container">
              <a href="https://freshify.nl/CustomerDashboard" class="button">Reschedule</a>
              <a href="https://freshify.nl/CustomerDashboard" class="button cancel">Cancel</a>
            </div>
          </div>
          <div class="footer">
            <p>Thank you for choosing ${shopName}</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
    barber: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>New Booking Alert</h2>
          </div>
          <div class="content">
            <p>Dear ${barberName},</p>
            <p>A new booking has been scheduled with you!</p>
            <h3>Appointment Details:</h3>
            <ul>
              <li>Client: ${customerName}</li>
              <li>Service: ${serviceName}</li>
              <li>Location: ${location}</li>
              <li>Date: ${serviceDate}</li>
              <li>Time: ${serviceTime}</li>
            </ul>
            <p>Please ensure you're available at the scheduled time.</p>
          </div>
          <div class="footer">
            <p>${shopName} - Professional Booking System</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
    admin: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>New Booking Notification</h2>
          </div>
          <div class="content">
            <p>New booking received at ${shopName}</p>
            <h3>Booking Details:</h3>
            <ul>
              <li>Client: ${customerName}</li>
              <li>Service: ${serviceName}</li>
              <li>Barber: ${barberName}</li>
              <li>Location: ${location}</li>
              <li>Date: ${serviceDate}</li>
              <li>Time: ${serviceTime}</li>
            </ul>
            <p>Please review the booking in your admin dashboard.</p>
          </div>
          <div class="footer">
            <p>${shopName} - Administration</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
  };

  return templates[role] || templates.customer;
};

const bookingCancelledTemplate = (data, role = "customer") => {
  const {
    customerName,
    barberName,
    shopName,
    serviceDate,
    serviceTime,
    serviceName,
  } = data;

  const commonStyles = `
    @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
    body { font-family: 'Roboto', Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background-color: #000000; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background-color: #f9f9f9; }
    .footer { text-align: center; padding: 20px; color: #666; }
  `;

  const templates = {
    customer: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Booking Cancelled</h2>
          </div>
          <div class="content">
            <p>Dear ${customerName},</p>
            <p>Your booking has been cancelled.</p>
            <h3>Cancelled Booking Details:</h3>
            <ul>
              <li>Service: ${serviceName}</li>
              <li>Barber: ${barberName}</li>
              <li>Shop: ${shopName}</li>
              <li>Date: ${serviceDate}</li>
              <li>Time: ${serviceTime}</li>
            </ul>
            <p>We hope to serve you again in the future!</p>
          </div>
          <div class="footer">
            <p>Thank you for choosing ${shopName}</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
    barber: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Booking Cancellation Notice</h2>
          </div>
          <div class="content">
            <p>Dear ${barberName},</p>
            <p>A booking has been cancelled.</p>
            <h3>Cancelled Appointment Details:</h3>
            <ul>
              <li>Client: ${customerName}</li>
              <li>Service: ${serviceName}</li>
              <li>Date: ${serviceDate}</li>
              <li>Time: ${serviceTime}</li>
            </ul>
            <p>Your schedule has been updated accordingly.</p>
          </div>
          <div class="footer">
            <p>${shopName} - Professional Booking System</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
    admin: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Booking Cancellation Alert</h2>
          </div>
          <div class="content">
            <p>A booking has been cancelled at ${shopName}</p>
            <h3>Cancelled Booking Details:</h3>
            <ul>
              <li>Client: ${customerName}</li>
              <li>Service: ${serviceName}</li>
              <li>Barber: ${barberName}</li>
              <li>Date: ${serviceDate}</li>
              <li>Time: ${serviceTime}</li>
            </ul>
            <p>The calendar has been updated automatically.</p>
          </div>
          <div class="footer">
            <p>${shopName} - Administration</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
  };

  return templates[role] || templates.customer;
};

const bookingRescheduledTemplate = (data, role = "customer") => {
  const {
    customerName,
    barberName,
    shopName,
    location,
    newServiceDate,
    newServiceTime,
    oldServiceDate,
    oldServiceTime,
    serviceName,
  } = data;

  const commonStyles = `
    @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
    body { font-family: 'Roboto', Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background-color: #000000; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background-color: #f9f9f9; }
    .footer { text-align: center; padding: 20px; color: #666; }
  `;

  const templates = {
    customer: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Booking Rescheduled</h2>
          </div>
          <div class="content">
            <p>Dear ${customerName},</p>
            <p>Your booking has been successfully rescheduled!</p>
            <h3>Updated Booking Details:</h3>
            <ul>
              <li>Service: ${serviceName}</li>
              <li>Barber: ${barberName}</li>
              <li>Shop: ${shopName}</li>
              <li>Location: ${location}</li>
              <li>New Date: ${newServiceDate}</li>
              <li>New Time: ${newServiceTime}</li>
            </ul>
            <p><small>Previous appointment was scheduled for ${oldServiceDate} at ${oldServiceTime}</small></p>
            <p>We look forward to serving you!</p>
          </div>
          <div class="footer">
            <p>Thank you for choosing ${shopName}</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
    barber: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Appointment Rescheduled</h2>
          </div>
          <div class="content">
            <p>Dear ${barberName},</p>
            <p>An appointment has been rescheduled.</p>
            <h3>Updated Appointment Details:</h3>
            <ul>
              <li>Client: ${customerName}</li>
              <li>Service: ${serviceName}</li>
              <li>Location: ${location}</li>
              <li>New Date: ${newServiceDate}</li>
              <li>New Time: ${newServiceTime}</li>
            </ul>
            <p><small>Previous appointment was scheduled for ${oldServiceDate} at ${oldServiceTime}</small></p>
            <p>Please note this change in your schedule.</p>
          </div>
          <div class="footer">
            <p>${shopName} - Professional Booking System</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
    admin: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          ${commonStyles}
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>Booking Reschedule Alert</h2>
          </div>
          <div class="content">
            <p>A booking has been rescheduled at ${shopName}</p>
            <h3>Updated Booking Details:</h3>
            <ul>
              <li>Client: ${customerName}</li>
              <li>Service: ${serviceName}</li>
              <li>Barber: ${barberName}</li>
              <li>Location: ${location}</li>
              <li>New Date: ${newServiceDate}</li>
              <li>New Time: ${newServiceTime}</li>
            </ul>
            <p><small>Previous appointment was scheduled for ${oldServiceDate} at ${oldServiceTime}</small></p>
            <p>The calendar has been updated automatically.</p>
          </div>
          <div class="footer">
            <p>${shopName} - Administration</p>
            <p><strong>Sent via FRESHIFY</strong></p>
          </div>
        </div>
      </body>
      </html>
    `,
  };

  return templates[role] || templates.customer;
};

module.exports = {
  bookingCompletedTemplate,
  bookingCancelledTemplate,
  bookingRescheduledTemplate,
};
