// The card gallery and the deck builder.
import { h, button, icon, landIcon, portrait, cardPicture, zoomOn, showZoom, hideZoom, toast, keywordNotes, confirmBox, cardLabel } from './dom.js';
import { topbar } from './screens.js';
import { store, save, allDecks } from '../store.js';
import { CARDS, CARD } from '../data/cards.js';
import { HEROES, HERO } from '../data/heroes.js';
import { LAND_IDS, landOf } from '../data/lands.js';
import { RULES, deckProblem } from '../engine/game.js';
import { trimFaces } from '../render/cardface.js';
import { Viewer } from '../render/viewer.js';
import { sound } from '../audio/sound.js';

const ORDER = [...LAND_IDS, 'neutral'];
/** Search box, landscape buttons, type and cost menus. Calls changed() on any change. */
function filters(changed, start = {}) {
  const f = { text: '', land: start.land || 'all', type: 'all', cost: 'all' };
  const chips = h('div.chips', { role: 'group', 'aria-label': 'Landscape' }), draw = () => chips.replaceChildren(...['all', ...ORDER].map((l) => h('button.chip', { type: 'button', class: f.land === l ? 'on' : '', title: l === 'all' ? 'All landscapes' : landOf(l).name, 'aria-label': l === 'all' ? 'All landscapes' : landOf(l).name, 'aria-pressed': f.land === l ? 'true' : 'false', onclick: () => { sound('click'); f.land = l; draw(); changed(); } }, l === 'all' ? 'All' : landIcon(l, 28))));
  const pick = (key, label, list) => h('select', { 'aria-label': label, onchange: (e) => { f[key] = e.target.value; changed(); } }, list.map(([v, t]) => h('option', { value: v }, t))); draw();
  const el = h('div.filters', {}, h('input.text', { type: 'search', placeholder: 'Search names and text', 'aria-label': 'Search cards', oninput: (e) => { f.text = e.target.value.trim().toLowerCase(); changed(); } }), chips, pick('type', 'Card type', [['all', 'All types'], ['creature', 'Creatures'], ['building', 'Buildings'], ['spell', 'Spells']]), pick('cost', 'Cost', [['all', 'Any cost'], ['1', '1 Spark'], ['2', '2 Sparks'], ['3', '3 Sparks'], ['4', '4 Sparks'], ['5', '5 or more']]));
  const test = (c, lanes) => (f.land === 'all' ? !lanes || c.landscape === 'neutral' || lanes.includes(c.landscape) : c.landscape === f.land) && (f.type === 'all' || c.type === f.type) && (f.cost === 'all' || (f.cost === '5' ? c.cost >= 5 : c.cost === +f.cost)) && (!f.text || `${c.name} ${c.text} ${landOf(c.landscape).name} ${c.type}`.toLowerCase().includes(f.text));
  return { el, test };
}
const sorted = CARDS.slice().sort((a, b) => ORDER.indexOf(a.landscape) - ORDER.indexOf(b.landscape) || a.cost - b.cost || a.name.localeCompare(b.name));

let viewer = null;
export function galleryScreen(app) {
  const grid = h('div.grid'), count = h('span.small'); let shown = [], open = null;
  const f = filters(() => draw());
  const tiles = new Map(); const tile = (c) => { if (!tiles.has(c.id)) tiles.set(c.id, h('button.tile', { type: 'button', 'aria-label': cardLabel(c.id), onclick: () => { sound('select'); inspect(c.id); } }, cardPicture(c.id, '100%'))); return tiles.get(c.id); };
  const draw = () => { shown = sorted.filter((c) => f.test(c)); count.textContent = `${shown.length} of ${CARDS.length} cards`; grid.replaceChildren(...shown.map(tile), ...(shown.length ? [] : [h('p.empty', {}, 'No card matches. Try fewer filters.')])); };
  const inspect = (id) => {
    viewer ||= new Viewer(store.settings); viewer.settings = store.settings; viewer.keep = () => app.board.stage.map((s) => s.card.id); const c = CARD[id], step = (n) => { const list = shown.length ? shown : sorted, i = list.findIndex((x) => x.id === id); inspect(list[(i + n + list.length) % list.length].id); };
    const shut = () => { viewer.stop(); open?.remove(); open = null; removeEventListener('keydown', key, true); }; const key = (e) => { if (e.key === 'Escape') { shut(); e.stopPropagation(); } if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    if (open) open.shut(); addEventListener('keydown', key, true);
    open = h('div.veil.inspectveil', { onclick: (e) => { if (e.target === open) shut(); } }, h('div.panel.inspector', { role: 'dialog', 'aria-label': c.name }, h('div.stagebox', { style: { background: `radial-gradient(circle at 50% 40%, #fff8e6, ${landOf(c.landscape).light})` } }, viewer.canvas, h('span.hint', {}, 'Drag to turn, tap to hop')), cardPicture(id, 'var(--big)', true),
      h('div.about', {}, h('h2', {}, c.name), h('p.small', {}, landIcon(c.landscape, 22), ` ${landOf(c.landscape).name} ${c.type}, ${c.cost} Spark${c.cost === 1 ? '' : 's'}`), h('p', {}, c.text || 'No ability. Just vibes.'), h('p.flavour', {}, c.flavour), keywordNotes(id), h('div.row', {}, button('Previous', () => step(-1), 'small wood'), button('Next', () => step(1), 'small wood'), button('Close', shut, 'small green')))));
    open.shut = shut; el.append(open); viewer.show(id); viewer.start();
  };
  const el = h('div.screen.paper.gallery', {}, topbar('Cards', () => app.home(), count), f.el, h('div.scroll', {}, grid)); draw();
  return { el, close: () => { open?.shut(); trimFaces(new Set()); } };
}

// ------------------------------------------------------------------ decks
export function decksScreen(app) {
  const list = h('div.grid.decks'), draw = () => list.replaceChildren(...allDecks().map((d) => {
    const bad = deckProblem(d);
    return h('div.panel.deckcard', {}, h('div.row', {}, portrait(d.hero, 60), h('div.grow', {}, h('h2', {}, d.name), h('p.small', {}, d.custom ? `${HERO[d.hero].name}. ${d.cards.length} cards.` : d.blurb))), h('div.lanesrow', {}, d.lanes.map((l) => h('span.lanechip', { style: { background: landOf(l).light, borderColor: landOf(l).dark } }, landIcon(l, 22), landOf(l).short))), bad && h('p.bad', {}, bad),
      h('div.row', {}, d.custom ? [button('Edit', () => app.builder(d), 'small green'), button('Delete', () => confirmBox('Delete this deck?', `“${d.name}” will be gone for good.`, 'Delete', () => { store.decks = store.decks.filter((x) => x !== d); save(); draw(); }), 'small plain')] : button('Copy and change', () => app.builder({ ...d, custom: false, name: 'My ' + d.name }), 'small green')));
  }), button('Build a new deck', () => app.builder(null), 'plain newdeck'));
  draw(); return { el: h('div.screen.paper', {}, topbar('Decks', () => app.home()), h('div.scroll', {}, list)) };
}

export function builderScreen(app, source, back) {
  const deck = source ? { name: source.name.slice(0, 24), hero: source.hero, lanes: source.lanes.slice(), cards: source.cards.slice() } : { name: 'My deck', hero: 'nutmeg', lanes: ['meadow', 'meadow', 'desert', 'desert'], cards: [] };
  const id = source?.custom ? source.id : 'my' + Date.now().toString(36); let dirty = false;
  const leave = () => { if (back) app.setup(back); else app.decks(); }, exit = () => { if (dirty) confirmBox('Leave without saving?', 'Your changes to this deck will be lost.', 'Leave', leave); else leave(); };
  const grid = h('div.grid.small'), side = h('div.side-list'), status = h('p.status', { role: 'status' }), saveBtn = button('Save', () => {
    const d = { id, custom: true, ...deck, name: deck.name.trim() || 'My deck' }, i = store.decks.findIndex((x) => x.id === id); if (i >= 0) store.decks[i] = d; else store.decks.push(d); store.lastDeck = id; dirty = false; const ok = save(), bad = deckProblem(d);
    toast(!ok ? 'This browser blocks saving, so the deck lasts until you close the page.' : bad ? 'Saved, but it is not ready to play yet.' : 'Deck saved!'); leave();
  }, 'green');
  const n = (c) => deck.cards.filter((x) => x === c).length, fits = (c) => CARD[c].landscape === 'neutral' || deck.lanes.includes(CARD[c].landscape);
  const add = (c) => { if (!fits(c)) { sound('no'); toast(`${CARD[c].name} needs a ${landOf(CARD[c].landscape).name} lane.`); } else if (n(c) >= RULES.copies) { sound('no'); toast(`Only ${RULES.copies} copies of each card.`); } else if (deck.cards.length >= RULES.deck) { sound('no'); toast(`The deck already has ${RULES.deck} cards.`); } else { sound('pop'); deck.cards.push(c); dirty = true; drawSide(); marks(); } };
  const drop = (c) => { sound('discard'); deck.cards.splice(deck.cards.lastIndexOf(c), 1); dirty = true; drawSide(); marks(); };
  const f = filters(() => draw()), tiles = new Map();
  const tile = (c) => { if (!tiles.has(c.id)) { const el = h('button.tile', { type: 'button', 'aria-label': 'Add ' + cardLabel(c.id), onclick: () => add(c.id) }, cardPicture(c.id, '100%'), h('span.have')); zoomOn(el, (e) => showZoom(c.id, { x: e.getBoundingClientRect().left + 60 }), hideZoom); tiles.set(c.id, el); } return tiles.get(c.id); };
  const marks = () => { for (const [c, el] of tiles) { const k = n(c); el.lastChild.textContent = k ? `${k}/${RULES.copies}` : ''; el.classList.toggle('full', k >= RULES.copies || !fits(c)); } };
  const draw = () => { const list = sorted.filter((c) => f.test(c, deck.lanes)); grid.replaceChildren(...list.map(tile), ...(list.length ? [] : [h('p.empty', {}, 'No card matches. Try fewer filters.')])); marks(); };
  const drawSide = () => {
    const uniq = [...new Set(deck.cards)].sort((a, b) => CARD[a].cost - CARD[b].cost || CARD[a].name.localeCompare(CARD[b].name)), curve = [1, 2, 3, 4, 5, 6].map((k) => deck.cards.filter((c) => (k === 6 ? CARD[c].cost >= 6 : CARD[c].cost === k || (k === 1 && CARD[c].cost === 0))).length), top = Math.max(4, ...curve);
    const bad = deckProblem(deck); status.className = 'status ' + (bad ? 'bad' : 'good'); status.textContent = bad || 'Ready to play!';
    side.replaceChildren(h('div.lanepick', {}, deck.lanes.map((l, i) => h('label', { style: { background: landOf(l).light, borderColor: landOf(l).dark } }, landIcon(l, 24), h('select', { 'aria-label': `Lane ${i + 1} landscape`, onchange: (e) => { deck.lanes[i] = e.target.value; dirty = true; draw(); drawSide(); } }, LAND_IDS.map((x) => h('option', { value: x, selected: x === l }, landOf(x).short)))))),
      h('div.heroes', {}, HEROES.map((x) => h('button.hero', { type: 'button', class: x.id === deck.hero ? 'on' : '', 'aria-label': `${x.name}. ${x.text}`, title: `${x.name}: ${x.text}`, 'aria-pressed': x.id === deck.hero ? 'true' : 'false', onclick: () => { sound('select'); deck.hero = x.id; dirty = true; drawSide(); } }, portrait(x.id, 40)))), h('p.small', {}, `${HERO[deck.hero].name}: ${HERO[deck.hero].text}`),
      h('div.curve', { 'aria-label': 'Cards by cost' }, curve.map((v, i) => h('span', {}, h('i', { style: { height: (v / top) * 34 + 2 + 'px' } }), h('small', {}, i === 5 ? '6+' : i + 1)))),
      h('div.cards', {}, uniq.map((c) => { const el = h('button.line', { type: 'button', class: fits(c) ? '' : 'wrong', title: 'Remove one', 'aria-label': `Remove one ${CARD[c].name}`, onclick: () => drop(c) }, h('b.cost', {}, CARD[c].cost), h('span.grow', {}, CARD[c].name), h('span', {}, '×' + n(c)), landIcon(CARD[c].landscape, 20)); return el; }), !uniq.length && h('p.small', {}, 'Tap a card on the left to add it.')));
    total.textContent = `${deck.cards.length}/${RULES.deck}`;
  };
  const total = h('b.total'), name = h('input.text', { value: deck.name, maxLength: 24, 'aria-label': 'Deck name', oninput: () => { deck.name = name.value; dirty = true; } });
  const el = h('div.screen.paper.builder', {}, topbar('Deck builder', exit, name, total, saveBtn), h('div.cols', {}, h('div.col.pool', {}, f.el, h('div.scroll', {}, grid)), h('div.panel.col.mine', {}, status, side))); draw(); drawSide();
  return { el, close: () => { hideZoom(); trimFaces(new Set()); } };
}
void icon;
