const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema({
  couponCode: {
    type: String,
    required: [true, 'Coupon code is required'],
    unique: true,
    uppercase: true, // Forces uppercase just like your frontend placeholder
    trim: true
  },
  discountPercent: {
    type: Number,
    required: [true, 'Discount percentage is required'],
    min: 1,
    max: 100
  },
  maxDiscountAmount: {
    type: Number,
    default: null // Null means no limit
  },
  minOrderValue: {
    type: Number,
    required: [true, 'Minimum order value is required'],
    min: 0
  },
  usageLimit: {
    type: Number,
    default: null // Null means unlimited uses
  },
  usedCount: {
    type: Number,
    default: 0 // Tracks how many times it has been used
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  expiryDate: {
    type: Date,
    required: [true, 'Expiry date is required'],
    // This is the magic line! 
    // MongoDB will automatically delete this document when the expiryDate is reached.
    index: { expires: '0s' } 
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

module.exports = mongoose.model('Coupon', couponSchema);