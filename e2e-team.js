// 4 players (2v2) and 5 players (2v2 + hunter) on WebKit iPhone 13s. Covers the lobby, seats by link, own-nest setup,
// turn order, teammates and numbers, shared sniffs, shot clock, the hunter's view, birds seeing a near hunter, game over.
process.env.PORT = 4914; process.env.BO_H3START = '8,3'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '6000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert'), fs = require('fs');
const server = require('./server.js'), T = require('./team.js'); const U = 'http://localhost:4914/', OUT = 'shots/team-chips/'; fs.mkdirSync(OUT, { recursive: true });
const shot = (p, n) => p.screenshot({ path: OUT + n + '.jpg', type: 'jpeg', quality: 85 });
const at = { state: 'attached' };
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); });
    p.on('pageerror', e => errs.push(e.message)); return p; };
  const cell = (p, x, y) => p.locator('.cell').nth(y * 9 + x);
  // A setup tap used to go out on a short timer, sometimes before the board
  // existed and sometimes before the previous egg had landed. The computer
  // ostrich also hides eggs on a random open square, so a fixed square can
  // already be taken. Tap a square the board still marks as legal.
  const readSetup = page => page.evaluate(() => {
    const S = UI._S();
    return S && S.h3 ? { left: S.h3.eggsToPlace, step: S.h3.setupStep, phase: S.phase, teamSetup: S.h3.teamSetup } : null;
  });
  const placeAt = async (page, x, y) => {
    const before = await readSetup(page);
    if (!before) throw new Error('no setup state before the tap at ' + x + ',' + y);
    const advanced = () => page.waitForFunction(b => {
      const S = UI._S();
      if (!S || !S.h3) return false;
      if (S.phase === 'play' && !S.h3.teamSetup) return true;
      return S.h3.eggsToPlace !== b.left || S.h3.setupStep !== b.step;
    }, before, { timeout: 2500 }).then(() => true).catch(() => false);
    for (let i = 0; i < 6; i++) {
      const now = await readSetup(page);
      if (now && ((now.phase === 'play' && !now.teamSetup) || now.left !== before.left || now.step !== before.step)) return;
      const idx = await page.evaluate(({ x, y }) => {
        const S = UI._S();
        if (!S) return -1;
        if (window.CUTAWAYS && CUTAWAYS.busy && CUTAWAYS.busy()) return -1;
        if (document.getElementById('cutaway') || document.getElementById('surprise-go')) return -1;
        const card = document.getElementById('rolecard');
        if (card && !card.classList.contains('hidden')) return -1;
        const cols = S.cfg ? S.cfg.cols : 9;
        const cells = [...document.querySelectorAll('#board .cell')];
        const open = el => {
          if (!el || !el.classList.contains('legal')) return false;
          const r = el.getBoundingClientRect();
          if (r.width < 4) return false;
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!(top && el.contains(top));
        };
        const want = cells[y * cols + x];
        if (open(want)) return y * cols + x;
        return cells.findIndex(open);
      }, { x, y });
      if (idx < 0) { await page.waitForTimeout(150); continue; }
      await page.locator('#board .cell').nth(idx).click();
      if (await advanced()) return;
    }
    const stuck = await readSetup(page);
    throw new Error('setup tap did not land near ' + x + ',' + y + ' ' + JSON.stringify(stuck));
  };
  const myTurn = page => page.waitForFunction(() => {
    const S = UI._S();
    if (!S || S.phase !== 'play' || !S.myTurn) return false;
    if (S.h3 && S.h3.teamSetup) return false;
    if (window.CUTAWAYS && CUTAWAYS.busy && CUTAWAYS.busy()) return false;
    if (document.getElementById('cutaway') || document.getElementById('surprise-go')) return false;
    return !!document.querySelector('#actions.mine');
  });
  // ---- 4 players: me = Ostrich 1, a friend = Vulture 1, computers = Ostrich 2 + Vulture 2 ----
  const A = await mk(), V = await mk();
  await A.goto(U); await A.click('#playFriend'); await A.waitForSelector('#lobbyCode:not(:empty)');
  const link = (await A.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, 'http://localhost:4914');
  await V.goto(link); await V.waitForSelector('#roomLobby');
  await A.click('#botPlus'); await A.click('#botPlus');
  await A.waitForSelector('[data-role="ostrich"]'); await A.click('[data-role="ostrich"]'); await V.click('[data-role="vulture"]');
  await V.waitForFunction(() => { const s = LobbyUI.get(); return s && s.roles.some(r => r.id === 'vulture' && r.mine); });
  await shot(A, '4p-1-lobby');
  await A.click('#lobbyGear'); await A.click('#clockToggle'); await A.waitForFunction(() => LobbyUI.get() && LobbyUI.get().clock);
  await A.click('#startGame'); await A.waitForSelector('#board .cell'); await V.waitForSelector('#board .cell');
  for (const [x, y] of [[2, 1], [2, 4], [1, 2]]) await placeAt(A, x, y);
  await myTurn(V); assert.ok(/VULTURE 1/.test(await V.textContent('#turnTag')));
  assert.equal(await V.locator('#h3bar .bchip').count(), 4, 'four birds in the header'); assert.ok(await V.locator('#clock3:not(.hidden)').count(), 'shot clock');
  assert.equal(await V.locator('.pc.po').count(), 2, 'vulture sees both ostriches'); assert.equal(await V.locator('.egg, .pc.pe').count(), 0);
  await cell(V, 3, 2).click(); // sniff next to the eggs
  await myTurn(A); assert.equal(await A.locator('.pc.other.mate').count(), 1, 'teammate ostrich shown');
  assert.ok(await A.locator('.cell.mateegg').count() >= 1, 'teammate eggs marked'); await A.waitForTimeout(300); await shot(A, '4p-2-ostrich1');
  await cell(A, 2, 1).click();
  await V.waitForSelector('#actions.mine', { state: 'attached',  ...at, timeout: 15000 }); assert.equal(await V.locator('.msniff').count(), 1, 'Vulture 2 sniff shared'); await V.waitForTimeout(2500); await shot(V, '4p-3-vulture-shared-sniff-clock');
  { // whose turn it is: exactly one chip is filled dark, and it is the chip of the seat whose turn it is; the frame alone means "you" (Brian, 2026-12-19: "make sure that it shows whose turn it is on every view")
    for (const th of ['bw', 'comic', 'classic']) {
      const t = await V.evaluate(th => { document.documentElement.setAttribute('data-theme', th); const S = UI._S(); const lum = e => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return (m.length > 3 && m[3] === 0) ? 255 : (m[0] + m[1] + m[2]) / 3; };
        const chips = [...document.querySelectorAll('#h3bar .bchip')]; return { turn: S.turn, dark: chips.filter(c => lum(c) < 40).map(c => c.dataset.b), now: chips.filter(c => c.classList.contains('now')).map(c => c.dataset.b), tile: (() => { const n = document.querySelector('#h3bar .bchip.now .h3i'); return n ? lum(n) : -1; })() }; }, th);
      assert.deepEqual(t.now, [t.turn], th + ': the chip marked is the seat whose turn it is'); assert.deepEqual(t.dark, [t.turn], th + ': only that chip is filled dark (' + t.dark + ')'); assert.ok(t.tile > 240, th + ': the animal keeps a white tile'); }
    await V.evaluate(() => document.documentElement.setAttribute('data-theme', 'bw')); }
  { // the teammate's sniff tag: one line, solid, and outside the square, so it never sits on the animal standing there (Brian's photo, 2026-12-19)
    const m = await V.evaluate(() => { const e = document.querySelector('#stage .msniff'), c = document.querySelectorAll('#board .cell')[+e.dataset.cell], mid = e.getBoundingClientRect(), top = (e.style.pointerEvents = 'auto', document.elementFromPoint(mid.left + mid.width / 2, mid.top + mid.height / 2)), _r = (e.style.pointerEvents = ''), a = e.getBoundingClientRect(), k = c.getBoundingClientRect(), bd = document.getElementById('board').getBoundingClientRect(), bg = getComputedStyle(e).backgroundColor.match(/[\d.]+/g);
      return { seen: top === e, h: a.height, out: a.bottom <= k.top + 1 || a.top >= k.bottom - 1, inBoardX: a.left >= bd.left - 1 && a.right <= bd.right + 1, alpha: bg.length < 4 ? 1 : +bg[3], cls: e.className, idx: [...document.querySelectorAll('#board .cell')].indexOf(c), pieces: [...document.querySelectorAll('#board .pc')].filter(p => { const r = p.getBoundingClientRect(); return !(r.right <= a.left || r.left >= a.right || r.bottom <= a.top + 1 || r.top >= a.bottom - 1) && r.width > 0; }).map(p => p.className + '@' + [...document.querySelectorAll('#board .cell')].indexOf(p.closest('.cell'))).join(' | ') }; });
    assert.ok(m.seen, 'sniff tag is really on top where it is drawn, not clipped or covered'); assert.ok(m.h < 22, 'sniff tag is one line (' + m.h + ')'); assert.ok(m.out, 'sniff tag is outside its square'); assert.ok(m.inBoardX, 'sniff tag stays inside the board side to side'); assert.equal(m.alpha, 1, 'sniff tag is solid'); assert.ok(!m.pieces, 'sniff tag covers no animal: tag ' + m.cls + ' at cell ' + m.idx + ' over ' + m.pieces); }
  const ct = await V.textContent('#clock3'); assert.ok(/[1-5]s/.test(ct), 'clock ' + ct);
  await A.waitForSelector('#actions.mine', { state: 'attached',  ...at, timeout: 15000 }); // V timed out -> pass; Ostrich 1 again
  // force an ending to check the 2v2 game-over screen
  const room4 = [...server.rooms.values()].find(r => r.team && r.n === 4); T.knockout(room4.g, 'o1', 'starved'); T.knockout(room4.g, 'o2', 'starved'); server.broadcast(room4);
  await A.waitForSelector('#over:not(.hidden)'); assert.ok(/Vultures win/.test(await A.textContent('#over'))); await V.waitForSelector('#over:not(.hidden)');
  assert.ok(/Your team wins/.test(await V.textContent('#over'))); await shot(V, '4p-4-over');
  console.log('ok 4 players');
  // ---- 5 players: hunter (hyena) vs 4 computer birds ----
  const H = await mk(); await H.goto(U); await H.click('#playSolo'); await H.click('[data-bots="4"]'); await H.click('#soloGo'); await H.click('[data-role="hyena"]'); await shot(H, '5p-1-lobby');
  await H.click('#startGame'); await H.waitForSelector('#actions.mine', { ...at, timeout: 20000 }); assert.ok(/HYENA/.test(await H.textContent('#turnTag')));
  assert.equal(await H.locator('.pc.po, .pc.pv').count(), 0, 'hunter sees no birds'); assert.equal(await H.locator('#h3bar .bchip').count(), 5);
  // "Bird near." / "Nothing near." is up for about a second, and it is skipped
  // while "Look out!" owns the line. The sense marks and the hint stay for the turn.
  await H.waitForFunction(() => {
    const S = UI._S();
    if (!S || S.phase !== 'play' || !S.myTurn || S.role !== 'hunter' || S.sense == null) return false;
    if (S.sense) return document.querySelectorAll('#board .cell.maybird').length > 0;
    return /No bird near/.test((document.getElementById('hint') || {}).textContent || '');
  });
  await shot(H, '5p-2-hunter-view');
  for (let i = 0; i < 3; i++) { await H.waitForSelector('#actions.mine, #over:not(.hidden)', { state: 'attached',  ...at, timeout: 20000 }); if (await H.locator('#over:not(.hidden)').count()) break;
    await H.waitForTimeout(1200); await H.locator('.cell.legal').first().click(); await H.waitForTimeout(400); }
  console.log('ok 5p hunter');
  // ---- 5 players: Ostrich 1 vs computers; stands next to the hunter, so it sees it ----
  const O = await mk(); await O.goto(U); await O.click('#playSolo'); await O.click('[data-bots="4"]'); await O.click('#soloGo'); await O.click('[data-role="o1"]'); await O.click('[data-hkind="badger"]'); await O.click('#startGame');
  await O.waitForSelector('#board .cell');
  for (const [x, y] of [[6, 1], [6, 5], [7, 2]]) await placeAt(O, x, y);
  await myTurn(O);
  const sees = await O.locator('.pc.ph').count(), room5 = [...server.rooms.values()].find(r => r.team && r.n === 5 && r.players.o1.ws);
  assert.equal(sees, T.hunterSeenBy(room5.g, 'o1') ? 1 : 0, 'ostrich sees the hunter only within 2 (never burrowed)');
  await O.waitForTimeout(300); await shot(O, '5p-3-ostrich-view');
  T.knockout(room5.g, 'o2', 'caught'); T.knockout(room5.g, 'v1', 'caught'); server.broadcast(room5);
  await O.waitForSelector('#over:not(.hidden)'); assert.ok(/Badger wins/.test(await O.textContent('#over'))); await shot(O, '5p-4-over');
  console.log('errors', errs); assert.equal(errs.length, 0);
  await b.close(); server.close(); console.log('PASS e2e-team'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
