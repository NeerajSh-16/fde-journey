import { dayOfWeek } from './dates.js';
import { weekByN } from './gating.js';

/**
 * Today's sect missions: the schedule blocks for this weekday, each paired with
 * the current week's unfinished tasks of the same category, plus how many
 * minutes of that category you've already logged today.
 */
export function missionsFor(roadmap, state, weekN, iso) {
  const dow = dayOfWeek(iso);
  const day = roadmap.schedule.find((s) => s.days.includes(dow));
  const week = weekByN(roadmap, weekN);
  if (!day || !week) return { label: null, hours: 0, blocks: [] };
  const logged = state.logs?.[iso]?.minutes ?? {};
  const planned = {};
  for (const b of day.blocks) planned[b.category] = (planned[b.category] ?? 0) + b.minutes;
  const blocks = day.blocks.map((b) => ({
    ...b,
    tasks: week.tasks.filter((t) => t.category === b.category && !state.tasks?.[t.id]?.done),
    loggedMinutes: Math.max(0, Number(logged[b.category]) || 0),
    plannedForCategory: planned[b.category],
  }));
  return { label: day.label, hours: day.hours, blocks };
}
