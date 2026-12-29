// The outline around the egg you stand on goes all the way around the square, in every theme (Brian, 2026-11-29).
// Checks the SVG stroke covers the full path, and samples pixels on all four edges (interior square, board-edge square,
// sitting, and a cooler egg). Pictures go to shots/you-outline/.
process.env.PORT = 4318;
process.env.BO_NOSTORE = '1';
process.env.BO_BOTMS = '900000';
process.env.BO_CLOCKMS = '900000';
const { webkit } = require('playwright-core');
const assert = require('assert');
const fs = require('fs');
const S = require('./server.js');
const B = require('./game.js');
const U = 'http://localhost:4318/';
const OUT = 'shots/you-outline/';
fs.mkdirSync(OUT, { recursive: true });
const THEMES = ['classic', 'bw', 'nature', 'neon'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function prep(room) {
  clearTimeout(room.aiT); room.aiT = 1;
  const g = room.g;
  g.eggs = [];
  g.phase = 'setupEggs';
  for (const q of [[2, 1], [6, 1], [2, 5]]) {
    if (!B.placeEgg(g, q)) throw new Error('placeEgg failed at ' + q);
  }
  if (!B.placeOstrich(g, [2, 1])) throw new Error('placeOstrich failed');
  g.phase = 'play'; g.round = 2; g.turn = 'blue'; g.hungerLeft = 10; g.vulture = [7, 5];
  g.sitting = false; g.sitRun = 0; g.carrying = null; g.winner = null;
  return g;
}

function sitAt(g, room, pos, lastWarmOffset) {
  const e = g.eggs[0];
  e.pos = pos.slice(); e.alive = true;
  g.ostrich = pos.slice();
  g.carrying = null; g.winner = null; g.phase = 'play';
  g.round = 2; g.turn = 'blue'; g.sitting = false; g.sitRun = 0; g.hungerLeft = 10;
  g.vulture = (pos[0] === 7 && pos[1] === 5) ? [5, 3] : [7, 5];
  if (!B.ostrichSit(g)) throw new Error('sit failed at ' + pos);
  if (lastWarmOffset != null) e.lastWarm = g.round - lastWarmOffset;
  S.broadcast(room);
}

function dashCovers(rect) {
  const pl = +(rect.pathLength || 100);
  const dash = (rect.computedDash || rect.dash || '').trim();
  if (!dash || dash === 'none') return true;
  const first = parseFloat(dash);
  return Number.isFinite(first) && first + 0.05 >= pl;
}

function isOutline(rgb, theme) {
  const [r, g, b] = rgb;
  if (theme === 'bw') return Math.max(r, g, b) < 110;
  // warmth ring: red to orange (full red ~232,56,47; mid ~255,154,46)
  return r > 150 && r > g + 20 && r > b + 20;
}

(async () => {
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.addInitScript(require('./tests/hold-timers.js'));
  await p.addInitScript(() => {
    for (const k of ['bo_hs_off', 'bo_tut_seen', 'bo_card_off', 'bo_walk_blue', 'bo_walk_red', 'bo_walk_hunter', 'bo_tips_off']) localStorage.setItem(k, '1');
    localStorage.setItem('bo_hints', 'off');
    localStorage.setItem('bo_theme', 'classic');
  });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(U);
  await p.evaluate(() => UI.open({ t: 'create', ai: 'normal', role: 'blue' }));
  await p.waitForSelector('#board .cell', { timeout: 15000 });
  const room = [...S.rooms.values()].filter(r => r.g && !r.three && !r.hunt && !r.team).pop();
  assert.ok(room, 'no 2-player room');
  const g = prep(room);
  S.broadcast(room);
  await p.waitForFunction(() => { const s = UI._S(); return s && s.phase === 'play' && s.myTurn && s.can && s.can.sit; }, null, { timeout: 10000 });

  const scenes = [
    { name: 'sit', pos: [2, 1], offset: null },          // just sat: coldIn 14
    { name: 'edge', pos: [0, 0], offset: null },         // top-left board edge
    { name: 'edgebottom', pos: [8, 6], offset: null },   // bottom-right board edge
    { name: 'cool', pos: [2, 1], offset: 7 }             // colder egg, still a full outline
  ];

  const pixels = async (png, pts) => p.evaluate(async ([b64, pts]) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return pts.map(([x, y]) => {
      const xi = Math.max(0, Math.min(img.width - 1, Math.round(x)));
      const yi = Math.max(0, Math.min(img.height - 1, Math.round(y)));
      return [...g.getImageData(xi, yi, 1, 1).data].slice(0, 3);
    });
  }, [png, pts]);

  const inspect = () => p.evaluate(() => {
    const cell = document.querySelector('#board .cell[data-you]') || document.querySelector('#board .cell.sat');
    const wring = cell && cell.querySelector('.wring.sq');
    const box = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    const rects = wring ? [...wring.querySelectorAll('rect')].map(r => ({
      dash: r.getAttribute('stroke-dasharray'),
      pathLength: r.getAttribute('pathLength'),
      stroke: r.getAttribute('stroke'),
      computedDash: getComputedStyle(r).strokeDasharray,
      computedStroke: getComputedStyle(r).stroke
    })) : [];
    return {
      overflow: cell ? getComputedStyle(cell).overflow : null,
      cell: box(cell),
      wring: box(wring),
      rects,
      wnum: (cell && cell.querySelector('.wnum') || {}).textContent || null,
      sat: !!(cell && cell.classList.contains('sat'))
    };
  });

  for (const scene of scenes) {
    sitAt(g, room, scene.pos, scene.offset);
    await p.waitForFunction(pos => {
      const s = UI._S();
      return s && s.ostrich && s.ostrich[0] === pos[0] && s.ostrich[1] === pos[1] && document.querySelector('#board .cell.sat .wring.sq');
    }, scene.pos, { timeout: 8000 });
    await sleep(250);
    for (const theme of THEMES) {
      await p.evaluate(t => THEME.set(t), theme);
      await sleep(200);
      // The message lines above the board change on timers, and a line of another height moves the board. A slow machine could have
      // that happen between measuring the square and photographing it, so the timers are held until the photo is taken.
      // Then it waits until the square has been in the same place for three frames running. (The wait asks again every frame, and it
      // takes a promise for a yes, so the count is kept on the page and the answer is a plain true or false.)
      await p.evaluate(() => { window.__holdTimers(); window.__still = { at: '', n: 0 }; });
      await p.waitForFunction(() => {
        const el = document.querySelector('#board .cell.sat'), s = window.__still;
        if (!el) return true; // the check below says the square is missing
        const at = JSON.stringify(el.getBoundingClientRect());
        s.n = at === s.at ? s.n + 1 : 0; s.at = at;
        return s.n >= 2;
      }, null, { timeout: 8000 });
      const info = await inspect();
      const label = scene.name + ' ' + theme;
      assert.ok(info.sat && info.wring && info.rects.length >= 2, label + ': missing the square outline ' + JSON.stringify(info));
      const colored = info.rects[info.rects.length - 1];
      assert.ok(dashCovers(colored), label + ': outline stroke is not complete ' + JSON.stringify(colored));
      const w = info.wring, c0 = info.cell;
      assert.ok(w.l < c0.l - 1 && w.t < c0.t - 1 && w.r > c0.r + 1 && w.b > c0.b + 1,
        label + ': outline SVG does not extend past the cell on all four sides (so a corner can get clipped) ' + JSON.stringify({ cell: c0, wring: w, overflow: info.overflow }));
      assert.ok(info.overflow === 'visible', label + ': cell overflow is ' + info.overflow + ' (would clip the outline)');
      const shot = OUT + scene.name + '-' + theme + '.png';
      await p.screenshot({ path: shot, animations: 'disabled' });
      assert.deepStrictEqual((await inspect()).cell, info.cell, label + ': the square moved while it was photographed');
      await p.evaluate(() => window.__releaseTimers());
      const png = fs.readFileSync(shot).toString('base64');
      const dpr = 2, c = info.cell;
      // Sample just inside each edge, including near both ends (the old gap was the top-left corner).
      // The YOU tag overlaps the top by about 1px, so the top sample sits a little deeper.
      // Sample a short band just inside each edge, including near both ends (the old gap was the top-left corner).
      // The YOU tag overlaps the top by about 1px, so the top band starts a little deeper. Several depths so a thin stroke still counts.
      const along = [0.10, 0.22, 0.50, 0.78, 0.90];
      const depths = { top: [2.0, 2.8, 3.6, 4.6], right: [1.2, 2.0, 2.8, 3.8], bottom: [1.2, 2.0, 2.8, 3.8], left: [1.2, 2.0, 2.8, 3.8] };
      const sides = { top: [], right: [], bottom: [], left: [] };
      for (const t of along) {
        for (const d of depths.top) sides.top.push([c.l + c.w * t, c.t + d]);
        for (const d of depths.right) sides.right.push([c.r - d, c.t + c.h * t]);
        for (const d of depths.bottom) sides.bottom.push([c.l + c.w * t, c.b - d]);
        for (const d of depths.left) sides.left.push([c.l + d, c.t + c.h * t]);
      }
      const flat = [...sides.top, ...sides.right, ...sides.bottom, ...sides.left].map(([x, y]) => [x * dpr, y * dpr]);
      const cols = await pixels(png, flat);
      let i = 0;
      const band = depths.top.length; // same length on every side
      for (const side of ['top', 'right', 'bottom', 'left']) {
        const n = sides[side].length, got = cols.slice(i, i + n); i += n;
        // one "station" along the edge is a hit if any depth in its band is outline-colored
        const stations = [];
        for (let s = 0; s < along.length; s++) stations.push(got.slice(s * band, (s + 1) * band));
        const hitAt = stations.map(bandCols => bandCols.some(rgb => isOutline(rgb, theme)));
        const hits = hitAt.filter(Boolean).length;
        // Mid-edge can sit under the animal (especially Nature sprites). The corners of every side must still show.
        assert.ok(hitAt[0] || hitAt[1], label + ' ' + side + ' start (near the corner) has no outline ' + JSON.stringify(stations[0].concat(stations[1])));
        assert.ok(hitAt[hitAt.length - 1] || hitAt[hitAt.length - 2], label + ' ' + side + ' end (near the corner) has no outline ' + JSON.stringify(stations.at(-2).concat(stations.at(-1))));
        assert.ok(hits >= 2, label + ' ' + side + ' edge of the outline is missing (hits ' + hits + '/' + stations.length + ' ' + JSON.stringify(stations) + ')');
      }
      // All four corners, including the bottom right, must show a similar amount of outline.
      // A clip at the bottom-right used to leave that corner thinner or open.
      const cornerNames = ['tl', 'tr', 'bl', 'br'];
      const cornerOrigins = {
        tl: [c.l, c.t],
        tr: [c.r, c.t],
        bl: [c.l, c.b],
        br: [c.r, c.b]
      };
      const cornerPts = [];
      const offsets = [-2, -0.5, 1, 2.2, 3.4, 4.8]; // css px, just outside and just inside the corner
      for (const name of cornerNames) {
        const [ox, oy] = cornerOrigins[name];
        const sx = name.includes('r') ? -1 : 1, sy = name.includes('b') ? -1 : 1;
        for (const dx of offsets) for (const dy of offsets) cornerPts.push([ox + sx * dx, oy + sy * dy]);
      }
      const cornerCols = await pixels(png, cornerPts.map(([x, y]) => [x * dpr, y * dpr]));
      const per = offsets.length * offsets.length;
      const counts = {};
      cornerNames.forEach((name, i) => {
        const got = cornerCols.slice(i * per, (i + 1) * per);
        counts[name] = got.filter(rgb => isOutline(rgb, theme)).length;
      });
      for (const name of cornerNames) {
        assert.ok(counts[name] >= 4, label + ' ' + name + ' corner of the outline is missing or clipped (hits ' + counts[name] + '/' + per + ' ' + JSON.stringify(counts) + ')');
      }
      const fewest = Math.min(counts.tl, counts.tr, counts.bl);
      assert.ok(counts.br >= Math.max(4, Math.floor(fewest * 0.65)), label + ' bottom-right corner is thinner than the others (clipped?) ' + JSON.stringify(counts));
    }
  }

  assert.equal(errs.length, 0, 'page errors: ' + errs.join(' | '));
  await browser.close(); S.close();
  console.log('PASS e2e-you-outline.js');
  process.exit(0);
})().catch(e => { console.error(e); try { S.close(); } catch (x) {} process.exit(1); });
