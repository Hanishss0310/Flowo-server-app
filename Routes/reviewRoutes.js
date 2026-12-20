const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Review = require('../Models/Review');
const Product = require('../Models/Product');
const { requireAdmin } = require('../middleware/authMiddleware');
const { recalculateProductRating } = require('../utils/pricingAndSales');
const { runWithOptionalTransaction } = require('../utils/transactions');

/**
 * Strip HTML tags and normalize whitespace from user-submitted review text.
 */
const sanitizeText = (input) => {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

// 1. POST: Submit a product review (Public - defaults to Pending until Admin approves)
router.post('/', async (req, res) => {
  try {
    const { productId, customerName, rating, review } = req.body;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid product is required.',
      });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found.',
      });
    }

    const cleanName = sanitizeText(customerName);
    const cleanReview = sanitizeText(review);
    const numericRating = Number(rating);

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({
        success: false,
        message: 'Customer name must be between 2 and 80 characters.',
      });
    }

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: 'Star rating must be a whole number from 1 to 5.',
      });
    }

    if (cleanReview.length < 5 || cleanReview.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Review must be between 5 and 2000 characters.',
      });
    }

    // Prevent duplicate / spam submissions for the same product & review text
    const duplicate = await Review.findOne({
      productId: product._id,
      customerName: new RegExp(
        `^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
        'i'
      ),
      review: cleanReview,
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'You have already submitted this review for this product.',
      });
    }

    const createdReview = await Review.create({
      productId: product._id,
      customerName: cleanName,
      rating: numericRating,
      review: cleanReview,
      approvalStatus: 'Pending',
    });

    return res.status(201).json({
      success: true,
      message:
        'Thank you for your review! It has been submitted and will appear once approved.',
      data: createdReview,
    });
  } catch (error) {
    console.error('Submit Review Error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Unable to submit review.',
    });
  }
});

// 2. GET: Fetch approved reviews + average rating & count for a specific product (Public)
router.get('/product/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Product ID' });
    }

    const reviews = await Review.find({
      productId,
      approvalStatus: 'Approved',
    }).sort({ createdAt: -1 });

    const totalReviews = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const averageRating =
      totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;

    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      if (breakdown[r.rating] !== undefined) breakdown[r.rating] += 1;
    });

    return res.status(200).json({
      success: true,
      data: {
        reviews,
        averageRating,
        totalReviews,
        breakdown,
      },
    });
  } catch (error) {
    console.error('Fetch Product Reviews Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching product reviews.',
    });
  }
});

// 3. GET: Fetch all approved reviews across the store (Public - for /reviews showcase)
router.get('/approved', async (req, res) => {
  try {
    const reviews = await Review.find({ approvalStatus: 'Approved' })
      .populate('productId', 'name mainCategory images')
      .sort({ createdAt: -1 });

    const totalReviews = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const averageRating =
      totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;

    return res.status(200).json({
      success: true,
      data: {
        reviews,
        averageRating,
        totalReviews,
      },
    });
  } catch (error) {
    console.error('Fetch Approved Reviews Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching reviews.',
    });
  }
});

// 4. GET: Fetch all reviews for Admin panel (Admin only)
router.get('/admin', requireAdmin, async (req, res) => {
  try {
    const filter = {};
    if (
      req.query.status &&
      ['Pending', 'Approved', 'Rejected'].includes(req.query.status)
    ) {
      filter.approvalStatus = req.query.status;
    }
    if (req.query.productId && mongoose.Types.ObjectId.isValid(req.query.productId)) {
      filter.productId = req.query.productId;
    }

    const [reviews, allCounts] = await Promise.all([
      Review.find(filter)
        .populate('productId', 'name mainCategory images sellingPrice price')
        .sort({ createdAt: -1 }),
      Review.aggregate([
        { $group: { _id: '$approvalStatus', count: { $sum: 1 } } },
      ]),
    ]);

    const counts = { total: 0, Pending: 0, Approved: 0, Rejected: 0 };
    allCounts.forEach((c) => {
      counts[c._id] = c.count;
      counts.total += c.count;
    });

    return res.status(200).json({
      success: true,
      counts,
      data: reviews,
    });
  } catch (error) {
    console.error('Admin Fetch Reviews Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching admin reviews.',
    });
  }
});

// 5. PATCH: Approve or Reject a review (Admin only)
router.patch('/:id/status', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Review ID' });
    }

    const nextStatus = req.body.approvalStatus || req.body.status;
    if (!['Approved', 'Rejected', 'Pending'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be Approved, Rejected, or Pending.',
      });
    }

    const result = await runWithOptionalTransaction(async (session) => {
      const review = await Review.findByIdAndUpdate(
        req.params.id,
        { $set: { approvalStatus: nextStatus } },
        { new: true, ...(session ? { session } : {}) }
      ).populate('productId', 'name mainCategory images');

      if (!review) return null;

      const productId = review.productId?._id || review.productId;
      const stats = await recalculateProductRating(productId, session);
      return { review, stats };
    });

    if (!result) {
      return res
        .status(404)
        .json({ success: false, message: 'Review not found.' });
    }

    return res.status(200).json({
      success: true,
      message: `Review ${nextStatus.toLowerCase()} successfully.`,
      data: result.review,
      productStats: result.stats,
    });
  } catch (error) {
    console.error('Update Review Status Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error updating review status.',
    });
  }
});

// 6. DELETE: Delete a review (Admin only)
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Review ID' });
    }

    const result = await runWithOptionalTransaction(async (session) => {
      const deleted = await Review.findByIdAndDelete(
        req.params.id,
        session ? { session } : {}
      );
      if (!deleted) return null;

      const stats = await recalculateProductRating(deleted.productId, session);
      return { deleted, stats };
    });

    if (!result) {
      return res
        .status(404)
        .json({ success: false, message: 'Review not found.' });
    }

    return res.status(200).json({
      success: true,
      message: 'Review deleted successfully.',
      productStats: result.stats,
    });
  } catch (error) {
    console.error('Delete Review Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error deleting review.',
    });
  }
});

module.exports = router;
