const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Sale = require('../Models/Sale');
const Product = require('../Models/Product');
const { requireAdmin } = require('../middleware/authMiddleware');
const {
  getActiveValidSales,
  doesSaleMatchProduct,
  enrichProductWithPricing,
} = require('../utils/pricingAndSales');

/**
 * Validate and normalize incoming sale payload.
 */
const normalizeSalePayload = async (body) => {
  const saleName =
    typeof body.saleName === 'string' ? body.saleName.trim() : '';
  if (saleName.length < 2) {
    return { error: 'Sale name must be at least 2 characters.' };
  }

  const discountType = body.discountType;
  if (!['percentage', 'fixed'].includes(discountType)) {
    return { error: 'Discount type must be percentage or fixed.' };
  }

  const discountValue = Number(body.discountValue);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    return { error: 'Discount value must be greater than 0.' };
  }
  if (discountType === 'percentage' && discountValue > 99) {
    return {
      error: 'Percentage discount must be between 1% and 99%.',
    };
  }

  const startDate = new Date(body.startDate);
  const endDate = new Date(body.endDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { error: 'Valid start date and end date are required.' };
  }
  if (endDate <= startDate) {
    return { error: 'End date must be after start date.' };
  }

  const status = body.status === 'Inactive' ? 'Inactive' : 'Active';

  const rawProducts = Array.isArray(body.selectedProducts)
    ? body.selectedProducts
    : [];
  const uniqueProductIds = [
    ...new Set(
      rawProducts
        .map((p) => (typeof p === 'object' && p?._id ? String(p._id) : String(p)))
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    ),
  ];

  const rawCategories = Array.isArray(body.selectedCategories)
    ? body.selectedCategories
    : [];
  const uniqueCategories = [
    ...new Set(
      rawCategories
        .map((c) => String(c).trim())
        .filter(Boolean)
    ),
  ];

  if (uniqueProductIds.length === 0 && uniqueCategories.length === 0) {
    return {
      error: 'Please select at least one product or category for this sale.',
    };
  }

  if (uniqueProductIds.length > 0) {
    const existingCount = await Product.countDocuments({
      _id: { $in: uniqueProductIds },
    });
    if (existingCount !== uniqueProductIds.length) {
      return {
        error: 'One or more selected products no longer exist.',
      };
    }
  }

  return {
    data: {
      saleName,
      discountType,
      discountValue,
      selectedProducts: uniqueProductIds,
      selectedCategories: uniqueCategories,
      startDate,
      endDate,
      status,
    },
  };
};

/**
 * Prevent overlapping active sales from targeting the same products or categories
 * during an intersecting time window.
 */
const findOverlappingActiveSale = async (
  candidate,
  excludeSaleId = null
) => {
  if (candidate.status !== 'Active') return null;

  const query = {
    status: 'Active',
    startDate: { $lte: candidate.endDate },
    endDate: { $gte: candidate.startDate },
  };
  if (excludeSaleId) {
    query._id = { $ne: excludeSaleId };
  }

  const activeWindowSales = await Sale.find(query).lean();
  if (activeWindowSales.length === 0) return null;

  const allProducts = await Product.find({}).lean();

  for (const existing of activeWindowSales) {
    // Check direct category overlap
    const existingCats = (existing.selectedCategories || []).map((c) =>
      c.trim().toLowerCase()
    );
    const candidateCats = (candidate.selectedCategories || []).map((c) =>
      c.trim().toLowerCase()
    );
    if (candidateCats.some((c) => existingCats.includes(c))) {
      return existing;
    }

    // Check product-level overlap (including category vs explicit product overlap)
    const affectedByExisting = allProducts.some(
      (prod) =>
        doesSaleMatchProduct(existing, prod) &&
        doesSaleMatchProduct(candidate, prod)
    );
    if (affectedByExisting) {
      return existing;
    }
  }

  return null;
};

const computeRuntimeState = (sale, now = new Date()) => {
  if (sale.status !== 'Active') return 'Inactive';
  const start = new Date(sale.startDate);
  const end = new Date(sale.endDate);
  if (now < start) return 'Scheduled';
  if (now > end) return 'Expired';
  return 'Live';
};

// 1. GET: Fetch currently active sales & discounted products (Public)
router.get('/active', async (req, res) => {
  try {
    const now = new Date();
    const [activeSales, products] = await Promise.all([
      getActiveValidSales(now),
      Product.find().sort({ createdAt: -1 }),
    ]);

    const discountedProducts = products
      .map((p) => enrichProductWithPricing(p, activeSales, now))
      .filter((p) => p.isOnSale === true && p.activeSale !== null);

    return res.status(200).json({
      success: true,
      data: {
        sales: activeSales,
        products: discountedProducts,
      },
    });
  } catch (error) {
    console.error('Fetch Active Sales Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching active sales.',
    });
  }
});

// 2. GET: Fetch all sales (Admin only)
router.get('/', requireAdmin, async (req, res) => {
  try {
    const now = new Date();
    const sales = await Sale.find()
      .populate('selectedProducts', 'name mainCategory sellingPrice price images')
      .sort({ createdAt: -1 });

    const data = sales.map((s) => {
      const obj = s.toObject();
      return {
        ...obj,
        selectedCategories: Array.isArray(obj.selectedCategories)
          ? obj.selectedCategories
          : [],
        runtimeState: computeRuntimeState(obj, now),
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Fetch All Sales Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching sales.',
    });
  }
});

// 3. GET: Fetch individual sale by ID (Admin only)
router.get('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Sale ID' });
    }

    const sale = await Sale.findById(req.params.id).populate(
      'selectedProducts',
      'name mainCategory sellingPrice price images'
    );
    if (!sale) {
      return res
        .status(404)
        .json({ success: false, message: 'Sale not found' });
    }

    const obj = sale.toObject();
    return res.status(200).json({
      success: true,
      data: {
        ...obj,
        selectedCategories: Array.isArray(obj.selectedCategories)
          ? obj.selectedCategories
          : [],
        runtimeState: computeRuntimeState(obj),
      },
    });
  } catch (error) {
    console.error('Fetch Single Sale Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error fetching sale.',
    });
  }
});

// 4. POST: Create a new sale (Admin only)
router.post('/', requireAdmin, async (req, res) => {
  try {
    const normalized = await normalizeSalePayload(req.body);
    if (normalized.error) {
      return res
        .status(400)
        .json({ success: false, message: normalized.error });
    }

    const overlap = await findOverlappingActiveSale(normalized.data);
    if (overlap) {
      return res.status(409).json({
        success: false,
        message: `Overlapping active sale detected: "${overlap.saleName}" already covers one or more of the selected products/categories during this date range.`,
      });
    }

    const created = await Sale.create(normalized.data);
    const populated = await Sale.findById(created._id).populate(
      'selectedProducts',
      'name mainCategory sellingPrice price images'
    );

    const obj = populated.toObject();
    return res.status(201).json({
      success: true,
      message: 'Sale created and saved successfully.',
      data: {
        ...obj,
        selectedCategories: Array.isArray(obj.selectedCategories)
          ? obj.selectedCategories
          : [],
        runtimeState: computeRuntimeState(obj),
      },
    });
  } catch (error) {
    console.error('Create Sale Error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Server error creating sale.',
    });
  }
});

// 5. PUT: Update an existing sale (Admin only)
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Sale ID' });
    }

    const existing = await Sale.findById(req.params.id);
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: 'Sale not found' });
    }

    const normalized = await normalizeSalePayload(req.body);
    if (normalized.error) {
      return res
        .status(400)
        .json({ success: false, message: normalized.error });
    }

    const overlap = await findOverlappingActiveSale(
      normalized.data,
      existing._id
    );
    if (overlap) {
      return res.status(409).json({
        success: false,
        message: `Overlapping active sale detected: "${overlap.saleName}" already covers one or more of the selected products/categories during this date range.`,
      });
    }

    Object.assign(existing, normalized.data);
    await existing.save();

    const populated = await Sale.findById(existing._id).populate(
      'selectedProducts',
      'name mainCategory sellingPrice price images'
    );
    const obj = populated.toObject();

    return res.status(200).json({
      success: true,
      message: 'Sale updated successfully.',
      data: {
        ...obj,
        selectedCategories: Array.isArray(obj.selectedCategories)
          ? obj.selectedCategories
          : [],
        runtimeState: computeRuntimeState(obj),
      },
    });
  } catch (error) {
    console.error('Update Sale Error:', error);
    return res.status(400).json({
      success: false,
      message: error.message || 'Server error updating sale.',
    });
  }
});

// 6. PATCH: Activate or Deactivate a sale (Admin only)
router.patch('/:id/status', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Sale ID' });
    }

    const sale = await Sale.findById(req.params.id);
    if (!sale) {
      return res
        .status(404)
        .json({ success: false, message: 'Sale not found' });
    }

    const nextStatus = req.body.status;
    if (!['Active', 'Inactive'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Status must be Active or Inactive.',
      });
    }

    if (nextStatus === 'Active') {
      const overlap = await findOverlappingActiveSale(
        { ...sale.toObject(), status: 'Active' },
        sale._id
      );
      if (overlap) {
        return res.status(409).json({
          success: false,
          message: `Cannot activate: overlaps with active sale "${overlap.saleName}" on the same products or categories.`,
        });
      }
    }

    sale.status = nextStatus;
    await sale.save();

    const populated = await Sale.findById(sale._id).populate(
      'selectedProducts',
      'name mainCategory sellingPrice price images'
    );
    const obj = populated.toObject();

    return res.status(200).json({
      success: true,
      message: `Sale ${nextStatus === 'Active' ? 'activated' : 'deactivated'} successfully.`,
      data: {
        ...obj,
        selectedCategories: Array.isArray(obj.selectedCategories)
          ? obj.selectedCategories
          : [],
        runtimeState: computeRuntimeState(obj),
      },
    });
  } catch (error) {
    console.error('Toggle Sale Status Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error updating sale status.',
    });
  }
});

// 7. DELETE: Delete a sale (Admin only)
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res
        .status(404)
        .json({ success: false, message: 'Invalid Sale ID' });
    }

    const deleted = await Sale.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res
        .status(404)
        .json({ success: false, message: 'Sale not found' });
    }

    return res.status(200).json({
      success: true,
      message: 'Sale deleted successfully.',
    });
  } catch (error) {
    console.error('Delete Sale Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error deleting sale.',
    });
  }
});

module.exports = router;
