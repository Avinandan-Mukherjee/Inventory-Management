const mongoose = require('mongoose');

const stockHistorySchema = new mongoose.Schema(
  {
    product_id: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'Product', 
      required: true, 
      index: true 
    },

    user_id: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'User', 
      required: true 
    },

    type: { 
      type: String, 
      enum: ['stock_in', 'stock_out'], 
      required: true 
    },

    quantity: { 
      type: Number, 
      required: true, 
      min: [1, 'Quantity must be at least 1'] 
    },

    previousStock: { 
      type: Number, 
      required: true, 
      min: 0 
    },

    newStock: { 
      type: Number, 
      required: true, 
      min: 0 
    },

    note: { 
      type: String, 
      trim: true, 
      default: '' 
    },
    
  },
  { timestamps: true }
);

stockHistorySchema.index({ createdAt: -1 });

module.exports = mongoose.model('StockHistory', stockHistorySchema);
