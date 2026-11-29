// Before/after picture: an old held board left over the live one (the stale picture bug). Usage: node tools/shots-stale-hold.js <label>
process.env.PORT = 4041; process.env.BO_BOTMS = '150'; const { webkit, devices } = require('playwright-core'); const server = require('../server.js');
const label = process.argv[2] || 'x', OUT = '/workspace/bw/nov28-vanish/';
(async () => { const b = await webkit.launch();
  for (const theme of ['classic', 'bw']) { const c = await b.newContext({ ...devices['iPhone 13'] }); const P = await c.newPage();
    await P.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); });
    await P.goto('http://localhost:4041/'); await P.evaluate(t => THEME.set(t), theme); await P.click('#playSolo'); await P.click('[data-bots="2"]'); await P.click('#soloGo'); await P.click('[data-role="red"]'); await P.click('#startGame');
    await P.waitForSelector('#actions.mine', { state: 'attached', timeout: 20000 }); await P.waitForTimeout(600);
    const keep = () => P.evaluate(() => { const bd = document.getElementById('board'), r = bd.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); const h = bd.cloneNode(true); h.id = 'oldsnap'; window.__old = { h, l: r.left - s.left, t: r.top - s.top, w: r.width, hh: r.height }; });
    await keep(); await P.locator('.cell.legal').first().click({ force: true }); await P.waitForTimeout(500);
    await P.waitForSelector('#actions.mine', { state: 'attached', timeout: 20000 }); await P.waitForTimeout(1500);
    await P.evaluate(() => { const o = window.__old, h = o.h; h.id = 'boardhold'; h.style.cssText = `position:absolute;left:${o.l}px;top:${o.t}px;width:${o.w}px;height:${o.hh}px;z-index:12;pointer-events:none;background:#fff`; document.getElementById('stage').appendChild(h); document.documentElement.classList.add('cutaway-up'); });
    await P.waitForTimeout(150); await P.screenshot({ path: OUT + `stale-hold-${label}-${theme}-0s.png` });
    await P.waitForTimeout(2600); await P.screenshot({ path: OUT + `stale-hold-${label}-${theme}-3s.png` });
    console.log(theme, 'held board still up after 3s:', await P.evaluate(() => !!document.getElementById('boardhold')));
    await c.close(); }
  await b.close(); server.close(); process.exit(0); })();
