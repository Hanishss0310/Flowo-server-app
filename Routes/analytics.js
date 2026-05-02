const express = require('express');
const router = express.Router();

// --- IMPORT YOUR MODELS (No User Model) ---
const Order = require('../Models/Order');
const Product = require('../Models/Product'); 
const Coupon = require('../Models/Coupon'); 
const Blog = require('../Models/Blog'); 
const FAQ = require('../Models/FaqMessage'); 
const Newsletter = require('../Models/Subscriber'); 

// =========================================================
// @route   GET /api/analytics/summary
// @desc    Get the ultimate God-Mode analytics payload (No Users)
// =========================================================
router.get('/summary', async (req, res) => {
  try {
    const now = new Date();
    const currentYear = now.getFullYear();

    // ---------------------------------------------------------
    // 1. PLATFORM COUNTS 
    // ---------------------------------------------------------
    const totalOrders = await Order.countDocuments();
    const totalProducts = await Product.countDocuments();
    const totalCoupons = await Coupon.countDocuments();
    const totalBlogs = await Blog.countDocuments();
    const totalFAQs = await FAQ.countDocuments();
    const totalNewsletters = await Newsletter.countDocuments();

    // ---------------------------------------------------------
    // 2. FINANCIAL TOTALS
    // ---------------------------------------------------------
    const financialAggregation = await Order.aggregate([
      { $match: { "payment.status": { $ne: "Cancelled" } } }, 
      { 
        $group: { 
          _id: null, 
          totalIncome: { $sum: "$financials.totalAmount" },
          totalDiscounts: { $sum: "$financials.discountAmount" } 
        } 
      }
    ]);
    const totalIncome = financialAggregation.length > 0 ? financialAggregation[0].totalIncome : 0;
    const totalDiscounts = financialAggregation.length > 0 ? financialAggregation[0].totalDiscounts : 0;
    const averageOrderValue = totalOrders > 0 ? (totalIncome / totalOrders).toFixed(2) : 0;

    const yearlyAggregation = await Order.aggregate([
      { 
        $match: { 
          "payment.status": { $ne: "Cancelled" },
          createdAt: { $gte: new Date(`${currentYear}-01-01`), $lte: new Date(`${currentYear}-12-31`) } 
        } 
      },
      { $group: { _id: null, totalYearly: { $sum: "$financials.totalAmount" } } }
    ]);
    const yearlyIncome = yearlyAggregation.length > 0 ? yearlyAggregation[0].totalYearly : 0;

    // ---------------------------------------------------------
    // 3. MONTHLY REVENUE (For Chart)
    // ---------------------------------------------------------
    const monthlySales = await Order.aggregate([
      { 
        $match: { 
          "payment.status": { $ne: "Cancelled" },
          createdAt: { $gte: new Date(`${currentYear}-01-01`), $lte: new Date(`${currentYear}-12-31`) } 
        } 
      },
      {
        $group: {
          _id: { $month: "$createdAt" },
          revenue: { $sum: "$financials.totalAmount" },
          salesCount: { $sum: 1 }
        }
      },
      { $sort: { "_id": 1 } }
    ]);

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const formattedMonthlyData = monthNames.map(month => ({ name: month, revenue: 0, sales: 0 }));
    
    monthlySales.forEach(data => {
      formattedMonthlyData[data._id - 1].revenue = data.revenue;
      formattedMonthlyData[data._id - 1].sales = data.salesCount;
    });

    // ---------------------------------------------------------
    // 4. TOP 5 BEST-SELLING PRODUCTS
    // ---------------------------------------------------------
    const topProducts = await Order.aggregate([
      { $match: { "payment.status": { $ne: "Cancelled" } } },
      { $unwind: "$orderItems" },
      { 
        $group: {
          _id: "$orderItems.name",
          totalSold: { $sum: "$orderItems.quantity" },
          revenueGenerated: { $sum: { $multiply: ["$orderItems.price", "$orderItems.quantity"] } }
        }
      },
      { $sort: { totalSold: -1 } },
      { $limit: 5 }
    ]);

    // ---------------------------------------------------------
    // 5. TOP 5 CITIES (Geography Sales)
    // ---------------------------------------------------------
    const topCities = await Order.aggregate([
      { $match: { "payment.status": { $ne: "Cancelled" }, "shippingAddress.city": { $exists: true, $ne: "" } } },
      { 
        $group: {
          _id: { $toUpper: "$shippingAddress.city" }, 
          orderCount: { $sum: 1 },
          revenueGenerated: { $sum: "$financials.totalAmount" }
        }
      },
      { $sort: { orderCount: -1 } },
      { $limit: 5 }
    ]);

    // ---------------------------------------------------------
    // 6. PAYMENT METHODS & STATUSES
    // ---------------------------------------------------------
    const paymentMethods = await Order.aggregate([
      { $match: { "payment.status": { $ne: "Cancelled" } } },
      { $group: { _id: "$payment.method", count: { $sum: 1 } } }
    ]);

    const orderStatuses = await Order.aggregate([
      { $group: { _id: "$payment.status", count: { $sum: 1 } } }
    ]);

    // =========================================================
    // SEND THE MASSIVE DATA PAYLOAD
    // =========================================================
    res.status(200).json({
      success: true,
      data: {
        totals: {
          totalIncome,
          yearlyIncome,
          totalOrders,
          totalProducts,
          averageOrderValue: Number(averageOrderValue),
          totalDiscounts
        },
        counts: {
          coupons: totalCoupons,
          blogs: totalBlogs,
          faqs: totalFAQs,
          newsletters: totalNewsletters
        },
        charts: {
          monthly: formattedMonthlyData,
        },
        breakdowns: {
          topProducts,
          topCities,
          paymentMethods,
          orderStatuses
        }
      }
    });

  } catch (error) {
    console.error("🔥 Analytics Fetch Error:", error);
    res.status(500).json({ success: false, message: "Server error fetching analytics" });
  }
});

module.exports = router;