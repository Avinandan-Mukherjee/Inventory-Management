const express = require('express');
const { protect } = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { getProfile } = require('./controllers/authController');

const app = express();

app.use(express.json());

app.get('/', (req, res) => res.json({ success: true, message: 'Inventory Management API is running' }));

app.use('/api/auth', require('./routes/authRoutes'));
app.get('/api/profile', protect, getProfile);
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/stock', require('./routes/stockRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
