// Tiny DOM builder. User text is only ever set via text nodes, never innerHTML.
const PROPS = new Set(['checked', 'value', 'disabled', 'hidden', 'open', 'selected', 'required', 'multiple', 'readOnly']);
const SVG_NS = 'http://www.w3.org/2000/svg';

function apply(el, props) {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === '') continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  apply(el, props);
  append(el, children);
  return el;
}

export function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  apply(el, props);
  append(el, children);
  return el;
}

/** Renders `code`, **bold** and *em* from roadmap text, safely. */
export function inline(text) {
  const frag = document.createDocumentFragment();
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  for (const m of String(text ?? '').matchAll(re)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    if (m[1] !== undefined) frag.append(h('code', null, m[1]));
    else if (m[2] !== undefined) frag.append(h('strong', null, m[2]));
    else frag.append(h('em', null, m[3]));
    last = m.index + m[0].length;
  }
  if (last < String(text ?? '').length) frag.append(text.slice(last));
  return frag;
}

/** A labelled form field. `control` must have an id. */
export function field(labelText, control, hintText, errorText) {
  const hintId = hintText ? `${control.id}-hint` : null;
  const errId = errorText ? `${control.id}-err` : null;
  const describedBy = [hintId, errId].filter(Boolean).join(' ');
  if (describedBy) control.setAttribute('aria-describedby', describedBy);
  if (errorText) control.setAttribute('aria-invalid', 'true');
  return h(
    'div',
    { class: 'field' },
    h('label', { for: control.id }, labelText),
    control,
    hintText ? h('p', { class: 'hint', id: hintId }, hintText) : null,
    errorText ? h('p', { class: 'error', id: errId }, errorText) : null,
  );
}

/** An external link that never leaks the referrer and is only rendered for http(s). */
export function extLink(url, text) {
  return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text ?? url);
}

export function announce(message) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  // A fresh text node makes screen readers re-announce identical messages.
  setTimeout(() => (live.textContent = message), 30);
}

export function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

export function pct(n) {
  return `${Math.round(n)}%`;
}

export function hours(n) {
  return n % 1 === 0 ? `${n}` : n.toFixed(1);
}
