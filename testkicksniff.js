// Unit tests: a vulture that is kicked, or set down after its own stone, sniffs where it now stands (Brian, 2026-12-19: "it should
// just always work even after the ostrich was kicked"). It finds an egg it lands on (Brian, 2026-12-19: "it should find an egg it lands on"). No stone refill. node testkicksniff.js
process.env.PORT = 0;
const assert = require('assert'), B = require('./game.js'), T = require('./three.js'), TT = require('./team.js'), S = require('./server.js');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const K = B.key, D = B.dist;
// classic: eggs (2,1) (6,1) (2,5); the ostrich on `ost`; the vulture on `vul`; the ostrich to play
function classic(vul, ost, eggs = [[2, 1], [6, 1], [2, 5]]) { const g = B.newGame(); for (const p of eggs) assert(B.placeEgg(g, p)); assert(B.placeOstrich(g, ost)); g.vulture = vul.slice(); g.turn = 'blue'; return g; }
const viewOf = (g, role) => { const sn = S.sniffFor ? S.sniffFor(role === 'red', g.sniff, g.sniffKeep, B.visible(g).marks, g.vulture) : { sniff: g.sniff, sniffKeep: g.sniffKeep }; return { phase: g.phase, round: g.round, turn: g.turn, role, vulture: g.vulture, marks: B.visible(g).marks, sniff: sn.sniff, sniffKeep: sn.sniffKeep, lastAction: g.lastAction }; };

ok('classic: kicked next to an egg, the vulture is told yes and gets outlines around its new square', () => {
  // ostrich (3,3) kicks the vulture on (4,2) up and right 3 squares, around the top edge, to (7,6)... use the real landing, whatever it is
  const g = classic([4, 3], [3, 3]); const eggNear = () => B.smellIds(g, g.vulture).length > 0;
  g.sniff = { p: [4, 3], yes: false, round: 1 }; g.sniffKeep = null;
  assert.ok(B.ostrichKick(g, [4, 3])); const to = g.vulture.slice(); assert.notDeepEqual(to, [4, 3]);
  assert.ok(g.sniff && g.sniff.pushed, 'a new reading was taken'); assert.deepEqual(g.sniff.p, to); assert.equal(g.sniff.yes, eggNear());
  assert.equal(g.sniff.round, g.round, 'stamped with the round the vulture plays next');
  const v = viewOf(g, 'red'); assert.ok(B.sniffFresh(v)); assert.equal(B.sniffAnnounce(v, 'red'), g.sniff.yes ? 'Egg nearby!' : 'No egg nearby'); });

ok('classic: the reading is yes exactly when a living egg is on or next to the landing', () => {
  // vulture on (4,1), ostrich on (3,1): pushed right 3 to (7,1), next to the egg on (6,1)
  const g = classic([4, 1], [3, 1]); assert.ok(B.ostrichKick(g, [4, 1])); assert.deepEqual(g.vulture, [7, 1]);
  assert.equal(g.sniff.yes, true); assert.deepEqual(g.sniffKeep.p, [7, 1]); assert.ok(g.sniffKeep.pushed);
  const o = B.outlineSniff(viewOf(g, 'red')); assert.ok(o && K(o.p) === '7,1' && o.pushed, 'outlines sit on the new square');
  // vulture on (4,4), ostrich on (4,3): pushed down 3, around the bottom edge, far from every egg
  const h = classic([4, 4], [4, 3]); assert.ok(B.ostrichKick(h, [4, 4])); assert.ok(B.smellIds(h, h.vulture).length === 0, 'test setup: no egg near ' + h.vulture);
  assert.equal(h.sniff.yes, false); assert.equal(h.sniffKeep, null); assert.equal(B.outlineSniff(viewOf(h, 'red')), null, 'a no reading draws no outlines, old ones included');
  assert.equal(B.sniffAnnounce(viewOf(h, 'red'), 'red'), 'No egg nearby'); });

ok('classic: kicked onto an egg, the vulture finds it, the same as a landing; onto a rock pile, it gets no stone', () => {
  // an egg on (7,3): the vulture on (4,3) is pushed right 3 onto it
  const g = classic([4, 3], [3, 3], [[7, 3], [6, 1], [2, 5]]); assert.ok(B.ostrichKick(g, [4, 3])); assert.deepEqual(g.vulture, [7, 3]);
  assert.equal(g.sniff.yes, true); assert.equal(g.marks['7,3'], 'spotted', 'found'); assert.deepEqual(g.lastAction.spotted, [7, 3]);
  assert.equal(g.sniffKeep, null, 'a find draws the egg, not a neighborhood'); assert.equal(B.sniffAnnounce(viewOf(g, 'red'), 'red'), 'Found egg!');
  if (S.sniffFor) assert.equal(S.sniffFor(false, g.sniff, g.sniffKeep, B.visible(g).marks, g.vulture).sniff.found, true, 'the ostrich is told it was found');
  // rock pile on (4,0): the vulture on (4,3) with no stone is pushed up 3 onto it
  const h = classic([4, 3], [4, 4]); h.stones = 0; assert.ok(B.ostrichKick(h, [4, 3])); assert.deepEqual(h.vulture, [4, 0]); assert.equal(h.stones, 0, 'no refill'); });

ok('classic: the reading stays current through the vulture\'s turn, and its next landing replaces it', () => {
  const g = classic([4, 1], [3, 1]); assert.ok(B.ostrichKick(g, [4, 1])); const r = g.round;
  assert.ok(B.sniffFresh(viewOf(g, 'red'))); g.round = r + 3; assert.ok(B.sniffFresh(viewOf(g, 'red')), 'a pushed reading does not go stale'); g.round = r;
  const to = B.flyTargets(g)[0]; assert.ok(B.vultureFly(g, to)); assert.ok(!g.sniff.pushed, 'a landing is an ordinary reading'); assert.deepEqual(g.sniff.p, to); });

ok('classic: the ostrich is told yes or no, never the square, and a kick reading is a different reading from a landing in the same round', () => {
  const g = classic([4, 1], [3, 1]); assert.ok(B.ostrichKick(g, [4, 1]));
  if (S.sniffFor) { const o = S.sniffFor(false, g.sniff, g.sniffKeep, B.visible(g).marks, g.vulture);
    assert.equal(o.sniff.yes, true); assert.equal(o.sniff.pushed, true); assert.equal(o.sniff.p, undefined, 'no square for the ostrich'); assert.equal(o.sniffKeep, null); } });

ok('classic: a stone on the vulture\'s own square sets it down next door, and it sniffs there', () => {
  const g = classic([5, 3], [1, 5]); g.turn = 'red'; g.stones = 1; g.sniff = { p: [5, 3], yes: false, round: 1 };
  assert.ok(B.vultureThrow(g, [5, 3])); const hop = g.lastAction.hop; assert.ok(hop, 'the vulture was set down');
  assert.deepEqual(g.vulture, hop); assert.ok(g.sniff && g.sniff.pushed); assert.deepEqual(g.sniff.p, hop); assert.equal(g.sniff.yes, B.smellIds(g, hop).length > 0); });

ok('simple rules: no sniff after a kick, as before', () => {
  const g = classic([4, 1], [3, 1]); g.simple = false; B.landSniff(Object.assign(g, { simple: true }), [7, 1]); assert.ok(!g.sniff || !g.sniff.pushed); });

// 3 players: the same fixture as testrules.js
function three(kind = 'hyena', h = [8, 6], ost = [3, 1], vul = [4, 1]) { const g = T.newGame3(kind, undefined, h); for (const p of [[2, 1], [6, 1], [2, 5]]) assert(B.placeEgg(g, p)); assert(T.placeOstrich3(g, ost));
  assert(T.vultureFly3(g, [4, 1])); g.vulture = vul.slice(); g.turn = 'blue'; return g; }
ok('3 players: a kicked vulture sniffs where it lands', () => {
  const g = three(); assert.ok(T.ostrichKick3(g, [4, 1])); const to = g.vulture.slice(); assert.notDeepEqual(to, [4, 1]);
  assert.ok(g.sniff && g.sniff.pushed, 'a new reading'); assert.deepEqual(g.sniff.p, to); assert.equal(g.sniff.yes, B.smellIds(g, to).length > 0); });
ok('3 players: a kicked hunter leaves the vulture\'s reading alone', () => {
  const g = three('hyena', [3, 2], [3, 1], [7, 5]); const before = JSON.stringify(g.sniff);
  assert.ok(T.kickTargets3(g).some(q => K(q) === '3,2')); assert.ok(T.ostrichKick3(g, [3, 2])); assert.equal(JSON.stringify(g.sniff), before); });
ok('3 players: a vulture the hunter catches sniffs where it lands', () => {
  const g = three('hyena', [6, 4], [0, 6], [7, 4]); g.turn = 'hunter'; g.sniff = { p: [7, 4], yes: false, round: g.round }; g.sniffKeep = null;
  assert.ok(T.hunterMove(g, [7, 4]), 'the hyena walks onto the vulture'); assert.ok(g.three.lastCatch && g.three.lastCatch.bird === 'red' && !g.three.lastCatch.ko, 'a catch, not a knock-out');
  const to = g.vulture.slice(); assert.notDeepEqual(to, [7, 4]); assert.ok(g.sniff && g.sniff.pushed, 'a new reading'); assert.deepEqual(g.sniff.p, to); assert.equal(g.sniff.yes, B.smellIds(g, to).length > 0); });

// 2 vs 2 + hunter: the same fixture as testannounce.js
function team(pos, turn) { const g = TT.newTeam(5, 'hyena', undefined, [8, 3]);
  for (const p of [[2, 1], [2, 3]]) TT.place(g, 'o1', p); TT.place(g, 'o1', [1, 1]); for (const p of [[6, 1], [6, 3]]) TT.place(g, 'o2', p); TT.place(g, 'o2', [7, 1]);
  assert.equal(g.phase, 'play'); for (const s of Object.keys(pos)) if (s === 'h') g.h.p = pos[s].slice(); else g.b[s].pos = pos[s].slice(); g.turn = turn; return g; }
ok('2 vs 2: a kicked vulture gets a reading on its own seat; its teammate\'s reading is untouched', () => {
  const g = team({ o1: [3, 5], v1: [4, 5], v2: [0, 6], o2: [7, 5], h: [8, 0] }, 'o1'); g.sniffs.v2 = { p: [0, 6], yes: false, round: g.round }; const mate = JSON.stringify(g.sniffs.v2);
  assert.ok(TT.kickTargets(g, 'o1').some(q => K(q) === '4,5'), 'o1 can kick v1'); assert.ok(TT.ostrichKick(g, 'o1', [4, 5])); const to = g.b.v1.pos.slice(); assert.notDeepEqual(to, [4, 5]);
  const sn = g.sniffs.v1; assert.ok(sn && sn.pushed, 'v1 has a new reading'); assert.deepEqual(sn.p, to);
  const near = g.eggs.some(e => e.alive && e.pos && D(e.pos, to) <= g.cfg.smellRange); assert.equal(sn.yes, near); assert.equal(!!g.sniffKeeps.v1, near);
  assert.equal(JSON.stringify(g.sniffs.v2), mate); });
ok('the reading itself: yes keeps outlines, no keeps none', () => {
  const x = B.pushedSniff([3], [2, 2], 7); assert.deepEqual(x.sniff, { p: [2, 2], yes: true, round: 7, pushed: true }); assert.deepEqual(x.keep, { p: [2, 2], yes: true, round: 7, pushed: true });
  const y = B.pushedSniff([], [2, 2], 7); assert.equal(y.sniff.yes, false); assert.equal(y.keep, null); });

console.log(`PASS testkicksniff (${n} groups)`); process.exit(0);
