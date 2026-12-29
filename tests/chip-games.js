// Opens a real phone page in any game kind, from any seat, and puts the game in a known state. Used by e2e-chip-counters.js and tools/shots-chip-counters.js.
// Set PORT, BO_NOSTORE, BO_BOTMS (long, so the computer players sit still) and BO_CLOCKMS before requiring this file.
const { devices } = require('playwright-core');
const S = require('../server'), { make } = require('./hunter-fixtures'), TT = require('../team'), B = require('../game');
const U = 'http://localhost:' + process.env.PORT + '/';
const CREATE = {
  '2p': { all: ['blue', 'red'] },
  '3p': { three: 1, all: ['blue', 'red', 'hunter'] },
  Hunters: { hunt: 1, all: ['blue', 'red', 'hyena', 'badger'] },
  '4p': { team: 4, all: ['o1', 'v1', 'o2', 'v2'] },
  '5p': { team: 5, all: ['o1', 'v1', 'o2', 'v2', 'hunter'] },
};
// a game in play with every egg placed: 3 in one nest, or 2 in each of two nests
function game(mode) {
  if (mode === '4p') {
    const g = TT.newTeam(4); g.phase = 'play'; g.turn = 'v1'; g.b.o1.pos = [6, 5]; g.b.o2.pos = [7, 5]; g.b.v1.pos = [3, 1]; g.b.v2.pos = [8, 6]; nests(g); return g;
  }
  if (mode === '2p') { const g = B.newGame(); g.phase = 'play'; g.turn = 'red'; g.ostrich = [6, 5]; g.vulture = [4, 3]; [[2, 1], [6, 1], [2, 5]].forEach((pos, id) => g.eggs.push({ id, pos, alive: true, lastWarm: 0 })); return g; }
  const g = make(S, mode).g; if (mode === '5p') { g.eggs.length = 0; nests(g); } return g;
}
function nests(g) { [[2, 1, 0], [6, 1, 1], [2, 5, 0], [5, 2, 1]].forEach(([x, y, n], id) => g.eggs.push({ id, nest: n, pos: [x, y], alive: true, lastWarm: 0 })); }
const flags = ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_muted', 'bo_bw_default'];
async function open(browser, mode, seat, o = {}) {
  const w = o.w || 390, h = o.h || 844, c = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: h }, screen: { width: w, height: h } });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(([ks, t]) => { ks.forEach(k => localStorage.setItem(k, '1')); localStorage.setItem('bo_theme', t); }, [flags, o.theme || 'bw']);
  await p.goto(U);
  const { all, ...how } = CREATE[mode], before = new Set(S.rooms.values());
  await p.evaluate(m => UI.open(m), mode === '2p' ? { t: 'create', ai: 'normal', role: seat } : { t: 'create', ...how, role: seat, bots: all.filter(r => r !== seat), kind: o.kind || 'badger', level: 'normal' });
  let room; for (let i = 0; i < 200 && !room; i++) { room = [...S.rooms.values()].find(r => !before.has(r)); if (!room) await p.waitForTimeout(50); }
  if (!room) throw new Error('no room for ' + mode + ' ' + seat);
  if (o.setup) return { p, room, g: room.g };
  room.g = game(mode);
  if (mode === '3p') { room.g.three.kind = o.kind || 'badger'; } else if (mode === '5p') room.g.h.kind = o.kind || 'badger';
  await push(p, room);
  return { p, room, g: room.g };
}
// change the game, send it, and wait for the phone to draw it
async function push(p, room, f) {
  if (f) f(room.g); clearTimeout(room.aiT); room.pushed = (room.pushed || 0) + 1;
  const g = room.g, turn = g.turn === 'badger' || g.turn === 'hyena' ? 'hunter' : g.turn, want = JSON.stringify([g.round, turn, g.phase]);   // a hunter's own phone calls its turn 'hunter'
  S.broadcast(room);
  await p.waitForFunction(w => { const s = window.UI && UI._S(); return s && JSON.stringify([s.round, s.turn, s.phase]) === w && document.querySelectorAll('#board .cell').length === 63; }, want, { timeout: 15000 });
  await p.waitForTimeout(250); clearTimeout(room.aiT);
}
module.exports = { S, open, push, game, CREATE };
