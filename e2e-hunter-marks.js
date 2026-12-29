// The hunter's own chip shows which birds it still has to knock out to win (Brian, 2026-12-23): one small mark per bird, crossed off when that bird counts. Scratches when it was caught, a plain bar when it starved.
// Real games on real phones, from the hunter's seat and a bird's: at the start, after one catch, a knock-out by catch, a starve, and the winning out. Then sizes, themes, short and zoomed-in phones.
process.env.PORT = '4953'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const assert = require('assert'), { webkit } = require('playwright-core'), { S, open, push } = require('./tests/chip-games');
const T = require('./three'), TT = require('./team'), SIMPLE = require('./simple'), LINES = require('./public/hunter-win.js').LINES;
const { SIZES } = require('./tests/board-sizes');
const THEMES = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'];
const read = p => p.evaluate(() => {
  const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, chip = document.querySelector('#h3bar .bchip.hunter'), on = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const pic = e => e.querySelector('img.aimg-ostrich') ? 'ostrich' : e.querySelector('img.aimg-vulture') ? 'vulture' : e.querySelector('.gm-bird') ? 'bird' : '?', bgOf = e => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); if (c.length < 4 || c[3] > .5) return c; } };
  const marks = [...chip.querySelectorAll('.goalmark')].filter(on).map(e => ({ what: pic(e) + (on(e.querySelector('.gm-scr')) ? ' scratched' : on(e.querySelector('.gm-bar')) ? ' barred' : ''), box: box(e), art: box(e.querySelector('.gm-art')), bg: bgOf(e.querySelector('.gm-art')) }));
  const inner = { l: box(chip).l + chip.clientLeft, r: box(chip).r - chip.clientLeft, t: box(chip).t + chip.clientTop, b: box(chip).b - chip.clientTop }, bar = document.getElementById('h3bar'), line = document.getElementById('winneed'), m = chip.querySelector('.goalmarks');
  return { marks, animal: box(chip.querySelector('.h3i')), inner, chip: box(chip), row: box(bar), chips: [...bar.querySelectorAll('.bchip')].map(box), text: chip.textContent.trim(), line: line ? line.textContent : '', tip: m ? m.dataset.tip || '' : '', board: box(document.getElementById('board')), vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, winner: UI._S().winner, over: UI._S().phase === 'over' };
});
const hit = (a, b) => a.l < b.r - .25 && a.r > b.l + .25 && a.t < b.b - .25 && a.b > b.t + .25;
function layout(m, t, o = {}) {
  assert.ok(m.marks.length, t + ': marks'); assert.equal(m.text, '', t + ': no new words on the chip');
  for (const k of m.marks) { assert.ok(k.box.h >= 13 && k.art.h >= 13, t + ': mark is ' + k.box.h + ' / ' + k.art.h + 'px tall'); for (const q of [k.box, k.art]) assert.ok(q.l >= m.inner.l - .25 && q.r <= m.inner.r + .25 && q.t >= m.inner.t - .25 && q.b <= m.inner.b + .25, t + ': mark sticks out ' + JSON.stringify([q, m.inner])); assert.ok(!hit(k.box, m.animal), t + ': a mark lies over the hunter'); assert.ok((k.bg[0] * 2 + k.bg[1] * 7 + k.bg[2]) / 10 > 150, t + ': the mark sits on a light tile, got ' + k.bg); }
  if (m.marks[1]) assert.ok(!hit(m.marks[0].box, m.marks[1].box), t + ': the marks overlap');
  for (let i = 0; i < m.chips.length; i++) { const c = m.chips[i]; assert.ok(c.l >= -.5 && c.r <= m.vw + .5 && c.b <= m.row.b + .5, t + ': a chip is cut off'); for (let j = i + 1; j < m.chips.length; j++) assert.ok(!hit(c, m.chips[j]), t + ': chips overlap'); assert.ok(Math.abs(c.t - m.chips[0].t) < 1, t + ': one row'); }
  assert.ok(m.scrollW <= m.vw + 1 && (o.scroll || m.board.b <= m.vh + .5), t + ': the whole board is on screen');
}
const YOU = 'You win when both birds are out.', THEY = 'The hunter wins when both birds are out.';
const ko3 = (r, why) => g => { if (why === 'caught') g.three.birds[r].catches = 2; else g.hungerLeft = 0; T.knockout(g, r, why); }, ko5 = (r, why) => g => { if (why === 'caught') g.b[r].catches = 2; else g.b[r].hunger = 0; TT.knockout(g, r, why); };
// [what happens, the marks after it, the hunter's line after it]
const STORIES = [
  ['3 players, vulture caught then ostrich caught', '3p', 'red', false, [[null, 'ostrich, vulture'], [g => { g.three.birds.red.catches = 1; }, 'ostrich, vulture'], [ko3('red', 'caught'), 'ostrich, vulture scratched'], [ko3('blue', 'caught'), 'ostrich scratched, vulture scratched', '', 'win']]],
  ['3 players, ostrich starves then vulture caught', '3p', 'blue', false, [[ko3('blue', 'starved'), 'ostrich barred, vulture'], [ko3('red', 'caught'), 'ostrich barred, vulture scratched', '', 'win']]],
  ['5 players, full rules', '5p', 'o1', false, [[null, 'ostrich, vulture', LINES.both], [g => { g.b.v1.catches = 1; }, 'ostrich, vulture', LINES.both], [ko5('o1', 'starved'), 'ostrich, vulture', LINES.both], [ko5('v1', 'caught'), 'ostrich, vulture scratched', LINES.ostrich], [ko5('v2', 'caught'), 'ostrich, vulture scratched', LINES.ostrich], [ko5('o2', 'caught'), 'ostrich scratched, vulture scratched', '', 'win']]],
  ['5 players, simple rules', '5p', 'v1', true, [[null, 'bird, bird'], [g => { g.b.v1.catches = 1; }, 'bird, bird'], [ko5('o1', 'starved'), 'bird, bird'], [ko5('v1', 'caught'), 'bird scratched, bird'], [ko5('v2', 'caught'), 'bird scratched, bird scratched', '', 'win']]],
];
(async () => {
  const b = await webkit.launch(), errs = [], only = process.env.ONLY; const done = async p => { errs.push(...p.errs); await p.context().close(); };
  const part = async (n, f) => { if (only && !n.includes(only)) return; await f(); console.log('ok ' + n); };
  for (const [name, mode, birdSeat, simple, steps] of STORIES) await part(name, async () => {
    for (const seat of ['hunter', birdSeat]) {
      const { p, room } = await open(b, mode, seat); if (simple) SIMPLE.arm(room.g);
      for (const [f, want, line, win] of steps) {
        await push(p, room, g => { if (g.phase === 'play') { g.round++; g.turn = 'hunter'; } if (f) f(g); }); const m = await read(p), t = name + ', ' + seat + "'s phone, " + want;
        assert.equal(m.marks.map(k => k.what).join(', '), want, t); layout(m, t); assert.equal(m.line, seat === 'hunter' ? line || '' : '', t + ': the line under the chips');
        assert.equal(m.over && m.winner === 'hunter', !!win, t + ': every mark crossed off is the hunter\'s win, and only then'); assert.equal(m.marks.every(k => / /.test(k.what)), !!win, t);
        assert.equal(m.tip, mode === '3p' ? (seat === 'hunter' ? YOU : THEY) : '', t + ': tooltip');
      }
      await done(p);
    }
  });
  await part('no marks where they would not be true', async () => {
    let { p, room } = await open(b, '5p', 'hunter'); await push(p, room, g => { g.round++; ko5('o1', 'starved')(g); ko5('o2', 'starved')(g); }); assert.equal((await read(p)).marks.length, 0, 'both ostriches starved'); await done(p);
    ({ p, room } = await open(b, 'Hunters', 'badger')); await push(p, room, g => { g.round++; }); assert.equal((await read(p)).marks.length, 0, 'Hunters keeps its scratch score'); assert.ok(await p.locator('#h3bar .bchip.hunter .claw').count() >= 8); await done(p);
  });
  await part('themes and turns', async () => {
    for (const mode of ['3p', '5p', 'simple']) { const { p, room } = await open(b, mode === '3p' ? '3p' : '5p', 'hunter'); if (mode === 'simple') SIMPLE.arm(room.g); await push(p, room, g => { g.round++; (mode === '3p' ? ko3('red', 'caught') : ko5('v1', 'caught'))(g); });
      for (const t of THEMES) { await p.evaluate(t => THEME.set(t), t); for (const turn of ['hunter', mode === '3p' ? 'blue' : 'o1']) { await push(p, room, g => { g.round = g.round % 20 + 1; g.turn = turn; }); layout(await read(p), [t, mode, turn].join(' ')); } } await done(p); }
  });
  await part('short and zoomed-in phones', async () => {
    for (const mode of ['3p', '5p']) for (const seat of ['hunter', mode === '3p' ? 'blue' : 'o1']) { const { p, room } = await open(b, mode, seat); await push(p, room, g => { g.round = 6; (mode === '3p' ? ko3('red', 'caught') : ko5('v1', 'caught'))(g); });
      for (const [size, width, height] of SIZES) { await p.setViewportSize({ width, height }); await p.waitForTimeout(120); for (const theme of ['bw', 'classic', 'comic', 'notes']) { await p.evaluate(t => { THEME.set(t); FITBOARD.fit(); }, theme); layout(await read(p), [mode, seat, size, theme].join(' '), { scroll: true }); } }
      await done(p); }
  });
  assert.deepEqual(errs, [], 'no page errors'); await b.close(); console.log('PASS e2e-hunter-marks'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
