const Category = require('../models/Category');
const Product = require('../models/Product');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { assertValidId, escapeRegex } = require('../utils/helpers');

const STATUSES = ['active', 'inactive'];

// POST /api/categories (admin)
const createCategory = asyncHandler(async (req, res) => {
  const { name, description, status } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) throw new AppError('Category name is required', 400);
  if (status !== undefined && !STATUSES.includes(status)) throw new AppError('status must be active or inactive', 400);

  const category = await Category.create({ name, description, status });
  res.status(201).json({ success: true, data: category });
});

// GET /api/categories?status=active&search=phone
const getCategories = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) throw new AppError('status must be active or inactive', 400);
    filter.status = req.query.status;
  }
  if (req.query.search) filter.name = new RegExp(escapeRegex(req.query.search), 'i');

  const categories = await Category.find(filter).sort({ name: 1 });
  res.json({ success: true, count: categories.length, data: categories });
});

// PUT /api/categories/:id (admin)
const updateCategory = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, 'category ID');
  const { name, description, status } = req.body || {};
  const update = {};

  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) throw new AppError('Category name cannot be empty', 400);
    update.name = name;
  }
  if (description !== undefined) update.description = description;
  if (status !== undefined) {
    if (!STATUSES.includes(status)) throw new AppError('status must be active or inactive', 400);
    update.status = status;
  }

  const category = await Category.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
  if (!category) throw new AppError('Category not found', 404);
  res.json({ success: true, data: category });
});

// DELETE /api/categories/:id (admin)
const deleteCategory = asyncHandler(async (req, res) => {
  assertValidId(req.params.id, 'category ID');
  const inUse = await Product.countDocuments({ category_id: req.params.id });
  if (inUse > 0) {
    throw new AppError(`Cannot delete category: ${inUse} product(s) still use it. Mark it inactive instead.`, 409);
  }
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw new AppError('Category not found', 404);
  res.json({ success: true, message: 'Category deleted' });
});

module.exports = { createCategory, getCategories, updateCategory, deleteCategory };
