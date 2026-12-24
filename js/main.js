// Starts the game and moves between screens.
import { Board } from './render/board.js';
import { store } from './store.js';
import { DECKS } from './data/decks.js';
import { h, toast, closeDialogs, hideZoom, dialog } from './ui/dom.js';
import { menuScreen, setupScreen, hostScreen, joinScreen, howToScreen, rulesDialog, settingsDialog } from './ui/screens.js';
import { galleryScreen, decksScreen, builderScreen } from './ui/collection.js';
import { MatchScreen } from './ui/match.js';
import { Guide, TutorialSession } from './ui/tutorial.js';
import { LocalSession } from './net/session.js';
import { pendingRejoin } from './net/guest.js';
import { startAudio, setVolumes, SOUND_NAMES } from './audio/sound.js';
import { trimFigures } from './render/figure.js';
import { trimFaces } from './render/cardface.js';

const CAST = [['puddlepancake', 'threadbareted', 'lanternsnail', 'cactusjack', 'cosyyeti', 'sockodile', 'professorhoot', 'kettlekid'], ['wafflewader', 'needlemouse', 'mossypossum', 'sconeranger', 'teabagbat', 'crumbbum', 'glooptroop', 'steamyweamy']];

class App {
  constructor() {
    this.ui = document.getElementById('ui'); this.board = new Board(document.getElementById('stage'), store.settings); this.screen = null;
    document.body.classList.toggle('calm', store.settings.reducedMotion); setVolumes(store.settings.music, store.settings.sound);
    for (const e of ['pointerup', 'keydown', 'click']) addEventListener(e, startAudio, { passive: true });
    this.cast = Math.random() < 0.5 ? 0 : 1; this.home();
    const back = pendingRejoin();
    if (back) dialog('Rejoin your match?', h('p', {}, 'You left a match a moment ago. Your friend may still be waiting.'), [['No, thanks', null, 'plain'], ['Rejoin', () => { this.show(joinScreen(this, back.you, back), true); }, 'green']]);
  }
  show(screen, covered) {
    closeDialogs(); hideZoom(); this.screen?.close?.(); this.screen = screen; this.ui.replaceChildren(screen.el); this.board.covered = covered;
    if (this.board.mode === 'match' && !(screen instanceof MatchScreen)) this.stage();
  }
  stage() { this.board.showMenu(CAST[this.cast]); trimFigures(new Set(CAST[this.cast])); trimFaces(new Set()); this.cast = 1 - this.cast; }
  home() { this.show(menuScreen(this), false); if (this.board.mode !== 'menu') this.stage(); }
  setup(mode) { this.show(setupScreen(this, mode), true); }
  host(you) { this.show(hostScreen(this, you), true); }
  join(you) { this.show(joinScreen(this, you), true); }
  decks() { this.show(decksScreen(this), true); }
  builder(deck, back) { this.show(builderScreen(this, deck, back), true); }
  gallery() { this.show(galleryScreen(this), true); }
  howTo() { this.show(howToScreen(this), true); }
  rules() { rulesDialog(); }
  settings() { settingsDialog(this); }
  match(session, opts) { const m = new MatchScreen(this, session, opts); this.show(m, false); session.start(); }
  practice(you, level) {
    const pool = DECKS.filter((d) => d.lanes.join() !== you.deck.lanes.join()), d = pool[Math.floor(Math.random() * pool.length)];
    this.match(new LocalSession(you, { name: level === 'easy' ? 'Crumbly' : 'Biscuit Bot', hero: d.hero, deck: d }, { level }));
  }
  tutorial() { this.match(new TutorialSession(store.name), { guide: new Guide(this) }); }
}

function start() {
  const probe = document.createElement('canvas'), ok = probe.getContext('webgl2');
  if (!ok) { document.getElementById('loading').textContent = 'This game needs WebGL 2. Please update your browser or turn on hardware acceleration.'; return; }
  ok.getExtension('WEBGL_lose_context')?.loseContext();
  window.game = new App(); window.game.sounds = SOUND_NAMES; document.getElementById('loading').remove(); document.body.classList.add('ready');
  addEventListener('unhandledrejection', (e) => { console.error(e.reason); toast('Something went wrong. If the game looks stuck, open Menu and leave the match.'); });
}
start();
