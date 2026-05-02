const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const hpp = require('hpp'); 
const path = require('path');
const fs = require('fs');

const app = express();

// ==========================================
// CONFIGURATION (Hardcoded for local dev)
// ==========================================
const PORT = 4000;
const MONGO_URI = 'mongodb://127.0.0.1:27017/flowo_db';

// ==========================================
// 1. SECURITY MIDDLEWARE
// ==========================================

// Set secure HTTP headers
app.use(helmet({
  crossOriginResourcePolicy: false, 
}));

// STRICT CORS: Allow specific multiple origins
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:3001'], 
  credentials: true 
}));

// Body parser (Only need this once!)
app.use(express.json({ limit: '10kb' })); 

// 🚨 EXPRESS 5 FIX: Unlock req.query so the sanitizer can clean it
app.use((req, res, next) => {
  Object.defineProperty(req, 'query', {
    value: req.query ? { ...req.query } : {},
    writable: true,
    configurable: true,
    enumerable: true
  });
  next();
});

// Data sanitization against NoSQL query injection
app.use(mongoSanitize());

// Prevent HTTP Parameter Pollution attacks
app.use(hpp()); 

// Rate limiting to prevent Brute Force & DDoS
const limiter = rateLimit({
  max: 100, // Limit each IP to 100 requests per window
  windowMs: 15 * 60 * 1000, // 15 minutes
  message: 'Too many requests from this IP, please try again in 15 minutes.',
  standardHeaders: true, 
  legacyHeaders: false, 
});
app.use('/api', limiter);


// ==========================================
// 2. STATIC FILES & DATABASE
// ==========================================

// Serve the uploads folder publicly so React can load the images
// Note: We changed 'uploads' to 'public/uploads' in the orders route previously, 
// but serving just '/uploads' pointing to your root uploads folder is standard.
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Helper to ensure upload directories exist (Prevents Multer errors)
const blogUploadDir = './uploads/blogs';
if (!fs.existsSync(blogUploadDir)){
    fs.mkdirSync(blogUploadDir, { recursive: true });
}

// Helper for Screenshot directory
const screenshotUploadDir = './uploads/screenshots';
if (!fs.existsSync(screenshotUploadDir)){
    fs.mkdirSync(screenshotUploadDir, { recursive: true });
}

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(MONGO_URI);
    console.log(`MongoDB Connected Securely: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1); 
  }
};
connectDB();


// ==========================================
// 3. ROUTES
// ==========================================

// Newsletter Routes
const newsletterRoutes = require('./Routes/newsletterRoutes');
app.use('/api/newsletter', newsletterRoutes);

// Product Routes
const productRoutes = require('./Routes/productRoutes');
app.use('/api/products', productRoutes);

// Contact Routes
const contactRoutes = require('./Routes/contactRoutes');
app.use('/api/contact', contactRoutes);

// Blog Routes
const blogRoutes = require('./Routes/blogRoutes');
app.use('/api/blogs', blogRoutes); 

// FAQ & Inquiry Routes
const faqRoutes = require('./Routes/faqRoutes');
app.use('/api/faq-inquiry', faqRoutes);

const inquiryRoutes = require('./Routes/inquiryRoutes');
app.use('/api/faq-inquiry', inquiryRoutes); // Note: You have two files pointing to the same route here.

// Coupon Routes
const couponRoutes = require('./Routes/couponRoutes');
app.use('/api/coupons', couponRoutes);

// 🚀 THE MISSING ROUTE: Order Routes!
const orderRoutes = require('./Routes/orderRoutes'); // Assuming your file is named orders.js inside Routes folder
app.use('/api/orders', orderRoutes);

const authRoutes = require('./Routes/auth');
app.use('/api/auth', authRoutes);

// Analytics Routes
const analyticsRoutes = require('./Routes/analytics');
app.use('/api/analytics', analyticsRoutes);


// Basic Test Route
app.get('/api/status', (req, res) => {
  res.json({ 
    status: "success",
    message: "Server is highly secure, running on port 4000, and connected to local MongoDB! 🚀" 
  });
});


// ==========================================
// 4. SERVER INITIALIZATION
// ==========================================
app.listen(PORT, () => {
  console.log(`Server is running in development mode on http://localhost:${PORT}`);
});