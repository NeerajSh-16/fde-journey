import { isISODate, dayOfWeek } from './dates.js';
import { hasText } from './validate.js';

/**
 * Why a plan start change is not allowed, or null if it is.
 * Every change needs a typed reason, and the new date must be a week-start day
 * (Monday), so weeks always run Monday to Sunday.
 */
export function planChangeError({ current, next, reason, weekStartsOn = 1 }) {
  if (!isISODate(next)) return 'Pick a valid date.';
  if (dayOfWeek(next) !== weekStartsOn) return 'The plan must start on a Monday, so weeks run Monday to Sunday.';
  if (next === current) return 'That is already the plan start date.';
  if (!hasText(reason, 10)) return 'Type the reason for this change (at least a short sentence). Slips are recorded, not hidden.';
  return null;
}

/** Records a change in the visible history and applies it. Mutates state. */
export function applyPlanChange(state, { from, to, reason, at, source = 'you' }) {
  state.planHistory.push({ from, to, reason: reason.trim(), at, source });
  state.settings.startDate = to;
}

/** History newest first. */
export function planHistoryNewestFirst(state) {
  return [...(state.planHistory ?? [])].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
