const mongoose = require('mongoose');
const Product = require('../Models/Product');
const Review = require('../Models/Review');
const Sale = require('../Models/Sale');

/**
 * Round currency cleanly to 2 decimal places.
 */
const roundCurrency = (value) => Math.round(Number(value) * 100) / 100;

/**
 * Fetch all currently active and date-valid sales.
 */
const getActiveValidSales = async (now = new Date(), session = null) => {
  const query = Sale.find({
    status: 'Active',
    startDate: { $lte: now },
    endDate: { $gte: now },
  }).sort({ updatedAt: -1, createdAt: -1 });

  if (session) {
    query.session(session);
  }

  return query.lean();
};

/**
 * Check whether a sale targets a given product via selectedProducts or selectedCategories.
 */
const doesSaleMatchProduct = (sale, product) => {
  if (!sale || !product) return false;

  const productIdStr = String(product._id);
  const selectedProducts = Array.isArray(sale.selectedProducts)
    ? sale.selectedProducts.map((id) => String(id))
    : [];

  if (selectedProducts.includes(productIdStr)) {
    return true;
  }

  const selectedCategories = Array.isArray(sale.selectedCategories)
    ? sale.selectedCategories
        .map((c) => String(c).trim().toLowerCase())
        .filter(Boolean)
    : [];

  if (selectedCategories.length === 0) {
    return false;
  }

  const mainCat = product.mainCategory
    ? String(product.mainCategory).trim().toLowerCase()
    : '';
  if (mainCat && selectedCategories.includes(mainCat)) {
    return true;
  }

  const subCats = Array.isArray(product.subCategories)
    ? product.subCategories.map((c) => String(c).trim().toLowerCase())
    : [];

  return subCats.some((sc) => selectedCategories.includes(sc));
};

/**
 * Calculate discount amount in INR for a given sellingPrice and sale rule.
 */
const calculateSaleDiscountAmount = (sellingPrice, sale) => {
  const base = Number(sellingPrice) || 0;
  const val = Number(sale?.discountValue) || 0;
  if (base <= 0 || val <= 0) return 0;

  if (sale.discountType === 'percentage') {
    const pct = Math.min(99, Math.max(0, val));
    return roundCurrency((base * pct) / 100);
  }

  if (sale.discountType === 'fixed') {
    return roundCurrency(Math.min(base, val));
  }

  return 0;
};

/**
 * Select a single best active sale for a product so overlapping sales never stack.
 */
const selectBestActiveSale = (product, activeSales, now = new Date()) => {
  if (!Array.isArray(activeSales) || activeSales.length === 0) return null;

  const sellingPrice = Number(product.sellingPrice ?? product.price ?? 0);
  let bestSale = null;
  let maxDiscount = 0;

  for (const sale of activeSales) {
    if (sale.status !== 'Active') continue;
    const start = new Date(sale.startDate);
    const end = new Date(sale.endDate);
    if (now < start || now > end) continue;
    if (!doesSaleMatchProduct(sale, product)) continue;

    const discount = calculateSaleDiscountAmount(sellingPrice, sale);
    if (discount > maxDiscount) {
      maxDiscount = discount;
      bestSale = sale;
    }
  }

  return bestSale;
};

/**
 * Enrich a product document/object with dynamic sale pricing and sanitized originalPrice.
 */
const enrichProductWithPricing = (productDoc, activeSales = [], now = new Date()) => {
  const obj =
    productDoc && typeof productDoc.toObject === 'function'
      ? productDoc.toObject()
      : { ...productDoc };

  const sellingPrice = roundCurrency(obj.sellingPrice ?? obj.price ?? 0);
  const rawOriginal =
    obj.originalPrice !== null &&
    obj.originalPrice !== undefined &&
    obj.originalPrice !== ''
      ? Number(obj.originalPrice)
      : null;
  const originalPrice =
    rawOriginal !== null && !Number.isNaN(rawOriginal) && rawOriginal > sellingPrice
      ? roundCurrency(rawOriginal)
      : null;

  const bestSale = selectBestActiveSale(
    { ...obj, sellingPrice },
    activeSales,
    now
  );

  if (bestSale) {
    const discountAmount = calculateSaleDiscountAmount(sellingPrice, bestSale);
    const finalPrice = Math.max(0, roundCurrency(sellingPrice - discountAmount));
    const saleDiscountPercent =
      sellingPrice > 0
        ? Math.round(((sellingPrice - finalPrice) / sellingPrice) * 100)
        : 0;

    return {
      ...obj,
      sellingPrice,
      originalPrice,
      regularPrice: sellingPrice,
      price: finalPrice,
      finalPrice,
      isOnSale: true,
      discountPercent: saleDiscountPercent,
      activeSale: {
        _id: bestSale._id,
        saleName: bestSale.saleName,
        discountType: bestSale.discountType,
        discountValue: bestSale.discountValue,
        startDate: bestSale.startDate,
        endDate: bestSale.endDate,
      },
      actualRating: Number(obj.actualRating || 0),
      reviewCount: Number(obj.reviewCount || 0),
    };
  }

  const regularDiscountPercent = originalPrice
    ? Math.round(((originalPrice - sellingPrice) / originalPrice) * 100)
    : null;

  return {
    ...obj,
    sellingPrice,
    originalPrice,
    regularPrice: sellingPrice,
    price: sellingPrice,
    finalPrice: sellingPrice,
    isOnSale: false,
    discountPercent: regularDiscountPercent,
    activeSale: null,
    actualRating: Number(obj.actualRating || 0),
    reviewCount: Number(obj.reviewCount || 0),
  };
};

/**
 * Recalculate a product's actualRating and reviewCount solely from Approved reviews.
 */
const recalculateProductRating = async (productId, session = null) => {
  const objectId =
    typeof productId === 'string'
      ? new mongoose.Types.ObjectId(productId)
      : productId;

  const pipeline = [
    { $match: { productId: objectId, approvalStatus: 'Approved' } },
    {
      $group: {
        _id: '$productId',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ];

  const agg = Review.aggregate(pipeline);
  if (session) {
    agg.session(session);
  }
  const results = await agg;

  const reviewCount = results.length > 0 ? results[0].count : 0;
  const actualRating =
    results.length > 0 ? Math.round(results[0].avgRating * 10) / 10 : 0;

  await Product.findByIdAndUpdate(
    objectId,
    { $set: { actualRating, reviewCount } },
    session ? { session } : {}
  );

  return { actualRating, reviewCount };
};

module.exports = {
  roundCurrency,
  getActiveValidSales,
  doesSaleMatchProduct,
  calculateSaleDiscountAmount,
  selectBestActiveSale,
  enrichProductWithPricing,
  recalculateProductRating,
};
