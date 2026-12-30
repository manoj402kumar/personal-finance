import express from 'express';
import { isValidMonthKey, validatePositiveInt } from '../validators.js';

export function createBudgetsRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    if (req.query.monthKey) {
      const monthKey = String(req.query.monthKey);
      if (!isValidMonthKey(monthKey)) {
        return res.status(400).json({ error: 'Invalid monthKey (expected YYYY-MM).' });
      }
      const row = db.prepare(
        'SELECT month_key AS monthKey, limit_amount AS limitAmount FROM monthly_budgets WHERE user_id = ? AND month_key = ?'
      ).get(req.user.id, monthKey);
      return res.json({ budget: row || null });
    }

    const budgets = db.prepare(
      'SELECT month_key AS monthKey, limit_amount AS limitAmount FROM monthly_budgets WHERE user_id = ? ORDER BY month_key DESC'
    ).all(req.user.id);
    return res.json({ budgets });
  });

  router.put('/', (req, res) => {
    const monthKey = typeof req.body?.monthKey === 'string' ? req.body.monthKey.trim() : '';
    if (!isValidMonthKey(monthKey)) {
      return res.status(400).json({ error: 'monthKey must be in YYYY-MM format.' });
    }

    const limitAmount = validatePositiveInt(req.body?.limitAmount);
    if (!limitAmount) {
      return res.status(400).json({ error: 'Budget limit must be a positive number.' });
    }

    db.prepare(
      `INSERT INTO monthly_budgets (user_id, month_key, limit_amount, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT (user_id, month_key)
       DO UPDATE SET limit_amount = excluded.limit_amount, updated_at = datetime('now')`
    ).run(req.user.id, monthKey, limitAmount);

    return res.json({ budget: { monthKey, limitAmount } });
  });

  router.delete('/:monthKey', (req, res) => {
    const monthKey = String(req.params.monthKey || '').trim();
    if (!isValidMonthKey(monthKey)) {
      return res.status(400).json({ error: 'monthKey must be in YYYY-MM format.' });
    }

    db.prepare(
      'DELETE FROM monthly_budgets WHERE user_id = ? AND month_key = ?'
    ).run(req.user.id, monthKey);

    return res.json({ ok: true });
  });

  return router;
}
