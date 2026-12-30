import bcrypt from 'bcryptjs';

export const STARTER_EXPENSE_CATEGORIES = [
  'Groceries',
  'Food',
  'Rent & Utilities',
  'Transport',
  'Healthcare',
  'Education',
  'Dining & Leisure',
  'Shopping'
];

export const STARTER_INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Other Income'
];

export function seedDefaultCategories(db, userId) {
  const insert = db.prepare(
    'INSERT OR IGNORE INTO categories (user_id, name, type) VALUES (?, ?, ?)'
  );
  for (const name of STARTER_EXPENSE_CATEGORIES) {
    insert.run(userId, name, 'expense');
  }
  for (const name of STARTER_INCOME_CATEGORIES) {
    insert.run(userId, name, 'income');
  }
}

function buildSampleTransactions() {
  const monthlyBreakdown = [
    { m: '01', inc: 50000, exp: [['Groceries', 12000, 'Monthly groceries'], ['Rent & Utilities', 10000, 'Home rent & power'], ['Transport', 4000, 'Fuel & commute'], ['Education', 4500, 'School & books'], ['Healthcare', 2500, 'Pharmacy'], ['Dining & Leisure', 2000, 'Family outing']] },
    { m: '02', inc: 50000, exp: [['Groceries', 10000, 'Monthly groceries'], ['Rent & Utilities', 10000, 'Home rent & power'], ['Transport', 3500, 'Fuel & pass'], ['Education', 3000, 'Tuition'], ['Healthcare', 1500, 'Checkup'], ['Dining & Leisure', 2000, 'Weekend dinner']] },
    { m: '03', inc: 50000, exp: [['Groceries', 10500, 'Monthly groceries'], ['Rent & Utilities', 10000, 'Home rent & power'], ['Transport', 4000, 'Fuel & maintenance'], ['Education', 3500, 'Course supplies'], ['Shopping', 2500, 'Clothing'], ['Dining & Leisure', 1500, 'Snacks & coffee']] },
    { m: '04', inc: 52000, exp: [['Groceries', 11500, 'Monthly groceries'], ['Rent & Utilities', 11500, 'Rent & summer cooling'], ['Education', 7500, 'Annual term fees'], ['Transport', 4000, 'Travel & fuel'], ['Healthcare', 3000, 'Dental visit'], ['Shopping', 2500, 'Summer wear']] },
    { m: '05', inc: 50000, exp: [['Groceries', 11000, 'Monthly groceries'], ['Rent & Utilities', 11000, 'Rent & electricity'], ['Transport', 3500, 'Commute'], ['Dining & Leisure', 4500, 'Summer trip'], ['Healthcare', 1500, 'Medicines'], ['Shopping', 1500, 'Household items']] },
    { m: '06', inc: 50000, exp: [['Groceries', 11500, 'Monthly groceries'], ['Rent & Utilities', 10500, 'Rent & bills'], ['Education', 6500, 'Textbooks & uniform'], ['Transport', 3500, 'Fuel'], ['Healthcare', 2000, 'Clinic visit'], ['Dining & Leisure', 2000, 'Family meal']] },
    { m: '07', inc: 50000, exp: [['Groceries', 12000, 'Monthly groceries'], ['Rent & Utilities', 10500, 'Rent & utilities'], ['Healthcare', 5500, 'Annual health check'], ['Transport', 4000, 'Fuel & service'], ['Shopping', 3500, 'Rainwear & home'], ['Dining & Leisure', 2500, 'Outing']] },
    { m: '08', inc: 55000, exp: [['Groceries', 12500, 'Monthly groceries'], ['Rent & Utilities', 10500, 'Rent & bills'], ['Education', 7000, 'Exam & coaching fees'], ['Shopping', 6000, 'Home appliances'], ['Transport', 3500, 'Commute'], ['Dining & Leisure', 2500, 'Celebration dinner']] },
    { m: '09', inc: 50000, exp: [['Groceries', 10500, 'Monthly groceries'], ['Rent & Utilities', 10500, 'Rent & internet'], ['Transport', 3500, 'Fuel'], ['Healthcare', 2500, 'Pharmacy'], ['Education', 2500, 'Stationery'], ['Dining & Leisure', 1500, 'Weekend outing']] },
    { m: '10', inc: 55000, exp: [['Shopping', 14000, 'Festival shopping'], ['Groceries', 13000, 'Festival & home groceries'], ['Rent & Utilities', 10500, 'Rent & utilities'], ['Transport', 4000, 'Family travel'], ['Dining & Leisure', 3500, 'Festival gatherings']] },
    { m: '11', inc: 50000, exp: [['Groceries', 11000, 'Monthly groceries'], ['Rent & Utilities', 10500, 'Rent & power'], ['Transport', 4000, 'Fuel'], ['Healthcare', 3500, 'Checkup & meds'], ['Shopping', 3000, 'Winter clothing'], ['Dining & Leisure', 2000, 'Dinner']] },
    { m: '12', inc: 58000, exp: [['Groceries', 12500, 'Monthly groceries'], ['Rent & Utilities', 10500, 'Rent & utilities'], ['Dining & Leisure', 8000, 'Year-end family travel'], ['Shopping', 7000, 'Gifts & household'], ['Transport', 4000, 'Fuel & tolls'], ['Healthcare', 2000, 'Pharmacy']] }
  ];

  const rows = [];
  for (const entry of monthlyBreakdown) {
    rows.push({
      type: 'income',
      amount: entry.inc,
      date: `2026-${entry.m}-01`,
      time: '09:30',
      category: 'Salary',
      note: 'Monthly family income'
    });
    entry.exp.forEach(([category, amount, note], idx) => {
      const day = String(Math.min(28, 3 + idx * 4)).padStart(2, '0');
      const hour = String(10 + idx).padStart(2, '0');
      rows.push({
        type: 'expense',
        amount,
        date: `2026-${entry.m}-${day}`,
        time: `${hour}:15`,
        category,
        note
      });
    });
  }
  return rows;
}

/**
 * Seed a demo household account so evaluators can inspect the 2026 presentation dataset immediately.
 */
export function ensureDemoAccount(db) {
  const demoEmail = 'demo@personalfinance.local';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail);
  if (existing) return existing.id;

  const passwordHash = bcrypt.hashSync('DemoPass123!', 10);
  const result = db.prepare(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
  ).run('Demo Family', demoEmail, passwordHash);
  const userId = Number(result.lastInsertRowid);

  seedDefaultCategories(db, userId);

  const insertTx = db.prepare(
    'INSERT INTO transactions (user_id, type, amount, date, time, category, note) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  db.exec('BEGIN');
  try {
    for (const tx of buildSampleTransactions()) {
      insertTx.run(userId, tx.type, tx.amount, tx.date, tx.time, tx.category, tx.note);
    }
    db.prepare(
      'INSERT INTO monthly_budgets (user_id, month_key, limit_amount) VALUES (?, ?, ?)'
    ).run(userId, '2026-01', 40000);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return userId;
}
