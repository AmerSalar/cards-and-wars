// Five ready-made decks. Each uses two landscapes, and together they use all 100 cards.
const list = (o) => Object.entries(o).flatMap(([id, n]) => Array(n).fill(id));

export const DECKS = [
  {
    id: 'slowroast', name: 'Slow Roast', hero: 'doily', lanes: ['swamp', 'peaks', 'peaks', 'swamp'],
    blurb: 'Hide behind porcelain, glue everyone down, win eventually.',
    cards: list({
      glooptroop: 2, wafflewader: 2, stickler: 1, treacleturtle: 2, puddlepancake: 2, syrupsaurus: 1, waffleweir: 1, stickysituation: 1, syrupflood: 1,
      chipthecup: 2, doilyknight: 2, kettlekid: 2, porcelainpig: 1, samovarmadillo: 1, mountcrockery: 1, chinacabinet: 1, sturdydresser: 1, tempest: 1, bestchina: 1,
      groupnap: 1, wreckingbill: 1, umbrellamoment: 1, snackbreak: 1,
    }),
  },
  {
    id: 'cosycorner', name: 'Cosy Corner', hero: 'nutmeg', lanes: ['meadow', 'peaks', 'meadow', 'peaks'],
    blurb: 'Hugs, blankets and creatures that refuse to leave.',
    cards: list({
      saucerscout: 2, steamyweamy: 2, sugarcuborg: 2, teabagbat: 2, earlgreyhound: 2, cosyyeti: 1, chimneyspout: 1, freshbrew: 1,
      quiltedquokka: 2, mamamitten: 2, stitchwitch: 2, fuzzyfelter: 2, cuddlehuddle: 1, threadbareted: 1, sewingcottage: 1, buttonbank: 1, patchup: 1,
      umbrellamoment: 1, encore: 1, bigbonk: 1, lostandfound: 1,
    }),
  },
  {
    id: 'buttonmoon', name: 'Bedtime Stories', hero: 'plunk', lanes: ['meadow', 'woods', 'woods', 'meadow'],
    blurb: 'Many small friends and a never-empty hand.',
    cards: list({
      bobbinbun: 2, pompompip: 2, needlemouse: 2, zipperson: 2, sockodile: 1, yarnbarian: 1, pincushionfort: 1, comeoutandplay: 1, picnic: 1,
      glimmergrub: 2, mossypossum: 2, lanternsnail: 2, shroomservice: 1, mooncalf: 2, moonscousin: 1, fireflylibrary: 1, toadstoolstage: 1, vanishingact: 1,
      movingday: 1, pocketspark: 1, lostandfound: 1, bigbonk: 1,
    }),
  },
  {
    id: 'midnightcrunch', name: 'Midnight Crunch', hero: 'bramble', lanes: ['desert', 'woods', 'desert', 'woods'],
    blurb: 'Spells by moonlight, biscuits by surprise.',
    cards: list({
      hushmoth: 1, twiggy: 2, foxglovefibber: 2, professorhoot: 2, willowispa: 2, dreamweevil: 1, whisperstump: 1, moonbeammail: 1, borrowedbrains: 1,
      dunebuggy: 2, snapjawginger: 2, sconeranger: 2, sandwichsphinx: 2, toastghost: 1, churrochurl: 1, crumble: 2, sugarhigh: 1,
      pocketspark: 1, bigbonk: 1, encore: 1, grandfinale: 1,
    }),
  },
  {
    id: 'sugarrush', name: 'Sticky Fingers', hero: 'zizzy', lanes: ['desert', 'swamp', 'swamp', 'desert'],
    blurb: 'Run in fast, leave the enemy stuck to the floor.',
    cards: list({
      crumbbum: 2, ruskraider: 2, cactusjack: 1, biscuitbandit: 2, sugarrhino: 1, gateaugolem: 1, oasisoven: 1, cookiecatapult: 1, spicebazaar: 1, snackstampede: 1,
      drizzlenewt: 2, maplemumbler: 2, bogbutler: 2, molassesmoose: 2, glazeeel: 1, countcaramel: 1, syrupstill: 1, pancakeparlour: 1, sugarcrash: 1,
      grandfinale: 1, bigbonk: 1, snackbreak: 1, wreckingbill: 1,
    }),
  },
];
export const DECK = Object.fromEntries(DECKS.map((d) => [d.id, d]));
