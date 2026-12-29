// Two animals on one square are both drawn whole, side by side (Brian, 2026-12-23: "both player icons are seen at the same time, rather than overlap").
// WebKit. Every case is a real server view: the board is set up with the game's own rules where the rules can get there, and the boxes are read off the page.
// Who can share a square and be seen together (found by playing 1200 random games in every game kind):
//   the hunter and the bird it just caught, on the hunter's own phone; the ostrich that picks the vulture's square as its start; the hyena standing on a
//   buried badger (the badger's phone, and a knocked-out bird that is watching); a bird on a buried badger (a watching bird only).
// Three and four never happen in the rules today; they are drawn two by two, and checked here with a board set by hand.
// Checked for each: every animal whole inside its square, none over another, big enough, the YOU tag over the player's own animal, the other marks on the square
// not covered, nothing drawn that this seat may not see, full size again when they part, and no overlap on any frame while one of them slides away.
// SHARE_SHOTS=<folder> also saves the pictures. SHARE_ONLY=<text> runs only the cases whose name has that text.
process.env.PORT = process.env.PORT || '4931'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '9000000'; process.env.BO_CLOCKMS = '9000000';
process.env.BO_H3START = '5,4'; process.env.BO_H4START = '3,3,5,4';
const { webkit, devices } = require('playwright-core'); const fs = require('fs');
const server = require('./server.js'), B = require('./game.js'), T3 = require('./three.js'), HU = require('./hunt.js'), TT = require('./team.js');
const U = 'http://localhost:' + process.env.PORT + '/', SHOTS = process.env.SHARE_SHOTS || '', ONLY = process.env.SHARE_ONLY || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ALL = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'], MAIN = ['bw', 'classic', 'comic'], FLAT = ['bw', 'classic'];
const TALL = { n: '390x844', w: 390, h: 844, z: 1 }, SHORT = { n: '390x650', w: 390, h: 650, z: 1 }, ZOOM = { n: 'zoom150', w: 260, h: 563, z: 1.5 }, WIDE = { n: 'desktop', w: 1280, h: 800, z: 1, desk: true };
// The smallest animal the game draws elsewhere is 18 px, on the header cards of a 4 or 5 player game. A shared square is about 38 px on a 390 phone, so half of it is that size.
// At least 16 px on the glass (page pixels times the zoom), and at least 44% of the square.
const MIN_PX = 16, MIN_PART = 0.44;

// --- boards ---
const eggs = g => { for (const p of [[2, 1], [6, 1], [2, 5]]) if (!B.placeEgg(g, p)) throw new Error('egg ' + p); };
const must = (ok, what) => { if (!ok) throw new Error('the rules refused: ' + what); };
const SQ = [6, 5];
const start2 = g => { eggs(g); must(B.placeOstrich(g, g.vulture.slice()), 'ostrich starts on the vulture'); };
const start3 = g => { eggs(g); must(T3.placeOstrich3(g, g.vulture.slice()), 'ostrich starts on the vulture'); };
const startH = g => { eggs(g); must(HU.placeOstrichH(g, g.vulture.slice()), 'ostrich starts on the vulture'); };
const inPlay3 = g => { eggs(g); must(T3.placeOstrich3(g, [1, 3]), 'ostrich start'); g.round = 2; };
const inPlayH = g => { eggs(g); must(HU.placeOstrichH(g, [1, 3]), 'ostrich start'); g.round = 2; };
const inPlayT = g => { g.phase = 'play'; g.turn = 'v1'; g.round = 2; g.b.o1.pos = [1, 3]; g.b.o2.pos = [1, 5]; g.b.v1.pos = [4, 1]; g.b.v2.pos = [7, 1];
  g.eggs.push({ id: 0, nest: 0, pos: [2, 1], alive: true, lastWarm: 0 }, { id: 1, nest: 1, pos: [6, 1], alive: true, lastWarm: 0 }); };
const buried = (g, sq) => { const x = g.hunt.hs; x.badger.p = sq.slice(); x.badger.burrowed = true; x.badger.dig = 2; };
const step2H = sq => g => { g.turn = 'hyena'; g.hunt.hs.hyena.p = [sq[0] - 1, sq[1] - 1 < 0 ? sq[1] + 1 : sq[1] - 1]; must(HU.hunterMove(g, sq), 'hyena walks onto the buried badger'); };
const out = (g, b) => { const x = g.three || g.hunt; x.birds[b].out = true; x.birds[b].why = 'caught'; x.birds[b].catches = 2; if (b === 'blue') g.ostrich = [-99, -99]; else g.vulture = [-99, -99]; };
const two = (kind, role) => ({ t: 'create', three: 1, role, kind, bots: ['blue', 'red', 'hunter'].filter(r => r !== role) });
const four = role => ({ t: 'create', hunt: 1, role, bots: ['blue', 'red', 'hyena', 'badger'].filter(r => r !== role) });
const team = (n, role, kind) => ({ t: 'create', team: n, role, kind: kind || 'hyena', bots: ['o1', 'o2', 'v1', 'v2'].concat(n === 5 ? ['hunter'] : []).filter(r => r !== role) });
const catchOf = (kind, bird) => ({ open: two(kind, 'hunter'), prep: g => { inPlay3(g); g.three.h = [5, 4]; if (bird === 'red') g.vulture = SQ.slice(); else g.ostrich = SQ.slice(); g.turn = 'hunter'; g.three.sense = true; },
  act: g => must(T3.hunterMove(g, SQ), 'the catch'), sq: SQ, n: 2, total: 2, own: 'ph' });
// what the page must show: sq = the shared square, n = animals on it, total = animals on the whole board, own = this player's animal, mark = the other thing on the square
const CASES = [
  { name: 'owner badger caught vulture', ...catchOf('badger', 'red'), themes: FLAT, sizes: [TALL, SHORT, ZOOM, WIDE], shot: 1 },
  { name: 'hyena caught ostrich', ...catchOf('hyena', 'blue'), themes: FLAT, sizes: [TALL] },
  { name: 'hunters game, hyena caught vulture', open: four('hyena'), themes: FLAT, sizes: [TALL], prep: g => { inPlayH(g); g.hunt.hs.hyena.p = [5, 4]; g.hunt.hs.badger.p = [0, 6]; g.vulture = SQ.slice(); g.turn = 'hyena'; }, act: g => must(HU.hunterMove(g, SQ), 'the catch'), sq: SQ, n: 2, total: 2, own: 'ph' },
  { name: 'hunters game, badger caught ostrich', open: four('badger'), themes: FLAT, sizes: [TALL], prep: g => { inPlayH(g); g.hunt.hs.badger.p = [5, 4]; g.hunt.hs.hyena.p = [0, 6]; g.ostrich = SQ.slice(); g.turn = 'badger'; }, act: g => must(HU.hunterMove(g, SQ), 'the catch'), sq: SQ, n: 2, total: 2, own: 'ph' },
  { name: 'five players, badger caught vulture 1', open: team(5, 'hunter', 'badger'), themes: FLAT, sizes: [TALL, ZOOM], prep: g => { inPlayT(g); g.h.kind = 'badger'; g.h.p = [5, 4]; g.b.v1.pos = SQ.slice(); g.turn = 'hunter'; }, act: g => must(TT.hunterMove(g, SQ), 'the catch'), sq: SQ, n: 2, total: 2, own: 'ph' },
  { name: 'two birds, ostrich seat', open: { t: 'create', role: 'blue', ai: 'normal' }, themes: ALL, sizes: [TALL], prep: start2, sq: [4, 3], n: 2, total: 2, own: 'po', shot: 1 },
  { name: 'two birds, vulture seat', open: { t: 'create', role: 'red', ai: 'normal' }, themes: MAIN, sizes: [TALL, SHORT, ZOOM, WIDE], prep: start2, sq: [4, 3], n: 2, total: 2, own: 'pv', shot: 1 },
  { name: 'three players, two birds', open: two('badger', 'red'), themes: MAIN, sizes: [TALL], prep: g => { start3(g); g.three.h = [8, 6]; }, sq: [4, 3], n: 2, total: 2, own: 'pv' },
  { name: 'hunters game, two birds', open: four('blue'), themes: MAIN, sizes: [TALL], prep: g => { startH(g); g.hunt.hs.hyena.p = [8, 6]; g.hunt.hs.badger.p = [8, 0]; }, sq: [4, 3], n: 2, total: 2, own: 'po' },
  { name: 'hyena on my burrow', open: four('badger'), themes: ALL, sizes: [TALL], prep: g => { inPlayH(g); buried(g, SQ); }, act: step2H(SQ), sq: SQ, n: 2, total: 2, own: 'ph', shot: 1 },
  { name: 'hyena on my burrow, small', open: four('badger'), themes: MAIN, sizes: [SHORT, ZOOM, WIDE], prep: g => { inPlayH(g); buried(g, SQ); }, act: step2H(SQ), sq: SQ, n: 2, total: 2, own: 'ph' },
  { name: 'hyena on my burrow on a leaf', open: four('badger'), themes: MAIN, sizes: [TALL, ZOOM], prep: g => { inPlayH(g); buried(g, [8, 6]); }, act: step2H([8, 6]), sq: [8, 6], n: 2, total: 2, own: 'ph', mark: '.ic-food', shot: 1 },
  { name: 'hyena on my burrow on a rock pile', open: four('badger'), themes: MAIN, sizes: [TALL, ZOOM], prep: g => { inPlayH(g); buried(g, [4, 6]); }, act: step2H([4, 6]), sq: [4, 6], n: 2, total: 2, own: 'ph', mark: '.ic-rock' },
  { name: 'hyena on my burrow on an egg, EGGS room', open: four('badger'), themes: MAIN, sizes: [TALL, ZOOM], prep: g => { g.cfg = Object.assign({}, g.cfg, { hunterEggs: 'sense' }); inPlayH(g); g.hunt.hs.badger.p = [6, 1]; g.turn = 'badger'; must(HU.hunterStay(g), 'the badger digs in on an egg'); g.turn = 'hyena'; }, act: step2H([6, 1]), sq: [6, 1], n: 2, total: 2, own: 'ph', mark: '.cm-egg.is' },
  { name: 'watching bird, hyena on the burrow on an egg', open: four('blue'), themes: MAIN, sizes: [TALL], prep: g => { inPlayH(g); out(g, 'blue'); buried(g, [6, 1]); }, act: step2H([6, 1]), sq: [6, 1], n: 2, total: 3, own: null, mark: '.cm-egg', shot: 1 },
  { name: 'watching bird, vulture on the burrow', open: two('badger', 'blue'), themes: MAIN, sizes: [TALL], prep: g => { inPlay3(g); out(g, 'blue'); g.three.h = SQ.slice(); g.three.burrowed = true; g.vulture = SQ.slice(); g.turn = 'red'; }, sq: SQ, n: 2, total: 2, own: null },
  { name: 'five players, watching ostrich, vulture 2 on the burrow', open: team(5, 'o1', 'badger'), themes: MAIN, sizes: [TALL], prep: g => { inPlayT(g); g.h.kind = 'badger'; g.h.p = SQ.slice(); g.h.burrowed = true; g.b.v2.pos = SQ.slice(); g.b.o1.out = true; g.b.o1.why = 'caught'; g.b.o1.pos = [-99, -99]; }, sq: SQ, n: 2, total: 4, own: null, nums: 1 },
  // nothing hidden is hinted at: these seats may not see the buried badger, so there is one animal, at its full size
  { name: 'hyena seat, burrow underneath', open: four('hyena'), themes: MAIN, sizes: [TALL], prep: g => { inPlayH(g); buried(g, SQ); }, act: step2H(SQ), sq: SQ, n: 1, total: 1, own: 'ph' },
  { name: 'vulture seat, burrow underneath', open: two('badger', 'red'), themes: MAIN, sizes: [TALL], prep: g => { inPlay3(g); g.three.h = SQ.slice(); g.three.burrowed = true; g.vulture = SQ.slice(); g.turn = 'red'; }, sq: SQ, n: 1, total: 2, own: 'pv' },
  { name: 'badger seat, bird on top', open: two('badger', 'hunter'), themes: MAIN, sizes: [TALL], prep: g => { inPlay3(g); g.three.h = SQ.slice(); g.three.burrowed = true; g.vulture = SQ.slice(); g.turn = 'red'; }, sq: SQ, n: 1, total: 1, own: 'ph' },
  // set by hand: the rules never put three or four on a square
  { name: 'three birds by hand', open: team(4, 'v1'), themes: MAIN.concat('nature'), sizes: [TALL], prep: g => { inPlayT(g); for (const s of ['v1', 'v2', 'o1']) g.b[s].pos = SQ.slice(); }, sq: SQ, n: 3, total: 4, own: 'pv', nums: 3, shot: 1 },
  { name: 'four birds by hand', open: team(4, 'o2'), themes: ALL, sizes: [TALL], prep: g => { inPlayT(g); for (const s of ['v1', 'v2', 'o1', 'o2']) g.b[s].pos = SQ.slice(); }, sq: SQ, n: 4, total: 4, own: 'po', nums: 4, shot: 1 },
  { name: 'four birds by hand, small', open: team(4, 'o2'), themes: MAIN, sizes: [SHORT, ZOOM, WIDE], prep: g => { inPlayT(g); for (const s of ['v1', 'v2', 'o1', 'o2']) g.b[s].pos = SQ.slice(); }, sq: SQ, n: 4, total: 4, own: 'po', nums: 4 },
  { name: 'three birds by hand on a leaf', open: team(4, 'v1'), themes: MAIN, sizes: [TALL], prep: g => { inPlayT(g); for (const s of ['v1', 'v2', 'o1']) g.b[s].pos = [8, 6]; }, sq: [8, 6], n: 3, total: 4, own: 'pv', mark: '.ic-food', nums: 3 },
];

// --- in the page: every animal really drawn (a board piece, or the theme's moving copy that stands in for it), with its box ---
const READ = () => {
  const S = UI._S(), board = document.getElementById('board'), cells = [...board.querySelectorAll('.cell')], cols = S.cfg.cols;
  const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const shown = e => { if (!e) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility === 'visible' && s.display !== 'none' && +s.opacity > 0.5 && r.width > 1; };
  const at = b => { const x = (b.l + b.r) / 2, y = (b.t + b.b) / 2, i = cells.findIndex(c => { const q = c.getBoundingClientRect(); return x >= q.left - 1 && x <= q.right + 1 && y >= q.top - 1 && y <= q.bottom + 1; }); return i < 0 ? null : (i % cols) + ',' + Math.floor(i / cols); };
  const an = [];
  for (const p of board.querySelectorAll('.pc')) { const art = p.querySelector('.aimg,svg'); if (!art || !shown(art) || !shown(p)) continue; const b = box(art); an.push({ k: p.className, own: p.classList.contains('ph') ? p.classList.contains('mine') : S.role !== 'hunter' && !S.god && !p.classList.contains('other') && p.classList.contains(S.role === 'red' || /^v/.test(S.role) ? 'pv' : 'po'), at: at(b), b }); }
  for (const p of document.querySelectorAll('#fx .spr')) { const art = p.querySelector('.aimg,svg'); if (!art || !shown(art)) continue; const b = box(art); an.push({ k: p.className, own: !S.god && (p.classList.contains('spr-' + (S.role === 'red' || /^v/.test(S.role) ? 'v' : 'o'))), at: at(b), b }); }
  for (const p of document.querySelectorAll('.push-actor:not(.kick-ghost)')) { const art = p.querySelector('.aimg,svg'); if (!art || !shown(art)) continue; const b = box(art); an.push({ k: p.className, own: false, moving: true, at: at(b), b }); }
  const flags = [...document.querySelectorAll('#stage .youflag')].filter(shown).map(box);
  const sq = k => { const [x, y] = k.split(',').map(Number); return cells[y * cols + x]; };
  return { an, flags, theme: document.documentElement.getAttribute('data-theme'), cells: Object.fromEntries(cells.map((c, i) => [(i % cols) + ',' + Math.floor(i / cols), box(c)])),
    marks: Object.fromEntries(['.ic-food', '.ic-rock', '.cm-egg.is', '.cm-egg', '.snum'].map(q => [q, [...board.querySelectorAll('.cell ' + q), ...(q === '.snum' ? document.querySelectorAll('#fx .snum') : [])].filter(shown).map(e => { const b = box(e.querySelector('svg') || e); return { at: at(b), b, t: e.textContent }; })])) };
};
const hit = (a, b, e = 0.75) => a.l < b.r - e && b.l < a.r - e && a.t < b.b - e && b.t < a.b - e;
const f1 = v => Math.round(v * 10) / 10, bs = b => '[' + [b.l, b.t, b.r, b.b].map(f1).join(' ') + ']';

(async () => {
  let br = await webkit.launch(); const errs = [], fails = [], small = {}; let n = 0;
  const page = async (sz, theme, still) => {
    const c = await br.newContext(sz.desk ? { viewport: { width: sz.w, height: sz.h }, reducedMotion: still ? 'reduce' : 'no-preference' } : { ...devices['iPhone 13'], viewport: { width: sz.w, height: sz.h }, screen: { width: sz.w, height: sz.h }, deviceScaleFactor: 3 * sz.z, reducedMotion: still ? 'reduce' : 'no-preference' });
    const P = await c.newPage();
    await P.addInitScript(t => { for (const k of ['bo_hs_off', 'bo_hints_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_muted', 'bo_bw_default']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); localStorage.setItem('bo_theme', t); }, theme);
    P.on('pageerror', e => errs.push(e.message)); await P.goto(U); return P;
  };
  const begin = async (P, c) => { const had = new Set(server.rooms.keys()); await P.evaluate(m => UI.open(m), c.open);
    // The computer player takes its setup turn a quarter second after the room opens. It is stopped as soon as the room exists, before the slower wait for the page, so the test lays the eggs and not the computer.
    let room; for (let i = 0; i < 600 && !(room = [...server.rooms.values()].find(r => !had.has(r.code))); i++) await new Promise(done => setTimeout(done, 5));
    clearTimeout(room.aiT); room.aiT = 1;
    await P.waitForFunction(() => window.UI && UI._S() && document.querySelector('#board .cell'));
    c.prep(room.g); server.broadcast(room); await P.waitForFunction(() => UI._S().phase === 'play');
    return room; };
  const ready = P => P.waitForFunction(() => !(window.CUTAWAYS && CUTAWAYS.busy && CUTAWAYS.busy()) && !document.querySelector('#cutaway,#boardhold,.push-motion,.partial-motion'), null, { timeout: 20000 });
  const settle = async P => { await ready(P); let was = '', same = 0; for (let i = 0; i < 60 && same < 3; i++) { await P.waitForTimeout(120); const now = JSON.stringify((await P.evaluate(READ)).an); same = now === was ? same + 1 : 0; was = now; } };
  const judge = (r, c, sz, fail) => {
    const k = c.sq.join(','), cell = r.cells[k], here = r.an.filter(a => a.at === k);
    if (here.length !== c.n) fail('animals on the square: want ' + c.n + ', saw ' + here.length + ' ' + here.map(a => a.k).join(' | '));
    if (r.an.length !== c.total) fail('animals on the board: want ' + c.total + ', saw ' + r.an.length + ' ' + r.an.map(a => a.k + '@' + a.at).join(' | '));
    here.forEach((a, i) => { const b = a.b, s = Math.min(b.w, b.h);
      if (c.n > 1 && (b.l < cell.l - 0.6 || b.r > cell.r + 0.6 || b.t < cell.t - 0.6 || b.b > cell.b + 0.6)) fail(a.k + ' is not whole inside the square ' + bs(b) + ' in ' + bs(cell));
      if (c.n > 1) { small[sz.n] = Math.min(small[sz.n] || 999, s * sz.z); if (s < cell.w * MIN_PART) fail(a.k + ' is only ' + Math.round(100 * s / cell.w) + '% of the square'); if (s * sz.z < MIN_PX) fail(a.k + ' is only ' + f1(s * sz.z) + ' px'); }
      else if (s < cell.w * 0.7) fail(a.k + ' is alone but drawn small, ' + Math.round(100 * s / cell.w) + '% of the square');
      for (const o of here.slice(i + 1)) if (hit(b, o.b)) fail(a.k + ' covers ' + o.k + ' ' + bs(b) + bs(o.b)); });
    if (c.n === 2 && here.length === 2 && Math.abs((here[0].b.t + here[0].b.b) - (here[1].b.t + here[1].b.b)) > 3) fail('the two are not side by side ' + bs(here[0].b) + bs(here[1].b));
    if (c.mark) { const m = r.marks[c.mark].filter(x => x.at === k); if (!m.length) fail('the ' + c.mark + ' mark is gone'); for (const x of m) { if (x.b.w < cell.w * 0.24) fail('the ' + c.mark + ' mark is tiny'); for (const a of here) if (hit(a.b, x.b)) fail(a.k + ' covers ' + c.mark + ' ' + bs(a.b) + bs(x.b)); } }
    if (c.nums) { const m = r.marks['.snum'].filter(x => x.at === k); if (m.length !== c.nums) fail('bird numbers: want ' + c.nums + ', saw ' + m.length); m.forEach((x, i) => { for (const y of m.slice(i + 1)) if (hit(x.b, y.b)) fail('two bird numbers on top of each other'); }); }
    const own = r.an.filter(a => a.own);
    if (c.own === null) { if (r.flags.length) fail('a watching bird has a YOU tag'); }
    else { if (own.length !== 1) fail('own animal: saw ' + own.length); if (r.flags.length !== 1) fail('YOU tags: ' + r.flags.length);
      if (own.length === 1 && r.flags.length === 1) { const fl = r.flags[0], x = (fl.l + fl.r) / 2, o = own[0].b, d = q => Math.abs((q.l + q.r) / 2 - x);
        if (d(o) > 3) fail('the YOU tag is ' + f1(d(o)) + ' px to the side of the player\'s own animal');
        if (c.n > 1 && fl.b > o.t + 2) fail('the YOU tag covers the player\'s own animal'); if (o.t - fl.b > cell.h * 0.6 + 6) fail('the YOU tag is far above its animal');
        for (const a of here) if (a !== own[0] && hit(a.b, fl)) fail('the YOU tag covers ' + a.k); } }
  };
  const run = async (name, fn) => { if (ONLY && !name.includes(ONLY)) return; if (n && n % 50 === 0) { await br.close(); br = await webkit.launch(); }   /* one WebKit browser stops loading pages after some 90 fresh ones on some machines; no page is open here */ n++; const mine = []; try { await fn(m => mine.push(m)); } catch (e) { mine.push('stopped: ' + String(e.message).split('\n')[0]); } console.log((mine.length ? 'not ok ' : 'ok ') + name + (mine.length ? ': ' + [...new Set(mine)].slice(0, 4).join('; ') : '')); if (mine.length) fails.push(name); };

  for (const c of CASES) for (const sz of c.sizes) for (const theme of c.themes) await run(c.name + ' ' + theme + ' ' + sz.n, async fail => {
    const P = await page(sz, theme, true); try {
      const room = await begin(P, c); if (c.act) { await settle(P); c.act(room.g); server.broadcast(room); } await settle(P);
      judge(await P.evaluate(READ), c, sz, fail);
      if (SHOTS && c.shot) await P.screenshot({ path: SHOTS + '/' + (c.name + ' ' + theme + ' ' + sz.n).replace(/[^a-z0-9]+/gi, '-') + '.png' });
    } finally { await P.context().close(); } });

  // --- motion: one of the two leaves. The two never cover each other while both are over the shared square, nothing jumps, and each ends at full size. ---
  // A slow machine draws few frames of a move that lasts half a second, so counting drawn frames says nothing about the move. Instead, the moment the game
  // starts an animation on an animal, it is run through from start to end, 16 ms at a time, and read at every step (__runs), then put back where it was.
  // Every frame the page does draw is read too (__f).
  const REC = src => { const read = eval('(' + src + ')'); window.__f = []; window.__runs = []; const t0 = performance.now();
    const shot = t => { const r = read(); return { t: Math.round(t), an: r.an.map(a => ({ k: a.k, b: a.b, m: !!a.moving })), up: !!document.querySelector('#cutaway,#boardhold') }; };
    const known = new WeakSet(), end = a => a.effect.getComputedTiming().endTime;
    const run = () => { const list = document.getAnimations().filter(a => !known.has(a) && a.effect && a.effect.target && a.effect.target.closest('.spr,.push-actor,.pc') && end(a) > 0 && end(a) < 5000); if (!list.length) return;
      const was = list.map(a => a.currentTime), last = Math.max(...list.map(end)), steps = []; list.forEach(a => known.add(a));
      for (let t = 0; ; t = Math.min(last, t + 16)) { list.forEach(a => { a.currentTime = Math.min(t, end(a) - 0.01); }); steps.push(shot(t)); if (t >= last) break; }
      list.forEach((a, i) => { a.currentTime = was[i] || 0; }); window.__runs.push(steps); };
    const look = new MutationObserver(run); look.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
    const f = () => { if (window.__stop) return look.disconnect(); run(); window.__f.push(shot(performance.now() - t0)); requestAnimationFrame(f); }; window.__f.push(shot(0)); requestAnimationFrame(f); };
  const MOVES = [
    { name: 'the vulture flies off the shared start', open: { t: 'create', role: 'blue', ai: 'normal' }, prep: start2, sq: [4, 3], themes: ['bw', 'nature', 'comic', 'neon'], act: g => must(B.vultureFly(g, [6, 3]), 'fly'), ends: [[4, 3], [6, 3]] },
    { name: 'the ostrich walks off the shared start', open: { t: 'create', role: 'blue', ai: 'normal' }, prep: g => { start2(g); g.turn = 'blue'; }, sq: [4, 3], themes: ['bw', 'nature', 'comic'], act: g => must(B.ostrichStep(g, [3, 2]), 'walk'), ends: [[4, 3], [3, 2]] },
    { name: 'the badger bursts out and pushes the hyena', open: four('badger'), prep: g => { inPlayH(g); g.vulture = [8, 1]; buried(g, [4, 3]); g.turn = 'hyena'; g.hunt.hs.hyena.p = [5, 3]; must(HU.hunterMove(g, [4, 3]), 'hyena onto the burrow'); g.turn = 'badger'; }, sq: [4, 3], themes: ['bw', 'nature'], act: g => must(HU.hunterBurst(g), 'burst'), slide: true, ends: [[4, 3], [6, 3]] },
    // the ostrich stands two squares off, so it sees both the hyena on that square and the vulture leaving it
    { name: 'the vulture is caught and thrown, on the ostrich phone', open: two('hyena', 'blue'), prep: g => { inPlay3(g); g.ostrich = [6, 3]; g.three.h = [5, 4]; g.vulture = SQ.slice(); g.turn = 'hunter'; }, sq: SQ, themes: ['bw', 'classic', 'nature', 'comic'], act: g => must(T3.hunterMove(g, SQ), 'the catch'), slide: true, ends: g => [g.three.h.slice()].concat(Math.max(Math.abs(g.vulture[0] - SQ[0]), Math.abs(g.vulture[1] - SQ[1])) ? [g.vulture.slice()] : []) },
  ];
  for (const c of MOVES) for (const theme of c.themes) await run('motion: ' + c.name + ' ' + theme, async fail => {
    const P = await page(TALL, theme, false); try {
      const room = await begin(P, c); await settle(P); await P.waitForTimeout(700);
      const was = await P.evaluate(READ), cell = was.cells[c.sq.join(',')];
      await P.evaluate(REC, READ.toString()); await P.evaluate(() => { window.__was = UI._S(); }); c.act(room.g); clearTimeout(room.aiT); room.aiT = 1; server.broadcast(room);
      await P.waitForFunction(() => UI._S() !== window.__was, null, { timeout: 20000 }); await P.waitForTimeout(c.slide ? 1500 : 900); await settle(P); await P.waitForTimeout(500);
      const got = await P.evaluate(() => { window.__stop = 1; return { f: window.__f, runs: window.__runs }; }), r = await P.evaluate(READ);
      const fr = got.f.filter(x => !x.up), runs = got.runs.map(q => q.filter(x => !x.up)).filter(q => q.length), all = fr.concat(...runs);
      const over = b => b.l < cell.r - 1 && b.r > cell.l + 1 && b.t < cell.b - 1 && b.b > cell.t + 1;
      const deep = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2.5;
      const bad = all.filter(x => x.an.some((a, i) => x.an.slice(i + 1).some(o => over(a.b) && over(o.b) && deep(a.b, o.b))));
      // the recording starts with the board as it was before the move and ends with it as it ended up: nothing between them went unrecorded
      const same = (x, y) => Math.max(Math.abs(x.l - y.l), Math.abs(x.t - y.t), Math.abs(x.r - y.r), Math.abs(x.b - y.b)) < 1.5;
      const holds = (f, q) => !!f && f.an.length === q.an.length && q.an.every(a => f.an.some(o => o.k === a.k && same(o.b, a.b)));
      if (!holds(fr[0], was)) fail('the board before the move was not recorded');
      if (!holds(fr[fr.length - 1], r)) fail('the recording stops before the move ended');
      if (bad.length) fail('one covers the other on ' + bad.length + ' of ' + all.length + ' frames, first at ' + bad[0].t + ' ms ' + bad[0].an.map(a => a.k + bs(a.b)).join(' '));
      // a slide: the sliding animal was run through from start to end, and it really travels
      const far = (a, b) => Math.hypot(a.l + a.r - b.l - b.r, a.t + a.b - b.t - b.b) / 2;
      if (c.slide && !runs.some(q => q[0].an.some(a => a.m && q[q.length - 1].an.some(o => o.k === a.k && o.m && far(a.b, o.b) >= cell.w * 0.9)))) fail('the slide was not seen');
      // the same animal never leaps: centre by more than a square, or size by more than a third, from one step to the next (slides only: an ordinary move is redrawn in one step, as it always has been)
      const leap = (q, near) => { for (let i = 1; i < q.length; i++) { if (near && q[i].t - q[i - 1].t > 60) continue; for (const a of q[i].an) { const w = q[i - 1].an.find(o => o.k === a.k && o.m === a.m); if (!w) continue; const d = far(a.b, w.b); if (d > cell.w * 1.1) fail(a.k + ' jumped ' + f1(d) + ' px at ' + q[i].t + ' ms'); else if (Math.abs(a.b.w - w.b.w) > cell.w * 0.34) fail(a.k + ' changed size at once, ' + f1(w.b.w) + ' to ' + f1(a.b.w) + ' px at ' + q[i].t + ' ms'); } } };
      if (c.slide) { leap(fr, true); for (const q of runs) leap(q, false); }
      const ends = typeof c.ends === 'function' ? c.ends(room.g) : c.ends;
      for (const p of ends) { const on = r.an.filter(a => a.at === p.join(',')); if (on.length !== 1) fail('after: ' + on.length + ' animals on ' + p); else if (on[0].b.w < cell.w * 0.7) fail('after: ' + on[0].k + ' is still small, ' + f1(on[0].b.w) + ' px'); }
    } finally { await P.context().close(); } });

  if (errs.length) fails.push('page errors'), console.log('page errors', [...new Set(errs)].slice(0, 5));
  console.log('smallest animal on a shared square, px on the glass:', JSON.stringify(Object.fromEntries(Object.entries(small).map(([k, v]) => [k, f1(v)]))));
  await br.close(); console.log(fails.length ? 'FAIL e2e-share-square: ' + fails.length + ' of ' + n + ' checks' : 'PASS e2e-share-square (' + n + ' checks)'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
