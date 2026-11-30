// Pictures of the EGGS room (local only): a hunter's own screen with eggs it sensed and remembers (Classic and Black and white),
// and a stone landing on a buried badger. Usage: node tools/shoot-eggs-variant.js [outdir]
process.env.PORT = 3984; process.env.BO_BOTMS = '400'; process.env.BO_NOSTORE = '1'; delete process.env.BO_HUNTER_EGGS;
const { webkit, devices } = require('playwright-core'), fs = require('fs'), path = require('path');
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(__dirname, '..', 'node_modules', '.pw-browsers');
const server = require('../server.js'), B = require('../game.js'), ES = require('../eggsense.js');
const OUT = process.argv[2] || '/workspace/bw/nov30-eggsense/variant/'; fs.mkdirSync(OUT, { recursive: true });
const U = 'http://localhost:3984/', D = B.dist, K = B.key, sleep = ms => new Promise(r => setTimeout(r, ms));
async function page(b, theme) {
  const c = await b.newContext({ ...devices['iPhone 13'] }), P = await c.newPage();
  await P.addInitScript(t => { localStorage.setItem('bo_theme', t); localStorage.setItem('bo_bw_default', '1'); localStorage.setItem('bo_card_off', '1'); localStorage.setItem('bo_tut_seen', '1'); localStorage.setItem('bo_tips_off', '1');
    for (const r of ['blue', 'red', 'hunter', 'hyena', 'badger']) localStorage.setItem('bo_walk_' + r, '1'); }, theme);
  P.on('pageerror', e => console.log('pageerror', e.message));
  await P.goto(U); return P;
}
async function eggsRoom(P, role, kind) {
  await P.fill('#codeIn', 'eggs'); await P.click('#joinBtn');
  await P.waitForFunction(() => !!document.querySelector('#roomLobby:not(.hidden)') || !!(window.UI && UI._S && UI._S()), null, { timeout: 10000 });
  await sleep(400);
  await P.evaluate(([role, kind]) => { UI.send({ t: 'lobby', a: 'bots', n: 2 }); UI.send({ t: 'lobby', a: 'role', role, kind }); if (role !== 'hunter') UI.send({ t: 'lobby', a: 'kind', kind: 'badger' }); }, [role, kind]);
  await sleep(500); await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
  await P.waitForSelector('#board .cell'); return server.rooms.get('EGGS');
}
async function settle(P) { await sleep(500); const go = P.locator('#surprise-go button'); if (await go.count()) await go.click().catch(() => {});
  if (await P.evaluate(() => !!(window.CUTAWAYS && CUTAWAYS.busy()))) await P.waitForFunction(() => !CUTAWAYS.busy(), null, { timeout: 15000 }).catch(() => {}); await sleep(600); }
const waitTurn = (P, room, seat) => P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn; }, null, { timeout: 30000 });
(async () => {
  const b = await webkit.launch();
  // 1) hunter's own screen, Classic and Black and white
  for (const theme of ['classic', 'bw']) {
    const P = await page(b, theme), room = await eggsRoom(P, 'hunter', 'hyena'), g = room.g;
    if (g.cfg.hunterEggs !== 'memory') throw new Error('variant is off');
    await waitTurn(P, room, 'hunter'); await settle(P);
    // walk the hunter's memory the real way: it senses after each landing (here placed by the script, then the server's own sense runs)
    const t = g.three, eggs = B.aliveEggs(g).filter(e => e.pos), sniffAt = p => { t.h = p.slice(); ES.sniff(g, t, p, ES.eggs1(g), ES.guard1(g)); };
    const open = p => p[0] >= 0 && p[1] >= 0 && p[0] < 9 && p[1] < 7 && !B.isFood(g, p) && !B.isRock(g, p) && !(g.ostrich && K(g.ostrich) === K(p)) && !(g.vulture && K(g.vulture) === K(p));
    const nextTo = e => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(d => [e.pos[0] + d[0], e.pos[1] + d[1]]).find(p => open(p) && !eggs.some(x => K(x.pos) === K(p)));
    if (eggs[1] && open(eggs[1].pos)) sniffAt(eggs[1].pos); // stood on one: found
    if (eggs[2] && nextTo(eggs[2])) sniffAt(nextTo(eggs[2])); // next to another: "may be here"
    const last = nextTo(eggs[0]) || [4, 3]; sniffAt(last); // and where it stands now
    t.pounce = false; server.broadcast(room); await settle(P);
    await P.screenshot({ path: OUT + `hunter-eggs-${theme}.png` });
    const S = await P.evaluate(() => UI._S()); console.log(theme, 'hunterEggs', JSON.stringify(S.hunterEggs), 'cmarks', await P.evaluate(() => document.querySelectorAll('#board .cmark.cm-egg').length), 'spot', await P.evaluate(() => document.querySelectorAll('#board [data-t="spot"]').length));
    // the ostrich's screen in the same room never gets it (checked from the server views)
    const bv = server.view3(room, 'blue'), rv = server.view3(room, 'red'); if (bv.hunterEggs || rv.hunterEggs) throw new Error('leaked to a bird');
    server.rooms.delete('EGGS'); await P.context().close();
  }
  // 2) a stone on a buried badger, seen by the vulture who throws it (Classic)
  for (const theme of ['classic']) {
    const P = await page(b, theme), room = await eggsRoom(P, 'red'), g = room.g;
    await waitTurn(P, room, 'red'); await settle(P);
    const t = g.three; if (t.kind !== 'badger') throw new Error('the hunter is not the badger: ' + t.kind);
    const v = g.vulture, spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [v[0] + d[0], v[1] + d[1]]).find(p => p[0] >= 0 && p[1] >= 0 && p[0] < 9 && p[1] < 7 && !B.isFood(g, p) && !B.isRock(g, p) && !B.eggAt(g, p) && !(K(g.ostrich) === K(p)) && !g.marks[K(p)]);
    t.h = spot.slice(); t.burrowed = true; t.dig = 2; g.stones = 1; server.broadcast(room); await settle(P);
    await P.screenshot({ path: OUT + `stone-1-before-${theme}.png` });
    await P.click('#actions button:has-text("Throw")', { force: true }); await sleep(300);
    const cell = P.locator('#board .cell').nth(spot[1] * 9 + spot[0]); await cell.click(); await sleep(150);
    if (await P.evaluate(() => !!document.querySelector('#board .cell.confirm'))) await cell.click();
    for (const ms of [500, 1300]) { await sleep(ms === 500 ? 500 : 800); await P.screenshot({ path: OUT + `stone-2-hit-${ms}ms-${theme}.png` }); }
    await settle(P); await sleep(1500);
    await P.screenshot({ path: OUT + `stone-3-after-${theme}.png` });
    console.log('stone: badger burrowed', t.burrowed, 'from', spot, 'to', t.h, 'last stone', JSON.stringify(g.lastStone || null).slice(0, 300));
    server.rooms.delete('EGGS'); await P.context().close();
  }
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
