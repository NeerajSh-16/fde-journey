import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isRealmUnlocked,
  isWeekUnlocked,
  isTribulationAvailable,
  claimBlocker,
  currentStage,
  realmStatus,
} from '../js/engine/gating.js';
import { tinyRoadmap, state, PROOF } from './fixtures.mjs';

const rm = tinyRoadmap();
const [r1, r2] = rm.realms;

test('realm 1 is open; realm 2 is sealed until tribulation 1 is passed', () => {
  assert.equal(isRealmUnlocked(rm, state(), 'realm-1'), true);
  assert.equal(isRealmUnlocked(rm, state(), 'realm-2'), false);
  assert.equal(isWeekUnlocked(rm, state(), 3), false);
  const s = state({ tribulations: { 'trib-1': { how: 'did it' } } });
  assert.equal(isWeekUnlocked(rm, s, 3), true);
});

test('a tribulation needs a written "how"', () => {
  const s = state({ tribulations: { 'trib-1': { how: '' } } });
  assert.equal(isRealmUnlocked(rm, s, 'realm-2'), false);
});

test('tribulation opens at the Peak: all earlier weeks of the realm claimed', () => {
  assert.equal(isTribulationAvailable(rm, state(), r1), false);
  assert.equal(isTribulationAvailable(rm, state({ claims: { 1: { url: PROOF } } }), r1), true);
  assert.equal(isTribulationAvailable(rm, state({ claims: { 1: { url: PROOF } } }), r2), false);
});

test('weeks are claimed in order, and the Peak needs the tribulation', () => {
  assert.equal(claimBlocker(rm, state(), 1), null);
  assert.match(claimBlocker(rm, state(), 2), /Week 1 first/);
  assert.match(claimBlocker(rm, state({ claims: { 1: { url: PROOF } } }), 2), /tribulation/);
  const s = state({ claims: { 1: { url: PROOF } }, tribulations: { 'trib-1': { how: 'ok' } } });
  assert.equal(claimBlocker(rm, s, 2), null);
  assert.match(claimBlocker(rm, s, 1), /Already/);
  assert.match(claimBlocker(rm, state(), 3), /sealed/);
});

test('current stage follows claims, and waits at the Peak for a tribulation', () => {
  assert.equal(currentStage(rm, state()).week, 1);
  assert.equal(currentStage(rm, state()).subStage, 'Early');
  const twoClaimed = state({ claims: { 1: { url: PROOF }, 2: { url: PROOF } } });
  const stage = currentStage(rm, twoClaimed);
  assert.equal(stage.week, 2);
  assert.equal(stage.awaitingTribulation, true);
  const passed = { ...twoClaimed, tribulations: { 'trib-1': { how: 'ok' } } };
  assert.equal(currentStage(rm, passed).week, 3);
  assert.equal(currentStage(rm, passed).realm.id, 'realm-2');
});

test('realm status', () => {
  assert.equal(realmStatus(rm, state(), r1), 'open');
  assert.equal(realmStatus(rm, state(), r2), 'locked');
  const all = state({
    claims: { 1: { url: PROOF }, 2: { url: PROOF }, 3: { url: PROOF }, 4: { url: PROOF } },
    tribulations: { 'trib-1': { how: 'a' }, 'trib-2': { how: 'b' } },
  });
  assert.equal(realmStatus(rm, all, r2), 'complete');
});
