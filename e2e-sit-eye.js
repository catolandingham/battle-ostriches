// A sitting ostrich's square has no eye badge, in every view that can see the sit
// (the ostrich, the vulture, a teammate, a hunter). The Sit button still shows the eye.
// How to play's mini boards also have no sittag. Display only; sittingAt in the views is unchanged.
process.env.PORT = '4148';
process.env.BO_NOSTORE = '1';
process.env.BO_BOTMS = '900000';
process.env.BO_CLOCKMS = '60000';
const A = require('assert'), { webkit } = require('playwright-core');
const S = require('./server'), B = require('./game'), T = require('./three'), TT = require('./team');
const U = 'http://localhost:4148/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await webkit.launch(), errs = [];
  const mk = async (pack) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    await p.addInitScript(({ pack }) => {
      for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_card_off', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off']) localStorage.setItem(k, '1');
      localStorage.setItem('bo_hints', 'off');
      if (pack) {
        localStorage.setItem('bo_me', JSON.stringify(pack));
        localStorage.setItem('bo_seat_' + pack.code, pack.token);
      }
    }, { pack: pack || null });
    p.on('pageerror', e => errs.push(e.message));
    return p;
  };
  // Treat bot seats as vacant humans so a second phone can open that view with the same token.
  const humans = room => {
    for (const s of Object.keys(room.players || {})) {
      if (room.players[s]) room.players[s].bot = false;
    }
    room.bots = [];
    return room;
  };
  const join = async (room, role) => {
    const pack = { code: room.code, token: room.players[role].token, role };
    const p = await mk(pack);
    await p.goto(U + '?room=' + room.code);
    await p.waitForSelector('#board .cell', { timeout: 15000 });
    return p;
  };
  const boardEye = p => p.evaluate(() => ({
    sittag: document.querySelectorAll('#board .sittag, #boardhold .sittag, .mini .sittag').length,
    eyeOnBoard: document.querySelectorAll('#board svg.eye, #boardhold svg.eye').length,
    sat: !!document.querySelector('#board .cell.sat'),
    sittingAt: (UI._S() && UI._S().sittingAt) || [],
    role: UI._S() && UI._S().role
  }));

  // ---- 1. 2-player ostrich: Sit button keeps its eye; after sitting, no badge on the square. How to play minis too.
  {
    const p = await mk();
    await p.goto(U);
    await p.evaluate(() => UI.open({ t: 'create', ai: 'normal', role: 'blue' }));
    await p.waitForSelector('#board .cell', { timeout: 15000 });
    const room = [...S.rooms.values()].filter(r => r.g && !r.three && !r.hunt && !r.team).pop();
    A.ok(room, '2-player room');
    clearTimeout(room.aiT); room.aiT = 1;
    const g = room.g;
    for (const q of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, q);
    B.placeOstrich(g, [2, 1]);
    g.phase = 'play'; g.round = 2; g.turn = 'blue'; g.hungerLeft = 10; g.vulture = [7, 5];
    S.broadcast(room);
    await p.waitForFunction(() => { const s = UI._S(); return s && s.phase === 'play' && s.myTurn && s.can && s.can.sit; }, null, { timeout: 10000 });
    A.ok(await p.locator('#actions button', { hasText: 'Sit' }).locator('svg.eye').count() >= 1, '2p: the Sit button keeps its eye');
    A.ok(B.ostrichSit(g), '2p sit');
    S.broadcast(room);
    await p.waitForFunction(() => { const s = UI._S(); return s && s.sittingAt && s.sittingAt.length; }, null, { timeout: 8000 });
    await sleep(200);
    const ost = await boardEye(p);
    A.ok(ost.sittingAt.length >= 1, '2p ostrich view still knows she is sitting: ' + JSON.stringify(ost));
    A.equal(ost.sittag, 0, '2p ostrich: no sittag on the board or a mini');
    A.equal(ost.eyeOnBoard, 0, '2p ostrich: no eye badge on the square');
    A.ok(ost.sat, '2p ostrich: the sitting square is still marked sat');
    // How to play mini boards (drawn in Classic; Black and white uses photos that already have no eye)
    await p.evaluate(() => { THEME.set('classic'); UI.rules(); });
    await p.waitForSelector('#rules:not(.hidden) .mini', { timeout: 5000 });
    const how = await p.evaluate(() => ({
      minis: document.querySelectorAll('#rules .mini').length,
      sittag: document.querySelectorAll('#rules .sittag, #rules .mini .sittag, #rules svg.eye').length,
      sat: document.querySelectorAll('#rules .mini .cell.sat').length
    }));
    A.ok(how.minis >= 1, 'How to play drew mini boards');
    A.ok(how.sat >= 1, 'How to play still has its sitting-ostrich picture');
    A.equal(how.sittag, 0, 'How to play minis have no eye badge: ' + JSON.stringify(how));
    await p.evaluate(() => UI.closeRules());
    await p.close();
  }

  // ---- 2. 3-player hunter game: ostrich, vulture, and hunter phones.
  {
    const made = S.create3({ role: 'blue', bots: ['red', 'hunter'], kind: 'hyena' }, null), room = made.room;
    const g = room.g = T.newGame3('hyena', undefined, [7, 5]);
    for (const q of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, q);
    T.placeOstrich3(g, [2, 1]);
    g.phase = 'play'; g.round = 2; g.turn = 'blue'; g.three.h = [7, 5]; g.vulture = [8, 0];
    A.ok(T.ostrichAct3(g, 'sit'), '3p sit');
    humans(room);
    const ost = await join(room, 'blue');
    const vul = await join(room, 'red');
    const hun = await join(room, 'hunter');
    await ost.waitForFunction(() => { const s = UI._S(); return s && s.sittingAt && s.sittingAt.length; }, null, { timeout: 8000 });
    await vul.waitForFunction(() => { const s = UI._S(); return s && s.sittingAt && s.sittingAt.length; }, null, { timeout: 8000 });
    await hun.waitForFunction(() => { const s = UI._S(); return s && s.phase === 'play'; }, null, { timeout: 8000 });
    for (const [name, page] of [['ostrich', ost], ['vulture', vul], ['hunter', hun]]) {
      const info = await boardEye(page);
      A.equal(info.sittag, 0, '3p ' + name + ': no sittag: ' + JSON.stringify(info));
      A.equal(info.eyeOnBoard, 0, '3p ' + name + ': no eye badge on the square');
    }
    const ostInfo = await boardEye(ost), vulInfo = await boardEye(vul);
    A.ok(ostInfo.sittingAt.length >= 1 && vulInfo.sittingAt.length >= 1, '3p birds are still told the sit');
    await ost.close(); await vul.close(); await hun.close();
  }

  // ---- 3. 2 vs 2: the sitting ostrich, her teammate, and a vulture.
  {
    const made = S.createT({ team: 4, role: 'o1', bots: ['o2', 'v1', 'v2'] }, null), room = made.room;
    const g = room.g = TT.newTeam(4);
    for (const q of [[2, 1], [2, 3]]) A.ok(TT.place(g, 'o1', q));
    A.ok(TT.place(g, 'o1', [1, 1]));
    for (const q of [[6, 1], [6, 3]]) A.ok(TT.place(g, 'o2', q));
    A.ok(TT.place(g, 'o2', [7, 1]));
    A.equal(g.phase, 'play');
    g.turn = 'o1';
    g.b.o1.pos = [2, 1];
    g.b.v1.pos = [7, 5];
    A.ok(TT.ostrichAct(g, 'o1', 'sit'), '2v2 sit');
    humans(room);
    const o1 = await join(room, 'o1');
    const o2 = await join(room, 'o2');
    const v1 = await join(room, 'v1');
    await o1.waitForFunction(() => { const s = UI._S(); return s && s.sittingAt && s.sittingAt.length; }, null, { timeout: 8000 });
    await o2.waitForFunction(() => { const s = UI._S(); return s && s.sittingAt && s.sittingAt.length; }, null, { timeout: 8000 });
    await v1.waitForFunction(() => { const s = UI._S(); return s && s.sittingAt && s.sittingAt.length; }, null, { timeout: 8000 });
    for (const [name, page] of [['o1', o1], ['teammate o2', o2], ['vulture v1', v1]]) {
      const info = await boardEye(page);
      A.ok(info.sittingAt.length >= 1, '2v2 ' + name + ' is told the sit: ' + JSON.stringify(info));
      A.equal(info.sittag, 0, '2v2 ' + name + ': no sittag');
      A.equal(info.eyeOnBoard, 0, '2v2 ' + name + ': no eye badge on the square');
    }
    await o1.close(); await o2.close(); await v1.close();
  }

  A.equal(errs.length, 0, 'no page errors: ' + errs.join(' | '));
  await browser.close();
  S.close();
  console.log('PASS sit-eye: no square badge, Sit button keeps its eye, all views');
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
