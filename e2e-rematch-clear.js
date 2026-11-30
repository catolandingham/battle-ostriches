// A rematch clears the last game's animals from every phone (Brian, 2026-11-29). In Nature the birds are drawn in a layer above the page (#fx).
// "Rematch · Change roles" goes back to the lobby; that path used to keep the layer and the old board, so the old birds lay on the lobby cards,
// and a phone that became a hunter kept them on the new board in round 1 (where the last game ended). Also a theme without that layer clears it.
process.env.PORT = 4071; process.env.BO_H3START = '8,3'; process.env.BO_CLOCKMS = '60000';
const assert = require('assert'); const server = require('./server.js'); const { open } = require('./tests/glitch-setup.js'); const U = 'http://localhost:4071/';
const leftovers = p => p.evaluate(() => ({ spr: [...document.querySelectorAll('#fx .spr')].filter(e => getComputedStyle(e).visibility === 'visible').length, cells: document.querySelectorAll('#board .cell').length, lobby: !document.getElementById('lobby').classList.contains('hidden') }));
(async () => {
  const { b, errs, A, V, H } = await open(U, 'nature');
  const room = [...server.rooms.values()][0], g = () => room.g;
  await A.waitForFunction(() => document.querySelectorAll('#fx .spr').length > 0, null, { timeout: 5000 });
  // end the game with both birds still on the board (the eggs survived), as in Brian's game
  await A.waitForTimeout(800);
  const gg = g(); gg.phase = 'over'; gg.winner = 'blue'; gg.winBy = 'survived'; gg.three.final = true; gg.endWhy = 'An egg was still alive after round 30, so the ostrich wins.'; server.broadcast(room);
  await A.waitForSelector('#rematchChange', { timeout: 20000 }); await A.waitForTimeout(500);
  assert.ok((await A.evaluate(() => document.querySelectorAll('#fx .spr').length)) > 0, 'the ostrich phone still draws its birds on the end screen');
  await A.click('#rematchChange');
  for (const p of [A, V, H]) await p.waitForFunction(() => !document.getElementById('roomLobby').classList.contains('hidden'), null, { timeout: 8000 });
  await A.waitForTimeout(400);
  for (const [p, n] of [[A, 'ostrich'], [V, 'vulture'], [H, 'hyena']]) { const l = await leftovers(p); assert.ok(l.lobby, n + ' shows the lobby'); assert.equal(l.spr, 0, n + ': no animal from the last game over the lobby'); assert.equal(l.cells, 0, n + ': the last board is gone under the lobby'); }
  console.log('ok lobby is clear');
  // new roles: the old ostrich phone is now the badger
  await A.click('[data-role="badger"]'); await V.click('[data-role="blue"]'); await H.click('[data-role="red"]');
  await A.waitForFunction(() => { const s = LobbyUI.get(); return s && s.roles.filter(r => r.taken).length >= 3 || !document.querySelector('#startGame[disabled]'); }, null, { timeout: 8000 }).catch(() => {});
  await A.click('#startGame'); await A.waitForSelector('#board .cell'); await A.waitForTimeout(800);
  const s = await A.evaluate(() => ({ role: UI._S().role, phase: UI._S().phase, round: UI._S().round }));
  assert.equal(s.role, 'hunter'); assert.ok(/^setup/.test(s.phase) && s.round === 1, JSON.stringify(s));
  assert.equal((await leftovers(A)).spr, 0, 'the badger sees no bird in round 1 of the rematch');
  const fv = server.view3([...server.rooms.values()][0], 'hunter'); assert.deepEqual([fv.vulture, fv.ostrich], [[-99, -99], [-99, -99]], 'server: the hunter\'s first view hides both birds');
  console.log('ok round 1 is clear for the new badger');
  // switching from Nature to a theme without the layer clears it at once
  await V.waitForFunction(() => UI._S() && UI._S().phase === 'play', null, { timeout: 15000 }).catch(() => {});
  await V.evaluate(() => THEME.set('bw')); await V.waitForTimeout(100);
  assert.equal(await V.evaluate(() => document.querySelectorAll('#fx .spr').length), 0, 'no Nature birds left after switching to black and white');
  console.log('ok theme switch clears');
  assert.deepEqual(errs, []); await b.close(); server.close && server.close(); console.log('PASS e2e-rematch-clear'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
