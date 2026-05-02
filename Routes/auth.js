const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');

// --- SECURE CREDENTIALS ---
// Array of all authorized admin emails
const ALLOWED_EMAILS = [
  'flowomanage@gmail.com',
  'hanishgowda7795@gmail.com',
  'gowdahanish183@gmail.com',
  'anjalishivadp@gmail.com'
];
const ADMIN_PASS = 'v7@fL$oW0&dM1nS#2026*!'; // Shared password
const JWT_SECRET = process.env.JWT_SECRET || 'Super_Secret_Flowo_Key_2026!@#'; 

// --- NODEMAILER SENDER CREDENTIALS ---
const SENDER_EMAIL = 'donotreply.flowo@gmail.com'; 
const SENDER_APP_PASSWORD = 'qwav ftmz fdes tpqh'; 

// Temporary storage for the OTP
// Upgraded to tie the OTP directly to the email requesting it
let otpStore = {
  email: null,
  code: null,
  expiry: null
};

// Configure Nodemailer to use the SENDER email
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: SENDER_EMAIL,
    pass: SENDER_APP_PASSWORD 
  }
});

// @route   POST /api/auth/login
// @desc    Verify password and send OTP
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  // 1. Check if the email is in the allowed list AND the password matches
  if (!ALLOWED_EMAILS.includes(email) || password !== ADMIN_PASS) {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  // Generate 6-digit OTP
  const currentOtp = Math.floor(100000 + Math.random() * 900000).toString();
  
  // Store the OTP specifically for this email
  otpStore = {
    email: email,
    code: currentOtp,
    expiry: Date.now() + 5 * 60 * 1000 // Valid for 5 minutes
  };

  try {
    await transporter.sendMail({
      from: `"Flowo Security" <${SENDER_EMAIL}>`, 
      to: email, // <-- Dynamically sends to the specific admin who is logging in
      subject: 'Flowo Admin - Your Login OTP',
      html: `<h2>Admin Login Attempt</h2>
             <p>Your verification code is: <strong style="font-size:24px;">${currentOtp}</strong></p>
             <p>This code expires in 5 minutes. Do not share it with anyone.</p>`
    });

    res.status(200).json({ success: true, message: 'OTP sent to your email' });
  } catch (error) {
    console.error("Email Error:", error);
    res.status(500).json({ success: false, message: 'Failed to send OTP email' });
  }
});

// @route   POST /api/auth/verify
// @desc    Verify OTP and issue JWT Token
router.post('/verify', (req, res) => {
  const { otp } = req.body;

  if (!otpStore.code || Date.now() > otpStore.expiry) {
    return res.status(400).json({ success: false, message: 'OTP has expired. Please log in again.' });
  }

  if (otp !== otpStore.code) {
    return res.status(400).json({ success: false, message: 'Invalid OTP' });
  }

  // Capture the email of the person logging in so we can embed it in the token
  const loggedInEmail = otpStore.email;

  // Clear OTP after successful use
  otpStore = { email: null, code: null, expiry: null };

  // Generate a secure JSON Web Token that automatically expires in 1 hour
  // I included the specific email in the token so you know exactly WHICH admin is logged in
  const token = jwt.sign({ role: 'admin', email: loggedInEmail }, JWT_SECRET, { expiresIn: '1h' });

  res.status(200).json({ success: true, token });
});

module.exports = router;