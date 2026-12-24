// All music and sound effects, made from oscillators and noise. Nothing is loaded.
// The audio context is created on the first click, as browsers require.
let ctx = null, musicBus, fxBus, noise, vol = { music: 0.5, sound: 0.8 }, timer = null, step = 0, nextAt = 0;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export function setVolumes(music, sound) {
  vol = { music, sound };
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(music * 0.75, ctx.currentTime, 0.05); fxBus.gain.setTargetAtTime(sound * 0.6, ctx.currentTime, 0.02);
}
export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { ctx = new AC(); } catch { return; }
  const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.connect(ctx.destination);
  musicBus = ctx.createGain(); fxBus = ctx.createGain(); musicBus.gain.value = 0; fxBus.gain.value = 0;
  const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3200; musicBus.connect(soft).connect(out); fxBus.connect(out);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setVolumes(vol.music, vol.sound); nextAt = ctx.currentTime + 0.15; timer = setInterval(schedule, 90);
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else { ctx.resume().catch(() => {}); } });
  void timer;
}
export const audioState = () => (ctx ? ctx.state : 'off');

function note(bus, f, at, len, { type = 'sine', gain = 0.3, to = 0, attack = 0.006, cut = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  let tail = o; if (cut) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; o.connect(l); tail = l; }
  tail.connect(g).connect(bus); o.start(at); o.stop(at + len + 0.03);
}
function hiss(bus, at, len, { from = 1200, to = 0, q = 1, gain = 0.25, type = 'bandpass', attack = 0.004 } = {}) {
  const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; l.type = type; l.Q.value = q;
  l.frequency.setValueAtTime(from, at); if (to) l.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  s.connect(l).connect(g).connect(bus); s.start(at, Math.random() * 0.8); s.stop(at + len + 0.03);
}

// ------------------------------------------------------------------ music
// A waltz-like lullaby in F: plucked chords, a soft bass and a music-box tune.
// 16 bars of 6 eighth notes, played through two tune variations before looping.
const CHORDS = [[53, 57, 60], [50, 53, 57], [46, 53, 58], [48, 52, 55], [53, 57, 60], [57, 60, 64], [46, 50, 53], [48, 52, 58], [50, 53, 57], [46, 53, 58], [53, 57, 60], [48, 52, 55], [46, 50, 53], [48, 52, 55], [53, 57, 60], [53, 57, 60]];
const TUNE = [
  [72, 0, 77, 76, 0, 72], [74, 0, 0, 69, 0, 72], [70, 0, 74, 77, 0, 74], [72, 0, 0, 0, 67, 70], [69, 0, 72, 77, 0, 79], [81, 0, 79, 76, 0, 72], [74, 0, 77, 74, 0, 70], [72, 0, 0, 0, 0, 0],
  [77, 0, 76, 74, 0, 72], [74, 0, 70, 65, 0, 70], [69, 0, 72, 77, 0, 72], [79, 0, 76, 72, 0, 0], [74, 0, 77, 82, 0, 81], [79, 0, 76, 72, 0, 76], [77, 0, 0, 72, 0, 69], [65, 0, 0, 0, 0, 0],
];
function schedule() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextAt < ctx.currentTime - 0.3) nextAt = ctx.currentTime + 0.05;
  while (nextAt < ctx.currentTime + 0.35) {
    const len = 0.27, bar = Math.floor(step / 6) % 16, i = step % 6, second = Math.floor(step / 96) % 2, c = CHORDS[bar], t = nextAt + (i % 2 ? 0.015 : 0);
    if (vol.music > 0) {
      if (i === 0) note(musicBus, hz(c[0] - 12), t, 1.3, { type: 'triangle', gain: 0.42, cut: 600 });
      if (i === 3) note(musicBus, hz(c[2] - 12), t, 0.8, { type: 'triangle', gain: 0.24, cut: 600 });
      if (i !== 0 && i !== 3) note(musicBus, hz(c[(i + bar) % 3]), t, 0.5, { type: 'triangle', gain: 0.13, cut: 1500 });
      const m = TUNE[bar][i];
      if (m && !(second && i === 5)) { const n = m + (second && bar < 8 ? 12 : 0); note(musicBus, hz(n), t, 1.1, { gain: 0.2 }); note(musicBus, hz(n) * 3.01, t, 0.25, { gain: 0.035 }); }
      if (second && (i === 2 || i === 4)) hiss(musicBus, t, 0.05, { from: 6000, gain: 0.03, type: 'highpass' });
    }
    step++; nextAt += len;
  }
}

// ------------------------------------------------------------------ effects
const FX = {
  click: (t) => { note(fxBus, 620, t, 0.07, { type: 'triangle', gain: 0.25, to: 420 }); },
  tick: (t) => { note(fxBus, 900, t, 0.06, { gain: 0.16, to: 1200 }); },
  select: (t) => { note(fxBus, 520, t, 0.09, { type: 'triangle', gain: 0.22, to: 780 }); },
  no: (t) => { note(fxBus, 220, t, 0.12, { type: 'square', gain: 0.09, to: 170, cut: 900 }); note(fxBus, 180, t + 0.12, 0.16, { type: 'square', gain: 0.09, to: 140, cut: 900 }); },
  draw: (t) => { hiss(fxBus, t, 0.13, { from: 1800, to: 4200, gain: 0.22 }); },
  shuffle: (t) => { for (let i = 0; i < 6; i++) hiss(fxBus, t + i * 0.055, 0.06, { from: 2200 + i * 250, gain: 0.2 }); },
  play: (t) => { hiss(fxBus, t, 0.22, { from: 900, to: 2600, gain: 0.25 }); },
  swish: (t) => { hiss(fxBus, t, 0.2, { from: 500, to: 2400, gain: 0.22, attack: 0.06 }); },
  pop: (t) => { note(fxBus, 260, t, 0.13, { gain: 0.45, to: 880 }); hiss(fxBus, t, 0.04, { from: 2500, gain: 0.2 }); },
  hit: (t) => { note(fxBus, 230, t, 0.15, { type: 'triangle', gain: 0.5, to: 70 }); hiss(fxBus, t, 0.09, { from: 1100, gain: 0.35 }); },
  bonk: (t) => { note(fxBus, 330, t, 0.3, { gain: 0.55, to: 90 }); note(fxBus, 660, t, 0.1, { type: 'triangle', gain: 0.2, to: 300 }); hiss(fxBus, t, 0.12, { from: 500, gain: 0.4 }); },
  clink: (t) => { note(fxBus, 1900, t, 0.3, { gain: 0.16 }); note(fxBus, 2850, t, 0.2, { gain: 0.08 }); },
  faint: (t) => { note(fxBus, 620, t, 0.5, { type: 'triangle', gain: 0.3, to: 130 }); hiss(fxBus, t + 0.38, 0.22, { from: 700, gain: 0.18 }); },
  crumble: (t) => { for (let i = 0; i < 5; i++) hiss(fxBus, t + i * 0.045, 0.09, { from: 900 - i * 120, gain: 0.3 }); },
  boing: (t) => { for (let i = 0; i < 6; i++) note(fxBus, 170 + (i % 2) * 210 - i * 10, t + i * 0.075, 0.11, { type: 'triangle', gain: 0.42 - i * 0.05, to: i % 2 ? 190 : 400 }); },
  heal: (t) => { [72, 76, 79, 84].forEach((n, i) => note(fxBus, hz(n), t + i * 0.055, 0.35, { gain: 0.17 })); },
  buff: (t) => { [67, 72, 76].forEach((n, i) => note(fxBus, hz(n), t + i * 0.05, 0.2, { type: 'triangle', gain: 0.2 })); },
  debuff: (t) => { [70, 66, 61].forEach((n, i) => note(fxBus, hz(n), t + i * 0.07, 0.22, { type: 'triangle', gain: 0.2 })); },
  goo: (t) => { for (let i = 0; i < 4; i++) note(fxBus, 150 + i * 35, t + i * 0.07, 0.12, { gain: 0.38, to: 85 + i * 15 }); },
  cosy: (t) => { note(fxBus, hz(65), t, 0.5, { gain: 0.25, attack: 0.08 }); note(fxBus, hz(72), t + 0.06, 0.5, { gain: 0.18, attack: 0.08 }); },
  magic: (t) => { for (let i = 0; i < 7; i++) note(fxBus, hz(76 + [0, 3, 7, 10, 12, 15, 19][i]), t + i * 0.035, 0.25, { gain: 0.11 }); },
  spark: (t) => { note(fxBus, 1150, t, 0.12, { gain: 0.18, to: 1700 }); note(fxBus, 1700, t + 0.07, 0.15, { gain: 0.14, to: 2300 }); },
  power: (t) => { [60, 64, 67, 72, 76].forEach((n, i) => note(fxBus, hz(n), t + i * 0.07, 0.45, { type: 'triangle', gain: 0.22 })); },
  discard: (t) => { hiss(fxBus, t, 0.2, { from: 3000, to: 700, gain: 0.2 }); },
  turn: (t) => { note(fxBus, hz(72), t, 0.35, { gain: 0.25 }); note(fxBus, hz(79), t + 0.13, 0.5, { gain: 0.25 }); },
  sad: (t) => { [67, 66, 65, 64].forEach((n, i) => note(fxBus, hz(n - 12), t + i * 0.16, 0.3, { type: 'triangle', gain: 0.24 })); },
  emote: (t) => { note(fxBus, 520, t, 0.1, { gain: 0.25, to: 760 }); note(fxBus, 760, t + 0.1, 0.12, { gain: 0.25, to: 600 }); },
  win: (t) => { [65, 69, 72, 77, 76, 77, 81].forEach((n, i) => { note(fxBus, hz(n), t + i * 0.14, 0.6, { type: 'triangle', gain: 0.26 }); note(fxBus, hz(n + 12), t + i * 0.14, 0.4, { gain: 0.1 }); }); },
  lose: (t) => { [69, 67, 65, 60].forEach((n, i) => note(fxBus, hz(n), t + i * 0.26, 0.6, { type: 'triangle', gain: 0.24 })); },
};
export const SOUND_NAMES = Object.keys(FX);
export function sound(name) { if (!ctx || ctx.state !== 'running' || vol.sound <= 0) return; FX[name]?.(ctx.currentTime + 0.005); }
