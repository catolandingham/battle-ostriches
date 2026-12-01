// The EGGS room (Brian, 2026-11-30) and safe random room codes.
// EGGS: every game in a room whose code is EGGS gives both hunters the vulture's egg sense (last landing only, like the vulture), only in their own view.
// A stone on a buried badger brings it up and moves it (already the rule in every hunter mode; checked here in normal and EGGS games).
// Codes: a random code is never EGGS and never a rude word (forwards, backwards, look-alike letters).
process.env.PORT = 3987; process.env.BO_NOSTORE = '1'; delete process.env.BO_HUNTER_EGGS;
const assert = require('assert'), WS = require('ws');
const B = require('./game.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js'), ES = require('./eggsense.js'), CODES = require('./codes.js');
const server = require('./server.js');
let passed = 0; const ok = s => { passed++; console.log('ok ' + s); };
const K = B.key, fakeWs = { readyState: 3, send() {} };

// --- codes ---
{ // the filter itself
  for (const c of ['FUCK', 'fuck', 'KCUF', 'FVCK', 'FUKK', 'PHUK', 'SHLT', 'SHYT', 'TLHS', 'XASS', 'SSAX', 'DLCK', 'CQCK', 'PQRN', 'CUNT', 'KUNT', 'TNUC', 'SLUT', 'TWAT', 'NAZY', 'F4G5', 'SH1T', '5H1T', 'B00B', 'C0CK', 'EGGS', 'eggs'])
    assert.equal(CODES.blocked(c), true, c + ' must be blocked');
  for (const c of ['ABCD', 'PLAY', 'BEAR', 'MNPQ', 'WXYZ', 'HJKM', 'GRUB', 'DUCK', 'FERN']) assert.equal(CODES.blocked(c), false, c + ' is a fine code');
  ok('the code filter catches rude words, backwards spellings and look-alike letters, and EGGS, and lets ordinary codes through');
}
{ // 100,000 random codes, checked against the list by a separate simple reader
  const LIKE = { L: 'I', J: 'I', Y: 'I', '1': 'I', V: 'U', Q: 'O', D: 'O', '0': 'O', K: 'C', Z: 'S', '5': 'S', '3': 'E', '4': 'A', '7': 'T', '8': 'B' };
  const forms = s => { let out = ['']; for (const ch of s) { const alts = [ch].concat(LIKE[ch] ? [LIKE[ch]] : []).concat(ch === 'C' ? ['K'] : ch === 'S' ? ['Z'] : ch === 'O' ? ['Q'] : []); out = out.flatMap(o => alts.map(a => o + a)); } return out; };
  const seen = new Set();
  for (let i = 0; i < 100000; i++) { const c = CODES.randomCode(); seen.add(c);
    assert.match(c, /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/); assert.notEqual(c, 'EGGS');
    for (const f of forms(c).concat(forms([...c].reverse().join('')))) for (const w of CODES.BLOCK) if (f.includes(w)) assert.fail(`random code ${c} reads as ${w}`); }
  assert.ok(seen.size > 50000, 'codes still vary');
  ok('100,000 random codes: none is EGGS and none holds a word on the list');
}
{ // a random source that only ever spells EGGS never gets EGGS out of the generator
  const seq = 'EGGS'.split('').map(ch => (CODES.ALPHA.indexOf(ch) + .5) / CODES.ALPHA.length); let i = 0;
  assert.throws(() => CODES.randomCode(() => false, () => seq[i++ % 4]), /no free room code/);
  ok('the generator refuses EGGS even when the dice spell it');
}

// --- the EGGS switch on games (no network) ---
{ const off = server.create3({ role: 'hunter', kind: 'badger', bots: ['blue', 'red'] }, fakeWs).room;
  assert.notEqual(off.code, 'EGGS'); assert.equal(off.g.cfg.hunterEggs, 'off'); assert.equal(ES.on(off.g), false);
  const r = { code: 'eggs', g: T.newGame3('hyena') }; ES.armRoom(r); assert.equal(r.g.cfg.hunterEggs, 'sense'); assert.equal(B.CONFIG.hunterEggs, 'off', 'the shared rules are not changed');
  const n = { code: 'ABCD', g: T.newGame3('hyena') }; ES.armRoom(n); assert.equal(n.g.cfg.hunterEggs, 'off');
  ok('EGGS (any case) turns the variant on for that game only; other codes and the shared rules stay off');
}
// play a hunter next to an egg in each mode and check who sees what
function placeEggs3(g) { for (const p of [[2, 1], [6, 5], [2, 5]]) B.placeEgg(g, p); }
function check3(code, on) {
  const made = server.create3({ role: 'hunter', kind: 'badger', bots: ['blue', 'red'] }, fakeWs), room = made.room; room.code = code; ES.armRoom(room);
  const g = room.g; placeEggs3(g); T.placeOstrich3(g, [6, 5]); g.three.h = [0, 3];
  g.turn = 'hunter'; T.hunterMove(g, [1, 2]); // next to the egg at 2,1
  const hv = server.view3(room, 'hunter'), bv = server.view3(room, 'blue'), rv = server.view3(room, 'red');
  if (!on) { assert.equal(hv.hunterEggs, undefined); assert.equal(g.three.eggSniff, undefined); return room; }
  assert.deepEqual(hv.hunterEggs.sniff, { p: [1, 2], yes: true, round: g.round }); assert.equal(hv.hunterEggs.outlines.length, 1);
  for (const v of [bv, rv]) { assert.equal(v.hunterEggs, undefined); assert.ok(!JSON.stringify(v).includes('eggSniff') && !JSON.stringify(v).includes('eggMem')); }
  // like the vulture: walk away to a square with no egg nearby, the outline goes; stand on an egg: found, no neighborhood
  g.turn = 'hunter'; T.hunterMove(g, [3, 3]);
  assert.equal(server.view3(room, 'hunter').hunterEggs.outlines.length, 0, 'a new landing replaces the last outline');
  g.turn = 'hunter'; T.hunterMove(g, [2, 5]);
  const hv2 = server.view3(room, 'hunter'); assert.equal(hv2.hunterEggs.outlines.length, 0); assert.deepEqual(hv2.hunterEggs.found, [[2, 5]]);
  assert.ok(!Object.values(server.view3(room, 'red').marks).includes('spotted') || g.marks['2,5'] !== 'spotted', 'a hunter find is not a public found mark');
  return room;
}
{ check3('ABCD', false); const room = check3('EGGS', true);
  room.g.phase = 'over'; server.act3(room, 'hunter', { a: 'rematch' }); assert.equal(room.g.cfg.hunterEggs, 'sense', 'a rematch in EGGS keeps the variant');
  ok('3 players: hunter egg sense only in EGGS, only in the hunter\'s own view, last landing only; rematch keeps it'); }
{ for (const code of ['ABCD', 'EGGS']) {
    const room = server.createH({ role: 'badger', bots: ['blue', 'red', 'hyena'] }, fakeWs).room; room.code = code; ES.armRoom(room);
    const g = room.g; for (const p of [[2, 1], [6, 5], [2, 5]]) B.placeEgg(g, p); H.placeOstrichH(g, [6, 5]);
    g.hunt.hs.hyena.p = [1, 2]; g.hunt.hs.badger.p = [5, 4]; g.turn = 'hyena'; H.hunterStay(g); g.turn = 'badger'; H.hunterStay(g); // both stay: each senses from its own square
    const hy = server.viewH(room, 'hyena'), bd = server.viewH(room, 'badger'), bl = server.viewH(room, 'blue'), rd = server.viewH(room, 'red');
    if (code === 'ABCD') { for (const v of [hy, bd]) assert.equal(v.hunterEggs, undefined); continue; }
    assert.deepEqual(hy.hunterEggs.sniff.p, [1, 2]); assert.deepEqual(bd.hunterEggs.sniff.p, [5, 4]); // each hunter gets only its own
    for (const v of [bl, rd]) assert.equal(v.hunterEggs, undefined);
    room.g.phase = 'over'; server.actH(room, 'blue', { a: 'rematch' }); assert.equal(room.g.cfg.hunterEggs, 'sense'); }
  ok('Hunters mode: both hyena and badger sense eggs in EGGS, each only in its own view; off for other codes; rematch keeps it'); }
{ for (const code of ['ABCD', 'EGGS']) {
    const room = server.createT({ team: 5, role: 'hunter', kind: 'hyena', bots: ['v1', 'o1', 'v2', 'o2'] }, fakeWs).room; room.code = code; ES.armRoom(room);
    const g = room.g; for (let i = 0; i < 20 && g.phase === 'setup'; i++) for (const s of TT.OS) { if (TT.setupStep(g, s) !== 'done') { const m = require('./teamai.js').setup(g, s); TT.place(g, s, m.p); } }
    const e = TT.alive(g)[0], near = [Math.min(8, e.pos[0] + 1), e.pos[1]]; g.h.p = near; g.turn = 'hunter'; g.h.pounce = false; TT.hunterStay(g);
    const hv = server.viewT(room, 'hunter');
    if (code === 'ABCD') { assert.equal(hv.hunterEggs, undefined); continue; }
    assert.equal(hv.hunterEggs.sniff.yes, true); for (const s of ['v1', 'o1', 'v2', 'o2']) assert.equal(server.viewT(room, s).hunterEggs, undefined); }
  ok('5 players: the hunter senses eggs only in EGGS, and no bird sees it'); }

// --- a stone on a buried badger brings it up and moves it (every hunter mode, normal and EGGS) ---
for (const variant of ['off', 'sense', 'memory']) {
  const cfg = Object.assign({}, B.CONFIG, { hunterEggs: variant });
  { const g = T.newGame3('badger', cfg, [4, 4]); placeEggs3(g); T.placeOstrich3(g, [6, 5]); const t = g.three; t.burrowed = true; t.dig = 2;
    g.vulture = [4, 3]; g.stones = 1; g.turn = 'red'; assert.ok(T.vultureThrow3(g, [4, 4])); assert.equal(t.burrowed, false); assert.notEqual(K(t.h), '4,4'); }
  { const g = H.newHunt(cfg, [[0, 0], [4, 4]]); for (const p of [[2, 1], [6, 5], [2, 5]]) B.placeEgg(g, p); H.placeOstrichH(g, [6, 5]); const x = g.hunt.hs.badger; x.burrowed = true; x.dig = 2;
    g.vulture = [4, 3]; g.stones = 1; g.turn = 'red'; assert.ok(H.vultureThrowH(g, [4, 4])); assert.equal(x.burrowed, false); assert.notEqual(K(x.p), '4,4'); }
  { const g = TT.newTeam(5, 'badger', cfg, [4, 4]); for (let i = 0; i < 20 && g.phase === 'setup'; i++) for (const s of TT.OS) { if (TT.setupStep(g, s) !== 'done') { const m = require('./teamai.js').setup(g, s); TT.place(g, s, m.p); } }
    if (TT.eggAt(g, [4, 4])) TT.eggAt(g, [4, 4]).alive = false; g.h.p = [4, 4]; g.h.burrowed = true; g.h.dig = 2; g.marks = {};
    g.b.v1.pos = [4, 3]; for (const s of ['o1', 'o2', 'v2']) if (D(g.b[s].pos, [4, 4]) <= 1) g.b[s].pos = [0, s === 'o1' ? 0 : s === 'o2' ? 6 : 3];
    g.b.v1.stones = 1; g.turn = 'v1'; assert.ok(TT.vultureThrow(g, 'v1', [4, 4])); assert.equal(g.h.burrowed, false); assert.notEqual(K(g.h.p), '4,4'); }
}
function D(a, b) { return B.dist(a, b); }
ok('a stone on a buried badger brings it up and moves it in 3 players, Hunters and 5 players, in normal and EGGS games');

// --- entering EGGS in the join box opens the room (any case); a second phone joins it ---
const conn = () => new Promise(res => { const w = new WS('ws://localhost:3987/ws'); const q = []; w.on('message', d => q.push(JSON.parse(d.toString()))); w.on('open', () => res({ w, q, send: o => w.send(JSON.stringify(o)) })); });
const wait = (c, f, ms = 4000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { const m = c.q.find(f); if (m) { clearInterval(i); res(m); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error('timeout ' + JSON.stringify(c.q.slice(-3)))); } }, 20); });
(async () => {
  const x = await conn(); x.send({ t: 'join', code: 'ZZZY' }); const err = await wait(x, m => m.t === 'error'); assert.match(err.msg, /No game with that code/);
  const a = await conn(); a.send({ t: 'join', code: 'eggs' }); const aj = await wait(a, m => m.t === 'joined');
  assert.equal(aj.code, 'EGGS'); assert.equal(aj.lobby, true); const room = server.rooms.get('EGGS'); assert.ok(room && room.lobby); assert.ok(room.humans[0].host);
  const b = await conn(); b.send({ t: 'join', code: 'Eggs' }); const bj = await wait(b, m => m.t === 'joined'); assert.equal(bj.code, 'EGGS'); assert.equal(room.humans.length, 2);
  a.send({ t: 'lobby', a: 'bots', n: 1 }); a.send({ t: 'lobby', a: 'role', role: 'hunter', kind: 'badger' }); b.send({ t: 'lobby', a: 'role', role: 'blue' });
  await new Promise(r => setTimeout(r, 300)); a.send({ t: 'lobby', a: 'start' });
  await wait(a, m => m.t === 'state' && !m.lobby);
  assert.equal(room.g.cfg.hunterEggs, 'sense'); assert.ok(room.g.three, '3 players started');
  ok('typing EGGS (any case) in the join box opens the EGGS room, a second phone joins it, and its game has the variant on');
  console.log(`testeggsvariant: ${passed} passed`); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
