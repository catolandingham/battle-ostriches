// A hint stays up long enough to read (Brian, 2026-12-19: hints "pop up super quickly and disappear").
// It used to close the moment the turn moved on, which with computers or quick players is under a second, and it never came back.
// Now it stays at least HINTS.MIN_MS, no other hint replaces it in that time, and after that the next turn closes it as before.
process.env.PORT = 4916; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '600000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert');
const server = require('./server.js'); const U = 'http://localhost:4916/';
(async () => {
  const b = await webkit.launch(), c = await b.newContext({ ...devices['iPhone 13'] }), P = await c.newPage(), errs = []; P.on('pageerror', e => errs.push(e.message));
  await P.addInitScript(() => { for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); localStorage.setItem('bo_theme', 'bw'); });
  await P.goto(U); await P.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 2 })); await P.waitForFunction(() => LobbyUI.get() && LobbyUI.get().solo);
  await P.evaluate(() => UI.send({ t: 'lobby', a: 'role', role: 'hunter', kind: 'hyena' })); await P.waitForTimeout(200); await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
  await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && !UI._locked(); }, null, { timeout: 40000 });
  { const room = [...server.rooms.values()].filter(r => r.g).pop(); clearTimeout(room.aiT); }   // hold the computer players so nothing else changes the turn
  await P.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 });
  const r = await P.evaluate(async () => {
    const out = {}, real = Date.now; let skew = 0; Date.now = () => real() + skew;
    const chk = o => { HINTS.check(Object.assign({}, UI._S(), o)); return HINTS.current(); };
    for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k); localStorage.removeItem('bo_tips_off'); HINTS.hide();
    out.min = HINTS.MIN_MS;
    out.first = chk({ round: 500 });                                  // a hint comes up
    out.nextTurn = chk({ round: 501 });                               // the turn moves on at once: the same hint is still up
    out.twoOn = chk({ round: 502 });                                  // and again: still the same one, not a new one
    out.shown = !document.getElementById('playhint').classList.contains('hidden');
    skew = HINTS.MIN_MS + 50;                                         // six seconds later
    HINTS.check(Object.assign({}, UI._S(), { round: 500 }));          // still the turn it came up in: nothing closes it
    out.sameTurnLater = HINTS.current();
    out.afterMin = chk({ round: 503 });                               // the next turn after that closes it (a new hint may take its place)
    Date.now = real; return out;
  });
  assert.ok(r.min >= 5000, 'a hint stays at least five seconds (' + r.min + ')');
  assert.ok(r.first, 'a hint came up');
  assert.equal(r.nextTurn, r.first, 'the hint is still up when the turn moves on straight away'); assert.equal(r.twoOn, r.first, 'and no other hint replaces it'); assert.ok(r.shown, 'it is on screen');
  assert.equal(r.sameTurnLater, r.first, 'time alone does not close it early');
  assert.notEqual(r.afterMin, r.first, 'once it has had its time, the next turn closes it');
  assert.deepEqual(errs, [], 'no page errors'); console.log('e2e-hint-stays PASSED'); await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
