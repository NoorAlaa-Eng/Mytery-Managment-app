function toDateOnly(value) {
  if (!value) return null;
  return new Date(value).toISOString().slice(0, 10);
}

/**
 * The agency's current calendar date as `YYYY-MM-DD`.
 *
 * Every "today" comparison and default in this API uses this instead of
 * `new Date().toISOString()`, because the ISO form is UTC: at 00:30 in Cairo the UTC
 * date is still yesterday, which made "a payment cannot be dated in the future" reject
 * a payment dated today, and filed new assignments and visits one day early.
 *
 * It reads the server's own time zone. A deployment that spans time zones would need an
 * explicit business time zone instead.
 */
function businessToday(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function toIsoString(value) {
  if (!value) return null;
  return new Date(value).toISOString();
}

function toNumber(value) {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function toMoney(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function dateOnlyToDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

function dateTimeToDate(value) {
  return new Date(value);
}

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

module.exports = {
  toDateOnly,
  toIsoString,
  toNumber,
  toMoney,
  dateOnlyToDate,
  dateTimeToDate,
  round2,
  businessToday,
};
