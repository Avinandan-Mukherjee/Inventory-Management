const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new AppError('Not authorized, token missing', 401);

  const token = header.split(' ')[1];
  const decoded = jwt.verify(token, process.env.JWT_SECRET); 

  const user = await User.findById(decoded.id);
  if (!user) throw new AppError('User belonging to this token no longer exists', 401);

  req.user = user;
  next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new AppError('You do not have permission to perform this action', 403));
  }
  next();
};

module.exports = { protect, authorize };
