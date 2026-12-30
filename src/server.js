import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.js';
import { ensureDemoAccount } from './seed.js';
import { createApp } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.resolve(__dirname, '..', 'personal_finance.db');
const port = Number(process.env.PORT || 3000);

const db = openDatabase(dbPath);
ensureDemoAccount(db);

const app = createApp(db);
app.listen(port, '0.0.0.0', () => {
  console.log(`Personal Finance server running at http://0.0.0.0:${port}`);
});
