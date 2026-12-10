import { test } from 'node:test';
import assert from 'node:assert/strict';
import { realityBar, completedWeeks } from '../js/engine/reality.js';
import { calendarPosition, weekRange, weekNumberOf } from '../js/engine/calendar.js';
import { dayOfWeek } from '../js/engine/dates.js';
import { planChangeError, applyPlanChange, planHistoryNewestFirst } from '../js/engine/plan.js';
import { START, PROOF, realRoadmap, state } from './fixtures.mjs';

const bar = (today, claims = {}, totalWeeks = 16) => realityBar({ startDate: START, today, claims, totalWeeks });
const claimed = (...ns) => Object.fromEntries(ns.map((n) => [n, { url: PROOF }]));

// ---------- Date calculation ----------

test('the plan starts Monday 7 Dec 2026 and every week runs Monday to Sunday', () => {
  const rm = realRoadmap();
  assert.equal(rm.calendar.defaultStartDate, '2026-12-07');
  for (let n = 1; n <= 16; n++) {
    const r = weekRange(rm.calendar.defaultStartDate, n);
    assert.equal(dayOfWeek(r.start), 1, `week ${n} starts on a Monday`);
    assert.equal(dayOfWeek(r.end), 0, `week ${n} ends on a Sunday`);
  }
});

test('week dates are computed from the start date', () => {
  assert.deepEqual(weekRange(START, 1), { start: '2026-12-07', end: '2026-12-13' });
  assert.deepEqual(weekRange(START, 4), { start: '2026-12-28', end: '2027-01-03' }); // across the year end
  assert.deepEqual(weekRange(START, 16), { start: '2027-03-22', end: '2027-03-28' });
});

test('calendar position: week and day (Mon = day 1, Sun = day 7)', () => {
  assert.deepEqual(calendarPosition(START, '2026-12-07', 16), { status: 'during', week: 1, dayInWeek: 1 });
  assert.deepEqual(calendarPosition(START, '2026-12-10', 16), { status: 'during', week: 1, dayInWeek: 4 }); // Thursday
  assert.deepEqual(calendarPosition(START, '2026-12-13', 16), { status: 'during', week: 1, dayInWeek: 7 }); // Sunday
  assert.deepEqual(calendarPosition(START, '2026-12-14', 16), { status: 'during', week: 2, dayInWeek: 1 });
  assert.equal(weekNumberOf(START, '2026-12-06'), 0);
});

test('before the start and after the end', () => {
  assert.equal(calendarPosition(START, '2026-12-05', 16).daysUntilStart, 2);
  const after = calendarPosition(START, '2027-03-29', 16);
  assert.equal(after.status, 'after');
  assert.equal(after.daysPastEnd, 1);
});

// ---------- Reality bar ----------

test('completed weeks are counted in order; a gap stops the count', () => {
  assert.equal(completedWeeks(claimed(1, 2, 4), 16), 2);
  assert.equal(completedWeeks(claimed(2, 3), 16), 0);
  assert.equal(completedWeeks({ 1: { url: 'bad' } }, 16), 0);
});

test('inside the due week: in progress with days left, never "on pace"', () => {
  const r = bar('2026-12-10');
  assert.equal(r.status, 'in-progress');
  assert.equal(r.gapDays, 0);
  assert.equal(r.dueDate, '2026-12-13');
  assert.equal(r.dueInDays, 3);
  assert.equal(bar('2026-12-13').dueInDays, 0); // Sunday: due today
});

test('no state is ever called "on pace"', () => {
  for (const day of ['2026-12-01', '2026-12-07', '2026-12-10', '2026-12-14', '2027-02-01', '2027-04-30']) {
    for (const c of [{}, claimed(1), claimed(1, 2, 3)]) assert.notEqual(bar(day, c).status, 'on-pace');
  }
});

test('Monday after an unclaimed week: 1 day behind', () => {
  const r = bar('2026-12-14');
  assert.equal(r.status, 'behind');
  assert.equal(r.gapDays, 1);
  assert.equal(bar('2026-12-27').gapDays, 14);
});

test('behind: calendar in Week 5, only Week 1 claimed', () => {
  const r = bar('2027-01-06', claimed(1)); // Week 2 ended Sun 20 Dec
  assert.equal(r.calendar.week, 5);
  assert.equal(r.calendar.dayInWeek, 3);
  assert.equal(r.completed, 1);
  assert.equal(r.gapDays, 17);
  assert.equal(r.status, 'behind');
});

test('claimed early: ahead by the days until the next week starts', () => {
  const r = bar('2026-12-11', claimed(1));
  assert.equal(r.workingWeek, 2);
  assert.equal(r.gapDays, -3); // Week 2 starts Mon 14 Dec
  assert.equal(r.status, 'ahead');
});

test('before the plan starts: not started', () => {
  assert.equal(bar('2026-12-05').status, 'not-started');
});

test('everything claimed: complete', () => {
  const all = claimed(1, 2, 3, 4);
  const r = realityBar({ startDate: START, today: '2026-12-30', claims: all, totalWeeks: 4 });
  assert.equal(r.status, 'complete');
  assert.equal(r.gapDays, -5); // weeks end Sun 3 Jan
  const after = realityBar({ startDate: START, today: '2027-02-01', claims: all, totalWeeks: 4 });
  assert.equal(after.gapDays, 0);
  assert.ok(!Object.is(after.gapDays, -0));
});

// ---------- Plan start changes ----------

test('a plan change needs a Monday, a different date and a typed reason', () => {
  const base = { current: START, weekStartsOn: 1 };
  assert.match(planChangeError({ ...base, next: '2026-12-15', reason: 'Fell sick for a week.' }), /Monday/);
  assert.match(planChangeError({ ...base, next: START, reason: 'Fell sick for a week.' }), /already/);
  assert.match(planChangeError({ ...base, next: '2026-12-14', reason: '' }), /reason/);
  assert.match(planChangeError({ ...base, next: '2026-12-14', reason: 'sick' }), /reason/);
  assert.equal(planChangeError({ ...base, next: '2026-12-14', reason: 'Fell sick for a week.' }), null);
});

test('a plan change is recorded in history and applied', () => {
  const s = state();
  applyPlanChange(s, { from: START, to: '2026-12-14', reason: '  Fell sick for a week. ', at: '2026-12-12T10:00:00Z' });
  applyPlanChange(s, { from: '2026-12-14', to: '2026-12-21', reason: 'Travel for a wedding.', at: '2026-12-19T10:00:00Z' });
  assert.equal(s.settings.startDate, '2026-12-21');
  assert.equal(s.planHistory.length, 2);
  assert.equal(s.planHistory[0].reason, 'Fell sick for a week.');
  assert.equal(planHistoryNewestFirst(s)[0].to, '2026-12-21');
});
