import { h, inline } from '../dom.js';
import { taskItem, claimBlock, tribulationBlock, weekPicker } from '../components.js';
import { currentStage, isWeekUnlocked, realmById } from '../../engine/gating.js';
import { weekRange, calendarPosition } from '../../engine/calendar.js';
import { formatDate } from '../../engine/dates.js';
import { isClaimed } from '../../engine/reality.js';

const GROUPS = [
  { type: 'learn', title: 'Learn' },
  { type: 'build', title: 'Build' },
  { type: 'dsa', title: 'DSA' },
  { type: 'cert', title: 'Certification' },
];

export function weekView(ctx, arg) {
  const { roadmap, state, start, today } = ctx;
  const total = roadmap.weeks.length;
  const requested = Number.parseInt(arg, 10);
  const n = requested >= 1 && requested <= total ? requested : currentStage(roadmap, state).week;
  const week = roadmap.weeks.find((w) => w.n === n);
  const realm = realmById(roadmap, week.realmId);
  const sub = roadmap.subStages[week.stageIndex];
  const locked = !isWeekUnlocked(roadmap, state, n);
  const range = weekRange(start, n, roadmap.calendar.weekLength);
  const cal = calendarPosition(start, today, total, roadmap.calendar.weekLength);
  const isPeak = realm.weeks[realm.weeks.length - 1] === n;
  const prevRealm = roadmap.realms[realm.index - 1];
  const doneCount = week.tasks.filter((t) => state.tasks[t.id]?.done).length;
  const opts = { year: undefined, weekday: 'short', day: 'numeric', month: 'short' };

  return h(
    'div',
    { class: 'stack' },
    weekPicker(ctx, n, 'week', (w) => `Week ${w.n} · ${realmById(roadmap, w.realmId).name} ${roadmap.subStages[w.stageIndex]}`),
    h(
      'section',
      { class: 'card' },
      h('p', { class: 'eyebrow' }, `${realm.name} · ${sub}`),
      h('h1', null, `Week ${n}: ${week.title}`),
      h('p', { class: 'muted small' }, `${formatDate(range.start, opts)} – ${formatDate(range.end, opts)}`,
        cal.status === 'during' && cal.week === n ? h('span', { class: 'tag', style: 'margin-left:.5rem' }, 'Calendar week') : null,
        isClaimed(state.claims, n) ? h('span', { class: 'tag good', style: 'margin-left:.5rem' }, 'Claimed') : null,
      ),
      h('p', { class: 'small' }, `${doneCount} of ${week.tasks.length} tasks done.`),
      locked
        ? h('p', { class: 'sealed-note' }, `Sealed. Pass the ${prevRealm?.name ?? 'previous'} tribulation to open this realm. You can read ahead, but not tick.`)
        : null,
      week.note ? h('p', { class: 'warning' }, h('strong', null, 'Note'), inline(week.note)) : null,
    ),
    GROUPS.map((g) => {
      const tasks = week.tasks.filter((t) => t.type === g.type);
      if (!tasks.length) return null;
      const hid = `grp-${g.type}`;
      return h(
        'section',
        { class: 'card', 'aria-labelledby': hid },
        h('h2', { id: hid }, g.title),
        h('ul', { class: 'plain' }, tasks.map((t) => taskItem(ctx, t, { locked }))),
        g.type === 'dsa' ? h('p', { class: 'hint' }, h('a', { href: '#/records' }, 'Log a solved problem'), ': alone = 10 XP, with hints = 5 XP.') : null,
      );
    }),
    isPeak && !locked ? tribulationBlock(ctx, realm, { headingLevel: 'h2' }) : null,
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'done-h', style: 'border-color:color-mix(in srgb, var(--seal) 50%, var(--line))' },
      h('h2', { id: 'done-h' }, 'Done when'),
      h('p', null, inline(week.doneWhen)),
      claimBlock(ctx, week),
    ),
  );
}
