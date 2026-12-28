const express = require('express');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const { connect } = require('./db');
const { Service, Product, AccessorySale, Bill, Expense, Enquiry, Booking, Setting, Counter, User } = require('./models');
const leads = require('./controllers/leads');
const {
  authenticate,
  clearSessionCookie,
  hashPassword,
  publicUser,
  requireRole,
  setSessionCookie,
  validatePassword,
  verifyPassword,
} = require('./security');

const app = express();
app.use(express.json({ limit: '1mb' }));

const websiteOrigins = new Set((process.env.WEBSITE_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean));
if (process.env.NODE_ENV !== 'production') {
  websiteOrigins.add('http://localhost:5173');
  websiteOrigins.add('http://127.0.0.1:5173');
}
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && websiteOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
});

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isId = (id) => mongoose.isValidObjectId(id);
const isValidDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

// async route wrapper: turns thrown errors into proper JSON responses
const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => {
    if (e.name === 'CastError') return res.status(404).json({ error: 'Not found' });
    if (e.name === 'ValidationError') return res.status(400).json({ error: e.message });
    if (e.code === 11000) return res.status(409).json({ error: 'A record with that value already exists' });
    console.error(e);
    res.status(500).json({ error: e.message });
  });

app.post('/api/auth/login', wrap(async (req, res) => {
  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const password = body.password;
  const user = await User.findOne({ email, active: true }).select('+password_hash');
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect' });
  }
  setSessionCookie(res, user._id, user.session_version);
  res.json({ user: publicUser(user) });
}));

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

/* ---------------- Public website submissions ---------------- */
app.post('/api/enquiries', wrap(leads.createEnquiry));
app.post('/api/bookings', wrap(leads.createBooking));

app.get('/api/auth/me', authenticate, (req, res) => res.json({ user: req.user }));

app.use('/api', authenticate);

/* ---------------- Website enquiries and bookings ---------------- */
app.get('/api/enquiries', wrap(leads.listEnquiries));
app.patch('/api/enquiries/:id/status', wrap(leads.updateEnquiryStatus));
app.get('/api/bookings', wrap(leads.listBookings));
app.patch('/api/bookings/:id/status', wrap(leads.updateBookingStatus));

/* ---------------- Settings ---------------- */
async function readSettings() {
  const rows = await Setting.find().lean();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

app.get('/api/settings', wrap(async (req, res) => res.json(await readSettings())));

app.put('/api/settings', requireRole('admin'), wrap(async (req, res) => {
  const entries = Object.entries(req.body || {}).filter(([k]) => k !== 'id');
  if (entries.length) {
    await Setting.bulkWrite(
      entries.map(([key, value]) => ({
        updateOne: { filter: { key }, update: { $set: { value: String(value ?? '') } }, upsert: true },
      })),
    );
  }
  res.json(await readSettings());
}));

/* ---------------- Services ---------------- */
app.get('/api/services', wrap(async (req, res) => {
  if (req.query.all === '1' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  const filter = req.query.all === '1' ? {} : { active: true };
  res.json(await Service.find(filter).sort({ category: 1, name: 1 }));
}));

app.post('/api/services', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const price = Number(body.price);
  if (!name) return res.status(400).json({ error: 'Service name is required' });
  if (body.price === '' || body.price === null || body.price === undefined) {
    return res.status(400).json({ error: 'Price is required' });
  }
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Enter a valid service price' });
  res.json(await Service.create({ name, category: body.category || 'Wash', price }));
}));

app.put('/api/services/:id', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const price = Number(body.price);
  if (!name) return res.status(400).json({ error: 'Service name is required' });
  if (body.price === '' || body.price === null || body.price === undefined) {
    return res.status(400).json({ error: 'Price is required' });
  }
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Enter a valid service price' });
  const doc = await Service.findByIdAndUpdate(
    req.params.id,
    { name, category: body.category, price, active: !!body.active },
    { new: true, runValidators: true },
  );
  if (!doc) return res.status(404).json({ error: 'Service not found' });
  res.json(doc);
}));

app.delete('/api/services/:id', requireRole('admin'), wrap(async (req, res) => {
  // Permanently delete service from database
  const deletedService = await Service.findByIdAndDelete(req.params.id);

  if (!deletedService) {
    return res.status(404).json({ message: 'Service not found' });
  }

  res.json({
    ok: true,
    message: 'Service permanently deleted'
  });
}));

/* ---------------- Accessories inventory and billing ---------------- */
app.get('/api/accessories', wrap(async (req, res) => {
  if (req.query.all === '1' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  const filter = req.query.all === '1' ? {} : { active: true };
  let query = Product.find(filter).sort({ category: 1, name: 1 });
  if (req.user.role !== 'admin') query = query.select('-cost');
  res.json(await query);
}));

app.post('/api/accessories', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const category = String(body.category || 'Accessories').trim();
  const price = Number(body.price);
  const cost = Number(body.cost ?? 0);
  const stock = Number(body.stock);
  if (!name || name.length > 160 || !category || category.length > 80) {
    return res.status(400).json({ error: 'Enter a product name and category' });
  }
  if (body.price === '' || body.price === null || body.price === undefined ||
      body.cost === '' || body.cost === null || body.cost === undefined ||
      body.stock === '' || body.stock === null || body.stock === undefined ||
      !Number.isFinite(price) || price < 0 || !Number.isFinite(cost) || cost < 0 || !Number.isInteger(stock) || stock < 0) {
    return res.status(400).json({ error: 'Enter valid price, cost, and whole-number stock values' });
  }
  const product = await Product.create({
    name,
    sku: String(body.sku || '').trim().toUpperCase() || undefined,
    category,
    description: String(body.description || '').trim(),
    price,
    cost,
    stock,
  });
  res.status(201).json(product);
}));

app.put('/api/accessories/:id', requireRole('admin'), wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Accessory not found' });
  const body = req.body || {};
  const name = String(body.name || '').trim();
  const category = String(body.category || '').trim();
  const price = Number(body.price);
  const cost = Number(body.cost);
  const stock = Number(body.stock);
  const sku = String(body.sku || '').trim().toUpperCase();
  if (!name || name.length > 160 || !category || category.length > 80) {
    return res.status(400).json({ error: 'Enter a product name and category' });
  }
  if (body.price === '' || body.price === null || body.price === undefined ||
      body.cost === '' || body.cost === null || body.cost === undefined ||
      body.stock === '' || body.stock === null || body.stock === undefined ||
      !Number.isFinite(price) || price < 0 || !Number.isFinite(cost) || cost < 0 || !Number.isInteger(stock) || stock < 0) {
    return res.status(400).json({ error: 'Enter valid price, cost, and whole-number stock values' });
  }
  const update = {
    $set: {
      name,
      category,
      description: String(body.description || '').trim(),
      price,
      cost,
      stock,
      active: body.active === true,
    },
  };
  if (sku) update.$set.sku = sku;
  else update.$unset = { sku: 1 };
  const product = await Product.findByIdAndUpdate(
    req.params.id,
    update,
    { new: true, runValidators: true },
  );
  if (!product) return res.status(404).json({ error: 'Accessory not found' });
  res.json(product);
}));

async function nextAccessoryBillNo(date) {
  const ymd = date.replace(/-/g, '');
  const counter = await Counter.findOneAndUpdate(
    { _id: `accessory-${ymd}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  );
  return `GXA-${ymd}-${String(counter.seq).padStart(3, '0')}`;
}

app.get('/api/accessory-sales', wrap(async (req, res) => {
  const { from, to, q, payment, status } = req.query;
  const filter = {};
  if (from || to) filter.bill_date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  if (payment) filter.payment_method = payment;
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ bill_no: rx }, { customer_name: rx }, { customer_phone: rx }];
  }
  res.json(await AccessorySale.find(filter).select('-items').sort({ bill_date: -1, createdAt: -1 }).limit(1000));
}));

app.get('/api/accessory-sales/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Accessory bill not found' });
  const sale = await AccessorySale.findById(req.params.id);
  if (!sale) return res.status(404).json({ error: 'Accessory bill not found' });
  res.json(sale);
}));

app.post('/api/accessory-sales', wrap(async (req, res) => {
  const body = req.body || {};
  if (!String(body.customer_name || '').trim()) {
    return res.status(400).json({ error: 'Customer name is required' });
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
    return res.status(400).json({ error: 'Add between 1 and 100 products to the bill' });
  }
  const quantities = new Map();
  for (const item of body.items) {
    const productId = String(item?.product_id || '');
    const qty = Number(item?.qty);
    if (!isId(productId) || !Number.isSafeInteger(qty) || qty < 1 || qty > 10000) {
      return res.status(400).json({ error: 'Each item needs a valid product and whole-number quantity' });
    }
    const totalQty = (quantities.get(productId) || 0) + qty;
    if (!Number.isSafeInteger(totalQty) || totalQty > 10000) {
      return res.status(400).json({ error: 'Product quantity cannot exceed 10000 per bill' });
    }
    quantities.set(productId, totalQty);
  }
  const billDate = body.bill_date;
  if (!isValidDate(billDate)) {
    return res.status(400).json({ error: 'Enter a valid bill date' });
  }
  if (!['Cash', 'UPI', 'Card'].includes(body.payment_method)) {
    return res.status(400).json({ error: 'Choose a valid payment method' });
  }
  if (body.status !== undefined && !['Paid', 'Pending'].includes(body.status)) {
    return res.status(400).json({ error: 'Choose a valid bill status' });
  }
  const discountInput = Number(body.discount ?? 0);
  const taxPercent = Number(body.tax_percent ?? 0);
  if (!Number.isFinite(discountInput) || discountInput < 0 || !Number.isFinite(taxPercent) || taxPercent < 0) {
    return res.status(400).json({ error: 'Discount and tax must be valid non-negative amounts' });
  }
  const products = await Product.find({ _id: { $in: [...quantities.keys()] }, active: true });
  const productsById = new Map(products.map((product) => [String(product._id), product]));
  if (productsById.size !== quantities.size) {
    return res.status(400).json({ error: 'One or more products are unavailable' });
  }
  for (const [productId, qty] of quantities) {
    if (productsById.get(productId).stock < qty) {
      return res.status(409).json({ error: `${productsById.get(productId).name} has insufficient stock` });
    }
  }

  const decremented = [];
  const restoreStock = async () => {
    const reserved = decremented.splice(0);
    await Promise.all(reserved.map(({ productId, qty }) => Product.updateOne(
      { _id: productId },
      { $inc: { stock: qty } },
    )));
  };
  try {
    for (const [productId, qty] of quantities) {
      const result = await Product.updateOne(
        { _id: productId, active: true, stock: { $gte: qty } },
        { $inc: { stock: -qty } },
      );
      if (result.matchedCount !== 1) {
        await restoreStock();
        return res.status(409).json({ error: `${productsById.get(productId).name} has insufficient stock` });
      }
      decremented.push({ productId, qty });
    }
  } catch (error) {
    if (decremented.length) await restoreStock();
    throw error;
  }

  try {
    const items = [...quantities].map(([productId, qty]) => {
      const product = productsById.get(productId);
      return {
        product_id: productId,
        sku: product.sku || '',
        name: product.name,
        price: product.price,
        qty,
        amount: round2(product.price * qty),
      };
    });
    const subtotal = round2(items.reduce((sum, item) => sum + item.amount, 0));
    const discount = Math.min(round2(discountInput), subtotal);
    const taxAmount = round2(((subtotal - discount) * taxPercent) / 100);
    const sale = await AccessorySale.create({
      bill_no: await nextAccessoryBillNo(billDate),
      customer_name: String(body.customer_name || '').trim(),
      customer_phone: String(body.customer_phone || '').trim(),
      items,
      subtotal,
      discount,
      tax_percent: taxPercent,
      tax_amount: taxAmount,
      total: round2(subtotal - discount + taxAmount),
      payment_method: body.payment_method,
      status: body.status || 'Paid',
      notes: String(body.notes || '').trim(),
      bill_date: billDate,
    });
    res.status(201).json(sale);
  } catch (error) {
    await restoreStock();
    throw error;
  }
}));

app.put('/api/accessory-sales/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Accessory bill not found' });
  const body = req.body || {};
  const customerName = String(body.customer_name || '').trim();
  if (!customerName) return res.status(400).json({ error: 'Customer name is required' });
  if (!isValidDate(body.bill_date)) return res.status(400).json({ error: 'Enter a valid bill date' });
  if (!['Cash', 'UPI', 'Card'].includes(body.payment_method)) {
    return res.status(400).json({ error: 'Choose a valid payment method' });
  }
  if (!['Paid', 'Pending'].includes(body.status)) {
    return res.status(400).json({ error: 'Choose a valid bill status' });
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
    return res.status(400).json({ error: 'A bill must contain between 1 and 100 products' });
  }
  const quantities = new Map();
  for (const item of body.items) {
    const productId = String(item?.product_id || '');
    const qty = Number(item?.qty);
    if (!isId(productId) || !Number.isSafeInteger(qty) || qty < 1 || qty > 10000) {
      return res.status(400).json({ error: 'Each item needs a valid product and whole-number quantity' });
    }
    const totalQty = (quantities.get(productId) || 0) + qty;
    if (!Number.isSafeInteger(totalQty) || totalQty > 10000) {
      return res.status(400).json({ error: 'Product quantity cannot exceed 10000 per bill' });
    }
    quantities.set(productId, totalQty);
  }
  const discountInput = Number(body.discount ?? 0);
  const taxPercent = Number(body.tax_percent ?? 0);
  if (!Number.isFinite(discountInput) || discountInput < 0 || !Number.isFinite(taxPercent) || taxPercent < 0) {
    return res.status(400).json({ error: 'Discount and tax must be valid non-negative amounts' });
  }

  const sale = await AccessorySale.findById(req.params.id);
  if (!sale) return res.status(404).json({ error: 'Accessory bill not found' });
  const oldItems = new Map(sale.items.map((item) => [item.product_id, item]));
  const allProductIds = new Set([...oldItems.keys(), ...quantities.keys()]);
  const products = await Product.find({ _id: { $in: [...allProductIds] } });
  const productsById = new Map(products.map((product) => [String(product._id), product]));
  const changes = [];

  for (const productId of allProductIds) {
    const oldQty = oldItems.get(productId)?.qty || 0;
    const newQty = quantities.get(productId) || 0;
    const delta = newQty - oldQty;
    const product = productsById.get(productId);
    if (delta && !product) {
      return res.status(409).json({ error: 'A product on this bill is no longer available for stock adjustment' });
    }
    if (delta > 0 && !product.active) {
      return res.status(409).json({ error: `${product.name} is hidden and cannot be added to this bill` });
    }
    if (delta > 0 && product.stock < delta) {
      return res.status(409).json({ error: `${product.name} has insufficient stock` });
    }
  }

  const rollbackStock = async () => {
    const applied = changes.splice(0);
    await Promise.all(applied.map(({ productId, delta }) => Product.updateOne(
      { _id: productId },
      { $inc: { stock: delta } },
    )));
  };
  try {
    for (const productId of allProductIds) {
      const oldQty = oldItems.get(productId)?.qty || 0;
      const newQty = quantities.get(productId) || 0;
      const delta = newQty - oldQty;
      if (!delta) continue;
      const filter = { _id: productId };
      if (delta > 0) {
        filter.active = true;
        filter.stock = { $gte: delta };
      }
      const result = await Product.updateOne(filter, { $inc: { stock: -delta } });
      if (result.matchedCount !== 1) {
        await rollbackStock();
        return res.status(409).json({ error: `${productsById.get(productId).name} has insufficient stock` });
      }
      changes.push({ productId, delta });
    }

    const items = [...quantities].map(([productId, qty]) => {
      const previous = oldItems.get(productId);
      const product = productsById.get(productId);
      const name = previous?.name || product.name;
      const sku = previous?.sku || product.sku || '';
      const price = previous?.price ?? product.price;
      return { product_id: productId, name, sku, price, qty, amount: round2(price * qty) };
    });
    const subtotal = round2(items.reduce((sum, item) => sum + item.amount, 0));
    const discount = Math.min(round2(discountInput), subtotal);
    const taxAmount = round2(((subtotal - discount) * taxPercent) / 100);
    const updated = await AccessorySale.findOneAndUpdate(
      { _id: req.params.id, __v: Number(sale.__v) || 0 },
      {
        $set: {
          customer_name: customerName,
          customer_phone: String(body.customer_phone || '').trim(),
          items,
          subtotal,
          discount,
          tax_percent: taxPercent,
          tax_amount: taxAmount,
          total: round2(subtotal - discount + taxAmount),
          payment_method: body.payment_method,
          status: body.status,
          notes: String(body.notes || '').trim(),
          bill_date: body.bill_date,
        },
        $inc: { __v: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updated) {
      await rollbackStock();
      return res.status(409).json({ error: 'Accessory bill changed while editing. Reload and try again.' });
    }
    changes.length = 0;
    res.json(updated);
  } catch (error) {
    if (changes.length) await rollbackStock();
    throw error;
  }
}));

/* ---------------- Bills ---------------- */
async function nextBillNo(date) {
  const ymd = date.replace(/-/g, '');
  const c = await Counter.findOneAndUpdate({ _id: `bill-${ymd}` }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `GX-${ymd}-${String(c.seq).padStart(3, '0')}`;
}

app.get('/api/bills', wrap(async (req, res) => {
  const { from, to, q, payment, status } = req.query;
  const filter = {};
  if (from || to) filter.bill_date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  if (payment) filter.payment_method = payment;
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ bill_no: rx }, { customer_name: rx }, { vehicle_no: rx }, { customer_phone: rx }];
  }
  res.json(await Bill.find(filter).select('-items').sort({ bill_date: -1, createdAt: -1 }).limit(1000));
}));

app.get('/api/bills/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Bill not found' });
  const bill = await Bill.findById(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  res.json(bill);
}));

app.post('/api/bills', wrap(async (req, res) => {
  const b = req.body || {};
  if (!String(b.customer_name || '').trim()) return res.status(400).json({ error: 'Customer name is required' });
  if (!String(b.vehicle_no || '').trim()) return res.status(400).json({ error: 'Vehicle number is required' });
  if (!isValidDate(b.bill_date)) return res.status(400).json({ error: 'Enter a valid bill date' });
  if (!Array.isArray(b.items) || b.items.length === 0) {
    return res.status(400).json({ error: 'Add at least one service' });
  }
  const date = b.bill_date;
  const items = b.items.map((i) => {
    const price = Number(i.price) || 0;
    const qty = Math.max(1, parseInt(i.qty, 10) || 1);
    return { service_id: i.service_id ? String(i.service_id) : null, name: String(i.name), price, qty, amount: round2(price * qty) };
  });
  const subtotal = round2(items.reduce((s, i) => s + i.amount, 0));
  const discount = Math.min(round2(b.discount || 0), subtotal);
  const taxPercent = Number(b.tax_percent) || 0;
  const taxAmount = round2(((subtotal - discount) * taxPercent) / 100);
  const total = round2(subtotal - discount + taxAmount);

  const bill = await Bill.create({
    bill_no: await nextBillNo(date),
    customer_name: b.customer_name || '',
    customer_phone: b.customer_phone || '',
    vehicle_no: (b.vehicle_no || '').toUpperCase(),
    vehicle_type: b.vehicle_type || '',
    items, subtotal, discount,
    tax_percent: taxPercent, tax_amount: taxAmount, total,
    payment_method: ['Cash', 'UPI', 'Card'].includes(b.payment_method) ? b.payment_method : 'Cash',
    status: b.status === 'Pending' ? 'Pending' : 'Paid',
    notes: b.notes || '',
    bill_date: date,
  });
  res.json(bill);
}));

app.put('/api/bills/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'Bill not found' });
  const b = req.body || {};
  if (!String(b.customer_name || '').trim()) return res.status(400).json({ error: 'Customer name is required' });
  if (!String(b.vehicle_no || '').trim()) return res.status(400).json({ error: 'Vehicle number is required' });
  if (!Array.isArray(b.items) || b.items.length === 0) {
    return res.status(400).json({ error: 'Add at least one service' });
  }
  if (b.items.length > 100) return res.status(400).json({ error: 'A bill cannot contain more than 100 items' });
  const billDate = new Date(`${b.bill_date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.bill_date || '') || Number.isNaN(billDate.getTime()) || billDate.toISOString().slice(0, 10) !== b.bill_date) {
    return res.status(400).json({ error: 'Enter a valid bill date' });
  }
  if (!['Cash', 'UPI', 'Card'].includes(b.payment_method)) {
    return res.status(400).json({ error: 'Choose a valid payment method' });
  }
  if (!['Paid', 'Pending'].includes(b.status)) {
    return res.status(400).json({ error: 'Choose a valid bill status' });
  }

  const items = [];
  for (const item of b.items) {
    if (!item || typeof item !== 'object') {
      return res.status(400).json({ error: 'Each bill item must be valid' });
    }
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    const price = Number(item.price);
    const qty = Number(item.qty);
    if (!name || name.length > 200 || item.price === '' || item.price === null || !Number.isFinite(price) || price < 0 || !Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ error: 'Each item needs a name, a valid price, and a quantity of at least 1' });
    }
    items.push({
      service_id: item.service_id ? String(item.service_id) : null,
      name,
      price,
      qty,
      amount: round2(price * qty),
    });
  }

  const subtotal = round2(items.reduce((sum, item) => sum + item.amount, 0));
  const discountInput = Number(b.discount ?? 0);
  const taxPercent = Number(b.tax_percent ?? 0);
  if (!Number.isFinite(discountInput) || discountInput < 0 || !Number.isFinite(taxPercent) || taxPercent < 0) {
    return res.status(400).json({ error: 'Discount and tax must be valid non-negative amounts' });
  }
  const discount = Math.min(round2(discountInput), subtotal);
  const taxAmount = round2(((subtotal - discount) * taxPercent) / 100);
  const total = round2(subtotal - discount + taxAmount);
  const updated = await Bill.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        customer_name: String(b.customer_name || '').trim(),
        customer_phone: String(b.customer_phone || '').trim(),
        vehicle_no: String(b.vehicle_no || '').trim().toUpperCase(),
        vehicle_type: String(b.vehicle_type || '').trim(),
        items,
        subtotal,
        discount,
        tax_percent: taxPercent,
        tax_amount: taxAmount,
        total,
        payment_method: b.payment_method,
        status: b.status,
        notes: String(b.notes || '').trim(),
        bill_date: b.bill_date,
      },
    },
    { new: true, runValidators: true },
  );
  if (!updated) return res.status(404).json({ error: 'Bill not found' });
  res.json(updated);
}));

app.patch('/api/bills/:id/status', wrap(async (req, res) => {
  const { status, payment_method } = req.body;
  const set = {};
  if (['Paid', 'Pending'].includes(status)) set.status = status;
  if (['Cash', 'UPI', 'Card'].includes(payment_method)) set.payment_method = payment_method;
  const bill = await Bill.findByIdAndUpdate(req.params.id, { $set: set }, { new: true });
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  res.json(bill);
}));

app.delete('/api/bills/:id', requireRole('admin'), wrap(async (req, res) => {
  await Bill.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

/* ---------------- Expenses ---------------- */
app.get('/api/expenses', wrap(async (req, res) => {
  const { from, to, category, q } = req.query;
  const filter = {};
  if (from || to) filter.expense_date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  if (category) filter.category = category;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { notes: rx }];
  }
  res.json(await Expense.find(filter).sort({ expense_date: -1, createdAt: -1 }).limit(2000));
}));

app.post('/api/expenses', wrap(async (req, res) => {
  const { title, category = 'Other', amount, payment_method = 'Cash', notes = '', expense_date } = req.body || {};
  if (!String(title || '').trim() || !(Number(amount) > 0)) return res.status(400).json({ error: 'Expense description and a positive amount are required' });
  if (!isValidDate(expense_date)) return res.status(400).json({ error: 'Enter a valid expense date' });
  res.json(await Expense.create({
    title, category, amount: round2(amount), payment_method, notes,
    expense_date,
  }));
}));

app.put('/api/expenses/:id', requireRole('admin'), wrap(async (req, res) => {
  const { title, category, amount, payment_method, notes, expense_date } = req.body || {};
  if (!String(title || '').trim() || !(Number(amount) > 0)) return res.status(400).json({ error: 'Expense description and a positive amount are required' });
  if (!isValidDate(expense_date)) return res.status(400).json({ error: 'Enter a valid expense date' });
  const doc = await Expense.findByIdAndUpdate(
    req.params.id,
    { title, category, amount: round2(amount), payment_method, notes: notes || '', expense_date },
    { new: true, runValidators: true },
  );
  if (!doc) return res.status(404).json({ error: 'Expense not found' });
  res.json(doc);
}));

app.delete('/api/expenses/:id', requireRole('admin'), wrap(async (req, res) => {
  await Expense.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

/* ---------------- Reports / Analytics ---------------- */
// Income only counts bills with status 'Paid'. Pending bills are tracked separately.
const dateRange = (field, from, to) => ({ [field]: { $gte: from, $lte: to } });
const ifPaid = (value, extra) => ({
  $sum: { $cond: [extra ? { $and: [{ $eq: ['$status', 'Paid'] }, extra] } : { $eq: ['$status', 'Paid'] }, value, 0] },
});

async function summary(from, to) {
  const [serviceRows, accessoryRows, expenseRows] = await Promise.all([
    Bill.aggregate([
      { $match: dateRange('bill_date', from, to) },
      {
        $group: {
          _id: null,
          income: ifPaid('$total'),
          paid_count: ifPaid(1),
          discounts: ifPaid('$discount'),
          cash: ifPaid('$total', { $eq: ['$payment_method', 'Cash'] }),
          upi: ifPaid('$total', { $eq: ['$payment_method', 'UPI'] }),
          card: ifPaid('$total', { $eq: ['$payment_method', 'Card'] }),
          pending: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, '$total', 0] } },
          pending_count: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
        },
      },
    ]),
    AccessorySale.aggregate([
      { $match: dateRange('bill_date', from, to) },
      {
        $group: {
          _id: null,
          income: ifPaid('$total'),
          paid_count: ifPaid(1),
          discounts: ifPaid('$discount'),
          cash: ifPaid('$total', { $eq: ['$payment_method', 'Cash'] }),
          upi: ifPaid('$total', { $eq: ['$payment_method', 'UPI'] }),
          card: ifPaid('$total', { $eq: ['$payment_method', 'Card'] }),
          pending: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, '$total', 0] } },
          pending_count: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, 1, 0] } },
        },
      },
    ]),
    Expense.aggregate([
      { $match: dateRange('expense_date', from, to) },
      { $group: { _id: null, expenses: { $sum: '$amount' }, expense_count: { $sum: 1 } } },
    ]),
  ]);
  const [i = {}] = serviceRows;
  const [a = {}] = accessoryRows;
  const [e = {}] = expenseRows;
  const serviceIncome = i.income || 0;
  const accessoryIncome = a.income || 0;
  const income = serviceIncome + accessoryIncome;
  const expenses = e.expenses || 0;
  const serviceBills = i.paid_count || 0;
  const accessoryBills = a.paid_count || 0;
  const bills = serviceBills + accessoryBills;
  return {
    from, to,
    income: round2(income),
    service_income: round2(serviceIncome),
    accessory_income: round2(accessoryIncome),
    expenses: round2(expenses),
    profit: round2(income - expenses),
    bills,
    service_bills: serviceBills,
    accessory_bills: accessoryBills,
    expense_count: e.expense_count || 0,
    pending: round2((i.pending || 0) + (a.pending || 0)),
    pending_count: (i.pending_count || 0) + (a.pending_count || 0),
    discounts: round2((i.discounts || 0) + (a.discounts || 0)),
    avg_bill: bills ? round2(income / bills) : 0,
    payments: {
      cash: round2((i.cash || 0) + (a.cash || 0)),
      upi: round2((i.upi || 0) + (a.upi || 0)),
      card: round2((i.card || 0) + (a.card || 0)),
    },
  };
}

// One row per calendar day in [from, to], zero-filled
async function daily(from, to) {
  const [b, a, e] = await Promise.all([
    Bill.aggregate([
      { $match: { ...dateRange('bill_date', from, to), status: 'Paid' } },
      { $group: { _id: '$bill_date', income: { $sum: '$total' }, bills: { $sum: 1 } } },
    ]),
    AccessorySale.aggregate([
      { $match: { ...dateRange('bill_date', from, to), status: 'Paid' } },
      { $group: { _id: '$bill_date', income: { $sum: '$total' }, bills: { $sum: 1 } } },
    ]),
    Expense.aggregate([
      { $match: dateRange('expense_date', from, to) },
      { $group: { _id: '$expense_date', expenses: { $sum: '$amount' } } },
    ]),
  ]);
  const serviceIncomeByDate = new Map(b.map((x) => [x._id, x]));
  const accessoryIncomeByDate = new Map(a.map((x) => [x._id, x]));
  const exp = new Map(e.map((x) => [x._id, x]));
  const out = [];
  for (let t = Date.parse(from + 'T00:00:00Z'), end = Date.parse(to + 'T00:00:00Z'); t <= end; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const service = serviceIncomeByDate.get(date);
    const accessory = accessoryIncomeByDate.get(date);
    const serviceIncome = round2(service?.income || 0);
    const accessoryIncome = round2(accessory?.income || 0);
    const income = round2(serviceIncome + accessoryIncome);
    const expenses = round2(exp.get(date)?.expenses || 0);
    const serviceBills = service?.bills || 0;
    const accessoryBills = accessory?.bills || 0;
    out.push({
      date,
      income,
      service_income: serviceIncome,
      accessory_income: accessoryIncome,
      expenses,
      bills: serviceBills + accessoryBills,
      service_bills: serviceBills,
      accessory_bills: accessoryBills,
      profit: round2(income - expenses),
    });
  }
  return out;
}

function topServices(from, to, limit = 8) {
  return Bill.aggregate([
    { $match: { ...dateRange('bill_date', from, to), status: 'Paid' } },
    { $unwind: '$items' },
    { $group: { _id: '$items.name', qty: { $sum: '$items.qty' }, revenue: { $sum: '$items.amount' } } },
    { $sort: { revenue: -1 } },
    { $limit: limit },
    { $project: { _id: 0, name: '$_id', qty: 1, revenue: { $round: ['$revenue', 2] } } },
  ]);
}

function topAccessories(from, to, limit = 8) {
  return AccessorySale.aggregate([
    { $match: { ...dateRange('bill_date', from, to), status: 'Paid' } },
    { $unwind: '$items' },
    { $group: { _id: '$items.name', qty: { $sum: '$items.qty' }, revenue: { $sum: '$items.amount' } } },
    { $sort: { revenue: -1 } },
    { $limit: limit },
    { $project: { _id: 0, name: '$_id', qty: 1, revenue: { $round: ['$revenue', 2] } } },
  ]);
}

function expenseByCategory(from, to) {
  return Expense.aggregate([
    { $match: dateRange('expense_date', from, to) },
    { $group: { _id: '$category', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { amount: -1 } },
    { $project: { _id: 0, category: '$_id', count: 1, amount: { $round: ['$amount', 2] } } },
  ]);
}

const monthBounds = (month) => {
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
};

app.get('/api/reports/summary', wrap(async (req, res) => {
  const t = today();
  res.json(await summary(req.query.from || t, req.query.to || t));
}));

app.get('/api/reports/range', wrap(async (req, res) => {
  const t = today();
  const from = req.query.from || t;
  const to = req.query.to || t;
  const [s, d, ts, ta, ec] = await Promise.all([
    summary(from, to), daily(from, to), topServices(from, to), topAccessories(from, to), expenseByCategory(from, to),
  ]);
  res.json({ summary: s, daily: d, topServices: ts, topAccessories: ta, expenseCategories: ec });
}));

app.get('/api/reports/daily', wrap(async (req, res) => {
  const date = req.query.date || today();
  const [s, bills, accessoryBills, expenses, ts, ta, ec] = await Promise.all([
    summary(date, date),
    Bill.find({ bill_date: date }).select('-items').sort({ createdAt: 1 }),
    AccessorySale.find({ bill_date: date }).select('-items').sort({ createdAt: 1 }),
    Expense.find({ expense_date: date }).sort({ createdAt: 1 }),
    topServices(date, date),
    topAccessories(date, date),
    expenseByCategory(date, date),
  ]);
  res.json({ date, summary: s, bills, accessoryBills, expenses, topServices: ts, topAccessories: ta, expenseCategories: ec });
}));

app.get('/api/reports/monthly', wrap(async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : today().slice(0, 7);
  const { from, to } = monthBounds(month);
  const [s, d, ts, ta, ec] = await Promise.all([
    summary(from, to), daily(from, to), topServices(from, to), topAccessories(from, to), expenseByCategory(from, to),
  ]);
  res.json({ month, from, to, summary: s, daily: d, topServices: ts, topAccessories: ta, expenseCategories: ec });
}));

app.get('/api/reports/yearly', wrap(async (req, res) => {
  const year = /^\d{4}$/.test(req.query.year || '') ? req.query.year : today().slice(0, 4);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [days, s, ts, ta] = await Promise.all([
    daily(from, to), summary(from, to), topServices(from, to), topAccessories(from, to),
  ]);
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${String(i + 1).padStart(2, '0')}`,
    income: 0, service_income: 0, accessory_income: 0,
    expenses: 0, bills: 0, service_bills: 0, accessory_bills: 0,
  }));
  for (const d of days) {
    const row = months[Number(d.date.slice(5, 7)) - 1];
    row.income += d.income;
    row.service_income += d.service_income;
    row.accessory_income += d.accessory_income;
    row.expenses += d.expenses;
    row.bills += d.bills;
    row.service_bills += d.service_bills;
    row.accessory_bills += d.accessory_bills;
  }
  months.forEach((r) => {
    r.income = round2(r.income);
    r.service_income = round2(r.service_income);
    r.accessory_income = round2(r.accessory_income);
    r.expenses = round2(r.expenses);
    r.profit = round2(r.income - r.expenses);
  });
  res.json({ year, months, summary: s, topServices: ts, topAccessories: ta });
}));

/* ---------------- User management ---------------- */
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

app.get('/api/users', requireRole('admin'), wrap(async (req, res) => {
  const users = await User.find().sort({ email: 1 });
  res.json(users.map(publicUser));
}));

app.post('/api/users', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body || {};
  const email = String(body.email || '').trim().toLowerCase();
  const { password, role = 'staff' } = body;
  if (!validEmail(email) || email.length > 254) return res.status(400).json({ error: 'Enter a valid email address' });
  if (!validatePassword(password)) return res.status(400).json({ error: 'Password must be at least 12 characters' });
  if (!['admin', 'staff'].includes(role)) return res.status(400).json({ error: 'Role must be admin or staff' });

  const user = await User.create({ email, password_hash: await hashPassword(password), role });
  res.status(201).json(publicUser(user));
}));

app.patch('/api/users/:id', requireRole('admin'), wrap(async (req, res) => {
  if (!isId(req.params.id)) return res.status(404).json({ error: 'User not found' });
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const body = req.body || {};
  const { role, active, password } = body;
  if (role === undefined && active === undefined && password === undefined) {
    return res.status(400).json({ error: 'Provide a role, active state, or password to update' });
  }
  if (role !== undefined && !['admin', 'staff'].includes(role)) {
    return res.status(400).json({ error: 'Role must be admin or staff' });
  }
  if (active !== undefined && typeof active !== 'boolean') {
    return res.status(400).json({ error: 'Active must be true or false' });
  }
  if (password !== undefined && !validatePassword(password)) {
    return res.status(400).json({ error: 'Password must be at least 12 characters' });
  }

  const nextRole = role === undefined ? user.role : role;
  const nextActive = active === undefined ? user.active : active;
  if (req.user.id === String(user._id) && (nextRole !== 'admin' || !nextActive)) {
    return res.status(400).json({ error: 'You cannot disable or demote your own account' });
  }
  if (user.role === 'admin' && user.active && (nextRole !== 'admin' || !nextActive)) {
    const otherActiveAdmins = await User.countDocuments({
      _id: { $ne: user._id },
      role: 'admin',
      active: true,
    });
    if (otherActiveAdmins === 0) {
      return res.status(400).json({ error: 'At least one active admin account must remain' });
    }
  }

  if (role !== undefined) user.role = role;
  if (active !== undefined) user.active = active;
  if (password !== undefined) {
    user.password_hash = await hashPassword(password);
    user.session_version += 1;
  }
  await user.save();
  res.json(publicUser(user));
}));

app.get('/api/health', (req, res) =>
  res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));

app.get('/', (req, res) =>
  res.json({ ok: true, service: 'GlowX Billing API', health: '/api/health' }));

// Serve the built frontend in production
const dist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  connect()
    .then(() => app.listen(PORT, () => console.log(`GlowX Billing running on http://localhost:${PORT}`)))
    .catch((error) => {
      console.error('Could not start GlowX Billing:', error.message);
      process.exitCode = 1;
    });
}

module.exports = app;
