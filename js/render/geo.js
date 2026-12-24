// Shape kit. Every model in the game is a list of simple rounded shapes, merged
// into one mesh with vertex colours plus one inverted-hull outline mesh.
import * as THREE from 'three';

export const PAL = {
  cream: '#fff3dc', white: '#fffaf0', brown: '#9a6842', dark: '#4a2c1f', choc: '#74472f', amber: '#eda23c', syrup: '#c06a24',
  gold: '#f7c948', red: '#e2614e', pink: '#f6a5b8', mint: '#a3dcb9', green: '#82bf6e', teal: '#62b6b0', blue: '#82b6e3',
  navy: '#5473a6', lilac: '#bca4df', purple: '#8f6fbd', grey: '#cbc6c4', biscuit: '#e6bc7e', orange: '#f49d55', glow: '#b4f4ea', moon: '#d6ebff',
};
const colorCache = new Map();
export function col(c) {
  const hex = PAL[c] || c;
  if (!colorCache.has(hex)) colorCache.set(hex, new THREE.Color(hex));
  return colorCache.get(hex);
}

/** Smooths normals across shared positions and makes sure faces point outward. */
function finish(g) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  const p = g.attributes.position, idx = g.index.array;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]); c.fromBufferAttribute(p, idx[i + 2]);
    vol += a.dot(n.crossVectors(b, c));
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
  const sums = new Map(), keys = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
    keys.push(k);
    if (!sums.has(k)) sums.set(k, new THREE.Vector3());
  }
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]); c.fromBufferAttribute(p, idx[i + 2]);
    b.sub(a); c.sub(a); n.crossVectors(b, c); // length weights by area
    for (let k = 0; k < 3; k++) sums.get(keys[idx[i + k]]).add(n);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const v = sums.get(keys[i]).clone().normalize(); out.set([v.x, v.y, v.z], i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  g.deleteAttribute('uv');
  return g;
}

function lathe(points, seg = 20) {
  return finish(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(Math.max(x, 0), y)), seg));
}
const arc = (cx, cy, r, from, to, n) => Array.from({ length: n + 1 }, (_, i) => {
  const t = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + Math.cos(t) * r, cy + Math.sin(t) * r];
});

export function roundedBox(w, h, d, r = Math.min(w, h, d) * 0.28) {
  const g = new THREE.BoxGeometry(2, 2, 2, 6, 6, 6), p = g.attributes.position;
  const half = [w / 2, h / 2, d / 2], v = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    [p.getX(i), p.getY(i), p.getZ(i)].forEach((t, k) => {
      const m = Math.abs(t), sgn = Math.sign(t), inner = Math.max(0, half[k] - r);
      q[k] = m < 0.01 ? 0 : sgn * inner; // nearest point of the inner box
      v[k] = m <= 0.34 ? 0 : (sgn * (m - 1 / 3)) / (2 / 3);
    });
    const len = Math.hypot(...v) || 1;
    p.setXYZ(i, q[0] + (v[0] / len) * r, q[1] + (v[1] / len) * r, q[2] + (v[2] / len) * r);
  }
  return finish(g);
}

function extruded(draw, bevel = 0.12) {
  const s = new THREE.Shape(); draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: bevel, bevelThickness: 0.2, bevelSegments: 3, curveSegments: 10 });
  g.computeBoundingBox();
  const b = g.boundingBox, size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
  g.translate(-mid.x, -mid.y, -mid.z); g.scale(1 / size.x, 1 / size.y, 1 / size.z);
  return finish(g);
}

const cache = new Map();
const keep = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const q3 = (n) => Math.round(n * 50) / 50;

/** Returns [geometry, scale] for a named shape with the wanted size. */
function shape(name, w, h, d) {
  const W = Math.abs(w), H = Math.abs(h);
  switch (name) {
    case 'sph': return [keep('sph', () => finish(new THREE.SphereGeometry(0.5, 22, 15))), [w, h, d]];
    case 'sphHi': return [keep('sphHi', () => finish(new THREE.SphereGeometry(0.5, 34, 24))), [w, h, d]];
    case 'box': return [keep(`box${q3(W)},${q3(H)},${q3(d)}`, () => roundedBox(q3(W) || 0.02, q3(H) || 0.02, q3(d) || 0.02)), [1, 1, 1]];
    case 'cyl': case 'disc': return [keep(`cyl${q3(W)},${q3(H)}`, () => {
      const r = Math.max(W, 0.02) / 2, y = Math.max(H, 0.02) / 2, e = Math.min(r, y) * 0.4;
      return lathe([[0, -y], [r - e, -y], ...arc(r - e, -y + e, e, -70, 0, 3), ...arc(r - e, y - e, e, 0, 90, 4), [0, y]], 24);
    }), [1, 1, d / W]];
    case 'cone': return [keep('cone', () => lathe([[0, -0.5], [0.42, -0.5], [0.48, -0.47], [0.5, -0.42], [0.47, -0.34], [0.09, 0.42], [0.06, 0.47], [0.03, 0.495], [0, 0.5]], 22)), [w, h, d]];
    case 'cap': return [keep(`cap${q3(W)},${q3(H)}`, () => {
      const r = Math.max(W, 0.02) / 2, y = Math.max(H / 2, r);
      return lathe([...arc(0, -y + r, r, -90, 0, 6), ...arc(0, y - r, r, 0, 90, 6)], 14);
    }), [1, 1, d / W]];
    case 'tor': return [keep('tor', () => finish(new THREE.TorusGeometry(0.4, 0.1, 10, 28))), [w, h, d]];
    case 'fat': return [keep('fat', () => finish(new THREE.TorusGeometry(0.32, 0.18, 16, 30))), [w, h, d]];
    case 'half': return [keep('half', () => lathe([[0, -0.5], [0.42, -0.5], [0.48, -0.47], [0.5, -0.4], ...arc(0, 0, 1, 0, 90, 9).map(([x, y]) => [x * 0.5, y * 0.88 - 0.38])], 24)), [w, h, d]];
    case 'leaf': return [keep('leaf', () => lathe([[0, -0.5], [0.1, -0.44], [0.36, -0.2], [0.5, 0.04], [0.42, 0.24], [0.2, 0.42], [0, 0.5]], 16)), [w, h, d]];
    case 'drop': return [keep('drop', () => lathe([[0, -0.5], [0.2, -0.47], [0.4, -0.35], [0.5, -0.15], [0.42, 0.06], [0.22, 0.26], [0.08, 0.42], [0, 0.5]], 16)), [w, h, d]];
    case 'star': return [keep('star', () => extruded((s) => {
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.52 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      s.closePath();
    }, 0.2)), [w, h, d]];
    case 'heart': return [keep('heart', () => extruded((s) => {
      s.moveTo(0, -1); s.bezierCurveTo(-0.5, -0.55, -1.05, -0.1, -1, 0.4); s.bezierCurveTo(-0.95, 0.95, -0.25, 1.05, 0, 0.5);
      s.bezierCurveTo(0.25, 1.05, 0.95, 0.95, 1, 0.4); s.bezierCurveTo(1.05, -0.1, 0.5, -0.55, 0, -1);
    }, 0.15)), [w, h, d]];
    case 'bell': return [keep('bell', () => lathe([[0, -0.5], [0.42, -0.5], [0.49, -0.47], [0.5, -0.42], [0.42, -0.25], [0.33, 0], [0.29, 0.2], [0.23, 0.38], [0.12, 0.48], [0, 0.5]], 26)), [w, h, d]];
    case 'pear': return [keep('pear', () => lathe([[0, -0.5], [0.25, -0.49], [0.42, -0.41], [0.5, -0.24], [0.47, -0.05], [0.37, 0.14], [0.31, 0.3], [0.24, 0.42], [0.12, 0.485], [0, 0.5]], 26)), [w, h, d]];
    case 'gum': return [keep('gum', () => lathe([[0, -0.5], [0.4, -0.5], [0.48, -0.46], [0.5, -0.38], [0.46, -0.1], [0.4, 0.14], [0.31, 0.34], [0.17, 0.46], [0, 0.5]], 26)), [w, h, d]];
    case 'cup': return [keep('cup', () => lathe([[0, -0.5], [0.26, -0.5], [0.32, -0.46], [0.42, -0.3], [0.47, 0], [0.5, 0.42], [0.49, 0.48], [0.45, 0.5], [0, 0.5]], 26)), [w, h, d]];
    case 'peak': return [keep('peak', () => lathe([[0, -0.5], [0.44, -0.5], [0.5, -0.46], [0.48, -0.36], [0.38, -0.12], [0.33, 0.02], [0.22, 0.24], [0.17, 0.38], [0.1, 0.47], [0, 0.5]], 11)), [w, h, d]];
  }
  throw new Error('Unknown shape ' + name);
}

const D2R = Math.PI / 180;
/** One shape in a model. o=false leaves out the outline (for flat decals). */
export function part(name, color, x, y, z, w = 1, h = w, d = w, rx = 0, ry = 0, rz = 0, o = true) {
  return { name, color, pos: [x, y, z], size: [w, h, d], rot: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * D2R, ry * D2R, rz * D2R, 'YXZ')), o };
}

/** Merges parts into { solid, line } geometries. */
export function mergeParts(parts) {
  const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  const list = parts.map((p) => {
    const [geo, sc] = shape(p.name, ...p.size);
    m.compose(new THREE.Vector3(...p.pos), p.rot, new THREE.Vector3(...sc));
    return { geo, m: m.clone(), c: col(p.color), o: p.o, flip: m.determinant() < 0 };
  });
  // Outline hulls get reversed faces, so they draw with the normal cull mode.
  const build = (items, colours) => {
    let nv = 0, ni = 0;
    for (const i of items) { nv += i.geo.attributes.position.count; ni += i.geo.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), cl = colours && new Float32Array(nv * 3), idx = new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const i of items) {
      const P = i.geo.attributes.position, N = i.geo.attributes.normal, I = i.geo.index.array;
      nm.getNormalMatrix(i.m);
      for (let k = 0; k < P.count; k++) {
        v.fromBufferAttribute(P, k).applyMatrix4(i.m); pos.set([v.x, v.y, v.z], (vo + k) * 3);
        v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); nor.set([v.x, v.y, v.z], (vo + k) * 3);
        if (cl) cl.set([i.c.r, i.c.g, i.c.b], (vo + k) * 3);
      }
      for (let k = 0; k < I.length; k += 3) {
        idx[io + k] = I[k] + vo;
        idx[io + k + 1] = I[k + (i.flip === colours ? 2 : 1)] + vo;
        idx[io + k + 2] = I[k + (i.flip === colours ? 1 : 2)] + vo;
      }
      vo += P.count; io += I.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (cl) g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  };
  const outlined = list.filter((i) => i.o);
  return { solid: build(list, true), line: outlined.length ? build(outlined, false) : null };
}

// ------------------------------------------------------------------ materials
let ramp;
function gradient() {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([150, 205, 255, 255]), 4, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  }
  return ramp;
}
export const toon = (opts = {}) => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient(), ...opts });

/** Inverted hull: reversed faces pushed out along the normal, in dark brown. */
export function outlineMaterial(width = 0.03, color = '#4a2c1f') {
  return new THREE.ShaderMaterial({
    uniforms: { w: { value: width }, c: { value: new THREE.Color(color) } },
    vertexShader: `uniform float w; void main(){
      float s = length(modelMatrix[0].xyz);
      vec4 p = modelViewMatrix * vec4(position,1.0);
      p.xyz += normalize(normalMatrix * normal) * w * s;
      gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
  });
}
export const LINE = outlineMaterial();

/** A mesh plus its outline from merged geometry. */
export function modelMesh(geos, material, line = LINE, shadow = true) {
  const g = new THREE.Group();
  const a = new THREE.Mesh(geos.solid, material); a.castShadow = shadow; g.add(a);
  if (geos.line) g.add(new THREE.Mesh(geos.line, line));
  return g;
}
