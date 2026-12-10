import { diffDays, addDays } from './dates.js';
import { calendarPosition, weekRange } from './calendar.js';
import { isHttpUrl } from './validate.js';

export function isClaimed(claims, n) {
  return isHttpUrl(claims?.[n]?.url);
}

/** Weeks completed in order from week 1. A gap stops the count: honesty over totals. */
export function completedWeeks(claims, totalWeeks) {
  let n = 0;
  while (n < totalWeeks && isClaimed(claims, n + 1)) n++;
  return n;
}

/**
 * The reality bar: the calendar's week and day vs the last week actually completed.
 *
 * status is one of:
 *   'behind'      gapDays > 0: days past the deadline (Sunday) of the next unfinished week
 *   'in-progress' gapDays = 0: you are inside the week that is due; dueInDays says how long is left
 *   'ahead'       gapDays < 0: the next unfinished week hasn't started yet
 *   'not-started' the plan start date is in the future and nothing is claimed
 *   'complete'    every week claimed
 * There is deliberately no "on pace" state: being inside a week is not the same as being on pace.
 */
export function realityBar({ startDate, today, claims, totalWeeks, weekLength = 7 }) {
  const calendar = calendarPosition(startDate, today, totalWeeks, weekLength);
  const completed = completedWeeks(claims, totalWeeks);
  const finished = completed === totalWeeks;
  const workingWeek = finished ? totalWeeks : completed + 1;

  if (finished) {
    const dayAfterEnd = addDays(weekRange(startDate, totalWeeks, weekLength).end, 1);
    const ahead = Math.max(0, diffDays(today, dayAfterEnd));
    return { calendar, completed, workingWeek, finished, gapDays: ahead ? -ahead : 0, status: 'complete', dueDate: null, dueInDays: null };
  }

  const { start, end } = weekRange(startDate, workingWeek, weekLength);
  let gapDays = 0;
  let status = 'in-progress';
  if (today > end) {
    gapDays = diffDays(end, today);
    status = 'behind';
  } else if (today < start) {
    gapDays = -diffDays(today, start);
    status = calendar.status === 'before' && completed === 0 ? 'not-started' : 'ahead';
  }
  return {
    calendar,
    completed,
    workingWeek,
    finished,
    gapDays,
    status,
    dueDate: end,
    dueInDays: status === 'in-progress' ? diffDays(today, end) : null,
  };
}
