// Calendar dates as ISO strings (YYYY-MM-DD). All math is done in UTC so that
// time zones and daylight saving never shift a day.
const DAY_MS = 86400000;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value) {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return false;
  return toISO(parseISO(value)) === value;
}

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function toISO(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  return toISO(parseISO(iso) + n * DAY_MS);
}

/** Whole days from a to b (b - a). */
export function diffDays(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(iso) {
  return new Date(parseISO(iso)).getUTCDay();
}

/** Today's date on this device, in local time. */
export function localTodayISO(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function formatDate(iso, opts = { day: 'numeric', month: 'short' }) {
  return new Date(parseISO(iso)).toLocaleDateString(undefined, { timeZone: 'UTC', ...opts });
}
