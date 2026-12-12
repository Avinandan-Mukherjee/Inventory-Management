const router = require('express').Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { createProduct, getProducts, getProduct, updateProduct, deleteProduct } = require('../controllers/productController');

router.use(protect);

router.route('/').get(getProducts).post(authorize('admin'), createProduct);
router.route('/:id').get(getProduct).put(authorize('admin'), updateProduct).delete(authorize('admin'), deleteProduct);

module.exports = router;
