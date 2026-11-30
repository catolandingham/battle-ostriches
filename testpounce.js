// The hyena's pounce, the same in every mode (Brian, 2026-11-29): after a miss it smells again from its new square and
// takes one more step only if that second smell still finds a bird. node testpounce.js
process.env.PORT = 0;
const assert = require('assert'), H = require('./hunt.js'), HA = require('./huntai.js'), TT = require('./team.js'), T3 = require('./three.js'), B = require('./game.js');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

// Hunters
function hunters() { const g = H.newHunt(undefined, [[0, 3], [8, 3]]); for (let i = 0; i < 10 && g.phase !== 'play'; i++) assert.ok(HA.act(g, 'blue', HA.move(g, 'blue', {})));
  for (let i = 0; i < 8 && g.turn !== 'hyena'; i++) H.timeout(g); assert.equal(g.turn, 'hyena'); g.hunt.hs.hyena.p = [0, 3]; g.hunt.hs.hyena.sense = true; return g; }
ok('Hunters: second smell finds a bird, so the hyena pounces', () => { const g = hunters(); g.ostrich = [4, 6]; g.vulture = [3, 3];
  assert.ok(H.hunterMove(g, [1, 3])); assert.equal(g.hunt.hs.hyena.pounce, true); assert.equal(g.turn, 'hyena', 'one more step'); });
ok('Hunters: second smell finds nothing, so no pounce and the turn passes', () => { const g = hunters(); g.ostrich = [6, 6]; g.vulture = [6, 0];
  assert.ok(H.hunterMove(g, [1, 3])); assert.equal(g.hunt.hs.hyena.pounce, false); assert.equal(g.turn, 'badger'); });
ok('Hunters: no first smell, no pounce', () => { const g = hunters(); g.hunt.hs.hyena.sense = false; g.ostrich = [4, 6]; g.vulture = [3, 3];
  assert.ok(H.hunterMove(g, [1, 3])); assert.equal(g.hunt.hs.hyena.pounce, false); assert.equal(g.turn, 'badger'); });

// 5 players
function five() { const g = TT.newTeam(5, 'hyena', undefined, [8, 3]);
  for (const p of [[2, 1], [2, 3]]) assert.ok(TT.place(g, 'o1', p)); assert.ok(TT.place(g, 'o1', [1, 1]));
  for (const p of [[6, 1], [6, 3]]) assert.ok(TT.place(g, 'o2', p)); assert.ok(TT.place(g, 'o2', [7, 1]));
  for (let i = 0; i < 4; i++) TT.timeout(g); assert.equal(g.turn, 'hunter');
  g.b.o1.pos = [0, 0]; g.b.o2.pos = [1, 0]; g.b.v1.pos = [0, 6]; g.b.v2.pos = [1, 6]; g.h.p = [8, 3]; g.h.sense = true; return g; }
ok('5p: second smell finds a bird, so the hyena pounces', () => { const g = five(); g.b.o2.pos = [5, 3];
  assert.ok(TT.hunterMove(g, [7, 3])); assert.equal(g.h.pounce, true); assert.equal(g.turn, 'hunter', 'one more step'); });
ok('5p: second smell finds nothing, so no pounce and the turn passes', () => { const g = five();
  assert.ok(TT.hunterMove(g, [7, 3])); assert.equal(g.h.pounce, false); assert.notEqual(g.turn, 'hunter'); });

// 3 players (already worked this way): same answer
function three() { const g = T3.newGame3('hyena', undefined, [8, 3]); for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p); T3.placeOstrich3(g, [0, 0]);
  g.phase = 'play'; g.turn = 'hunter'; g.vulture = [0, 6]; g.ostrich = [0, 0]; g.three.h = [8, 3]; g.three.sense = true; g.three.pounce = false; return g; }
ok('3p: second smell finds a bird, so the hyena pounces', () => { const g = three(); g.vulture = [5, 3];
  assert.ok(T3.hunterMove(g, [7, 3])); assert.equal(g.three.pounce, true); assert.equal(g.turn, 'hunter'); });
ok('3p: second smell finds nothing, so no pounce', () => { const g = three();
  assert.ok(T3.hunterMove(g, [7, 3])); assert.ok(!g.three.pounce); assert.notEqual(g.turn, 'hunter'); });

console.log(n + ' pounce tests passed');
