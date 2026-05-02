const express = require('express');
const router = express.Router();
const Contact = require('../Models/Contact');
const nodemailer = require('nodemailer');

// ==========================================
// EMAIL CONFIGURATION
// ==========================================
// Replace these with your actual Gmail and App Password
const EMAIL_USER = 'donotreply.flowo@gmail.com'; 
const EMAIL_PASS = 'qwav ftmz fdes tpqh'; 

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: EMAIL_USER,
    pass: EMAIL_PASS,
  },
});

// ==========================================
// ROUTES
// ==========================================

// 1. POST: Submit a contact form
// Full path: http://localhost:4000/api/contact/submit
router.post('/submit', async (req, res) => {
  try {
    // Assuming your form might also send a 'name', if not it just uses email & message
    const { email, message, name } = req.body; 

    // Manual check for duplicates (Spam protection)
    const existingMessage = await Contact.findOne({ email, message });
    if (existingMessage) {
      return res.status(400).json({ 
        success: false, 
        message: 'This exact message has already been sent.' 
      });
    }

    // Save the message to the database
    const newMessage = await Contact.create(req.body);

    // --- Send Auto-Reply Email ---
    const mailOptions = {
      from: `"Flowo Support" <${EMAIL_USER}>`,
      to: email,
      subject: 'We received your message! 🖤',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #111827; color: #ffffff; padding: 40px; border-radius: 8px;">
          <h1 style="color: #ffffff; text-align: center; letter-spacing: 2px;">FLOWO</h1>
          <hr style="border-color: #374151; margin-bottom: 30px;">
          <h2 style="font-size: 20px; font-weight: normal;">Message Received</h2>
          <p style="color: #D1D5DB; line-height: 1.6;">
            Hi ${name ? name : 'there'},
          </p>
          <p style="color: #D1D5DB; line-height: 1.6;">
            Thank you for reaching out to us! We have successfully received your message and our team is currently reviewing it.
          </p>
          <p style="color: #ffffff; font-weight: bold; line-height: 1.6; padding: 15px; background-color: #1F2937; border-left: 4px solid #3B82F6; border-radius: 4px;">
            Our support team will get back to you within 24 hours.
          </p>
          <p style="color: #D1D5DB; line-height: 1.6;">
            If you have any additional details to add, feel free to reply directly to this email. 
          </p>
          <br>
          <p style="color: #9CA3AF; font-size: 14px;">
            Best Regards,<br>
            <strong>The Flowo Team</strong>
          </p>
        </div>
      `,
    };

    // Send the email asynchronously 
    await transporter.sendMail(mailOptions);
    console.log(`Contact confirmation email sent to: ${email}`);

    res.status(201).json({ success: true, data: newMessage, message: 'Message sent successfully.' });
  } catch (error) {
    // Handle MongoDB unique index error if it slips past the findOne check
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Duplicate message detected.' });
    }
    console.error("Contact Form Error:", error);
    res.status(500).json({ success: false, message: 'Server error. Try again later.' });
  }
});

// 2. GET: Fetch all messages
// Full path: http://localhost:4000/api/contact
router.get('/', async (req, res) => {
  try {
    const messages = await Contact.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: messages });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error fetching messages' });
  }
});

// 3. DELETE: Remove a single message
// Full path: http://localhost:4000/api/contact/:id
router.delete('/:id', async (req, res) => {
  try {
    const deletedMessage = await Contact.findByIdAndDelete(req.params.id);
    if (!deletedMessage) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }
    res.status(200).json({ success: true, message: 'Message deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error deleting message' });
  }
});

// 4. POST: Bulk Delete messages
// Full path: http://localhost:4000/api/contact/bulk-delete
router.post('/bulk-delete', async (req, res) => {
  try {
    const { ids } = req.body; // Expecting ['id1', 'id2'...]
    await Contact.deleteMany({ _id: { $in: ids } });
    res.status(200).json({ success: true, message: 'Selected messages deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Bulk delete failed' });
  }
});

module.exports = router;