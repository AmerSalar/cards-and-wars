// Turns effect data into the words printed on a card. Because every card's text
// is produced from the same data the engine runs, the two cannot drift apart.
//
// Effect shapes
//   { st: 'quick' }                          an always-on ability
//   { on: 'play', if: {...}, do: [action] }  a triggered ability
//   { on: 'boing', cost: 1, keep: true, do } an activated ability
// Action shape: [verb, amount, target]

const TARGET = {
  self: 'this creature',
  lane: 'your creature in this lane',
  foe: 'the enemy creature in this lane',
  adj: 'your creatures in neighbouring lanes',
  allies: 'all your creatures',
  others: 'all your other creatures',
  foes: 'all enemy creatures',
  all: 'all creatures',
  rfoe: 'a random enemy creature',
  pickFoe: 'an enemy creature',
  pickAlly: 'one of your creatures',
  pickAny: 'any creature',
  picked: 'it',
  played: 'it',
  pickFoeB: 'an enemy building',
  foeB: 'the enemy building in this lane',
  you: 'you',
  opp: 'the enemy player',
  front: 'the enemy creature in this lane, or the enemy player if there is none',
};
const PLURAL = new Set(['adj', 'allies', 'others', 'foes', 'all']);

const PER = {
  allies: 'for each of your creatures',
  foes: 'for each enemy creature',
  hand: 'for each card in your hand',
  spells: 'for each spell in your discard pile',
  buildings: 'for each of your buildings',
};

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const signed = (n) => (n < 0 ? `−${-n}` : `+${n}`);

export function describeCondition(c) {
  if (c.empty) return 'there is no enemy creature in this lane';
  if (c.building) return 'you have a building in this lane';
  if (c.hurt) return 'this creature is damaged';
  if (c.allies) return `you have ${c.allies} or more creatures`;
  if (c.hand) return `you have ${c.hand} or more cards in hand`;
  if (c.handMax) return `you have ${c.handMax} or fewer cards in hand`;
  if (c.hp) return `you have ${c.hp} HP or less`;
  if (c.combo) return 'you have already played another card this turn';
  if (c.foeStuck) return 'the enemy creature in this lane is Stuck';
  throw new Error('Unknown condition ' + JSON.stringify(c));
}

function amount(n, unit) {
  if (typeof n === 'number') return [`${n}${unit}`, ''];
  const max = n.max ? ` (up to ${n.max})` : '';
  return [`${n.n}${unit}`, ` ${PER[n.per]}${max}`];
}

export function describeAction([verb, n, t]) {
  const who = TARGET[t];
  const many = PLURAL.has(t);
  switch (verb) {
    case 'dmg': { const [a, per] = amount(n, ' damage'); return `deal ${a} to ${who}${per}`; }
    case 'heal': {
      if (t === 'you') { const [a, per] = amount(n, ' HP'); return `you heal ${a}${per}`; }
      const [a, per] = amount(n, ' DEF'); return `heal ${a} on ${who}${per}`;
    }
    case 'atk': return `give ${who} ${signed(n)} ATK`;
    case 'atkT': return `give ${who} ${signed(n)} ATK this turn`;
    case 'atkN': return `give ${who} ${signed(n)} ATK until your next turn`;
    case 'def': return `give ${who} ${signed(n)} DEF`;
    case 'draw': { const [a, per] = typeof n === 'number' ? [plural(n, 'card'), ''] : amount(n, ' card'); return `draw ${a}${per}`; }
    case 'toss': return `the enemy discards ${plural(n, 'random card')}`;
    case 'stick': return `${who} ${many ? 'get' : 'gets'} Stuck`;
    case 'cosy': return `${who} ${many ? 'get' : 'gets'} Cosy`;
    case 'spark': return `gain ${plural(n, 'Spark')} this turn`;
    case 'drain': return `the enemy has ${n} fewer ${n === 1 ? 'Spark' : 'Sparks'} next turn`;
    case 'bounce': return `return ${who} to its owner's hand`;
    case 'scoot': return `move ${who} to a random empty lane on its side`;
    case 'call': return `put a random creature that costs ${n} or less from your deck into a matching empty lane`;
    case 'dig': return `return ${n === 1 ? 'a random creature' : n + ' random creatures'} from your discard pile to your hand`;
    case 'smash': return `destroy ${who}`;
    case 'wake': return `${who} can attack this turn`;
    case 'strike': return `${who} attacks right away`;
    case 'swap': return `swap the ATK and DEF of ${who}`;
    case 'cheaper': return `your next card this turn costs ${n} less`;
  }
  throw new Error('Unknown action ' + verb);
}

const WHEN = {
  play: 'When played',
  faint: 'When this faints',
  attack: 'When this attacks',
  hurt: 'When this survives damage',
  start: 'At the start of your turn',
  end: 'At the end of your turn',
  spell: 'When you play a spell',
  laneplay: 'When you play a creature in this lane',
};

function describeStatic(e) {
  switch (e.st) {
    case 'quick': return 'Quick.';
    case 'splat': return 'Splat.';
    case 'sly': return 'Sly.';
    case 'tough': return `Tough ${e.n}.`;
    case 'aura': {
      const who = TARGET[e.t];
      return `${cap(who)} ${PLURAL.has(e.t) ? 'have' : 'has'} ${signed(e.n)} ATK.`;
    }
    case 'self': {
      if (e.per) return `This creature has ${signed(e.n)} ATK ${PER[e.per]}${e.max ? ` (up to ${signed(e.max)})` : ''}.`;
      return `This creature has ${signed(e.n)} ATK while ${describeCondition(e.if)}.`;
    }
  }
  throw new Error('Unknown static ' + e.st);
}

export function joinActions(list) {
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i], b = list[i + 1];
    // "+1 ATK" and "+1 DEF" on the same target read better as one phrase.
    if (b && a[2] === b[2] && ['atk', 'def'].includes(a[0]) && ['atk', 'def'].includes(b[0]) && a[0] !== b[0]) {
      const v = { [a[0]]: a[1], [b[0]]: b[1] };
      parts.push(`give ${TARGET[a[2]]} ${signed(v.atk)} ATK and ${signed(v.def)} DEF`);
      i++;
    } else parts.push(describeAction(a));
  }
  if (parts.length === 1) return parts[0];
  return parts.slice(0, -1).join(', ') + ', then ' + parts[parts.length - 1];
}

export function describeEffect(e) {
  if (e.st) return describeStatic(e);
  const cond = e.if ? `if ${describeCondition(e.if)}, ` : '';
  const body = cond + joinActions(e.do);
  if (e.on === 'cast' || e.on === 'power') return cap(body) + '.';
  if (e.on === 'boing') {
    return `Boing (${e.cost}): ${cap(body)}.${e.keep ? ' This creature can still attack.' : ''}`;
  }
  return `${WHEN[e.on]}, ${body}.`;
}

export const describe = (effects) => effects.map(describeEffect).join(' ');

export const KEYWORDS = {
  Boing: 'Once per turn, pay the Sparks shown in brackets to use this ability. A creature that Boings does not attack that turn unless its card says so. It cannot Boing on the turn it arrives.',
  Stuck: 'Cannot attack in its owner’s next Fight. It still hits back when attacked.',
  Cosy: 'The next damage this creature would take is blocked completely.',
  Quick: 'Can attack on the turn it is played.',
  Splat: 'When it attacks and knocks out a creature, leftover damage hits the enemy player.',
  Sly: 'Enemy spells, Boings and hero powers cannot choose this creature.',
  Tough: 'Takes that much less damage each time it is hurt.',
};
export function keywordsIn(text) {
  return Object.keys(KEYWORDS).filter((k) => new RegExp(`\\b${k}\\b`).test(text));
}
