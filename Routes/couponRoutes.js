const express = require('express');
const router = express.Router();
const Coupon = require('../Models/Coupon');

// @route   POST /api/coupons
// @desc    Create a new coupon (Connects to your React form)
router.post('/', async (req, res) => {
  try {
    const { 
      couponCode, discountPercent, maxDiscountAmount, 
      minOrderValue, startDate, expiryDate, usageLimit, isActive 
    } = req.body;

    // Check if coupon already exists
    const existingCoupon = await Coupon.findOne({ couponCode: couponCode.toUpperCase() });
    if (existingCoupon) {
      return res.status(400).json({ message: 'Coupon code already exists' });
    }

    // Create the coupon
    const newCoupon = new Coupon({
      couponCode,
      discountPercent,
      maxDiscountAmount: maxDiscountAmount || null,
      minOrderValue,
      startDate: startDate || Date.now(),
      expiryDate,
      usageLimit: usageLimit || null,
      isActive
    });

    const savedCoupon = await newCoupon.save();
    res.status(201).json({ message: 'Coupon created successfully', coupon: savedCoupon });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error creating coupon', error: error.message });
  }
});

// @route   POST /api/coupons/apply
// @desc    Validate and calculate discount for a checkout cart
router.post('/apply', async (req, res) => {
  try {
    const { couponCode, cartTotal } = req.body;

    // Find the coupon (MongoDB handles expired dates, but we check if it's active)
    const coupon = await Coupon.findOne({ couponCode: couponCode.toUpperCase() });

    if (!coupon) {
      // If it doesn't exist, it might have been auto-deleted by the TTL index
      return res.status(404).json({ message: 'Coupon is invalid or has expired.' });
    }

    if (!coupon.isActive) {
      return res.status(400).json({ message: 'This coupon is currently inactive.' });
    }

    if (new Date() < coupon.startDate) {
      return res.status(400).json({ message: 'This coupon is not valid yet.' });
    }

    if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
      return res.status(400).json({ message: 'This coupon has reached its usage limit.' });
    }

    if (cartTotal < coupon.minOrderValue) {
      return res.status(400).json({ 
        message: `Cart total must be at least ${coupon.minOrderValue} to use this coupon.` 
      });
    }

    // Calculate the discount
    let discountAmount = (cartTotal * coupon.discountPercent) / 100;

    // Cap the discount if there is a maxDiscountAmount set
    if (coupon.maxDiscountAmount && discountAmount > coupon.maxDiscountAmount) {
      discountAmount = coupon.maxDiscountAmount;
    }

    res.status(200).json({
      message: 'Coupon applied successfully',
      discountAmount: discountAmount,
      finalTotal: cartTotal - discountAmount
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error applying coupon' });
  }
});

// @route   GET /api/coupons
// @desc    Get all coupons (For an Admin Dashboard)
router.get('/', async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.status(200).json(coupons);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching coupons' });
  }
});

// @route   PUT /api/coupons/:id
// @desc    Update an existing coupon
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // If updating the coupon code, make sure it's uppercase and unique
    if (updates.couponCode) {
      updates.couponCode = updates.couponCode.toUpperCase();
      
      // Ensure the new code doesn't belong to a DIFFERENT coupon
      const existing = await Coupon.findOne({ 
        couponCode: updates.couponCode, 
        _id: { $ne: id } // Find a coupon with this code, but NOT this specific ID
      });
      
      if (existing) {
        return res.status(400).json({ message: 'This coupon code is already in use' });
      }
    }

    // Find by ID and update, returning the newly updated document
    const updatedCoupon = await Coupon.findByIdAndUpdate(id, updates, { 
      new: true, 
      runValidators: true 
    });

    if (!updatedCoupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }

    res.status(200).json({ message: 'Coupon updated successfully', coupon: updatedCoupon });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error updating coupon', error: error.message });
  }
});

// @route   DELETE /api/coupons/:id
// @desc    Delete a coupon
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const deletedCoupon = await Coupon.findByIdAndDelete(id);
    
    if (!deletedCoupon) {
      return res.status(404).json({ message: 'Coupon not found' });
    }

    res.status(200).json({ message: 'Coupon deleted successfully' });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error deleting coupon', error: error.message });
  }
});

module.exports = router;