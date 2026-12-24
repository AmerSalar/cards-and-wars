// Turns engine events into short sentences for the action log.
import { CARD } from '../data/cards.js';
import { HERO } from '../data/heroes.js';
import { dialog, h } from './dom.js';
const nm = (id) => CARD[id]?.name || 'A creature';

/** board: { [side]: { cr: [ids], bl: [ids] } } is kept up to date as events pass by. */
export class Log {
  constructor(me) { this.me = me; this.lines = []; this.reset(); }
  reset() { this.at = [0, 1].map(() => ({ cr: [null, null, null, null], bl: [null, null, null, null] })); }
  sync(view) { view.p.forEach((p, i) => { this.at[i] = { cr: p.cr.map((c) => c?.c ?? null), bl: p.bl.map((c) => c?.c ?? null) }; }); }
  who(side) { return side === this.me ? 'You' : this.foe || 'Your opponent'; }
  add(ev) {
    const you = ev.side === this.me, W = this.who(ev.side), s = you ? '' : 's', c = ev.lane != null && ev.side != null ? nm(this.at[ev.side].cr[ev.lane]) : ''; let t = null, kind = '';
    switch (ev.e) {
      case 'turn': t = you ? `Your turn. ${ev.sparks} Sparks.` : `${W}’s turn.`; if (ev.bonus) t += ` Going second: ${ev.bonus} bonus Sparks included.`; kind = 'turn'; break;
      case 'mulligan': t = `${W} ${ev.redraw ? `redrew ${you ? 'your' : 'their'} hand` : `kept ${you ? 'your' : 'their'} hand`}.`; break;
      case 'draw': t = you && ev.c ? `You drew ${nm(ev.c)}.` : `${W} drew a card.`; break;
      case 'cardPlayed': t = `${W} played ${nm(ev.c)}.`; break;
      case 'called': t = `${nm(ev.c)} was called out of the deck.`; break;
      case 'enter': this.at[ev.side][ev.slot][ev.lane] = ev.c; break;
      case 'leave': { const n = nm(this.at[ev.side][ev.slot][ev.lane]); this.at[ev.side][ev.slot][ev.lane] = null; t = `${n} ${{ fainted: 'fainted', replaced: 'made room', bounced: `went back to ${you ? 'your' : 'their'} hand`, smashed: 'was destroyed' }[ev.why]}.`; break; }
      case 'fight': if (ev.skip) t = 'No Fight on the very first turn.'; else t = 'Fight!'; break;
      case 'attack': t = `${c} attacked${ev.direct ? ` ${you ? this.who(1 - this.me) : 'you'} directly` : ` ${nm(this.at[1 - ev.side].cr[ev.lane])}`}.`; break;
      case 'damage': t = ev.n ? `${c} took ${ev.n} damage.` : `${c} shrugged it off.`; break;
      case 'blocked': t = `${c} was Cosy and took no damage.`; break;
      case 'hurtPlayer': t = `${W} took ${ev.n} damage (${Math.max(0, ev.hp)} HP left).`; kind = 'hurt'; break;
      case 'heal': t = `${c} healed ${ev.n}.`; break;
      case 'healPlayer': t = `${W} healed ${ev.n} HP.`; break;
      case 'buff': t = `${c}: ${[ev.atk && `${ev.atk > 0 ? '+' : '−'}${Math.abs(ev.atk)} ATK`, ev.def && `${ev.def > 0 ? '+' : '−'}${Math.abs(ev.def)} DEF`].filter(Boolean).join(', ')}.`; if (!ev.atk && !ev.def) t = null; break;
      case 'status': if (ev.on) t = `${c} ${{ stuck: 'is Stuck', cosy: 'is Cosy', woken: 'is ready to attack' }[ev.s]}.`; break;
      case 'boing': t = `Boing! ${c}.`; kind = 'boing'; break;
      case 'power': t = `${W} used ${you ? 'your' : 'their'} hero power.`; kind = 'boing'; break;
      case 'sparks': t = `${W} gained ${ev.n} Sparks.`; break;
      case 'drain': t = `${W} will have ${ev.n} fewer Spark${ev.n === 1 ? '' : 's'} next turn.`; break;
      case 'cheaper': t = `${you ? 'Your' : 'Their'} next card this turn costs ${ev.n} less.`; break;
      case 'toHand': t = ev.c ? `${nm(ev.c)} returned to ${you ? 'your' : 'their'} hand.` : null; break;
      case 'scoot': { const a = this.at[ev.side].cr; a[ev.to] = a[ev.from]; a[ev.from] = null; t = `${nm(a[ev.to])} moved to lane ${ev.to + 1}.`; break; }
      case 'discard': t = `${W} discarded ${nm(ev.c)}.`; break;
      case 'fatigue': t = `${W} had no cards left to draw.`; kind = 'hurt'; break;
      case 'over': t = ev.winner === 'draw' ? 'The match is a draw.' : `${this.who(ev.winner)} won!`; kind = 'turn'; break;
    }
    void s;
    if (t) { this.lines.push({ t, kind }); if (this.lines.length > 400) this.lines.shift(); }
    return t;
  }
  open() {
    const list = h('div.loglist', {}, this.lines.map((l) => h('p', { class: l.kind }, l.t)));
    dialog('What happened', list, [['Close', null]], { cls: 'wide' }); list.scrollTop = list.scrollHeight;
  }
}
export const heroPowerText = (id) => `${HERO[id].power}: ${HERO[id].text}`;
