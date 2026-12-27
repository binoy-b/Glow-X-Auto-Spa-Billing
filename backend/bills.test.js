const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('events');

process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';

const { Bill, User } = require('./models');
const { makeSession } = require('./security');
const app = require('./server');

test('editing a bill recalculates amounts and rejects invalid items', async (t) => {
  const originalUpdate = Bill.findByIdAndUpdate;
  const originalUserFindById = User.findById;
  const user = {
    _id: '507f1f77bcf86cd799439011',
    email: 'staff@example.com',
    role: 'staff',
    active: true,
    session_version: 0,
  };
  let updateCalls = 0;
  Bill.findByIdAndUpdate = async (id, update) => {
    updateCalls += 1;
    return {
      id,
      bill_no: 'GX-20261227-001',
      ...update.$set,
      items: update.$set.items.map((item, index) => ({ ...item, id: `item-${index}` })),
    };
  };
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    Bill.findByIdAndUpdate = originalUpdate;
    User.findById = originalUserFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const origin = `http://127.0.0.1:${server.address().port}`;
  const cookie = `glowx_session=${makeSession(user._id, user.session_version)}`;
  const url = `${origin}/api/bills/507f1f77bcf86cd799439012`;
  const validBill = {
    bill_date: '2026-12-27',
    customer_name: 'Customer',
    customer_phone: '9876543210',
    vehicle_no: 'kl 01 ab 1234',
    vehicle_type: 'Sedan',
    items: [{ name: 'Foam wash', price: 100, qty: 2 }],
    discount: 10,
    tax_percent: 10,
    payment_method: 'UPI',
    status: 'Paid',
  };

  const response = await fetch(url, {
    method: 'PUT',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(validBill),
  });
  assert.equal(response.status, 200);
  const updated = await response.json();
  assert.equal(updated.bill_no, 'GX-20261227-001');
  assert.equal(updated.vehicle_no, 'KL 01 AB 1234');
  assert.equal(updated.items[0].amount, 200);
  assert.equal(updated.subtotal, 200);
  assert.equal(updated.tax_amount, 19);
  assert.equal(updated.total, 209);

  const invalidResponse = await fetch(url, {
    method: 'PUT',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...validBill, items: [{ name: 'Invalid quantity', price: 100, qty: 1.5 }] }),
  });
  assert.equal(invalidResponse.status, 400);
  assert.equal(updateCalls, 1);
});
