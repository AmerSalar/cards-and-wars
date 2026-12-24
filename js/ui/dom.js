// Small helpers for building the interface. Text always goes in as text nodes,
// never as HTML, so a friend's name can not inject anything.
import { drawIcon, copyTo, heroPortrait, cardFace } from '../render/cardface.js';
import { landOf } from '../data/lands.js';
import { CARD } from '../data/cards.js';
import { KEYWORDS, keywordsIn } from '../engine/text.js';
import { sound } from '../audio/sound.js';

export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k in el && k !== 'list' && !k.startsWith('aria')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((c) => c != null && c !== false));
  return el;
}
export const button = (label, fn, cls = '', props = {}) => h('button.btn', { type: 'button', class: cls, onclick: (e) => { sound('click'); fn(e); }, ...props }, label);
const dpr = () => Math.min(2, devicePixelRatio || 1);

export function icon(name, size = 22, fill, line) {
  const c = h('canvas.icon', { width: size * 2, height: size * 2, style: { width: size + 'px', height: size + 'px' }, 'aria-hidden': 'true' });
  drawIcon(c.getContext('2d'), name, size, size, size * 0.9, fill, line); return c;
}
export function landIcon(id, size = 26) {
  const L = landOf(id);
  return h('span.land', { title: L.name, style: { background: L.color, width: size + 'px', height: size + 'px' } }, icon(L.icon, Math.round(size * 0.68)));
}
export function portrait(hero, size) {
  const c = copyTo(h('canvas.portrait', { style: { width: size + 'px', height: size + 'px' }, 'aria-hidden': 'true' }), heroPortrait(hero), size * dpr()); return c;
}

// Card pictures in lists are drawn a few at a time, when they scroll into view.
const waiting = []; let busy = false;
function pump() {
  const start = performance.now();
  while (waiting.length && performance.now() - start < 12) { const { el, id, w } = waiting.shift(); if (el.isConnected) { copyTo(el, cardFace(id), w); el.classList.add('drawn'); } }
  if (waiting.length) requestAnimationFrame(pump); else busy = false;
}
const watcher = 'IntersectionObserver' in window ? new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) { watcher.unobserve(e.target); waiting.push({ el: e.target, id: e.target.dataset.card, w: +e.target.dataset.w }); }
  if (waiting.length && !busy) { busy = true; requestAnimationFrame(pump); }
}, { rootMargin: '200px' }) : null;
export function cardPicture(id, width, now = false) {
  const el = h('canvas.card', { width: 28, height: 39, role: 'img', 'aria-label': cardLabel(id), style: { width: typeof width === 'number' ? width + 'px' : width } });
  const w = (typeof width === 'number' ? width : 210) * dpr();
  if (now || !watcher) { copyTo(el, cardFace(id), w); el.classList.add('drawn'); } else { el.dataset.card = id; el.dataset.w = w; watcher.observe(el); }
  return el;
}
export function cardLabel(id) {
  const c = CARD[id]; return `${c.name}. ${landOf(c.landscape).name} ${c.type}, costs ${c.cost}. ${c.type === 'creature' ? `Attack ${c.atk}, defence ${c.def}. ` : ''}${c.text}`;
}
export function keywordNotes(id) {
  const list = keywordsIn(CARD[id].text); if (!list.length) return null;
  return h('div.notes', {}, list.map((k) => h('p', {}, h('b', {}, k), ' ', KEYWORDS[k])));
}

/** Calls open(id) after a hover or long press, and close() when it ends. */
export function zoomOn(el, open, close) {
  let timer = null, long = false, sx = 0, sy = 0;
  const stop = () => { clearTimeout(timer); timer = null; close(); };
  el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') timer = setTimeout(() => open(el), 280); });
  el.addEventListener('pointerleave', stop);
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; long = false; sx = e.clientX; sy = e.clientY; clearTimeout(timer); timer = setTimeout(() => { long = true; open(el); }, 380); });
  el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && Math.hypot(e.clientX - sx, e.clientY - sy) > 12) stop(); });
  el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') stop(); });
  el.addEventListener('pointercancel', stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('click', (e) => { if (long) { e.stopImmediatePropagation(); e.preventDefault(); long = false; } }, true);
}

// ------------------------------------------------------------------ zoomed card, messages, dialogs
let zoom = null;
export function showZoom(id, { x = innerWidth / 2, extra = null } = {}) {
  hideZoom();
  const H = Math.min(innerHeight * 0.88, 560), w = Math.min(330, (H * 560) / 780), left = x > innerWidth / 2;
  zoom = h('div.zoom', { class: left ? 'left' : 'right', style: { '--w': w + 'px' } }, cardPicture(id, w, true), h('div.side', {}, extra, keywordNotes(id)));
  document.body.append(zoom);
}
export function hideZoom() { zoom?.remove(); zoom = null; }

export function toast(text, ms = 2400) {
  const box = document.getElementById('toasts'), el = h('div.toast', { role: 'status' }, text);
  while (box.children.length > 2) box.firstChild.remove();
  box.append(el); setTimeout(() => el.classList.add('out'), ms); setTimeout(() => el.remove(), ms + 400);
}

const openDialogs = [];
/** Shows a paper dialog. Returns { el, close }. */
export function dialog(title, body, buttons = [], { cls = '', closable = true, onclose } = {}) {
  const back = document.activeElement, close = () => { const at = openDialogs.indexOf(api); if (at < 0) return; openDialogs.splice(at, 1); wrap.remove(); onclose?.(); if (back?.isConnected) back.focus?.({ preventScroll: true }); };
  const panel = h('div.panel.dialog', { class: cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1 },
    title && h('h2', {}, title), h('div.body', {}, body), buttons.length ? h('div.row.end', {}, buttons.map(([label, fn, c]) => button(label, () => { if (fn?.() !== false) close(); }, c))) : null);
  const wrap = h('div.veil', { onpointerdown: (e) => { if (closable && e.target === wrap) close(); } }, panel), api = { el: panel, close, closable };
  document.body.append(wrap); openDialogs.push(api); panel.focus({ preventScroll: true }); return api;
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') { hideZoom(); const d = openDialogs.at(-1); if (d?.closable) { d.close(); e.stopImmediatePropagation(); } } });
export function closeDialogs() { while (openDialogs.length) openDialogs.at(-1).close(); }
export const confirmBox = (title, text, yes, fn, no = 'Cancel') => dialog(title, h('p', {}, text), [[no, null, 'plain'], [yes, fn, 'red']]);
