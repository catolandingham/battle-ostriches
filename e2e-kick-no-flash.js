// The board keeps its theme through a kick (Brian, 2026-12-23: "just before the illustration of the kick, it flashed to black-and-white view of the board").
// Five phones (two ostriches, two vultures, a hyena), full rules, every frame checked on every phone from before the hit until the board is back:
//  1. the theme never changes, and no plain bird is ever drawn over or instead of the theme's own; a bird is never drawn twice;
//  2. the frozen board under "Look out!" has the same squares as the board before it;
//  3. no blank sheet covers the board before the cartoon card has finished sliding up;
//  4. the little board inside a wrapping hyena kick has the squares of this phone's own theme, not white and grey ones (Black and white itself keeps them).
//  5. in every theme that draws the birds on their own layer (#fx), each bird this phone was showing is painted by exactly one layer, never none and never two,
//     until the card covers the board, and again from the moment the card leaves; and the frozen birds look the same as the live ones, on the same spot.
//  6. nothing of the result shows before the card, in all fourteen themes: the live squares under the frozen board are out of sight, and the frozen board
//     looks the same as the live one did just before (screenshots, square by square, the landing square included; the YOU tag is left out, it has already moved);
//  7. the striped frames on the squares you can sense stay on the frozen board.
// The other cartoons use the same card, so a stone, an egg smash, a catch and (in a Hunters game) a shove and a burst are checked too.
process.env.PORT = '4094'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000'; process.env.BO_NOSTORE = '1';
const { webkit, devices } = require('playwright-core'), assert = require('assert'), fs = require('fs');
const server = require('./server.js'), T = require('./team.js'), HOLD = require('./tests/hold-timers');
const U = 'http://localhost:4094/', OUT = 'shots/kick-no-flash/', SEATS = ['o1', 'o2', 'v1', 'v2', 'hyena'],
  LAYERED = ['nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon']; fs.mkdirSync(OUT, { recursive: true });

// Runs in the page: records what is painted on every frame, folding equal frames together.
const REC = () => {
  window.__rec = []; const mine = window.__run = {};
  const vis = e => getComputedStyle(e).visibility === 'visible';
  const paint = e => { const c = getComputedStyle(e); return c.backgroundColor + ' ' + c.backgroundImage; };
  const plainSq = c => /^cell( alt)?( fog)?$/.test(c.className);
  const shades = q => [...new Set([...document.querySelectorAll(q)].filter(plainSq).map(paint))].sort();
  // Which birds are painted now, by seat, and by which layer. A bird counts only if its drawing itself is visible.
  const shown = e => { const art = e.querySelector('.aimg, svg') || e, r = art.getBoundingClientRect(); let o = 1; for (let n = art; n && n.nodeType === 1; n = n.parentElement) o *= +getComputedStyle(n).opacity; return vis(art) && o > .3 && r.width > 8 && r.height > 8; };
  const seatOf = id => { const S = UI._S(), me = S.h3 && S.h3.mySeat; return id !== 'o' && id !== 'v' ? id : /^[ov]\d$/.test(me) ? me : id === 'o' ? 'blue' : 'red'; };
  const birds = () => {
    const by = {}, add = (id, layer, e) => (by[seatOf(id)] = by[seatOf(id)] || []).push({ layer, r: e.getBoundingClientRect() });
    for (const [q, layer] of [['#fx .spr', 'live'], ['#boardhold .spr', 'frozen']]) for (const e of document.querySelectorAll(q)) if (shown(e)) add((e.className.match(/spr-(\w+)/) || [])[1], layer, e);
    for (const l of document.querySelectorAll('.push-motion[data-moving="1"], .partial-motion[data-moving="1"]')) if (l.dataset.sprite !== 'h' && shown(l)) add(l.dataset.sprite, 'sliding', l);
    return by;
  };
  // The birds the newest state puts on this phone's board.
  const onBoard = () => { const S = UI._S(), h = S.h3 || {}, out = k => h.birds && h.birds[k] && h.birds[k].out, l = []; if (S.role === 'hunter') return l;
    const on = q => q && q[0] >= 0 && q[1] >= 0; if (on(S.ostrich) && !out(seatOf('o'))) l.push(seatOf('o')); if (on(S.vulture) && !out(seatOf('v'))) l.push(seatOf('v'));
    for (const q of h.pieces || []) if (on(q.p) && /^[ov][12]$/.test(q.seat) && !out(q.seat)) l.push(q.seat); return l; };
  const stripes = q => [...document.querySelectorAll(q + ' > .cell.sense')].filter(c => ['::before', '::after'].some(w => /repeating/.test(getComputedStyle(c, w).backgroundImage))).length;
  let top0 = null, wide0 = null, first = null, gone = false, striped = null, adrift = 0;
  const f = () => {
    if (window.__run !== mine) return;
    const board = document.getElementById('board'), top = board.getBoundingClientRect().top, fx = document.getElementById('fx');
    const wide = board.getBoundingClientRect().width; if (top0 == null) { top0 = top; wide0 = wide; }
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
    if (striped == null) striped = stripes('#board');
    if (document.getElementById('boardhold')) {
      const seen = [...board.children].filter(c => +getComputedStyle(c).opacity > 0).length; if (seen) o.bad.push(`${seen} live squares can be seen under the frozen board`);
      const hc = document.getElementById('boardhold').children, off = Math.max(...[0, 62].map(i => { const p = hc[i].getBoundingClientRect(), q = board.children[i].getBoundingClientRect(); return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.right - q.right), Math.abs(p.bottom - q.bottom)); }));
      adrift = off > 1 ? adrift + 1 : 0; if (adrift > 1) o.bad.push( /* twice in a row: this runs before the browser has laid out the frame in which the size changes */ 'frozen squares are not on the board\'s own ground');
      const kept = stripes('#boardhold'); if (kept !== striped) o.bad.push(`frozen board has ${kept} striped squares, the live one had ${striped}`);
    }
    if (o.theme !== 'bw' && o.theme !== 'classic') {
      const by = birds(), held = document.getElementById('boardhold'), covered = o.card && !o.rising; if (!first) first = by; if (o.card) gone = true;
      const when = covered ? 'under the card' : o.rising ? 'while the card rises' : gone ? 'after the card' : held ? 'during Look out!' : 'before the hit';
      const now = onBoard(), want = held || !gone ? Object.keys(first) : Object.keys(first).filter(x => now.includes(x));
      if (!covered) for (const x of want) if (!by[x]) o.bad.push(`bird ${x} painted by no layer ${when}`);
      for (const x in by) if (by[x].length > 1) o.bad.push(`bird ${x} painted twice ${when}: ${by[x].map(q => q.layer).join(' and ')}`);
      if (held && Math.abs(wide - wide0) < 1) for (const x in by) { const a = first[x] && first[x][0].r, c = by[x][0].r.toJSON(); c.y -= top - top0; /* the board follows the message line when that goes from two rows to one */ if (a && Math.max(Math.abs(a.x - c.x), Math.abs(a.y - c.y), Math.abs(a.width - c.width)) > 1) o.bad.push(`frozen bird ${x} is off its spot`); }
      o.birds = Object.keys(by).length + ' ' + when;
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

// How far a patch of the screen has changed between two screenshots (average per channel, 0 to 255). Compared as 16 averaged blocks: the live layer sits on half pixels, so its thin lines are a little softer.
const patchDiff = (p, a, b, box, dy) => p.evaluate(async ({ a, b, box, dy }) => {
  const px = async (src, dy) => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const k = im.naturalWidth / innerWidth, c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.drawImage(im, box.x * k, (box.y + dy) * k, box.width * k, box.height * k, 0, 0, 24, 24);
    const q = g.getImageData(0, 0, 24, 24).data, m = new Array(4 * 4 * 3).fill(0); for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) for (let j = 0; j < 3; j++) m[((y / 6 | 0) * 4 + (x / 6 | 0)) * 3 + j] += q[(y * 24 + x) * 4 + j] / 36; return m; };
  const A = await px(a, 0), B = await px(b, dy); let d = 0; for (let i = 0; i < A.length; i++) d += Math.abs(A[i] - B[i]); return d / A.length;
}, { a: a.toString('base64'), b: b.toString('base64'), box, dy });

// The same measure for every square of the board: its most changed block. Returns { 'x,y': difference }.
const boardDiff = (p, a, b, box, dy) => p.evaluate(async ({ a, b, box, dy }) => {
  const N = 24, W = 9 * N, H = 7 * N, px = async (src, dy) => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const k = im.naturalWidth / innerWidth, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(im, box.x * k, (box.y + dy) * k, box.width * k, box.height * k, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };
  const A = await px(a, 0), B = await px(b, dy), out = {};
  for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) { let most = 0;
    for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { const t = [0, 0, 0]; for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const k = ((y * N + v * 6 + j) * W + x * N + u * 6 + i) * 4; for (let c = 0; c < 3; c++) t[c] += (A[k + c] - B[k + c]) / 36; } most = Math.max(most, ...t.map(Math.abs)); }
    out[x + ',' + y] = most; }
  return out;
}, { a: a.toString('base64'), b: b.toString('base64'), box, dy });

(async () => {
  const b = await webkit.launch(), errs = [], P = {}; let link;
  const phone = async s => {
    const p = await (await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })).newPage();
    await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_muted', 'bo_bw_default']) localStorage.setItem(k, '1'); });
    await p.addInitScript(HOLD);
    p.on('pageerror', e => errs.push(s + ' ' + e.message)); return p;
  };
  for (const s of SEATS) {
    const p = P[s] = await phone(s);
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
    kick: { pos: { o1: [2, 2], v1: [3, 2], o2: [6, 1], v2: [6, 4] }, h: [4, 5], turn: 'o1', act: { a: 'kick', p: [3, 2] }, hit: 'v1' },
    // the hyena goes off one edge and comes back on the other: the cartoon has the little board
    wrap: { pos: { o1: [1, 3], v1: [4, 2], o2: [4, 4], v2: [7, 3] }, h: [0, 3], turn: 'o1', act: { a: 'kick', p: [0, 3] }, strip: true },
    stone: { pos: { o1: [2, 2], v1: [3, 4], o2: [6, 1], v2: [6, 5] }, h: [4, 4], turn: 'v1', act: { a: 'throw', p: [4, 4] }, hit: 'hyena' },
    smash: { pos: { o1: [2, 2], v1: [7, 2], o2: [6, 5], v2: [3, 5] }, h: [0, 6], turn: 'v1', act: { a: 'throw', p: [8, 2] }, hit: 'o2' },
    catch: { pos: { o1: [3, 3], v1: [5, 3], o2: [4, 3], v2: [8, 5] }, h: [4, 1], turn: 'hunter', act: { a: 'hmove', p: [4, 3] }, hit: 'o2' }
  };
  // Shove and burst need two hunters, so they get a Hunters game of their own: an ostrich, a vulture, a hyena and a badger.
  const HS = ['blue', 'red', 'hyena', 'badger'], Q = {}; let link2, hroom = null;
  for (const s of HS) { const p = Q[s] = await phone(s); if (!link2) { await p.goto(U); await p.click('#playFriend'); await p.waitForSelector('#lobbyCode:not(:empty)'); link2 = (await p.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, U.slice(0, -1)); } else { await p.goto(link2); await p.waitForSelector('#roomLobby'); } }
  await Q.blue.waitForSelector('[data-role="badger"]');
  for (const s of HS) { await Q[s].click(`[data-role="${{ blue: 'ostrich', red: 'vulture' }[s] || s}"]`); await Q[s].waitForFunction(() => LobbyUI.get().roles.some(r => r.mine)); }
  await Q.blue.click('#startGame'); for (const s of HS) await Q[s].waitForSelector('#board .cell');
  hroom = [...server.rooms.values()].find(r => r.hunt); const hg = hroom.g;
  const atH = e => {
    [[0, 3], [3, 0], [8, 2], [5, 0]].forEach((p, i) => { const id = hg.eggs[i] ? hg.eggs[i].id : i; Object.assign(hg.eggs[i] || (hg.eggs[i] = { id, nest: i >> 1 }), { pos: p, alive: true, lastWarm: hg.round }); });
    hg.ostrich = e.pos.blue; hg.vulture = e.pos.red; hg.carrying = null; hg.marks = {}; hg.phase = 'play'; hg.turn = e.turn; hroom.aiT = 1;
    for (const h of ['hyena', 'badger']) Object.assign(hg.hunt.hs[h], { p: e.pos[h].slice(), burrowed: false, dig: 0, pounce: false, came: null, skip: 0 }, e[h] || {});
  };
  Object.assign(EVENTS, {
    shove: { hunt: true, pos: { blue: [3, 1], red: [5, 1], hyena: [5, 3], badger: [3, 3] }, turn: 'badger', act: { a: 'hmove', p: [5, 3] }, hit: 'hyena' },
    burst: { hunt: true, pos: { blue: [3, 2], red: [5, 2], hyena: [4, 3], badger: [4, 3] }, badger: { burrowed: true, dig: 2 }, hyena: { came: { to: [4, 3], dir: [0, -1] } }, turn: 'badger', act: { a: 'hburst' }, hit: 'hyena' }
  });
  const failures = [];
  let worst = 0, worstSq = 0, shots = 0, late = 0; const SQ = 22, SAME = 14; // squares: half-pixel edges of glows and stripes; the result showing through scored 45 to 84
  const play = async (name, theme, short) => {
    const e = EVENTS[name], seats = e.hunt ? HS : SEATS, F = e.hunt ? Q : P, rm = e.hunt ? hroom : room, tag = name + ' in ' + theme + (short ? ' on short phones' : '');
    for (const s of seats) await F[s].evaluate(t => { THEME.set(t); if (!document.getElementById('sweep')) document.head.insertAdjacentHTML('beforeend', '<style id="sweep">#board::after{display:none!important}</style>'); }, theme); // Tactical's radar beam keeps turning, frozen or not; no beam in the photos
    if (e.hunt) atH(e); else at(e.turn, e.pos, e.h);
    if (e.strip) for (let r = g.round; r < g.round + 20; r++) { const c = structuredClone(g); c.round = r; T.ostrichKick(c, 'o1', e.act.p); if (c.lastKick.wrap) { g.round = r; break; } } // the landing is picked by the round; take one that goes round the edge
    server.broadcast(rm); await F[seats[0]].waitForTimeout(1800);
    const boxOf = q => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const look = P.v2, png0 = e.strip && await look.screenshot(), box0 = e.strip && await look.evaluate(boxOf, '#board');
    const watch = e.hit && !short ? [e.hit, ...(name === 'kick' ? ['o1'] : [])] : [], before = {};
    if (watch.includes('o1')) await F.o1.addStyleTag({ content: '#cutaway{opacity:0!important}' }).then(h => h.evaluate(e => e.id = 'see'));
    for (const w of watch) before[w] = { png: await F[w].screenshot(), ...await F[w].evaluate(() => {
      const b = document.getElementById('board'), k = b.children, a = k[0].getBoundingClientRect(), z = k[62].getBoundingClientRect(), i = [...k].findIndex(c => c.dataset.you != null), x = i % 9, y = i / 9 | 0;
      return { box: { x: a.x, y: a.y, width: z.right - a.x, height: z.bottom - a.y }, tag: i < 0 ? [] : [x + ',' + (y - 1), x + ',' + y],
        spots: Object.fromEntries([...document.querySelectorAll('#fx .spr')].map(x => { const r = x.getBoundingClientRect(); return [x.className, { x: r.x + r.width * .15, y: r.y + r.height * .15, width: r.width * .7, height: r.height * .7 }]; })) };
    }) };
    for (const s of seats) await F[s].evaluate(REC);
    // What gets photographed is only up for a moment. Each of those phones holds its own timers once it is there, until the photo is taken, so a slow machine is not too late.
    for (const w of watch) await F[w].evaluate(() => window.__holdWhen('#boardhold', 150));
    if (e.strip && theme !== 'bw') await look.evaluate(() => window.__holdWhen('.cutaway.show-path', 0));
    assert.ok((e.hunt ? server.actH : server.actT)(rm, e.turn, e.act), tag + ' happened'); rm.aiT = 1; const land = name === 'kick' ? g.b.v1.pos.join(',') : null;
    if (e.strip) assert.ok(g.lastKick.wrap, tag + ' went round the edge');
    server.broadcast(rm);
    if (e.strip && theme !== 'bw') { // what the eye sees, on Vulture 2's phone
      await look.waitForFunction(() => { const s = document.querySelector('.cutaway-path'); return s && +getComputedStyle(s).opacity === 1; }, null, { timeout: 30000, polling: 'raf' });
      const box = await look.evaluate(boxOf, '.cutaway-path'), png = await look.screenshot({ path: OUT + theme + '-little-board.png' });
      await look.evaluate(() => window.__releaseTimers());
      for (const [x, y] of [[2, 6], [3, 6]]) { const was = await squareColour(look, png0, box0, x, y), now = await squareColour(look, png, box, x, y), d = Math.max(...was.map((v, i) => Math.abs(v - now[i]))); if (d > 36) failures.push(`${tag}: square ${x},${y} of the little board is painted rgb(${now}), the real one is rgb(${was})`); }
    }
    // Real pixels: the frozen board against the live one just before. The hit player's phone has a second of "Look out!"; on the kicker's phone the card is made see-through for the photo.
    for (const w of watch) {
      const v = F[w], held = (await v.waitForFunction(() => document.getElementById('boardhold'), null, { timeout: 30000, polling: 'raf' }), await v.waitForTimeout(300), await v.screenshot({ path: OUT + theme + '-' + name + '-' + w + '-frozen.png' }));
      const still = await v.evaluate(() => !!document.getElementById('boardhold') && (!document.getElementById('cutaway') || !!document.getElementById('see'))); await v.evaluate(() => window.__releaseTimers()); if (!still) { late++; continue; }
      shots++; const { spots, box, tag: you } = before[w], dy = await v.evaluate(() => document.querySelector('#board > .cell').getBoundingClientRect().y) - box.y; // the board follows the message line when that goes from two rows to one
      for (const [id, q] of Object.entries(spots)) { const d = await patchDiff(v, before[w].png, held, q, dy); worst = Math.max(worst, d); if (d > 14) failures.push(`${tag}, ${w}: frozen bird ${id} does not look like the live one (off by ${d.toFixed(1)})`); }
      const d = await boardDiff(v, before[w].png, held, box, dy), far = Object.entries(d).filter(([k]) => !you.includes(k) && !(name === 'kick' && k === '2,2') /* the kicker gains its kicking leg */ && !(theme === 'storm' && /^[08],[06]$/.test(k)) /* its corners are a few pixels squarer */).sort((a, b) => b[1] - a[1]);
      worstSq = Math.max(worstSq, far[0][1]); const off = far.filter(q => q[1] > SQ); if (off.length) failures.push(`${tag}, ${w}: frozen board differs from the live one on ${off.length} squares, most on ${off[0][0]} (off by ${off[0][1].toFixed(1)})`);
      if (land && !you.includes(land) && d[land] > SAME) failures.push(`${tag}, ${w}: the landing square ${land} gives the result away (off by ${d[land].toFixed(1)})`);
    }
    if (F.o1) await F.o1.evaluate(() => { const e = document.getElementById('see'); if (e) e.remove(); });
    for (const s of seats) await F[s].waitForFunction(() => __rec.some(r => /"card"/.test(r.k)) && !CUTAWAYS.busy() && !document.querySelector('#cutaway,#boardhold,.push-motion,.partial-motion'), null, { timeout: 25000 });
    let strips = 0, rising = 0;
    for (const s of seats) {
      const rec = (await F[s].evaluate(() => { window.__run = null; return __rec; })).map(r => ({ ...JSON.parse(r.k), n: r.n }));
      if (rec.some(r => r.strip)) strips++; if (rec.some(r => r.rising)) rising++;
      const odd = rec.filter(r => r.theme !== theme); if (odd.length) failures.push(`${tag}, ${s}: theme became ${odd[0].theme}`);
      const bad = {}; for (const r of rec) for (const x of r.bad) bad[x] = (bad[x] || 0) + r.n;
      for (const x in bad) failures.push(`${tag}, ${s}: ${x} (${bad[x]} frames)`);
    }
    assert.ok(rising, tag + ': the card was caught on its way up');
    if (e.strip) assert.ok(strips >= 3, tag + ': the little board was seen on ' + strips + ' phones');
    console.log((failures.some(f => f.startsWith(tag)) ? 'not ok ' : 'ok ') + tag);
  };
  for (const n of ['kick', 'wrap']) await play(n, 'notes');
  for (const t of ['nature', 'comic', 'neon', 'classic', 'bw']) await play('wrap', t);
  for (const t of [...LAYERED.filter(t => t !== 'notes'), 'classic', 'bw']) await play('kick', t);
  for (const n of ['stone', 'smash', 'catch', 'shove', 'burst']) await play(n, 'golden'); // its squares are half see-through
  for (const s of SEATS) await P[s].setViewportSize({ width: 390, height: 544 }); // short phones: the board is resized when the message line changes, and the frozen squares must go with it
  for (const t of ['nature', 'storm', 'classic']) await play('kick', t, true);
  console.log(`${shots} frozen boards compared with the live ones (${late} photos came too late): birds differ by at most ${worst.toFixed(1)}, squares by at most ${worstSq.toFixed(1)}`); assert.ok(shots >= 28, 'the frozen board was photographed');
  assert.deepEqual(failures, [], failures.length + ' flashes:\n' + failures.join('\n'));
  assert.deepEqual(errs, []);
  await b.close(); console.log('PASS e2e-kick-no-flash'); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
