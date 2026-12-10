import { addDays, diffDays } from './dates.js';

/** First and last date of roadmap week n (1-based). */
export function weekRange(startDate, n, weekLength = 7) {
  const start = addDays(startDate, (n - 1) * weekLength);
  return { start, end: addDays(start, weekLength - 1) };
}

/** Roadmap week number a date falls in. Can be < 1 (before start) or > total. */
export function weekNumberOf(startDate, iso, weekLength = 7) {
  return Math.floor(diffDays(startDate, iso) / weekLength) + 1;
}

/** Where the calendar says you are. */
export function calendarPosition(startDate, today, totalWeeks, weekLength = 7) {
  const elapsed = diffDays(startDate, today);
  if (elapsed < 0) {
    return { status: 'before', week: 0, dayInWeek: 0, daysUntilStart: -elapsed };
  }
  const week = Math.floor(elapsed / weekLength) + 1;
  if (week > totalWeeks) {
    return {
      status: 'after',
      week: totalWeeks,
      dayInWeek: weekLength,
      daysPastEnd: elapsed - totalWeeks * weekLength + 1,
    };
  }
  return { status: 'during', week, dayInWeek: (elapsed % weekLength) + 1 };
}
