const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('events');

process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';

const { AccessorySale, Bill, Counter, Expense, Product, User } = require('./models');
const { makeSession } = require('./security');
const app = require('./server');

test('accessory sales use current prices and decrement stock without overselling', async (t) => {
  const originals = {
    productFind: Product.find,
    productUpdateOne: Product.updateOne,
    saleCreate: AccessorySale.create,
    counterUpdate: Counter.findOneAndUpdate,
    userFindById: User.findById,
  };
  const productId = '507f1f77bcf86cd799439011';
  const stock = new Map([[productId, 5]]);
  const product = { _id: productId, name: 'Microfiber cloth', sku: 'CLOTH-1', price: 125, stock: 5, active: true };
  const user = {
    _id: '507f1f77bcf86cd799439012',
    email: 'staff@example.com',
    role: 'staff',
    active: true,
    session_version: 0,
  };
  let createdSales = 0;

  Product.find = async () => [{ ...product, stock: stock.get(productId) }];
  Product.updateOne = async (filter, update) => {
    const current = stock.get(String(filter._id));
    if (filter.stock?.$gte !== undefined && current < filter.stock.$gte) return { matchedCount: 0 };
    stock.set(String(filter._id), current + update.$inc.stock);
    return { matchedCount: 1 };
  };
  AccessorySale.create = async (sale) => {
    createdSales += 1;
    return { ...sale, id: 'sale-id', createdAt: new Date('2026-12-28T00:00:00.000Z') };
  };
  Counter.findOneAndUpdate = async () => ({ seq: 1 });
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    Object.assign(Product, { find: originals.productFind, updateOne: originals.productUpdateOne });
    AccessorySale.create = originals.saleCreate;
    Counter.findOneAndUpdate = originals.counterUpdate;
    User.findById = originals.userFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const origin = `http://127.0.0.1:${server.address().port}`;
  const cookie = `glowx_session=${makeSession(user._id, user.session_version)}`;
  const url = `${origin}/api/accessory-sales`;
  const body = {
    bill_date: '2026-12-28',
    customer_name: 'Customer',
    payment_method: 'Cash',
    status: 'Paid',
    items: [{ product_id: productId, qty: 2, price: 1 }],
  };
  const response = await fetch(url, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 201);
  const sale = await response.json();
  assert.equal(sale.items[0].price, 125);
  assert.equal(sale.items[0].amount, 250);
  assert.equal(sale.bill_no, 'GXA-20261228-001');
  assert.equal(stock.get(productId), 3);

  const oversell = await fetch(url, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, items: [{ product_id: productId, qty: 4 }] }),
  });
  assert.equal(oversell.status, 409);
  assert.equal(stock.get(productId), 3);
  assert.equal(createdSales, 1);
});

test('editing accessory bills adjusts stock by the quantity difference', async (t) => {
  const originals = {
    productFind: Product.find,
    productUpdateOne: Product.updateOne,
    saleFindById: AccessorySale.findById,
    saleFindOneAndUpdate: AccessorySale.findOneAndUpdate,
    userFindById: User.findById,
  };
  const productId = '507f1f77bcf86cd799439021';
  const saleId = '507f1f77bcf86cd799439022';
  const stock = new Map([[productId, 3]]);
  const product = { _id: productId, name: 'Microfiber cloth', sku: 'CLOTH-1', price: 125, active: true };
  const user = {
    _id: '507f1f77bcf86cd799439023',
    email: 'staff@example.com',
    role: 'staff',
    active: true,
    session_version: 0,
  };
  let version = 0;
  let currentSale = {
    id: saleId,
    _id: saleId,
    __v: 0,
    bill_no: 'GXA-20261228-001',
    bill_type: 'accessory',
    items: [{ product_id: productId, name: product.name, sku: product.sku, price: 125, qty: 2, amount: 250 }],
  };

  Product.find = async () => [{ ...product, stock: stock.get(productId) }];
  Product.updateOne = async (filter, update) => {
    const current = stock.get(String(filter._id));
    if (filter.stock?.$gte !== undefined && current < filter.stock.$gte) return { matchedCount: 0 };
    stock.set(String(filter._id), current + update.$inc.stock);
    return { matchedCount: 1 };
  };
  AccessorySale.findById = async () => ({ ...currentSale, items: currentSale.items });
  AccessorySale.findOneAndUpdate = async (filter, update) => {
    if (Number(filter.__v) !== version) return null;
    version += update.$inc.__v;
    currentSale = { ...currentSale, ...update.$set, __v: version };
    return currentSale;
  };
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    Product.find = originals.productFind;
    Product.updateOne = originals.productUpdateOne;
    AccessorySale.findById = originals.saleFindById;
    AccessorySale.findOneAndUpdate = originals.saleFindOneAndUpdate;
    User.findById = originals.userFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const url = `http://127.0.0.1:${server.address().port}/api/accessory-sales/${saleId}`;
  const cookie = `glowx_session=${makeSession(user._id, user.session_version)}`;
  const update = (qty) => fetch(url, {
    method: 'PUT',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer_name: 'Customer',
      bill_date: '2026-12-28',
      payment_method: 'Cash',
      status: 'Paid',
      discount: 0,
      tax_percent: 0,
      items: [{ product_id: productId, qty }],
    }),
  });

  const increased = await update(3);
  assert.equal(increased.status, 200);
  assert.equal(stock.get(productId), 2);
  assert.equal((await increased.json()).items[0].qty, 3);

  const reduced = await update(1);
  assert.equal(reduced.status, 200);
  assert.equal(stock.get(productId), 4);
  assert.equal((await reduced.json()).items[0].qty, 1);
});

test('billing, inventory, and expenses reject missing required fields', async (t) => {
  const originalUserFindById = User.findById;
  const user = {
    _id: '507f1f77bcf86cd799439031',
    email: 'staff@example.com',
    role: 'admin',
    active: true,
    session_version: 0,
  };
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    User.findById = originalUserFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const origin = `http://127.0.0.1:${server.address().port}/api`;
  const cookie = `glowx_session=${makeSession(user._id, user.session_version)}`;
  const post = (path, body) => fetch(`${origin}${path}`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const missingCustomer = await post('/bills', {
    vehicle_no: 'KL01AB1234',
    bill_date: '2026-12-28',
    items: [{ name: 'Wash', price: 100, qty: 1 }],
  });
  assert.equal(missingCustomer.status, 400);

  const missingVehicle = await post('/bills', {
    customer_name: 'Customer',
    bill_date: '2026-12-28',
    items: [{ name: 'Wash', price: 100, qty: 1 }],
  });
  assert.equal(missingVehicle.status, 400);

  const missingAccessoryDate = await post('/accessory-sales', {
    customer_name: 'Customer',
    payment_method: 'Cash',
    items: [{ product_id: '507f1f77bcf86cd799439032', qty: 1 }],
  });
  assert.equal(missingAccessoryDate.status, 400);

  const missingExpenseDate = await post('/expenses', { title: 'Shampoo', amount: 100 });
  assert.equal(missingExpenseDate.status, 400);

  const missingServicePrice = await post('/services', { name: 'Interior cleaning' });
  assert.equal(missingServicePrice.status, 400);

  const missingAccessoryCost = await post('/accessories', { name: 'Air freshener', price: 250, stock: 5 });
  assert.equal(missingAccessoryCost.status, 400);
});

test('report summary combines service and accessory revenue', async (t) => {
  const originals = {
    billAggregate: Bill.aggregate,
    accessoryAggregate: AccessorySale.aggregate,
    expenseAggregate: Expense.aggregate,
    userFindById: User.findById,
  };
  const user = {
    _id: '507f1f77bcf86cd799439041',
    email: 'staff@example.com',
    role: 'staff',
    active: true,
    session_version: 0,
  };
  Bill.aggregate = async () => [{
    income: 100, paid_count: 1, discounts: 5, cash: 100, upi: 0, card: 0, pending: 25, pending_count: 1,
  }];
  AccessorySale.aggregate = async () => [{
    income: 200, paid_count: 2, discounts: 10, cash: 0, upi: 150, card: 50, pending: 30, pending_count: 1,
  }];
  Expense.aggregate = async () => [{ expenses: 40, expense_count: 1 }];
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    Bill.aggregate = originals.billAggregate;
    AccessorySale.aggregate = originals.accessoryAggregate;
    Expense.aggregate = originals.expenseAggregate;
    User.findById = originals.userFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const cookie = `glowx_session=${makeSession(user._id, user.session_version)}`;
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/reports/summary?from=2026-12-28&to=2026-12-28`, {
    headers: { Cookie: cookie },
  });
  assert.equal(response.status, 200);
  const report = await response.json();
  assert.equal(report.service_income, 100);
  assert.equal(report.accessory_income, 200);
  assert.equal(report.income, 300);
  assert.equal(report.service_bills, 1);
  assert.equal(report.accessory_bills, 2);
  assert.equal(report.bills, 3);
  assert.equal(report.profit, 260);
  assert.deepEqual(report.payments, { cash: 100, upi: 150, card: 50 });
  assert.equal(report.pending, 55);
});
