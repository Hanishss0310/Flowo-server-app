const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  customer: {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true }
  },
  shippingAddress: {
    address1: { type: String, required: true },
    address2: { type: String },
    landmark: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true }
  },
  orderItems: [
    {
      product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
      name: { type: String, required: true },
      size: { type: String, required: true },
      quantity: { type: Number, required: true },
      price: { type: Number, required: true },
      image: { type: String }
    }
  ],
  payment: {
    method: { type: String, required: true }, // 'gpay' or 'phonepe'
    transactionId: { type: String, required: true },
    screenshotPath: { type: String, required: true },
    status: { type: String, default: 'Under Review' } 
  },
  financials: {
    subtotal: { type: Number, required: true },
    discountAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true } // This is the final amount paid
  },
  coupon: {
    applied: { type: Boolean, default: false },
    couponId: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon' },
    couponCode: { type: String }
  }
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);