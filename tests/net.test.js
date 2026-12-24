import test from 'node:test';
import assert from 'node:assert/strict';
import { readGuest, readHost, cleanView, cleanEvents, cleanName } from '../js/net/validate.js';
import { Game } from '../js/engine/game.js';
import { viewFor, eventsFor } from '../js/engine/view.js';
import { chooseIntent } from '../js/ai/bot.js';
import { HostSession } from '../js/net/host.js';
import { DECKS } from '../js/data/decks.js';
import { PROTOCOL, NET } from '../js/config.js';

const v = PROTOCOL, J = JSON.stringify, deck = { lanes: DECKS[0].lanes, cards: DECKS[0].cards };
const hello = { v, type: 'hello', name: 'Ann', hero: 'plunk', deck };

test('valid guest messages survive and lose unknown keys', () => {
  assert.deepEqual(readGuest(J({ v, seq: 12, type: 'playCard', handId: 'c7', lane: 2, evil: 1 })), { type: 'playCard', seq: 12, handId: 'c7', lane: 2 });
  assert.deepEqual(readGuest(J({ v, seq: 3, type: 'boing', lane: 0, target: { side: 0, lane: 3, x: 1 } })), { type: 'boing', seq: 3, lane: 0, target: { side: 0, lane: 3 } });
  assert.equal(readGuest(J(hello)).name, 'Ann');
});
test('malformed, oversized and out-of-range guest messages are dropped', () => {
  const bad = [undefined, null, 5, {}, [], '', '{', '[]', 'null', '"x"', J({}), J({ type: 5 }), J({ v, type: 'nope', seq: 1 }), J({ v: 99, type: 'endTurn', seq: 1 }), J({ v, type: 'endTurn' }), J({ v, type: 'endTurn', seq: -1 }), J({ v, type: 'endTurn', seq: 1.5 }),
    J({ v, seq: 1, type: 'playCard', handId: 7 }), J({ v, seq: 1, type: 'playCard', handId: '__proto__' }), J({ v, seq: 1, type: 'playCard', handId: 'c1', lane: 4 }), J({ v, seq: 1, type: 'playCard', handId: 'c1', target: 'x' }), J({ v, seq: 1, type: 'boing', lane: 0, target: { side: 2, lane: 0 } }),
    J({ v, seq: 1, type: 'discard', handIds: 'c1' }), J({ v, seq: 1, type: 'discard', handIds: Array(99).fill('c1') }), J({ v, seq: 1, type: 'mulligan', redraw: 'yes' }), J({ v, type: 'emote', id: '<img>' }),
    J({ ...hello, deck: { lanes: deck.lanes, cards: ['bigbonk'] } }), J({ ...hello, hero: 'constructor' }), J({ ...hello, token: 'x' }), J({ ...hello, name: 'x'.repeat(NET.maxGuestMessage) }), new Uint8Array(9)];
  for (const b of bad) assert.equal(readGuest(b), null, String(b).slice(0, 80));
});
test('names are trimmed and cleaned', () => {
  assert.equal(cleanName('  Bob\u0000\u202e  the   Great and Terrible '), 'Bob the Great an'); assert.equal(cleanName(5), 'Friend'); assert.equal(cleanName('\n\t'), 'Friend');
});
test('a whole match: every view and event passes the guest filter unchanged', () => {
  for (let seed = 1; seed < 7; seed++) {
    const d = [DECKS[seed % 5], DECKS[(seed + 2) % 5]], g = new Game(d.map((x) => ({ name: 'A', hero: x.hero, deck: x })), { seed }), rng = [{ rng: 1 }, { rng: 2 }];
    while (g.s.phase !== 'over') {
      const s = g.s.phase === 'mulligan' ? (g.s.p[0].kept ? 1 : 0) : g.s.active;
      g.apply(s, chooseIntent(viewFor(g, s), { cards: d[s].cards, rng: rng[s] }));
      const view = JSON.parse(J(viewFor(g, 1))), ev = JSON.parse(J(eventsFor(g.takeEvents(), 1)));
      assert.deepEqual(cleanView(view), view); assert.deepEqual(cleanEvents(ev), ev);
    }
  }
});
test('hostile host messages are rejected', () => {
  const g = new Game(DECKS.slice(0, 2).map((x) => ({ name: 'A', hero: x.hero, deck: x })), { seed: 1 }), view = viewFor(g, 1), msg = (x) => readHost(J({ type: 'state', seq: 1, view: x, events: [] }));
  assert.ok(msg(view)); assert.equal(msg({ ...view, p: [view.p[0]] }), null); assert.equal(msg({ ...view, phase: 'hax' }), null); assert.equal(msg({ ...view, me: 0 }), null);
  const p = structuredClone(view); p.p[1].hand[0].c = '<script>'; assert.equal(msg(p), null);
  assert.deepEqual(cleanEvents([{ e: '__proto__' }, { e: 'damage', side: 5 }, { e: 'enter', side: 0, lane: 0, slot: 'cr', c: 'nope' }, 7, null]), []);
  assert.equal(readHost(J({ type: 'state', seq: 1, view: null })), null); assert.equal(readHost('x'.repeat(300000)), null);
});

// ---- the host against a fake connection
globalThis.addEventListener ||= () => {}; globalThis.removeEventListener ||= () => {};
function fakeConn() {
  const on = {}, sent = [];
  return { open: true, sent, on: (e, f) => { on[e] = f; }, send(x) { sent.push(JSON.parse(x)); }, close() { if (this.open) { this.open = false; on.close?.(); } }, say(x) { on.data(typeof x === 'string' ? x : J(x)); }, last(t) { return sent.filter((m) => m.type === t).at(-1); } };
}
const room = () => { const h = new HostSession({ name: 'Host', hero: 'nutmeg', deck: DECKS[1] }), c = fakeConn(); h.meet(c); return { h, c }; };

test('the host accepts one guest, refuses others, and lets the same guest back in', () => {
  const { h, c } = room(); let paused = 0; h.onPause = (p) => { paused = p ? 1 : 0; };
  c.say(hello); assert.ok(c.last('welcome')); assert.equal(c.last('state').view.me, 1);
  const c2 = fakeConn(); h.meet(c2); c2.say(hello); assert.ok(c2.last('full'));
  const { token } = c.last('welcome'); c.close(); assert.equal(paused, 1);
  const c3 = fakeConn(); h.meet(c3); c3.say(hello); assert.ok(c3.last('full'), 'a stranger cannot take the seat');
  const c4 = fakeConn(); h.meet(c4); c4.say({ ...hello, token }); assert.equal(paused, 0); assert.ok(c4.last('state').fresh); h.leave();
});
test('the host survives rubbish, repeats and out-of-turn messages', () => {
  const { h, c } = room(); c.say('garbage'); c.say(J({ v, type: 'endTurn', seq: 1 })); assert.equal(h.game, undefined); c.say(hello);
  h.game.s.first = h.game.s.active = 0; h.send({ type: 'mulligan', redraw: false }); c.say({ v, seq: 1, type: 'mulligan', redraw: false }); assert.equal(h.game.s.phase, 'main');
  const before = J(h.game.s);
  for (const m of ['{', J({ v, seq: 2, type: 'endTurn' }), J({ v, seq: 3, type: 'playCard', handId: h.game.s.p[0].hand[0].u, lane: 0 }), J({ v, seq: 1, type: 'concede' }), J({ v, seq: 4, type: 'hack' })]) c.say(m);
  assert.equal(J(h.game.s), before); assert.equal(c.last('error').seq, 3); h.leave();
});
test('nothing the host sends in a full match reveals its hand or a deck order', () => {
  const { h, c } = room(); c.say(hello); const rng = [{ rng: 3 }, { rng: 4 }]; let seq = 0, checked = 0, seenC = 0;
  for (let i = 0; i < 400 && h.game.s.phase !== 'over'; i++) {
    h.meet; const s = h.game.s, side = s.phase === 'mulligan' ? (s.p[0].kept ? 1 : 0) : s.active, it = chooseIntent(viewFor(h.game, side), { cards: [DECKS[1], DECKS[0]][side].cards, rng: rng[side] });
    if (side === 0) h.send(it); else h.receive(readGuest(J({ v, seq: ++seq, ...it })));
    for (const m of c.sent.slice(seenC)) {
      if (m.type !== 'state') continue; checked++;
      assert.equal(m.view.p[0].hand, null); assert.equal(typeof m.view.p[0].deck, 'number'); assert.equal(typeof m.view.p[1].deck, 'number'); assert.ok(!('rng' in m.view));
      for (const e of m.events) if (e.side === 0) { assert.ok(!('u' in e)); if (e.e === 'draw') assert.deepEqual(Object.keys(e).sort(), ['e', 'side']); }
    }
    seenC = c.sent.length;
  }
  assert.equal(h.game.s.phase, 'over'); assert.ok(checked > 20);
  h.rematch(); assert.equal(h.game.s.phase, 'over'); h.receive({ type: 'rematch' }); assert.equal(h.game.s.phase, 'mulligan', 'a rematch needs both players'); h.leave();
});
