// A tiny roadmap (2 realms x 2 weeks) so XP math is easy to check by hand.
import { readFileSync } from 'node:fs';
import { emptyState } from '../js/engine/state.js';

export const START = '2026-12-07'; // a Monday

export function tinyRoadmap() {
  return {
    calendar: { defaultStartDate: START, weekStartsOn: 1, weekLength: 7, reviewDayOfWeek: 7 },
    migrations: { v1DefaultStartDate: '2026-12-10' },
    bodyTempering: bodyConfig(),
    avatar: pathConfig().avatar,
    targets: { weeklyHours: 20, totalHours: 40, dsaProblems: 4 },
    xp: { learn: 5, cert: 5, build: 0, dsa: 0, dsaAlone: 10, dsaHints: 5, doneWhen: 50, projectShipped: 100, tribulation: 200 },
    warnings: { unstableFoundationPoints: 30, crackZeroDays: 3, behindCutScopeDays: 7 },
    grades: ['A', 'B', 'C', 'D', 'F'],
    subStages: ['Early', 'Peak'],
    categories: [
      { id: 'dsa', label: 'DSA', weeklyHours: 4 },
      { id: 'learn', label: 'Learn', weeklyHours: 6 },
      { id: 'project', label: 'Project', weeklyHours: 5.5 },
      { id: 'write', label: 'Write', weeklyHours: 3.5 },
      { id: 'cert', label: 'Certs', weeklyHours: 1 },
    ],
    schedule: [
      { label: 'Mon–Fri', days: [1, 2, 3, 4, 5], hours: 2, blocks: [
        { minutes: 40, category: 'dsa', text: 'DSA' },
        { minutes: 70, category: 'learn', text: 'learn' },
        { minutes: 10, category: 'write', text: 'daily log' },
      ] },
      { label: 'Saturday', days: [6], hours: 5, blocks: [
        { minutes: 180, category: 'project', text: 'project' },
        { minutes: 60, category: 'cert', text: 'cert' },
        { minutes: 60, category: 'dsa', text: 'DSA review' },
      ] },
      { label: 'Sunday', days: [0], hours: 5, blocks: [
        { minutes: 150, category: 'project', text: 'project' },
        { minutes: 60, category: 'write', text: 'write-up' },
      ] },
    ],
    projects: [{ id: 'P0', label: 'P0', name: 'Zero', weeks: [1, 2], shipWeek: 2 }],
    steps: [
      { id: 'step-1', name: 'First Step', usesRoadmap: true, realms: ['realm-1', 'realm-2'] },
      { id: 'step-2', name: 'Second Step', subtitle: 'To be defined' },
    ],
    // After the roadmap: one defined First Step realm, a defined crossing, then a placeholder realm.
    ascension: {
      placeholder: 'To be defined',
      nodes: [
        { id: 'r3', kind: 'realm', step: 'step-1', name: 'R3', description: 'd',
          stages: [{ name: 'Early', goal: 'g1' }, { name: 'Peak', goal: 'g2' }],
          trial: { id: 'trial-r3', name: 'Trial 3', description: 'Do the thing' } },
        { id: 'crossing-1-2', kind: 'transition', from: 'step-1', to: 'step-2', name: 'First Crossing', description: 'd',
          trial: { id: 'trial-crossing-1-2', name: 'Cross', description: 'Cross it' } },
        { id: 'step-2-realm-1', kind: 'realm', step: 'step-2', name: 'To be defined', description: 'To be defined',
          stages: [{ name: 'Early', goal: 'To be defined' }, { name: 'Peak', goal: 'To be defined' }],
          trial: { id: 'trial-step-2-realm-1', name: 'To be defined', description: 'To be defined' } },
      ],
    },
    realms: [
      { id: 'realm-1', index: 0, name: 'R1', weeks: [1, 2], tribulation: { id: 'trib-1', text: 'T1' } },
      { id: 'realm-2', index: 1, name: 'R2', weeks: [3, 4], tribulation: { id: 'trib-2', text: 'T2' } },
    ],
    weeks: [
      { n: 1, title: 'W1', realmId: 'realm-1', stageIndex: 0, doneWhen: 'd1', tasks: [
        { id: 'w1-learn1', type: 'learn', category: 'learn', text: 'L1' },
        { id: 'w1-learn2', type: 'learn', category: 'learn', text: 'L2' },
        { id: 'w1-build1', type: 'build', category: 'project', text: 'B1' },
        { id: 'w1-dsa1', type: 'dsa', category: 'dsa', text: 'D1' },
        { id: 'w1-cert1', type: 'cert', category: 'cert', text: 'C1' },
      ] },
      { n: 2, title: 'W2', realmId: 'realm-1', stageIndex: 1, doneWhen: 'd2', tasks: [
        { id: 'w2-learn1', type: 'learn', category: 'learn', text: 'L1' },
        { id: 'w2-build1', type: 'build', category: 'project', text: 'B1', ships: 'P0' },
      ] },
      { n: 3, title: 'W3', realmId: 'realm-2', stageIndex: 0, doneWhen: 'd3', tasks: [] },
      { n: 4, title: 'W4', realmId: 'realm-2', stageIndex: 1, doneWhen: 'd4', tasks: [] },
    ],
    notes: [
      { id: '1', kind: 'scroll', topic: 'N1', week: 1, related: ['2'], tags: ['a'], questions: [{ id: 'note-1-q1', text: 'q1' }, { id: 'note-1-q2', text: 'q2' }, { id: 'note-1-q3', text: 'q3' }] },
      { id: '2', kind: 'scroll', topic: 'N2', week: 2, related: ['1'], tags: ['b'], questions: [{ id: 'note-2-q1', text: 'q1' }, { id: 'note-2-q2', text: 'q2' }, { id: 'note-2-q3', text: 'q3' }] },
    ],
  };
}

export function pathConfig() {
  return JSON.parse(readFileSync(new URL('../tools/path-config.json', import.meta.url), 'utf8'));
}

export function bodyConfig() {
  return pathConfig().bodyTempering;
}

export function insight(scrollId, extra = {}) {
  return { id: `i-${scrollId}-${Math.random()}`, kind: 'insight', scrollId, topic: 'T', oneLine: 'one line', howItWorks: 'how it works', questions: ['', '', ''], ...extra };
}

export function realRoadmap() {
  return JSON.parse(readFileSync(new URL('../data/roadmap.json', import.meta.url), 'utf8'));
}

export function state(overrides = {}) {
  return { ...emptyState(), ...overrides };
}

export const PROOF = 'https://github.com/example/fde-journey/commit/abc123';

export function log(minutes, commit = PROOF) {
  return { minutes: typeof minutes === 'number' ? { learn: minutes } : minutes, commit };
}
