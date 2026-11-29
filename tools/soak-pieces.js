process.env.PORT = process.env.PORT || 3971; process.env.BO_H3START = process.env.BO_H3START || '8,3'; process.env.BO_BOTMS = process.env.BO_BOTMS || '150'; process.env.BO_CLOCKMS = '60000';
const { webkit, devices } = require('playwright-core'); const fs = require('fs');
const server = require('../server.js'); const U = 'http://localhost:' + process.env.PORT + '/'; const OUT = '/workspace/bw/nov28-vanish/'; 
const ROLE = process.env.ROLE || 'red', BOTS = process.env.BOTS || '2', THEME = process.env.THEME || 'classic', GAMES = +(process.env.GAMES || 3), VP = (process.env.VP || '390x844').split('x').map(Number);
const CHECK = require('../tests/piece-check.js');
(async () => {
  const b = await webkit.launch(), errs = [], viol = {};
  const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: VP[0], height: VP[1] } }); const P = await c.newPage();
  await P.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); });
  P.on('pageerror', e => errs.push(e.message));
  for (let g = 0; g < GAMES; g++) {
    await P.goto(U); await P.evaluate(t => { try { THEME.set(t); } catch (e) {} }, THEME);
    await P.click('#playSolo'); await P.click(`[data-bots="${BOTS}"]`); await P.click('#soloGo'); await P.click(`[data-role="${ROLE}"]`); await P.click('#startGame');
    let rematches = 0, still = {}, n = 0, shots = 0, t0 = Date.now();
    while (Date.now() - t0 < +(process.env.MS || 90000)) {
      if (await P.locator('#over:not(.hidden)').count()) { if (process.env.RESTART && g < GAMES - 1 || process.env.REMATCH) { await P.waitForTimeout(+(process.env.OVERWAIT || 600)); const rb = P.locator('#rematchSame'); if (await rb.count()) { await rb.click({ force: true }).catch(() => {}); rematches++; await P.waitForTimeout(150); const v2 = await P.evaluate(CHECK); for (const k of v2) { viol[k + ' (after rematch)'] = (viol[k + ' (after rematch)'] || 0) + 1; } await P.waitForTimeout(2500); const v3 = await P.evaluate(CHECK); for (const k of v3) { viol[k + ' (2.5s after rematch)'] = (viol[k + ' (2.5s after rematch)'] || 0) + 1; await P.screenshot({ path: OUT + 'restart-stale-' + g + '.png' }); } continue; } } break; }
      const v = await P.evaluate(CHECK); const now = Date.now();
      const keys = new Set(v); for (const k of Object.keys(still)) if (!keys.has(k)) delete still[k];
      for (const k of keys) { if (!still[k]) still[k] = now; else if (now - still[k] > 1500) { viol[k] = (viol[k] || 0) + 1; if (shots < 6 && !viol['_s' + k]) { viol['_s' + k] = 1; shots++; await P.screenshot({ path: OUT + `viol-${THEME}-${ROLE}-g${g}-${shots}.png` }); console.log('VIOLATION', k, 'turn', await P.evaluate(() => { const s = UI._S && UI._S(); return s && [s.round, s.turn, s.role].join('/'); })); } } }
      // act
      if (await P.locator('#actions.mine').count() || await P.locator('.cell.legal').count()) {
        const legal = P.locator('.cell.legal'); const k = await legal.count();
        if (k && Math.random() < .9) { await legal.nth(Math.floor(Math.random() * k)).click({ force: true, timeout: 2000 }).catch(() => {}); n++; }
        else { const bt = P.locator('#actions button'); if (await bt.count()) await bt.first().click({ force: true, timeout: 2000 }).catch(() => {}); }
      }
      await P.waitForTimeout(120 + Math.random() * 400);
    }
    console.log('game', g, 'moves', n, 'rematches', rematches);
  }
  console.log('errors', errs.slice(0, 5)); console.log('violations', JSON.stringify(Object.fromEntries(Object.entries(viol).filter(([k]) => k[0] !== '_')), null, 1));
  await b.close(); server.close(); process.exit(0);
})();
