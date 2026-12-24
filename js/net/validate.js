// Every message from the other player passes through here first. Anything that is
// too big, the wrong shape or out of range is thrown away. Clean copies are built
// field by field, so unknown or dangerous keys never reach the game.
import { NET, PROTOCOL } from '../config.js';
import { CARD } from '../data/cards.js';
import { HERO } from '../data/heroes.js';
import { LAND_IDS } from '../data/lands.js';
import { deckProblem } from '../engine/game.js';

const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const bool = (v) => typeof v === 'boolean';
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCard = (v) => typeof v === 'string' && Object.hasOwn(CARD, v);
const isHero = (v) => typeof v === 'string' && Object.hasOwn(HERO, v);
const isId = (v) => typeof v === 'string' && /^c\d{1,5}$/.test(v);
const isToken = (v) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
export const EMOTES = ['hello', 'nice', 'oops', 'think', 'yum', 'gg'];

/** Names are shown with textContent only; this also trims length and odd characters. */
export function cleanName(v, fallback = 'Friend') {
  if (typeof v !== 'string') return fallback;
  const s = v.slice(0, 200).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, 16).join('') || fallback;
}

function parse(raw, limit) {
  if (typeof raw !== 'string' || raw.length > limit) return null;
  let m; try { m = JSON.parse(raw); } catch { return null; }
  return isObj(m) && typeof m.type === 'string' ? m : null;
}
const cleanTarget = (t) => (isObj(t) && int(t.side, 0, 1) && int(t.lane, 0, 3) ? { side: t.side, lane: t.lane } : undefined);

/** Guest to host. Returns a clean message or null. */
export function readGuest(raw) {
  const m = parse(raw, NET.maxGuestMessage);
  if (!m) return null;
  if (m.type === 'hello') {
    if (!int(m.v, 0, 1e6)) return null;
    if (m.v !== PROTOCOL) return { type: 'hello', v: m.v }; // the host answers "wrong version"
    const out = { type: 'hello', v: m.v, name: cleanName(m.name) };
    if (m.token !== undefined) { if (!isToken(m.token)) return null; out.token = m.token; }
    if (!isHero(m.hero) || !isObj(m.deck) || deckProblem(m.deck)) return null;
    out.hero = m.hero; out.deck = { lanes: m.deck.lanes.slice(), cards: m.deck.cards.slice() };
    return out;
  }
  if (m.v !== PROTOCOL) return null;
  if (['ping', 'pong', 'resync', 'rematch', 'leave'].includes(m.type)) return { type: m.type };
  if (m.type === 'emote') return EMOTES.includes(m.id) ? { type: 'emote', id: m.id } : null;
  if (!int(m.seq, 1, 1e7)) return null;
  const out = { type: m.type, seq: m.seq };
  let target;
  if (m.target !== undefined) { target = cleanTarget(m.target); if (!target) return null; }
  switch (m.type) {
    case 'mulligan': return bool(m.redraw) ? { ...out, redraw: m.redraw } : null;
    case 'playCard':
      if (!isId(m.handId)) return null;
      out.handId = m.handId;
      if (m.lane !== undefined) { if (!int(m.lane, 0, 3)) return null; out.lane = m.lane; }
      if (target) out.target = target;
      return out;
    case 'boing': if (!int(m.lane, 0, 3)) return null; out.lane = m.lane; if (target) out.target = target; return out;
    case 'power': if (target) out.target = target; return out;
    case 'endTurn': case 'concede': return out;
    case 'discard': return Array.isArray(m.handIds) && m.handIds.length <= 30 && m.handIds.every(isId) ? { ...out, handIds: m.handIds.slice() } : null;
  }
  return null;
}

// ------------------------------------------------------------------ host to guest
const N = (lo, hi) => (v) => int(v, lo, hi);
const ONE = (...a) => (v) => a.includes(v);
const VIEW_P = { hp: N(0, 999), maxHp: N(1, 999), sparks: N(0, 99), maxSparks: N(0, 99), drain: N(0, 99), cheaper: N(0, 99), kept: bool, powerUsed: bool, deck: N(0, 60), handCount: N(0, 60) };
const VIEW_CR = { c: isCard, atk: N(0, 999), hp: N(0, 999), max: N(0, 999), tired: bool, woken: bool, boinged: bool, stuck: bool, cosy: bool, ready: bool };
const STATS = { damage: N(0, 1e5), played: N(0, 1e4), fainted: N(0, 1e4), boings: N(0, 1e4), healed: N(0, 1e5) };
function shape(src, spec) {
  if (!isObj(src)) return null;
  const out = {};
  for (const [k, ok] of Object.entries(spec)) { if (!ok(src[k])) return null; out[k] = src[k]; }
  return out;
}
const listOf = (v, max, fn) => { if (!Array.isArray(v) || v.length > max) return null; const out = v.map(fn); return out.includes(null) ? null : out; };

export function cleanView(v, side = 1) {
  const top = shape(v, { me: ONE(side), turn: N(0, 1e4), active: N(0, 1), first: N(0, 1), phase: ONE('mulligan', 'main', 'discard', 'over'), winner: ONE(null, 0, 1, 'draw'), needDiscard: N(0, 60) });
  if (!top || !Array.isArray(v.p) || v.p.length !== 2) return null;
  top.p = [];
  for (let i = 0; i < 2; i++) {
    const q = v.p[i], p = shape(q, VIEW_P); if (!p) return null;
    p.name = cleanName(q.name); if (!isHero(q.hero)) return null; p.hero = q.hero;
    p.lanes = listOf(q.lanes, 4, (l) => (LAND_IDS.includes(l) ? l : null));
    p.discard = listOf(q.discard, 200, (c) => (isCard(c) ? c : null));
    p.stats = shape(q.stats, STATS);
    p.hand = i === side ? listOf(q.hand, 60, (h) => (isObj(h) && isId(h.u) && isCard(h.c) && int(h.cost, 0, 20) ? { u: h.u, c: h.c, cost: h.cost } : null)) : null;
    if (!p.lanes || p.lanes.length !== 4 || !p.discard || !p.stats || (i === side && !p.hand)) return null;
    for (const [k, fn] of [['cr', (c) => shape(c, VIEW_CR)], ['bl', (c) => shape(c, { c: isCard })]]) {
      if (!Array.isArray(q[k]) || q[k].length !== 4) return null;
      p[k] = [];
      for (const x of q[k]) { const y = x === null ? null : fn(x); if (x !== null && !y) return null; p[k].push(y); }
    }
    top.p.push(p);
  }
  top.legal = listOf(v.legal, 2000, (i) => {
    if (!isObj(i) || !['mulligan', 'playCard', 'boing', 'power', 'endTurn'].includes(i.type)) return null;
    const o = { type: i.type };
    if (i.redraw !== undefined) o.redraw = !!i.redraw;
    if (i.handId !== undefined) { if (!isId(i.handId)) return null; o.handId = i.handId; }
    if (i.lane !== undefined) { if (!int(i.lane, 0, 3)) return null; o.lane = i.lane; }
    if (i.target !== undefined) { o.target = cleanTarget(i.target); if (!o.target) return null; }
    return o;
  });
  return top.legal ? top : null;
}

const small = N(-999, 9999);
const FIELDS = {
  side: N(0, 1), lane: (v) => v === null || int(v, 0, 3), u: isId, c: isCard, n: small, hp: small, max: small, atk: small, def: small, sparks: small, turn: small, bonus: small,
  slot: ONE('cr', 'bl'), why: ONE('fainted', 'replaced', 'smashed', 'bounced'), s: ONE('stuck', 'cosy', 'woken'), on: bool, skip: bool, redraw: bool, direct: bool, faint: bool,
  target: (v) => v === null || !!cleanTarget(v), from: ONE(0, 1, 2, 3, 'board', 'discard'), to: N(0, 3), winner: ONE(0, 1, 'draw'), reason: ONE('hp', 'concede'),
};
const NEEDS = {
  flip: ['side'], mulligan: ['side', 'redraw'], turn: ['side', 'turn', 'sparks', 'max'], draw: ['side'], fatigue: ['side', 'n'], cardPlayed: ['side', 'c'], spellDone: ['side', 'c'], enter: ['side', 'lane', 'slot', 'c'],
  leave: ['side', 'lane', 'slot', 'why'], called: ['side', 'c'], fight: ['side'], attack: ['side', 'lane'], damage: ['side', 'lane', 'n', 'hp'], blocked: ['side', 'lane'], hurtPlayer: ['side', 'n', 'hp'], heal: ['side', 'lane', 'n', 'hp'],
  healPlayer: ['side', 'n', 'hp'], buff: ['side', 'lane', 'atk', 'def'], stats: ['side', 'lane', 'atk', 'hp', 'max'], status: ['side', 'lane', 's', 'on'], boing: ['side', 'lane'], power: ['side'], trigger: ['side', 'lane', 'slot'],
  discard: ['side', 'c'], toHand: ['side', 'c'], scoot: ['side', 'from', 'to'], sparks: ['side', 'n'], drain: ['side', 'n'], cheaper: ['side', 'n'], mustDiscard: ['side', 'n'], over: ['winner'],
};
export function cleanEvents(list, me = 1) {
  if (!Array.isArray(list) || list.length > 1500) return [];
  const out = [];
  for (const ev of list) {
    if (!isObj(ev) || typeof ev.e !== 'string' || !Object.hasOwn(NEEDS, ev.e)) continue;
    const o = { e: ev.e };
    for (const k of Object.keys(FIELDS)) if (Object.hasOwn(ev, k) && FIELDS[k](ev[k])) o[k] = k === 'target' && ev[k] ? cleanTarget(ev[k]) : ev[k];
    if (!NEEDS[ev.e].every((k) => k in o)) continue;
    if (['draw', 'toHand'].includes(ev.e) && ev.side === me && !(o.u && o.c)) continue;
    if (ev.e === 'enter' && ev.slot === 'cr' && !('atk' in o && 'hp' in o && 'max' in o)) continue;
    if (ev.e === 'enter' && o.c && (CARD[o.c].type === 'creature') !== (o.slot === 'cr')) continue;
    out.push(o);
  }
  return out;
}

/** Host to guest. Returns a clean message or null. */
export function readHost(raw) {
  const m = parse(raw, NET.maxHostMessage);
  if (!m) return null;
  switch (m.type) {
    case 'ping': case 'pong': case 'full': return { type: m.type };
    case 'welcome': return isToken(m.token) ? { type: 'welcome', token: m.token, name: cleanName(m.name) } : null;
    case 'refuse': return { type: 'refuse', why: ['version', 'deck', 'over'].includes(m.why) ? m.why : 'deck' };
    case 'bye': return { type: 'bye', why: ['closed', 'timeout'].includes(m.why) ? m.why : 'closed' };
    case 'emote': return EMOTES.includes(m.id) ? { type: 'emote', id: m.id } : null;
    case 'rematch': return bool(m.host) && bool(m.guest) ? { type: 'rematch', host: m.host, guest: m.guest } : null;
    case 'error': return { type: 'error', seq: int(m.seq, 0, 1e7) ? m.seq : 0, text: typeof m.text === 'string' ? m.text.slice(0, 80) : 'That move was refused.' };
    case 'state': {
      const view = cleanView(m.view);
      return view && int(m.seq, 1, 1e8) ? { type: 'state', seq: m.seq, fresh: !!m.fresh, view, events: cleanEvents(m.events) } : null;
    }
  }
  return null;
}
