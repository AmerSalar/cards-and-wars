// A session is what the match screen talks to. LocalSession plays against the bot,
// HostSession and GuestSession play online. All three look the same from outside:
//   session.me, session.view, session.send(intent), session.emote(id),
//   session.rematch(), session.leave(), and the on… callbacks.
import { Game } from '../engine/game.js';
import { viewFor, eventsFor } from '../engine/view.js';
import { randomSeed } from '../engine/rng.js';
import { chooseIntent } from '../ai/bot.js';

export class Session {
  constructor() {
    this.me = 0; this.view = null; this.closed = false;
    this.onState = () => {};    // ({ view, events, fresh })
    this.onError = () => {};    // (text)
    this.onEmote = () => {};    // (side, id)
    this.onPause = () => {};    // ({ text, until } or null when play resumes)
    this.onEnded = () => {};    // (text) the connection is gone for good
    this.onRematch = () => {};  // ({ me, them })
    this.whenIdle = () => Promise.resolve(); // the match screen replaces this
  }
  start() {}
  emote() {}
  leave() { this.closed = true; }
}

export class LocalSession extends Session {
  /** you / foe: { name, hero, deck }. opts: level, game options */
  constructor(you, foe, opts = {}) {
    super(); this.players = [you, foe]; this.opts = opts; this.kind = 'practice';
  }
  start() { this.newGame(); }
  newGame() {
    this.run = (this.run || 0) + 1;
    this.game = new Game(this.players, { seed: randomSeed(), ...this.opts.game });
    this.rng = { rng: randomSeed() };
    this.push(true);
    this.think();
  }
  push(fresh = false) {
    const events = eventsFor(this.game.takeEvents(), 0);
    this.view = viewFor(this.game, 0);
    this.onState({ view: this.view, events, fresh });
  }
  send(intent) {
    if (this.closed) return;
    const r = this.game.apply(0, intent);
    if (!r.ok) return this.onError(r.error);
    this.push(); this.think();
  }
  botToMove() { const s = this.game.s; return s.phase === 'mulligan' ? !s.p[1].kept : s.phase !== 'over' && s.active === 1; }
  async think() {
    const run = this.run;
    if (this.thinking === run) return;
    this.thinking = run;
    while (!this.closed && run === this.run && this.botToMove()) {
      if (this.game.s.phase !== 'mulligan') { await this.whenIdle(); await new Promise((ok) => setTimeout(ok, 450 + Math.random() * 450)); }
      if (this.closed || run !== this.run || !this.botToMove()) break;
      const it = this.botMove();
      if (!this.game.apply(1, it).ok) this.game.apply(1, { type: 'endTurn' });
      this.push();
    }
    if (this.thinking === run) this.thinking = 0;
  }
  botMove() { return chooseIntent(viewFor(this.game, 1), { level: this.opts.level, cards: this.players[1].deck.cards, rng: this.rng }); }
  rematch() { this.newGame(); }
}
