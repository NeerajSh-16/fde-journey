import { h, field } from '../dom.js';
import { showError, confirmAction } from '../components.js';
import { exportState, readBackup, clearState } from '../../store.js';
import { emptyState, THEMES } from '../../engine/state.js';
import { formatDate } from '../../engine/dates.js';
import { planChangeError, applyPlanChange } from '../../engine/plan.js';
import { weekRange } from '../../engine/calendar.js';

const THEME_LABELS = { ink: 'Ink-wash night', jade: 'Jade and bronze', star: 'Starfield', dusk: 'Blossom dusk' };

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
          if (!confirmAction('Erase ALL progress in this browser? This cannot be undone.')) return;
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
