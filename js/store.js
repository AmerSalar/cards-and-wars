// Saved settings, decks and small notes. Works in memory when storage is blocked.
import { DECKS } from './data/decks.js';
import { HERO } from './data/heroes.js';
import { CARD } from './data/cards.js';
import { LAND_IDS } from './data/lands.js';

const KEY = 'cards-and-wars-save-1';
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const fresh = () => ({ settings: { music: 0.5, sound: 0.8, quality: 'auto', reducedMotion: calm() }, name: 'Player', decks: [], lastDeck: DECKS[0].id, heroFor: {}, level: 'normal', tutorialDone: false });
const num = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

/** Reads a saved deck carefully: files can be edited or come from an older version. */
function tidyDeck(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.cards) || !Array.isArray(d.lanes)) return null;
  return {
    id: String(d.id).slice(0, 40), name: String(d.name || 'My deck').slice(0, 24), custom: true, hero: Object.hasOwn(HERO, d.hero) ? d.hero : 'nutmeg',
    lanes: [0, 1, 2, 3].map((i) => (LAND_IDS.includes(d.lanes[i]) ? d.lanes[i] : 'meadow')), cards: d.cards.filter((c) => typeof c === 'string' && Object.hasOwn(CARD, c)).slice(0, 40),
  };
}
function load() {
  const s = fresh(); let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or blocked: start fresh */ }
  if (!raw || typeof raw !== 'object') return s;
  const q = raw.settings || {};
  s.settings = { music: num(q.music, 0.5), sound: num(q.sound, 0.8), quality: ['auto', 'low', 'medium', 'high'].includes(q.quality) ? q.quality : 'auto', reducedMotion: typeof q.reducedMotion === 'boolean' ? q.reducedMotion : s.settings.reducedMotion };
  if (typeof raw.name === 'string') s.name = raw.name.slice(0, 16) || 'Player';
  if (Array.isArray(raw.decks)) s.decks = raw.decks.map(tidyDeck).filter(Boolean).slice(0, 30);
  if (typeof raw.lastDeck === 'string') s.lastDeck = raw.lastDeck;
  if (raw.heroFor && typeof raw.heroFor === 'object') for (const [k, v] of Object.entries(raw.heroFor)) if (Object.hasOwn(HERO, v)) s.heroFor[k] = v;
  if (['easy', 'normal'].includes(raw.level)) s.level = raw.level;
  s.tutorialDone = !!raw.tutorialDone;
  return s;
}
export const store = load();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch { return false; } }
export const allDecks = () => [...DECKS, ...store.decks];
export const findDeck = (id) => allDecks().find((d) => d.id === id) || DECKS[0];
export const heroOf = (deck) => (deck.custom ? deck.hero : store.heroFor[deck.id] || deck.hero);
