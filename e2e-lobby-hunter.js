// Lobby Hunter card (Brian, 2026-11-29, V4): Hyena and Badger share one card labeled Hunter.
// When one hunter seat is filled, exactly one "Taken by" line shows, and the other face is faded and cannot be tapped.
process.env.PORT = '4187';
process.env.BO_NOSTORE = '1';
const assert = require('assert');
const { webkit, devices } = require('playwright-core');
const server = require('./server.js');
const U = 'http://127.0.0.1:4187/';

async function mk(browser, theme) {
  const c = await browser.newContext({
    ...devices['iPhone 13'],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2
  });
  const p = await c.newPage();
  await p.addInitScript(([t]) => {
    for (const k of ['bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_card_off', 'bo_bw_default', 'bo_hs_off', 'bo_tips_off', 'bo_muted']) localStorage.setItem(k, '1');
    if (t) localStorage.setItem('bo_theme', t);
    window.AudioContext = undefined;
    window.webkitAudioContext = undefined;
  }, [theme || 'classic']);
  await p.goto(U, { waitUntil: 'domcontentloaded' });
  return p;
}

async function setTheme(p, theme) {
  await p.evaluate(t => {
    if (window.THEME && THEME.set) THEME.set(t);
    else document.documentElement.setAttribute('data-theme', t);
  }, theme);
}

async function hunterInfo(p) {
  return p.evaluate(() => {
    const seat = document.querySelector('#roomLobby .hunterseat');
    const hy = document.querySelector('[data-role="hyena"]');
    const ba = document.querySelector('[data-role="badger"]');
    const taken = [...document.querySelectorAll('#roomLobby .hunterseat small')].map(n => n.textContent.trim()).filter(Boolean);
    const op = el => el ? Number(getComputedStyle(el).opacity) : null;
    return {
      hasSeat: !!seat,
      label: seat && (seat.querySelector('.hunterlabel') || {}).textContent || '',
      seatText: seat ? seat.innerText.replace(/\s+/g, ' ').trim() : '',
      taken,
      hyena: hy && {
        text: hy.innerText.replace(/\s+/g, ' ').trim(),
        takenBy: (hy.querySelector('small') || {}).textContent || '',
        disabled: !!hy.disabled,
        faded: hy.classList.contains('faded'),
        mine: hy.classList.contains('mine'),
        opacity: op(hy)
      },
      badger: ba && {
        text: ba.innerText.replace(/\s+/g, ' ').trim(),
        takenBy: (ba.querySelector('small') || {}).textContent || '',
        disabled: !!ba.disabled,
        faded: ba.classList.contains('faded'),
        mine: ba.classList.contains('mine'),
        opacity: op(ba)
      }
    };
  });
}

(async () => {
  const browser = await webkit.launch();
  const host = await mk(browser, 'classic');
  await host.click('#playFriend');
  await host.waitForSelector('#lobbyCode:not(:empty)');
  const link = (await host.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, 'http://127.0.0.1:4187');
  const p2 = await mk(browser, 'classic');
  await p2.goto(link);
  await p2.waitForSelector('#roomLobby');
  const p3 = await mk(browser, 'classic');
  await p3.goto(link);
  await p3.waitForSelector('#roomLobby');
  await p2.waitForFunction(() => {
    const s = window.LobbyUI && LobbyUI.get();
    return s && s.humanCount === 3 && s.roles && s.roles.some(r => r.id === 'hyena') && s.roles.some(r => r.id === 'badger');
  }, null, { timeout: 20000 });

  let before = await hunterInfo(p2);
  assert.ok(before.hasSeat, 'the two hunters share a Hunter card before a pick');
  assert.equal(before.label, 'Hunter');
  assert.equal(before.taken.filter(t => /^Taken by /.test(t)).length, 0, 'no Taken by line before a pick');
  assert.equal(before.hyena.disabled, false);
  assert.equal(before.badger.disabled, false);
  assert.ok(/Pounce/.test(before.hyena.takenBy), 'hyena keeps its subtitle before a pick: ' + before.hyena.takenBy);
  assert.ok(/Burrow/.test(before.badger.takenBy), 'badger keeps its subtitle before a pick');
  assert.ok(before.hyena.opacity >= 0.99, 'hyena is full strength before a pick');
  assert.ok(before.badger.opacity >= 0.99, 'badger is full strength before a pick');

  await host.click('[data-role="hyena"]');
  await p2.waitForFunction(() => {
    const s = window.LobbyUI && LobbyUI.get();
    return s && s.roles && s.roles.some(r => r.id === 'hyena' && r.takenBy === 'Taken by Player 1');
  }, null, { timeout: 20000 });

  const after = await hunterInfo(p2);
  assert.ok(after.hasSeat, 'the Hunter card stays after a pick');
  assert.equal(after.label, 'Hunter');
  const takenLines = after.taken.filter(t => /^Taken by /.test(t));
  assert.equal(takenLines.length, 1, 'exactly one Taken by line, got ' + JSON.stringify(after.taken));
  assert.equal(takenLines[0], 'Taken by Player 1');
  assert.equal(after.hyena.takenBy, 'Taken by Player 1');
  assert.ok(!/^Taken by /.test(after.badger.takenBy), 'faded hunter has no taken line: ' + after.badger.takenBy);
  assert.equal(after.badger.faded, true);
  assert.equal(after.badger.disabled, true);
  assert.equal(after.hyena.faded, false);
  assert.ok(after.hyena.opacity >= 0.99, 'chosen hunter stays full strength, opacity ' + after.hyena.opacity);
  assert.ok(after.badger.opacity > 0 && after.badger.opacity < 0.7, 'unused hunter is faded, opacity ' + after.badger.opacity);

  await p2.click('[data-role="badger"]', { force: true });
  await p2.waitForTimeout(300);
  const still = await hunterInfo(p2);
  assert.equal(still.badger.disabled, true);
  assert.equal(still.badger.mine, false);
  assert.equal(still.hyena.takenBy, 'Taken by Player 1');
  const s = await p2.evaluate(() => {
    const L = LobbyUI.get();
    return L && L.roles.find(r => r.id === 'badger');
  });
  assert.equal(s.mine, false, 'a tap on the faded hunter does not take it');
  assert.equal(s.faded, true);

  const hostView = await hunterInfo(host);
  assert.ok(hostView.hasSeat);
  assert.equal(hostView.hyena.mine, true);
  assert.equal(hostView.hyena.takenBy, 'YOU');
  assert.equal(hostView.badger.faded, true);
  assert.equal(hostView.badger.disabled, true);
  assert.equal(hostView.taken.filter(t => /^Taken by /.test(t)).length, 0, 'the host sees YOU, not Taken by, on their own pick');
  assert.ok(hostView.hyena.opacity >= 0.99, 'host sees their hunter at full strength');

  for (const theme of ['classic', 'bw', 'nature']) {
    await setTheme(p2, theme);
    await p2.waitForTimeout(80);
    const info = await hunterInfo(p2);
    assert.equal(info.taken.filter(t => /^Taken by /.test(t)).length, 1, theme + ' still has one Taken by line');
    assert.ok(info.hyena.opacity >= 0.99, theme + ' chosen hunter must not fade, opacity ' + info.hyena.opacity);
    assert.ok(info.badger.opacity > 0 && info.badger.opacity < 0.7, theme + ' unused hunter is faded, opacity ' + info.badger.opacity);
    assert.equal(info.badger.disabled, true);
  }

  // 4 people: both hunter seats can be taken, so Badger stays open after Hyena is picked.
  const host4 = await mk(browser, 'classic');
  await host4.click('#playFriend');
  await host4.waitForSelector('#lobbyCode:not(:empty)');
  const link4 = (await host4.inputValue('#lobbyLink')).replace(/^http:\/\/[^/]+/, 'http://127.0.0.1:4187');
  const pages4 = [host4];
  for (let i = 0; i < 3; i++) {
    const p = await mk(browser, 'classic');
    await p.goto(link4);
    await p.waitForSelector('#roomLobby');
    pages4.push(p);
  }
  await host4.waitForFunction(() => {
    const s = window.LobbyUI && LobbyUI.get();
    return s && s.humanCount === 4 && s.roles && s.roles.some(r => r.id === 'hyena') && s.roles.some(r => r.id === 'badger');
  }, null, { timeout: 20000 });
  const grouped = await hunterInfo(pages4[1]);
  assert.ok(grouped.hasSeat, '4-player lobby also uses the shared Hunter card');
  await host4.click('[data-role="hyena"]');
  await pages4[1].waitForFunction(() => {
    const s = window.LobbyUI && LobbyUI.get();
    return s && s.roles && s.roles.some(r => r.id === 'hyena' && r.takenBy === 'Taken by Player 1');
  }, null, { timeout: 20000 });
  const twoSeat = await hunterInfo(pages4[1]);
  assert.equal(twoSeat.hyena.takenBy, 'Taken by Player 1');
  assert.equal(twoSeat.badger.faded, false, 'in Hunters, the other hunter stays open');
  assert.equal(twoSeat.badger.disabled, false);
  assert.ok(/Burrow/.test(twoSeat.badger.takenBy), 'open Badger keeps its subtitle');
  assert.ok(twoSeat.badger.opacity >= 0.99);

  await browser.close();
  try { server.close(); } catch (e) {}
  console.log('PASS e2e-lobby-hunter');
  process.exit(0);
})().catch(err => {
  console.error(err);
  try { server.close(); } catch (e) {}
  process.exit(1);
});
