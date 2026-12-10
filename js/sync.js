// Optional Firebase (Google Sign-In + Cloud Firestore) sync controller.
// Performs zero network calls and loads no external SDK until sync is opted into.
import {
  FIREBASE_SDK_VERSION,
  MAX_CLOUD_BYTES,
  SYNC_DEBOUNCE_MS,
  parseFirebaseConfig,
  stateHash,
  buildCloudPayload,
  payloadByteSize,
  decideSyncAction,
  createDebouncer,
} from './engine/sync.js';
import {
  loadSyncConfig,
  saveSyncConfig,
  clearSyncConfig,
  loadSyncMeta,
  saveSyncMeta,
  backupBeforeSync,
} from './store.js';

const SDK_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

function formatAuthError(err) {
  const code = err?.code ?? '';
  if (code === 'auth/popup-closed-by-user') return 'Sign-in popup was closed before completing.';
  if (code === 'auth/cancelled-popup-request') return 'Previous sign-in request was cancelled.';
  if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups for localhost and try again.';
  if (code === 'auth/unauthorized-domain') {
    return `Domain "${location.hostname}" is not authorized in Firebase Auth. Add localhost / 127.0.0.1 in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/network-request-failed') return 'Network error during sign-in. Check your connection.';
  return err?.message || 'Sign-in failed.';
}

function formatFirestoreError(err) {
  const code = err?.code ?? '';
  if (code === 'permission-denied') {
    return 'Firestore denied access. Make sure you deployed firestore.rules and are signed in with the owning account.';
  }
  if (code === 'unavailable' || !navigator.onLine) {
    return 'Offline: cloud sync will resume when your connection returns.';
  }
  return err?.message || 'Cloud sync failed.';
}

export function createSyncController({ roadmap, getState, replaceState, onUpdate }) {
  const stored = loadSyncConfig();
  const meta = loadSyncMeta();

  let enabled = stored.enabled;
  let config = stored.config;
  let status = !enabled ? 'off' : config ? 'connecting' : 'needs-config';
  let user = null;
  let error = null;
  let conflict = null;
  let lastSyncedAt = meta.lastSyncedAt;
  let lastSyncedHash = meta.lastSyncedHash;
  let localSavedAt = meta.localSavedAt;

  let sdk = null;
  let app = null;
  let auth = null;
  let db = null;
  let unsubAuth = null;
  let loadedProjectKey = null;
  let checking = false;
  let applyingRemote = false;

  function emit() {
    onUpdate?.(snapshot());
  }

  function snapshot() {
    return {
      enabled,
      config,
      status,
      user,
      error,
      conflict,
      lastSyncedAt,
      localSavedAt,
      pending: debouncer.pending(),
      sdkVersion: FIREBASE_SDK_VERSION,
    };
  }

  const debouncer = createDebouncer(() => {
    void uploadNow();
  }, SYNC_DEBOUNCE_MS);

  async function ensureSdk() {
    if (!config) throw new Error('No Firebase config saved.');
    const key = `${config.projectId}:${config.apiKey}`;
    if (sdk && app && loadedProjectKey === key) return;

    if (unsubAuth) {
      unsubAuth();
      unsubAuth = null;
    }

    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${SDK_BASE}/firebase-app.js`),
      import(`${SDK_BASE}/firebase-auth.js`),
      import(`${SDK_BASE}/firebase-firestore.js`),
    ]);
    sdk = { appMod, authMod, fsMod };

    const appName = `dao-tracker-${config.projectId}-${config.appId.slice(-6)}`;
    const existing = appMod.getApps().find((a) => a.name === appName);
    app = existing ?? appMod.initializeApp(config, appName);
    auth = authMod.getAuth(app);
    db = fsMod.getFirestore(app);
    loadedProjectKey = key;

    unsubAuth = authMod.onAuthStateChanged(auth, (nextUser) => {
      if (!enabled) return;
      user = nextUser
        ? { uid: nextUser.uid, email: nextUser.email || '', displayName: nextUser.displayName || '' }
        : null;
      if (!user) {
        debouncer.cancel();
        conflict = null;
        status = 'signed-out';
        emit();
        return;
      }
      void reconcile();
    });
  }

  function userDocRef() {
    return sdk.fsMod.doc(db, 'users', user.uid, 'data', 'progress');
  }

  async function reconcile() {
    if (!enabled || !user || checking) return;
    if (!navigator.onLine) {
      status = 'offline';
      error = null;
      emit();
      return;
    }
    checking = true;
    status = 'syncing';
    error = null;
    emit();
    try {
      const snap = await sdk.fsMod.getDoc(userDocRef());
      const cloudDoc = snap.exists() ? snap.data() : null;
      const decision = decideSyncAction({
        localState: getState(),
        localSavedAt,
        cloudDoc,
        roadmap,
        lastSyncedHash,
      });

      if (decision.action === 'upload') {
        checking = false;
        await uploadNow();
        return;
      }
      if (decision.action === 'in-sync') {
        lastSyncedHash = decision.localHash;
        lastSyncedAt = decision.cloudSavedAt ?? lastSyncedAt ?? new Date().toISOString();
        saveSyncMeta({ lastSyncedHash, lastSyncedAt });
        conflict = null;
        status = 'synced';
        error = null;
      } else if (decision.action === 'invalid-cloud') {
        conflict = null;
        status = 'error';
        error = decision.error;
      } else if (decision.action === 'conflict') {
        debouncer.cancel();
        conflict = decision;
        status = 'conflict';
        error = null;
      }
    } catch (err) {
      const offline = !navigator.onLine || err?.code === 'unavailable';
      status = offline ? 'offline' : 'error';
      error = offline ? null : formatFirestoreError(err);
    } finally {
      checking = false;
      emit();
    }
  }

  async function uploadNow() {
    debouncer.cancel();
    if (!enabled || !user || conflict) return { ok: false };
    if (!navigator.onLine) {
      status = 'offline';
      emit();
      return { ok: false };
    }
    try {
      await ensureSdk();
      const state = getState();
      const now = localSavedAt || new Date().toISOString();
      const payload = buildCloudPayload(state, now);
      const bytes = payloadByteSize(payload);
      if (bytes > MAX_CLOUD_BYTES) {
        status = 'error';
        error = `Progress (${Math.round(bytes / 1024)} KiB) is near Firestore's 1 MiB document limit. Export a JSON backup and reduce large notes.`;
        emit();
        return { ok: false, error };
      }
      status = 'syncing';
      error = null;
      emit();
      await sdk.fsMod.setDoc(userDocRef(), payload);
      lastSyncedHash = stateHash(state);
      lastSyncedAt = now;
      saveSyncMeta({ lastSyncedHash, lastSyncedAt });
      status = 'synced';
      error = null;
      emit();
      return { ok: true };
    } catch (err) {
      const offline = !navigator.onLine || err?.code === 'unavailable';
      status = offline ? 'offline' : 'error';
      error = offline ? null : formatFirestoreError(err);
      emit();
      return { ok: false, error };
    }
  }

  async function resolveConflict(choice) {
    if (!conflict) return { ok: false, error: 'No sync conflict to resolve.' };
    if (choice === 'keep-local') {
      const prev = conflict;
      conflict = null;
      const res = await uploadNow();
      if (!res.ok) {
        conflict = prev;
        if (status !== 'offline') status = 'conflict';
        emit();
      }
      return res;
    }
    if (choice === 'use-cloud') {
      const backup = backupBeforeSync();
      if (!backup.ok) {
        status = 'error';
        error = `Could not create a local pre-sync backup (${backup.error}). Local data was kept.`;
        emit();
        return { ok: false, error };
      }
      const nextState = conflict.cloudState;
      const nextHash = conflict.cloudHash;
      const nextSavedAt = conflict.cloudSavedAt ?? new Date().toISOString();
      conflict = null;
      applyingRemote = true;
      try {
        replaceState(
          nextState,
          backup.key
            ? `Cloud progress loaded. Previous local save backed up under "${backup.key}".`
            : 'Cloud progress loaded.',
        );
      } finally {
        applyingRemote = false;
      }
      lastSyncedHash = nextHash;
      lastSyncedAt = nextSavedAt;
      localSavedAt = loadSyncMeta().localSavedAt;
      saveSyncMeta({ lastSyncedHash, lastSyncedAt });
      status = 'synced';
      error = null;
      emit();
      return { ok: true };
    }
    return { ok: false, error: 'Unknown conflict choice.' };
  }

  function notifyLocalChange() {
    localSavedAt = loadSyncMeta().localSavedAt;
    if (applyingRemote || !enabled || !config) return;
    if (!user || conflict) {
      emit();
      return;
    }
    if (!navigator.onLine) {
      status = 'offline';
      emit();
      return;
    }
    status = 'syncing';
    error = null;
    debouncer.trigger();
    emit();
  }

  async function saveConfig(rawText) {
    const parsed = parseFirebaseConfig(rawText);
    if (!parsed.ok) return parsed;
    config = parsed.config;
    enabled = true;
    saveSyncConfig({ enabled: true, config });
    status = 'connecting';
    error = null;
    emit();
    try {
      await ensureSdk();
      if (!auth.currentUser) {
        status = 'signed-out';
        emit();
      }
      return { ok: true, config };
    } catch (err) {
      status = 'error';
      error = `Could not load Firebase SDK (${err.message}).`;
      emit();
      return { ok: false, error };
    }
  }

  async function turnOn() {
    if (!config) {
      status = 'needs-config';
      emit();
      return { ok: false, error: 'Paste and save your Firebase web config first.' };
    }
    enabled = true;
    saveSyncConfig({ enabled: true, config });
    status = 'connecting';
    error = null;
    emit();
    try {
      await ensureSdk();
      if (auth.currentUser) await reconcile();
      else {
        status = 'signed-out';
        emit();
      }
      return { ok: true };
    } catch (err) {
      status = 'error';
      error = `Could not start cloud sync (${err.message}).`;
      emit();
      return { ok: false, error };
    }
  }

  async function turnOff({ forgetConfig = false } = {}) {
    debouncer.cancel();
    enabled = false;
    conflict = null;
    error = null;
    if (forgetConfig) {
      config = null;
      clearSyncConfig();
    } else {
      saveSyncConfig({ enabled: false, config });
    }
    if (unsubAuth) {
      unsubAuth();
      unsubAuth = null;
    }
    if (auth && sdk) {
      try {
        await sdk.authMod.signOut(auth);
      } catch {
        /* local state stays unaffected */
      }
    }
    user = null;
    status = 'off';
    emit();
  }

  async function signIn() {
    if (!enabled || !config) {
      return { ok: false, error: 'Enable sync with a valid Firebase config first.' };
    }
    try {
      status = 'connecting';
      error = null;
      emit();
      await ensureSdk();
      const provider = new sdk.authMod.GoogleAuthProvider();
      await sdk.authMod.signInWithPopup(auth, provider);
      return { ok: true };
    } catch (err) {
      status = user ? 'error' : 'signed-out';
      error = formatAuthError(err);
      emit();
      return { ok: false, error };
    }
  }

  async function signOut() {
    debouncer.cancel();
    conflict = null;
    error = null;
    if (auth && sdk) {
      try {
        await sdk.authMod.signOut(auth);
      } catch (err) {
        status = 'error';
        error = err.message;
        emit();
        return { ok: false, error };
      }
    }
    user = null;
    status = enabled ? 'signed-out' : 'off';
    emit();
    return { ok: true };
  }

  async function deleteCloudCopy() {
    if (!enabled || !user) return { ok: false, error: 'Sign in first to delete your cloud copy.' };
    if (!navigator.onLine) return { ok: false, error: 'You are offline. Connect to delete your cloud copy.' };
    try {
      await ensureSdk();
      status = 'syncing';
      error = null;
      emit();
      await sdk.fsMod.deleteDoc(userDocRef());
      lastSyncedHash = null;
      lastSyncedAt = null;
      saveSyncMeta({ lastSyncedHash: null, lastSyncedAt: null });
      await turnOff();
      return { ok: true };
    } catch (err) {
      status = 'error';
      error = formatFirestoreError(err);
      emit();
      return { ok: false, error };
    }
  }

  async function init() {
    window.addEventListener('online', () => {
      if (!enabled || !config) return;
      if (user) void reconcile();
      else {
        status = 'signed-out';
        emit();
      }
    });
    window.addEventListener('offline', () => {
      if (!enabled) return;
      debouncer.cancel();
      status = 'offline';
      emit();
    });

    if (!enabled) {
      status = 'off';
      return;
    }
    if (!config) {
      status = 'needs-config';
      return;
    }
    if (!navigator.onLine) {
      status = 'offline';
      return;
    }
    try {
      await ensureSdk();
    } catch (err) {
      status = 'error';
      error = `Could not start cloud sync (${err.message}).`;
      emit();
    }
  }

  return {
    init,
    snapshot,
    saveConfig,
    turnOn,
    turnOff,
    signIn,
    signOut,
    uploadNow,
    reconcile,
    resolveConflict,
    deleteCloudCopy,
    notifyLocalChange,
  };
}
