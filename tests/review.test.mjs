import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekStats, suggestGrade, gradeTrend } from '../js/engine/review.js';
import { missionsFor } from '../js/engine/missions.js';
import { tinyRoadmap, state, log, START, PROOF } from './fixtures.mjs';

const rm = tinyRoadmap();
const opts = { weeklyHours: 20, weekLength: 7, grades: rm.grades };

test('weekStats sums hours by category inside the week only', () => {
  const s = state({
    logs: {
      '2026-12-07': log({ dsa: 40, learn: 70, write: 10 }), // Monday
      '2026-12-13': log({ project: 120 }, ''), // Sunday
      '2026-12-14': log({ learn: 600 }), // Monday of week 2
    },
    dsa: [
      { mode: 'alone', date: '2026-12-07' },
      { mode: 'hints', date: '2026-12-08' },
      { mode: 'alone', date: '2026-12-14' },
    ],
    claims: { 1: { url: PROOF, at: '2026-12-12' } },
  });
  const st = weekStats(rm, s, START, 1);
  assert.deepEqual(st.range, { start: '2026-12-07', end: '2026-12-13' });
  assert.equal(st.totalHours, 4);
  assert.equal(st.hoursByCategory.project, 2);
  assert.equal(st.commitDays, 1);
  assert.equal(st.dsaAlone, 1);
  assert.equal(st.dsaHints, 1);
  assert.deepEqual(st.shipped, ['Week 1 done: W1']);
  assert.equal(st.claimed, true);
});

test('suggested grade: full hours, 7 commit days, claimed = A; nothing = F', () => {
  assert.equal(suggestGrade({ totalHours: 20, commitDays: 7, claimed: true }, opts).grade, 'A');
  assert.equal(suggestGrade({ totalHours: 0, commitDays: 0, claimed: false }, opts).grade, 'F');
  assert.equal(suggestGrade({ totalHours: 10, commitDays: 7, claimed: false }, opts).grade, 'D'); // 0.55
  assert.equal(suggestGrade({ totalHours: 20, commitDays: 5, claimed: false }, opts).grade, 'C'); // ~0.71
});

test('grade trend is sorted by week and ignores invalid grades', () => {
  const t = gradeTrend({ 3: { grade: 'B' }, 1: { grade: 'D' }, 2: { grade: 'Z' } }, rm.grades);
  assert.deepEqual(t, [
    { week: 1, grade: 'D', value: 1 },
    { week: 3, grade: 'B', value: 3 },
  ]);
});

test('missions follow the weekday schedule and the week’s unfinished tasks', () => {
  const thu = missionsFor(rm, state({ tasks: { 'w1-learn1': { done: true } } }), 1, '2026-12-10');
  assert.equal(thu.label, 'Mon–Fri');
  const learn = thu.blocks.find((b) => b.category === 'learn');
  assert.deepEqual(learn.tasks.map((t) => t.id), ['w1-learn2']);
  const sat = missionsFor(rm, state(), 1, '2026-12-12');
  assert.deepEqual(sat.blocks.map((b) => b.category), ['project', 'cert', 'dsa']);
  assert.equal(sat.blocks[1].tasks[0].id, 'w1-cert1');
});

test('missions report minutes already logged today per category', () => {
  const s = state({ logs: { '2026-12-10': log({ dsa: 25 }) } });
  const dsa = missionsFor(rm, s, 1, '2026-12-10').blocks.find((b) => b.category === 'dsa');
  assert.equal(dsa.loggedMinutes, 25);
});
