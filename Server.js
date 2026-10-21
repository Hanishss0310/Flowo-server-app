require('dotenv').config();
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
// CONFIGURATION
// ==========================================
const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/flowo_db';

// ==========================================
// 1. SECURITY MIDDLEWARE
// ==========================================

// Secure headers
app.use(helmet({
  crossOriginResourcePolicy: false,
}));

// ✅ CORS (clean + strict)
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://flowo-admin.web.app',
  'https://flowo-admin.firebaseapp.com',
  'https://flowo.in',
  'https://www.flowo.in'
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true); // allow Postman/curl/server-to-server
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
  optionsSuccessStatus: 200
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Body parser
app.use(express.json({ limit: '10kb' }));

// Fix query mutation (Express 5 safety)
app.use((req, res, next) => {
  Object.defineProperty(req, 'query', {
    value: req.query ? { ...req.query } : {},
    writable: true
  });
  next();
});

// Security
app.use(mongoSanitize());
app.use(hpp());

// Rate limiting
const limiter = rateLimit({
  max: 100,
  windowMs: 15 * 60 * 1000,
  message: 'Too many requests, try again later.',
});
app.use('/api', limiter);

// ==========================================
// 2. STATIC FILES
// ==========================================

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure folders exist
['./uploads/blogs', './uploads/screenshots'].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// ==========================================
// 3. DATABASE
// ==========================================
mongoose.connect(MONGO_URI)
  .then(conn => console.log(`MongoDB Connected: ${conn.connection.host}`))
  .catch(err => {
    console.error("MongoDB Error:", err);
    process.exit(1);
  });

// ==========================================
// 4. ROUTES
// ==========================================

app.use('/api/newsletter', require('./Routes/newsletterRoutes'));
app.use('/api/products', require('./Routes/productRoutes'));
app.use('/api/contact', require('./Routes/contactRoutes'));
app.use('/api/blogs', require('./Routes/blogRoutes'));

app.use('/api/faq', require('./Routes/faqRoutes'));
app.use('/api/inquiry', require('./Routes/inquiryRoutes'));

app.use('/api/coupons', require('./Routes/couponRoutes'));
app.use('/api/orders', require('./Routes/orderRoutes'));
app.use('/api/auth', require('./Routes/auth'));
app.use('/api/analytics', require('./Routes/analytics'));

// Health check
app.get('/api/status', (req, res) => {
  res.json({
    status: "success",
    message: "Flowo API running 🚀"
  });
});

// Root route
app.get('/', (req, res) => {
  res.send('Flowo API is live 🚀');
});

// ==========================================
// 5. START SERVER
// ==========================================
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});