// Draws the match: lanes, creatures, buildings and both hands. It never decides
// anything. The match screen feeds it engine events one at a time and then calls
// sync() with the true state, so the picture can never drift away from the rules.
import * as THREE from 'three';
import { buildWorld, buildTile } from './world.js';
import { Figure } from './figure.js';
import { Effects, badgeTexture, statusTexture } from './fx.js';
import { faceTexture, backTexture, setAnisotropy, FACE_H, FACE_W } from './cardface.js';
import { tween, wait, runTweens, ease, lerp } from './tween.js';
import { CARD } from '../data/cards.js';
import { HERO } from '../data/heroes.js';
import { boingOf } from '../engine/game.js';

const RATIO = FACE_H / FACE_W;
const laneX = (l) => (l - 1.5) * 2.78;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ card meshes
let cardGeo = null;
function cardGeometry() {
  if (cardGeo) return cardGeo;
  const s = new THREE.Shape(), w = 0.5, h = RATIO / 2, r = 0.082, T = 0.016;
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const face = new THREE.ShapeGeometry(s, 6), p = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) / RATIO + 0.5);
  const front = face.clone().translate(0, 0, T), back = face.clone().rotateY(Math.PI).translate(0, 0, -T);
  const edge = new THREE.ExtrudeGeometry(s, { depth: T * 2 - 0.002, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -T + 0.001);
  return (cardGeo = { front, back, edge, glow: new THREE.ShapeGeometry(s, 6) });
}
let edgeMat = null;
export function makeCard(id) {
  const G = cardGeometry(), g = new THREE.Group();
  edgeMat ||= new THREE.MeshBasicMaterial({ color: '#f3dcb8' });
  const front = new THREE.Mesh(G.front, new THREE.MeshBasicMaterial({ map: id ? faceTexture(id) : backTexture() }));
  g.add(front, new THREE.Mesh(G.back, new THREE.MeshBasicMaterial({ map: backTexture() })), new THREE.Mesh(G.edge, edgeMat));
  g.userData = { front, id };
  return g;
}
function dropCard(g) { g.removeFromParent(); g.children.forEach((c) => { if (c.material !== edgeMat) c.material.dispose(); }); }

const roundedFrame = (w, d, t) => {
  const mk = (W, D, r) => { const s = new THREE.Shape(), x = W / 2, z = D / 2; s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r); s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z); s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z); return s; };
  const s = mk(w, d, 0.3); s.holes.push(mk(w - t * 2, d - t * 2, 0.2)); return new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2);
};

export class Board {
  constructor(canvasEl, settings) {
    this.canvas = canvasEl; this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(36, 1, 0.3, 260);
    this.handScene = new THREE.Scene(); this.handCam = new THREE.PerspectiveCamera(30, 1, 10, 5000);
    this.world = buildWorld(this.scene);
    this.fx = new Effects(this.scene);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.slots = [0, 1].map(() => [0, 1, 2, 3].map(() => ({ tile: null, land: null, cr: null, bl: null })));
    this.me = 0; this.hand = []; this.theirs = []; this.flying = null; this.shakeAmt = 0; this.t = 0; this.mode = 'off'; this.hover = null; this.selected = null; this.drag = null; this.heroFig = null;
    this.covered = false; this.skipped = 0; this.slow = 0; this.stage = []; this.view = null; this.margins = { side: 200, top: 0 };
    this.ray = new THREE.Raycaster();
    this.boxes = new THREE.Group(); this.boxes.visible = false; this.scene.add(this.boxes);
    this.marks = [0, 1].map((side) => [0, 1, 2, 3].map((lane) => {
      const sg = side === 0 ? 1 : -1;
      const add = (slot, w, h, d, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(laneX(lane), h / 2, z * sg); m.userData = { rel: side, lane, slot }; this.boxes.add(m); };
      add('cr', 2.5, 1.7, 2.2, 1.35); add('bl', 2.5, 1.2, 1.9, 3.5);
      const frame = new THREE.Mesh(roundedFrame(2.66, 4.48, 0.15), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); frame.position.set(laneX(lane), 0.24, 2.4 * sg); frame.visible = false; frame.renderOrder = 5; this.scene.add(frame);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.12, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); ring.visible = false; ring.renderOrder = 6; this.scene.add(ring);
      const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: statusTexture('target'), depthTest: false })); arrow.scale.setScalar(0.75); arrow.visible = false; arrow.renderOrder = 35; this.scene.add(arrow);
      return { frame, ring, arrow };
    }));
    this.boxes.updateMatrixWorld(true);
    this.applySettings();
    this.resize();
    this.clock = performance.now();
    this.fpsAvg = 60;
    const loop = (now) => { requestAnimationFrame(loop); if (this.covered && ++this.skipped % 4) return; const dt = Math.min(0.05, (now - this.clock) / 1000); this.clock = now; if (this.mode !== 'off') { this.frame(dt); this.watchSpeed(dt); } };
    requestAnimationFrame(loop);
    addEventListener('resize', () => this.resize());
  }

  /** In "auto" quality, a phone or laptop that struggles gets a lighter picture. */
  watchSpeed(dt) {
    if (this.settings.quality !== 'auto' || this.covered || document.hidden || this.lighter >= 2) return;
    this.slow = dt > 1 / 32 ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    if (this.slow > 3) { this.slow = 0; this.lighter = (this.lighter || 0) + 1; this.applySettings(); }
  }
  get calm() { return this.settings.reducedMotion; }
  get pace() { return this.calm ? 0.6 : 1; }

  applySettings() {
    const q = this.settings.quality, touch = matchMedia('(pointer: coarse)').matches;
    const level = q === 'auto' ? ['high', 'medium', 'low'][Math.min(2, (touch ? 1 : 0) + (this.lighter || 0))] : q;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, { low: 1, medium: 1.5, high: 2 }[level]));
    this.renderer.shadowMap.enabled = level !== 'low';
    this.world.sun.castShadow = level !== 'low';
    this.fx.amount = this.calm ? 0.35 : { low: 0.5, medium: 0.8, high: 1 }[level];
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    this.w = w; this.h = h; this.renderer.setSize(w, h, false);
    this.compact = h < 520;
    this.cardW = this.compact ? Math.min(94, h * 0.235) : Math.min(148, h * 0.165);
    this.margins.side = this.compact ? 176 : Math.min(290, w * 0.24);
    this.handCam.aspect = w / h; this.handCam.position.z = h / 2 / Math.tan((15 * Math.PI) / 180); this.handCam.updateProjectionMatrix();
    this.fitCamera();
  }

  /** Finds the closest camera position that keeps all lanes clear of the hand. */
  fitCamera() {
    const cam = this.camera, aspect = this.w / this.h; cam.aspect = aspect; cam.fov = 36; cam.updateProjectionMatrix();
    const pitch = ((this.compact ? 57 : 52) * Math.PI) / 180, dir = V(0, Math.sin(pitch), Math.cos(pitch));
    const low = -1 + 2 * (this.compact ? 0.2 : 0.2), high = this.compact ? 0.97 : 0.93;
    const pts = { top: this.compact ? V(0, 1.4, -4.4) : V(0, 1.7, -5.0), near: V(5.7, 0, 4.6), far: V(5.7, 1.2, -4.4) }, side = Math.max(0.5, 1 - (this.compact ? 0.06 : 0.16));
    const put = (D, z) => { cam.position.copy(dir).multiplyScalar(D).add(V(0, 0, z)); cam.lookAt(0, 0, z); cam.updateMatrixWorld(); };
    let D = 10, z = 0;
    for (; D < 60; D += 0.25) {
      let a = -6, b = 10;
      for (let i = 0; i < 18; i++) { z = (a + b) / 2; put(D, z); if (pts.near.clone().project(cam).y < low) a = z; else b = z; }
      if (pts.top.clone().project(cam).y <= high && pts.near.clone().project(cam).x <= side) break;
    }
    this.home = { pos: cam.position.clone(), look: V(0, 0, z) };
    this.badgeScale = Math.max(0.78, (31 / this.h) * D * 0.65);
  }

  // ---------------------------------------------------------------- frame
  frame(dt) {
    this.t += dt; const t = this.t;
    runTweens(dt);
    this.world.update(t, dt, this.calm);
    for (const row of this.slots) for (const s of row) {
      if (s.cr) this.tickCreature(s.cr, t, dt);
      if (s.bl) s.bl.fig.update(t, dt, true);
    }
    for (const f of this.stage) { f.lift = Math.max(0, Math.sin(t * 3 + f.phase)) * 0.22 * (this.calm ? 0.2 : 1); f.squash = -Math.max(0, -Math.sin(t * 3 + f.phase)) * 0.08; f.update(t, dt, this.calm); }
    if (this.heroFig) this.heroFig.update(t, dt, this.calm);
    this.fx.update(dt);
    this.moveCamera(t, dt);
    if (this.mode === 'match') { this.layoutHands(dt); this.pulseMarks(t); }
    this.renderer.clear(); this.renderer.render(this.scene, this.camera);
    if (this.mode === 'match') { this.renderer.clearDepth(); this.renderer.render(this.handScene, this.handCam); }
    this.fpsAvg += (1 / Math.max(dt, 0.001) - this.fpsAvg) * 0.03;
  }

  moveCamera(t, dt) {
    const c = this.camera, k = this.calm ? 0 : 1;
    if (this.mode === 'match') {
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.4);
      const s = this.shakeAmt * k * 0.35;
      c.position.set(this.home.pos.x + Math.sin(t * 0.35) * 0.12 * k + Math.sin(t * 53) * s, this.home.pos.y + Math.sin(t * 47) * s, this.home.pos.z);
      c.lookAt(this.home.look.x + Math.sin(t * 0.35) * 0.05 * k, 0, this.home.look.z);
    } else {
      const wide = this.w / this.h, a = Math.sin(t * 0.09 * (k || 0.2)) * 0.22;
      const R = wide > 1.9 ? 14.5 : 16.5;
      c.position.set(Math.sin(a) * R, 5.3 + Math.sin(t * 0.2) * 0.25 * k, Math.cos(a) * R);
      // The menu sits on the left, so the table is shown right of centre.
      const right = V(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(wide > 1 ? -2.7 : 0);
      c.lookAt(right.x, 2.4, right.z);
    }
  }

  tickCreature(c, t, dt) {
    c.fig.sleepy = c.tired ? 1 : 0;
    c.fig.update(t, dt, this.calm);
    const p = c.fig.root.position, b = this.badgeScale;
    const rowSign = p.z >= 0 ? 1 : -1;
    const zf = p.z + 0.85 + (rowSign < 0 ? 0.1 : 0);
    c.atk.position.set(p.x - 0.78, 0.35, zf); c.def.position.set(p.x + 0.78, 0.35, zf);
    for (const s of [c.atk, c.def]) { s.userData.pop = Math.max(0, (s.userData.pop || 0) - dt * 3); s.scale.setScalar(b * (1 + s.userData.pop * 0.6)); }
    const top = 1.55;
    c.zzz.visible = c.tired; c.zzz.position.set(p.x + 1.0, top - 0.15 + Math.sin(t * 2) * 0.08, p.z); c.zzz.scale.setScalar(b * 0.75);
    c.boing.visible = !!c.canBoing; c.boing.position.set(p.x + 0.98, top - 0.2 + Math.abs(Math.sin(t * 3.2)) * 0.16, p.z); c.boing.scale.setScalar(b * 0.92);
    c.goo.visible = c.stuck; c.goo.position.set(p.x, 0.27, p.z); c.gooIcon.visible = c.stuck; c.gooIcon.position.set(p.x - 0.98, top - 0.2, p.z); c.gooIcon.scale.setScalar(b * 0.8);
    c.bubble.visible = c.cosy; c.bubble.position.set(p.x, 0.95 * c.fig.base + 0.15, p.z); c.bubble.scale.setScalar(1.28 * c.fig.base + Math.sin(t * 2) * 0.03);
  }

  // ---------------------------------------------------------------- hands (in screen pixels)
  layoutHands(dt) {
    const n = this.hand.length, cw = this.cardW, ch = cw * RATIO, k = 1 - Math.exp(-dt * 11);
    const room = Math.max(cw * 2.2, this.w - this.margins.side * 2);
    const gap = Math.min(cw * 0.9, (room - cw) / Math.max(1, n - 1));
    this.hand.forEach((c, i) => {
      const u = i - (n - 1) / 2, on = this.selected === c.u, over = this.hover === c.u && !this.drag;
      let x = u * gap, y = -this.h / 2 + ch * (this.compact ? 0.24 : 0.36) - Math.abs(u) ** 1.7 * (this.compact ? 1.2 : 2.6), rz = -u * 0.035, s = cw, z = i * 1.5;
      if (on || over) { y = -this.h / 2 + ch * (this.compact ? 0.56 : 0.6); rz = 0; s = cw * (this.compact ? 1.12 : 1.18); z = 60; }
      if (this.drag?.u === c.u) { x = this.drag.x - this.w / 2; y = this.h / 2 - this.drag.y; rz = 0; s = cw * 0.8; z = 90; }
      if (c.hidden) { y -= ch; }
      const m = c.mesh, q = this.drag?.u === c.u ? 1 - Math.exp(-dt * 30) : k;
      m.position.x = lerp(m.position.x, x, q); m.position.y = lerp(m.position.y, y, q); m.position.z = z;
      m.rotation.z = lerp(m.rotation.z, rz, k); m.rotation.y = lerp(m.rotation.y, 0, k * 0.7);
      m.scale.setScalar(lerp(m.scale.x, s, q));
      m.userData.front.material.color.setScalar(lerp(m.userData.front.material.color.r, c.live || on ? 1 : 0.72, k));
      c.glow.visible = c.live && !c.hidden; c.glow.material.opacity = (on ? 1 : 0.75) + Math.sin(this.t * 4) * 0.15; c.glow.material.color.set(on ? '#fff3a8' : '#a8f07c');
    });
    const tn = this.theirs.length, tw = cw * (this.compact ? 0.42 : 0.5), tg = Math.min(tw * 0.62, 260 / Math.max(1, tn));
    this.theirs.forEach((c, i) => {
      const u = i - (tn - 1) / 2, m = c.mesh;
      m.position.x = lerp(m.position.x, u * tg + (this.compact ? 0 : this.w * 0.19), k); m.position.y = lerp(m.position.y, this.h / 2 - tw * (this.compact ? 0.1 : 0.22) + Math.abs(u) ** 1.7, k); m.position.z = i; m.rotation.z = lerp(m.rotation.z, Math.PI + u * 0.05, k); m.scale.setScalar(tw);
    });
  }
  addHand(u, id, at) {
    const mesh = makeCard(id), G = cardGeometry();
    const glow = new THREE.Mesh(G.glow, new THREE.MeshBasicMaterial({ color: '#a8f07c', transparent: true, opacity: 0.8 })); glow.scale.set(1.07, 1.05, 1); glow.position.z = -0.03; mesh.add(glow); glow.visible = false;
    mesh.position.copy(at || V(this.w / 2 + 80, -this.h * 0.1, 0)); mesh.rotation.y = at ? 0 : Math.PI; mesh.scale.setScalar(this.cardW);
    this.handScene.add(mesh); const c = { u, id, mesh, glow, live: false }; this.hand.push(c); return c;
  }
  addTheirs(at) { const mesh = makeCard(null); mesh.position.copy(at || V(this.w / 2 + 60, this.h * 0.2, 0)); mesh.scale.setScalar(this.cardW * 0.5); this.handScene.add(mesh); this.theirs.push({ mesh }); }
  hitHand(x, y) {
    const px = x - this.w / 2, py = this.h / 2 - y; let best = null;
    for (const c of this.hand) {
      if (c.hidden) continue;
      const m = c.mesh, s = m.scale.x, dx = px - m.position.x, dy = py - m.position.y, a = -m.rotation.z, rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(rx) < s / 2 && Math.abs(ry) < (s * RATIO) / 2 && (!best || m.position.z >= best.mesh.position.z)) best = c;
    }
    return best;
  }
  hitSlot(x, y) {
    this.ray.setFromCamera(new THREE.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera);
    const h = this.ray.intersectObjects(this.boxes.children, false)[0];
    if (!h) return null;
    const { rel, lane, slot } = h.object.userData;
    return { side: rel === 0 ? this.me : 1 - this.me, lane, slot };
  }
  /** Screen position of a slot, used by the tutorial pointer and by tests. */
  slotPoint(side, lane, slot = 'cr') { const p = this.at(side, lane, slot).setY(slot === 'cr' ? 0.8 : 0.6).project(this.camera); return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h }; }
  handPoint(u) { const c = this.hand.find((h) => h.u === u); return c && { x: c.mesh.position.x + this.w / 2, y: Math.min(this.h - 12, this.h / 2 - c.mesh.position.y - this.cardW * 0.25) }; }

  // ---------------------------------------------------------------- highlights
  /** list: [{ side, lane, slot: 'tile' | 'cr' | 'bl', tone }] */
  highlight(list) {
    for (const row of this.marks) for (const m of row) { m.frame.visible = m.ring.visible = m.arrow.visible = false; }
    for (const h of list) {
      const m = this.marks[h.side === this.me ? 0 : 1][h.lane], c = { place: '#c4ff8f', foe: '#ff7d5e', ally: '#8fd8ff', hint: '#ffe37a' }[h.tone || 'place'];
      if (h.slot === 'tile') { m.frame.visible = true; m.frame.material.color.set(c); } else {
        const p = this.at(h.side, h.lane, h.slot); m.ring.visible = m.arrow.visible = true; m.ring.position.set(p.x, 0.29, p.z); m.ring.material.color.set(c); m.arrow.material.color.set(c); m.arrow.userData.base = h.slot === 'cr' ? 2.7 : 2.0; m.arrow.position.set(p.x, m.arrow.userData.base, p.z);
      }
    }
  }
  pulseMarks(t) {
    const a = 0.72 + Math.sin(t * 5) * 0.25;
    for (const row of this.marks) for (const m of row) {
      m.frame.material.opacity = m.ring.material.opacity = a;
      if (m.arrow.visible) m.arrow.position.y = m.arrow.userData.base + Math.abs(Math.sin(t * 4)) * 0.25;
    }
  }

  // ---------------------------------------------------------------- pieces on the table
  sign(side) { return side === this.me ? 1 : -1; }
  at(side, lane, slot) { return V(laneX(lane), 0.22, (slot === 'bl' ? 3.42 : 1.42) * this.sign(side)); }
  heroAt(side) { return side === this.me ? V(0, 0.6, 6.0) : V(0, 0.9, -5.65); }

  addCreature(side, lane, d) {
    const fig = new Figure(CARD[d.c]), sg = this.sign(side), pos = this.at(side, lane, 'cr');
    fig.root.position.copy(pos); fig.root.scale.setScalar(0.94); fig.root.rotation.y = sg > 0 ? 0.42 : -0.3; fig.home = pos.clone(); fig.turn = fig.root.rotation.y;
    fig.root.rotation.x = -0.36; // lean back a little so faces are visible from above
    this.root.add(fig.root);
    const spr = (map, order = 20) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })); s.renderOrder = order; this.root.add(s); return s; };
    const goo = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10).scale(1.12, 0.1, 0.95), new THREE.MeshToonMaterial({ color: '#eda23c' })); this.root.add(goo);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), new THREE.MeshBasicMaterial({ color: '#fff0c9', transparent: true, opacity: 0.24, depthWrite: false })); bubble.renderOrder = 12; this.root.add(bubble);
    const c = { c: d.c, fig, atk: spr(null), def: spr(null), zzz: spr(statusTexture('zzz')), boing: spr(statusTexture('boing'), 22), gooIcon: spr(statusTexture('stuck')), goo, bubble, tired: true, stuck: false, cosy: false, canBoing: false, card: null, n: {} };
    this.slots[side][lane].cr = c; this.setStats(c, d.atk, d.hp, d.max);
    return c;
  }
  setStats(c, atk, hp, max) {
    const base = CARD[c.c], set = (s, kind, v, tone) => { const key = v + tone; if (c.n[kind] === key) return; if (c.n[kind]) s.userData.pop = 1; c.n[kind] = key; s.material.map = badgeTexture(kind, v, tone); s.material.needsUpdate = true; };
    set(c.atk, 'atk', atk, atk > base.atk ? 'up' : atk < base.atk ? 'down' : 'base');
    set(c.def, 'def', hp, hp < max ? 'down' : max > base.def ? 'up' : 'base');
    Object.assign(c, { hp, max, atkN: atk });
  }
  layCard(c, side, lane) { const m = makeCard(c.c); m.rotation.x = -Math.PI / 2; m.scale.setScalar(1.62); m.position.copy(this.at(side, lane, 'cr')).setY(0.235); this.root.add(m); c.card = m; }
  removeCreature(side, lane) {
    const s = this.slots[side][lane], c = s.cr; if (!c) return; s.cr = null;
    c.fig.dispose(); for (const x of [c.atk, c.def, c.zzz, c.boing, c.gooIcon, c.goo, c.bubble]) { x.removeFromParent(); x.material.dispose(); } c.goo.geometry.dispose(); c.bubble.geometry.dispose(); if (c.card) dropCard(c.card);
  }
  addBuilding(side, lane, id) {
    const fig = new Figure(CARD[id]); fig.root.position.copy(this.at(side, lane, 'bl')); fig.root.scale.setScalar(0.7); fig.root.rotation.y = this.sign(side) > 0 ? 0.25 : -0.2; this.root.add(fig.root);
    return (this.slots[side][lane].bl = { c: id, fig });
  }
  removeBuilding(side, lane) { const s = this.slots[side][lane]; if (s.bl) { s.bl.fig.dispose(); s.bl = null; } }

  clearMatch() {
    for (const side of [0, 1]) for (let l = 0; l < 4; l++) { this.removeCreature(side, l); this.removeBuilding(side, l); const s = this.slots[side][l]; s.tile?.removeFromParent(); s.tile = s.land = null; }
    for (const c of this.hand) dropCard(c.mesh); for (const c of this.theirs) dropCard(c.mesh); this.hand = []; this.theirs = [];
    if (this.flying) { dropCard(this.flying); this.flying = null; }
    this.heroFig?.dispose(); this.heroFig = null; this.stage.forEach((f) => f.dispose()); this.stage = []; this.fx.clear(); this.highlight([]);
    this.view = null; this.selected = this.hover = this.drag = null;
  }
  setTiles(view) {
    for (const side of [0, 1]) view.p[side].lanes.forEach((land, l) => {
      const s = this.slots[side][l]; if (s.land === land) return;
      s.tile?.removeFromParent(); s.land = land; s.tile = buildTile(land); s.tile.position.set(laneX(l), 0, 2.4 * this.sign(side)); if (this.sign(side) < 0) s.tile.rotation.y = Math.PI; this.root.add(s.tile);
    });
  }

  /** Shows the menu scene with a few creatures dancing on the table. */
  showMenu(ids, lands = ['swamp', 'meadow', 'woods', 'desert']) {
    this.clearMatch(); this.mode = 'menu'; this.me = 0;
    this.setTiles({ p: [{ lanes: lands }, { lanes: ['peaks', 'desert', 'swamp', 'peaks'] }] });
    ids.forEach((id, i) => { const f = new Figure(CARD[id]), front = i < 4; f.root.position.set(laneX(i % 4), 0.22, front ? 2.0 : -1.8); f.root.rotation.y = -0.25; f.root.scale.setScalar(1.12); this.root.add(f.root); this.stage.push(f); });
  }

  /** Makes the picture match the view exactly. */
  sync(view) {
    if (this.mode !== 'match' || !this.view) { this.clearMatch(); this.mode = 'match'; }
    this.me = view.me; this.view = view; this.setTiles(view);
    const foeHero = view.p[1 - view.me].hero;
    if (this.heroFig?.card.id !== foeHero) { this.heroFig?.dispose(); this.heroFig = new Figure(HERO[foeHero]); this.heroFig.root.position.set(0, 0.05, -5.3); this.heroFig.root.rotation.x = -0.3; this.heroFig.root.scale.setScalar(0.85); this.heroFig.root.visible = !this.compact; this.root.add(this.heroFig.root); }
    for (const side of [0, 1]) for (let l = 0; l < 4; l++) {
      const s = this.slots[side][l], d = view.p[side].cr[l], b = view.p[side].bl[l];
      if (s.cr && s.cr.c !== d?.c) this.removeCreature(side, l);
      if (d) {
        const c = s.cr || this.addCreature(side, l, d); if (!c.card) this.layCard(c, side, l);
        this.setStats(c, d.atk, d.hp, d.max); c.tired = d.tired && !d.woken && !CARD[d.c].effects.some((e) => e.st === 'quick'); c.stuck = d.stuck; c.cosy = d.cosy;
        c.canBoing = side === view.me && view.legal.some((i) => i.type === 'boing' && i.lane === l);
        c.fig.root.position.copy(this.at(side, l, 'cr')); c.fig.root.rotation.y = c.fig.turn; c.fig.grow = 1; c.fig.lift = c.fig.squash = c.fig.lean = c.fig.shake = 0; c.card.position.copy(this.at(side, l, 'cr')).setY(0.235);
      }
      if (s.bl && s.bl.c !== b?.c) this.removeBuilding(side, l);
      if (b) { const x = s.bl || this.addBuilding(side, l, b.c); x.fig.grow = 1; x.fig.lift = x.fig.squash = 0; }
    }
    const mine = view.p[view.me].hand, playable = new Set(view.legal.filter((i) => i.type === 'playCard').map((i) => i.handId));
    for (const c of [...this.hand]) if (!mine.some((h) => h.u === c.u && h.c === c.id)) { dropCard(c.mesh); this.hand.splice(this.hand.indexOf(c), 1); }
    for (const h of mine) if (!this.hand.some((c) => c.u === h.u)) this.addHand(h.u, h.c);
    this.hand.sort((a, b) => mine.findIndex((h) => h.u === a.u) - mine.findIndex((h) => h.u === b.u));
    for (const c of this.hand) {
      c.live = playable.has(c.u); c.hidden = false;
      const cost = mine.find((h) => h.u === c.u).cost, off = cost !== CARD[c.id].cost;
      if (off && !c.tag) { c.tag = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshBasicMaterial({ transparent: true })); c.tag.position.set(-0.38, RATIO / 2 - 0.125, 0.03); c.mesh.add(c.tag); }
      if (c.tag) { c.tag.visible = off; if (off) { c.tag.material.map = badgeTexture('cost', cost, 'up'); c.tag.material.needsUpdate = true; } }
    }
    const n = view.p[1 - view.me].handCount; while (this.theirs.length < n) this.addTheirs(); while (this.theirs.length > n) dropCard(this.theirs.pop().mesh);
    if (this.flying) { dropCard(this.flying); this.flying = null; }
  }

  // ---------------------------------------------------------------- event animations
  fromHand(px, py) { // a world point that appears at the given overlay position
    const v = V(px / (this.w / 2), py / (this.h / 2), 0.5).unproject(this.camera), d = v.sub(this.camera.position).normalize();
    return this.camera.position.clone().addScaledVector(d, 7);
  }
  async play(ev, sound = () => {}) {
    const p = this.pace, mine = ev.side === this.me, slot = ev.lane != null && ev.side != null ? this.slots[ev.side][ev.lane] : null, c = slot?.cr;
    switch (ev.e) {
      case 'draw':
        sound('draw'); if (mine) this.addHand(ev.u, ev.c); else this.addTheirs(); return wait(0.16 * p);
      case 'mulligan': if (ev.redraw) { for (const h of mine ? this.hand : this.theirs) dropCard(h.mesh); if (mine) this.hand = []; else this.theirs = []; sound('shuffle'); return wait(0.3 * p); } return;
      case 'cardPlayed': return this.animCard(ev, sound);
      case 'called': sound('pop'); return wait(0.1);
      case 'spellDone': return;
      case 'enter': return this.animEnter(ev, sound);
      case 'leave': return this.animLeave(ev, sound);
      case 'attack': {
        if (!c) return; const f = c.fig, sg = this.sign(ev.side), from = f.root.position.clone(), to = from.clone(); to.z -= sg * (ev.direct ? 3.4 : 1.55); c.card && (c.card.visible = true);
        sound('swish');
        await tween(0.16 * p, (k) => { f.squash = -0.2 * k; f.root.position.z = from.z + sg * 0.35 * k; f.root.rotation.y = lerp(f.turn, sg > 0 ? Math.PI * 0.86 : 0, k); });
        const z0 = f.root.position.z;
        await tween(0.17 * p, (k) => { f.squash = -0.2 + 0.45 * k; f.root.position.z = lerp(z0, to.z, k); f.lift = Math.sin(k * Math.PI) * 0.7; }, ease.in);
        this.fx.burst(V(to.x, 0.9, to.z - sg * 0.6), 'star', 5);
        tween(0.36, (k) => { f.squash = 0.25 * (1 - k); f.root.position.lerpVectors(to, from, k); f.lift = Math.sin(k * Math.PI) * 0.4; f.root.rotation.y = lerp(sg > 0 ? Math.PI * 0.86 : 0, f.turn, k); }, ease.inOut);
        return;
      }
      case 'damage': {
        if (!c) return; const pos = c.fig.root.position.clone().setY(1.6);
        this.fx.float(pos, ev.n ? `−${ev.n}` : 'Tough!', ev.n ? '#ff8f74' : '#d6ebff'); if (ev.n) { c.fig.flash = 1; this.fx.burst(pos.setY(0.9), 'crumb', 6); sound('hit'); } else sound('clink');
        this.setStats(c, c.atkN, ev.hp, c.max); tween(0.3, (k) => { c.fig.shake = 0.14 * (1 - k); }); return wait(0.2 * p);
      }
      case 'blocked': if (!c) return; c.cosy = false; sound('pop'); this.fx.burst(c.fig.root.position.clone().setY(1), 'puff', 8); this.fx.float(c.fig.root.position.clone().setY(1.7), 'Cosy!', '#ffe9ad'); return wait(0.25 * p);
      case 'hurtPlayer': {
        sound('bonk'); this.shakeAmt = Math.min(1, 0.25 + ev.n * 0.1); const at = this.heroAt(ev.side); this.fx.float(mine ? V(0, 1.2, 3.8) : at.setY(2), `−${ev.n}`, '#ff8f74', 1.5);
        if (!mine && this.heroFig) { this.heroFig.flash = 1; tween(0.4, (k) => { this.heroFig && (this.heroFig.shake = 0.15 * (1 - k)); }); this.fx.burst(this.heroAt(ev.side), 'star', 6); } return wait(0.32 * p);
      }
      case 'healPlayer': sound('heal'); this.fx.float(mine ? V(0, 1.2, 3.8) : V(0, 2, -5.6), `+${ev.n}`, '#b9f59a', 1.3); this.fx.burst(mine ? V(0, 0.6, 4.4) : V(0, 1, -5.5), 'heart', 7); return wait(0.3 * p);
      case 'heal': if (!c) return; sound('heal'); this.fx.float(c.fig.root.position.clone().setY(1.7), `+${ev.n}`, '#b9f59a'); this.fx.burst(c.fig.root.position.clone().setY(0.8), 'heart', 5); this.setStats(c, c.atkN, ev.hp, c.max); return wait(0.2 * p);
      case 'buff': {
        if (!c) return; const good = ev.atk + ev.def >= 0, bits = [ev.atk && `${ev.atk > 0 ? '+' : '−'}${Math.abs(ev.atk)} ATK`, ev.def && `${ev.def > 0 ? '+' : '−'}${Math.abs(ev.def)} DEF`].filter(Boolean).join(' '); sound(good ? 'buff' : 'debuff');
        if (bits) this.fx.float(c.fig.root.position.clone().setY(1.8), bits, good ? '#c9ff9e' : '#e6c0ff'); this.fx.burst(c.fig.root.position.clone().setY(0.9), good ? 'spark' : 'goo', 5); tween(0.3, (k) => { c.fig.squash = Math.sin(k * Math.PI) * (good ? 0.2 : -0.2); }); return wait(0.24 * p);
      }
      case 'stats': if (c) this.setStats(c, ev.atk, ev.hp, ev.max); return;
      case 'status': {
        if (!c) return; c[ev.s] = ev.on; if (ev.s === 'woken') c.tired = false;
        if (ev.on) { const [snd, bit, txt, col] = { stuck: ['goo', 'goo', 'Stuck!', '#ffd48a'], cosy: ['cosy', 'puff', 'Cosy', '#ffe9ad'], woken: ['buff', 'star', 'Go!', '#c9ff9e'] }[ev.s]; sound(snd); this.fx.burst(c.fig.root.position.clone().setY(0.5), bit, 7); this.fx.float(c.fig.root.position.clone().setY(1.8), txt, col); return wait(0.22 * p); } return;
      }
      case 'boing': {
        if (!c) return; c.canBoing = false; sound('boing'); const f = c.fig; this.fx.float(f.root.position.clone().setY(2.3), 'Boing!', '#c9ff9e', 1.25);
        await tween(0.13 * p, (k) => { f.squash = -0.35 * k; }); await tween(0.4 * p, (k) => { f.lift = Math.sin(k * Math.PI) * 1.3; f.squash = 0.25 * Math.cos(k * Math.PI); }, ease.linear); f.lift = 0;
        this.fx.burst(f.root.position.clone().setY(0.4), 'puff', 5); tween(0.3, (k) => { f.squash = -0.22 * (1 - k) * Math.cos(k * 9); }, ease.linear); return;
      }
      case 'trigger': {
        const x = ev.slot === 'bl' ? slot?.bl : c; if (!x) return wait(0.05); const f = x.fig; sound('tick'); this.fx.burst(f.root.position.clone().setY(1), 'spark', 4);
        await tween(0.26 * p, (k) => { f.lift = Math.sin(k * Math.PI) * 0.35; f.squash = Math.sin(k * Math.PI * 2) * 0.12; }, ease.linear); f.lift = f.squash = 0; return;
      }
      case 'power': sound('power'); this.fx.burst(mine ? V(0, 0.8, 4.6) : V(0, 1.4, -5.5), 'star', 16, 1.6); if (!mine && this.heroFig) tween(0.6, (k) => { this.heroFig && (this.heroFig.lift = Math.abs(Math.sin(k * 6.28)) * 0.6); }, ease.linear); return wait(0.55 * p);
      case 'discard': {
        sound('discard'); if (mine) { const i = this.hand.findIndex((h) => h.u === ev.u); if (i >= 0) { const [h] = this.hand.splice(i, 1), y = h.mesh.position.y; tween(0.35, (k) => { h.mesh.position.y = y + k * 90; h.mesh.rotation.z = k * 0.6; h.mesh.scale.setScalar(this.cardW * (1 - k * 0.9)); }).then(() => dropCard(h.mesh)); } } else if (this.theirs.length) dropCard(this.theirs.pop().mesh);
        return wait(0.2 * p);
      }
      case 'toHand': sound('draw'); if (mine) this.addHand(ev.u, ev.c, ev.from === 'discard' ? null : V(0, 0, 0)); else this.addTheirs(V(0, 0, 0)); return wait(0.25 * p);
      case 'scoot': {
        const a = this.slots[ev.side][ev.from], b = this.slots[ev.side][ev.to], k = a.cr; if (!k) return; a.cr = null; b.cr = k; sound('swish');
        const from = k.fig.root.position.clone(), to = this.at(ev.side, ev.to, 'cr');
        await tween(0.45 * p, (q) => { k.fig.root.position.lerpVectors(from, to, q); k.fig.lift = Math.abs(Math.sin(q * Math.PI * 2)) * 0.6; if (k.card) { k.card.position.x = k.fig.root.position.x; } }, ease.inOut); k.fig.lift = 0; return;
      }
      case 'fatigue': sound('sad'); return wait(0.35 * p);
      case 'fight': return wait(ev.skip ? 0.1 : 0.2 * p);
      case 'sparks': case 'cheaper': sound('spark'); return wait(0.2 * p);
      case 'drain': sound('debuff'); return wait(0.2 * p);
    }
  }

  async animCard(ev, sound) {
    const mine = ev.side === this.me, p = this.pace, card = CARD[ev.c]; let sx = 0, sy = this.h / 2 - 20;
    if (mine) { const i = this.hand.findIndex((h) => h.u === ev.u); if (i >= 0) { const [h] = this.hand.splice(i, 1); sx = h.mesh.position.x; sy = h.mesh.position.y; dropCard(h.mesh); } }
    else if (this.theirs.length) { const h = this.theirs.pop(); sx = h.mesh.position.x; sy = h.mesh.position.y; dropCard(h.mesh); }
    this.selected = this.drag = null; sound('play');
    if (this.flying) dropCard(this.flying);
    const m = (this.flying = makeCard(ev.c)); this.root.add(m);
    const from = this.fromHand(sx, sy), q0 = this.camera.quaternion.clone(); m.position.copy(from); m.quaternion.copy(q0); m.scale.setScalar(0.9);
    const spell = card.type === 'spell';
    if (spell || !mine) { // show it to the table first
      const mid = this.fromHand(0, this.compact ? 14 : 30), s = this.compact ? 2.35 : 1.75;
      await tween(0.3 * p, (k) => { m.position.lerpVectors(from, mid, k); m.scale.setScalar(lerp(0.9, s, k)); m.quaternion.copy(q0); m.rotateY((1 - k) * (mine ? 0.6 : 2.4)); }, ease.out);
      await wait((mine ? 0.35 : 0.95) * (this.calm ? 1 : p));
      from.copy(m.position);
    }
    if (spell) {
      const t = ev.target ? this.at(ev.target.side, ev.target.lane, 'cr').setY(1) : V(0, 0.6, 0), s0 = m.scale.x;
      await tween(0.24 * p, (k) => { m.position.lerpVectors(from, t, k); m.scale.setScalar(s0 * (1 - k * 0.92)); m.rotateZ(0.12); }, ease.in);
      this.fx.burst(t, 'spark', 12, 1.4); sound('magic'); dropCard(m); this.flying = null; return;
    }
    const to = this.at(ev.side, ev.lane, card.type === 'building' ? 'bl' : 'cr').setY(0.24), s0 = m.scale.x, q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    await tween(0.34 * p, (k) => { m.position.lerpVectors(from, to, k); m.position.y += Math.sin(k * Math.PI) * 1.2; m.quaternion.slerpQuaternions(q0, q1, k); m.scale.setScalar(lerp(s0, 1.62, k)); }, ease.inOut);
  }

  async animEnter(ev, sound) {
    const p = this.pace, at = this.at(ev.side, ev.lane, ev.slot), fresh = this.flying; this.flying = null;
    this.fx.burst(at.clone().setY(0.4), 'puff', 7); this.fx.burst(at.clone().setY(0.6), 'star', 6); sound('pop');
    if (ev.slot === 'bl') {
      if (fresh) dropCard(fresh); this.removeBuilding(ev.side, ev.lane); const b = this.addBuilding(ev.side, ev.lane, ev.c);
      return tween(0.42 * p, (k) => { b.fig.grow = Math.max(0.01, k); }, ease.back);
    }
    this.removeCreature(ev.side, ev.lane); const c = this.addCreature(ev.side, ev.lane, ev);
    if (fresh) c.card = fresh; else this.layCard(c, ev.side, ev.lane);
    await tween(0.5 * p, (k) => { c.fig.grow = Math.max(0.01, k); c.fig.lift = Math.sin(Math.min(1, k) * Math.PI) * 0.8; }, ease.out); c.fig.lift = 0; tween(0.35, (k) => { c.fig.squash = -0.2 * (1 - k) * Math.cos(k * 8); }, ease.linear);
  }

  async animLeave(ev, sound) {
    const p = this.pace, s = this.slots[ev.side][ev.lane], x = s[ev.slot]; if (!x) return; const f = x.fig, at = f.root.position.clone().setY(0.6);
    if (ev.why === 'bounced') { sound('swish'); const from = f.root.position.clone(), y = V(0, 4, 7 * this.sign(ev.side)); await tween(0.4 * p, (k) => { f.root.position.lerpVectors(from, y, k); f.grow = 1 - k * 0.9; if (x.card) x.card.scale.setScalar(1.62 * (1 - k)); }, ease.in); }
    else {
      sound(ev.why === 'fainted' ? 'faint' : 'crumble');
      await tween((ev.why === 'fainted' ? 0.42 : 0.2) * p, (k) => { f.squash = -0.75 * k; f.lean = (ev.why === 'fainted' ? -0.9 : 0) * k; f.grow = 1 - k * 0.45; if (x.card) x.card.scale.setScalar(1.62 * (1 - k * 0.95)); }, ease.in); this.fx.burst(at, 'puff', 9, 1.2); if (ev.slot === 'bl') this.fx.burst(at, 'crumb', 9, 1.3);
    }
    if (ev.slot === 'bl') this.removeBuilding(ev.side, ev.lane); else this.removeCreature(ev.side, ev.lane);
  }

  confetti() { for (const x of [-4, -1.5, 1.5, 4]) { this.fx.burst(V(x, 2, 1), 'star', 10, 2); this.fx.burst(V(x, 2, 1), 'heart', 5, 2); } }
}
