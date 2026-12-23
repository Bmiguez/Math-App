import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

let server;
let base;

before(async () => {
  const { app } = createApp({ dbFile: ':memory:' });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const call = async (path, { method = 'POST', body, token } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

const session = (id, extra = {}) => ({
  id, startedAt: 1, endedAt: 2, level: 1, mode: 'timed', focusOp: null,
  total: 10, correct: 9, totalMs: 40000, byOp: { percent: { n: 10, correct: 9, ms: 40000 } }, ...extra,
});

test('register, login and persistent token', async () => {
  const bad = await call('/auth/register', { body: { email: 'x', password: '123' } });
  assert.equal(bad.status, 400);

  const reg = await call('/auth/register', { body: { email: 'Ana@Firma.com', password: 'segredo123' } });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.email, 'ana@firma.com');
  assert.equal(reg.body.profile.level, 1);

  const dup = await call('/auth/register', { body: { email: 'ana@firma.com', password: 'segredo123' } });
  assert.equal(dup.status, 409);

  const wrong = await call('/auth/login', { body: { email: 'ana@firma.com', password: 'errada123' } });
  assert.equal(wrong.status, 401);

  const login = await call('/auth/login', { body: { email: 'ana@firma.com', password: 'segredo123' } });
  assert.equal(login.status, 200);
  const me = await call('/me', { method: 'GET', token: login.body.token });
  assert.equal(me.body.user.email, 'ana@firma.com');

  await call('/auth/logout', { token: login.body.token });
  const after = await call('/me', { method: 'GET', token: login.body.token });
  assert.equal(after.status, 401);
});

test('sync is idempotent and merges profile', async () => {
  const { body: { token } } = await call('/auth/register', { body: { email: 'bia@firma.com', password: 'segredo123' } });
  const { body: { token: other } } = await call('/auth/register', { body: { email: 'caio@firma.com', password: 'segredo123' } });

  const r1 = await call('/sync', { token, body: { since: 0, sessions: [session('sess-0001'), session('sess-0002')], profile: { level: 3, weeklyGoal: 200, goalUpdatedAt: 10 } } });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.sessions.length, 2);
  assert.equal(r1.body.profile.level, 3);
  assert.equal(r1.body.profile.weeklyGoal, 200);

  // Re-sending the same sessions (lost ack) doesn't duplicate; lower level / older goal don't win.
  const r2 = await call('/sync', { token, body: { since: r1.body.cursor, sessions: [session('sess-0002'), session('sess-0003')], profile: { level: 2, weeklyGoal: 50, goalUpdatedAt: 5 } } });
  assert.deepEqual(r2.body.sessions.map((s) => s.id), ['sess-0003']);
  assert.equal(r2.body.profile.level, 3);
  assert.equal(r2.body.profile.weeklyGoal, 200);

  const all = await call('/sync', { token, body: { since: 0 } });
  assert.equal(all.body.sessions.length, 3);

  // Invalid sessions are rejected, and users are isolated from each other.
  const r3 = await call('/sync', { token: other, body: { sessions: [session('sess-0001'), session('bad', { level: 9 })] } });
  assert.deepEqual(r3.body.rejected, ['bad']);
  assert.equal(r3.body.sessions.length, 1);
  assert.equal(r3.body.profile.level, 1);
});

test('sync requires auth', async () => {
  const r = await call('/sync', { body: {} });
  assert.equal(r.status, 401);
});

test('the server accepts every operation the client can train', async () => {
  const { OPS } = await import('../../client/src/lib/generator.js');
  const reg = await call('/auth/register', { body: { email: 'ops@example.com', password: 'segredo123' } });
  const sessions = Object.keys(OPS).map((op, i) => ({
    id: `00000000-0000-4000-8000-00000000000${i}`, startedAt: 1, endedAt: 2, level: 1, mode: 'timed', focusOp: op,
    total: 1, correct: 1, totalMs: 1000, byOp: { [op]: { n: 1, correct: 1, ms: 1000 } },
  }));
  const res = await call('/sync', { token: reg.body.token, body: { sessions, since: 0 } });
  assert.deepEqual(res.body.rejected, []);
  assert.equal(res.body.sessions.length, sessions.length);
});
