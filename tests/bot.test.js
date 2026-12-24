import test from 'node:test';
import assert from 'node:assert/strict';
import { runMany, summarise, playGame } from './balance.js';
import { Game } from '../js/engine/game.js';
import { viewFor } from '../js/engine/view.js';
import { imagine, chooseIntent } from '../js/ai/bot.js';
import { DECKS } from '../js/data/decks.js';

test('500 bot games finish, and each deck wins 40-60% (measured over 3000)', async () => {
  const all = await runMany(3000);
  assert.equal(all.length, 3000); // playGame throws on an illegal move or an endless game
  const s = summarise(all);
  for (const r of s.table) assert.ok(r.rate >= 40 && r.rate <= 60, `${r.deck} wins ${r.rate.toFixed(1)}%`);
});
test('Normal beats Easy most of the time', () => {
  let wins = 0; const n = 60;
  for (let i = 0; i < n; i++) if (playGame(DECKS[i % 5], DECKS[i % 5], i * 31 + 1, i % 2 ? ['easy', 'normal'] : ['normal', 'easy']).winner === i % 2) wins++;
  assert.ok(wins / n > 0.65, `Normal won ${wins} of ${n}`);
});
test('the bot cannot peek: changing the hidden enemy hand does not change its choice', () => {
  for (let seed = 1; seed < 30; seed++) {
    const mk = () => new Game([0, 1].map((i) => ({ name: '', hero: 'plunk', deck: DECKS[i] })), { seed, first: 0 });
    const a = mk(), b = mk();
    for (const g of [a, b]) for (const s of [0, 1]) g.apply(s, { type: 'mulligan', redraw: false });
    b.s.p[1].hand = b.s.p[1].hand.map((h) => ({ u: h.u + 'x', c: 'gateaugolem' })); b.s.p[1].deck.reverse(); b.s.p[0].deck.reverse();
    const pick = (g) => chooseIntent(viewFor(g, 0), { cards: DECKS[0].cards, rng: { rng: 5 } });
    assert.deepEqual(pick(a), pick(b));
  }
});
test('imagined positions keep the visible numbers', () => {
  const g = new Game([0, 1].map((i) => ({ name: '', hero: 'plunk', deck: DECKS[i] })), { seed: 4 });
  const rng = [{ rng: 1 }, { rng: 2 }];
  for (let n = 0; n < 120 && g.s.phase !== 'over'; n++) {
    const side = g.s.phase === 'mulligan' ? (g.s.p[0].kept ? 1 : 0) : g.s.active, v = viewFor(g, side);
    const im = imagine(v, DECKS[side].cards, rng[side]);
    for (const sd of [0, 1]) for (let l = 0; l < 4; l++) if (g.s.p[sd].cr[l] && g.atkOf(sd, l) > 0) assert.equal(im.atkOf(sd, l), g.atkOf(sd, l));
    g.apply(side, chooseIntent(v, { cards: DECKS[side].cards, rng: rng[side] }));
  }
});
