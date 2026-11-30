// A cartoon for a stone, a kick, or a hunter shove plays on every phone.
// The board slide and landing squares go only to phones already allowed to see those squares.
const assert = require('assert');
process.env.PORT = process.env.PORT || '0';
process.env.BO_NOSTORE = '1';
const S = require('./server.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js'), B = require('./game.js');
const PUSH = require('./public/push-motion.js');
const SUR = require('./public/surprise.js');
const C = require('./public/cutaways.js');
const valid = p => Array.isArray(p) && p[0] >= 0 && p[1] >= 0;
const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

function fillPlayers(room, seats) {
  room.bots = [];
  for (const s of seats) room.players[s] = { ws: null, token: s };
  return room;
}
function eyeOf(v, seat) {
  if (seat === 'hunter' || seat === 'hyena' || seat === 'badger') return v.hunter || null;
  return v.role === 'blue' ? v.ostrich : v.vulture;
}
function validPts(points) { return (points || []).filter(valid); }
function noHunterOnBoard(v, kind) {
  const h = v.h3 || {};
  if (h.hunters) return !h.hunters.some(x => x.kind === kind && valid(x.p) && !x.burrowed);
  return h.hunter == null;
}

function setup3Stone(eggs) {
  const room = fillPlayers(S.create3({ role: 'blue', bots: ['red', 'hunter'], kind: 'badger' }, null).room, ['blue', 'red', 'hunter']);
  const g = T.newGame3('badger', undefined, [5, 3]);
  for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p);
  T.placeOstrich3(g, [0, 0]);
  g.vulture = [4, 3]; g.turn = 'red'; g.phase = 'play'; g.stones = 1;
  g.three.h = [5, 3]; g.three.burrowed = true; g.three.dig = 2;
  if (eggs) g.cfg = Object.assign({}, g.cfg, { hunterEggs: 'memory' });
  room.g = g;
  return { room, g, seats: ['blue', 'red', 'hunter'], view: s => S.view3(room, s), act: () => T.vultureThrow3(g, [5, 3]), far: ['blue'], own: 'hunter', actor: 'red', kind: 'badger' };
}
function setupHStone() {
  const room = fillPlayers(S.createH({ role: 'badger', bots: ['blue', 'red', 'hyena'] }, null).room, ['blue', 'red', 'hyena', 'badger']);
  const g = H.newHunt(undefined, [[5, 3], [0, 6]]);
  for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p);
  H.placeOstrichH(g, [8, 0]);
  g.vulture = [4, 3]; g.turn = 'red'; g.phase = 'play'; g.stones = 1;
  g.hunt.hs.badger.p = [5, 3]; g.hunt.hs.badger.burrowed = true; g.hunt.hs.badger.dig = 2;
  g.hunt.hs.hyena.p = [0, 6];
  room.g = g;
  return { room, g, seats: ['blue', 'red', 'hyena', 'badger'], view: s => S.viewH(room, s), act: () => H.vultureThrowH(g, [5, 3]), far: ['blue', 'hyena'], own: 'badger', actor: 'red', kind: 'badger' };
}
function setup5Stone() {
  const room = fillPlayers(S.createT({ team: 5, role: 'o1', bots: ['v1', 'v2', 'o2', 'hunter'], kind: 'badger' }, null).room, ['o1', 'o2', 'v1', 'v2', 'hunter']);
  const g = TT.newTeam(5, 'badger', undefined, [5, 3]);
  g.eggs.push({ id: 0, nest: 0, pos: [2, 1], alive: true, lastWarm: 0 }, { id: 1, nest: 1, pos: [6, 1], alive: true, lastWarm: 0 });
  g.phase = 'play'; g.turn = 'v1'; g.b.v1.pos = [4, 3]; g.b.v1.stones = 1;
  g.b.v2.pos = [0, 6]; g.b.o1.pos = [0, 0]; g.b.o2.pos = [8, 0];
  g.h.p = [5, 3]; g.h.burrowed = true; g.h.dig = 2;
  room.g = g;
  return { room, g, seats: ['o1', 'o2', 'v1', 'v2', 'hunter'], view: s => S.viewT(room, s), act: () => TT.vultureThrow(g, 'v1', [5, 3]), far: ['o1', 'o2', 'v2'], own: 'hunter', actor: 'v1', kind: 'badger' };
}

function setup3Kick(eggs) {
  const room = fillPlayers(S.create3({ role: 'blue', bots: ['red', 'hunter'], kind: 'hyena' }, null).room, ['blue', 'red', 'hunter']);
  const g = T.newGame3('hyena', undefined, [4, 3]);
  for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p);
  T.placeOstrich3(g, [3, 3]);
  g.vulture = [0, 0]; g.turn = 'blue'; g.phase = 'play'; g.three.h = [4, 3];
  if (eggs) g.cfg = Object.assign({}, g.cfg, { hunterEggs: 'memory' });
  room.g = g;
  return { room, g, seats: ['blue', 'red', 'hunter'], view: s => S.view3(room, s), act: () => T.ostrichKick3(g, [4, 3]), far: ['red'], own: 'hunter', actor: 'blue', kind: 'hyena' };
}
function setupHKick() {
  const room = fillPlayers(S.createH({ role: 'blue', bots: ['red', 'hyena', 'badger'] }, null).room, ['blue', 'red', 'hyena', 'badger']);
  const g = H.newHunt(undefined, [[4, 3], [0, 6]]);
  for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p);
  H.placeOstrichH(g, [3, 3]);
  g.vulture = [0, 0]; g.turn = 'blue'; g.phase = 'play';
  g.hunt.hs.hyena.p = [4, 3]; g.hunt.hs.badger.p = [0, 6];
  room.g = g;
  return { room, g, seats: ['blue', 'red', 'hyena', 'badger'], view: s => S.viewH(room, s), act: () => H.ostrichKickH(g, [4, 3]), far: ['red', 'badger'], own: 'hyena', actor: 'blue', kind: 'hyena' };
}
function setup5Kick() {
  const room = fillPlayers(S.createT({ team: 5, role: 'o1', bots: ['v1', 'v2', 'o2', 'hunter'], kind: 'hyena' }, null).room, ['o1', 'o2', 'v1', 'v2', 'hunter']);
  const g = TT.newTeam(5, 'hyena', undefined, [4, 3]);
  g.eggs.push({ id: 0, nest: 0, pos: [2, 1], alive: true, lastWarm: 0 }, { id: 1, nest: 1, pos: [6, 1], alive: true, lastWarm: 0 });
  g.phase = 'play'; g.turn = 'o1'; g.b.o1.pos = [3, 3]; g.b.o2.pos = [0, 0];
  g.b.v1.pos = [8, 6]; g.b.v2.pos = [0, 6]; g.h.p = [4, 3];
  room.g = g;
  return { room, g, seats: ['o1', 'o2', 'v1', 'v2', 'hunter'], view: s => S.viewT(room, s), act: () => TT.ostrichKick(g, 'o1', [4, 3]), far: ['o2', 'v1', 'v2'], own: 'hunter', actor: 'o1', kind: 'hyena' };
}

function setupHShove() {
  const room = fillPlayers(S.createH({ role: 'hyena', bots: ['blue', 'red', 'badger'] }, null).room, ['blue', 'red', 'hyena', 'badger']);
  const g = H.newHunt(undefined, [[3, 3], [4, 3]]);
  for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p);
  H.placeOstrichH(g, [0, 0]);
  g.vulture = [0, 6]; g.turn = 'hyena'; g.phase = 'play';
  g.hunt.hs.hyena.p = [3, 3]; g.hunt.hs.hyena.burrowed = false; g.hunt.hs.hyena.pounce = false;
  g.hunt.hs.badger.p = [4, 3]; g.hunt.hs.badger.burrowed = false;
  room.g = g;
  return { room, g, seats: ['blue', 'red', 'hyena', 'badger'], view: s => S.viewH(room, s), act: () => H.hunterMove(g, [4, 3]), far: ['blue', 'red'], own: 'badger', actor: 'hyena', kind: 'badger' };
}

function slidesFor(v, prev, keys) {
  return PUSH.events(v, prev).filter(e => keys.includes(e.key) && validPts(e.points).length > 1);
}

function checkStone(name, f) {
  const before = Object.fromEntries(f.seats.map(s => [s, JSON.parse(JSON.stringify(f.view(s)))]));
  assert.ok(f.act(), name + ' throw');
  for (const s of f.seats) {
    const v = f.view(s), trails = (v.stoneNote && v.stoneNote.trails) || [];
    const pts = trails.flatMap(t => validPts(t.points));
    const slides = slidesFor(v, before[s], [f.kind, 'hunter', 'hyena', 'badger']);
    const scene = C.sceneFor(v, before[s]);
    assert.ok(scene, name + ' ' + s + ' still gets the cartoon');
    if (s === f.own) {
      assert.ok(pts.length > 1, name + ' the hit hunter is sent its path');
      assert.ok(slides.length, name + ' the hit hunter gets a slide');
    } else {
      const eye = eyeOf(v, s);
      for (const p of pts) assert.ok(eye && valid(eye) && dist(eye, p) <= 2, name + ' ' + s + ' was sent a square out of sight ' + JSON.stringify(p));
      if (f.far.includes(s)) {
        assert.deepEqual(pts, [], name + ' ' + s + ' is far and must not be sent the hunter path');
        assert.equal(slides.length, 0, name + ' ' + s + ' must not play the slide');
        assert.ok(noHunterOnBoard(v, f.kind), name + ' ' + s + ' board has no hunter');
      }
    }
  }
}

function checkKick(name, f) {
  const before = Object.fromEntries(f.seats.map(s => [s, JSON.parse(JSON.stringify(f.view(s)))]));
  assert.ok(f.act(), name + ' kick');
  const land = f.g.lastKick.to;
  for (const s of f.seats) {
    const v = f.view(s), pts = validPts(v.kick && v.kick.trail);
    const slides = slidesFor(v, before[s], [f.kind, v.kick && v.kick.key, 'hunter', 'hyena', 'badger']);
    const scene = C.sceneFor(v, before[s]);
    const pol = SUR.policy(v, before[s]);
    assert.ok(scene, name + ' ' + s + ' still gets the kick cartoon');
    if (s === f.own || s === f.actor) {
      assert.ok(pts.length > 1, name + ' ' + s + ' is sent the kick path');
      assert.deepEqual(v.kick.to, land, name + ' ' + s + ' is sent the landing');
      assert.ok(slides.length, name + ' ' + s + ' gets a slide');
      assert.ok(!pol.skipSlide, name + ' ' + s + ' does not skip the slide');
    } else {
      const eye = eyeOf(v, s);
      for (const p of pts) assert.ok(eye && valid(eye) && dist(eye, p) <= 2, name + ' ' + s + ' was sent a kick square out of sight ' + JSON.stringify(p));
      if (v.kick && v.kick.to) assert.ok(pts.some(p => p[0] === v.kick.to[0] && p[1] === v.kick.to[1]), name + ' ' + s + ' kick.to is a square they can see');
      if (f.far.includes(s)) {
        assert.deepEqual(pts, [], name + ' ' + s + ' is far and must not be sent the kick path');
        assert.equal(v.kick.to, null, name + ' ' + s + ' is not sent the landing');
        assert.equal(slides.length, 0, name + ' ' + s + ' must not play the kick slide');
        assert.ok(pol.skipSlide, name + ' ' + s + ' skipSlide is on');
        assert.ok(noHunterOnBoard(v, f.kind), name + ' ' + s + ' board has no hunter');
      }
    }
  }
}

function checkShove(name, f) {
  const before = Object.fromEntries(f.seats.map(s => [s, JSON.parse(JSON.stringify(f.view(s)))]));
  assert.ok(f.act(), name + ' shove');
  const land = f.g.hunt.rival.to;
  for (const s of f.seats) {
    const v = f.view(s), rv = v.h3 && v.h3.rival;
    const pts = validPts(rv && rv.trail);
    const slides = slidesFor(v, before[s], ['badger', 'hyena']);
    const scene = C.sceneFor(v, before[s]);
    assert.ok(scene, name + ' ' + s + ' still gets the shove cartoon');
    if (s === 'hyena' || s === 'badger') {
      assert.ok(pts.length > 1, name + ' ' + s + ' is sent the shove path');
      assert.deepEqual(rv.to, land, name + ' ' + s + ' is sent the landing');
      assert.ok(slides.length, name + ' ' + s + ' gets a shove slide');
    } else if (f.far.includes(s)) {
      assert.deepEqual(pts, [], name + ' ' + s + ' is far and must not be sent the shove path');
      assert.equal(rv && rv.to, null, name + ' ' + s + ' is not sent the landing');
      assert.equal(slides.length, 0, name + ' ' + s + ' must not play the shove slide');
      assert.ok(noHunterOnBoard(v, 'badger'), name + ' ' + s + ' board has no shoved badger');
    }
  }
}

checkStone('3p stone', setup3Stone(false));
checkStone('EGGS stone', setup3Stone(true));
checkStone('Hunters stone', setupHStone());
checkStone('5p stone', setup5Stone());
checkKick('3p kick', setup3Kick(false));
checkKick('EGGS kick', setup3Kick(true));
checkKick('Hunters kick', setupHKick());
checkKick('5p kick', setup5Kick());
checkShove('Hunters shove', setupHShove());

S.close && S.close();
console.log('PASS stone, kick and shove trails stay on phones already allowed to see those squares');
