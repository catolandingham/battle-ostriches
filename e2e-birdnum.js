// Header bird-card seat numbers (Brian, 2026-11-29, V4): the number sits fully inside the card,
// clear of the rounded corner, and does not overlap the bird, in Classic, Black and white, and Nature.
process.env.PORT = '4048'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000';
const assert = require('assert'), { webkit } = require('playwright-core');
const S = require('./server'), { make } = require('./tests/hunter-fixtures');

function pointInRoundedRect(x, y, L, T, R, B, rad, eps) {
  if (x < L - eps || x > R + eps || y < T - eps || y > B + eps) return false;
  const r = Math.max(0, rad);
  if (r <= 0) return true;
  const inCorner = (cx, cy) => {
    const dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy <= (r + eps) * (r + eps);
  };
  if (x < L + r && y < T + r) return inCorner(L + r, T + r);
  if (x > R - r && y < T + r) return inCorner(R - r, T + r);
  if (x < L + r && y > B - r) return inCorner(L + r, B - r);
  if (x > R - r && y > B - r) return inCorner(R - r, B - r);
  return true;
}

function rectInsideCard(chip, el, bw, radius, eps) {
  const L = chip.left + bw, T = chip.top + bw, R = chip.right - bw, B = chip.bottom - bw;
  const innerR = Math.max(0, radius - bw);
  const pts = [[el.left, el.top], [el.right, el.top], [el.left, el.bottom], [el.right, el.bottom]];
  return pts.every(([x, y]) => pointInRoundedRect(x, y, L, T, R, B, innerR, eps));
}

function overlap(a, b, eps) {
  return !(a.right <= b.left + eps || b.right <= a.left + eps || a.bottom <= b.top + eps || b.bottom <= a.top + eps);
}

(async () => {
  const browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await page.addInitScript(() => {
    for (const k of ['bo_tut_seen', 'bo_card_off', 'bo_tips_off', 'bo_muted', 'bo_hs_off']) localStorage.setItem(k, '1');
  });
  await page.goto('http://localhost:4048/');
  await page.evaluate(() => document.querySelectorAll('.screen').forEach(e => e.classList.add('hidden')));

  const { view } = make(S, '5p');
  await page.evaluate(v => {
    document.querySelector('#board').innerHTML = '';
    T3UI.after(v, null, document.querySelector('#board'));
  }, view('hunter'));

  for (const theme of ['classic', 'bw', 'nature']) {
    const chips = await page.evaluate(theme => {
      document.documentElement.setAttribute('data-theme', theme);
      const bar = document.getElementById('h3bar');
      return [...bar.querySelectorAll('.bchip')].map(chip => {
        const num = chip.querySelector('.cnum');
        const bird = chip.querySelector('.h3i');
        const cs = getComputedStyle(chip);
        return {
          id: chip.getAttribute('data-b') || (chip.classList.contains('hunter') ? 'hunter' : ''),
          hasNum: !!num,
          chip: chip.getBoundingClientRect().toJSON(),
          num: num ? num.getBoundingClientRect().toJSON() : null,
          bird: bird ? bird.getBoundingClientRect().toJSON() : null,
          birdW: bird ? bird.getBoundingClientRect().width : 0,
          bw: parseFloat(cs.borderTopWidth),
          radius: parseFloat(cs.borderTopLeftRadius)
        };
      });
    }, theme);

    const numbered = chips.filter(c => c.hasNum);
    assert.ok(numbered.length >= 4, theme + ': expected numbered bird cards, got ' + numbered.length);
    for (const c of numbered) {
      assert.ok(c.num && c.bird, theme + ' ' + c.id + ': missing number or bird');
      assert.ok(rectInsideCard(c.chip, c.num, c.bw, c.radius, 0.25),
        theme + ' ' + c.id + ': number is not fully inside the card');
      assert.ok(!overlap(c.num, c.bird, 0),
        theme + ' ' + c.id + ': number overlaps the bird');
      assert.ok(rectInsideCard(c.chip, c.bird, c.bw, c.radius, 0.25),
        theme + ' ' + c.id + ': bird is not fully inside the card');
    }
    const hunter = chips.find(c => c.id === 'hunter');
    assert.ok(hunter && !hunter.hasNum, theme + ': hunter card should have no seat number');
    assert.ok(Math.abs(hunter.birdW - 20) < 0.5, theme + ': unnumbered hunter bird should stay 20px, got ' + hunter.birdW);
    for (const c of numbered) {
      assert.ok(Math.abs(c.birdW - 18) < 0.5, theme + ' ' + c.id + ': numbered bird should be 18px, got ' + c.birdW);
    }
  }

  console.log('ok');
  await browser.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
