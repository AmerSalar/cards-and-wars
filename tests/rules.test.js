import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, RULES, deckProblem, boingOf } from '../js/engine/game.js';
import { viewFor, eventsFor } from '../js/engine/view.js';
import { CARDS, CARD } from '../js/data/cards.js';
import { DECKS } from '../js/data/decks.js';
import { HEROES } from '../js/data/heroes.js';
import { LAND_IDS } from '../js/data/lands.js';
import { scene, F } from './helpers.js';

const eq = assert.equal;
const fresh = (opts = {}) => new Game([0, 1].map((i) => ({ name: 'P' + i, hero: 'nutmeg', deck: DECKS[i] })), { seed: 3, first: 0, ...opts });
const keep = (g) => { for (const s of [0, 1]) assert.ok(g.apply(s, { type: 'mulligan', redraw: false }).ok); return g; };

test('card set matches the design table', () => {
  eq(CARDS.length, 100);
  for (const f of ['id', 'name', 'flavour']) eq(new Set(CARDS.map((c) => c[f])).size, 100, f + ' must be unique');
  eq(new Set(CARDS.map((c) => JSON.stringify(c.art))).size, 100, 'art must be unique');
  const n = (land, type) => CARDS.filter((c) => c.landscape === land && c.type === type).length;
  for (const l of LAND_IDS) assert.deepEqual([n(l, 'creature'), n(l, 'building'), n(l, 'spell')], [12, 3, 3], l);
  assert.deepEqual([n('neutral', 'creature'), n('neutral', 'building'), n('neutral', 'spell')], [0, 0, 10]);
  assert.ok(CARDS.filter((c) => c.type === 'creature' && boingOf(c)).length >= 30, 'at least 30 Boings');
  assert.ok(CARDS.filter((c) => c.type === 'creature' && !c.effects.length).length <= 10);
  assert.deepEqual([...new Set(CARDS.map((c) => c.cost))].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
});
test('creature art is not a recolour: no two share body, hat and accessory', () => {
  const k = CARDS.filter((c) => c.type === 'creature').map((c) => `${c.art.body}|${c.art.hat}|${c.art.acc}`);
  eq(new Set(k).size, k.length);
});
test('ready-made decks are legal, use two landscapes each and cover all cards', () => {
  eq(DECKS.length, 5);
  for (const d of DECKS) { eq(deckProblem(d), null, d.name); eq(new Set(d.lanes).size, 2); }
  eq(new Set(DECKS.flatMap((d) => d.cards)).size, 100);
});
test('illegal decks are refused', () => {
  const d = DECKS[0], bad = (o) => assert.equal(typeof deckProblem({ ...d, ...o }), 'string');
  bad({ cards: d.cards.slice(1) }); bad({ cards: [...d.cards.slice(1), 'nope'] }); bad({ cards: [...d.cards.slice(1), '__proto__'] });
  bad({ cards: Array(30).fill('bigbonk') }); bad({ lanes: ['swamp'] }); bad({ lanes: ['desert', 'desert', 'desert', 'desert'] }); bad({ cards: null });
  eq(typeof deckProblem(null), 'string');
});
test('setup: 25 HP, 5 cards, one redraw each', () => {
  const g = fresh();
  eq(g.s.p[0].hp, 25); eq(g.s.p[0].hand.length, 5); eq(g.s.p[0].deck.length, 25);
  assert.ok(g.apply(1, { type: 'mulligan', redraw: true }).ok); eq(g.s.p[1].hand.length, 5); eq(g.s.p[1].deck.length, 25);
  eq(g.apply(1, { type: 'mulligan', redraw: true }).ok, false); eq(g.s.phase, 'mulligan');
  assert.ok(g.apply(0, { type: 'mulligan', redraw: false }).ok); eq(g.s.phase, 'main'); eq(g.s.p[0].hand.length, 6);
});
test('coin flip is random but repeatable from the seed', () => {
  const firsts = Array.from({ length: 40 }, (_, i) => fresh({ seed: i * 99, first: undefined }).s.first);
  assert.ok(firsts.includes(0) && firsts.includes(1));
  eq(JSON.stringify(fresh({ seed: 5 }).s), JSON.stringify(fresh({ seed: 5 }).s));
});
test('Sparks: 3, then +1 a turn up to 10, with the bonus for going second', () => {
  const g = keep(fresh()), seen = [[], []];
  for (let i = 0; i < 20 && g.s.phase !== 'over'; i++) {
    const a = g.s.active; seen[a].push(g.s.p[a].sparks);
    g.apply(a, { type: 'endTurn' });
    if (g.s.phase === 'discard') g.apply(a, { type: 'discard', handIds: g.s.p[a].hand.slice(0, g.s.p[a].hand.length - 8).map((h) => h.u) });
  }
  assert.deepEqual(seen[0], [3, 4, 5, 6, 7, 8, 9, 10, 10, 10]);
  assert.deepEqual(seen[1], [5, 6, 5, 6, 7, 8, 9, 10, 10, 10]);
});
test('the first player skips the first Fight, even with Quick', () => {
  const g = keep(fresh()); g.s.p[0].cr[0] = { u: 'q', c: 'earlgreyhound', atk: 4, hp: 5, max: 5, buffs: [], tired: false };
  g.apply(0, { type: 'endTurn' }); eq(g.s.p[1].hp, 25);
});
test('combat is simultaneous and damage stays', () => {
  const x = scene({ cr: ['bogbutler', 'mooncalf'] }, { cr: ['bogbutler', 'mountcrockery'] }).end();
  eq(x.me.cr[0], null); eq(x.foe.cr[0], null); eq(x.me.discard.length, 2);
  eq(x.hp(1, 1), 7); eq(x.me.cr[1], null); x.end(); eq(x.hp(1, 1), 7);
});
test('a creature that Boings does not attack, and Boings once, never on arrival', () => {
  const x = scene({ cr: ['needlemouse'], hand: ['needlemouse'] }).boing(0); eq(x.g.check(0, { type: 'boing', lane: 0 }), 'It has already Boinged this turn.');
  x.play('needlemouse', 1); assert.match(x.g.check(0, { type: 'boing', lane: 1 }), /arrives/); x.end(); eq(x.foe.hp, 18);
});
test('playing onto an occupied slot discards the old card without a faint trigger', () => {
  const x = scene({ cr: ['threadbareted'], bl: ['buttonbank'], hand: ['bobbinbun', 'sewingcottage'] }).play('bobbinbun', 0).play('sewingcottage', 0);
  assert.deepEqual(x.me.discard, ['threadbareted', 'buttonbank']); eq(x.me.hand.length, 0); eq(x.me.cr[0].c, 'bobbinbun');
});
test('landscapes must match for creatures, buildings and landscape spells', () => {
  const x = scene({ hand: ['bobbinbun', 'buttonbank', 'picnic', 'snackbreak'], lanes: ['swamp', 'swamp', 'swamp', 'meadow'] });
  const lanes = x.g.legal(0).filter((i) => i.lane != null).map((i) => i.lane); assert.deepEqual([...new Set(lanes)], [3]);
  x.me.lanes = ['swamp', 'swamp', 'swamp', 'swamp']; const h = x.me.hand[2].u; eq(x.g.check(0, { type: 'playCard', handId: h }), 'You have no matching landscape.');
});
test('hand limit: discard down to 8 of your choice', () => {
  const x = scene({ hand: Array(10).fill('wafflewader') }); x.end(); eq(x.s.phase, 'discard'); eq(x.s.active, 0);
  const ids = x.me.hand.map((h) => h.u);
  eq(x.g.apply(0, { type: 'discard', handIds: [ids[0]] }).ok, false); eq(x.g.apply(0, { type: 'discard', handIds: [ids[0], ids[0]] }).ok, false);
  eq(x.g.apply(0, { type: 'endTurn' }).ok, false);
  assert.ok(x.g.apply(0, { type: 'discard', handIds: ids.slice(0, 2) }).ok); eq(x.me.hand.length, 8); eq(x.s.active, 1);
});
test('an empty deck deals 1, 2, 3 damage', () => {
  const x = scene({ deck: [] }, { deck: [] }); for (let i = 0; i < 6; i++) x.end(); eq(x.foe.hp, 14); eq(x.me.hp, 14);
});
test('both players at 0 together is a draw', () => {
  const x = scene({ hp: 1, cr: [['toastghost', { hp: 1 }]] }, { hp: 1, cr: ['wafflewader'] });
  x.me.hp = 1; x.foe.cr[0].c = 'biscuitbandit'; x.foe.cr[0].hp = 1; x.end(); eq(x.s.phase, 'over'); eq(x.s.winner, 'draw');
});
test('player at 0 loses and the match stops', () => {
  const x = scene({ cr: ['mooncalf'] }, { hp: 3 }).end(); eq(x.s.winner, 0); eq(x.g.apply(1, { type: 'endTurn' }).ok, false);
});
test('hero powers work once', () => {
  const p = (hero, target) => { const x = scene({ hero, cr: ['wafflewader'] }, { cr: ['wafflewader'] }); assert.ok(x.g.apply(0, target ? { type: 'power', target } : { type: 'power' }).ok); eq(x.g.apply(0, { type: 'power', target }).ok, false); return x; };
  eq(HEROES.length, 5);
  assert.deepEqual(HEROES.map((h) => h.text), ['You heal 6 HP.', 'Draw 2 cards.', 'All your creatures get Cosy.', 'Deal 3 damage to an enemy creature.', 'Give all your creatures +1 ATK this turn.']);
  eq(p('nutmeg').me.hp, 25); eq(p('plunk').me.hand.length, 2); eq(p('doily').me.cr[0].cosy, true); eq(p('bramble', F(0)).hp(1, 0), 1); eq(p('zizzy').atk(0, 0), 3);
});
test('malformed and out-of-turn intents are rejected without changing anything', () => {
  const g = keep(fresh()); const before = JSON.stringify(g.s);
  const h = g.s.p[0].hand[0].u, enemy = g.s.p[1].hand[0].u;
  const bad = [null, 5, 'x', [], {}, { type: 'nope' }, { type: 'playCard' }, { type: 'playCard', handId: h, lane: 9 }, { type: 'playCard', handId: h, lane: '1' }, { type: 'playCard', handId: h, lane: 0.5 },
    { type: 'playCard', handId: enemy, lane: 0 }, { type: 'playCard', handId: h, target: { side: 7, lane: -1 } }, { type: 'boing', lane: 0 }, { type: 'boing', lane: '__proto__' }, { type: 'power', target: { side: 1, lane: 1 } },
    { type: 'discard', handIds: [h] }, { type: 'mulligan', redraw: true }, { type: 'constructor' }];
  for (const b of bad) eq(g.apply(0, b).ok, false, JSON.stringify(b));
  for (const t of ['endTurn', 'power', 'playCard', 'boing', 'discard']) eq(g.apply(1, { type: t, lane: 0, handId: enemy }).ok, false, 'not their turn: ' + t);
  eq(JSON.stringify(g.s), before);
});
test('a view never contains hidden information', () => {
  // Put a card nobody else has into the hidden zones, then search the whole message for it.
  const g = keep(fresh()); g.takeEvents();
  g.s.p[0].hand = [{ u: 'SECRETU', c: 'grandfinale' }]; g.s.p[0].deck = Array(9).fill({ u: 0, c: 'cookiecatapult' }); g.s.p[1].deck = Array(9).fill({ u: 0, c: 'churrochurl' });
  const msg = JSON.stringify(viewFor(g, 1));
  for (const w of ['SECRETU', 'grandfinale', 'cookiecatapult', 'churrochurl', 'rng', 'seed', String(g.s.rng)]) assert.ok(!msg.includes(w), 'leaked ' + w);
  eq(viewFor(g, 1).p[0].hand, null); eq(viewFor(g, 1).p[0].handCount, 1);
  g.apply(0, { type: 'endTurn' }); g.apply(1, { type: 'endTurn' });
  const ev = JSON.stringify(eventsFor(g.takeEvents(), 1)); assert.ok(!ev.includes('cookiecatapult')); assert.ok(ev.includes('churrochurl'), 'your own draws are visible');
});
test('every legal() entry passes check(), and legal() is empty off-turn', () => {
  const x = scene({ hand: ['glooptroop', 'bigbonk', 'syrupstill'], cr: ['glooptroop', null, 'maplemumbler'] }, { cr: ['wafflewader', 'hushmoth'] });
  const l = x.g.legal(0); assert.ok(l.length > 10); for (const i of l) eq(x.g.check(0, i), null); eq(x.g.legal(1).length, 0);
});
test('concede ends the match', () => { const g = fresh(); assert.ok(g.apply(1, { type: 'concede' }).ok); eq(g.s.winner, 0); eq(RULES.deck, 30); eq(CARD.crumbbum.cost, 1); });
