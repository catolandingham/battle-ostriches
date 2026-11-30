// The board does not jump (Brian, 2026-11-29: "the screen flickers around kicking or attacking").
// 1. A badger saying shown when this phone cannot see the badger lies over the message line; it used to go between that line and the board
//    and push the whole board down for as long as it showed. Short and long sayings, every frame.
// 2. A knock-out puts OUT on that bird's header card without making the header taller (the board used to drop 13 px).
// 3. Watching every row above the board does not start a resize loop.
process.env.PORT = 4073; process.env.BO_H3START = '8,3'; process.env.BO_CLOCKMS = '60000';
const assert = require('assert'); const server = require('./server.js'), BL = require('./public/badgerlines.js'); const { open } = require('./tests/glitch-setup.js'); const U = 'http://localhost:4073/';
const watch = (p, ms) => p.evaluate(ms => new Promise(res => { const b = document.getElementById('board'), top0 = b.getBoundingClientRect().top; let worst = 0, seen = null; const t0 = performance.now();
  const f = () => { const d = Math.abs(b.getBoundingClientRect().top - top0); if (d > worst) worst = d; const el = document.getElementById('badgerline');
    if (el && !seen) { const r = el.getBoundingClientRect(), br = b.getBoundingClientRect(); seen = { parent: el.parentElement.id, h: r.height, overBoard: r.bottom > br.top + 1 && el.parentElement.id !== 'stage', fits: el.scrollHeight <= el.clientHeight + 1, vis: getComputedStyle(el).visibility }; }
    if (performance.now() - t0 < ms) requestAnimationFrame(f); else res({ worst, seen }); }; requestAnimationFrame(f); }), ms);
(async () => {
  const { b, errs, A, V, H } = await open(U, 'bw', 'badger');
  const room = [...server.rooms.values()][0], g = () => room.g;
  await A.waitForTimeout(1500);
  g().three.burrowed = true; server.broadcast(room); await A.waitForTimeout(800); // the birds cannot see a buried badger, so the saying has no square to sit by
  assert.ok(!(await A.evaluate(() => { const S = UI._S(), h = S.h3 || {}; return (h.hunter && h.hunter[0] >= 0) || (h.hunters || []).some(x => x && x.p && x.p[0] >= 0); })), 'the ostrich phone cannot see the badger');
  for (const text of [BL.LINES.popUp || 'The badger pops up and keeps going.', 'Guinness World Records says the badger is the most fearless animal.']) {
    await A.waitForFunction(() => !document.getElementById('badgerline') && !document.querySelector('#msgslot .status-active'), null, { timeout: 10000 });
    const w = watch(A, 3500); await A.evaluate(t => window.BADGER_SAY(t), text); const r = await w;
    assert.ok(r.seen, 'the saying showed: ' + text);
    assert.ok(r.worst <= 1, 'the board stayed put while "' + text + '" showed (moved ' + r.worst + ' px)');
    assert.equal(r.seen.parent, 'msgslot', 'the saying lies over the message line'); assert.ok(!r.seen.overBoard, 'it does not cover the board'); assert.ok(r.seen.fits, 'the whole saying fits: ' + JSON.stringify(r.seen));
  }
  console.log('ok badger sayings do not move the board');
  // a knock-out: OUT on the vulture's card, same header height
  const h0 = await A.evaluate(() => ({ bar: document.getElementById('h3bar').getBoundingClientRect().height, top: document.getElementById('board').getBoundingClientRect().top }));
  const gg = g(); gg.three.birds.red.out = true; gg.three.birds.red.why = 'caught'; gg.three.birds.red.catches = 2; server.broadcast(room);
  await A.waitForFunction(() => !!document.querySelector('#h3bar .bchip.out .ko'), null, { timeout: 8000 }); await A.waitForTimeout(400);
  const h1 = await A.evaluate(() => { const k = document.querySelector('#h3bar .bchip.out .ko'), c = k.closest('.bchip'), kr = k.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { bar: document.getElementById('h3bar').getBoundingClientRect().height, top: document.getElementById('board').getBoundingClientRect().top, inside: kr.left >= cr.left - 1 && kr.right <= cr.right + 1 && kr.top >= cr.top - 1 && kr.bottom <= cr.bottom + 1, vis: getComputedStyle(k).visibility }; });
  assert.ok(Math.abs(h1.bar - h0.bar) <= 1, 'the header keeps its height at a knock-out: ' + h0.bar + ' then ' + h1.bar);
  assert.ok(Math.abs(h1.top - h0.top) <= 1, 'the board stays put at a knock-out: ' + h0.top + ' then ' + h1.top);
  assert.ok(h1.inside && h1.vis === 'visible', 'OUT shows on the card: ' + JSON.stringify(h1));
  console.log('ok OUT does not grow the header');
  // no resize loop: an idle board is fitted only a few times in two seconds
  await A.waitForTimeout(1500);
  const n = await A.evaluate(() => new Promise(res => { const c0 = FITBOARD.runs || 0; setTimeout(() => res((FITBOARD.runs || 0) - c0), 2000); }));
  assert.ok((await A.evaluate(() => FITBOARD.runs)) > 0, 'the fit counter works');
  assert.ok(n <= 4, 'fit ran ' + n + ' times in 2 s on an idle board');
  console.log('ok no resize loop (' + n + ')');
  assert.deepEqual(errs, []); await b.close(); console.log('PASS e2e-board-steady'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
