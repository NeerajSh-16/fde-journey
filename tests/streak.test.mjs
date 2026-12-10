import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  entryMinutes,
  qualifies,
  currentStreak,
  longestStreak,
  qiDeviations,
  zeroRun,
  isCracked,
} from '../js/engine/streak.js';
import { log } from './fixtures.mjs';

const START = '2026-12-10'; // streak logic only needs some start date

test('entryMinutes sums categories and ignores junk', () => {
  assert.equal(entryMinutes({ minutes: { dsa: 40, learn: 70, write: '10', bad: 'x', neg: -5 } }), 120);
  assert.equal(entryMinutes(undefined), 0);
  assert.equal(entryMinutes({}), 0);
});

test('a streak day needs minutes > 0 AND a commit link', () => {
  assert.equal(qualifies(log(30)), true);
  assert.equal(qualifies(log(30, '')), false);
  assert.equal(qualifies(log(30, 'github.com/no-scheme')), false);
  assert.equal(qualifies(log(0)), false);
});

test('current streak counts back from today', () => {
  const logs = { '2026-12-10': log(60), '2026-12-11': log(60), '2026-12-12': log(60) };
  assert.equal(currentStreak(logs, '2026-12-12'), 3);
});

test('today not yet logged: the streak ending yesterday still counts', () => {
  const logs = { '2026-12-10': log(60), '2026-12-11': log(60) };
  assert.equal(currentStreak(logs, '2026-12-12'), 2);
});

test('a missed day breaks the streak', () => {
  const logs = { '2026-12-10': log(60), '2026-12-12': log(60) };
  assert.equal(currentStreak(logs, '2026-12-13'), 1);
  assert.equal(currentStreak(logs, '2026-12-14'), 0);
});

test('a day without a commit link breaks the streak', () => {
  const logs = { '2026-12-10': log(60), '2026-12-11': log(60, ''), '2026-12-12': log(60) };
  assert.equal(currentStreak(logs, '2026-12-12'), 1);
});

test('longest streak finds the best run, across month boundaries', () => {
  const logs = {
    '2026-12-30': log(10), '2026-12-31': log(10), '2027-01-01': log(10), '2027-01-02': log(10),
    '2027-01-05': log(10), '2027-01-06': log(10),
  };
  assert.equal(longestStreak(logs), 4);
  assert.equal(longestStreak({}), 0);
});

test('Qi deviation: minutes logged with no commit link, newest first', () => {
  const logs = {
    '2026-12-10': log(30, ''),
    '2026-12-11': log(30),
    '2026-12-12': log(0, ''),
    '2026-12-13': log(30, 'nope'),
  };
  assert.deepEqual(qiDeviations(logs), ['2026-12-13', '2026-12-10']);
});

test('zeroRun counts finished zero days back from yesterday, never before the start date', () => {
  assert.equal(zeroRun({}, START, START), 0);
  assert.equal(zeroRun({}, '2026-12-12', START), 2);
  const logs = { '2026-12-11': log(30) };
  assert.equal(zeroRun(logs, '2026-12-15', START), 3);
});

test('cracks appear after 3 zero days in a row', () => {
  const logs = { '2026-12-10': log(30) };
  assert.equal(isCracked(logs, '2026-12-13', START), false); // 11, 12 = 2 zero days
  assert.equal(isCracked(logs, '2026-12-14', START), true); // 11, 12, 13
});

test('cracks clear on the next logged day, even without a commit link', () => {
  const logs = { '2026-12-10': log(30), '2026-12-14': log(15, '') };
  assert.equal(isCracked(logs, '2026-12-14', START), false);
  assert.equal(isCracked(logs, '2026-12-15', START), false);
});

test('an entry with 0 minutes is still a zero day', () => {
  const logs = { '2026-12-10': log(30), '2026-12-11': log(0), '2026-12-12': log(0), '2026-12-13': log(0) };
  assert.equal(isCracked(logs, '2026-12-14', START), true);
});
