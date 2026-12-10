import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cultivation, isUnstableFoundation } from '../js/engine/meters.js';
import { collectWarnings } from '../js/engine/warnings.js';
import { tinyRoadmap, state, log, START, PROOF } from './fixtures.mjs';

const rm = tinyRoadmap();
const ids = (ws) => ws.map((w) => w.id);
const trained = (date) => ({ body: { sessions: [{ date, minutes: 30, intensity: 'easy', type: 'walk' }], target: null } });

test('cultivation averages the XP share and the hours share', () => {
  // max XP = 760; 380 XP = 50%. 20 h of 40 h = 50%. Average = 50.
  const s = state({
    claims: { 1: { url: PROOF } },
    ships: { P0: { url: PROOF } },
    tribulations: { 'trib-1': { how: 'ok' } },
    // 50 + 100 + 200 + learn 15 + cert 5 + DSA alone 10 = 380
    tasks: { 'w1-learn1': { done: true }, 'w1-learn2': { done: true }, 'w2-learn1': { done: true }, 'w1-cert1': { done: true } },
    dsa: [{ mode: 'alone' }],
    logs: { '2026-12-07': log({ project: 1200 }) },
  });
  const c = cultivation(rm, s);
  assert.equal(c.xp, 380);
  assert.equal(c.hours, 20);
  assert.equal(c.pct, 50);
});

test('cultivation shares are capped at 100%', () => {
  const s = state({ logs: { '2026-12-07': log({ project: 60 * 1000 }) } });
  assert.equal(cultivation(rm, s).hoursShare, 1);
});

test('unstable foundation only when more than 30 points ahead', () => {
  assert.equal(isUnstableFoundation(50, 20, 30), false);
  assert.equal(isUnstableFoundation(50.1, 20, 30), true);
  assert.equal(isUnstableFoundation(0, 0, 30), false);
});

test('collectWarnings: a fresh start has no warnings', () => {
  assert.deepEqual(collectWarnings(rm, state(), START, START), []);
});

test('collectWarnings raises Unstable foundation', () => {
  const s = state({ logs: { '2026-12-07': log({ project: 60 * 40 }) } });
  assert.ok(ids(collectWarnings(rm, s, '2026-12-07', START)).includes('unstable'));
});

test('collectWarnings raises Qi deviation for recent days only', () => {
  const s = state({ logs: { '2026-12-07': log(30, '') } });
  const w = collectWarnings(rm, s, '2026-12-08', START).find((x) => x.id === 'qi');
  assert.deepEqual(w.dates, ['2026-12-07']);
  assert.ok(!ids(collectWarnings(rm, s, '2026-12-17', START)).includes('qi'));
});

test('collectWarnings raises cracks after three zero days', () => {
  assert.ok(ids(collectWarnings(rm, state(trained('2026-12-09')), '2026-12-10', START)).includes('cracks'));
  assert.ok(!ids(collectWarnings(rm, state(), '2026-12-09', START)).includes('cracks'));
});

test('collectWarnings raises "behind" past a week of slip', () => {
  // Week 1 ends Sun 13 Dec. 20 Dec = 7 days behind, 21 Dec = 8.
  assert.ok(!ids(collectWarnings(rm, state(trained('2026-12-19')), '2026-12-20', START)).includes('behind'));
  assert.ok(ids(collectWarnings(rm, state(trained('2026-12-20')), '2026-12-21', START)).includes('behind'));
});
