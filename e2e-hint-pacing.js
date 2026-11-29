// Hint pacing and triggers (Brian, 2026-11-28, P2 and the cartoon and hunter hints), WebKit iPhone 13.
// 1. An EVENT hint shows once, at the moment its event first happens, on your turn or while you wait. A GENERAL tip shows only between your turns, at most one every 2 rounds.
//    Every hint is classified (HINTS.GENERAL); the knocked out hint ("You now see the whole board.") is an event hint and keeps its words.
// 2. The cartoon hint: exactly 'Did you know? The short cartoon shows what just happened.' and only right after a cartoon actually played on this phone, in that same turn.
// 3. The hunter hint in a full 5 player game (2 vultures, 2 ostriches, 1 hunter), hunter phone only, right after the second bird of one kind is knocked out while the other kind is untouched.
// 4. The rock pile hint (vulture only, classic and team): when the vulture is on a pile with no stone, exactly "Did you know? You have to leave this rock pile and land on one again to pick up a new stone." The noStone hint does not show then.
process.env.PORT = 4043; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '600000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert');
const server = require('./server.js'); const U = 'http://localhost:4043/';
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async () => {
    const c = await b.newContext({ ...devices['iPhone 13'] }), P = await c.newPage();
    await P.addInitScript(() => { for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); localStorage.setItem('bo_theme', 'classic'); });
    P.on('pageerror', e => errs.push(e.message)); await P.goto(U); return P;
  };
  const start = async (P, role, kind) => {
    if (role === 'blue' || role === 'red') {      // classic 1v1: place the eggs first
      await P.click('#playSolo'); await P.click('[data-bots="1"]'); await P.click('#soloGo'); await P.click('[data-role="' + role + '"]'); await P.click('#startGame');
      for (let i = 0; i < 14 && (await P.evaluate(() => (UI._S() || {}).phase)) !== 'play'; i++) { await P.waitForSelector('#board .cell.legal'); await P.locator('#board .cell.legal').first().click(); await P.waitForTimeout(350); }
      await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && !UI._locked(); }, null, { timeout: 30000 });
      const room = [...server.rooms.values()].filter(r => r.g).pop(); clearTimeout(room.aiT);
      await P.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 }); await P.waitForTimeout(300); return;
    }
    await P.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 2 })); await P.waitForFunction(() => LobbyUI.get() && LobbyUI.get().solo);
    await P.evaluate(([r, k]) => UI.send({ t: 'lobby', a: 'role', role: r, kind: k }), [role, kind]); await P.waitForTimeout(200);
    await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
    await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && !UI._locked(); }, null, { timeout: 40000 });
    const room = [...server.rooms.values()].filter(r => r.g).pop(); clearTimeout(room.aiT);   // hold the computer players: the state stays as it is
    await P.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 }); await P.waitForTimeout(300);
  };
  const CARTOON = 'Did you know? The short cartoon shows what just happened.';

  // ---- 1. classification and pacing, Ostrich ----
  const A = await mk(); await start(A, 'blue');
  const r1 = await A.evaluate(() => {
    const out = {}, T = HINTS.TABLE, an = 'ostrich', has = r => [].concat(r.animal).includes(an);
    const seen = id => localStorage.setItem('bo_hint_' + an + '_' + id, '1'), clear = () => { for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k); HINTS.hide(); };
    const chk = (over) => { HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), over)); return HINTS.current(); };
    const isGen = id => HINTS.TABLE.some(r => r.id === id && r.gen);
    // classification
    out.allClassified = T.every(r => typeof r.gen === 'boolean'); out.genIdsExist = HINTS.GENERAL.every(id => T.some(r => r.id === id));
    out.sOutEvent = T.filter(r => r.id === 'sOut').every(r => !r.gen); out.cartoonEvent = T.filter(r => r.id === 'sCutaway').every(r => !r.gen); out.gap = HINTS.GENERAL_GAP;
    out.sOutText = T.find(r => r.id === 'sOut').text({}); out.sOutGod = T.find(r => r.id === 'sOut').god;
    // general tips: never on your own turn
    clear(); T.filter(r => has(r) && !r.gen && r.id !== 'sCutaway').forEach(r => seen(r.id));
    out.ownTurn = [30, 31, 32, 33].map(n => chk({ myTurn: true, round: n }));
    // between turns: one now, then one every 2 rounds
    out.wait40 = chk({ myTurn: false, turn: 'red', round: 40 }); out.wait41 = chk({ myTurn: false, turn: 'red', round: 41 }); out.wait42 = chk({ myTurn: false, turn: 'red', round: 42 });
    out.wait42again = chk({ myTurn: false, turn: 'hunter', round: 42 });
    // a long stretch: both kinds of turns every round
    clear(); T.filter(r => has(r) && !r.gen && r.id !== 'sCutaway').forEach(r => seen(r.id)); const shown = [];
    for (let n = 100; n < 130; n++) { const a = chk({ myTurn: true, round: n }); if (a) shown.push(['own', n, a]); const w = chk({ myTurn: false, turn: 'red', round: n }); if (w) shown.push(['wait', n, w]); }
    out.shown = shown; out.generalCount = T.filter(r => has(r) && r.gen).length;
    // an event hint: shows at its moment, right after a general tip, on your turn or while waiting; once only
    clear(); T.filter(r => has(r) && r.gen).forEach(r => seen(r.id)); T.filter(r => has(r) && !r.gen).forEach(r => seen(r.id));
    out.afterGen = chk({ myTurn: false, turn: 'red', round: 200 });                                     // nothing left to say
    localStorage.removeItem('bo_hint_ostrich_mLegal');
    out.legalOwn = chk({ myTurn: true, round: 201 }); out.legalOwnSeen = localStorage.getItem('bo_hint_ostrich_mLegal');
    out.legalAgain = chk({ myTurn: true, round: 202 });                                                  // once
    localStorage.removeItem('bo_hint_ostrich_sOut');
    HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), { god: true, myTurn: false, round: 203, turn: 'red' })); out.outWaiting = HINTS.current(); out.outText = document.querySelector('#playhint .ht').textContent;
    HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), { god: true, myTurn: false, round: 204, turn: 'red' })); out.outAgain = HINTS.current();
    // a general tip, then an event hint at once (the gap does not hold an event back)
    clear(); T.filter(r => has(r) && !r.gen).forEach(r => seen(r.id));
    out.g1 = chk({ myTurn: false, turn: 'red', round: 300 }); localStorage.removeItem('bo_hint_ostrich_mLegal'); out.e1 = chk({ myTurn: true, round: 301 });
    return out;
  });
  assert.ok(r1.allClassified, 'every hint row is marked general or event'); assert.ok(r1.genIdsExist, 'every id in the general list is a real hint'); assert.ok(r1.sOutEvent && r1.cartoonEvent, 'the knocked out hint and the cartoon hint are event hints');
  assert.equal(r1.gap, 2, 'one general tip every 2 rounds');
  assert.equal(r1.sOutText, 'Did you know? You are out, but you can keep watching. You now see the whole board.', 'the knocked out hint keeps its words'); assert.equal(r1.sOutGod, true);
  assert.deepEqual(r1.ownTurn, [null, null, null, null], 'a general tip never shows on your own turn');
  assert.ok(r1.wait40 && /^ostrich:/.test(r1.wait40), 'between your turns a general tip shows: ' + r1.wait40); assert.equal(r1.wait41, null, 'not the next round'); assert.ok(r1.wait42, 'two rounds later the next one shows: ' + r1.wait42);
  assert.equal(r1.wait42again, null, 'one per turn');
  assert.ok(r1.shown.length >= 3, 'over 30 rounds several general tips show: ' + JSON.stringify(r1.shown));
  assert.ok(r1.shown.every(s => s[0] === 'wait'), 'general tips only between your turns: ' + JSON.stringify(r1.shown));
  for (let i = 1; i < r1.shown.length; i++) assert.ok(r1.shown[i][1] - r1.shown[i - 1][1] >= 2, 'at least 2 rounds apart: ' + JSON.stringify(r1.shown));
  assert.ok(r1.shown.length <= 15, 'at most one every 2 rounds');
  assert.equal(r1.afterGen, null, 'everything seen: nothing shows'); assert.equal(r1.legalOwn, 'ostrich:mLegal', 'an event hint shows right at its moment'); assert.equal(r1.legalOwnSeen, '1'); assert.equal(r1.legalAgain, null, 'an event hint shows once');
  assert.equal(r1.outWaiting, 'ostrich:sOut', 'the knocked out hint shows while waiting, right when it happens'); assert.equal(r1.outText, 'Did you know? You are out, but you can keep watching. You now see the whole board.'); assert.equal(r1.outAgain, null, 'and only once');
  assert.ok(r1.g1 && r1.e1 === 'ostrich:mLegal', 'an event hint is not held back by the general gap: ' + r1.g1 + ' then ' + r1.e1);

  // ---- 2. the cartoon hint ----
  const r2 = await A.evaluate(() => {
    const out = {}, T = HINTS.TABLE, an = 'ostrich'; const busy0 = CUTAWAYS.busy, flush0 = CUTAWAYS.flushing;
    const clear = () => { for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k); HINTS.hide(); };
    const rest = () => T.filter(r => r.id !== 'sCutaway' && [].concat(r.animal).includes(an)).forEach(r => localStorage.setItem('bo_hint_' + an + '_' + r.id, '1'));
    const chk = over => { HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), over)); return HINTS.current(); };
    const textNow = () => { const e = document.getElementById('playhint'); return e && !e.classList.contains('hidden') ? e.querySelector('.ht').textContent : null; };
    clear(); rest(); out.row = T.find(r => r.id === 'sCutaway').text({});
    // no cartoon: never, turn after turn, own turn or waiting
    out.none = [400, 401, 402, 403].map(n => chk({ myTurn: n % 2 === 0, turn: 'red', round: n }));
    CUTAWAYS.flushing = true; out.catchup = [410, 411].map(n => chk({ myTurn: true, round: n })); CUTAWAYS.flushing = false;       // a state catch-up shows no cartoon
    // a cartoon playing: the hint waits; it ends in the same turn: the hint shows now
    CUTAWAYS.busy = () => true; out.playing = chk({ myTurn: false, turn: 'red', round: 420 });
    CUTAWAYS.busy = busy0; HINTS.check(Object.assign({}, UI._S(), { myTurn: false, turn: 'red', round: 420 })); out.after = HINTS.current(); out.afterText = textNow(); out.seen = localStorage.getItem('bo_hint_ostrich_sCutaway');
    // not again
    CUTAWAYS.busy = () => true; chk({ myTurn: false, turn: 'red', round: 421 }); CUTAWAYS.busy = busy0; out.again = chk({ myTurn: false, turn: 'red', round: 421 });
    // too late: a cartoon ends, but the turn moves on before the hint can show: it never says "just happened"
    clear(); rest(); CUTAWAYS.busy = () => true; HINTS.hide(); HINTS.check(Object.assign({}, UI._S(), { myTurn: false, turn: 'red', round: 430 })); CUTAWAYS.busy = busy0;
    STATUS_QUEUE.add({ text: 'A line that holds the hint back.', hold: 2500, priority: 50 });
    HINTS.check(Object.assign({}, UI._S(), { myTurn: false, turn: 'red', round: 430 })); out.held = HINTS.current();             // ended, but an announcement is up
    out.late = chk({ myTurn: false, turn: 'red', round: 431 });                                                                  // the next turn
    CUTAWAYS.busy = busy0; CUTAWAYS.flushing = flush0;
    return out;
  });
  assert.equal(r2.row, CARTOON, 'the cartoon hint has exactly the approved words');
  assert.deepEqual(r2.none, [null, null, null, null], 'no cartoon, no cartoon hint'); assert.deepEqual(r2.catchup, [null, null], 'a quiet catch-up is not a cartoon');
  assert.equal(r2.playing, null, 'nothing while the cartoon is playing'); assert.equal(r2.after, 'ostrich:sCutaway', 'right after the cartoon: the hint'); assert.equal(r2.afterText, CARTOON); assert.equal(r2.seen, '1');
  assert.equal(r2.again, null, 'the cartoon hint shows once'); assert.equal(r2.held, null); assert.equal(r2.late, null, 'a cartoon from an earlier turn does not get the hint');
  assert.ok(!/ - | -- |→|—|–/.test(CARTOON), 'no dashes or arrows');
  await A.context().close();

  // ---- 3. the hunter hint (5 players, hunter phone only) ----
  const hint5 = (P, over) => P.evaluate(over => {
    const an = HINTS.ctxOf(UI._S()).animal; for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k);
    HINTS.TABLE.filter(r => [].concat(r.animal).includes(an) && !/^need/.test(r.id)).forEach(r => localStorage.setItem('bo_hint_' + an + '_' + r.id, '1'));
    HINTS.hide(); const S0 = UI._S(), h = Object.assign({}, S0.h3, { team: true, n: 5, hkos: over.k, lastCatch: over.c === undefined ? { bird: 'v2', ko: true, seq: 9, round: 7 } : over.c });
    if (over.noteam) { delete h.team; h.n = 3; }
    HINTS.check(Object.assign({}, S0, { h3: h, round: 500 + (over.r || 0), turn: 'hunter' })); const e = document.getElementById('playhint');
    return { cur: HINTS.current(), text: e && !e.classList.contains('hidden') ? e.querySelector('.ht').textContent : null, mode: HINTS.modeOf(Object.assign({}, S0, { h3: h })) };
  }, over);
  const H = await mk(); await start(H, 'hyena', 'hyena');
  let g = await hint5(H, { k: { o: 0, v: 2 } }); assert.equal(g.mode, '5');
  assert.equal(g.text, 'Did you know? Both vultures are out. You still need to knock out an ostrich to win.', 'both vultures out, no ostrich yet'); assert.equal(g.cur, 'hyena:needOstrich');
  g = await hint5(H, { k: { o: 2, v: 0 }, c: { bird: 'o1', ko: true, seq: 10, round: 8 }, r: 1 });
  assert.equal(g.text, 'Did you know? Both ostriches are out. You still need to knock out a vulture to win.', 'the mirror: both ostriches out, no vulture yet'); assert.equal(g.cur, 'hyena:needVulture');
  assert.equal((await hint5(H, { k: { o: 0, v: 1 }, c: { bird: 'v1', ko: true, seq: 11, round: 9 }, r: 2 })).text, null, 'only one vulture out: no hint');
  assert.equal((await hint5(H, { k: { o: 1, v: 2 }, r: 3 })).text, null, 'the hunter already has an ostrich: no hint');
  assert.equal((await hint5(H, { k: { o: 0, v: 2 }, c: { bird: 'v2', ko: false, seq: 12, round: 9 }, r: 4 })).text, null, 'the last catch did not knock a bird out');
  assert.equal((await hint5(H, { k: { o: 0, v: 2 }, c: { bird: 'o1', ko: true, seq: 13, round: 9 }, r: 5 })).text, null, 'the bird just knocked out was not a vulture: no hint');
  assert.equal((await hint5(H, { k: { o: 0, v: 2 }, noteam: true, r: 6 })).text, null, 'not a 5 player game: no hint');
  await H.context().close();
  // The hunter hint goes before the cartoon hint when both are true (the knock-out cartoon has just played on the hunter's phone).
  const HC = await mk(); await start(HC, 'hyena', 'hyena');
  const both = await HC.evaluate(() => { const an = HINTS.ctxOf(UI._S()).animal; for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k);
    HINTS.TABLE.filter(r => [].concat(r.animal).includes(an) && !/^need|^sCutaway$/.test(r.id)).forEach(r => localStorage.setItem('bo_hint_' + an + '_' + r.id, '1')); HINTS.hide();
    const busy0 = CUTAWAYS.busy, S0 = UI._S(), h = Object.assign({}, S0.h3, { team: true, n: 5, hkos: { o: 0, v: 2 }, lastCatch: { bird: 'v2', ko: true, seq: 9, round: 7 } }), S = Object.assign({}, S0, { h3: h, round: 700, turn: 'hunter' });
    CUTAWAYS.busy = () => true; HINTS.check(S); CUTAWAYS.busy = busy0; HINTS.check(S); return HINTS.current(); });
  assert.equal(both, 'hyena:needOstrich', 'the hunter hint comes before the cartoon hint'); await HC.context().close();
  // a bird's phone never gets it, even in the same state
  const V = await mk(); await start(V, 'red');
  const gv = await V.evaluate(() => { const an = HINTS.ctxOf(UI._S()).animal; for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k); HINTS.hide(); const S0 = UI._S(), h = Object.assign({}, S0.h3 || {}, { team: true, n: 5, hkos: { o: 0, v: 2 }, lastCatch: { bird: 'v2', ko: true, seq: 9, round: 7 } });
    const rows = HINTS.TABLE.filter(r => /^need/.test(r.id)).map(r => [].concat(r.animal).join('+'));
    HINTS.check(Object.assign({}, S0, { h3: h, round: 600 })); return { an, cur: HINTS.current(), rows }; });
  assert.ok(!/need/.test(gv.cur || ''), 'a vulture phone does not get the hunter hint'); assert.deepEqual(gv.rows, ['hyena+badger', 'hyena+badger'], 'the hunter hints are for the hunter animals only');
  await V.context().close();

  // ---- 4. rock pile hint (vulture only; classic and team) ----
  const LEAVE = 'Did you know? You have to leave this rock pile and land on one again to pick up a new stone.';
  const NOSTONE = 'Did you know? You are out of stones. Land on a rock pile to pick up another.';
  const pileHint = (P, over) => P.evaluate(over => {
    const S0 = UI._S(), an = HINTS.ctxOf(S0).animal;
    for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k);
    // mark every other vulture hint seen so only leavePile / noStone can show
    HINTS.TABLE.filter(r => [].concat(r.animal).includes('vulture') && r.id !== 'leavePile' && r.id !== 'noStone').forEach(r => localStorage.setItem('bo_hint_vulture_' + r.id, '1'));
    if (over.seenLeave) localStorage.setItem('bo_hint_vulture_leavePile', '1');
    HINTS.hide();
    const rocks = over.rocks || (S0.cfg && S0.cfg.rocks) || [];
    const vulture = over.onPile ? (rocks[0] || [1, 1]) : (over.pos || [0, 0]);
    const cfg = Object.assign({}, S0.cfg, { rocks: rocks.length ? rocks : [[1, 1], [7, 5]] });
    const S = Object.assign({}, S0, { cfg, vulture, stones: over.stones, round: 800 + (over.r || 0), myTurn: over.myTurn !== false, turn: 'red' });
    if (over.h3) S.h3 = Object.assign({}, S0.h3 || {}, over.h3);
    HINTS.check(S);
    const e = document.getElementById('playhint');
    return { an, cur: HINTS.current(), text: e && !e.classList.contains('hidden') ? e.querySelector('.ht').textContent : null, on: HINTS.ctxOf(S).me, stones: S.stones, mode: HINTS.modeOf(S) };
  }, over);

  const R = await mk(); await start(R, 'red');
  let p = await pileHint(R, { stones: 0, onPile: true });
  assert.equal(p.an, 'vulture'); assert.equal(p.text, LEAVE, 'on a pile with no stone: the leave-pile hint'); assert.equal(p.cur, 'vulture:leavePile');
  p = await pileHint(R, { stones: 0, onPile: false, pos: [0, 0], r: 1 });
  assert.equal(p.text, NOSTONE, 'out of stones and not on a pile: the noStone hint'); assert.equal(p.cur, 'vulture:noStone');
  p = await pileHint(R, { stones: 1, onPile: true, r: 2 });
  assert.equal(p.text, null, 'on a pile holding a stone: no leave-pile hint');
  p = await pileHint(R, { stones: 0, onPile: true, seenLeave: true, r: 3 });
  assert.equal(p.text, null, 'already seen leave-pile, still on the pile: noStone does not fire either');
  await R.context().close();

  // team mode (4 players): the same trigger uses this vulture's own square and stone count
  const Tm = await mk();
  await Tm.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 3 })); await Tm.waitForFunction(() => LobbyUI.get() && LobbyUI.get().solo);
  await Tm.evaluate(() => UI.send({ t: 'lobby', a: 'role', role: 'v1', kind: 'vulture' })); await Tm.waitForTimeout(200);
  await Tm.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
  await Tm.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play' && S.myTurn && !UI._locked(); }, null, { timeout: 40000 });
  const roomT = [...server.rooms.values()].filter(r => r.g).pop(); clearTimeout(roomT.aiT);
  await Tm.waitForFunction(() => { const q = STATUS_QUEUE.state(); return !q.active && !q.pending.length; }, null, { timeout: 30000 }); await Tm.waitForTimeout(300);
  p = await pileHint(Tm, { stones: 0, onPile: true, h3: { mySeat: 'v1', team: true, n: 4 } });
  assert.ok(p.mode === '4' || p.mode === '4v' || p.mode === '4h' || /4/.test(String(p.mode)), 'team mode, got ' + p.mode);
  assert.equal(p.an, 'vulture'); assert.equal(p.text, LEAVE, 'team vulture on a pile with no stone: the leave-pile hint'); assert.equal(p.cur, 'vulture:leavePile');
  await Tm.context().close();

  // an ostrich phone never gets it
  const O = await mk(); await start(O, 'blue');
  const ostr = await O.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (/^bo_hint_/.test(k)) localStorage.removeItem(k);
    HINTS.hide(); const S0 = UI._S(), rock = (S0.cfg.rocks || [[1, 1]])[0];
    HINTS.check(Object.assign({}, S0, { cfg: S0.cfg, ostrich: rock, vulture: rock, stones: 0, round: 850, myTurn: true }));
    return { an: HINTS.ctxOf(UI._S()).animal, cur: HINTS.current(), rows: HINTS.TABLE.filter(r => r.id === 'leavePile').map(r => [].concat(r.animal).join('+')) };
  });
  assert.equal(ostr.an, 'ostrich'); assert.ok(!/leavePile/.test(ostr.cur || ''), 'an ostrich phone does not get the rock pile hint'); assert.deepEqual(ostr.rows, ['vulture'], 'leavePile is vulture only');
  await O.context().close();

  console.log('errors', errs); assert.deepEqual(errs, []);
  await b.close(); server.close(); console.log('PASS e2e-hint-pacing'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
