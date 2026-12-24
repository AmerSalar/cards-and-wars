// The scenery: a picnic table floating in a candy-coloured sunset sky.
import * as THREE from 'three';
import { part, mergeParts, modelMesh, toon, outlineMaterial, PAL } from './geo.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, repeat) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; };

function woodTexture() {
  const c = canvas(1024, 768), g = c.getContext('2d'), tones = ['#c98e5b', '#c18450', '#d39a66', '#bd7f4c', '#cb9160', '#c5884f'];
  for (let i = 0; i < 6; i++) {
    const y = i * 128; g.fillStyle = tones[i]; g.fillRect(0, y, 1024, 128);
    g.strokeStyle = 'rgba(110,62,34,.22)'; g.lineWidth = 4;
    for (let k = 0; k < 5; k++) { g.beginPath(); for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + 18 + k * 23 + Math.sin(x / 90 + i * 2 + k) * 6); g.stroke(); }
    const kx = (i * 331 + 120) % 1000; g.beginPath(); g.ellipse(kx, y + 64, 26, 13, 0, 0, 7); g.stroke(); g.beginPath(); g.ellipse(kx, y + 64, 12, 6, 0, 0, 7); g.stroke();
    g.fillStyle = '#6e4229'; g.fillRect(0, y, 1024, 6);
  }
  return tex(c);
}
function clothTexture() {
  const c = canvas(1200, 960), g = c.getContext('2d'), cols = 10, rows = 8, s = 120;
  const pal = ['#f7d9b0', '#f3b9a4', '#bfe0cf', '#f9e7bd', '#c4d8ee', '#f2c6cf', '#dccdea'];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const k = (x * 3 + y * 5 + ((x * y) % 3)) % pal.length; g.fillStyle = pal[k]; g.fillRect(x * s, y * s, s, s);
    g.fillStyle = 'rgba(255,255,255,.38)'; g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 7;
    const m = (x + y * 2) % 4;
    if (m === 0) for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x * s + 22 + (i % 3) * 38, y * s + 22 + Math.floor(i / 3) * 38, 8, 0, 7); g.fill(); }
    if (m === 1) for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(x * s + i * 24, y * s + 4); g.lineTo(x * s + i * 24, y * s + s - 4); g.stroke(); }
    if (m === 2) { g.beginPath(); g.arc(x * s + 60, y * s + 60, 26, 0, 7); g.stroke(); }
    g.save(); g.setLineDash([11, 9]); g.lineWidth = 3.5; g.strokeStyle = 'rgba(122,74,52,.5)'; g.strokeRect(x * s + 7, y * s + 7, s - 14, s - 14); g.restore();
  }
  g.lineWidth = 34; g.strokeStyle = '#d9694f'; g.strokeRect(0, 0, 1200, 960);
  g.save(); g.setLineDash([20, 15]); g.lineWidth = 5; g.strokeStyle = '#fff3dc'; g.strokeRect(9, 9, 1182, 942); g.restore();
  return tex(c);
}

function model(list, line, shadow = true) { return modelMesh(mergeParts(list.map((p) => part(...p))), toon(), line, shadow); }

export function buildWorld(scene) {
  const line = outlineMaterial(0.04), farLine = outlineMaterial(0.07, '#7a4a52');
  const world = new THREE.Group(); scene.add(world);

  // sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 p;
      vec3 c(float r,float g,float b){ return pow(vec3(r,g,b)/255.0, vec3(2.2)); }
      void main(){ float h = p.y;
        vec3 col = mix(c(255.,196.,140.), c(250.,160.,140.), smoothstep(-0.02,0.25,h));
        col = mix(col, c(176.,132.,190.), smoothstep(0.2,0.75,h));
        col = mix(c(246.,178.,170.), col, smoothstep(-0.4,0.02,h));
        col = mix(c(196.,158.,206.), col, smoothstep(-0.95,-0.35,h));
        float d = distance(normalize(p), normalize(vec3(-0.35,0.14,-1.0)));
        col = mix(c(255.,240.,196.), col, smoothstep(0.085,0.1,d));
        col += vec3(0.32,0.18,0.05) * smoothstep(0.8,0.0,d);
        gl_FragColor = vec4(col,1.0);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10; world.add(sky);

  // table
  const table = model([['box', '#b97a49', 0, -0.62, 0, 17.6, 1.0, 13], ['box', '#8a5634', -7.4, -4.2, -5.2, 1, 7, 1], ['box', '#8a5634', 7.4, -4.2, -5.2, 1, 7, 1], ['box', '#8a5634', -7.4, -4.2, 5.2, 1, 7, 1], ['box', '#8a5634', 7.4, -4.2, 5.2, 1, 7, 1], ['box', '#a56b40', 0, -1.6, -5.4, 14.6, 0.9, 0.4]], line, false);
  world.add(table);
  const flat = (w, d, r, map, y) => {
    const s = new THREE.Shape(), x = w / 2, z = d / 2;
    s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.quadraticCurveTo(x, -z, x, -z + r); s.lineTo(x, z - r); s.quadraticCurveTo(x, z, x - r, z); s.lineTo(-x + r, z); s.quadraticCurveTo(-x, z, -x, z - r); s.lineTo(-x, -z + r); s.quadraticCurveTo(-x, -z, -x + r, -z);
    const g = new THREE.ShapeGeometry(s, 8), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / d + 0.5);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; world.add(m); return m;
  };
  flat(17.2, 12.6, 0.5, woodTexture(), -0.11);
  flat(12.6, 10.6, 0.35, clothTexture(), -0.075);

  // cocoa, biscuits, spoon and jam jar
  const mug = model([['cyl', PAL.red, 0, 0.75, 0, 1.6, 1.6, 1.6], ['tor', PAL.red, 1.0, 0.78, 0, 0.85, 1.0, 1.1], ['cyl', PAL.cream, 0, 0.55, 0, 1.64, 0.3, 1.64], ['cyl', PAL.choc, 0, 1.52, 0, 1.36, 0.12, 1.36], ['box', PAL.white, -0.25, 1.62, 0.12, 0.42, 0.3, 0.4, 10, 25, 8], ['box', PAL.white, 0.24, 1.62, -0.15, 0.4, 0.3, 0.4, -8, 60, 5], ['cyl', PAL.biscuit, 0, 0, 0, 2.3, 0.12, 2.3]], line);
  mug.position.set(-7.35, 0, -3.6); mug.rotation.y = 0.4; world.add(mug);
  const plate = model([['cyl', PAL.white, 0, 0.05, 0, 2.3, 0.16, 2.3], ['cyl', PAL.blue, 0, 0.09, 0, 1.75, 0.14, 1.75], ['cyl', PAL.biscuit, -0.3, 0.3, 0.1, 1.05, 0.24, 1.05, 4], ['cyl', '#d99a52', 0.3, 0.44, -0.2, 1.05, 0.24, 1.05, -10, 0, -14], ['sph', PAL.choc, 0.2, 0.6, -0.1, 0.16, 0.12, 0.16], ['sph', PAL.choc, 0.5, 0.55, -0.35, 0.16, 0.12, 0.16], ['sph', PAL.choc, 0.05, 0.64, -0.4, 0.16, 0.12, 0.16]], line);
  plate.position.set(7.3, 0, -3.5); world.add(plate);
  const jar = model([['cyl', '#d8506a', 0, 0.6, 0, 1.05, 1.15, 1.05], ['cyl', PAL.cream, 0, 0.6, 0, 1.09, 0.5, 1.09], ['cyl', PAL.gold, 0, 1.25, 0, 1.15, 0.26, 1.15], ['heart', PAL.red, 0, 0.6, 0.56, 0.36, 0.36, 0.08]], line);
  jar.position.set(7.4, 0, 0.6); jar.rotation.y = -0.3; world.add(jar);
  const spoon = model([['cap', PAL.grey, 0, 0.06, 0, 0.16, 2.4, 0.14, 90], ['sph', PAL.grey, 0, 0.08, 1.35, 0.6, 0.18, 0.85]], line);
  spoon.position.set(-7.4, 0, 0.6); spoon.rotation.y = 0.35; world.add(spoon);

  const steam = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff6ea', transparent: true, opacity: 0.4, depthWrite: false }));
    world.add(m); steam.push(m);
  }

  // floating islands
  const islands = [];
  const isle = (x, y, z, s, extra) => {
    const m = model([['peak', '#c98a72', 0, -1.7, 0, 4.4, -3.6, 4.0], ['sph', '#a9d58b', 0, 0.1, 0, 5.0, 1.1, 4.6], ['sph', '#93c878', -1.0, 0.35, 0.5, 2.2, 0.9, 2.0], ...extra], farLine, false);
    m.position.set(x, y, z); m.scale.setScalar(s); world.add(m); islands.push({ m, y, k: x });
  };
  const tree = (x, z, c) => [['cap', PAL.brown, x, 1.2, z, 0.35, 1.8, 0.35], ['sph', c, x, 2.5, z, 1.8, 1.7, 1.7], ['sph', c, x + 0.7, 2.1, z + 0.2, 1.1, 1.0, 1.0]];
  isle(-17, -7, -20, 1.5, [...tree(0.9, 0, '#f6a5b8'), ['box', PAL.cream, -1, 1.1, 0.2, 1.3, 1.1, 1.1], ['cone', PAL.red, -1, 2.1, 0.2, 2.0, 1.1, 1.8], ['box', PAL.brown, -1, 0.95, 0.8, 0.4, 0.7, 0.1]]);
  isle(16, -9, -24, 1.8, [['cyl', PAL.white, 0, 1.4, 0, 2.2, 1.7, 2.0], ['tor', PAL.white, -1.4, 1.5, 0, 1.2, 1.3, 1], ['half', PAL.blue, 0, 2.5, 0, 2.0, 0.7, 1.9], ['sph', PAL.gold, 0, 3, 0, 0.5, 0.5, 0.5], ['cap', PAL.white, 1.4, 1.7, 0, 0.45, 1.5, 0.45, 0, 0, -45]]);
  isle(2, -14, -34, 2.0, [...tree(-1, 0.3, '#f7c948'), ...tree(1.1, -0.2, '#a3dcb9')]);
  isle(-24, -3, -42, 1.8, [['cyl', PAL.biscuit, 0, 1, 0, 2.4, 0.7, 2.2], ['cyl', PAL.amber, 0.1, 1.6, 0, 2.2, 0.6, 2.0], ['box', PAL.gold, 0, 2.05, 0, 0.6, 0.35, 0.6]]);
  isle(27, 1, -46, 1.6, tree(0, 0, '#bca4df'));

  // clouds
  const clouds = [], puff = new THREE.MeshLambertMaterial({ color: '#fff1e4', emissive: '#e8a59a', emissiveIntensity: 0.32 });
  const cg = mergeParts([part('sph', '#fff', 0, 0, 0, 4, 2, 2.2), part('sph', '#fff', -1.8, -0.2, 0.2, 2.6, 1.5, 1.8), part('sph', '#fff', 1.9, -0.25, 0, 2.8, 1.4, 1.8), part('sph', '#fff', 0.7, 0.7, 0, 2.4, 1.9, 1.9)]).solid;
  [[-12, -8, -12, 1.2], [11, -10, -13, 1.4], [-3, -11, -17, 1.7], [20, -4, -30, 2.2], [-28, 4, -40, 2.6], [8, 8, -52, 3.4], [-14, 13, -56, 3], [30, 10, -50, 2.6], [-15, -10, 2, 1.6], [15, -9, 3, 1.5]].forEach(([x, y, z, s], i) => {
    const m = new THREE.Mesh(cg, puff); m.position.set(x, y, z); m.scale.setScalar(s); world.add(m); clouds.push({ m, v: 0.25 + (i % 4) * 0.08, w: 26 + Math.abs(z) });
  });

  // light
  scene.add(new THREE.HemisphereLight('#fff0dc', '#d9a48f', 1.75));
  const sun = new THREE.DirectionalLight('#ffdfae', 2.0); sun.position.set(-7, 13, 6); scene.add(sun, sun.target);
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 4; sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 1, far: 32 });

  return {
    group: world, sun,
    update(t, dt, calm) {
      const k = calm ? 0.2 : 1;
      for (const c of clouds) { c.m.position.x += c.v * dt * k; if (c.m.position.x > c.w) c.m.position.x = -c.w; }
      for (const i of islands) i.m.position.y = i.y + Math.sin(t * 0.4 + i.k) * 0.5 * k;
      steam.forEach((m, i) => { const p = (t * 0.22 + i / 4) % 1; m.position.set(-7.35 + Math.sin(p * 6 + i) * 0.22, 1.8 + p * 2.4, -3.6); m.scale.setScalar(0.5 + p * 1.3); m.material.opacity = 0.42 * Math.sin(p * Math.PI); });
    },
  };
}

/** One lane tile with its landscape dressing. Shared by landscape. */
const tileCache = new Map();
export function buildTile(land) {
  if (!tileCache.has(land)) {
    const C = { swamp: ['#d98f3a', '#b56a24'], meadow: ['#9ccf80', '#6ba257'], peaks: ['#e8f1f8', '#7fb0d8'], woods: ['#5f7fae', '#4b5a94'], desert: ['#f0c58d', '#d08e58'] }[land];
    const x = 1.02, list = [['box', C[1], 0, 0.02, 0, 2.52, 0.26, 4.34], ['box', C[0], 0, 0.1, 0, 2.36, 0.22, 4.18]];
    const back = 1.78;
    if (land === 'swamp') list.push(['sph', '#f7c56a', -0.75, 0.2, back - 0.1, 0.9, 0.06, 0.5], ['box', '#e2ab5b', x - 0.1, 0.34, back, 0.42, 0.36, 0.4, 0, 20], ['box', '#e2ab5b', -x, 0.3, 0.1, 0.24, 0.24, 0.3, 0, 30], ['sph', '#f7c56a', 0.98, 0.2, -1.6, 0.4, 0.05, 0.5]);
    if (land === 'meadow') for (const [a, b, c] of [[-x, back, PAL.pink], [x, back - 0.1, PAL.gold], [-1.05, -0.3, PAL.cream], [1.05, -1.7, PAL.blue]]) list.push(['cap', '#5f9150', a, 0.32, b, 0.06, 0.4, 0.06], ['disc', c, a, 0.52, b, 0.36, 0.1, 0.36, 40], ['sph', PAL.dark, a - 0.05, 0.57, b + 0.04, 0.05, 0.05, 0.04], ['sph', PAL.dark, a + 0.05, 0.57, b + 0.04, 0.05, 0.05, 0.04]);
    if (land === 'peaks') list.push(['cone', '#a9c8e2', -x, 0.5, back, 0.5, 0.7, 0.46], ['sph', PAL.white, -x, 0.8, back, 0.2, 0.16, 0.2], ['cone', '#a9c8e2', x, 0.42, back, 0.4, 0.55, 0.4], ['cyl', PAL.white, 1.05, 0.28, -1.75, 0.26, 0.24, 0.26], ['tor', PAL.white, 1.2, 0.3, -1.75, 0.16, 0.18, 0.8]);
    if (land === 'woods') for (const [a, b, s] of [[-x, back, 1], [x, back - 0.15, 0.8], [1.06, -1.75, 0.55], [-1.08, -0.5, 0.45]]) list.push(['cyl', '#efe6da', a, 0.3 * s + 0.1, b, 0.16 * s, 0.5 * s, 0.16 * s], ['half', '#7fd6e0', a, 0.62 * s + 0.12, b, 0.55 * s, 0.32 * s, 0.55 * s], ['sph', '#d9fbff', a, 0.74 * s + 0.12, b + 0.12 * s, 0.1, 0.07, 0.1]);
    if (land === 'desert') list.push(['cap', '#8fc77a', -x, 0.45, back, 0.24, 0.65, 0.24], ['cap', '#8fc77a', -x + 0.2, 0.5, back, 0.13, 0.3, 0.13], ['cyl', '#c98340', x, 0.24, back, 0.42, 0.14, 0.42, 8], ['sph', PAL.choc, x, 0.32, back + 0.05, 0.09, 0.06, 0.09], ['box', '#dba25a', 1.05, 0.26, -1.7, 0.2, 0.18, 0.2, 0, 30], ['box', '#dba25a', -1.08, 0.25, -0.6, 0.16, 0.15, 0.16, 0, 60]);
    tileCache.set(land, mergeParts(list.map((p) => part(...p))));
  }
  const g = modelMesh(tileCache.get(land), toon(), outlineMaterial(0.028), false);
  g.children[0].receiveShadow = true;
  return g;
}
