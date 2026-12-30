# Personal Finance System

A simplified web-based personal finance application built with **HTML5, CSS3, Bootstrap 5, Chart.js, Node.js, Express, and SQLite**.

## Features

- **User Authentication**: Registration, sign-in, and sign-out using salted `bcryptjs` password hashing and `HttpOnly` session cookies backed by SQLite.
- **Transaction Management**: Add, edit, delete, search, filter, and paginate income and expense entries with optional notes.
- **Monthly & Yearly Dashboards**: View monthly income, expenses, remaining balance, top expense category, category split doughnut chart, and 12-month spending trend bar chart.
- **Monthly Budget Limits**: Set a monthly spending limit with automatic over-limit and near-limit warnings.
- **Category Management**: Add, rename, and delete custom income and expense categories per account.

## Quick Start

```bash
cd /home/yenigandlamanojkumar/personal-finance
pnpm install
pnpm start
```

Open `http://localhost:3000` in your browser.

### Demo Account

Click **Use demo household account** on the sign-in screen, or sign in with:
- **Email**: `demo@personalfinance.local`
- **Password**: `DemoPass123!`

## Running Tests

```bash
pnpm test
```

## Deploying to Render (HTTPS)

1. Push this repository to GitHub (already configured with `Dockerfile` and `render.yaml`).
2. In the [Render Dashboard](https://dashboard.render.com), choose **New + -> Blueprint** (or **Web Service** -> Docker) and select `manoj402kumar/personal-finance`.
3. Render provisions an HTTPS URL automatically and checks `/api/health`.
4. Note on SQLite persistence: the free tier `render.yaml` stores the database at `/tmp/personal_finance.db` (resets on redeploy/sleep). For persistent storage across deploys, attach a Render Disk (e.g. `/data`) and set `DB_PATH=/data/personal_finance.db`.

## Project Structure

- `src/server.js` - Express HTTP server and SQLite initialization
- `src/app.js` - Express app factory and middleware wiring
- `src/db.js` - SQLite schema (`users`, `sessions`, `categories`, `transactions`, `monthly_budgets`)
- `src/auth.js` - `HttpOnly` cookie session helpers and auth middleware
- `src/routes/` - REST endpoints for auth, transactions, summaries, categories, and budgets
- `public/` - Static Bootstrap + Chart.js frontend (`index.html`, `styles.css`, `app.js`)
- `tests/api.test.js` - Automated integration tests
- `PRD.md` - Four-phase project plan and scope specification
