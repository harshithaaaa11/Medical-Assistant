// mailer.js
require('dotenv').config(); // Load environment variables
const nodemailer = require('nodemailer');

// Setup transporter once (reused for both emails)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,       // e.g., your-email@gmail.com
    pass: process.env.EMAIL_PASS        // App password (not Gmail password!)
  }
});

// ========== 1. Reminder Email ================
async function sendReminderEmail({ to, subject, text }) {
  try {
    console.log("📤 Sending Reminder Email...");
    const mailOptions = {
      from: `"Medicine Reminder App" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text
    };
    const info = await transporter.sendMail(mailOptions);
    console.log("✅ Reminder email sent:", info.response);
    return info;
  } catch (err) {
    console.error("❌ Reminder email failed:", err.message);
    throw err;
  }
}

// ========== 2. Emergency SOS Email ============
async function sendSosEmail({ to, medicines }) {
  try {
    console.log("📤 Sending Emergency SOS Email...");

    const listHtml = medicines.map(m =>
      `<li><b>${m.name}</b> — Dose: ${m.dose}, Qty: ${m.quantity}</li>`
    ).join("");

    const html = `
      <h3>🚨 Emergency Medicine List</h3>
      <p>This is an emergency alert from the Medicine Reminder App:</p>
      <ul>${listHtml}</ul>
      <p>Please take necessary action immediately.</p>
      <p>— MedMate AI</p>
    `;

    const mailOptions = {
      from: `"Medicine Reminder SOS" <${process.env.EMAIL_USER}>`,
      to,
      subject: "🚨 Emergency Medicine List",
      html
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("✅ SOS email sent:", info.response);
    return info;
  } catch (err) {
    console.error("❌ SOS email failed:", err.message);
    throw err;
  }
}

module.exports = {
  sendReminderEmail,
  sendSosEmail
};
