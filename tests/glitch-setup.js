// Shared setup for the 2026-11-29 glitch tests: a 3-player friend game on WebKit iPhone 13s, in a chosen theme.
const { webkit, devices } = require('playwright-core');
async function open(U, theme, hunter) {
  const b = await webkit.launch(), errs = [];
  const mk = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage();
    await p.addInitScript(t => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_muted']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); localStorage.setItem('bo_bw_default', '1'); localStorage.setItem('bo_theme', t); }, theme);
    p.on('pageerror', e => errs.push(e.message)); return p; };
  const A = await mk(), V = await mk(), H = await mk();
  await A.goto(U); await A.click('#playFriend'); await A.waitForSelector('#lobbyCode:not(:empty)');
  const link = (await A.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, U.slice(0, -1)); await V.goto(link); await H.goto(link);
  await A.waitForFunction(() => { const s = LobbyUI.get(); return s && s.setup === '3'; });
  await A.click('[data-role="blue"]'); await V.click('[data-role="red"]'); await H.click('[data-role="' + (hunter || 'hyena') + '"]');
  await H.waitForFunction(() => { const s = LobbyUI.get(); return s && s.roles.some(r => r.mine); });
  await A.click('#startGame'); for (const p of [A, V, H]) await p.waitForSelector('#board .cell');
  const cell = (p, x, y) => p.locator('#board .cell').nth(y * 9 + x);
  // the ostrich places its eggs and its start, so the game is in play
  for (const [x, y] of [[2, 1], [6, 1], [2, 5], [7, 6]]) { await cell(A, x, y).click(); await A.waitForTimeout(200); }
  await A.waitForFunction(() => UI._S() && UI._S().phase === 'play', null, { timeout: 10000 });
  return { b, errs, A, V, H, cell };
}
module.exports = { open };
