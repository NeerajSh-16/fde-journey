import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { normalizeState, emptyState, effectiveStartDate, STATE_VERSION } from '../js/engine/state.js';
import { isHttpUrl } from '../js/engine/validate.js';
import { comprehension } from '../js/engine/notes.js';
import { ascensionErrors, nodeStatus, isDefined } from '../js/engine/ascension.js';
import { computeXP } from '../js/engine/xp.js';
import { realRoadmap, tinyRoadmap } from './fixtures.mjs';

const rm = tinyRoadmap();
const NOW = '2026-12-10T09:00:00.000Z';

// A realistic v1 (pre-update) save.
function v1Save(overrides = {}) {
  return {
    schemaVersion: 1,
    settings: { theme: 'jade', startDate: null },
    tasks: { 'w1-learn1': { done: true, at: '2026-12-10' } },
    claims: { 1: { url: 'https://github.com/me/repo/commit/a', at: '2026-12-12' } },
    ships: {},
    tribulations: {},
    comprehension: {
      'note-1': { checked: true, explanation: 'Makes software work for one customer.', at: '2026-12-10' },
      'note-1-q1': { checked: true, explanation: 'Because every business is messy.', at: '2026-12-11' },
      'note-1-q2': { checked: false, explanation: 'draft' },
      'note-2-q2': { checked: true, explanation: '   ' },
    },
    logs: { '2026-12-10': { minutes: { learn: 60 }, commit: 'https://github.com/me/repo/commit/b' } },
    dsa: [{ id: 'd1', name: 'Two Sum', mode: 'alone', date: '2026-12-10' }],
    reviews: { 1: { grade: 'B' } },
    demons: [{ id: 'x', text: 'Backoff', week: 1 }],
    allies: [{ id: 'a', name: 'R', link: 'https://github.com/x/y/pull/1' }],
    insights: [{ id: 'i1', title: 'Big-O', body: 'How much slower when 10x bigger.', date: '2026-12-11' }],
    ...overrides,
  };
}

test('migration keeps every piece of v1 progress', () => {
  const s = normalizeState(v1Save(), rm, NOW);
  assert.equal(s.schemaVersion, STATE_VERSION);
  assert.equal(s.settings.theme, 'jade');
  assert.deepEqual(s.tasks, { 'w1-learn1': { done: true, at: '2026-12-10' } });
  assert.equal(s.claims[1].url, 'https://github.com/me/repo/commit/a');
  assert.equal(s.logs['2026-12-10'].minutes.learn, 60);
  assert.equal(s.dsa.length, 1);
  assert.equal(s.reviews[1].grade, 'B');
  assert.equal(s.demons.length, 1);
  assert.equal(s.allies.length, 1);
  assert.equal(computeXP(rm, s).total, 5 + 50 + 10);
  assert.deepEqual(Object.keys(s.legacy).sort(), ['comprehension', 'insights']);
});

test('migration moves the plan to the Monday start and records it in history', () => {
  const s = normalizeState(v1Save(), rm, NOW);
  assert.equal(s.settings.startDate, null);
  assert.equal(effectiveStartDate(rm, s), '2026-12-07');
  assert.equal(s.planHistory.length, 1);
  assert.deepEqual(
    { from: s.planHistory[0].from, to: s.planHistory[0].to, at: s.planHistory[0].at, source: s.planHistory[0].source },
    { from: '2026-12-10', to: '2026-12-07', at: NOW, source: 'app update' },
  );
  assert.ok(s.planHistory[0].reason.length > 10);
});

test('a custom v1 start date is recorded as the "from" date', () => {
  const s = normalizeState(v1Save({ settings: { startDate: '2026-12-21' } }), rm, NOW);
  assert.equal(s.planHistory[0].from, '2026-12-21');
});

test('Scriptures explanations become one My insight per scroll, which counts', () => {
  const s = normalizeState(v1Save(), rm, NOW);
  const mig = s.daoNotes.filter((n) => n.scrollId);
  assert.equal(mig.length, 1); // note 2 had only a blank explanation
  assert.equal(mig[0].scrollId, '1');
  assert.equal(mig[0].oneLine, 'Makes software work for one customer.');
  assert.match(mig[0].howItWorks, /every business is messy/);
  assert.doesNotMatch(mig[0].howItWorks, /draft/); // unchecked answers aren't carried as understood
  assert.equal(s.studied['1'], true);
  assert.deepEqual(comprehension(rm, s), { done: 1, total: 2, pct: 50 });
});

test('Feynman notes become unlinked My insight notes', () => {
  const s = normalizeState(v1Save(), rm, NOW);
  const f = s.daoNotes.find((n) => n.topic === 'Big-O');
  assert.equal(f.scrollId, null);
  assert.equal(f.howItWorks, 'How much slower when 10x bigger.');
  assert.equal(f.createdAt, '2026-12-11');
});

test('migrating twice (export after migration, then import) changes nothing', () => {
  const once = normalizeState(v1Save(), rm, NOW);
  const twice = normalizeState(JSON.parse(JSON.stringify(once)), rm, '2027-01-01T00:00:00.000Z');
  assert.deepEqual(twice, once);
});

test('a v1 save with no Scriptures, insights or custom start still migrates', () => {
  const s = normalizeState({ tasks: {} }, rm, NOW);
  assert.equal(s.daoNotes.length, 0);
  assert.equal(s.planHistory.length, 1);
});

test('every v2 field survives an export/import round trip', () => {
  const s = emptyState();
  s.claims[1] = { url: 'https://github.com/x/y', at: '2026-12-13' };
  s.planHistory.push({ from: '2026-12-07', to: '2026-12-14', at: NOW, reason: 'Fell sick for a week.', source: 'you' });
  s.profile = { daoName: 'Quiet River', robe: 'jade', hairStyle: 'long', hairColor: 'silver', skin: 'deep', artifact: 'sword' };
  s.body = { sessions: [{ id: 'b1', date: '2026-12-08', type: 'run', minutes: 30, intensity: 'hard', note: '5k' }], target: { kind: 'minutes', value: 150 } };
  s.daoNotes.push({ id: 'n1', kind: 'insight', scrollId: '1', topic: 'T', oneLine: 'o', howItWorks: 'h', questions: ['a', '', ''], tags: ['x'], related: ['2'] });
  s.studied['2'] = true;
  s.reviewLog.push({ key: 'note-1-q1', correct: true, at: '2026-12-10' });
  const back = normalizeState(JSON.parse(JSON.stringify({ app: 'dao-tracker', exportedAt: NOW, ...s })), rm, NOW);
  assert.deepEqual(back, s);
});

test('normalizeState rejects things that are not backups', () => {
  assert.throws(() => normalizeState(null, rm));
  assert.throws(() => normalizeState([], rm));
  assert.throws(() => normalizeState({ hello: 'world' }, rm), /no progress fields/);
  assert.throws(() => normalizeState({ schemaVersion: 2, tasks: [] }, rm), /must be an object/);
  assert.throws(() => normalizeState({ schemaVersion: 2, daoNotes: {} }, rm), /must be a list/);
  assert.throws(() => normalizeState({ schemaVersion: 99, tasks: {} }, rm), /newer version/);
});

test('normalizeState cleans bad values', () => {
  const s = normalizeState({
    schemaVersion: 2,
    logs: { '2026-12-10': { minutes: { learn: 5 } }, '2026-13-01': {}, junk: {} },
    settings: { theme: 'neon', startDate: 'tomorrow' },
    profile: { daoName: 'x'.repeat(200), robe: 'rainbow' },
    body: { sessions: [{ date: 'bad', minutes: 10 }, { date: '2026-12-08', minutes: 0 }, { date: '2026-12-08', minutes: 20 }], target: { kind: 'laps', value: 3 } },
  }, rm);
  assert.deepEqual(Object.keys(s.logs), ['2026-12-10']);
  assert.equal(s.settings.theme, 'ink');
  assert.equal(s.settings.startDate, null);
  assert.equal(s.profile.daoName.length, 60);
  assert.equal(s.profile.robe, 'indigo');
  assert.equal(s.body.sessions.length, 1);
  assert.equal(s.body.target, null);
});

test('proof links must be absolute http(s) URLs', () => {
  assert.equal(isHttpUrl('https://github.com/me/repo/commit/abc'), true);
  assert.equal(isHttpUrl('github.com/me/repo'), false);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('https://localhost'), false);
});

test('data/roadmap.json is up to date with its sources', () => {
  const script = fileURLToPath(new URL('../tools/build-roadmap.mjs', import.meta.url));
  execFileSync(process.execPath, [script, '--check'], { stdio: 'pipe' });
});

test('real roadmap: 16 weeks, 4 realms of 4, every project ships from a Build task', () => {
  const real = realRoadmap();
  assert.equal(real.weeks.length, 16);
  assert.deepEqual(real.realms.map((r) => r.weeks.length), [4, 4, 4, 4]);
  const ships = real.weeks.flatMap((w) => w.tasks.filter((t) => t.ships).map((t) => t.ships));
  assert.deepEqual(ships, real.projects.map((p) => p.id));
  assert.deepEqual(real.steps.map((s) => s.id), ['step-1', 'step-2', 'step-3', 'step-4', 'step-5']);
});

test('real roadmap: the full path after the roadmap is present, valid and locked by default', () => {
  const real = realRoadmap();
  assert.deepEqual(ascensionErrors(real), []);
  const nodes = real.ascension.nodes;
  assert.deepEqual(nodes.filter((n) => n.step === 'step-1').map((n) => n.name), ['Soul Formation', 'Soul Transformation', 'Ascendant']);
  for (const n of nodes.filter((x) => x.kind === 'realm')) assert.deepEqual(n.stages.map((s) => s.name), ['Early', 'Middle', 'Late', 'Peak']);
  const crossings = nodes.filter((n) => n.kind === 'transition').map((n) => `${n.from}>${n.to}`);
  assert.deepEqual(crossings, ['step-1>step-2', 'step-2>step-3', 'step-3>step-4', 'step-4>step-5']);
  for (const n of nodes) {
    assert.equal(nodeStatus(real, emptyState(), n), 'locked');
    assert.equal(isDefined(real, n), false, `${n.id} should still be "To be defined"`);
  }
});

test('normalizeState turns array text fields in My insight notes into plain text', () => {
  const raw = { ...emptyState(), daoNotes: [{ id: 'a', topic: 'T', oneLine: 'x', howItWorks: ['one', 'two'], questions: ['q1'], tags: 'nope' }] };
  const s = normalizeState(raw, tinyRoadmap(), NOW);
  assert.equal(s.daoNotes[0].howItWorks, 'one\ntwo');
  assert.deepEqual(s.daoNotes[0].questions, ['q1', '', '']);
  assert.deepEqual(s.daoNotes[0].tags, []);
  assert.equal('traps' in s.daoNotes[0], false);
});
