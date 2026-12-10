// An original cultivator figure drawn in SVG from simple shapes.
// It evolves with breakthroughs: aura, robe trim and background change per stage.
import { s } from './dom.js';

let uid = 0;

function opt(list, id) {
  return list.find((x) => x.id === id) ?? list[0];
}

function backdrop(stage, sky, aura) {
  const g = s('g', { 'aria-hidden': 'true' });
  if (stage === 0) {
    g.append(s('path', { d: 'M0 200 L40 160 L70 185 L110 140 L150 180 L200 150 L200 240 L0 240Z', fill: '#000', opacity: 0.25 }));
  } else if (stage === 1) {
    for (const [cx, cy, rx] of [[40, 50, 30], [150, 35, 36], [175, 70, 22]]) {
      g.append(s('ellipse', { cx, cy, rx, ry: rx / 3, fill: aura, opacity: 0.18 }));
    }
  } else if (stage === 2) {
    g.append(s('circle', { cx: 100, cy: 70, r: 58, fill: aura, opacity: 0.16 }));
  } else if (stage === 3) {
    g.append(s('path', { d: 'M160 28 a16 16 0 1 0 12 26 a13 13 0 1 1 -12 -26Z', fill: aura, opacity: 0.7 }));
    for (const [cx, cy] of [[30, 30], [55, 60], [24, 95], [180, 100], [140, 18]]) g.append(s('circle', { cx, cy, r: 1.4, fill: '#fff', opacity: 0.8 }));
  } else {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.append(s('line', { x1: 100 + Math.cos(a) * 70, y1: 95 + Math.sin(a) * 70, x2: 100 + Math.cos(a) * 98, y2: 95 + Math.sin(a) * 98, stroke: aura, 'stroke-width': 2, opacity: 0.35 }));
    }
  }
  return g;
}

function hairBack(style, color) {
  if (style === 'long') return s('path', { d: 'M76 78 Q74 130 82 150 L118 150 Q126 130 124 78Z', fill: color });
  return null;
}

function hairFront(style, color) {
  const g = s('g');
  g.append(s('path', { d: 'M77 82 Q78 58 100 57 Q122 58 123 82 Q112 70 100 70 Q88 70 77 82Z', fill: color }));
  if (style === 'topknot') {
    g.append(s('circle', { cx: 100, cy: 52, r: 9, fill: color }));
    g.append(s('line', { x1: 88, y1: 50, x2: 113, y2: 54, stroke: '#d9c27a', 'stroke-width': 2, 'stroke-linecap': 'round' }));
  } else if (style === 'short') {
    g.append(s('path', { d: 'M78 80 Q80 64 92 62 L86 76Z', fill: color }));
  } else if (style === 'braid') {
    for (let i = 0; i < 5; i++) g.append(s('ellipse', { cx: 121 + i * 1.5, cy: 92 + i * 11, rx: 5, ry: 6.5, fill: color }));
  }
  return g;
}

function artifact(kind, trim) {
  const g = s('g', { 'stroke-linecap': 'round' });
  if (kind === 'sword') {
    g.append(s('line', { x1: 58, y1: 182, x2: 46, y2: 112, stroke: '#dfe6ee', 'stroke-width': 3.5 }));
    g.append(s('line', { x1: 52, y1: 186, x2: 66, y2: 182, stroke: trim, 'stroke-width': 4 }));
    g.append(s('line', { x1: 59, y1: 186, x2: 61, y2: 198, stroke: '#5b3b22', 'stroke-width': 4 }));
  } else if (kind === 'scroll') {
    g.append(s('rect', { x: 44, y: 168, width: 30, height: 12, rx: 6, fill: '#efe3c4', stroke: '#8a6a3a', 'stroke-width': 1.5 }));
    g.append(s('rect', { x: 41, y: 166, width: 5, height: 16, rx: 2, fill: trim }));
    g.append(s('rect', { x: 72, y: 166, width: 5, height: 16, rx: 2, fill: trim }));
  } else {
    g.append(s('line', { x1: 64, y1: 196, x2: 52, y2: 140, stroke: '#7a5532', 'stroke-width': 3.5 }));
    g.append(s('path', { d: 'M52 140 Q49 130 50 124 Q55 131 54 140Z', fill: '#1b1b1f' }));
  }
  return g;
}

/**
 * @param profile  { robe, hairStyle, hairColor, skin, artifact }
 * @param stage    number of breakthroughs (0..avatar.auras.length - 1)
 */
export function avatarSvg(roadmap, profile, stage, { size = 200, label, silhouette = false } = {}) {
  // silhouette: just the figure (no sky, aura or face), for the Blossom dusk scene.
  const full = !silhouette;
  const a = roadmap.avatar;
  const st = Math.max(0, Math.min(stage, a.auras.length - 1));
  const look = a.auras[st];
  const robe = opt(a.robes, profile.robe).color;
  const hair = opt(a.hairColors, profile.hairColor).color;
  const skin = opt(a.skinTones ?? [{ id: 'x', color: '#d4a27c' }], profile.skin).color;
  const id = `av${++uid}`;
  const desc = label ?? avatarDescription(roadmap, profile, st);

  return s(
    'svg',
    { viewBox: '0 0 200 240', width: size, height: (size * 240) / 200, role: 'img', 'aria-label': desc, class: 'avatar' },
    s('defs', null,
      s('linearGradient', { id: `${id}-sky`, x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: 0, 'stop-color': look.sky[0] }),
        s('stop', { offset: 1, 'stop-color': look.sky[1] }),
      ),
      s('radialGradient', { id: `${id}-aura` },
        s('stop', { offset: 0, 'stop-color': look.aura, 'stop-opacity': 0.55 + st * 0.08 }),
        s('stop', { offset: 1, 'stop-color': look.aura, 'stop-opacity': 0 }),
      ),
    ),
    full ? s('rect', { width: 200, height: 240, rx: 16, fill: `url(#${id}-sky)` }) : null,
    full ? backdrop(st, look.sky, look.aura) : null,
    full ? s('ellipse', { cx: 100, cy: 140, rx: 70 + st * 6, ry: 96 + st * 6, fill: `url(#${id}-aura)` }) : null,
    full && st >= 2 ? s('circle', { cx: 100, cy: 80, r: 34, fill: 'none', stroke: look.aura, 'stroke-width': 2, opacity: 0.7 }) : null,
    full ? s('ellipse', { cx: 100, cy: 230, rx: 52, ry: 6, fill: '#000', opacity: 0.3 }) : null,
    hairBack(profile.hairStyle, hair),
    // sleeves
    s('path', { d: 'M74 118 Q50 140 52 188 L70 190 Q72 152 86 132Z', fill: robe }),
    s('path', { d: 'M126 118 Q150 140 148 188 L130 190 Q128 152 114 132Z', fill: robe }),
    // robe body
    s('path', { d: 'M76 114 L124 114 L146 228 L54 228Z', fill: robe }),
    // trim: collar, hem and sleeve cuffs grow with each breakthrough
    s('path', { d: 'M86 114 L100 146 L114 114', fill: 'none', stroke: look.trim, 'stroke-width': 3 + st }),
    s('line', { x1: 56, y1: 225, x2: 144, y2: 225, stroke: look.trim, 'stroke-width': 3 + st }),
    s('line', { x1: 52, y1: 186, x2: 70, y2: 188, stroke: look.trim, 'stroke-width': 2 + st / 2 }),
    s('line', { x1: 130, y1: 188, x2: 148, y2: 186, stroke: look.trim, 'stroke-width': 2 + st / 2 }),
    s('rect', { x: 74, y: 152, width: 52, height: 8, rx: 2, fill: look.trim, opacity: 0.9 }),
    // hands
    s('circle', { cx: 61, cy: 190, r: 6, fill: skin }),
    s('circle', { cx: 139, cy: 190, r: 6, fill: skin }),
    // neck and head
    s('rect', { x: 93, y: 98, width: 14, height: 18, rx: 5, fill: skin }),
    s('circle', { cx: 100, cy: 84, r: 22, fill: skin }),
    // calm closed eyes and a small mouth
    full ? s('path', { d: 'M88 86 q4 3 8 0 M104 86 q4 3 8 0', fill: 'none', stroke: '#2a1f1a', 'stroke-width': 1.8, 'stroke-linecap': 'round' }) : null,
    full ? s('path', { d: 'M97 96 q3 2 6 0', fill: 'none', stroke: '#2a1f1a', 'stroke-width': 1.5, 'stroke-linecap': 'round' }) : null,
    full && st >= 1 ? s('circle', { cx: 100, cy: 72, r: 2.2, fill: look.aura }) : null,
    hairFront(profile.hairStyle, hair),
    artifact(profile.artifact, look.trim),
  );
}

export function avatarDescription(roadmap, profile, stage) {
  const a = roadmap.avatar;
  const look = a.auras[Math.max(0, Math.min(stage, a.auras.length - 1))];
  return `Cultivator avatar: ${opt(a.robes, profile.robe).label.toLowerCase()} robe, ${opt(a.hairStyles, profile.hairStyle).label.toLowerCase()} ${opt(a.hairColors, profile.hairColor).label.toLowerCase()} hair, holding a ${opt(a.artifacts, profile.artifact).label.toLowerCase()}. Aura: ${look.label.toLowerCase()}.`;
}
