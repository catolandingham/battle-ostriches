// A room saved before 2026-12-23 has none of the older-outline fields. A restart loads it in the middle of a game, so nothing may throw, and from then on its
// outlines go as in a fresh game. Loaded the way the server does it: a store file and a real join. Every game kind with a vulture. node testprevsaved.js
const fs = require('fs'), os = require('os'), path = require('path'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bo-prevsaved-'));
process.env.PORT = '0'; delete process.env.BO_NOSTORE; delete process.env.REDIS_URL; process.env.BO_STORE = path.join(DIR, 'rooms.json'); process.env.BO_BOTMS = process.env.BO_CLOCKMS = '9000000';
const assert = require('assert'), WS = require('ws'), S = require('./server.js'), ST = require('./store.js'), B = require('./game.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js');
let n = 0, failed = 0; const ok = async (name, f) => { try { await f(); n++; console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, '->', String(e.message).split('\n')[0]); } };
const copy = x => JSON.parse(JSON.stringify(x)), at = o => o ? o.p.join() : null;
const strip = g => { for (const k of ['sniffOld', 'sniffOlds', 'midLanding']) delete g[k]; return g; }; // what this change added to a game
const seats = names => Object.fromEntries(names.map(s => [s, { token: 'tok-' + s }]));
const bird = (names, extra, mk, place, M) => ({ v: 'red', o: 'blue', extra, names, place: (g, s, p) => { if (s === 'red') g.vulture = p.slice(); else g.ostrich = p.slice(); }, end: B.endRound, ...M,
  mk: () => { const g = mk(); for (const p of [[2, 1], [6, 1], [2, 5]]) assert(B.placeEgg(g, p)); assert(place(g, [0, 3])); return g; } });
const team = size => ({ v: 'v1', o: 'o1', extra: { team: true, n: size }, names: size === 5 ? ['v1', 'o1', 'v2', 'o2', 'hunter'] : ['v1', 'o1', 'v2', 'o2'], place: (g, s, p) => { g.b[s].pos = p.slice(); }, end: TT.endRound, view: S.viewT, timeout: TT.timeout,
  fly: (g, p) => TT.vultureFly(g, 'v1', p), kick: (g, p) => TT.ostrichAct(g, 'o1', 'kick', p), carry: (g, p) => TT.ostrichAct(g, 'o1', 'carry', p),
  mk: () => { const g = TT.newTeam(size, size === 5 ? 'hyena' : null, undefined, [8, 3]); for (const [s, l] of [['o1', [[2, 1], [2, 3], [1, 1]]], ['o2', [[6, 1], [6, 3], [7, 1]]]]) for (const p of l) assert(TT.place(g, s, p)); g.b.v1.pos = [4, 5]; g.b.v2.pos = [0, 6]; g.b.o1.pos = [0, 0]; g.b.o2.pos = [8, 0]; return g; } });
const KINDS = {
  '2 players': bird(['blue', 'red'], {}, () => B.newGame(), B.placeOstrich, { view: S.view, timeout: B.timeout, fly: B.vultureFly, kick: B.ostrichKick, carry: (g, p) => B.ostrichStep(g, p, true) }),
  '3 players': bird(['blue', 'red', 'hunter'], { three: true }, () => T.newGame3('hyena', undefined, [8, 6]), T.placeOstrich3, { view: S.view3, timeout: T.timeout, fly: T.vultureFly3, kick: (g, p) => T.ostrichAct3(g, 'kick', p), carry: (g, p) => T.ostrichAct3(g, 'carry', p) }),
  'Hunters': bird(['blue', 'red', 'hyena', 'badger'], { hunt: true }, () => H.newHunt(undefined, [[8, 6], [0, 6]]), H.placeOstrichH, { view: S.viewH, timeout: H.timeout, fly: H.vultureFlyH, kick: (g, p) => H.ostrichActH(g, 'kick', p), carry: (g, p) => H.ostrichActH(g, 'carry', p) }),
  '2 vs 2': team(4), '5 players': team(5),
};
const land = (M, g, p, from) => { g.turn = M.v; M.place(g, M.v, from); assert(M.fly(g, p), 'fly ' + p); };
const STEPS = {
  'a landing': (M, g) => land(M, g, [5, 1], [5, 3]),
  'a kick': (M, g) => { M.place(g, M.v, [3, 2]); M.place(g, M.o, [2, 2]); g.turn = M.o; assert(M.kick(g, [3, 2]), 'kick'); },
  'a pick-up it sees': (M, g) => { M.place(g, M.v, [3, 2]); M.place(g, M.o, [2, 1]); g.turn = M.o; assert(M.carry(g, [1, 2]), 'lift'); },
  'a timeout': (M, g) => { g.turn = M.v; assert(M.timeout(g)); g.turn = M.o; assert(M.timeout(g)); },
  'a round end': (M, g) => { for (const e of g.eggs) if (e.id !== g.eggs[1].id) e.lastWarm = g.round - g.cfg.warmth; M.end(g); },
};
const start = M => { const g = M.mk(); g.round = 5; g.hungerLeft = 12; g.eggs.forEach(e => { e.lastWarm = 5; }); land(M, g, [3, 2], [3, 4]); return g; };
const seen = (M, room, g) => { const v = M.view({ ...room, g }, M.v); return at(B.outlineSniff(v)) + ' / ' + at(B.olderSniff(v)); };
(async () => {
  if (!S.listening) await new Promise(r => S.once('listening', r)); const url = 'ws://localhost:' + S.address().port + '/ws', file = {}, codes = {}; let i = 0;
  for (const [name, M] of Object.entries(KINDS)) { const code = 'QQQ' + 'ABCDE'[i++]; codes[name] = code; file[code] = JSON.parse(ST.pack({ code, ...M.extra, g: strip(start(M)), players: seats(M.names), bots: [], settings: {}, mem: {}, touched: Date.now() })); }
  fs.writeFileSync(process.env.BO_STORE, JSON.stringify(file));
  for (const [name, M] of Object.entries(KINDS)) {
    const saved = file[codes[name]]; let room = null;
    await ok(name + ': an old room loads on a join, and its outlines show as before', async () => {
      const w = new WS(url), got = await new Promise((res, rej) => { setTimeout(() => rej(new Error('no state')), 4000).unref(); w.on('message', d => { const m = JSON.parse(d); if (m.t === 'state' || m.t === 'error') res(m); }); w.on('open', () => w.send(JSON.stringify({ t: 'join', code: codes[name], token: 'tok-' + M.v }))); });
      w.close(); assert.equal(got.t, 'state', got.msg); room = S.rooms.get(codes[name]); assert.equal(seen(M, room, room.g), '3,2 / null');
      assert.ok(M.extra.team ? room.g.sniffOlds && typeof room.g.sniffOlds === 'object' : room.g.sniffOld === null, 'the load gives the new field its default'); });
    for (const [step, run] of Object.entries(STEPS)) for (const [how, from] of [['loaded', () => room.g], ['with no default at all', () => saved.g]]) await ok(name + ', ' + how + ': ' + step, () => {
      const g = copy(from()), fresh = start(M); run(M, g); run(M, fresh); assert.equal(seen(M, saved, g), seen(M, saved, fresh)); });
    await ok(name + ': the whole run, one after the other, goes as in a fresh game', () => { const g = copy(room.g), fresh = start(M), a = [], b = [];
      for (const s of ['a timeout', 'a landing', 'a kick', 'a landing', 'a pick-up it sees', 'a round end']) { STEPS[s](M, g); a.push(seen(M, saved, g)); STEPS[s](M, fresh); b.push(seen(M, saved, fresh)); } assert.deepEqual(a, b); });
    await ok(name + ': a view without the new field draws the last landing only', () => { const g = copy(room.g); STEPS['a landing'](M, g); const v = M.view({ ...saved, g }, M.v); assert.ok(v.sniffOld); delete v.sniffOld;
      assert.equal(at(B.outlineSniff(v)), '5,1'); assert.equal(B.olderSniff(v), null); assert.equal(B.inOlder(v, 2, 1), false); });
  }
  fs.rmSync(DIR, { recursive: true, force: true }); console.log(failed ? `FAIL testprevsaved: ${failed} of ${n + failed}` : `PASS testprevsaved (${n} checks)`); process.exit(failed ? 1 : 0);
})();
