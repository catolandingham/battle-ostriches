// In-game phone pictures of a stone hitting a buried badger, in a normal 3-player game
// (not the EGGS room): Classic and Black and white. Usage: node tools/shoot-buried-badger.js [outdir]
process.env.PORT = 3987; process.env.BO_BOTMS = '400'; process.env.BO_NOSTORE = '1';
const fs = require('fs'), path = require('path');
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(__dirname, '..', 'node_modules', '.pw-browsers');
const { webkit, devices } = require('playwright-core');
const server = require('../server.js'), B = require('../game.js');
const OUT = process.argv[2] || '/workspace/bw/nov30-eggsense/buried-badger/ingame/';
fs.mkdirSync(OUT, { recursive: true });
const U = 'http://localhost:3987/', K = B.key, sleep = ms => new Promise(r => setTimeout(r, ms));
async function page(b, theme) {
  const c = await b.newContext({ ...devices['iPhone 13'] }), P = await c.newPage();
  await P.addInitScript(t => {
    localStorage.setItem('bo_theme', t);
    localStorage.setItem('bo_bw_default', '1');
    localStorage.setItem('bo_card_off', '1');
    localStorage.setItem('bo_tut_seen', '1');
    localStorage.setItem('bo_tips_off', '1');
    localStorage.setItem('bo_hs_off', '1');
    localStorage.setItem('bo_muted', '1');
    for (const r of ['blue', 'red', 'hunter', 'hyena', 'badger']) localStorage.setItem('bo_walk_' + r, '1');
  }, theme);
  P.on('pageerror', e => console.log('pageerror', e.message));
  await P.goto(U); return P;
}
async function start3p(P) {
  await P.click('#playSolo');
  await P.click('[data-bots="2"]');
  await P.click('#soloGo');
  await P.waitForSelector('[data-role]');
  await P.click('[data-role="red"]');
  await sleep(200);
  await P.evaluate(() => UI.send({ t: 'lobby', a: 'kind', kind: 'badger' }));
  await sleep(200);
  await P.click('#startGame');
  await P.waitForSelector('#board .cell');
  // One room on this server: the solo game we just started.
  const [code] = [...server.rooms.keys()];
  return server.rooms.get(code);
}
async function settle(P) {
  await sleep(400);
  const go = P.locator('#surprise-go button');
  if (await go.count()) await go.click().catch(() => {});
  if (await P.evaluate(() => !!(window.CUTAWAYS && CUTAWAYS.busy()))) {
    await P.waitForFunction(() => !CUTAWAYS.busy(), null, { timeout: 15000 }).catch(() => {});
  }
  await sleep(400);
}
(async () => {
  const b = await webkit.launch();
  for (const theme of ['classic', 'bw']) {
    const P = await page(b, theme);
    const room = await start3p(P);
    const g = room.g;
    if (!g.three) throw new Error(theme + ': not a 3-player game');
    await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn; }, null, { timeout: 30000 });
    await settle(P);
    const t = g.three;
    if (t.kind !== 'badger') throw new Error(theme + ': hunter is ' + t.kind);
    const v = g.vulture;
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
      .map(d => [v[0] + d[0], v[1] + d[1]])
      .find(p => p[0] >= 0 && p[1] >= 0 && p[0] < 9 && p[1] < 7 && !B.isFood(g, p) && !B.isRock(g, p) && !B.eggAt(g, p) && !(g.ostrich && K(g.ostrich) === K(p)) && !g.marks[K(p)]);
    if (!spot) throw new Error(theme + ': no throw square next to the vulture');
    t.h = spot.slice(); t.burrowed = true; t.dig = 2; g.stones = 1;
    server.broadcast(room); await settle(P);
    await P.click('#actions button:has-text("Throw")', { force: true }); await sleep(400);
    const view = await P.evaluate(() => { const S = UI._S() || {}, h = S.h3 || {}; return { hunter: h.hunter, burrowed: h.burrowed, kind: h.kind }; });
    console.log(theme, 'before view', JSON.stringify(view), 'spot', spot, 'vulture', g.vulture);
    await P.screenshot({ path: path.join(OUT, `before-${theme}.png`) });
    const cell = P.locator('#board .cell').nth(spot[1] * 9 + spot[0]);
    await cell.click(); await sleep(80);
    if (await P.evaluate(() => !!document.querySelector('#board .cell.confirm'))) await cell.click();
    // Shoot every 50 ms for the 2 s cartoon, including mid-air and impact.
    const t0 = Date.now();
    for (let i = 0; i < 40; i++) {
      const ms = Date.now() - t0;
      const info = await P.evaluate(() => ({ busy: !!(window.CUTAWAYS && CUTAWAYS.busy && CUTAWAYS.busy()), has: !!document.getElementById('cutaway') }));
      const name = `hit-${String(ms).padStart(4, '0')}ms-${theme}.png`;
      await P.screenshot({ path: path.join(OUT, name) });
      console.log(theme, ms, 'ms', JSON.stringify(info), 'file', name);
      const elapsed = Date.now() - t0;
      const next = (i + 1) * 50;
      if (next > elapsed) await sleep(next - elapsed);
    }
    console.log(theme, 'lastStone', JSON.stringify(g.lastStone || null).slice(0, 400), 'burrowed now', t.burrowed, 'from', spot, 'to', t.h);
    await settle(P);
    await P.screenshot({ path: path.join(OUT, `after-${theme}.png`) });
    server.rooms.delete([...server.rooms.keys()][0]);
    await P.context().close();
  }
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
