// The room's start screen always covers the whole visible part of the phone screen, whatever order the phone reports its changes in
// (switching apps and coming back, keyboard opening and closing, browser bars sliding, turning the phone). Three people in a room; the host's phone is checked.
// Headless WebKit has no on-screen keyboard, so visualViewport.offsetTop and .height are stubbed and the phone's own events are fired; "real resize" stubs nothing.
// Every failed check is a row; the run never stops at the first one. Exits 1 when any row is left.  Pictures -> shots/lobby-cover/.
process.env.PORT = 4926; process.env.BO_NOSTORE = '1';
const { webkit, devices } = require('playwright-core'); const fs = require('fs');
const server = require('./server.js'); const OUT = 'shots/lobby-cover/'; fs.mkdirSync(OUT, { recursive: true });
const U = 'http://localhost:4926/', THEMES = ['bw', 'classic', 'comic'], HEIGHTS = [844, 650], UP = 203; // UP: how far the open keyboard pushed the page on the owner's phone
const BW_ONLY = /, only |on return$|turned/;   // the same code whatever the theme; once is enough and keeps the suite short
const SETTLE = 1300, rows = []; let checks = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await webkit.launch(), errs = [];
  const mk = async H => {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: H }, screen: { width: 390, height: H } }), p = await c.newPage();
    await p.addInitScript(() => { for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default']) localStorage.setItem(k, '1'); });
    p.on('pageerror', e => errs.push(e.message)); return p;
  };
  // from here on this phone reports the visible area we give it: go(offsetTop, height, events to fire)
  const stub = p => p.evaluate(() => {
    const v = visualViewport, now = { offsetTop: 0, height: innerHeight };
    for (const k of Object.keys(now)) Object.defineProperty(v, k, { configurable: true, get: () => now[k] });
    window.go = (top, h, evs) => { now.offsetTop = top; now.height = h; for (const e of evs || []) { if (e === 'window') dispatchEvent(new Event('resize')); else v.dispatchEvent(new Event(e)); } };
  });
  // what the player sees: the layer's box against the visible area, who owns five points down the middle, and the first line of the layer
  const look = (p, id, first) => p.evaluate(([id, first]) => {
    const el = document.getElementById(id), r = el.getBoundingClientRect(), v = visualViewport, top = v.offsetTop, h = v.height, bad = [];
    if (Math.abs(r.top - top) > 1) bad.push('starts at ' + Math.round(r.top) + ', visible area starts at ' + top);
    if (Math.abs(r.bottom - (top + h)) > 1) bad.push('ends at ' + Math.round(r.bottom) + ', visible area ends at ' + (top + h));
    for (const f of [0, 0.2, 0.4, 0.6, 0.95]) {
      const y = top + Math.max(4, h * f), e = document.elementFromPoint(innerWidth / 2, y);
      if (!e || !e.closest('#' + id)) bad.push('at ' + Math.round(y) + ' down the screen the player sees ' + (e ? e.id || e.className || e.tagName : 'nothing'));
    }
    const line = document.querySelector(first), l = line.getBoundingClientRect(), hit = document.elementFromPoint(l.left + l.width / 2, l.top + 2);
    if (l.top < top || l.top < r.top || !hit || !line.contains(hit)) bad.push('first line is cut or covered (top ' + Math.round(l.top) + ')');
    return bad;
  }, [id, first]);
  // Second guard: push a layer 200 px down on purpose. Nothing of the game screen may be seen (the strip looks the same as with no game screen at all) or tapped there.
  const pushed = async (p, id) => {
    await p.evaluate(id => document.getElementById(id).style.setProperty('top', '200px', 'important'), id); await wait(100);
    const bad = await p.evaluate(() => { const out = []; for (let y = 4; y < 200; y += 12) for (const x of [30, 195, 340, 365]) { const e = document.elementFromPoint(x, y); if (e && e.id !== 'app' && e.closest('#app')) out.push(e.id || e.className || e.tagName); } return [...new Set(out)].map(n => 'can be tapped: ' + n); });
    const clip = { x: 0, y: 0, width: 390, height: 196 }, seen = await p.screenshot({ clip });
    await p.evaluate(() => document.getElementById('app').style.setProperty('opacity', '0', 'important')); const none = await p.screenshot({ clip });
    await p.evaluate(id => { document.getElementById('app').style.removeProperty('opacity'); document.getElementById(id).style.removeProperty('top'); }, id);
    if (!seen.equals(none)) bad.push('the game screen can be seen');
    return bad;
  };
  for (const H of HEIGHTS) {
    const A = await mk(H); await A.goto(U);
    const row = (theme, step, bad) => { checks++; for (const x of bad) rows.push([H, theme, step, x].join('\t')); };
    const theme = t => A.evaluate(t => { document.documentElement.dataset.theme = t; }, t);
    // the home screen: with the keyboard up the code box must still be in the visible part, and closing it must leave nothing behind
    await wait(400); await stub(A); await A.focus('#codeIn');
    await A.evaluate(([up, h]) => go(up, h, ['resize', 'scroll']), [UP, H - UP]); await wait(SETTLE);
    row('bw', 'keyboard up on the home screen', await look(A, 'lobby', '#homeGear'));
    await A.evaluate(() => document.getElementById('codeIn').scrollIntoView({ block: 'center' }));
    row('bw', 'keyboard up, code box in sight', await A.evaluate(() => { const r = document.getElementById('codeIn').getBoundingClientRect(), v = visualViewport, e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= v.offsetTop && r.bottom <= v.offsetTop + v.height && e && e.id === 'codeIn' ? [] : ['code box at ' + Math.round(r.top) + ' to ' + Math.round(r.bottom)]; }));
    await A.evaluate(h => { go(0, h); document.getElementById('codeIn').blur(); document.getElementById('lobby').scrollTop = 0; }, H); await wait(SETTLE);   // closes with no event but the box losing focus
    row('bw', 'home screen, code box loses focus', await look(A, 'lobby', '#homeGear'));
    row('bw', 'guard, home screen', await pushed(A, 'lobby'));
    // a host and two friends, everyone with an animal
    await A.reload(); await A.click('#playFriend'); await A.waitForSelector('#lobbyCode:not(:empty)');
    const code = (await A.innerText('#lobbyCode')).trim(), friends = [];
    for (const r of ['blue', 'red']) { const p = await mk(H); await p.goto(U + '?room=' + code); await p.waitForSelector('#roomLobby [data-role="' + r + '"]'); friends.push([p, r]); }
    await A.waitForFunction(() => LobbyUI.get().humans.length === 3);
    for (const [p, r] of [...friends, [A, 'badger']]) { await p.evaluate(r => UI.send({ t: 'lobby', a: 'role', role: r, kind: r === 'badger' ? r : undefined }), r); await p.waitForSelector('#roomLobby [data-role="' + r + '"][aria-pressed="true"]'); }
    await A.evaluate(() => { document.getElementById('lobby').scrollTop = 0; });
    // nothing stubbed: the browser window itself gets short and tall again quickly
    await wait(400); await A.setViewportSize({ width: 390, height: H - 250 }); await A.setViewportSize({ width: 390, height: H }); await wait(SETTLE);
    await theme('bw'); row('bw', 'real resize', await look(A, 'lobby', '#roomLobby .toolbar'));
    await A.setViewportSize({ width: 390, height: H - 1 }); await wait(400); await A.setViewportSize({ width: 390, height: H }); await wait(400);
    await stub(A);
    await A.evaluate(() => { window.hide = on => { for (const [k, x] of [['hidden', on], ['visibilityState', on ? 'hidden' : 'visible']]) Object.defineProperty(document, k, { configurable: true, get: () => x }); }; });
    const away = async () => { await A.evaluate(([up, h]) => { go(up, h, ['resize', 'scroll']); hide(true); document.dispatchEvent(new Event('visibilitychange')); }, open); await wait(1200); };
    const back = (evs, late) => A.evaluate(([evs, late, H]) => { hide(false); if (!late) go(0, H); else setTimeout(() => go(0, H), late); for (const e of evs) (e === 'visibilitychange' ? document : window).dispatchEvent(new Event(e)); }, [evs, late, H]);
    const open = [UP, H - UP], steps = {
      'opens and closes in one burst': async () => { await A.evaluate(async ([up, h, H]) => { const w = ms => new Promise(r => setTimeout(r, ms)); go(up, h, ['resize', 'scroll']); await w(100); go(60, H - 60, ['resize', 'scroll']); await w(60); go(0, H, ['resize', 'scroll', 'window']); }, [...open, H]); },
      'last change comes only as a scroll': async () => { await A.evaluate(([up, h]) => go(up, h, ['resize']), open); await wait(500); await A.evaluate(([up, H]) => go(up, H, ['resize']), [UP, H]); await wait(500); await A.evaluate(H => go(0, H, ['scroll']), H); },
      'numbers settle just after the last event': async () => { await A.evaluate(([up, h]) => go(up, h, ['resize', 'scroll']), open); await wait(500); await A.evaluate(([up, h, H]) => { go(up, h, ['resize']); setTimeout(() => go(0, H), 150); }, [...open, H]); },
      'phone turned': async () => { await A.evaluate(([up, h]) => go(up, h, ['resize', 'scroll']), open); await wait(500); await A.evaluate(H => { go(0, H); dispatchEvent(new Event('orientationchange')); }, H); },
      // the owner's case (2026-12-23): he had just switched apps. The area shifts as the page leaves, and the settled numbers come back with no resize at all.
      'apps switched, numbers right on return': async () => { await away(); await back(['visibilitychange', 'pageshow', 'focus'], 0); },
      'apps switched, numbers right 200 ms after return': async () => { await away(); await back(['visibilitychange', 'pageshow', 'focus'], 200); },
      'apps switched, numbers right 700 ms after return': async () => { await away(); await back(['visibilitychange', 'pageshow', 'focus'], 700); },
      'apps switched, only visibilitychange': async () => { await away(); await back(['visibilitychange'], 0); },
      'apps switched, only pageshow': async () => { await away(); await back(['pageshow'], 0); },
      'apps switched, only window focus': async () => { await away(); await back(['focus'], 0); },
      'apps switched, burst of resizes on return': async () => { await away(); await A.evaluate(async H => { const w = ms => new Promise(r => setTimeout(r, ms)); hide(false); go(203, H - 203, ['resize']); await w(80); go(90, H - 90, ['resize']); await w(80); go(0, H, ['resize']); }, H); },
      'lobby first drawn while the page is away': async () => { await away(); await A.evaluate(() => { const s = LobbyUI.get(); LobbyUI.hide(); document.getElementById('roomLobby').innerHTML = ''; LobbyUI.show(s); }); await back(['visibilitychange', 'pageshow', 'focus'], 200); },
      'keyboard still up': async () => { await A.evaluate(([up, h]) => go(up, h, ['resize', 'scroll']), open); }
    };
    for (const t of THEMES) {
      await theme(t);
      for (const [name, run] of Object.entries(steps)) {
        if (t !== 'bw' && BW_ONLY.test(name)) continue;
        await A.evaluate(H => go(0, H, ['resize']), H); await wait(500);
        await run(); await wait(SETTLE);
        row(t, name, await look(A, 'lobby', '#roomLobby .toolbar'));
        if (t === 'bw') await A.screenshot({ path: OUT + H + '-' + name.replace(/[ ,]+/g, '-') + '.png' });
      }
      await A.evaluate(H => go(0, H, ['resize']), H); await wait(500);
      row(t, 'guard, room lobby', await pushed(A, 'lobby'));
      await A.evaluate(() => { document.getElementById('lobby').classList.add('hidden'); document.getElementById('over').classList.remove('hidden'); });
      row(t, 'guard, end screen', await pushed(A, 'over'));
      await A.evaluate(() => { document.getElementById('over').classList.add('hidden'); document.getElementById('lobby').classList.remove('hidden'); });
    }
    // and once the game starts, the game screen is back
    await A.click('#startGame'); await A.waitForFunction(() => document.getElementById('lobby').classList.contains('hidden')); await wait(300);
    row('comic', 'game screen shows in a game', await A.evaluate(() => { const r = document.querySelector('#hud .ctr').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.closest('#hud') ? [] : ['top bar is covered by ' + (e && (e.id || e.className))]; }));
    await A.context().close(); for (const [p] of friends) await p.context().close();
  }
  for (const e of errs) rows.push('page error\t' + e);
  if (rows.length) console.log('height\ttheme\tstep\twhat is wrong\n' + rows.join('\n'));
  console.log(rows.length ? 'FAIL e2e-lobby-cover: ' + rows.length + ' wrong in ' + checks + ' checks' : 'e2e-lobby-cover: all ' + checks + ' checks passed');
  await b.close(); server.close(); process.exit(rows.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
