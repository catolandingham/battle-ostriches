// Kick on WebKit iPhone 13s (Hunters mode: the host is the ostrich, a friend is the badger, two computer seats): the Kick button shows only with an
// animal next to the ostrich, is disabled while Carry is selected, kicks a lone animal at once, or asks who to kick when two are next to the ostrich, pushes the badger 2 squares, says one line on both phones, shows the badger quote,
// and tells both the kicker and kicked badger the actual landing, without changing ordinary ongoing sight. Pictures -> shots/kick/.
process.env.PORT = 3975; process.env.BO_H4START = '0,0,8,0'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '20000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert'), fs = require('fs');
const server = require('./server.js'), BL = require('./public/badgerlines.js'); const U = 'http://localhost:3975/', OUT = 'shots/kick/'; fs.mkdirSync(OUT, { recursive: true });
const shot = (p, n) => p.screenshot({ path: OUT + n + '.jpg', type: 'jpeg', quality: 85 });
const at = { state: 'attached' };
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); });
    p.on('pageerror', e => errs.push(e.message)); return p; };
  const cell = (p, x, y) => p.locator('.cell').nth(y * 9 + x);
  const A = await mk(); await A.goto(U); await A.click('#playFriend'); await A.waitForSelector('#lobbyCode:not(:empty)');
  const link = (await A.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, 'http://localhost:3975');
  const Y = await mk(); await Y.goto(link); await Y.waitForSelector('#roomLobby');
  await A.click('#botPlus'); await A.click('#botPlus');
  await A.waitForSelector('[data-role="ostrich"]'); await A.click('[data-role="ostrich"]'); await Y.click('[data-role="badger"]');
  await Y.waitForFunction(() => { const s = LobbyUI.get(); return s && s.roles.some(r => r.id === 'badger' && r.mine); });
  await A.click('#startGame'); await A.waitForSelector('#board .cell'); await Y.waitForSelector('#board .cell');
  for (const [x, y] of [[2, 1], [6, 1], [2, 5], [1, 4]]) { await cell(A, x, y).click(); await A.waitForTimeout(150); }
  // the start-of-game line reaches every phone, naming only the animals in this game
  const hunts = 'The vulture hunts eggs. The hyena and badger hunt birds.';
  for (const [P, name] of [[A, 'ostrich'], [Y, 'badger']]) await P.waitForFunction(t => (document.getElementById('announce') || {}).textContent === t, hunts, { timeout: 15000 }).catch(e => { throw new Error(name + ' phone never showed the start line: ' + e.message); });
  await A.waitForSelector('#actions.mine', { ...at, timeout: 25000 });
  const room = [...server.rooms.values()].find(r => r.hunt), g = room.g;
  g.vulture = [8, 6]; g.hunt.hs.hyena.p = [0, 0]; g.hunt.hs.badger.p = [8, 0]; server.broadcast(room); await A.waitForTimeout(400);
  assert.equal(await A.locator('#actions button:has-text("Kick")').count(), 0, 'no Kick button with nothing next to the ostrich');
  // the badger stands next to the ostrich, which sits on an egg at (2,5); the others are far away
  g.ostrich = [2, 5]; g.vulture = [8, 0]; g.hunt.hs.hyena.p = [0, 0]; g.hunt.hs.badger.p = [3, 5]; g.hunt.hs.badger.burrowed = false; g.sitRun = 0; server.broadcast(room);
  await A.waitForSelector('#actions button:has-text("Kick")');
  assert.equal(await A.locator('#actions button:has-text("Kick")').isDisabled(), false, 'Kick is on when a badger is next to the ostrich');
  assert.equal(await A.locator('#actions button:has-text("Walk")').count(), 1, 'the move button says Walk');
  await shot(A, '1-kick-button');
  // Carry selected: Kick is disabled and says why
  await A.locator('#actions button:has-text("Carry")').click({ force: true });
  await A.waitForFunction(() => /Pick where the egg goes\./.test(document.getElementById('hint').textContent));
  assert.equal(await A.locator('#actions button:has-text("Kick")').isDisabled(), true, 'Kick is off on a carry turn');
  assert.match(await A.textContent('#hint'), /Pick where the egg goes\./); await shot(A, '2-kick-off-while-carrying');
  await A.locator('#actions button:has-text("Walk")').click({ force: true });
  assert.equal(await A.locator('#actions button:has-text("Kick")').isDisabled(), false);
  // a burrowed badger can't be seen, so the button goes away
  g.hunt.hs.badger.burrowed = true; server.broadcast(room); await A.waitForFunction(() => !/Kick/.test(document.getElementById('actions').textContent));
  g.hunt.hs.badger.burrowed = false; server.broadcast(room); await A.waitForSelector('#actions button:has-text("Kick")');
  // one animal next to the ostrich: tapping Kick kicks it right away
  const land = await A.evaluate(() => (UI._S().kickPlans || [])[0].to);
  assert.ok(land, 'there is one planned landing');
  await A.locator('#actions button:has-text("Kick")').click({ force: true });
  for (let i = 0; i < 100 && !g.lastKick; i++) await A.waitForTimeout(50);
  assert.ok(g.lastKick, 'Kick with one animal kicks at once');
  assert.deepEqual(g.hunt.hs.badger.p, land, 'lands on the planned square: ' + JSON.stringify([g.hunt.hs.badger.p, g.hunt.hs.hyena.p, g.vulture, g.ostrich])); assert.deepEqual(g.ostrich, [2, 5], 'the ostrich stays'); assert.equal(g.lastKick.who, 'badger');
  for (const [P, name] of [[A, 'ostrich'], [Y, 'badger']]) await P.waitForFunction(t => (document.getElementById('announce') || {}).textContent === t, name==='ostrich'?'You kicked the badger 2 squares!':'The ostrich kicked you 2 squares!', { timeout: 8000 }).catch(e => { throw new Error(name + ' phone never showed the kick line: ' + e.message); });
  // The quote waits behind the result line's reading pause, then any line already queued. There is no button to skip ahead.
  for (const [P, name] of [[A, 'ostrich'], [Y, 'badger']]) await P.waitForFunction(t => (document.getElementById('badgerline') || {}).textContent === t, BL.LINES.kicked, { timeout: 25000 }).catch(e => { throw new Error(name + ' phone never showed the badger quote: ' + e.message); });
  assert.equal(BL.LINES.kicked, "The badger doesn't care.");
  await shot(A, '3-kick-ostrich'); await shot(Y, '4-kick-badger');
  // The quote is up during the cartoon. The settled board, after the slide, is what ongoing sight means.
  for (const P of [A, Y]) await P.waitForFunction(() => !document.getElementById('cutaway') && !document.querySelector('.push-motion,.partial-motion'), null, { timeout: 12000 });
  // Both participants get the actual landing; this does not grant ongoing sight.
  const ka = await A.evaluate(() => UI._S().kick), ky = await Y.evaluate(() => UI._S().kick);
  assert.equal(ka.who, 'badger'); assert.equal(ky.who, 'badger'); assert.deepEqual(ka.to, land, 'the kicker sees the actual landing beyond ordinary sight'); assert.deepEqual(ky.to, land, 'the kicked badger sees where it lands'); assert.ok(ky.trail && ky.trail.length > 1, 'the kicked badger sees the shove');
  assert.equal(await A.locator('#board .pc.ph').count(), 0, 'no hunter drawn on the ostrich\'s board'); assert.equal(await Y.locator('.pc.ph.mine').count(), 1);
  // the turn passed to the next seat, and the Kick button is gone
  await A.waitForFunction(() => !document.querySelector('#actions.mine'));
  // two animals next to the ostrich: Kick asks who, you tap the animal, the landing preview stays
  for (const P of [A, Y]) await P.waitForFunction(() => !document.getElementById('cutaway') && !document.querySelector('.push-motion,.partial-motion'), null, { timeout: 12000 });
  g.ostrich = [4, 3]; g.vulture = [5, 3]; g.hunt.hs.hyena.p = [4, 4]; g.hunt.hs.hyena.burrowed = false; g.hunt.hs.hyena.pounce = false;
  g.hunt.hs.badger.p = [0, 0]; g.hunt.hs.badger.burrowed = false; g.turn = 'blue'; g.phase = 'play'; g.lastKick = null; server.broadcast(room);
  await A.waitForSelector('#actions.mine', { state: 'attached', timeout: 15000 });
  await A.waitForSelector('#actions button:has-text("Kick")');
  await A.locator('#actions button:has-text("Kick")').click({ force: true });
  await A.waitForFunction(() => document.getElementById('hint').textContent === 'Tap who to kick.');
  const choice = await A.evaluate(() => ({ legal: UI._legal(), plans: (UI._S().kickPlans || []).map(p => ({ at: p.at, to: p.to, who: p.who })), hint: document.getElementById('hint').textContent, aria: [...document.querySelectorAll('#board .cell[aria-label]')].map(e => e.getAttribute('aria-label')) }));
  assert.equal(choice.plans.length, 2, 'two animals can be kicked: ' + JSON.stringify(choice.plans));
  assert.deepEqual(choice.legal.slice().sort(), choice.plans.map(p => p.at).sort(), 'the ostrich taps the animals, not the landings');
  assert.ok(!choice.legal.some(p => choice.plans.some(pl => pl.to[0] === p[0] && pl.to[1] === p[1] && (pl.at[0] !== p[0] || pl.at[1] !== p[1]))), 'a landing that is not an animal is not a tap target');
  assert.ok(choice.aria.every(a => a === 'Tap who to kick.'), 'aria-label is the same hint');
  assert.equal(await A.locator('#board .kpath,#board .karrow,#board .kring,#board .cell.target,#board .cell.legal').count(), 0, 'no dots, arrows, landing boxes, or circles');
  assert.ok(await A.locator('.kick-preview .kick-ghost').count() >= 2, 'an outlined copy sits on each landing');
  const pathLook = await A.evaluate(() => {
    const dark = [...document.querySelectorAll('.kick-preview svg polyline.kick-path-dark')].map(el => ({
      stroke: el.getAttribute('stroke'), w: el.getAttribute('stroke-width'), dash: el.getAttribute('stroke-dasharray'), pts: (el.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean).length
    }));
    const light = [...document.querySelectorAll('.kick-preview svg polyline.kick-path-light')].map(el => ({
      stroke: el.getAttribute('stroke'), w: el.getAttribute('stroke-width'), dash: el.getAttribute('stroke-dasharray')
    }));
    const thin = document.querySelectorAll('.kick-preview svg line').length;
    const ghosts = [...document.querySelectorAll('.kick-preview .kick-ghost')].map(g => ({
      css: g.style.cssText, filter: getComputedStyle(g).filter || ''
    }));
    return { dark, light, thin, ghosts };
  });
  assert.ok(pathLook.dark.length >= 2, 'a dark-edged path for each animal: ' + JSON.stringify(pathLook.dark));
  assert.equal(pathLook.dark.length, pathLook.light.length, 'each path has a light dash over a dark edge');
  for (const p of pathLook.dark) { assert.equal(p.stroke, '#111'); assert.equal(p.w, '6'); assert.equal(p.dash, '10 8'); assert.ok(p.pts >= 2, 'path has points'); }
  for (const p of pathLook.light) { assert.equal(p.stroke, '#fff'); assert.equal(p.w, '2.5'); assert.equal(p.dash, '10 8'); }
  assert.equal(pathLook.thin, 0, 'the old thin currentColor lines are gone');
  for (const g of pathLook.ghosts) {
    assert.ok(/opacity:\s*0?\.92/.test(g.css), 'the landing copy is strong, not half faded: ' + g.css);
    assert.ok(/drop-shadow/i.test(g.filter), 'the landing copy has an outline: ' + g.filter);
  }
  const who = choice.plans.find(p => p.who === 'hyena') || choice.plans[0];
  await cell(A, who.at[0], who.at[1]).click();
  for (let i = 0; i < 100 && !g.lastKick; i++) await A.waitForTimeout(50);
  assert.ok(g.lastKick, 'tapping the animal kicks it');
  assert.equal(g.lastKick.who, who.who);
  console.log('errors', errs); assert.equal(errs.length, 0);
  await b.close(); server.close(); console.log('PASS e2e-kick'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
