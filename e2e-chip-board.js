// The board is never smaller than it was before the numbers moved onto the chips. The floor is what main drew at dca6015; tests/board-sizes.js says how they were measured.
// Machines draw the same page a little differently, so there is one floor for each, both measured at dca6015:
// tests/board-floor.json on a Mac (2026-12-23), tests/board-floor-linux.json on GitHub's ubuntu-24.04 machine (2026-12-29). Linux is held to the second, everything else to the first.
// It draws every screen in every theme, which takes a slow machine a long time, so it is its own suite and runs in the slow part of GitHub's check (LONG in tests/run-all.js).
process.env.PORT = '4956'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const assert = require('assert'), { webkit } = require('playwright-core');
const { measure, THEMES } = require('./tests/board-sizes');
(async () => {
  const b = await webkit.launch(), F = require(process.platform === 'linux' ? './tests/board-floor-linux.json' : './tests/board-floor.json'), themes = F.themes.split(' '), now = await measure(b), small = []; let n = 0;
  assert.deepEqual(themes, THEMES); assert.deepEqual(Object.keys(now).sort(), Object.keys(F.at));
  for (const k of Object.keys(F.at)) F.rows[F.at[k]].split(' ').forEach((was, i) => { const [w, h] = was.split('x').map(Number), [W, H] = now[k][i].split('x').map(Number), whole = h >= w * .7; n++;   // on the smallest sideways screens main shows only a strip of the board, so there the strip is the floor
    if (H < h - .5 || (whole && W < w)) small.push(k + ' ' + themes[i] + ': ' + now[k][i] + ', was ' + was); });
  assert.equal(small.length, 0, small.length + ' of ' + n + ' boards are smaller than before: ' + small.slice(0, 8).join('; ')); console.log('   ' + n + ' boards, none smaller');
  await b.close(); console.log('PASS e2e-chip-board'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
