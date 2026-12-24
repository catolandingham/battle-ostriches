// Pictures of the animal chips and the top bar at phone size. Usage: node tools/shots-chip-counters.js <folder> <prefix>
process.env.PORT = process.env.PORT || '4951'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const { webkit } = require('playwright-core'), fs = require('fs'), { S, open, push } = require('../tests/chip-games');
const [dir, pre] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
const out = (g, r) => { const b = (g.three ? g.three.birds : g.hunt ? g.hunt.birds : g.b)[r]; b.out = true; b.catches = 2; b.why = 'caught'; };
const CASES = [
  ['2p-vulture', '2p', 'red', g => { g.round = 6; g.turn = 'red'; g.hungerLeft = 9; }],
  ['2p-ostrich', '2p', 'blue', g => { g.round = 6; g.turn = 'red'; g.hungerLeft = 9; }],
  ['2p-ostrich-low', '2p', 'blue', g => { g.round = 6; g.turn = 'blue'; g.hungerLeft = 2; g.stones = 0; }],
  ['owner-3p-hunter', '3p', 'hunter', g => { g.round = 6; g.turn = 'red'; g.stones = 0; g.hungerLeft = 15; g.three.birds.red.catches = 1; }],
  ['3p-ostrich', '3p', 'blue', g => { g.round = 6; g.turn = 'blue'; g.hungerLeft = 9; }],
  ['3p-vulture', '3p', 'red', g => { g.round = 6; g.turn = 'red'; }],
  ['5p-hunter', '5p', 'hunter', g => { g.round = 6; g.turn = 'v1'; g.b.v1.catches = 1; g.b.o1.hunger = 12; g.b.o2.hunger = 7; g.b.v2.stones = 0; }],
  ['5p-ostrich', '5p', 'o1', g => { g.round = 6; g.turn = 'o1'; g.b.o1.hunger = 12; g.b.o2.hunger = 7; }],
  ['4p-vulture', '4p', 'v1', g => { g.round = 6; g.turn = 'o2'; }],
  ['hunters-badger', 'Hunters', 'badger', g => { g.round = 6; g.turn = 'red'; }],
  ['knocked-out-3p', '3p', 'hunter', g => { g.round = 6; g.turn = 'hunter'; out(g, 'red'); }],
  ['knocked-out-5p', '5p', 'hunter', g => { g.round = 6; g.turn = 'hunter'; out(g, 'v1'); g.h.kos.v = 1; }],
  ['knocked-out-ostrich-5p', '5p', 'hunter', g => { g.round = 6; g.turn = 'v1'; out(g, 'o1'); g.h.kos.o = 1; }],
  ['low-food', '3p', 'blue', g => { g.round = 6; g.turn = 'red'; g.hungerLeft = 2; }],
  ['low-food-own-turn', '3p', 'blue', g => { g.round = 6; g.turn = 'blue'; g.hungerLeft = 2; }],
  ['just-ate', '3p', 'blue', g => { g.round = 6; g.turn = 'blue'; g.hungerLeft = 2; g.ostrich = [1, 1]; g.vulture = [8, 0]; g.three.h = [8, 3]; }, { act: { t: 'act', a: 'step', p: [0, 0] } }],
  ['no-stones', '3p', 'red', g => { g.round = 6; g.turn = 'blue'; g.stones = 0; }],
];
const by = n => CASES.find(c => c[0] === n);
(async () => {
  const b = await webkit.launch(), log = [];
  const one = async (name, mode, seat, f, o) => {
    const { p, room } = await open(b, mode, seat, o); await push(p, room, f); if (o && o.act) await p.evaluate(m => UI.send(m), o.act); await p.waitForTimeout(o && o.act ? 2200 : 1200);
    const m = await p.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return q.width.toFixed(1) + 'x' + q.height.toFixed(1); }; return { hud: r('#hud'), bar: r('#h3bar'), chips: [...document.querySelectorAll('#h3bar .bchip')].map(c => { const q = c.getBoundingClientRect(); return q.width.toFixed(1) + 'x' + q.height.toFixed(1); }), board: r('#board') }; });
    log.push([name, JSON.stringify(m)].join(' ')); console.log(log[log.length - 1]);
    await p.screenshot({ path: dir + '/' + pre + '-' + name + '.png' }); if (p.errs.length) console.log('ERR', p.errs); await p.context().close();
  };
  const only = (process.env.ONLY || '').split(',').filter(Boolean), go = n => !only.length || only.some(x => n.includes(x));
  // ONLY=lowfood with a prefix such as lowfood-after: the low-food warning, on and off the ostrich's turn
  for (const [n, m, s, f, o] of CASES) if (go(n)) await one(n, m, s, f, o);
  for (const t of ['classic', 'comic']) for (const [n, m, s, f] of [by('owner-3p-hunter'), by('5p-hunter')]) if (go(n + '-' + t)) await one(n + '-' + t, m, s, f, { theme: t });
  for (const [n, m, s, f] of [by('owner-3p-hunter'), by('5p-hunter')]) { if (go(n + '-zoom150')) await one(n + '-zoom150', m, s, f, { w: 260, h: 563 }); if (go(n + '-650')) await one(n + '-650', m, s, f, { h: 650 }); }
  const O2 = g => { g.round = 20; g.turn = 'o2'; g.b.o1.hunger = 8; g.b.o2.hunger = 5; g.b.o1.catches = g.b.o2.catches = g.b.v1.catches = 1; g.eggs.forEach(e => { if (e.nest === g.b.o1.nest) e.alive = false; }); };
  if (go('notes-5p-ostrich2')) { await one('notes-5p-ostrich2', '5p', 'o2', O2, { theme: 'notes', kind: 'hyena' }); await one('notes-5p-ostrich2-waiting', '5p', 'o2', g => { O2(g); g.turn = 'v1'; }, { theme: 'notes', kind: 'hyena' }); }
  for (const t of ['classic', 'comic', 'notes']) if (go('2p-ostrich-' + t)) await one('2p-ostrich-' + t, '2p', 'blue', by('2p-ostrich')[3], { theme: t });
  if (go('2p-ostrich-zoom150')) await one('2p-ostrich-zoom150', '2p', 'blue', by('2p-ostrich')[3], { w: 260, h: 563 });
  for (const h of [650, 600, 544]) if (go('2p-ostrich-' + h)) { await one('2p-ostrich-' + h, '2p', 'blue', by('2p-ostrich')[3], { h }); await one('2p-ostrich-' + h + '-own-turn', '2p', 'blue', g => { by('2p-ostrich')[3](g); g.turn = 'blue'; }, { h }); }
  // ONLY=fit: the screens where the chips have little room, and one where they have plenty
  const Z = { w: 260, h: 563 };
  for (const [n, m, s, f, o] of [['fit-2p-544-own-turn', '2p', 'blue', g => { g.round = 6; g.turn = 'blue'; g.hungerLeft = 9; }, { h: 544 }], ['fit-hunters-zoom150-badger-turn', 'Hunters', 'badger', g => { g.round = 6; g.turn = 'badger'; }, { ...Z, theme: 'comic' }], ['fit-5p-zoom150', '5p', 'o1', by('5p-ostrich')[3], Z], ['fit-3p-844', '3p', 'hunter', by('owner-3p-hunter')[3], {}]]) if (go(n)) await one(n, m, s, f, o);
  if (go('lowfood')) for (const t of ['bw', 'classic', 'comic', 'notes']) for (const turn of ['blue', 'red']) await one(t + (turn === 'blue' ? '-on-turn' : '-off-turn'), '3p', 'blue', g => { g.round = 6; g.turn = turn; g.hungerLeft = 2; }, { theme: t });
  if (process.env.THEMES) for (const t of ['nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'pharaoh', 'neon']) await one('theme-' + t, '5p', 'hunter', by('5p-hunter')[3], { theme: t });
  fs.appendFileSync(dir + '/' + pre + '-sizes.txt', log.join('\n') + '\n'); await b.close(); S.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
