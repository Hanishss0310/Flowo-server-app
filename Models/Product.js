const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: [true, 'Product name is required'],
    trim: true 
  },
  // We add originalPrice so you can show "₹3,999" crossed out next to "₹1,999"
  price: { 
    type: Number, 
    required: [true, 'Current price is required'],
    min: [0, 'Price cannot be negative']
  },
  originalPrice: { 
    type: Number, 
    min: [0, 'Original price cannot be negative']
  },
  description: { 
    type: String,
    required: [true, 'Product description is required']
  },
  mainCategory: { 
    type: String, 
    required: true,
    enum: ['Women', 'Men', 'Children', 'Unisex'] // Restricts to your specific categories
  },
  subCategories: [{ 
    type: String 
  }],
  sizes: [{ 
    type: String 
  }],
  details: [{ 
    type: String 
  }],
  images: [{ 
    type: String,
    required: [true, 'At least one image is required']
  }],
  stock: { 
    type: Number, 
    default: 25,
    min: 0
  },
  // Performance helper: Quickly filter for sale items without parsing arrays
  isOnSale: {
    type: Boolean,
    default: false
  },
  // Featured products for your homepage hero sections
  isFeatured: {
    type: Boolean,
    default: false
  }
}, { 
  timestamps: true // Automatically creates createdAt and updatedAt fields
});

// Indexing for faster searching
productSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model('Product', productSchema);