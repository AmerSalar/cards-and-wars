// One scenario for each of the 100 cards. Each entry repeats the printed text and
// then checks, by hand-written expectation, that the engine does what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene, F, A } from './helpers.js';
import { CARDS, CARD } from '../js/data/cards.js';

const eq = assert.equal;
const W = 'wafflewader'; // a plain 2/4
const hurt = (id, hp) => [id, { hp }];

const T = {
  // ---------------------------------------------------------------- Syrup Swamp
  drizzlenewt: ['When played, give the enemy creature in this lane −1 ATK until your next turn.', () => {
    const x = scene({ play: 'drizzlenewt' }, { cr: [W, W] }).play('drizzlenewt', 0);
    eq(x.atk(1, 0), 1); eq(x.atk(1, 1), 2);
    x.end(); eq(x.atk(1, 0), 1, 'still weak on the enemy turn');
    x.end(); eq(x.atk(1, 0), 2, 'back to normal on my next turn');
  }],
  glooptroop: ['Boing (1): An enemy creature gets Stuck.', () => {
    const x = scene({ cr: ['glooptroop'] }, { cr: [null, W] }).boing(0, F(1));
    eq(x.me.sparks, 9); eq(x.foe.cr[1].stuck, true);
    x.end(); eq(x.foe.hp, 20, 'Boinged, so it did not attack');
    x.end(); eq(x.me.hp, 20, 'the Stuck creature did not attack'); eq(x.foe.cr[1].stuck, false);
  }],
  wafflewader: ['', () => { const x = scene({ cr: [W] }).end(); eq(x.foe.hp, 18); }],
  stickler: ['When this attacks, the enemy creature in this lane gets Stuck.', () => {
    const x = scene({ cr: ['stickler'] }, { cr: ['chipthecup'] }).end();
    eq(x.hp(1, 0), 3); eq(x.foe.cr[0].stuck, true); x.end(); eq(x.hp(0, 0), 3, 'only the hit-back landed');
  }],
  maplemumbler: ['Boing (0): Give an enemy creature −2 ATK until your next turn.', () => {
    const x = scene({ cr: ['maplemumbler'] }, { cr: [null, 'mooncalf'] }).boing(0, F(1));
    eq(x.me.sparks, 10); eq(x.atk(1, 1), 2); x.end().end(); eq(x.atk(1, 1), 4); eq(x.me.hp, 18);
  }],
  treacleturtle: ['The enemy creature in this lane has −1 ATK. Boing (2): The enemy creature in this lane gets Stuck.', () => {
    const x = scene({ cr: ['treacleturtle'] }, { cr: [W, W] });
    eq(x.atk(1, 0), 1); eq(x.atk(1, 1), 2); x.boing(0); eq(x.foe.cr[0].stuck, true); eq(x.foe.cr[1].stuck, false); eq(x.me.sparks, 8);
  }],
  bogbutler: ['Boing (1): Give an enemy creature −1 ATK.', () => {
    const x = scene({ cr: ['bogbutler'] }, { cr: [null, W] }).boing(0, F(1)); eq(x.atk(1, 1), 1); x.end().end(); eq(x.atk(1, 1), 1, 'permanent');
  }],
  puddlepancake: ['When played, the enemy creature in this lane gets Stuck.', () => {
    const x = scene({ play: 'puddlepancake' }, { cr: [W, W] }).play('puddlepancake', 1); eq(x.foe.cr[1].stuck, true); eq(x.foe.cr[0].stuck, false);
  }],
  molassesmoose: ['This creature has +2 ATK while the enemy creature in this lane is Stuck. Boing (2): The enemy creature in this lane gets Stuck. This creature can still attack.', () => {
    const x = scene({ cr: ['molassesmoose'] }, { cr: [hurt('mountcrockery', 11)] });
    eq(x.atk(0, 0), 5); x.boing(0); eq(x.atk(0, 0), 7); eq(x.me.sparks, 8); x.end(); eq(x.hp(1, 0), 4, 'still attacked for 7');
  }],
  glazeeel: ['Boing (2): Deal 3 damage to an enemy creature.', () => {
    const x = scene({ cr: ['glazeeel'] }, { cr: [null, null, W] }).boing(0, F(2)); eq(x.hp(1, 2), 1); eq(x.me.sparks, 8);
  }],
  countcaramel: ['Boing (2): Give all enemy creatures −2 ATK until your next turn.', () => {
    const x = scene({ cr: ['countcaramel'] }, { cr: ['mooncalf', W, 'chipthecup'] }).boing(0);
    eq(x.atk(1, 0), 2); eq(x.atk(1, 1), 0); eq(x.atk(1, 2), 0, 'never below zero'); x.end().end(); eq(x.atk(1, 0), 4);
  }],
  syrupsaurus: ['When played, all enemy creatures get Stuck. Boing (3): Deal 3 damage to all enemy creatures.', () => {
    const x = scene({ play: 'syrupsaurus' }, { cr: [W, null, W] }).play('syrupsaurus', 3);
    eq(x.foe.cr[0].stuck && x.foe.cr[2].stuck, true);
    const y = scene({ cr: ['syrupsaurus'] }, { cr: [W, null, 'glazeeel'] }).boing(0); eq(y.hp(1, 0), 1); eq(y.hp(1, 2), null); eq(y.me.sparks, 7);
  }],
  syrupstill: ['The enemy creature in this lane has −1 ATK.', () => {
    const x = scene({ play: 'syrupstill' }, { cr: [W, W] }).play('syrupstill', 0); eq(x.atk(1, 0), 1); eq(x.atk(1, 1), 2);
  }],
  waffleweir: ['When you play a creature in this lane, the enemy creature in this lane gets Stuck.', () => {
    const x = scene({ hand: [W, W], bl: ['waffleweir'] }, { cr: [W, W] }).play(W, 1); eq(x.foe.cr[1].stuck, false); x.play(W, 0); eq(x.foe.cr[0].stuck, true);
  }],
  pancakeparlour: ['At the end of your turn, deal 1 damage to the enemy creature in this lane.', () => {
    const x = scene({ bl: ['pancakeparlour', 'pancakeparlour'] }, { cr: [W] }).end(); eq(x.hp(1, 0), 3); eq(x.foe.hp, 20);
  }],
  stickysituation: ['An enemy creature gets Stuck, then draw 1 card.', () => {
    const x = scene({ play: 'stickysituation' }, { cr: [W] }).play('stickysituation', F(0)); eq(x.foe.cr[0].stuck, true); eq(x.me.hand.length, 1); eq(x.me.discard.at(-1), 'stickysituation');
  }],
  sugarcrash: ['Give an enemy creature −3 ATK.', () => {
    const x = scene({ play: 'sugarcrash' }, { cr: ['mooncalf'] }).play('sugarcrash', F(0)); eq(x.atk(1, 0), 1); x.end().end(); eq(x.atk(1, 0), 1);
  }],
  syrupflood: ['Deal 1 damage to all enemy creatures, then all enemy creatures get Stuck.', () => {
    const x = scene({ play: 'syrupflood', cr: [W] }, { cr: [W, null, W] }).play('syrupflood'); eq(x.hp(1, 0), 3); eq(x.hp(1, 2), 3); eq(x.foe.cr[2].stuck, true); eq(x.hp(0, 0), 4);
  }],

  // ---------------------------------------------------------------- Button Meadow
  bobbinbun: ['When played, you heal 2 HP.', () => {
    eq(scene({ play: 'bobbinbun', hp: 10 }).play('bobbinbun', 0).me.hp, 12); eq(scene({ play: 'bobbinbun', hp: 24 }).play('bobbinbun', 0).me.hp, 25, 'never above 25');
  }],
  threadbareted: ['When this faints, draw 1 card.', () => {
    const x = scene({ cr: ['threadbareted'] }, { cr: ['mooncalf'] }).end(); eq(x.hp(0, 0), null); eq(x.me.hand.length, 1);
  }],
  pompompip: ['This creature has +2 ATK while you have 3 or more creatures.', () => {
    eq(scene({ cr: ['pompompip', W] }).atk(0, 0), 2); eq(scene({ cr: ['pompompip', W, W] }).atk(0, 0), 4);
  }],
  stitchwitch: ['Boing (0): Heal 2 DEF on one of your creatures.', () => {
    const x = scene({ cr: ['stitchwitch', hurt(W, 1)] }).boing(0, A(1)); eq(x.hp(0, 1), 3); eq(x.me.sparks, 10);
    eq(scene({ cr: ['stitchwitch', hurt(W, 3)] }).boing(0, A(1)).hp(0, 1), 4, 'healing stops at full DEF');
  }],
  needlemouse: ['Boing (1): Deal 2 damage to the enemy creature in this lane, or the enemy player if there is none.', () => {
    eq(scene({ cr: ['needlemouse'] }, { cr: [W] }).boing(0).hp(1, 0), 2); const x = scene({ cr: ['needlemouse'] }, { cr: [null, W] }).boing(0); eq(x.foe.hp, 18); eq(x.me.sparks, 9);
  }],
  quiltedquokka: ['At the end of your turn, heal 1 DEF on your creatures in neighbouring lanes.', () => {
    const x = scene({ cr: [hurt(W, 2), 'quiltedquokka', hurt(W, 2), hurt(W, 2)] }).end(); eq(x.hp(0, 0), 3); eq(x.hp(0, 2), 3); eq(x.hp(0, 3), 2);
  }],
  zipperson: ['When played, put a random creature that costs 2 or less from your deck into a matching empty lane.', () => {
    const x = scene({ play: 'zipperson', deck: ['mamamitten', 'bobbinbun', 'fuzzyfelter'], hp: 10 }).play('zipperson', 0);
    eq(x.me.cr.filter(Boolean).length, 2); eq(x.me.cr.some((c) => c?.c === 'bobbinbun'), true); eq(x.me.deck.length, 2); eq(x.me.hp, 10, 'it was not played from hand, so no "When played"');
    eq(scene({ play: 'zipperson', deck: ['mamamitten'] }).play('zipperson', 0).me.cr.filter(Boolean).length, 1);
  }],
  fuzzyfelter: ['', () => { eq(scene({ cr: ['fuzzyfelter'] }).end().foe.hp, 17); }],
  mamamitten: ['Your creatures in neighbouring lanes have +1 ATK.', () => {
    const x = scene({ cr: [W, 'mamamitten', W, W] }); eq(x.atk(0, 0), 3); eq(x.atk(0, 1), CARD.mamamitten.atk); eq(x.atk(0, 2), 3); eq(x.atk(0, 3), 2);
  }],
  sockodile: ['Boing (1): You heal 4 HP.', () => { const x = scene({ cr: ['sockodile'], hp: 10 }).boing(0); eq(x.me.hp, 14); eq(x.me.sparks, 9); }],
  yarnbarian: ['Boing (1): Give all your other creatures +1 ATK this turn.', () => {
    const x = scene({ cr: ['yarnbarian', W, W] }).boing(0); eq(x.atk(0, 1), 3); eq(x.atk(0, 0), CARD.yarnbarian.atk); x.end(); eq(x.foe.hp, 14); eq(x.atk(0, 1), 2);
  }],
  cuddlehuddle: ['When played, give all your other creatures +2 DEF. Boing (1): Heal 3 DEF on all your creatures.', () => {
    const x = scene({ play: 'cuddlehuddle', cr: [W] }).play('cuddlehuddle', 1); eq(x.hp(0, 0), 6); eq(x.me.cr[0].max, 6); eq(x.hp(0, 1), 7);
    const y = scene({ cr: [hurt('cuddlehuddle', 2), hurt(W, 1)] }).boing(0); eq(y.hp(0, 0), 5); eq(y.hp(0, 1), 4);
  }],
  sewingcottage: ['At the start of your turn, heal 2 DEF on your creature in this lane.', () => {
    const x = scene({ bl: ['sewingcottage'], cr: [hurt(W, 1), hurt(W, 1)] }).end(); eq(x.hp(0, 0), 1); x.end(); eq(x.hp(0, 0), 3); eq(x.hp(0, 1), 1);
  }],
  pincushionfort: ['When you play a creature in this lane, give it +1 ATK and +1 DEF.', () => {
    const x = scene({ hand: [W, W], bl: ['pincushionfort'] }).play(W, 0).play(W, 1); eq(x.atk(0, 0), 3); eq(x.hp(0, 0), 5); eq(x.atk(0, 1), 2);
  }],
  buttonbank: ['At the end of your turn, you heal 1 HP.', () => { eq(scene({ bl: ['buttonbank'] }).end().me.hp, 21); }],
  patchup: ['Heal 4 DEF on one of your creatures, then give it +1 ATK.', () => {
    const x = scene({ play: 'patchup', cr: [null, hurt('mountcrockery', 2)] }).play('patchup', A(1)); eq(x.hp(0, 1), 6); eq(x.atk(0, 1), 6);
  }],
  comeoutandplay: ['Put a random creature that costs 3 or less from your deck into a matching empty lane, then draw 1 card.', () => {
    const x = scene({ play: 'comeoutandplay', deck: ['mamamitten', 'fuzzyfelter', 'cuddlehuddle'] }).play('comeoutandplay');
    eq(x.me.cr.filter(Boolean).map((c) => c.c).join(), 'fuzzyfelter'); eq(x.me.hand.length, 1); eq(x.me.deck.length, 1);
  }],
  picnic: ['Give all your creatures +1 ATK and +1 DEF.', () => {
    const x = scene({ play: 'picnic', cr: [W, W] }, { cr: [W] }).play('picnic'); eq(x.atk(0, 0), 3); eq(x.hp(0, 1), 5); eq(x.atk(1, 0), 2);
  }],

  // ---------------------------------------------------------------- Teapot Peaks
  saucerscout: ['Boing (0): Give this creature +1 ATK and +1 DEF.', () => {
    const x = scene({ cr: ['saucerscout'] }).boing(0); eq(x.atk(0, 0), 1); eq(x.hp(0, 0), 5); x.end(); eq(x.foe.hp, 20);
  }],
  chipthecup: ['', () => { eq(scene({ cr: ['chipthecup'] }).end().foe.hp, 19); }],
  steamyweamy: ['Boing (1): Deal 2 damage to the enemy creature in this lane, or the enemy player if there is none.', () => {
    eq(scene({ cr: ['steamyweamy'] }, { cr: [W] }).boing(0).hp(1, 0), 2); eq(scene({ cr: ['steamyweamy'] }).boing(0).foe.hp, 18);
  }],
  kettlekid: ['This creature has +2 ATK while you have a building in this lane.', () => {
    const x = scene({ cr: ['kettlekid', 'kettlekid'], bl: ['chinacabinet'] }); eq(x.atk(0, 0), 4); eq(x.atk(0, 1), 2);
  }],
  doilyknight: ['Tough 1.', () => { const x = scene({ cr: ['doilyknight'] }, { cr: [W] }).end(); eq(x.hp(0, 0), CARD.doilyknight.def - 1); }],
  sugarcuborg: ['Boing (1): One of your creatures gets Cosy.', () => {
    const x = scene({ cr: ['sugarcuborg', W] }, { cr: [null, 'mooncalf'] }).boing(0, A(1)); eq(x.me.cr[1].cosy, true); x.end(); eq(x.hp(0, 1), 4, 'hit-back blocked'); eq(x.me.cr[1].cosy, false);
  }],
  teabagbat: ['Boing (1): Destroy an enemy building, then draw 1 card.', () => {
    const x = scene({ cr: ['teabagbat'] }, { bl: [null, null, 'buttonbank'] }).boing(0, F(2)); eq(x.foe.bl[2], null); eq(x.foe.discard.at(-1), 'buttonbank'); eq(x.me.hand.length, 1);
  }],
  porcelainpig: ['When this faints, draw 2 cards.', () => { const x = scene({ cr: [hurt('porcelainpig', 1)] }, { cr: [W] }).end(); eq(x.hp(0, 0), null); eq(x.me.hand.length, 2); }],
  earlgreyhound: ['Quick.', () => { const x = scene({ play: 'earlgreyhound' }).play('earlgreyhound', 0).end(); eq(x.foe.hp, 20 - CARD.earlgreyhound.atk); }],
  cosyyeti: ['When played, this creature gets Cosy, then your creatures in neighbouring lanes get Cosy. Boing (1): Heal 3 DEF on one of your creatures.', () => {
    const x = scene({ play: 'cosyyeti', cr: [W, null, W, W] }).play('cosyyeti', 1); eq(x.me.cr.map((c) => c.cosy).join(), 'true,true,true,false');
    eq(scene({ cr: ['cosyyeti', hurt(W, 1)] }).boing(0, A(1)).hp(0, 1), 4);
  }],
  samovarmadillo: ['Tough 1. Boing (1): Give one of your creatures +2 DEF.', () => {
    eq(scene({ cr: ['samovarmadillo'] }, { cr: [W] }).end().hp(0, 0), CARD.samovarmadillo.def - 1); const x = scene({ cr: ['samovarmadillo', W] }).boing(0, A(1)); eq(x.hp(0, 1), 6); eq(x.me.cr[1].max, 6);
  }],
  mountcrockery: ['Boing (2): Deal 2 damage to all enemy creatures.', () => {
    const x = scene({ cr: ['mountcrockery', W] }, { cr: [W, null, W] }).boing(0); eq(x.hp(1, 0), 2); eq(x.hp(1, 2), 2); eq(x.hp(0, 1), 4); eq(x.me.sparks, 8);
  }],
  chinacabinet: ['When you play a creature in this lane, give it +3 DEF.', () => { const x = scene({ hand: [W], bl: ['chinacabinet'] }).play(W, 0); eq(x.hp(0, 0), 7); eq(x.me.cr[0].max, 7); }],
  chimneyspout: ['At the end of your turn, deal 1 damage to the enemy creature in this lane, or the enemy player if there is none.', () => {
    const x = scene({ bl: ['chimneyspout', 'chimneyspout'] }, { cr: [W] }).end(); eq(x.hp(1, 0), 3); eq(x.foe.hp, 19);
  }],
  sturdydresser: ['At the start of your turn, your creature in this lane gets Cosy.', () => {
    const x = scene({ bl: ['sturdydresser'], cr: [W, W] }).end(); eq(x.me.cr[0].cosy, false); x.end(); eq(x.me.cr[0].cosy, true); eq(x.me.cr[1].cosy, false);
  }],
  freshbrew: ['Give one of your creatures +3 DEF, then draw 1 card.', () => { const x = scene({ play: 'freshbrew', cr: [W] }).play('freshbrew', A(0)); eq(x.hp(0, 0), 7); eq(x.me.hand.length, 1); }],
  bestchina: ['All your creatures get Cosy, then draw 1 card.', () => {
    const x = scene({ play: 'bestchina', cr: [W, null, W] }, { cr: [W] }).play('bestchina'); eq(x.me.cr[0].cosy && x.me.cr[2].cosy, true); eq(x.foe.cr[0].cosy, false); eq(x.me.hand.length, 1);
  }],
  tempest: ['Deal 3 damage to all enemy creatures.', () => { const x = scene({ play: 'tempest', cr: [W] }, { cr: [W, 'glazeeel'] }).play('tempest'); eq(x.hp(1, 0), 1); eq(x.hp(1, 1), null); eq(x.hp(0, 0), 4); }],

  // ---------------------------------------------------------------- Moonmoss Woods
  hushmoth: ['Sly.', () => {
    const x = scene({ hand: ['crumble', 'tempest'], hero: 'bramble', lanes: ['desert', 'peaks', 'peaks', 'peaks'], cr: ['sconeranger'] }, { cr: ['hushmoth', W] });
    const aimed = x.g.legal(0).filter((i) => i.target);
    eq(aimed.length, 3); eq(aimed.every((i) => i.target.lane === 1), true, 'spells, Boings and powers cannot choose it');
    assert.throws(() => x.play('crumble', F(0))); x.play('tempest'); eq(x.hp(1, 0), null, 'effects that do not choose still hit');
  }],
  glimmergrub: ['When played, draw 1 card.', () => { eq(scene({ play: 'glimmergrub' }).play('glimmergrub', 0).me.hand.length, 1); }],
  mossypossum: ['When this faints, return a random creature from your discard pile to your hand.', () => {
    const x = scene({ cr: [hurt('mossypossum', 1)], discard: ['crumble'] }, { cr: [W] }).end(); eq(x.me.hand.map((h) => h.c).join(), 'mossypossum', 'it is in the pile itself by then'); eq(x.me.discard.join(), 'crumble');
  }],
  twiggy: ['When you play a spell, give this creature +1 ATK.', () => {
    const x = scene({ cr: ['twiggy'], hand: ['snackbreak', W] }).play('snackbreak'); eq(x.atk(0, 0), CARD.twiggy.atk + 1); x.play(W, 1); eq(x.atk(0, 0), CARD.twiggy.atk + 1);
  }],
  lanternsnail: ['Boing (1): Draw 1 card.', () => { const x = scene({ cr: ['lanternsnail'] }).boing(0); eq(x.me.hand.length, 1); eq(x.me.sparks, 9); }],
  foxglovefibber: ['Boing (1): Swap the ATK and DEF of any creature.', () => {
    const x = scene({ cr: ['foxglovefibber'] }, { cr: [null, 'chipthecup'] }).boing(0, F(1)); eq(x.atk(1, 1), 5); eq(x.hp(1, 1), 1);
    const y = scene({ cr: ['foxglovefibber'] }, { cr: ['saucerscout'] }).boing(0, F(0)); eq(y.hp(1, 0), null, '0 ATK becomes 0 DEF');
  }],
  shroomservice: ['Boing (0): Your next card this turn costs 2 less.', () => {
    const x = scene({ cr: ['shroomservice'], hand: [W, W, 'snackbreak'] }).boing(0); eq(x.g.costOf(0, W), 0); eq(x.g.costOf(0, 'snackbreak'), 0); x.play(W, 1); eq(x.me.sparks, 10); x.play(W, 2); eq(x.me.sparks, 8);
    const y = scene({ cr: ['shroomservice'], hand: [W] }).boing(0).end().end(); eq(y.g.costOf(0, W), 2, 'only this turn');
  }],
  professorhoot: ['Boing (3): Return an enemy creature to its owner\'s hand.', () => {
    const x = scene({ cr: ['professorhoot'] }, { cr: [null, hurt(W, 1)] }).boing(0, F(1)); eq(x.foe.cr[1], null); eq(x.foe.hand.at(-1).c, W); eq(x.foe.discard.length, 0); eq(x.me.sparks, 7);
  }],
  mooncalf: ['', () => { eq(scene({ cr: ['mooncalf'] }).end().foe.hp, 16); }],
  willowispa: ['This creature has +1 ATK for each spell in your discard pile (up to +4). Boing (1): Draw 1 card.', () => {
    const at = (n) => scene({ cr: ['willowispa'], discard: [W, ...Array(n).fill('crumble')] }).atk(0, 0); eq(at(0), 2); eq(at(2), 4); eq(at(6), 6); eq(scene({ cr: ['willowispa'] }).boing(0).me.hand.length, 1);
  }],
  dreamweevil: ['When played, the enemy discards 1 random card.', () => { const x = scene({ play: 'dreamweevil' }, { hand: [W, 'crumble'] }).play('dreamweevil', 0); eq(x.foe.hand.length, 1); eq(x.foe.discard.length, 1); }],
  moonscousin: ['When played, draw 2 cards. Boing (1): Give all enemy creatures −2 ATK until your next turn.', () => {
    eq(scene({ play: 'moonscousin' }).play('moonscousin', 0).me.hand.length, 2); const x = scene({ cr: ['moonscousin'] }, { cr: ['mooncalf', W] }).boing(0); eq(x.atk(1, 0), 2); eq(x.atk(1, 1), 0); x.end().end(); eq(x.atk(1, 1), 2);
  }],
  fireflylibrary: ['At the start of your turn, if you have 3 or fewer cards in hand, draw 1 card.', () => {
    eq(scene({ bl: ['fireflylibrary'], hand: [W, W] }).end().end().me.hand.length, 4, 'normal draw makes 3, then 1 more'); eq(scene({ bl: ['fireflylibrary'], hand: [W, W, W] }).end().end().me.hand.length, 4, 'normal draw makes 4, no more');
  }],
  whisperstump: ['When you play a spell, deal 1 damage to the enemy creature in this lane, or the enemy player if there is none.', () => {
    const x = scene({ bl: ['whisperstump', 'whisperstump'], hand: ['snackbreak'] }, { cr: [W] }).play('snackbreak'); eq(x.hp(1, 0), 3); eq(x.foe.hp, 19);
  }],
  toadstoolstage: ['When you play a creature in this lane, draw 1 card.', () => { const x = scene({ bl: ['toadstoolstage'], hand: [W, W] }).play(W, 1); eq(x.me.hand.length, 1); x.play(W, 0); eq(x.me.hand.length, 1); }],
  moonbeammail: ['Draw 2 cards.', () => { eq(scene({ play: 'moonbeammail' }).play('moonbeammail').me.hand.length, 2); }],
  vanishingact: ['Return any creature to its owner\'s hand.', () => {
    eq(scene({ play: 'vanishingact' }, { cr: [W] }).play('vanishingact', F(0)).foe.hand.at(-1).c, W); eq(scene({ play: 'vanishingact', cr: [W] }).play('vanishingact', A(0)).me.hand.at(-1).c, W);
  }],
  borrowedbrains: ['Draw 2 cards, then the enemy discards 1 random card.', () => { const x = scene({ play: 'borrowedbrains' }, { hand: [W, W] }).play('borrowedbrains'); eq(x.me.hand.length, 2); eq(x.foe.hand.length, 1); }],

  // ---------------------------------------------------------------- Crumb Desert
  crumbbum: ['Quick.', () => { eq(scene({ play: 'crumbbum' }).play('crumbbum', 0).end().foe.hp, 20 - CARD.crumbbum.atk); }],
  dunebuggy: ['Quick.', () => { eq(scene({ play: 'dunebuggy' }).play('dunebuggy', 0).end().foe.hp, 20 - CARD.dunebuggy.atk); }],
  ruskraider: ['', () => { eq(scene({ play: 'ruskraider' }).play('ruskraider', 0).end().foe.hp, 20, 'not Quick'); }],
  cactusjack: ['When this survives damage, deal 1 damage to the enemy creature in this lane, or the enemy player if there is none.', () => {
    const x = scene({ cr: ['cactusjack'] }, { cr: [W] }).end(); eq(x.hp(0, 0), 1); eq(x.hp(1, 0), null, '3 from the attack and 1 from the prickles');
    const y = scene({ cr: [hurt('cactusjack', 1)] }, { cr: ['chipthecup'] }).end(); eq(y.hp(1, 0), 2, 'fainted, so no prickles');
  }],
  snapjawginger: ['Boing (1): Deal 1 damage to the enemy creature in this lane, or the enemy player if there is none. This creature can still attack.', () => {
    const x = scene({ cr: ['snapjawginger'] }).boing(0); eq(x.foe.hp, 19); x.end(); eq(x.foe.hp, 16); eq(scene({ cr: ['snapjawginger'] }, { cr: [W] }).boing(0).hp(1, 0), 3);
  }],
  sconeranger: ['Boing (1): Deal 2 damage to an enemy creature.', () => { eq(scene({ cr: ['sconeranger'] }, { cr: [null, W] }).boing(0, F(1)).hp(1, 1), 2); }],
  sandwichsphinx: ['Boing (1): Give one of your creatures +3 ATK this turn.', () => { const x = scene({ cr: ['sandwichsphinx', W] }).boing(0, A(1)); eq(x.atk(0, 1), 5); x.end(); eq(x.foe.hp, 15); eq(x.atk(0, 1), 2); }],
  biscuitbandit: ['Quick. When this faints, deal 2 damage to the enemy player.', () => {
    eq(scene({ play: 'biscuitbandit' }).play('biscuitbandit', 0).end().foe.hp, 20 - CARD.biscuitbandit.atk); eq(scene({ cr: [hurt('biscuitbandit', 1)] }, { cr: ['mountcrockery'] }).end().foe.hp, 18);
  }],
  toastghost: ['When this faints, deal 3 damage to the enemy creature in this lane, or the enemy player if there is none. Boing (0): Deal 1 damage to the enemy player.', () => {
    const x = scene({ cr: [hurt('toastghost', 1)] }, { cr: ['mountcrockery'] }).end(); eq(x.hp(1, 0), 11 - 4 - 3); eq(scene({ cr: ['toastghost'] }, { cr: [W] }).boing(0).foe.hp, 19);
    eq(scene({ cr: [hurt('toastghost', 1)] }, { cr: [W] }).end().foe.hp, 17, 'both fainted, so the player is hit');
  }],
  churrochurl: ['Splat. Boing (1): Give this creature +1 ATK.', () => {
    const x = scene({ cr: ['churrochurl'] }, { cr: [W] }).end(); eq(x.hp(1, 0), null); eq(x.foe.hp, 19); const y = scene({ cr: ['churrochurl'] }).boing(0); eq(y.atk(0, 0), 6); y.end(); eq(y.foe.hp, 20); eq(y.atk(0, 0), 6);
  }],
  sugarrhino: ['Quick. Splat.', () => { eq(scene({ play: 'sugarrhino' }, { cr: [W] }).play('sugarrhino', 0).end().foe.hp, 18); }],
  gateaugolem: ['Splat. Boing (2): Deal 4 damage to the enemy player.', () => { eq(scene({ cr: ['gateaugolem'] }, { cr: [W] }).end().foe.hp, 16); const x = scene({ cr: ['gateaugolem'] }, { cr: [W] }).boing(0); eq(x.foe.hp, 16); eq(x.me.sparks, 8); }],
  oasisoven: ['Your creature in this lane has +1 ATK.', () => { const x = scene({ play: 'oasisoven', cr: [W, W] }).play('oasisoven', 0); eq(x.atk(0, 0), 3); eq(x.atk(0, 1), 2); }],
  cookiecatapult: ['At the end of your turn, deal 1 damage to the enemy player.', () => { const x = scene({ bl: ['cookiecatapult'] }, { cr: [W] }).end(); eq(x.foe.hp, 19); eq(x.hp(1, 0), 4); }],
  spicebazaar: ['When you play a creature in this lane, it can attack this turn, then give it +1 ATK.', () => {
    const x = scene({ bl: ['spicebazaar'], hand: ['ruskraider'] }).play('ruskraider', 0); eq(x.atk(0, 0), 4); x.end(); eq(x.foe.hp, 16);
  }],
  sugarhigh: ['Give one of your creatures +2 ATK this turn, then it can attack this turn.', () => { const x = scene({ hand: ['ruskraider', 'sugarhigh'] }).play('ruskraider', 0).play('sugarhigh', A(0)); eq(x.atk(0, 0), 5); x.end(); eq(x.foe.hp, 15); eq(x.atk(0, 0), 3); }],
  crumble: ['Deal 3 damage to an enemy creature.', () => { const x = scene({ play: 'crumble' }, { cr: [W, 'bogbutler'] }); x.play('crumble', F(1)); eq(x.hp(1, 1), null); eq(x.foe.discard.at(-1), 'bogbutler'); eq(x.hp(1, 0), 4); }],
  snackstampede: ['Give all your creatures +2 ATK this turn.', () => { const x = scene({ play: 'snackstampede', cr: [W, W] }).play('snackstampede').end(); eq(x.foe.hp, 12); eq(x.atk(0, 0), 2); }],

  // ---------------------------------------------------------------- Neutral
  pocketspark: ['Gain 2 Sparks this turn.', () => { const x = scene({ play: 'pocketspark', sparks: 3 }).play('pocketspark'); eq(x.me.sparks, 4); x.end().end(); eq(x.me.sparks, 10); }],
  snackbreak: ['You heal 4 HP.', () => { eq(scene({ play: 'snackbreak' }).play('snackbreak').me.hp, 24); }],
  umbrellamoment: ['One of your creatures gets Cosy.', () => { eq(scene({ play: 'umbrellamoment', cr: [null, W] }).play('umbrellamoment', A(1)).me.cr[1].cosy, true); }],
  movingday: ['Move one of your creatures to a random empty lane on its side, then draw 1 card.', () => {
    const x = scene({ play: 'movingday', cr: [hurt(W, 3), 'mooncalf', null, 'mooncalf'] }).play('movingday', A(0)); eq(x.me.cr[0], null); eq(x.hp(0, 2), 3); eq(x.me.hand.length, 1);
  }],
  lostandfound: ['Return a random creature from your discard pile to your hand, then you heal 2 HP.', () => { const x = scene({ play: 'lostandfound', discard: ['crumble', W] }).play('lostandfound'); eq(x.me.hand[0].c, W); eq(x.me.hp, 22); }],
  wreckingbill: ['Destroy an enemy building, then draw 1 card.', () => { const x = scene({ play: 'wreckingbill' }, { bl: ['buttonbank'] }).play('wreckingbill', F(0)); eq(x.foe.bl[0], null); eq(x.me.hand.length, 1); }],
  groupnap: ['All creatures get Stuck, then draw 1 card.', () => { const x = scene({ play: 'groupnap', cr: [W] }, { cr: [null, W] }).play('groupnap'); eq(x.me.cr[0].stuck && x.foe.cr[1].stuck, true); x.end(); eq(x.foe.hp, 20); x.end(); eq(x.me.hp, 20); }],
  encore: ['One of your creatures attacks right away.', () => { const x = scene({ hand: [W, 'encore'] }).play(W, 0).play('encore', A(0)); eq(x.foe.hp, 18); const y = scene({ play: 'encore', cr: [W] }).play('encore', A(0)).end(); eq(y.foe.hp, 16, 'its normal attack still happens'); }],
  bigbonk: ['Deal 5 damage to any creature.', () => { eq(scene({ play: 'bigbonk' }, { cr: ['mountcrockery'] }).play('bigbonk', F(0)).hp(1, 0), 6); eq(scene({ play: 'bigbonk', cr: ['mountcrockery'] }).play('bigbonk', A(0)).hp(0, 0), 6); }],
  grandfinale: ['Deal 3 damage to all enemy creatures, then deal 3 damage to the enemy player.', () => { const x = scene({ play: 'grandfinale' }, { cr: [W, W] }).play('grandfinale'); eq(x.hp(1, 0), 1); eq(x.hp(1, 1), 1); eq(x.foe.hp, 17); }],
};

test('every card has a scenario', () => assert.deepEqual(Object.keys(T).sort(), CARDS.map((c) => c.id).sort()));
for (const card of CARDS) test(`${card.name}: ${card.text || '(no ability)'}`, () => {
  assert.equal(card.text, T[card.id][0]);
  T[card.id][1]();
});
