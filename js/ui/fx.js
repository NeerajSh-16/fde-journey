import { h, s } from './dom.js';

export function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** An original square seal: double border, a circle and a short inscription. */
export function sealSvg(label = 'CLAIMED', { size = 120 } = {}) {
  return s(
    'svg',
    { viewBox: '0 0 120 120', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
    s('rect', { x: 6, y: 6, width: 108, height: 108, rx: 10, fill: 'var(--seal)' }),
    s('rect', { x: 14, y: 14, width: 92, height: 92, rx: 6, fill: 'none', stroke: '#fbeee0', 'stroke-width': 3 }),
    s('circle', { cx: 60, cy: 50, r: 18, fill: 'none', stroke: '#fbeee0', 'stroke-width': 3 }),
    s('path', { d: 'M60 32 V68 M42 50 H78', stroke: '#fbeee0', 'stroke-width': 2.5 }),
    s(
      'text',
      { x: 60, y: 92, 'text-anchor': 'middle', fill: '#fbeee0', 'font-size': label.length > 7 ? 12 : 14, 'font-weight': 700, 'font-family': 'Georgia, serif', 'letter-spacing': 1.5 },
      label,
    ),
  );
}

/** A sealed placeholder: an octagon with a closed lock bar. */
export function sealedSvg() {
  return s(
    'svg',
    { viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: 'M16 3h16l13 13v16L32 45H16L3 32V16Z', fill: 'none', stroke: 'var(--seal)', 'stroke-width': 2.5 }),
    s('path', { d: 'M12 24h24M24 12v24', stroke: 'var(--seal)', 'stroke-width': 2 }),
    s('circle', { cx: 24, cy: 24, r: 5, fill: 'var(--seal)' }),
  );
}

/** A project badge: a hexagonal jade token with the project label. */
export function badgeSvg(label, earned) {
  const stroke = earned ? 'var(--accent)' : 'var(--line)';
  return s(
    'svg',
    { viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: 'M32 3 57 17v30L32 61 7 47V17Z', fill: earned ? 'var(--surface-2)' : 'none', stroke, 'stroke-width': 3 }),
    s('path', { d: 'M32 12 49 22v20L32 52 15 42V22Z', fill: 'none', stroke, 'stroke-width': 1.5, opacity: 0.6 }),
    s('text', { x: 32, y: 37, 'text-anchor': 'middle', fill: earned ? 'var(--text)' : 'var(--muted)', 'font-size': label.length > 3 ? 9 : 14, 'font-weight': 700, 'font-family': 'system-ui, sans-serif' }, label),
  );
}

export function cracksSvg() {
  return s(
    'svg',
    { class: 'cracks', viewBox: '0 0 300 160', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: 'M300 10 L262 38 L270 58 L238 82 L246 104 L214 132' }),
    s('path', { d: 'M262 38 L232 44 L214 30' }),
    s('path', { d: 'M0 150 L36 128 L30 110 L62 96' }),
  );
}

function play(node, ms) {
  const layer = document.getElementById('fx');
  if (!layer) return;
  layer.replaceChildren(node);
  setTimeout(() => {
    if (layer.firstChild === node) layer.replaceChildren();
  }, ms);
}

/** Red seal-stamp when a "Done when" is claimed or a project ships. */
export function playSeal(label) {
  const reduced = prefersReducedMotion();
  play(h('div', { class: 'fx-seal-wrap' }, h('div', { class: 'fx-ink' }), h('div', { class: 'fx-seal' }, sealSvg(label, { size: 220 }))), reduced ? 900 : 1600);
}

/** Lightning on breakthrough. Reduced motion: just the message, no flashes. */
export function playLightning(message) {
  const reduced = prefersReducedMotion();
  const bolts = s(
    'svg',
    { class: 'fx-bolts', viewBox: '0 0 100 100', preserveAspectRatio: 'none' },
    s('path', { d: 'M58 0 L48 22 L56 24 L42 48 L52 50 L36 78' }),
    s('path', { d: 'M30 0 L36 16 L28 20 L38 38' }),
  );
  play(
    h('div', { style: 'position:absolute;inset:0;display:grid;place-items:center' },
      reduced ? null : h('div', { class: 'fx-flash' }),
      reduced ? null : bolts,
      h('div', { class: 'fx-breakthrough' }, message),
    ),
    reduced ? 1600 : 2300,
  );
}
