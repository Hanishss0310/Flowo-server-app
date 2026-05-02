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
const PORT = 4000;
const MONGO_URI = 'mongodb://127.0.0.1:27017/flowo_db';

// ⚠️ CHANGE THIS (keep secret)
const API_KEY = 'FLOWO_SECRET_123';

// ==========================================
// 1. SECURITY MIDDLEWARE
// ==========================================

// Secure headers
app.use(helmet({
  crossOriginResourcePolicy: false,
}));

// ✅ CORS (PRODUCTION READY)
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://flowo-admin.web.app',
  'https://flowo.in'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    } else {
      return callback(new Error('CORS not allowed'));
    }
  },
  credentials: true
}));

// Body parser
app.use(express.json({ limit: '10kb' }));

// Fix for Express 5 query mutation
app.use((req, res, next) => {
  Object.defineProperty(req, 'query', {
    value: req.query ? { ...req.query } : {},
    writable: true,
    configurable: true,
    enumerable: true
  });
  next();
});

// Sanitize NoSQL injection
app.use(mongoSanitize());

// Prevent parameter pollution
app.use(hpp());

// Rate limiting
const limiter = rateLimit({
  max: 100,
  windowMs: 15 * 60 * 1000,
  message: 'Too many requests, try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', limiter);

// ==========================================
// 🔑 OPTIONAL API KEY PROTECTION
// ==========================================
app.use('/api', (req, res, next) => {
  const apiKey = req.headers['x-api-key'];

  // allow GET requests without API key (optional)
  if (req.method === 'GET') return next();

  if (apiKey !== API_KEY) {
    return res.status(401).json({ message: 'Unauthorized - Invalid API Key' });
  }

  next();
});

// ==========================================
// 2. STATIC FILES & DIRECTORIES
// ==========================================

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure upload folders exist
['./uploads/blogs', './uploads/screenshots'].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// ==========================================
// 3. DATABASE CONNECTION
// ==========================================
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`DB Error: ${error.message}`);
    process.exit(1);
  }
};
connectDB();

// ==========================================
// 4. ROUTES
// ==========================================

app.use('/api/newsletter', require('./Routes/newsletterRoutes'));
app.use('/api/products', require('./Routes/productRoutes'));
app.use('/api/contact', require('./Routes/contactRoutes'));
app.use('/api/blogs', require('./Routes/blogRoutes'));

// ✅ FIXED (no duplicate conflict)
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
    message: "Flowo API running securely 🚀"
  });
});

// Root route (no more "Cannot GET /")
app.get('/', (req, res) => {
  res.send('Flowo API is live 🚀');
});

// ==========================================
// 5. SERVER START
// ==========================================
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});