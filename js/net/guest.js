// The guest shows what the host sends and asks for moves. It holds no game rules
// and never learns the host's hand, either deck's order or the random seed.
import { NET, PEER_PREFIX } from '../config.js';
import { Session } from './session.js';
import { newPeer, post } from './peer.js';
import { readHost } from './validate.js';

const KEY = 'cards-and-wars-rejoin';
const memo = (v) => { try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch { /* storage is optional */ } };
/** A match this tab was in less than a minute ago, or null. */
export function pendingRejoin() {
  try { const m = JSON.parse(sessionStorage.getItem(KEY)); return m && Date.now() - m.at < NET.rejoinMs ? m : null; } catch { return null; }
}

export class GuestSession extends Session {
  constructor(you, code, token = null) {
    super(); this.kind = 'guest'; this.me = 1; this.you = you; this.code = code; this.token = token; this.seq = 0; this.joined = false;
    this.onFailed = () => {}; this.onJoined = () => {};
    this.goodbye = () => { if (this.joined) memo({ code: this.code, token: this.token, you: this.you, at: Date.now() }); };
  }

  async open() {
    this.began = Date.now();
    addEventListener('pagehide', this.goodbye);
    this.beat = setInterval(() => this.heartbeat(), NET.heartbeatMs);
    this.limit = setTimeout(() => { if (!this.joined) this.fail('The connection could not be made. Some networks block it: try another Wi-Fi, or see “TURN server” in the README.'); }, NET.joinTimeoutMs);
    await this.dial();
  }
  async dial() {
    this.lastDial = Date.now();
    if (!this.peer || this.peer.destroyed) {
      let peer; try { peer = await newPeer(); } catch { return this.joined ? null : this.fail('The connection library could not be loaded. Check your internet connection.'); }
      if (this.closed) return peer.destroy();
      this.peer = peer;
      peer.on('open', () => this.connect());
      peer.on('error', (e) => {
        if (this.closed) return;
        if (e.type === 'peer-unavailable') { if (!this.joined) this.fail('No room has that code. Check it with your friend and try again.'); return; }
        if (!this.joined && ['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(e.type)) this.fail('The matchmaking server could not be reached. Check your connection and try again.');
        else if (this.joined && !this.conn) peer.destroy();
      });
      return;
    }
    if (this.peer.disconnected) { this.peer.destroy(); return this.dial(); }
    this.connect();
  }
  connect() {
    if (this.closed || this.conn) return;
    const c = this.peer.connect(PEER_PREFIX + this.code, { reliable: true }); if (!c) return;
    this.trying?.close(); this.trying = c;
    c.on('open', () => { if (c !== this.trying) return; post(c, { type: 'hello', name: this.you.name, hero: this.you.hero, deck: { lanes: this.you.deck.lanes, cards: this.you.deck.cards }, ...(this.token ? { token: this.token } : {}) }); });
    c.on('data', (raw) => { const m = readHost(raw); this.seen = Date.now(); if (m) this.receive(m, c); });
    c.on('close', () => { if (c === this.conn) this.lost(); });
    c.on('error', () => { if (c === this.conn) this.lost(); });
  }

  receive(m, c) {
    if (this.closed) return;
    switch (m.type) {
      case 'ping': post(c, { type: 'pong' }); return;
      case 'full': this.fail('That room is full. Two friends are already playing.'); return;
      case 'refuse': this.fail({ version: 'You and your friend have different versions of the game. Both reload the page and try again.', deck: 'The host did not accept your deck.', over: 'That match has already ended.' }[m.why]); return;
      case 'welcome':
        this.conn = c; this.token = m.token; this.hostName = m.name; clearTimeout(this.limit); clearTimeout(this.giveUp); clearInterval(this.retry); this.seq = 0; memo(null);
        if (!this.joined) { this.joined = true; this.onJoined(m.name); }
        if (this.paused) { this.paused = false; this.onPause(null); }
        return;
    }
    if (c !== this.conn) return;
    switch (m.type) {
      case 'state':
        if (this.last && m.seq <= this.last && !m.fresh) return;
        if (this.last && m.seq > this.last + 1 && !m.fresh) { post(c, { type: 'resync' }); return; } // something was missed
        this.last = m.seq; this.view = m.view; this.onState({ view: m.view, events: m.events, fresh: m.fresh }); return;
      case 'error': this.onError(m.text); return;
      case 'emote': this.onEmote(0, m.id); return;
      case 'rematch': this.onRematch({ me: m.guest, them: m.host }); return;
      case 'bye': this.finish(m.why === 'timeout' ? 'The match has ended.' : `${this.hostName} closed the game, so the match has ended.`); return;
    }
  }

  send(intent) {
    if (this.closed || this.paused || !this.conn) return this.onError('Reconnecting. One moment…');
    post(this.conn, { ...intent, seq: ++this.seq });
  }
  emote(id) { post(this.conn, { type: 'emote', id }); }
  rematch() { post(this.conn, { type: 'rematch' }); }

  heartbeat() {
    if (!this.conn) return;
    if (Date.now() - this.seen > NET.silentMs) return this.lost();
    post(this.conn, { type: 'ping' });
  }
  lost() {
    if (this.closed || this.paused) return;
    const c = this.conn; this.conn = null; try { c?.close(); } catch { /* already gone */ }
    this.paused = true;
    this.onPause({ text: `Lost the connection to ${this.hostName}. Trying to reconnect…`, until: Date.now() + NET.rejoinMs });
    this.giveUp = setTimeout(() => this.finish(`${this.hostName} could not be reached, so the match has ended.`), NET.rejoinMs);
    this.retry = setInterval(() => { if (this.paused) this.dial(); }, 4000); this.dial();
  }
  fail(text) { if (this.closed) return; if (this.joined) return this.finish(text); this.leave(); this.onFailed(text); }
  finish(text) { if (this.closed) return; this.leave(); this.onEnded(text); }
  leave() {
    if (this.closed) return;
    this.closed = true; clearInterval(this.beat); clearInterval(this.retry); clearTimeout(this.limit); clearTimeout(this.giveUp); removeEventListener('pagehide', this.goodbye); memo(null);
    post(this.conn, { type: 'leave' }); const p = this.peer; setTimeout(() => p?.destroy(), 400);
  }
}
