// A hunter square that may have both a bird and an egg must show both marks:
// eggs stay top-left, every bird mark sits bottom-right (even when it is alone).
// Neither mark runs over the square's edge or over the other mark.
// Bird "may be here" marks use the same dash and stroke as egg "may be here" marks.
// Bird marks stay inside the hunter's sense/move area; every sense square keeps its striped highlight.
process.env.PORT = process.env.PORT || '0';
process.env.BO_BOTMS = '400';
process.env.BO_NOSTORE = '1';
process.env.BO_CLOCKMS = '60000';
delete process.env.BO_HUNTER_EGGS;
const assert = require('assert'), path = require('path');
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(__dirname, 'node_modules', '.pw-browsers');
const { webkit, devices } = require('playwright-core');
const httpServer = require('./server.js');
const B = require('./game.js');
const ES = require('./eggsense.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function portReady() {
  return new Promise(res => {
    if (httpServer.listening) return res(httpServer.address().port);
    httpServer.once('listening', () => res(httpServer.address().port));
  });
}

const parseDash = s => (!s || s === 'none') ? null : String(s).split(/[,\s]+/).filter(Boolean).map(parseFloat);
const sameDash = (a, b) => {
  const da = parseDash(a), db = parseDash(b);
  if (!da || !db || da.length !== db.length) return false;
  return da.every((n, i) => Math.abs(n - db[i]) < 0.2);
};

(async () => {
  const port = await portReady();
  const b = await webkit.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const P = await ctx.newPage();
  await P.emulateMedia({ reducedMotion: 'reduce' });
  await P.addInitScript(() => {
    localStorage.setItem('bo_theme', 'classic');
    localStorage.setItem('bo_bw_default', '1');
    for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_tips_off', 'bo_card_off', 'bo_muted']) localStorage.setItem(k, '1');
    for (const r of ['blue', 'red', 'hunter', 'hyena', 'badger']) localStorage.setItem('bo_walk_' + r, '1');
  });
  await P.goto('http://localhost:' + port + '/');
  await P.fill('#codeIn', 'eggs'); await P.click('#joinBtn');
  await P.waitForFunction(() => !!document.querySelector('#roomLobby:not(.hidden)') || !!(window.UI && UI._S && UI._S()), null, { timeout: 10000 });
  await sleep(300);
  await P.evaluate(() => { UI.send({ t: 'lobby', a: 'bots', n: 2 }); UI.send({ t: 'lobby', a: 'role', role: 'hunter', kind: 'hyena' }); });
  await sleep(300);
  await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
  await P.waitForSelector('#board .cell');
  await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play'; }, null, { timeout: 20000 });
  const go = P.locator('#surprise-go button'); if (await go.count()) await go.click().catch(() => {});
  await sleep(200);
  const room = httpServer.rooms.get('EGGS');
  assert.ok(room && room.g && room.g.three, 'EGGS game is running');
  const g = room.g, t = g.three;
  const live = g.eggs.slice();
  while (live.length < 3) live.push({ id: live.length, pos: [0, 0], alive: true, lastWarm: 0 });
  g.eggs = live.slice(0, 3).map((e, i) => Object.assign({}, e, { id: i, pos: [[2, 2], [6, 5], [2, 5]][i].slice(), alive: true, lastWarm: 0 }));
  g.carrying = null;
  g.ostrich = [8, 0];
  g.vulture = [8, 6];
  t.h = [3, 3];
  t.pounce = false; t.sense = true; t.burrowed = false;
  t.senseSeq = (t.senseSeq || 0) + 1;
  g.marks = {};
  t.eggSniff = null; t.eggMem = []; t.eggFound = {}; t.eggFoundAt = {};
  g.phase = 'play'; g.turn = 'hunter';
  ES.sniff(g, t, [3, 3], ES.eggs1(g), ES.guard1(g));
  httpServer.broadcast(room);
  await sleep(500);
  const info = await P.evaluate(() => {
    const cells = [...document.querySelectorAll('#board .cell')];
    const box = (el, r) => {
      if (!el) return null;
      const q = el.getBoundingClientRect();
      return { x: q.left - r.left, y: q.top - r.top, w: q.width, h: q.height, cx: (q.left + q.right) / 2 - r.left, cy: (q.top + q.bottom) / 2 - r.top };
    };
    // Use the svg if it extends past the mark box (overflow:visible strokes).
    const markBox = (sel, r) => {
      const el = sel; if (!el) return null;
      const svg = el.querySelector && el.querySelector('svg');
      return box(svg || el, r);
    };
    const dashOf = el => {
      if (!el) return null;
      const mk = el.querySelector('.mk'), md = el.querySelector('.mk-d');
      const a = mk ? getComputedStyle(mk) : null, b = md ? getComputedStyle(md) : null;
      return a ? { dash: a.strokeDasharray, width: a.strokeWidth, fill: a.fill, dashD: b && b.strokeDasharray, widthD: b && b.strokeWidth, offD: b && b.strokeDashoffset } : null;
    };
    const frameOn = c => {
      const before = getComputedStyle(c, '::before'), after = getComputedStyle(c, '::after');
      const shown = ps => ps && ps.content !== 'none' && ps.content !== 'normal' && ps.display !== 'none' && ps.opacity !== '0';
      return shown(before) || shown(after);
    };
    const S = UI._S();
    return {
      hunter: S.hunter && S.hunter.slice(),
      senseRange: S.h3 && S.h3.senseRange,
      cells: cells.map((c, i) => {
        const r = c.getBoundingClientRect();
        const egg = c.querySelector(':scope > .cmark.cm-egg:not(.is)');
        const bird = c.querySelector(':scope > .cmark.cm-bird');
        const x = i % 9, y = Math.floor(i / 9);
        return {
          x, y, w: r.width, h: r.height,
          egg: markBox(egg, r), bird: markBox(bird, r),
          eggDash: dashOf(egg), birdDash: dashOf(bird),
          sense: c.classList.contains('sense'),
          legal: c.classList.contains('legal'),
          wrecked: c.classList.contains('hit') || !!c.querySelector('.ic-hit'),
          hasPiece: !!c.querySelector(':scope > .pc'),
          frame: frameOn(c),
          ytag: c.classList.contains('ytag')
        };
      })
    };
  });
  const cells = info.cells;
  const both = cells.filter(c => c.egg && c.bird);
  const birdOnly = cells.filter(c => c.bird && !c.egg);
  const eggOnly = cells.filter(c => c.egg && !c.bird);
  assert.ok(both.length >= 1, 'a square that may have a bird and an egg shows both marks, not just one');
  const inside = (b, cell) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= cell.w + 0.5 && b.y + b.h <= cell.h + 0.5;
  const overlap = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  for (const c of both) {
    assert.ok(c.egg.cx / c.w < 0.4 && c.egg.cy / c.h < 0.4, 'shared egg stays top-left ' + JSON.stringify(c));
    assert.ok(c.bird.cx / c.w > 0.6 && c.bird.cy / c.h > 0.6, 'shared bird sits bottom-right ' + JSON.stringify(c));
    assert.ok(inside(c.egg, c) && inside(c.bird, c), 'shared marks stay inside the square ' + JSON.stringify(c));
    assert.ok(!overlap(c.egg, c.bird), 'shared marks do not overlap each other ' + JSON.stringify(c));
  }
  assert.ok(birdOnly.length >= 1, 'some squares still have only a bird');
  for (const c of birdOnly) {
    assert.ok(c.bird.cx / c.w > 0.6 && c.bird.cy / c.h > 0.6, 'a lone bird sits bottom-right ' + JSON.stringify({ x: c.x, y: c.y, bird: c.bird, w: c.w, h: c.h }));
    assert.ok(inside(c.bird, c), 'a lone bird stays inside the square ' + JSON.stringify({ x: c.x, y: c.y, bird: c.bird, w: c.w, h: c.h }));
  }
  for (const c of eggOnly) {
    assert.ok(c.egg.cx / c.w < 0.4 && c.egg.cy / c.h < 0.4, 'a lone egg stays top-left ' + JSON.stringify(c));
  }

  const eggDash = (both[0] || eggOnly[0]).eggDash;
  assert.ok(eggDash, 'an egg may-be-here mark is on the board to compare dashes');
  const birdDashes = cells.filter(c => c.birdDash).map(c => c.birdDash);
  assert.ok(birdDashes.length >= 1, 'bird may-be-here marks are on the board');
  for (const d of birdDashes) {
    assert.ok(sameDash(d.dash, eggDash.dash) && sameDash(d.dashD, eggDash.dashD), 'bird may-be-here dash matches the egg: ' + JSON.stringify({ bird: d, egg: eggDash }));
    assert.equal(d.width, eggDash.width, 'bird may-be-here stroke width matches the egg');
    assert.equal(d.widthD, eggDash.widthD, 'bird may-be-here dark stroke width matches the egg');
    assert.equal(d.fill, 'none', 'bird may-be-here stays unfilled');
    assert.ok(parseDash(d.dash) && parseDash(d.dash)[0] > 0, 'bird may-be-here is dashed, not solid');
  }

  // Sense vs move: on this open board the hunter's walk and sense are both 2.
  // Every square you can sense (except the hunter's own) is lit and striped; bird marks stay inside that area.
  const hx = info.hunter[0], hy = info.hunter[1], r = info.senseRange;
  assert.equal(r, 2, 'this setup uses ordinary hunter sense 2');
  const inDisk = (c, rad) => Math.max(Math.abs(c.x - hx), Math.abs(c.y - hy)) <= rad;
  const senseCells = cells.filter(c => c.sense);
  const legalCells = cells.filter(c => c.legal);
  const markCells = cells.filter(c => c.bird || c.egg);
  assert.ok(senseCells.length >= 1 && legalCells.length >= 1, 'the hunter still has sense stripes and lit move squares');
  for (const c of markCells) {
    assert.ok(c.sense, 'no mark sits outside the sense area ' + c.x + ',' + c.y);
    assert.ok(inDisk(c, r), 'every marked square is inside the sense disk ' + c.x + ',' + c.y);
  }
  for (const c of senseCells) {
    assert.ok(inDisk(c, r), 'a sense square is inside the sense disk ' + c.x + ',' + c.y);
    if (c.hasPiece) continue; // the hunter's own square: the piece fills it, so there is no frame
    assert.ok(c.frame, 'every sense square except the hunter\'s own keeps its striped highlight ' + c.x + ',' + c.y);
    if (!c.wrecked) assert.ok(c.legal, 'every open sense square (not the hunter\'s own, not wrecked) is also a lit move square ' + c.x + ',' + c.y);
  }
  for (const c of legalCells) {
    assert.ok(c.sense, 'every lit move square is inside the sense area ' + c.x + ',' + c.y);
    assert.ok(c.frame, 'every lit move square still has its striped highlight ' + c.x + ',' + c.y);
  }
  const own = cells.find(c => c.x === hx && c.y === hy);
  assert.ok(own && own.sense && own.hasPiece && !own.legal && !own.bird, 'the hunter\'s own square is in the sense disk, is not a move, and has no bird mark');

  const birds = ['blue', 'red'].map(s => httpServer.view3(room, s));
  assert.ok(birds.every(v => !v.hunterEggs), 'birds still do not see the hunter egg outlines');
  await b.close();
  httpServer.close();
  console.log('testmarkoverlap ok (' + both.length + ' shared squares, ' + birdOnly.length + ' bird-only, ' + senseCells.length + ' sense, ' + legalCells.length + ' legal)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
