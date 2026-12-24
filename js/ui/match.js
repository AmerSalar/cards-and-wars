// The match screen: HUD, input and the queue that plays engine events in order.
import { h, button, icon, portrait, cardPicture, zoomOn, showZoom, hideZoom, toast, dialog, confirmBox, closeDialogs } from './dom.js';
import { Log } from './log.js';
import { sound } from '../audio/sound.js';
import { CARD } from '../data/cards.js';
import { HERO } from '../data/heroes.js';
import { boingOf, pickOf, RULES } from '../engine/game.js';
import { finishTweens } from '../render/tween.js';

export const EMOTE_TEXT = { hello: 'Hello!', nice: 'Nice one!', oops: 'Oops!', think: 'Hmm, let me think…', yum: 'Yum!', gg: 'Good game!' };

export class MatchScreen {
  constructor(app, session, { guide = null } = {}) {
    this.app = app; this.board = app.board; this.session = session; this.guide = guide;
    this.queue = []; this.playing = false; this.sel = null; this.log = new Log(session.me); this.done = false; this.idlers = [];
    this.build();
    session.onState = (s) => this.receive(s);
    session.onError = (t) => { sound('no'); toast(t); this.cancel(); };
    session.onEmote = (side, id) => this.bubble(side, id);
    session.onPause = (p) => this.pause(p);
    session.onEnded = (t) => this.ended(t);
    session.onRematch = (r) => this.rematchState(r);
    session.whenIdle = () => (this.playing || this.queue.length ? new Promise((ok) => this.idlers.push(ok)) : Promise.resolve());
    this.bindInput();
  }

  // ---------------------------------------------------------------- layout
  build() {
    const panel = (who) => {
      const p = { hp: h('b.num'), sp: h('b.num'), deck: h('b.num'), hand: h('b.num'), name: h('span.name'), face: h('div.face'), chip: h('span.chip'), max: h('span.of') };
      p.el = h(`div.hud.panel.${who}`, {}, p.face, h('div.info', {}, p.name, h('div.stats', {},
        h('span.stat.hp', { title: 'Hit points' }, h('i.heart', { 'aria-hidden': 'true' }), p.hp),
        h('span.stat.sp', { title: 'Sparks' }, icon('spark', 24, '#7be0d0'), p.sp, p.max),
        h('span.stat.dk', { title: 'Cards left in the deck' }, h('i.pack', { 'aria-hidden': 'true' }), p.deck),
        who === 'them' && h('span.stat.hd', { title: 'Cards in hand' }, h('i.fan', { 'aria-hidden': 'true' }), p.hand))), p.chip);
      return p;
    };
    this.them = panel('them'); this.us = panel('us');
    this.power = button('', () => this.pressPower(), 'power');
    this.end = button('End Turn', () => this.endTurn(), 'end');
    this.banner = h('div.banner', { 'aria-live': 'polite' });
    this.tip = h('div.tip'); this.lastLine = h('button.lastline', { type: 'button', title: 'Open the action log', onclick: () => { sound('click'); this.log.open(); } });
    this.guideBox = h('div.guide.panel', { hidden: true }); this.pointer = h('div.pointer', { hidden: true, 'aria-hidden': 'true' });
    this.tools = h('div.tools', {}, button('Menu', () => this.menu(), 'small wood'), this.session.kind !== 'tutorial' && button('Emote', () => this.emotes(), 'small wood'), button('Log', () => this.log.open(), 'small wood'));
    this.pauseBox = h('div.veil.pausebox', { hidden: true });
    this.el = h('div.screen.match', {}, this.them.el, this.us.el, h('div.right', {}, this.end), this.power, this.tools, this.lastLine, this.tip, this.banner, this.guideBox, this.pointer, this.pauseBox);
  }

  // ---------------------------------------------------------------- incoming state
  receive(s) { this.queue.push(s); if (!this.playing) this.run(); }
  async run() {
    this.playing = true; this.el.classList.add('busy');
    while (this.queue.length && !this.done) {
      const s = this.queue.shift();
      if (s.fresh) this.begin(s);
      const skip = () => document.hidden || this.queue.length > 6; // catch up after being away
      for (const ev of s.events) {
        if (this.done) break;
        const line = this.log.add(ev); if (line) this.lastLine.textContent = line;
        this.count(ev);
        if (ev.e === 'turn') { this.showBanner(ev); if (!skip()) await this.board.play({ e: 'fight' }); continue; }
        if (skip()) { finishTweens(); continue; }
        try { await this.board.play(ev, sound); } catch (err) { console.error('Animation skipped:', err); }
      }
      if (this.done) break;
      this.view = s.view; this.board.sync(s.view); this.log.sync(s.view); this.refresh();
    }
    this.playing = false; this.el.classList.remove('busy');
    if (this.done) return;
    this.sel = null; this.refresh(); this.afterState();
    for (const f of this.idlers.splice(0)) f();
  }
  begin(s) {
    const v = s.view; closeDialogs(); this.endBox?.remove(); this.endBox = null; this.over = false; this.step = null;
    this.log.foe = v.p[1 - v.me].name; this.log.reset(); if (s.events.length) this.log.lines = [];
    const start = s.events.length ? { ...v, legal: [], p: v.p.map((p, i) => ({ ...p, hand: i === v.me ? [] : null, handCount: 0, deck: RULES.deck })) } : v;
    this.board.view = null; this.board.sync(start); this.log.sync(start); this.view = start;
    for (const [p, i] of [[this.us, v.me], [this.them, 1 - v.me]]) { p.name.textContent = v.p[i].name; p.face.replaceChildren(portrait(v.p[i].hero, 64)); p.face.title = HERO[v.p[i].hero].name; }
    this.refresh();
  }
  /** Moves the numbers on screen while events play. */
  count(ev) {
    if (ev.side == null) return; const p = ev.side === this.session.me ? this.us : this.them, set = (el, v) => { if (el.textContent !== String(v)) { el.textContent = v; const box = el.parentNode; if (!box) return; box.classList.remove('bump'); void el.offsetWidth; box.classList.add('bump'); } }, add = (el, n) => set(el, Math.max(0, (+el.textContent || 0) + n));
    if (ev.e === 'hurtPlayer' || ev.e === 'healPlayer') set(p.hp, Math.max(0, ev.hp));
    if (ev.e === 'turn') { set(p.sp, ev.sparks); p.max.textContent = '/' + ev.max; }
    if ('sparks' in ev && ev.e !== 'turn') set(p.sp, ev.sparks);
    if (ev.e === 'draw') { add(p.deck, -1); add(p.hand, 1); }
    if (ev.e === 'cardPlayed' || ev.e === 'discard') add(p.hand, -1);
  }
  showBanner(ev) {
    const you = ev.side === this.session.me; this.banner.textContent = you ? 'Your turn!' : `${this.view.p[ev.side].name}’s turn`; this.banner.className = 'banner ' + (you ? 'you' : 'foe'); void this.banner.offsetWidth; this.banner.classList.add('show'); if (you) sound('turn');
  }

  myTurn() { const v = this.view; return v && v.phase === 'main' && v.active === v.me && !this.playing && !this.done && !this.over; }
  refresh() {
    const v = this.view; if (!v) return; const a = v.p[v.me], b = v.p[1 - v.me], mine = v.phase === 'main' && v.active === v.me;
    for (const [q, p] of [[this.us, a], [this.them, b]]) {
      q.hp.textContent = p.hp; q.sp.textContent = p.sparks; q.max.textContent = '/' + p.maxSparks; q.deck.textContent = p.deck; q.hand.textContent = p.handCount;
      const chips = [p.cheaper && `Next card −${p.cheaper}`, p.drain && `Next turn −${p.drain} Sparks`].filter(Boolean); q.chip.textContent = chips.join(' · '); q.chip.hidden = !chips.length;
    }
    this.us.el.classList.toggle('active', v.active === v.me && v.phase !== 'mulligan'); this.them.el.classList.toggle('active', v.active !== v.me && v.phase !== 'mulligan');
    const useful = v.legal.some((i) => i.type === 'playCard' || i.type === 'boing');
    this.end.disabled = !mine || this.playing; this.end.textContent = mine ? 'End Turn' : v.phase === 'over' ? 'Finished' : v.phase === 'discard' && v.active === v.me ? 'Discard' : v.phase === 'mulligan' ? 'Get ready' : 'Their turn'; this.end.classList.toggle('done', mine && !useful && !this.playing);
    const hero = HERO[a.hero]; this.power.replaceChildren(h('b', {}, hero.power), h('span', {}, a.powerUsed ? 'Used' : hero.text)); this.power.disabled = !mine || a.powerUsed || !v.legal.some((i) => i.type === 'power'); this.power.classList.toggle('on', this.sel?.kind === 'power');
    this.paint();
  }
  /** After everything has been shown: ask for whatever the rules need next. */
  afterState() {
    const v = this.view; if (this.queue.length || !v) return;
    if (v.phase === 'mulligan' && this.session.kind !== 'tutorial') { if (!v.p[v.me].kept) this.askMulligan(); else this.setTip(`Waiting for ${v.p[1 - v.me].name} to choose a hand…`); }
    else if (v.phase === 'discard' && v.active === v.me) this.askDiscard();
    else if (v.phase === 'over') this.finish();
    this.guide?.settled(this);
  }

  // ---------------------------------------------------------------- choices
  askMulligan() {
    if (this.asking) return; const v = this.view, first = v.first === v.me;
    const cards = v.p[v.me].hand.map((c) => this.pickCard(c.c)), d = dialog('Your first hand', [h('p', {}, first ? 'You go first. ' : `You go second, so you get ${RULES.biscuit} bonus Sparks on each of your first ${RULES.biscuitTurns} turns. `, 'You may swap the whole hand once.'), h('div.cardrow', {}, cards)],
      [['Redraw all', () => { this.asking = false; this.session.send({ type: 'mulligan', redraw: true }); }, 'plain'], ['Keep these', () => { this.asking = false; this.session.send({ type: 'mulligan', redraw: false }); }]], { cls: 'wide cards', closable: false, onclose: () => { this.asking = false; } });
    this.asking = true; void d;
  }
  askDiscard() {
    if (this.asking) return; const v = this.view, need = v.needDiscard, chosen = new Set();
    const cards = v.p[v.me].hand.map((c) => { const el = this.pickCard(c.c, () => { if (chosen.has(c.u)) chosen.delete(c.u); else if (chosen.size < need) chosen.add(c.u); el.classList.toggle('on', chosen.has(c.u)); sound('select'); ok.disabled = chosen.size !== need; }); return el; });
    const ok = button('Discard', () => { this.asking = false; d.close(); this.session.send({ type: 'discard', handIds: [...chosen] }); }, 'red', { disabled: true });
    const d = dialog('Too many cards', [h('p', {}, `You can hold ${RULES.handLimit} cards. Choose ${need} to discard.`), h('div.cardrow', {}, cards), h('div.row.end', {}, ok)], [], { cls: 'wide cards', closable: false, onclose: () => { this.asking = false; } }); this.asking = true;
  }
  pickCard(id, fn) { const el = h(fn ? 'button.pick' : 'div.pick', { type: fn ? 'button' : null, onclick: fn }, cardPicture(id, '100%', true)); zoomOn(el, (e) => showZoom(id, { x: e.getBoundingClientRect().left + 60 }), hideZoom); return el; }

  options() {
    const s = this.sel, v = this.view; if (!s || !v) return [];
    if (s.kind === 'card') return v.legal.filter((i) => i.type === 'playCard' && i.handId === s.u);
    if (s.kind === 'boing') return v.legal.filter((i) => i.type === 'boing' && i.lane === s.lane);
    return v.legal.filter((i) => i.type === 'power');
  }
  effects() { const s = this.sel; if (s.kind === 'card') return CARD[this.cardOf(s.u)].effects; if (s.kind === 'boing') return [boingOf(CARD[this.view.p[this.view.me].cr[s.lane].c])]; return HERO[this.view.p[this.view.me].hero].effects; }
  cardOf(u) { return this.view.p[this.view.me].hand.find((c) => c.u === u)?.c; }

  /** Glow and tip text for the current selection. */
  paint() {
    const v = this.view, b = this.board, marks = []; b.selected = this.sel?.kind === 'card' ? this.sel.u : null;
    if (!this.sel || !this.myTurn()) { b.highlight(this.guide?.marks?.(this) || []); this.setTip(''); return; }
    const opts = this.options(), slot = pickOf(this.effects()) === 'pickFoeB' ? 'bl' : 'cr';
    for (const o of opts) {
      if (o.type === 'playCard' && o.lane != null) marks.push({ side: v.me, lane: o.lane, slot: 'tile' });
      else if (o.target) marks.push({ ...o.target, slot, tone: o.target.side === v.me ? 'ally' : 'foe' });
    }
    b.highlight(marks);
    const lane = opts[0]?.lane != null && this.sel.kind === 'card', name = this.sel.kind === 'card' ? CARD[this.cardOf(this.sel.u)].name : this.sel.kind === 'power' ? HERO[v.p[v.me].hero].power : 'Boing';
    if (lane) this.setTip(`${name}: choose a glowing lane`, true); else if (opts[0]?.target) this.setTip(`${name}: choose a glowing target`, true); else if (opts.length) this.setTip(name, true, () => this.commit(opts[0]));
  }
  setTip(text, cancel = false, go = null) { this.tip.replaceChildren(...(text ? [h('span', {}, text), go && button('Use it', go, 'small'), cancel && button('Cancel', () => this.cancel(), 'small plain')].filter(Boolean) : [])); this.tip.classList.toggle('show', !!text); }
  cancel() { this.sel = null; this.board.drag = null; if (this.view && !this.playing) this.refresh(); }

  select(sel) {
    if (!this.myTurn()) { if (!this.playing) toast('It is not your turn yet.'); return; }
    this.sel = sel; const opts = this.options();
    if (!opts.length) { const why = this.whyNot(sel); this.cancel(); sound('no'); toast(why); return; }
    sound('select'); this.refresh();
  }
  whyNot(sel) {
    const me = this.view.p[this.view.me];
    if (sel.kind === 'card') { const c = me.hand.find((x) => x.u === sel.u), card = CARD[c.c]; if (c.cost > me.sparks) return `${card.name} costs ${c.cost} Sparks. You have ${me.sparks}.`; return 'There is nothing to use that on right now.'; }
    if (sel.kind === 'boing') { const c = me.cr[sel.lane], b = boingOf(CARD[c.c]); if (c.tired) return 'It just arrived. It can Boing next turn.'; if (c.boinged) return 'It has already used its Boing this turn.'; if (b.cost > me.sparks) return `That Boing costs ${b.cost} Sparks. You have ${me.sparks}.`; return 'There is no target for that Boing.'; }
    return 'There is nothing to use that on right now.';
  }
  commit(intent) {
    const no = this.guide?.refuse?.(intent, this); if (no) { sound('no'); toast(no); this.cancel(); return; }
    this.sel = null; this.board.drag = null; this.board.highlight([]); this.setTip(''); hideZoom(); this.session.send(intent);
  }
  endTurn() { if (this.myTurn()) this.commit({ type: 'endTurn' }); }
  pressPower() { if (!this.myTurn()) return; if (this.sel?.kind === 'power') { this.cancel(); return; } this.select({ kind: 'power' }); }

  /** Something on the board was tapped or a card was dropped on it. */
  tapSlot(hit) {
    const v = this.view;
    if (this.sel?.kind === 'card') { const only = this.options(); if (only.length === 1 && only[0].lane == null && !only[0].target) { this.commit(only[0]); return; } }
    if (!hit) { if (this.sel) this.cancel(); return; }
    if (this.sel) {
      const o = this.options().find((i) => (i.target ? i.target.side === hit.side && i.target.lane === hit.lane : this.sel.kind === 'card' && i.lane != null && hit.side === v.me && i.lane === hit.lane));
      if (o) { this.commit(o); return; }
      this.cancel(); return;
    }
    const p = v.p[hit.side], id = p[hit.slot][hit.lane]?.c; if (id) this.inspect(hit, id);
  }
  /** The sheet for one creature or building, with its Boing button. */
  inspect(hit, id) {
    const v = this.view, d = hit.slot === 'cr' ? v.p[hit.side].cr[hit.lane] : null, mine = hit.side === v.me, b = d && mine ? boingOf(CARD[id]) : null; sound('select');
    const can = b && this.myTurn() && v.legal.some((i) => i.type === 'boing' && i.lane === hit.lane), buttons = [['Close', null, 'plain']];
    if (b) buttons.push([`Boing! (${b.cost} Spark${b.cost === 1 ? '' : 's'})`, () => { const sel = { kind: 'boing', lane: hit.lane }; if (!can) { sound('no'); toast(this.myTurn() ? this.whyNot(sel) : 'You can Boing on your own turn.'); return; } this.select(sel); const o = this.options(); if (o.length === 1 && !o[0].target) this.commit(o[0]); }, can ? 'green' : 'dim']);
    dialog('', h('div.sheet', {}, cardPicture(id, 'var(--sheet)', true), h('div', {}, this.statusLines(id, d))), buttons, { cls: 'inspect' });
  }
  statusLines(id, d) {
    const c = CARD[id], out = [h('h3', {}, c.name)];
    if (d) out.push(h('p.now', {}, icon('atk', 20, '#e2614e'), ` ${d.atk} attack  `, icon('def', 20, '#5b93cf'), ` ${d.hp} of ${d.max} defence`));
    if (d?.tired && !d.ready) out.push(h('p', {}, h('b', {}, 'Napping. '), 'It just arrived and can act next turn.'));
    if (d?.stuck) out.push(h('p', {}, h('b', {}, 'Stuck. '), 'It cannot attack in its owner’s next Fight.'));
    if (d?.cosy) out.push(h('p', {}, h('b', {}, 'Cosy. '), 'The next damage is blocked.'));
    if (d?.boinged) out.push(h('p', {}, h('b', {}, 'Boinged. '), 'It has used its ability this turn.'));
    out.push(h('p', {}, c.text || 'No ability. Just vibes.')); return out;
  }

  // ---------------------------------------------------------------- mouse and touch
  bindInput() {
    const cv = this.board.canvas, b = this.board; let down = null, press = null, hoverTimer = null, hoverKey = '';
    const clearHover = () => { clearTimeout(hoverTimer); hoverKey = ''; b.hover = null; hideZoom(); cv.style.cursor = ''; };
    const zoomFor = (card, hit, x) => { if (card) showZoom(card.id, { x }); else if (hit && this.view) { const d = this.view.p[hit.side][hit.slot][hit.lane]; if (d) showZoom(d.c, { x, extra: hit.slot === 'cr' ? h('div.notes', {}, this.statusLines(d.c, d).slice(1, -1)) : null }); } };
    const onDown = (e) => {
      if (down || !this.view || this.endBox) return; hideZoom(); clearTimeout(hoverTimer);
      const card = b.hitHand(e.clientX, e.clientY), hit = card ? null : b.hitSlot(e.clientX, e.clientY); down = { id: e.pointerId, x: e.clientX, y: e.clientY, card, hit, moved: false, long: false };
      try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
      if (e.pointerType !== 'mouse') { b.hover = card?.u ?? null; press = setTimeout(() => { if (down && !down.moved) { down.long = true; zoomFor(card, hit, card ? 0 : e.clientX); } }, 380); }
    };
    const onMove = (e) => {
      if (down && e.pointerId === down.id) {
        if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9) {
          down.moved = true; clearTimeout(press); hideZoom();
          if (down.card && this.myTurn() && !down.long) { this.select({ kind: 'card', u: down.card.u }); down.drag = this.sel?.kind === 'card'; }
        }
        if (down.drag && this.sel) b.drag = { u: down.card.u, x: e.clientX, y: e.clientY };
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const card = b.hitHand(e.clientX, e.clientY), hit = card ? null : b.hitSlot(e.clientX, e.clientY), d = hit && this.view?.p[hit.side][hit.slot][hit.lane], key = card ? card.u : d ? `${hit.side}${hit.lane}${hit.slot}` : '';
      if (key !== hoverKey) { clearHover(); hoverKey = key; b.hover = card?.u ?? null; cv.style.cursor = key || this.sel ? 'pointer' : ''; if (key && !this.sel) hoverTimer = setTimeout(() => zoomFor(card, hit, e.clientX), card ? 420 : 550); }
    };
    const onUp = (e) => {
      if (!down || e.pointerId !== down.id) return; const d = down; down = null; clearTimeout(press); if (e.pointerType !== 'mouse') { hideZoom(); b.hover = null; }
      if (e.type === 'pointercancel') { this.cancel(); return; }
      if (d.long || (this.view && this.view.phase === 'over')) return;
      if (d.drag) {
        b.drag = null; const overHand = e.clientY > innerHeight - b.cardW * 1.05; if (!this.sel) return;
        const o = this.options(); if (overHand) this.cancel(); else if (o.length === 1 && o[0].lane == null && !o[0].target) this.commit(o[0]); else this.tapSlot(b.hitSlot(e.clientX, e.clientY)); return;
      }
      if (d.moved) return;
      if (d.card) { if (this.sel?.kind === 'card' && this.sel.u === d.card.u) this.cancel(); else this.select({ kind: 'card', u: d.card.u }); } else if (!this.playing) this.tapSlot(d.hit);
    };
    const key = (e) => { if (e.key === 'Escape' && this.sel) this.cancel(); };
    const list = [[cv, 'pointerdown', onDown], [cv, 'pointermove', onMove], [cv, 'pointerup', onUp], [cv, 'pointercancel', onUp], [cv, 'pointerleave', () => { if (!down) clearHover(); }], [cv, 'contextmenu', (e) => e.preventDefault()], [window, 'keydown', key]];
    for (const [t, n, f] of list) t.addEventListener(n, f);
    this.unbind = () => { for (const [t, n, f] of list) t.removeEventListener(n, f); clearHover(); clearTimeout(press); };
  }

  // ---------------------------------------------------------------- menu, emotes, connection
  menu() {
    const d = dialog('Menu', h('div.stack', {}, button('Keep playing', () => d.close(), 'green'), button('Rules', () => this.app.rules(), 'plain'), button('Settings', () => this.app.settings(), 'plain'),
      this.view && this.view.phase !== 'over' && this.session.kind !== 'tutorial' && button('Give up', () => { d.close(); confirmBox('Give up this match?', 'Your opponent will win.', 'Give up', () => { this.session.send({ type: 'concede' }); }); }, 'red'),
      button(this.session.kind === 'tutorial' ? 'Leave the lesson' : 'Leave the match', () => { d.close(); confirmBox('Leave?', this.session.kind === 'practice' || this.session.kind === 'tutorial' ? 'This match will be lost.' : 'The match will end for your friend too.', 'Leave', () => this.app.home()); }, 'plain')));
  }
  emotes() {
    if (this.emoteBox) { this.emoteBox.remove(); this.emoteBox = null; return; }
    this.emoteBox = h('div.emotes.panel', {}, Object.entries(EMOTE_TEXT).map(([id, t]) => button(t, () => { this.emoteBox.remove(); this.emoteBox = null; const now = Date.now(); if (now - (this.lastEmote || 0) < 1500) return; this.lastEmote = now; this.session.emote(id); this.bubble(this.session.me, id); }, 'small plain'))); this.el.append(this.emoteBox);
  }
  bubble(side, id) {
    const p = side === this.session.me ? this.us : this.them; p.el.querySelector('.bubble')?.remove(); sound('emote'); const b = h('div.bubble', {}, EMOTE_TEXT[id]); p.el.append(b); setTimeout(() => b.remove(), 3200);
  }
  pause(p) {
    clearInterval(this.pauseTick); this.pauseBox.hidden = !p; if (!p) { toast('Connected again!'); return; }
    this.cancel(); const left = h('b.count'), tick = () => { left.textContent = Math.max(0, Math.ceil((p.until - Date.now()) / 1000)); }; tick(); this.pauseTick = setInterval(tick, 500);
    this.pauseBox.replaceChildren(h('div.panel.dialog', { role: 'alert' }, h('h2', {}, 'Tea break'), h('p', {}, p.text), h('p', {}, 'Waiting for up to ', left, ' more seconds.'), button('Leave the match', () => this.app.home(), 'plain')));
  }
  ended(text) {
    clearInterval(this.pauseTick); this.pauseBox.hidden = true; this.disconnected = text;
    if (this.endBox) { this.endNote.textContent = text; this.again.disabled = true; return; }
    if (this.view?.phase === 'over' || this.queue.some((q) => q.view.phase === 'over')) return; // the result is on its way
    dialog('The match has ended', h('p', {}, text), [['Back to the menu', () => this.app.home()]], { closable: false });
  }

  // ---------------------------------------------------------------- end screen
  finish() {
    if (this.endBox) return; const v = this.view, w = v.winner, win = w === v.me, draw = w === 'draw', a = v.p[v.me].stats, b = v.p[1 - v.me].stats; this.over = true; closeDialogs();
    sound(win ? 'win' : 'lose'); if (win) this.board.confetti();
    const row = (t, x, y) => h('tr', {}, h('td', {}, x), h('th', {}, t), h('td', {}, y));
    this.endNote = h('p.note', { 'aria-live': 'polite' }, this.disconnected || ''); this.again = button(this.session.kind === 'tutorial' ? 'Play the lesson again' : 'Rematch', () => { this.again.disabled = true; this.session.rematch(); }, 'green', { disabled: !!this.disconnected });
    this.endBox = h('div.veil.endveil', {}, h('div.panel.dialog.end-screen', { role: 'dialog', 'aria-label': 'Match result' }, h('div.endtop', {}, portrait(v.p[draw || win ? v.me : w].hero, 92), h('div', {}, h('h1', {}, draw ? 'It’s a draw!' : win ? 'You won!' : 'You lost'), h('p', {}, draw ? 'Both of you ran out of puff together.' : win ? 'Extra biscuits for you.' : 'The biscuits live to be eaten another day.'))),
      h('table.score', {}, h('thead', {}, row('', v.p[v.me].name, v.p[1 - v.me].name)), h('tbody', {}, row('HP left', v.p[v.me].hp, v.p[1 - v.me].hp), row('Damage dealt', a.damage, b.damage), row('Cards played', a.played, b.played), row('Creatures knocked out', a.fainted, b.fainted), row('Boings', a.boings, b.boings), row('Healing', a.healed, b.healed))), h('p.small', {}, `The match lasted ${v.turn} turns.`), this.endNote,
      h('div.row.center', {}, this.guide?.endButtons?.() || [this.again, button('Back to the menu', () => this.app.home(), 'plain')])));
    this.el.append(this.endBox);
  }
  rematchState({ me, them }) { if (!this.endNote || !this.endBox) return; const n = this.view.p[1 - this.view.me].name; this.endNote.textContent = me && !them ? `Waiting for ${n}…` : them && !me ? `${n} wants a rematch!` : ''; }

  close() { this.done = true; this.unbind(); clearInterval(this.pauseTick); this.session.leave(); this.guide?.stop?.(); closeDialogs(); hideZoom(); finishTweens(); this.board.highlight([]); this.el.remove(); }
}
