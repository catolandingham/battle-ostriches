// Stale pieces (Brian, 2026-11-28): a vulture drawn on two squares at once, a ring with no piece, an animal drawn outside the board, and last game's
// animals still on the hyena's phone after a restart (a refresh fixed it). Three WebKit iPhone 13s in a 3-player game.
// Checks, after every move and after every animation has finished: each piece's box sits on its own square, no piece is left hidden, the YOU tag and ring
// sit on the piece, nothing from a cartoon or slide is left over (held board, moving copy), and a hunter never sees a bird during setup.
// Then: the vulture is kicked with extra state packets arriving mid-slide; a stale held board is planted and must clear; the game ends with a catch while the
// cartoon is up and is restarted at once (and again later by tapping Rematch): every phone's first picture of the new game shows only what its role may see.
// Server side: the hunter's first view of a new game never carries the birds' squares.
process.env.PORT = 4031; process.env.BO_H3START = '8,3'; process.env.BO_CLOCKMS = '60000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert');
const server = require('./server.js'), pieceCheck = require('./tests/piece-check.js'); const U = 'http://localhost:4031/';
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); }); p.on('pageerror', e => errs.push(e.message)); return p; };
  const cell = (p, x, y) => p.locator('.cell').nth(y * 9 + x);
  const A = await mk(), V = await mk(), H = await mk(), names = new Map([[A, 'ostrich'], [V, 'vulture'], [H, 'hyena']]);
  await A.goto(U); await A.click('#playFriend'); await A.waitForSelector('#lobbyCode:not(:empty)');
  const link = (await A.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, U.slice(0, -1)); await V.goto(link); await H.goto(link);
  await A.waitForFunction(() => { const s = LobbyUI.get(); return s && s.setup === '3'; });
  await A.click('[data-role="blue"]'); await V.click('[data-role="red"]'); await H.click('[data-role="hyena"]'); await H.waitForFunction(() => /YOU ARE Hyena/.test(document.body.innerText));
  await A.click('#startGame'); for (const p of [A, V, H]) await p.waitForSelector('#board .cell');
  const room = [...server.rooms.values()][0], g = () => room.g;
  // the check, now and again once the animations are over: the first reading is allowed to be mid-animation, the settled one is not
  const settled = async (p, why, ms = 6000) => { const t0 = Date.now(); let v = []; while (Date.now() - t0 < ms) { v = await p.evaluate(pieceCheck); if (!v.length) return; await p.waitForTimeout(250); } assert.deepEqual(v, [], names.get(p) + ' ' + why + ': ' + JSON.stringify(v)); };
  const all = async why => { for (const p of [A, V, H]) await settled(p, why); };
  // it taps the first lit square every time, so birds do get caught; the catches are wiped so that chance play never ends the game before the steps below
  const drive = async until => { for (let k = 0; k < 100 && !(await until()); k++) { for (const P of [A, V, H]) { const birds = g().three.birds; birds.red.catches = birds.blue.catches = 0; if (await P.locator('#actions.mine').count()) { const l = P.locator('.cell.legal'); if (await l.count()) await l.first().click({ force: true }).catch(() => {}); else await P.locator('#actions button').first().click({ force: true }).catch(() => {}); } } await A.waitForTimeout(350); } };
  // setup: every phone, every step
  for (const [x, y] of [[2, 1], [6, 1], [2, 5], [7, 6]]) { await cell(A, x, y).click(); await A.waitForTimeout(150); await all('setup'); }
  console.log('ok setup');
  // plain play: a dozen moves, checked after each
  for (let i = 0; i < 12; i++) { await drive(async () => false.valueOf() || (await A.locator('#actions.mine').count()) > 0 && i % 2 === 0 || (await V.locator('#actions.mine').count()) > 0 && i % 2 === 1); await all('after move ' + i); await A.waitForTimeout(100);
    for (const P of [A, V]) if (await P.locator('#actions.mine').count()) { const l = P.locator('.cell.legal'); if (await l.count()) await l.nth(i % (await l.count())).click({ force: true }).catch(() => {}); } await A.waitForTimeout(500); }
  await all('after plain play'); console.log('ok plain moves');
  // the vulture is kicked next to the ostrich; a second copy of the state arrives mid-slide at several moments
  for (const off of [-1, 150, 450, 800]) {
    await drive(async () => (await A.locator('#actions.mine').count()) > 0); await A.waitForTimeout(800);
    g().vulture = [3, 3]; g().ostrich = [4, 3]; g().marks = {}; server.broadcast(room); await V.waitForTimeout(500);
    server.act3(room, 'blue', { a: 'kick', p: [3, 3] }); server.broadcast(room); if (off >= 0) { await V.waitForTimeout(off); server.broadcast(room); }
    await all('kick, extra packet at ' + off);
    const now = await V.evaluate(() => ({ s: UI._S().vulture })); assert.deepEqual(await V.evaluate(() => { const c = document.querySelector('#board .pc.pv').closest('.cell'); const i = [...c.parentNode.children].indexOf(c); return [i % 9, Math.floor(i / 9)]; }), now.s, 'the vulture is drawn on the square the server put it on');
  }
  console.log('ok kick + duplicate packets');
  // a held board left behind (the failure behind the stale pictures) clears by itself, and the live board shows
  await drive(async () => (await V.locator('#actions.mine').count()) > 0);
  await V.evaluate(() => { const b = document.getElementById('board'), h = b.cloneNode(true); h.id = 'boardhold'; h.style.cssText = 'position:absolute;left:0;top:0;width:' + b.offsetWidth + 'px;height:' + b.offsetHeight + 'px;z-index:12;pointer-events:none;background:#fff'; document.getElementById('stage').appendChild(h); document.documentElement.classList.add('cutaway-up'); });
  await V.waitForFunction(() => !document.getElementById('boardhold') && !document.documentElement.classList.contains('cutaway-up'), null, { timeout: 4000 });
  await settled(V, 'after a stale held board'); console.log('ok stale held board clears');
  // end the game with a catch (the cartoon is up), restart at once; then again, later, by tapping Rematch
  const first = async (p, why) => { // the new game's first picture, and again once it settles
    const v = await p.evaluate(pieceCheck); assert.ok(!v.some(x => /hunter sees a bird|stale boardhold|non-ostrich/.test(x)), names.get(p) + ' first picture ' + why + ': ' + JSON.stringify(v)); await settled(p, why);
    const st = await p.evaluate(() => { const s = UI._S(); return { phase: s.phase, round: s.round, pcs: [...document.querySelectorAll('#board .pc')].map(e => e.className) }; });
    assert.ok(/^setup/.test(st.phase) && st.round === 1, names.get(p) + ' is on the new game, ' + JSON.stringify(st));
    if (p === H) assert.deepEqual(st.pcs.filter(c => /\bpo\b|\bpv\b/.test(c)), [], 'the hyena sees no bird in the new game: ' + JSON.stringify(st.pcs)); };
  for (const how of ['now', 'later']) {
    await drive(async () => (await H.locator('#actions.mine').count()) > 0); await H.waitForTimeout(500);
    const gg = g(); gg.three.birds.red.out = true; gg.three.birds.red.why = 'caught'; gg.three.birds.red.catches = 2; gg.three.birds.blue.catches = 1; gg.vulture = [8, 0]; gg.ostrich = [7, 5]; gg.three.h = [8, 3]; gg.three.burrowed = false; gg.three.dig = 0; gg.three.pounce = false; gg.marks = {}; server.broadcast(room); await H.waitForTimeout(400);
    await H.waitForFunction(() => document.querySelectorAll('#board .cell')[5 * 9 + 7].classList.contains('legal'), null, { timeout: 8000 }); await cell(H, 7, 5).click(); await H.waitForFunction(() => UI._S() && UI._S().phase === 'over', null, { timeout: 15000 });
    if (how === 'now') { await H.waitForTimeout(300); const hv = server.view3(room, 'hunter'); server.act3(room, 'blue', { a: 'rematch' }); server.broadcast(room);
      const fv = server.view3(room, 'hunter'); assert.deepEqual([fv.vulture, fv.ostrich], [[-99, -99], [-99, -99]], 'server: the hunter\'s first view of the new game hides both birds'); assert.ok(hv.phase === 'over'); }
    else { await H.waitForTimeout(3500); await A.waitForSelector('#rematchSame'); await A.click('#rematchSame'); }
    await H.waitForTimeout(150);
    for (const p of [A, V, H]) await first(p, 'restart ' + how);
    console.log('ok restart', how);
    if (how === 'now') for (const p of [A]) { for (const [x, y] of [[2, 1], [6, 1], [2, 5], [7, 6]]) { await cell(A, x, y).click(); await A.waitForTimeout(200); } }
  }
  console.log('errors', errs); assert.equal(errs.length, 0);
  await b.close(); server.close(); console.log('PASS e2e-stale-pieces'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
