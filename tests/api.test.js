import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDatabase } from '../src/db.js';
import { ensureDemoAccount } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { getCurrentIST } from '../src/time.js';

function startTestServer() {
  const db = openDatabase(':memory:');
  ensureDemoAccount(db);
  const app = createApp(db);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        db,
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`
      });
    });
  });
}

async function request(baseUrl, path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: nextCookie, setCookie };
}

test('Auth, CRUD, isolation, categories, budgets, and demo dataset', async (t) => {
  const { db, server, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  // 1. Unauthenticated access blocked
  const unauth = await request(baseUrl, '/api/transactions');
  assert.equal(unauth.status, 401);

  // 2. Demo account login and presentation figures
  const demoLogin = await request(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: 'demo@personalfinance.local', password: 'DemoPass123!' }
  });
  assert.equal(demoLogin.status, 200);
  assert.ok(demoLogin.setCookie.includes('HttpOnly'));

  const demoJan = await request(baseUrl, '/api/summary/monthly?year=2026&monthIndex=0', {
    cookie: demoLogin.cookie
  });
  assert.equal(demoJan.status, 200);
  assert.equal(demoJan.data.income, 50000);
  assert.equal(demoJan.data.expenses, 35000);
  assert.equal(demoJan.data.balance, 15000);
  assert.equal(demoJan.data.topCategory, 'Groceries');
  assert.equal(demoJan.data.topCategoryAmount, 12000);
  assert.equal(demoJan.data.budgetLimit, 40000);

  const demoYear = await request(baseUrl, '/api/summary/yearly?year=2026', {
    cookie: demoLogin.cookie
  });
  assert.equal(demoYear.status, 200);
  assert.equal(demoYear.data.totalExpenses, 440000);
  assert.equal(demoYear.data.highestMonthIndex, 9);
  assert.equal(demoYear.data.highestMonthValue, 45000);

  // 3. Register User A and verify password hashing + starter categories
  const regA = await request(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'User A', email: 'usera@example.com', password: 'Password123' }
  });
  assert.equal(regA.status, 201);
  const rawUserA = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('usera@example.com');
  assert.notEqual(rawUserA.password_hash, 'Password123');
  assert.ok(rawUserA.password_hash.startsWith('$2'));

  // Duplicate email rejected
  const dupReg = await request(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'User A2', email: 'usera@example.com', password: 'Password123' }
  });
  assert.equal(dupReg.status, 409);

  // 4. Create transaction with optional empty note + invalid input rejection
  const badTx = await request(baseUrl, '/api/transactions', {
    method: 'POST',
    cookie: regA.cookie,
    body: { type: 'expense', amount: -50, date: '2026-02-10', category: 'Food' }
  });
  assert.equal(badTx.status, 400);

  const tx1 = await request(baseUrl, '/api/transactions', {
    method: 'POST',
    cookie: regA.cookie,
    body: { type: 'expense', amount: 1500, date: '2026-02-10', time: '14:25', category: 'Food', note: '' }
  });
  assert.equal(tx1.status, 201);
  assert.equal(tx1.data.transaction.date, '2026-02-10');
  assert.equal(tx1.data.transaction.time, '14:25');
  const txId = tx1.data.transaction.id;

  // Transaction without date/time defaults automatically to current IST
  const istExpected = getCurrentIST();
  const txAutoIst = await request(baseUrl, '/api/transactions', {
    method: 'POST',
    cookie: regA.cookie,
    body: { type: 'expense', amount: 300, category: 'Food' }
  });
  assert.equal(txAutoIst.status, 201);
  assert.match(txAutoIst.data.transaction.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(txAutoIst.data.transaction.time, /^([01]\d|2[0-3]):[0-5]\d$/);
  assert.equal(txAutoIst.data.transaction.date, istExpected.date);
  await request(baseUrl, `/api/transactions/${txAutoIst.data.transaction.id}`, {
    method: 'DELETE',
    cookie: regA.cookie
  });

  // Update transaction
  const txUpd = await request(baseUrl, `/api/transactions/${txId}`, {
    method: 'PUT',
    cookie: regA.cookie,
    body: { type: 'expense', amount: 2200, date: '2026-02-10', category: 'Food', note: 'Dinner' }
  });
  assert.equal(txUpd.status, 200);
  assert.equal(txUpd.data.transaction.amount, 2200);

  // 5. Category rename propagates to User A's transactions
  const catsA = await request(baseUrl, '/api/categories', { cookie: regA.cookie });
  const foodCat = catsA.data.categories.find((c) => c.name === 'Food' && c.type === 'expense');
  assert.ok(foodCat);
  const renameRes = await request(baseUrl, `/api/categories/${foodCat.id}`, {
    method: 'PUT',
    cookie: regA.cookie,
    body: { name: 'Meals' }
  });
  assert.equal(renameRes.status, 200);

  const listA = await request(baseUrl, '/api/transactions', { cookie: regA.cookie });
  assert.equal(listA.data.transactions[0].category, 'Meals');

  // 6. Monthly budget limit CRUD
  const setBudget = await request(baseUrl, '/api/budgets', {
    method: 'PUT',
    cookie: regA.cookie,
    body: { monthKey: '2026-02', limitAmount: 2000 }
  });
  assert.equal(setBudget.status, 200);

  const febSummary = await request(baseUrl, '/api/summary/monthly?year=2026&monthIndex=1', {
    cookie: regA.cookie
  });
  assert.equal(febSummary.data.expenses, 2200);
  assert.equal(febSummary.data.budgetLimit, 2000);

  // 7. Tenant isolation: User B cannot read/update/delete User A's transaction
  const regB = await request(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: { name: 'User B', email: 'userb@example.com', password: 'Password123' }
  });
  assert.equal(regB.status, 201);

  const listB = await request(baseUrl, '/api/transactions', { cookie: regB.cookie });
  assert.equal(listB.data.total, 0);

  const delFromB = await request(baseUrl, `/api/transactions/${txId}`, {
    method: 'DELETE',
    cookie: regB.cookie
  });
  assert.equal(delFromB.status, 404);

  // 8. User A deletes own transaction and logs out
  const delFromA = await request(baseUrl, `/api/transactions/${txId}`, {
    method: 'DELETE',
    cookie: regA.cookie
  });
  assert.equal(delFromA.status, 200);

  const logoutA = await request(baseUrl, '/api/auth/logout', {
    method: 'POST',
    cookie: regA.cookie
  });
  assert.equal(logoutA.status, 200);

  const meAfterLogout = await request(baseUrl, '/api/auth/me', { cookie: regA.cookie });
  assert.equal(meAfterLogout.status, 401);
});

test('getCurrentIST accurately converts UTC across midnight to IST (UTC+05:30)', () => {
  const utcEvening = new Date('2026-12-30T19:00:00Z');
  const ist = getCurrentIST(utcEvening);
  assert.equal(ist.date, '2026-12-31');
  assert.equal(ist.time, '00:30');
});
