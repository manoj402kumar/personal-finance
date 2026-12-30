import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuthMiddleware } from './auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createSummaryRouter, createTransactionsRouter } from './routes/transactions.js';
import { createCategoriesRouter } from './routes/categories.js';
import { createBudgetsRouter } from './routes/budgets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

export function createApp(db) {
  const app = express();
  app.set('trust proxy', 1);
  const requireAuth = createAuthMiddleware(db);

  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', createAuthRouter(db, requireAuth));
  app.use('/api/transactions', createTransactionsRouter(db, requireAuth));
  app.use('/api/summary', createSummaryRouter(db, requireAuth));
  app.use('/api/categories', createCategoriesRouter(db, requireAuth));
  app.use('/api/budgets', createBudgetsRouter(db, requireAuth));

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
