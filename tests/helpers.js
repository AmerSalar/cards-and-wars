import { Game } from '../js/engine/game.js';
import { DECKS } from '../js/data/decks.js';
import { CARD } from '../js/data/cards.js';

/** Builds a mid-game position. Side 0 is active, on turn 5, with 10 Sparks. */
export function scene(me = {}, foe = {}, seed = 7) {
  const pl = (o) => ({ name: 'T', hero: o.hero || 'nutmeg', deck: DECKS[0] });
  const g = new Game([pl(me), pl(foe)], { seed, first: 0 });
  const s = g.s;
  Object.assign(s, { phase: 'main', turn: 5, active: 0 });
  [me, foe].forEach((o, i) => {
    const p = s.p[i];
    const cards = [o.hand, o.play].flat().filter(Boolean);
    const land = cards.map((c) => CARD[c].landscape).find((l) => l !== 'neutral') || 'swamp';
    p.lanes = o.lanes || [land, land, land, land];
    p.hand = cards.map((c, k) => ({ u: `t${i}${k}`, c }));
    p.deck = (o.deck || Array(10).fill('wafflewader')).map((c) => ({ u: 0, c }));
    p.discard = (o.discard || []).slice();
    p.hp = o.hp ?? 20;
    p.sparks = o.sparks ?? 10; p.maxSparks = 10; p.turns = 8; p.kept = true;
    (o.cr || []).forEach((c, l) => {
      if (!c) return;
      const [id, over] = Array.isArray(c) ? c : [c, {}];
      const card = CARD[id];
      p.cr[l] = { u: `b${i}${l}`, c: id, atk: card.atk, hp: card.def, max: card.def, buffs: [], tired: false, woken: false, boinged: false, stuck: false, cosy: false, ...over };
    });
    (o.bl || []).forEach((c, l) => { if (c) p.bl[l] = { u: `k${i}${l}`, c }; });
  });
  g.takeEvents();
  const must = (r) => { if (!r.ok) throw new Error(r.error); };
  return {
    g, s, me: s.p[0], foe: s.p[1],
    play(id, where, side = 0) {
      const h = s.p[side].hand.find((x) => x.c === id);
      const it = { type: 'playCard', handId: h.u };
      if (typeof where === 'number') it.lane = where; else if (where) it.target = where;
      must(g.apply(side, it));
      return this;
    },
    boing(lane, target) { must(g.apply(0, target ? { type: 'boing', lane, target } : { type: 'boing', lane })); return this; },
    end() { must(g.apply(s.active, { type: 'endTurn' })); return this; },
    atk: (side, lane) => g.atkOf(side, lane),
    hp: (side, lane) => s.p[side].cr[lane]?.hp ?? null,
  };
}
export const F = (lane) => ({ side: 1, lane });
export const A = (lane) => ({ side: 0, lane });
