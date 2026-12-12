const router = require('express').Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { getInventoryReport } = require('../controllers/reportController');

router.get('/inventory', protect, authorize('admin', 'staff'), getInventoryReport);

module.exports = router;
