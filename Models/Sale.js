const mongoose = require('mongoose');

const saleSchema = new mongoose.Schema(
  {
    saleName: {
      type: String,
      required: [true, 'Sale name is required'],
      trim: true,
      minlength: [2, 'Sale name must be at least 2 characters'],
      maxlength: [120, 'Sale name cannot exceed 120 characters'],
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      required: [true, 'Discount type is required'],
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required'],
      validate: {
        validator: function (val) {
          if (typeof val !== 'number' || Number.isNaN(val) || val <= 0) {
            return false;
          }
          if (this.discountType === 'percentage') {
            return val > 0 && val <= 99;
          }
          return val > 0;
        },
        message:
          'Discount value must be positive (and between 1 and 99 for percentage discounts)',
      },
    },
    selectedProducts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
      },
    ],
    selectedCategories: [
      {
        type: String,
        trim: true,
      },
    ],
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required'],
      validate: {
        validator: function (val) {
          if (!this.startDate || !val) return true;
          return new Date(val) > new Date(this.startDate);
        },
        message: 'End date must be after start date',
      },
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

saleSchema.index({ status: 1, startDate: 1, endDate: 1 });

module.exports = mongoose.model('Sale', saleSchema);
