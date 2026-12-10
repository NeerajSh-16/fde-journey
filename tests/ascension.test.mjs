import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ascensionErrors,
  isDefined,
  missingFields,
  isNodeUnlocked,
  nodeStatus,
  stageBlocker,
  trialBlocker,
  isNodeComplete,
  ascensionPosition,
  stepState,
  unlockRequirement,
} from '../js/engine/ascension.js';
import { normalizeState, emptyState, STATE_VERSION } from '../js/engine/state.js';
import { tinyRoadmap, state, PROOF } from './fixtures.mjs';

const rm = tinyRoadmap();
const [r3, crossing, s2realm] = rm.ascension.nodes;

// Every roadmap week claimed and every tribulation passed.
const roadmapDone = () => ({
  claims: { 1: { url: PROOF }, 2: { url: PROOF }, 3: { url: PROOF }, 4: { url: PROOF } },
  tribulations: { 'trib-1': { how: 'a' }, 'trib-2': { how: 'b' } },
});
const r3Done = { r3: { stages: { 0: { url: PROOF }, 1: { url: PROOF } }, trial: { how: 'passed it' } } };

test('the fixture path is valid', () => {
  assert.deepEqual(ascensionErrors(rm), []);
});

test('everything beyond the roadmap starts locked', () => {
  for (const n of rm.ascension.nodes) assert.equal(nodeStatus(rm, state(), n), 'locked');
  assert.match(stageBlocker(rm, state(), r3, 0), /Locked/);
  assert.match(unlockRequirement(rm, 'r3'), /16-week roadmap/);
});

test('the first realm unlocks only when every roadmap realm is complete', () => {
  // All weeks claimed but the last tribulation missing: still locked.
  const almost = state({ ...roadmapDone(), tribulations: { 'trib-1': { how: 'a' } } });
  assert.equal(isNodeUnlocked(rm, almost, 'r3'), false);
  // Tribulations passed but a week unclaimed: still locked.
  const missingWeek = state({ ...roadmapDone(), claims: { 1: { url: PROOF }, 2: { url: PROOF }, 3: { url: PROOF } } });
  assert.equal(isNodeUnlocked(rm, missingWeek, 'r3'), false);
  assert.equal(nodeStatus(rm, state(roadmapDone()), r3), 'open');
});

test('realm stages are claimed in order with proof, and the Peak needs the trial', () => {
  const s = state(roadmapDone());
  assert.equal(stageBlocker(rm, s, r3, 0), null);
  assert.match(stageBlocker(rm, s, r3, 1), /Early first/);
  assert.match(trialBlocker(rm, s, r3), /opens at the Peak/);
  s.ascension = { r3: { stages: { 0: { url: PROOF } } } };
  assert.equal(trialBlocker(rm, s, r3), null);
  assert.match(stageBlocker(rm, s, r3, 1), /trial/);
  s.ascension.r3.trial = { how: 'passed it' };
  assert.equal(stageBlocker(rm, s, r3, 1), null);
  assert.equal(isNodeComplete(rm, s, r3), false);
  s.ascension.r3.stages[1] = { url: PROOF };
  assert.equal(isNodeComplete(rm, s, r3), true);
});

test('a claim needs a real proof URL, and a trial needs a written answer', () => {
  const s = state({ ...roadmapDone(), ascension: { r3: { stages: { 0: { url: 'not a url' }, 1: { url: PROOF } }, trial: { how: '  ' } } } });
  assert.equal(stageBlocker(rm, s, r3, 0), null);
  assert.equal(isNodeComplete(rm, s, r3), false);
});

test('a crossing unlocks only when the realm before it is complete, and completes when its trial is passed', () => {
  const half = state({ ...roadmapDone(), ascension: { r3: { stages: { 0: { url: PROOF }, 1: { url: PROOF } } } } });
  assert.equal(nodeStatus(rm, half, crossing), 'locked');
  const s = state({ ...roadmapDone(), ascension: { ...r3Done } });
  assert.equal(nodeStatus(rm, s, crossing), 'open');
  assert.equal(trialBlocker(rm, s, crossing), null);
  assert.equal(stepState(rm, s, rm.steps[1]), 'locked');
  s.ascension['crossing-1-2'] = { trial: { how: 'crossed' } };
  assert.equal(nodeStatus(rm, s, crossing), 'complete');
  assert.equal(stepState(rm, s, rm.steps[0]), 'complete');
  assert.equal(stepState(rm, s, rm.steps[1]), 'active');
});

test('a "To be defined" node can open but cannot be progressed', () => {
  const s = state({ ...roadmapDone(), ascension: { ...r3Done, 'crossing-1-2': { trial: { how: 'crossed' } } } });
  assert.equal(isDefined(rm, s2realm), false);
  assert.deepEqual(missingFields(rm, s2realm), ['name', 'Early goal', 'Peak goal', 'trial name', 'trial description']);
  assert.equal(nodeStatus(rm, s, s2realm), 'undefined');
  assert.match(stageBlocker(rm, s, s2realm, 0), /Still to be defined/);
  assert.match(trialBlocker(rm, s, s2realm), /Still to be defined/);
  // Even if progress was recorded, an undefined node never counts as complete.
  s.ascension['step-2-realm-1'] = { stages: { 0: { url: PROOF }, 1: { url: PROOF } }, trial: { how: 'x' } };
  assert.equal(isNodeComplete(rm, s, s2realm), false);
});

test('filling in the placeholders makes the node claimable', () => {
  const edited = structuredClone(rm);
  const n = edited.ascension.nodes[2];
  n.name = 'Golden Core of Craft';
  n.stages.forEach((st, i) => (st.goal = `Goal ${i}`));
  n.trial.name = 'Ship to a customer';
  n.trial.description = 'Deploy one thing a real user relies on.';
  const s = state({ ...roadmapDone(), ascension: { ...r3Done, 'crossing-1-2': { trial: { how: 'crossed' } } } });
  assert.equal(nodeStatus(edited, s, n), 'open');
  assert.equal(stageBlocker(edited, s, n, 0), null);
});

test('progress order cannot be skipped: completing a later node does not unlock past a locked one', () => {
  const s = state({ ...roadmapDone(), ascension: { 'crossing-1-2': { trial: { how: 'crossed' } } } });
  assert.equal(nodeStatus(rm, s, crossing), 'locked');
  assert.equal(stepState(rm, s, rm.steps[1]), 'locked');
});

test('position on the extended path', () => {
  assert.equal(ascensionPosition(rm, state()).node.id, 'r3');
  assert.equal(ascensionPosition(rm, state()).status, 'locked');
  const s = state({ ...roadmapDone(), ascension: { r3: { stages: { 0: { url: PROOF } } } } });
  assert.deepEqual([ascensionPosition(rm, s).node.id, ascensionPosition(rm, s).stageIndex], ['r3', 1]);
  const s2 = state({ ...roadmapDone(), ascension: { ...r3Done } });
  assert.equal(ascensionPosition(rm, s2).node.id, 'crossing-1-2');
});

test('ascensionErrors catches hand-editing mistakes', () => {
  const bad = structuredClone(rm);
  bad.ascension.nodes[0].stages.pop();
  bad.ascension.nodes[1].to = 'step-9';
  bad.ascension.nodes[2].id = 'r3';
  bad.ascension.nodes.push({ id: 'x', kind: 'dragon', name: 'X', trial: { id: 'tx' } });
  const errs = ascensionErrors(bad).join('\n');
  assert.match(errs, /stages/);
  assert.match(errs, /step ids/);
  assert.match(errs, /used twice/);
  assert.match(errs, /"kind"/);
  assert.match(ascensionErrors({ ...rm, ascension: null })[0], /nodes/);
  // A later Step's realm placed before the crossing into it.
  const order = structuredClone(rm);
  [order.ascension.nodes[1], order.ascension.nodes[2]] = [order.ascension.nodes[2], order.ascension.nodes[1]];
  assert.match(ascensionErrors(order).join('\n'), /must come after the crossing/);
});

// ---------- Migration v2 -> v3 ----------

const NOW = '2026-12-10T09:00:00.000Z';

function v2Save() {
  return {
    schemaVersion: 2,
    settings: { theme: 'star', startDate: '2026-12-14' },
    tasks: { 'w1-learn1': { done: true, at: '2026-12-08' } },
    claims: { 1: { url: PROOF, at: '2026-12-13' } },
    ships: {},
    tribulations: {},
    logs: { '2026-12-08': { minutes: { learn: 60 }, commit: PROOF } },
    dsa: [],
    reviews: {},
    demons: [],
    allies: [],
    planHistory: [{ from: '2026-12-07', to: '2026-12-14', at: NOW, reason: 'Moved one week later.', source: 'you' }],
    profile: { daoName: 'Quiet River', robe: 'jade', hairStyle: 'long', hairColor: 'black', skin: 'tan', artifact: 'sword' },
    body: { sessions: [{ id: 'b1', date: '2026-12-08', type: 'run', minutes: 30, intensity: 'easy' }], target: { kind: 'sessions', value: 3 } },
    daoNotes: [{ id: 'n1', kind: 'insight', scrollId: '1', topic: 'T', oneLine: 'o', howItWorks: 'h', questions: ['', '', ''] }],
    studied: { 1: true },
    reviewLog: [{ key: 'note-1-q1', correct: true, at: '2026-12-09' }],
    legacy: {},
  };
}

test('migration v2 -> v3 keeps every saved field and adds empty path progress', () => {
  const raw = v2Save();
  const s = normalizeState(structuredClone(raw), rm, NOW);
  assert.equal(STATE_VERSION, 3);
  assert.equal(s.schemaVersion, 3);
  for (const k of Object.keys(raw)) {
    if (k === 'schemaVersion') continue;
    assert.deepEqual(s[k], raw[k], `field "${k}" changed during migration`);
  }
  assert.deepEqual(s.ascension, {});
  // No new plan-history entry: v2 -> v3 doesn't touch the plan.
  assert.equal(s.planHistory.length, 1);
});

test('migration is idempotent and v3 progress survives export and import', () => {
  const once = normalizeState(v2Save(), rm, NOW);
  once.ascension = { r3: { stages: { 0: { url: PROOF, at: '2027-05-01' } }, trial: { how: 'Did it from memory.', at: '2027-05-02' } } };
  once.settings.theme = 'dusk';
  const twice = normalizeState(JSON.parse(JSON.stringify(once)), rm, NOW);
  assert.deepEqual(twice, once);
});

test('a v1 save migrates straight to v3', () => {
  const s = normalizeState({ schemaVersion: 1, settings: { theme: 'jade' }, claims: { 1: { url: PROOF } } }, rm, NOW);
  assert.equal(s.schemaVersion, 3);
  assert.deepEqual(s.ascension, {});
  assert.equal(s.claims[1].url, PROOF);
});

test('bad path progress in a backup is dropped, good progress kept', () => {
  const raw = {
    ...emptyState(),
    ascension: {
      r3: { stages: { 0: { url: PROOF }, 1: { url: 'javascript:alert(1)' }, x: { url: PROOF } }, trial: { how: '' } },
      'Bad Id!': { trial: { how: 'x' } },
      'crossing-1-2': 'nope',
    },
  };
  const s = normalizeState(raw, rm, NOW);
  assert.deepEqual(Object.keys(s.ascension), ['r3']);
  assert.deepEqual(Object.keys(s.ascension.r3.stages), ['0']);
  assert.equal(s.ascension.r3.trial, undefined);
});

test('the Blossom dusk theme is accepted; unknown themes fall back', () => {
  assert.equal(normalizeState({ ...emptyState(), settings: { theme: 'dusk' } }, rm, NOW).settings.theme, 'dusk');
  assert.equal(normalizeState({ ...emptyState(), settings: { theme: 'neon' } }, rm, NOW).settings.theme, 'ink');
});
