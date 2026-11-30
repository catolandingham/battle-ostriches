// Hunter scratches only on a bird the hunter caught (Brian, 2026-11-29). A bird that starves shows OUT with no
// scratches, in 3-player, 5-player (full and simple rules) and Hunters, on the hunter's phone and a bird's phone.
process.env.PORT = '3972'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000';
const assert = require('assert'), { webkit } = require('playwright-core');
const S = require('./server'), { make } = require('./tests/hunter-fixtures');
const SIMPLE = require('./simple.js'), T = require('./three.js'), H = require('./hunt.js'), TT = require('./team.js');

(async () => {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => { for (const k of ['bo_tut_seen', 'bo_card_off', 'bo_tips_off', 'bo_muted', 'bo_hs_off']) localStorage.setItem(k, '1'); });
  await page.goto('http://localhost:3972/');
  await page.evaluate(() => document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden')));

  const chips = v => page.evaluate(v => {
    document.querySelector('#board').innerHTML = '';
    const w = document.getElementById('winneed'); if (w) w.remove();
    T3UI.after(v, null, document.querySelector('#board'));
    const out = {};
    for (const c of document.querySelectorAll('#h3bar .bchip[data-b]')) out[c.getAttribute('data-b')] = { out: c.classList.contains('out'), scratches: !!c.querySelector('.hx') };
    return out;
  }, v);
  const check = async (label, f, phones, caught, starved) => {
    for (const ph of phones) {
      const c = await chips(f.view(ph));
      assert.equal(c[caught].out, true, label + ' ' + ph + ': caught bird is out');
      assert.equal(c[caught].scratches, true, label + ' ' + ph + ': caught bird has scratches');
      assert.equal(c[starved].out, true, label + ' ' + ph + ': starved bird is out');
      assert.equal(c[starved].scratches, false, label + ' ' + ph + ': starved bird has no scratches');
      for (const [id, x] of Object.entries(c)) if (!x.out) assert.equal(x.scratches, false, label + ' ' + ph + ': ' + id + ' still in, no scratches');
    }
  };

  for (const theme of ['classic', 'bw']) {
    await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);

    // 3p: the vulture is caught twice, the ostrich starves
    let f = make(S, '3p');
    f.g.three.birds.red.catches = 2; T.knockout(f.g, 'red', 'caught');
    T.knockout(f.g, 'blue', 'starved');
    await check(theme + ' 3p', f, ['hunter'], 'red', 'blue');
    f = make(S, '3p'); T.knockout(f.g, 'red', 'starved');
    let c = await chips(f.view('blue'));
    assert.equal(c.red.out, true); assert.equal(c.red.scratches, false, theme + ' 3p: a lone starved bird has no scratches');

    // 5p full: v1 caught, o1 starved
    f = make(S, '5p');
    f.g.b.v1.catches = 2; TT.knockout(f.g, 'v1', 'caught');
    TT.knockout(f.g, 'o1', 'starved');
    await check(theme + ' 5p', f, ['hunter', 'o2', 'v2'], 'v1', 'o1');

    // 5p simple rules
    f = make(S, '5p'); SIMPLE.arm(f.g);
    f.g.b.v1.catches = 2; TT.knockout(f.g, 'v1', 'caught');
    TT.knockout(f.g, 'o1', 'starved');
    await check(theme + ' 5p simple', f, ['hunter', 'o2'], 'v1', 'o1');

    // Hunters: the vulture caught by the badger, the ostrich starves
    f = make(S, 'Hunters');
    f.g.hunt.birds.red.catches = 2; H.knockout(f.g, 'red', 'caught', 'badger');
    H.knockout(f.g, 'blue', 'starved');
    await check(theme + ' Hunters', f, ['badger', 'hyena'], 'red', 'blue');
  }

  await browser.close(); S.close();
  console.log('PASS e2e-starve-scratch.js');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
