import { h, inline, extLink, field, pct, announce } from './dom.js';
import { sealSvg, playSeal, playLightning } from './fx.js';
import { isHttpUrl, hasText } from '../engine/validate.js';
import { isClaimed } from '../engine/reality.js';
import { isShipped } from '../engine/xp.js';
import { claimBlocker, isTribulationPassed, isTribulationAvailable, isRealmUnlocked } from '../engine/gating.js';
import { formatDate } from '../engine/dates.js';
import { cultivation, comprehension } from '../engine/meters.js';

const TYPE_LABEL = { learn: 'Learn', build: 'Build', dsa: 'DSA', cert: 'Cert' };

/** Shows an inline error under a control, marks it invalid, focuses it and announces it. */
export function showError(input, message) {
  const errId = `${input.id}-err`;
  let p = document.getElementById(errId);
  if (!p) {
    p = h('p', { class: 'error', id: errId });
    input.insertAdjacentElement('afterend', p);
    const by = new Set((input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean));
    by.add(errId);
    input.setAttribute('aria-describedby', [...by].join(' '));
  }
  p.textContent = message;
  input.setAttribute('aria-invalid', 'true');
  input.focus();
  announce(message);
}

export function confirmAction(message) {
  try {
    return window.confirm(message);
  } catch {
    return false;
  }
}

export function taskItem(ctx, task, { locked = false } = {}) {
  const { state, roadmap } = ctx;
  const done = !!state.tasks[task.id]?.done;
  const id = `task-${task.id}`;
  const xp = roadmap.xp[task.type] ?? 0;
  const project = task.ships ? roadmap.projects.find((p) => p.id === task.ships) : null;
  return h(
    'li',
    { class: 'task' },
    h('input', {
      type: 'checkbox',
      id,
      checked: done,
      disabled: locked,
      onchange: (e) => {
        const on = e.target.checked;
        ctx.update(
          (s) => {
            if (on) s.tasks[task.id] = { done: true, at: ctx.today };
            else delete s.tasks[task.id];
          },
          { message: on ? `Done${xp ? `, +${xp} XP` : ''}.` : 'Unchecked.' },
        );
      },
    }),
    h(
      'div',
      { style: 'flex:1;min-width:0' },
      h(
        'label',
        { for: id },
        h('span', { class: 'tag' }, TYPE_LABEL[task.type] ?? task.type),
        ' ',
        h('span', { class: done ? 'done-text' : null }, inline(task.text)),
        ' ',
        xp ? h('span', { class: 'tag xp' }, `+${xp} XP`) : null,
        task.type === 'dsa' ? h('span', { class: 'tag' }, 'XP from the problem log') : null,
      ),
      task.noteRefs?.length
        ? h('p', { class: 'hint' }, 'Sect scrolls: ', task.noteRefs.flatMap((r, i) => [i ? ', ' : '', h('a', { href: `#/dao/scroll/${r}` }, `Note ${r}`)]))
        : null,
      project ? shipBlock(ctx, project, { locked }) : null,
    ),
  );
}

export function shipBlock(ctx, project, { locked = false } = {}) {
  const { state, roadmap } = ctx;
  const ship = state.ships[project.id];
  if (isShipped(state, project.id)) {
    return h(
      'div',
      { class: 'claimed-seal', style: 'margin-top:.5rem' },
      sealSvg('SHIPPED', { size: 56 }),
      h(
        'div',
        null,
        h('p', { style: 'margin:0', id: `ship-${project.id}-status`, tabindex: '-1' }, h('strong', null, `${project.name} shipped`), ` on ${formatDate(ship.at)}. `, extLink(ship.url, 'Proof')),
        h('button', {
          type: 'button',
          class: 'ghost small-btn',
          onclick: () => {
            if (confirmAction(`Un-ship ${project.name}? You lose ${roadmap.xp.projectShipped} XP and the badge.`)) {
              ctx.update((s) => delete s.ships[project.id], { message: `${project.name} un-shipped.` });
            }
          },
        }, 'Undo ship'),
      ),
    );
  }
  const inputId = `ship-${project.id}-url`;
  const input = h('input', { type: 'url', id: inputId, name: 'url', placeholder: 'https://github.com/you/repo', disabled: locked, autocomplete: 'off' });
  return h(
    'form',
    {
      style: 'margin-top:.5rem',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const url = input.value.trim();
        if (!isHttpUrl(url)) return showError(input, 'Paste the full repo or commit URL, starting with https://');
        ctx.update(
          (s) => {
            s.ships[project.id] = { url, at: ctx.today };
            const t = roadmap.weeks.flatMap((w) => w.tasks).find((x) => x.ships === project.id);
            if (t) s.tasks[t.id] = { done: true, at: ctx.today };
          },
          { message: `${project.name} shipped. +${roadmap.xp.projectShipped} XP and a badge.`, after: () => playSeal('SHIPPED'), focus: `ship-${project.id}-status` },
        );
      },
    },
    field(`Ship ${project.label}: proof link (repo or release)`, input),
    h('button', { type: 'submit', class: 'seal-btn', disabled: locked }, `Ship ${project.label} · +${roadmap.xp.projectShipped} XP + badge`),
  );
}

export function claimBlock(ctx, week) {
  const { state, roadmap } = ctx;
  const claim = state.claims[week.n];
  if (isClaimed(state.claims, week.n)) {
    return h(
      'div',
      { class: 'claimed-seal' },
      sealSvg('CLAIMED', { size: 64 }),
      h(
        'div',
        null,
        h('p', { style: 'margin:0 0 .25rem', id: `claim-${week.n}-status`, tabindex: '-1' }, h('strong', null, 'Claimed'), ` on ${formatDate(claim.at)}. `, extLink(claim.url, 'Proof')),
        h('button', {
          type: 'button',
          class: 'ghost small-btn',
          onclick: () => {
            if (confirmAction(`Revoke the Week ${week.n} claim? You lose ${roadmap.xp.doneWhen} XP and your completed count stops before this week.`)) {
              ctx.update((s) => delete s.claims[week.n], { message: `Week ${week.n} claim revoked.` });
            }
          },
        }, 'Revoke claim'),
      ),
    );
  }
  const blocker = claimBlocker(roadmap, state, week.n);
  const inputId = `claim-${week.n}-url`;
  const input = h('input', { type: 'url', id: inputId, name: 'url', placeholder: 'https://github.com/you/fde-journey/commit/…', disabled: !!blocker, autocomplete: 'off' });
  return h(
    'form',
    {
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const url = input.value.trim();
        if (!isHttpUrl(url)) return showError(input, 'A claim needs proof: paste a commit or repo URL starting with https://');
        ctx.update(
          (s) => {
            s.claims[week.n] = { url, at: ctx.today };
          },
          { message: `Week ${week.n} claimed. +${roadmap.xp.doneWhen} XP.`, after: () => playSeal('CLAIMED'), focus: `claim-${week.n}-status` },
        );
      },
    },
    field('Proof link (commit or repo URL)', input, blocker ?? 'The seal needs a receipt.'),
    h('button', { type: 'submit', class: 'seal-btn', disabled: !!blocker }, `Claim “Done when” · +${roadmap.xp.doneWhen} XP`),
  );
}

export function tribulationBlock(ctx, realm, { headingLevel = 'h3' } = {}) {
  const { state, roadmap } = ctx;
  const trib = state.tribulations[realm.tribulation.id];
  const passed = isTribulationPassed(state, realm);
  const available = isTribulationAvailable(roadmap, state, realm);
  const idx = roadmap.realms.indexOf(realm);
  const next = roadmap.realms[idx + 1];
  const children = [
    h(headingLevel, null, `Tribulation: ${realm.name}`),
    h('p', null, inline(realm.tribulation.text)),
  ];
  if (passed) {
    children.push(
      h('p', { id: `${realm.tribulation.id}-status`, tabindex: '-1' }, h('span', { class: 'tag good' }, 'Passed'), ` on ${formatDate(trib.at)}`),
      h('blockquote', { class: 'muted', style: 'margin:0 0 .5rem;border-left:3px solid var(--line);padding-left:.75rem' }, trib.how),
      h('button', {
        type: 'button',
        class: 'ghost small-btn',
        onclick: () => {
          if (confirmAction(`Undo passing this tribulation? ${next ? `${next.name} seals again.` : ''}`)) {
            ctx.update((s) => delete s.tribulations[realm.tribulation.id], { message: 'Tribulation reset.' });
          }
        },
      }, 'Undo'),
    );
  } else if (!isRealmUnlocked(roadmap, state, realm.id)) {
    children.push(h('p', { class: 'muted' }, 'Sealed with its realm.'));
  } else if (!available) {
    const first = realm.weeks[0];
    const beforePeak = realm.weeks[realm.weeks.length - 2];
    children.push(h('p', { class: 'muted' }, `Opens at the Peak: claim Weeks ${first}–${beforePeak} first.`));
  } else {
    const taId = `${realm.tribulation.id}-how`;
    const ta = h('textarea', { id: taId, name: 'how', rows: 3, placeholder: 'What you did, how long it took, what you got wrong.' });
    children.push(
      h(
        'form',
        {
          novalidate: true,
          onsubmit: (e) => {
            e.preventDefault();
            const how = ta.value.trim();
            if (!hasText(how, 15)) return showError(ta, 'Write how you passed it, at least one honest sentence.');
            ctx.update(
              (s) => {
                s.tribulations[realm.tribulation.id] = { how, at: ctx.today };
              },
              {
                message: `Tribulation passed. +${roadmap.xp.tribulation} XP. ${next ? `${next.name} is open.` : 'The First Step is complete.'}`,
                focus: `${realm.tribulation.id}-status`,
                after: () => playLightning(next ? `Breakthrough: ${next.name}` : 'Breakthrough: the First Step is complete'),
              },
            );
          },
        },
        field('How you passed it (without notes)', ta),
        h('button', { type: 'submit', class: 'primary' }, `Face the tribulation · +${roadmap.xp.tribulation} XP`),
      ),
    );
  }
  return h('div', { class: 'card', style: `border-color:${passed ? 'var(--good)' : 'var(--line)'}` }, children);
}

export function warningsList(warnings) {
  if (!warnings.length) return null;
  return h(
    'section',
    { 'aria-labelledby': 'warnings-h', class: 'stack' },
    h('h2', { id: 'warnings-h', class: 'visually-hidden' }, 'Warnings'),
    warnings.map((w) =>
      h('div', { class: `warning ${w.gentle ? 'gentle' : w.id === 'cracks' || w.id === 'behind' ? 'danger' : ''}` }, h('strong', null, w.title), h('span', null, w.detail)),
    ),
  );
}

export function meterCard({ title, value, fill, cls = '', detail, link }) {
  return h(
    'div',
    { class: 'card' },
    h('p', { class: 'eyebrow' }, title),
    h('p', { class: 'stat-value', style: 'margin:0' }, pct(value)),
    h('div', { class: 'bar', 'aria-hidden': 'true' }, h('div', { class: `bar-fill ${cls}`, style: `width:${Math.min(100, Math.max(0, fill))}%` })),
    h('p', { class: 'stat-label' }, detail),
    link,
  );
}

export function metersRow(ctx) {
  const c = cultivation(ctx.roadmap, ctx.state);
  const d = comprehension(ctx.roadmap, ctx.state);
  return h(
    'div',
    { class: 'grid grid-2' },
    meterCard({
      title: 'Cultivation base',
      value: c.pct,
      fill: c.pct,
      detail: `${c.xp} of ${c.maxXp} XP · ${c.hours.toFixed(1)} of ${ctx.roadmap.targets.totalHours} h logged`,
    }),
    meterCard({
      title: 'Dao comprehension',
      value: d.pct,
      fill: d.pct,
      cls: 'good',
      detail: `${d.done} of ${d.total} Sect scrolls explained in your own My insight notes`,
      link: h('a', { href: '#/dao' }, 'Open the Dao map'),
    }),
  );
}

/** Prev / select / next for week-based views. */
export function weekPicker(ctx, n, baseHash, labelFor) {
  const total = ctx.roadmap.weeks.length;
  const selId = `${baseHash.replace(/\W/g, '')}-pick`;
  return h(
    'div',
    { class: 'week-nav' },
    n > 1 ? h('a', { class: 'button', href: `#/${baseHash}/${n - 1}`, 'aria-label': `Previous: Week ${n - 1}` }, '‹') : h('span'),
    h(
      'div',
      null,
      h('label', { for: selId, class: 'visually-hidden' }, 'Choose a week'),
      h(
        'select',
        { id: selId, onchange: (e) => ctx.go(`#/${baseHash}/${e.target.value}`) },
        ctx.roadmap.weeks.map((w) => h('option', { value: w.n, selected: w.n === n }, labelFor(w))),
      ),
    ),
    n < total ? h('a', { class: 'button', href: `#/${baseHash}/${n + 1}`, 'aria-label': `Next: Week ${n + 1}` }, '›') : h('span'),
  );
}
