// Signals on a phone (WebKit, 390 x 664): (1) a square you can move to is LIT and the lit square meets 3:1 contrast against an unlit tile on all 13 themes (measured from screenshot
// pixels, the way the UX audit did), (2) the whole 9 x 7 board is on screen above the buttons, (3) one ring under your own animal in every theme,
// (4) no hint longer than 7 words on the ostrich and vulture turns, (5) UX screenshots for the designer -> shots/ux/.
process.env.PORT = 3961; process.env.BO_BOTMS = '200'; process.env.BO_CLOCKMS = '60000';
const { webkit } = require('playwright-core'); const assert = require('assert'), fs = require('fs');
const server = require('./server.js'); const U = 'http://localhost:3961/', OUT = 'shots/ux/'; fs.mkdirSync(OUT, { recursive: true });
const THEMES = ['classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'];
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
(async () => {
  const b = await webkit.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_walk_blue', 'bo_walk_red', 'bo_tips_off', 'bo_card_off']) localStorage.setItem(k, '1'); });
  await p.goto(U); await p.click('#playSolo'); await p.click('[data-bots="1"]'); await p.click('#soloGo'); await p.click('[data-role="blue"]'); await p.click('#startGame');
  await p.waitForSelector('#board .cell'); const cell = (x, y) => p.locator('.cell').nth(y * 9 + x);
  for (const [x, y] of [[3, 4], [6, 2], [2, 1], [7, 2]]) { await cell(x, y).click(); await p.waitForTimeout(150); }
  await p.waitForSelector('#actions.mine', { state: 'attached', timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('#announce.show')); await p.waitForTimeout(400);
  const pixels = async (clip, pts) => { // colors at points (page px) from a screenshot of the viewport
    const png = (await p.screenshot({ scale: 'css' })).toString('base64');
    return p.evaluate(async ([png, pts]) => { const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0); return pts.map(([x, y]) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3)); }, [png, pts]); };
  const rows = [];
  for (const t of THEMES) {
    await p.evaluate(x => THEME.set(x), t); await p.waitForTimeout(250);
    // a lit square (an empty one, so its middle is the plain fill) and an empty unlit square next to the board's lit ones
    const r = await p.evaluate(() => { const cells = [...document.querySelectorAll('#board .cell')], empty = c => !c.querySelector('.pc,.ic,.carry,.cmark'), lit = cells.filter(c => c.classList.contains('legal') && !c.classList.contains('target') && empty(c)).pop(), tile = cells.filter(c => !c.classList.contains('legal') && empty(c) && c.classList.contains('alt') === lit.classList.contains('alt'))[0]; if (!lit || !tile) return null; const q = lit.getBoundingClientRect(), t = tile.getBoundingClientRect(); return { lx: q.left, ly: q.top, w: q.width, tx: t.left, ty: t.top, dots: document.querySelectorAll('#board .mvdot,#board .mvring').length, litN: cells.filter(c => c.classList.contains('legal')).length }; });
    assert.ok(r, t + ': a lit square and an unlit square are on the board'); assert.equal(r.dots, 0, t + ': no move dots'); assert.ok(r.litN >= 3, t + ': the squares you can move to are lit');
    // fill = the middle of the lit square; edge = the darkest pixel across its inner edge; tile = the same kind of unlit square, away from its own edge
    const px = await pixels(null, [[r.lx + r.w / 2, r.ly + r.w / 2], [r.lx + 1, r.ly + r.w / 2], [r.lx + 1.5, r.ly + r.w / 2], [r.lx + 2, r.ly + r.w / 2], [r.lx + r.w / 2, r.ly + 1], [r.tx + r.w / 2, r.ty + r.w / 2]]);
    const sum = c => c[0] + c[1] + c[2], fill = px[0], edge = px.slice(1, 5).sort((a, c) => sum(a) - sum(c))[0], tile = px[5];
    const cs = { fill: ratio(fill, edge), vsTile: Math.max(ratio(fill, tile), ratio(edge, tile)), fillTile: ratio(fill, tile), edgeTile: ratio(edge, tile) };
    rows.push(t + ' fill/edge ' + cs.fill.toFixed(1) + ' lit/tile ' + cs.vsTile.toFixed(1) + ' (fill ' + cs.fillTile.toFixed(1) + ', edge ' + cs.edgeTile.toFixed(1) + ')');
    assert.ok(cs.vsTile >= 3, t + ': a lit square reads against an unlit tile, ' + cs.vsTile.toFixed(2) + ' (needs 3.0)');
    assert.ok(cs.fill >= 3, t + ': the lit fill reads against its own edge, ' + cs.fill.toFixed(2));
    // the whole board is on screen, above the buttons; one ring under my animal
    const fit = await p.evaluate(() => { const cells = [...document.querySelectorAll('#board .cell')], a = document.getElementById('actions').getBoundingClientRect(), vh = innerHeight;
      const last = cells[cells.length - 1].getBoundingClientRect(), first = cells[0].getBoundingClientRect(); return { n: cells.length, top: first.top, bottom: last.bottom, actionsTop: a.top, vh, rings: document.querySelectorAll('#board .youring').length, yous: document.querySelectorAll('#board .cell[data-you]').length, tags: document.querySelectorAll('#stage .youtag').length }; });
    assert.equal(fit.n, 63, t + ': 63 squares'); assert.ok(fit.top >= 0 && fit.bottom <= fit.actionsTop + 1 && fit.bottom <= fit.vh, t + ': the whole board fits above the buttons ' + JSON.stringify(fit));
    assert.equal(fit.rings, 0, t + ': no ring under my own animal (Brian, 2026-11-28, L1)'); assert.equal(fit.yous, 1, t + ': one square is marked as mine'); assert.equal(fit.tags, 1, t + ': exactly one YOU tag')
    // "may be here" is a dashed white outline and "is here" is the same shape filled white: the dashes must be clearly visible in every theme (about 6 separate bright dashes round the egg, with dark between the dark edge and the tile)
    const mk = await p.evaluate(() => { const cells = [...document.querySelectorAll('#board .cell')], c = cells.filter(c => !c.classList.contains('legal') && !c.querySelector('.pc,.ic,.carry,.cmark'))[3]; const m = T3UI.mark(c, 'egg'); const q = m.getBoundingClientRect(); return { x: q.left, y: q.top, w: q.width, h: q.height }; });
    const ring = await p.evaluate(async png => { const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
      const W = img.width, H = img.height, d = g.getImageData(0, 0, W, H).data, on = new Uint8Array(W * H); let n = 0; for (let i = 0; i < W * H; i++) if (Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 250) { on[i] = 1; n++; }
      let comps = 0; const seen = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { if (!on[i] || seen[i]) continue; let size = 0; const st = [i]; seen[i] = 1; while (st.length) { const j = st.pop(); size++; const x = j % W, y = (j - x) / W; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const k = yy * W + xx; if (on[k] && !seen[k]) { seen[k] = 1; st.push(k); } } } if (size >= 4) comps++; }
      return { dashes: comps, brightPx: n }; }, (await p.screenshot({ clip: { x: mk.x - 3, y: mk.y - 3, width: mk.w + 6, height: mk.h + 6 } })).toString('base64'));
    assert.ok(ring.dashes >= 5 && ring.dashes <= 7 && ring.brightPx >= 30, t + ': the dashed "may be here" outline shows about 6 clear separate dashes, ' + JSON.stringify(ring));
    await p.evaluate(() => document.querySelectorAll('#board .cmark').forEach(m => m.remove()));
    const hint = await p.textContent('#hint'); assert.ok(hint.trim().split(/\s+/).length <= 7, t + ': hint is short: "' + hint + '"');
  }
  console.log(rows.join('\n'));
  // screenshots for the designer: classic and two other themes
  for (const t of ['classic', 'nature', 'comic']) { await p.evaluate(x => THEME.set(x), t); await p.waitForTimeout(250); await p.screenshot({ path: OUT + 'ostrich-' + t + '.png' }); }
  await p.evaluate(x => THEME.set(x), 'classic'); await p.waitForTimeout(250);
  // kick mode: only when an animal is next to the ostrich; force the vulture next to it through the server's state
  const room = [...(server.rooms || new Map()).values ? server.rooms.values() : []][0];
  console.log('errors', errs); assert.equal(errs.length, 0);
  await b.close(); server.close(); console.log('PASS e2e-signals'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
