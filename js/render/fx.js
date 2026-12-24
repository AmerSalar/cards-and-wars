// Soft particles, floating numbers and small icon sprites.
import * as THREE from 'three';
import { drawIcon, FONT } from './cardface.js';

const INK = '#4a2c1f';
const cache = new Map();
function sprite(key, w, h, draw) {
  if (!cache.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t);
  }
  return cache.get(key);
}
const star = (g, x, y, r, n = 5, q = 0.5) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, k = i % 2 ? r * q : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); };

/** A round number badge: kind is 'atk' or 'def', tone 'base', 'up' or 'down'. */
export const badgeTexture = (kind, n, tone) => sprite(`${kind}${n}${tone}`, 128, 128, (g) => {
  g.lineWidth = 8; g.strokeStyle = INK; g.lineJoin = 'round'; g.fillStyle = { atk: '#e2614e', def: '#5b93cf', cost: '#f2a93b' }[kind];
  if (kind === 'atk') { star(g, 64, 64, 60, 8, 0.78); } else if (kind === 'cost') { g.beginPath(); g.arc(64, 64, 58, 0, 7); } else { g.beginPath(); g.moveTo(64, 6); g.quadraticCurveTo(92, 20, 116, 20); g.quadraticCurveTo(122, 92, 64, 122); g.quadraticCurveTo(6, 92, 12, 20); g.quadraticCurveTo(36, 20, 64, 6); }
  g.fill(); g.stroke();
  g.font = `800 ${String(n).length > 1 ? 60 : 72}px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 12; g.strokeText(n, 64, 88);
  g.fillStyle = tone === 'up' ? '#c9ff9e' : tone === 'down' ? '#ffd166' : '#fffaf0'; g.fillText(n, 64, 88);
});
export const statusTexture = (kind) => sprite('st' + kind, 128, 128, (g) => {
  g.lineWidth = 8; g.strokeStyle = INK; g.lineJoin = g.lineCap = 'round';
  const disc = (c) => { g.fillStyle = c; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.stroke(); };
  if (kind === 'stuck') { disc('#eda23c'); drawIcon(g, 'drop', 64, 64, 38, '#ffe3a6'); }
  if (kind === 'boing') { disc('#82bf6e'); g.lineWidth = 10; g.strokeStyle = '#fffaf0'; g.beginPath(); g.moveTo(42, 96); for (let i = 0; i < 5; i++) g.lineTo(i % 2 ? 42 : 86, 84 - i * 13); g.stroke(); g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(64, 10); g.lineTo(88, 38); g.lineTo(40, 38); g.fill(); }
  if (kind === 'zzz') { g.font = `800 60px ${FONT}`; g.lineWidth = 12; g.fillStyle = '#d6ebff'; for (const [x, y, s] of [[20, 110, 46], [54, 78, 58], [92, 44, 40]]) { g.font = `800 ${s}px ${FONT}`; g.strokeText('z', x, y); g.fillText('z', x, y); } }
  if (kind === 'target') { g.fillStyle = '#fffaf0'; g.beginPath(); g.moveTo(64, 118); g.lineTo(18, 58); g.lineTo(44, 58); g.lineTo(44, 12); g.lineTo(84, 12); g.lineTo(84, 58); g.lineTo(110, 58); g.closePath(); g.fill(); g.stroke(); }
});
const floatTexture = (text, color) => sprite('fl' + text + color, 256, 128, (g) => {
  let size = 84; do { g.font = `800 ${size}px ${FONT}`; size -= 4; } while (g.measureText(text).width > 228);
  g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = INK; g.strokeText(text, 128, 90); g.fillStyle = color; g.fillText(text, 128, 90);
});
const bitTexture = (kind) => sprite('bit' + kind, 64, 64, (g) => {
  g.lineWidth = 5; g.strokeStyle = INK; g.lineJoin = 'round';
  if (kind === 'puff') { const r = g.createRadialGradient(32, 32, 4, 32, 32, 30); r.addColorStop(0, 'rgba(255,248,232,.95)'); r.addColorStop(1, 'rgba(255,248,232,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  if (kind === 'star') { star(g, 32, 34, 27); g.fillStyle = '#f7c948'; g.fill(); g.stroke(); }
  if (kind === 'heart') { g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(4, 36, 4, 10, 20, 10); g.bezierCurveTo(28, 10, 32, 18, 32, 20); g.bezierCurveTo(32, 18, 36, 10, 44, 10); g.bezierCurveTo(60, 10, 60, 36, 32, 56); g.fillStyle = '#f58f96'; g.fill(); g.stroke(); }
  if (kind === 'crumb') { g.beginPath(); g.roundRect(14, 16, 36, 32, 11); g.fillStyle = '#e6bc7e'; g.fill(); g.stroke(); }
  if (kind === 'goo') { g.beginPath(); g.arc(32, 34, 22, 0, 7); g.fillStyle = '#eda23c'; g.fill(); g.stroke(); }
  if (kind === 'spark') { star(g, 32, 32, 28, 4, 0.36); g.fillStyle = '#b4f4ea'; g.fill(); g.stroke(); }
});

export class Effects {
  constructor(scene) { this.scene = scene; this.live = []; this.pool = []; this.amount = 1; }
  take(map) {
    const s = this.pool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    s.material.map = map; s.material.opacity = 1; s.material.rotation = 0; s.material.needsUpdate = true; s.visible = true; s.renderOrder = 30; this.scene.add(s); return s;
  }
  burst(pos, kind, n = 8, power = 1) {
    for (let i = 0; i < Math.ceil(n * this.amount); i++) {
      const s = this.take(bitTexture(kind)), a = Math.random() * 6.28, v = (0.8 + Math.random()) * power * 1.5, size = (kind === 'puff' ? 0.9 : 0.34) * (0.7 + Math.random() * 0.6);
      s.position.copy(pos); s.scale.set(size, size, 1);
      this.live.push({ s, size, vx: Math.cos(a) * v, vy: (1.4 + Math.random() * 1.8) * power * (kind === 'puff' ? 0.4 : 1), vz: Math.sin(a) * v, g: kind === 'puff' || kind === 'heart' ? 0 : 5.5, life: 0, max: 0.6 + Math.random() * 0.4, spin: (Math.random() - 0.5) * 6 });
    }
  }
  float(pos, text, color, big = 1) {
    const s = this.take(floatTexture(text, color)); s.position.copy(pos); s.renderOrder = 40;
    this.live.push({ s, size: 1.5 * big, wide: 2, vx: 0, vy: 0.9, vz: 0, g: 0, life: 0, max: 1.15, spin: 0, pop: true });
  }
  update(dt) {
    this.live = this.live.filter((p) => {
      p.life += dt; const k = p.life / p.max;
      if (k >= 1) { p.s.removeFromParent(); this.pool.push(p.s); return false; }
      p.vy -= p.g * dt; p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      const grow = p.pop ? Math.min(1, p.life * 7) * (1 + 0.35 * Math.max(0, 1 - p.life * 5)) : 1 - k * 0.45;
      p.s.scale.set(p.size * grow * (p.wide ? 1 : 1), (p.size * grow) / (p.wide || 1), 1);
      p.s.material.rotation += p.spin * dt; p.s.material.opacity = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      return true;
    });
  }
  clear() { for (const p of this.live) { p.s.removeFromParent(); this.pool.push(p.s); } this.live = []; }
}
