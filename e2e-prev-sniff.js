// The vulture's phone keeps the outlines of the landing before the last one, in a lighter look (Brian, 2026-12-23: "Keep old outlines, faded"), and a set
// goes away when that phone sees an ostrich pick an egg up from one of its squares (Brian, 2026-12-23: "C!"). WebKit; reads the marks really drawn.
// Rules and who is sent what: testprevsniff.js. PREV_SHOTS=<folder> saves pictures. PREV_ONLY=<text> runs the cases with that text in the name.
process.env.PORT = process.env.PORT || '4941'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '9000000'; process.env.BO_CLOCKMS = '9000000'; process.env.BO_H3START = '8,6';
const { webkit, devices } = require('playwright-core'); const fs = require('fs'), server = require('./server.js'), B = require('./game.js'), T3 = require('./three.js');
const U = 'http://localhost:' + process.env.PORT + '/', SHOTS = process.env.PREV_SHOTS || '', ONLY = process.env.PREV_ONLY || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ALL = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'], MAIN = ['bw', 'classic', 'comic'];
const must = (x, w) => { if (!x) throw new Error('the rules refused: ' + w); };
const base = (ost, three) => g => { for (const p of [[2, 1], [6, 1], [2, 5]]) must(B.placeEgg(g, p), 'egg'); must(three ? T3.placeOstrich3(g, ost) : B.placeOstrich(g, ost), 'ostrich'); g.round = 5; g.eggs.forEach(e => e.lastWarm = 5); };
const land = (g, p, from) => { g.turn = 'red'; g.vulture = from; must(B.vultureFly(g, p), 'fly ' + p); };
const two2 = role => ({ t: 'create', role, ai: 'normal' }), three = role => ({ t: 'create', three: 1, role, kind: 'hyena', bots: ['blue', 'red', 'hunter'].filter(r => r !== role) });
const around = (c, not = []) => { const r = []; for (let y = c[1] - 1; y <= c[1] + 1; y++) for (let x = c[0] - 1; x <= c[0] + 1; x++) if ((x !== c[0] || y !== c[1]) && x >= 0 && y >= 0 && x < 9 && y < 7 && !not.includes(x + ',' + y)) r.push(x + ',' + y); return r.sort(); };
const minus = (a, b) => a.filter(k => !b.includes(k)); const ROCKS = ['4,0', '4,6'];
const A = [3, 2], NEW = [5, 1], sA = around(A, ROCKS), sNew = around(NEW, ROCKS);
const CASES = [
  { name: 'two yes landings, side by side and one overlap', themes: ALL, prep: g => { base([0, 3])(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); }, now: sNew, old: minus(sA, sNew), shot: 1 },
  { name: 'a first landing alone', themes: MAIN, prep: g => { base([0, 3])(g); land(g, A, [3, 4]); }, now: sA, old: [] },
  { name: 'yes then no next door', themes: MAIN, prep: g => { base([0, 3])(g); land(g, A, [3, 4]); land(g, [4, 3], [6, 3]); }, now: [], old: ['2,1', '2,2', '2,3', '3,1', '4,1'], shot: 1 },
  { name: 'a third landing', themes: MAIN, prep: g => { base([0, 3])(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); land(g, [3, 5], [5, 5]); }, now: around([3, 5], ROCKS), old: sNew },
  { name: 'before a pick-up', themes: MAIN, prep: g => { base([2, 1])(g); land(g, NEW, [5, 3]); land(g, A, [3, 4]); }, now: sA, old: minus(sNew, sA), shot: 1 },
  { name: 'after a pick-up it saw', themes: MAIN, prep: g => { base([2, 1])(g); land(g, NEW, [5, 3]); land(g, A, [3, 4]); }, act: g => must(B.ostrichStep(g, [1, 2], true), 'lift'), now: [], old: sNew, shot: 1 },
  { name: 'a phone with an older game.js', themes: ['bw'], page: () => { delete BO.olderSniff; delete BO.inOlder; }, prep: g => { base([0, 3])(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); }, now: sNew, old: [] },
  { name: 'a view without the older set', themes: ['bw'], prep: g => { base([0, 3])(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); delete g.sniffOld; }, now: sNew, old: [] },
  { name: 'three players, vulture phone', open: three('red'), themes: ['bw', 'nature'], prep: g => { base([0, 3], 1)(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); }, now: sNew, old: minus(sA, sNew) },
  { name: 'three players, ostrich phone', open: three('blue'), themes: ['bw', 'nature'], prep: g => { base([0, 3], 1)(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); }, now: [], old: [] },
  { name: 'three players, hunter phone', open: three('hunter'), themes: ['bw', 'nature'], prep: g => { base([0, 3], 1)(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); }, now: [], old: [] },
  { name: 'two players, ostrich phone', open: two2('blue'), themes: ['bw'], prep: g => { base([0, 3])(g); land(g, A, [3, 4]); land(g, NEW, [5, 3]); }, now: [], old: [] },
];
const READ = () => { const cols = UI._S().cfg.cols; return [...document.querySelectorAll('#board .cell')].flatMap((c, i) => [...c.querySelectorAll('.cmark.cm-egg:not(.is)')].map(e => { const m = e.querySelector('.mk'), s = getComputedStyle(m), r = e.getBoundingClientRect(), q = c.getBoundingClientRect();
  return { k: (i % cols) + ',' + Math.floor(i / cols), older: e.classList.contains('older'), look: s.strokeDasharray + ' ' + s.strokeLinecap + ' ' + s.strokeWidth, w: r.width / q.width, seen: s.visibility === 'visible' && +getComputedStyle(e).opacity > 0.5 && r.width > 8 && r.left >= q.left && r.right <= q.right && r.top >= q.top && r.bottom <= q.bottom, tip: (c.dataset.tip || '').includes('Egg may be here.') || !!c.querySelector('.pc.po') }; })); };
(async () => {
  const br = await webkit.launch(), errs = []; let n = 0, bad = 0;
  for (const c of CASES) for (const theme of c.themes) { const name = c.name + ' ' + theme; if (ONLY && !name.includes(ONLY)) continue; n++; const f = [];
    const x = await br.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), P = await x.newPage(); P.on('pageerror', e => errs.push(e.message));
    try {
      await P.addInitScript(t => { for (const k of ['bo_hs_off', 'bo_hints_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_muted', 'bo_bw_default']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); localStorage.setItem('bo_theme', t); }, theme);
      await P.goto(U); const had = new Set(server.rooms.keys()); await P.evaluate(m => UI.open(m), c.open || two2('red')); let room; for (let i = 0; i < 100 && !(room = [...server.rooms.values()].find(r => !had.has(r.code))); i++) await P.waitForTimeout(30);
      await P.waitForFunction(() => window.UI && UI._S() && document.querySelector('#board .cell')); clearTimeout(room.aiT); room.aiT = 1; if (c.page) await P.evaluate(c.page); c.prep(room.g); server.broadcast(room); await P.waitForFunction(() => UI._S().phase === 'play'); await P.waitForTimeout(400);
      if (c.act) { c.act(room.g); server.broadcast(room); } await P.waitForTimeout(1600);
      const m = await P.evaluate(READ), pick = o => m.filter(e => e.older === o).map(e => e.k).sort();
      for (const [o, want] of [[false, c.now], [true, c.old]]) if (JSON.stringify(pick(o)) !== JSON.stringify(want.slice().sort())) f.push((o ? 'lighter' : 'usual') + ' outlines on ' + pick(o).join(' ') + ', want ' + want.join(' '));
      if (new Set(m.map(e => e.k)).size !== m.length) f.push('two outlines on one square'); const L = o => [...new Set(m.filter(e => e.older === o).map(e => e.look))];
      if (c.now.length && c.old.length && (L(false).length !== 1 || L(true).length !== 1 || L(false)[0] === L(true)[0])) f.push('the two looks are not plainly two: ' + L(false) + ' / ' + L(true));
      if (m.some(e => !e.seen || e.w < 0.25)) f.push('an outline is hidden, tiny or out of its square'); if (m.some(e => !e.tip)) f.push('an outline without its tip') /* the ostrich\'s square says The ostrich, as before */;
      if (SHOTS && c.shot && MAIN.concat('nature', 'neon', 'golden').includes(theme)) await P.screenshot({ path: SHOTS + '/' + name.replace(/[^a-z0-9]+/gi, '-') + '.png' });
    } catch (e) { f.push('stopped: ' + String(e.message).split('\n')[0]); } finally { await x.close(); }
    if (f.length) bad++; console.log((f.length ? 'not ok ' : 'ok ') + name + (f.length ? ': ' + f.join('; ') : '')); }
  if (errs.length) { bad++; console.log('page errors', [...new Set(errs)].slice(0, 4)); }
  await br.close(); console.log(bad ? 'FAIL e2e-prev-sniff: ' + bad + ' of ' + n : 'PASS e2e-prev-sniff (' + n + ' checks)'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
