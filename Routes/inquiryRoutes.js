const express = require('express');
const router = express.Router();
const Inquiry = require('../Models/Inquiry');

// POST: Save a new FAQ Inquiry
router.post('/api/faq-inquiry', async (req, res) => {
    try {
        const { name, email, phone, question } = req.body;

        if (!name || !email || !phone || !question) {
            return res.status(400).json({ success: false, message: "All fields are required" });
        }

        const newInquiry = new Inquiry({
            name,
            email,
            phone,
            question
        });

        await newInquiry.save();
        
        res.status(201).json({ 
            success: true, 
            message: "Inquiry received! We will contact you soon." 
        });
    } catch (error) {
        console.error("Backend Error:", error);
        res.status(500).json({ success: false, message: "Server error" });
    }
});

module.exports = router;