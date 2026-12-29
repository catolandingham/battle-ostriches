// How big the board is drawn, in every game kind, both rule sets, several seats, every theme, on your own turn and off it, with the turn clock on and off,
// on four phones and at three browser zooms. e2e-chip-board.js compares the result with tests/board-floor.json, or on Linux with tests/board-floor-linux.json.
// The floor is what the game drew before the numbers moved onto the chips (main at dca6015, 2026-12-23). To record a floor again: check that commit out,
// copy this file and tests/chip-games.js into its tests folder, and run: node tests/board-sizes.js <file to write>
// tests/board-floor.json was recorded on a Mac. tests/board-floor-linux.json was recorded the same way on GitHub's ubuntu-24.04 machine (2026-12-29), with WebKit and its system
// libraries set up as in .github/workflows/pr.yml. To record it again, run those steps in such a job (or on such a machine) and keep the file it writes.
// Each value is width x height of the board as it shows on the page. A zoom of 150% turns a 390x544 phone into a 260x363 page.
if (require.main === module) Object.assign(process.env, { PORT: '4953', BO_NOSTORE: '1', BO_BOTMS: '90000000', BO_CLOCKMS: '90000000' });
const { S, open } = require('./chip-games'), SIMPLE = require('../simple.js');
const THEMES = ['bw', 'classic', 'nature', 'notes', 'golden', 'paper', 'arcade', 'toybox', 'tactical', 'storm', 'volcano', 'comic', 'pharaoh', 'neon'];
const SEATS = { '2p': ['blue', 'red'], '3p': ['blue', 'red', 'hunter'], Hunters: ['blue', 'red', 'badger', 'hyena'], '4p': ['o1', 'v1'], '5p': ['o1', 'v1', 'hunter'] };
const SIZES = []; for (const [w, h] of [[390, 844], [390, 650], [390, 544], [844, 390]]) for (const z of [100, 125, 150]) SIZES.push([w + 'x' + h + ' ' + z + '%', Math.round(w * 100 / z), Math.round(h * 100 / z)]);
// in the page: every theme, one after the other
const READ = themes => themes.map(t => { THEME.set(t); FITBOARD.fit(); const r = document.getElementById('board').getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height * 10) / 10; });
// after a change of screen size: wait until the page has it and has drawn twice since, so everything that listens for the change has run
const drawn = (p, width, height) => p.evaluate(([w, h]) => new Promise(done => { const f = () => (innerWidth === w && innerHeight === h) ? requestAnimationFrame(() => requestAnimationFrame(done)) : requestAnimationFrame(f); f(); }), [width, height]);
// several phones at a time, but opened one after the other: open() tells a phone's room by its being the new one
function phones(browser) { let last = Promise.resolve(); return (...a) => { const next = last.then(() => open(browser, ...a)); last = next.catch(() => {}); return next; }; }
async function pool(n, jobs, f) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) await f(jobs[i++]); })); }
// the floor files' format: many screens draw the same 14 sizes, so each set is written once
function pack(m) { const rows = [], at = {}; for (const k of Object.keys(m).sort()) { const r = m[k].join(' '); let i = rows.indexOf(r); if (i < 0) i = rows.push(r) - 1; at[k] = i; } return JSON.stringify({ themes: THEMES.join(' '), rows, at }, null, 1) + '\n'; }
async function measure(browser, also) {   // also(page, name): more checks on each screen
  const jobs = [], out = {};
  for (const mode of Object.keys(SEATS)) for (const seat of SEATS[mode]) for (const rules of ['full', 'simple']) { const o = await open(browser, mode, seat); if (rules === 'simple') { o.room.simple = true; SIMPLE.arm(o.room.g); } jobs.push({ ...o, mode, seat, rules }); }
  const run = async ({ p, room, g, mode, seat, rules }) => {
    const other = g.team ? (seat === 'v1' ? 'o1' : 'v1') : seat === 'red' ? 'blue' : 'red';
    for (const turn of ['own', 'other']) for (const clock of ['on', 'off']) {
      room.clock = clock === 'on' ? undefined : false; g.round = g.round % 20 + 2; g.turn = turn === 'own' ? seat : other; clearTimeout(room.aiT); S.broadcast(room);
      await p.waitForFunction(([r, m]) => { const s = UI._S(); return s && s.round === r && !!s.myTurn === m; }, [g.round, turn === 'own'], { timeout: 15000 }); await p.waitForTimeout(400); clearTimeout(room.aiT);
      for (const [size, width, height] of SIZES) {
        await p.setViewportSize({ width, height }); await p.waitForTimeout(300); await p.evaluate(() => window.dispatchEvent(new Event('resize'))); await p.waitForTimeout(60);
        const k = [mode, rules, seat, turn + ' turn', 'clock ' + clock, size].join(' '); out[k] = await p.evaluate(READ, THEMES); if (also) await also(p, k, g);
      }
    }
    await p.context().close();
  };
  await pool(7, jobs, run);
  return out;
}
module.exports = { measure, pack, drawn, phones, pool, THEMES, SIZES, SEATS };
if (require.main === module) (async () => {
  const b = await require('playwright-core').webkit.launch(), text = pack(await measure(b)), F = JSON.parse(text);
  require('fs').writeFileSync(process.argv[2], text); console.log(Object.keys(F.at).length + ' screens, ' + F.rows.length + ' different'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
