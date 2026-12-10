import { h, field } from '../dom.js';
import { showError, confirmAction, warningsList } from '../components.js';
import { bodyCard } from '../cards.js';
import { sessionPoints, effectiveTarget } from '../../engine/body.js';
import { collectWarnings } from '../../engine/warnings.js';
import { isISODate, formatDate } from '../../engine/dates.js';
import { newId } from '../../engine/state.js';

const TYPE_LABEL = { gym: 'Gym', run: 'Run', walk: 'Walk', yoga: 'Yoga', sport: 'Sport', other: 'Other' };

export function bodyView(ctx) {
  const { roadmap, state, today, start } = ctx;
  const cfg = roadmap.bodyTempering;
  const date = h('input', { type: 'date', id: 'bt-date', value: today, max: today });
  const type = h('select', { id: 'bt-type' }, cfg.types.map((t) => h('option', { value: t }, TYPE_LABEL[t] ?? t)));
  const minutes = h('input', { type: 'number', id: 'bt-min', min: 1, max: 600, step: 5, inputmode: 'numeric' });
  const intensities = cfg.intensities.map((i, idx) => h('input', { type: 'radio', name: 'bt-int', id: `bt-int-${i.id}`, value: i.id, checked: idx === 0 }));
  const note = h('input', { type: 'text', id: 'bt-note', maxlength: 200 });

  const target = effectiveTarget(cfg, state.body);
  const tKind = ['sessions', 'minutes'].map((k) => h('input', { type: 'radio', name: 'bt-tkind', id: `bt-tk-${k}`, value: k, checked: target.kind === k }));
  const tValue = h('input', { type: 'number', id: 'bt-tval', min: 1, max: 3000, step: 1, value: target.value, inputmode: 'numeric' });

  const sessions = [...state.body.sessions].sort((a, b) => b.date.localeCompare(a.date));
  const gentle = collectWarnings(roadmap, state, today, start).filter((w) => w.id === 'body');

  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'card' },
      h('h1', null, 'Body tempering'),
      h('p', { style: 'margin:0' }, 'Physical training, tracked on its own meter. It never adds study XP: a strong body supports the work, it doesn’t replace it.'),
    ),
    warningsList(gentle),
    bodyCard(ctx, { link: false }),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'bt-log-h' },
      h('h2', { id: 'bt-log-h' }, 'Log a session'),
      h(
        'form',
        {
          novalidate: true,
          onsubmit: (e) => {
            e.preventDefault();
            if (!isISODate(date.value) || date.value > today) return showError(date, 'Pick a date up to today.');
            const m = Number(minutes.value);
            if (!Number.isFinite(m) || m < 1 || m > 600) return showError(minutes, 'Minutes must be between 1 and 600.');
            const intensity = intensities.find((r) => r.checked)?.value ?? cfg.intensities[0].id;
            const s = { id: newId(), date: date.value, type: type.value, minutes: Math.round(m), intensity, note: note.value.trim() };
            ctx.update((st) => st.body.sessions.push(s), { message: `Session logged: ${s.minutes} min, +${sessionPoints(cfg, s)} tempering points.`, focus: 'bt-min' });
          },
        },
        h('div', { class: 'grid grid-2' }, field('Date', date), field('Type', type)),
        field('Duration (minutes)', minutes),
        h('fieldset', null,
          h('legend', null, 'Intensity'),
          h('div', { class: 'choice-grid' }, cfg.intensities.map((i, idx) => h('label', { for: `bt-int-${i.id}` }, intensities[idx], `${i.label} (×${i.multiplier})`))),
        ),
        field('Note (optional)', note),
        h('button', { type: 'submit', class: 'primary' }, 'Log session'),
      ),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'bt-target-h' },
      h('h2', { id: 'bt-target-h' }, 'Weekly target'),
      h(
        'form',
        {
          novalidate: true,
          onsubmit: (e) => {
            e.preventDefault();
            const kind = tKind.find((r) => r.checked)?.value ?? 'sessions';
            const v = Number(tValue.value);
            const max = kind === 'sessions' ? 21 : 3000;
            if (!Number.isInteger(v) || v < 1 || v > max) return showError(tValue, `Enter a whole number from 1 to ${max}.`);
            ctx.update((st) => (st.body.target = { kind, value: v }), { message: `Weekly target: ${v} ${kind}.`, focus: 'bt-tval' });
          },
        },
        h('fieldset', null,
          h('legend', null, 'Count by'),
          h('div', { class: 'choice-grid' },
            h('label', { for: 'bt-tk-sessions' }, tKind[0], 'Sessions'),
            h('label', { for: 'bt-tk-minutes' }, tKind[1], 'Minutes'),
          ),
        ),
        field('Target per week (Monday to Sunday)', tValue, `For example ${cfg.defaultTarget.value} sessions, or 150 minutes.`),
        h('button', { type: 'submit' }, 'Save target'),
      ),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'bt-list-h' },
      h('h2', { id: 'bt-list-h' }, `Sessions (${sessions.length})`),
      sessions.length
        ? h('ul', { class: 'plain' }, sessions.slice(0, 60).map((s) =>
            h('li', { class: 'entry' },
              h('div', { class: 'row spread' },
                h('strong', null, `${TYPE_LABEL[s.type] ?? s.type} · ${s.minutes} min`),
                h('span', { class: 'row' },
                  h('span', { class: 'tag' }, cfg.intensities.find((i) => i.id === s.intensity)?.label ?? s.intensity),
                  h('span', { class: 'tag good' }, `+${sessionPoints(cfg, s)}`),
                ),
              ),
              h('p', { class: 'small muted', style: 'margin:.2rem 0' }, formatDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' }), s.note ? ` · ${s.note}` : ''),
              h('button', {
                type: 'button',
                class: 'ghost small-btn',
                'aria-label': `Delete ${s.type} session on ${s.date}`,
                onclick: () => {
                  if (confirmAction('Delete this session?')) ctx.update((st) => (st.body.sessions = st.body.sessions.filter((x) => x.id !== s.id)), { message: 'Session deleted.', focus: 'bt-min' });
                },
              }, 'Delete'),
            )))
        : h('p', { class: 'muted', style: 'margin:0' }, 'No sessions yet. A 20-minute walk is a fine first one.'),
    ),
  );
}
