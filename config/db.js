const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not defined in .env');
  const conn = await mongoose.connect(uri);
  console.log(`MongoDB connected`);
  return conn;
};

module.exports = connectDB;
