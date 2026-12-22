// "Game was reset" must hide the page behind it in every theme. In black and white the theme cleared its background,
// so the lobby's words showed through the box (Brian's phone, 2026-12-19). Screenshots in shots/gone/.
const { webkit, devices } = require('playwright-core');
const assert = require('assert'), fs = require('fs');
process.env.PORT = 3961; const server = require('./server.js');
const OUT = 'shots/gone/'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await webkit.launch(); const U = 'http://localhost:3961/';
  const list = (fs.readFileSync('public/theme.js', 'utf8').match(/T=\[([^\]]*)\]/) || [0, "'bw'"])[1].split(',').map(x => x.replace(/['"\s]/g, '')).filter(Boolean);
  assert.ok(list.includes('bw'), 'the theme list was read');
  for (const th of list) {
    const c = await b.newContext({ ...devices['iPhone 13'] }); const p = await c.newPage();
    await p.addInitScript(t => { localStorage.setItem('bo_bw_default', '1'); localStorage.setItem('bo_theme', t); }, th);
    await p.goto(U); await p.evaluate(() => localStorage.setItem('bo_me', JSON.stringify({ code: 'QQQQ', token: 'gone', role: 'blue' })));
    await p.goto(U + '?room=QQQQ'); await p.waitForSelector('#gone', { timeout: 8000 });
    assert.equal(await p.evaluate(() => document.documentElement.getAttribute('data-theme')), th, 'theme ' + th + ' is on');
    const r = await p.evaluate(() => { const alpha = e => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || []; return m.length < 4 ? 1 : +m[3]; };
      const g = document.getElementById('gone'), box = g.querySelector('.gbox'), gr = g.getBoundingClientRect(), br = box.getBoundingClientRect();
      // what is on top at points inside the box and at the lobby's own lines: it must be the reset sheet, not the lobby
      const pts = [[br.left + 30, br.top + 30], [br.left + br.width / 2, br.top + br.height / 2]];
      return { sheet: alpha(g), box: alpha(box), covers: gr.width >= innerWidth && gr.height >= innerHeight, top: pts.map(q => { const e = document.elementFromPoint(q[0], q[1]); return !!(e && e.closest('#gone')); }) }; });
    assert.ok(r.box === 1, th + ': the box is solid (got ' + r.box + ')');
    assert.ok(r.sheet >= 0.9, th + ': the sheet behind the box hides the page (got ' + r.sheet + ')');
    assert.ok(r.covers, th + ': the sheet covers the whole screen'); assert.ok(r.top.every(Boolean), th + ': nothing behind is on top');
    await p.screenshot({ path: OUT + th + '.jpg', type: 'jpeg', quality: 85 }); await c.close();
  }
  console.log('e2e-gone-solid PASSED (' + list.join(', ') + ')'); await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
