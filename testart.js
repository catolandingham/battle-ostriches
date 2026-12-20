// The animal drawings are built into public/art.js. This checks they are the locked files, byte for byte, and that nothing is fetched.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { build, NAMES } = require('./tools/build-art.js');
const src = fs.readFileSync(path.join(__dirname, 'public', 'art.js'), 'utf8');
assert.strictEqual(src, build(), 'public/art.js is out of date: run node tools/build-art.js');
const window = {}; new Function('window', src)(window);
for (const k in NAMES) {
  const html = window.ART[k]; assert.ok(html, 'ART.' + k + ' exists');
  assert.ok(html.includes('class="aimg aimg-' + NAMES[k] + '"'), k + ' keeps its class');
  const m = html.match(/src="data:image\/svg\+xml;base64,([^"]+)"/); assert.ok(m, k + ' is built in, not a file to fetch');
  assert.ok(Buffer.from(m[1], 'base64').equals(fs.readFileSync(path.join(__dirname, 'public', 'art', NAMES[k] + '.svg'))), k + ' is the locked drawing, byte for byte');
  assert.ok(!/src="\//.test(html), k + ' fetches nothing');
}
console.log('PASS testart (5 drawings built in, each identical to its locked file)');
