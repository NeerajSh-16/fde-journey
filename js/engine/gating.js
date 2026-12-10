import { hasText } from './validate.js';
import { isClaimed, completedWeeks } from './reality.js';

export function weekByN(roadmap, n) {
  return roadmap.weeks.find((w) => w.n === n);
}

export function realmById(roadmap, id) {
  return roadmap.realms.find((r) => r.id === id);
}

export function isTribulationPassed(state, realm) {
  return hasText(state.tribulations?.[realm.tribulation.id]?.how);
}

/** Tribulations passed in order: 0 at the start, one more at each breakthrough. */
export function breakthroughs(roadmap, state) {
  let n = 0;
  while (n < roadmap.realms.length && isTribulationPassed(state, roadmap.realms[n])) n++;
  return n;
}

/** Realm 1 is always open. Each later realm opens when the previous tribulation is passed. */
export function isRealmUnlocked(roadmap, state, realmId) {
  const idx = roadmap.realms.findIndex((r) => r.id === realmId);
  if (idx <= 0) return idx === 0;
  return isTribulationPassed(state, roadmap.realms[idx - 1]);
}

export function isWeekUnlocked(roadmap, state, n) {
  const week = weekByN(roadmap, n);
  return !!week && isRealmUnlocked(roadmap, state, week.realmId);
}

/** The tribulation opens at the realm's Peak: every earlier week in the realm is claimed. */
export function isTribulationAvailable(roadmap, state, realm) {
  if (!isRealmUnlocked(roadmap, state, realm.id)) return false;
  return realm.weeks.slice(0, -1).every((n) => isClaimed(state.claims, n));
}

/**
 * Why a week's "Done when" can't be claimed yet, or null if it can.
 * Weeks are claimed in order; the Peak week also needs the tribulation passed,
 * because each phase's last "Done when" includes its checkpoint.
 */
export function claimBlocker(roadmap, state, n) {
  const week = weekByN(roadmap, n);
  if (!week) return 'Unknown week.';
  if (isClaimed(state.claims, n)) return 'Already claimed.';
  if (!isWeekUnlocked(roadmap, state, n)) return 'This realm is sealed until the previous tribulation is passed.';
  if (n > 1 && !isClaimed(state.claims, n - 1)) return `Claim Week ${n - 1} first. Weeks are completed in order.`;
  const realm = realmById(roadmap, week.realmId);
  const isPeak = realm.weeks[realm.weeks.length - 1] === n;
  if (isPeak && !isTribulationPassed(state, realm)) return 'Pass this realm’s tribulation before claiming its Peak.';
  return null;
}

export function realmStatus(roadmap, state, realm) {
  if (!isRealmUnlocked(roadmap, state, realm.id)) return 'locked';
  if (isTribulationPassed(state, realm) && realm.weeks.every((n) => isClaimed(state.claims, n))) return 'complete';
  return 'open';
}

/**
 * The stage you are actually at: the first unfinished week. If that week's realm
 * is still sealed, you are at the previous realm's Peak awaiting tribulation.
 */
export function currentStage(roadmap, state) {
  const total = roadmap.weeks.length;
  const done = completedWeeks(state.claims, total);
  const n = Math.min(done + 1, total);
  let week = weekByN(roadmap, n);
  let awaitingTribulation = false;
  if (!isWeekUnlocked(roadmap, state, n)) {
    const idx = roadmap.realms.findIndex((r) => r.id === week.realmId);
    const prev = roadmap.realms[idx - 1];
    week = weekByN(roadmap, prev.weeks[prev.weeks.length - 1]);
    awaitingTribulation = true;
  }
  const realm = realmById(roadmap, week.realmId);
  return {
    week: week.n,
    realm,
    subStage: roadmap.subStages[week.stageIndex],
    awaitingTribulation,
    allClaimed: done === total,
  };
}
