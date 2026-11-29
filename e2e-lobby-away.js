// 2026-11-28 lobby and rejoin decisions (Brian), on real phones: Home keeps your place ("Back to game CODE"),
// "Back again?" for a phone with no saved place, "Player 2 is away." under Start, the boxed host note,
// the Reconnecting bar after a silent wake, the in-game "The ostrich is away." line, the Rejoin button
// right away, and status words that are dark on the light title screen.
process.env.PORT = 4061; process.env.BO_NOSTORE = '1'; process.env.BO_CLOCKMS = '600000';
process.env.BO_HOST_GRACE_MS = '1200'; process.env.BO_LOBBY_DROP_MS = '60000';
delete process.env.BO_REJOIN_GRACE_MS;
const { webkit, devices } = require('playwright-core');
const assert = require('assert'), fs = require('fs'), path = require('path');
const server = require('./server.js');
const U = 'http://localhost:4061/';
const OUT = 'shots/lobby-away/';
fs.mkdirSync(OUT, { recursive: true });
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const init = () => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); ['blue', 'red'].forEach(r => localStorage.setItem('bo_cs_' + r, '9')); window.AudioContext = undefined; window.webkitAudioContext = undefined; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0; const ok = s => { passed++; console.log('ok ' + s); };
const txt = (p, sel) => p.locator(sel).first().innerText();

(async () => {
  const b = await webkit.launch();
  const mk = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage(); await p.addInitScript(init); return { p, c }; };
  try {
    // status words on the title screen are dark, not white
    const s0 = await mk();
    await s0.p.goto(U);
    await s0.p.fill('#codeIn', 'ZZZZ'); await s0.p.click('#joinBtn');
    await s0.p.waitForFunction(() => /No game with that code/.test(document.getElementById('lobbyErr').textContent));
    const col = await s0.p.evaluate(() => { const e = document.getElementById('lobbyErr'); return { c: getComputedStyle(e).color, inline: e.style.color, err: e.classList.contains('err') }; });
    assert.equal(col.inline, '', 'no inline color');
    assert.ok(col.err);
    assert.notEqual(col.c, 'rgb(255, 255, 255)');
    const lum = col.c.match(/\d+/g).slice(0, 3).map(Number).reduce((a, x) => a + x, 0) / 3;
    assert.ok(lum < 150, 'dark status text, got ' + col.c);
    ok('status words on the title screen are dark (' + col.c + ')');
    await s0.c.close();

    // lobby with two phones
    const H = await mk(), G = await mk();
    await H.p.goto(U); await H.p.click('#playFriend');
    await H.p.waitForSelector('#lobbyCode');
    const code = (await txt(H.p, '#lobbyCode')).trim();
    await G.p.goto(U + '?room=' + code);
    await G.p.waitForSelector('[data-role]');
    await H.p.waitForSelector('[data-role]');
    await H.p.click('[data-role="blue"]');
    await G.p.click('[data-role="red"]');
    await H.p.waitForFunction(() => { const s = document.getElementById('startGame'); return s && !s.disabled; });
    // Home keeps the place
    await G.p.click('#lobbyHome');
    await G.p.waitForSelector('#resumeBtn');
    assert.equal((await txt(G.p, '#resumeBtn')).trim(), 'Back to game ' + code);
    const order = await G.p.evaluate(() => document.getElementById('resumeBtn').nextElementSibling.id);
    assert.equal(order, 'playSolo', 'the Back button leads the home screen');
    ok('Home keeps the place: "Back to game ' + code + '" on top');
    await H.p.waitForSelector('#awayUnder');
    assert.equal((await txt(H.p, '#awayUnder')).trim(), 'Player 2 is away.');
    const under = await H.p.evaluate(() => { const a = document.getElementById('awayUnder'), s = document.getElementById('startGame'); return a.previousElementSibling === s && !s.disabled && a.getBoundingClientRect().top >= s.getBoundingClientRect().bottom; });
    assert.ok(under, 'directly under an enabled Start');
    const fs1 = await H.p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('awayUnder')).fontSize));
    assert.ok(fs1 >= 20, 'large line');
    const marks = await H.p.evaluate(() => document.querySelectorAll('#roomLobby .who li').length && /away/i.test(document.querySelector('#roomLobby .who').innerText));
    assert.equal(marks, false, 'no other away marks');
    await shot(H.p, 'host-away-under-start');
    ok('host reads "Player 2 is away." right under Start, Start still works');
    await G.p.click('#resumeBtn');
    await G.p.waitForFunction(() => /YOU ARE VULTURE/i.test((document.querySelector('#roomLobby .youare') || {}).textContent || ''));
    await H.p.waitForFunction(() => !document.getElementById('awayUnder'));
    ok('"Back to game" puts Player 2 back as the vulture; the away line goes');

    // "Back again?" for a phone with no saved place
    await G.p.click('#lobbyHome');
    await H.p.waitForSelector('#awayUnder');
    const F = await mk();
    await F.p.goto(U + '?room=' + code);
    await F.p.waitForFunction(() => /Back again\?/.test(document.body.innerText));
    const claimTxt = await F.p.locator('#roomLobby').innerText();
    for (const w of ['Back again?', 'Tap your name to take your place.', 'Player 2 · Vulture', 'Not one of these?', "I'm new here"]) assert.ok(claimTxt.includes(w), 'claim screen says ' + w);
    assert.equal(await F.p.locator('[data-take]').count(), 1, 'only the away player is offered');
    await shot(F.p, 'claim-screen');
    ok('no saved place: "Back again?" with one button, Player 2 · Vulture');
    await F.p.click('[data-take]');
    await F.p.waitForFunction(() => /YOU ARE VULTURE/i.test((document.querySelector('#roomLobby .youare') || {}).textContent || ''));
    await H.p.waitForFunction(() => !document.getElementById('awayUnder'));
    ok('tapping the name takes the place back');

    // host leaves: 10 s (1.2 s here) later Player 2 is host and sees the boxed line
    await H.p.goto('about:blank');
    await sleep(500);
    assert.equal(await F.p.locator('.handoffcard').count(), 0, 'not yet');
    await F.p.waitForSelector('.handoffcard', { timeout: 5000 });
    assert.equal((await txt(F.p, '.handoffcard')).trim(), "You're the host now.");
    assert.equal(await F.p.evaluate(() => getComputedStyle(document.querySelector('.handoffcard')).borderTopLeftRadius), '0px', 'square corners');
    assert.ok(await F.p.locator('#startGame').count(), 'new host has Start');
    await shot(F.p, 'new-host-note');
    ok('after the wait the new host reads "You\'re the host now." in a square box');
    await H.p.goto(U);
    await H.p.click('#resumeBtn');
    await H.p.waitForSelector('.handoffcard');
    assert.equal((await txt(H.p, '.handoffcard')).trim(), 'Player 2 is the host now.');
    ok('the old host comes back to "Player 2 is the host now."');

    // a silent socket after a wake: Reconnecting bar, then back
    // Watch the bar in the page. A 10 ms poll can miss it when the new socket
    // comes back in under a tick on localhost. MutationObserver runs as a
    // microtask after the bar is shown, before the new socket's first message hides it.
    // (wake() calls the local connBar(), not UI._connBar, so wrapping the export misses it.)
    await F.p.evaluate(() => { window.__bar = 0; window.__room = 0; const note = () => { const b = document.getElementById('connBar'); if (b && !b.classList.contains('hidden')) { window.__bar++; if (document.documentElement.classList.contains('connbar')) window.__room++; } }; new MutationObserver(note).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); });
    const room = server.rooms.get(code);
    const p2 = room.humans.find(h => h.name === 'Player 2');
    p2.ws._socket.pause();
    const t0 = Date.now();
    await F.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await F.p.waitForFunction(() => window.__bar > 0, null, { timeout: 5000 });
    const waited = Date.now() - t0;
    assert.ok(waited >= 1500 && waited < 4500, 'about 2 s before giving up on the old socket, got ' + waited);
    await F.p.waitForFunction(() => { const b = document.getElementById('connBar'); return b && b.classList.contains('hidden'); }, null, { timeout: 8000 });
    await F.p.waitForFunction(() => /YOU ARE VULTURE/i.test((document.querySelector('#roomLobby .youare') || {}).textContent || ''));
    assert.ok(await F.p.evaluate(() => window.__room > 0 && !document.documentElement.classList.contains('connbar')), 'the page makes room for the bar while it shows, and gives it back after');
    ok('no answer within 2 s of coming back: "Reconnecting…" bar, then back in the lobby (' + waited + ' ms)');

    // start a game; the ostrich leaves; the vulture reads the bottom line; a stranger gets Rejoin right away
    await F.p.waitForFunction(() => { const s = document.getElementById('startGame'); return s && !s.disabled; });
    await F.p.click('#startGame');
    await H.p.waitForFunction(() => window.UI && UI._S() && UI._S().phase);
    await F.p.waitForFunction(() => window.UI && UI._S() && UI._S().phase);
    await H.p.goto('about:blank');
    await F.p.waitForFunction(() => { const l = document.getElementById('log'); return l && l.classList.contains('awaylog') && l.textContent === 'The ostrich is away.'; }, null, { timeout: 5000 });
    const fs2 = await F.p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('log')).fontSize));
    assert.ok(fs2 >= 15);
    await shot(F.p, 'game-away-line');
    ok('in game the vulture reads "The ostrich is away." at the bottom');
    const L = await mk();
    await L.p.goto(U + '?room=' + code);
    await L.p.waitForSelector('[data-claim]', { timeout: 5000 });
    assert.equal((await txt(L.p, '[data-claim]')).trim(), 'Rejoin as the ostrich');
    assert.ok((await L.p.locator('#roomLobby').innerText()).includes('This game already started. Tap your animal to come back.'));
    await shot(L.p, 'bench-rejoin');
    ok('a phone with no saved place gets "Rejoin as the ostrich" right away');
    await H.p.goto(U);
    await H.p.click('#resumeBtn');
    await F.p.waitForFunction(() => { const l = document.getElementById('log'); return l && !l.classList.contains('awaylog') && !/away/.test(l.textContent); }, null, { timeout: 5000 });
    ok('the ostrich comes back with "Back to game": the away line goes');
    console.log(passed + ' lobby away phone checks passed');
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
