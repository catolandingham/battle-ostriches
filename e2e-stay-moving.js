// A vulture that comes to be on an egg stays on moving. Throw starts only when the player taps Throw (Brian, 2026-12-23: "It should stay on walk, and it only moves to
// throw if you select it."). Every game kind with a vulture; the vulture arrives by its own flight, by an ostrich's kick, and by a stone kicked back at it.
// The vulture's taps are real. The other seats' turns are played on the server. Pictures -> shots/stay-moving/ (or SHOTS=folder).
process.env.PORT = 4928; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const { webkit, devices } = require('playwright-core'); const assert = require('assert'), fs = require('fs');
const S = require('./server.js'), B = require('./game.js'), T = require('./three.js'), TT = require('./team.js'), HU = require('./hunt.js');
const U = 'http://localhost:4928/', OUT = (process.env.SHOTS || 'shots/stay-moving') + '/', TAG = process.env.TAG || ''; fs.mkdirSync(OUT, { recursive: true });
const EGG = [2, 5], FROM = [2, 3], FAR = [7, 3];
const THEMES = ['bw', 'classic', 'nature', 'neon', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh'];
const KINDS = [
  { name: '2 players', seat: 'red', solo: '' }, { name: '2 players, simple rules', seat: 'red', solo: '?simple=1' },
  { name: '3 players', seat: 'red', make: () => S.create3({ three: 1, role: 'red', bots: ['blue', 'hunter'], kind: 'hyena' }, null), game: () => T.newGame3('hyena') },
  { name: 'Hunters', seat: 'red', make: () => S.createH({ hunt: 1, role: 'red', bots: ['blue', 'hyena', 'badger'] }, null), game: () => HU.newHunt() },
  { name: '2 vs 2, Vulture 1', seat: 'v1', team: 4 }, { name: '2 vs 2, Vulture 2', seat: 'v2', team: 4 }, { name: '5 players, Vulture 1', seat: 'v1', team: 5 }, { name: '5 players, Vulture 2', seat: 'v2', team: 5 }
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await webkit.launch(), errs = []; let n = 0;
  const page = async () => {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } }), p = await c.newPage();
    await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); });
    p.on('pageerror', e => errs.push(e.message)); return p;
  };
  for (const k of KINDS) {
    const P = await page(); let room;
    if (k.solo !== undefined) {
      await P.goto(U + k.solo); await P.evaluate(() => UI.open({ t: 'create', solo: 1, bots: 1 })); await P.waitForFunction(() => window.LobbyUI && LobbyUI.get());
      await P.evaluate(() => UI.send({ t: 'lobby', a: 'role', role: 'red' })); await sleep(300); const had = new Set([...S.rooms.values()].filter(r => r.g));
      await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' })); for (let i = 0; i < 100 && !room; i++) { await sleep(50); room = [...S.rooms.values()].find(r => r.g && !had.has(r)); }
    } else {
      const made = k.team ? S.createT({ team: k.team, role: k.seat, bots: ['o1', 'o2', k.seat === 'v1' ? 'v2' : 'v1', ...(k.team === 5 ? ['hunter'] : [])], kind: 'hyena' }, null) : k.make();
      room = made.room; room.g = k.team ? TT.newTeam(k.team, k.team === 5 ? 'hyena' : null) : k.game();
      await P.addInitScript(x => { localStorage.setItem('bo_me', JSON.stringify({ code: x.code, token: x.token, role: '' })); localStorage.setItem('bo_seat_' + x.code, x.token); }, { code: room.code, token: made.token });
    }
    clearTimeout(room.aiT); room.aiT = 1;   // the other seats never move on their own
    const g = room.g, team = !!k.team, ost = team ? 'o1' : 'blue';
    const me = () => team ? g.b[k.seat].pos : g.vulture, stones = () => team ? g.b[k.seat].stones : g.stones;
    const put = (v, o, stone, turn) => {
      g.phase = 'play'; g.marks = {}; g.lastAction = null; g.turn = turn; g.round++;
      if (team) { g.b[k.seat].pos = v.slice(); g.b[k.seat].stones = stone; g.b.o1.pos = o.slice(); g.b.o2.pos = [8, 5]; g.b[k.seat === 'v1' ? 'v2' : 'v1'].pos = [8, 1]; if (g.h) g.h.p = [0, 0]; }
      else { g.vulture = v.slice(); g.ostrich = o.slice(); g.stones = stone; if (g.three) { const t = g.three; if (t.h && Array.isArray(t.h.p)) t.h.p = [0, 0]; else if (Array.isArray(t.h)) t.h = [0, 0]; } }
      g.eggs = [EGG, [6, 1]].map((pos, id) => ({ id, nest: id, pos: pos.slice(), alive: true, lastWarm: g.round }));
      g.hungerLeft = 15;
    };
    const shot = name => k.name === '2 players' ? P.screenshot({ path: OUT + TAG + name + '.png' }) : null;
    const settled = turn => P.waitForFunction(([mine, r]) => { const s = UI._S(); return s && s.phase === 'play' && !!s.myTurn === mine && s.round === r && !UI._locked() && !(window.CUTAWAYS && CUTAWAYS.busy()) && !document.querySelector('.push-motion'); }, [turn, g.round], { timeout: 30000 });
    const send = async mine => { S.broadcast(room); await settled(mine); await sleep(350); };
    const roundAgain = async () => { g.turn = ost; await send(false); g.turn = k.seat; g.round++; await send(true); };   // everyone else plays, then it is this vulture's turn
    const see = () => P.evaluate(() => { const c = [...document.querySelectorAll('#board .cell')], w = UI._S().cfg.cols, at = q => c.map((e, i) => e.classList.contains(q) ? (i % w) + ',' + Math.floor(i / w) : 0).filter(Boolean).sort(), t = [...document.querySelectorAll('#actions button')].find(x => /Throw/.test(x.textContent)), s = UI._S();
      return { mode: UI._mode(), lit: at('legal'), aimed: at('target'), fly: s.fly.map(String).sort(), thr: s.throw.map(String).sort(), spotted: at('spotted'), off: !t || t.disabled, on: !!t && t.classList.contains('on'), cue: !!t && t.classList.contains('cuebtn'), pulse: t ? getComputedStyle(t).animationName : '' }; });
    const cell = p => P.locator('#board .cell').nth(p[1] * g.cfg.cols + p[0]);
    const throwBtn = () => P.locator('#actions button', { hasText: 'Throw' }).tap();
    const moving = async (why, stone = true) => { const v = await see(), l = k.name + ', ' + why + ': ';
      assert.equal(v.mode, 'fly', l + 'the phone is on moving'); assert.deepEqual(v.aimed, [], l + 'no throw targets'); assert.deepEqual(v.lit, v.fly, l + 'the squares it can reach are the lit ones'); assert.ok(v.lit.length, l + 'there are squares to move to');
      assert.equal(v.on, false, l + 'Throw is not chosen'); assert.equal(v.off, !stone, l + 'Throw is ' + (stone ? 'ready' : 'off, no stone')); return v; };
    const onEgg = async (why, found = true) => { const v = await moving(why), l = k.name + ', ' + why + ': '; assert.equal(String(me()), String(EGG), l + 'on the egg'); if (!found) return; assert.ok(v.spotted.includes(String(EGG)), l + 'the found egg is marked'); assert.ok(v.cue, l + 'Throw carries its cue'); assert.equal(v.pulse, 'btnpulse', l + 'Throw pulses'); };
    const aiming = async why => { const v = await see(), l = k.name + ', ' + why + ': '; assert.equal(v.mode, 'throw', l + 'Throw is on after the tap'); assert.deepEqual(v.aimed, v.thr, l + 'throw targets are lit'); assert.ok(v.aimed.includes(String(EGG)), l + 'its own square can be thrown at'); };

    // 1. it flies onto the egg with a tap; on its next turn it is still on moving, and a tap on a lit square moves it
    put(FROM, FAR, 1, k.seat); if (!k.solo && k.solo !== '') await P.goto(U + '?room=' + room.code); else S.broadcast(room);
    await P.waitForSelector('#board .cell'); await send(true);
    await cell(EGG).tap(); await P.waitForFunction(() => !UI._S().myTurn, null, { timeout: 8000 }); assert.equal(String(me()), String(EGG), k.name + ': flew onto the egg');
    await roundAgain(); await shot('1-landed-on-an-egg'); await onEgg('after flying there');
    if (k.name === '2 players') for (const t of THEMES) { await P.evaluate(t => { document.documentElement.dataset.theme = t; UI._rr(); }, t); await sleep(120); await onEgg('after flying there, ' + t); if (t === 'pharaoh') await P.evaluate(() => { document.documentElement.dataset.theme = 'bw'; UI._rr(); }); }
    const to = (await see()).fly.map(q => q.split(',').map(Number)).find(q => q[1] === 4); await cell(to).tap(); await P.waitForFunction(() => !UI._S().myTurn, null, { timeout: 8000 });
    assert.equal(String(me()), String(to), k.name + ': the tap moved it'); assert.equal(stones(), 1, k.name + ': no stone was thrown');
    // 2. Throw starts with a tap on Throw, Fly takes it back, and one tap throws; then it is on moving again
    put(FROM, FAR, 1, k.seat); await send(true); await cell(EGG).tap(); await P.waitForFunction(() => !UI._S().myTurn, null, { timeout: 8000 }); await roundAgain();
    await throwBtn(); await sleep(150); await aiming('Throw tapped'); await shot('2-throw-tapped');
    await P.locator('#actions button', { hasText: 'Fly' }).tap(); await sleep(150); await onEgg('Fly tapped'); await throwBtn(); await sleep(150); await aiming('Throw tapped again');
    await cell(EGG).tap(); await P.waitForFunction(() => !UI._S().myTurn, null, { timeout: 8000 }); assert.equal(stones(), 0, k.name + ': the stone was thrown'); assert.equal(g.eggs[0].alive, false, k.name + ': the egg broke');
    await sleep(600); await settled(false); await roundAgain(); await shot('3-after-the-throw'); await moving('after a throw', false);
    // 3. Throw chosen, then the phone misses everything until its next turn: it comes back on moving
    put(FROM, FAR, 1, k.seat); await send(true); await throwBtn(); await sleep(150); assert.equal((await see()).mode, 'throw'); g.round++; await send(true); await moving('its next turn, with the turns between missed');
    // 4. an ostrich next to it kicks it onto the egg: from (2,2), kicked down 3
    put([2, 2], [2, 1], 1, ost); await send(false);
    const kicked = team ? TT.ostrichKick(g, 'o1', [2, 2]) : g.hunt ? HU.ostrichKickH(g, [2, 2]) : g.three ? T.ostrichKick3(g, [2, 2]) : B.ostrichKick(g, [2, 2]);
    assert.ok(kicked, k.name + ': kicked'); assert.equal(String(me()), String(EGG), k.name + ': the kick put it on the egg'); g.turn = ost; S.broadcast(room); await sleep(400); g.turn = k.seat; await send(true); await onEgg('after a kick', !g.simple);   // simple rules: a kick does not find the egg, so there is nothing to mark
    // 5. its stone is kicked back and it is set down on an egg next door. That used up the stone, so Throw is off; with a stone again it is ready, and still on moving
    put(FROM, [2, 2], 1, k.seat); g.eggs = []; for (let x = 1; x <= 3; x++) for (let y = 2; y <= 4; y++) if (!(x === 2 && y < 4)) g.eggs.push({ id: g.eggs.length, nest: 0, pos: [x, y], alive: true, lastWarm: g.round });
    await send(true); await throwBtn(); await sleep(150); await cell([2, 2]).tap(); await sleep(900); assert.notEqual(String(me()), String(FROM), k.name + ': set down next door'); assert.ok(g.eggs.some(e => e.alive && String(e.pos) === String(me())), k.name + ': on an egg');
    await roundAgain(); await moving('set down after its stone', false); if (team) g.b[k.seat].stones = 1; else g.stones = 1; await send(true); await moving('set down after its stone, with a new stone');
    n++; console.log('ok', k.name); await P.context().close();
  }
  assert.deepEqual(errs, []); console.log('PASS e2e-stay-moving: ' + n + ' game kinds'); await b.close(); S.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
