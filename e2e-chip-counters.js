// Each animal's own numbers sit on its chip, with its hearts (Brian, 2026-12-23): an ostrich's food and eggs, a vulture's stones. The top bar keeps the round count and the buttons.
// Every game kind, two players included, from every seat, read off the real drawn boxes at 390x844. Your own chip has a frame round it on every turn. Then real moves (a stone picked up, thrown, an egg lost, a leaf eaten), a knock-out, a faded chip,
// low food, every theme, 390x650, a phone zoomed in to 150%, and the hint cards.
process.env.PORT = '4952'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const assert = require('assert'), { webkit } = require('playwright-core'), { S, open, push, CREATE } = require('./tests/chip-games');
const { measure, drawn, phones, pool, THEMES: BOARD_THEMES, SIZES, SEATS } = require('./tests/board-sizes');
const THEMES = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'];
const MIN = 13;
const isO = r => r === 'blue' || r[0] === 'o', isBird = r => /^(blue|red|o\d|v\d)$/.test(r);
// what each chip must say, straight from the server's game
function truth(g) {
  const out = {};
  if (g.team) for (const s of ['o1', 'o2']) out[s] = { food: String(g.b[s].hunger), eggs: g.eggs.filter(e => e.nest === g.b[s].nest && e.alive).length + '/2', stones: null };
  if (g.team) for (const s of ['v1', 'v2']) out[s] = { food: null, eggs: null, stones: g.b[s].stones + '/1' };
  if (!g.team) { out.blue = { food: String(g.hungerLeft), eggs: g.eggs.filter(e => e.alive).length + '/3', stones: null }; out.red = { food: null, eggs: null, stones: g.stones + '/1' }; }
  return out;
}
// a count that is still holding its old number for a moment is not read (the real-moves part checks that moment)
const read = async p => { await p.waitForFunction(() => !document.querySelector('.fxheld')); return p.evaluate(boxes); };
const boxes = () => {
  const box = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const words = e => { const g = document.createRange(); g.selectNodeContents(e); return box(g); };
  const rgb = s => (s.match(/[\d.]+/g) || []).map(Number), lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const shown = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const chips = [...document.querySelectorAll('#h3bar .bchip')].map(c => {
    const parts = [], add = (n, e, b) => { if (shown(e)) parts.push({ n, ...(b || box(e)) }); };
    add('animal', c.querySelector('.h3i')); add('seat number', c.querySelector('.cnum'), c.querySelector('.cnum') && words(c.querySelector('.cnum')));
    c.querySelectorAll('.heart').forEach((h, i) => add('heart ' + i, h)); if (c.querySelector('.claws')) add('claws', c.querySelector('.claws'));
    const nums = {}; const bg = rgb(getComputedStyle(c).backgroundColor);
    for (const [k, s] of [['food', '.hh'], ['stones', '.hs'], ['eggs', '.he']]) {
      const e = c.querySelector(s), b = e && e.querySelector('b'), v = e && e.querySelector('svg.leaf-front, svg:not(.leaf-back)'); nums[k] = shown(e) ? b.textContent.trim() : null; if (!shown(e)) continue;
      add(k + ' icon', v); add(k + ' number', b, words(b)); if (shown(e.querySelector('.hbar'))) add('food bar', e.querySelector('.hbar'));
      const own = rgb(getComputedStyle(e).backgroundColor), cs = getComputedStyle(b);
      nums[k + 'At'] = { font: parseFloat(cs.fontSize), icon: box(v).h, low: e.classList.contains('low'), empty: e.classList.contains('empty'), ate: e.classList.contains('ate'), tip: e.dataset.tip || '', ratio: ratio(rgb(cs.color), own.length > 3 && own[3] === 0 ? bg : own), fill: cs.webkitTextFillColor === cs.color };
    }
    const ko = c.querySelector('.ko');
    const cc = getComputedStyle(c), fr = c.classList.contains('me') ? { w: parseFloat(cc.outlineStyle === 'none' ? 0 : cc.outlineWidth), off: parseFloat(cc.outlineOffset) || 0, color: cc.outlineColor, edge: +((/(?:^|, )rgb\(17, 17, 17\) 0px 0px 0px (\d)px/.exec(cc.boxShadow) || [0, 0])[1]) } : null;
    return { me: fr, b: c.dataset.b || 'hunter', now: c.classList.contains('now'), out: c.classList.contains('out'), faded: c.classList.contains('dontcount'), scratches: !!c.querySelector('.hx'), lum: lum(bg), box: box(c), inner: { l: box(c).l + c.clientLeft, r: box(c).r - c.clientLeft, t: box(c).t + c.clientTop, b: box(c).b - c.clientTop }, parts, nums, ko: ko ? box(ko) : null };
  });
  const bar = document.getElementById('h3bar'), st = document.getElementById('stats'), hud = document.getElementById('hud');
  const s = UI._S(), clk = document.getElementById('clock3'), clip = bar && getComputedStyle(bar).overflow !== 'visible';
  return { bw: document.documentElement.dataset.theme === 'bw', seat: s.h3 ? s.h3.mySeat || s.role : s.role, clip, clock: shown(clk) ? box(clk) : null, inBar: !!bar && !!bar.closest('#hud'), beside: [words(document.querySelector('#hud .ctr')), ...[...document.querySelectorAll('#hud #turnTag, #hud button')].filter(e => shown(e) && box(e).w > 2).map(box)], chips, bar: bar ? box(bar) : null, top: { text: shown(st) ? st.textContent.trim() : '', icons: shown(st) ? st.querySelectorAll('svg').length : 0, round: document.getElementById('roundsLeft').textContent, hud: box(hud), hudText: hud.innerText }, board: box(document.getElementById('board')), vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth };
};
const hit = (a, b) => a.l < b.r - 0.25 && a.r > b.l + 0.25 && a.t < b.b - 0.25 && a.b > b.t + 0.25;
function checkChips(m, g, t, o = {}) {
  const want = truth(g);
  assert.equal(m.top.text, '', t + ': the top bar no longer shows the numbers, got ' + m.top.text); assert.equal(m.top.icons, 0, t + ': no counter icons in the top bar'); assert.match(m.top.round, /^\d+ of 30$/, t + ': the top bar keeps the round');
  for (const s of Object.keys(want)) {
    const c = m.chips.find(x => x.b === s); assert.ok(c, t + ': ' + s + ' has a chip');
    for (const k of ['food', 'eggs', 'stones']) if (!(o.skip || []).includes(s + ' ' + k)) assert.equal(c.nums[k], want[s][k], t + ': ' + s + ' chip ' + k);
  }
  for (const c of m.chips) {
    if (!isBird(c.b)) assert.ok(!c.nums.food && !c.nums.eggs && !c.nums.stones, t + ': the hunter chip has no counters');
    for (const p of c.parts) assert.ok(p.l >= c.inner.l - 0.25 && p.r <= c.inner.r + 0.25 && p.t >= c.inner.t - 0.25 && p.b <= c.inner.b + 0.25, t + ': ' + c.b + ' ' + p.n + ' sticks out of its chip ' + JSON.stringify([p, c.inner]));
    for (let i = 0; i < c.parts.length; i++) for (let j = i + 1; j < c.parts.length; j++) assert.ok(!hit(c.parts[i], c.parts[j]), t + ': ' + c.b + ' ' + c.parts[i].n + ' overlaps ' + c.parts[j].n + ' ' + JSON.stringify([c.parts[i], c.parts[j]]));
    if (c.ko) for (const p of c.parts) if (/icon|number|bar/.test(p.n) && p.n !== 'seat number') assert.ok(!hit(c.ko, p), t + ': ' + c.b + ' OUT covers the ' + p.n);
    for (const k of ['food', 'eggs', 'stones']) { const a = c.nums[k + 'At']; if (!a) continue;
      assert.ok(a.font >= MIN, t + ': ' + c.b + ' ' + k + ' number is ' + a.font + 'px'); assert.ok(a.icon >= MIN, t + ': ' + c.b + ' ' + k + ' icon is ' + a.icon + 'px');
      assert.ok(a.ratio >= 4.5 && a.fill, t + ': ' + c.b + ' ' + k + ' number contrast ' + a.ratio.toFixed(2)); if (k !== 'eggs') assert.ok(a.tip, t + ': ' + c.b + ' ' + k + ' keeps its tooltip'); }
    assert.ok(c.box.l >= -0.5 && c.box.r <= m.vw + 0.5, t + ': ' + c.b + ' chip is on screen'); assert.ok(c.box.b <= m.bar.b + 0.5 && c.box.l >= m.bar.l - 0.5 && c.box.r <= m.bar.r + 0.5, t + ': ' + c.b + ' chip is not cut off by its row');
  }
  // your own chip: framed on every turn, the whole frame drawn, touching nothing; a dark edge keeps the yellow one visible on a yellow page
  assert.deepEqual(m.chips.filter(c => c.me).map(c => c.b), [m.seat], t + ': the frame is on your own chip, and only there');
  { const c = m.chips.find(c => c.me), x = c.me.edge || c.me.w + c.me.off, near = m.bw ? 2 : 1, R = { l: c.box.l - x, r: c.box.r + x, t: c.box.t - x, b: c.box.b + x };
    assert.ok(c.me.w >= 2 && (c.me.edge || c.me.color === 'rgb(0, 0, 0)' || c.me.color === 'rgb(17, 17, 17)'), t + ': frame ' + JSON.stringify(c.me)); assert.ok(!m.clip && R.l >= 0 && R.r <= m.vw, t + ': the whole frame shows');
    const G = { l: R.l - near, r: R.r + near, t: R.t - near, b: R.b + near };   // clear space round the frame: 2px in Black and white
    for (const q of m.chips) if (q !== c) assert.ok(!hit(G, q.box), t + ': your frame is too close to the ' + q.b + ' chip ' + JSON.stringify([R, q.box])); if (m.clock) assert.ok(!hit(G, m.clock), t + ': your frame is too close to the clock ' + JSON.stringify([R, m.clock]));
    if (m.inBar) { const h = m.top.hud; assert.ok(G.l >= h.l && G.r <= h.r && G.t >= h.t && G.b <= h.b, t + ': your frame is inside the top bar'); for (const q of m.beside) assert.ok(!hit(R, q), t + ': your frame runs over the round count or a button ' + JSON.stringify([R, q])); } else assert.ok(!hit(G, m.top.hud), t + ': your frame is too close to the top bar ' + JSON.stringify([R, m.top.hud])); }
  for (let i = 0; i < m.chips.length; i++) for (let j = i + 1; j < m.chips.length; j++) assert.ok(!hit(m.chips[i].box, m.chips[j].box), t + ': chips overlap');
  assert.ok(m.chips.every(c => Math.abs(c.box.t - m.chips[0].box.t) < 1), t + ': all chips in one row');
  assert.ok(m.scrollW <= m.vw + 1, t + ': page is not wider than the phone');
  if (!o.scroll) assert.ok(m.board.l >= -0.5 && m.board.b <= m.vh + 0.5, t + ': the whole board is on screen');
}
// the chips have finished changing: every food number shown is the game's (it counts up to a new value), no count is held back, and nothing on them is still animating once
const still = (p, g) => p.waitForFunction(want => Object.entries(want).every(([id, n]) => { const e = document.querySelector('#h3bar .bchip[data-b="' + id + '"] .hh b'); return !e || !e.getClientRects().length || e.textContent.trim() === n; })
  && !document.querySelector('.fxheld') && !document.getAnimations().some(a => a.effect && a.effect.target && a.effect.target.closest('#h3bar') && a.effect.getComputedTiming().endTime !== Infinity && a.playState === 'running'),
  Object.fromEntries(Object.entries(truth(g)).filter(([, c]) => c.food !== null).map(([id, c]) => [id, c.food])), { timeout: 20000 });
(async () => {
  const b = await webkit.launch(), errs = [];
  const only = process.env.ONLY, part = async (name, f) => { if (only && !name.includes(only)) return; const t0 = Date.now(); await f(); console.log('ok ' + name + ' (' + Math.round((Date.now() - t0) / 1000) + 's)'); };
  const done = async p => { errs.push(...p.errs); await p.context().close(); };

  // the low-food patch on one chip, from computed colours
  const look = (p, id) => p.evaluate(id => {
    const rgb = s => (s.match(/[\d.]+/g) || []).map(Number), lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const c = document.querySelector('#h3bar .bchip[data-b="' + id + '"]'), h = c.querySelector('.hh'), cs = getComputedStyle(h), n = getComputedStyle(h.querySelector('b')), bg = rgb(cs.backgroundColor), chip = rgb(getComputedStyle(c).backgroundColor), r = h.getBoundingClientRect(), sp = +((/0px 0px 0px ([\d.]+)px/.exec(cs.boxShadow) || [0, 0])[1]), q = c.getBoundingClientRect();
    const filled = bg.length === 3 || bg[3] === 1, R = { l: r.left - sp, r: r.right + sp, t: r.top - sp, b: r.bottom + sp }, over = [...c.querySelectorAll('.h3i, .heart, .he svg, .he b')].filter(e => { const k = e.getBoundingClientRect(); return k.left < R.r - .3 && k.right > R.l + .3 && k.top < R.b - .3 && k.bottom > R.t + .3; }).map(e => e.className.baseVal || e.className || e.tagName);
    const size = () => [c, h].map(e => { const k = e.getBoundingClientRect(); return k.width.toFixed(1) + 'x' + k.height.toFixed(1); }).join(' ');
    let op = 1; for (let e = h; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    return { filled, op, patch: filled ? ratio(bg, chip) : 0, num: filled ? ratio(rgb(n.webkitTextFillColor), bg) : 0, font: parseFloat(n.fontSize), size: size(), plain: (() => { const on = h.classList.contains('low'); h.classList.remove('low'); const z = size(); h.classList.toggle('low', on); return z; })(), inside: R.l >= q.left + c.clientLeft - .3 && R.r <= q.right - c.clientLeft + .3 && R.t >= q.top + c.clientTop - .3 && R.b <= q.bottom - c.clientTop + .3, over,
      pulse: cs.animationName === 'none' ? null : [cs.animationDuration, cs.animationTimingFunction, cs.animationIterationCount, cs.animationDirection, ...h.getAnimations().slice(0, 1).map(a => a.playState), h.getAnimations().some(a => a.effect.getKeyframes().some(k => k.filter && k.filter !== 'none'))].join(' ') };
  }, id);

  await part('every game kind, every seat', async () => {
    for (const mode of Object.keys(CREATE)) for (const seat of CREATE[mode].all) {
      const { p, room, g } = await open(b, mode, seat), birds = mode[0] !== '4' && mode[0] !== '5' ? ['red', 'blue'] : ['v1', 'o1', 'v2', 'o2'];
      for (const turn of birds) {
        await push(p, room, g => { g.round++; g.turn = turn; }); const m = await read(p); checkChips(m, g, mode + ' ' + seat + ' on ' + turn + "'s turn");
        assert.deepEqual(m.chips.filter(c => c.now).map(c => c.b), [turn], 'the turn chip'); assert.ok(m.chips.find(c => c.now).lum < 0.05, 'the turn chip is dark'); assert.ok(m.board.w >= 369, 'the board keeps its width');
      }
      // different numbers on two animals of one kind
      if (g.team) { await push(p, room, g => { g.round++; g.b.o1.hunger = 12; g.b.o2.hunger = 7; g.b.v2.stones = 0; g.eggs[1].alive = false; }); checkChips(await read(p), g, mode + ' ' + seat + ' uneven pair'); }
      else { await push(p, room, g => { g.round++; g.hungerLeft = 12; g.stones = 0; g.eggs[1].alive = false; }); const m = await read(p); checkChips(m, g, mode + ' ' + seat + ' after a loss'); assert.ok(m.chips.find(c => c.b === 'red').nums.stonesAt.empty, 'no stones has the empty look'); }
      // the food bar shows on the ostrich's own phone only, as before
      const bars = await p.evaluate(() => [...document.querySelectorAll('.hbar')].filter(e => e.getClientRects().length).map(e => (e.closest('.bchip') || { dataset: {} }).dataset.b));
      assert.deepEqual(bars, isBird(seat) && isO(seat) ? [seat] : [], mode + ' ' + seat + ': food bar');
      await done(p);
    }
  });

  await part('hiding eggs', async () => {
    for (const [mode, seat] of [['2p', 'red'], ['2p', 'blue'], ['3p', 'red'], ['3p', 'blue'], ['5p', 'hunter']]) {   // before play the bar showed the eggs only
      const { p } = await open(b, mode, seat, { setup: true }); await p.waitForFunction(() => document.querySelectorAll('#h3bar .bchip').length > 1); const m = await read(p);
      assert.equal(m.top.text, ''); for (const c of m.chips) if (isBird(c.b)) { assert.equal(c.nums.eggs, isO(c.b) ? (mode === '5p' ? '0/2' : '0/3') : null, mode + ' setup eggs on ' + c.b); assert.equal(c.nums.food, null); assert.equal(c.nums.stones, null); }
      await done(p);
    }
  });

  await part('a view without the newer fields', async () => {   // an older server with a newer page: the chips still draw and nothing throws
    for (const [mode, seat] of [['5p', 'hunter'], ['5p', 'o1'], ['3p', 'red']]) { const { p } = await open(b, mode, seat);
      const t = await p.evaluate(() => { const v = JSON.parse(JSON.stringify(UI._S())); delete v.rules; delete v.h3.hkos; delete v.h3.eggsTotal; for (const x of Object.values(v.h3.birds)) { delete x.nestEggs; delete x.why; } T3UI.chips(v, null); return document.getElementById('h3bar').textContent; });
      assert.ok(!/undefined|NaN|null/.test(t), mode + ' ' + seat + ': ' + t); await done(p); }
  });

  await part('real moves', async () => {
    // 3 players, the vulture's phone: pick up a stone, then break an egg with it
    let { p, room, g } = await open(b, '3p', 'red');
    await push(p, room, g => { g.round = 6; g.turn = 'red'; g.stones = 0; g.vulture = [4, 1]; g.three.h = [0, 3]; });
    const spy = q => q.evaluate(() => { window.__seen = { fill: 0, held: [], n: [] }; setInterval(() => { const c = s => { const e = document.querySelector(s); return e && e.closest('.bchip') ? e : null; };
      if (c('.hs.fxfill')) window.__seen.fill++; document.querySelectorAll('.fxheld').forEach(e => { const x = (e.closest('.bchip') || { dataset: {} }).dataset.b + ' ' + e.dataset.old; if (!window.__seen.held.includes(x)) window.__seen.held.push(x); });
      const h = document.getElementById('hungerLeft'), t = h && h.closest('.bchip') ? h.textContent : null; if (t && window.__seen.n[window.__seen.n.length - 1] !== t) window.__seen.n.push(t); if (document.querySelector('.bchip .hh.ate-pop')) window.__seen.pop = true; }, 8); });
    await spy(p); await p.evaluate(() => UI.send({ t: 'act', a: 'fly', p: [4, 0] })); await p.waitForFunction(() => UI._S().stones === 1); await p.waitForTimeout(1200);
    let seen = await p.evaluate(() => window.__seen); assert.ok(seen.fill > 0, 'the stone drops into the chip counter'); assert.deepEqual(seen.held, ['red 0/1'], 'the chip holds the old count while it does'); checkChips(await read(p), g, 'stone picked up');
    await push(p, room, g => { g.round = 8; g.turn = 'red'; g.vulture = [2, 2]; g.lastAction = null; }); await p.evaluate(() => UI.send({ t: 'act', a: 'throw', p: [2, 1] })); await p.waitForFunction(() => UI._S().stones === 0 && UI._S().eggsLeft === 2, null, { timeout: 8000 });
    assert.equal(g.stones, 0); assert.equal(g.eggs.filter(e => e.alive).length, 2); await p.waitForTimeout(400); checkChips(await read(p), g, 'stone thrown, egg lost'); await done(p);
    // the ostrich's phone, 3 players and in a pair: eat a leaf. The number climbs on that bird's own chip, the leaf pops and stays outlined.
    for (const mode of ['2p', '3p', '5p']) {
      const seat = mode === '5p' ? 'o1' : 'blue'; ({ p, room, g } = await open(b, mode, seat));
      await push(p, room, g => { g.round = 6; g.turn = seat; if (g.team) { g.b.o1.hunger = 2; g.b.o1.pos = [1, 1]; g.b.o2.hunger = 9; g.b.v1.pos = [8, 0]; g.h.p = [8, 3]; } else { g.hungerLeft = 2; g.ostrich = [1, 1]; g.vulture = [8, 0]; if (g.three) g.three.h = [8, 3]; } });
      let m = await read(p), c = m.chips.find(x => x.b === seat); checkChips(m, g, mode + ' hungry'); assert.ok(c.nums.foodAt.low, 'low food look'); await spy(p);
      await p.evaluate(() => UI.send({ t: 'act', a: 'step', p: [0, 0] })); await p.waitForFunction(() => { const n = window.__seen.n; return n.includes('15'); }, null, { timeout: 8000 }); seen = await p.evaluate(() => window.__seen);
      assert.ok(seen.n.some(v => +v > 2 && +v < 15), mode + ': the food number climbs on the chip: ' + seen.n); assert.ok(seen.pop, mode + ': the leaf pops'); await p.waitForTimeout(700); m = await read(p); c = m.chips.find(x => x.b === seat);
      checkChips(m, g, mode + ' after eating'); assert.ok(c.nums.foodAt.ate, 'the leaf stays outlined'); assert.ok(!c.nums.foodAt.low); await done(p);
    }
    // an egg goes cold in one nest of a pair: only that nest's count holds its old number, then drops
    ({ p, room, g } = await open(b, '5p', 'o1')); await push(p, room, g => { g.round = 6; g.turn = 'o1'; }); await spy(p);
    await push(p, room, g => { g.round = 7; g.turn = 'v2'; g.eggs[1].alive = false; }); await p.waitForTimeout(1000); seen = await p.evaluate(() => window.__seen); assert.deepEqual(seen.held, ['o2 2/2'], 'cold egg in the second nest'); checkChips(await read(p), g, 'cold egg'); await done(p);
  });

  await part('knocked out, faded, low', async () => {
    const out = (g, r, why) => { const x = (g.three ? g.three.birds : g.b)[r]; x.out = true; x.why = why; x.catches = why === 'caught' ? 2 : 0; };
    for (const theme of ['bw', 'classic', 'comic']) {
      let { p, room, g } = await open(b, '3p', 'hunter', { theme }); const h0 = (await read(p)).bar.h;
      await push(p, room, g => { g.round = 6; g.turn = 'hunter'; out(g, 'red', 'caught'); }); let m = await read(p); checkChips(m, g, theme + ' vulture out'); let c = m.chips.find(x => x.b === 'red'); assert.ok(c.out && c.scratches && c.ko, 'scratches and OUT'); assert.ok(Math.abs(m.bar.h - h0) < 1, 'a knock-out does not change the row height');
      ({ p, room, g } = await (done(p), open(b, '3p', 'red', { theme }))); await push(p, room, g => { g.round = 6; g.turn = 'hunter'; g.hungerLeft = 0; out(g, 'blue', 'starved'); }); m = await read(p); checkChips(m, g, theme + ' ostrich starved'); c = m.chips.find(x => x.b === 'blue'); assert.ok(c.out && !c.scratches && c.ko, 'OUT, no scratches'); await done(p);
      ({ p, room, g } = await open(b, '5p', 'hunter', { theme })); await push(p, room, g => { g.round = 6; g.turn = 'v1'; out(g, 'o1', 'caught'); g.h.kos.o = 1; }); m = await read(p);
      checkChips(m, g, theme + ' ostrich 1 out', { skip: ['o1 food'] }); assert.equal(m.chips.find(x => x.b === 'o1').nums.food, null, 'another phone does not see the food of an ostrich that is out'); assert.ok(m.chips.find(x => x.b === 'o2').faded, 'ostrich 2 is faded');
      const fade = await p.evaluate(() => { let a = 1; for (let e = document.querySelector('.bchip.dontcount .he'); e; e = e.parentElement) a *= +getComputedStyle(e).opacity; return a; }); assert.ok(fade >= 0.6 && fade < 1, theme + ': numbers on a faded chip are lighter but readable: ' + fade); await done(p);
      ({ p, room, g } = await open(b, '3p', 'hunter', { theme })); for (const turn of ['red', 'blue']) { await push(p, room, g => { g.round++; g.turn = turn; g.hungerLeft = 2; }); m = await read(p); checkChips(m, g, theme + ' low food'); assert.ok(m.chips.find(x => x.b === 'blue').nums.foodAt.low); } await done(p);
    }
  });

  // Low food (3 or less): the leaf and its number sit in a filled patch that pulses, in every theme, on the ostrich's turn and off it. The chip keeps its size.
  await part('low food warning', async () => {
    const set = (g, id, n) => { if (g.team) g.b[id].hunger = n; else g.hungerLeft = n; }, PULSE = '1s ease-in-out infinite alternate running true';
    const openOne = phones(b);   // the four phones at once: most of the time here is the food number counting up after each warning, which is waiting, not work
    await pool(4, [['2p', 'blue', 'blue', 'red'], ['3p', 'hunter', 'blue', 'red'], ['5p', 'o2', 'o2', 'v1'], ['5p', 'v1', 'o1', 'v1']], async ([mode, seat, id, other]) => {
      const { p, room } = await openOne(mode, seat);
      for (const theme of THEMES) { await p.evaluate(t => THEME.set(t), theme); for (const turn of [id, other]) {
        const t = [mode, seat + "'s phone", theme, turn === id ? 'on turn' : 'off turn'].join(' '), go = async n => { await push(p, room, g => { g.round = g.round % 20 + 1; g.turn = turn; set(g, id, n); });
          await p.waitForFunction(([i, n]) => { const e = document.querySelector('#h3bar .bchip[data-b="' + i + '"] .hh b'); return e && e.textContent.trim() === n; }, [id, String(n)], { timeout: 10000 }); return look(p, id); };   // the number counts up to its new value
        const ok = await go(4), low = await go(3); assert.ok(!ok.filled && !ok.pulse, t + ': no warning at 4');
        assert.ok(low.filled && low.patch >= 3, t + ': a filled patch that stands out from the chip, ' + low.patch.toFixed(2)); assert.ok(low.num >= 4.5 && low.op === 1, t + ': the number on the patch, ' + low.num.toFixed(2) + ' opacity ' + low.op); assert.ok(low.font >= MIN, t);
        assert.equal(low.pulse, PULSE, t + ': pulse'); assert.equal(low.size, low.plain, t + ': the chip and its food row keep their size'); assert.ok(low.inside, t + ': the patch stays in the chip'); assert.deepEqual(low.over, [], t + ': the patch covers nothing');
        if (theme === 'bw') { await p.emulateMedia({ reducedMotion: 'reduce' }); const still = await look(p, id); assert.ok(still.filled && !still.pulse, t + ': reduced motion keeps the patch and stops the pulse'); await p.emulateMedia({ reducedMotion: 'no-preference' }); }
        const fed = await go(15); assert.ok(!fed.filled && !fed.pulse, t + ': gone after eating');
      } }
      if (mode === '5p') { await push(p, room, g => { g.round++; g.turn = 'v1'; g.h.kos.o = 1; set(g, id, 2); }); const m = await look(p, id); assert.ok(m.filled && m.op === 1, 'a faded chip still warns at full strength'); }
      await done(p);
    });
  });

  await part('themes', async () => {
    for (const seat of ['hunter', 'o2']) { const { p, room, g } = await open(b, '5p', seat);
    for (const t of THEMES) { await p.evaluate(t => THEME.set(t), t); for (const turn of ['v1', 'o2']) { await push(p, room, g => { g.round = g.round % 20 + 1; g.turn = turn; g.b.o1.hunger = 3; g.b.v2.stones = 0; }); checkChips(await read(p), g, t + ' ' + seat); } } await done(p); }
  });

  // The chips on short phones, zoomed-in browsers and phones on their side: one row, nothing cut off or covered, every number at least 13px, and the frame, the dark turn chip and the low-food patch all there.
  await part('short and zoomed-in phones', async () => {
    const out = (g, r) => { const x = (g.three ? g.three.birds : g.hunt ? g.hunt.birds : g.b)[r]; x.out = true; x.why = 'caught'; x.catches = 2; };
    const openOne = phones(b);
    await pool(4, Object.keys(SEATS).flatMap(mode => SEATS[mode].map(seat => [mode, seat])), async ([mode, seat]) => {
      const { p, room, g } = await openOne(mode, seat), kind = mode[0] === '4' || mode[0] === '5';
      for (const [state, f] of [['long numbers', g => { if (g.team) { g.b.o1.hunger = 20; g.b.o2.hunger = 18; } else g.hungerLeft = 20; }], ['low food', g => { if (g.team) g.b.o1.hunger = g.b.o2.hunger = 2; else g.hungerLeft = 2; }], ['one out', g => { if (mode !== '2p' && mode !== '4p') out(g, kind ? 'v1' : 'red'); if (g.team) g.b.o1.hunger = 12; else g.hungerLeft = 12; }]]) {
        if (state === 'one out' && (seat === 'v1' || seat === 'red')) continue;
        await push(p, room, g => { g.round++; g.turn = kind ? 'o1' : 'blue'; f(g); }); await still(p, g);
        for (const [size, width, height] of SIZES) { await p.setViewportSize({ width, height }); await drawn(p, width, height);
          for (const theme of ['bw', 'classic', 'comic', 'notes']) { await p.evaluate(t => { THEME.set(t); FITBOARD.fit(); }, theme); const t = [mode, seat, state, size, theme].join(' '), m = await read(p);
            checkChips(m, g, t, { skip: state === 'one out' && kind ? ['v1 stones'] : state === 'one out' ? ['red stones'] : [], scroll: true });
            assert.deepEqual(m.chips.filter(c => c.now).map(c => c.b), [kind ? 'o1' : 'blue'], t + ': the turn chip'); assert.ok(m.chips.find(c => c.now).lum < 0.05, t + ': the turn chip is dark');
            if (state === 'low food') for (const id of kind ? ['o1', 'o2'] : ['blue']) { const w = await look(p, id); assert.ok(w.filled && w.patch >= 3 && w.num >= 4.5 && w.pulse, t + ': ' + id + ' low-food patch ' + JSON.stringify(w)); assert.ok(w.inside, t + ': ' + id + ' patch stays in the chip'); assert.deepEqual(w.over, [], t + ': ' + id + ' patch covers nothing'); assert.equal(w.size, w.plain, t + ': the chip keeps its size'); }
          } }
        await p.setViewportSize({ width: 390, height: 844 });
      }
      await done(p);
    });
  });

  // The board is never smaller than it was before the numbers moved onto the chips. tests/board-floor.json holds the sizes main (dca6015) drew; tests/board-sizes.js says how they were measured.
  await part('board size', async () => {
    const F = require('./tests/board-floor.json'), themes = F.themes.split(' '), now = await measure(b), small = []; let n = 0; assert.deepEqual(themes, BOARD_THEMES); assert.deepEqual(Object.keys(now).sort(), Object.keys(F.at));
    for (const k of Object.keys(F.at)) F.rows[F.at[k]].split(' ').forEach((was, i) => { const [w, h] = was.split('x').map(Number), [W, H] = now[k][i].split('x').map(Number), whole = h >= w * .7; n++;   // on the smallest sideways screens main shows only a strip of the board, so there the strip is the floor
      if (H < h - .5 || (whole && W < w)) small.push(k + ' ' + themes[i] + ': ' + now[k][i] + ', was ' + was); });
    assert.equal(small.length, 0, small.length + ' of ' + n + ' boards are smaller than before: ' + small.slice(0, 8).join('; ')); console.log('   ' + n + ' boards, none smaller');
  });

  await part('hints point at the chips', async () => {
    const { p, room } = await open(b, '3p', 'blue'); await push(p, room, g => { g.round = 6; g.turn = 'red'; });
    for (const [s, id, words] of [['.hh', 'mFoodChip', /leaf number at the top/], ['.hs', 'mStoneChip', /stone number at the top/], ['.he', 'mEggChip', /egg number at the top/]]) {
      assert.ok(await p.evaluate(([id, s]) => { const r = HINTS.TABLE.find(r => r.id === id), e = document.querySelector(r.head); return !!e && e.matches('.bchip ' + s) && r.when({ S: UI._S() }); }, [id, s]), id + ' points at the chip');
      await p.locator('.bchip ' + s).click(); await p.waitForFunction(re => { const e = document.getElementById('playhint'); return e && !e.classList.contains('hidden') && new RegExp(re).test(e.textContent); }, words.source, { timeout: 4000 });
      const o = await p.evaluate(s => { const q = e => e.getBoundingClientRect(), k = q(document.getElementById('playhint')), h = r => k.left < r.right && k.right > r.left && k.top < r.bottom - .5 && k.bottom > r.top + .5; return [h(q(document.querySelector('.bchip ' + s))), h(q(document.getElementById('board')))]; }, s); assert.deepEqual(o, [false, false], id + ' covers neither the counter nor the board'); await p.click('#playhint .hx');
    }
    await done(p);
  });

  assert.deepEqual(errs, [], 'no page errors'); await b.close(); console.log('PASS e2e-chip-counters'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
