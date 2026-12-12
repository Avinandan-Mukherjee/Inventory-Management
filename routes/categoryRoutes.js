const router = require('express').Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const { createCategory, getCategories, updateCategory, deleteCategory } = require('../controllers/categoryController');

router.use(protect);

router.route('/').get(getCategories).post(authorize('admin'), createCategory);
router.route('/:id').put(authorize('admin'), updateCategory).delete(authorize('admin'), deleteCategory);

module.exports = router;
