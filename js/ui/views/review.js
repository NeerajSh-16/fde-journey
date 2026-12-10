import { h, s, field, hours } from '../dom.js';
import { weekPicker } from '../components.js';
import { weekStats, suggestGrade, gradeTrend } from '../../engine/review.js';
import { calendarPosition } from '../../engine/calendar.js';
import { formatDate } from '../../engine/dates.js';
import { newId } from '../../engine/state.js';

function hoursTable(ctx, stats) {
  const { roadmap } = ctx;
  const target = roadmap.targets.weeklyHours;
  const row = (label, value, goal, strong) =>
    h('tr', null,
      h('th', { scope: 'row', style: strong ? 'font-weight:600' : 'font-weight:400' }, label),
      h('td', { style: 'width:45%' },
        h('div', { class: 'bar', 'aria-hidden': 'true' },
          h('div', { class: 'bar-fill', style: `width:${Math.min(100, (value / goal) * 100)}%` }),
        ),
      ),
      h('td', { class: 'num' }, `${hours(Math.round(value * 10) / 10)} / ${hours(goal)} h`),
    );
  return h(
    'table',
    { class: 'hours-table' },
    h('caption', { class: 'visually-hidden' }, 'Hours by category against the weekly plan'),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Category'), h('th', { scope: 'col' }, h('span', { class: 'visually-hidden' }, 'Progress')), h('th', { scope: 'col', class: 'num', style: 'text-align:right' }, 'Hours'))),
    h('tbody', null,
      roadmap.categories.map((c) => row(c.label, stats.hoursByCategory[c.id] ?? 0, c.weeklyHours)),
      row('Total', stats.totalHours, target, true),
    ),
  );
}

export function trendChart(ctx) {
  const { roadmap, state } = ctx;
  const grades = roadmap.grades;
  const points = gradeTrend(state.reviews, grades);
  const total = roadmap.weeks.length;
  if (!points.length) return h('p', { class: 'muted' }, 'No graded reviews yet. Your trend appears after the first one.');

  const W = 340;
  const H = 150;
  const pad = { l: 24, r: 10, t: 12, b: 24 };
  const x = (week) => pad.l + ((week - 1) / Math.max(1, total - 1)) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - v / (grades.length - 1)) * (H - pad.t - pad.b);

  const tooltip = h('div', { class: 'tooltip', hidden: true });
  const show = (p) => () => {
    tooltip.textContent = `Week ${p.week}: ${p.grade}`;
    tooltip.style.left = `${(x(p.week) / W) * 100}%`;
    tooltip.style.top = `${(y(p.value) / H) * 100}%`;
    tooltip.hidden = false;
  };
  const hide = () => (tooltip.hidden = true);

  const svg = s(
    'svg',
    { class: 'trend', viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Grade trend by week' },
    grades.map((g, i) => {
      const v = grades.length - 1 - i;
      return s('g', null,
        s('line', { class: 'grid-line', x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }),
        s('text', { class: 'axis-label', x: 4, y: y(v) + 4 }, g),
      );
    }),
    [1, Math.ceil(total / 2), total].map((wk) => s('text', { class: 'axis-label', x: x(wk), y: H - 6, 'text-anchor': 'middle' }, `W${wk}`)),
    s('polyline', { class: 'series', points: points.map((p) => `${x(p.week)},${y(p.value)}`).join(' ') }),
    points.map((p) =>
      s('g', null,
        s('circle', {
          class: 'hit',
          cx: x(p.week),
          cy: y(p.value),
          r: 12,
          tabindex: 0,
          role: 'img',
          'aria-label': `Week ${p.week}: grade ${p.grade}`,
          onmouseenter: show(p),
          onfocus: show(p),
          onmouseleave: hide,
          onblur: hide,
        }),
        s('circle', { class: 'point', cx: x(p.week), cy: y(p.value), r: 4.5 }),
      ),
    ),
  );

  return h(
    'div',
    null,
    h('div', { class: 'trend-wrap' }, svg, tooltip),
    h(
      'details',
      null,
      h('summary', null, 'Show as a table'),
      h('table', { class: 'table' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Week'), h('th', { scope: 'col' }, 'Grade'))),
        h('tbody', null, points.map((p) => h('tr', null, h('td', null, `Week ${p.week}`), h('td', null, p.grade)))),
      ),
    ),
  );
}

export function reviewView(ctx, arg) {
  const { roadmap, state, today, start } = ctx;
  const total = roadmap.weeks.length;
  const cal = calendarPosition(start, today, total, roadmap.calendar.weekLength);
  const requested = Number.parseInt(arg, 10);
  const n = requested >= 1 && requested <= total ? requested : Math.max(1, cal.week);
  const week = roadmap.weeks.find((w) => w.n === n);
  const stats = weekStats(roadmap, state, start, n);
  const suggested = suggestGrade(stats, { weeklyHours: roadmap.targets.weeklyHours, weekLength: roadmap.calendar.weekLength, grades: roadmap.grades });
  const review = state.reviews[n] ?? {};
  const isReviewDay = today === stats.range.end;
  const feynmanCount = state.daoNotes.filter((i) => i.createdAt >= stats.range.start && i.createdAt <= stats.range.end).length;

  const shipped = h('textarea', { id: 'rv-shipped', rows: 2 }, review.shippedNotes ?? '');
  const confused = h('textarea', { id: 'rv-confused', rows: 3, placeholder: 'One per line. Each becomes an inner demon.' }, review.confused ?? '');
  const next = h('input', { type: 'text', id: 'rv-next', value: review.nextBigThing ?? '', maxlength: 200 });
  const grade = h('select', { id: 'rv-grade' },
    h('option', { value: '' }, 'Choose…'),
    roadmap.grades.map((g) => h('option', { value: g, selected: review.grade === g }, g)),
  );

  return h(
    'div',
    { class: 'stack' },
    weekPicker(ctx, n, 'review', (w) => `Week ${w.n} review${state.reviews[w.n]?.grade ? ` · ${state.reviews[w.n].grade}` : ''}`),
    h(
      'section',
      { class: 'card' },
      h('p', { class: 'eyebrow' }, `${formatDate(stats.range.start, { weekday: 'short', day: 'numeric', month: 'short' })} – ${formatDate(stats.range.end, { weekday: 'short', day: 'numeric', month: 'short' })}`),
      h('h1', null, `Week ${n} review`, isReviewDay ? h('span', { class: 'tag xp', style: 'margin-left:.5rem' }, 'Review day') : null),
      h('p', { class: 'muted small' }, `${week.title}. The review falls on day ${roadmap.calendar.reviewDayOfWeek} of each week. It is not optional.`),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'rv-hours-h' },
      h('h2', { id: 'rv-hours-h' }, `Hours: ${hours(Math.round(stats.totalHours * 10) / 10)} / ${roadmap.targets.weeklyHours}`),
      hoursTable(ctx, stats),
      h('ul', { class: 'small', style: 'margin-top:.75rem' },
        h('li', null, `Days with a commit: ${stats.commitDays} / ${roadmap.calendar.weekLength}`),
        h('li', null, `DSA solved alone: ${stats.dsaAlone} · with hints: ${stats.dsaHints}`),
        h('li', null, `My insight notes written: ${feynmanCount}`),
        h('li', null, 'Shipped: ', stats.shipped.length ? stats.shipped.join('; ') : 'nothing yet'),
      ),
    ),
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'rv-form-h' },
      h('h2', { id: 'rv-form-h' }, 'Reflect'),
      h(
        'form',
        {
          onsubmit: (e) => {
            e.preventDefault();
            const lines = confused.value.split('\n').map((l) => l.trim()).filter(Boolean);
            ctx.update(
              (st) => {
                st.reviews[n] = {
                  grade: grade.value || null,
                  shippedNotes: shipped.value.trim(),
                  confused: lines.join('\n'),
                  nextBigThing: next.value.trim(),
                  at: today,
                };
                for (const text of lines) {
                  const exists = st.demons.some((d) => d.week === n && d.text.toLowerCase() === text.toLowerCase());
                  if (!exists) st.demons.push({ id: newId(), text, week: n, createdAt: today });
                }
              },
              { message: `Week ${n} review saved.${lines.length ? ` ${lines.length} confusion${lines.length === 1 ? '' : 's'} tracked as inner demons.` : ''}`, focus: 'rv-save' },
            );
          },
        },
        field('What shipped (your words)', shipped),
        field('Still confused about', confused, 'Each line stays visible as an inner demon until you explain it and clear it.'),
        field('Next week’s one big thing', next),
        field('Honest grade (A–F)', grade, `Suggested: ${suggested.grade}, from hours, commit days and whether the week was claimed.`),
        h('button', { type: 'submit', class: 'primary', id: 'rv-save' }, 'Save review'),
      ),
    ),
    h('section', { class: 'card', 'aria-labelledby': 'rv-trend-h' }, h('h2', { id: 'rv-trend-h' }, 'Grade trend'), trendChart(ctx)),
  );
}
