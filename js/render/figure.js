// A living figure: the merged meshes for one card or hero, plus its idle,
// attack, hurt and faint poses. Geometry is shared between copies.
import * as THREE from 'three';
import { mergeParts, toon, LINE } from './geo.js';
import { buildModel } from './parts.js';

const geoCache = new Map();
export function figureGeometry(card) {
  let g = geoCache.get(card.id);
  if (!g) {
    const m = buildModel(card);
    g = { parts: {}, pivots: m.pivots, scale: m.scale };
    for (const [k, list] of Object.entries(m.groups)) if (list.length) g.parts[k] = mergeParts(list);
    geoCache.set(card.id, g);
  }
  return g;
}
/** Frees shapes nobody is showing. Called when leaving the gallery. */
export function trimFigures(keepIds) {
  for (const [id, g] of geoCache) if (!keepIds.has(id)) {
    for (const p of Object.values(g.parts)) { p.solid.dispose(); p.line?.dispose(); }
    geoCache.delete(id);
  }
}

export class Figure {
  constructor(card, { shadow = true } = {}) {
    const g = figureGeometry(card);
    this.card = card;
    this.root = new THREE.Group();   // placed by the board
    this.pose = new THREE.Group();   // moved by animation
    this.root.add(this.pose);
    this.material = toon();
    this.base = g.scale;
    this.pose.scale.setScalar(g.scale);
    this.bits = {};
    for (const [k, p] of Object.entries(g.parts)) {
      const grp = new THREE.Group(); grp.position.set(...g.pivots[k]);
      const m = new THREE.Mesh(p.solid, this.material); m.castShadow = shadow; grp.add(m);
      if (p.line) grp.add(new THREE.Mesh(p.line, LINE));
      this.pose.add(grp); this.bits[k] = grp;
    }
    this.phase = (card.id.length * 1.7 + card.id.charCodeAt(0)) % 6.28;
    this.squash = 0; this.lift = 0; this.lean = 0; this.shake = 0; this.flash = 0; this.sleepy = 0; this.grow = 1;
    this.nextBlink = 1 + this.phase / 2;
  }
  update(t, dt, calm = false) {
    const k = this.phase, still = calm ? 0.25 : 1;
    const breathe = Math.sin(t * 2.2 + k) * 0.028 * still, s = this.base * this.grow;
    const q = this.squash + breathe;
    this.pose.scale.set(s * (1 - q * 0.6), s * (1 + q), s * (1 - q * 0.6));
    this.pose.position.y = this.lift;
    this.pose.rotation.set(this.lean, 0, Math.sin(t * 1.3 + k) * 0.03 * still + Math.sin(t * 60) * this.shake);
    const { armL, armR, eyes } = this.bits;
    if (armL) armL.rotation.z = -0.06 - Math.sin(t * 2.2 + k) * 0.12 * still - this.lift * 0.5;
    if (armR) armR.rotation.z = 0.06 + Math.sin(t * 2.2 + k + 0.6) * 0.12 * still + this.lift * 0.5;
    if (eyes) {
      this.nextBlink -= dt;
      if (this.nextBlink < -0.13) this.nextBlink = 2 + Math.random() * 3.5;
      const shut = this.nextBlink < 0 || this.sleepy ? 0.12 : 1;
      eyes.scale.y += (shut - eyes.scale.y) * Math.min(1, dt * 30);
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3.5);
    this.material.emissive.setRGB(this.flash * 0.75, this.flash * 0.3, this.flash * 0.2);
  }
  dispose() { this.root.removeFromParent(); this.material.dispose(); }
}
