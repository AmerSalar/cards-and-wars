// Five original heroes. Each power can be used once per game and costs nothing.
import { joinActions } from '../engine/text.js';

const H = (id, name, title, power, effects, art, blurb) => {
  const t = effects.map((e) => joinActions(e.do)).join(' ');
  return { id, name, title, power, effects, art, blurb, text: t[0].toUpperCase() + t.slice(1) + '.' };
};

export const HEROES = [
  H('nutmeg', 'Nana Nutmeg', 'Retired sea captain', 'Second Helpings',
    [{ on: 'power', do: [['heal', 6, 'you']] }],
    { body: 'pear', c: ['#d98f6c', '#5b7fa8', '#f4e3c3'], eyes: 'glasses', mouth: 'smile', limbs: 'arms', hat: 'captain', acc: 'shawl', pat: 'none' },
    'Sailed the Gravy Straits twice. Lost her ladle once.'),
  H('plunk', 'Professor Plunk', 'Inventor of the soup alarm', 'Bright Idea',
    [{ on: 'power', do: [['draw', 2]] }],
    { body: 'egg', c: ['#8fc7b5', '#f0c04f', '#7a5a9c'], eyes: 'goggles', mouth: 'tooth', limbs: 'arms', hat: 'bulb', acc: 'labcoat', pat: 'none' },
    'Has 4,000 ideas a day. One of them works.'),
  H('doily', 'Duchess Doily', 'Ruler of one small table', 'Royal Tuck-In',
    [{ on: 'power', do: [['cosy', 0, 'allies']] }],
    { body: 'bell', c: ['#e39ab8', '#fdf3ea', '#c65f86'], eyes: 'lashes', mouth: 'smirk', limbs: 'arms', hat: 'tiara', acc: 'ruff', pat: 'dots' },
    'Declares war politely, with a small card.'),
  H('bramble', 'Bosco Bramble', 'Loudest gardener alive', 'Big Shovel',
    [{ on: 'power', do: [['dmg', 3, 'pickFoe']] }],
    { body: 'boulder', c: ['#7fae6a', '#a86b3f', '#f1c659'], eyes: 'brows', mouth: 'grin', limbs: 'arms', hat: 'strawhat', acc: 'shovel', pat: 'leafy' },
    'Whispers to plants. The plants asked him to stop.'),
  H('zizzy', 'Zizzy Crackle', 'Part-time comet', 'Pep Rally',
    [{ on: 'power', do: [['atkT', 1, 'allies']] }],
    { body: 'gumdrop', c: ['#f29a4e', '#ffe08a', '#d6554b'], eyes: 'sparkle', mouth: 'open', limbs: 'arms', hat: 'flame', acc: 'cape', pat: 'zigzag' },
    'Runs everywhere, including to bed.'),
];
export const HERO = Object.fromEntries(HEROES.map((h) => [h.id, h]));
