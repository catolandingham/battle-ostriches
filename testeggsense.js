// EXPERIMENT: hunter egg sense (eggsense.js). Off by default; 'sense' works like a vulture landing; 'memory' keeps outlines.
const assert = require('assert'), B = require('./game.js'), T = require('./three.js'), ES = require('./eggsense.js');
function setup(flag) {
  const cfg = Object.assign({}, B.CONFIG, { hunterEggs: flag }), g = T.newGame3('hyena', cfg, [0, 3]);
  for (const p of [[2, 1], [6, 5], [2, 5]]) B.placeEgg(g, p); T.placeOstrich3(g, [6, 5]);
  return g;
}
const toHunter = g => { g.turn = 'hunter'; g.three.pounce = false; g.three.sense = false; };
// off: nothing is stored or shown
{ const g = setup('off'); toHunter(g); T.hunterMove(g, [1, 2]); assert.equal(g.three.eggSniff, undefined); assert.equal(ES.view(g, g.three), null); }
// sense: next to an egg -> yes and an outline; on it -> found; a later landing replaces the outline (like the vulture)
{ const g = setup('sense'); toHunter(g); T.hunterMove(g, [1, 2]);
  assert.deepEqual(g.three.eggSniff, { p: [1, 2], yes: true, round: g.round }); assert.equal(ES.view(g, g.three).outlines.length, 1);
  toHunter(g); T.hunterMove(g, [2, 1]); let v = ES.view(g, g.three); assert.deepEqual(v.found, [[2, 1]]); assert.equal(v.outlines.length, 0);
  toHunter(g); T.hunterMove(g, [4, 3]); v = ES.view(g, g.three); assert.equal(v.sniff.yes, false); assert.deepEqual(v.found, [[2, 1]], 'a found egg stays marked while it is there');
  g.eggs[0].alive = false; v = ES.view(g, g.three, ES.eggs1(g)); assert.deepEqual(v.found, [], 'a dead egg takes its mark'); }
// memory: outlines from earlier landings are kept after the hunter walks away
{ const g = setup('memory'); toHunter(g); T.hunterMove(g, [1, 2]); toHunter(g); T.hunterMove(g, [3, 3]); toHunter(g); T.hunterMove(g, [5, 4]);
  const v = ES.view(g, g.three, ES.eggs1(g)); assert.equal(v.outlines.length, 2); assert.equal(v.sniff.yes, true); }
console.log('testeggsense ok');
