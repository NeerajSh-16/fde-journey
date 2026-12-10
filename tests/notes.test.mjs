import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  comprehension,
  coveredScrollIds,
  isInsightComplete,
  reviewPool,
  pickQuestion,
  reviewStats,
  graphEdges,
  searchNotes,
} from '../js/engine/notes.js';
import { cultivation, isUnstableFoundation } from '../js/engine/meters.js';
import { tinyRoadmap, realRoadmap, state, insight } from './fixtures.mjs';

const rm = tinyRoadmap();

test('Dao comprehension counts only My insight notes, one per scroll covered', () => {
  assert.deepEqual(comprehension(rm, state()), { done: 0, total: 2, pct: 0 });
  const s = state({ daoNotes: [insight('1'), insight('1')] }); // two insights on one scroll = 1 covered
  assert.deepEqual(comprehension(rm, s), { done: 1, total: 2, pct: 50 });
});

test('studying a scroll or reviewing questions does not count toward comprehension', () => {
  const s = state({ studied: { 1: true, 2: true }, reviewLog: [{ key: 'note-1-q1', correct: true }] });
  assert.equal(comprehension(rm, s).done, 0);
});

test('an insight must be complete and linked to a real scroll to count', () => {
  assert.equal(isInsightComplete(insight('1', { howItWorks: '  ' })), false);
  assert.equal(isInsightComplete(insight('1', { oneLine: '' })), false);
  const s = state({ daoNotes: [insight('1', { oneLine: '' }), insight(null), insight('99')] });
  assert.equal(comprehension(rm, s).done, 0);
  assert.deepEqual([...coveredScrollIds(rm, state({ daoNotes: [insight('2')] }))], ['2']);
});

test('real roadmap: 17 Sect scrolls, each with the full structure and 3 questions', () => {
  const real = realRoadmap();
  assert.equal(real.notes.length, 17);
  for (const n of real.notes) {
    assert.equal(n.kind, 'scroll');
    for (const f of ['topic', 'week', 'oneLine', 'picture', 'howItWorks', 'traps', 'questions', 'nextStep', 'tags', 'related']) {
      assert.ok(n[f] !== undefined && n[f] !== '', `Note ${n.id} has ${f}`);
    }
    assert.equal(n.questions.length, 3);
  }
});

test('unstable foundation uses insight-based comprehension', () => {
  const s = state({ logs: { '2026-12-07': { minutes: { project: 40 * 60 } } } }); // 100% hours -> 50% cultivation
  assert.equal(isUnstableFoundation(cultivation(rm, s).pct, comprehension(rm, s).pct, 30), true);
  s.daoNotes = [insight('1')]; // 50% comprehension
  assert.equal(isUnstableFoundation(cultivation(rm, s).pct, comprehension(rm, s).pct, 30), false);
});

test('review pool: questions from studied scrolls and from your own insights', () => {
  assert.equal(reviewPool(rm, state()).length, 0);
  const s = state({ studied: { 2: true }, daoNotes: [insight(null, { questions: ['Why?', '', 'How?'] })] });
  const pool = reviewPool(rm, s);
  assert.equal(pool.filter((q) => q.source === 'scroll').length, 3);
  assert.deepEqual(pool.filter((q) => q.source === 'insight').map((q) => q.text), ['Why?', 'How?']);
});

test('pickQuestion is random within the pool and avoids an immediate repeat', () => {
  const pool = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];
  assert.equal(pickQuestion(pool, () => 0).key, 'a');
  assert.equal(pickQuestion(pool, () => 0.99).key, 'c');
  assert.equal(pickQuestion(pool, () => 0, 'a').key, 'b');
  assert.equal(pickQuestion([{ key: 'a' }], () => 0, 'a').key, 'a');
  assert.equal(pickQuestion([], () => 0), null);
});

test('review stats over the last 20 answers', () => {
  const log = [...Array(25)].map((_, i) => ({ correct: i >= 5 }));
  assert.deepEqual(reviewStats(log), { total: 25, recent: 20, right: 20, pct: 100 });
});

test('graph edges are deduplicated and undirected', () => {
  assert.deepEqual(graphEdges(rm), [['1', '2']]);
  const real = realRoadmap();
  const edges = graphEdges(real);
  assert.ok(edges.some(([a, b]) => [a, b].sort().join() === ['14', '10'].sort().join()));
});

test('search matches every word across scrolls and insights', () => {
  const real = realRoadmap();
  const hits = searchNotes(real, state({ daoNotes: [insight('2', { topic: 'My HTTP notes', howItWorks: 'status codes like 429' })] }), 'status 429');
  assert.ok(hits.some((h) => h.kind === 'scroll' && h.note.id === '2'));
  assert.ok(hits.some((h) => h.kind === 'insight'));
  assert.equal(searchNotes(real, state(), 'zzzz-not-there').length, 0);
});
