import { computeXP, maxXP } from './xp.js';
import { entryMinutes } from './streak.js';
import { comprehension } from './notes.js';

export { comprehension };

export function totalMinutes(logs) {
  return Object.values(logs ?? {}).reduce((sum, e) => sum + entryMinutes(e), 0);
}

/**
 * Cultivation base: XP from work plus hours logged, each as a share of the
 * roadmap's total, averaged. Returns pct in 0..100. Body tempering is separate.
 */
export function cultivation(roadmap, state) {
  const xp = computeXP(roadmap, state).total;
  const max = maxXP(roadmap);
  const hours = totalMinutes(state.logs) / 60;
  const xpShare = max > 0 ? Math.min(1, xp / max) : 0;
  const hoursShare = Math.min(1, hours / roadmap.targets.totalHours);
  return { xp, maxXp: max, hours, xpShare, hoursShare, pct: ((xpShare + hoursShare) / 2) * 100 };
}

/** Cultivation more than `threshold` percentage points ahead of comprehension. */
export function isUnstableFoundation(cultivationPct, comprehensionPct, threshold = 30) {
  return cultivationPct - comprehensionPct > threshold;
}
