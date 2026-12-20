const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const Product = require('../Models/Product');
const Review = require('../Models/Review');
const { requireAdmin } = require('../middleware/authMiddleware');
const {
  getActiveValidSales,
  enrichProductWithPricing,
  roundCurrency,
} = require('../utils/pricingAndSales');
const { runWithOptionalTransaction } = require('../utils/transactions');

// Ensure the 'uploads' directory exists
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    cb(
      null,
      Date.now() +
        '-' +
        Math.round(Math.random() * 1e9) +
        path.extname(file.originalname)
    );
  },
});

const upload = multer({ storage });

const parseJsonArray = (raw, fallback = []) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

const parseAndValidatePrices = (body) => {
  const rawSelling =
    body.sellingPrice !== undefined && body.sellingPrice !== ''
      ? body.sellingPrice
      : body.price;

  const sellingPrice = Number(rawSelling);
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
    return {
      error: 'Selling price is required and must be greater than 0.',
    };
  }

  let originalPrice = null;
  const rawOriginal = body.originalPrice;
  if (
    rawOriginal !== undefined &&
    rawOriginal !== null &&
    String(rawOriginal).trim() !== ''
  ) {
    const parsedOriginal = Number(rawOriginal);
    if (!Number.isFinite(parsedOriginal) || parsedOriginal <= 0) {
      return {
        error: 'Original price must be a valid positive number.',
      };
    }
    if (parsedOriginal <= sellingPrice) {
      return {
        error: 'Original price must be greater than the selling price.',
      };
    }
    originalPrice = roundCurrency(parsedOriginal);
  }

  return {
    sellingPrice: roundCurrency(sellingPrice),
    originalPrice,
  };
};

// 1. POST: Create a new product (Admin only)
router.post('/', requireAdmin, upload.array('images', 4), async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body.description === 'string'
        ? req.body.description.trim()
        : '';

    if (!name) {
      return res
        .status(400)
        .json({ success: false, message: 'Product name is required.' });
    }
    if (!description) {
      return res
        .status(400)
        .json({ success: false, message: 'Product description is required.' });
    }

    const priceValidation = parseAndValidatePrices(req.body);
    if (priceValidation.error) {
      return res
        .status(400)
        .json({ success: false, message: priceValidation.error });
    }

    const uploadedImages = (req.files || []).map(
      (file) => `/uploads/${file.filename}`
    );
    if (uploadedImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one product image is required.',
      });
    }

    const subCategories = parseJsonArray(req.body.subCategories, []).filter(
      (tag) => String(tag).trim().toLowerCase() !== 'on sale'
    );
    const sizes = parseJsonArray(req.body.sizes, []);
    const details = parseJsonArray(req.body.details, []).filter(
      (d) => String(d).trim() !== ''
    );

    const parsedStock =
      req.body.stock !== undefined && req.body.stock !== ''
        ? Number(req.body.stock)
        : 25;
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      return res.status(400).json({
        success: false,
        message: 'Stock must be 0 or greater.',
      });
    }

    const productData = {
      name,
      sellingPrice: priceValidation.sellingPrice,
      price: priceValidation.sellingPrice,
      originalPrice: priceValidation.originalPrice,
      actualRating: 0,
      reviewCount: 0,
      description,
      mainCategory: req.body.mainCategory || 'Women',
      subCategories,
      sizes,
      details,
      images: uploadedImages,
      stock: parsedStock,
      isOnSale: false,
    };

    const newProduct = await Product.create(productData);
    const activeSales = await getActiveValidSales();
    const enriched = enrichProductWithPricing(newProduct, activeSales);

    return res.status(201).json({ success: true, data: enriched });
  } catch (error) {
    console.error('Product Creation Error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Server error creating product',
    });
  }
});

// 2. PUT: Update a product and its pricing (Admin only)
router.put('/:id', requireAdmin, upload.array('images', 4), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Product ID' });
    }

    const existingProduct = await Product.findById(req.params.id);
    if (!existingProduct) {
      return res
        .status(404)
        .json({ success: false, message: 'Product not found' });
    }

    const name =
      req.body.name !== undefined
        ? String(req.body.name).trim()
        : existingProduct.name;
    const description =
      req.body.description !== undefined
        ? String(req.body.description).trim()
        : existingProduct.description;

    if (!name || !description) {
      return res.status(400).json({
        success: false,
        message: 'Product name and description are required.',
      });
    }

    const priceValidation = parseAndValidatePrices({
      sellingPrice:
        req.body.sellingPrice !== undefined
          ? req.body.sellingPrice
          : req.body.price !== undefined
          ? req.body.price
          : existingProduct.sellingPrice ?? existingProduct.price,
      originalPrice:
        req.body.originalPrice !== undefined
          ? req.body.originalPrice
          : existingProduct.originalPrice,
    });

    if (priceValidation.error) {
      return res
        .status(400)
        .json({ success: false, message: priceValidation.error });
    }

    const retainedImages =
      req.body.existingImages !== undefined
        ? parseJsonArray(req.body.existingImages, [])
        : existingProduct.images;
    const newUploadedImages = (req.files || []).map(
      (file) => `/uploads/${file.filename}`
    );
    const mergedImages = [...retainedImages, ...newUploadedImages].slice(0, 4);

    if (mergedImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one product image is required.',
      });
    }

    const subCategories =
      req.body.subCategories !== undefined
        ? parseJsonArray(req.body.subCategories, []).filter(
            (tag) => String(tag).trim().toLowerCase() !== 'on sale'
          )
        : existingProduct.subCategories;
    const sizes =
      req.body.sizes !== undefined
        ? parseJsonArray(req.body.sizes, [])
        : existingProduct.sizes;
    const details =
      req.body.details !== undefined
        ? parseJsonArray(req.body.details, []).filter(
            (d) => String(d).trim() !== ''
          )
        : existingProduct.details;

    let stock = existingProduct.stock;
    if (req.body.stock !== undefined && req.body.stock !== '') {
      const parsedStock = Number(req.body.stock);
      if (!Number.isFinite(parsedStock) || parsedStock < 0) {
        return res.status(400).json({
          success: false,
          message: 'Stock must be 0 or greater.',
        });
      }
      stock = parsedStock;
    }

    existingProduct.name = name;
    existingProduct.description = description;
    existingProduct.sellingPrice = priceValidation.sellingPrice;
    existingProduct.price = priceValidation.sellingPrice;
    existingProduct.originalPrice = priceValidation.originalPrice;
    existingProduct.mainCategory =
      req.body.mainCategory || existingProduct.mainCategory;
    existingProduct.subCategories = subCategories;
    existingProduct.sizes = sizes;
    existingProduct.details = details;
    existingProduct.images = mergedImages;
    existingProduct.stock = stock;

    const updatedProduct = await existingProduct.save();
    const activeSales = await getActiveValidSales();
    const enriched = enrichProductWithPricing(updatedProduct, activeSales);

    return res.status(200).json({ success: true, data: enriched });
  } catch (error) {
    console.error('Product Update Error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Server error updating product',
    });
  }
});

// 3. GET: Fetch all products (Public - dynamically applies active sales)
router.get('/', async (req, res) => {
  try {
    const now = new Date();
    const [products, activeSales] = await Promise.all([
      Product.find().sort({ createdAt: -1 }),
      getActiveValidSales(now),
    ]);

    const enrichedProducts = products.map((product) =>
      enrichProductWithPricing(product, activeSales, now)
    );

    return res.status(200).json({ success: true, data: enrichedProducts });
  } catch (error) {
    console.error('Error fetching products:', error);
    return res
      .status(500)
      .json({ success: false, message: 'Server error fetching products' });
  }
});

// 4. GET: Fetch a single product by ID (Public - dynamically applies active sales)
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Product ID' });
    }

    const now = new Date();
    const [product, activeSales] = await Promise.all([
      Product.findById(req.params.id),
      getActiveValidSales(now),
    ]);

    if (!product) {
      return res
        .status(404)
        .json({ success: false, message: 'Product not found' });
    }

    const enriched = enrichProductWithPricing(product, activeSales, now);
    return res.status(200).json({ success: true, data: enriched });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: 'Error fetching product' });
  }
});

// 5. DELETE: Remove a product (Admin only)
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Product ID' });
    }

    const deletedProduct = await runWithOptionalTransaction(async (session) => {
      const product = await Product.findByIdAndDelete(
        req.params.id,
        session ? { session } : {}
      );
      if (!product) return null;
      await Review.deleteMany(
        { productId: product._id },
        session ? { session } : {}
      );
      return product;
    });

    if (!deletedProduct) {
      return res
        .status(404)
        .json({ success: false, message: 'Product not found' });
    }
    return res.status(200).json({ success: true, message: 'Product deleted' });
  } catch (error) {
    console.error('Delete Product Error:', error);
    return res
      .status(500)
      .json({ success: false, message: 'Server error deleting product' });
  }
});

module.exports = router;
