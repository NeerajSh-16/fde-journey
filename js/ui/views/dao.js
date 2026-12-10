import { h, s, inline, field } from '../dom.js';
import { showError, confirmAction } from '../components.js';
import {
  comprehension,
  coveredScrollIds,
  isInsightComplete,
  isStudied,
  scrollById,
  reviewPool,
  pickQuestion,
  reviewStats,
  graphEdges,
  noteText,
} from '../../engine/notes.js';
import { hasText } from '../../engine/validate.js';
import { newId } from '../../engine/state.js';

const SCROLL = 'Sect scroll';
const MINE = 'My insight';

function header(ctx, active) {
  const c = comprehension(ctx.roadmap, ctx.state);
  const tab = (id, label) => h('a', { href: `#/dao/${id}`, 'aria-current': active === id ? 'page' : null }, label);
  return h(
    'div',
    { class: 'card' },
    h('div', { class: 'card-head' },
      // Detail and form pages carry their own h1.
      active ? h('h1', null, 'Dao map') : h('p', { class: 'serif', style: 'font-size:1.2rem;margin:0' }, 'Dao map'),
      h('a', { class: 'button primary', href: '#/dao/new', style: 'min-height:2.5rem' }, 'Write My insight'),
    ),
    h('p', { class: 'small', style: 'margin:0' }, `Dao comprehension: ${c.done} of ${c.total} Sect scrolls explained in your own words (${Math.round(c.pct)}%). Only My insight notes count.`),
    h('nav', { 'aria-label': 'Dao map views' }, h('div', { class: 'tabs' }, tab('realm', 'By realm'), tab('map', 'Map'), tab('review', 'Review'))),
  );
}

function tags(list) {
  if (!list?.length) return null;
  return h('p', { class: 'small', style: 'margin:.25rem 0 0' }, list.map((t) => h('span', { class: 'tag', style: 'margin-right:.3rem' }, `#${t}`)));
}

function linesToList(text) {
  return String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
}

function noteLabel(ctx, id) {
  const sc = scrollById(ctx.roadmap, id);
  if (sc) return { href: `#/dao/scroll/${sc.id}`, text: `Note ${sc.id}: ${sc.topic}` };
  const mine = ctx.state.daoNotes.find((n) => n.id === id);
  if (mine) return { href: `#/dao/mine/${mine.id}`, text: mine.topic };
  return null;
}

// ---------- By realm ----------

function card(ctx, kind, note, covered) {
  const isScroll = kind === 'scroll';
  const href = isScroll ? `#/dao/scroll/${note.id}` : `#/dao/mine/${note.id}`;
  const status = [];
  if (isScroll) {
    if (covered.has(note.id)) status.push(h('span', { class: 'tag insight' }, 'My insight written'));
    else if (isStudied(ctx.roadmap, ctx.state, note.id)) status.push(h('span', { class: 'tag' }, 'Studied'));
  } else {
    if (note.scrollId && scrollById(ctx.roadmap, note.scrollId)) status.push(h('span', { class: 'tag' }, `On Note ${note.scrollId}`));
    if (!isInsightComplete(note)) status.push(h('span', { class: 'tag seal' }, 'Draft'));
  }
  return h(
    'li',
    { class: 'note-card', dataset: { text: noteText(note) } },
    h('div', { class: 'row' }, h('span', { class: `tag ${isScroll ? 'scroll' : 'insight'}` }, isScroll ? SCROLL : MINE), status),
    h('h4', null, h('a', { href }, isScroll ? `Note ${note.id}: ${note.topic}` : note.topic || 'Untitled')),
    note.oneLine ? h('p', { class: 'small', style: 'margin:0' }, inline(note.oneLine)) : null,
    tags(note.tags),
  );
}

function byRealm(ctx) {
  const { roadmap, state } = ctx;
  const covered = coveredScrollIds(roadmap, state);
  const groups = [];
  const placed = new Set();
  for (const realm of roadmap.realms) {
    const weeks = realm.weeks
      .map((n) => {
        const scrolls = roadmap.notes.filter((x) => x.week === n);
        const mine = state.daoNotes.filter((x) => Number(x.week) === n);
        mine.forEach((m) => placed.add(m.id));
        if (!scrolls.length && !mine.length) return null;
        const wk = roadmap.weeks.find((w) => w.n === n);
        return h('div', { class: 'dao-group' },
          h('h3', null, `Week ${n}: ${wk.title}`),
          h('ul', { class: 'plain' }, scrolls.map((x) => card(ctx, 'scroll', x, covered)), mine.map((x) => card(ctx, 'mine', x, covered))),
        );
      })
      .filter(Boolean);
    if (!weeks.length) continue;
    groups.push(h('section', { class: 'card dao-group' }, h('h2', null, `${realm.name} · ${realm.phaseTitle}`), weeks));
  }
  const unplaced = state.daoNotes.filter((x) => !placed.has(x.id));
  if (unplaced.length) {
    groups.push(h('section', { class: 'card dao-group' },
      h('h2', null, 'Not placed in a week'),
      h('ul', { class: 'plain' }, unplaced.map((x) => card(ctx, 'mine', x, covered))),
    ));
  }

  const count = h('p', { class: 'small muted', 'aria-live': 'polite', style: 'margin:.5rem 0 0' }, `${roadmap.notes.length + state.daoNotes.length} notes`);
  const search = h('input', { type: 'search', id: 'dao-search', placeholder: 'Search topics, tags, questions…', autocomplete: 'off' });
  const container = h('div', { class: 'stack' }, groups);
  // Filter in place so typing never loses the caret.
  search.addEventListener('input', () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const li of container.querySelectorAll('.note-card')) {
      const ok = words.every((w) => li.dataset.text.includes(w));
      li.hidden = !ok;
      if (ok) shown++;
    }
    for (const g of [...container.querySelectorAll('.dao-group')].reverse()) {
      g.hidden = !g.querySelector('.note-card:not([hidden])');
    }
    count.textContent = words.length ? `${shown} matching notes` : `${shown} notes`;
  });

  return [
    h('div', { class: 'card' }, field('Search all notes', search), count),
    container,
  ];
}

// ---------- Detail ----------

function section(title, content) {
  if (!content || (Array.isArray(content) && !content.length)) return null;
  return h('div', { style: 'margin-top:.9rem' }, h('h2', { style: 'font-size:1.05rem;margin-bottom:.3rem' }, title), content);
}

function relatedLinks(ctx, ids) {
  const links = (ids ?? []).map((id) => noteLabel(ctx, id)).filter(Boolean);
  if (!links.length) return null;
  return h('ul', null, links.map((l) => h('li', null, h('a', { href: l.href }, l.text))));
}

function scrollDetail(ctx, id) {
  const { roadmap, state } = ctx;
  const n = scrollById(roadmap, id);
  if (!n) return h('div', { class: 'card' }, h('h1', null, 'Note not found'), h('a', { href: '#/dao' }, 'Back to the Dao map'));
  const wk = roadmap.weeks.find((w) => w.n === n.week);
  const mine = state.daoNotes.filter((x) => x.scrollId === n.id);
  const studiedId = `studied-${n.id}`;
  return h(
    'article',
    { class: 'card' },
    h('p', { class: 'eyebrow' }, h('span', { class: 'tag scroll' }, SCROLL), ` Note ${n.id}`),
    h('h1', null, n.topic),
    h('p', { class: 'small' }, 'Week: ', h('a', { href: `#/week/${n.week}` }, `Week ${n.week}: ${wk.title}`)),
    section('In one line', h('p', null, inline(n.oneLine))),
    section('Picture it', h('p', null, inline(n.picture))),
    section('How it actually works', h('ul', null, n.howItWorks.map((p) => h('li', null, inline(p))))),
    n.table
      ? h('div', { style: 'overflow-x:auto' },
          h('table', { class: 'table' },
            h('thead', null, h('tr', null, n.table[0].map((c) => h('th', { scope: 'col' }, inline(c))))),
            h('tbody', null, n.table.slice(1).map((r) => h('tr', null, r.map((c) => h('td', null, inline(c)))))),
          ))
      : null,
    section('Common traps', h('ul', null, n.traps.map((t) => h('li', null, inline(t))))),
    section('Check yourself', h('ol', null, n.questions.map((q) => h('li', null, inline(q.text))))),
    section('Next step', h('p', null, inline(n.nextStep))),
    section('Tags', tags(n.tags)),
    section('Related notes', relatedLinks(ctx, n.related)),
    h('div', { class: 'row', style: 'margin-top:1rem;flex-wrap:nowrap;align-items:flex-start' },
      h('input', {
        type: 'checkbox',
        id: studiedId,
        checked: !!state.studied[n.id],
        onchange: (e) => {
          const on = e.target.checked;
          ctx.update((st) => {
            if (on) st.studied[n.id] = true;
            else delete st.studied[n.id];
          }, { message: on ? 'Marked as studied. Its questions join your review deck.' : 'Unmarked.' });
        },
      }),
      h('label', { for: studiedId, style: 'margin:0;font-weight:400' }, 'I have studied this scroll (adds its questions to Review)'),
    ),
    section(`Your insights on this (${mine.length})`,
      mine.length ? h('ul', null, mine.map((m) => h('li', null, h('a', { href: `#/dao/mine/${m.id}` }, m.topic), isInsightComplete(m) ? '' : ' (draft)'))) : h('p', { class: 'muted' }, 'None yet. This scroll does not count toward Dao comprehension until you explain it yourself.'),
    ),
    h('a', { class: 'button primary', href: `#/dao/new/${n.id}` }, 'Write my insight on this'),
  );
}

function mineDetail(ctx, id) {
  const { roadmap, state } = ctx;
  const n = state.daoNotes.find((x) => x.id === id);
  if (!n) return h('div', { class: 'card' }, h('h1', null, 'Note not found'), h('a', { href: '#/dao' }, 'Back to the Dao map'));
  const sc = n.scrollId ? scrollById(roadmap, n.scrollId) : null;
  const wk = roadmap.weeks.find((w) => w.n === Number(n.week));
  const pre = (t) => (hasText(t) ? h('p', { style: 'white-space:pre-wrap' }, t) : null);
  const qs = (n.questions ?? []).filter((q) => hasText(q));
  return h(
    'article',
    { class: 'card' },
    h('p', { class: 'eyebrow' }, h('span', { class: 'tag insight' }, MINE), isInsightComplete(n) ? '' : h('span', { class: 'tag seal', style: 'margin-left:.3rem' }, 'Draft: needs In one line and How it works')),
    h('h1', null, n.topic || 'Untitled'),
    h('p', { class: 'small' },
      wk ? ['Week: ', h('a', { href: `#/week/${wk.n}` }, `Week ${wk.n}: ${wk.title}`)] : 'Not placed in a week',
      sc ? [' · Explains ', h('a', { href: `#/dao/scroll/${sc.id}` }, `Note ${sc.id}: ${sc.topic}`)] : ' · Not linked to a Sect scroll (does not count toward comprehension)',
    ),
    section('In one line', pre(n.oneLine)),
    section('Picture it', pre(n.picture)),
    section('How it actually works', pre(n.howItWorks)),
    section('Common traps', pre(n.traps)),
    section('Check yourself', qs.length ? h('ol', null, qs.map((q) => h('li', null, q))) : null),
    section('Next step', pre(n.nextStep)),
    section('Tags', tags(n.tags)),
    section('Related notes', relatedLinks(ctx, n.related)),
    h('p', { class: 'small muted', style: 'margin-top:1rem' }, `Written ${n.createdAt ?? ''}${n.updatedAt && n.updatedAt !== n.createdAt ? ` · updated ${n.updatedAt}` : ''}`),
    h('div', { class: 'row' },
      h('a', { class: 'button', href: `#/dao/edit/${n.id}` }, 'Edit'),
      h('button', {
        type: 'button',
        class: 'danger',
        onclick: () => {
          if (confirmAction(`Delete "${n.topic}"? This cannot be undone.`)) {
            ctx.update((st) => (st.daoNotes = st.daoNotes.filter((x) => x.id !== n.id)), { message: 'Note deleted.', after: () => ctx.go('#/dao/realm') });
          }
        },
      }, 'Delete'),
    ),
  );
}

// ---------- Form ----------

function noteForm(ctx, existing, scrollId) {
  const { roadmap, today } = ctx;
  const seed = existing ?? (() => {
    const sc = scrollId ? scrollById(roadmap, scrollId) : null;
    return { topic: sc?.topic ?? '', scrollId: sc?.id ?? null, week: sc?.week ?? null, questions: ['', '', ''], tags: [], related: [] };
  })();
  const text = (id, value, extra = {}) => h('input', { type: 'text', id, value: value ?? '', maxlength: 300, ...extra });
  const area = (id, value, rows = 3) => h('textarea', { id, rows, maxlength: 4000 }, value ?? '');

  const topic = text('dn-topic', seed.topic, { maxlength: 120 });
  const scroll = h('select', { id: 'dn-scroll' },
    h('option', { value: '' }, 'Not linked'),
    roadmap.notes.map((n) => h('option', { value: n.id, selected: seed.scrollId === n.id }, `Note ${n.id}: ${n.topic}`)),
  );
  const week = h('select', { id: 'dn-week' },
    h('option', { value: '' }, 'No week'),
    roadmap.weeks.map((w) => h('option', { value: w.n, selected: Number(seed.week) === w.n }, `Week ${w.n}: ${w.title}`)),
  );
  const oneLine = text('dn-oneline', seed.oneLine);
  const picture = area('dn-picture', seed.picture, 2);
  const how = area('dn-how', seed.howItWorks, 5);
  const traps = area('dn-traps', seed.traps, 2);
  const qs = [0, 1, 2].map((i) => text(`dn-q${i + 1}`, seed.questions?.[i]));
  const next = text('dn-next', seed.nextStep);
  const tagInput = text('dn-tags', (seed.tags ?? []).join(', '));
  const relBoxes = roadmap.notes.map((n) => h('input', { type: 'checkbox', id: `dn-rel-${n.id}`, value: n.id, checked: (seed.related ?? []).includes(n.id) }));

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'dn-h' },
    h('h1', { id: 'dn-h' }, existing ? 'Edit My insight' : 'New My insight'),
    h('p', { class: 'small muted' }, 'Write it from memory, then check the scroll. Linked to a Sect scroll and with "In one line" and "How it actually works" filled in, it counts toward Dao comprehension.'),
    h(
      'form',
      {
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          if (!hasText(topic.value)) return showError(topic, 'Name the topic.');
          if (!hasText(oneLine.value)) return showError(oneLine, 'Write the one-line summary.');
          if (!hasText(how.value, 20)) return showError(how, 'Explain how it actually works, in a few sentences.');
          const note = {
            id: existing?.id ?? newId(),
            kind: 'insight',
            scrollId: scroll.value || null,
            topic: topic.value.trim(),
            week: week.value ? Number(week.value) : null,
            oneLine: oneLine.value.trim(),
            picture: picture.value.trim(),
            howItWorks: how.value.trim(),
            traps: traps.value.trim(),
            questions: qs.map((q) => q.value.trim()),
            nextStep: next.value.trim(),
            tags: tagInput.value.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean).slice(0, 12),
            related: relBoxes.filter((b) => b.checked).map((b) => b.value),
            createdAt: existing?.createdAt ?? today,
            updatedAt: today,
          };
          ctx.update(
            (st) => {
              const i = st.daoNotes.findIndex((x) => x.id === note.id);
              if (i >= 0) st.daoNotes[i] = note;
              else st.daoNotes.push(note);
            },
            { message: note.scrollId ? 'Insight saved. Dao comprehension updated.' : 'Insight saved.', after: () => ctx.go(`#/dao/mine/${note.id}`) },
          );
        },
      },
      field('Topic', topic),
      field('Explains which Sect scroll?', scroll, 'Only linked insights count toward Dao comprehension.'),
      field('Week', week),
      field('In one line', oneLine),
      field('Picture it (an analogy)', picture),
      field('How it actually works', how),
      field('Common traps (one per line)', traps),
      h('fieldset', null, h('legend', null, 'Check yourself: 3 questions'), qs.map((q, i) => field(`Question ${i + 1}`, q))),
      field('Next step', next),
      field('Tags', tagInput, 'Comma separated, for example: http, apis'),
      h('details', null,
        h('summary', null, 'Related notes'),
        h('div', { class: 'choice-grid' }, roadmap.notes.map((n, i) => h('label', { for: `dn-rel-${n.id}` }, relBoxes[i], `Note ${n.id}: ${n.topic}`))),
      ),
      h('div', { class: 'row', style: 'margin-top:.75rem' },
        h('button', { type: 'submit', class: 'primary' }, 'Save insight'),
        h('a', { class: 'button ghost', href: existing ? `#/dao/mine/${existing.id}` : '#/dao' }, 'Cancel'),
      ),
    ),
  );
}

// ---------- Map ----------

function shortTopic(t, max = 22) {
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function mapView(ctx) {
  const { roadmap, state } = ctx;
  const covered = coveredScrollIds(roadmap, state);
  const weeks = [...new Set(roadmap.notes.map((n) => n.week))].sort((a, b) => a - b);
  const W = 340;
  const rowH = 74;
  const H = 24 + weeks.length * rowH;
  const pos = {};
  weeks.forEach((wk, row) => {
    const inWeek = roadmap.notes.filter((n) => n.week === wk);
    inWeek.forEach((n, i) => {
      const x = inWeek.length === 1 ? 190 : 120 + i * 150;
      pos[n.id] = { x, y: 34 + row * rowH };
    });
  });
  const state3 = (id) => (covered.has(id) ? 'covered' : isStudied(roadmap, state, id) ? 'studied' : 'unseen');
  const stateLabel = { covered: 'my insight written', studied: 'studied, no insight yet', unseen: 'not studied yet' };
  const edges = graphEdges(roadmap);

  const svg = s(
    'svg',
    { class: 'dao-map', viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Concept map of the Sect scrolls' },
    weeks.map((wk, row) => s('text', { class: 'week-label', x: 4, y: 38 + row * rowH }, `W${wk}`)),
    edges.map(([a, b], i) => {
      const p = pos[a];
      const q = pos[b];
      const dx = (i % 2 ? 1 : -1) * (Math.abs(q.y - p.y) > rowH ? 46 : 18);
      return s('path', { class: 'edge', d: `M${p.x} ${p.y} C${p.x + dx} ${p.y + (q.y - p.y) / 3} ${q.x + dx} ${q.y - (q.y - p.y) / 3} ${q.x} ${q.y}`, opacity: 0.8 });
    }),
    roadmap.notes.map((n) => {
      const p = pos[n.id];
      const st = state3(n.id);
      return s(
        'a',
        { href: `#/dao/scroll/${n.id}`, 'aria-label': `Note ${n.id}: ${n.topic}, ${stateLabel[st]}` },
        s('circle', { class: `node ${st}`, cx: p.x, cy: p.y, r: 15 }),
        s('text', { x: p.x, y: p.y + 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700, fill: st === 'covered' ? 'var(--accent-ink)' : 'var(--text)' }, n.id),
        s('text', { class: 'node-label', x: p.x, y: p.y + 30, 'text-anchor': 'middle' }, shortTopic(n.topic)),
      );
    }),
  );

  const dot = (cls) => s('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' }, s('circle', { class: `node ${cls}`, cx: 7, cy: 7, r: 5.5 }));
  const neighbours = (id) => edges.filter((e) => e.includes(id)).map((e) => (e[0] === id ? e[1] : e[0]));

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'map-h' },
    h('h2', { id: 'map-h' }, 'How the scrolls connect'),
    h('div', { class: 'legend dao-map' },
      h('span', null, dot('covered'), 'My insight written (filled)'),
      h('span', null, dot('studied'), 'Studied (gold ring)'),
      h('span', null, dot('unseen'), 'Not studied (grey ring)'),
    ),
    svg,
    h('details', null,
      h('summary', null, 'Show the map as a list'),
      h('ul', null, roadmap.notes.map((n) =>
        h('li', null, h('a', { href: `#/dao/scroll/${n.id}` }, `Note ${n.id}: ${n.topic}`), ` (${stateLabel[state3(n.id)]}). Connects to: ${neighbours(n.id).map((x) => `Note ${x}`).join(', ')}.`),
      )),
    ),
  );
}

// ---------- Review ----------

function reviewView(ctx) {
  const { roadmap, state } = ctx;
  const pool = reviewPool(roadmap, state);
  const stats = reviewStats(state.reviewLog);
  if (!pool.length) {
    return h('section', { class: 'card' },
      h('h2', null, 'Review'),
      h('p', null, 'Your review deck is empty. Mark Sect scrolls as studied, or add "Check yourself" questions to your own insights.'),
      h('a', { href: '#/dao/realm' }, 'Browse the scrolls'),
    );
  }
  let q = pool.find((x) => x.key === ctx.ui.reviewKey);
  if (!q) {
    q = pickQuestion(pool, Math.random, ctx.ui.lastReviewKey);
    ctx.ui.reviewKey = q.key;
  }
  const next = () => {
    ctx.ui.lastReviewKey = q.key;
    ctx.ui.reviewKey = pickQuestion(pool, Math.random, q.key).key;
  };
  const answer = (correct) =>
    ctx.update(
      (st) => {
        st.reviewLog.push({ key: q.key, noteId: q.noteId, source: q.source, correct, at: ctx.today });
        next();
      },
      { message: correct ? 'Recorded: right without looking. Next question.' : 'Recorded: missed. Next question.', focus: 'rv-q' },
    );
  const href = q.source === 'scroll' ? `#/dao/scroll/${q.noteId}` : `#/dao/mine/${q.noteId}`;
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'rv-q' },
    h('p', { class: 'eyebrow' }, `${q.source === 'scroll' ? SCROLL : MINE} · ${q.topic}`),
    h('h2', { id: 'rv-q', class: 'review-q', tabindex: '-1' }, q.text),
    h('p', { class: 'small muted' }, 'Answer out loud or on paper first. No peeking.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary', onclick: () => answer(true) }, 'Got it right without looking'),
      h('button', { type: 'button', onclick: () => answer(false) }, 'Missed it, or I looked'),
      h('button', { type: 'button', class: 'ghost', onclick: () => { next(); ctx.rerender(); } }, 'Skip'),
    ),
    h('p', { class: 'small', style: 'margin-top:.75rem' }, h('a', { href }, 'Open the note (after you answer)')),
    h('p', { class: 'small muted', style: 'margin:0' },
      stats.total ? `Last ${stats.recent}: ${stats.right} right (${Math.round(stats.pct)}%). ${stats.total} answered in all. Review results don't change Dao comprehension.` : `${pool.length} questions in your deck.`),
  );
}

// ---------- Router ----------

export function daoView(ctx, arg) {
  const [mode = 'realm', id] = (arg ?? 'realm').split('/');
  let body;
  let active = null;
  if (mode === 'map') {
    active = 'map';
    body = mapView(ctx);
  } else if (mode === 'review') {
    active = 'review';
    body = reviewView(ctx);
  } else if (mode === 'scroll') body = scrollDetail(ctx, id);
  else if (mode === 'mine') body = mineDetail(ctx, id);
  else if (mode === 'new') body = noteForm(ctx, null, id);
  else if (mode === 'edit') {
    const n = ctx.state.daoNotes.find((x) => x.id === id);
    body = n ? noteForm(ctx, n) : h('div', { class: 'card' }, h('h1', null, 'Note not found'));
  } else {
    active = 'realm';
    body = byRealm(ctx);
  }
  return h('div', { class: 'stack' }, header(ctx, active), body);
}
