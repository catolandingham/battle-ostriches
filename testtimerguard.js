// An error inside one room's timer (shot clock, computer move, saving, lobby) must not stop the server for every room. node testtimerguard.js
// Each case is a real server process with two saved rooms: BADBAD, where one rule throws, and GOODGD. The error comes from a fault put in from outside (this same
// file, loaded with --require before server.js, makes a rule throw while the room's game carries `fault`) or, in one case, from a saved room that lacks a field.
const path = require('path'), fs = require('fs');
if (process.env.BO_TG_FAULT) {
  const hit = o => { if (o && o.fault > 0) { o.fault--; throw new Error('test fault, Zebulon'); } };
  const wrap = (file, names, pick) => { const m = require(file); for (const n of names) { const was = m[n]; if (typeof was !== 'function') throw new Error('no ' + n); m[n] = function (...a) { hit(pick(a)); return was.apply(this, a); }; } };
  const first = a => a[0];
  wrap('./game.js', ['timeout', 'vultureFly'], first); wrap('./three.js', ['timeout', 'vultureFly3'], first); wrap('./team.js', ['timeout', 'vultureFly'], first); wrap('./hunt.js', ['timeout', 'vultureFlyH'], first);
  wrap('./lobby.js', ['clampBots'], a => process.env.BO_TG_LOBBY && !a[0].humans.length ? { fault: 1 } : null); // the last person was taken out
  { const ST = require('./store.js'), was = ST.save; ST.save = async room => { if (room.g) hit({ get fault() { return room.saveFault; }, set fault(n) { room.saveFault = n; } }); return was(room); }; }
} else {
  const { spawn } = require('child_process'), os = require('os'), assert = require('assert'), WS = require('ws');
  const B = require('./game.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bo-timerguard-'));
  const PORT0 = 4961, sleep = ms => new Promise(r => setTimeout(r, ms)); let n = 0, failed = 0, port = PORT0;
  const until = async (f, what, ms = 6000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(25)) { const x = f(); if (x) return x; } throw new Error('waited too long: ' + what); };
  const play = (g, place) => { for (const p of [[2, 1], [6, 1], [2, 5]]) assert(B.placeEgg(g, p)); assert(place(g, [0, 3])); g.vulture = [4, 3]; g.turn = 'red'; g.stones = 0; return g; };
  const KINDS = {
    '2 players': { v: 'red', names: ['blue', 'red'], extra: {}, g: () => play(B.newGame(), B.placeOstrich) },
    '3 players': { v: 'red', names: ['blue', 'red', 'hunter'], extra: { three: true }, g: () => play(T.newGame3('hyena', undefined, [8, 6]), T.placeOstrich3) },
    'Hunters': { v: 'red', names: ['blue', 'red', 'hyena', 'badger'], extra: { hunt: true }, g: () => play(H.newHunt(undefined, [[8, 6], [0, 6]]), H.placeOstrichH) },
    '2 vs 2': { v: 'v1', names: ['v1', 'o1', 'v2', 'o2'], extra: { team: true, n: 4 }, g: () => { const g = TT.newTeam(4, null, undefined, [8, 3]); for (const [s, l] of [['o1', [[2, 1], [2, 3], [1, 1]]], ['o2', [[6, 1], [6, 3], [7, 1]]]]) for (const p of l) assert(TT.place(g, s, p));
      g.b.v1.pos = [4, 5]; g.b.v2.pos = [0, 6]; g.b.v1.stones = 0; g.turn = 'v1'; return g; } },
  };
  const person = (code, s) => ({ token: code + '-' + s });
  const roomOf = (code, K, g, bot, x) => ({ code, ...K.extra, g, players: Object.fromEntries(K.names.map(s => [s, { ...person(code, s), ...(s === bot ? { bot: true } : {}) }])), bots: bot && K !== KINDS['2 players'] ? [bot] : [], ...(bot && K === KINDS['2 players'] ? { ai: bot } : {}),
    level: 'normal', mem: {}, settings: {}, touched: Date.now(), roster: [], humans: [{ id: 'h1', name: 'Zebulon' }], ...x });
  async function server(rooms, env) {
    const s = { port: port++, err: '', out: '', end: null }, file = path.join(DIR, s.port + '.json'); fs.writeFileSync(file, JSON.stringify(Object.fromEntries(rooms.map(r => [r.code, r]))));
    s.p = spawn(process.execPath, ['--require', __filename, 'server.js'], { cwd: __dirname, env: { ...process.env, NODE_OPTIONS: '', REDIS_URL: '', BO_NOSTORE: '', PORT: String(s.port), BO_STORE: file, BO_TG_FAULT: '1', BO_CLOCKMS: '700', BO_BOTMS: '100', ...env } });
    s.p.stdout.on('data', d => s.out += d); s.p.stderr.on('data', d => s.err += d); s.p.on('exit', (c, sig) => { s.end = c === null ? sig : 'code ' + c; }); await until(() => /localhost/.test(s.out) || s.end, 'the server to start'); return s;
  }
  const phone = (s, msg) => new Promise((res, rej) => { const w = new WS('ws://localhost:' + s.port + '/ws'), c = { w, all: [], last: null, send: o => w.send(JSON.stringify(o)) }; w.on('error', rej); w.on('close', () => { c.closed = true; });
    w.on('message', d => { const m = JSON.parse(d); c.all.push(m); if (m.t === 'state') c.last = m.state; }); w.on('open', () => { c.send(msg); res(c); }); });
  const joinAll = async (s, r) => { const o = {}; for (const [seat, p] of Object.entries(r.players)) if (!p.bot) { o[seat] = await phone(s, { t: 'join', code: r.code, token: p.token }); await until(() => o[seat].last || s.end, seat + ' to join ' + r.code); } return o; };
  const good = () => roomOf('GOODGD', KINDS['2 players'], KINDS['2 players'].g(), null, { clock: false });
  const alive = s => assert.equal(s.end, null, 'the server process ended (' + s.end + '): ' + (s.err.split('\n').find(l => /Error/.test(l)) || ''));
  // one turn each in the good room, by hand
  async function othersPlay(s, P) { const turn = async (seat, m, next) => { const v = P[seat].last; assert.equal(v.turn, seat); P[seat].send({ t: 'act', stamp: v.stamp || v.turnStamp, ...m }); await until(() => { alive(s); return P[seat].last.turn === next; }, 'the other room to take a turn'); };
    await turn('red', { a: 'fly', p: P.red.last.fly.find(p => p[0] > 4) }, 'blue'); await turn('blue', { a: 'step', p: P.blue.last.steps ? P.blue.last.steps[0] : [0, 2] }, 'red'); }
  const logged = (s, what) => { const l = s.err.split('\n').filter(x => x.includes('BADBAD')); assert.equal(l.length, 1, 'one log line with the room, got ' + JSON.stringify(l)); assert.ok(l[0].includes(what), 'the log says which timer: ' + l[0]); assert.ok(/\n\s+at .*\.js:\d+/.test(s.err), 'the log has the stack'); assert.ok(!s.err.includes('Zebulon'), 'no name in the log'); };
  const ok = async (name, f) => { let s; try { await f(async (...a) => (s = await server(...a))); n++; console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, '->', String(e.message).split('\n')[0]); } finally { if (s && s.end === null) { s.p.kill('SIGKILL'); await until(() => s.end, 'the server to stop'); } } };
  (async () => {
    for (const [name, K] of Object.entries(KINDS)) {
      await ok(name + ': the shot clock throws; the server and the other room carry on; this room goes on at the next move', async up => {
        const bad = roomOf('BADBAD', K, Object.assign(K.g(), { fault: 1 }), null), G = good(), s = await up([bad, G]), g = await joinAll(s, G), b = await joinAll(s, bad);
        await until(() => s.end || /BADBAD/.test(s.err), 'the error'); await sleep(150); alive(s); logged(s, 'shot clock'); await othersPlay(s, g);
        const v = b[K.v].last; assert.equal(v.turn, K.v, 'the turn did not move'); b[K.v].send({ t: 'act', a: 'fly', p: v.fly[0], stamp: v.stamp || v.turnStamp }); const next = await until(() => b[K.v].last.turn !== K.v && b[K.v].last, 'the player to move after the error');
        await until(() => b[K.v].last.turn !== next.turn, 'the shot clock to run again'); alive(s); });
      await ok(name + ': a computer move throws; the server and the other room carry on; the shot clock ends that turn', async up => {
        const bad = roomOf('BADBAD', K, Object.assign(K.g(), { fault: 1 }), K.v), G = good(), s = await up([bad, G], { BO_CLOCKMS: '2500' }), g = await joinAll(s, G), b = await joinAll(s, bad), other = Object.values(b)[0];
        await until(() => s.end || /BADBAD/.test(s.err), 'the error'); alive(s); logged(s, 'computer move'); await othersPlay(s, g); await until(() => other.last.turn !== K.v, 'the shot clock to end the computer\'s turn'); alive(s); });
    }
    await ok('2 vs 2, a saved room that lacks a field: the server and the other room carry on', async up => {
      const K = KINDS['2 vs 2'], g0 = K.g(); delete g0.sniffIds; const bad = roomOf('BADBAD', K, g0, 'v1'), G = good(), s = await up([bad, G]), g = await joinAll(s, G); await joinAll(s, bad);
      await until(() => s.end || /BADBAD/.test(s.err), 'the error'); alive(s); assert.match(s.err, /BADBAD.*computer move[^\n]*sniffIds|BADBAD.*computer move[^\n]*TypeError/); await othersPlay(s, g); });
    await ok('saving a room fails: the server and the other room carry on', async up => {
      const K = KINDS['2 players'], bad = roomOf('BADBAD', K, K.g(), null, { clock: false, saveFault: 1 }), G = good(), s = await up([bad, G]), g = await joinAll(s, G); await joinAll(s, bad);
      await until(() => s.end || /BADBAD/.test(s.err), 'the error'); alive(s); logged(s, 'save'); await othersPlay(s, g); });
    await ok('taking someone out of a lobby throws: the server and the other room carry on', async up => {
      const G = good(), s = await up([G], { BO_LOBBY_DROP_MS: '200', BO_TG_LOBBY: '1' }), g = await joinAll(s, G);
      const h = await phone(s, { t: 'create', friends: true }); await until(() => h.all.length || s.end, 'a lobby'); const code = h.all.map(m => m.code || (m.state && m.state.code)).find(Boolean); assert.ok(code, 'a lobby code: ' + JSON.stringify(h.all[0]).slice(0, 200));
      h.w.close(); await until(() => s.end || s.err.includes(code), 'the error'); alive(s); assert.match(s.err, new RegExp('room ' + code + ', lobby drop: Error')); await othersPlay(s, g); });
    await ok('every timer in server.js goes through the one guard', async () => { const raw = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8').split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /\bsetTimeout\(/.test(l)); assert.equal(raw.length, 1, 'setTimeout on lines ' + raw.map(x => x[0]).join(' ')); assert.match(raw[0][1], /roomTimer|try/); });
    fs.rmSync(DIR, { recursive: true, force: true }); console.log(failed ? `FAIL testtimerguard: ${failed} of ${n + failed}` : `PASS testtimerguard (${n} checks)`); process.exit(failed ? 1 : 0);
  })();
}
