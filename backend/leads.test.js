const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('events');

process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';

const { Enquiry, Booking, User } = require('./models');
const { makeSession } = require('./security');
const app = require('./server');

test('website enquiries and bookings accept optional email and keep inboxes private', async (t) => {
  const originalEnquiryCreate = Enquiry.create;
  const originalEnquiryFind = Enquiry.find;
  const originalEnquiryFindByIdAndUpdate = Enquiry.findByIdAndUpdate;
  const originalBookingCreate = Booking.create;
  const originalBookingFind = Booking.find;
  const originalBookingFindByIdAndUpdate = Booking.findByIdAndUpdate;
  const originalUserFindById = User.findById;
  const user = {
    _id: '507f1f77bcf86cd799439011',
    email: 'staff@example.com',
    role: 'staff',
    active: true,
    session_version: 0,
  };
  Enquiry.create = async (fields) => ({ id: 'enquiry-id', ...fields });
  Enquiry.find = () => ({ sort: () => ({ limit: async () => [{ id: 'enquiry-id', name: 'A Customer', status: 'New' }] }) });
  Enquiry.findByIdAndUpdate = async (id, fields) => ({ id, name: 'A Customer', ...fields });
  Booking.create = async (fields) => ({ id: 'booking-id', ...fields });
  Booking.find = () => ({ sort: () => ({ limit: async () => [{ id: 'booking-id', name: 'A Customer', status: 'New' }] }) });
  Booking.findByIdAndUpdate = async (id, fields) => ({ id, name: 'A Customer', ...fields });
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    Enquiry.create = originalEnquiryCreate;
    Enquiry.find = originalEnquiryFind;
    Enquiry.findByIdAndUpdate = originalEnquiryFindByIdAndUpdate;
    Booking.create = originalBookingCreate;
    Booking.find = originalBookingFind;
    Booking.findByIdAndUpdate = originalBookingFindByIdAndUpdate;
    User.findById = originalUserFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const origin = `http://127.0.0.1:${server.address().port}`;
  const enquiryResponse = await fetch(`${origin}/api/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'A Customer',
      phone: '+91 98765 43210',
      subject: 'Detailing question',
      message: 'I would like to know more about your detailing service.',
    }),
  });
  assert.equal(enquiryResponse.status, 201);
  assert.equal((await enquiryResponse.json()).email, '');

  const bookingResponse = await fetch(`${origin}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'A Customer',
      phone: '+91 98765 43210',
      vehicle: 'Honda City',
      service: 'Full Wash',
      date: '2027-01-15',
      slot: '10:00 AM',
    }),
  });
  assert.equal(bookingResponse.status, 201);
  const booking = await bookingResponse.json();
  assert.equal(booking.email, '');
  assert.equal(booking.booking_date, '2027-01-15');

  const invalidEmailResponse = await fetch(`${origin}/api/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'A Customer',
      email: 'not-an-email',
      phone: '+91 98765 43210',
      subject: 'Question',
      message: 'I have a question about detailing.',
    }),
  });
  assert.equal(invalidEmailResponse.status, 400);

  const privateInboxResponse = await fetch(`${origin}/api/enquiries`);
  assert.equal(privateInboxResponse.status, 401);

  const cookie = `glowx_session=${makeSession(user._id, user.session_version)}`;
  const inboxResponse = await fetch(`${origin}/api/enquiries`, { headers: { Cookie: cookie } });
  assert.equal(inboxResponse.status, 200);
  assert.equal((await inboxResponse.json())[0].status, 'New');

  const updateResponse = await fetch(`${origin}/api/enquiries/enquiry-id/status`, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Contacted' }),
  });
  assert.equal(updateResponse.status, 200);
  assert.equal((await updateResponse.json()).status, 'Contacted');

  const bookingUpdateResponse = await fetch(`${origin}/api/bookings/booking-id/status`, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Confirmed' }),
  });
  assert.equal(bookingUpdateResponse.status, 200);
  assert.equal((await bookingUpdateResponse.json()).status, 'Confirmed');

  const preflight = await fetch(`${origin}/api/bookings`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:5173' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');
});
