// The gallery's 3D preview: one card that pops its figure out, turned by dragging.
import * as THREE from 'three';
import { Figure, trimFigures } from './figure.js';
import { makeCard } from './board.js';
import { CARD } from '../data/cards.js';
import { landOf } from '../data/lands.js';

export class Viewer {
  constructor(settings) {
    this.canvas = document.createElement('canvas'); this.canvas.className = 'viewer'; this.settings = settings;
    this.canvas.setAttribute('aria-label', 'Turnable 3D preview. Drag to turn.');
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); this.cam.position.set(0, 2.5, 7.4); this.cam.lookAt(0, 0.86, 0);
    this.scene.add(new THREE.HemisphereLight('#fff3e0', '#d9a48f', 1.9)); const sun = new THREE.DirectionalLight('#ffe6c0', 1.8); sun.position.set(-4, 6, 5); this.scene.add(sun);
    this.spin = new THREE.Group(); this.scene.add(this.spin);
    this.base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.2, 48), new THREE.MeshToonMaterial({ color: '#fff' })); this.base.position.y = -0.12; this.spin.add(this.base);
    this.rim = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.9, 0.25, 48), new THREE.MeshBasicMaterial({ color: '#4a2c1f', side: THREE.BackSide })); this.rim.position.y = -0.12; this.spin.add(this.rim);
    this.angle = 0; this.speed = 0; this.held = null; this.t = 0; this.last = performance.now();
    this.canvas.addEventListener('pointerdown', (e) => { this.held = { x: e.clientX, id: e.pointerId, far: 0 }; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (!this.held || e.pointerId !== this.held.id) return; const d = e.clientX - this.held.x; this.held.x = e.clientX; this.held.far += Math.abs(d); this.angle += d * 0.011; this.speed = d * 0.4; });
    const up = () => { if (this.held && this.held.far < 6) this.hop = 1; this.held = null; }; this.canvas.addEventListener('pointerup', up); this.canvas.addEventListener('pointercancel', () => { this.held = null; });
  }
  show(id) {
    this.fig?.dispose(); if (this.card) { this.card.removeFromParent(); this.card.children.forEach((c, i) => { if (i < 2) c.material.dispose(); }); } trimFigures(new Set([id, ...(this.keep?.() || [])]));
    this.fig = new Figure(CARD[id], { shadow: false }); this.fig.root.position.y = 0.06; this.spin.add(this.fig.root); this.fig.grow = 0.01; this.pop = 0;
    this.card = makeCard(id); this.card.rotation.x = -Math.PI / 2; this.card.scale.setScalar(1.95); this.card.position.y = 0.03; this.spin.add(this.card);
    this.base.material.color.set(landOf(CARD[id].landscape).color); this.angle = -0.3; this.speed = 0;
  }
  start() { if (this.on) return; this.on = true; const loop = (now) => { if (!this.on) return; requestAnimationFrame(loop); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; if (this.canvas.isConnected) this.frame(dt); }; requestAnimationFrame(loop); }
  stop() { this.on = false; }
  frame(dt) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (!w || !h || !this.fig) return;
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < 1 ? 30 / Math.max(0.6, w / h) : 30; this.cam.updateProjectionMatrix(); }
    this.t += dt; const calm = this.settings.reducedMotion; if (!this.held) { this.angle += (calm ? 0 : 0.35 * dt) + this.speed * dt; this.speed *= Math.exp(-dt * 3); } this.spin.rotation.y = this.angle;
    this.pop = Math.min(1, this.pop + dt * 2.4); this.fig.grow = Math.max(0.01, 1 + 2.7 * (this.pop - 1) ** 3 + 1.7 * (this.pop - 1) ** 2);
    if (this.hop > 0) { this.hop = Math.max(0, this.hop - dt * 1.8); this.fig.lift = Math.sin(this.hop * Math.PI) * 0.7; this.fig.squash = Math.sin(this.hop * Math.PI * 2) * -0.2; } else { this.fig.lift = this.fig.squash = 0; }
    this.fig.update(this.t, dt, calm); this.gl.render(this.scene, this.cam);
  }
}
