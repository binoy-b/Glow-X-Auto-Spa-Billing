const { Enquiry, Booking } = require('../models');

const text = (value) => typeof value === 'string' ? value.trim() : '';
const validEmail = (email) => !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPhone = (phone) => /^[+\d][\d\s()-]{6,}$/.test(phone);
const validDate = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};

function validateContact(body) {
  const fields = {
    name: text(body.name),
    email: text(body.email).toLowerCase(),
    phone: text(body.phone),
    subject: text(body.subject),
    message: text(body.message),
  };
  if (!fields.name || fields.name.length > 100) return { error: 'Name is required and must be at most 100 characters' };
  if (!validEmail(fields.email) || fields.email.length > 254) return { error: 'Enter a valid email address' };
  if (!validPhone(fields.phone) || fields.phone.length > 32) return { error: 'Enter a valid phone number' };
  if (!fields.subject || fields.subject.length > 160) return { error: 'Subject is required and must be at most 160 characters' };
  if (fields.message.length < 10 || fields.message.length > 3000) return { error: 'Message must be between 10 and 3000 characters' };
  return { fields };
}

function validateBooking(body) {
  const fields = {
    name: text(body.name),
    email: text(body.email).toLowerCase(),
    phone: text(body.phone),
    vehicle: text(body.vehicle),
    service: text(body.service),
    booking_date: text(body.date),
    time_slot: text(body.slot),
    notes: text(body.notes),
  };
  if (!fields.name || fields.name.length > 100) return { error: 'Name is required and must be at most 100 characters' };
  if (!validEmail(fields.email) || fields.email.length > 254) return { error: 'Enter a valid email address' };
  if (!validPhone(fields.phone) || fields.phone.length > 32) return { error: 'Enter a valid phone number' };
  if (!fields.vehicle || fields.vehicle.length > 160) return { error: 'Vehicle is required and must be at most 160 characters' };
  if (!fields.service || fields.service.length > 160) return { error: 'Service is required and must be at most 160 characters' };
  if (!validDate(fields.booking_date)) return { error: 'Enter a valid booking date' };
  if (!fields.time_slot || fields.time_slot.length > 40) return { error: 'Time slot is required' };
  if (fields.notes.length > 3000) return { error: 'Notes must be at most 3000 characters' };
  return { fields };
}

function listFilter(query, statuses) {
  const filter = {};
  if (statuses.includes(query.status)) filter.status = query.status;
  if (query.q) {
    const q = String(query.q).slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(q, 'i');
    filter.$or = ['name', 'email', 'phone'].map((field) => ({ [field]: regex }));
  }
  return filter;
}

async function createEnquiry(req, res) {
  const { fields, error } = validateContact(req.body || {});
  if (error) return res.status(400).json({ error });
  const enquiry = await Enquiry.create(fields);
  return res.status(201).json(enquiry);
}

async function listEnquiries(req, res) {
  const filter = listFilter(req.query, ['New', 'Contacted', 'Resolved']);
  return res.json(await Enquiry.find(filter).sort({ createdAt: -1 }).limit(1000));
}

async function updateEnquiryStatus(req, res) {
  const { status } = req.body || {};
  if (!['New', 'Contacted', 'Resolved'].includes(status)) {
    return res.status(400).json({ error: 'Status must be New, Contacted, or Resolved' });
  }
  const enquiry = await Enquiry.findByIdAndUpdate(req.params.id, { status }, { new: true, runValidators: true });
  if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });
  return res.json(enquiry);
}

async function createBooking(req, res) {
  const { fields, error } = validateBooking(req.body || {});
  if (error) return res.status(400).json({ error });
  const booking = await Booking.create(fields);
  return res.status(201).json(booking);
}

async function listBookings(req, res) {
  const filter = listFilter(req.query, ['New', 'Confirmed', 'Completed', 'Cancelled']);
  return res.json(await Booking.find(filter).sort({ booking_date: -1, createdAt: -1 }).limit(1000));
}

async function updateBookingStatus(req, res) {
  const { status } = req.body || {};
  if (!['New', 'Confirmed', 'Completed', 'Cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Status must be New, Confirmed, Completed, or Cancelled' });
  }
  const booking = await Booking.findByIdAndUpdate(req.params.id, { status }, { new: true, runValidators: true });
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  return res.json(booking);
}

module.exports = {
  createEnquiry,
  listEnquiries,
  updateEnquiryStatus,
  createBooking,
  listBookings,
  updateBookingStatus,
};
