#!/usr/bin/env node
// Builds data/roadmap.json from fde-roadmap.md (content) + tools/path-config.json (gamification).
// Usage: node tools/build-roadmap.mjs          -> writes data/roadmap.json
//        node tools/build-roadmap.mjs --check  -> exits 1 if data/roadmap.json is stale
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ascensionErrors } from '../js/engine/ascension.js';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const TASK_CATEGORY = { learn: 'learn', build: 'project', dsa: 'dsa', cert: 'cert' };
const SPLIT_LABEL_TO_ID = { dsa: 'dsa', learn: 'learn', project: 'project', write: 'write', certs: 'cert', cert: 'cert' };
const DAY_NAMES = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function fail(msg) {
  throw new Error(`build-roadmap: ${msg}`);
}

function parseAmount(raw) {
  return Number(raw.replace('½', '.5'));
}

function parseDays(label) {
  const parts = label.split(/[–-]/).map((s) => s.trim().slice(0, 3).toLowerCase());
  const ids = parts.map((p) => {
    if (!(p in DAY_NAMES)) fail(`unknown day "${p}" in schedule label "${label}"`);
    return DAY_NAMES[p];
  });
  if (ids.length === 1) return ids;
  const out = [];
  for (let d = ids[0]; ; d = (d + 1) % 7) {
    out.push(d);
    if (d === ids[1]) break;
  }
  return out;
}

// Keyword order matters: "DSA review" is DSA, not write.
function blockCategory(text) {
  const t = text.toLowerCase();
  if (t.includes('dsa')) return 'dsa';
  if (t.includes('certification')) return 'cert';
  if (t.includes('project')) return 'project';
  if (t.startsWith('learn')) return 'learn';
  return 'write';
}

function parseScheduleLine(line) {
  const m = line.match(/^- \*\*(.+?) · (.+?):\*\* (.+)$/);
  if (!m) return null;
  const [, dayLabel, hoursLabel, rest] = m;
  const blocks = rest.split(' · ').map((chunk) => {
    const b = chunk.trim().match(/^([\d½.]+)\s*(min|h)\s+(.+)$/);
    if (!b) fail(`cannot parse schedule block "${chunk}"`);
    const minutes = b[2] === 'h' ? Math.round(parseAmount(b[1]) * 60) : parseAmount(b[1]);
    return { minutes, category: blockCategory(b[3]), text: b[3] };
  });
  return { label: dayLabel, days: parseDays(dayLabel), hours: parseAmount(hoursLabel.replace(/\s*h$/, '')), blocks };
}

function parseSplit(line) {
  const body = line.replace(/^- Split:\s*/, '');
  return body.split(',').map((part) => {
    const m = part.trim().match(/^(.+?)\s+([\d.]+)h$/);
    if (!m) fail(`cannot parse split "${part}"`);
    const key = m[1].split(/\s+/)[0].toLowerCase();
    const id = SPLIT_LABEL_TO_ID[key];
    if (!id) fail(`unknown category "${m[1]}"`);
    return { id, label: m[1], weeklyHours: Number(m[2]) };
  });
}

function parsePortfolio(line, projectNames) {
  return line.split(' → ').map((part) => {
    const m = part.trim().match(/^(\S+) (.+) \(W(\d+)(?:–(\d+))?\)$/);
    if (!m) fail(`cannot parse portfolio item "${part}"`);
    const [, id, name, start, end] = m;
    const prefix = projectNames[id];
    return {
      id,
      label: prefix ?? id,
      name: prefix ? `${prefix}: ${name}` : name,
      weeks: [Number(start), Number(end ?? start)],
      shipWeek: Number(end ?? start),
    };
  });
}

function noteRefs(text) {
  if (!/Read Note/.test(text)) return [];
  return [...text.matchAll(/Note (\d+b?)\b/g)].map((m) => m[1]);
}

export function parseRoadmap(md, config) {
  const lines = md.split(/\r?\n/);
  const schedule = [];
  let categories = null;
  let projects = null;
  const phases = [];
  const weeks = [];
  const notes = [];
  const rules = [];
  const feynman = [];

  let section = null; // top-level ## section
  let week = null;
  let note = null;
  const taskCounters = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('## ')) {
      week = null;
      note = null;
      const phase = line.match(/^## Phase (\d+): (.+?) \(weeks (\d+)–(\d+)\)$/);
      if (phase) {
        section = 'phase';
        phases.push({ n: Number(phase[1]), title: phase[2], weekRange: [Number(phase[3]), Number(phase[4])], goal: '', checkpoint: '' });
      } else if (line.startsWith('## Weekly schedule')) section = 'schedule';
      else if (line.startsWith('## Portfolio')) section = 'portfolio';
      else if (line.startsWith('## Rules')) section = 'rules';
      else if (line.startsWith('## Feynman method')) section = 'feynman';
      else if (line.startsWith('## Concept notes')) section = 'notes';
      else section = 'other';
      continue;
    }

    if (section === 'schedule') {
      if (line.startsWith('- Split:')) categories = parseSplit(line);
      else {
        const s = parseScheduleLine(line);
        if (s) schedule.push(s);
      }
      continue;
    }

    if (section === 'portfolio') {
      if (line.trim() && !projects) projects = parsePortfolio(line.trim(), config.projectNames ?? {});
      continue;
    }

    if (section === 'phase') {
      const phase = phases[phases.length - 1];
      const wk = line.match(/^### Week (\d+) \((.+?)\): (.+)$/);
      if (wk) {
        const n = Number(wk[1]);
        week = { n, title: wk[3], phase: phase.n, tasks: [], doneWhen: '', note: '' };
        taskCounters[n] = {};
        weeks.push(week);
        continue;
      }
      if (line.startsWith('Goal:') && !week) {
        phase.goal = line.replace(/^Goal:\s*/, '');
        continue;
      }
      const cp = line.match(/^\*\*Phase (\d+) checkpoint:\*\* (.+)$/);
      if (cp) {
        phase.checkpoint = cp[2];
        week = null;
        continue;
      }
      if (!week) continue;
      const task = line.match(/^- \[ \] (Learn|Build|DSA|Cert): (.+)$/);
      if (task) {
        const type = task[1].toLowerCase();
        const k = (taskCounters[week.n][type] = (taskCounters[week.n][type] ?? 0) + 1);
        week.tasks.push({
          id: `w${week.n}-${type}${k}`,
          type,
          category: TASK_CATEGORY[type],
          text: task[2],
          noteRefs: noteRefs(task[2]),
        });
        continue;
      }
      const done = line.match(/^- Done when: (.+)$/);
      if (done) week.doneWhen = done[1];
      const wn = line.match(/^- Note: (.+)$/);
      if (wn) week.note = wn[1];
      continue;
    }

    if (section === 'rules') {
      const r = line.match(/^\d+\. \*\*(.+?)\*\*\s*(.*)$/);
      if (r) rules.push({ title: r[1], text: r[2] });
      continue;
    }

    if (section === 'feynman') {
      const f = line.match(/^\d+\. (.+)$/);
      if (f) feynman.push(f[1]);
      if (line.startsWith('### ')) section = 'other';
      continue;
    }

    if (section === 'notes') {
      const h = line.match(/^### Note (\w+): (.+)$/);
      if (h) {
        note = { id: h[1], title: h[2], oneLine: '', picture: '', points: [], table: [], questions: [], trap: '' };
        notes.push(note);
        continue;
      }
      if (!note) continue;
      let m;
      if ((m = line.match(/^\*\*In one line:\*\* (.+)$/))) note.oneLine = m[1];
      else if ((m = line.match(/^\*\*Picture it:\*\* (.+)$/))) note.picture = m[1];
      else if ((m = line.match(/^\*\*Trap:\*\* (.+)$/))) note.trap = m[1];
      else if ((m = line.match(/^\*\*Prove it:\*\* (.+)$/))) {
        note.questions = m[1].split(' / ').map((q, idx) => ({ id: `note-${note.id}-q${idx + 1}`, text: q.trim() }));
      } else if ((m = line.match(/^- (.+)$/))) note.points.push(m[1]);
      else if (line.startsWith('|') && !/^\|[-|\s]+\|$/.test(line)) {
        note.table.push(line.split('|').slice(1, -1).map((c) => c.trim()));
      }
      continue;
    }
  }

  return { schedule, categories, projects, phases, weeks, notes, rules, feynman };
}

/**
 * @param existingAscension  the "ascension" section of the current data/roadmap.json.
 *   That section is yours to edit by hand, so it is carried over as is; the seed in
 *   path-config.json is used only when the file has none yet.
 */
export function buildRoadmap(md, config, notesExtra, existingAscension = null) {
  const p = parseRoadmap(md, config);

  if (!p.categories) fail('missing "Split:" line in Weekly schedule');
  if (!p.projects) fail('missing Portfolio line');
  if (p.schedule.length === 0) fail('no schedule lines parsed');
  if (p.phases.length !== config.realmNames.length) {
    fail(`found ${p.phases.length} phases but path-config has ${config.realmNames.length} realm names`);
  }

  const weeksByN = new Map(p.weeks.map((w) => [w.n, w]));
  const realms = p.phases.map((ph, idx) => {
    const weekNs = [];
    for (let n = ph.weekRange[0]; n <= ph.weekRange[1]; n++) {
      if (!weeksByN.has(n)) fail(`phase ${ph.n} references missing week ${n}`);
      weekNs.push(n);
    }
    if (weekNs.length !== config.subStages.length) {
      fail(`phase ${ph.n} has ${weekNs.length} weeks but there are ${config.subStages.length} sub-stages`);
    }
    if (!ph.checkpoint) fail(`phase ${ph.n} has no checkpoint`);
    return {
      id: `realm-${idx + 1}`,
      index: idx,
      name: config.realmNames[idx],
      phase: ph.n,
      phaseTitle: ph.title,
      goal: ph.goal,
      weeks: weekNs,
      tribulation: { id: `trib-${idx + 1}`, text: ph.checkpoint },
    };
  });

  const weeks = p.weeks.map((w) => {
    const realm = realms.find((r) => r.weeks.includes(w.n));
    if (!realm) fail(`week ${w.n} is not inside any phase`);
    if (!w.doneWhen) fail(`week ${w.n} has no "Done when"`);
    return {
      n: w.n,
      title: w.title,
      realmId: realm.id,
      stageIndex: realm.weeks.indexOf(w.n),
      tasks: w.tasks,
      doneWhen: w.doneWhen,
      ...(w.note ? { note: w.note } : {}),
    };
  });
  weeks.forEach((w, i) => {
    if (w.n !== i + 1) fail(`weeks must be numbered 1..N in order; found week ${w.n} at position ${i + 1}`);
  });

  for (const proj of p.projects) {
    const wk = weeks.find((w) => w.n === proj.shipWeek);
    if (!wk) fail(`project ${proj.id} ships in missing week ${proj.shipWeek}`);
    const build = wk.tasks.find((t) => t.type === 'build');
    if (!build) fail(`week ${proj.shipWeek} has no Build task for project ${proj.id}`);
    if (build.ships) fail(`week ${proj.shipWeek} already ships ${build.ships}`);
    build.ships = proj.id;
  }

  const noteIds = new Set(p.notes.map((n) => n.id));
  const noteWeek = {};
  for (const w of weeks) {
    for (const t of w.tasks) {
      for (const ref of t.noteRefs) {
        if (!noteIds.has(ref)) fail(`week ${w.n} references unknown Note ${ref}`);
        noteWeek[ref] ??= w.n;
      }
      if (t.noteRefs.length === 0) delete t.noteRefs;
    }
  }
  const extras = notesExtra?.notes ?? {};
  // Each concept note becomes a "Sect scroll" in the Dao map structure.
  const notes = p.notes.map((n) => {
    if (n.questions.length === 0) fail(`Note ${n.id} has no "Prove it" questions`);
    const x = extras[n.id];
    if (!x) fail(`tools/notes-extra.json has no entry for Note ${n.id}`);
    for (const r of x.related) if (!noteIds.has(r) || r === n.id) fail(`Note ${n.id} has a bad related note "${r}"`);
    const questions = [...n.questions.map((q) => q.text), x.extraQuestion].map((text, i) => ({ id: `note-${n.id}-q${i + 1}`, text }));
    if (questions.length !== 3) fail(`Note ${n.id} needs exactly 3 "Check yourself" questions, has ${questions.length}`);
    if (!noteWeek[n.id]) fail(`Note ${n.id} is not read in any week`);
    return {
      id: n.id,
      kind: 'scroll',
      topic: n.title,
      week: noteWeek[n.id],
      oneLine: n.oneLine,
      picture: n.picture,
      howItWorks: n.points,
      ...(n.table.length ? { table: n.table } : {}),
      traps: [n.trap],
      questions,
      nextStep: x.nextStep,
      tags: x.tags,
      related: x.related,
    };
  });
  for (const id of noteIds) if (!extras[id]) fail(`notes-extra has no entry for Note ${id}`);

  const steps = config.steps.map((s) => (s.usesRoadmap ? { ...s, realms: realms.map((r) => r.id) } : s));

  const start = new Date(`${config.calendar.defaultStartDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) fail('calendar.defaultStartDate is not a valid date');
  if (start.getUTCDay() !== config.calendar.weekStartsOn) fail('calendar.defaultStartDate must fall on the week start day (Monday)');

  const { $comment: seedComment, ...seed } = config.ascensionSeed ?? { placeholder: 'To be defined', nodes: [] };
  const ascension = existingAscension ?? { $comment: seedComment, ...seed };

  const out = {
    schemaVersion: 3,
    generatedFrom: 'fde-roadmap.md',
    app: config.app,
    calendar: config.calendar,
    migrations: config.migrations,
    bodyTempering: config.bodyTempering,
    avatar: config.avatar,
    targets: config.targets,
    xp: config.xp,
    warnings: config.warnings,
    grades: config.grades,
    subStages: config.subStages,
    categories: p.categories,
    schedule: p.schedule,
    projects: p.projects,
    steps,
    realms,
    ascension,
    weeks,
    notes,
    rules: p.rules,
    feynman: p.feynman,
  };
  const errors = ascensionErrors(out);
  if (errors.length) fail(`data/roadmap.json "ascension" has problems:\n  - ${errors.join('\n  - ')}`);
  return out;
}

function main() {
  const md = readFileSync(join(ROOT, 'fde-roadmap.md'), 'utf8');
  const config = JSON.parse(readFileSync(join(ROOT, 'tools', 'path-config.json'), 'utf8'));
  delete config.$comment;
  const notesExtra = JSON.parse(readFileSync(join(ROOT, 'tools', 'notes-extra.json'), 'utf8'));
  const target = join(ROOT, 'data', 'roadmap.json');
  let existingAscension = null;
  if (existsSync(target)) {
    try {
      existingAscension = JSON.parse(readFileSync(target, 'utf8')).ascension ?? null;
    } catch (err) {
      fail(`data/roadmap.json is not valid JSON (${err.message}). Fix it, or delete it to regenerate (that also resets the "ascension" section to the seed).`);
    }
  }
  const out = JSON.stringify(buildRoadmap(md, config, notesExtra, existingAscension), null, 2) + '\n';
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8');
    } catch {
      /* missing file counts as stale */
    }
    if (current.replace(/\r\n/g, '\n') !== out) {
      console.error('data/roadmap.json is out of date. Run: npm run build:data');
      process.exit(1);
    }
    console.log('data/roadmap.json is up to date.');
    return;
  }
  writeFileSync(target, out);
  console.log(`Wrote data/roadmap.json`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
