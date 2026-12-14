const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const longDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const currency = new Intl.NumberFormat('en-EG', {
  style: 'currency',
  currency: 'EGP',
  currencyDisplay: 'code',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const pad = (value) => String(value).padStart(2, '0');

/** The browser's calendar date as YYYY-MM-DD (not the UTC date). */
export function todayDateOnly(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A date-only value shifted by whole calendar days. */
export function addDaysDateOnly(days, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return todayDateOnly(date);
}

/** A value for <input type="datetime-local"> in the browser's time zone. */
export function todayDateTimeLocal(now = new Date()) {
  return `${todayDateOnly(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function parseDate(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00`);
  }
  return new Date(value);
}

export function formatDate(value) {
  const date = parseDate(value);
  return date ? shortDate.format(date) : '—';
}

export function formatLongDate(value = new Date()) {
  return longDate.format(value);
}

export function formatNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? number.format(parsed) : '0';
}

export function formatCurrency(value) {
  const parsed = Number(value);
  return currency.format(Number.isFinite(parsed) ? parsed : 0);
}

export function daysUntil(value) {
  const date = parseDate(value);
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

export function deadlineHint(value) {
  const days = daysUntil(value);
  if (days === null) return null;
  if (days <= 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days <= 7) return `Due in ${days} days`;
  return null;
}
