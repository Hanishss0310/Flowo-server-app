const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    // Kept synchronized with sellingPrice for backward compatibility
    price: {
      type: Number,
      required: [true, 'Current price is required'],
      min: [0, 'Price cannot be negative'],
    },
    originalPrice: {
      type: Number,
      default: null,
      validate: {
        validator: function (val) {
          if (val === null || val === undefined) return true;
          const sp =
            this.sellingPrice !== undefined ? this.sellingPrice : this.price;
          return typeof val === 'number' && val > 0 && val > sp;
        },
        message: 'Original price must be greater than selling price',
      },
    },
    actualRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
    },
    mainCategory: {
      type: String,
      required: true,
      enum: ['Women', 'Men', 'Children', 'Unisex'],
    },
    subCategories: [
      {
        type: String,
      },
    ],
    sizes: [
      {
        type: String,
      },
    ],
    details: [
      {
        type: String,
      },
    ],
    images: [
      {
        type: String,
        required: [true, 'At least one image is required'],
      },
    ],
    stock: {
      type: Number,
      default: 25,
      min: 0,
    },
    // Runtime sale state is computed dynamically from active Sales
    isOnSale: {
      type: Boolean,
      default: false,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Keep sellingPrice and price synchronized before validation/save
productSchema.pre('validate', function (next) {
  if (this.sellingPrice === undefined && this.price !== undefined) {
    this.sellingPrice = this.price;
  }
  if (this.price === undefined && this.sellingPrice !== undefined) {
    this.price = this.sellingPrice;
  }
  if (this.sellingPrice !== undefined) {
    this.price = this.sellingPrice;
  }
  if (this.originalPrice === '' || this.originalPrice === undefined) {
    this.originalPrice = null;
  }
  next();
});

productSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model('Product', productSchema);
