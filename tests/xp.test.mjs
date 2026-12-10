import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeXP, maxXP } from '../js/engine/xp.js';
import { tinyRoadmap, realRoadmap, state, PROOF } from './fixtures.mjs';

const rm = tinyRoadmap();

test('empty state has zero XP', () => {
  assert.equal(computeXP(rm, state()).total, 0);
});

test('Learn and Cert are 5 XP; Build and the DSA checkbox give none', () => {
  const s = state({
    tasks: {
      'w1-learn1': { done: true },
      'w1-learn2': { done: true },
      'w1-cert1': { done: true },
      'w1-build1': { done: true },
      'w1-dsa1': { done: true },
    },
  });
  const xp = computeXP(rm, s);
  assert.equal(xp.tasks, 15);
  assert.equal(xp.total, 15);
});

test('unchecked tasks (done: false) give nothing', () => {
  assert.equal(computeXP(rm, state({ tasks: { 'w1-learn1': { done: false } } })).total, 0);
});

test('DSA log: alone 10, with hints 5, unknown mode 0', () => {
  const s = state({
    dsa: [
      { mode: 'alone', date: '2026-12-10' },
      { mode: 'alone', date: '2026-12-11' },
      { mode: 'hints', date: '2026-12-12' },
      { mode: 'peeked', date: '2026-12-12' },
    ],
  });
  assert.equal(computeXP(rm, s).dsa, 25);
});

test('Done when is 50 XP and needs a valid proof URL', () => {
  const s = state({ claims: { 1: { url: PROOF }, 2: { url: 'not a url' }, 3: { url: '' } } });
  assert.equal(computeXP(rm, s).doneWhen, 50);
});

test('shipping a project is 100 XP; tribulation is 200 XP', () => {
  const s = state({
    ships: { P0: { url: PROOF } },
    tribulations: { 'trib-1': { how: 'Wrote it from memory in 25 min.' }, 'trib-2': { how: '   ' } },
  });
  const xp = computeXP(rm, s);
  assert.equal(xp.projects, 100);
  assert.equal(xp.tribulations, 200);
  assert.equal(xp.total, 300);
});

test('total is the sum of every source', () => {
  const s = state({
    tasks: { 'w1-learn1': { done: true } },
    dsa: [{ mode: 'alone' }],
    claims: { 1: { url: PROOF } },
    ships: { P0: { url: PROOF } },
    tribulations: { 'trib-1': { how: 'ok' } },
  });
  assert.equal(computeXP(rm, s).total, 5 + 10 + 50 + 100 + 200);
});

test('maxXP: tasks + DSA target solved alone + all claims, ships and tribulations', () => {
  // tasks: learn 3x5 + cert 5 = 20; dsa 4x10 = 40; 4 weeks x 50 = 200; 1 project = 100; 2 tribs = 400
  assert.equal(maxXP(rm), 20 + 40 + 200 + 100 + 400);
});

test('maxXP for the real roadmap is positive and covers 16 Done-whens', () => {
  const real = realRoadmap();
  assert.ok(maxXP(real) > 16 * 50);
});
