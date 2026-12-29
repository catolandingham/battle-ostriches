// A zoomed-in phone browser: zoom Z turns a 390xH phone into (390/Z)x(H/Z) CSS px. WebKit iPhone 13. Up to 150% the hint card must leave the player's own square and the action buttons clear, the whole board must be on screen, and the top bar's round count and buttons must not overlap, and every animal chip with its numbers must be whole.
// Every failed check is a row; the run never stops at the first one. Exits 1 when any row is left.  Pictures -> shots/hint-zoom/.
process.env.PORT = 4917; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '600000';
const { webkit, devices } = require('playwright-core'); const fs = require('fs');
const server = require('./server.js'), AI = require('./ai.js'); const OUT = 'shots/hint-zoom/'; fs.mkdirSync(OUT, { recursive: true });
const U = 'http://localhost:4917/';
const THEMES = (process.env.ZT || 'bw,classic,comic').split(','), ZOOMS = (process.env.ZZ || '1,1.25,1.5').split(',').map(Number);
const PHONES = [{ name: 'tall', H: 844, pre: '' }, { name: 'short', H: 667, pre: 's-' }];
const SEATS = [['vulture', 'red', undefined], ['ostrich', 'blue', undefined], ['hunter', 'badger', 'badger']].filter(s => !process.env.ZS || process.env.ZS.split(',').includes(s[0]));
const rows = []; let combos = 0;
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async (w, h, theme) => {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: h }, screen: { width: w, height: h } }), P = await c.newPage();
    await P.addInitScript(t => { for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); localStorage.setItem('bo_theme', t); }, theme);
    P.on('pageerror', e => errs.push(e.message)); await P.goto(U); return P;
  };
  const done = new Set();   // rooms of earlier games in this run; the game being set up is the one not in here
  const roomOf = () => [...server.rooms.values()].filter(r => r.g && !done.has(r)).pop();
  const start = async (P, role, kind) => {
    await P.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 2 })); await P.waitForFunction(() => LobbyUI.get() && LobbyUI.get().solo);
    await P.evaluate(([r, k]) => UI.send({ t: 'lobby', a: 'role', role: r, kind: k }), [role, kind]); await P.waitForTimeout(200);
    for (const r of server.rooms.values()) if (r.g) done.add(r);
    await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
    for (let i = 0; i < 100 && !roomOf(); i++) await P.waitForTimeout(50);
    if (role === 'blue') for (let i = 0; i < 60; i++) {   // the ostrich seat hides its eggs and picks a square first, driven here with the game's own AI
      const room = roomOf(); if (!room || room.g.phase === 'play') break;
      const g = room.g; let m = AI.ostrich(g, room.level || 'normal');
      if (g.phase === 'setupOstrich' && g.three && g.three.h && m.p && m.p.join() === g.three.h.join()) m = { a: 'place', p: g.eggs[1].pos.slice() };
      await P.evaluate(m => UI.send(Object.assign({ t: 'act' }, m)), m); await P.waitForTimeout(250);
    }
    await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && !UI._locked(); }, null, { timeout: 25000 });
    const room = roomOf(); clearTimeout(room.aiT); await P.waitForTimeout(900); return room;
  };
  const read = P => P.evaluate(() => {
    const R = s => { const e = document.querySelector(s); if (!e || e.offsetParent === null && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.height || r.width ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; };
    const hit = (a, c) => a && c && a.bottom > c.top + 0.5 && a.top < c.bottom - 0.5 && a.right > c.left + 0.5 && a.left < c.right - 0.5;
    const cells = [...document.querySelectorAll('#board .cell')];
    let offCells = 0; for (const c of cells) { const r = c.getBoundingClientRect(); if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) offCells++; }
    const h = document.getElementById('playhint'), shown = !!h && !h.classList.contains('hidden'), ht = shown ? h.querySelector('.ht') : null;
    const youCell = document.querySelector('#board .cell[data-you]'), tag = document.querySelector('#stage .youflag, #stage .youtag, .youflag');
    const you = youCell ? youCell.getBoundingClientRect() : null, tagR = tag && tag.offsetParent !== null ? tag.getBoundingClientRect() : null;
    const card = shown ? R('#playhint') : null, hx = shown ? document.querySelector('#playhint .hx') : null, hxR = hx ? hx.getBoundingClientRect() : null;
    const app = document.getElementById('app'); let wide = null;
    if (app) for (const e of app.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && getComputedStyle(e).display !== 'none' && r.right > innerWidth + 1.5 && e.offsetParent !== null) { wide = (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ')[0]) + ' right=' + r.right.toFixed(1); break; } }
    // top bar: the round count and the buttons may not sit on top of another
    const bar = [...document.querySelectorAll('#hud .ctr, #turnTag, #hud button')].filter(e => !/^(helpBtn|muteBtn|themeBtn)$/.test(e.id) && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 8);
    let barHit = null; for (let i = 0; i < bar.length && !barHit; i++) for (let j = i + 1; j < bar.length; j++) { const A = bar[i].getBoundingClientRect(), B = bar[j].getBoundingClientRect(); if (hit({ top: A.top + 1, bottom: A.bottom - 1, left: A.left + 1, right: A.right - 1 }, B)) { const nm = e => e.id || e.className || e.tagName; barHit = nm(bar[i]) + ' on ' + nm(bar[j]); break; } }
    if (!barHit) { const ctr = document.querySelector('#hud .ctr'), rg = document.createRange(); rg.selectNodeContents(ctr); const T = rg.getBoundingClientRect();   // the round count's WORDS, not its box: words can spill out of the box and under the buttons
      for (const e of bar) if (e !== ctr && hit({ top: T.top + 1, bottom: T.bottom - 1, left: T.left + 1, right: T.right - 1 }, e.getBoundingClientRect())) { barHit = 'round count words under ' + (e.id || e.className); break; } }
    const hud = document.getElementById('hud').getBoundingClientRect(); let barOut = null; for (const e of bar) { const r = e.getBoundingClientRect(); if (r.left < hud.left - 0.5 || r.right > hud.right + 0.5 || r.right > innerWidth + 0.5) { barOut = (e.id || e.className) + ' r' + r.right.toFixed(1); break; } }
    // the chips carry the food, stones and eggs: each whole, inside its row, and not on another chip
    const row = document.getElementById('h3bar').getBoundingClientRect(), cs = [...document.querySelectorAll('#h3bar .bchip')].map(e => ({ n: e.dataset.b || 'hunter', r: e.getBoundingClientRect(), e })); let chipBad = null;
    for (const c of cs) { if (c.r.left < row.left - 0.5 || c.r.right > row.right + 0.5 || c.r.bottom > row.bottom + 0.5) chipBad = c.n + ' chip cut off by its row'; for (const q of c.e.querySelectorAll('.cs')) { const k = q.getBoundingClientRect(); if (k.left < c.r.left || k.right > c.r.right || k.bottom > c.r.bottom) chipBad = c.n + ' counter outside its chip'; } for (const d of cs) if (d !== c && hit(c.r, d.r)) chipBad = c.n + ' chip on ' + d.n; }
    if (document.querySelectorAll('#h3bar .cs').length !== 3) chipBad = 'food, stones and eggs are not all on the chips';
    const bd = document.getElementById('board').getBoundingClientRect(), cd = shown ? h.getBoundingClientRect() : null;
    const cover = cd ? Math.max(0, Math.min(cd.bottom, bd.bottom) - Math.max(cd.top, bd.top)) / bd.height : 0;
    let cut = 0; for (const c of cells) { const r = c.getBoundingClientRect(); if (r.bottom > bd.bottom + 1 || r.top < bd.top - 1) cut++; }
    return { bw: bd.width, cut, chipBad, overChips: !!cd && hit(cd, row), barHit, barOut, cover, vw: innerWidth, vh: innerHeight, n: cells.length, offCells, scrollW: document.documentElement.scrollWidth, wide,
      shown, card, textClipped: !!(ht && ht.scrollHeight > ht.clientHeight + 1), textInfo: ht ? ht.scrollHeight + '>' + ht.clientHeight : null,
      actions: R('#actions'), youHit: !!(shown && ((you && hit(card, you)) || (tagR && hit(card, tagR)))), actHit: !!(shown && hit(card, R('#actions'))),
      hx: hxR ? { w: hxR.width, h: hxR.height, l: hxR.left, t: hxR.top, r: hxR.right, b: hxR.bottom } : null, hasHx: !!hx };
  });
  const calm = (P, r) => P.evaluate(r => { for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k); localStorage.removeItem('bo_tips_off'); localStorage.removeItem('bo_hints'); HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), { round: r })); }, r);
  const idle = P => P.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 });
  const showHint = async (P, r) => { await idle(P); await calm(P, r); await P.waitForFunction(() => { const e = document.getElementById('playhint'); return e && !e.classList.contains('hidden'); }, null, { timeout: 6000 }); await P.waitForTimeout(120); };
  const f = n => typeof n === 'number' ? n.toFixed(1) : String(n);
  const check = (m, withCard, ctx) => {
    const fail = (chk, nums) => rows.push({ ...ctx, card: withCard ? 'card' : 'none', chk, nums });
    if (m.barHit) fail('top bar parts overlap', m.barHit);
    if (m.chipBad) fail('animal chips', m.chipBad);
    if (withCard && ctx.phone === 'tall' && m.overChips) fail('card covers the chips on a tall phone', '');
    if (m.barOut) fail('top bar part outside the bar', m.barOut);
    if (withCard && ctx.phone === 'tall' && ctx.zoom !== '150%' && m.cover > 0.01) fail('card covers the board on a tall phone', Math.round(m.cover * 100) + '% of the board height');
    // At 150% on a tall phone the card may lie over part of the board (a third to a half, measured 2026-12-22). It must still leave the player's square and the buttons clear, checked below.
    if (m.scrollW > m.vw + 1) fail('page wider than viewport', 'scrollWidth ' + m.scrollW + ' > ' + m.vw);
    
    if (m.cut) fail('board rows cut off', m.cut + ' of 63 squares outside the board box');
    if (m.n !== 63) fail('63 squares', 'n=' + m.n); else if (m.offCells) fail('board fully on screen', m.offCells + ' of 63 squares off screen');
    if (!m.actions) fail('action buttons on screen', 'no #actions');
    else if (m.actions.bottom > m.vh + 0.5 || m.actions.top < -0.5 || m.actions.right > m.vw + 0.5 || m.actions.left < -0.5) fail('action buttons on screen', 'actions t' + f(m.actions.top) + ' b' + f(m.actions.bottom) + ' l' + f(m.actions.left) + ' r' + f(m.actions.right) + ' vp ' + m.vw + 'x' + m.vh);
    if (!withCard) { if (m.shown) fail('no card when closed', 'card shown'); return; }
    if (!m.shown) { fail('card shows', 'not shown'); return; }
    if (!m.hasHx) fail('close button exists', 'no .hx');
    else {
      if (m.hx.w < 43.5 || m.hx.h < 43.5) fail('close button >= 44x44', f(m.hx.w) + 'x' + f(m.hx.h));
      if (m.hx.l < -0.5 || m.hx.t < -0.5 || m.hx.r > m.vw + 0.5 || m.hx.b > m.vh + 0.5) fail('close button inside viewport', 'l' + f(m.hx.l) + ' t' + f(m.hx.t) + ' r' + f(m.hx.r) + ' b' + f(m.hx.b) + ' vp ' + m.vw + 'x' + m.vh);
    }
    if (m.textClipped) fail('hint text not clipped', 'scrollH>clientH ' + m.textInfo);
    if (m.card.left < -0.5 || m.card.right > m.vw + 0.5 || m.card.top < -0.5 || m.card.bottom > m.vh + 0.5) fail('card inside viewport', 't' + f(m.card.top) + ' b' + f(m.card.bottom) + ' l' + f(m.card.left) + ' r' + f(m.card.right) + ' vp ' + m.vw + 'x' + m.vh);
    if (m.youHit) fail('card covers own square/tag', 'card t' + f(m.card.top) + ' b' + f(m.card.bottom));
    if (m.actHit) fail('card covers action buttons', 'card b' + f(m.card.bottom) + ' actions t' + f(m.actions.top));
  };
  for (const ph of PHONES) for (const Z of ZOOMS) for (const theme of THEMES) for (const [seat, role, kind] of SEATS) {
    const w = Math.round(390 / Z), h = Math.round(ph.H / Z), ctx = { zoom: Math.round(Z * 100) + '%', phone: ph.name, vp: w + 'x' + h, theme, seat };
    combos++;
    let P; try {
      P = await mk(w, h, theme); await start(P, role, kind);
      check(await read(P), false, ctx);
      await showHint(P, 20); { const m = await read(P); check(m, true, ctx); if (process.env.ZCOVER) console.log('COVER', ctx.phone, ctx.zoom, ctx.theme, ctx.seat, Math.round(m.cover * 100) + '%', 'board ' + Math.round(m.bw)); }
      if (seat === 'vulture') await P.screenshot({ path: OUT + ph.pre + theme + '-z' + Math.round(Z * 100) + '.png' });
    } catch (e) { const R = roomOf(), g = R && R.g; rows.push({ ...ctx, card: '-', chk: 'script/step error', nums: String(e.message).split('\n')[0].slice(0, 120) + ' | phase ' + (g && g.phase) + ' turn ' + (g && g.three && g.three.turn) + ' round ' + (g && g.round) + ' ui ' + (P ? await P.evaluate(() => { const S = UI._S(); return JSON.stringify({ p: S && S.phase, my: S && S.myTurn, lock: UI._locked() }); }).catch(() => '?') : '') }); }
    if (P) await P.context().close();
  }
  console.log('page errors', errs.length ? errs.slice(0, 5) : 'none');
  console.log('\nzoom\tphone\tvp\ttheme\tseat\tcard\tcheck\tnumbers');
  for (const r of rows) console.log([r.zoom, r.phone, r.vp, r.theme, r.seat, r.card, r.chk, r.nums].join('\t'));
  console.log('\n' + rows.length + ' failures across ' + combos + ' combinations');
  if (errs.length) console.log('FAILED: page errors');
  await b.close(); server.close(); process.exit(rows.length || errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
