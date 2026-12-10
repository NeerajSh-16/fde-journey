import { h, field, extLink, inline } from '../dom.js';
import { taskItem, showError, confirmAction, warningsList } from '../components.js';
import { missionsFor } from '../../engine/missions.js';
import { currentStage, isWeekUnlocked } from '../../engine/gating.js';
import { entryMinutes, qualifies, isQiDeviation, currentStreak, longestStreak } from '../../engine/streak.js';
import { isISODate, formatDate } from '../../engine/dates.js';
import { isHttpUrl } from '../../engine/validate.js';
import { calendarPosition } from '../../engine/calendar.js';
import { collectWarnings } from '../../engine/warnings.js';

function missionsCard(ctx) {
  const { roadmap, state, today, start } = ctx;
  const stage = currentStage(roadmap, state);
  const cal = calendarPosition(start, today, roadmap.weeks.length, roadmap.calendar.weekLength);
  const head = h('h2', { id: 'missions-h' }, 'Sect missions');
  if (cal.status === 'before') {
    return h('section', { class: 'card', 'aria-labelledby': 'missions-h' }, head, h('p', null, `The journey starts on ${formatDate(start)}.`));
  }
  if (stage.awaitingTribulation || !isWeekUnlocked(roadmap, state, stage.week)) {
    return h(
      'section',
      { class: 'card', 'aria-labelledby': 'missions-h' },
      head,
      h('p', null, 'Your only mission: face the tribulation of ', h('strong', null, stage.realm.name), '.'),
      h('a', { class: 'button', href: `#/week/${stage.week}` }, `Go to Week ${stage.week}`),
    );
  }
  const m = missionsFor(roadmap, state, stage.week, today);
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'missions-h' },
    h('p', { class: 'eyebrow' }, `Week ${stage.week} · ${m.label} · ${m.hours} h`),
    head,
    h(
      'ol',
      { class: 'plain' },
      m.blocks.map((b, i) => {
        const shown = b.category === 'learn' ? b.tasks.slice(0, 2) : b.tasks;
        const done = b.loggedMinutes >= b.plannedForCategory;
        const hid = `mission-${i}`;
        return h(
          'li',
          { class: 'entry' },
          h('h3', { id: hid, style: 'margin:0' },
            `${b.minutes} min · `, inline(b.text),
            done ? h('span', { class: 'tag good', style: 'margin-left:.4rem' }, 'Done') : null,
          ),
          b.loggedMinutes
            ? h('p', { class: 'hint' }, `${b.loggedMinutes} of ${b.plannedForCategory} min of this kind logged today.`)
            : null,
          shown.length ? h('ul', { class: 'plain', 'aria-labelledby': hid }, shown.map((t) => taskItem(ctx, t))) : null,
          b.category === 'dsa' ? h('p', { class: 'hint' }, h('a', { href: '#/records' }, 'Log the problem you solve')) : null,
          b.category === 'write' && /review/i.test(b.text) ? h('p', { class: 'hint' }, h('a', { href: '#/review' }, 'Open the weekly review')) : null,
          b.category === 'write' && /feynman/i.test(b.text) ? h('p', { class: 'hint' }, h('a', { href: '#/dao/new' }, 'Write a My insight note')) : null,
        );
      }),
    ),
  );
}

function logForm(ctx, date) {
  const { roadmap, state, today, start } = ctx;
  const entry = state.logs[date] ?? {};
  const mins = entry.minutes ?? {};
  const dateInput = h('input', {
    type: 'date',
    id: 'log-date',
    value: date,
    max: today,
    min: start,
    onchange: (e) => {
      if (isISODate(e.target.value)) ctx.go(`#/today/${e.target.value}`);
    },
  });
  const minuteInputs = roadmap.categories.map((c) =>
    h('input', { type: 'number', id: `log-min-${c.id}`, name: c.id, min: 0, max: 1440, step: 5, inputmode: 'numeric', value: mins[c.id] ?? '' }),
  );
  const commit = h('input', { type: 'url', id: 'log-commit', value: entry.commit ?? '', placeholder: 'https://github.com/you/fde-journey/commit/…', autocomplete: 'off' });
  const learned = h('input', { type: 'text', id: 'log-learned', value: entry.learned ?? '', maxlength: 200 });
  const eli12 = h('textarea', { id: 'log-eli12', rows: 4, maxlength: 1200 }, entry.eli12 ?? '');
  const stuck = h('input', { type: 'text', id: 'log-stuck', value: entry.stuck ?? '', maxlength: 200 });
  const existing = date in state.logs;

  const deviation = isQiDeviation(entry);
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'log-h' },
    h('h2', { id: 'log-h' }, date === today ? 'Daily log' : `Daily log · ${formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' })}`),
    deviation
      ? h('div', { class: 'warning', style: 'margin-bottom:.75rem' }, h('strong', null, 'Qi deviation'), 'Minutes logged with no commit link. This day does not count toward your streak.')
      : null,
    h(
      'form',
      {
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          const minutes = {};
          for (const input of minuteInputs) {
            const raw = input.value.trim();
            if (raw === '') continue;
            const v = Number(raw);
            if (!Number.isFinite(v) || v < 0 || v > 1440) return showError(input, 'Minutes must be between 0 and 1440.');
            if (v > 0) minutes[input.name] = Math.round(v);
          }
          const url = commit.value.trim();
          if (url && !isHttpUrl(url)) return showError(commit, 'Use a full link starting with https://, or leave it empty.');
          const next = {
            minutes,
            commit: url,
            learned: learned.value.trim(),
            eli12: eli12.value.trim(),
            stuck: stuck.value.trim(),
            savedAt: new Date().toISOString(),
          };
          const total = entryMinutes(next);
          let message = `Saved ${total} minutes.`;
          if (qualifies(next)) message += ' This day counts toward your streak.';
          else if (isQiDeviation(next)) message += ' Qi deviation: no commit link, so no streak.';
          ctx.update((s) => {
            s.logs[date] = next;
          }, { message });
        },
      },
      field('Date', dateInput, 'Pick an earlier date to fill in or edit a past day.'),
      h(
        'fieldset',
        null,
        h('legend', null, 'Minutes by category'),
        h('div', { class: 'minutes-grid' }, roadmap.categories.map((c, i) => field(c.label, minuteInputs[i]))),
      ),
      field('Commit link', commit, 'Your receipt. Without it, the day is a Qi deviation.'),
      field('What I learned (one line)', learned),
      field('Explain it to a 12-year-old', eli12, '3–4 sentences, no jargon. These appear in Dao insights.'),
      field('Stuck on (optional)', stuck),
      h('div', { class: 'row' },
        h('button', { type: 'submit', class: 'primary', id: 'log-save' }, 'Save log'),
        existing
          ? h('button', {
              type: 'button',
              class: 'danger',
              onclick: () => {
                if (confirmAction(`Delete the log for ${date}?`)) ctx.update((s) => delete s.logs[date], { message: 'Log deleted.', focus: 'log-date' });
              },
            }, 'Delete')
          : null,
      ),
    ),
  );
}

function recentLogs(ctx) {
  const { state } = ctx;
  const dates = Object.keys(state.logs).sort().reverse().slice(0, 14);
  if (!dates.length) return null;
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'recent-h' },
    h('h2', { id: 'recent-h' }, 'Recent days'),
    h(
      'ul',
      { class: 'plain' },
      dates.map((d) => {
        const e = state.logs[d];
        return h(
          'li',
          { class: 'entry' },
          h('div', { class: 'row spread' },
            h('a', { href: `#/today/${d}` }, formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' })),
            h('span', { class: 'row' },
              h('span', { class: 'tag' }, `${entryMinutes(e)} min`),
              qualifies(e) ? h('span', { class: 'tag good' }, 'Streak day') : null,
              isQiDeviation(e) ? h('span', { class: 'tag seal' }, 'Qi deviation') : null,
            ),
          ),
          e.learned ? h('p', { class: 'small', style: 'margin:.25rem 0 0' }, e.learned) : null,
          isHttpUrl(e.commit) ? h('p', { class: 'small', style: 'margin:0' }, extLink(e.commit, 'Commit')) : null,
        );
      }),
    ),
  );
}

export function todayView(ctx, arg) {
  const { state, today, start } = ctx;
  const date = isISODate(arg) && arg <= today ? arg : today;
  const cur = currentStreak(state.logs, today);
  const warnings = collectWarnings(ctx.roadmap, state, today, start).filter((w) => w.id === 'qi' || w.id === 'cracks');
  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'card' },
      h('p', { class: 'eyebrow' }, formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
      h('h1', null, 'Today'),
      h('p', { style: 'margin:0' }, `Streak: ${cur} day${cur === 1 ? '' : 's'} · best ${longestStreak(state.logs)}`),
    ),
    warningsList(warnings),
    missionsCard(ctx),
    logForm(ctx, date),
    recentLogs(ctx),
  );
}
