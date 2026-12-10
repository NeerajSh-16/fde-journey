import { addDays } from './dates.js';
import { isHttpUrl } from './validate.js';

/** Total minutes in a log entry. Minutes are stored per category. */
export function entryMinutes(entry) {
  if (!entry) return 0;
  const m = entry.minutes;
  if (typeof m === 'number') return Math.max(0, m);
  if (!m || typeof m !== 'object') return 0;
  return Object.values(m).reduce((sum, v) => sum + Math.max(0, Number(v) || 0), 0);
}

export function hasCommit(entry) {
  return isHttpUrl(entry?.commit);
}

/** A streak day needs both study time and a commit receipt. */
export function qualifies(entry) {
  return entryMinutes(entry) > 0 && hasCommit(entry);
}

/** Minutes logged without a commit link. */
export function isQiDeviation(entry) {
  return entryMinutes(entry) > 0 && !hasCommit(entry);
}

/**
 * Consecutive qualifying days ending today. If today is not logged yet,
 * the streak ending yesterday still stands (the day isn't over).
 */
export function currentStreak(logs, today) {
  let day = qualifies(logs?.[today]) ? today : addDays(today, -1);
  let n = 0;
  while (qualifies(logs?.[day])) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export function longestStreak(logs) {
  const days = Object.keys(logs ?? {}).filter((d) => qualifies(logs[d])).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Dates (newest first) with minutes but no commit link. */
export function qiDeviations(logs) {
  return Object.keys(logs ?? {})
    .filter((d) => isQiDeviation(logs[d]))
    .sort()
    .reverse();
}

/**
 * Consecutive finished days (ending yesterday) with zero minutes,
 * never counting days before the start date. Today is excluded: it isn't over.
 */
export function zeroRun(logs, today, startDate) {
  let day = addDays(today, -1);
  let n = 0;
  while (day >= startDate && entryMinutes(logs?.[day]) === 0) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Cracks show after `threshold` zero days in a row, until the next logged day. */
export function isCracked(logs, today, startDate, threshold = 3) {
  if (entryMinutes(logs?.[today]) > 0) return false;
  return zeroRun(logs, today, startDate) >= threshold;
}
