// An egg that is gone (cold or broken) must stop drawing "Egg may be here." outlines on the vulture's phone, in every mode.
// The outlines are a memory of the last landing, so an egg that only moved away keeps them; an egg that is gone drops them.
// node testcoldsniff.js
process.env.PORT = '0'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000';
const assert = require('assert'), B = require('./game.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js'), S = require('./server.js');
let n = 0, failed = 0; const ok = (name, f) => { try { f(); n++; console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, '->', e.message); } };
const key = p => p[0] + ',' + p[1];
const cold = (g, e) => { e.lastWarm = g.round - g.cfg.warmth; };      // goes cold when this round ends
const outlines = v => B.outlineSniff(v);                                // what the vulture phone draws
// The vulture's own phone (server view) in each mode.
const classicView = g => S.view({ g, code: 'T', players: {}, settings: {} }, 'red');

function classic(eggs) {
  const g = B.newGame(); for (const p of eggs) assert(B.placeEgg(g, p));
  B.placeOstrich(g, [1, 1]); g.vulture = [4, 2]; g.turn = 'red'; g.round = 5; g.eggs.forEach(e => e.lastWarm = 5);
  return g;
}
const finishRound = g => { g.turn = 'blue'; g.hungerLeft = 9; B.endRound(g); };
for (const mode of ['2p', '3p', 'Hunters']) {
  const fly = (g, p) => mode === '3p' ? T.vultureFly3(g, p) : mode === 'Hunters' ? H.vultureFlyH(g, p) : B.vultureFly(g, p);
  const mk = eggs => {
    const g = mode === '3p' ? T.newGame3('hyena', undefined, [0, 3]) : mode === 'Hunters' ? H.newHunt(undefined, [[0, 3], [8, 3]]) : B.newGame();
    for (const p of eggs) assert(B.placeEgg(g, p));
    if (mode === '3p') T.placeOstrich3(g, [1, 1]); else if (mode === 'Hunters') H.placeOstrichH(g, [1, 1]); else B.placeOstrich(g, [1, 1]);
    g.vulture = [4, 2]; g.turn = 'red'; g.round = 5; g.eggs.forEach(e => e.lastWarm = 5);
    return g;
  };
  const view = g => ({ phase: g.phase, sniff: g.sniff, sniffKeep: g.sniffKeep, vulture: g.vulture, marks: B.visible(g).marks });
  ok(mode + ': the only egg near the landing goes cold, so its outlines are gone the moment it does', () => {
    const g = mk([[6, 2], [2, 5], [1, 5]]); assert(fly(g, [5, 2]));
    assert.ok(outlines(view(g)), 'sniffed: outlines are drawn');
    cold(g, g.eggs[0]); B.endRound(g);
    assert.equal(g.eggs[0].alive, false); assert.equal(g.eggs[1].alive, true);
    assert.equal(outlines(view(g)), null, 'that egg is cold, so no outlines');
    assert.equal(g.sniffKeep, null);
  });
  ok(mode + ': another egg was near the landing too, so the outlines stay when only one goes cold', () => {
    const g = mk([[6, 2], [6, 3], [2, 5]]); assert(fly(g, [5, 2]));
    cold(g, g.eggs[0]); B.endRound(g);
    assert.equal(g.eggs[0].alive, false); assert.equal(g.eggs[1].alive, true);
    assert.ok(outlines(view(g)), 'an egg that was sniffed is still alive');
  });
  ok(mode + ': an egg carried off keeps the outlines (a memory of the sense) until it is gone, then they drop', () => {
    const g = mk([[6, 2], [2, 5], [1, 5]]); assert(fly(g, [5, 2]));
    g.eggs[0].pos = [8, 5];                      // the ostrich moved it far away
    B.endRound(g); assert.ok(outlines(view(g)), 'still alive: outlines stay');
    cold(g, g.eggs[0]); B.endRound(g); assert.equal(outlines(view(g)), null, 'now it is cold: they drop');
  });
  ok(mode + ': a stone that breaks the sniffed egg clears the outlines kept from the landing', () => {
    const g = mk([[6, 2], [2, 5], [1, 5]]); assert(fly(g, [5, 2]));
    g.turn = 'blue'; B.endRound(g); g.turn = 'red';           // a later round: the vulture throws instead of landing
    assert.ok(outlines(view(g)), 'outlines kept into the next round');
    const r = mode === '3p' ? T.vultureThrow3(g, [6, 2]) : mode === 'Hunters' ? H.vultureThrowH(g, [6, 2]) : B.vultureThrow(g, [6, 2]);
    assert.equal(r, 'hit'); assert.equal(g.eggs[0].alive, false);
    assert.equal(outlines(view(g)), null, 'the egg is broken, so no outlines');
  });
  ok(mode + ': an egg already cold before the landing is not sniffed and draws nothing', () => {
    const g = mk([[6, 2], [2, 5], [1, 5]]); cold(g, g.eggs[0]); B.endRound(g); assert.equal(g.eggs[0].alive, false);
    g.turn = 'red'; assert(fly(g, [5, 2]));
    assert.equal(g.lastAction.smell, false); assert.equal(outlines(view(g)), null); assert.equal(g.sniff.yes, false);
  });
  ok(mode + ': a found egg that then goes cold leaves no sniff behind', () => {
    const g = mk([[6, 2], [2, 5], [1, 5]]); assert(fly(g, [6, 2])); assert.equal(g.marks['6,2'], 'spotted');
    cold(g, g.eggs[0]); B.endRound(g);
    assert.equal(g.marks['6,2'], undefined); assert.equal(outlines(view(g)), null); assert.ok(!(g.sniff && g.sniff.yes));
  });
  ok(mode + ': a found egg that is carried off does not start drawing may-be-here outlines', () => {
    const g = mk([[6, 2], [2, 5], [1, 5]]); assert(fly(g, [6, 2])); assert.equal(g.marks['6,2'], 'spotted');
    assert.equal(outlines(view(g)), null, 'a find draws the egg, not a neighborhood');
    delete g.marks['6,2']; g.eggs[0].pos = [1, 1];           // the ostrich carried it away
    assert.equal(outlines(view(g)), null, 'still a find in memory: no neighborhood appears');
    assert.equal(g.sniffKeep, null);
  });
}
ok('2 players: the vulture phone itself (server view) gets no outlines once the egg is cold, and no ids leak', () => {
  const g = classic([[6, 2], [2, 5], [1, 5]]); B.vultureFly(g, [5, 2]);
  assert.ok(classicView(g).sniffKeep, 'before: the phone is sent the kept outlines');
  cold(g, g.eggs[0]); finishRound(g);
  const v = classicView(g); assert.equal(v.sniffKeep, null); assert.ok(!v.sniff || !v.sniff.yes); assert.equal(outlines(v), null);
  assert.ok(!JSON.stringify(v).includes('sniffIds'), 'the helper list stays on the server');
});
// 2v2 and 5 players: each vulture has its own sniff, and a teammate's sniff is shown on the board too.
for (const np of [4, 5]) {
  const ready = () => { const g = TT.newTeam(np, 'hyena', undefined, [8, 3]);
    for (const p of [[2, 1], [2, 3]]) assert.ok(TT.place(g, 'o1', p)); assert.ok(TT.place(g, 'o1', [1, 1]));
    for (const p of [[6, 1], [6, 3]]) assert.ok(TT.place(g, 'o2', p)); assert.ok(TT.place(g, 'o2', [7, 1]));
    g.eggs.forEach(e => e.lastWarm = 0); return g; };
  const view = (g, s) => ({ phase: g.phase, sniff: g.sniffs[s], sniffKeep: g.sniffKeeps[s], vulture: g.b[s].pos, marks: B.visible(g).marks });
  ok(np + ' players: an egg that goes cold drops the sniff of both vultures, but a sniff of living eggs stays', () => {
    const g = ready(); assert.ok(TT.vultureFly(g, 'v1', [3, 2])); TT.timeout(g); assert.ok(TT.vultureFly(g, 'v2', [5, 2]));
    assert.ok(outlines(view(g, 'v1')) && outlines(view(g, 'v2')));
    g.eggs[0].lastWarm = g.eggs[1].lastWarm = g.round;  // (2,1) and (2,3) stay warm...
    g.eggs[2].lastWarm = g.eggs[3].lastWarm = g.round - g.cfg.warmth; // ...(6,1) and (6,3) go cold
    TT.endRound(g);
    assert.equal(g.eggs[2].alive, false); assert.equal(g.eggs[0].alive, true);
    assert.equal(outlines(view(g, 'v2')), null, 'v2 sniffed only the cold eggs');
    assert.ok(outlines(view(g, 'v1')), 'v1 sniffed eggs that are still alive');
    assert.ok(!g.sniffs.v2 || !g.sniffs.v2.yes, 'the teammate board mark (mateSniff) is gone too');
  });
  ok(np + ' players: a stone that breaks the sniffed egg clears the kept outline', () => {
    const g = ready(); assert.ok(TT.vultureFly(g, 'v1', [6, 0])); assert.ok(outlines(view(g, 'v1')));   // only the egg at 6,1 is near 6,0
    while (g.turn !== 'v1') TT.timeout(g);   // a whole round later it is v1's turn again, kept outline still drawn
    assert.equal(g.turn, 'v1'); assert.ok(outlines(view(g, 'v1'))); g.b.v1.stones = 1;
    assert.equal(TT.vultureThrow(g, 'v1', [6, 1]), 'hit');
    assert.equal(g.eggs.find(e => key(e.pos) === '6,1').alive, false);
    assert.equal(outlines(view(g, 'v1')), null);
  });
  ok(np + ' players: a found egg that is carried off does not start drawing may-be-here outlines', () => {
    const g = ready(); assert.ok(TT.vultureFly(g, 'v1', [6, 1])); assert.equal(g.marks['6,1'], 'spotted');
    assert.equal(outlines(view(g, 'v1')), null, 'a find draws the egg, not a neighborhood');
    delete g.marks['6,1']; g.eggs.find(e => key(e.pos) === '6,1').pos = [7, 1];
    assert.equal(outlines(view(g, 'v1')), null, 'still a find in memory: no neighborhood appears');
    assert.equal(g.sniffKeeps.v1, null);
  });
}
S.close(); console.log(failed ? failed + ' FAILED, ' + n + ' passed' : 'PASS testcoldsniff (' + n + ')'); process.exit(failed ? 1 : 0);
