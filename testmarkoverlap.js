// A hunter square that may have both a bird and an egg must show both marks:
// the bird stays in the top-left, the egg moves to the top-right. Lone marks stay top-left.
process.env.PORT = process.env.PORT || '0';
process.env.BO_BOTMS = '400';
process.env.BO_NOSTORE = '1';
process.env.BO_CLOCKMS = '60000';
delete process.env.BO_HUNTER_EGGS;
const assert = require('assert'), path = require('path');
process.env.PLAYWRIGHT_BROWSERS_PATH = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(__dirname, 'node_modules', '.pw-browsers');
const { webkit, devices } = require('playwright-core');
const httpServer = require('./server.js');
const B = require('./game.js');
const ES = require('./eggsense.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function portReady() {
  return new Promise(res => {
    if (httpServer.listening) return res(httpServer.address().port);
    httpServer.once('listening', () => res(httpServer.address().port));
  });
}

(async () => {
  const port = await portReady();
  const b = await webkit.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const P = await ctx.newPage();
  await P.emulateMedia({ reducedMotion: 'reduce' });
  await P.addInitScript(() => {
    localStorage.setItem('bo_theme', 'classic');
    localStorage.setItem('bo_bw_default', '1');
    for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_tips_off', 'bo_card_off', 'bo_muted']) localStorage.setItem(k, '1');
    for (const r of ['blue', 'red', 'hunter', 'hyena', 'badger']) localStorage.setItem('bo_walk_' + r, '1');
  });
  await P.goto('http://localhost:' + port + '/');
  await P.fill('#codeIn', 'eggs'); await P.click('#joinBtn');
  await P.waitForFunction(() => !!document.querySelector('#roomLobby:not(.hidden)') || !!(window.UI && UI._S && UI._S()), null, { timeout: 10000 });
  await sleep(300);
  await P.evaluate(() => { UI.send({ t: 'lobby', a: 'bots', n: 2 }); UI.send({ t: 'lobby', a: 'role', role: 'hunter', kind: 'hyena' }); });
  await sleep(300);
  await P.evaluate(() => UI.send({ t: 'lobby', a: 'start' }));
  await P.waitForSelector('#board .cell');
  await P.waitForFunction(() => { const S = UI._S(); return S && S.phase === 'play'; }, null, { timeout: 20000 });
  const go = P.locator('#surprise-go button'); if (await go.count()) await go.click().catch(() => {});
  await sleep(200);
  const room = httpServer.rooms.get('EGGS');
  assert.ok(room && room.g && room.g.three, 'EGGS game is running');
  const g = room.g, t = g.three;
  const live = g.eggs.slice();
  while (live.length < 3) live.push({ id: live.length, pos: [0, 0], alive: true, lastWarm: 0 });
  g.eggs = live.slice(0, 3).map((e, i) => Object.assign({}, e, { id: i, pos: [[2, 2], [6, 5], [2, 5]][i].slice(), alive: true, lastWarm: 0 }));
  g.carrying = null;
  g.ostrich = [8, 0];
  g.vulture = [8, 6];
  t.h = [3, 3];
  t.pounce = false; t.sense = true; t.burrowed = false;
  t.senseSeq = (t.senseSeq || 0) + 1;
  g.marks = {};
  t.eggSniff = null; t.eggMem = []; t.eggFound = {}; t.eggFoundAt = {};
  g.phase = 'play'; g.turn = 'hunter';
  ES.sniff(g, t, [3, 3], ES.eggs1(g), ES.guard1(g));
  httpServer.broadcast(room);
  await sleep(500);
  const info = await P.evaluate(() => {
    const cells = [...document.querySelectorAll('#board .cell')];
    const box = (el, r) => {
      if (!el) return null;
      const q = el.getBoundingClientRect();
      return { cx: (q.left + q.right) / 2 - r.left, cy: (q.top + q.bottom) / 2 - r.top, fw: q.width / r.width, fh: q.height / r.height };
    };
    return cells.map((c, i) => {
      const r = c.getBoundingClientRect();
      const egg = c.querySelector(':scope > .cmark.cm-egg:not(.is)');
      const bird = c.querySelector(':scope > .cmark.cm-bird');
      if (!egg && !bird) return null;
      return { x: i % 9, y: Math.floor(i / 9), w: r.width, h: r.height, egg: box(egg, r), bird: box(bird, r) };
    }).filter(Boolean);
  });
  const both = info.filter(c => c.egg && c.bird);
  const birdOnly = info.filter(c => c.bird && !c.egg);
  const eggOnly = info.filter(c => c.egg && !c.bird);
  assert.ok(both.length >= 1, 'a square that may have a bird and an egg shows both marks, not just one');
  for (const c of both) {
    assert.ok(c.bird.cx / c.w < 0.4 && c.bird.cy / c.h < 0.4, 'shared bird stays top-left ' + JSON.stringify(c));
    assert.ok(c.egg.cx / c.w > 0.6 && c.egg.cy / c.h < 0.4, 'shared egg sits top-right ' + JSON.stringify(c));
  }
  assert.ok(birdOnly.length >= 1, 'some squares still have only a bird');
  for (const c of birdOnly) {
    assert.ok(c.bird.cx / c.w < 0.4 && c.bird.cy / c.h < 0.4, 'a lone bird stays top-left ' + JSON.stringify(c));
  }
  // no leftover egg-only in this setup is fine; if one appears it must stay top-left
  for (const c of eggOnly) {
    assert.ok(c.egg.cx / c.w < 0.4 && c.egg.cy / c.h < 0.4, 'a lone egg stays top-left ' + JSON.stringify(c));
  }
  const birds = ['blue', 'red'].map(s => httpServer.view3(room, s));
  assert.ok(birds.every(v => !v.hunterEggs), 'birds still do not see the hunter egg outlines');
  await b.close();
  httpServer.close();
  console.log('testmarkoverlap ok (' + both.length + ' shared squares, ' + birdOnly.length + ' bird-only)');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
