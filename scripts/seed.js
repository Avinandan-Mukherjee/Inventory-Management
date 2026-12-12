// Seeds categories + products from https://dummyjson.com/products (Node 18+ for global fetch)
// Usage: npm run seed        (adds missing data)
//        npm run seed:fresh  (wipes all collections first)


require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Product = require('../models/Product');
const StockHistory = require('../models/StockHistory');

const prettify = (slug) => slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

const ensureUser = async (name, email, password, role) => {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ name, email, password, role });
    console.log(`Created ${role}: ${email} / ${password}`);
  }
  return user;
};

(async () => {
  try {
    await connectDB();

    if (process.argv.includes('--fresh')) {
      await Promise.all([User.deleteMany({}), Category.deleteMany({}), Product.deleteMany({}), StockHistory.deleteMany({})]);
      console.log('Existing data cleared');
    }

    const admin = await ensureUser('Admin', process.env.SEED_ADMIN_EMAIL || 'admin@example.com', process.env.SEED_ADMIN_PASSWORD || 'Admin@123', 'admin');
    await ensureUser('Staff', process.env.SEED_STAFF_EMAIL || 'staff@example.com', process.env.SEED_STAFF_PASSWORD || 'Staff@123', 'staff');

    console.log('Fetching https://dummyjson.com/products ...');
    const res = await fetch('https://dummyjson.com/products?limit=0');
    if (!res.ok) throw new Error(`DummyJSON responded with ${res.status}`);
    const { products } = await res.json();

    // Categories
    const slugs = [...new Set(products.map((p) => p.category))];
    const categoryMap = {};
    for (const slug of slugs) {
      const name = prettify(slug);
      const cat = await Category.findOneAndUpdate(
        { name },
        { $setOnInsert: { name, description: `${name} products`, status: 'active' } },
        { new: true, upsert: true }
      );
      categoryMap[slug] = cat._id;
    }
    console.log(`Categories ready: ${slugs.length}`);

    // Products
    const existingSkus = new Set((await Product.find({}, 'sku')).map((p) => p.sku));
    const docs = products
      .filter((p) => p.sku && !existingSkus.has(String(p.sku).toUpperCase()))
      .map((p) => ({
        name: p.title,
        sku: p.sku,
        description: p.description,
        category_id: categoryMap[p.category],
        price: p.price,
        stock: p.stock,
        minimumStock: Math.max(5, Math.ceil(p.stock * 0.2)),
        status: 'active',
      }));

    const created = docs.length ? await Product.insertMany(docs) : [];

    const history = created
      .filter((p) => p.stock > 0)
      .map((p) => ({
        product_id: p._id,
        user_id: admin._id,
        type: 'stock_in',
        quantity: p.stock,
        previousStock: 0,
        newStock: p.stock,
        note: 'Initial stock (seeded from dummyjson)',
      }));
    if (history.length) await StockHistory.insertMany(history);

    console.log(`Products inserted: ${created.length} | history records: ${history.length}`);
    console.log('Seeding done');
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
