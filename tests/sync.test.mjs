import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFirebaseConfig,
  canonicalStringify,
  stateHash,
  summarizeState,
  buildCloudPayload,
  payloadByteSize,
  decideSyncAction,
  createDebouncer,
  MAX_CLOUD_BYTES,
} from '../js/engine/sync.js';
import { emptyState, STATE_VERSION } from '../js/engine/state.js';
import { saveState, loadSyncMeta, backupBeforeSync, loadSyncConfig, saveSyncConfig, clearSyncConfig } from '../js/store.js';
import { tinyRoadmap } from './fixtures.mjs';

const rm = tinyRoadmap();

test('parseFirebaseConfig accepts JSON and Firebase Console JS snippets', () => {
  const json = JSON.stringify({
    apiKey: 'AIzaSyTest123',
    authDomain: 'my-dao.firebaseapp.com',
    projectId: 'my-dao',
    appId: '1:123:web:abc',
  });
  const fromJson = parseFirebaseConfig(json);
  assert.equal(fromJson.ok, true);
  assert.equal(fromJson.config.projectId, 'my-dao');

  const snippet = `
    // Your web app's Firebase configuration
    const firebaseConfig = {
      apiKey: "AIzaSyTest123",
      authDomain: "my-dao.firebaseapp.com",
      projectId: "my-dao",
      storageBucket: "my-dao.firebasestorage.app",
      messagingSenderId: "123456",
      appId: "1:123:web:abc",
    };
  `;
  const fromSnippet = parseFirebaseConfig(snippet);
  assert.equal(fromSnippet.ok, true);
  assert.equal(fromSnippet.config.storageBucket, 'my-dao.firebasestorage.app');
});

test('parseFirebaseConfig rejects empty, placeholder or malformed configs', () => {
  assert.equal(parseFirebaseConfig('').ok, false);
  assert.equal(parseFirebaseConfig('not a config').ok, false);
  assert.equal(
    parseFirebaseConfig({ apiKey: 'YOUR_API_KEY', authDomain: 'a.firebaseapp.com', projectId: 'a', appId: '1' }).ok,
    false,
  );
  assert.equal(
    parseFirebaseConfig({ apiKey: 'k', authDomain: 'bad host!', projectId: 'a', appId: '1' }).ok,
    false,
  );
});

test('canonicalStringify and stateHash ignore key insertion order', () => {
  const a = emptyState();
  a.tasks = { 'w1-learn1': { done: true, at: '2026-12-08' }, 'w1-cert1': { done: true, at: '2026-12-09' } };
  const b = {
    ascension: {},
    legacy: {},
    reviewLog: [],
    studied: {},
    daoNotes: [],
    body: { target: null, sessions: [] },
    profile: { ...a.profile },
    planHistory: [],
    allies: [],
    demons: [],
    reviews: {},
    dsa: [],
    logs: {},
    tribulations: {},
    ships: {},
    claims: {},
    tasks: { 'w1-cert1': { at: '2026-12-09', done: true }, 'w1-learn1': { at: '2026-12-08', done: true } },
    settings: { startDate: null, theme: 'ink' },
    schemaVersion: STATE_VERSION,
  };
  assert.equal(canonicalStringify(a), canonicalStringify(b));
  assert.equal(stateHash(a), stateHash(b));
});

test('decideSyncAction requests upload when no cloud copy exists', () => {
  const local = emptyState();
  local.tasks['w1-learn1'] = { done: true, at: '2026-12-08' };
  const res = decideSyncAction({ localState: local, localSavedAt: '2026-12-10T10:00:00.000Z', cloudDoc: null, roadmap: rm });
  assert.equal(res.action, 'upload');
  assert.equal(res.reason, 'no-cloud-copy');
  assert.match(res.localSummary.text, /5 XP/);
});

test('decideSyncAction reports in-sync when local and cloud match regardless of timestamps', () => {
  const local = emptyState();
  local.tasks['w1-learn1'] = { done: true, at: '2026-12-08' };
  const cloudDoc = buildCloudPayload(JSON.parse(JSON.stringify(local)), '2026-12-10T11:00:00.000Z');
  const res = decideSyncAction({
    localState: local,
    localSavedAt: '2026-12-10T10:00:00.000Z',
    cloudDoc,
    roadmap: rm,
  });
  assert.equal(res.action, 'in-sync');
  assert.equal(res.localHash, res.cloudHash);
});

test('decideSyncAction never overwrites silently when local and cloud differ', () => {
  const local = emptyState();
  local.tasks['w1-learn1'] = { done: true, at: '2026-12-08' };
  const cloud = emptyState();
  cloud.tasks['w1-learn1'] = { done: true, at: '2026-12-08' };
  cloud.claims[1] = { url: 'https://github.com/me/repo/commit/1', at: '2026-12-09' };

  const res = decideSyncAction({
    localState: local,
    localSavedAt: '2026-12-10T10:00:00.000Z',
    cloudDoc: buildCloudPayload(cloud, '2026-12-10T12:00:00.000Z'),
    roadmap: rm,
    lastSyncedHash: stateHash(local),
  });
  assert.equal(res.action, 'conflict');
  assert.equal(res.newerHint, 'cloud');
  assert.equal(res.localChangedSinceSync, false);
  assert.equal(res.cloudChangedSinceSync, true);
  assert.match(res.cloudSummary.text, /1 claim/);
  assert.equal(res.cloudState.claims[1].url, 'https://github.com/me/repo/commit/1');
});

test('decideSyncAction refuses newer schemaVersion or corrupted cloud data', () => {
  const local = emptyState();
  const newer = decideSyncAction({
    localState: local,
    cloudDoc: { schemaVersion: STATE_VERSION + 1, tasks: {} },
    roadmap: rm,
  });
  assert.equal(newer.action, 'invalid-cloud');
  assert.match(newer.error, /newer schema version/i);

  const junk = decideSyncAction({
    localState: local,
    cloudDoc: { hello: 'world' },
    roadmap: rm,
  });
  assert.equal(junk.action, 'invalid-cloud');
  assert.match(junk.error, /could not be validated/i);
});

test('summarizeState and payloadByteSize reflect progress accurately', () => {
  const s = emptyState();
  assert.equal(summarizeState(s, rm).empty, true);
  assert.equal(summarizeState(s, rm).text, 'Empty (no progress yet)');

  s.logs['2026-12-08'] = { minutes: { learn: 90 } };
  s.daoNotes.push({ id: 'n1', kind: 'insight', topic: 'X', oneLine: 'y', howItWorks: 'z' });
  const sum = summarizeState(s, rm);
  assert.equal(sum.empty, false);
  assert.match(sum.text, /1\.5 h logged/);
  assert.match(sum.text, /1 insight/);

  const payload = buildCloudPayload(s, '2026-12-10T00:00:00.000Z');
  assert.equal(payload.app, 'dao-tracker');
  assert.ok(payloadByteSize(payload) < MAX_CLOUD_BYTES);
});

test('createDebouncer coalesces rapid calls and supports flush and cancel', () => {
  let nextId = 1;
  const scheduled = new Map();
  const fakeTimers = {
    setTimeout(cb, ms) {
      const id = nextId++;
      scheduled.set(id, { cb, ms });
      return id;
    },
    clearTimeout(id) {
      scheduled.delete(id);
    },
  };

  const calls = [];
  const debouncer = createDebouncer((val) => calls.push(val), 2500, fakeTimers);

  debouncer.trigger('first');
  debouncer.trigger('second');
  assert.equal(scheduled.size, 1);
  assert.equal(debouncer.pending(), true);
  assert.deepEqual(calls, []);

  // Simulate timer firing
  const [[firstId, entry]] = scheduled.entries();
  assert.equal(entry.ms, 2500);
  scheduled.delete(firstId);
  entry.cb();
  assert.deepEqual(calls, ['second']);
  assert.equal(debouncer.pending(), false);

  // Flush runs immediately with latest args
  debouncer.trigger('flushed');
  debouncer.flush();
  assert.deepEqual(calls, ['second', 'flushed']);
  assert.equal(scheduled.size, 0);

  // Cancel discards pending call
  debouncer.trigger('cancelled');
  debouncer.cancel();
  assert.equal(debouncer.pending(), false);
  assert.equal(scheduled.size, 0);
  assert.deepEqual(calls, ['second', 'flushed']);
});

test('store backupBeforeSync and sync metadata preserve dao-tracker:v1 backups', () => {
  const map = new Map();
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
  try {
    const s = emptyState();
    s.tasks['w1-learn1'] = { done: true, at: '2026-12-08' };
    assert.equal(saveState(s), null);
    assert.ok(map.has('dao-tracker:v1'));
    assert.ok(loadSyncMeta().localSavedAt);

    const backup = backupBeforeSync(1700000000000);
    assert.equal(backup.ok, true);
    assert.equal(backup.key, 'dao-tracker:v1:before-sync:1700000000000');
    assert.equal(map.get(backup.key), map.get('dao-tracker:v1'));

    saveSyncConfig({ enabled: true, config: { projectId: 'demo' } });
    assert.deepEqual(loadSyncConfig(), { enabled: true, config: { projectId: 'demo' } });
    clearSyncConfig();
    assert.deepEqual(loadSyncConfig(), { enabled: false, config: null });
  } finally {
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});
