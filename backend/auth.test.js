const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';

const { once } = require('events');
const { User } = require('./models');
const { hashPassword } = require('./security');
const app = require('./server');

test('login cookie authenticates API requests and staff cannot manage users', async (t) => {
  const originalFindOne = User.findOne;
  const originalFindById = User.findById;
  const password_hash = await hashPassword('a-long-test-password');
  const user = {
    _id: '507f1f77bcf86cd799439011',
    email: 'staff@example.com',
    role: 'staff',
    active: true,
    session_version: 0,
    password_hash,
  };
  User.findOne = () => ({ select: async () => user });
  User.findById = () => ({ select: async () => user });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    User.findOne = originalFindOne;
    User.findById = originalFindById;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const origin = `http://127.0.0.1:${server.address().port}`;
  const unauthenticated = await fetch(`${origin}/api/users`);
  assert.equal(unauthenticated.status, 401);

  const login = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: 'a-long-test-password' }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];

  const currentUser = await fetch(`${origin}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(currentUser.status, 200);
  assert.equal((await currentUser.json()).user.role, 'staff');

  const forbidden = await fetch(`${origin}/api/users`, { headers: { Cookie: cookie } });
  assert.equal(forbidden.status, 403);
});
