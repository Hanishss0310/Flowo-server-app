const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const nodemailer = require('nodemailer'); // <-- Imported Nodemailer

const Order = require('../Models/Order');
const Coupon = require('../Models/Coupon');
const Product = require('../Models/Product');
const {
  getActiveValidSales,
  enrichProductWithPricing,
} = require('../utils/pricingAndSales');

// ==========================================
// EMAIL TRANSPORTER CONFIGURATION
// ==========================================
// Setup your email service here. If using Gmail, you MUST use an "App Password".
const transporter = nodemailer.createTransport({
  service: 'gmail', // e.g., 'gmail', 'outlook', or use SMTP host/port
  auth: {
    user: process.env.EMAIL_USER || 'donotreply.flowo@gmail.com', // Your email
    pass: process.env.EMAIL_PASS || 'qwav ftmz fdes tpqh'           // Your app password
  }
});

// Fix path to strictly match the './uploads/screenshots' folder from server.js
const uploadDir = path.join(__dirname, '../uploads/screenshots');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir); 
  },
  filename: function (req, file, cb) {
    cb(null, 'screenshot-' + Date.now() + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

// ==========================================
// @route   POST /api/orders
// @desc    Create a new order & upload screenshot
// ==========================================
router.post('/', upload.single('screenshot'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Payment screenshot is required' });
    }

    const items = JSON.parse(req.body.items);
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Order must contain at least one item',
      });
    }

    // Recalculate authoritative item prices from DB + active sales
    const now = new Date();
    const productIds = items.map((item) => item._id).filter(Boolean);
    const [dbProducts, activeSales] = await Promise.all([
      Product.find({ _id: { $in: productIds } }),
      getActiveValidSales(now),
    ]);

    const productMap = new Map();
    dbProducts.forEach((p) => {
      productMap.set(String(p._id), enrichProductWithPricing(p, activeSales, now));
    });

    const formattedOrderItems = items.map((item) => {
      const dbProduct = productMap.get(String(item._id));
      const authoritativePrice = dbProduct
        ? dbProduct.finalPrice
        : Number(item.price || 0);
      const quantity = Math.max(1, Number(item.quantity || 1));

      return {
        product: item._id,
        name: dbProduct ? dbProduct.name : item.name,
        size: item.size || 'M',
        quantity,
        price: authoritativePrice,
        image:
          dbProduct && dbProduct.images && dbProduct.images.length > 0
            ? dbProduct.images[0]
            : item.images && item.images.length > 0
            ? item.images[0]
            : '',
      };
    });

    const authoritativeSubtotal = formattedOrderItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    // Handle Coupon Safely (Only attach if it exists and validate server-side)
    let couponData = { applied: false };
    let authoritativeDiscount = 0;

    if (req.body.couponId && req.body.couponId !== 'null') {
      const couponDoc = await Coupon.findById(req.body.couponId);
      if (
        couponDoc &&
        couponDoc.isActive &&
        now >= couponDoc.startDate &&
        now <= couponDoc.expiryDate &&
        (!couponDoc.usageLimit || couponDoc.usedCount < couponDoc.usageLimit) &&
        authoritativeSubtotal >= couponDoc.minOrderValue
      ) {
        let rawDisc = (authoritativeSubtotal * couponDoc.discountPercent) / 100;
        if (couponDoc.maxDiscountAmount && rawDisc > couponDoc.maxDiscountAmount) {
          rawDisc = couponDoc.maxDiscountAmount;
        }
        authoritativeDiscount = Math.floor(rawDisc);
        couponData = {
          applied: true,
          couponId: couponDoc._id,
          couponCode: couponDoc.couponCode,
        };
      }
    }

    const authoritativeTotal = Math.max(
      0,
      Math.floor(authoritativeSubtotal - authoritativeDiscount)
    );

    // Map the flat variables from FormData directly to the Mongoose Schema
    const newOrder = new Order({
      customer: {
        name: req.body.name,
        email: req.body.email,
        phone: req.body.phone
      },
      shippingAddress: {
        address1: req.body.address1,
        address2: req.body.address2 || '',
        landmark: req.body.landmark || '',
        city: req.body.city,
        state: req.body.state,
        pincode: req.body.pincode
      },
      orderItems: formattedOrderItems,
      payment: {
        method: req.body.paymentMethod,
        transactionId: req.body.transactionId,
        screenshotPath: `/uploads/screenshots/${req.file.filename}` 
      },
      financials: {
        subtotal: Math.round(authoritativeSubtotal * 100) / 100,
        discountAmount: authoritativeDiscount,
        totalAmount: authoritativeTotal
      },
      coupon: couponData
    });

    const savedOrder = await newOrder.save();

    // Increment coupon usage
    if (couponData.applied) {
      await Coupon.findByIdAndUpdate(couponData.couponId, {
        $inc: { usedCount: 1 }
      });
    }

    res.status(201).json({ 
      success: true, 
      message: 'Order placed successfully', 
      orderId: savedOrder._id 
    });

  } catch (error) {
    console.error("🔥 Order Creation Error:", error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while processing order', 
      error: error.message 
    });
  }
});

// ==========================================
// @route   GET /api/orders
// @desc    Get all orders (For Admin Dashboard)
// ==========================================
router.get('/', async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    
    res.status(200).json({ 
      success: true, 
      count: orders.length,
      data: orders 
    });
  } catch (error) {
    console.error("🔥 Error fetching orders:", error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error while fetching orders',
      error: error.message 
    });
  }
});

// ==========================================
// @route   GET /api/orders/:id
// @desc    Get a single order by its ID
// ==========================================
router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({ 
        success: false, 
        message: 'Order not found' 
      });
    }

    res.status(200).json({ 
      success: true, 
      data: order 
    });
  } catch (error) {
    console.error("🔥 Error fetching single order:", error);
    if (error.kind === 'ObjectId') {
      return res.status(404).json({ success: false, message: 'Order not found (Invalid ID)' });
    }
    res.status(500).json({ 
      success: false, 
      message: 'Server error while fetching order',
      error: error.message 
    });
  }
});

// ==========================================
// @route   PUT /api/orders/:id/status
// @desc    Update order status AND send email notification
// ==========================================
router.put('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const orderId = req.params.id;

    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required' });
    }

    // 1. Find and update the order in the database
    const updatedOrder = await Order.findByIdAndUpdate(
      orderId,
      { $set: { 'payment.status': status } },
      { new: true } // Return the updated document
    );

    if (!updatedOrder) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // 2. Generate HTML list of ordered items
    const itemsListHTML = updatedOrder.orderItems.map(item => `
      <li style="margin-bottom: 10px; padding-bottom: 10px; border-bottom: 1px solid #f0f0f0;">
        <strong>${item.name}</strong><br/>
        <span style="color: #666; font-size: 14px;">Size: ${item.size} | Qty: ${item.quantity} | Price: ₹${item.price}</span>
      </li>
    `).join('');

    // 3. Construct the Email Content
    const mailOptions = {
      from: `"Flowo Support" <${process.env.EMAIL_USER || 'your-store-email@gmail.com'}>`,
      to: updatedOrder.customer.email,
      subject: `Order Update: Your Flowo Order is now ${status}`,
      html: `
        <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e5e5e5; border-radius: 8px; overflow: hidden;">
          
          <div style="background-color: #111; color: #fff; padding: 20px; text-align: center;">
            <h1 style="margin: 0; font-size: 24px; letter-spacing: 1px;">FLOWO</h1>
          </div>

          <div style="padding: 30px;">
            <h2 style="margin-top: 0; color: #111;">Order Status Update</h2>
            <p style="font-size: 16px; line-height: 1.5;">Hi <strong>${updatedOrder.customer.name}</strong>,</p>
            <p style="font-size: 16px; line-height: 1.5;">
              We wanted to let you know that the status of your order 
              <strong style="color: #111;">#${updatedOrder._id.toString().slice(-6).toUpperCase()}</strong> 
              has been updated to: 
              <span style="background-color: #f3f4f6; padding: 6px 12px; border-radius: 6px; font-weight: bold; color: #111; display: inline-block; margin-top: 5px;">${status}</span>
            </p>

            <h3 style="border-bottom: 2px solid #111; padding-bottom: 8px; margin-top: 30px; font-size: 18px;">Order Details</h3>
            <ul style="list-style: none; padding: 0; margin: 0;">
              ${itemsListHTML}
            </ul>

            <div style="background-color: #fafafa; padding: 15px; border-radius: 6px; margin-top: 20px;">
              <p style="margin: 5px 0; font-size: 14px;"><strong>Subtotal:</strong> ₹${updatedOrder.financials.subtotal}</p>
              ${updatedOrder.coupon.applied ? `<p style="margin: 5px 0; font-size: 14px; color: #16a34a;"><strong>Discount (${updatedOrder.coupon.couponCode}):</strong> -₹${updatedOrder.financials.discountAmount}</p>` : ''}
              <p style="margin: 10px 0 0 0; font-size: 18px; font-weight: bold; border-top: 1px solid #ddd; padding-top: 10px;">
                Total Paid: ₹${updatedOrder.financials.totalAmount}
              </p>
            </div>

            <h3 style="border-bottom: 2px solid #111; padding-bottom: 8px; margin-top: 30px; font-size: 18px;">Shipping Address</h3>
            <p style="font-size: 15px; line-height: 1.6; color: #555;">
              ${updatedOrder.shippingAddress.address1}<br>
              ${updatedOrder.shippingAddress.address2 ? updatedOrder.shippingAddress.address2 + '<br>' : ''}
              ${updatedOrder.shippingAddress.city}, ${updatedOrder.shippingAddress.state} ${updatedOrder.shippingAddress.pincode}<br>
              ${updatedOrder.shippingAddress.landmark ? 'Landmark: ' + updatedOrder.shippingAddress.landmark : ''}
            </p>
            
            <p style="margin-top: 30px; font-size: 15px; color: #666; text-align: center;">
              Thank you for shopping with Flowo!<br>
              <span style="font-size: 13px;">If you have any questions, reply to this email.</span>
            </p>
          </div>
        </div>
      `
    };

    // 4. Dispatch the Email
    await transporter.sendMail(mailOptions);

    // 5. Send Success Response
    res.status(200).json({
      success: true,
      message: 'Status updated and notification email sent successfully',
      data: updatedOrder
    });

  } catch (error) {
    console.error("🔥 Error updating status and sending email:", error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating status',
      error: error.message
    });
  }
});

module.exports = router;