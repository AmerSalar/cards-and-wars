// Bot against bot. Usage: node tests/balance.js [games] [workers]
// Every deck pair is played equally often, with each side in each seat.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Game } from '../js/engine/game.js';
import { viewFor } from '../js/engine/view.js';
import { chooseIntent } from '../js/ai/bot.js';
import { DECKS } from '../js/data/decks.js';

export function playGame(a, b, seed, levels = ['normal', 'normal']) {
  const decks = [a, b];
  const g = new Game(decks.map((d) => ({ name: d.name, hero: d.hero, deck: d })), { seed, quiet: true });
  const rng = [{ rng: seed * 7 + 1 }, { rng: seed * 13 + 5 }];
  let steps = 0;
  while (g.s.phase !== 'over') {
    if (++steps > 3000) throw new Error('Endless game, seed ' + seed);
    const side = g.s.phase === 'mulligan' ? (g.s.p[0].kept ? 1 : 0) : g.s.active;
    const it = chooseIntent(viewFor(g, side), { level: levels[side], cards: decks[side].cards, rng: rng[side] });
    const r = g.apply(side, it);
    if (!r.ok) throw new Error(`Bot made an illegal move: ${r.error} ${JSON.stringify(it)}`);
  }
  return { winner: g.s.winner, turns: g.s.turn, first: g.s.first };
}

export function schedule(games) {
  const pairs = [];
  for (let i = 0; i < DECKS.length; i++) for (let j = 0; j < DECKS.length; j++) if (i !== j) pairs.push([i, j]);
  return Array.from({ length: games }, (_, k) => [...pairs[k % pairs.length], 1000 + k * 17]);
}

export async function runMany(games, workers = Math.max(1, Math.min(6, availableParallelism() - 4))) {
  const jobs = schedule(games);
  const parts = Array.from({ length: workers }, (_, w) => jobs.filter((_, i) => i % workers === w));
  const all = await Promise.all(parts.map((part) => new Promise((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { part } });
    w.once('message', ok); w.once('error', no);
  })));
  return all.flat();
}

export function summarise(results) {
  const t = DECKS.map((d) => ({ deck: d.name, games: 0, wins: 0, draws: 0 }));
  let turns = 0, firstWins = 0, decided = 0;
  for (const r of results) {
    turns += r.turns;
    for (const side of [0, 1]) {
      const row = t[r.pair[side]];
      row.games++;
      if (r.winner === side) row.wins++;
      if (r.winner === 'draw') row.draws++;
    }
    if (r.winner !== 'draw') { decided++; if (r.winner === r.first) firstWins++; }
  }
  for (const r of t) r.rate = r.games ? ((r.wins + r.draws / 2) / r.games) * 100 : 0;
  return { table: t, turns: turns / results.length, first: (firstWins / decided) * 100 };
}

if (!isMainThread && workerData?.part) {
  parentPort.postMessage(workerData.part.map(([a, b, seed]) => ({ pair: [a, b], ...playGame(DECKS[a], DECKS[b], seed) })));
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now();
  const n = Number(process.argv[2]) || 500;
  const r = summarise(await runMany(n, Number(process.argv[3]) || undefined));
  for (const row of r.table) console.log(row.deck.padEnd(18), String(row.games).padStart(4), 'games', row.rate.toFixed(1).padStart(6) + '% wins', row.draws, 'draws');
  console.log(`${n} games, ${r.turns.toFixed(1)} turns on average, first player wins ${r.first.toFixed(1)}%, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
