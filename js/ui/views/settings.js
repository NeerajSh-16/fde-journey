import { h, field, announce } from '../dom.js';
import { showError, confirmAction } from '../components.js';
import { exportState, readBackup, clearState } from '../../store.js';
import { emptyState, THEMES } from '../../engine/state.js';
import { formatDate } from '../../engine/dates.js';
import { planChangeError, applyPlanChange } from '../../engine/plan.js';
import { weekRange } from '../../engine/calendar.js';

const THEME_LABELS = { ink: 'Ink-wash night', jade: 'Jade and bronze', star: 'Starfield', dusk: 'Blossom dusk' };

const SYNC_STATUS = {
  off: { label: 'Off', cls: '' },
  'needs-config': { label: 'Needs config', cls: '' },
  connecting: { label: 'Connecting…', cls: 'xp' },
  'signed-out': { label: 'Signed out', cls: '' },
  syncing: { label: 'Syncing…', cls: 'xp' },
  synced: { label: 'Synced', cls: 'good' },
  conflict: { label: 'Needs choice', cls: 'seal' },
  offline: { label: 'Offline', cls: '' },
  error: { label: 'Error', cls: 'seal' },
};

function formatTimestamp(iso) {
  if (!iso) return 'Not recorded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function syncConflictBox(ctx, sync, conflict) {
  const localCard = h(
    'div',
    { class: 'sync-choice' },
    h('div', { class: 'row spread' },
      h('strong', null, 'This browser'),
      conflict.newerHint === 'local' ? h('span', { class: 'tag good' }, 'Newer') : null,
    ),
    h('p', { class: 'small muted', style: 'margin:.25rem 0' }, `Saved: ${formatTimestamp(conflict.localSavedAt)}`),
    h('p', { class: 'small', style: 'margin:0 0 .75rem' }, conflict.localSummary.text),
    h('button', {
      type: 'button',
      class: 'primary',
      onclick: async () => {
        if (!confirmAction('Replace your cloud copy with this browser\'s progress?')) return;
        const res = await sync.resolveConflict('keep-local');
        if (res.ok) announce('Cloud copy updated with this browser\'s progress.');
        ctx.rerender();
      },
    }, 'Keep this browser’s copy'),
  );

  const cloudCard = h(
    'div',
    { class: 'sync-choice' },
    h('div', { class: 'row spread' },
      h('strong', null, 'Cloud copy'),
      conflict.newerHint === 'cloud' ? h('span', { class: 'tag good' }, 'Newer') : null,
    ),
    h('p', { class: 'small muted', style: 'margin:.25rem 0' }, `Saved: ${formatTimestamp(conflict.cloudSavedAt)}`),
    h('p', { class: 'small', style: 'margin:0 0 .75rem' }, conflict.cloudSummary.text),
    h('button', {
      type: 'button',
      onclick: async () => {
        if (!confirmAction('Replace progress in this browser with the cloud copy? A backup of your current local save will be kept first.')) return;
        const res = await sync.resolveConflict('use-cloud');
        if (res.ok) announce('Cloud progress loaded.');
        ctx.rerender();
      },
    }, 'Use cloud copy'),
  );

  return h(
    'div',
    { class: 'warning danger section-gap', role: 'region', 'aria-labelledby': 'sync-conflict-h' },
    h('strong', { id: 'sync-conflict-h' }, 'Local and cloud progress differ'),
    h('p', { class: 'small', style: 'margin:.25rem 0 .6rem' }, 'Choose which copy to keep. Neither copy is overwritten automatically, and choosing the cloud copy keeps a local backup first.'),
    h('div', { class: 'grid grid-2' }, localCard, cloudCard),
  );
}

function syncSection(ctx) {
  const sync = ctx.sync;
  const snap = sync.snapshot();
  const badge = SYNC_STATUS[snap.status] ?? SYNC_STATUS.off;
  const configText = ctx.ui.syncConfigDraft ?? (snap.config ? JSON.stringify(snap.config, null, 2) : '');
  const configInput = h('textarea', {
    id: 'sync-config-input',
    rows: 6,
    spellcheck: false,
    autocomplete: 'off',
    class: 'mono',
    placeholder: '{\n  "apiKey": "…",\n  "authDomain": "your-project.firebaseapp.com",\n  "projectId": "your-project",\n  "appId": "…"\n}',
    value: configText,
    oninput: (e) => {
      ctx.ui.syncConfigDraft = e.target.value;
    },
  });

  const configForm = h(
    'form',
    {
      class: 'section-gap',
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const res = await sync.saveConfig(configInput.value);
        if (!res.ok) return showError(configInput, res.error);
        delete ctx.ui.syncConfigDraft;
        announce('Firebase config saved. Cloud sync enabled.');
        ctx.rerender();
      },
    },
    field(
      'Firebase web config (JSON or snippet)',
      configInput,
      'Stored only in this browser under a separate localStorage key. Never committed to the repo.',
    ),
    h('button', { type: 'submit', class: 'primary' }, snap.config ? 'Update config & enable sync' : 'Save config & enable sync'),
  );

  const accountDetails = snap.user
    ? h('p', { class: 'small' }, `Signed in as ${snap.user.displayName ? `${snap.user.displayName} (${snap.user.email})` : snap.user.email}.`,
        snap.lastSyncedAt ? ` Last synced ${formatTimestamp(snap.lastSyncedAt)}.` : '')
    : snap.config
      ? h('p', { class: 'small muted' }, `Project: ${snap.config.projectId}.${snap.lastSyncedAt ? ` Last synced ${formatTimestamp(snap.lastSyncedAt)}.` : ''}`)
      : null;

  let controls;
  if (!snap.enabled) {
    controls = [
      h('p', { class: 'small muted' }, 'Optional. While sync is off, Dao Tracker makes zero network requests and loads no cloud SDK.'),
      snap.config
        ? h('div', { class: 'row' },
            h('button', {
              type: 'button',
              class: 'primary',
              onclick: async () => {
                const res = await sync.turnOn();
                if (res.ok) announce('Cloud sync turned on.');
                ctx.rerender();
              },
            }, 'Turn on sync'),
            h('button', {
              type: 'button',
              class: 'ghost',
              onclick: async () => {
                if (!confirmAction('Remove the saved Firebase config from this browser? Your progress stays untouched.')) return;
                delete ctx.ui.syncConfigDraft;
                await sync.turnOff({ forgetConfig: true });
                announce('Saved Firebase config removed.');
                ctx.rerender();
              },
            }, 'Forget config'),
          )
        : null,
      snap.config
        ? h('details', { class: 'section-gap' }, h('summary', null, 'Edit saved Firebase config'), configForm)
        : configForm,
    ];
  } else {
    const actionButtons = h('div', { class: 'row' },
      !snap.user
        ? h('button', {
            type: 'button',
            class: 'primary',
            id: 'sync-signin-btn',
            onclick: async () => {
              const res = await sync.signIn();
              if (!res.ok && res.error) announce(res.error);
              ctx.rerender();
            },
          }, 'Sign in with Google')
        : [
            h('button', {
              type: 'button',
              class: 'primary',
              disabled: snap.status === 'conflict' || snap.status === 'syncing',
              onclick: async () => {
                const res = snap.status === 'error' || snap.status === 'offline' ? await sync.reconcile() : await sync.uploadNow();
                if (res?.ok) announce('Cloud sync complete.');
                ctx.rerender();
              },
            }, 'Sync now'),
            h('button', {
              type: 'button',
              onclick: async () => {
                await sync.signOut();
                announce('Signed out of cloud sync.');
                ctx.rerender();
              },
            }, 'Sign out'),
          ],
      h('button', {
        type: 'button',
        class: 'ghost',
        onclick: async () => {
          await sync.turnOff();
          announce('Cloud sync turned off. Local progress kept.');
          ctx.rerender();
        },
      }, 'Turn off sync'),
    );

    const deleteCloudBlock = snap.user
      ? h('div', { class: 'section-gap' },
          h('button', {
            type: 'button',
            class: 'danger',
            onclick: async () => {
              if (!confirmAction('Delete your cloud progress copy from Firestore and turn off sync? Your progress in this browser will not be deleted.')) return;
              const res = await sync.deleteCloudCopy();
              if (res.ok) announce('Cloud copy deleted and sync turned off.');
              ctx.rerender();
            },
          }, 'Delete my cloud copy'),
        )
      : null;

    controls = [
      h('p', { class: 'small muted' }, `Firebase SDK v${snap.sdkVersion} (loaded only when sync is on). Changes upload automatically a few seconds after you save.`),
      actionButtons,
      snap.status === 'conflict' && snap.conflict ? syncConflictBox(ctx, sync, snap.conflict) : null,
      deleteCloudBlock,
      h('details', { class: 'section-gap' }, h('summary', null, 'Firebase config'), configForm),
    ];
  }

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'set-sync-h', id: 'sync-section' },
    h('div', { class: 'card-head' },
      h('h2', { id: 'set-sync-h' }, 'Cloud sync'),
      h('span', { class: `tag ${badge.cls}`, id: 'sync-status-badge' }, badge.label),
    ),
    accountDetails,
    snap.error ? h('p', { class: 'error', role: 'alert' }, snap.error) : null,
    ...controls,
  );
}

export function settingsView(ctx) {
  const { roadmap, state, start } = ctx;
  const startInput = h('input', { type: 'date', id: 'set-start', value: start, step: 7, min: '2020-01-06' });
  const reasonInput = h('input', { type: 'text', id: 'set-reason', maxlength: 300, autocomplete: 'off' });
  const fileInput = h('input', { type: 'file', id: 'set-import', accept: 'application/json,.json' });
  const end = weekRange(start, roadmap.weeks.length, roadmap.calendar.weekLength).end;

  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'card' }, h('h1', null, 'Settings')),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'set-theme-h' },
      h('h2', { id: 'set-theme-h' }, 'Theme'),
      h('fieldset', null,
        h('legend', { class: 'visually-hidden' }, 'Theme'),
        THEMES.map((t) =>
          h('div', { class: 'row', style: 'margin:.3rem 0' },
            h('input', {
              type: 'radio',
              name: 'theme',
              id: `theme-${t}`,
              value: t,
              checked: state.settings.theme === t,
              onchange: () => ctx.update((s) => (s.settings.theme = t), { message: `${THEME_LABELS[t]} theme.` }),
            }),
            h('label', { for: `theme-${t}`, style: 'margin:0;font-weight:400' }, THEME_LABELS[t]),
          ),
        ),
      ),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'set-start-h' },
      h('h2', { id: 'set-start-h' }, 'Plan start date'),
      h('p', { class: 'small' }, `Currently ${formatDate(start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. Weeks run Monday to Sunday. Week ${roadmap.weeks.length} ends ${formatDate(end, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}.`),
      h('p', { class: 'small muted' }, `Every change is recorded with your reason and shown on the Path page (${state.planHistory.length} so far). Moving the start date never deletes progress.`),
      h(
        'form',
        {
          novalidate: true,
          onsubmit: (e) => {
            e.preventDefault();
            const next = startInput.value;
            const err = planChangeError({ current: start, next, reason: reasonInput.value, weekStartsOn: roadmap.calendar.weekStartsOn });
            if (err) return showError(/reason/i.test(err) ? reasonInput : startInput, err);
            ctx.update(
              (s) => applyPlanChange(s, { from: start, to: next, reason: reasonInput.value, at: new Date().toISOString(), source: 'you' }),
              { message: `Plan start moved to ${next}. Recorded in plan history.`, focus: 'set-start' },
            );
          },
        },
        field('New plan start (a Monday)', startInput),
        field('Reason for the change', reasonInput, 'Required. Be honest; this is shown on the Path page.'),
        h('button', { type: 'submit' }, 'Change plan start'),
      ),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'set-backup-h' },
      h('h2', { id: 'set-backup-h' }, 'Backup'),
      h('p', { class: 'small' }, 'Progress lives only in this browser. Export a backup weekly. To move progress to another browser or device, export here and import there. Backups contain your notes, training log and reviewer names; keep them private.'),
      h('button', { type: 'button', class: 'primary', onclick: () => exportState(ctx.state) }, 'Export JSON'),
      h('div', { class: 'section-gap' },
        field('Import a backup (.json). This replaces everything here.', fileInput),
        h('button', {
          type: 'button',
          id: 'set-import-btn',
          onclick: async () => {
            const file = fileInput.files?.[0];
            if (!file) return showError(fileInput, 'Choose a backup file first.');
            let next;
            try {
              next = await readBackup(file, roadmap);
            } catch (err) {
              return showError(fileInput, err.message);
            }
            if (!confirmAction('Replace all progress in this browser with the backup? Export first if unsure.')) return;
            ctx.replace(next, 'Backup imported.');
          },
        }, 'Import'),
      ),
    ),
    syncSection(ctx),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'set-xp-h' },
      h('h2', { id: 'set-xp-h' }, 'XP rules'),
      h('table', { class: 'table' },
        h('tbody', null,
          [
            ['Learn item', roadmap.xp.learn],
            ['Cert item', roadmap.xp.cert],
            ['DSA solved alone', roadmap.xp.dsaAlone],
            ['DSA solved with hints', roadmap.xp.dsaHints],
            ['“Done when” claimed with proof', roadmap.xp.doneWhen],
            ['Project shipped (plus a badge)', roadmap.xp.projectShipped],
            ['Tribulation passed', roadmap.xp.tribulation],
          ].map(([k, v]) => h('tr', null, h('td', null, k), h('td', { style: 'text-align:right' }, `${v} XP`))),
        ),
      ),
      h('p', { class: 'hint' }, `Cultivation base averages XP earned (of the maximum) with hours logged (of ${roadmap.targets.totalHours} h). An "Unstable foundation" warning shows when it is more than ${roadmap.warnings.unstableFoundationPoints} points ahead of Dao comprehension.`),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'set-danger-h', style: 'border-color:var(--danger)' },
      h('h2', { id: 'set-danger-h' }, 'Reset'),
      h('button', {
        type: 'button',
        class: 'danger',
        onclick: () => {
          const syncNote = ctx.sync?.snapshot().enabled ? ' Cloud sync is on — turn off sync first if you want to keep your cloud copy.' : '';
          if (!confirmAction(`Erase ALL progress in this browser? This cannot be undone.${syncNote}`)) return;
          if (!confirmAction('Last chance. Have you exported a backup?')) return;
          clearState();
          const fresh = emptyState();
          fresh.settings.theme = ctx.state.settings.theme;
          ctx.replace(fresh, 'All progress erased.');
        },
      }, 'Erase all progress'),
    ),
  );
}
