// Hunter chip bar, F3 (Brian, 2026-11-28): no catch-count claws in 3p or 5p, scratches across a knocked-out
// bird's hearts, a strong fade on a still-in bird that no longer counts, and the approved reminder for the hunter
// in 5-player full rules. Hunters mode keeps its per-hunter score claws.
process.env.PORT = '3968'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000';
const assert = require('assert'), { webkit } = require('playwright-core');
const S = require('./server'), { make } = require('./tests/hunter-fixtures');
const SIMPLE = require('./simple.js'), HW = require('./public/hunter-win.js');

(async () => {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await page.addInitScript(() => { for (const k of ['bo_tut_seen', 'bo_card_off', 'bo_tips_off', 'bo_muted', 'bo_hs_off']) localStorage.setItem(k, '1'); });
  await page.goto('http://localhost:3968/');
  await page.evaluate(() => document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden')));

  const paint = v => page.evaluate(v => {
    document.querySelector('#board').innerHTML = '';
    const w = document.getElementById('winneed'); if (w) w.remove();
    T3UI.after(v, null, document.querySelector('#board'));
  }, v);

  const read = () => page.evaluate(() => {
    const bar = document.getElementById('h3bar');
    const line = document.getElementById('winneed');
    const clock = document.getElementById('clock3');
    const chips = {};
    for (const c of bar.querySelectorAll('.bchip[data-b]')) {
      const id = c.getAttribute('data-b');
      chips[id] = {
        out: c.classList.contains('out'),
        faded: c.classList.contains('dontcount'),
        scratches: !!c.querySelector('.hx'),
        claws: c.querySelectorAll('.claw').length
      };
    }
    const hunterClaws = [...bar.querySelectorAll('.bchip.hunter .claw')].length;
    const order = !line || !clock ? null : (line.compareDocumentPosition(clock) & Node.DOCUMENT_POSITION_FOLLOWING) ? 'bar-line-clock' : 'other';
    return { line: line ? line.textContent : '', hunterClaws, chips, order, hasLine: !!line };
  });

  // 5p, hunter, start
  let f = make(S, '5p');
  let v = f.view('hunter');
  await paint(v);
  let r = await read();
  assert.equal(r.line, HW.LINES.both, 'start line');
  assert.equal(r.hunterClaws, 0, '5p hunter has no catch-count claws');
  assert.equal(r.order, 'bar-line-clock', 'reminder sits under the bar, above the clock');
  for (const id of ['o1', 'o2', 'v1', 'v2']) {
    assert.equal(r.chips[id].faded, false, id + ' not faded at start');
    assert.equal(r.chips[id].scratches, false, id + ' no scratches at start');
  }

  // A bird's phone does not show the hunter's reminder
  v = f.view('o1');
  await paint(v);
  r = await read();
  assert.equal(r.line, '', 'ostrich phone has no reminder');
  assert.equal(r.hunterClaws, 0);

  // One vulture knocked out
  f = make(S, '5p');
  f.g.b.v1.catches = 2; f.g.b.v1.out = true; f.g.b.v1.why = 'caught'; f.g.b.v1.pos = [-99, -99]; f.g.h.kos.v = 1;
  v = f.view('hunter');
  assert.deepEqual(v.h3.hkos, { o: 0, v: 1 });
  await paint(v);
  r = await read();
  assert.equal(r.line, HW.LINES.ostrich);
  assert.equal(r.hunterClaws, 0);
  assert.equal(r.chips.v1.out, true);
  assert.equal(r.chips.v1.scratches, true, 'out vulture has scratches across its hearts');
  assert.equal(r.chips.v1.faded, false, 'out vulture is not also faded');
  assert.equal(r.chips.v2.faded, true, 'remaining vulture fades');
  assert.equal(r.chips.v2.scratches, false);
  assert.equal(r.chips.o1.faded, false);
  assert.equal(r.chips.o2.faded, false);

  // Both vultures out
  f.g.b.v2.catches = 2; f.g.b.v2.out = true; f.g.b.v2.why = 'caught'; f.g.b.v2.pos = [-99, -99]; f.g.h.kos.v = 2;
  v = f.view('hunter');
  await paint(v);
  r = await read();
  assert.equal(r.line, HW.LINES.ostrich);
  assert.equal(r.chips.v1.scratches, true);
  assert.equal(r.chips.v2.scratches, true);
  assert.equal(r.chips.v1.faded, false);
  assert.equal(r.chips.v2.faded, false);
  assert.equal(r.chips.o1.faded, false);
  assert.equal(r.chips.o2.faded, false);

  // 5p simple: any 2 birds, so no line and no fade after one vulture is out
  f = make(S, '5p'); SIMPLE.arm(f.g);
  f.g.b.v1.catches = 2; f.g.b.v1.out = true; f.g.b.v1.why = 'caught'; f.g.h.kos.v = 1;
  v = f.view('hunter');
  assert.equal(v.simple, true);
  await paint(v);
  r = await read();
  assert.equal(r.line, '', 'simple rules have no approved line');
  assert.equal(r.chips.v2.faded, false, 'simple rules: remaining vulture still counts');
  assert.equal(r.chips.v1.scratches, true, 'simple rules still scratch an out bird');
  assert.equal(r.hunterClaws, 0);

  // 3p: scratches on the out bird, no claws, no reminder
  f = make(S, '3p');
  f.g.three.birds.red.catches = 2; f.g.three.birds.red.out = true; f.g.three.birds.red.why = 'caught';
  v = f.view('hunter');
  await paint(v);
  r = await read();
  assert.equal(r.line, '', '3p has no approved line');
  assert.equal(r.hunterClaws, 0, '3p hunter has no catch-count claws');
  assert.equal(r.chips.red.scratches, true);
  assert.equal(r.chips.red.faded, false);
  assert.equal(r.chips.blue.faded, false);

  // Hunters: score claws stay, no reminder
  f = make(S, 'Hunters');
  v = f.view('hyena');
  v.h3.hcatches = { hyena: 2, badger: 0 };
  await paint(v);
  r = await read();
  assert.equal(r.line, '');
  assert.ok(r.chips.hyena && r.chips.hyena.claws >= 4, 'Hunters hyena still has score claws');
  const on = await page.evaluate(() => document.querySelectorAll('#h3bar .bchip.hunter.hhyena .claw.on').length);
  assert.equal(on, 2, 'two earned claw sets');

  await browser.close(); S.close();
  console.log('PASS e2e-hunter-win.js');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
