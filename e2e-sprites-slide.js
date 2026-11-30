// Nature draws the animals in a layer above the board (#fx). Three glitches Brian saw (2026-11-29), each checked on every frame:
// 1. "Look out!": while the frozen board picture (#boardhold) or the cartoon card is up, no animal may show on the layer (they used to jump to the result first).
// 2. During the slide after a cartoon only the animal that moves hides; the player's own bird stays on its square with its YOU tag (all birds used to vanish for 2 to 4 s).
// 3. When the cartoon is over the moved bird is back on its square at once, without waiting for the next move; and when the board moves down
//    (a row appears above it) the birds move with it.
process.env.PORT = 4072; process.env.BO_H3START = '8,3'; process.env.BO_CLOCKMS = '60000';
const assert = require('assert'); const server = require('./server.js'); const { open } = require('./tests/glitch-setup.js'); const U = 'http://localhost:4072/';
const REC = () => { window.__rec = []; const k = p => p && p[0] + ',' + p[1];
  const cellOf = el => { const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, cells = [...document.querySelectorAll('#board .cell')], cols = UI._S().cfg.cols; const i = cells.findIndex(c => { const q = c.getBoundingClientRect(); return cx >= q.left && cx < q.right && cy >= q.top && cy < q.bottom; }); return i < 0 ? null : (i % cols) + ',' + Math.floor(i / cols); };
  const vis = el => { if (!el) return false; const fx = document.getElementById('fx'); return getComputedStyle(el).visibility === 'visible' && (!fx || getComputedStyle(fx).visibility === 'visible'); };
  const f = () => { const S = UI._S(), h = document.documentElement; const o = document.querySelector('#fx .spr-o'), v = document.querySelector('#fx .spr-v');
    window.__rec.push({ t: performance.now(), hold: !!document.getElementById('boardhold'), card: !!document.getElementById('cutaway'), slide: h.classList.contains('surprise-slide'), up: h.classList.contains('cutaway-up'), layers: document.querySelectorAll('.push-motion,.partial-motion').length,
      any: [...document.querySelectorAll('#fx .spr')].some(vis), o: o ? { vis: vis(o), at: cellOf(o) } : null, v: v ? { vis: vis(v), at: cellOf(v) } : null, so: k(S.ostrich), sv: k(S.vulture) });
    if (window.__rec.length < 2000) requestAnimationFrame(f); }; requestAnimationFrame(f); };
(async () => {
  const { b, errs, A, V, H } = await open(U, 'nature');
  const room = [...server.rooms.values()][0], g = () => room.g;
  await A.waitForSelector('#actions.mine', { state: 'attached', timeout: 15000 }).catch(() => {});
  for (let k = 0; k < 30 && g().turn !== 'blue'; k++) { for (const P of [V, H]) if (await P.locator('#actions.mine').count()) { const l = P.locator('.cell.legal'); if (await l.count()) await l.first().click({ force: true }).catch(() => {}); else await P.locator('#actions button').first().click({ force: true }).catch(() => {}); } await A.waitForTimeout(400); }
  assert.equal(g().turn, 'blue', 'the ostrich\'s turn');
  await A.waitForTimeout(1500);
  g().vulture = [3, 3]; g().ostrich = [4, 3]; g().marks = {}; server.broadcast(room); await A.waitForTimeout(800);
  for (const p of [A, V]) await p.evaluate(REC);
  server.act3(room, 'blue', { a: 'kick', p: [3, 3] }); server.broadcast(room);
  await A.waitForTimeout(7000);
  const ra = await A.evaluate(() => window.__rec), rv = await V.evaluate(() => window.__rec);
  // 1. nothing on the layer while the frozen picture or the card is up
  for (const [r, n] of [[ra, 'ostrich'], [rv, 'vulture']]) { const bad = r.filter(x => (x.hold || x.card) && x.any); assert.equal(bad.length, 0, n + ': an animal showed over the frozen board or the card on ' + bad.length + ' frames'); assert.ok(r.some(x => x.hold || x.card), n + ' saw the cartoon'); }
  console.log('ok nothing shows over the frozen board or the card');
  // 2. the ostrich did not move: during the slide it stays visible on its square
  const sl = ra.filter(x => x.slide && !x.hold && !x.card);
  assert.ok(sl.length > 10, 'the slide ran on the ostrich phone (' + sl.length + ' frames)');
  const gone = sl.filter(x => !(x.o && x.o.vis && x.o.at === x.so));
  assert.ok(gone.length <= 2, 'the ostrich stays on its square during the slide; missing on ' + gone.length + ' of ' + sl.length + ' frames');
  console.log('ok own bird stays during the slide (' + sl.length + ' frames)');
  // 3. the kicked vulture is back on its square on its own phone within 300 ms of the cartoon ending, with no new move arriving
  const endIdx = rv.findIndex((x, i) => i > 0 && (rv[i - 1].slide || rv[i - 1].up) && !x.slide && !x.up && !x.hold && !x.card);
  assert.ok(endIdx > 0, 'the cartoon ended on the vulture phone');
  const back = rv.slice(endIdx).find(x => x.v && x.v.vis && x.v.at === x.sv);
  assert.ok(back && back.t - rv[endIdx].t <= 300, 'the vulture is back on its square ' + (back ? Math.round(back.t - rv[endIdx].t) + ' ms' : 'never') + ' after the cartoon');
  console.log('ok moved bird back at once');
  // the board moves down 40 px: the ostrich sprite follows
  await A.evaluate(() => { const d = document.createElement('div'); d.id = 'testrow'; d.style.cssText = 'height:40px;flex:none'; document.getElementById('app').insertBefore(d, document.getElementById('stage')); });
  await A.waitForTimeout(300);
  const fol = await A.evaluate(() => { const o = document.querySelector('#fx .spr-o'), S = UI._S(), c = document.querySelectorAll('#board .cell')[S.ostrich[1] * S.cfg.cols + S.ostrich[0]]; const r = o.getBoundingClientRect(), q = c.getBoundingClientRect(); return { dx: Math.abs(r.left + r.width / 2 - (q.left + q.width / 2)), dy: Math.abs(r.top + r.height / 2 - (q.top + q.height / 2)) }; });
  assert.ok(fol.dx < 6 && fol.dy < 6, 'the ostrich sprite followed the board: ' + JSON.stringify(fol));
  console.log('ok sprites follow the board');
  assert.deepEqual(errs, []); await b.close(); console.log('PASS e2e-sprites-slide'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
