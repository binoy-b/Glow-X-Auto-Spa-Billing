require('dotenv').config();
const mongoose = require('mongoose');
const { Service, Product, AccessorySale, Setting, User, Bill, Expense, Enquiry, Booking } = require('./models');
const { hashPassword, sessionSecret } = require('./security');

const DEFAULT_SETTINGS = {
  business_name: 'Glow X Auto Spa',
  tagline: 'Premium Car Wash & Detailing',
  address: 'Thiruvananthapuram, Kerala',
  phone: '',
  email: '',
  gstin: '',
  tax_percent: '0',
  currency: '₹',
  invoice_footer: 'Thank you for choosing Glow X Auto Spa! Drive clean, drive happy.',
};

const DEFAULT_SERVICES = [
  ['Basic Exterior Wash', 'Wash', 300],
  ['Foam Wash', 'Wash', 500],
  ['Interior Vacuum Cleaning', 'Interior', 250],
  ['Full Body Wash + Vacuum', 'Package', 700],
  ['Underbody Wash', 'Wash', 400],
  ['Engine Bay Cleaning', 'Detailing', 600],
  ['Wax Polish', 'Detailing', 1200],
  ['Ceramic Coating (Basic)', 'Coating', 8000],
  ['Interior Deep Cleaning', 'Interior', 2500],
  ['Headlight Restoration', 'Detailing', 800],
];

async function connect() {
  sessionSecret();
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Configure it in the deployment environment.');
  }
  try {
    await mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || 'glowx_billing',
      serverSelectionTimeoutMS: 10000,
    });
  } catch (e) {
    throw new Error(`Could not connect to MongoDB: ${e.message}`);
  }
  console.log(`✔ Connected to MongoDB (database: ${mongoose.connection.name})`);

  // Make sure indexes exist, then seed defaults (only if missing)
  await Promise.all([
    Service.init(),
    Product.init(),
    AccessorySale.init(),
    Setting.init(),
    Bill.init(),
    Expense.init(),
    Enquiry.init(),
    Booking.init(),
    User.init(),
  ]);
  await Setting.bulkWrite(
    Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({
      updateOne: { filter: { key }, update: { $setOnInsert: { key, value } }, upsert: true },
    })),
  );
  if ((await Service.countDocuments()) === 0) {
    await Service.insertMany(DEFAULT_SERVICES.map(([name, category, price]) => ({ name, category, price })));
  }

  if (!(await User.exists({ role: 'admin', active: true }))) {
    const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 12 || password.length > 256) {
      throw new Error('No active admin exists. Set a valid ADMIN_EMAIL and an ADMIN_PASSWORD between 12 and 256 characters to bootstrap one.');
    }
    const password_hash = await hashPassword(password);
    await User.updateOne(
      { email },
      { $setOnInsert: { email, password_hash, role: 'admin', active: true } },
      { upsert: true },
    );
    if (!(await User.exists({ email, role: 'admin', active: true }))) {
      throw new Error('ADMIN_EMAIL already belongs to a non-admin or inactive user.');
    }
  }
}

module.exports = { connect };
