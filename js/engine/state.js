import { isISODate } from './dates.js';
import { hasText, isHttpUrl } from './validate.js';

export const STATE_VERSION = 3;
export const THEMES = ['ink', 'jade', 'star', 'dusk'];

export function emptyState() {
  return {
    schemaVersion: STATE_VERSION,
    settings: { theme: 'ink', startDate: null },
    tasks: {},
    claims: {},
    ships: {},
    tribulations: {},
    logs: {},
    dsa: [],
    reviews: {},
    demons: [],
    allies: [],
    // v2
    planHistory: [],
    profile: { daoName: '', robe: 'indigo', hairStyle: 'topknot', hairColor: 'black', skin: 'medium', artifact: 'brush' },
    body: { sessions: [], target: null },
    daoNotes: [],
    studied: {},
    reviewLog: [],
    legacy: {},
    // v3: progress on the path beyond the roadmap, keyed by ascension node id:
    // { [nodeId]: { stages: { [index]: { url, at } }, trial: { how, at } } }
    ascension: {},
  };
}

const OBJ_KEYS = ['tasks', 'claims', 'ships', 'tribulations', 'logs', 'reviews', 'studied'];
const ARR_KEYS = ['dsa', 'demons', 'allies', 'planHistory', 'daoNotes', 'reviewLog'];
const V1_ONLY = ['comprehension', 'insights'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');

function cleanProfile(raw, roadmap) {
  const p = emptyState().profile;
  if (!isObj(raw)) return p;
  const a = roadmap?.avatar;
  // Only ids offered by the roadmap's avatar options are accepted.
  const pick = (val, list, fallback) => (Array.isArray(list) && list.some((x) => x.id === val) ? val : fallback);
  p.daoName = str(raw.daoName).slice(0, 60);
  p.robe = pick(raw.robe, a?.robes, p.robe);
  p.hairStyle = pick(raw.hairStyle, a?.hairStyles, p.hairStyle);
  p.hairColor = pick(raw.hairColor, a?.hairColors, p.hairColor);
  p.skin = pick(raw.skin, a?.skinTones, p.skin);
  p.artifact = pick(raw.artifact, a?.artifacts, p.artifact);
  return p;
}

function cleanAscension(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [id, p] of Object.entries(raw)) {
    if (!/^[a-z0-9-]+$/.test(id) || !isObj(p)) continue;
    const entry = {};
    if (isObj(p.stages)) {
      const stages = {};
      for (const [i, c] of Object.entries(p.stages)) {
        if (/^\d+$/.test(i) && isObj(c) && isHttpUrl(c.url)) stages[i] = { url: c.url.trim(), at: str(c.at) };
      }
      if (Object.keys(stages).length) entry.stages = stages;
    }
    if (isObj(p.trial) && hasText(p.trial.how)) entry.trial = { how: p.trial.how, at: str(p.trial.at) };
    if (Object.keys(entry).length) out[id] = entry;
  }
  return out;
}

function cleanBody(raw) {
  const b = { sessions: [], target: null };
  if (!isObj(raw)) return b;
  if (Array.isArray(raw.sessions)) {
    b.sessions = raw.sessions.filter((s) => isObj(s) && isISODate(s.date) && Number(s.minutes) > 0);
  }
  if (isObj(raw.target) && (raw.target.kind === 'sessions' || raw.target.kind === 'minutes') && Number(raw.target.value) > 0) {
    b.target = { kind: raw.target.kind, value: Number(raw.target.value) };
  }
  return b;
}

/**
 * v1 -> v2:
 * - The plan start moves to the roadmap's default (a Monday). The move is written
 *   into the visible plan history, attributed to the app update.
 * - Scriptures explanations become My insight notes, one per scroll, so they keep
 *   counting toward Dao comprehension.
 * - Free-standing Feynman notes become (unlinked) My insight notes.
 * - The original v1 data is kept under `legacy`, so nothing is lost.
 */
function migrateV1(raw, s, roadmap, now) {
  const oldStart = isISODate(raw.settings?.startDate) ? raw.settings.startDate : roadmap.migrations?.v1DefaultStartDate;
  const newStart = roadmap.calendar.defaultStartDate;
  s.settings.startDate = null;
  if (oldStart && oldStart !== newStart) {
    s.planHistory.push({
      from: oldStart,
      to: newStart,
      at: now,
      reason: `App update: the plan now starts on Monday ${newStart}, with Monday-to-Sunday weeks.`,
      source: 'app update',
    });
  }

  const comp = isObj(raw.comprehension) ? raw.comprehension : {};
  for (const scroll of roadmap.notes) {
    const understood = (id) => comp[id]?.checked && hasText(comp[id]?.explanation);
    const concept = understood(`note-${scroll.id}`) ? comp[`note-${scroll.id}`].explanation.trim() : '';
    const answers = scroll.questions.filter((q) => understood(q.id)).map((q) => `Q: ${q.text}\nA: ${comp[q.id].explanation.trim()}`);
    if (!concept && !answers.length) continue;
    const dates = [`note-${scroll.id}`, ...scroll.questions.map((q) => q.id)].map((id) => comp[id]?.at).filter(isISODate).sort();
    s.daoNotes.push({
      id: `mig-${scroll.id}`,
      kind: 'insight',
      scrollId: scroll.id,
      topic: scroll.topic,
      week: scroll.week,
      oneLine: concept || answers[0].split('\nA: ')[1],
      picture: '',
      howItWorks: answers.length ? answers.join('\n\n') : concept,
      traps: '',
      questions: ['', '', ''],
      nextStep: '',
      tags: ['from-scriptures'],
      related: [],
      createdAt: dates[0] ?? now.slice(0, 10),
      updatedAt: dates[dates.length - 1] ?? now.slice(0, 10),
    });
    s.studied[scroll.id] = true;
  }

  for (const n of Array.isArray(raw.insights) ? raw.insights.filter(isObj) : []) {
    s.daoNotes.push({
      id: `mig-${n.id ?? s.daoNotes.length}`,
      kind: 'insight',
      scrollId: null,
      topic: str(n.title) || 'Feynman note',
      week: null,
      oneLine: '',
      picture: '',
      howItWorks: str(n.body),
      traps: '',
      questions: ['', '', ''],
      nextStep: '',
      tags: ['feynman'],
      related: [],
      createdAt: isISODate(n.date) ? n.date : now.slice(0, 10),
      updatedAt: isISODate(n.date) ? n.date : now.slice(0, 10),
    });
  }

  const legacy = {};
  for (const k of V1_ONLY) if (k in raw) legacy[k] = raw[k];
  s.legacy = legacy;
}

/**
 * Validates and normalizes stored or imported progress, migrating older versions.
 * Unknown keys are dropped, missing ones filled in. Throws on input that is not a
 * Dao Tracker backup. `roadmap` is needed for migration and validation.
 */
// My insight text fields are plain strings; a hand-edited backup may hold arrays.
const NOTE_TEXT = ['topic', 'oneLine', 'picture', 'howItWorks', 'traps', 'nextStep'];
function cleanNote(n) {
  const out = { ...n };
  for (const k of NOTE_TEXT) {
    if (!(k in out)) continue;
    if (Array.isArray(out[k])) out[k] = out[k].filter((x) => typeof x === 'string').join('\n');
    else if (typeof out[k] !== 'string') out[k] = '';
  }
  if ('questions' in out) out.questions = [0, 1, 2].map((i) => (typeof n.questions?.[i] === 'string' ? n.questions[i] : ''));
  for (const k of ['tags', 'related']) if (k in out) out[k] = Array.isArray(n[k]) ? n[k].filter((t) => typeof t === 'string') : [];
  return out;
}

export function normalizeState(raw, roadmap, now = new Date().toISOString()) {
  if (!isObj(raw)) throw new Error('Not a Dao Tracker backup: expected a JSON object.');
  const version = raw.schemaVersion ?? 1;
  if (version > STATE_VERSION) {
    throw new Error(`This backup is from a newer version (schema ${raw.schemaVersion}). Update the app first.`);
  }
  const known = [...OBJ_KEYS, ...ARR_KEYS, ...V1_ONLY, 'settings', 'profile', 'body', 'ascension'];
  if (!known.some((k) => k in raw)) throw new Error('Not a Dao Tracker backup: no progress fields found.');

  const s = emptyState();
  for (const k of OBJ_KEYS) {
    if (k in raw && !isObj(raw[k])) throw new Error(`Invalid backup: "${k}" must be an object.`);
    if (isObj(raw[k])) s[k] = raw[k];
  }
  for (const k of ARR_KEYS) {
    if (k in raw && !Array.isArray(raw[k])) throw new Error(`Invalid backup: "${k}" must be a list.`);
    if (Array.isArray(raw[k])) s[k] = raw[k].filter(isObj);
  }
  for (const d of Object.keys(s.logs)) {
    if (!isISODate(d) || !isObj(s.logs[d])) delete s.logs[d];
  }
  if (isObj(raw.settings)) {
    if (THEMES.includes(raw.settings.theme)) s.settings.theme = raw.settings.theme;
    if (isISODate(raw.settings.startDate)) s.settings.startDate = raw.settings.startDate;
  }
  s.planHistory = s.planHistory.filter((h) => isISODate(h.from) && isISODate(h.to));
  s.profile = cleanProfile(raw.profile, roadmap);
  s.body = cleanBody(raw.body);
  s.daoNotes = s.daoNotes.filter((n) => typeof n.id === 'string').map(cleanNote);
  if (isObj(raw.legacy)) s.legacy = raw.legacy;
  // v2 -> v3 needs no conversion: saves without ascension progress start with none.
  s.ascension = cleanAscension(raw.ascension);

  if (version < 2) {
    if (!roadmap) throw new Error('Migration needs the roadmap.');
    migrateV1(raw, s, roadmap, now);
  }
  return s;
}

export function effectiveStartDate(roadmap, state) {
  return state.settings?.startDate || roadmap.calendar.defaultStartDate;
}

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
