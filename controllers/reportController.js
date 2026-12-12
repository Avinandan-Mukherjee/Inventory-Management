const Product = require('../models/Product');
const StockHistory = require('../models/StockHistory');
const asyncHandler = require('../utils/asyncHandler');

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// GET /api/reports/inventory
const getInventoryReport = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [totals, byCategory, movements] = await Promise.all([
    Product.aggregate([
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          activeProducts: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          inactiveProducts: { $sum: { $cond: [{ $eq: ['$status', 'inactive'] }, 1, 0] } },
          totalUnitsInStock: { $sum: '$stock' },
          totalInventoryValue: { $sum: { $multiply: ['$price', '$stock'] } },
          lowStockProducts: { $sum: { $cond: [{ $lte: ['$stock', '$minimumStock'] }, 1, 0] } },
          outOfStockProducts: { $sum: { $cond: [{ $eq: ['$stock', 0] }, 1, 0] } },
        },
      },
      { $project: { _id: 0 } },
    ]),
    Product.aggregate([
      {
        $group: {
          _id: '$category_id',
          products: { $sum: 1 },
          units: { $sum: '$stock' },
          value: { $sum: { $multiply: ['$price', '$stock'] } },
        },
      },
      { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
      {
        $project: {
          _id: 0,
          categoryId: '$_id',
          category: { $ifNull: [{ $arrayElemAt: ['$category.name', 0] }, 'Unknown'] },
          products: 1,
          units: 1,
          value: 1,
        },
      },
      { $sort: { value: -1 } },
    ]),
    StockHistory.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$type', operations: { $sum: 1 }, units: { $sum: '$quantity' } } },
    ]),
  ]);

  const summary = totals[0] || {
    totalProducts: 0, activeProducts: 0, inactiveProducts: 0,
    totalUnitsInStock: 0, totalInventoryValue: 0, lowStockProducts: 0, outOfStockProducts: 0,
  };
  summary.totalInventoryValue = round2(summary.totalInventoryValue);

  const last30Days = { stock_in: { operations: 0, units: 0 }, stock_out: { operations: 0, units: 0 } };
  movements.forEach((m) => { last30Days[m._id] = { operations: m.operations, units: m.units }; });

  res.json({
    success: true,
    data: {
      summary,
      byCategory: byCategory.map((c) => ({ ...c, value: round2(c.value) })),
      stockMovementsLast30Days: last30Days,
      generatedAt: new Date().toISOString(),
    },
  });
});

module.exports = { getInventoryReport };
