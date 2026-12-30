import express from 'express';
import { validatePositiveInt, validateTransactionInput } from '../validators.js';

function padMonth(monthIndex) {
  return String(monthIndex + 1).padStart(2, '0');
}

export function createTransactionsRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const userId = req.user.id;
    const conditions = ['user_id = ?'];
    const params = [userId];

    if (req.query.year && /^\d{4}$/.test(String(req.query.year))) {
      conditions.push("substr(date, 1, 4) = ?");
      params.push(String(req.query.year));
    }

    if (req.query.monthIndex !== undefined && req.query.monthIndex !== 'all') {
      const idx = Number(req.query.monthIndex);
      if (Number.isInteger(idx) && idx >= 0 && idx <= 11) {
        conditions.push("substr(date, 6, 2) = ?");
        params.push(padMonth(idx));
      }
    }

    if (req.query.type === 'income' || req.query.type === 'expense') {
      conditions.push('type = ?');
      params.push(req.query.type);
    }

    if (req.query.category && req.query.category !== 'all') {
      conditions.push('category = ?');
      params.push(String(req.query.category));
    }

    if (req.query.q && String(req.query.q).trim() !== '') {
      const like = `%${String(req.query.q).trim()}%`;
      conditions.push('(note LIKE ? OR category LIKE ?)');
      params.push(like, like);
    }

    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(200, Math.max(1, Number.parseInt(String(req.query.limit || '50'), 10) || 50));
    const offset = (page - 1) * limit;

    const whereSql = conditions.join(' AND ');
    const countRow = db.prepare(`SELECT COUNT(*) AS total FROM transactions WHERE ${whereSql}`).get(...params);
    const rows = db.prepare(
      `SELECT id, type, amount, date, time, category, note
       FROM transactions
       WHERE ${whereSql}
       ORDER BY date DESC, time DESC, id DESC
       LIMIT ? OFFSET ?`
    ).all(...params, limit, offset);

    const yearRows = db.prepare(
      'SELECT DISTINCT CAST(substr(date, 1, 4) AS INTEGER) AS yr FROM transactions WHERE user_id = ? ORDER BY yr DESC'
    ).all(userId);
    const years = yearRows.map((r) => r.yr);
    if (years.length === 0) years.push(new Date().getFullYear());

    return res.json({
      transactions: rows,
      total: countRow.total,
      page,
      limit,
      years
    });
  });

  router.post('/', (req, res) => {
    const parsed = validateTransactionInput(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const { type, amount, date, time, category, note } = parsed.value;
    const result = db.prepare(
      'INSERT INTO transactions (user_id, type, amount, date, time, category, note) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(req.user.id, type, amount, date, time, category, note);

    const created = db.prepare(
      'SELECT id, type, amount, date, time, category, note FROM transactions WHERE id = ?'
    ).get(Number(result.lastInsertRowid));

    return res.status(201).json({ transaction: created });
  });

  router.put('/:id', (req, res) => {
    const id = validatePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid transaction ID.' });

    const parsed = validateTransactionInput(req.body);
    if (parsed.error) {
      return res.status(400).json({ error: parsed.error });
    }

    const { type, amount, date, time, category, note } = parsed.value;
    const result = db.prepare(
      `UPDATE transactions
       SET type = ?, amount = ?, date = ?, time = ?, category = ?, note = ?
       WHERE id = ? AND user_id = ?`
    ).run(type, amount, date, time, category, note, id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    const updated = db.prepare(
      'SELECT id, type, amount, date, time, category, note FROM transactions WHERE id = ?'
    ).get(id);

    return res.json({ transaction: updated });
  });

  router.delete('/:id', (req, res) => {
    const id = validatePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid transaction ID.' });

    const result = db.prepare(
      'DELETE FROM transactions WHERE id = ? AND user_id = ?'
    ).run(id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }

    return res.json({ ok: true });
  });

  return router;
}

export function createSummaryRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/monthly', (req, res) => {
    const year = Number.parseInt(String(req.query.year || new Date().getFullYear()), 10);
    const monthIndex = Number.parseInt(String(req.query.monthIndex ?? '0'), 10);
    if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
      return res.status(400).json({ error: 'Invalid year or monthIndex.' });
    }

    const monthKey = `${year}-${padMonth(monthIndex)}`;
    const items = db.prepare(
      `SELECT id, type, amount, date, time, category, note
       FROM transactions
       WHERE user_id = ? AND substr(date, 1, 7) = ?
       ORDER BY date DESC, time DESC, id DESC`
    ).all(req.user.id, monthKey);

    let income = 0;
    let expenses = 0;
    const categoryTotals = {};
    for (const tx of items) {
      if (tx.type === 'income') {
        income += tx.amount;
      } else {
        expenses += tx.amount;
        categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + tx.amount;
      }
    }

    let topCategory = null;
    let topCategoryAmount = 0;
    for (const [cat, amt] of Object.entries(categoryTotals)) {
      if (amt > topCategoryAmount) {
        topCategory = cat;
        topCategoryAmount = amt;
      }
    }

    const budgetRow = db.prepare(
      'SELECT limit_amount FROM monthly_budgets WHERE user_id = ? AND month_key = ?'
    ).get(req.user.id, monthKey);

    return res.json({
      year,
      monthIndex,
      monthKey,
      income,
      expenses,
      balance: income - expenses,
      categoryTotals,
      topCategory,
      topCategoryAmount,
      budgetLimit: budgetRow ? budgetRow.limit_amount : null,
      items
    });
  });

  router.get('/yearly', (req, res) => {
    const year = Number.parseInt(String(req.query.year || new Date().getFullYear()), 10);
    if (!Number.isInteger(year)) {
      return res.status(400).json({ error: 'Invalid year.' });
    }

    const rows = db.prepare(
      `SELECT CAST(substr(date, 6, 2) AS INTEGER) AS month_num, type, SUM(amount) AS total
       FROM transactions
       WHERE user_id = ? AND substr(date, 1, 4) = ?
       GROUP BY month_num, type`
    ).all(req.user.id, String(year));

    const monthlyExpenses = new Array(12).fill(0);
    const monthlyIncome = new Array(12).fill(0);

    for (const row of rows) {
      const idx = row.month_num - 1;
      if (idx < 0 || idx > 11) continue;
      if (row.type === 'income') monthlyIncome[idx] = row.total;
      else monthlyExpenses[idx] = row.total;
    }

    const totalExpenses = monthlyExpenses.reduce((s, v) => s + v, 0);
    const totalIncome = monthlyIncome.reduce((s, v) => s + v, 0);

    let highestMonthIndex = 0;
    for (let i = 1; i < 12; i++) {
      if (monthlyExpenses[i] > monthlyExpenses[highestMonthIndex]) {
        highestMonthIndex = i;
      }
    }

    const activeMonths = monthlyExpenses.filter((v) => v > 0).length || 1;

    return res.json({
      year,
      monthlyExpenses,
      monthlyIncome,
      totalExpenses,
      totalIncome,
      annualBalance: totalIncome - totalExpenses,
      monthlyAverage: totalExpenses / activeMonths,
      highestMonthIndex,
      highestMonthValue: monthlyExpenses[highestMonthIndex]
    });
  });

  return router;
}
