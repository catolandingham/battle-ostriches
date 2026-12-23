// The server answers web addresses and connection data it cannot read with an error, sends only the game's own pages, refuses very large messages, and keeps running. A real server process gets a wide, repeatable sweep of
// machine-made input; after it the same process still serves the page and an open game still takes a move. node testoddinput.js
const { spawn } = require('child_process'), net = require('net'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), WS = require('ws'), PORT = 4971;
let seed = 20261223; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; }; // the same sweep every run
const sleep = ms => new Promise(r => setTimeout(r, ms)), hex = '0123456789abcdef', CHARS = 'abz019/.%?&=+-_~:' + hex;
const talk = (send, wait) => new Promise(r => { let b = Buffer.alloc(0), up = false, done = false; const s = net.connect(PORT, '127.0.0.1', () => s.write(send.hello)); const end = closed => { if (done) return; done = true; s.destroy(); r({ closed, text: b.toString('latin1') }); };
  s.on('error', () => {}); s.on('close', () => end(true)); s.on('data', d => { b = Buffer.concat([b, d]); if (send.then && !up && b.includes('\r\n\r\n')) { up = true; s.write(send.then); setTimeout(() => end(false), wait); } }); setTimeout(() => end(false), 4000); });
const page = path => talk({ hello: `GET ${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n` });
const HELLO = 'GET /ws HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n';
const pool = async (list, f, size = 24) => { const out = []; let i = 0; await Promise.all(Array.from({ length: size }, async () => { while (i < list.length) { const k = i++; out[k] = await f(list[k]); } })); return out; };
// A copy of the project in a temp folder. Every file in it that is not one of the game's own pages carries MARK, saved games included, so an answer with MARK in it is a file that must not be sent.
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bo-oddinput-')), MARK = 'NOT-A-PAGE-' + 'x7'.repeat(4), OTHER = [];
for (const f of fs.readdirSync(__dirname)) if (/\.(js|json|md)$/.test(f) && !/^(test|e2e)/.test(f)) { let t = fs.readFileSync(path.join(__dirname, f), 'utf8');
  if (f !== 'game.js') { OTHER.push(f); t = f.endsWith('.js') ? t + '\n// ' + MARK : f.endsWith('.json') ? t.replace('{', '{ "mark": "' + MARK + '",') : t + MARK; } fs.writeFileSync(path.join(DIR, f), t); }
fs.cpSync(path.join(__dirname, 'public'), path.join(DIR, 'public'), { recursive: true }); fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'node_modules')), path.join(DIR, 'node_modules'));
for (const [d, f] of [['data', 'rooms.json'], ['public-old', 'note.txt']]) { fs.mkdirSync(path.join(DIR, d)); fs.writeFileSync(path.join(DIR, d, f), JSON.stringify({ [MARK]: { code: MARK, touched: Date.now() } })); OTHER.push(d + '/' + f); }
process.on('exit', () => fs.rmSync(DIR, { recursive: true, force: true }));
(async () => {
  const p = spawn(process.execPath, ['server.js'], { cwd: DIR, env: { ...process.env, PORT: String(PORT), BO_NOSTORE: '', REDIS_URL: '', BO_STORE: path.join(DIR, 'data', 'rooms.json'), BO_BOTMS: '9000000', BO_CLOCKMS: '9000000' } }); let end = null, err = ''; p.stderr.on('data', d => err += d); p.on('exit', c => { end = c; });
  const stop = (msg, bad) => { console.log(msg); if (end === null) p.kill('SIGKILL'); process.exit(bad ? 1 : 0); }, alive = what => { if (end !== null) throw new Error('the server ended after ' + what); };
  try {
    await new Promise((r, no) => { p.stdout.on('data', d => /localhost/.test(d) && r()); setTimeout(() => no(new Error('no start')), 8000).unref(); });
    const w = new WS('ws://localhost:' + PORT + '/ws'), got = []; w.on('message', d => got.push(JSON.parse(d))); const state = async f => { for (let i = 0; i < 200; i++) { const m = got.filter(x => x.t === 'state').pop(); if (m && f(m.state)) return m.state; await sleep(20); } throw new Error('the open game did not answer'); };
    await new Promise((r, no) => { w.on('open', r); w.on('error', no); }); w.send(JSON.stringify({ t: 'create', role: 'blue' })); let v = await state(() => true);
    const egg = async (q, n) => { w.send(JSON.stringify({ t: 'act', a: 'egg', p: q, stamp: v.stamp })); v = await state(s => (s.eggs || []).length === n); };
    const well = async (what, q, n) => { await sleep(150); alive(what); const home = await page('/'); assert.match(home.text, /^HTTP\/1\.1 200 /); assert.ok(home.text.includes('<html'), 'the page loads after ' + what); await egg(q, n); console.log('ok the server, the page and an open game are fine after ' + what); };

    // only the game's own pages: every mix of start, step and depth, for every other file in the project
    const mixes = []; for (const a of ['/', '', '//', '/art/', 'http://localhost/', 'http://localhost/art/']) for (const step of ['', '../', '..%2f', '%2e%2e/', '%252e%252e/', '..%5c', '..\\', './../', '../public/../']) for (let k = 1; k <= (step ? 5 : 1); k++) for (const f of ['data/rooms.json', 'public-old/note.txt', 'server.js', 'package.json', OTHER[rnd(OTHER.length)]]) mixes.push(a + step.repeat(k) + f);
    const sent = await pool(mixes, page); alive('addresses of other files'); const leaks = mixes.filter((m, i) => sent[i].text.includes(MARK)); assert.equal(leaks.length, 0, leaks.length + ' of ' + mixes.length + ' addresses got a file that is not one of the game\'s pages');
    const no = sent.filter(a => / 403 /.test(a.text.split('\r\n')[0])); assert.ok(no.length > 0, 'some are refused'); assert.ok(no.every(a => a.text.split('\r\n\r\n')[1].replace(/^0\r\n/, '').trim() === ''), 'a refusal has no words in it');
    for (const [u, has] of [['/', '<html'], ['/index.html', '<html'], ['/ui.js?v=1', 'sendPending'], ['/style.css', '{'], ['/game.js', 'vultureFly'], ['/no-such-page', '<html']]) { const a = await page(u); assert.match(a.text, /^HTTP\/1\.1 200 /, u); assert.ok(a.text.includes(has), u + ' is still sent'); }
    console.log('ok ' + mixes.length + ' addresses: only the game\'s own pages are sent');

    const paths = []; for (let i = 0; i < 256; i++) paths.push('/%' + hex[i >> 4] + hex[i & 15]); for (let i = 0; i < 400; i++) paths.push('/' + Array.from({ length: 1 + rnd(12) }, () => CHARS[rnd(CHARS.length)]).join('')); for (const n of [2000, 8000, 30000]) paths.push('/' + 'a'.repeat(n));
    const answers = await pool(paths, page); alive('odd web addresses'); const codes = answers.map(a => +(/^HTTP\/1\.1 (\d+)/.exec(a.text) || [])[1]);
    assert.deepEqual(codes.filter(c => ![200, 206, 400, 403, 416, 431].includes(c)), [], 'every address gets a plain answer'); const refused = answers.filter((a, i) => codes[i] === 400); assert.ok(refused.length > 0, 'some are refused'); assert.ok(refused.every(a => a.text.split('\r\n\r\n')[1].replace(/^0\r\n/, '').trim() === ''), 'a refusal has no words in it');
    await well(paths.length + ' odd web addresses', [2, 2], 1);
    const heads = ['bytes=', 'bytes=-', 'bytes=-1', 'bytes=9-1', 'bytes=0-' + '9'.repeat(30), 'bytes=' + '9'.repeat(30) + '-', 'bytes=0-0,5-9', 'other=1'].map(r => `GET / HTTP/1.1\r\nHost: x\r\nRange: ${r}\r\nConnection: close\r\n\r\n`).concat(['HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'TRACE'].map(m => `${m} / HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`), [HELLO.replace(/Sec-WebSocket-Key.*\r\n/, ''), HELLO.replace('13', '99'), HELLO.replace('/ws', '/other')]);
    const hs = await pool(heads, h => talk({ hello: h })); assert.ok(hs.every(a => /^HTTP\/1\.1 [24]\d\d /.test(a.text)), 'every odd request gets an answer'); await well(heads.length + ' odd requests', [6, 2], 2);
    // a message far bigger than any phone sends closes that connection; one well above what a phone sends is still read
    const big = n => new Promise((r, no) => { const c = new WS('ws://localhost:' + PORT + '/ws'); c.on('error', () => {}); c.on('open', () => c.send(JSON.stringify({ t: 'ping', pad: 'x'.repeat(n) }))); c.on('message', () => { r('read'); c.close(); }); c.on('close', code => r('closed ' + code)); setTimeout(() => no(new Error('no answer to a big message')), 5000).unref(); });
    assert.equal(await big(60000), 'read'); assert.equal(await big(70000), 'closed 1009', 'a very large message is refused');
    const data = []; for (let i = 0; i < 256; i++) data.push(Buffer.from([i, ...Array.from({ length: 1 + rnd(24) }, () => rnd(256))])); for (let i = 0; i < 256; i++) data.push(Buffer.from([128 + rnd(16), rnd(256), ...Array.from({ length: rnd(40) }, () => rnd(256))]));
    const ends = await pool(data, d => talk({ hello: HELLO, then: d }, 120)); alive('odd connection data'); assert.ok(ends.some(e => e.closed), 'connections it cannot read are closed'); assert.equal(w.readyState, 1, 'an open game keeps its connection'); await well(data.length + ' connections with odd data and a very large message', [2, 5], 3);
    stop('PASS testoddinput');
  } catch (e) { stop('FAIL testoddinput: ' + e.message.split('\n')[0] + (end !== null ? ' (' + (err.split('\n').find(l => /Error/.test(l)) || '').slice(0, 120) + ')' : ''), true); }
})();
