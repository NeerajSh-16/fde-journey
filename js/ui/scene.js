// The Blossom dusk scene: an original blossom branch (SVG), petals that drift
// down (CSS), and your own avatar in silhouette on the ridge. Decorative only:
// it is aria-hidden and sits behind the content. Other themes hide it.
import { s, h } from './dom.js';
import { avatarSvg } from './avatar.js';
import { breakthroughs } from '../engine/gating.js';

const PETALS = 18;

// Small deterministic generator so the scene looks the same on every render.
function rng(seed) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

function flower(cx, cy, r, rot, fill) {
  const g = s('g', { transform: `translate(${cx} ${cy}) rotate(${rot})` });
  for (let i = 0; i < 5; i++) {
    g.append(s('ellipse', { cx: 0, cy: -r * 0.62, rx: r * 0.42, ry: r * 0.6, fill, transform: `rotate(${i * 72})` }));
  }
  g.append(s('circle', { cx: 0, cy: 0, r: r * 0.22, fill: '#ffe1a8' }));
  return g;
}

/** A gnarled branch reaching in from the top-right corner, dotted with blossoms. */
function branchSvg() {
  const rand = rng(7);
  const svg = s('svg', { class: 'scene-branch', viewBox: '0 0 600 360', preserveAspectRatio: 'xMaxYMin meet', focusable: 'false' });
  const wood = s('g', { fill: 'none', stroke: 'var(--branch)', 'stroke-linecap': 'round' });
  const limbs = [
    ['M610 -10 C540 40 470 70 400 92 C330 114 270 120 200 160 C150 188 110 200 60 196', 18],
    ['M470 72 C450 120 420 150 380 176', 8],
    ['M330 112 C320 70 290 46 250 34', 7],
    ['M230 146 C210 190 200 220 170 250', 6],
    ['M560 30 C560 90 580 120 600 150', 9],
    ['M120 192 C100 170 80 160 40 160', 4],
  ];
  for (const [d, w] of limbs) wood.append(s('path', { d, 'stroke-width': w }));
  svg.append(wood);
  const spots = [
    [60, 196], [40, 160], [90, 182], [130, 196], [170, 250], [190, 226], [205, 160], [250, 34], [275, 52], [300, 80],
    [330, 112], [360, 104], [380, 176], [405, 160], [430, 92], [450, 120], [470, 72], [500, 60], [540, 40], [575, 110],
    [600, 150], [590, 70], [150, 180], [230, 146], [215, 196],
  ];
  const pinks = ['var(--petal-1)', 'var(--petal-2)', 'var(--petal-3)'];
  const blossoms = s('g', null);
  for (const [x, y] of spots) {
    const n = 2 + Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      blossoms.append(flower(x + (rand() - 0.5) * 34, y + (rand() - 0.5) * 26, 7 + rand() * 7, rand() * 72, pinks[Math.floor(rand() * 3)]));
    }
  }
  svg.append(blossoms);
  return svg;
}

function petals() {
  const rand = rng(42);
  const wrap = h('div', { class: 'petals' });
  for (let i = 0; i < PETALS; i++) {
    const p = h('span', { class: 'petal' });
    // Spread across the width; negative delays so the sky is never empty at load.
    p.style.setProperty('--x', `${(i / PETALS) * 100 + rand() * 5}%`);
    p.style.setProperty('--dur', `${11 + rand() * 9}s`);
    p.style.setProperty('--delay', `${-rand() * 20}s`);
    p.style.setProperty('--drift', `${(rand() - 0.5) * 160}px`);
    p.style.setProperty('--size', `${8 + rand() * 8}px`);
    p.style.setProperty('--spin', `${rand() > 0.5 ? 1 : -1}`);
    // Where it rests when motion is reduced: scattered, mostly low on the screen.
    p.style.setProperty('--rest', `${30 + rand() * 62}vh`);
    wrap.append(p);
  }
  return wrap;
}

let built = false;
let figureKey = '';

/** Called on every render. Builds the scene once, refreshes the silhouette when the avatar changes. */
export function renderScene(roadmap, state) {
  const host = document.getElementById('scene');
  if (!host) return;
  const on = state.settings.theme === 'dusk';
  host.hidden = !on;
  if (!on) return;
  if (!built) {
    host.append(branchSvg(), h('div', { class: 'scene-figure' }), petals());
    built = true;
  }
  const stage = breakthroughs(roadmap, state);
  const key = JSON.stringify([state.profile, stage]);
  if (key !== figureKey) {
    figureKey = key;
    const fig = avatarSvg(roadmap, state.profile, stage, { size: 120, silhouette: true });
    fig.removeAttribute('role');
    fig.removeAttribute('aria-label');
    fig.setAttribute('aria-hidden', 'true');
    fig.setAttribute('focusable', 'false');
    host.querySelector('.scene-figure').replaceChildren(fig);
  }
}
