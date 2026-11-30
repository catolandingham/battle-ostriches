// Hint card fixes (Brian, 2026-11-29), WebKit at 390x844.
// 1. A hint about one action closes as soon as the player switches to another action (the fly hint closes on Throw).
// 2. The hint card close X is dark in every theme, including Nature, with a clear background.
process.env.PORT = '3974'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '600000';
const { webkit } = require('playwright-core'); const assert = require('assert');
const server = require('./server.js');
const U = 'http://localhost:3974/';
const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
(async () => {
  const b = await webkit.launch(), errs = [];
  const roomOf = () => [...server.rooms.values()].filter(r => r.g).pop();
  for (const theme of ['classic', 'bw', 'nature']) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), P = await c.newPage();
    await P.addInitScript(t => { for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); localStorage.setItem('bo_theme', t); }, theme);
    P.on('pageerror', e => errs.push(e.message)); await P.goto(U);
    await P.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 1 })); await P.waitForFunction(() => LobbyUI.get() && LobbyUI.get().solo);
    await P.evaluate(() => UI.send({ t: 'lobby', a: 'role', role: 'red' })); await P.waitForTimeout(200);
    await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
    await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && S.role === 'red' && !UI._locked(); }, null, { timeout: 40000 });
    clearTimeout(roomOf().aiT);
    await P.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 });
    // the first turn's fly hint comes up on its own
    await P.waitForFunction(() => { const e = document.getElementById('playhint'); return e && !e.classList.contains('hidden'); }, null, { timeout: 6000 });
    const first = await P.evaluate(() => ({ id: HINTS.current(), mode: UI._mode() }));
    assert.equal(first.id, 'vulture:fly', theme + ': the fly hint is up first');
    assert.equal(first.mode, 'fly', theme + ': Fly is the picked action');

    // 2. the X is dark and readable on the card
    const x = await P.evaluate(() => { const h = document.getElementById('playhint'), hx = h.querySelector('.hx'), a = getComputedStyle(hx), c = getComputedStyle(h); return { color: a.color, bg: a.backgroundColor, card: c.backgroundColor }; });
    const xc = contrast(x.color, x.card);
    assert.ok(lum(x.color) < 0.05, theme + ': the X is dark, got ' + x.color);
    assert.ok(xc >= 7, theme + ': the X stands out from the card, contrast ' + xc.toFixed(1));
    assert.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(x.bg) || x.bg === x.card, theme + ': no button fill behind the X, got ' + x.bg);
    await P.screenshot({ path: 'shots/hint-actions-' + theme + '.png' }).catch(() => {});

    // 1. switching to Throw closes the fly hint, and it does not come back on its own
    await P.evaluate(() => UI.setMode('throw'));
    await P.waitForTimeout(150);
    let st = await P.evaluate(() => ({ hidden: document.getElementById('playhint').classList.contains('hidden'), mode: UI._mode() }));
    assert.equal(st.mode, 'throw'); assert.equal(st.hidden, true, theme + ': the fly hint closed when the vulture picked Throw');
    await P.evaluate(() => UI.setMode('fly')); await P.waitForTimeout(150);
    st = await P.evaluate(() => ({ hidden: document.getElementById('playhint').classList.contains('hidden') }));
    assert.equal(st.hidden, true, theme + ': going back to Fly does not bring it back this turn');

    await c.close();
  }
  assert.deepEqual(errs, [], 'no page errors');
  await b.close(); server.close && server.close();
  console.log('PASS e2e-hint-actions.js');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
