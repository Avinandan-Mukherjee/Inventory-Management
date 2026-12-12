const router = require('express').Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { stockIn, stockOut, getStockHistory, getLowStock } = require('../controllers/stockController');

router.use(protect, authorize('admin', 'staff'));

router.post('/in', stockIn);
router.post('/out', stockOut);
router.get('/history', getStockHistory);
router.get('/low-stock', getLowStock);

module.exports = router;
