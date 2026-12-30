# Product Requirements Document: Personal Finance System

## 1. Overview

**Personal Finance** is a single-server, web-based household finance tracker designed as a practical semester project. Registered users can securely log in, manage income and expense transactions with customisable categories, set a monthly spending limit, and monitor their monthly and yearly financial status from a clean Bootstrap and Chart.js dashboard.

### Team

| No. | Name | Roll Number |
| --- | --- | --- |
| 01 | Yenigandla manoj kumar | 26985A05D9 |
| 02 | Pilla L s Varshak | 26985A05C2 |
| 03 | Reesu Durga bhavani | 26985A05C8 |
| 04 | Mohammad Amrun | 26985A05B0 |
| 05 | Pedapati vijaya Lakshmi | 26985A05C0 |

### Technology Stack

- **Frontend**: HTML5, CSS3, Bootstrap 5, JavaScript, Chart.js
- **Backend**: Node.js + Express (single server, REST JSON API)
- **Database**: SQLite (`node:sqlite`) with parameterised queries to prevent SQL injection
- **Authentication & Security**: Standard registration/login with salted password hashing (`bcryptjs` or `scrypt`), `HttpOnly` session cookies, server-side input validation, and HTTPS in deployment

---

## 2. Feature Scope

### Must-Have Features

1. **User Login & Registration**: Create an account and sign in with username/email and password. Passwords are always hashed before storage.
2. **Transaction Entry**: Add income or expense entries with date, amount, category, and an optional note.
3. **Categories**: Pre-seeded starter categories (`Groceries`, `Food`, `Transport`, `Rent & Utilities`, `Healthcare`, `Education`, `Shopping`, `Salary`, `Freelance`) with per-user persistence.
4. **Edit & Delete Records**: Update or remove existing transactions with ownership checks on every request.
5. **Dashboard**: Displays the selected month's total income, total expenses, and remaining balance, with direct click-through to that month's transaction list.
6. **Transaction List**: Browse, filter, and paginate/scroll all user transactions.

### Optional Features Included

1. **Simple Charts**: Chart.js bar and doughnut charts for monthly trends and expense breakdown by category.
2. **Monthly Budget / Limit**: Set a monthly spending limit and highlight a clear warning when expenses approach or exceed it.
3. **Notes on Transactions**: Attach an optional short note to any income or expense record.
4. **Category Management**: Add, rename, or delete custom categories per user.

### Out of Scope

- Two-factor authentication (2FA), OAuth/social login, or custom cryptography
- Bank API sync or automated transaction feeds
- Multi-currency conversion or cross-account transfers (single `₹` currency)
- Offline/PWA mode or native mobile apps
- PDF, Excel, or complex export reports
- Microservices or heavy frontend/backend frameworks

---

## 3. Four-Phase Development Plan (~10 Weeks)

```mermaid
flowchart LR
  P1["Phase 1: Planning & Setup (Weeks 1-2)"] --> P2["Phase 2: Core Backend & DB (Weeks 3-5)"]
  P2 --> P3["Phase 3: Frontend & Dashboard (Weeks 6-8)"]
  P3 --> P4["Phase 4: Testing, Polish & Deploy (Weeks 9-10)"]
```

### Phase 1: Planning & Setup (Weeks 1-2)

- **Tasks**: Finalise must-have and optional features, sketch UI wireframes (login, dashboard, entry form, transaction list), select Node.js + Express + SQLite + Bootstrap + Chart.js, and initialise the repository, local server, and SQLite database.
- **Deliverables**: Project plan document (`PRD.md`), working Express hello-world server, and initialised SQLite schema.
- **Dependencies**: None.

### Phase 2: Core Backend & Database (Weeks 3-5)

- **Tasks**:
  - Design SQLite tables: `users`, `sessions`, `categories`, `transactions`, and `monthly_budgets`.
  - Implement registration, login, logout, and current-user endpoints with hashed passwords and `HttpOnly` session cookies.
  - Build parameterised CRUD APIs for transactions, categories, and monthly spending limits with server-side validation.
- **Deliverables**: Working authentication system and tested CRUD endpoints enforcing per-user data isolation.
- **Dependencies**: Phase 1 stack and repository setup.

### Phase 3: Frontend and Dashboard (Weeks 6-8)

- **Tasks**:
  - Build responsive Bootstrap views for Login/Register, Overview Dashboard, Monthly View, Yearly View, Transactions List, and Category/Budget Management.
  - Connect Dashboard KPIs (`Income`, `Expenses`, `Balance`) and click-through monthly summary links to the backend API.
  - Integrate Chart.js visualisations and monthly budget limit alerts.
- **Deliverables**: Navigable web application where authenticated users manage records, categories, and budgets end to end.
- **Dependencies**: Phase 2 authentication and REST APIs.

### Phase 4: Testing, Polish, Deployment (Weeks 9-10)

- **Tasks**:
  - Run automated API, auth, validation, and UI integration tests.
  - Refine error messages, keyboard focus states, mobile layouts, and empty states.
  - Write a concise `README.md` with setup, environment, and demo instructions, and deploy behind HTTPS.
- **Deliverables**: Tested, documented, deployment-ready web application and demonstration guide.
- **Dependencies**: Phases 1-3 complete.
