// Generates Inventory_API.postman_collection.json  ->  node scripts/buildPostman.js
const fs = require('fs');

const bearer = (v) => ({ type: 'bearer', bearer: [{ key: 'token', value: `{{${v}}}`, type: 'string' }] });
const test = (lines) => [{ listen: 'test', script: { type: 'text/javascript', exec: lines } }];
const status = (code) => `pm.test('Status is ${code}', () => pm.response.to.have.status(${code}));`;

const req = (name, method, path, { body, token, expect, extra = [] } = {}) => {
  const [p, qs] = path.split('?');
  const url = {
    raw: `{{baseUrl}}${path}`,
    host: ['{{baseUrl}}'],
    path: p.split('/').filter(Boolean),
  };
  if (qs) url.query = qs.split('&').map((kv) => { const [key, value] = kv.split('='); return { key, value }; });
  const item = {
    name,
    request: {
      method,
      header: body ? [{ key: 'Content-Type', value: 'application/json' }] : [],
      url,
    },
    event: test([status(expect || 200), ...extra]),
  };
  if (token) item.request.auth = bearer(token);
  else item.request.auth = { type: 'noauth' };
  if (body) item.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } };
  return item;
};

const save = (varName, expr) => `pm.collectionVariables.set('${varName}', ${expr});`;

const collection = {
  info: {
    name: 'Inventory Management API',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description: 'Run folders top-to-bottom (or use the Collection Runner). Tokens and IDs are saved automatically.',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:5000' },
    { key: 'adminSecret', value: 'change-me-admin-secret' },
    { key: 'adminToken', value: '' },
    { key: 'staffToken', value: '' },
    { key: 'categoryId', value: '' },
    { key: 'productId', value: '' },
  ],
  item: [
    {
      name: '1. Auth',
      item: [
        req('Register Admin', 'POST', '/api/auth/register', {
          expect: 201,
          body: { name: 'Admin User', email: 'admin@example.com', password: 'Admin@123', role: 'admin', adminSecret: '{{adminSecret}}' },
        }),
        req('Register Staff', 'POST', '/api/auth/register', {
          expect: 201,
          body: { name: 'Staff User', email: 'staff@example.com', password: 'Staff@123' },
        }),
        req('Login Admin', 'POST', '/api/auth/login', {
          body: { email: 'admin@example.com', password: 'Admin@123' },
          extra: [save('adminToken', 'pm.response.json().token')],
        }),
        req('Login Staff', 'POST', '/api/auth/login', {
          body: { email: 'staff@example.com', password: 'Staff@123' },
          extra: [save('staffToken', 'pm.response.json().token')],
        }),
        req('Get Profile (admin)', 'GET', '/api/profile', { token: 'adminToken' }),
        req('Login - wrong password (401)', 'POST', '/api/auth/login', {
          expect: 401, body: { email: 'admin@example.com', password: 'wrong' },
        }),
      ],
    },
    {
      name: '2. Categories',
      item: [
        req('Create Category (admin)', 'POST', '/api/categories', {
          token: 'adminToken', expect: 201,
          body: { name: 'Keyboards {{$timestamp}}', description: 'Keyboards and accessories' },
          extra: [save('categoryId', 'pm.response.json().data._id')],
        }),
        req('Get All Categories (staff)', 'GET', '/api/categories', { token: 'staffToken' }),
        req('Update Category (admin)', 'PUT', '/api/categories/{{categoryId}}', {
          token: 'adminToken', body: { description: 'Updated description' },
        }),
        req('Create Category as staff (403)', 'POST', '/api/categories', {
          token: 'staffToken', expect: 403, body: { name: 'Nope' },
        }),
      ],
    },
    {
      name: '3. Products',
      item: [
        req('Create Product (admin)', 'POST', '/api/products', {
          token: 'adminToken', expect: 201,
          body: {
            name: 'Mechanical Keyboard', sku: 'KB-{{$timestamp}}', description: 'RGB mechanical keyboard',
            category_id: '{{categoryId}}', price: 59.99, stock: 20, minimumStock: 5,
          },
          extra: [save('productId', 'pm.response.json().data._id')],
        }),
        req('Create Product as staff (403)', 'POST', '/api/products', {
          token: 'staffToken', expect: 403,
          body: { name: 'X', sku: 'X-1', category_id: '{{categoryId}}', price: 10 },
        }),
        req('Create Product - price 0 (400)', 'POST', '/api/products', {
          token: 'adminToken', expect: 400,
          body: { name: 'Bad', sku: 'BAD-1', category_id: '{{categoryId}}', price: 0 },
        }),
        req('Get All Products', 'GET', '/api/products?page=1&limit=10', { token: 'staffToken' }),
        req('Search by name', 'GET', '/api/products?search=keyboard', { token: 'staffToken' }),
        req('Filter by category + sort by price', 'GET', '/api/products?category={{categoryId}}&sortBy=price&order=asc', { token: 'staffToken' }),
        req('Filter by price range + status', 'GET', '/api/products?minPrice=10&maxPrice=100&status=active&sortBy=stock&order=desc', { token: 'staffToken' }),
        req('Filter low-stock', 'GET', '/api/products?lowStock=true', { token: 'staffToken' }),
        req('Get Product by ID', 'GET', '/api/products/{{productId}}', { token: 'staffToken' }),
        req('Update Product (admin)', 'PUT', '/api/products/{{productId}}', {
          token: 'adminToken', body: { price: 64.99, minimumStock: 8 },
        }),
        req('Update Product with stock field (400)', 'PUT', '/api/products/{{productId}}', {
          token: 'adminToken', expect: 400, body: { stock: 9999 },
        }),
        req('Update Product as staff (403)', 'PUT', '/api/products/{{productId}}', {
          token: 'staffToken', expect: 403, body: { price: 1 },
        }),
        req('Access without token (401)', 'GET', '/api/products', { expect: 401 }),
      ],
    },
    {
      name: '4. Stock',
      item: [
        req('Stock In (staff)', 'POST', '/api/stock/in', {
          token: 'staffToken', expect: 201, body: { productId: '{{productId}}', quantity: 10, note: 'Supplier delivery' },
        }),
        req('Stock Out (staff)', 'POST', '/api/stock/out', {
          token: 'staffToken', expect: 201, body: { productId: '{{productId}}', quantity: 5, note: 'Sale' },
        }),
        req('Stock Out more than available (400)', 'POST', '/api/stock/out', {
          token: 'staffToken', expect: 400, body: { productId: '{{productId}}', quantity: 100000 },
        }),
        req('Stock In negative quantity (400)', 'POST', '/api/stock/in', {
          token: 'staffToken', expect: 400, body: { productId: '{{productId}}', quantity: -3 },
        }),
        req('Stock History', 'GET', '/api/stock/history?page=1&limit=10', { token: 'adminToken' }),
        req('Stock History - filtered', 'GET', '/api/stock/history?product={{productId}}&type=stock_out&startDate=2020-01-01&endDate=2100-01-01', { token: 'adminToken' }),
        req('Low-stock products', 'GET', '/api/stock/low-stock', { token: 'staffToken' }),
      ],
    },
    {
      name: '5. Reports',
      item: [req('Inventory Summary', 'GET', '/api/reports/inventory', { token: 'adminToken' })],
    },
    {
      name: '6. Cleanup / delete rules',
      item: [
        req('Delete Category in use (409)', 'DELETE', '/api/categories/{{categoryId}}', { token: 'adminToken', expect: 409 }),
        req('Delete Product as staff (403)', 'DELETE', '/api/products/{{productId}}', { token: 'staffToken', expect: 403 }),
        req('Delete Product (admin)', 'DELETE', '/api/products/{{productId}}', { token: 'adminToken' }),
        req('Delete Category (admin)', 'DELETE', '/api/categories/{{categoryId}}', { token: 'adminToken' }),
      ],
    },
  ],
};

fs.writeFileSync('Inventory_API.postman_collection.json', JSON.stringify(collection, null, 2));
console.log('Postman collection written');
