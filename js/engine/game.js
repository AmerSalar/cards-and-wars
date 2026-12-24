// The rules of Cards and Wars. Pure logic: no DOM, no Three.js, no network.
// Practice, the multiplayer host, the bot's look-ahead and the tests all use it.
import { nextRandom, randInt, shuffle } from './rng.js';
import { CARD } from '../data/cards.js';
import { HERO } from '../data/heroes.js';

export const RULES = {
  hp: 25, lanes: 4, deck: 30, copies: 2, opening: 5, handLimit: 8, startSparks: 3, maxSparks: 10,
  // Going first is a real advantage, so the player who goes second gets this many
  // bonus Sparks on each of their first `biscuitTurns` turns. Set to 0 to turn it off.
  biscuit: 2, biscuitTurns: 2,
};

const PICKS = { pickFoe: ['cr', 'foe'], pickAlly: ['cr', 'ally'], pickAny: ['cr', 'any'], pickFoeB: ['bl', 'foe'] };

/** Which kind of target a list of effects asks the player to choose, or null. */
export function pickOf(effects) {
  for (const e of effects) for (const a of e.do || []) if (PICKS[a[2]]) return a[2];
  return null;
}
export const boingOf = (card) => card.effects.find((e) => e.on === 'boing') || null;

const isLane = (n) => Number.isInteger(n) && n >= 0 && n < RULES.lanes;

/** Returns an error string, or null when a deck is legal. */
export function deckProblem(deck) {
  if (!deck || !Array.isArray(deck.lanes) || !Array.isArray(deck.cards)) return 'This deck is damaged.';
  const LANDS = ['swamp', 'meadow', 'peaks', 'woods', 'desert'];
  if (deck.lanes.length !== RULES.lanes || !deck.lanes.every((l) => LANDS.includes(l))) return 'Choose a landscape for all 4 lanes.';
  if (deck.cards.length !== RULES.deck) return `A deck needs exactly ${RULES.deck} cards. This one has ${deck.cards.length}.`;
  const count = {};
  for (const id of deck.cards) {
    if (typeof id !== 'string' || !Object.hasOwn(CARD, id)) return 'This deck has an unknown card.';
    count[id] = (count[id] || 0) + 1;
    if (count[id] > RULES.copies) return `Only ${RULES.copies} copies of ${CARD[id].name} are allowed.`;
    const land = CARD[id].landscape;
    if (land !== 'neutral' && !deck.lanes.includes(land)) return `${CARD[id].name} has no matching lane.`;
  }
  return null;
}

export class Game {
  /**
   * players: [{ name, hero, deck: { lanes, cards } }, ...]
   * opts: seed, first (0|1), stacked (keep deck order; index 0 is drawn first), hp ([a, b])
   */
  constructor(players, opts = {}) {
    this.events = [];
    this.quiet = !!opts.quiet;
    if (!players) return; // used by clone()
    const s = (this.s = {
      rng: (opts.seed ?? 1) | 0, uid: 0, turn: 0, active: 0, first: 0, phase: 'mulligan', winner: null, p: [],
    });
    players.forEach((pl, i) => {
      const problem = opts.stacked ? null : deckProblem(pl.deck);
      if (problem) throw new Error(problem);
      const cards = opts.stacked ? pl.deck.cards.slice() : shuffle(s, pl.deck.cards.slice());
      s.p.push({
        name: pl.name, hero: pl.hero, lanes: pl.deck.lanes.slice(),
        deck: cards.map((c) => ({ u: 0, c })).reverse(), // top of the deck is the last item
        hand: [], discard: [], hp: opts.hp ? opts.hp[i] : RULES.hp, maxHp: RULES.hp,
        sparks: 0, maxSparks: 0, turns: 0, drain: 0, fatigue: 0, powerUsed: false, kept: false,
        cheaper: 0, played: 0,
        cr: [null, null, null, null], bl: [null, null, null, null],
        stats: { damage: 0, played: 0, fainted: 0, boings: 0, healed: 0 },
      });
    });
    s.first = opts.first ?? (nextRandom(s) < 0.5 ? 0 : 1);
    s.active = s.first;
    this.emit({ e: 'flip', side: s.first });
    for (const side of [0, 1]) for (let i = 0; i < RULES.opening; i++) this.drawOne(side);
  }

  clone() {
    const g = new Game(null, { quiet: true });
    const s = this.s;
    g.s = { ...s, p: s.p.map((p) => ({
      ...p, lanes: p.lanes, deck: p.deck.slice(), hand: p.hand.slice(), discard: p.discard.slice(),
      cr: p.cr.map((c) => c && { ...c, buffs: c.buffs.slice() }), bl: p.bl.map((b) => b && { ...b }), stats: { ...p.stats },
    })) };
    return g;
  }

  emit(ev) { if (!this.quiet) this.events.push(ev); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // ---------------------------------------------------------------- queries
  cond(c, side, lane, cr) {
    if (!c) return true;
    const me = this.s.p[side], foe = this.s.p[1 - side];
    if (c.empty) return lane != null && !foe.cr[lane];
    if (c.building) return lane != null && !!me.bl[lane];
    if (c.hurt) return !!cr && cr.hp < cr.max;
    if (c.allies) return me.cr.filter(Boolean).length >= c.allies;
    if (c.hand) return me.hand.length >= c.hand;
    if (c.handMax) return me.hand.length <= c.handMax;
    if (c.hp) return me.hp <= c.hp;
    if (c.combo) return me.played > 1; // the card being resolved counts as one
    if (c.foeStuck) return lane != null && !!foe.cr[lane] && foe.cr[lane].stuck;
    return false;
  }

  count(per, side) {
    const me = this.s.p[side], foe = this.s.p[1 - side];
    switch (per) {
      case 'allies': return me.cr.filter(Boolean).length;
      case 'foes': return foe.cr.filter(Boolean).length;
      case 'hand': return me.hand.length;
      case 'spells': return me.discard.filter((c) => CARD[c]?.type === 'spell').length;
      case 'buildings': return me.bl.filter(Boolean).length;
    }
    return 0;
  }
  amount(n, side) { return typeof n === 'number' ? n : Math.min(n.max ?? 99, n.n * this.count(n.per, side)); }

  atkOf(side, lane) {
    const me = this.s.p[side], foe = this.s.p[1 - side], cr = me.cr[lane];
    if (!cr) return 0;
    let a = cr.atk;
    for (const b of cr.buffs) a += b.n;
    for (const e of CARD[cr.c].effects) {
      if (e.st !== 'self') continue;
      if (e.per) a += Math.min(e.max ?? 99, e.n * this.count(e.per, side));
      else if (this.cond(e.if, side, lane, cr)) a += e.n;
    }
    for (let l = 0; l < RULES.lanes; l++) {
      const mate = me.cr[l];
      if (mate && l !== lane) for (const e of CARD[mate.c].effects) {
        if (e.st === 'aura' && (e.t === 'others' || (e.t === 'adj' && Math.abs(l - lane) === 1))) a += e.n;
      }
    }
    if (me.bl[lane]) for (const e of CARD[me.bl[lane].c].effects) if (e.st === 'aura' && e.t === 'lane') a += e.n;
    for (const x of [foe.cr[lane], foe.bl[lane]]) {
      if (x) for (const e of CARD[x.c].effects) if (e.st === 'aura' && e.t === 'foe') a += e.n;
    }
    return Math.max(0, a);
  }

  has(cr, st) { return CARD[cr.c].effects.some((e) => e.st === st); }
  costOf(side, card) { return Math.max(0, CARD[card].cost - this.s.p[side].cheaper); }

  ready(side, lane) {
    const cr = this.s.p[side].cr[lane];
    if (!cr || cr.stuck) return false;
    if (cr.tired && !cr.woken && !this.has(cr, 'quick')) return false;
    if (cr.boinged && !boingOf(CARD[cr.c]).keep) return false;
    return this.atkOf(side, lane) > 0;
  }

  /** Legal targets for a pick such as 'pickFoe', as { side, lane } objects. */
  targets(side, pick) {
    const [slot, whose] = PICKS[pick];
    const out = [];
    for (const sd of [0, 1]) {
      if ((whose === 'foe' && sd === side) || (whose === 'ally' && sd !== side)) continue;
      for (let lane = 0; lane < RULES.lanes; lane++) {
        const x = this.s.p[sd][slot][lane];
        if (!x) continue;
        if (sd !== side && slot === 'cr' && this.has(x, 'sly')) continue;
        out.push({ side: sd, lane });
      }
    }
    return out;
  }

  checkTarget(side, effects, target) {
    const pick = pickOf(effects);
    if (!pick) return target == null ? null : 'That does not need a target.';
    const ok = this.targets(side, pick);
    if (!ok.length) return 'There is nothing to choose.';
    if (!target || typeof target !== 'object') return 'Choose a target.';
    return ok.some((t) => t.side === target.side && t.lane === target.lane) ? null : 'That is not a valid target.';
  }

  /** Validates an intent from `side`. Returns an error string, or null when it is legal. */
  check(side, it) {
    const s = this.s;
    if (!it || typeof it !== 'object' || (side !== 0 && side !== 1)) return 'Bad message.';
    if (s.phase === 'over') return 'The match has ended.';
    if (it.type === 'concede') return null;
    const me = s.p[side];
    if (it.type === 'mulligan') {
      if (s.phase !== 'mulligan') return 'The opening hand is already settled.';
      if (me.kept) return 'You already chose your opening hand.';
      return typeof it.redraw === 'boolean' ? null : 'Bad message.';
    }
    if (s.phase === 'mulligan') return 'Choose your opening hand first.';
    if (s.active !== side) return 'It is not your turn.';
    if (it.type === 'discard') {
      if (s.phase !== 'discard') return 'There is nothing to discard.';
      const need = me.hand.length - RULES.handLimit;
      if (!Array.isArray(it.handIds) || it.handIds.length !== need) return `Choose ${need} to discard.`;
      if (new Set(it.handIds).size !== need) return 'Choose different cards.';
      return it.handIds.every((u) => me.hand.some((h) => h.u === u)) ? null : 'That card is not in your hand.';
    }
    if (s.phase !== 'main') return 'Discard down to 8 cards first.';
    switch (it.type) {
      case 'endTurn': return null;
      case 'playCard': {
        const h = me.hand.find((x) => x.u === it.handId);
        if (!h) return 'That card is not in your hand.';
        const card = CARD[h.c];
        if (this.costOf(side, h.c) > me.sparks) return 'Not enough Sparks.';
        if (card.type === 'spell') {
          if (it.lane != null) return 'Spells are not placed in lanes.';
          if (card.landscape !== 'neutral' && !me.lanes.includes(card.landscape)) return 'You have no matching landscape.';
          return this.checkTarget(side, card.effects, it.target);
        }
        if (it.target != null) return 'That does not need a target.';
        if (!isLane(it.lane)) return 'Choose a lane.';
        return me.lanes[it.lane] === card.landscape ? null : 'That landscape does not match.';
      }
      case 'boing': {
        if (!isLane(it.lane)) return 'Choose a creature.';
        const cr = me.cr[it.lane];
        const b = cr && boingOf(CARD[cr.c]);
        if (!b) return 'That creature has no Boing.';
        if (cr.tired) return 'It cannot Boing on the turn it arrives.';
        if (cr.boinged) return 'It has already Boinged this turn.';
        if (b.cost > me.sparks) return 'Not enough Sparks.';
        return this.checkTarget(side, [b], it.target);
      }
      case 'power':
        if (me.powerUsed) return 'Your hero power is already used.';
        return this.checkTarget(side, HERO[me.hero].effects, it.target);
    }
    return 'Bad message.';
  }

  /** Every legal intent for `side`, except discard choices and conceding. */
  legal(side) {
    const s = this.s, me = s.p[side], out = [];
    if (s.phase === 'mulligan') return me.kept ? [] : [{ type: 'mulligan', redraw: false }, { type: 'mulligan', redraw: true }];
    if (s.phase !== 'main' || s.active !== side) return [];
    const add = (base, effects) => {
      const pick = pickOf(effects);
      if (!pick) out.push(base);
      else for (const target of this.targets(side, pick)) out.push({ ...base, target });
    };
    for (const h of me.hand) {
      const card = CARD[h.c];
      if (!card || this.costOf(side, h.c) > me.sparks) continue;
      if (card.type === 'spell') {
        if (card.landscape === 'neutral' || me.lanes.includes(card.landscape)) add({ type: 'playCard', handId: h.u }, card.effects);
      } else {
        me.lanes.forEach((l, lane) => { if (l === card.landscape) out.push({ type: 'playCard', handId: h.u, lane }); });
      }
    }
    for (let lane = 0; lane < RULES.lanes; lane++) {
      const cr = me.cr[lane], b = cr && boingOf(CARD[cr.c]);
      if (b && !cr.tired && !cr.boinged && b.cost <= me.sparks) add({ type: 'boing', lane }, [b]);
    }
    if (!me.powerUsed) add({ type: 'power' }, HERO[me.hero].effects);
    out.push({ type: 'endTurn' });
    return out;
  }

  // ---------------------------------------------------------------- actions
  /** Applies an intent. Returns { ok, error }. Events are collected with takeEvents(). */
  apply(side, it) {
    const error = this.check(side, it);
    if (error) return { ok: false, error };
    const s = this.s, me = s.p[side];
    switch (it.type) {
      case 'concede':
        s.phase = 'over'; s.winner = 1 - side;
        this.emit({ e: 'over', winner: s.winner, reason: 'concede' });
        break;
      case 'mulligan': this.mulligan(side, it.redraw); break;
      case 'playCard': this.playCard(side, it); break;
      case 'boing': {
        const cr = me.cr[it.lane], b = boingOf(CARD[cr.c]);
        cr.boinged = true;
        me.sparks -= b.cost;
        me.stats.boings++;
        this.emit({ e: 'boing', side, lane: it.lane, c: cr.c, sparks: me.sparks, target: it.target || null });
        this.run(b, { side, lane: it.lane, src: cr, pick: it.target });
        this.settle();
        break;
      }
      case 'power':
        me.powerUsed = true;
        this.emit({ e: 'power', side, target: it.target || null });
        for (const e of HERO[me.hero].effects) this.run(e, { side, lane: null, src: null, pick: it.target });
        this.settle();
        break;
      case 'endTurn': this.fightAndEnd(); break;
      case 'discard':
        for (const u of it.handIds) this.discardFromHand(side, me.hand.findIndex((h) => h.u === u));
        this.passTurn();
        break;
    }
    return { ok: true, error: null };
  }

  mulligan(side, redraw) {
    const s = this.s, me = s.p[side];
    me.kept = true;
    this.emit({ e: 'mulligan', side, redraw });
    if (redraw) {
      for (const h of me.hand) me.deck.push({ u: 0, c: h.c });
      me.hand = [];
      shuffle(s, me.deck);
      for (let i = 0; i < RULES.opening; i++) this.drawOne(side);
    }
    if (s.p[1 - side].kept) this.startTurn(s.first);
  }

  startTurn(side) {
    const s = this.s, me = s.p[side];
    s.active = side; s.phase = 'main'; s.turn++;
    me.turns++;
    me.maxSparks = Math.min(RULES.maxSparks, RULES.startSparks + me.turns - 1);
    me.sparks = Math.max(0, me.maxSparks - me.drain);
    const late = side !== s.first && me.turns <= RULES.biscuitTurns ? RULES.biscuit : 0;
    me.sparks += late;
    me.drain = 0; me.played = 0; me.cheaper = 0;
    for (const cr of me.cr) if (cr) { cr.tired = false; cr.woken = false; cr.boinged = false; }
    for (const p of s.p) for (const cr of p.cr) if (cr) cr.buffs = cr.buffs.filter((b) => !(b.until === 'start' && b.side === side));
    this.emit({ e: 'turn', side, turn: s.turn, sparks: me.sparks, max: me.maxSparks, bonus: late });
    this.flushStats();
    this.drawOne(side);
    if (!this.settle()) return;
    this.triggerAll(side, 'start');
  }

  playCard(side, it) {
    const me = this.s.p[side];
    const i = me.hand.findIndex((h) => h.u === it.handId);
    const h = me.hand[i], card = CARD[h.c];
    me.sparks -= this.costOf(side, h.c);
    me.cheaper = 0;
    me.hand.splice(i, 1);
    me.played++; me.stats.played++;
    this.emit({ e: 'cardPlayed', side, u: h.u, c: h.c, lane: it.lane ?? null, target: it.target || null, sparks: me.sparks });
    if (card.type === 'spell') {
      for (const e of card.effects) this.run(e, { side, lane: null, src: null, pick: it.target });
      me.discard.push(h.c);
      this.emit({ e: 'spellDone', side, c: h.c });
      if (this.settle()) this.triggerAll(side, 'spell');
      return;
    }
    const lane = it.lane;
    if (card.type === 'building') {
      if (me.bl[lane]) this.leave(side, lane, 'bl', 'replaced');
      me.bl[lane] = { u: h.u, c: h.c };
      this.emit({ e: 'enter', side, lane, slot: 'bl', u: h.u, c: h.c });
      this.flushStats();
      for (const e of card.effects) if (e.on === 'play') this.run(e, { side, lane, src: null });
    } else {
      if (me.cr[lane]) this.leave(side, lane, 'cr', 'replaced');
      const cr = this.enter(side, lane, h);
      for (const e of card.effects) if (e.on === 'play') this.run(e, { side, lane, src: cr });
      if (!this.settle()) return;
      const b = me.bl[lane];
      if (b && me.cr[lane] === cr) for (const e of CARD[b.c].effects) {
        if (e.on === 'laneplay') { this.emit({ e: 'trigger', side, lane, slot: 'bl' }); this.run(e, { side, lane, src: cr, played: true }); }
      }
    }
    this.settle();
  }

  enter(side, lane, h) {
    const card = CARD[h.c];
    const cr = { u: h.u, c: h.c, atk: card.atk, hp: card.def, max: card.def, buffs: [], tired: true, woken: false, boinged: false, stuck: false, cosy: false };
    this.s.p[side].cr[lane] = cr;
    this.emit({ e: 'enter', side, lane, slot: 'cr', u: h.u, c: h.c, atk: this.quiet ? 0 : this.atkOf(side, lane), hp: cr.hp, max: cr.max });
    this.flushStats();
    return cr;
  }

  leave(side, lane, slot, why) {
    const p = this.s.p[side], x = p[slot][lane];
    p[slot][lane] = null;
    if (why !== 'bounced') p.discard.push(x.c);
    this.emit({ e: 'leave', side, lane, slot, c: x.c, why });
    return x;
  }

  fightAndEnd() {
    const s = this.s, side = s.active, me = s.p[side], foe = s.p[1 - side];
    const skip = s.turn === 1;
    this.emit({ e: 'fight', side, skip });
    if (!skip) for (let lane = 0; lane < RULES.lanes; lane++) {
      if (this.ready(side, lane)) { this.attack(side, lane); if (s.phase === 'over') return; }
    }
    this.triggerAll(side, 'end');
    if (s.phase === 'over') return;
    for (const p of s.p) for (const cr of p.cr) if (cr) cr.buffs = cr.buffs.filter((b) => b.until !== 'end');
    for (let l = 0; l < RULES.lanes; l++) if (me.cr[l]?.stuck) { me.cr[l].stuck = false; this.emit({ e: 'status', side, lane: l, s: 'stuck', on: false }); }
    this.flushStats();
    if (me.hand.length > RULES.handLimit) {
      s.phase = 'discard';
      this.emit({ e: 'mustDiscard', side, n: me.hand.length - RULES.handLimit });
    } else this.passTurn();
    void foe;
  }
  passTurn() { this.startTurn(1 - this.s.active); }

  /** One creature attacks its lane. Both creatures hurt each other at once. */
  attack(side, lane) {
    const s = this.s, me = s.p[side], foe = s.p[1 - side], cr = me.cr[lane];
    for (const e of CARD[cr.c].effects) if (e.on === 'attack') {
      this.emit({ e: 'trigger', side, lane, slot: 'cr' });
      this.run(e, { side, lane, src: cr });
    }
    if (!this.settle() || me.cr[lane] !== cr) return;
    const a = this.atkOf(side, lane), target = foe.cr[lane];
    this.emit({ e: 'attack', side, lane, direct: !target });
    if (!target) this.hurtPlayer(1 - side, a, side);
    else {
      const b = this.atkOf(1 - side, lane), before = target.hp;
      const dealt = this.hurtCreature(1 - side, lane, a, side);
      this.hurtCreature(side, lane, b, 1 - side);
      if (dealt > before && this.has(cr, 'splat')) this.hurtPlayer(1 - side, dealt - before, side);
    }
    this.settle();
  }

  // ---------------------------------------------------------------- building blocks
  drawOne(side, filter) {
    const p = this.s.p[side];
    if (!p.deck.length) {
      if (filter) return;
      p.fatigue++;
      this.emit({ e: 'fatigue', side, n: p.fatigue });
      this.hurtPlayer(side, p.fatigue, null);
      return;
    }
    const h = p.deck.pop();
    h.u = 'c' + ++this.s.uid;
    p.hand.push(h);
    this.emit({ e: 'draw', side, u: h.u, c: h.c });
  }

  discardFromHand(side, i) {
    const p = this.s.p[side], [h] = p.hand.splice(i, 1);
    p.discard.push(h.c);
    this.emit({ e: 'discard', side, u: h.u, c: h.c });
  }

  hurtPlayer(side, n, by) {
    if (n <= 0) return;
    const p = this.s.p[side];
    p.hp -= n;
    if (by != null && by !== side) this.s.p[by].stats.damage += n;
    this.emit({ e: 'hurtPlayer', side, n, hp: Math.max(0, p.hp) });
  }

  /** Returns the damage that landed (0 when blocked). */
  hurtCreature(side, lane, n, by) {
    const cr = this.s.p[side].cr[lane];
    if (!cr || n <= 0) return 0;
    if (cr.cosy) {
      cr.cosy = false;
      this.emit({ e: 'blocked', side, lane });
      return 0;
    }
    for (const e of CARD[cr.c].effects) if (e.st === 'tough') n -= e.n;
    if (n <= 0) { this.emit({ e: 'damage', side, lane, n: 0, hp: cr.hp }); return 0; }
    const real = Math.min(n, Math.max(0, cr.hp));
    cr.hp -= n;
    cr.wasHurt = true;
    if (by != null && by !== side) this.s.p[by].stats.damage += real;
    this.emit({ e: 'damage', side, lane, n, hp: Math.max(0, cr.hp) });
    return n;
  }

  /** Runs triggers on every card `side` owns, left to right, creature before building. */
  triggerAll(side, on) {
    const p = this.s.p[side];
    const list = [];
    for (let lane = 0; lane < RULES.lanes; lane++) for (const slot of ['cr', 'bl']) if (p[slot][lane]) list.push([lane, slot, p[slot][lane]]);
    for (const [lane, slot, x] of list) {
      if (p[slot][lane] !== x) continue; // it left before its turn came
      for (const e of CARD[x.c].effects) if (e.on === on) {
        if (!this.cond(e.if, side, lane, slot === 'cr' ? x : null)) continue;
        this.emit({ e: 'trigger', side, lane, slot });
        this.run(e, { side, lane, src: slot === 'cr' ? x : null });
        if (!this.settle()) return;
      }
    }
  }

  /** Removes fainted creatures, resolves faint and hurt triggers, then checks for the end. */
  settle() {
    const s = this.s;
    if (s.phase === 'over') return false;
    for (let guard = 0; guard < 60; guard++) {
      const queue = [];
      for (const side of [s.active, 1 - s.active]) for (let lane = 0; lane < RULES.lanes; lane++) {
        const cr = s.p[side].cr[lane];
        if (!cr) continue;
        const on = cr.hp <= 0 ? 'faint' : cr.wasHurt ? 'hurt' : null;
        cr.wasHurt = false;
        if (on === 'faint') {
          this.leave(side, lane, 'cr', 'fainted');
          s.p[1 - side].stats.fainted++;
        }
        if (on) for (const e of CARD[cr.c].effects) if (e.on === on) queue.push([e, side, lane, cr, on]);
      }
      if (!queue.length) break;
      for (const [e, side, lane, cr, on] of queue) {
        if (on === 'hurt' && s.p[side].cr[lane] !== cr) continue;
        this.emit({ e: 'trigger', side, lane, slot: 'cr', faint: on === 'faint' });
        this.run(e, { side, lane, src: on === 'hurt' ? cr : null });
      }
    }
    this.flushStats();
    const dead = [s.p[0].hp <= 0, s.p[1].hp <= 0];
    if (dead[0] || dead[1]) {
      s.phase = 'over';
      s.winner = dead[0] && dead[1] ? 'draw' : dead[0] ? 1 : 0;
      this.emit({ e: 'over', winner: s.winner, reason: 'hp' });
      return false;
    }
    return true;
  }

  /** Tells the renderer about creatures whose visible numbers changed (auras and buffs included). */
  flushStats() {
    if (this.quiet) return;
    for (const side of [0, 1]) for (let lane = 0; lane < RULES.lanes; lane++) {
      const cr = this.s.p[side].cr[lane];
      if (!cr) continue;
      const atk = this.atkOf(side, lane), key = `${atk}/${cr.hp}/${cr.max}`;
      if (cr.shown === key) continue;
      cr.shown = key;
      this.emit({ e: 'stats', side, lane, atk, hp: Math.max(0, cr.hp), max: cr.max });
    }
  }

  refs(t, ctx) {
    const { side, lane } = ctx, foe = 1 - side, s = this.s;
    const row = (sd, skip) => [0, 1, 2, 3].filter((l) => s.p[sd].cr[l] && l !== skip).map((l) => ({ side: sd, lane: l }));
    const one = (sd, l) => (l != null && s.p[sd].cr[l] ? [{ side: sd, lane: l }] : []);
    switch (t) {
      case 'self': return ctx.src && s.p[side].cr[lane] === ctx.src ? one(side, lane) : [];
      case 'played': return s.p[side].cr[lane] === ctx.src ? one(side, lane) : [];
      case 'lane': return one(side, lane);
      case 'foe': return one(foe, lane);
      case 'front': return s.p[foe].cr[lane] ? one(foe, lane) : [{ side: foe, player: true }];
      case 'adj': return row(side).filter((r) => Math.abs(r.lane - lane) === 1);
      case 'allies': return row(side);
      case 'others': return row(side, lane);
      case 'foes': return row(foe);
      case 'all': return [...row(side), ...row(foe)];
      case 'rfoe': { const r = row(foe); return r.length ? [r[randInt(s, r.length)]] : []; }
      case 'pickFoe': case 'pickAlly': case 'pickAny':
        ctx.pickU = ctx.pick && s.p[ctx.pick.side].cr[ctx.pick.lane];
        return ctx.pick ? one(ctx.pick.side, ctx.pick.lane) : [];
      case 'picked': return ctx.pick && ctx.pickU && s.p[ctx.pick.side].cr[ctx.pick.lane] === ctx.pickU ? one(ctx.pick.side, ctx.pick.lane) : [];
      case 'you': return [{ side, player: true }];
      case 'opp': return [{ side: foe, player: true }];
      case 'pickFoeB': return ctx.pick && s.p[foe].bl[ctx.pick.lane] ? [{ side: foe, lane: ctx.pick.lane, bl: true }] : [];
      case 'foeB': return s.p[foe].bl[lane] ? [{ side: foe, lane, bl: true }] : [];
    }
    return [];
  }

  run(effect, ctx) {
    if (!this.cond(effect.if, ctx.side, ctx.lane, ctx.src)) return;
    for (const [verb, n, t] of effect.do) this.act(verb, n, t, ctx);
    this.flushStats();
  }

  act(verb, n, t, ctx) {
    const s = this.s, { side } = ctx, me = s.p[side], foe = s.p[1 - side];
    const each = (fn) => { for (const r of this.refs(t, ctx)) fn(r, r.player || r.bl ? null : s.p[r.side].cr[r.lane]); };
    const buff = (until) => each((r, cr) => {
      cr.buffs.push({ n, until, side });
      this.emit({ e: 'buff', side: r.side, lane: r.lane, atk: n, def: 0 });
    });
    switch (verb) {
      case 'dmg': {
        const a = this.amount(n, side);
        each((r) => { if (r.player) this.hurtPlayer(r.side, a, side); else this.hurtCreature(r.side, r.lane, a, side); });
        break;
      }
      case 'heal': {
        const a = this.amount(n, side);
        each((r, cr) => {
          if (r.player) {
            const p = s.p[r.side], got = Math.min(a, p.maxHp - p.hp);
            if (got > 0) { p.hp += got; p.stats.healed += got; this.emit({ e: 'healPlayer', side: r.side, n: got, hp: p.hp }); }
          } else {
            const got = Math.min(a, cr.max - cr.hp);
            if (got > 0) { cr.hp += got; s.p[r.side].stats.healed += got; this.emit({ e: 'heal', side: r.side, lane: r.lane, n: got, hp: cr.hp }); }
          }
        });
        break;
      }
      case 'atk': each((r, cr) => { cr.atk += n; this.emit({ e: 'buff', side: r.side, lane: r.lane, atk: n, def: 0 }); }); break;
      case 'atkT': buff('end'); break;
      case 'atkN': buff('start'); break;
      case 'def': each((r, cr) => { cr.max += n; cr.hp += n; this.emit({ e: 'buff', side: r.side, lane: r.lane, atk: 0, def: n }); }); break;
      case 'draw': { const a = this.amount(n, side); for (let i = 0; i < a; i++) this.drawOne(side); break; }
      case 'toss': for (let i = 0; i < n && foe.hand.length; i++) this.discardFromHand(1 - side, randInt(s, foe.hand.length)); break;
      case 'stick': each((r, cr) => { cr.stuck = true; this.emit({ e: 'status', side: r.side, lane: r.lane, s: 'stuck', on: true }); }); break;
      case 'cosy': each((r, cr) => { cr.cosy = true; this.emit({ e: 'status', side: r.side, lane: r.lane, s: 'cosy', on: true }); }); break;
      case 'wake': each((r, cr) => { cr.woken = true; this.emit({ e: 'status', side: r.side, lane: r.lane, s: 'woken', on: true }); }); break;
      case 'spark': me.sparks += n; this.emit({ e: 'sparks', side, n, sparks: me.sparks }); break;
      case 'drain': foe.drain += n; this.emit({ e: 'drain', side: 1 - side, n }); break;
      case 'cheaper': me.cheaper += n; this.emit({ e: 'cheaper', side, n: me.cheaper }); break;
      case 'bounce': each((r) => {
        const x = this.leave(r.side, r.lane, 'cr', 'bounced');
        s.p[r.side].hand.push({ u: x.u, c: x.c });
        this.emit({ e: 'toHand', side: r.side, u: x.u, c: x.c, from: 'board' });
      }); break;
      case 'scoot': each((r, cr) => {
        const p = s.p[r.side], free = [0, 1, 2, 3].filter((l) => !p.cr[l]);
        if (!free.length) return;
        const to = free[randInt(s, free.length)];
        p.cr[r.lane] = null; p.cr[to] = cr;
        this.emit({ e: 'scoot', side: r.side, from: r.lane, to });
      }); break;
      case 'call': {
        const free = [0, 1, 2, 3].filter((l) => !me.cr[l]);
        const fits = me.deck.filter((h) => { const c = CARD[h.c]; return c?.type === 'creature' && c.cost <= n && free.some((l) => me.lanes[l] === c.landscape); });
        if (!fits.length) break;
        const h = fits[randInt(s, fits.length)];
        const lanes = free.filter((l) => me.lanes[l] === CARD[h.c].landscape);
        me.deck.splice(me.deck.indexOf(h), 1);
        h.u = 'c' + ++s.uid;
        this.emit({ e: 'called', side, c: h.c });
        this.enter(side, lanes[randInt(s, lanes.length)], h);
        break;
      }
      case 'dig': for (let i = 0; i < n; i++) {
        const idx = me.discard.map((c, j) => (CARD[c]?.type === 'creature' ? j : -1)).filter((j) => j >= 0);
        if (!idx.length) break;
        const [c] = me.discard.splice(idx[randInt(s, idx.length)], 1);
        const h = { u: 'c' + ++s.uid, c };
        me.hand.push(h);
        this.emit({ e: 'toHand', side, u: h.u, c, from: 'discard' });
      } break;
      case 'smash': each((r) => { if (r.bl) this.leave(r.side, r.lane, 'bl', 'smashed'); }); break;
      case 'strike': each((r) => { if (this.atkOf(r.side, r.lane) > 0) this.attack(r.side, r.lane); }); break;
      case 'swap': each((r, cr) => {
        // Swaps the printed-and-permanent ATK with the current DEF. 0 ATK makes it faint.
        const a = this.atkOf(r.side, r.lane), extra = a - cr.atk;
        const d = Math.max(0, cr.hp);
        cr.atk = d - extra; cr.hp = a; cr.max = a;
        this.emit({ e: 'buff', side: r.side, lane: r.lane, atk: d - a, def: a - d });
      }); break;
      default: throw new Error('Unknown action ' + verb);
    }
  }
}
