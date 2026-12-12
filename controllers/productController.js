const Product = require('../models/Product');
const Category = require('../models/Category');
const StockHistory = require('../models/StockHistory');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { assertValidId, toNumber, getPagination, paginationMeta, escapeRegex } = require('../utils/helpers');

const STATUSES = ['active', 'inactive'];
const SORT_FIELDS = {
  name: 'name',
  price: 'price',
  stock: 'stock',
  created: 'createdAt',
  createdAt: 'createdAt',
  date: 'createdAt',
};

const assertAssignableCategory = async (categoryId) => {
  assertValidId(categoryId, 'category_id');
  const category = await Category.findById(categoryId);
  if (!category) throw new AppError('Category not found', 404);
  if (category.status !== 'active') throw new AppError('Inactive categories cannot be assigned to products', 400);
};

// POST /api/products (admin)
const createProduct = asyncHandler(async (req, res) => {
  const { name, sku, description, category_id, price, stock, minimumStock, status } = req.body || {};

  if (!name || typeof name !== 'string' || !name.trim()) throw new AppError('Product name is required', 400);
  if (!sku || typeof sku !== 'string' || !sku.trim()) throw new AppError('SKU is required', 400);
  if (status !== undefined && !STATUSES.includes(status)) throw new AppError('status must be active or inactive', 400);

  const doc = { name, sku, description, status };
  doc.price = toNumber(price, 'price', { gt: 0 });
  doc.stock = stock !== undefined ? toNumber(stock, 'stock', { integer: true, min: 0 }) : 0;
  doc.minimumStock = minimumStock !== undefined ? toNumber(minimumStock, 'minimumStock', { integer: true, min: 0 }) : 0;

  if (category_id === undefined) throw new AppError('category_id is required', 400);
  await assertAssignableCategory(category_id);
  doc.category_id = category_id;

  const product = await Product.create(doc);

  
  if (product.stock > 0) {
    try {
      await StockHistory.create({
        product_id: product._id,
        user_id: req.user._id,
        type: 'stock_in',
        quantity: product.stock,
        previousStock: 0,
        newStock: product.stock,
        note: 'Initial stock on product creation',
      });
    } catch (err) {
      await Product.findByIdAndDelete(product._id); // keep product + history consistent
      throw err;
    }
  }

  res.status(201).json({ success: true, data: product });
});

// GET /api/products
const getProducts = asyncHandler(async (req, res) => {
  const q = req.query;
  const { page, limit, skip } = getPagination(q);
  const filter = {};

  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { sku: rx }];
  }
  if (q.category) {
    assertValidId(q.category, 'category');
    filter.category_id = q.category;
  }
  if (q.status) {
    if (!STATUSES.includes(q.status)) throw new AppError('status must be active or inactive', 400);
    filter.status = q.status;
  }
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    filter.price = {};
    if (q.minPrice !== undefined) filter.price.$gte = toNumber(q.minPrice, 'minPrice', { min: 0 });
    if (q.maxPrice !== undefined) filter.price.$lte = toNumber(q.maxPrice, 'maxPrice', { min: 0 });
    if (filter.price.$gte !== undefined && filter.price.$lte !== undefined && filter.price.$gte > filter.price.$lte) {
      throw new AppError('minPrice cannot be greater than maxPrice', 400);
    }
  }
  if (q.lowStock === 'true') filter.$expr = { $lte: ['$stock', '$minimumStock'] };

  let sortField = 'createdAt';
  if (q.sortBy) {
    if (!SORT_FIELDS[q.sortBy]) throw new AppError(`sortBy must be one of: ${Object.keys(SORT_FIELDS).join(', ')}`, 400);
    sortField = SORT_FIELDS[q.sortBy];
  }
  if (q.order !== undefined && !['asc', 'desc'].includes(q.order)) throw new AppError('order must be asc or desc', 400);
  // default: newest first; if sortBy is given without order -> ascending
  const direction = q.order === 'desc' ? -1 : q.order === 'asc' ? 1 : q.sortBy ? 1 : -1;
  const sort = { [sortField]: direction, _id: 1 };

  const [products, total] = await Promise.all([
    Product.find(filter).populate('category_id', 'name status').sort(sort).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);

  res.json({ success: true, count: products.length, pagination: paginationMeta(total, page, limit), data: products });
});

// GET /api/products/:id
const getProduct = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, 'product ID');
  const product = await Product.findById(req.params.id).populate('category_id', 'name status');
  if (!product) throw new AppError('Product not found', 404);
  res.json({ success: true, data: product });
});

// PUT /api/products/:id (admin) - stock is NOT editable here
const updateProduct = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, 'product ID');
  const body = req.body || {};

  if ('stock' in body) {
    throw new AppError('Stock cannot be changed here. Use POST /api/stock/in or /api/stock/out', 400);
  }

  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError('Product not found', 404);

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw new AppError('Product name cannot be empty', 400);
    product.name = body.name;
  }
  if (body.sku !== undefined) {
    if (typeof body.sku !== 'string' || !body.sku.trim()) throw new AppError('SKU cannot be empty', 400);
    product.sku = body.sku;
  }
  if (body.description !== undefined) product.description = body.description;
  if (body.price !== undefined) product.price = toNumber(body.price, 'price', { gt: 0 });
  if (body.minimumStock !== undefined) {
    product.minimumStock = toNumber(body.minimumStock, 'minimumStock', { integer: true, min: 0 });
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new AppError('status must be active or inactive', 400);
    product.status = body.status;
  }
  if (body.category_id !== undefined && String(body.category_id) !== String(product.category_id)) {
    await assertAssignableCategory(body.category_id);
    product.category_id = body.category_id;
  }

  await product.save();
  res.json({ success: true, data: product });
});

// DELETE /api/products/:id (admin)
const deleteProduct = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, 'product ID');
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw new AppError('Product not found', 404);
  // StockHistory is intentionally kept as an audit trail.
  res.json({ success: true, message: 'Product deleted' });
});

module.exports = { createProduct, getProducts, getProduct, updateProduct, deleteProduct };
