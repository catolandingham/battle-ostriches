// 4 and 5 player games: each bird's own numbers sit on its chip (Brian, 2026-12-19).
// An ostrich chip shows that ostrich's food, and on ostrich phones its live eggs. A vulture chip shows that vulture's stones.
// Vultures and the hunter are not sent each nest's egg count, so they cannot learn whose egg broke. Pictures in shots/chip-stats/.
process.env.PORT = '4915'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000';
const assert = require('assert'), fs = require('fs'), { webkit } = require('playwright-core'), S = require('./server'), { make } = require('./tests/hunter-fixtures');
const OUT = 'shots/chip-stats/'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await webkit.launch(), page = await browser.newPage({ viewport: { width: 390, height: 664 } });
  await page.addInitScript(() => { for (const k of ['bo_tut_seen', 'bo_card_off', 'bo_tips_off', 'bo_muted']) localStorage.setItem(k, '1'); });
  await page.goto('http://localhost:4915/'); await page.evaluate(() => document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden')));
  const f = make(S, '5p'), g = f.g;
  g.b.o1.hunger = 3; g.b.o2.hunger = 9; g.b.v1.stones = 0; g.b.v2.stones = 1; g.turn = 'o2';
  g.eggs.push({ id: 2, nest: 1, pos: [7, 1], alive: false, lastWarm: 0 });   // nest 0 has 1 live egg, nest 1 has 1 live and 1 broken
  const read = async view => { await page.evaluate(v => { document.querySelector('#board').innerHTML = ''; T3UI.after(v, null, document.querySelector('#board')); }, view);
    return page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#h3bar .bchip[data-b]')].map(c => [c.dataset.b, { food: c.querySelector('.csf b')?.textContent ?? null, low: !!c.querySelector('.csf.low'), eggs: c.querySelector('.cse b')?.textContent ?? null, stones: c.querySelector('.css b')?.textContent ?? null, none: !!c.querySelector('.css.none'), now: c.classList.contains('now'),
      fits: c.scrollWidth <= c.clientWidth + 1 && [...c.querySelectorAll('.cs')].every(e => { const a = e.getBoundingClientRect(), k = c.getBoundingClientRect(); return a.left >= k.left - 0.5 && a.right <= k.right + 0.5 && a.bottom <= k.bottom + 0.5; }) }]))); };
  for (const r of f.roles) {
    const v = f.view(r), bird = TTis(r);
    // what the phone is sent
    assert.equal(v.h3.birds.o1.food, 3, r + ': o1 food sent'); assert.equal(v.h3.birds.o2.food, 9, r + ': o2 food sent');
    assert.equal(v.h3.birds.v1.stones, 0, r + ': v1 stones sent'); assert.equal(v.h3.birds.v2.stones, 1, r + ': v2 stones sent');
    if (bird === 'o') { assert.equal(v.h3.birds.o1.nestEggs, 1, r + ': o1 nest eggs sent'); assert.equal(v.h3.birds.o2.nestEggs, 1, r + ': o2 nest eggs sent (the broken one is not counted)'); }
    else { assert.equal(v.h3.birds.o1.nestEggs, undefined, r + ': not told o1 nest eggs'); assert.equal(v.h3.birds.o2.nestEggs, undefined, r + ': not told o2 nest eggs'); }
    // what the chips show
    for (const th of ['bw', 'comic']) {
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), th);
      const c = await read(v), t = r + ' ' + th;
      assert.equal(c.o1.food, '3', t + ': o1 chip food'); assert.ok(c.o1.low, t + ': o1 food is marked low'); assert.equal(c.o2.food, '9', t + ': o2 chip food'); assert.ok(!c.o2.low, t + ': o2 food is not marked low');
      assert.equal(c.v1.stones, '0', t + ': v1 chip stones'); assert.ok(c.v1.none, t + ': v1 has no stone'); assert.equal(c.v2.stones, '1', t + ': v2 chip stones'); assert.ok(!c.v2.none, t + ': v2 holds a stone');
      assert.equal(c.o1.eggs, bird === 'o' ? '1' : null, t + ': o1 chip eggs'); assert.equal(c.o2.eggs, bird === 'o' ? '1' : null, t + ': o2 chip eggs');
      assert.equal(c.v1.food, null); assert.equal(c.o1.stones, null);
      assert.deepEqual(Object.keys(c).filter(k => c[k].now), ['o2'], t + ': only the bird whose turn it is has the turn chip');
      for (const k in c) assert.ok(c[k].fits, t + ': ' + k + ' numbers fit inside the chip');
      await page.locator('#h3bar').screenshot({ path: OUT + th + '-' + r + '.png' });
    }
  }
  // an out bird shows no numbers
  g.b.v1.out = true; g.b.v1.why = 'caught'; const o = await read(f.view('o1')); assert.equal(o.v1.stones, null, 'an out vulture shows no stones');
  console.log('e2e-chip-stats PASSED'); await browser.close(); process.exit(0);
  function TTis(r) { return r === 'hunter' ? 'h' : r[0]; }
})().catch(e => { console.error(e); process.exit(1); });
