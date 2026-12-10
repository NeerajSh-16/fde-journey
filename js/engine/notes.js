// The Dao map: Sect scrolls (from the roadmap) and My insight notes (written by you).
// Only My insight notes count toward Dao comprehension.
import { hasText } from './validate.js';

export const NOTE_FIELDS = ['topic', 'week', 'oneLine', 'picture', 'howItWorks', 'traps', 'questions', 'nextStep', 'tags', 'related'];

export function scrollById(roadmap, id) {
  return roadmap.notes.find((n) => n.id === id);
}

/** An insight counts once it has a topic, a one-line summary and "how it actually works". */
export function isInsightComplete(note) {
  return !!note && hasText(note.topic) && hasText(note.oneLine) && hasText(note.howItWorks);
}

/** Scroll ids that have at least one complete My insight linked to them. */
export function coveredScrollIds(roadmap, state) {
  const ids = new Set(roadmap.notes.map((n) => n.id));
  const covered = new Set();
  for (const n of state.daoNotes ?? []) {
    if (isInsightComplete(n) && ids.has(n.scrollId)) covered.add(n.scrollId);
  }
  return covered;
}

/**
 * Dao comprehension: the share of Sect scrolls you have explained in your own
 * My insight note. Scroll reading, ticks and review answers don't count.
 */
export function comprehension(roadmap, state) {
  const total = roadmap.notes.length;
  const done = coveredScrollIds(roadmap, state).size;
  return { done, total, pct: total ? (done / total) * 100 : 0 };
}

export function isStudied(roadmap, state, scrollId) {
  return !!state.studied?.[scrollId] || coveredScrollIds(roadmap, state).has(scrollId);
}

/** "Check yourself" questions from what you've studied: studied scrolls plus your own insights. */
export function reviewPool(roadmap, state) {
  const pool = [];
  for (const s of roadmap.notes) {
    if (!isStudied(roadmap, state, s.id)) continue;
    for (const q of s.questions) pool.push({ key: q.id, source: 'scroll', noteId: s.id, topic: s.topic, text: q.text });
  }
  for (const n of state.daoNotes ?? []) {
    (n.questions ?? []).forEach((q, i) => {
      if (hasText(q)) pool.push({ key: `${n.id}-q${i + 1}`, source: 'insight', noteId: n.id, topic: n.topic, text: q.trim() });
    });
  }
  return pool;
}

/** A random question, avoiding an immediate repeat when there's a choice. */
export function pickQuestion(pool, rand = Math.random, excludeKey = null) {
  if (!pool.length) return null;
  const choices = pool.length > 1 ? pool.filter((q) => q.key !== excludeKey) : pool;
  return choices[Math.min(choices.length - 1, Math.floor(rand() * choices.length))];
}

export function reviewStats(log, last = 20) {
  const recent = (log ?? []).slice(-last);
  const right = recent.filter((r) => r.correct).length;
  return { total: (log ?? []).length, recent: recent.length, right, pct: recent.length ? (right / recent.length) * 100 : 0 };
}

/** Undirected edges between scrolls from their "related" lists, deduplicated. */
export function graphEdges(roadmap) {
  const seen = new Set();
  const edges = [];
  for (const n of roadmap.notes) {
    for (const r of n.related ?? []) {
      const key = [n.id, r].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([n.id, r]);
    }
  }
  return edges;
}

/** Plain text of a note for search. */
export function noteText(note) {
  const parts = [note.topic, note.oneLine, note.picture, note.nextStep];
  const list = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : x?.text ?? '')).join(' ') : v ?? '');
  parts.push(list(note.howItWorks), list(note.traps), list(note.questions), list(note.tags));
  return parts.filter(Boolean).join(' ').toLowerCase();
}

/** All notes (scrolls and insights) matching every word of the query. */
export function searchNotes(roadmap, state, query) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const all = [
    ...roadmap.notes.map((n) => ({ kind: 'scroll', note: n })),
    ...(state.daoNotes ?? []).map((n) => ({ kind: 'insight', note: n })),
  ];
  if (!words.length) return all;
  return all.filter(({ note }) => {
    const text = noteText(note);
    return words.every((w) => text.includes(w));
  });
}
