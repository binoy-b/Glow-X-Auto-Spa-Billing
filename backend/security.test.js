const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SESSION_SECRET = 'test-session-secret-with-at-least-32-characters';

const { hashPassword, makeSession, readSession, requireRole, verifyPassword } = require('./security');

test('password hashes verify only the original password', async () => {
  const hash = await hashPassword('a-long-test-password');
  assert.equal(await verifyPassword('a-long-test-password', hash), true);
  assert.equal(await verifyPassword('a-different-password', hash), false);
  assert.equal(await verifyPassword('short', hash), false);
  await assert.rejects(() => hashPassword('short'));
});

test('signed sessions reject tampering', () => {
  const token = makeSession('user-id', 3);
  assert.deepEqual(readSession(token), { userId: 'user-id', version: 3 });
  assert.equal(readSession(`${token.slice(0, -1)}x`), null);
});

test('admin role guard denies staff', () => {
  let status;
  let body;
  let calledNext = false;
  const res = {
    status(code) { status = code; return this; },
    json(value) { body = value; return this; },
  };

  requireRole('admin')({ user: { role: 'staff' } }, res, () => { calledNext = true; });
  assert.equal(status, 403);
  assert.equal(body.error, 'You do not have permission to perform this action');
  assert.equal(calledNext, false);
});
