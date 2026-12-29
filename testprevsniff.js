// The vulture's landing before last (Brian, 2026-12-23: "Keep old outlines, faded") and a pick-up it sees (Brian, 2026-12-23: "C!", the outlines go away).
// After a new landing the outlines of the one before stay, in a lighter look; a third landing drops them. When the vulture's phone sees an ostrich lift an egg
// from an outlined square, every set with that square in it goes, whole. Decided only from what that phone is shown. node testprevsniff.js
process.env.PORT = '0'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000';
const assert = require('assert'), B = require('./game.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js'), S = require('./server.js');
let n = 0, failed = 0; const ok = (name, f) => { try { f(); n++; console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, '->', String(e.message).split('\n')[0]); } };
const K = B.key, copy = x => JSON.parse(JSON.stringify(x));
const EGGS = [[2, 1], [6, 1], [2, 5]];
// one table of the game kinds: how to make a game, fly, act as the ostrich, and read a seat's own view
const seated = names => Object.fromEntries(names.map(s => [s, { ws: { readyState: 0 } }]));
const rm = (g, x, names) => ({ g, code: 'T', players: seated(names), settings: {}, bots: [], ...x });
const MODES = {
  '2 players': { mk: () => B.newGame(), ost: (g, p) => B.placeOstrich(g, p), fly: B.vultureFly, act: (g, a, p) => a === 'kick' ? B.ostrichKick(g, p) : a === 'sit' ? B.ostrichSit(g) : B.ostrichStep(g, p, a === 'carry'), throw: B.vultureThrow, view: (g, s) => S.view(rm(g, {}, ['blue', 'red']), s) },
  '3 players': { mk: () => T.newGame3('hyena', undefined, [8, 6]), ost: (g, p) => T.placeOstrich3(g, p), fly: T.vultureFly3, act: T.ostrichAct3, throw: T.vultureThrow3, view: (g, s) => S.view3(rm(g, { three: true }, ['blue', 'red', 'hunter']), s) },
  'Hunters': { mk: () => H.newHunt(undefined, [[8, 6], [0, 6]]), ost: (g, p) => H.placeOstrichH(g, p), fly: H.vultureFlyH, act: H.ostrichActH, throw: H.vultureThrowH, view: (g, s) => S.viewH(rm(g, { hunt: true }, ['blue', 'red', 'hyena', 'badger']), s) },
};
const game = (M, ost, vul, eggs = EGGS) => { const g = M.mk(); for (const p of eggs) assert(B.placeEgg(g, p), 'egg ' + p); assert(M.ost(g, ost), 'ostrich'); g.vulture = vul.slice(); g.round = 5; g.eggs.forEach(e => e.lastWarm = 5); g.hungerLeft = 12; return g; };
const land = (M, g, p) => { g.turn = 'red'; g.vulture = near(g, p); assert(M.fly(g, p), 'fly to ' + p); };
const near = (g, p) => { for (const d of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const q = [p[0] + d[0], p[1] + d[1]]; if (q[0] >= 0 && q[1] >= 0 && q[0] < 9 && q[1] < 7 && K(q) !== K(g.ostrich)) return q; } };
const now = v => { const o = B.outlineSniff(v); return o ? K(o.p) : null; };
const old = v => { const o = B.olderSniff(v); return o ? K(o.p) : null; };
const drawnOld = v => { const r = []; for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) if (B.inOlder(v, x, y)) r.push(x + ',' + y); return r; };

// A caught vulture is set down on a random open square. As in testcatchland.js, Math.random is fixed for that one move, so the square is chosen here; `sq` checks it.
const setDown = (g, sq, rnd, move) => { const prev = Math.random; Math.random = () => rnd; try { move(); } finally { Math.random = prev; } assert.ok(g.three.lastCatch, 'test setup: caught'); assert.equal(K(g.vulture), K(sq), 'test setup: where it is set down'); };

for (const [name, M] of Object.entries(MODES)) {
  const red = g => M.view(g, 'red');
  ok(name + ': two yes landings, the one before stays and the new one shows', () => {
    const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); assert.equal(now(red(g)), '3,2'); assert.equal(old(red(g)), null, 'nothing before the first landing');
    land(M, g, [5, 1]); assert.equal(now(red(g)), '5,1'); assert.equal(old(red(g)), '3,2'); });
  ok(name + ': a third landing drops the oldest', () => {
    const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); land(M, g, [5, 1]); land(M, g, [3, 5]); assert.equal(now(red(g)), '3,5'); assert.equal(old(red(g)), '5,1');
    const h = game(M, [0, 3], [4, 3]); land(M, h, [3, 2]); land(M, h, [5, 4]); assert.equal(old(red(h)), '3,2'); land(M, h, [7, 4]); assert.equal(old(red(h)), null, 'the landing before was a no, so there is nothing to keep'); });
  ok(name + ': yes then no next door, no older outline on or next to the new landing, and it stays that way after a throw', () => {
    const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); land(M, g, [4, 3]); assert.equal(g.sniff.yes, false, 'test setup');
    const want = ['2,1', '3,1', '4,1', '2,2', '2,3']; assert.equal(now(red(g)), null); assert.deepEqual(drawnOld(red(g)), want);
    g.sniff = null; assert.deepEqual(drawnOld(red(g)), want, 'the live reading is gone after a throw or a pass, the no still holds'); });
  ok(name + ': yes then no far away, every older outline stays', () => {
    const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); land(M, g, [7, 4]); assert.equal(g.sniff.yes, false, 'test setup'); assert.equal(drawnOld(red(g)).length, 8); });
  ok(name + ': each set goes with its own eggs, cold or broken', () => {
    const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); land(M, g, [5, 1]); g.eggs[0].lastWarm = g.round - g.cfg.warmth; B.endRound(g); assert.equal(g.eggs[0].alive, false);
    assert.equal(old(red(g)), null); assert.equal(now(red(g)), '5,1');
    const h = game(M, [0, 3], [4, 3]); land(M, h, [3, 2]); land(M, h, [5, 1]); h.turn = 'red'; h.stones = 1; assert(M.throw(h, [6, 1])); assert.equal(h.eggs[1].alive, false); assert.equal(now(red(h)), null); assert.equal(old(red(h)), '3,2'); });
  ok(name + ': a find clears the older set', () => { const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); land(M, g, [6, 1]); assert.equal(g.marks['6,1'], 'spotted'); assert.equal(old(red(g)), null); assert.equal(now(red(g)), null); });
  ok(name + ': a kick is a landing', () => {
    const g = game(M, [4, 2], [4, 3]); land(M, g, [3, 2]); g.ostrich = [2, 2]; g.turn = 'blue'; assert(M.act(g, 'kick', [3, 2])); assert.notDeepEqual(g.vulture, [3, 2]); assert.equal(old(red(g)), '3,2'); });

  // a pick-up
  const lifted = (eggs, from, to, first, second) => { const g = game(M, from, [4, 3], eggs); if (first) land(M, g, first); if (second) land(M, g, second); g.turn = 'blue'; const before = copy(red(g)); assert(M.act(g, 'carry', to), 'the ostrich lifts'); return { g, before }; };
  ok(name + ': the vulture\'s phone is shown where the ostrich is and that it carries', () => { const { g, before } = lifted(EGGS, [2, 1], [1, 2], [3, 2]); assert.deepEqual(before.ostrich, [2, 1]); assert.equal(before.carried, false); const v = red(g); assert.deepEqual(v.ostrich, [1, 2]); assert.equal(v.carried, true); });
  ok(name + ': a lift from the latest set only, that set goes and the older one stays', () => { const { g, before } = lifted(EGGS, [2, 1], [1, 2], [5, 2], [3, 2]); assert.equal(now(before), '3,2'); assert.equal(now(red(g)), null); assert.equal(old(red(g)), '5,2'); });
  ok(name + ': a lift from the older set only, the latest stays', () => { const { g } = lifted(EGGS, [2, 1], [1, 2], [3, 2], [5, 2]); assert.equal(old(red(g)), null); assert.equal(now(red(g)), '5,2'); });
  ok(name + ': a lift from a square in both sets, both go', () => { const { g, before } = lifted(EGGS, [2, 1], [1, 2], [3, 2], [3, 1]); assert.ok(now(before) && old(before)); assert.equal(now(red(g)), null); assert.equal(old(red(g)), null); });
  ok(name + ': a lift somewhere else changes nothing', () => { const { g } = lifted(EGGS, [2, 5], [1, 5], [3, 2], [5, 2]); assert.equal(now(red(g)), '5,2'); assert.equal(old(red(g)), '3,2'); });
  ok(name + ': two eggs in the outlines, one lifted, the set goes and the view is the same as with one egg', () => {
    const a = lifted([[2, 1], [4, 1], [2, 5]], [2, 1], [1, 2], [3, 2]).g, b = lifted([[2, 1], [6, 4], [2, 5]], [2, 1], [1, 2], [3, 2]).g; assert.equal(a.sniffIds.length, 2, 'test setup: two smelled'); assert.equal(b.sniffIds.length, 1);
    assert.equal(now(red(a)), null); assert.equal(JSON.stringify(red(a)), JSON.stringify(red(b))); });
  ok(name + ': set down again it stays gone, and the next landing draws as normal', () => { const { g } = lifted(EGGS, [2, 1], [1, 2], [3, 2]); B.dropCarried(g); assert.equal(now(red(g)), null); land(M, g, [2, 3]); assert.equal(now(red(g)), '2,3'); assert.equal(old(red(g)), null); });
  ok(name + ': already carrying when the vulture lands, the outlines show as usual', () => { const g = game(M, [2, 1], [4, 3]); g.turn = 'blue'; assert(M.act(g, 'carry', [2, 2])); land(M, g, [3, 3]); assert.equal(now(red(g)), '3,3'); });
  ok(name + ': only the vulture is sent the older set, and never which eggs', () => {
    const g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); land(M, g, [5, 1]); const v = red(g); assert.deepEqual(Object.keys(v.sniffOld).sort(), ['no', 'p']); assert.ok(!JSON.stringify(v).includes('ids'));
    for (const s of name === '2 players' ? ['blue'] : name === '3 players' ? ['blue', 'hunter'] : ['blue', 'hyena', 'badger']) { const o = M.view(g, s); assert.ok(!('sniffOld' in o), s); assert.ok(!o.sniffKeep, s); assert.equal(B.olderSniff(o), null); }
    const w = copy(v); delete w.sniffOld; g.sniffOld = null; assert.equal(JSON.stringify(red(g)), JSON.stringify(w), 'nothing else in the view changed'); });
}
ok('3 players: a caught vulture\'s landing counts, and a lift that ends in a catch is not seen', () => {
  const M = MODES['3 players'], g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); g.three.h = [4, 3]; g.turn = 'hunter'; setDown(g, [6, 0], .65, () => assert(T.hunterMove(g, [3, 2]))); assert.equal(now(M.view(g, 'red')), '6,0'); assert.equal(old(M.view(g, 'red')), '3,2');
  const h = game(M, [2, 1], [4, 3]); land(M, h, [3, 2]); h.three.kind = 'badger'; h.three.h = [1, 2]; h.three.burrowed = true; h.turn = 'blue'; assert(M.act(h, 'carry', [1, 2])); const v = M.view(h, 'red');
  assert.equal(v.carried, false, 'test setup: this phone is never shown a carry'); assert.equal(now(v), '3,2', 'so nothing happens'); });
ok('3 players: flying onto a buried badger is one landing, the reading it never saw is not shown', () => {
  const M = MODES['3 players'], g = game(M, [0, 3], [4, 3]); land(M, g, [3, 2]); g.three.kind = 'badger'; g.three.h = [5, 1]; g.three.burrowed = true; setDown(g, [8, 4], .95, () => land(M, g, [5, 1]));
  assert.equal(old(M.view(g, 'red')), '3,2'); });
ok('3 players: a caught vulture set down on an egg has found it, so the usual and the lighter outlines both go', () => {
  const M = MODES['3 players'], two = p => { const g = game(M, [0, 3], [4, 3]); land(M, g, p); land(M, g, [3, 2]); const v = M.view(g, 'red'); assert.equal(now(v), '3,2'); assert.equal(old(v), K(p)); return g; };
  const none = g => { const v = M.view(g, 'red'); assert.equal(now(v), null, 'usual'); assert.equal(old(v), null, 'lighter'); assert.deepEqual(drawnOld(v), []); };
  const g = two([5, 1]); g.three.h = [4, 3]; g.turn = 'hunter'; setDown(g, [2, 5], .4, () => assert(T.hunterMove(g, [3, 2]))); none(g); // the hunter walks onto it
  const h = two([3, 5]); h.three.kind = 'badger'; h.three.h = [5, 1]; h.three.burrowed = true; setDown(h, [2, 1], .1, () => land(M, h, [5, 1])); none(h); }); // it flies onto a buried badger

ok('a landing whose egg break is taken back is read again for the older set too', () => {
  const g = game(MODES['2 players'], [0, 3], [4, 3], [[2, 1], [5, 1], [2, 5]]); land(MODES['2 players'], g, [3, 2]); const snap = B.eggSnap(g, [5, 1]); g.sniffOld = { p: [3, 2], ids: [0], no: [5, 1] }; g.lastAction = { type: 'fly', smashed: [5, 1] };
  g.eggs[1].alive = false; assert(B.undoBreak(g, [5, 1], snap)); assert.equal(g.sniff.yes, true); assert.equal(g.sniffOld.no, null); });
ok('simple rules: no older set, nothing sent', () => { const M = MODES['2 players'], g = game(M, [0, 3], [4, 3]); g.simple = true; require('./simple.js').arm(g); land(M, g, [3, 2]); land(M, g, [5, 1]); assert.ok(!g.sniffOld); assert.ok(!('sniffOld' in M.view(g, 'red'))); });

// 2 vs 2 and 5 players
function team(size, pos, turn) { const g = TT.newTeam(size, size === 5 ? 'hyena' : null, undefined, [8, 3]);
  for (const p of [[2, 1], [2, 3]]) TT.place(g, 'o1', p); TT.place(g, 'o1', [1, 1]); for (const p of [[6, 1], [6, 3]]) TT.place(g, 'o2', p); TT.place(g, 'o2', [7, 1]); assert.equal(g.phase, 'play');
  for (const s of Object.keys(pos)) g.b[s].pos = pos[s].slice(); g.turn = turn; g.round = 5; g.eggs.forEach(e => e.lastWarm = 5); return g; }
for (const size of [4, 5]) {
  const view = (g, s) => S.viewT(rm(g, { team: true, n: size }, g.order), s), fly = (g, s, p) => { g.turn = s; g.b[s].pos = [p[0], p[1] + 2]; assert(TT.vultureFly(g, s, p), 'fly ' + p); };
  ok(size + ' in teams: each vulture keeps its own two sets; nobody else gets them', () => {
    const g = team(size, { v1: [4, 5], v2: [0, 6], o1: [0, 0], o2: [8, 0] }, 'v1'); fly(g, 'v1', [3, 2]); fly(g, 'v1', [5, 2]); assert.equal(now(view(g, 'v1')), '5,2'); assert.equal(old(view(g, 'v1')), '3,2');
    for (const s of g.order.filter(x => x !== 'v1')) { const o = view(g, s); assert.ok(!('sniffOld' in o), s); assert.equal(old(o), null); }
    fly(g, 'v1', [4, 4]); assert.equal(old(view(g, 'v1')), '5,2'); });
  for (const o of ['o1', 'o2']) ok(size + ' in teams: a lift by ' + o + ' clears the set it was in, for every vulture that had it', () => {
    const at = o === 'o1' ? [2, 1] : [6, 1], g = team(size, { v1: [4, 5], v2: [4, 6], o1: [0, 0], o2: [8, 0] }, 'v1'), x = at[0] === 2 ? 3 : 5; fly(g, 'v1', [x, 2]); g.b.v1.pos = [4, 6]; fly(g, 'v2', [x, 1]); g.b.v1.pos = [x, 2]; g.b[o].pos = at.slice(); g.turn = o;
    assert.ok(now(view(g, 'v1')) && now(view(g, 'v2'))); assert(TT.ostrichAct(g, o, 'carry', [at[0], 0]), 'lift'); const p = view(g, 'v1').h3.pieces.find(q => q.seat === o); assert.equal(p.carrying, true); assert.deepEqual(p.p, [at[0], 0]);
    assert.equal(now(view(g, 'v1')), null); assert.equal(now(view(g, 'v2')), null); });
  ok(size + ' in teams: a kick is a landing, and a cold egg clears its own set', () => {
    const g = team(size, { v1: [4, 5], v2: [0, 6], o1: [0, 0], o2: [8, 0] }, 'v1'); fly(g, 'v1', [5, 2]); g.b.o1.pos = [4, 3]; g.turn = 'o1'; assert(TT.ostrichAct(g, 'o1', 'kick', [5, 2])); assert.equal(old(view(g, 'v1')), '5,2');
    for (const e of g.eggs) if (g.sniffOlds.v1.ids.includes(e.id)) e.lastWarm = g.round - g.cfg.warmth; TT.endRound(g); assert.equal(old(view(g, 'v1')), null); });
}
console.log(failed ? `FAIL testprevsniff: ${failed} of ${n + failed}` : `PASS testprevsniff (${n} groups)`); process.exit(failed ? 1 : 0);
