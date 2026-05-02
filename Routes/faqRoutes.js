const express = require('express');
const router = express.Router();
const FaqMessage = require('../Models/FaqMessage'); // Pulling in the new model

// @route   POST /api/faq-inquiry (Keeping the URL same for the frontend)
// @desc    Submit a new customer inquiry from the FAQ page
router.post('/', async (req, res) => {
  try {
    const { name, email, phone, question } = req.body;

    if (!name || !email || !phone || !question) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please provide all required fields' 
      });
    }

    // Using the new FaqMessage model
    const newMessage = new FaqMessage({
      name,
      email,
      phone,
      question
    });

    await newMessage.save();

    res.status(201).json({ 
      success: true, 
      message: 'Message saved successfully',
      data: newMessage 
    });

  } catch (error) {
    console.error('Error saving FAQ message:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error processing your request' 
    });
  }
});

// @route   GET /api/faq-inquiry
// @desc    Fetch all FAQ messages
router.get('/', async (req, res) => {
  try {
    const messages = await FaqMessage.find().sort({ createdAt: -1 });
    
    res.status(200).json({
      success: true,
      count: messages.length,
      data: messages
    });
  } catch (error) {
    console.error('Error fetching FAQ messages:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error fetching data' 
    });
  }
});

module.exports = router;