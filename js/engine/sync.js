import { normalizeState, STATE_VERSION } from './state.js';
import { totalMinutes } from './meters.js';
import { computeXP } from './xp.js';

export const FIREBASE_SDK_VERSION = '13.5.0';
export const MAX_CLOUD_BYTES = 950 * 1024;
export const SYNC_DEBOUNCE_MS = 2500;

const REQUIRED_CONFIG_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'];
const OPTIONAL_CONFIG_KEYS = ['storageBucket', 'messagingSenderId', 'measurementId', 'databaseId'];
const ALLOWED_CONFIG_KEYS = [...REQUIRED_CONFIG_KEYS, ...OPTIONAL_CONFIG_KEYS];

/**
 * Parses and validates a Firebase web config object or pasted snippet.
 * Accepts JSON or the `const firebaseConfig = { ... };` JS snippet from Firebase Console.
 */
export function parseFirebaseConfig(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: false, error: 'Paste your Firebase web config first.' };
    obj = parseConfigText(trimmed);
    if (!obj) {
      return {
        ok: false,
        error: 'Could not read that Firebase config. Paste the JSON or `firebaseConfig = { ... }` object from Firebase Console.',
      };
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'Firebase config must be an object with apiKey, authDomain, projectId and appId.' };
  }

  const clean = {};
  for (const key of REQUIRED_CONFIG_KEYS) {
    const val = typeof obj[key] === 'string' ? obj[key].trim() : '';
    if (!val || /^YOUR_/i.test(val) || /^<.*>$/.test(val)) {
      return { ok: false, error: `Firebase config is missing a valid "${key}".` };
    }
    clean[key] = val;
  }
  if (!/^[a-z0-9-]+$/i.test(clean.projectId)) {
    return { ok: false, error: 'Firebase projectId may only contain letters, numbers and hyphens.' };
  }
  if (!/^[a-z0-9.-]+$/i.test(clean.authDomain)) {
    return { ok: false, error: 'Firebase authDomain does not look like a valid hostname.' };
  }
  for (const key of OPTIONAL_CONFIG_KEYS) {
    if (typeof obj[key] === 'string' && obj[key].trim()) {
      clean[key] = obj[key].trim();
    }
  }
  return { ok: true, config: clean };
}

function parseConfigText(text) {
  try {
    return JSON.parse(text);
  } catch {
    /* Fall through to extracting an object literal from a Firebase Console snippet. */
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  const body = text.slice(start + 1, end);

  const out = {};
  // Match key: "value" or key: 'value' pairs (with optional comments / trailing commas).
  const withoutComments = body.replace(/\/\/[^\n\r]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const pairRe = /(?:["']([a-zA-Z0-9_]+)["']|([a-zA-Z0-9_]+))\s*:\s*(?:"([^"]*)"|'([^']*)')\s*(?:,|$)/g;
  let matched = 0;
  for (const m of withoutComments.matchAll(pairRe)) {
    const key = m[1] ?? m[2];
    const val = m[3] ?? m[4] ?? '';
    if (ALLOWED_CONFIG_KEYS.includes(key)) {
      out[key] = val;
      matched += 1;
    }
  }
  return matched > 0 ? out : null;
}

/** Deterministic JSON string with object keys sorted recursively. */
export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

/** Deterministic 64-bit FNV-1a hex fingerprint of normalized state content. */
export function stateHash(state) {
  const str = canonicalStringify(state);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** Produces a short, human-readable summary of a progress state for conflict prompts. */
export function summarizeState(state, roadmap) {
  const tasksDone = Object.values(state.tasks ?? {}).filter((t) => t?.done).length;
  const claimsCount = Object.keys(state.claims ?? {}).length;
  const shipsCount = Object.keys(state.ships ?? {}).length;
  const tribulationsCount = Object.keys(state.tribulations ?? {}).length;
  const logsDays = Object.keys(state.logs ?? {}).length;
  const hours = totalMinutes(state.logs) / 60;
  const insightsCount = (state.daoNotes ?? []).length;
  const dsaCount = (state.dsa ?? []).length;
  const xp = roadmap ? computeXP(roadmap, state).total : null;

  const parts = [];
  if (xp !== null) parts.push(`${xp} XP`);
  if (claimsCount) parts.push(`${claimsCount} ${claimsCount === 1 ? 'claim' : 'claims'}`);
  if (tasksDone) parts.push(`${tasksDone} ${tasksDone === 1 ? 'task' : 'tasks'}`);
  if (hours > 0) parts.push(`${hours.toFixed(1)} h logged`);
  if (dsaCount) parts.push(`${dsaCount} DSA`);
  if (insightsCount) parts.push(`${insightsCount} ${insightsCount === 1 ? 'insight' : 'insights'}`);
  if (shipsCount) parts.push(`${shipsCount} ${shipsCount === 1 ? 'project' : 'projects'}`);
  if (tribulationsCount) parts.push(`${tribulationsCount} ${tribulationsCount === 1 ? 'tribulation' : 'tribulations'}`);

  return {
    tasksDone,
    claimsCount,
    shipsCount,
    tribulationsCount,
    logsDays,
    hours,
    insightsCount,
    dsaCount,
    xp,
    empty: parts.length === 0 || (xp === 0 && parts.length === 1),
    text: parts.length && !(xp === 0 && parts.length === 1) ? parts.join(' · ') : 'Empty (no progress yet)',
  };
}

/** Builds the Firestore document payload, matching Export's JSON shape with savedAt. */
export function buildCloudPayload(state, savedAt = new Date().toISOString()) {
  return {
    app: 'dao-tracker',
    savedAt,
    ...state,
  };
}

/** UTF-8 byte length of serialized payload. */
export function payloadByteSize(payload) {
  return new TextEncoder().encode(JSON.stringify(payload)).length;
}

function parseTimeMs(iso) {
  if (typeof iso !== 'string' || !iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Compares local state and an optional cloud document on start / sign-in.
 * Never picks a winner silently when content differs; returns 'conflict' instead.
 */
export function decideSyncAction({ localState, localSavedAt = null, cloudDoc = null, roadmap, lastSyncedHash = null }) {
  const localNorm = normalizeState(localState, roadmap);
  const localHash = stateHash(localNorm);

  if (!cloudDoc) {
    return {
      action: 'upload',
      reason: 'no-cloud-copy',
      localHash,
      localSummary: summarizeState(localNorm, roadmap),
    };
  }

  if (typeof cloudDoc !== 'object' || Array.isArray(cloudDoc)) {
    return { action: 'invalid-cloud', error: 'Cloud progress is not a valid object. Keeping local progress.' };
  }

  const version = cloudDoc.schemaVersion ?? 1;
  if (typeof version !== 'number' || version > STATE_VERSION) {
    return {
      action: 'invalid-cloud',
      error: `Cloud progress is from a newer schema version (${cloudDoc.schemaVersion}). Update Dao Tracker before syncing. Local progress was kept.`,
    };
  }

  let cloudState;
  try {
    cloudState = normalizeState(cloudDoc, roadmap);
  } catch (err) {
    return {
      action: 'invalid-cloud',
      error: `Cloud progress could not be validated (${err.message}). Keeping local progress.`,
    };
  }

  const cloudHash = stateHash(cloudState);
  const cloudSavedAt =
    typeof cloudDoc.savedAt === 'string'
      ? cloudDoc.savedAt
      : typeof cloudDoc.exportedAt === 'string'
        ? cloudDoc.exportedAt
        : null;

  if (localHash === cloudHash) {
    return {
      action: 'in-sync',
      localHash,
      cloudHash,
      cloudSavedAt,
    };
  }

  const localMs = parseTimeMs(localSavedAt);
  const cloudMs = parseTimeMs(cloudSavedAt);
  let newerHint = 'unknown';
  if (localMs !== null && cloudMs !== null) {
    if (cloudMs > localMs) newerHint = 'cloud';
    else if (localMs > cloudMs) newerHint = 'local';
    else newerHint = 'same-time';
  } else if (cloudMs !== null) {
    newerHint = 'cloud';
  } else if (localMs !== null) {
    newerHint = 'local';
  }

  return {
    action: 'conflict',
    localHash,
    cloudHash,
    localSavedAt,
    cloudSavedAt,
    newerHint,
    localChangedSinceSync: lastSyncedHash ? localHash !== lastSyncedHash : true,
    cloudChangedSinceSync: lastSyncedHash ? cloudHash !== lastSyncedHash : true,
    localSummary: summarizeState(localNorm, roadmap),
    cloudSummary: summarizeState(cloudState, roadmap),
    cloudState,
  };
}

/**
 * Pure debouncer with injectable timer functions for deterministic tests.
 */
export function createDebouncer(fn, delayMs = SYNC_DEBOUNCE_MS, timers = globalThis) {
  let timerId = null;
  let lastArgs = null;

  function cancel() {
    if (timerId !== null) {
      timers.clearTimeout(timerId);
      timerId = null;
    }
    lastArgs = null;
  }

  function flush() {
    if (timerId === null) return undefined;
    const args = lastArgs ?? [];
    cancel();
    return fn(...args);
  }

  function trigger(...args) {
    if (timerId !== null) timers.clearTimeout(timerId);
    lastArgs = args;
    timerId = timers.setTimeout(() => {
      const callArgs = lastArgs ?? [];
      timerId = null;
      lastArgs = null;
      fn(...callArgs);
    }, delayMs);
  }

  return {
    trigger,
    flush,
    cancel,
    pending: () => timerId !== null,
  };
}
