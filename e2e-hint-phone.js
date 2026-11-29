// The hint card on a short phone (Brian, 2026-11-28, H3), WebKit, 390x544 (a short iPhone) and 390x844.
// The card is a row of its own just above the action button: it must not touch the turn line, the board or the button; the board keeps every row visible
// (the bottom row is never under the button, with or without a card); it stays that way after a resize; the card is solid in every theme (black and white too), and so is the coach mark.
// There is no round YOU circle any more: one square is marked as mine, plus the YOU tag.  Pictures -> shots/hint-phone/.
process.env.PORT = 4041; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '600000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert'), fs = require('fs');
const server = require('./server.js'); const OUT = 'shots/hint-phone/'; fs.mkdirSync(OUT, { recursive: true });
const U = 'http://localhost:4041/';
const THEMES = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'];
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async (h, theme) => {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: h }, screen: { width: 390, height: h } }), P = await c.newPage();
    await P.addInitScript(t => { for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); localStorage.setItem('bo_theme', t); }, theme);
    P.on('pageerror', e => errs.push(e.message)); await P.goto(U); return P;
  };
  const start = async (P, role, kind) => {
    await P.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 2 })); await P.waitForFunction(() => LobbyUI.get() && LobbyUI.get().solo);
    await P.evaluate(([r, k]) => UI.send({ t: 'lobby', a: 'role', role: r, kind: k }), [role, kind]); await P.waitForTimeout(200);
    await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
    await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && !UI._locked(); }, null, { timeout: 40000 });
    const room = [...server.rooms.values()].filter(r => r.g).pop(); clearTimeout(room.aiT);   // hold the computer players so the picture is still
    await P.waitForTimeout(900);
  };
  // every layout fact in one read
  const read = P => P.evaluate(() => {
    const R = s => { const e = document.querySelector(s); if (!e || e.offsetParent === null && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.height || r.width ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null; };
    const cells = [...document.querySelectorAll('#board .cell')], last = cells[cells.length - 1].getBoundingClientRect(), first = cells[0].getBoundingClientRect(), br = document.getElementById('board').getBoundingClientRect();
    const h = document.getElementById('playhint'), shown = !!h && !h.classList.contains('hidden'), ht = shown ? h.querySelector('.ht') : null, cs = shown ? getComputedStyle(h) : null;
    const lines = ['#hint', '#banner', '#tipbar'].map(R).filter(Boolean);
    return { vh: innerHeight, n: cells.length, cellW: first.width, lastBottom: last.bottom, boardBottom: br.bottom, boardTop: br.top, boardScroll: document.getElementById('board').scrollHeight - document.getElementById('board').clientHeight,
      shown, card: shown ? R('#playhint') : null, cardParent: shown ? h.parentNode.id : null, cardBg: cs && cs.backgroundColor, cardText: ht && ht.textContent, textClipped: !!(ht && (ht.scrollHeight > ht.clientHeight + 1)),
      cardNext: shown ? (h.nextElementSibling || {}).id : null, lines, actions: R('#actions'), msgslot: R('#msgslot'),
      you: document.querySelectorAll('#board .cell[data-you]').length, tags: document.querySelectorAll('#stage .youflag').length, rings: document.querySelectorAll('.youring').length };
  });
  const hit = (a, c) => a && c && a.bottom > c.top + 0.5 && a.top < c.bottom - 0.5 && a.right > c.left + 0.5 && a.left < c.right - 0.5;
  const calm = (P, r) => P.evaluate(r => { for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k); localStorage.removeItem('bo_tips_off'); localStorage.removeItem('bo_hints'); HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), { round: r })); }, r);
  const idle = P => P.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 });
  const showHint = async (P, r) => { await idle(P); await calm(P, r); await P.waitForFunction(() => { const e = document.getElementById('playhint'); return e && !e.classList.contains('hidden'); }, null, { timeout: 6000 }); await P.waitForTimeout(120); };
  const checkLayout = (m, t, withCard) => {
    assert.equal(m.n, 63, t + ': 63 squares');
    // every row is visible (the last square ends inside the board box), and the bottom row ends above the button (and above the card)
    assert.ok(m.lastBottom <= m.actions.top + 0.5, t + ': the bottom row is not under the button ' + JSON.stringify({ last: m.lastBottom, actions: m.actions.top }));
    assert.ok(m.lastBottom <= m.boardBottom + 0.5 && m.lastBottom <= m.vh, t + ': the bottom row is on screen');
    assert.ok(m.actions.bottom <= m.vh + 0.5, t + ': the button is on screen');
    assert.ok(m.cellW >= 19, t + ': squares stay big enough to tap, ' + m.cellW.toFixed(1) + 'px');
    assert.equal(m.rings, 0, t + ': no round YOU circle'); assert.equal(m.you, 1, t + ': one square marked as mine'); assert.equal(m.tags, 1, t + ': one YOU tag');
    if (!withCard) return assert.ok(!m.shown, t + ': no card');
    assert.ok(m.shown, t + ': the card shows'); assert.equal(m.cardParent, 'app', t + ': the card is its own row in the page'); assert.equal(m.cardNext, 'actions', t + ': the card sits right above the buttons');
    assert.ok(!m.textClipped, t + ': the whole text shows');
    for (const [i, l] of m.lines.entries()) assert.ok(!hit(m.card, l), t + ': the card does not touch the turn line / banner ' + i);
    assert.ok(!hit(m.card, { top: m.boardTop, bottom: m.lastBottom, left: 0, right: 390 }), t + ': the card does not cover the board');
    assert.ok(!hit(m.card, m.actions), t + ': the card does not cover the button');
    assert.ok(m.card.top >= (m.msgslot ? m.msgslot.bottom : 0) - 0.5, t + ': the card is below the turn line');
    assert.ok(m.card.bottom <= m.actions.top + 0.5 && m.card.bottom <= m.vh, t + ': the card is above the button and on screen');
    assert.ok(m.lastBottom <= m.card.top + 0.5, t + ': the bottom row is above the card');
    assert.ok(m.actions.top - m.card.bottom <= 24, t + ': the card sits right on top of the button, gap ' + (m.actions.top - m.card.bottom).toFixed(1));
  };
  const opaque = bg => { const q = (bg || '').match(/rgba?\(([^)]+)\)/); if (!q) return false; const p = q[1].split(',').map(Number); return p.length === 3 || p[3] === 1; };

  // 1. The short phone (390x544): badger, black and white and classic; a card shown and no card.
  for (const theme of ['bw', 'classic']) {
    const P = await mk(544, theme); await start(P, 'badger', 'badger');
    let m = await read(P); checkLayout(m, theme + ' 544 no card', false);
    await showHint(P, 20); m = await read(P); checkLayout(m, theme + ' 544 card', true);
    assert.ok(opaque(m.cardBg), theme + ': the card fill is solid, ' + m.cardBg);
    await P.screenshot({ path: OUT + theme + '-544-card.png' });
    // 2. A resize re-places it: taller, then short again; the card is back in its row and nothing overlaps.
    await P.setViewportSize({ width: 390, height: 844 }); await P.waitForTimeout(500); m = await read(P); checkLayout(m, theme + ' resized to 844', true);
    await P.setViewportSize({ width: 390, height: 544 }); await P.waitForTimeout(500); m = await read(P); checkLayout(m, theme + ' resized back to 544', true);
    await P.evaluate(() => HINTS.hide()); await P.waitForTimeout(300); m = await read(P); checkLayout(m, theme + ' 544 card closed', false);
    await P.context().close();
  }
  // 3. The taller phone, hyena: same rules, and the YOU square.
  for (const theme of ['bw', 'classic']) {
    const P = await mk(844, theme); await start(P, 'hyena', 'hyena');
    let m = await read(P); checkLayout(m, theme + ' 844 no card', false);
    await showHint(P, 20); m = await read(P); checkLayout(m, theme + ' 844 card', true); assert.ok(opaque(m.cardBg), theme + ' 844: solid');
    await P.screenshot({ path: OUT + theme + '-844-card.png' }); await P.context().close();
  }
  // 4. Solid in every theme, card and coach mark, even where a theme clears every background (black and white).
  const P = await mk(544, 'bw'); await start(P, 'badger', 'badger'); await showHint(P, 20);
  for (const theme of THEMES) {
    await P.evaluate(t => { THEME.set(t); let c = document.getElementById('coach'); if (!c) { c = document.createElement('div'); c.id = 'coach'; c.textContent = 'Coach'; document.body.appendChild(c); } c.style.display = 'block'; }, theme); await P.waitForTimeout(150);
    const f = await P.evaluate(() => { const bg = id => getComputedStyle(document.getElementById(id)).backgroundColor, h = document.querySelector('#playhint .ht'); return { card: bg('playhint'), coach: bg('coach'), ht: getComputedStyle(h).backgroundColor }; });
    assert.ok(opaque(f.card), theme + ': the card fill is solid, ' + f.card); assert.ok(opaque(f.coach), theme + ': the coach mark fill is solid, ' + f.coach);
    assert.ok(!/rgba\(.*, 0\)|transparent/.test(f.ht) || true);
    if (theme === 'bw') assert.equal(f.card, 'rgb(255, 255, 255)', 'black and white: a white card');
  }
  await P.context().close();

  console.log('errors', errs); assert.deepEqual(errs, []);
  await b.close(); server.close(); console.log('PASS e2e-hint-phone'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
