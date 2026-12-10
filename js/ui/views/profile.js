import { h, field } from '../dom.js';
import { showError } from '../components.js';
import { avatarSvg } from '../avatar.js';
import { bodyCard } from '../cards.js';
import { trendChart } from './review.js';
import { badgeSvg } from '../fx.js';
import { currentStage, breakthroughs } from '../../engine/gating.js';
import { cultivationPosition, ascensionErrors } from '../../engine/ascension.js';
import { currentStreak, longestStreak } from '../../engine/streak.js';
import { totalMinutes } from '../../engine/meters.js';
import { isShipped } from '../../engine/xp.js';
import { diffDays } from '../../engine/dates.js';

function choices(ctx, name, legend, list, current, renderLabel) {
  return h('fieldset', null,
    h('legend', null, legend),
    h('div', { class: 'choice-grid' }, list.map((o) => {
      const id = `pf-${name}-${o.id}`;
      return h('label', { for: id },
        h('input', {
          type: 'radio',
          name: `pf-${name}`,
          id,
          value: o.id,
          checked: current === o.id,
          onchange: () => ctx.update((st) => (st.profile[name] = o.id), { message: `${legend}: ${o.label}.` }),
        }),
        renderLabel ? renderLabel(o) : null,
        o.label,
      );
    })),
  );
}

export function profileView(ctx) {
  const { roadmap, state, today, start } = ctx;
  const p = state.profile;
  const stage = currentStage(roadmap, state);
  const step = roadmap.steps.find((x) => x.usesRoadmap);
  const pos = ascensionErrors(roadmap).length ? null : cultivationPosition(roadmap, state);
  const beyond = pos && !pos.onRoadmap;
  const level = breakthroughs(roadmap, state);
  const look = roadmap.avatar.auras[Math.min(level, roadmap.avatar.auras.length - 1)];
  const days = today >= start ? diffDays(start, today) + 1 : 0;
  const shipped = roadmap.projects.filter((x) => isShipped(state, x.id));
  const nameInput = h('input', { type: 'text', id: 'pf-name', value: p.daoName, maxlength: 60, autocomplete: 'off', placeholder: 'For example: Quiet River' });
  const swatch = (o) => h('span', { class: 'swatch-lg', style: `background:${o.color}`, 'aria-hidden': 'true' });

  return h(
    'div',
    { class: 'stack' },
    h('section', { class: 'card', 'aria-labelledby': 'pf-h' },
      h('div', { class: 'profile-head' },
        avatarSvg(roadmap, p, level, { size: 200 }),
        h('div', null,
          h('p', { class: 'eyebrow' }, beyond ? pos.stepName : `${step.name} · ${stage.realm.phaseTitle}`),
          h('h1', { id: 'pf-h' }, p.daoName || 'Nameless cultivator'),
          h('p', { style: 'margin:0' }, beyond ? pos.title : `${stage.realm.name} · ${stage.subStage}`),
          h('p', { class: 'small muted' }, `Aura: ${look.label}. It changes at each breakthrough (${level} of ${roadmap.realms.length}).`),
        ),
      ),
      h('dl', { class: 'stats', style: 'margin-top:1rem' },
        [
          ['Step', beyond ? pos.stepName : step.name],
          ['Realm and stage', beyond ? pos.title.replace(' · ', ', ') : `${stage.realm.name}, ${stage.subStage}`],
          ['Days on the path', `${days}`],
          ['Current streak', `${currentStreak(state.logs, today)} days`],
          ['Best streak', `${longestStreak(state.logs)} days`],
          ['Study hours', (totalMinutes(state.logs) / 60).toFixed(1)],
          ['Projects shipped', `${shipped.length} of ${roadmap.projects.length}`],
          ['Breakthroughs', `${level} of ${roadmap.realms.length}`],
        ].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))),
      ),
    ),
    h('section', { class: 'card', 'aria-labelledby': 'pf-badges-h' },
      h('h2', { id: 'pf-badges-h' }, 'Badges'),
      shipped.length
        ? h('ul', { class: 'badges plain' }, shipped.map((x) =>
            h('li', { class: 'badge earned' }, badgeSvg(x.label === 'Capstone' ? 'CAP' : x.label, true), h('span', null, x.name))))
        : h('p', { class: 'muted', style: 'margin:0' }, 'No badges yet. Ship P0 to earn the first.'),
    ),
    h('section', { class: 'card', 'aria-labelledby': 'pf-trend-h' }, h('h2', { id: 'pf-trend-h' }, 'Grade trend'), trendChart(ctx)),
    bodyCard(ctx, { headingLevel: 'h2' }),
    h('section', { class: 'card', 'aria-labelledby': 'pf-edit-h' },
      h('h2', { id: 'pf-edit-h' }, 'Customise'),
      h('form', {
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          const v = nameInput.value.trim();
          if (v.length > 60) return showError(nameInput, 'Keep it under 60 characters.');
          ctx.update((st) => (st.profile.daoName = v), { message: v ? `Dao name set: ${v}.` : 'Dao name cleared.', focus: 'pf-name' });
        },
      },
        field('Dao name', nameInput, 'Your own invented name.'),
        h('button', { type: 'submit' }, 'Save name'),
      ),
      h('div', { class: 'section-gap' },
        choices(ctx, 'robe', 'Robe colour', roadmap.avatar.robes, p.robe, swatch),
        choices(ctx, 'hairStyle', 'Hair', roadmap.avatar.hairStyles, p.hairStyle),
        choices(ctx, 'hairColor', 'Hair colour', roadmap.avatar.hairColors, p.hairColor, swatch),
        choices(ctx, 'skin', 'Skin tone', roadmap.avatar.skinTones, p.skin, swatch),
        choices(ctx, 'artifact', 'Held artifact', roadmap.avatar.artifacts, p.artifact),
      ),
    ),
  );
}
