import { addDays } from './dates.js';
import { qiDeviations, isCracked, zeroRun } from './streak.js';
import { cultivation, comprehension, isUnstableFoundation } from './meters.js';
import { realityBar } from './reality.js';
import { isBodyIdle, daysSinceLastSession } from './body.js';

/** Every warning that applies today, most serious first. */
export function collectWarnings(roadmap, state, today, startDate) {
  const out = [];
  const w = roadmap.warnings;

  const cult = cultivation(roadmap, state);
  const comp = comprehension(roadmap, state);
  if (isUnstableFoundation(cult.pct, comp.pct, w.unstableFoundationPoints)) {
    out.push({
      id: 'unstable',
      title: 'Unstable foundation',
      detail: `Cultivation is ${Math.round(cult.pct - comp.pct)} points ahead of comprehension. Answer Prove-it questions without notes before pushing on.`,
    });
  }

  if (isCracked(state.logs, today, startDate, w.crackZeroDays)) {
    out.push({
      id: 'cracks',
      title: 'Your stage is cracking',
      detail: `${zeroRun(state.logs, today, startDate)} zero days in a row. Log any study today to seal the cracks.`,
    });
  }

  const weekAgo = addDays(today, -6);
  const recentQi = qiDeviations(state.logs).filter((d) => d >= weekAgo && d <= today);
  if (recentQi.length) {
    out.push({
      id: 'qi',
      title: 'Qi deviation',
      detail: `Minutes logged with no commit link on ${recentQi.length === 1 ? recentQi[0] : `${recentQi.length} days (${recentQi.join(', ')})`}. Every study day needs a receipt.`,
      dates: recentQi,
    });
  }

  const bar = realityBar({
    startDate,
    today,
    claims: state.claims,
    totalWeeks: roadmap.weeks.length,
    weekLength: roadmap.calendar.weekLength,
  });
  if (bar.gapDays > w.behindCutScopeDays) {
    out.push({
      id: 'behind',
      title: 'More than a week behind',
      detail: `You are ${bar.gapDays} days behind. Cut scope, keep the capstone.`,
    });
  }

  if (roadmap.bodyTempering && isBodyIdle(roadmap.bodyTempering, state.body, today, startDate)) {
    const days = daysSinceLastSession(state.body, today, startDate);
    out.push({
      id: 'body',
      gentle: true,
      title: 'Your body is waiting',
      detail: `${days} days without a training session. A short walk counts.`,
    });
  }
  return out;
}
