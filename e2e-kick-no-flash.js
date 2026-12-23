// The board keeps its theme through a kick (Brian, 2026-12-23: "just before the illustration of the kick, it flashed to black-and-white view of the board").
// Five phones (two ostriches, two vultures, a hyena), full rules, every frame checked on every phone from before the hit until the board is back:
//  1. the theme never changes, and no plain bird is ever drawn over or instead of the theme's own; a bird is never drawn twice;
//  2. the frozen board under "Look out!" has the same squares as the board before it;
//  3. no blank sheet covers the board before the cartoon card has finished sliding up;
//  4. the little board inside a wrapping hyena kick has the squares of this phone's own theme, not white and grey ones (Black and white itself keeps them).
// The other cartoons use the same card, so a stone, an egg smash and a catch are checked too.
process.env.PORT = '4094'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000'; process.env.BO_NOSTORE = '1';
const { webkit, devices } = require('playwright-core'), assert = require('assert'), fs = require('fs');
const server = require('./server.js'), T = require('./team.js');
const U = 'http://localhost:4094/', OUT = 'shots/kick-no-flash/', SEATS = ['o1', 'o2', 'v1', 'v2', 'hyena']; fs.mkdirSync(OUT, { recursive: true });

// Runs in the page: records what is painted on every frame, folding equal frames together.
const REC = () => {
  window.__rec = []; const mine = window.__run = {};
  const vis = e => getComputedStyle(e).visibility === 'visible';
  const paint = e => { const c = getComputedStyle(e); return c.backgroundColor + ' ' + c.backgroundImage; };
  const plainSq = c => /^cell( alt)?( fog)?$/.test(c.className);
  const shades = q => [...new Set([...document.querySelectorAll(q)].filter(plainSq).map(paint))].sort();
  const f = () => {
    if (window.__run !== mine) return;
    const board = document.getElementById('board'), top = board.getBoundingClientRect().top, fx = document.getElementById('fx');
    const o = { theme: document.documentElement.getAttribute('data-theme'), bad: [] };
    const plain = [...document.querySelectorAll('#board .pc:not(.ph), #boardhold .pc:not(.ph)')].filter(e => vis(e) && !e.classList.contains('ambushsee')).length;
    if (plain && o.theme !== 'bw' && o.theme !== 'classic') o.bad.push('plain birds drawn: ' + plain);
    const copies = [...new Set([...document.querySelectorAll('.push-motion[data-moving="1"], .partial-motion[data-moving="1"]')].map(l => l.dataset.sprite))];
    for (const id of copies) { const s = fx && vis(fx) && fx.querySelector('.spr-' + id); if (s && vis(s)) o.bad.push('bird ' + id + ' drawn twice'); }
    const live = shades('#board > .cell'), hold = shades('#boardhold > .cell');
    if (!window.__shades) window.__shades = live;
    for (const s of hold) if (!window.__shades.includes(s) && !live.includes(s)) o.bad.push('frozen board has a square of ' + s);
    const card = document.querySelector('#cutaway .cutaway-card');
    if (card) {
      o.card = document.getElementById('cutaway').dataset.scene;
      const rising = card.getBoundingClientRect().top > top + 6, sheet = document.querySelector('#cutaway .cutaway-sheet');
      if (rising) o.rising = true;
      if (rising && sheet) { const c = getComputedStyle(sheet); if (c.visibility === 'visible' && +c.opacity > 0.01 && !/, 0\)$|transparent/.test(c.backgroundColor)) o.bad.push('blank sheet over the board before the card: ' + c.backgroundColor); }
      const strip = card.querySelector('.cutaway-path');
      if (strip && +getComputedStyle(strip).opacity > 0) {
        o.strip = true;
        const live = o.theme === 'bw' ? ['rgb(236, 236, 236) none', 'rgb(255, 255, 255) none'] : shades('#board > .cell'); // Black and white keeps its white and grey strip
        const off = [...new Set([...strip.querySelectorAll('i')].map(paint))].filter(s => !live.includes(s)); if (off.length) o.bad.push('little board squares are not the theme\'s: ' + off.join(' / '));
        if (o.theme !== 'bw' && paint(strip) !== paint(board)) o.bad.push('little board ground is not the theme\'s: ' + paint(strip).slice(0, 80));
      }
    }
    const k = JSON.stringify(o), l = window.__rec[window.__rec.length - 1];
    if (l && l.k === k) l.n++; else window.__rec.push({ k, n: 1 });
    requestAnimationFrame(f);
  };
  window.__shades = null; f();
};
// Real pixels: the average colour of one square in a screenshot.
const squareColour = (p, png, box, x, y) => p.evaluate(async ({ src, box, x, y }) => {
  const im = new Image(); im.src = src; await im.decode(); const k = im.naturalWidth / innerWidth, c = document.createElement('canvas'), w = box.width / 9, h = box.height / 7;
  c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(im, (box.x + (x + .25) * w) * k, (box.y + (y + .25) * h) * k, w * .5 * k, h * .5 * k, 0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3);
}, { src: 'data:image/png;base64,' + png.toString('base64'), box, x, y });

(async () => {
  const b = await webkit.launch(), errs = [], P = {}; let link;
  for (const s of SEATS) {
    const p = P[s] = await (await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_muted', 'bo_bw_default']) localStorage.setItem(k, '1'); });
    p.on('pageerror', e => errs.push(s + ' ' + e.message));
    if (!link) { await p.goto(U); await p.click('#playFriend'); await p.waitForSelector('#lobbyCode:not(:empty)'); link = (await p.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, U.slice(0, -1)); }
    else { await p.goto(link); await p.waitForSelector('#roomLobby'); }
  }
  await P.o1.waitForSelector('[data-role="v2"]');
  for (const s of SEATS) { await P[s].click(`[data-role="${s}"]`); await P[s].waitForFunction(() => LobbyUI.get().roles.some(r => r.mine)); }
  await P.o1.click('#startGame'); for (const s of SEATS) await P[s].waitForSelector('#board .cell');
  const room = [...server.rooms.values()].find(r => r.team && r.n === 5), g = room.g;
  const at = (turn, pos, hunter) => {
    [[0, 3], [3, 0], [8, 2], [5, 0]].forEach((p, i) => Object.assign(g.eggs[i] || (g.eggs[i] = { id: i, nest: i >> 1 }), { pos: p, alive: true, lastWarm: g.round }));
    for (const s of ['o1', 'o2', 'v1', 'v2']) Object.assign(g.b[s], { pos: pos[s], out: false, catches: 0, skip: 0 });
    Object.assign(g.b.o1, { carrying: null, hunger: 10 }); Object.assign(g.b.o2, { carrying: null, hunger: 10 }); g.b.v1.stones = g.b.v2.stones = 1;
    Object.assign(g.h, { kind: 'hyena', burrowed: false, pounce: false, p: hunter }); g.marks = {}; g.phase = 'play'; g.turn = turn; room.aiT = 1;
  };
  const EVENTS = {
    // two birds near enough to see each other, one kicked across open ground
    kick: { pos: { o1: [2, 2], v1: [3, 2], o2: [6, 1], v2: [6, 4] }, h: [4, 5], turn: 'o1', act: { a: 'kick', p: [3, 2] } },
    // the hyena goes off one edge and comes back on the other: the cartoon has the little board
    wrap: { pos: { o1: [1, 3], v1: [4, 2], o2: [4, 4], v2: [7, 3] }, h: [0, 3], turn: 'o1', act: { a: 'kick', p: [0, 3] }, strip: true },
    stone: { pos: { o1: [2, 2], v1: [3, 4], o2: [6, 1], v2: [6, 5] }, h: [4, 4], turn: 'v1', act: { a: 'throw', p: [4, 4] } },
    smash: { pos: { o1: [2, 2], v1: [7, 2], o2: [6, 5], v2: [3, 5] }, h: [0, 6], turn: 'v1', act: { a: 'throw', p: [8, 2] } },
    catch: { pos: { o1: [3, 3], v1: [5, 3], o2: [4, 3], v2: [8, 5] }, h: [4, 1], turn: 'hunter', act: { a: 'hmove', p: [4, 3] } }
  };
  const failures = [];
  const play = async (name, theme) => {
    const e = EVENTS[name], tag = name + ' in ' + theme;
    for (const s of SEATS) await P[s].evaluate(t => THEME.set(t), theme);
    at(e.turn, e.pos, e.h);
    if (e.strip) for (let r = g.round; r < g.round + 20; r++) { const c = structuredClone(g); c.round = r; T.ostrichKick(c, 'o1', e.act.p); if (c.lastKick.wrap) { g.round = r; break; } } // the landing is picked by the round; take one that goes round the edge
    server.broadcast(room); await P.o1.waitForTimeout(1800);
    const boxOf = q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const look = P.v2, png0 = e.strip && await look.screenshot(), box0 = e.strip && await look.evaluate(boxOf, '#board');
    for (const s of SEATS) await P[s].evaluate(REC);
    assert.ok(server.actT(room, e.turn, e.act), tag + ' happened'); room.aiT = 1;
    if (e.strip) assert.ok(g.lastKick.wrap, tag + ' went round the edge');
    server.broadcast(room);
    if (e.strip && theme !== 'bw') { // what the eye sees, on Vulture 2's phone
      await look.waitForFunction(() => { const s = document.querySelector('.cutaway-path'); return s && +getComputedStyle(s).opacity === 1; }, null, { timeout: 8000, polling: 'raf' });
      const box = await look.evaluate(boxOf, '.cutaway-path'), png = await look.screenshot({ path: OUT + theme + '-little-board.png' });
      for (const [x, y] of [[2, 6], [3, 6]]) { const was = await squareColour(look, png0, box0, x, y), now = await squareColour(look, png, box, x, y), d = Math.max(...was.map((v, i) => Math.abs(v - now[i]))); if (d > 36) failures.push(`${tag}: square ${x},${y} of the little board is painted rgb(${now}), the real one is rgb(${was})`); }
    }
    for (const s of SEATS) await P[s].waitForFunction(() => __rec.some(r => /"card"/.test(r.k)) && !CUTAWAYS.busy() && !document.querySelector('#cutaway,#boardhold,.push-motion,.partial-motion'), null, { timeout: 25000 });
    let strips = 0, rising = 0;
    for (const s of SEATS) {
      const rec = (await P[s].evaluate(() => { window.__run = null; return __rec; })).map(r => ({ ...JSON.parse(r.k), n: r.n }));
      if (rec.some(r => r.strip)) strips++; if (rec.some(r => r.rising)) rising++;
      const odd = rec.filter(r => r.theme !== theme); if (odd.length) failures.push(`${tag}, ${s}: theme became ${odd[0].theme}`);
      const bad = {}; for (const r of rec) for (const x of r.bad) bad[x] = (bad[x] || 0) + r.n;
      for (const x in bad) failures.push(`${tag}, ${s}: ${x} (${bad[x]} frames)`);
    }
    assert.ok(rising, tag + ': the card was caught on its way up');
    if (e.strip) assert.ok(strips >= 3, tag + ': the little board was seen on ' + strips + ' phones');
    console.log((failures.some(f => f.startsWith(tag)) ? 'not ok ' : 'ok ') + tag);
  };
  for (const n of Object.keys(EVENTS)) await play(n, 'notes');
  for (const t of ['nature', 'comic', 'neon', 'classic', 'bw']) await play('wrap', t);
  assert.deepEqual(failures, [], failures.length + ' flashes:\n' + failures.join('\n'));
  assert.deepEqual(errs, []);
  await b.close(); console.log('PASS e2e-kick-no-flash'); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
