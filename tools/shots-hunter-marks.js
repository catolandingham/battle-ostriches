// Pictures of the marks on the hunter's chip at phone size. Usage: node tools/shots-hunter-marks.js <folder> <prefix>
process.env.PORT = process.env.PORT || '4954'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const { webkit } = require('playwright-core'), fs = require('fs'), { S, open, push } = require('../tests/chip-games'), T = require('../three'), TT = require('../team'), SIMPLE = require('../simple');
const [dir, pre] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
const ko3 = (g, r, why) => { if (why === 'caught') g.three.birds[r].catches = 2; else g.hungerLeft = 0; T.knockout(g, r, why); }, ko5 = (g, r, why) => { if (why === 'caught') g.b[r].catches = 2; else g.b[r].hunger = 0; TT.knockout(g, r, why); };
const at = (turn, f) => g => { g.round = 6; g.turn = turn; if (f) f(g); };
const CASES = [
  ['3p-start', '3p', 'hunter', at('red')], ['3p-vulture-caught', '3p', 'hunter', at('hunter', g => ko3(g, 'red', 'caught'))], ['3p-ostrich-starved', '3p', 'hunter', at('red', g => ko3(g, 'blue', 'starved'))], ['3p-ostrich-starved-hunters-turn', '3p', 'red', at('hunter', g => ko3(g, 'blue', 'starved'))],
  ['5p-start', '5p', 'hunter', at('hunter')], ['5p-vulture-caught', '5p', 'hunter', at('o1', g => ko5(g, 'v1', 'caught'))], ['5p-ostrich-starved', '5p', 'hunter', at('v1', g => ko5(g, 'o1', 'starved'))], ['5p-birds-phone', '5p', 'o2', at('hunter', g => ko5(g, 'v1', 'caught'))],
  ['5p-simple-start', '5p', 'hunter', at('v1'), 1], ['5p-simple-one-caught', '5p', 'hunter', at('hunter', g => ko5(g, 'o1', 'caught')), 1], ['hunters-unchanged', 'Hunters', 'badger', at('red')],
];
const by = n => CASES.find(c => c[0] === n);
(async () => {
  const b = await webkit.launch();
  const one = async (name, [, mode, seat, f, simple], o) => { const { p, room } = await open(b, mode, seat, o); if (simple) SIMPLE.arm(room.g); await push(p, room, f); await p.waitForTimeout(1200); await p.screenshot({ path: dir + '/' + pre + '-' + name + '.png' });
    console.log(name, JSON.stringify(await p.evaluate(() => { const r = e => { if (!e) return null; const q = e.getBoundingClientRect(); return q.width.toFixed(1) + 'x' + q.height.toFixed(1); }; return { row: r(document.getElementById('h3bar')), hunter: r(document.querySelector('.bchip.hunter')), mark: r(document.querySelector('.goalmark')), board: r(document.getElementById('board')) }; }))); if (p.errs.length) console.log('ERR', p.errs); await p.context().close(); };
  for (const c of CASES) await one(c[0], c);
  for (const theme of ['classic', 'comic', 'notes']) for (const n of ['3p-vulture-caught', '5p-vulture-caught', '5p-simple-one-caught']) await one(n + '-' + theme, by(n), { theme });
  for (const n of ['3p-vulture-caught', '5p-vulture-caught']) { await one(n + '-650', by(n), { h: 650 }); await one(n + '-zoom150', by(n), { w: 260, h: 563 }); }
  await b.close(); S.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
