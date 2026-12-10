// One realm or crossing beyond the 16-week roadmap. Content comes from the
// "ascension" section of data/roadmap.json; progress lives in state.ascension.
import { h, field, extLink } from '../dom.js';
import { showError, confirmAction } from '../components.js';
import { sealedSvg, playSeal, playLightning } from '../fx.js';
import { formatDate } from '../../engine/dates.js';
import { hasText, isHttpUrl } from '../../engine/validate.js';
import {
  nodeById,
  nodeLabel,
  nodeStatus,
  isFilled,
  missingFields,
  stageClaim,
  stageBlocker,
  trialBlocker,
  isTrialPassed,
  unlockRequirement,
  ascensionNodes,
} from '../../engine/ascension.js';

const STATUS_TAG = {
  locked: ['tag seal', 'Locked'],
  undefined: ['tag', 'Open · to be defined'],
  open: ['tag', 'Open'],
  complete: ['tag good', 'Complete'],
};

/** Text that may still be the placeholder: shown muted and labelled, never as if it were real content. */
function maybe(roadmap, text, el = 'p') {
  return isFilled(roadmap, text)
    ? h(el, null, text)
    : h(el, { class: 'muted placeholder' }, h('em', null, 'To be defined'));
}

function stageList(ctx, node, status) {
  const { roadmap, state } = ctx;
  return h(
    'ol',
    { class: 'plain stack', 'aria-label': `${nodeLabel(roadmap, node)} stages` },
    node.stages.map((st, i) => {
      const claim = stageClaim(state, node, i);
      const blocker = stageBlocker(roadmap, state, node, i);
      const urlId = `asc-${node.id}-${i}-url`;
      const statusId = `asc-${node.id}-${i}-status`;
      let action = null;
      if (claim) {
        const isLast = !node.stages.slice(i + 1).some((_, j) => stageClaim(state, node, i + 1 + j));
        action = h('div', null,
          h('p', { id: statusId, tabindex: '-1', class: 'small', style: 'margin:.25rem 0' },
            h('span', { class: 'tag good' }, 'Claimed'), claim.at ? ` ${formatDate(claim.at)} · ` : ' ', extLink(claim.url, 'proof')),
          isLast
            ? h('button', {
                type: 'button',
                class: 'ghost small-btn',
                'aria-label': `Undo claim of ${st.name}`,
                onclick: () => {
                  if (confirmAction(`Undo the ${st.name} claim? Anything after it locks again until it's reclaimed.`)) {
                    ctx.update((s) => delete s.ascension[node.id].stages[i], { message: `${st.name} claim removed.` });
                  }
                },
              }, 'Undo')
            : null,
        );
      } else if (status !== 'locked' && blocker === null) {
        const input = h('input', { type: 'url', id: urlId, inputmode: 'url', placeholder: 'https://…', autocomplete: 'off' });
        action = h('form', {
          novalidate: true,
          onsubmit: (e) => {
            e.preventDefault();
            if (!isHttpUrl(input.value)) return showError(input, 'Paste a full link to your proof, starting with https://');
            ctx.update(
              (s) => {
                const p = (s.ascension[node.id] ??= {});
                (p.stages ??= {})[i] = { url: input.value.trim(), at: ctx.today };
              },
              { message: `${st.name} claimed.`, focus: statusId, after: () => playSeal('CLAIMED') },
            );
          },
        }, field(`Proof for ${st.name}`, input), h('button', { type: 'submit', class: 'primary' }, `Claim ${st.name}`));
      } else if (status === 'open') {
        action = h('p', { class: 'small muted', style: 'margin:.25rem 0 0' }, blocker);
      }
      return h('li', { class: `card ascend-stage ${claim ? 'done' : ''}` },
        h('h3', { style: 'margin:0', class: 'serif' }, st.name),
        maybe(roadmap, st.goal),
        action,
      );
    }),
  );
}

function trialCard(ctx, node, status) {
  const { roadmap, state } = ctx;
  const trial = node.trial ?? {};
  const passed = isTrialPassed(state, node);
  const record = state.ascension[node.id]?.trial;
  const blocker = trialBlocker(roadmap, state, node);
  const nodes = ascensionNodes(roadmap);
  const next = nodes[nodes.indexOf(node) + 1];
  const statusId = `asc-${node.id}-trial-status`;
  const kids = [
    h('h2', null, 'Trial: ', isFilled(roadmap, trial.name) ? trial.name : h('em', { class: 'muted' }, 'To be defined')),
    maybe(roadmap, trial.description),
  ];
  if (passed) {
    kids.push(
      h('p', { id: statusId, tabindex: '-1' }, h('span', { class: 'tag good' }, 'Passed'), record.at ? ` on ${formatDate(record.at)}` : ''),
      h('blockquote', { class: 'muted', style: 'margin:0 0 .5rem;border-left:3px solid var(--line);padding-left:.75rem;white-space:pre-wrap' }, record.how),
      h('button', {
        type: 'button',
        class: 'ghost small-btn',
        onclick: () => {
          if (confirmAction('Undo passing this trial? Everything after it locks again.')) {
            ctx.update((s) => delete s.ascension[node.id].trial, { message: 'Trial reset.' });
          }
        },
      }, 'Undo'),
    );
  } else if (status !== 'locked' && blocker === null) {
    const taId = `asc-${node.id}-trial`;
    const ta = h('textarea', { id: taId, rows: 3, placeholder: 'What you did, how long it took, what you got wrong.' });
    kids.push(h('form', {
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        if (!hasText(ta.value, 15)) return showError(ta, 'Write how you passed it, at least one honest sentence.');
        const nextName = next ? nodeLabel(roadmap, next) : null;
        ctx.update(
          (s) => {
            (s.ascension[node.id] ??= {}).trial = { how: ta.value.trim(), at: ctx.today };
          },
          {
            message: `Trial passed.${node.kind === 'transition' && nextName ? ` ${nextName} is open.` : ''}`,
            focus: statusId,
            after: () => playLightning(node.kind === 'transition' ? `Crossed: ${nodeLabel(roadmap, node)}` : `Trial passed: ${nodeLabel(roadmap, node)}`),
          },
        );
      },
    }, field('How you passed it (without notes)', ta), h('button', { type: 'submit', class: 'primary' }, 'Face the trial')));
  } else if (status === 'open') {
    kids.push(h('p', { class: 'small muted' }, blocker));
  }
  return h('section', { class: 'card', style: `border-color:${passed ? 'var(--good)' : 'var(--line)'}` }, kids);
}

export function ascendView(ctx, id) {
  const { roadmap, state } = ctx;
  const node = id ? nodeById(roadmap, id) : null;
  if (!node) {
    return h('div', { class: 'card' }, h('h1', null, 'Not on the path'), h('p', null, 'No realm or crossing has that id in data/roadmap.json.'), h('a', { href: '#/path' }, 'Back to the Path'));
  }
  const status = nodeStatus(roadmap, state, node);
  const [tagClass, tagText] = STATUS_TAG[status];
  const step = roadmap.steps.find((s) => s.id === (node.kind === 'realm' ? node.step : node.from));
  const to = node.kind === 'transition' ? roadmap.steps.find((s) => s.id === node.to) : null;
  const missing = missingFields(roadmap, node);

  return h(
    'div',
    { class: 'stack' },
    h('p', { class: 'small', style: 'margin:0' }, h('a', { href: '#/path' }, '← The cultivation path')),
    h('section', { class: `card ascend-head ${status}`, 'aria-labelledby': 'asc-h' },
      h('p', { class: 'eyebrow' }, node.kind === 'realm' ? `${step?.name ?? ''} · Realm` : `Crossing · ${step?.name ?? ''} to ${to?.name ?? ''}`),
      h('div', { class: 'card-head' }, h('h1', { id: 'asc-h', style: 'margin:0' }, nodeLabel(roadmap, node)), h('span', { class: tagClass }, tagText)),
      maybe(roadmap, node.description),
      status === 'locked'
        ? h('div', { class: 'row', style: 'flex-wrap:nowrap;align-items:center;margin-top:.5rem' }, sealedSvg(), h('p', { style: 'margin:0' }, h('strong', null, 'Locked. '), unlockRequirement(roadmap, node.id)))
        : null,
      missing.length
        ? h('p', { class: 'small muted', style: 'margin-bottom:0' },
            `Still to be defined: ${missing.join(', ')}. Fill these in the "ascension" section of data/roadmap.json (node id "${node.id}"). Until then this ${node.kind === 'realm' ? 'realm' : 'crossing'} can't be claimed.`)
        : null,
    ),
    node.kind === 'realm'
      ? h('section', { 'aria-labelledby': 'asc-stages-h', class: 'stack' }, h('h2', { id: 'asc-stages-h' }, 'Stages'), stageList(ctx, node, status))
      : null,
    trialCard(ctx, node, status),
  );
}
