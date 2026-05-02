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

const API_KEY = 'FLOWO_SECRET_123';

// ==========================================
// 1. SECURITY MIDDLEWARE
// ==========================================

app.use(helmet({
  crossOriginResourcePolicy: false,
}));

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://flowo-admin.web.app',
  'https://flowo.in'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('CORS not allowed'));
  },
  credentials: true
}));

app.use(express.json({ limit: '10kb' }));

app.use((req, res, next) => {
  Object.defineProperty(req, 'query', {
    value: req.query ? { ...req.query } : {},
    writable: true
  });
  next();
});

app.use(mongoSanitize());
app.use(hpp());

const limiter = rateLimit({
  max: 100,
  windowMs: 15 * 60 * 1000,
  message: 'Too many requests, try again later.',
});
app.use('/api', limiter);

// ==========================================
// 🔑 FIXED API KEY MIDDLEWARE
// ==========================================
app.use('/api', (req, res, next) => {
  const apiKey = req.headers['x-api-key'];

  // ✅ VERY IMPORTANT: Allow auth routes (login/register)
  if (req.path.startsWith('/auth')) {
    return next();
  }

  // Allow GET requests
  if (req.method === 'GET') return next();

  if (apiKey !== API_KEY) {
    return res.status(401).json({ message: 'Unauthorized' });
  }

  next();
});

// ==========================================
// 2. STATIC FILES
// ==========================================

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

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
    console.error(err);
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

app.get('/api/status', (req, res) => {
  res.json({
    status: "success",
    message: "Flowo API running 🚀"
  });
});

app.get('/', (req, res) => {
  res.send('Flowo API is live 🚀');
});

// ==========================================
// 5. START SERVER
// ==========================================
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});