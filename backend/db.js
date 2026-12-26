require('dotenv').config();
const mongoose = require('mongoose');
const { Service, Setting } = require('./models');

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
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('\n✖ MONGODB_URI is not set.\n  Copy backend/.env.example to backend/.env and paste your MongoDB Atlas connection string.\n');
    process.exit(1);
  }
  try {
    await mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || 'glowx_billing',
      serverSelectionTimeoutMS: 10000,
    });
  } catch (e) {
    console.error('\n✖ Could not connect to MongoDB:', e.message);
    console.error('  Check: (1) username/password in the URI, (2) Atlas → Network Access allows your IP, (3) the cluster is running.\n');
    process.exit(1);
  }
  console.log(`✔ Connected to MongoDB (database: ${mongoose.connection.name})`);

  // Make sure indexes exist, then seed defaults (only if missing)
  await Promise.all([Service.init(), Setting.init(), require('./models').Bill.init(), require('./models').Expense.init()]);
  await Setting.bulkWrite(
    Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({
      updateOne: { filter: { key }, update: { $setOnInsert: { key, value } }, upsert: true },
    })),
  );
  if ((await Service.countDocuments()) === 0) {
    await Service.insertMany(DEFAULT_SERVICES.map(([name, category, price]) => ({ name, category, price })));
  }
}

module.exports = { connect };
