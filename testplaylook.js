// Playtest visuals, rules side: a throw keeps the last landing's "may be here" copy and does not
// refresh it, tell it again, or hand it to the computer vulture or to a hunter.
process.env.PORT = '0';
process.env.BO_NOSTORE = '1';
const assert = require('assert'), B = require('./game.js'), AI = require('./ai.js'), T = require('./three.js'), TT = require('./team.js'), S = require('./server.js');
const { make } = require('./tests/hunter-fixtures');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
function fresh() {
  const g = B.newGame();
  assert.ok(B.placeEgg(g, [6, 2])); assert.ok(B.placeEgg(g, [2, 2])); assert.ok(B.placeEgg(g, [2, 5]));
  assert.ok(B.placeOstrich(g, [0, 6]));
  g.hungerLeft = 10; g.eggs.forEach(e => { e.lastWarm = g.round; });
  return g;
}
ok('a throw keeps the last yes-landing and does not read the eggs again', () => {
  const g = fresh();
  assert.ok(B.vultureFly(g, [5, 3]));
  assert.equal(g.sniff.yes, true); assert.deepEqual(g.sniff.p, [5, 3]);
  assert.deepEqual(g.sniffKeep, { p: [5, 3], yes: true, round: g.sniff.round });
  const snap = JSON.parse(JSON.stringify(g.sniffKeep));
  {
    const room0 = { g, players: { blue: {}, red: {} }, code: 'LOOK' };
    const ostFly = S.view(room0, 'blue'), vulFly = S.view(room0, 'red');
    assert.equal(ostFly.sniff.yes, true, 'the ostrich still gets the yes for the line');
    assert.equal(ostFly.sniff.found, false);
    assert.ok(!Object.prototype.hasOwnProperty.call(ostFly.sniff, 'p'), 'the ostrich is not sent the landing square');
    assert.equal(ostFly.sniffKeep, null, 'the ostrich is not sent the kept landing');
    assert.equal(B.outlineSniff(ostFly), null, 'the ostrich view draws no outlines');
    assert.deepEqual(B.outlineSniff(vulFly).p, [5, 3]);
  }
  assert.ok(B.ostrichStep(g, [0, 5]));
  assert.equal(g.turn, 'red'); assert.deepEqual(g.sniffKeep, snap); assert.equal(g.sniff.yes, true);
  assert.equal(B.vultureThrow(g, [5, 4]), 'miss'); // a square next to it: a stone on its own square sets it down, and it then sniffs there (testkicksniff.js)
  assert.equal(g.sniff, null, 'the live sense is still cleared, so the bot and the announcement do not see it');
  assert.deepEqual(g.sniffKeep, snap);
  assert.equal(AI.redView(g).sniff, null);
  assert.equal(Object.prototype.hasOwnProperty.call(AI.redView(g), 'sniffKeep'), false);
  assert.equal(B.sniffAnnounce(AI.redView(g), 'red'), '');
  g.eggs[0].pos = [0, 2];
  assert.equal(B.smellsEgg(g, [5, 3]), false, 'the egg has left the neighborhood');
  assert.deepEqual(g.sniffKeep, snap, 'the kept landing is not recomputed');
  const shown = B.outlineSniff({ phase: 'play', sniff: null, sniffKeep: g.sniffKeep, vulture: g.vulture.slice(), marks: {} });
  assert.deepEqual(shown.p, [5, 3]); assert.equal(shown.yes, true);
  const room = { g, players: { blue: {}, red: {} }, code: 'LOOK' };
  const before = JSON.parse(JSON.stringify(S.view(room, 'red').sniffKeep));
  g.eggs[0].pos = [8, 2];
  const after = S.view(room, 'red');
  assert.equal(after.sniff, null); assert.deepEqual(after.sniffKeep, before);
  const ost = S.view(room, 'blue');
  assert.equal(ost.sniffKeep, null, 'the ostrich is not sent the kept landing');
  assert.equal(ost.sniff, null);
  assert.equal(B.outlineSniff(ost), null, 'the ostrich still draws no outlines after the throw');
  assert.ok(B.ostrichStep(g, [1, 5]));
  const far = B.flyTargets(g).find(p => !B.smellsEgg(g, p) && !B.eggAt(g, p));
  assert.ok(far, 'a later landing with no egg');
  assert.ok(B.vultureFly(g, far));
  assert.equal(g.sniff.yes, false); assert.equal(g.sniffKeep, null, 'the next landing replaces the outlines');
  assert.equal(B.outlineSniff({ phase: 'play', sniff: g.sniff, sniffKeep: { p: [5, 3], yes: true, round: 1 }, vulture: g.vulture, marks: {} }), null);
});
ok('a find and a no-landing draw no neighborhood, and a stale yes does not override a live no', () => {
  const found = fresh(); assert.ok(B.vultureFly(found, [6, 2]));
  assert.equal(found.marks['6,2'], 'spotted'); assert.equal(found.sniffKeep, null);
  assert.equal(B.outlineSniff({ phase: 'play', sniff: found.sniff, vulture: found.vulture, marks: found.marks }), null);
  const no = fresh(); assert.ok(B.vultureFly(no, [4, 5]));
  assert.equal(no.sniff.yes, false); assert.equal(no.sniffKeep, null);
  assert.equal(B.outlineSniff({ phase: 'play', sniff: { p: [1, 1], yes: false, round: 1 }, sniffKeep: { p: [4, 4], yes: true, round: 1 }, vulture: [1, 1], marks: {} }), null);
});
ok('2 vs 2 keeps each vulture\'s landing across that vulture\'s throw', () => {
  const g = TT.newTeam(4);
  for (const p of [[2, 1], [2, 3]]) assert.ok(TT.place(g, 'o1', p)); assert.ok(TT.place(g, 'o1', [1, 1]));
  for (const p of [[6, 1], [6, 3]]) assert.ok(TT.place(g, 'o2', p)); assert.ok(TT.place(g, 'o2', [7, 1]));
  assert.equal(g.turn, 'v1'); assert.ok(TT.vultureFly(g, 'v1', [3, 2]));
  assert.equal(g.sniffs.v1.yes, true); assert.deepEqual(g.sniffKeeps.v1.p, [3, 2]);
  const snap = JSON.parse(JSON.stringify(g.sniffKeeps.v1));
  g.turn = 'v1';
  assert.equal(TT.vultureThrow(g, 'v1', [4, 2]), 'miss'); // next to it: a stone on its own square sets it down and it sniffs again (testkicksniff.js)
  assert.equal(g.sniffs.v1, null); assert.deepEqual(g.sniffKeeps.v1, snap);
  const room = S.createT({ team: 4, role: 'o1', bots: ['v1', 'v2', 'o2'] }, null).room; room.g = g;
  assert.deepEqual(S.viewT(room, 'v1').sniffKeep, snap); assert.equal(S.viewT(room, 'v1').sniff, null);
  assert.equal(S.viewT(room, 'o1').sniffKeep, null); assert.equal(S.viewT(room, 'v2').sniffKeep, null);
});
ok('a hunter is not sent the vulture\'s kept landing', () => {
  const f = make(S, '3p'), g = f.g;
  g.turn = 'red'; g.vulture = [4, 3]; g.stones = 1; g.ostrich = [0, 6];
  assert.ok(T.vultureFly3(g, [5, 1])); assert.equal(g.sniff.yes, true); assert.equal(g.sniffKeep.yes, true);
  g.turn = 'red'; g.stones = 1;
  assert.ok(T.vultureThrow3(g, B.throwTargets(g).find(q => B.key(q) !== B.key(g.vulture) && !B.eggAt(g, q) && !B.isRock(g, q) && !B.isFood(g, q)))); // next to it: a stone on its own square would set it down and take a new reading
  assert.equal(g.sniff, null); assert.deepEqual(g.sniffKeep.p, [5, 1]);
  const hunter = f.view('hunter'), red = f.view('red');
  assert.equal(hunter.sniff, null); assert.equal(hunter.sniffKeep, undefined);
  assert.equal(JSON.stringify(hunter).includes('"sniffKeep"'), false);
  assert.equal(JSON.stringify(hunter).includes('[5,1]'), false);
  assert.equal(red.sniff, null); assert.deepEqual(red.sniffKeep.p, [5, 1]);
});
ok('ostrich phones never get or draw sniff outlines; the vulture still does', () => {
  const g = fresh();
  assert.ok(B.vultureFly(g, [5, 3]));
  const room = { g, players: { blue: {}, red: {} }, code: 'OST' };
  const o2 = S.view(room, 'blue'), v2 = S.view(room, 'red');
  assert.equal(o2.sniff.yes, true, '2-player ostrich still gets the yes');
  assert.ok(!Object.prototype.hasOwnProperty.call(o2.sniff, 'p'));
  assert.equal(o2.sniffKeep, null);
  assert.equal(B.outlineSniff(o2), null);
  assert.deepEqual(B.outlineSniff(v2).p, [5, 3], '2-player vulture keeps the outlines');

  const found = fresh();
  assert.ok(B.vultureFly(found, [6, 2]));
  assert.equal(found.marks['6,2'], 'spotted');
  const of = S.view({ g: found, players: { blue: {}, red: {} }, code: 'FND' }, 'blue');
  assert.equal(of.sniff.yes, true, 'a find still tells the ostrich yes');
  assert.equal(of.sniff.found, true, 'a find is marked so the found line can still be said');
  assert.ok(!Object.prototype.hasOwnProperty.call(of.sniff, 'p'));
  assert.equal(B.outlineSniff(of), null);
  assert.equal(B.outlineSniff(S.view({ g: found, players: { blue: {}, red: {} }, code: 'FND' }, 'red')), null, 'a find draws no neighborhood on either phone');

  const f3 = make(S, '3p');
  f3.g.turn = 'red'; f3.g.vulture = [3, 1];
  assert.ok(T.vultureFly3(f3.g, [3, 2]));
  assert.equal(f3.g.sniff.yes, true);
  assert.notEqual(f3.g.marks[B.key(f3.g.vulture)], 'spotted');
  const o3 = f3.view('blue'), v3 = f3.view('red'), h3 = f3.view('hunter');
  assert.equal(o3.sniff.yes, true, '3-player ostrich still gets the yes');
  assert.ok(!Object.prototype.hasOwnProperty.call(o3.sniff, 'p'));
  assert.equal(o3.sniffKeep, null);
  assert.equal(B.outlineSniff(o3), null);
  assert.ok(B.outlineSniff(v3) && B.outlineSniff(v3).yes, '3-player vulture keeps the outlines');
  assert.equal(h3.sniff, null);
  assert.equal(B.outlineSniff(h3), null);

  for (const mode of ['5p', '2v2']) {
    const f = make(S, '5p');
    if (mode === '2v2') { f.g.n = 4; f.g.h = null; f.g.order = f.g.order.filter(x => x !== 'hunter'); }
    f.g.turn = 'v1'; f.g.b.v1.pos = [3, 1];
    assert.ok(TT.vultureFly(f.g, 'v1', [3, 2]), mode + ' yes landing');
    assert.equal(f.g.sniffs.v1.yes, true);
    for (const seat of ['o1', 'o2']) {
      const v = f.view(seat);
      assert.equal(v.sniff, null, mode + ' ' + seat + ' is not sent a live sniff');
      assert.equal(v.sniffKeep, null, mode + ' ' + seat + ' is not sent sniffKeep');
      assert.equal(B.outlineSniff(v), null, mode + ' ' + seat + ' draws no outlines');
    }
    const vult = f.view('v1');
    assert.ok(B.outlineSniff(vult) && B.outlineSniff(vult).yes, mode + ' vulture keeps the outlines');
    if (mode === '5p') {
      assert.equal(f.view('hunter').sniff, null);
      assert.equal(B.outlineSniff(f.view('hunter')), null);
    }
  }
});
S.close();
console.log(n + ' playtest visual checks');
process.exit(0);
