// Menu, setup, host, join, rules and settings.
import { h, button, icon, landIcon, portrait, cardPicture, zoomOn, showZoom, hideZoom, toast, dialog } from './dom.js';
import { store, save, allDecks, findDeck, heroOf } from '../store.js';
import { HEROES, HERO } from '../data/heroes.js';
import { LANDS, LAND_IDS, landOf } from '../data/lands.js';
import { CARD } from '../data/cards.js';
import { RULES, deckProblem } from '../engine/game.js';
import { KEYWORDS } from '../engine/text.js';
import { GAME_VERSION, CODE_LENGTH } from '../config.js';
import { readCode } from '../net/peer.js';
import { HostSession } from '../net/host.js';
import { GuestSession } from '../net/guest.js';
import { setVolumes, sound, startAudio } from '../audio/sound.js';

export const topbar = (title, back, ...extra) => h('header.top', {}, button('Back', back, 'wood small'), h('h1', {}, title), h('div.row', {}, extra));

export function menuScreen(app) {
  const big = (t, sub, fn, cls) => h('button.btn.big', { type: 'button', class: cls, onclick: () => { sound('click'); fn(); } }, h('b', {}, t), h('span', {}, sub));
  return { el: h('div.screen.menu', {}, h('div.title', {}, h('h1.logo', { 'aria-label': 'Cards and Wars' }, h('span', { 'aria-hidden': 'true' }, 'Cards'), h('small', { 'aria-hidden': 'true' }, 'and'), h('span', { 'aria-hidden': 'true' }, 'Wars')), h('p.tag', {}, 'A very small war on a very nice tablecloth')),
    h('nav.menu-buttons', {}, big('Host', 'Open a room for a friend', () => app.setup('host'), 'green'), big('Join', 'Enter a friend’s code', () => app.setup('join'), 'blue'), big('Practice', 'Play against the bot', () => app.setup('practice'), 'gold'),
      h('div.pair', {}, button('Decks', () => app.decks(), 'wood'), button('Cards', () => app.gallery(), 'wood'), button('How to Play', () => app.howTo(), 'wood'), button('Settings', () => app.settings(), 'wood'))), h('p.version', {}, 'Version ' + GAME_VERSION)) };
}

// ------------------------------------------------------------------ deck and hero choice
export function setupScreen(app, mode) {
  const title = { host: 'Host a match', join: 'Join a match', practice: 'Practice match' }[mode], list = h('div.decklist'), side = h('div.panel.detail');
  let deck = findDeck(store.lastDeck);
  const name = h('input.text', { value: store.name, maxLength: 16, 'aria-label': 'Your name', autocomplete: 'off', spellcheck: false, oninput: () => { store.name = name.value.trim() || 'Player'; save(); } });
  const go = button({ host: 'Open a room', join: 'Next', practice: 'Start' }[mode], () => {
    const bad = deckProblem(deck); if (bad) { toast(bad); sound('no'); return; } const you = { name: store.name, hero: heroOf(deck), deck: { lanes: deck.lanes, cards: deck.cards } };
    if (mode === 'host') app.host(you); else if (mode === 'join') app.join(you); else app.practice(you, store.level);
  }, 'green wide');
  const draw = () => {
    list.replaceChildren(...allDecks().map((d) => { const bad = deckProblem(d); return h('button.deck', { type: 'button', class: d.id === deck.id ? 'on' : '', 'aria-pressed': d.id === deck.id ? 'true' : 'false', onclick: () => { sound('select'); deck = d; store.lastDeck = d.id; save(); draw(); } }, portrait(heroOf(d), 52), h('span.grow', {}, h('b', {}, d.name), h('small', {}, bad ? 'Not finished yet' : d.custom ? 'Your own deck' : d.blurb)), h('span.lands', {}, [...new Set(d.lanes)].map((l) => landIcon(l, 24)))); }),
      button('Build a new deck', () => app.builder(null, mode), 'plain'));
    const hero = heroOf(deck), bad = deckProblem(deck), uniq = [...new Set(deck.cards)].sort((a, b) => CARD[a].cost - CARD[b].cost);
    side.replaceChildren(h('label.field', {}, h('span', {}, 'Your name'), name), h('h2', {}, 'Hero'),
      h('div.heroes', {}, HEROES.map((x) => h('button.hero', { type: 'button', class: x.id === hero ? 'on' : '', title: x.name, 'aria-label': `${x.name}. ${x.power}: ${x.text}`, 'aria-pressed': x.id === hero ? 'true' : 'false', onclick: () => { sound('select'); if (deck.custom) deck.hero = x.id; else store.heroFor[deck.id] = x.id; save(); draw(); } }, portrait(x.id, 56)))),
      h('p.heroline', {}, h('b', {}, HERO[hero].name), `, ${HERO[hero].title.toLowerCase()}. `, h('br'), h('b', {}, HERO[hero].power + ' (once per match): '), HERO[hero].text), h('h2', {}, deck.name),
      h('div.lanesrow', {}, deck.lanes.map((l, i) => h('span.lanechip', { style: { background: landOf(l).light, borderColor: landOf(l).dark } }, landIcon(l, 22), landOf(l).short))), bad ? h('p.bad', {}, bad) : '',
      h('div.minis', {}, uniq.map((id) => { const el = h('div.mini', {}, cardPicture(id, '100%'), h('span', {}, '×' + deck.cards.filter((c) => c === id).length)); zoomOn(el, (e) => showZoom(id, { x: e.getBoundingClientRect().left + 40 }), hideZoom); return el; })));
    foot.replaceChildren(...[mode === 'practice' && h('div.seg', { role: 'group', 'aria-label': 'Bot level' }, ['easy', 'normal'].map((l) => button(l === 'easy' ? 'Easy bot' : 'Normal bot', () => { store.level = l; save(); draw(); }, 'small ' + (store.level === l ? 'on' : 'plain'), { 'aria-pressed': store.level === l ? 'true' : 'false' }))), go].filter(Boolean)); go.disabled = !!bad;
  };
  const foot = h('div.foot'); draw();
  return { el: h('div.screen.paper.setup', {}, topbar(title, () => app.home()), h('div.cols', {}, list, h('div.col', {}, side, foot))) };
}

// ------------------------------------------------------------------ host and join
export function hostScreen(app, you) {
  const box = h('div.panel.dialog.room', { role: 'status' }); let session, handed = false;
  const wait = () => { box.replaceChildren(h('h2', {}, 'Opening a room…'), h('div.dots', {}, h('i'), h('i'), h('i'))); };
  const start = () => {
    wait(); session = new HostSession(you);
    session.onCode = (code) => {
      const copy = button('Copy the code', async () => { let ok = true; try { await navigator.clipboard.writeText(code); } catch { ok = false; const r = document.createRange(); r.selectNodeContents(big); getSelection().removeAllRanges(); getSelection().addRange(r); try { ok = document.execCommand('copy'); } catch { /* the code stays selected */ } } copy.textContent = ok ? 'Copied!' : 'Select the code to copy it'; setTimeout(() => { copy.textContent = 'Copy the code'; }, 1800); }, 'green');
      const big = h('div.code', { 'aria-label': 'Room code ' + [...code].join(' ') }, code);
      box.replaceChildren(h('h2', {}, 'Your room is open'), h('p', {}, 'Send this code to your friend:'), big, copy, h('div.dots', {}, h('i'), h('i'), h('i')), h('p', {}, 'Waiting for your friend. Keep this page open: the match runs here.'));
    };
    session.onFailed = (t) => { session.leave(); box.replaceChildren(h('h2', {}, 'That didn’t work'), h('p', {}, t), button('Try again', start, 'green')); };
    session.onGuest = (n) => { handed = true; sound('pop'); app.match(session); toast(`${n} has joined!`); }; session.open();
  };
  start();
  return { el: h('div.screen.paper.online', {}, topbar('Host a match', () => app.setup('host')), h('div.middle', {}, box)), close: () => { if (!handed) session.leave(); } };
}
export function joinScreen(app, you, rejoin = null) {
  let session = null, handed = false; const msg = h('p.bad', { role: 'alert' }), busy = h('div.dots', { hidden: true }, h('i'), h('i'), h('i'));
  const input = h('input.text.codebox', { maxLength: CODE_LENGTH + 4, placeholder: 'ABC234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, 'aria-label': 'Room code', value: rejoin?.code || '', oninput: () => { msg.textContent = ''; input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH); }, onkeydown: (e) => { if (e.key === 'Enter') go.click(); } });
  const lock = (on) => { go.disabled = input.disabled = on; busy.hidden = !on; go.textContent = on ? 'Connecting…' : 'Join'; };
  const go = button('Join', () => {
    const code = readCode(input.value); if (!code) { msg.textContent = `A room code has ${CODE_LENGTH} letters and numbers. It never uses 0, O, 1 or I.`; sound('no'); input.focus(); return; }
    msg.textContent = ''; lock(true); session = new GuestSession(you, code, rejoin?.token);
    session.onFailed = (t) => { lock(false); msg.textContent = t; sound('no'); }; session.onJoined = () => { handed = true; app.match(session); }; session.open();
  }, 'green wide');
  if (rejoin) setTimeout(() => go.click(), 50); else setTimeout(() => input.focus({ preventScroll: true }), 60);
  return { el: h('div.screen.paper.online', {}, topbar('Join a match', () => app.setup('join')), h('div.middle', {}, h('div.panel.dialog.room', {}, h('h2', {}, 'Type the room code'), h('p', {}, 'Your friend sees it after pressing Host.'), input, msg, busy, go))), close: () => { if (!handed) session?.leave(); } };
}

// ------------------------------------------------------------------ rules
export function rulesBody() {
  const S = (t, ...k) => h('section', {}, h('h3', {}, t), k), P = (...t) => h('p', {}, t), L = (...items) => h('ul', {}, items.map((i) => h('li', {}, i)));
  return h('div.rules', {},
    S('The goal', P(`Each player starts with ${RULES.hp} HP. Bring your opponent down to 0 to win. If both players reach 0 at the same moment, the match is a draw.`)),
    S('Before you start', L('A coin flip decides who goes first.', `You draw ${RULES.opening} cards and may redraw the whole hand once.`, `The player who goes second gets ${RULES.biscuit} bonus Sparks on each of their first ${RULES.biscuitTurns} turns, because going first is an advantage.`)),
    S('Your turn', L(['You draw 1 card, and your Sparks refill. You have ', `${RULES.startSparks} on your first turn, then 1 more each turn, up to ${RULES.maxSparks}.`], 'Play cards, use Boings and use your hero power, in any order.', 'Press End Turn. Your creatures then Fight by themselves, from the left lane to the right.', `If you hold more than ${RULES.handLimit} cards at the end, you choose which to discard.`)),
    S('Lanes and landscapes', P('There are 4 lanes. Creatures and buildings need a lane with their own landscape. Each side of a lane holds one creature and one building. Neutral cards fit any deck.'), h('div.landlist', {}, LAND_IDS.map((l) => h('p', {}, landIcon(l, 28), ' ', h('b', {}, LANDS[l].name + ': '), LANDS[l].blurb.toLowerCase() + '.')))),
    S('Cards', L([h('b', {}, 'Creatures '), 'stay in their lane and fight. They nap on the turn they arrive.'], [h('b', {}, 'Buildings '), 'sit behind a creature and help their lane. They cannot be attacked, only destroyed by cards.'], [h('b', {}, 'Spells '), 'work once and are discarded. You need a lane of the same landscape in your deck.'], 'You may play a creature or building onto a full spot. The old one makes room and goes to the discard pile.')),
    S('The Fight', L('Each rested creature attacks the enemy in front of it. Both deal damage to each other at the same time.', 'If nobody stands in front, it hits the enemy player.', 'A creature with 0 DEF faints. Damage stays until it is healed.', 'The first player’s creatures skip the very first Fight, even Quick ones.')),
    S('Words on cards', h('dl', {}, Object.entries(KEYWORDS).map(([k, t]) => [h('dt', {}, k), h('dd', {}, t)]))),
    S('Heroes', P('Your hero has one power. It is free and works once per match.'), h('div.herolist', {}, HEROES.map((x) => h('div', {}, portrait(x.id, 48), h('p', {}, h('b', {}, `${x.name}: ${x.power}. `), x.text))))),
    S('Building a deck', L(`A deck has exactly ${RULES.deck} cards, with at most ${RULES.copies} copies of each.`, 'You choose the landscape of each of your 4 lanes and one hero. Every card must match one of your lanes or be Neutral.')),
    S('Small print', P('These are the answers we chose for rare situations.'), L('A creature with 0 ATK does not attack. It still takes part when it is attacked.', 'Putting a card into play from your deck does not count as playing it, so “When played” does not happen.', 'Being replaced or returned to a hand is not fainting, so “When this faints” does not happen.', 'Stuck wears off at the end of its owner’s turn, even if the creature had no chance to attack.', 'A creature cannot Boing on the turn it arrives, even if it is Quick or was woken up.', 'Cosy blocks one whole hit, however big. It is used up before Tough is checked.', 'Healing never goes above a creature’s full DEF or a player’s starting HP.', 'When your deck is empty, each draw hurts you instead: 1 damage, then 2, then 3, and so on.', 'If a random effect has nothing to choose, nothing happens and the rest of the card still works.')));
}
export function rulesDialog() { dialog('Rules', rulesBody(), [['Close', null]], { cls: 'wide rulesbox' }); }
export function howToScreen(app) {
  return { el: h('div.screen.paper.howto', {}, topbar('How to Play', () => app.home()), h('div.scroll', {}, h('div.panel.lesson', {}, portrait('nutmeg', 84), h('div.grow', {}, h('h2', {}, 'Learn by playing'), h('p', {}, 'Nana Nutmeg shows you lanes, Sparks, Boings and fighting in a short match.')), button(store.tutorialDone ? 'Play the lesson again' : 'Start the lesson', () => app.tutorial(), 'green')), h('div.panel', {}, rulesBody()))) };
}

// ------------------------------------------------------------------ settings
export function settingsDialog(app) {
  const s = store.settings, apply = () => { save(); setVolumes(s.music, s.sound); app.board.settings = s; };
  const slider = (label, key) => { const out = h('output', {}, Math.round(s[key] * 100) + '%'); return h('label.field', {}, h('span', {}, label), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[key], 'aria-label': label, oninput: (e) => { s[key] = +e.target.value; out.textContent = Math.round(s[key] * 100) + '%'; startAudio(); apply(); }, onchange: () => { if (key === 'sound') sound('pop'); } }), out); };
  const quality = h('select', { 'aria-label': 'Graphics quality', onchange: () => { s.quality = quality.value; app.board.lighter = 0; apply(); app.board.applySettings(); } }, [['auto', 'Automatic'], ['low', 'Low: fastest'], ['medium', 'Medium'], ['high', 'High: prettiest']].map(([v, t]) => h('option', { value: v, selected: v === s.quality }, t))); quality.value = s.quality;
  const calm = h('input', { type: 'checkbox', checked: s.reducedMotion, onchange: () => { s.reducedMotion = calm.checked; document.body.classList.toggle('calm', s.reducedMotion); apply(); app.board.applySettings(); } });
  dialog('Settings', h('div.settings', {}, slider('Music volume', 'music'), slider('Effects volume', 'sound'), h('label.field', {}, h('span', {}, 'Graphics quality'), quality), h('label.field.check', {}, h('span', {}, 'Reduced motion', h('small', {}, 'Smaller, calmer movement and no screen shake')), calm)), [['Done', null, 'green']]);
}
void icon;
