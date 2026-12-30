import express from 'express';
import { validateCategoryInput, validatePositiveInt } from '../validators.js';

export function createCategoriesRouter(db, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const categories = db.prepare(
      'SELECT id, name, type FROM categories WHERE user_id = ? ORDER BY type ASC, name ASC'
    ).all(req.user.id);
    return res.json({ categories });
  });

  router.post('/', (req, res) => {
    const parsed = validateCategoryInput(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const { name, type } = parsed.value;
    const dup = db.prepare(
      'SELECT id FROM categories WHERE user_id = ? AND LOWER(name) = LOWER(?) AND type = ?'
    ).get(req.user.id, name, type);
    if (dup) {
      return res.status(409).json({ error: 'Category already exists.' });
    }

    const result = db.prepare(
      'INSERT INTO categories (user_id, name, type) VALUES (?, ?, ?)'
    ).run(req.user.id, name, type);

    const category = db.prepare(
      'SELECT id, name, type FROM categories WHERE id = ?'
    ).get(Number(result.lastInsertRowid));

    return res.status(201).json({ category });
  });

  router.put('/:id', (req, res) => {
    const id = validatePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid category ID.' });

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 40) {
      return res.status(400).json({ error: 'Category name must be 1-40 characters.' });
    }

    const existing = db.prepare(
      'SELECT id, name, type FROM categories WHERE id = ? AND user_id = ?'
    ).get(id, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'Category not found.' });
    }

    const dup = db.prepare(
      'SELECT id FROM categories WHERE user_id = ? AND LOWER(name) = LOWER(?) AND type = ? AND id != ?'
    ).get(req.user.id, name, existing.type, id);
    if (dup) {
      return res.status(409).json({ error: 'A category with that name already exists.' });
    }

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE categories SET name = ? WHERE id = ? AND user_id = ?').run(name, id, req.user.id);
      db.prepare(
        'UPDATE transactions SET category = ? WHERE user_id = ? AND type = ? AND category = ?'
      ).run(name, req.user.id, existing.type, existing.name);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return res.json({ category: { id, name, type: existing.type } });
  });

  router.delete('/:id', (req, res) => {
    const id = validatePositiveInt(req.params.id);
    if (!id) return res.status(400).json({ error: 'Invalid category ID.' });

    const result = db.prepare(
      'DELETE FROM categories WHERE id = ? AND user_id = ?'
    ).run(id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Category not found.' });
    }
    return res.json({ ok: true });
  });

  return router;
}
