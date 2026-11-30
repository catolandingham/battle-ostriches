// End screen timing (Brian, 2026-11-29): in 5-player games every phone shows the end screen right after the last
// move's cartoon finishes. Before, a game that ended while a cartoon was up waited out the cartoon's reading pause
// and then one more second. WebKit, 390 x 664.
process.env.PORT = '3976'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '60000';
const { webkit } = require('playwright-core');
const assert = require('assert');
const S = require('./server'), TT = require('./team');
const U = 'http://localhost:3976/';

(async () => {
  const browser = await webkit.launch(), errs = [];
  const open = async (code, token) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 664 } });
    await p.addInitScript(pack => {
      for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1');
      localStorage.setItem('bo_me', JSON.stringify({ code: pack.code, token: pack.token, role: '' }));
      localStorage.setItem('bo_seat_' + pack.code, pack.token);
    }, { code, token });
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(U + '?room=' + code);
    await p.waitForSelector('#board .cell', { timeout: 15000 });
    return p;
  };
  const watch = p => p.evaluate(() => {
    window.__t = { t0: performance.now(), busyOff: null, over: null, wasBusy: false, cardOn: null, cardOff: null };
    const vis = () => { const o = document.getElementById('over'); return !!o && !o.classList.contains('hidden') && o.getBoundingClientRect().height > 4; };
    const tick = () => {
      const T = window.__t, now = performance.now() - T.t0, busy = CUTAWAYS.busy();
      if (busy) T.wasBusy = true; else if (T.wasBusy && T.busyOff == null) T.busyOff = now;
      if (T.over == null && vis()) T.over = now;
      const card = !!document.getElementById('cutaway'); if (card && T.cardOn == null) T.cardOn = now; if (!card && T.cardOn != null && T.cardOff == null) T.cardOff = now;
      if (T.over == null) requestAnimationFrame(tick);
    };
    tick();
  });

  // Case 1: the game ends while the catch cartoon is up on the caught bird's phone (that phone also gets a reading pause).
  {
    const made = S.createT({ team: 5, role: 'o1', bots: ['o2', 'v1', 'v2', 'hunter'], kind: 'hyena' }, null);
    const g = made.room.g = TT.newTeam(5, 'hyena');
    g.phase = 'play'; g.round = 20; g.turn = 'hunter';
    g.b.o1.pos = [4, 3]; g.b.o2.pos = [0, 0]; g.b.v1.pos = [8, 6]; g.b.v2.pos = [0, 6];
    g.h.p = [3, 3]; g.h.kind = 'hyena'; g.h.pounce = false;
    g.eggs.push({ id: 0, nest: 0, pos: [2, 1], alive: true, lastWarm: 19 }, { id: 1, nest: 1, pos: [6, 1], alive: true, lastWarm: 19 });
    const p = await open(made.room.code, made.token);
    await p.waitForFunction(() => { const s = UI._S(); return s && s.phase === 'play' && s.h3 && !s.h3.lastCatch; });
    await watch(p);
    assert.ok(TT.hunterMove(g, [4, 3]), 'the hyena catches Ostrich 1');
    assert.equal(g.phase, 'play', 'the game goes on after this catch');
    S.broadcast(made.room);
    await p.waitForFunction(() => CUTAWAYS.busy(), null, { timeout: 5000 });
    const pol = await p.evaluate(() => { const q = CUTAWAYS.policy || {}; return { motionDelay: q.motionDelay, motionMs: q.motionMs || 0, readMs: q.readMs || 0, affected: !!q.affected }; });
    await p.waitForTimeout(300);
    // the game then ends (here set by hand); the end state reaches the phone while the cartoon is still up
    g.phase = 'over'; g.winner = 'blue'; g.winBy = 'survived'; g.endWhy = 'An egg was still alive after round 30, so the ostriches win.';
    S.broadcast(made.room);
    await p.waitForFunction(() => window.__t.over != null, null, { timeout: 15000 });
    const t = await p.evaluate(() => window.__t);
    console.log('case 1', JSON.stringify({ pol, cardOn: Math.round(t.cardOn), cardOff: Math.round(t.cardOff), over: Math.round(t.over) }));
    assert.ok(pol.readMs > 0, 'this phone has a reading pause after the cartoon (the case that used to lag)');
    assert.ok(t.cardOff != null, 'the cartoon played');
    assert.ok(t.over >= t.cardOff - 50, 'the end screen does not cut the cartoon short');
    assert.ok(t.over - t.cardOff <= 400, 'the end screen shows right after the cartoon: ' + Math.round(t.over - t.cardOff) + 'ms later');
    await p.close();
  }

  // Case 2: the winning move itself has the cartoon: the end screen shows when that cartoon ends.
  {
    const made = S.createT({ team: 5, role: 'o2', bots: ['o1', 'v1', 'v2', 'hunter'], kind: 'hyena' }, null);
    const g = made.room.g = TT.newTeam(5, 'hyena');
    g.phase = 'play'; g.round = 20; g.turn = 'hunter';
    g.b.o1.pos = [4, 3]; g.b.o2.pos = [0, 0]; g.b.v1.pos = [8, 6]; g.b.v2.pos = [0, 6];
    g.b.v1.out = true; g.b.v1.why = 'caught'; g.b.v1.catches = 2; g.b.v1.pos = [-99, -99]; g.h.kos.v = 1;
    g.b.o1.catches = 1;
    g.h.p = [3, 3]; g.h.kind = 'hyena'; g.h.pounce = false;
    g.eggs.push({ id: 0, nest: 0, pos: [2, 1], alive: true, lastWarm: 19 }, { id: 1, nest: 1, pos: [6, 1], alive: true, lastWarm: 19 });
    const p = await open(made.room.code, made.token);
    await p.waitForFunction(() => { const s = UI._S(); return s && s.phase === 'play'; });
    await watch(p);
    assert.ok(TT.hunterMove(g, [4, 3]), 'the hyena knocks out Ostrich 1');
    assert.equal(g.phase, 'over', 'an ostrich and a vulture are out: the hunter wins');
    S.broadcast(made.room);
    await p.waitForFunction(() => window.__t.over != null, null, { timeout: 15000 });
    const t = await p.evaluate(() => window.__t);
    console.log('case 2', JSON.stringify({ cardOn: Math.round(t.cardOn), cardOff: Math.round(t.cardOff), over: Math.round(t.over) }));
    assert.ok(t.cardOff != null, 'the winning catch plays its cartoon');
    assert.ok(t.over >= t.cardOff - 50, 'the end screen does not cut the cartoon short: over ' + Math.round(t.over) + 'ms, cartoon ended ' + Math.round(t.cardOff) + 'ms');
    assert.ok(t.over - t.cardOff <= 400, 'the end screen shows right after the winning cartoon: ' + Math.round(t.over - t.cardOff) + 'ms later');
    await p.close();
  }

  assert.deepEqual(errs, [], 'no page errors');
  await browser.close(); S.close && S.close();
  console.log('PASS e2e-end-after-cartoon.js');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
