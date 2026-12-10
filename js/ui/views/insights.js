import { h, field } from '../dom.js';
import { hasText } from '../../engine/validate.js';
import { formatDate } from '../../engine/dates.js';

const SOURCES = { note: 'My insight', log: 'Daily log', demon: 'Cleared demon' };

function collect(ctx) {
  const { state } = ctx;
  const out = [];
  for (const n of state.daoNotes) {
    const body = [n.oneLine, ...(Array.isArray(n.howItWorks) ? n.howItWorks : [n.howItWorks])].filter(hasText).join('\n');
    out.push({ key: n.id, source: 'note', date: n.updatedAt ?? n.createdAt, title: n.topic || 'Untitled insight', body, href: `#/dao/mine/${n.id}` });
  }
  for (const [date, e] of Object.entries(state.logs)) {
    if (hasText(e.eli12)) out.push({ key: `log-${date}`, source: 'log', date, title: e.learned || 'Explained to a 12-year-old', body: e.eli12, href: `#/today/${date}` });
  }
  for (const d of state.demons) {
    if (d.clearedAt && hasText(d.explanation)) out.push({ key: d.id, source: 'demon', date: d.clearedAt, title: d.text, body: d.explanation });
  }
  return out.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

export function insightsView(ctx) {
  const items = collect(ctx);
  const count = h('p', { class: 'small muted', 'aria-live': 'polite' }, `${items.length} insights`);

  const listItems = items.map((it) => {
    const li = h('li', { class: 'entry', dataset: { source: it.source, text: `${it.title} ${it.body}`.toLowerCase() } },
      h('div', { class: 'row spread' },
        h('h3', { style: 'margin:0' }, it.href ? h('a', { href: it.href }, it.title) : it.title),
        h('span', { class: 'tag' }, SOURCES[it.source]),
      ),
      h('p', { class: 'small muted', style: 'margin:.1rem 0 .3rem' }, it.date ? formatDate(it.date, { day: 'numeric', month: 'short', year: 'numeric' }) : ''),
      h('p', { style: 'white-space:pre-wrap;margin:0' }, it.body),
    );
    return li;
  });

  const search = h('input', { type: 'search', id: 'ins-search', placeholder: 'Search your insights' });
  const source = h('select', { id: 'ins-source' }, h('option', { value: '' }, 'All sources'), Object.entries(SOURCES).map(([k, v]) => h('option', { value: k }, v)));
  // Filter in place (no re-render) so the caret stays put while typing.
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const li of listItems) {
      const ok = (!source.value || li.dataset.source === source.value) && (!q || li.dataset.text.includes(q));
      li.hidden = !ok;
      if (ok) shown++;
    }
    count.textContent = `${shown} of ${items.length} insights`;
  };
  search.addEventListener('input', filter);
  source.addEventListener('change', filter);

  return h(
    'div',
    { class: 'stack' },
    h('div', { class: 'card' }, h('h1', null, 'Dao insights'), h('p', null, 'Your My insight notes, daily explanations, and cleared inner demons, in one place.'), h('a', { class: 'button primary', href: '#/dao/new' }, 'Write a My insight note')),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'ins-list-h' },
      h('h2', { id: 'ins-list-h' }, 'Browse'),
      h('div', { class: 'grid grid-2' }, field('Search', search), field('Source', source)),
      count,
      items.length ? h('ul', { class: 'plain' }, listItems) : h('p', { class: 'muted' }, 'Nothing yet. Every explanation you write lands here.'),
    ),
  );
}
