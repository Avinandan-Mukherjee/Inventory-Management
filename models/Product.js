const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: { 
      type: String, 
      required: [true, 'Product name is required'], 
      trim: true 
    },

    sku: { 
      type: String, 
      required: [true, 'SKU is required'], 
      unique: true, 
      trim: true, 
      uppercase: true 
    },

    description: { 
      type: String, 
      trim: true, 
      default: '' 
    },

    category_id: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'Category', 
      required: [true, 'category_id is required'], 
      index: true 
    },

    price: {
      type: Number,
      required: [true, 'Price is required'],
      validate: { validator: (v) => v > 0, message: 'Price must be greater than zero' },
    },
    
    stock: { type: Number, default: 0, min: [0, 'Stock cannot be negative'] },
    minimumStock: { type: Number, default: 0, min: [0, 'minimumStock cannot be negative'] },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
);

productSchema.index({ name: 1 });
productSchema.index({ price: 1 });
productSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Product', productSchema);
