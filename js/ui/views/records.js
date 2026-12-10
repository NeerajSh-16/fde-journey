import { h, field, extLink } from '../dom.js';
import { showError, confirmAction } from '../components.js';
import { isHttpUrl, hasText } from '../../engine/validate.js';
import { addDays, isISODate, formatDate } from '../../engine/dates.js';
import { newId } from '../../engine/state.js';
import { weekNumberOf } from '../../engine/calendar.js';

function dsaCard(ctx) {
  const { roadmap, state, today } = ctx;
  const name = h('input', { type: 'text', id: 'dsa-name', maxlength: 120, placeholder: 'Two Sum' });
  const link = h('input', { type: 'url', id: 'dsa-link', placeholder: 'https://leetcode.com/problems/…', autocomplete: 'off' });
  const date = h('input', { type: 'date', id: 'dsa-date', value: today, max: today });
  const alone = h('input', { type: 'radio', id: 'dsa-alone', name: 'mode', value: 'alone', checked: true });
  const hints = h('input', { type: 'radio', id: 'dsa-hints', name: 'mode', value: 'hints' });
  const list = [...state.dsa].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const aloneN = state.dsa.filter((p) => p.mode === 'alone').length;
  const hintsN = state.dsa.filter((p) => p.mode === 'hints').length;

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'dsa-h' },
    h('h2', { id: 'dsa-h' }, 'DSA problem log'),
    h('p', { class: 'small muted' }, `${aloneN} alone · ${hintsN} with hints · target ${roadmap.targets.dsaProblems}. Stuck 25 minutes? Read a hint, not the solution.`),
    h(
      'form',
      {
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          if (!hasText(name.value)) return showError(name, 'Name the problem.');
          const url = link.value.trim();
          if (url && !isHttpUrl(url)) return showError(link, 'Use a full link starting with https://, or leave it empty.');
          if (!isISODate(date.value)) return showError(date, 'Pick a date.');
          const mode = hints.checked ? 'hints' : 'alone';
          const xp = mode === 'alone' ? roadmap.xp.dsaAlone : roadmap.xp.dsaHints;
          ctx.update((s) => {
            s.dsa.push({ id: newId(), name: name.value.trim(), url, mode, date: date.value });
          }, { message: `Logged. +${xp} XP.`, focus: 'dsa-name' });
        },
      },
      field('Problem', name),
      field('Link (optional)', link),
      h('fieldset', null,
        h('legend', null, 'How did you solve it?'),
        h('div', { class: 'row' }, alone, h('label', { for: 'dsa-alone', style: 'margin:0 1rem 0 0;font-weight:400' }, `Alone (+${roadmap.xp.dsaAlone} XP)`),
          hints, h('label', { for: 'dsa-hints', style: 'margin:0;font-weight:400' }, `With hints (+${roadmap.xp.dsaHints} XP)`)),
      ),
      field('Date solved', date),
      h('button', { type: 'submit', class: 'primary' }, 'Log problem'),
    ),
    list.length
      ? h('ul', { class: 'plain section-gap' }, list.map((p) => {
          const redoDue = p.mode === 'hints' && !p.redoneAt && addDays(p.date, 3) <= today;
          return h('li', { class: 'entry' },
            h('div', { class: 'row spread' },
              h('span', null, p.url && isHttpUrl(p.url) ? extLink(p.url, p.name) : p.name),
              h('span', { class: 'row' },
                h('span', { class: `tag ${p.mode === 'alone' ? 'good' : ''}` }, p.mode === 'alone' ? 'Alone' : 'Hints'),
                p.redoneAt ? h('span', { class: 'tag good' }, 'Redone') : null,
                redoDue ? h('span', { class: 'tag seal' }, 'Redo due') : null,
              ),
            ),
            h('p', { class: 'small muted', style: 'margin:.2rem 0' }, formatDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' })),
            h('div', { class: 'row' },
              p.mode === 'hints' && !p.redoneAt
                ? h('button', {
                    type: 'button',
                    class: 'small-btn',
                    onclick: () => ctx.update((s) => {
                      const x = s.dsa.find((d) => d.id === p.id);
                      if (x) x.redoneAt = today;
                    }, { message: 'Marked as redone from scratch.' }),
                  }, 'Redone from scratch')
                : null,
              h('button', {
                type: 'button',
                class: 'ghost small-btn',
                'aria-label': `Delete ${p.name}`,
                onclick: () => {
                  if (confirmAction(`Delete "${p.name}" from the log?`)) ctx.update((s) => (s.dsa = s.dsa.filter((d) => d.id !== p.id)), { message: 'Deleted.', focus: 'dsa-name' });
                },
              }, 'Delete'),
            ),
          );
        }))
      : null,
  );
}

function demonsCard(ctx) {
  const { state, today, start, roadmap } = ctx;
  const text = h('input', { type: 'text', id: 'demon-text', maxlength: 200 });
  const open = state.demons.filter((d) => !d.clearedAt);
  const cleared = state.demons.filter((d) => d.clearedAt);
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'demons-h' },
    h('h2', { id: 'demons-h' }, `Inner demons (${open.length})`),
    h('p', { class: 'small muted' }, 'Everything you are still confused about. Each stays here until you explain it and clear it.'),
    h(
      'form',
      {
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          if (!hasText(text.value)) return showError(text, 'Name the confusion.');
          const wk = Math.min(Math.max(weekNumberOf(start, today, roadmap.calendar.weekLength), 1), roadmap.weeks.length);
          ctx.update((s) => {
            s.demons.push({ id: newId(), text: text.value.trim(), week: wk, createdAt: today });
          }, { message: 'Inner demon recorded.', focus: 'demon-text' });
        },
      },
      field('Still confused about', text),
      h('button', { type: 'submit' }, 'Add'),
    ),
    open.length
      ? h('ul', { class: 'plain section-gap' }, open.map((d) => {
          const taId = `demon-${d.id}-exp`;
          const ta = h('textarea', { id: taId, rows: 2 }, d.explanation ?? '');
          return h('li', { class: 'entry' },
            h('p', { style: 'margin:0 0 .3rem' }, h('strong', null, d.text), d.week ? h('span', { class: 'muted small' }, ` · Week ${d.week}`) : null),
            h('form', {
              novalidate: true,
              onsubmit: (e) => {
                e.preventDefault();
                if (!hasText(ta.value, 10)) return showError(ta, 'Explain it in your own words before clearing it.');
                ctx.update((s) => {
                  const x = s.demons.find((y) => y.id === d.id);
                  if (x) Object.assign(x, { explanation: ta.value.trim(), clearedAt: today });
                }, { message: 'Inner demon cleared.', focus: 'demon-text' });
              },
            },
              field('Your explanation', ta),
              h('div', { class: 'row' },
                h('button', { type: 'submit', class: 'primary small-btn' }, 'Clear demon'),
                h('button', {
                  type: 'button',
                  class: 'ghost small-btn',
                  onclick: () => {
                    if (confirmAction('Delete this without clearing it?')) ctx.update((s) => (s.demons = s.demons.filter((y) => y.id !== d.id)), { message: 'Deleted.', focus: 'demon-text' });
                  },
                }, 'Delete'),
              ),
            ),
          );
        }))
      : h('p', { class: 'muted section-gap' }, 'No open demons.'),
    cleared.length
      ? h('details', null,
          h('summary', null, `Cleared (${cleared.length})`),
          h('ul', { class: 'plain' }, cleared.map((d) => h('li', { class: 'entry' },
            h('p', { style: 'margin:0' }, h('strong', null, d.text), h('span', { class: 'muted small' }, ` · cleared ${formatDate(d.clearedAt)}`)),
            h('p', { class: 'small', style: 'margin:0' }, d.explanation),
          ))),
        )
      : null,
  );
}

function alliesCard(ctx) {
  const { state, today } = ctx;
  const name = h('input', { type: 'text', id: 'ally-name', maxlength: 80, autocomplete: 'off' });
  const link = h('input', { type: 'url', id: 'ally-link', placeholder: 'https://github.com/you/repo/pull/3', autocomplete: 'off' });
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'allies-h' },
    h('h2', { id: 'allies-h' }, `Allies (${state.allies.length})`),
    h('p', { class: 'small muted' }, 'People who reviewed your code. Names stay in this browser and your backups only; use the name they are happy to be listed under.'),
    h(
      'form',
      {
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          if (!hasText(name.value)) return showError(name, 'Add a name.');
          if (!isHttpUrl(link.value)) return showError(link, 'Link the review, starting with https://');
          ctx.update((s) => {
            s.allies.push({ id: newId(), name: name.value.trim(), link: link.value.trim(), date: today });
          }, { message: 'Ally recorded.', focus: 'ally-name' });
        },
      },
      field('Name', name),
      field('Link to the review', link),
      h('button', { type: 'submit' }, 'Add ally'),
    ),
    state.allies.length
      ? h('ul', { class: 'plain section-gap' }, [...state.allies].reverse().map((a) =>
          h('li', { class: 'entry row spread' },
            h('span', null, h('strong', null, a.name), ' · ', extLink(a.link, 'review'), h('span', { class: 'muted small' }, ` · ${formatDate(a.date)}`)),
            h('button', {
              type: 'button',
              class: 'ghost small-btn',
              'aria-label': `Remove ${a.name}`,
              onclick: () => {
                if (confirmAction(`Remove ${a.name}?`)) ctx.update((s) => (s.allies = s.allies.filter((x) => x.id !== a.id)), { message: 'Removed.', focus: 'ally-name' });
              },
            }, 'Remove'),
          )))
      : null,
  );
}

export function recordsView(ctx) {
  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'card' }, h('h1', null, 'Records'), h('p', { style: 'margin:0' }, 'DSA problems, inner demons and allies.')),
    dsaCard(ctx),
    demonsCard(ctx),
    alliesCard(ctx),
  );
}
