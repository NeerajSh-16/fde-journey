import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sessionPoints,
  totalPoints,
  bodyLevel,
  weeklyProgress,
  calendarWeekOf,
  daysSinceLastSession,
  isBodyIdle,
} from '../js/engine/body.js';
import { computeXP } from '../js/engine/xp.js';
import { cultivation } from '../js/engine/meters.js';
import { collectWarnings } from '../js/engine/warnings.js';
import { bodyConfig, tinyRoadmap, state, START } from './fixtures.mjs';

const cfg = bodyConfig();
const sess = (date, minutes, intensity = 'easy', type = 'walk') => ({ id: `${date}-${minutes}`, date, minutes, intensity, type });

test('points: minutes x intensity (easy 1, medium 1.5, hard 2)', () => {
  assert.equal(sessionPoints(cfg, sess('2026-12-07', 30, 'easy')), 30);
  assert.equal(sessionPoints(cfg, sess('2026-12-07', 30, 'medium')), 45);
  assert.equal(sessionPoints(cfg, sess('2026-12-07', 30, 'hard')), 60);
  assert.equal(totalPoints(cfg, [sess('2026-12-07', 30, 'hard'), sess('2026-12-08', 20)]), 80);
});

test('levels follow the thresholds; progress to the next level', () => {
  assert.equal(bodyLevel(cfg, 0).name, 'Mortal Body');
  assert.equal(bodyLevel(cfg, 0).level, 1);
  assert.equal(bodyLevel(cfg, 299).level, 1);
  assert.equal(bodyLevel(cfg, 300).name, 'Tempered Skin');
  assert.equal(bodyLevel(cfg, 600).progress, 0.5); // 300 -> 900
  const top = bodyLevel(cfg, 99999);
  assert.equal(top.name, 'Golden Blood');
  assert.equal(top.next, null);
  assert.equal(top.progress, 1);
});

test('body tempering never adds study XP or cultivation', () => {
  const rm = tinyRoadmap();
  const s = state({ body: { sessions: [sess('2026-12-07', 600, 'hard')], target: null } });
  assert.equal(computeXP(rm, s).total, 0);
  assert.equal(cultivation(rm, s).pct, 0);
});

test('weekly progress runs Monday to Sunday against the target', () => {
  assert.deepEqual(calendarWeekOf('2026-12-10'), { start: '2026-12-07', end: '2026-12-13' });
  assert.deepEqual(calendarWeekOf('2026-12-13'), { start: '2026-12-07', end: '2026-12-13' });
  const body = { sessions: [sess('2026-12-06', 60), sess('2026-12-07', 30), sess('2026-12-12', 45)], target: null };
  const w = weeklyProgress(cfg, body, '2026-12-10');
  assert.equal(w.sessions, 2);
  assert.equal(w.minutes, 75);
  assert.deepEqual(w.target, { kind: 'sessions', value: 3 }); // default
  assert.equal(w.met, false);
  const byMinutes = weeklyProgress(cfg, { ...body, target: { kind: 'minutes', value: 150 } }, '2026-12-10');
  assert.equal(byMinutes.value, 75);
  assert.equal(byMinutes.pct, 50);
});

test('a gentle warning after 7 days with no session', () => {
  const body = { sessions: [sess('2026-12-07', 30)], target: null };
  assert.equal(daysSinceLastSession(body, '2026-12-13', START), 6);
  assert.equal(isBodyIdle(cfg, body, '2026-12-13', START), false);
  assert.equal(isBodyIdle(cfg, body, '2026-12-14', START), true);
  // never trained: counted from the plan start, and nothing before it
  assert.equal(daysSinceLastSession({ sessions: [] }, '2026-12-05', START), null);
  assert.equal(isBodyIdle(cfg, { sessions: [] }, '2026-12-14', START), true);
  const w = collectWarnings(tinyRoadmap(), state({ body }), '2026-12-14', START).find((x) => x.id === 'body');
  assert.equal(w.gentle, true);
});
