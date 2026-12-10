// Cards shared by Path, Profile and Body.
import { h } from './dom.js';
import { weeklyProgress, bodyLevel, totalPoints } from '../engine/body.js';
import { planHistoryNewestFirst } from '../engine/plan.js';
import { formatDate } from '../engine/dates.js';

export function bodyCard(ctx, { headingLevel = 'h2', link = true } = {}) {
  const cfg = ctx.roadmap.bodyTempering;
  const body = ctx.state.body;
  const lvl = bodyLevel(cfg, totalPoints(cfg, body.sessions));
  const wk = weeklyProgress(cfg, body, ctx.today, ctx.roadmap.calendar.weekStartsOn);
  const unit = wk.target.kind === 'sessions' ? 'sessions' : 'minutes';
  const hid = `body-card-h-${headingLevel}`;
  return h(
    'section',
    { class: 'card', 'aria-labelledby': hid },
    h(headingLevel, { id: hid, class: 'eyebrow' }, 'Body tempering'),
    h('p', { class: 'stat-value', style: 'margin:0;font-size:1.4rem' }, `Level ${lvl.level} · ${lvl.name}`),
    h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { class: 'bar-fill good', style: `width:${lvl.progress * 100}%` })),
    h('p', { class: 'stat-label' }, lvl.next ? `${Math.round(lvl.points)} of ${lvl.next.points} points to ${lvl.next.name}` : `${Math.round(lvl.points)} points · highest level`),
    h('p', { style: 'margin:.6rem 0 0' }, h('strong', null, `This week: ${wk.value} of ${wk.target.value} ${unit}`), wk.met ? h('span', { class: 'tag good', style: 'margin-left:.4rem' }, 'Target met') : null),
    h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { class: 'bar-fill', style: `width:${wk.pct}%` })),
    h('p', { class: 'stat-label' }, `${wk.sessions} session${wk.sessions === 1 ? '' : 's'}, ${wk.minutes} min (${formatDate(wk.range.start)} – ${formatDate(wk.range.end)}). Separate from study XP.`),
    link ? h('a', { href: '#/body' }, 'Log training') : null,
  );
}

export function planHistoryCard(ctx) {
  const items = planHistoryNewestFirst(ctx.state);
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'plan-h' },
    h('h2', { id: 'plan-h' }, `Plan history (${items.length} change${items.length === 1 ? '' : 's'})`),
    h('p', { class: 'small muted' }, `Plan start: ${formatDate(ctx.start, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}. Every change is kept here, with its reason.`),
    items.length
      ? h('ol', { class: 'plain' }, items.map((x) =>
          h('li', { class: 'history-item' },
            h('p', { style: 'margin:0' },
              h('strong', null, `${formatDate(x.from, { day: 'numeric', month: 'short', year: 'numeric' })} → ${formatDate(x.to, { day: 'numeric', month: 'short', year: 'numeric' })}`),
              h('span', { class: 'muted small' }, ` · ${String(x.at).slice(0, 10)} · by ${x.source}`),
            ),
            h('p', { class: 'small', style: 'margin:0' }, x.reason),
          )))
      : h('p', { class: 'muted', style: 'margin:0' }, 'No changes. The plan has held.'),
    h('a', { href: '#/settings' }, 'Change the plan start date'),
  );
}
