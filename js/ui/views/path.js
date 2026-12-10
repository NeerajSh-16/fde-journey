import { h, inline } from '../dom.js';
import { sealedSvg, badgeSvg, cracksSvg } from '../fx.js';
import { warningsList, metersRow, tribulationBlock } from '../components.js';
import { realityBar, isClaimed } from '../../engine/reality.js';
import { currentStage, realmStatus, realmById } from '../../engine/gating.js';
import {
  ascensionErrors, ascensionNodes, cultivationPosition, nodeStatus, nodeLabel, isFilled,
  claimedStages, isTrialPassed, unlockRequirement, realmsOfStep, stepState,
} from '../../engine/ascension.js';
import { isCracked, zeroRun, currentStreak, longestStreak, qualifies, isQiDeviation } from '../../engine/streak.js';
import { collectWarnings } from '../../engine/warnings.js';
import { isShipped } from '../../engine/xp.js';
import { diffDays, formatDate } from '../../engine/dates.js';
import { weekRange } from '../../engine/calendar.js';
import { breakthroughs } from '../../engine/gating.js';
import { avatarSvg } from '../avatar.js';
import { bodyCard, planHistoryCard } from '../cards.js';

function calendarLine(bar, roadmap, start) {
  const c = bar.calendar;
  if (c.status === 'before') return `Your journey begins in ${c.daysUntilStart} day${c.daysUntilStart === 1 ? '' : 's'} (${formatDate(start)}).`;
  if (c.status === 'after') return `The ${roadmap.weeks.length} weeks ended ${c.daysPastEnd} day${c.daysPastEnd === 1 ? '' : 's'} ago.`;
  return `The calendar says Week ${c.week}, day ${c.dayInWeek} of ${roadmap.calendar.weekLength}.`;
}

function stageCard(ctx, stage, bar, cracked) {
  const { roadmap, state, today, start } = ctx;
  const week = roadmap.weeks.find((w) => w.n === stage.week);
  const valid = ascensionErrors(roadmap).length === 0;
  const pos = valid ? cultivationPosition(roadmap, state) : { onRoadmap: true, stepName: roadmap.steps[0].name, title: `${stage.realm.name} · ${stage.subStage}`, href: `#/week/${stage.week}` };
  let status;
  let eyebrow = `${pos.stepName} · ${pos.onRoadmap ? stage.realm.phaseTitle : pos.node?.kind === 'transition' ? 'Crossing' : 'Beyond the roadmap'}`;
  if (pos.complete) status = 'Every realm and crossing is complete.';
  else if (!pos.onRoadmap && pos.status === 'undefined') status = `This ${pos.node.kind === 'realm' ? 'realm' : 'crossing'} is still to be defined. Fill it in data/roadmap.json to continue.`;
  else if (!pos.onRoadmap) status = pos.node.kind === 'realm' ? pos.node.stages[claimedStages(state, pos.node)]?.goal ?? '' : `Pass the trial to enter the ${roadmap.steps.find((s) => s.id === pos.node.to)?.name}.`;
  else if (stage.awaitingTribulation) status = 'Peak reached. Your tribulation awaits.';
  else status = `Week ${week.n}: ${week.title}`;
  return h(
    'section',
    { class: `card stage-card ${cracked ? 'cracked' : ''}`, 'aria-labelledby': 'stage-h' },
    cracked ? cracksSvg() : null,
    h('div', { class: 'stage-row' },
      h('a', { href: '#/profile', 'aria-label': 'Open your profile' }, avatarSvg(roadmap, state.profile, breakthroughs(roadmap, state), { size: 76 })),
      h('div', { style: 'min-width:0' },
        h('p', { class: 'eyebrow' }, `${state.profile.daoName ? `${state.profile.daoName} · ` : ''}${eyebrow}`),
        h('h1', { id: 'stage-h', class: 'stage-name' }, pos.title),
        h('p', { style: 'margin:0' }, status),
      ),
    ),
    cracked
      ? h('p', { class: 'error' }, `Cracks spread across your stage after ${zeroRun(state.logs, today, start)} zero days. Log any study today to seal them.`)
      : null,
    h('p', { class: 'muted small' }, calendarLine(bar, roadmap, start)),
    h('div', { class: 'row' },
      pos.onRoadmap
        ? h('a', { class: 'button', href: `#/week/${stage.week}` }, 'Open this week')
        : pos.complete ? null : h('a', { class: 'button', href: pos.href }, pos.node.kind === 'realm' ? 'Open this realm' : 'Open this crossing'),
      h('a', { class: 'button', href: '#/today' }, 'Today’s missions'),
    ),
  );
}

function realityCard(ctx, bar) {
  const { roadmap, start, today } = ctx;
  const total = roadmap.weeks.length;
  const len = roadmap.calendar.weekLength;
  const elapsed = Math.min(Math.max(diffDays(start, today) + 0.5, 0), total * len);
  const calPct = (elapsed / (total * len)) * 100;
  const realmEnds = new Set(roadmap.realms.map((r) => r.weeks[r.weeks.length - 1]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const due = bar.dueDate ? formatDate(bar.dueDate, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  let gapText;
  let gapClass = '';
  let detail;
  // There is no "on pace": being inside the due week only means it isn't late yet.
  switch (bar.status) {
    case 'behind':
      gapText = `${plural(bar.gapDays, 'day')} behind`;
      gapClass = 'behind';
      detail = `Week ${bar.workingWeek} was due ${due} and is still unclaimed.`;
      break;
    case 'ahead':
      gapText = `${plural(-bar.gapDays, 'day')} ahead`;
      gapClass = 'ahead';
      detail = `Week ${bar.workingWeek} hasn't started yet on the calendar.`;
      break;
    case 'not-started':
      gapText = 'Not started';
      detail = `Week 1 starts ${formatDate(start, { weekday: 'short', day: 'numeric', month: 'short' })}.`;
      break;
    case 'complete':
      gapText = 'All weeks claimed';
      gapClass = 'ahead';
      detail = 'Every week is claimed with proof.';
      break;
    default:
      gapText = bar.dueInDays === 0 ? `Week ${bar.workingWeek} due today` : `Week ${bar.workingWeek} due in ${plural(bar.dueInDays, 'day')}`;
      detail = `Not late yet: claim Week ${bar.workingWeek} by ${due}. Gap: 0 days.`;
  }
  const completedText = bar.completed ? `Week ${bar.completed}` : 'none yet';
  const calText =
    bar.calendar.status === 'during'
      ? `Week ${bar.calendar.week}, day ${bar.calendar.dayInWeek}`
      : bar.calendar.status === 'before'
        ? 'not started'
        : 'finished';
  const summary = `Reality: ${gapText}. Calendar: ${calText}. Last week completed: ${completedText}. ${detail}`;
  const markerClass = calPct < 8 ? 'flip-right' : calPct > 92 ? 'flip-left' : '';
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'reality-h' },
    h('div', { class: 'card-head' },
      h('h2', { id: 'reality-h' }, 'Reality'),
      h('span', { class: `gap-number ${gapClass}` }, gapText),
    ),
    h('p', { class: 'visually-hidden' }, summary),
    h(
      'div',
      { class: 'reality-track', style: `grid-template-columns:repeat(${total},minmax(0,1fr))`, 'aria-hidden': 'true' },
      roadmap.weeks.map((w) =>
        h('div', { class: `reality-seg ${isClaimed(ctx.state.claims, w.n) ? 'done' : ''} ${realmEnds.has(w.n) && w.n !== total ? 'realm-end' : ''}`, title: `Week ${w.n}` }),
      ),
      bar.calendar.status === 'before'
        ? null
        : h('div', { class: `reality-marker ${markerClass}`, style: `left:${calPct}%` }, h('span', null, 'Today')),
    ),
    h('div', { class: 'reality-legend', 'aria-hidden': 'true' },
      h('span', null, h('span', { class: 'swatch', style: 'background:var(--accent)' }), `Last completed: ${completedText}`),
      h('span', null, h('span', { class: 'swatch', style: 'background:var(--text);width:3px' }), `Calendar: ${calText}`),
    ),
    h('p', { class: 'small', style: 'margin:.5rem 0 0', 'aria-hidden': 'true' }, detail),
  );
}

function streakCard(ctx) {
  const { state, today } = ctx;
  const cur = currentStreak(state.logs, today);
  const best = longestStreak(state.logs);
  const entry = state.logs[today];
  let todayText = 'Not logged yet today.';
  if (qualifies(entry)) todayText = 'Today is logged with a commit.';
  else if (isQiDeviation(entry)) todayText = 'Today has minutes but no commit link (Qi deviation).';
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'streak-h' },
    h('h2', { id: 'streak-h', class: 'eyebrow' }, 'Streak'),
    h('p', { class: 'stat-value', style: 'margin:0' }, `${cur} day${cur === 1 ? '' : 's'}`),
    h('p', { class: 'stat-label' }, `Best: ${best}. A day counts with minutes and a commit link.`),
    h('p', { class: 'small' }, todayText, ' ', h('a', { href: '#/today' }, 'Daily log')),
  );
}

function demonsCard(ctx) {
  const open = ctx.state.demons.filter((d) => !d.clearedAt);
  if (!open.length) return null;
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'demons-h' },
    h('h2', { id: 'demons-h' }, `Inner demons (${open.length})`),
    h('ul', null, open.slice(0, 5).map((d) => h('li', null, d.text, d.week ? h('span', { class: 'muted small' }, ` · Week ${d.week}`) : null))),
    h('a', { href: '#/records' }, open.length > 5 ? `See all ${open.length} and clear them` : 'Face them in Records'),
  );
}

function realmCard(ctx, realm, stage) {
  const { roadmap, state, start } = ctx;
  const status = realmStatus(roadmap, state, realm);
  const statusTag = { locked: h('span', { class: 'tag seal' }, 'Sealed'), open: h('span', { class: 'tag' }, 'Open'), complete: h('span', { class: 'tag good' }, 'Complete') }[status];
  const first = weekRange(start, realm.weeks[0], roadmap.calendar.weekLength).start;
  const last = weekRange(start, realm.weeks[realm.weeks.length - 1], roadmap.calendar.weekLength).end;
  return h(
    'li',
    { class: `card realm ${status}` },
    h('div', { class: 'card-head' },
      h('h4', { class: 'serif', style: 'font-size:1.1rem' }, realm.name),
      statusTag,
    ),
    h('p', { class: 'muted small', style: 'margin:0' }, `Weeks ${realm.weeks[0]}–${realm.weeks[realm.weeks.length - 1]} · ${formatDate(first)} – ${formatDate(last)} · ${realm.phaseTitle}`),
    h('div', { class: 'realm-body' },
      h('p', { class: 'small', style: 'margin:.4rem 0 0' }, inline(realm.goal)),
      h(
        'ul',
        { class: 'pips plain', 'aria-label': `${realm.name} stages` },
        realm.weeks.map((n, i) => {
          const done = isClaimed(state.claims, n);
          const current = stage.week === n;
          const sub = roadmap.subStages[i];
          return h(
            'li',
            null,
            h('a', {
              class: `pip ${done ? 'done' : ''} ${current ? 'current' : ''}`,
              href: `#/week/${n}`,
              'aria-label': `Week ${n}, ${sub}${done ? ', claimed' : ''}${current ? ', current stage' : ''}`,
              'aria-current': current ? 'step' : null,
            }, h('span', { class: 'dot', 'aria-hidden': 'true' }), sub),
          );
        }),
      ),
    ),
    tribulationBlock(ctx, realm, { headingLevel: 'h5' }),
  );
}

const NODE_TAG = {
  locked: ['tag seal', 'Locked'],
  undefined: ['tag', 'To be defined'],
  open: ['tag', 'Open'],
  complete: ['tag good', 'Complete'],
};

/** A realm or crossing beyond the roadmap, compact. Details live at #/ascend/<id>. */
function nodeCard(ctx, node) {
  const { roadmap, state } = ctx;
  const status = nodeStatus(roadmap, state, node);
  const [cls, text] = NODE_TAG[status];
  const label = nodeLabel(roadmap, node);
  const trialName = isFilled(roadmap, node.trial?.name) ? node.trial.name : 'To be defined';
  const isRealm = node.kind === 'realm';
  return h(
    'li',
    { class: `card realm ascend ${node.kind} ${status}` },
    h('div', { class: 'card-head' },
      h('h4', { class: 'serif', style: 'font-size:1.1rem' }, status === 'locked' ? h('span', { 'aria-hidden': 'true' }, '🔒 ') : null, label),
      h('span', { class: cls }, text),
    ),
    h('p', { class: 'muted small', style: 'margin:0' },
      isRealm ? `Realm · ${node.stages.map((x) => x.name).join(', ')}` : `Crossing · ${roadmap.steps.find((x) => x.id === node.from)?.name} to ${roadmap.steps.find((x) => x.id === node.to)?.name}`),
    h('p', { class: `small ${isFilled(roadmap, node.description) ? '' : 'muted'}`, style: 'margin:.4rem 0 0' },
      isFilled(roadmap, node.description) ? node.description : h('em', null, 'Goals: to be defined')),
    isRealm
      ? h('ul', { class: 'pips plain', 'aria-label': `${label} stages` },
          node.stages.map((st, i) => {
            const done = i < claimedStages(state, node);
            return h('li', null, h('span', { class: `pip ${done ? 'done' : ''}`, 'aria-label': `${st.name}${done ? ', claimed' : ''}` }, h('span', { class: 'dot', 'aria-hidden': 'true' }), st.name));
          }))
      : null,
    h('p', { class: 'small', style: 'margin:.4rem 0 0' }, h('strong', null, 'Trial: '), isTrialPassed(state, node) ? 'passed' : trialName),
    status === 'locked' ? h('p', { class: 'small muted', style: 'margin:.25rem 0 0' }, unlockRequirement(roadmap, node.id)) : null,
    h('a', { href: `#/ascend/${node.id}`, class: 'small', 'aria-label': `Open ${label}` }, status === 'locked' ? 'See what it needs' : 'Open'),
  );
}

function stepsSection(ctx, stage) {
  const { roadmap, state } = ctx;
  const errors = ascensionErrors(roadmap);
  const valid = errors.length === 0;
  const items = [];
  for (const step of roadmap.steps) {
    const st = valid ? stepState(roadmap, state, step) : step.usesRoadmap ? 'active' : 'locked';
    const tag = st === 'complete' ? h('span', { class: 'tag good', style: 'margin-left:.5rem' }, 'Complete') : st === 'locked' ? h('span', { class: 'tag seal', style: 'margin-left:.5rem' }, 'Locked') : null;
    const subtitle = step.subtitle && !/^to be defined$/i.test(step.subtitle) ? `: ${step.subtitle}` : '';
    const realms = [
      ...(step.usesRoadmap ? step.realms.map((id) => realmCard(ctx, realmById(roadmap, id), stage)) : []),
      ...(valid ? realmsOfStep(roadmap, step.id).map((n) => nodeCard(ctx, n)) : []),
    ];
    items.push(h(
      'div',
      { class: 'stack' },
      h('h3', null, `${step.name}${subtitle}`, tag),
      step.description ? h('p', { class: 'small muted', style: 'margin:0' }, step.description) : null,
      realms.length ? h('ol', { class: 'realm-list plain' }, realms) : null,
    ));
    const crossing = valid ? ascensionNodes(roadmap).find((n) => n.kind === 'transition' && n.from === step.id) : null;
    if (crossing) items.push(h('ol', { class: 'realm-list plain crossing-list' }, nodeCard(ctx, crossing)));
  }
  return h(
    'section',
    { 'aria-labelledby': 'path-h', class: 'stack section-gap' },
    h('h2', { id: 'path-h' }, 'The cultivation path'),
    valid
      ? null
      : h('div', { class: 'warning danger', role: 'note' },
          h('strong', null, 'The path beyond the roadmap can’t be shown'),
          h('span', null, 'The "ascension" section of data/roadmap.json has problems: ', errors.join(' '), ' Your progress is safe; fix the file and reload.')),
    items,
  );
}

function badgesSection(ctx) {
  const { roadmap, state } = ctx;
  return h(
    'section',
    { class: 'card section-gap', 'aria-labelledby': 'badges-h' },
    h('h2', { id: 'badges-h' }, 'Treasures (shipped projects)'),
    h(
      'ul',
      { class: 'badges plain' },
      roadmap.projects.map((p) => {
        const earned = isShipped(state, p.id);
        return h(
          'li',
          { class: `badge ${earned ? 'earned' : ''}` },
          badgeSvg(p.label === 'Capstone' ? 'CAP' : p.label, earned),
          h('span', null, p.name),
          h('span', { class: 'muted' }, earned ? `Shipped ${formatDate(state.ships[p.id].at)}` : `Week ${p.shipWeek}`),
        );
      }),
    ),
  );
}

function preceptsSection(ctx) {
  const { roadmap } = ctx;
  return h(
    'details',
    { class: 'card section-gap' },
    h('summary', null, h('span', { class: 'serif' }, 'Sect precepts and the Feynman method')),
    h('ol', null, roadmap.rules.map((r) => h('li', null, h('strong', null, r.title), ' ', inline(r.text)))),
    h('h3', null, 'Feynman method'),
    h('ol', null, roadmap.feynman.map((f) => h('li', null, inline(f)))),
  );
}

export function pathView(ctx) {
  const { roadmap, state, today, start } = ctx;
  const bar = realityBar({ startDate: start, today, claims: state.claims, totalWeeks: roadmap.weeks.length, weekLength: roadmap.calendar.weekLength });
  const stage = currentStage(roadmap, state);
  const cracked = isCracked(state.logs, today, start, roadmap.warnings.crackZeroDays);
  return h(
    'div',
    { class: 'stack' },
    stageCard(ctx, stage, bar, cracked),
    warningsList(collectWarnings(roadmap, state, today, start)),
    realityCard(ctx, bar),
    metersRow(ctx),
    h('div', { class: 'grid grid-2' }, streakCard(ctx), bodyCard(ctx)),
    demonsCard(ctx),
    planHistoryCard(ctx),
    stepsSection(ctx, stage),
    badgesSection(ctx),
    preceptsSection(ctx),
  );
}
