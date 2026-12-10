// localStorage persistence. Every storage call is wrapped: private browsing,
// full quotas and corrupted data must never crash the app or lose a backup.
import { emptyState, normalizeState, STATE_VERSION } from './engine/state.js';
import { localTodayISO } from './engine/dates.js';

// The key name is kept from v1 so existing progress is found; the schema version lives inside.
const KEY = 'dao-tracker:v1';
const SYNC_CONFIG_KEY = 'dao-tracker:sync-config';
const SYNC_META_KEY = 'dao-tracker:sync-meta';

/** Loads progress, migrating older saves. Returns { state, warning, migratedFrom }. */
export function loadState(roadmap) {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch (err) {
    return { state: emptyState(), warning: 'Storage is unavailable here (private mode?). Progress will not be saved. Use Export often.' };
  }
  if (!raw) return { state: emptyState(), warning: null };
  try {
    const parsed = JSON.parse(raw);
    const from = parsed?.schemaVersion ?? 1;
    const state = normalizeState(parsed, roadmap);
    if (from < STATE_VERSION) {
      // Keep the untouched pre-migration save, then persist the migrated one.
      try {
        localStorage.setItem(`${KEY}:before-v${STATE_VERSION}`, raw);
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        /* saving is retried on the next change */
      }
      return { state, warning: null, migratedFrom: from };
    }
    return { state, warning: null };
  } catch (err) {
    // Keep the unreadable data so nothing is lost, then start fresh.
    const backupKey = `${KEY}:unreadable:${Date.now()}`;
    try {
      localStorage.setItem(backupKey, raw);
    } catch {
      /* nothing more we can do */
    }
    return {
      state: emptyState(),
      warning: `Saved progress could not be read (${err.message}). A copy was kept under "${backupKey}". Import a backup to restore.`,
    };
  }
}

/** Returns null on success, or an error message. */
export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveSyncMeta({ localSavedAt: new Date().toISOString() });
    return null;
  } catch (err) {
    return `Progress could not be saved (${err.name === 'QuotaExceededError' ? 'storage is full' : err.message}). Export a backup now.`;
  }
}

export function clearState() {
  try {
    localStorage.removeItem(KEY);
    saveSyncMeta({ localSavedAt: new Date().toISOString() });
    return null;
  } catch (err) {
    return err.message;
  }
}

/** Saves the current raw local save under `dao-tracker:v1:before-sync:<time>` before replacing it. */
export function backupBeforeSync(timestamp = Date.now()) {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ok: true, key: null };
    const backupKey = `${KEY}:before-sync:${timestamp}`;
    localStorage.setItem(backupKey, raw);
    return { ok: true, key: backupKey };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function loadSyncConfig() {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return { enabled: false, config: null };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      config: parsed?.config && typeof parsed.config === 'object' ? parsed.config : null,
    };
  } catch {
    return { enabled: false, config: null };
  }
}

export function saveSyncConfig(next) {
  try {
    localStorage.setItem(
      SYNC_CONFIG_KEY,
      JSON.stringify({ enabled: Boolean(next?.enabled), config: next?.config ?? null }),
    );
    return null;
  } catch (err) {
    return err.message;
  }
}

export function clearSyncConfig() {
  try {
    localStorage.removeItem(SYNC_CONFIG_KEY);
    return null;
  } catch (err) {
    return err.message;
  }
}

export function loadSyncMeta() {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return { localSavedAt: null, lastSyncedAt: null, lastSyncedHash: null };
    const parsed = JSON.parse(raw);
    return {
      localSavedAt: typeof parsed?.localSavedAt === 'string' ? parsed.localSavedAt : null,
      lastSyncedAt: typeof parsed?.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastSyncedHash: typeof parsed?.lastSyncedHash === 'string' ? parsed.lastSyncedHash : null,
    };
  } catch {
    return { localSavedAt: null, lastSyncedAt: null, lastSyncedHash: null };
  }
}

export function saveSyncMeta(patch) {
  try {
    const current = loadSyncMeta();
    localStorage.setItem(SYNC_META_KEY, JSON.stringify({ ...current, ...patch }));
    return null;
  } catch (err) {
    return err.message;
  }
}

export function exportState(state) {
  const blob = new Blob([JSON.stringify({ app: 'dao-tracker', exportedAt: new Date().toISOString(), ...state }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dao-tracker-backup-${localTodayISO()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reads and validates a backup file. Throws with a readable message. */
export async function readBackup(file, roadmap) {
  if (file.size > 5 * 1024 * 1024) throw new Error('That file is too large to be a Dao Tracker backup.');
  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  return normalizeState(data, roadmap);
}
