// The board is never smaller than it was before the numbers moved onto the chips. The floor is what main drew at dca6015; tests/board-sizes.js says how they were measured.
// Machines draw the same page a little differently, so there is one floor for each, both measured at dca6015:
// tests/board-floor.json on a Mac (2026-12-23), tests/board-floor-linux.json on GitHub's ubuntu-24.04 machine (2026-12-29). Linux is held to the second, everything else to the first.
// A Mac compares every board. Linux compares only the boards its floor shows whole and at least 100 px wide: on the smallest screens (sideways phones, 150% zoom) the page
// can settle on a 240 px strip or on a board about 40 px wide on a fraction of a pixel, and on GitHub's machine that does not come out the same from run to run. Those are left to the Mac.
// It draws every screen in every theme, which takes a slow machine a long time, so it is its own suite and runs in the slow part of GitHub's check (LONG in tests/run-all.js).
process.env.PORT = '4956'; process.env.BO_NOSTORE = '1'; process.env.BO_BOTMS = '900000'; process.env.BO_CLOCKMS = '900000';
const fs = require('fs'), assert = require('assert'), { webkit } = require('playwright-core');
const { measure, pack, THEMES } = require('./tests/board-sizes'), compare = require('./tests/board-compare');
(async () => {
  const linux = process.platform === 'linux', b = await webkit.launch(), F = require(linux ? './tests/board-floor-linux.json' : './tests/board-floor.json'), now = await measure(b);
  fs.mkdirSync('shots/chip-board', { recursive: true }); fs.writeFileSync('shots/chip-board/sizes.json', pack(now));   // what was measured, to read after a red run
  assert.deepEqual(F.themes.split(' '), THEMES); assert.deepEqual(Object.keys(now).sort(), Object.keys(F.at));
  const { small, compared, left } = compare(F, now, linux);
  console.log('   ' + compared + ' boards compared' + (left ? ', ' + left + ' left to the Mac' : ''));
  assert.equal(small.length, 0, small.length + ' of ' + compared + ' boards are smaller than before: ' + small.slice(0, 8).join('; ')); console.log('   none smaller');
  await b.close(); console.log('PASS e2e-chip-board'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
