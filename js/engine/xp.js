import { isClaimed } from './reality.js';
import { isHttpUrl } from './validate.js';
import { isTribulationPassed } from './gating.js';

/** XP for one checked roadmap task, by its type (learn, build, dsa, cert). */
export function taskXP(roadmap, task) {
  return roadmap.xp[task.type] ?? 0;
}

export function dsaXP(roadmap, problem) {
  if (problem?.mode === 'alone') return roadmap.xp.dsaAlone;
  if (problem?.mode === 'hints') return roadmap.xp.dsaHints;
  return 0;
}

export function isShipped(state, projectId) {
  return isHttpUrl(state.ships?.[projectId]?.url);
}

/**
 * XP is always derived from state, never stored, so unticking a box
 * removes its XP and an import can't smuggle in a stale total.
 */
export function computeXP(roadmap, state) {
  const b = { tasks: 0, dsa: 0, doneWhen: 0, projects: 0, tribulations: 0 };
  for (const week of roadmap.weeks) {
    for (const task of week.tasks) {
      if (state.tasks?.[task.id]?.done) b.tasks += taskXP(roadmap, task);
    }
    if (isClaimed(state.claims, week.n)) b.doneWhen += roadmap.xp.doneWhen;
  }
  for (const p of state.dsa ?? []) b.dsa += dsaXP(roadmap, p);
  for (const proj of roadmap.projects) if (isShipped(state, proj.id)) b.projects += roadmap.xp.projectShipped;
  for (const realm of roadmap.realms) if (isTribulationPassed(state, realm)) b.tribulations += roadmap.xp.tribulation;
  return { ...b, total: b.tasks + b.dsa + b.doneWhen + b.projects + b.tribulations };
}

/** The most XP the roadmap can give, with DSA counted at the target problem count solved alone. */
export function maxXP(roadmap) {
  let tasks = 0;
  for (const w of roadmap.weeks) for (const t of w.tasks) tasks += taskXP(roadmap, t);
  return (
    tasks +
    roadmap.targets.dsaProblems * roadmap.xp.dsaAlone +
    roadmap.weeks.length * roadmap.xp.doneWhen +
    roadmap.projects.length * roadmap.xp.projectShipped +
    roadmap.realms.length * roadmap.xp.tribulation
  );
}
