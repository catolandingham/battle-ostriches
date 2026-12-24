// The kicking leg on an ostrich's chip (shown when the phone cannot see that ostrich on the board) touches nothing: no counter symbol, number, heart, seat number, face or frame. It is at least as long as it was before the numbers moved onto the chips.
// Every chip shape, every theme, three phone heights and three browser zooms, on the kicker's phone, another bird's and the hunter's. It stops the leg's swing at several moments and compares boxes.
process.env.PORT = '4954'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '90000000'; process.env.BO_CLOCKMS = '90000000';
const assert = require('assert'), { webkit } = require('playwright-core'), { S, open, push } = require('./tests/chip-games');
const THEMES = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'];
const GAMES = [['2p', 'blue', ['blue', 'red']], ['3p', 'blue', ['blue', 'red', 'hunter']], ['Hunters', 'blue', ['blue', 'red', 'badger']], ['4p', 'o1', ['o1', 'v1']], ['5p', 'o1', ['o1', 'v1', 'hunter']], ['5p', 'o2', ['o1', 'v1', 'hunter']]];
// main (dca6015) drew the leg 16 to 17.4px long on the 46px chips and 24.8 to 26.1px on the four and five player ones; two players had no chips
const LONG = { '2p': 16, '3p': 17.3, Hunters: 17.3, '4p': 26, '5p': 26 };
// in the page: draw the leg the way the game does after a kick by `by`, with that ostrich out of sight on the board
const look = ([by, theme]) => {
  THEME.set(theme); FITBOARD.fit(); document.querySelectorAll('.kick-leg').forEach(e => e.remove()); document.querySelectorAll('#board .pc.po').forEach(e => e.remove());
  const s = UI._S(), prev = { ...s, kick: null }, now = { ...s, kick: { who: 'vulture', by, target: 'red', seq: 9999, round: s.round, moved: 3, to: null, trail: null } };
  PUSH_MOTION.run(now, prev, document.getElementById('board'));
  const chip = document.querySelector('#h3bar .bchip[data-b="' + by + '"]'), leg = chip.querySelector('.kick-leg'); if (!leg) return { none: true };
  const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, rows = [], c = getComputedStyle(chip), full = getComputedStyle(leg), pic = box(chip.querySelector('.h3i'));
  const text = e => { const g = document.createRange(); g.selectNodeContents(e); return box(g); };
  const parts = [...chip.querySelectorAll('.cs > svg, .leaf-hold')].map(e => ['a counter symbol', box(e)]).concat([...chip.querySelectorAll('.cs > b')].map(e => ['a number', text(e)]), [...chip.querySelectorAll('.heart')].map(e => ['a heart', box(e)]), [...chip.querySelectorAll('.hbar')].map(e => ['the food bar', box(e)]), [...chip.querySelectorAll('.cnum')].map(e => ['the seat number', box(e)]));
  parts.push(['the face', { ...pic, b: pic.t + (pic.b - pic.t) * .74 }]);   // below that the picture is only legs
  const o = box(chip), inner = { l: o.l + chip.clientLeft, t: o.t + chip.clientTop, r: o.r - chip.clientLeft, b: o.b - chip.clientTop }, an = leg.getAnimations()[0], bad = [];
  const hit = (a, b) => a.l < b.r - .1 && a.r > b.l + .1 && a.t < b.b - .1 && a.b > b.t + .1;
  for (const at of an ? [0, 150, 300, 450, 600, 900, 1100, 1300, 1500, 1700, 1900, 1999] : [0]) { if (an) { an.pause(); an.currentTime = at; } const L = box(leg); for (const [n, q] of parts) if (hit(L, q)) bad.push(n + ' at ' + at + 'ms ' + JSON.stringify([L, q])); if (L.l < inner.l - .1 || L.r > inner.r + .1 || L.t < inner.t - .1 || L.b > inner.b + .1) bad.push('the edge of the chip at ' + at + 'ms ' + JSON.stringify([L, inner])); }
  const lum = v => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; const m = v.match(/[\d.]+/g).map(Number); return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); }, a = lum(full.borderBottomColor), b = lum(c.backgroundColor);
  const out = { bad, wide: leg.offsetWidth, thick: parseFloat(full.borderBottomWidth), contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05), size: chip.offsetWidth + 'x' + chip.offsetHeight, count: parts.length }; leg.remove(); out.plain = chip.offsetWidth + 'x' + chip.offsetHeight; return out;
};
(async () => {
  const b = await webkit.launch(); let n = 0, faults = 0; const seen = new Set();
  for (const [mode, by, seats] of GAMES) for (const seat of seats) {
    const { p, room } = await open(b, mode, seat); await push(p, room, g => { g.round = 6; g.turn = mode[0] === '4' || mode[0] === '5' ? 'v1' : 'red'; });   // after a kick it is somebody else's turn
    for (const z of [100, 125, 150]) for (const h of [844, 650, 544]) { await p.setViewportSize({ width: Math.round(39000 / z), height: Math.round(h * 100 / z) }); await p.waitForTimeout(80);
      for (const theme of THEMES) { const t = [mode, by + ' kicks', seat + "'s phone", '390x' + h, z + '%', theme].join(' '), m = await p.evaluate(look, [by, theme]); n++;
        assert.ok(!m.none, t + ': the leg is drawn'); assert.ok(m.count >= 6 || mode === '2p' && m.count >= 5, t + ': every part was found, ' + m.count);
        if (m.bad.length) { faults++; const k = m.bad[0].split(' at ')[0]; if (!seen.has(mode + k)) { seen.add(mode + k); console.log('not ok ' + t + ': the leg touches ' + m.bad[0]); } }
        assert.ok(m.wide >= LONG[mode] && m.thick >= 2 || faults, t + ': the leg is ' + m.wide + 'x' + m.thick); assert.ok(m.contrast >= 4.5, t + ': the leg shows on the chip, ' + m.contrast.toFixed(1)); assert.equal(m.size, m.plain, t + ': the chip keeps its size'); } }
    assert.deepEqual(p.errs, []); await p.context().close();
  }
  assert.equal(faults, 0, faults + ' of ' + n + ' chips have the leg over something'); console.log('PASS e2e-kick-chip (' + n + ' chips)'); await b.close(); S.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
