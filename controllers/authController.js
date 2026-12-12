const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const userPayload = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });


const register = asyncHandler(async (req, res) => {
  const { name, email, password, role, adminSecret } = req.body || {};

  if (!name || !email || !password) throw new AppError('name, email and password are required', 400);
  if (typeof password !== 'string' || password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400);
  }

  let finalRole = 'staff';
  if (role !== undefined) {
    if (!['admin', 'staff'].includes(role)) throw new AppError('role must be admin or staff', 400);
    if (role === 'admin') {
      if (!process.env.ADMIN_SECRET || adminSecret !== process.env.ADMIN_SECRET) {
        throw new AppError('Invalid or missing adminSecret for admin registration', 403);
      }
      finalRole = 'admin';
    }
  }

  const user = await User.create({ name, email, password, role: finalRole });
  res.status(201).json({ success: true, token: signToken(user._id), user: userPayload(user) });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) throw new AppError('email and password are required', 400);

  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  if (!user || !(await user.matchPassword(String(password)))) {
    throw new AppError('Invalid email or password', 401);
  }
  res.json({ success: true, token: signToken(user._id), user: userPayload(user) });
}); //token ta ektu bhalo kore bujhboooo

// GET /api/profile
const getProfile = asyncHandler(async (req, res) => {
  res.json({ success: true, user: userPayload(req.user) });
});

module.exports = { register, login, getProfile };
