import { getCurrentIST } from './time.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidDateString(str) {
  if (typeof str !== 'string' || !DATE_RE.test(str)) return false;
  const parsed = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === str;
}

export function isValidTimeString(str) {
  return typeof str === 'string' && TIME_RE.test(str);
}

export function isValidMonthKey(str) {
  if (typeof str !== 'string' || !MONTH_KEY_RE.test(str)) return false;
  const month = Number(str.slice(5, 7));
  return month >= 1 && month <= 12;
}

export function validateEmail(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim().toLowerCase());
}

export function validatePositiveInt(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  const rounded = Math.round(num);
  return rounded > 0 ? rounded : null;
}

export function validateTransactionInput(body, now = new Date()) {
  const type = body?.type;
  if (type !== 'income' && type !== 'expense') {
    return { error: 'Type must be "income" or "expense".' };
  }

  const amount = validatePositiveInt(body?.amount);
  if (!amount) {
    return { error: 'Amount must be a positive number.' };
  }

  const istNow = getCurrentIST(now);
  const rawDate = typeof body?.date === 'string' ? body.date.trim() : '';
  let date = istNow.date;
  if (rawDate !== '') {
    if (!isValidDateString(rawDate)) {
      return { error: 'Date must be a valid YYYY-MM-DD value.' };
    }
    date = rawDate;
  }

  const rawTime = typeof body?.time === 'string' ? body.time.trim() : '';
  let time = istNow.time;
  if (rawTime !== '') {
    if (!isValidTimeString(rawTime)) {
      return { error: 'Time must be a valid HH:MM (24-hour) value.' };
    }
    time = rawTime;
  }

  const category = typeof body?.category === 'string' ? body.category.trim() : '';
  if (!category || category.length > 40) {
    return { error: 'Category is required (1-40 characters).' };
  }

  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 120) : '';

  return { value: { type, amount, date, time, category, note } };
}

export function validateCategoryInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 40) {
    return { error: 'Category name must be 1-40 characters.' };
  }

  const type = body?.type;
  if (type !== 'income' && type !== 'expense') {
    return { error: 'Type must be "income" or "expense".' };
  }

  return { value: { name, type } };
}
