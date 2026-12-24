// Paints card fronts, backs and hero portraits onto canvases. The picture on each
// card is the card's own 3D model, photographed in a small hidden studio.
import * as THREE from 'three';
import { Figure } from './figure.js';
import { landOf } from '../data/lands.js';
import { CARD } from '../data/cards.js';
import { HERO } from '../data/heroes.js';

export const FACE_W = 560, FACE_H = 780;
export const FONT = '"Baloo 2","Chalkboard SE","Comic Neue","Arial Rounded MT Bold","Nunito","Trebuchet MS",ui-rounded,system-ui,sans-serif';
const INK = '#4a2c1f';

let studio = null;
function getStudio() {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(1024, 1024, false); // drawn large, then scaled down for smooth edges
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff8ec', '#e8c0a0', 1.7));
  const sun = new THREE.DirectionalLight('#fff0d0', 2.1); sun.position.set(-2, 4, 5); scene.add(sun);
  return (studio = { renderer, scene, camera: new THREE.PerspectiveCamera(26, 1, 0.1, 60) });
}

/** Renders a figure into the studio and returns the studio canvas. Copy it before the next call. */
function photograph(card, turn = -0.38, zoom = 1) {
  const { renderer, scene, camera } = getStudio();
  const f = new Figure(card, { shadow: false });
  f.update(0, 0); f.root.rotation.y = turn;
  scene.add(f.root); f.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(f.root), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const span = Math.max(s.x * 0.94, s.y, 1.5) / zoom;
  const dist = span / 2 / Math.tan((camera.fov * Math.PI) / 360) * 1.1 + s.z / 2;
  camera.position.set(c.x, c.y + dist * 0.17, c.z + dist);
  camera.lookAt(c); camera.updateMatrixWorld();
  renderer.render(scene, camera);
  f.dispose();
  return renderer.domElement;
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
/** A slightly wobbly outline, so frames look drawn by hand. */
function wobbly(g, x, y, w, h, r, seed = 1, amp = 2) {
  const pts = [], n = 14, noise = (i) => Math.sin(i * 12.9898 + seed * 78.2) * amp;
  const side = (x1, y1, x2, y2, k) => { for (let i = 0; i < n; i++) { const t = i / n; pts.push([x1 + (x2 - x1) * t + (y1 === y2 ? 0 : noise(i + k)), y1 + (y2 - y1) * t + (x1 === x2 ? 0 : noise(i + k))]); } };
  side(x + r, y, x + w - r, y, 0); side(x + w, y + r, x + w, y + h - r, 20); side(x + w - r, y + h, x + r, y + h, 40); side(x, y + h - r, x, y + r, 60);
  g.beginPath();
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; if (i) g.quadraticCurveTo(p[0], p[1], mx, my); else g.moveTo(mx, my); });
  g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
  g.closePath();
}

/** Landscape and status icons, drawn on a unit circle scaled by r. */
export function drawIcon(g, name, x, y, r, fill = '#fffaf0', line = INK) {
  g.save(); g.translate(x, y); g.scale(r, r); g.lineWidth = 0.16; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = line; g.fillStyle = fill;
  const fs = () => { g.fill(); g.stroke(); };
  g.beginPath();
  if (name === 'drop') { g.moveTo(0, -0.9); g.bezierCurveTo(0.25, -0.4, 0.7, -0.05, 0.7, 0.3); g.arc(0, 0.25, 0.7, 0.07, Math.PI - 0.07); g.bezierCurveTo(-0.7, -0.05, -0.25, -0.4, 0, -0.9); fs(); g.beginPath(); g.arc(-0.1, 0.3, 0.35, 1.7, 2.9); g.stroke(); }
  else if (name === 'button') { g.arc(0, 0, 0.82, 0, 7); fs(); g.fillStyle = line; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(a * 0.25, b * 0.25, 0.14, 0, 7); g.fill(); } }
  else if (name === 'teapot') { g.moveTo(-0.6, -0.1); g.quadraticCurveTo(-1.05, -0.1, -0.9, 0.25); g.quadraticCurveTo(-0.8, 0.45, -0.5, 0.4); g.stroke(); g.beginPath(); g.moveTo(0.5, 0.35); g.lineTo(0.95, -0.35); g.lineTo(0.75, -0.45); g.lineTo(0.45, -0.05); fs(); g.beginPath(); g.ellipse(0, 0.2, 0.62, 0.52, 0, 0, 7); fs(); g.beginPath(); g.ellipse(0, -0.32, 0.34, 0.14, 0, 0, 7); fs(); g.beginPath(); g.arc(0, -0.56, 0.13, 0, 7); fs(); }
  else if (name === 'moon') { g.arc(0, 0, 0.82, 0.75, 5.35, false); g.quadraticCurveTo(-0.25, 0, 0.6, 0.56); g.closePath(); fs(); }
  else if (name === 'cactus') { g.roundRect(-0.24, -0.85, 0.48, 1.65, 0.24); fs(); g.beginPath(); g.roundRect(-0.78, -0.35, 0.3, 0.65, 0.15); fs(); g.beginPath(); g.roundRect(0.48, -0.55, 0.3, 0.7, 0.15); fs(); g.beginPath(); g.moveTo(-0.5, 0.18); g.lineTo(-0.24, 0.18); g.moveTo(0.5, 0.02); g.lineTo(0.24, 0.02); g.stroke(); }
  else if (name === 'spark') { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, q = i % 2 ? 0.36 : 0.95; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); fs(); }
  else if (name === 'atk') { g.rotate(0.7); g.moveTo(-0.17, 0.3); g.lineTo(-0.17, -0.7); g.lineTo(0, -0.98); g.lineTo(0.17, -0.7); g.lineTo(0.17, 0.3); g.closePath(); fs(); g.beginPath(); g.roundRect(-0.45, 0.28, 0.9, 0.2, 0.1); fs(); g.beginPath(); g.roundRect(-0.1, 0.48, 0.2, 0.42, 0.1); fs(); }
  else if (name === 'def') { g.moveTo(0, -0.9); g.quadraticCurveTo(0.4, -0.65, 0.75, -0.65); g.quadraticCurveTo(0.85, 0.4, 0, 0.92); g.quadraticCurveTo(-0.85, 0.4, -0.75, -0.65); g.quadraticCurveTo(-0.4, -0.65, 0, -0.9); g.closePath(); fs(); }
  else if (name === 'house') { g.moveTo(-0.85, -0.05); g.lineTo(0, -0.85); g.lineTo(0.85, -0.05); g.closePath(); fs(); g.beginPath(); g.roundRect(-0.58, -0.05, 1.16, 0.85, 0.1); fs(); g.beginPath(); g.roundRect(-0.17, 0.3, 0.34, 0.5, 0.08); g.stroke(); }
  g.restore();
}

function scenery(g, land, x, y, w, h) {
  // A small painted backdrop per landscape.
  const L = landOf(land);
  const sky = g.createLinearGradient(0, y, 0, y + h);
  const skies = { swamp: ['#ffe7b0', '#f8c877'], meadow: ['#cfeefa', '#f4f7c8'], peaks: ['#d9edfb', '#fdf3e6'], woods: ['#4c4a8f', '#8a7fd0'], desert: ['#ffd9b8', '#ffeccb'], neutral: ['#fff0cf', '#fbdcae'] }[land];
  sky.addColorStop(0, skies[0]); sky.addColorStop(1, skies[1]); g.fillStyle = sky; g.fillRect(x, y, w, h);
  const blob = (cx, cy, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill(); };
  const X = (t) => x + w * t, Y = (t) => y + h * t;
  if (land === 'swamp') { blob(X(.2), Y(.95), w * .4, h * .35, '#e8ad5a'); blob(X(.85), Y(.95), w * .35, h * .42, '#dd9a45'); blob(X(.5), Y(1.05), w * .7, h * .28, '#c9762b'); for (const [a, b, r] of [[.12, .82, 26], [.86, .8, 20], [.7, .92, 30]]) blob(X(a), Y(b), r, r * .45, '#f7c56a'); }
  if (land === 'meadow') { blob(X(.15), Y(1), w * .45, h * .38, '#a9d58b'); blob(X(.85), Y(1.02), w * .45, h * .45, '#93c878'); blob(X(.5), Y(1.1), w * .8, h * .3, '#7db866'); for (const [a, b, c] of [[.1, .78, '#f6a5b8'], [.2, .9, '#fff3dc'], [.9, .76, '#f7c948'], [.8, .92, '#82b6e3']]) { blob(X(a), Y(b), 13, 13, c); for (const k of [-4, 4]) blob(X(a) + k, Y(b), 2, 2, INK); } }
  if (land === 'peaks') { g.fillStyle = '#a9c8e2'; for (const [a, b, s] of [[.18, .3, .34], [.82, .22, .38], [.5, .42, .4]]) { g.beginPath(); g.moveTo(X(a - s), Y(1)); g.quadraticCurveTo(X(a - .06), Y(b), X(a), Y(b)); g.quadraticCurveTo(X(a + .06), Y(b), X(a + s), Y(1)); g.fill(); blob(X(a), Y(b + .03), w * .06, h * .05, '#fffaf0'); } blob(X(.5), Y(1.08), w * .8, h * .26, '#7fb0d8'); }
  if (land === 'woods') { blob(X(.8), Y(.2), 34, 34, '#fff3c4'); blob(X(.8) - 13, Y(.2) - 6, 30, 30, '#5b58a0'); for (const [a, b, s] of [[.08, .55, .2], [.92, .6, .2], [.3, .7, .14], [.68, .72, .15]]) { g.fillStyle = '#5a4a8c'; g.fillRect(X(a) - 9, Y(b), 18, h); blob(X(a), Y(b), w * s, h * s * 1.1, '#5fa3a8'); } blob(X(.5), Y(1.08), w * .8, h * .26, '#4f8f98'); for (let i = 0; i < 12; i++) blob(X((i * .37) % 1), Y(.1 + ((i * .29) % .7)), 3, 3, '#c9fff2'); }
  if (land === 'desert') { blob(X(.2), Y(1.02), w * .5, h * .4, '#f3c48b'); blob(X(.85), Y(1.02), w * .45, h * .5, '#edb277'); blob(X(.45), Y(1.1), w * .8, h * .3, '#e09b62'); blob(X(.84), Y(.2), 28, 28, '#fff0b8'); for (const [a, b] of [[.1, .66], [.93, .58]]) { g.fillStyle = '#9fce8c'; rr(g, X(a) - 8, Y(b), 16, 60, 8); g.fill(); rr(g, X(a) - 24, Y(b) + 14, 12, 26, 6); g.fill(); rr(g, X(a) + 12, Y(b) + 6, 12, 26, 6); g.fill(); } }
  if (land === 'neutral') { g.save(); g.translate(X(.5), Y(.5)); g.fillStyle = '#ffe3b0'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-w * .1, -h * 1.2); g.lineTo(w * .1, -h * 1.2); g.fill(); } g.restore(); }
  void L;
}

function wrap(g, text, max) {
  const lines = []; let line = '';
  for (const word of text.split(' ')) { const t = line ? line + ' ' + word : word; if (g.measureText(t).width > max && line) { lines.push(line); line = word; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
/** Text with keywords and "Boing (n):" in bold. Shrinks until it fits. */
function rulesText(g, text, x, y, w, h) {
  let size = 31, lines;
  for (; size > 17; size--) {
    g.font = `600 ${size}px ${FONT}`;
    lines = text.replace(/ (Boing \(|When|At the|This creature has|Splat)/g, '\n$1').split('\n').flatMap((t) => wrap(g, t, w));
    if (lines.length * size * 1.18 <= h) break;
  }
  const bold = /(Boing \(\d\):|Stuck|Cosy|Quick|Splat|Sly|Tough \d|When played|When this faints|When this attacks|When this survives damage|At the start of your turn|At the end of your turn|When you play a spell)/;
  let ty = y + (h - lines.length * size * 1.18) / 2 + size * 0.92;
  g.textAlign = 'left';
  for (const line of lines) {
    const bits = line.split(bold), font = (b) => `${b ? 800 : 600} ${size}px ${FONT}`;
    let tw = 0; bits.forEach((b, i) => { g.font = font(i % 2); tw += g.measureText(b).width; });
    let tx = x + (w - tw) / 2;
    bits.forEach((b, i) => { g.font = font(i % 2); g.fillStyle = i % 2 ? '#a5442c' : INK; g.fillText(b, tx, ty); tx += g.measureText(b).width; });
    ty += size * 1.18;
  }
}

function badge(g, icon, x, y, r, fill, value) {
  g.fillStyle = fill; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(x - r * .3, y - r * .45, r * .38, r * .2, -.5, 0, 7); g.fill();
  if (icon) drawIcon(g, icon, x - r * .62, y + r * .72, r * .42);
  g.font = `800 ${r * 1.35}px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(value, x, y + r * .47); g.fillStyle = '#fffaf0'; g.fillText(value, x, y + r * .47);
}

const faces = new Map(), backs = new Map(), portraits = new Map();

/** The full front of a card, as a canvas. Cached. */
export function cardFace(id) {
  if (faces.has(id)) return faces.get(id);
  const card = CARD[id], L = landOf(card.landscape), c = canvas(FACE_W, FACE_H), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const W = FACE_W, H = FACE_H;
  g.fillStyle = INK; rr(g, 0, 0, W, H, 46); g.fill();
  g.fillStyle = L.color; rr(g, 7, 7, W - 14, H - 14, 40); g.fill();
  // stitched edge
  g.save(); g.setLineDash([14, 11]); g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,250,240,.75)'; rr(g, 18, 18, W - 36, H - 36, 30); g.stroke(); g.restore();
  // paper
  g.fillStyle = '#fff6e3'; wobbly(g, 32, 32, W - 64, H - 64, 24, id.length, 2.5); g.fill(); g.lineWidth = 4; g.strokeStyle = L.dark; g.stroke();
  // picture
  const px = 46, py = 108, pw = W - 92, ph = 330;
  g.save(); wobbly(g, px, py, pw, ph, 22, id.charCodeAt(1), 2.5); g.clip(); scenery(g, card.landscape, px, py, pw, ph);
  g.fillStyle = 'rgba(74,44,31,.2)'; g.beginPath(); g.ellipse(W / 2, py + ph - 26, 120, 17, 0, 0, 7); g.fill();
  g.drawImage(photograph(card), W / 2 - 170, py - 2, 340, 340);
  g.restore();
  wobbly(g, px, py, pw, ph, 22, id.charCodeAt(1), 2.5); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  // name
  g.textAlign = 'center'; let size = 42; do { g.font = `800 ${size}px ${FONT}`; size--; } while (g.measureText(card.name).width > W - 190);
  g.fillStyle = INK; g.fillText(card.name, W / 2 + 34, 86);
  // type ribbon
  const label = `${L.name}  ·  ${card.type[0].toUpperCase() + card.type.slice(1)}`;
  g.font = `700 25px ${FONT}`; const lw = g.measureText(label).width + 84;
  g.fillStyle = L.dark; g.strokeStyle = INK; g.lineWidth = 5; rr(g, W / 2 - lw / 2, py + ph - 20, lw, 44, 22); g.fill(); g.stroke();
  drawIcon(g, L.icon, W / 2 - lw / 2 + 28, py + ph + 2, 14); g.fillStyle = '#fffaf0'; g.fillText(label, W / 2 + 16, py + ph + 11);
  // text and flavour
  const flavour = () => { g.font = `italic 600 20px ${FONT}`; return wrap(g, card.flavour, W - (card.type === 'creature' ? 262 : 130)); };
  const fl = flavour(), foot = card.type === 'creature' ? 152 : 172;
  if (card.text) rulesText(g, card.text, 56, py + ph + 30, W - 112, foot + (fl.length > 1 ? 0 : 8));
  else { g.font = `italic 600 26px ${FONT}`; g.fillStyle = '#a08470'; g.fillText('No ability. Just vibes.', W / 2, py + ph + 118); }
  g.font = `italic 600 20px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#80604a';
  fl.forEach((t, i) => g.fillText(t, W / 2, H - 80 + (i - (fl.length - 1) / 2) * 23 + 8));
  // numbers
  badge(g, null, 68, 70, 44, '#f2a93b', card.cost);
  if (card.type === 'creature') { badge(g, 'atk', 78, H - 78, 42, '#e2614e', card.atk); badge(g, 'def', W - 78, H - 78, 42, '#5b93cf', card.def); }
  faces.set(id, c);
  return c;
}

export function cardBack() {
  if (backs.has('b')) return backs.get('b');
  const c = canvas(FACE_W, FACE_H), g = c.getContext('2d'), W = FACE_W, H = FACE_H;
  g.fillStyle = INK; rr(g, 0, 0, W, H, 46); g.fill();
  g.save(); rr(g, 7, 7, W - 14, H - 14, 40); g.clip();
  g.fillStyle = '#d9694f'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#e88a68'; for (let x = 0; x < W; x += 112) g.fillRect(x, 0, 56, H);
  g.fillStyle = 'rgba(255,240,214,.28)'; for (let y = 0; y < H; y += 112) g.fillRect(0, y, W, 56);
  g.restore();
  g.save(); g.setLineDash([14, 11]); g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = '#fff3dc'; rr(g, 26, 26, W - 52, H - 52, 28); g.stroke(); g.restore();
  g.fillStyle = '#fff3dc'; g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.arc(W / 2, H / 2, 168, 0, 7); g.fill(); g.stroke();
  g.save(); g.setLineDash([10, 9]); g.lineWidth = 4; g.strokeStyle = '#d9694f'; g.beginPath(); g.arc(W / 2, H / 2, 148, 0, 7); g.stroke(); g.restore();
  // a cheerful sun-bun
  g.fillStyle = '#f7c948'; g.strokeStyle = INK; g.lineWidth = 7;
  for (let i = 0; i < 10; i++) { g.save(); g.translate(W / 2, H / 2); g.rotate((i * Math.PI) / 5); g.beginPath(); g.ellipse(0, -96, 20, 30, 0, 0, 7); g.fill(); g.stroke(); g.restore(); }
  g.fillStyle = '#ffdf85'; g.beginPath(); g.arc(W / 2, H / 2, 82, 0, 7); g.fill(); g.stroke();
  g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + 28 * s, H / 2 - 10, 9, 13, 0, 0, 7); g.fill(); }
  g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(W / 2, H / 2 + 8, 24, .3, Math.PI - .3); g.stroke();
  g.fillStyle = '#f58f96'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + 52 * s, H / 2 + 14, 13, 8, 0, 0, 7); g.fill(); }
  [['drop', 88, 90], ['teapot', W - 88, 90], ['moon', 88, H - 90], ['cactus', W - 88, H - 90]].forEach(([n, x, y]) => drawIcon(g, n, x, y, 34));
  backs.set('b', c); return c;
}

/** Round hero portrait. */
export function heroPortrait(id) {
  if (portraits.has(id)) return portraits.get(id);
  const hero = HERO[id], c = canvas(300, 300), g = c.getContext('2d');
  g.save(); g.beginPath(); g.arc(150, 150, 142, 0, 7); g.clip();
  const bg = g.createRadialGradient(150, 120, 20, 150, 150, 160); bg.addColorStop(0, '#fff3d0'); bg.addColorStop(1, hero.art.c[1] === '#fdf3ea' ? '#bfe0d8' : '#f2c79a'); g.fillStyle = bg; g.fillRect(0, 0, 300, 300);
  g.drawImage(photograph(hero, -0.25, 1.18), -8, 4, 316, 316);
  g.restore(); g.lineWidth = 11; g.strokeStyle = INK; g.beginPath(); g.arc(150, 150, 143, 0, 7); g.stroke();
  portraits.set(id, c); return c;
}

/** Copies a cached canvas into a DOM canvas of the given pixel width. */
export function copyTo(target, src, width) {
  const k = Math.min(1, width / src.width); target.width = Math.round(src.width * k); target.height = Math.round(src.height * k);
  const g = target.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, target.width, target.height); return target;
}

// ------------------------------------------------------------------ textures
const tex = new Map(); let aniso = 4;
export const setAnisotropy = (n) => { aniso = n; };
function texture(key, make) {
  if (!tex.has(key)) { const t = new THREE.CanvasTexture(make()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; tex.set(key, t); }
  return tex.get(key);
}
export const faceTexture = (id) => texture('f' + id, () => cardFace(id));
export const backTexture = () => texture('back', cardBack);
/** Frees textures and canvases for cards no longer on screen. */
export function trimFaces(keep) {
  for (const [k, t] of tex) if (k[0] === 'f' && !keep.has(k.slice(1))) { t.dispose(); tex.delete(k); }
  for (const id of faces.keys()) if (!keep.has(id)) faces.delete(id);
}
