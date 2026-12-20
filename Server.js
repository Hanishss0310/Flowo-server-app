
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
const MONGO_URI =
  process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/flowo_db';

// ==========================================
// 1. SECURITY MIDDLEWARE
// ==========================================

// Secure HTTP headers
app.use(
  helmet({
    crossOriginResourcePolicy: false,
  })
);

// ==========================================
// CORS CONFIGURATION
// ==========================================

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'https://flowo-admin.web.app',
  'https://flowo-admin.firebaseapp.com',
  'https://flowo.in',
  'https://www.flowo.in',
];

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests without an Origin header (e.g. curl or server-to-server).
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },

  credentials: true,

  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-api-key',
  ],

  optionsSuccessStatus: 200,
};

// Handles normal requests and CORS preflight OPTIONS requests.
// Do not add app.options('*', ...) with Express 5.
app.use(cors(corsOptions));

// ==========================================
// BODY PARSING
// ==========================================

app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: true, limit: '50kb' }));

// ==========================================
// QUERY COMPATIBILITY
// ==========================================

app.use((req, res, next) => {
  Object.defineProperty(req, 'query', {
    value: { ...req.query },
    writable: true,
    configurable: true,
  });

  next();
});

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

// Sanitize MongoDB query operators.
// This configuration is compatible with versions of
// express-mongo-sanitize that support req.body sanitization.
app.use(mongoSanitize());

app.use(hpp());

// ==========================================
// RATE LIMITING
// ==========================================

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many requests. Please try again later.',
  },
});

app.use('/api', limiter);

// ==========================================
// 2. STATIC FILES & UPLOAD DIRECTORIES
// ==========================================

const uploadsPath = path.join(__dirname, 'uploads');

const uploadDirectories = [
  uploadsPath,
  path.join(uploadsPath, 'blogs'),
  path.join(uploadsPath, 'screenshots'),
];

uploadDirectories.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

app.use('/uploads', express.static(uploadsPath));

// ==========================================
// 3. DATABASE CONNECTION
// ==========================================

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log(
      `MongoDB Connected: ${mongoose.connection.host}`
    );
  })
  .catch((err) => {
    console.error('MongoDB Connection Error:', err.message);
    process.exit(1);
  });

// ==========================================
// 4. API ROUTES
// ==========================================

app.use('/api/newsletter', require('./Routes/newsletterRoutes'));
app.use('/api/products', require('./Routes/productRoutes'));
app.use('/api/reviews', require('./Routes/reviewRoutes'));
app.use('/api/sales', require('./Routes/saleRoutes'));
app.use('/api/contact', require('./Routes/contactRoutes'));
app.use('/api/blogs', require('./Routes/blogRoutes'));

app.use('/api/faq', require('./Routes/faqRoutes'));
app.use('/api/inquiry', require('./Routes/inquiryRoutes'));

app.use('/api/coupons', require('./Routes/couponRoutes'));
app.use('/api/orders', require('./Routes/orderRoutes'));
app.use('/api/auth', require('./Routes/auth'));
app.use('/api/analytics', require('./Routes/analytics'));

// ==========================================
// 5. HEALTH CHECK
// ==========================================

app.get('/api/status', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Flowo API running 🚀',
  });
});

// ==========================================
// 6. ROOT ROUTE
// ==========================================

app.get('/', (req, res) => {
  res.status(200).send('Flowo API is live 🚀');
});

// ==========================================
// 7. 404 HANDLER
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// ==========================================
// 8. GLOBAL ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
  console.error('Server Error:', err.message);

  if (res.headersSent) {
    return next(err);
  }

  // Handle errors raised by the CORS callback.
  if (err.message.startsWith('CORS blocked for origin:')) {
    return res.status(403).json({
      status: 'error',
      message: 'Origin not allowed by CORS policy.',
    });
  }

  res.status(err.status || 500).json({
    status: 'error',
    message:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error.'
        : err.message,
  });
});

// ==========================================
// 9. START SERVER
// ==========================================

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Flowo server running on port ${PORT}`);
});
