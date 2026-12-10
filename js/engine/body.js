// Body tempering: physical training. Separate from cultivation; it never adds study XP.
import { addDays, diffDays, dayOfWeek } from './dates.js';

export function intensityMultiplier(cfg, intensity) {
  return cfg.intensities.find((i) => i.id === intensity)?.multiplier ?? 1;
}

/** Tempering points for one session: minutes x intensity multiplier. */
export function sessionPoints(cfg, s) {
  const minutes = Math.max(0, Number(s?.minutes) || 0);
  return minutes * intensityMultiplier(cfg, s?.intensity);
}

export function totalPoints(cfg, sessions) {
  return (sessions ?? []).reduce((sum, s) => sum + sessionPoints(cfg, s), 0);
}

/** The level for a point total, and progress (0..1) to the next one. */
export function bodyLevel(cfg, points) {
  const levels = cfg.levels;
  let index = 0;
  for (let i = 0; i < levels.length; i++) if (points >= levels[i].points) index = i;
  const cur = levels[index];
  const next = levels[index + 1] ?? null;
  const progress = next ? (points - cur.points) / (next.points - cur.points) : 1;
  return { index, level: index + 1, name: cur.name, points, next, progress: Math.max(0, Math.min(1, progress)) };
}

/** Monday-to-Sunday calendar week containing a date. */
export function calendarWeekOf(iso, weekStartsOn = 1) {
  const offset = (dayOfWeek(iso) - weekStartsOn + 7) % 7;
  const start = addDays(iso, -offset);
  return { start, end: addDays(start, 6) };
}

export function effectiveTarget(cfg, body) {
  const t = body?.target;
  if (t && (t.kind === 'sessions' || t.kind === 'minutes') && Number(t.value) > 0) return { kind: t.kind, value: Number(t.value) };
  return cfg.defaultTarget;
}

/** This week's sessions and minutes against the weekly target. */
export function weeklyProgress(cfg, body, today, weekStartsOn = 1) {
  const range = calendarWeekOf(today, weekStartsOn);
  const inWeek = (body?.sessions ?? []).filter((s) => s.date >= range.start && s.date <= range.end);
  const minutes = inWeek.reduce((sum, s) => sum + Math.max(0, Number(s.minutes) || 0), 0);
  const target = effectiveTarget(cfg, body);
  const value = target.kind === 'sessions' ? inWeek.length : minutes;
  return { range, sessions: inWeek.length, minutes, target, value, pct: Math.min(100, (value / target.value) * 100), met: value >= target.value };
}

/** Days since the last session (or since the plan start if none yet). Null before the plan starts. */
export function daysSinceLastSession(body, today, startDate) {
  const dates = (body?.sessions ?? []).map((s) => s.date).filter((d) => d <= today).sort();
  if (dates.length) return diffDays(dates[dates.length - 1], today);
  if (today < startDate) return null;
  return diffDays(startDate, today);
}

export function isBodyIdle(cfg, body, today, startDate) {
  const d = daysSinceLastSession(body, today, startDate);
  return d !== null && d >= cfg.inactivityDays;
}
