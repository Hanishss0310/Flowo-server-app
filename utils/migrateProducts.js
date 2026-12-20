require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('../Models/Product');
const { recalculateProductRating } = require('./pricingAndSales');

const MONGO_URI =
  process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/flowo_db';

/**
 * Safe one-time / idempotent migration for existing products:
 * - Preserves actual sellingPrice / price, images, stock, categories, description
 * - Removes fabricated default originalPrice (e.g., old price * 1.5 default)
 * - Resets legacy static isOnSale flag (sales are now driven by Sale documents)
 * - Recomputes actualRating and reviewCount from approved reviews
 */
const migrateExistingProducts = async ({ forceClearAllOriginalPrices = false } = {}) => {
  const products = await Product.find({});
  let updatedCount = 0;

  for (const product of products) {
    const sellingPrice = Number(product.sellingPrice ?? product.price ?? 0);
    let nextOriginalPrice = product.originalPrice ?? null;

    if (forceClearAllOriginalPrices) {
      nextOriginalPrice = null;
    } else if (nextOriginalPrice !== null) {
      // Detect and clear the old backend default (currentPrice * 1.5) or invalid <= sellingPrice
      const isLegacyDefault =
        Math.abs(Number(nextOriginalPrice) - sellingPrice * 1.5) < 0.01;
      if (isLegacyDefault || Number(nextOriginalPrice) <= sellingPrice) {
        nextOriginalPrice = null;
      }
    }

    await Product.updateOne(
      { _id: product._id },
      {
        $set: {
          sellingPrice,
          price: sellingPrice,
          originalPrice: nextOriginalPrice,
          isOnSale: false,
        },
      }
    );

    await recalculateProductRating(product._id);
    updatedCount += 1;
  }

  return updatedCount;
};

if (require.main === module) {
  (async () => {
    try {
      await mongoose.connect(MONGO_URI);
      console.log('Connected to MongoDB for product migration...');
      const count = await migrateExistingProducts({
        forceClearAllOriginalPrices: true,
      });
      console.log(`Migration completed safely for ${count} product(s).`);
      await mongoose.disconnect();
      process.exit(0);
    } catch (error) {
      console.error('Migration failed:', error);
      process.exit(1);
    }
  })();
}

module.exports = { migrateExistingProducts };
