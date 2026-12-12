const mongoose = require('mongoose');
const Product = require('../models/Product');
const StockHistory = require('../models/StockHistory');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { assertValidId, toNumber, getPagination, paginationMeta, parseDate } = require('../utils/helpers');


const runStockOperation = async ({ productId, userId, type, quantity, note }, session) => {
  const opts = session ? { session } : {};

  const existing = await Product.findById(productId, null, opts);
  if (!existing) throw new AppError('Product not found', 404);
  if (existing.status !== 'active') throw new AppError('Cannot change stock of an inactive product', 400);

  const delta = type === 'stock_in' ? quantity : -quantity;
  const filter = { _id: productId, status: 'active' };
  if (type === 'stock_out') filter.stock = { $gte: quantity }; // atomic guard against negative stock

  const updated = await Product.findOneAndUpdate(filter, { $inc: { stock: delta } }, { new: true, ...opts });
  if (!updated) {
    throw new AppError(`Insufficient stock. Available: ${existing.stock}, requested: ${quantity}`, 400);
  }

  try {
    const [history] = await StockHistory.create(
      [{
        product_id: productId,
        user_id: userId,
        type,
        quantity,
        previousStock: updated.stock - delta,
        newStock: updated.stock,
        note,
      }],
      opts
    );
    return { product: updated, history };
  } catch (err) {
    if (!session) await Product.updateOne({ _id: productId }, { $inc: { stock: -delta } });
    throw err;
  }
};

const applyStock = async (params) => {
  if (process.env.USE_TRANSACTIONS === 'true') {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await runStockOperation(params, session);
      });
      return result;
    } finally {
      session.endSession();
    }
  }
  return runStockOperation(params);
};

const handleStock = (type) =>
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const productId = body.productId || body.product_id;
    if (!productId) throw new AppError('productId is required', 400);
    assertValidId(String(productId), 'productId');
    const quantity = toNumber(body.quantity, 'quantity', { integer: true, gt: 0 });
    const note = body.note !== undefined ? String(body.note) : '';

    const { product, history } = await applyStock({
      productId: String(productId),
      userId: req.user._id, // always from the JWT, never from the client
      type,
      quantity,
      note,
    });

    res.status(201).json({
      success: true,
      message: type === 'stock_in' ? 'Stock added' : 'Stock removed',
      data: { product, history },
    });
  });

// POST /api/stock/in
const stockIn = handleStock('stock_in');
// POST /api/stock/out
const stockOut = handleStock('stock_out');

// GET /api/stock/history?product=&type=&startDate=&endDate=&page=&limit=
const getStockHistory = asyncHandler(async (req, res) => {
  const q = req.query;
  const { page, limit, skip } = getPagination(q);
  const filter = {};

  const product = q.product || q.product_id;
  if (product) {
    assertValidId(product, 'product');
    filter.product_id = product;
  }
  if (q.type) {
    if (!['stock_in', 'stock_out'].includes(q.type)) throw new AppError('type must be stock_in or stock_out', 400);
    filter.type = q.type;
  }
  if (q.startDate || q.endDate) {
    filter.createdAt = {};
    if (q.startDate) filter.createdAt.$gte = parseDate(q.startDate, 'startDate');
    if (q.endDate) filter.createdAt.$lte = parseDate(q.endDate, 'endDate', true);
  }

  const [data, total] = await Promise.all([
    StockHistory.find(filter)
      .populate('product_id', 'name sku')
      .populate('user_id', 'name email role')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit),
    StockHistory.countDocuments(filter),
  ]);

  res.json({ success: true, count: data.length, pagination: paginationMeta(total, page, limit), data });
});

// GET /api/stock/low-stock  (stock <= minimumStock)
const getLowStock = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { $expr: { $lte: ['$stock', '$minimumStock'] } };

  const [data, total] = await Promise.all([
    Product.find(filter).populate('category_id', 'name').sort({ stock: 1, _id: 1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  res.json({ success: true, count: data.length, pagination: paginationMeta(total, page, limit), data });
});

module.exports = { stockIn, stockOut, getStockHistory, getLowStock };
