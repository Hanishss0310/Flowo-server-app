const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Product = require('../Models/Product');

// Ensure the 'uploads' directory exists
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Set up Multer for image storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

// 1. POST: Create a new product
router.post('/', upload.array('images', 4), async (req, res) => {
  try {
    const subCategories = JSON.parse(req.body.subCategories || '[]');
    const currentPrice = Number(req.body.price);

    const productData = {
      name: req.body.name,
      price: currentPrice,
      // Logic: If on sale, set originalPrice 50% higher for the UI display
      originalPrice: req.body.originalPrice ? Number(req.body.originalPrice) : currentPrice * 1.5,
      description: req.body.description,
      mainCategory: req.body.mainCategory,
      subCategories: subCategories,
      sizes: JSON.parse(req.body.sizes || '[]'),
      details: JSON.parse(req.body.details || '[]'),
      images: req.files.map(file => `/uploads/${file.filename}`),
      // Automatically set boolean for easier filtering in React
      isOnSale: subCategories.some(cat => cat.trim().toLowerCase() === 'on sale')
    };

    const newProduct = await Product.create(productData);
    res.status(201).json({ success: true, data: newProduct });
  } catch (error) {
    console.error('Product Creation Error:', error);
    res.status(500).json({ success: false, message: 'Server error creating product' });
  }
});

// 2. GET: Fetch all products
router.get('/', async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: products });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error fetching products' });
  }
});

// 3. GET: Fetch a single product by ID (For DetailedProductPage)
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.status(200).json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Invalid Product ID' });
  }
});

// 4. DELETE: Remove a product
router.delete('/:id', async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.status(200).json({ success: true, message: 'Product deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error deleting product' });
  }
});

module.exports = router;