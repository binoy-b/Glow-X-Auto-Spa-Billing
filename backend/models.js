const mongoose = require('mongoose');
const { Schema } = mongoose;

// Expose Mongo's _id as a string `id` so the frontend API contract stays the same.
const toJSON = {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

const Service = mongoose.model(
  'Service',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      category: { type: String, default: 'Wash' },
      price: { type: Number, default: 0, min: 0 },
      active: { type: Boolean, default: true },
    },
    { toJSON },
  ),
);

const Product = mongoose.model(
  'Product',
  new Schema(
    {
      name: { type: String, required: true, trim: true, maxlength: 160 },
      sku: { type: String, trim: true, uppercase: true, maxlength: 40 },
      category: { type: String, default: 'Accessories', trim: true, maxlength: 80 },
      description: { type: String, default: '', trim: true, maxlength: 1000 },
      price: { type: Number, required: true, min: 0 },
      cost: { type: Number, default: 0, min: 0 },
      stock: { type: Number, required: true, min: 0, validate: Number.isInteger },
      active: { type: Boolean, default: true },
    },
    { toJSON, timestamps: true },
  ),
);
Product.schema.index({ sku: 1 }, { unique: true, sparse: true });

const accessorySaleItemSchema = new Schema(
  {
    product_id: { type: String, required: true },
    sku: { type: String, default: '' },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    qty: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true },
  },
  { toJSON },
);

const AccessorySale = mongoose.model(
  'AccessorySale',
  new Schema(
    {
      bill_no: { type: String, required: true, unique: true },
      bill_type: { type: String, default: 'accessory' },
      customer_name: { type: String, default: '' },
      customer_phone: { type: String, default: '' },
      items: [accessorySaleItemSchema],
      subtotal: { type: Number, default: 0 },
      discount: { type: Number, default: 0 },
      tax_percent: { type: Number, default: 0 },
      tax_amount: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      payment_method: { type: String, enum: ['Cash', 'UPI', 'Card'], default: 'Cash' },
      status: { type: String, enum: ['Paid', 'Pending'], default: 'Paid' },
      notes: { type: String, default: '' },
      bill_date: { type: String, required: true, index: true },
    },
    { toJSON, timestamps: true },
  ),
);

const itemSchema = new Schema(
  {
    service_id: { type: String, default: null },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    qty: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true },
  },
  { toJSON },
);

const Bill = mongoose.model(
  'Bill',
  new Schema(
    {
      bill_no: { type: String, required: true, unique: true },
      customer_name: { type: String, default: '' },
      customer_phone: { type: String, default: '' },
      vehicle_no: { type: String, default: '' },
      vehicle_type: { type: String, default: '' },
      items: [itemSchema],
      subtotal: { type: Number, default: 0 },
      discount: { type: Number, default: 0 },
      tax_percent: { type: Number, default: 0 },
      tax_amount: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      payment_method: { type: String, enum: ['Cash', 'UPI', 'Card'], default: 'Cash' },
      status: { type: String, enum: ['Paid', 'Pending'], default: 'Paid' },
      notes: { type: String, default: '' },
      bill_date: { type: String, required: true, index: true }, // YYYY-MM-DD
    },
    { toJSON, timestamps: true },
  ),
);

const Expense = mongoose.model(
  'Expense',
  new Schema(
    {
      title: { type: String, required: true, trim: true },
      category: { type: String, default: 'Other' },
      amount: { type: Number, required: true, min: 0 },
      payment_method: { type: String, default: 'Cash' },
      notes: { type: String, default: '' },
      expense_date: { type: String, required: true, index: true }, // YYYY-MM-DD
    },
    { toJSON, timestamps: true },
  ),
);

const Enquiry = mongoose.model(
  'Enquiry',
  new Schema(
    {
      name: { type: String, required: true, trim: true, maxlength: 100 },
      email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
      phone: { type: String, required: true, trim: true, maxlength: 32 },
      subject: { type: String, required: true, trim: true, maxlength: 160 },
      message: { type: String, required: true, trim: true, maxlength: 3000 },
      status: { type: String, enum: ['New', 'Contacted', 'Resolved'], default: 'New' },
    },
    { toJSON, timestamps: true },
  ),
);

const Booking = mongoose.model(
  'Booking',
  new Schema(
    {
      name: { type: String, required: true, trim: true, maxlength: 100 },
      email: { type: String, default: '', trim: true, lowercase: true, maxlength: 254 },
      phone: { type: String, required: true, trim: true, maxlength: 32 },
      vehicle: { type: String, required: true, trim: true, maxlength: 160 },
      service: { type: String, required: true, trim: true, maxlength: 160 },
      booking_date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
      time_slot: { type: String, required: true, trim: true, maxlength: 40 },
      notes: { type: String, default: '', trim: true, maxlength: 3000 },
      status: { type: String, enum: ['New', 'Confirmed', 'Completed', 'Cancelled'], default: 'New' },
    },
    { toJSON, timestamps: true },
  ),
);

const Setting = mongoose.model(
  'Setting',
  new Schema({ key: { type: String, required: true, unique: true }, value: { type: String, default: '' } }),
);

// Atomic per-day counter used for bill numbers (GX-YYYYMMDD-001)
const Counter = mongoose.model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));

const User = mongoose.model(
  'User',
  new Schema(
    {
      email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
      password_hash: { type: String, required: true, select: false },
      role: { type: String, enum: ['admin', 'staff'], default: 'staff', required: true },
      active: { type: Boolean, default: true },
      session_version: { type: Number, default: 0 },
    },
    {
      timestamps: true,
      toJSON: {
        ...toJSON,
        transform: (_doc, ret) => {
          toJSON.transform(_doc, ret);
          delete ret.password_hash;
        },
      },
    },
  ),
);

module.exports = { Service, Product, AccessorySale, Bill, Expense, Enquiry, Booking, Setting, Counter, User };
