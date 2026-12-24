// A short guided match on a fixed deck order. Each step says something, may point
// at something, and allows only the move it teaches.
import { LocalSession } from '../net/session.js';
import { h, button, portrait } from './dom.js';
import { store, save } from '../store.js';
import { CARD } from '../data/cards.js';

const YOU = { lanes: ['meadow', 'desert', 'meadow', 'desert'], cards: ['needlemouse', 'ruskraider', 'crumble', 'oasisoven', 'fuzzyfelter', 'quiltedquokka', 'sconeranger', 'bobbinbun', 'crumbbum', 'dunebuggy', 'patchup', 'cactusjack', 'stitchwitch', 'zipperson'] };
const FOE = { lanes: ['swamp', 'swamp', 'swamp', 'swamp'], cards: ['wafflewader', 'glooptroop', 'drizzlenewt', 'maplemumbler', 'bogbutler', 'wafflewader', 'glooptroop', 'drizzlenewt', 'stickler', 'maplemumbler', 'bogbutler', 'drizzlenewt', 'drizzlenewt', 'drizzlenewt'] };

export class TutorialSession extends LocalSession {
  constructor(name) {
    super({ name, hero: 'plunk', deck: YOU }, { name: 'Bosco Bramble', hero: 'bramble', deck: FOE }, { game: { stacked: true, first: 0, hp: [25, 12] } }); this.kind = 'tutorial';
  }
  newGame() {
    super.newGame();
    this.game.apply(0, { type: 'mulligan', redraw: false }); this.game.apply(1, { type: 'mulligan', redraw: false }); this.push();
  }
  botToMove() { return this.game.s.phase !== 'mulligan' && super.botToMove(); }
  botMove() {
    const s = this.game.s, me = s.p[1], foe = s.p[0], lane = (id) => foe.cr.findIndex((c) => c?.c === id), put = (id, l) => { const c = me.hand.find((x) => x.c === id), it = c && { type: 'playCard', handId: c.u, lane: l }; return it && !me.cr[l] && this.game.check(1, it) === null ? it : null; };
    if (me.stats.played === 0 && lane('needlemouse') >= 0) return put('wafflewader', lane('needlemouse')) || { type: 'endTurn' };
    if (me.turns >= 3 && me.stats.played === 1 && lane('ruskraider') >= 0) return put('glooptroop', lane('ruskraider')) || { type: 'endTurn' };
    return { type: 'endTurn' };
  }
}

const has = (v, id) => v.p[0].cr.findIndex((c) => c?.c === id), hand = (id) => (v) => ({ hand: v.p[0].hand.find((c) => c.c === id)?.u });
const plays = (id, v, it) => it.type === 'playCard' && v.p[0].hand.find((c) => c.u === it.handId)?.c === id;
const ends = (v, it) => it.type === 'endTurn';
const mine = (v) => v.phase === 'main' && v.active === 0;

const STEPS = [
  { text: 'Hello, dear! I’m Nana Nutmeg. You and Bosco each start with hit points: the number next to the heart. Bring Bosco’s down to 0 and you win.', next: true, point: () => ({ el: '.hud.them .hp' }) },
  { text: 'There are four lanes. Your side is at the front. Every lane has a landscape, and creatures only settle where the landscape matches: the button cards on green Meadow, the cactus cards on sandy Desert.', next: true, marks: (v) => [0, 1, 2, 3].map((lane) => ({ side: v.me, lane, slot: 'tile', tone: 'hint' })) },
  { text: 'Cards cost Sparks. The cost is in the corner of each card, and your Sparks fill up again every turn, with one more each time.', next: true, point: () => ({ el: '.hud.us .sp' }) },
  { text: 'Play Needlemouse. Drag it to a glowing Meadow lane, or tap the card and then the lane.', point: hand('needlemouse'), allow: (v, it) => plays('needlemouse', v, it), no: 'Let’s play Needlemouse first.' },
  { text: 'Lovely! New creatures nap on the turn they arrive. That’s all you can afford, so press End Turn.', point: () => ({ el: '.btn.end' }), allow: ends, no: 'Press End Turn when you are ready.' },
  { when: mine, text: 'Bosco put a Waffle Wader right across from Needlemouse. The red number is attack and the blue shield is defence.', next: true, point: (v) => ({ slot: [1, has(v, 'needlemouse')] }) },
  { text: 'Time for a Boing! A green spring means a creature’s special ability is ready. Tap Needlemouse, then press the Boing button.', point: (v) => ({ slot: [0, has(v, 'needlemouse')] }), allow: (v, it) => it.type === 'boing', no: 'Tap Needlemouse on the board and press Boing.' },
  { text: 'Two damage! A creature that Boings doesn’t attack that turn, so choose wisely. Now play Rusk Raider on a Desert lane.', point: hand('ruskraider'), allow: (v, it) => plays('ruskraider', v, it), no: 'Play Rusk Raider on a Desert lane.' },
  { text: 'You never have to order an attack. When you end your turn, your rested creatures Fight by themselves. End your turn and watch Bosco’s Fight.', point: () => ({ el: '.btn.end' }), allow: ends, no: 'Press End Turn when you are ready.' },
  { when: mine, text: 'See? Fighting creatures hit each other at the same time. The Wader fainted, and Needlemouse held on. Damage stays until it is healed.', next: true, point: (v) => ({ slot: [0, has(v, 'needlemouse')] }) },
  { text: 'Buildings go behind a creature and help that lane. Put the Oasis Oven behind Rusk Raider for 1 extra attack.', point: hand('oasisoven'), allow: (v, it) => plays('oasisoven', v, it) && it.lane === has(v, 'ruskraider'), no: 'Put the Oasis Oven in Rusk Raider’s lane.' },
  { text: 'Nobody is standing in front of your creatures now. In an empty lane they hit Bosco directly! End your turn.', point: () => ({ el: '.btn.end' }), allow: ends, no: 'Press End Turn when you are ready.' },
  { when: mine, text: 'Wallop! Bosco is wobbling, but Private Gloop is blocking Rusk Raider. Spells work at once and need no lane. Use Crumble! on Gloop.', point: hand('crumble'), allow: (v, it) => plays('crumble', v, it) && it.target.lane === has(v, 'ruskraider'), no: 'Use Crumble! on Private Gloop.' },
  { text: 'The road is clear. One more thing: your hero has a power too, at the lower left. It works once per match, so save it for a good moment. Now end your turn and win!', point: () => ({ el: '.btn.end' }), allow: ends, no: 'End your turn to win!' },
];

export class Guide {
  constructor(app) { this.app = app; this.i = 0; }
  settled(m) { this.m = m; if (m.view.p[0].kept && m.view.turn <= 1 && m.view.p[0].played !== 0 && this.over) { this.i = 0; this.over = false; } this.show(); }
  get step() { return STEPS[this.i]; }
  show() {
    const m = this.m, v = m.view, s = this.step; if (v.phase === 'over') { m.guideBox.hidden = m.pointer.hidden = true; this.over = true; store.tutorialDone = true; save(); return; }
    if (!s || v.phase === 'mulligan' || (s.when && !s.when(v)) || (!s.when && !mine(v))) { m.guideBox.hidden = m.pointer.hidden = true; return; }
    m.guideBox.hidden = false; m.guideBox.replaceChildren(portrait('nutmeg', 58), h('p.grow', {}, s.text), h('div.more', {}, s.next && button('Next', () => this.advance(), 'small green'), h('span.small', {}, `${this.i + 1} of ${STEPS.length}`)));
    m.board.highlight(this.marks(m)); this.place();
  }
  marks(m) { return (this.m && this.step?.marks?.(m.view)) || []; }
  advance() { this.i++; if (!this.m.playing) this.show(); }
  /** Returns a message when the tutorial does not want this move yet. */
  refuse(it, m) { const s = this.step; if (!s) return null; if (s.next) return 'Read the note first, then press Next.'; if (!s.allow(m.view, it)) return s.no; this.i++; m.guideBox.hidden = m.pointer.hidden = true; return null; }
  place() {
    cancelAnimationFrame(this.raf); const p = this.m.pointer, tick = () => {
      if (!p.isConnected) return; const s = this.step, at = s?.point?.(this.m.view); let q = null, side = 'top';
      if (at?.el) { const r = this.m.el.querySelector(at.el)?.getBoundingClientRect(); if (r) { q = { x: r.left + r.width / 2, y: r.top }; if (r.top < 90) { q.y = r.bottom; side = 'bottom'; } } } else if (at?.hand) { q = this.m.board.handPoint(at.hand); if (q) q.y = Math.min(q.y, innerHeight - this.m.board.cardW * 0.95); } else if (at?.slot) q = this.m.board.slotPoint(...at.slot);
      const hide = !q || this.m.guideBox.hidden || !!this.m.sel; p.hidden = hide; if (!hide) { p.className = 'pointer ' + side; p.style.transform = `translate(${q.x}px, ${q.y}px)`; } this.raf = requestAnimationFrame(tick);
    }; tick();
  }
  stop() { cancelAnimationFrame(this.raf); }
  endButtons() { return [button('Practice match', () => this.app.setup('practice'), 'green'), button('Back to the menu', () => this.app.home(), 'plain')]; }
}
export const TUTORIAL_CARDS_OK = [...YOU.cards, ...FOE.cards].every((id) => CARD[id]);
