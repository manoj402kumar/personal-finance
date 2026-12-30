import express from 'express';
import bcrypt from 'bcryptjs';
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  parseCookies,
  SESSION_COOKIE_NAME,
  setSessionCookie
} from '../auth.js';
import { seedDefaultCategories } from '../seed.js';
import { validateEmail } from '../validators.js';

export function createAuthRouter(db, requireAuth) {
  const router = express.Router();

  router.post('/register', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || name.length > 60) {
      return res.status(400).json({ error: 'Name is required (1-60 characters).' });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db.prepare(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
    ).run(name, email, passwordHash);
    const userId = Number(result.lastInsertRowid);

    seedDefaultCategories(db, userId);
    const { token } = createSession(db, userId);
    setSessionCookie(req, res, token);

    return res.status(201).json({
      user: { id: userId, name, email }
    });
  });

  router.post('/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db.prepare(
      'SELECT id, name, email, password_hash FROM users WHERE email = ?'
    ).get(email);

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const { token } = createSession(db, user.id);
    setSessionCookie(req, res, token);

    return res.json({
      user: { id: user.id, name: user.name, email: user.email }
    });
  });

  router.post('/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    deleteSession(db, cookies[SESSION_COOKIE_NAME]);
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  router.get('/session', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) {
      return res.json({ authenticated: false, user: null });
    }
    const row = db.prepare(`
      SELECT s.expires_at, u.id, u.name, u.email
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
    `).get(token);
    if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
      return res.json({ authenticated: false, user: null });
    }
    return res.json({ authenticated: true, user: { id: row.id, name: row.name, email: row.email } });
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: req.user });
  });

  return router;
}
