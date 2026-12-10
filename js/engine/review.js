import { addDays } from './dates.js';
import { weekRange } from './calendar.js';
import { hasCommit, entryMinutes } from './streak.js';
import { isClaimed } from './reality.js';

function inRange(iso, range) {
  return typeof iso === 'string' && iso >= range.start && iso <= range.end;
}

/** Facts for one roadmap week's review, computed from logs and records in its date range. */
export function weekStats(roadmap, state, startDate, n) {
  const range = weekRange(startDate, n, roadmap.calendar.weekLength);
  const minutes = Object.fromEntries(roadmap.categories.map((c) => [c.id, 0]));
  let commitDays = 0;
  let totalMin = 0;
  for (let d = range.start; d <= range.end; d = addDays(d, 1)) {
    const e = state.logs?.[d];
    if (!e) continue;
    if (e.minutes && typeof e.minutes === 'object') {
      for (const [cat, v] of Object.entries(e.minutes)) {
        if (cat in minutes) minutes[cat] += Math.max(0, Number(v) || 0);
      }
    }
    totalMin += entryMinutes(e);
    if (hasCommit(e)) commitDays++;
  }
  const dsa = (state.dsa ?? []).filter((p) => inRange(p.date, range));
  const shipped = [];
  for (const p of roadmap.projects) {
    if (inRange(state.ships?.[p.id]?.at, range)) shipped.push(p.name);
  }
  for (const w of roadmap.weeks) {
    if (inRange(state.claims?.[w.n]?.at, range)) shipped.push(`Week ${w.n} done: ${w.title}`);
  }
  return {
    range,
    hoursByCategory: Object.fromEntries(Object.entries(minutes).map(([k, v]) => [k, v / 60])),
    totalHours: totalMin / 60,
    commitDays,
    dsaAlone: dsa.filter((p) => p.mode === 'alone').length,
    dsaHints: dsa.filter((p) => p.mode === 'hints').length,
    shipped,
    claimed: isClaimed(state.claims, n),
  };
}

/** A suggested grade. You choose the real one; this keeps you honest. */
export function suggestGrade(stats, { weeklyHours, weekLength = 7, grades }) {
  const score =
    0.5 * Math.min(1, stats.totalHours / weeklyHours) +
    0.3 * Math.min(1, stats.commitDays / weekLength) +
    0.2 * (stats.claimed ? 1 : 0);
  const cutoffs = [0.9, 0.75, 0.6, 0.4];
  const idx = cutoffs.findIndex((c) => score >= c);
  return { score, grade: grades[idx === -1 ? grades.length - 1 : Math.min(idx, grades.length - 1)] };
}

/** Grades over time as points: best grade = highest value. */
export function gradeTrend(reviews, grades) {
  return Object.entries(reviews ?? {})
    .filter(([, r]) => grades.includes(r?.grade))
    .map(([week, r]) => ({ week: Number(week), grade: r.grade, value: grades.length - 1 - grades.indexOf(r.grade) }))
    .sort((a, b) => a.week - b.week);
}
