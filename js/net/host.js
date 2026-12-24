// The host runs the only real game. The guest sends intents; the host checks them
// and answers with a view that holds only what the guest may see.
import { NET, PEER_PREFIX, PROTOCOL } from '../config.js';
import { Game } from '../engine/game.js';
import { viewFor, eventsFor } from '../engine/view.js';
import { randomSeed } from '../engine/rng.js';
import { Session } from './session.js';
import { newPeer, randomCode, randomToken, post } from './peer.js';
import { readGuest } from './validate.js';

export class HostSession extends Session {
  constructor(you) {
    super(); this.kind = 'host'; this.you = you; this.guest = null; this.conn = null; this.token = null; this.outSeq = 0; this.again = [false, false];
    this.onCode = () => {}; this.onFailed = () => {}; this.onGuest = () => {};
    this.goodbye = () => post(this.conn, { type: 'bye', why: 'closed' });
  }

  /** Claims a room code on the broker. Tries again when the code is taken. */
  async open(tries = 0) {
    this.code = randomCode();
    let peer;
    try { peer = await newPeer(PEER_PREFIX + this.code); } catch { return this.onFailed('The connection library could not be loaded. Check your internet connection.'); }
    if (this.closed) return peer.destroy();
    this.peer = peer;
    peer.on('open', () => { if (!this.ready) { this.ready = true; this.onCode(this.code); } });
    peer.on('connection', (c) => this.meet(c));
    peer.on('disconnected', () => { if (!this.closed && !peer.destroyed) setTimeout(() => { if (!this.closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500); });
    peer.on('error', (e) => {
      if (this.closed) return;
      if (e.type === 'unavailable-id' && !this.ready) { peer.destroy(); if (tries < 6) this.open(tries + 1); else this.onFailed('No free room code was found. Please try again.'); return; }
      if (!this.ready) { peer.destroy(); this.onFailed('The matchmaking server could not be reached. Check your connection and try again.'); }
    });
    addEventListener('pagehide', this.goodbye);
    this.beat = setInterval(() => this.heartbeat(), NET.heartbeatMs);
  }

  /** A new connection knocks. Nothing is accepted until it says a valid hello. */
  meet(conn) {
    let greeted = false, count = 0, windowStart = Date.now();
    const timer = setTimeout(() => { if (!greeted) conn.close(); }, 10000);
    conn.on('data', (raw) => {
      const now = Date.now(); if (now - windowStart > 1000) { windowStart = now; count = 0; }
      if (++count > NET.maxPerSecond) return;
      const m = readGuest(raw);
      if (conn === this.conn) { this.seen = now; if (m) this.receive(m); return; }
      if (greeted) return;
      const dismiss = (msg) => { greeted = true; clearTimeout(timer); post(conn, msg); setTimeout(() => conn.close(), 800); };
      if (!m || m.type !== 'hello') { if (typeof raw === 'string' && raw.includes('"hello"')) dismiss({ type: 'refuse', why: 'deck' }); return; }
      if (m.v !== PROTOCOL) return dismiss({ type: 'refuse', why: 'version' });
      const back = this.token && m.token === this.token;
      if (this.token && !back) return dismiss({ type: 'full' });
      if (!this.token && m.token) return dismiss({ type: 'refuse', why: 'over' });
      greeted = true; clearTimeout(timer);
      const old = this.conn; this.conn = conn; this.seen = now; if (old && old !== conn) old.close();
      if (back) this.welcomeBack(); else this.accept(m);
    });
    conn.on('close', () => { clearTimeout(timer); if (conn === this.conn) this.lost(); });
    conn.on('error', () => { if (conn === this.conn) this.lost(); });
  }

  accept(m) {
    this.token = randomToken(); this.guest = { name: m.name, hero: m.hero, deck: m.deck }; this.inSeq = 0;
    post(this.conn, { type: 'welcome', token: this.token, name: this.you.name });
    this.onGuest(m.name);
    this.newGame();
  }
  welcomeBack() {
    clearTimeout(this.giveUp); this.paused = false; this.inSeq = 0;
    post(this.conn, { type: 'welcome', token: this.token, name: this.you.name });
    this.sendState([], true); post(this.conn, { type: 'rematch', host: this.again[0], guest: this.again[1] });
    this.onPause(null);
  }

  newGame() {
    this.again = [false, false];
    this.game = new Game([this.you, this.guest], { seed: randomSeed() });
    this.push(true);
  }
  push(fresh = false) {
    const events = this.game.takeEvents();
    this.sendState(events, fresh);
    this.view = viewFor(this.game, 0);
    this.onState({ view: this.view, events: eventsFor(events, 0), fresh });
  }
  sendState(events, fresh) { post(this.conn, { type: 'state', seq: ++this.outSeq, fresh, view: viewFor(this.game, 1), events: eventsFor(events, 1) }); }

  receive(m) {
    switch (m.type) {
      case 'ping': post(this.conn, { type: 'pong' }); return;
      case 'pong': case 'hello': return;
      case 'resync': this.sendState([], true); return;
      case 'emote': this.onEmote(1, m.id); return;
      case 'rematch': this.again[1] = true; this.checkRematch(); return;
      case 'leave': this.finish(`${this.guest.name} has left the match.`); return;
    }
    if (m.seq <= this.inSeq) return; // a repeat
    this.inSeq = m.seq;
    const { seq, ...intent } = m, r = this.game.apply(1, intent);
    if (r.ok) this.push(); else post(this.conn, { type: 'error', seq, text: r.error });
  }

  send(intent) {
    if (this.closed || this.paused) return this.onError('Waiting for your friend to come back.');
    const r = this.game.apply(0, intent);
    if (r.ok) this.push(); else this.onError(r.error);
  }
  emote(id) { post(this.conn, { type: 'emote', id }); }
  rematch() { this.again[0] = true; this.checkRematch(); }
  checkRematch() {
    if (this.game.s.phase !== 'over') { this.again = [false, false]; return; }
    post(this.conn, { type: 'rematch', host: this.again[0], guest: this.again[1] });
    this.onRematch({ me: this.again[0], them: this.again[1] });
    if (this.again[0] && this.again[1]) this.newGame();
  }

  heartbeat() {
    if (!this.conn || this.paused) return;
    if (Date.now() - this.seen > NET.silentMs) return this.lost();
    post(this.conn, { type: 'ping' });
  }
  lost() {
    if (this.closed || this.paused || !this.guest) return;
    const c = this.conn; this.conn = null; try { c?.close(); } catch { /* already gone */ }
    if (this.game.s.phase === 'over') return this.finish(`${this.guest.name} has left.`);
    this.paused = true;
    const until = Date.now() + NET.rejoinMs;
    this.onPause({ text: `${this.guest.name} lost the connection. Keeping their seat warm…`, until });
    this.giveUp = setTimeout(() => this.finish(`${this.guest.name} did not come back, so the match has ended.`), NET.rejoinMs);
  }
  finish(text) { if (this.closed) return; this.leave('timeout'); this.onEnded(text); }
  leave(why = 'closed') {
    if (this.closed) return;
    this.closed = true; clearInterval(this.beat); clearTimeout(this.giveUp); removeEventListener('pagehide', this.goodbye);
    post(this.conn, { type: 'bye', why });
    const p = this.peer; setTimeout(() => p?.destroy(), 400); // give the goodbye time to leave
  }
}
