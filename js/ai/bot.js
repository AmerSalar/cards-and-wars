// The practice bot. It is given only viewFor(game, side), the same information a
// human in its seat would see, plus the list of cards in its own deck.
// It imagines the rest: the enemy hand becomes blank cards, and its own deck is
// reshuffled with private randomness. It therefore cannot peek.
import { Game, RULES, boingOf } from '../engine/game.js';
import { nextRandom, shuffle } from '../engine/rng.js';
import { CARD } from '../data/cards.js';

/** Builds a playable guess of the game from one player's view. */
export function imagine(view, myCards, rng) {
  const g = new Game(null, { quiet: true });
  const me = view.me;
  const left = myCards.slice();
  const take = (c) => { const i = left.indexOf(c); if (i >= 0) left.splice(i, 1); };
  const mine = view.p[me];
  mine.hand.forEach((h) => take(h.c));
  mine.discard.forEach(take);
  mine.cr.forEach((c) => c && take(c.c));
  mine.bl.forEach((b) => b && take(b.c));
  shuffle(rng, left);
  g.s = {
    rng: Math.floor(nextRandom(rng) * 1e9), uid: 1000, turn: view.turn, active: view.active, first: view.first,
    phase: view.phase, winner: view.winner,
    p: view.p.map((p, i) => ({
      name: '', hero: p.hero, lanes: p.lanes, maxHp: p.maxHp, hp: p.hp, sparks: p.sparks, maxSparks: p.maxSparks,
      turns: p.maxSparks ? p.maxSparks - RULES.startSparks + 1 : 0, drain: p.drain, fatigue: 0, powerUsed: p.powerUsed, kept: p.kept,
      cheaper: p.cheaper, played: 0, stats: { ...p.stats },
      deck: Array.from({ length: p.deck }, (_, k) => ({ u: 'd' + k, c: i === me ? left[k] ?? 'blank' : 'blank' })),
      hand: i === me ? p.hand.map((h) => ({ u: h.u, c: h.c })) : Array.from({ length: p.handCount }, (_, k) => ({ u: 'h' + k, c: 'blank' })),
      discard: p.discard.slice(),
      cr: p.cr.map(() => null), bl: p.bl.map((b) => b && { u: 'b', c: b.c }),
    })),
  };
  // Put creatures in with their visible stats. The gap between the visible ATK and
  // the ATK the auras would give is stored as the creature's own ATK.
  view.p.forEach((p, i) => p.cr.forEach((c, lane) => {
    if (c) g.s.p[i].cr[lane] = { u: 'x', c: c.c, atk: 0, hp: c.hp, max: c.max, buffs: [], tired: c.tired, woken: c.woken, boinged: c.boinged, stuck: c.stuck, cosy: c.cosy };
  }));
  view.p.forEach((p, i) => p.cr.forEach((c, lane) => {
    if (!c) return;
    const cr = g.s.p[i].cr[lane];
    cr.atk = 100; // avoid the clamp at zero while measuring
    cr.atk = c.atk - (g.atkOf(i, lane) - 100);
  }));
  return g;
}

const creatureValue = (g, side, lane) => {
  const cr = g.s.p[side].cr[lane];
  if (!cr || cr.hp <= 0) return 0;
  const card = CARD[cr.c];
  let v = 1 + g.atkOf(side, lane) * 1.25 + cr.hp * 0.8;
  if (boingOf(card)) v += 0.9;
  if (cr.cosy) v += 1.2;
  if (card.effects.some((e) => e.st === 'aura' || e.st === 'tough' || e.on === 'end')) v += 0.8;
  return v;
};

function evaluate(g, me) {
  const s = g.s, a = s.p[me], b = s.p[1 - me];
  if (s.phase === 'over') return s.winner === me ? 1e5 : s.winner === 'draw' ? -500 : -1e5;
  let v = a.hp * 0.75 - b.hp * 0.95;
  if (a.hp < 9) v -= (9 - a.hp) * 1.1;
  if (b.hp < 9) v += (9 - b.hp) * 0.8;
  v += Math.min(a.hand.length, 8) * 1.5 - Math.min(b.hand.length, 8) * 1.4;
  for (let l = 0; l < RULES.lanes; l++) {
    v += creatureValue(g, me, l) - creatureValue(g, 1 - me, l);
    if (a.bl[l]) v += 0.8 + CARD[a.bl[l].c].cost * 0.8;
    if (b.bl[l]) v -= 0.8 + CARD[b.bl[l].c].cost * 0.8;
    const foe = b.cr[l], mine = a.cr[l];
    // What the enemy threatens next turn.
    if (foe && !foe.stuck) {
      const hit = g.atkOf(1 - me, l);
      if (!mine) v -= hit * (a.hp <= hit ? 6 : 0.7);
      else if (hit >= mine.hp && !mine.cosy) v -= creatureValue(g, me, l) * 0.3;
    }
    if (mine && !foe) v += g.atkOf(me, l) * 0.35;
  }
  if (!a.powerUsed) v += 3;
  return v;
}

/** Scores the position after finishing the turn from here. */
function scoreAfterTurn(g, me) {
  const c = g.clone();
  if (c.s.phase === 'main' && c.s.active === me) c.fightAndEnd();
  return evaluate(c, me);
}

/**
 * Picks one intent. opts: { level: 'easy' | 'normal', cards: own deck list, rng: { rng: int } }
 */
export function chooseIntent(view, opts) {
  const { level = 'normal', cards, rng } = opts;
  const mine = view.p[view.me];
  if (view.phase === 'mulligan') {
    const cheap = mine.hand.filter((h) => CARD[h.c].cost <= 3 && CARD[h.c].type === 'creature').length;
    return { type: 'mulligan', redraw: cheap < 1 };
  }
  if (view.phase === 'discard') {
    const worst = mine.hand.slice().sort((x, y) => keepValue(x.c, view) - keepValue(y.c, view));
    return { type: 'discard', handIds: worst.slice(0, view.needDiscard).map((h) => h.u) };
  }
  const base = imagine(view, cards, rng);
  const noise = level === 'easy' ? 11 : 0.15;
  let best = { type: 'endTurn' };
  let bestScore = scoreAfterTurn(base, view.me) + (level === 'easy' ? 1 : 0.2);
  for (const it of view.legal) {
    if (it.type === 'endTurn') continue;
    if (level === 'easy' && nextRandom(rng) < (it.type === 'playCard' ? 0.3 : 0.6)) continue; // overlooks things
    const g = base.clone();
    if (!g.apply(view.me, it).ok) continue;
    const score = scoreAfterTurn(g, view.me) + (nextRandom(rng) - 0.5) * noise;
    if (score > bestScore) { bestScore = score; best = it; }
  }
  return best;
}

function keepValue(id, view) {
  const card = CARD[id];
  const fits = card.landscape === 'neutral' || view.p[view.me].lanes.includes(card.landscape);
  return (fits ? 5 : 0) + (card.cost <= view.p[view.me].maxSparks ? 2 : 0) + card.cost * 0.3;
}
