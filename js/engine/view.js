// What one player is allowed to know. Everything sent to the guest goes through
// viewFor() and eventsFor(), so hidden information cannot leak by accident.
import { RULES } from './game.js';

export function viewFor(game, side) {
  const s = game.s;
  return {
    me: side, turn: s.turn, active: s.active, first: s.first, phase: s.phase, winner: s.winner,
    needDiscard: s.phase === 'discard' && s.active === side ? s.p[side].hand.length - RULES.handLimit : 0,
    p: s.p.map((p, i) => ({
      name: p.name, hero: p.hero, lanes: p.lanes.slice(), hp: Math.max(0, p.hp), maxHp: p.maxHp,
      sparks: p.sparks, maxSparks: p.maxSparks, drain: p.drain, cheaper: p.cheaper, kept: p.kept, powerUsed: p.powerUsed,
      deck: p.deck.length, handCount: p.hand.length, discard: p.discard.slice(), stats: { ...p.stats },
      hand: i === side ? p.hand.map((h) => ({ u: h.u, c: h.c, cost: game.costOf(i, h.c) })) : null,
      cr: p.cr.map((c, lane) => c && {
        c: c.c, atk: game.atkOf(i, lane), hp: Math.max(0, c.hp), max: c.max,
        tired: c.tired, woken: c.woken, boinged: c.boinged, stuck: c.stuck, cosy: c.cosy, ready: game.ready(i, lane),
      }),
      bl: p.bl.map((b) => b && { c: b.c }),
    })),
    legal: game.legal(side),
  };
}

/** Removes the identity of cards the other player drew. */
export function eventsFor(events, side) {
  return events.map((ev) => {
    if (ev.side === side) return ev;
    if (ev.e === 'draw') return { e: 'draw', side: ev.side };
    if ('u' in ev) { const { u, ...rest } = ev; void u; return rest; }
    return ev;
  });
}
