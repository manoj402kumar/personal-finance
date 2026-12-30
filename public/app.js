(() => {
  'use strict';

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const MONTH_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const CHART_COLORS = [
    '#2B50EC',
    '#162C52',
    '#6B86F5',
    '#A3B6F7',
    '#4A67D6',
    '#7F97EC',
    '#9AA8C7'
  ];

  const state = {
    user: null,
    view: 'overview',
    year: 2026,
    monthIndex: 0,
    years: [2026],
    categories: [],
    page: 1,
    limit: 20,
    totalTransactions: 0,
    currentList: []
  };

  let overviewTrendChart = null;
  let overviewCategoryChart = null;
  let yearlyBarChart = null;
  let txModalInstance = null;

  async function api(path, options = {}) {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function formatINR(amount) {
    const sign = amount < 0 ? '-' : '';
    return `${sign}₹${Math.abs(Math.round(amount)).toLocaleString('en-IN')}`;
  }

  function formatDateTimeIST(date, time) {
    if (!date) return '—';
    return time ? `${date} · ${time}` : date;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str ?? '';
    return div.innerHTML;
  }

  function padMonth(monthIndex) {
    return String(monthIndex + 1).padStart(2, '0');
  }

  function currentMonthKey() {
    return `${state.year}-${padMonth(state.monthIndex)}`;
  }

  function showAuthShell() {
    document.getElementById('authShell').hidden = false;
    document.getElementById('appShell').hidden = true;
  }

  function showAppShell() {
    document.getElementById('authShell').hidden = true;
    document.getElementById('appShell').hidden = false;
    document.getElementById('currentUserName').textContent = state.user ? state.user.name : '';
  }

  function showAuthError(message) {
    const box = document.getElementById('authAlert');
    if (!message) {
      box.hidden = true;
      box.textContent = '';
    } else {
      box.hidden = false;
      box.textContent = message;
    }
  }

  function populateMonthAndYearSelectors() {
    const monthOptions = MONTH_NAMES.map((name, idx) => `<option value="${idx}">${name}</option>`).join('');
    document.getElementById('overviewMonthSelect').innerHTML = monthOptions;
    document.getElementById('monthlyMonthSelect').innerHTML = monthOptions;
    document.getElementById('overviewMonthSelect').value = String(state.monthIndex);
    document.getElementById('monthlyMonthSelect').value = String(state.monthIndex);

    const years = state.years.length ? state.years : [new Date().getFullYear()];
    if (!years.includes(state.year)) state.year = years[0];
    const yearOptions = years.map((y) => `<option value="${y}">${y}</option>`).join('');
    document.getElementById('overviewYearSelect').innerHTML = yearOptions;
    document.getElementById('yearlyYearSelect').innerHTML = yearOptions;
    document.getElementById('overviewYearSelect').value = String(state.year);
    document.getElementById('yearlyYearSelect').value = String(state.year);

    const filterMonthEl = document.getElementById('filterMonth');
    const prevFilterMonth = filterMonthEl.value || 'all';
    filterMonthEl.innerHTML = `<option value="all">All months (${state.year})</option>${monthOptions}`;
    filterMonthEl.value = prevFilterMonth;

    document.getElementById('budgetMonthInput').value = currentMonthKey();
  }

  function populateCategoryFilter() {
    const filterCat = document.getElementById('filterCategory');
    const prev = filterCat.value || 'all';
    const names = [...new Set(state.categories.map((c) => c.name))];
    filterCat.innerHTML = `<option value="all">All categories</option>` +
      names.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    filterCat.value = names.includes(prev) ? prev : 'all';
  }

  function populateModalCategories(type, selected) {
    const select = document.getElementById('txCategory');
    const cats = state.categories.filter((c) => c.type === type).map((c) => c.name);
    const list = selected && !cats.includes(selected) ? [selected, ...cats] : cats;
    select.innerHTML = list.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (selected && list.includes(selected)) {
      select.value = selected;
    }
  }

  async function loadUserCategoriesAndYears() {
    const [catRes, txMetaRes] = await Promise.all([
      api('/api/categories'),
      api('/api/transactions?limit=1')
    ]);
    state.categories = catRes.categories || [];
    state.years = txMetaRes.years && txMetaRes.years.length ? txMetaRes.years : [new Date().getFullYear()];
    populateMonthAndYearSelectors();
    populateCategoryFilter();
  }

  function switchView(viewName) {
    state.view = viewName;
    document.querySelectorAll('.nav-tab[data-view]').forEach((tab) => {
      const isMatch = tab.dataset.view === viewName;
      tab.classList.toggle('active', isMatch);
      tab.setAttribute('aria-selected', String(isMatch));
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      const isMatch = sec.id === `view-${viewName}`;
      sec.hidden = !isMatch;
      sec.classList.toggle('active', isMatch);
    });
    renderCurrentView();
  }

  function jumpToMonthTransactions(monthIndex) {
    state.monthIndex = monthIndex;
    document.getElementById('overviewMonthSelect').value = String(monthIndex);
    document.getElementById('monthlyMonthSelect').value = String(monthIndex);
    document.getElementById('filterMonth').value = String(monthIndex);
    state.page = 1;
    switchView('transactions');
  }

  async function renderOverview() {
    const [mSummary, ySummary] = await Promise.all([
      api(`/api/summary/monthly?year=${state.year}&monthIndex=${state.monthIndex}`),
      api(`/api/summary/yearly?year=${state.year}`)
    ]);

    document.getElementById('ovMonthExpenses').textContent = formatINR(mSummary.expenses);
    document.getElementById('ovMonthBalance').textContent = `Remaining balance: ${formatINR(mSummary.balance)}`;
    document.getElementById('ovYearTotal').textContent = formatINR(ySummary.totalExpenses);
    document.getElementById('ovYearAverage').textContent = `Monthly average: ${formatINR(ySummary.monthlyAverage)}`;
    document.getElementById('ovTopCategory').textContent = mSummary.topCategory
      ? `${mSummary.topCategory} (${formatINR(mSummary.topCategoryAmount)})`
      : 'No expenses yet';
    document.getElementById('ovHighestMonth').textContent = ySummary.highestMonthValue > 0
      ? `Highest month: ${MONTH_NAMES[ySummary.highestMonthIndex]} (${formatINR(ySummary.highestMonthValue)})`
      : 'No yearly expenses recorded';

    document.getElementById('ovChartYearLabel').textContent = String(state.year);
    document.getElementById('ovSplitMonthLabel').textContent = MONTH_NAMES[state.monthIndex];

    renderBudgetBanner(mSummary);
    renderOverviewCharts(mSummary, ySummary);
    renderBudgetAlerts(mSummary, ySummary);
    renderSavingsInsight(mSummary);
  }

  function renderBudgetBanner(mSummary) {
    const banner = document.getElementById('ovBudgetBanner');
    if (!mSummary.budgetLimit) {
      banner.hidden = true;
      return;
    }
    banner.hidden = false;
    const pct = Math.round((mSummary.expenses / mSummary.budgetLimit) * 100);
    const monthName = `${MONTH_NAMES[state.monthIndex]} ${state.year}`;
    let cls = 'budget-banner-ok';
    let msg = `${monthName} spending is ${formatINR(mSummary.expenses)} of ${formatINR(mSummary.budgetLimit)} limit (${pct}%).`;

    if (mSummary.expenses > mSummary.budgetLimit) {
      cls = 'budget-banner-over';
      msg = `Budget exceeded in ${monthName}: spent ${formatINR(mSummary.expenses)} vs ${formatINR(mSummary.budgetLimit)} limit (over by ${formatINR(mSummary.expenses - mSummary.budgetLimit)}).`;
    } else if (pct >= 85) {
      cls = 'budget-banner-warn';
      msg = `Approaching ${monthName} spending limit: ${formatINR(mSummary.expenses)} of ${formatINR(mSummary.budgetLimit)} used (${pct}%).`;
    }

    banner.className = `budget-banner mb-4 ${cls}`;
    banner.innerHTML = `
      <span>${escapeHtml(msg)}</span>
      <button type="button" class="btn btn-sm btn-soft" data-jump-manage="1">Adjust limit</button>
    `;
    banner.querySelector('[data-jump-manage]').addEventListener('click', () => switchView('manage'));
  }

  function renderOverviewCharts(mSummary, ySummary) {
    if (typeof Chart === 'undefined') return;

    const trendCtx = document.getElementById('overviewTrendChart').getContext('2d');
    const barColors = ySummary.monthlyExpenses.map((_, i) =>
      i === ySummary.highestMonthIndex ? '#2B50EC' : '#A3B6F7'
    );

    if (overviewTrendChart) overviewTrendChart.destroy();
    overviewTrendChart = new Chart(trendCtx, {
      type: 'bar',
      data: {
        labels: MONTH_SHORT,
        datasets: [{
          label: 'Expenses',
          data: ySummary.monthlyExpenses,
          backgroundColor: barColors,
          borderRadius: 8,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => MONTH_NAMES[items[0].dataIndex],
              label: (ctx) => `Expenses: ${formatINR(ctx.raw)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#5B6B85', font: { weight: '600' } } },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(22, 44, 82, 0.06)' },
            ticks: {
              color: '#5B6B85',
              callback: (v) => `₹${(v / 1000).toFixed(0)}k`
            }
          }
        }
      }
    });

    const catCtx = document.getElementById('overviewCategoryChart').getContext('2d');
    const entries = Object.entries(mSummary.categoryTotals).sort((a, b) => b[1] - a[1]);

    if (overviewCategoryChart) overviewCategoryChart.destroy();
    overviewCategoryChart = new Chart(catCtx, {
      type: 'doughnut',
      data: {
        labels: entries.length ? entries.map(([k]) => k) : ['No expenses'],
        datasets: [{
          data: entries.length ? entries.map(([, v]) => v) : [1],
          backgroundColor: entries.length ? CHART_COLORS : ['#E5EAF5'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, padding: 14, color: '#162C52', font: { size: 12, weight: '600' } }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => entries.length ? `${ctx.label}: ${formatINR(ctx.raw)}` : 'No expenses recorded'
            }
          }
        }
      }
    });
  }

  function renderBudgetAlerts(mSummary, ySummary) {
    const list = document.getElementById('budgetAlertsList');
    const alerts = [];

    if (mSummary.budgetLimit && mSummary.expenses > mSummary.budgetLimit) {
      alerts.push({
        text: `Monthly limit exceeded by ${formatINR(mSummary.expenses - mSummary.budgetLimit)}.`,
        badge: 'Over limit',
        danger: true
      });
    }

    if (mSummary.expenses > 0) {
      const sortedCats = Object.entries(mSummary.categoryTotals).sort((a, b) => b[1] - a[1]);
      for (const [cat, amount] of sortedCats) {
        const share = Math.round((amount / mSummary.expenses) * 100);
        if (share >= 25) {
          alerts.push({
            text: `${cat} makes up ${share}% of ${MONTH_NAMES[state.monthIndex]} spending.`,
            badge: formatINR(amount)
          });
        }
      }
    }

    if (ySummary.monthlyAverage > 0 && mSummary.expenses > ySummary.monthlyAverage * 1.1) {
      const pctAbove = Math.round(((mSummary.expenses - ySummary.monthlyAverage) / ySummary.monthlyAverage) * 100);
      alerts.push({
        text: `${MONTH_NAMES[state.monthIndex]} spending is ${pctAbove}% above the annual monthly average.`,
        badge: 'Above avg'
      });
    }

    if (mSummary.balance < 0) {
      alerts.push({
        text: `Expenses exceeded income by ${formatINR(Math.abs(mSummary.balance))} this month.`,
        badge: 'Deficit',
        danger: true
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        text: 'Spending is balanced across categories with no threshold alerts.',
        badge: 'On track'
      });
    }

    list.innerHTML = alerts.map((a) => `
      <li class="insight-item ${a.danger ? 'insight-item-danger' : ''}">
        <span>${escapeHtml(a.text)}</span>
        <span class="insight-badge">${escapeHtml(a.badge)}</span>
      </li>
    `).join('');
  }

  function renderSavingsInsight(mSummary) {
    const box = document.getElementById('savingsInsightBox');
    if (mSummary.income <= 0) {
      box.innerHTML = `<p class="mb-0 text-white-50">Add an income entry for ${escapeHtml(MONTH_NAMES[state.monthIndex])} to compute savings rate.</p>`;
      return;
    }

    const savingsRate = Math.round((mSummary.balance / mSummary.income) * 100);
    const tip = mSummary.topCategory
      ? `Trimming ${mSummary.topCategory} by 10% adds ${formatINR(mSummary.topCategoryAmount * 0.1)} to monthly savings.`
      : 'Record categorized expenses to spot savings opportunities.';

    box.innerHTML = `
      <div class="d-flex align-items-baseline justify-content-between gap-2 mb-2">
        <span class="savings-rate tabular-nums">${savingsRate}% saved</span>
        <span class="text-white-50 small tabular-nums">${formatINR(mSummary.balance)} retained</span>
      </div>
      <p class="mb-0 small text-white-50">${escapeHtml(tip)}</p>
    `;
  }

  async function renderMonthlyView() {
    const mSummary = await api(`/api/summary/monthly?year=${state.year}&monthIndex=${state.monthIndex}`);
    const monthName = MONTH_NAMES[state.monthIndex];

    document.getElementById('monthlyTitleMonth').textContent = monthName;
    document.getElementById('monthlySubtitle').textContent = `${monthName} ${state.year} summary from your saved transactions.`;
    document.getElementById('mIncome').textContent = formatINR(mSummary.income);
    document.getElementById('mExpenses').textContent = formatINR(mSummary.expenses);
    document.getElementById('mBalance').textContent = formatINR(mSummary.balance);

    const banner = document.getElementById('mHighestCategoryBanner');
    banner.textContent = mSummary.topCategory
      ? `Highest category: ${mSummary.topCategory} — ${formatINR(mSummary.topCategoryAmount)}`
      : `No expenses recorded for ${monthName} ${state.year}`;

    const bar = document.getElementById('mBudgetBar');
    const detail = document.getElementById('mBudgetDetail');
    const headline = document.getElementById('mBudgetHeadline');
    if (mSummary.budgetLimit) {
      const pct = Math.min(100, Math.round((mSummary.expenses / mSummary.budgetLimit) * 100));
      const over = mSummary.expenses > mSummary.budgetLimit;
      bar.style.width = `${pct}%`;
      bar.classList.toggle('cat-bar-fill-over', over);
      headline.textContent = over ? 'Monthly spending limit exceeded' : 'Monthly spending limit';
      detail.textContent = over
        ? `Spent ${formatINR(mSummary.expenses)} against ${formatINR(mSummary.budgetLimit)} limit (over by ${formatINR(mSummary.expenses - mSummary.budgetLimit)}).`
        : `${formatINR(mSummary.expenses)} spent of ${formatINR(mSummary.budgetLimit)} (${Math.round((mSummary.expenses / mSummary.budgetLimit) * 100)}% used).`;
    } else {
      bar.style.width = '0%';
      bar.classList.remove('cat-bar-fill-over');
      headline.textContent = 'Monthly spending limit';
      detail.textContent = `No spending limit set for ${monthName} ${state.year}.`;
    }

    const barsContainer = document.getElementById('monthlyCategoryBars');
    const sortedCats = Object.entries(mSummary.categoryTotals).sort((a, b) => b[1] - a[1]);
    if (sortedCats.length === 0) {
      barsContainer.innerHTML = `<p class="text-muted-custom mb-0">No categorized expenses yet.</p>`;
    } else {
      barsContainer.innerHTML = sortedCats.map(([cat, amount]) => {
        const pct = mSummary.expenses > 0 ? Math.round((amount / mSummary.expenses) * 100) : 0;
        return `
          <div>
            <div class="d-flex justify-content-between small fw-semibold mb-1">
              <span>${escapeHtml(cat)}</span>
              <span class="tabular-nums">${formatINR(amount)} (${pct}%)</span>
            </div>
            <div class="cat-bar-track">
              <div class="cat-bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    const tbody = document.getElementById('monthlyTransactionsBody');
    if (mSummary.items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" class="text-muted-custom text-center py-4">No transactions recorded for ${escapeHtml(monthName)}.</td></tr>`;
    } else {
      tbody.innerHTML = mSummary.items.map((tx) => `
        <tr>
          <td class="tabular-nums text-muted-custom text-nowrap">${escapeHtml(formatDateTimeIST(tx.date, tx.time))}</td>
          <td class="fw-medium">${escapeHtml(tx.note || '—')}</td>
          <td>${escapeHtml(tx.category)}</td>
          <td class="text-end fw-bold tabular-nums ${tx.type === 'income' ? 'text-success' : 'text-navy'}">
            ${tx.type === 'income' ? '+' : '-'}${formatINR(tx.amount)}
          </td>
        </tr>
      `).join('');
    }
  }

  async function renderYearlyView() {
    const ySummary = await api(`/api/summary/yearly?year=${state.year}`);
    document.getElementById('yearlySubtitleYear').textContent = String(state.year);
    document.getElementById('yAnnualTotal').textContent = formatINR(ySummary.totalExpenses);
    document.getElementById('yHighestMonthName').textContent = MONTH_NAMES[ySummary.highestMonthIndex];
    document.getElementById('yHighestMonthValue').textContent = formatINR(ySummary.highestMonthValue);
    document.getElementById('yAnnualBalance').textContent =
      `Income ${formatINR(ySummary.totalIncome)} · Net ${formatINR(ySummary.annualBalance)}`;

    if (typeof Chart === 'undefined') return;
    const ctx = document.getElementById('yearlyBarChart').getContext('2d');
    const barColors = ySummary.monthlyExpenses.map((_, i) =>
      i === ySummary.highestMonthIndex ? '#2B50EC' : '#A3B6F7'
    );

    if (yearlyBarChart) yearlyBarChart.destroy();
    yearlyBarChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: MONTH_SHORT,
        datasets: [{
          label: 'Monthly expenses',
          data: ySummary.monthlyExpenses,
          backgroundColor: barColors,
          borderRadius: 10,
          borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => `${MONTH_NAMES[items[0].dataIndex]} ${state.year}`,
              label: (ctx) => `Expenses: ${formatINR(ctx.raw)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#162C52', font: { weight: '700', size: 13 } } },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(22, 44, 82, 0.06)' },
            ticks: {
              color: '#5B6B85',
              callback: (v) => `₹${(v / 1000).toFixed(0)}k`
            }
          }
        }
      }
    });
  }

  async function renderTransactionsTable() {
    const params = new URLSearchParams({
      year: String(state.year),
      monthIndex: document.getElementById('filterMonth').value,
      type: document.getElementById('filterType').value,
      category: document.getElementById('filterCategory').value,
      q: document.getElementById('filterSearch').value.trim(),
      page: String(state.page),
      limit: String(state.limit)
    });

    const data = await api(`/api/transactions?${params.toString()}`);
    state.currentList = data.transactions || [];
    state.totalTransactions = data.total || 0;

    const tbody = document.getElementById('allTransactionsBody');
    if (state.currentList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted-custom py-4">No matching transactions found.</td></tr>`;
    } else {
      tbody.innerHTML = state.currentList.map((tx) => `
        <tr>
          <td class="tabular-nums text-muted-custom text-nowrap">${escapeHtml(formatDateTimeIST(tx.date, tx.time))}</td>
          <td class="fw-medium">${escapeHtml(tx.note || '—')}</td>
          <td>${escapeHtml(tx.category)}</td>
          <td>
            <span class="type-pill ${tx.type === 'income' ? 'type-pill-income' : 'type-pill-expense'}">
              ${tx.type === 'income' ? 'Income' : 'Expense'}
            </span>
          </td>
          <td class="text-end fw-bold tabular-nums">${formatINR(tx.amount)}</td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-sm btn-soft me-1" data-action="edit" data-id="${tx.id}">Edit</button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${tx.id}">Delete</button>
          </td>
        </tr>
      `).join('');
    }

    const totalPages = Math.max(1, Math.ceil(state.totalTransactions / state.limit));
    document.getElementById('txPaginationInfo').textContent =
      `Page ${state.page} of ${totalPages} (${state.totalTransactions} total)`;
    document.getElementById('txPrevPageBtn').disabled = state.page <= 1;
    document.getElementById('txNextPageBtn').disabled = state.page >= totalPages;
  }

  async function renderManageView() {
    const monthKey = document.getElementById('budgetMonthInput').value || currentMonthKey();
    document.getElementById('budgetMonthInput').value = monthKey;

    const [catRes, budgetRes] = await Promise.all([
      api('/api/categories'),
      api(`/api/budgets?monthKey=${encodeURIComponent(monthKey)}`)
    ]);
    state.categories = catRes.categories || [];
    populateCategoryFilter();

    document.getElementById('budgetLimitInput').value = budgetRes.budget ? budgetRes.budget.limitAmount : '';

    const listEl = document.getElementById('categoriesList');
    if (state.categories.length === 0) {
      listEl.innerHTML = `<p class="text-muted-custom mb-0">No categories yet. Add one on the left.</p>`;
      return;
    }

    listEl.innerHTML = state.categories.map((cat) => `
      <div class="cat-manage-row">
        <div class="d-flex align-items-center gap-2">
          <span class="type-pill ${cat.type === 'income' ? 'type-pill-income' : 'type-pill-expense'}">
            ${cat.type === 'income' ? 'Income' : 'Expense'}
          </span>
          <span class="fw-semibold">${escapeHtml(cat.name)}</span>
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-sm btn-soft" data-cat-action="rename" data-id="${cat.id}" data-name="${escapeHtml(cat.name)}">Rename</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-cat-action="delete" data-id="${cat.id}">Delete</button>
        </div>
      </div>
    `).join('');
  }

  async function renderCurrentView() {
    if (!state.user) return;
    try {
      if (state.view === 'overview') await renderOverview();
      else if (state.view === 'monthly') await renderMonthlyView();
      else if (state.view === 'yearly') await renderYearlyView();
      else if (state.view === 'transactions') await renderTransactionsTable();
      else if (state.view === 'manage') await renderManageView();
    } catch (err) {
      if (err.status === 401) {
        state.user = null;
        showAuthShell();
      } else {
        console.error(err);
      }
    }
  }

  function openTransactionModal(tx = null) {
    const form = document.getElementById('transactionForm');
    form.reset();
    const errBox = document.getElementById('txModalError');
    errBox.hidden = true;
    errBox.textContent = '';

    const customToggle = document.getElementById('txCustomDateTimeToggle');
    const customFields = document.getElementById('txCustomDateTimeFields');

    if (tx) {
      document.getElementById('transactionModalLabel').textContent = 'Edit transaction';
      document.getElementById('txId').value = String(tx.id);
      document.getElementById('txType').value = tx.type;
      populateModalCategories(tx.type, tx.category);
      document.getElementById('txAmount').value = tx.amount;
      document.getElementById('txNote').value = tx.note || '';
      customToggle.checked = true;
      customFields.hidden = false;
      document.getElementById('txDate').value = tx.date;
      document.getElementById('txTime').value = tx.time || '';
    } else {
      document.getElementById('transactionModalLabel').textContent = 'Add transaction';
      document.getElementById('txId').value = '';
      document.getElementById('txType').value = 'expense';
      populateModalCategories('expense');
      customToggle.checked = false;
      customFields.hidden = true;
      document.getElementById('txDate').value = '';
      document.getElementById('txTime').value = '';
    }

    if (!txModalInstance && typeof bootstrap !== 'undefined') {
      txModalInstance = new bootstrap.Modal(document.getElementById('transactionModal'));
    }
    if (txModalInstance) txModalInstance.show();
  }

  async function enterAuthenticatedApp(user) {
    state.user = user;
    showAppShell();
    await loadUserCategoriesAndYears();
    switchView('overview');
  }

  function bindEvents() {
    const tabLogin = document.getElementById('authTabLogin');
    const tabRegister = document.getElementById('authTabRegister');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');

    tabLogin.addEventListener('click', () => {
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
      loginForm.hidden = false;
      registerForm.hidden = true;
      showAuthError('');
    });

    tabRegister.addEventListener('click', () => {
      tabRegister.classList.add('active');
      tabLogin.classList.remove('active');
      registerForm.hidden = false;
      loginForm.hidden = true;
      showAuthError('');
    });

    document.getElementById('fillDemoBtn').addEventListener('click', () => {
      document.getElementById('loginEmail').value = 'demo@personalfinance.local';
      document.getElementById('loginPassword').value = 'DemoPass123!';
      loginForm.requestSubmit();
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showAuthError('');
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: document.getElementById('loginEmail').value.trim(),
            password: document.getElementById('loginPassword').value
          })
        });
        await enterAuthenticatedApp(res.user);
      } catch (err) {
        showAuthError(err.message);
      }
    });

    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showAuthError('');
      try {
        const res = await api('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: document.getElementById('registerName').value.trim(),
            email: document.getElementById('registerEmail').value.trim(),
            password: document.getElementById('registerPassword').value
          })
        });
        await enterAuthenticatedApp(res.user);
      } catch (err) {
        showAuthError(err.message);
      }
    });

    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' });
      state.user = null;
      showAuthShell();
    });

    document.querySelectorAll('.nav-tab[data-view]').forEach((tab) => {
      tab.addEventListener('click', () => switchView(tab.dataset.view));
    });

    document.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.jump));
    });

    document.querySelector('[data-nav="overview"]').addEventListener('click', (e) => {
      e.preventDefault();
      switchView('overview');
    });

    const ovSummaryCard = document.getElementById('ovMonthlySummaryCard');
    ovSummaryCard.addEventListener('click', () => jumpToMonthTransactions(state.monthIndex));
    ovSummaryCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        jumpToMonthTransactions(state.monthIndex);
      }
    });

    document.getElementById('monthlyViewAllBtn').addEventListener('click', () => {
      jumpToMonthTransactions(state.monthIndex);
    });

    const syncMonth = (val) => {
      state.monthIndex = Number(val);
      document.getElementById('overviewMonthSelect').value = String(state.monthIndex);
      document.getElementById('monthlyMonthSelect').value = String(state.monthIndex);
      document.getElementById('budgetMonthInput').value = currentMonthKey();
      renderCurrentView();
    };

    document.getElementById('overviewMonthSelect').addEventListener('change', (e) => syncMonth(e.target.value));
    document.getElementById('monthlyMonthSelect').addEventListener('change', (e) => syncMonth(e.target.value));

    const syncYear = (val) => {
      state.year = Number(val);
      document.getElementById('overviewYearSelect').value = String(state.year);
      document.getElementById('yearlyYearSelect').value = String(state.year);
      populateMonthAndYearSelectors();
      renderCurrentView();
    };

    document.getElementById('overviewYearSelect').addEventListener('change', (e) => syncYear(e.target.value));
    document.getElementById('yearlyYearSelect').addEventListener('change', (e) => syncYear(e.target.value));

    ['filterMonth', 'filterType', 'filterCategory'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        state.page = 1;
        renderTransactionsTable();
      });
    });
    document.getElementById('filterSearch').addEventListener('input', () => {
      state.page = 1;
      renderTransactionsTable();
    });

    document.getElementById('txPrevPageBtn').addEventListener('click', () => {
      if (state.page > 1) {
        state.page -= 1;
        renderTransactionsTable();
      }
    });
    document.getElementById('txNextPageBtn').addEventListener('click', () => {
      state.page += 1;
      renderTransactionsTable();
    });

    document.getElementById('openAddModalBtn').addEventListener('click', () => openTransactionModal());
    document.getElementById('monthlyAddBtn').addEventListener('click', () => openTransactionModal());
    document.getElementById('txListAddBtn').addEventListener('click', () => openTransactionModal());

    document.getElementById('txType').addEventListener('change', (e) => {
      populateModalCategories(e.target.value);
    });

    document.getElementById('txCustomDateTimeToggle').addEventListener('change', (e) => {
      const customFields = document.getElementById('txCustomDateTimeFields');
      customFields.hidden = !e.target.checked;
      if (!e.target.checked) {
        document.getElementById('txDate').value = '';
        document.getElementById('txTime').value = '';
      }
    });

    document.getElementById('transactionForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('txModalError');
      errBox.hidden = true;

      const id = document.getElementById('txId').value;
      const useCustomDateTime = document.getElementById('txCustomDateTimeToggle').checked;
      const payload = {
        type: document.getElementById('txType').value,
        amount: Number(document.getElementById('txAmount').value),
        category: document.getElementById('txCategory').value,
        note: document.getElementById('txNote').value.trim()
      };
      if (useCustomDateTime) {
        const customDate = document.getElementById('txDate').value;
        const customTime = document.getElementById('txTime').value;
        if (customDate) payload.date = customDate;
        if (customTime) payload.time = customTime;
      }

      try {
        const saved = id
          ? await api(`/api/transactions/${id}`, { method: 'PUT', body: JSON.stringify(payload) })
          : await api('/api/transactions', { method: 'POST', body: JSON.stringify(payload) });
        const savedDate = saved.transaction?.date;
        if (savedDate) {
          state.year = Number(savedDate.slice(0, 4));
          state.monthIndex = Number(savedDate.slice(5, 7)) - 1;
          const filterMonthEl = document.getElementById('filterMonth');
          if (filterMonthEl.value !== 'all') {
            filterMonthEl.value = String(state.monthIndex);
          }
          state.page = 1;
        }
        await loadUserCategoriesAndYears();
        if (txModalInstance) txModalInstance.hide();
        renderCurrentView();
      } catch (err) {
        errBox.hidden = false;
        errBox.textContent = err.message;
      }
    });

    document.getElementById('allTransactionsBody').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.action === 'edit') {
        const tx = state.currentList.find((t) => t.id === id);
        if (tx) openTransactionModal(tx);
      } else if (btn.dataset.action === 'delete') {
        await api(`/api/transactions/${id}`, { method: 'DELETE' });
        await loadUserCategoriesAndYears();
        renderCurrentView();
      }
    });

    document.getElementById('budgetMonthInput').addEventListener('change', () => {
      if (state.view === 'manage') renderManageView();
    });

    document.getElementById('budgetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = document.getElementById('budgetStatusMsg');
      status.textContent = '';
      try {
        const monthKey = document.getElementById('budgetMonthInput').value;
        const limitAmount = Number(document.getElementById('budgetLimitInput').value);
        await api('/api/budgets', {
          method: 'PUT',
          body: JSON.stringify({ monthKey, limitAmount })
        });
        status.textContent = `Saved limit ${formatINR(limitAmount)} for ${monthKey}.`;
      } catch (err) {
        status.textContent = err.message;
      }
    });

    document.getElementById('removeBudgetBtn').addEventListener('click', async () => {
      const status = document.getElementById('budgetStatusMsg');
      const monthKey = document.getElementById('budgetMonthInput').value;
      if (!monthKey) return;
      await api(`/api/budgets/${encodeURIComponent(monthKey)}`, { method: 'DELETE' });
      document.getElementById('budgetLimitInput').value = '';
      status.textContent = `Removed spending limit for ${monthKey}.`;
    });

    document.getElementById('categoryForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = document.getElementById('categoryStatusMsg');
      status.textContent = '';
      try {
        const name = document.getElementById('newCategoryName').value.trim();
        const type = document.getElementById('newCategoryType').value;
        await api('/api/categories', {
          method: 'POST',
          body: JSON.stringify({ name, type })
        });
        document.getElementById('newCategoryName').value = '';
        status.textContent = `Added category "${name}".`;
        await renderManageView();
      } catch (err) {
        status.textContent = err.message;
      }
    });

    document.getElementById('categoriesList').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-cat-action]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.catAction === 'delete') {
        await api(`/api/categories/${id}`, { method: 'DELETE' });
        await renderManageView();
      } else if (btn.dataset.catAction === 'rename') {
        const nextName = window.prompt('Rename category:', btn.dataset.name);
        if (!nextName || !nextName.trim() || nextName.trim() === btn.dataset.name) return;
        await api(`/api/categories/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ name: nextName.trim() })
        });
        await renderManageView();
      }
    });
  }

  async function init() {
    bindEvents();
    try {
      const res = await api('/api/auth/session');
      if (res.authenticated && res.user) {
        await enterAuthenticatedApp(res.user);
      } else {
        showAuthShell();
      }
    } catch (_) {
      showAuthShell();
    }
  }

  init();
})();
