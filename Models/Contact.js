const mongoose = require('mongoose');

const contactSchema = new mongoose.Schema({
  firstName: { 
    type: String, 
    required: [true, 'First name is required'],
    trim: true 
  },
  email: { 
    type: String, 
    required: [true, 'Email is required'],
    lowercase: true,
    trim: true
  },
  phone: { 
    type: String, 
    required: true 
  },
  message: { 
    type: String, 
    required: [true, 'Message content is required'],
    trim: true
  },
  status: {
    type: String,
    enum: ['New', 'Read', 'Replied'],
    default: 'New'
  }
}, { timestamps: true });

// If you want to prevent the EXACT same message from the same person (Spam Protection)
contactSchema.index({ email: 1, message: 1 }, { unique: true });

module.exports = mongoose.model('Contact', contactSchema);