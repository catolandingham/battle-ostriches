// Host handoff: lobby and mid-game. A confirmed Leave does not end the game when
// another person is still in the room; a computer takes that seat. Only bots left ends it.
process.env.PORT = 3995; process.env.BO_NOSTORE = '1'; process.env.BO_CLOCKMS = '600000';
process.env.BO_BOTMS = '900000'; process.env.BO_HOST_GRACE_MS = '350';
delete process.env.BO_REJOIN_GRACE_MS;
const assert = require('assert');
const WS = require('ws');
const LB = require('./lobby.js');
const server = require('./server.js');
const conn = () => new Promise(res => { const w = new WS('ws://localhost:3995/ws'); const q = []; w.on('message', d => q.push(JSON.parse(d.toString()))); w.on('open', () => res({ w, q, send: o => w.send(JSON.stringify(o)) })); });
const wait = (c, f, ms = 4000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { const m = c.q.slice().reverse().find(f); if (m) { clearInterval(i); res(m); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error('timeout ' + JSON.stringify(c.q.slice(-2)).slice(0, 800))); } }, 15); });
const from = c => { c.q.length = 0; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const closed = c => new Promise(res => { c.w.on('close', res); c.w.close(); });
const lstate = c => wait(c, m => m.t === 'state' && m.lobby && !m.state.claim);
const play = c => wait(c, m => m.t === 'state' && !m.lobby && m.state && m.state.phase);
let passed = 0; const ok = s => { passed++; console.log('ok ' + s); };

async function lobbyOf(n, extra) {
  const a = await conn(); a.send(Object.assign({ t: 'create', friends: 1 }, extra || {}));
  const aj = await wait(a, m => m.t === 'joined' && m.lobby);
  const cs = [a];
  for (let i = 1; i < n; i++) { const c = await conn(); c.send({ t: 'join', code: aj.code }); c.tok = (await wait(c, m => m.t === 'joined')).token; cs.push(c); }
  a.tok = aj.token;
  if (n > 1) await wait(a, m => m.t === 'state' && m.lobby && m.state.humanCount === n);
  return { code: aj.code, cs, room: server.rooms.get(aj.code) };
}

async function startThree(cs) {
  const [a, b, c] = cs;
  a.send({ t: 'lobby', a: 'role', role: 'blue' });
  b.send({ t: 'lobby', a: 'role', role: 'red' });
  c.send({ t: 'lobby', a: 'role', role: 'hyena' });
  await wait(a, m => m.t === 'state' && m.lobby && m.state.canStart);
  from(a); from(b); from(c);
  a.send({ t: 'lobby', a: 'start' });
  await play(a); await play(b); await play(c);
}

(async () => {
  // 1. lobby: host leaves, longest-present person takes over, old host returns
  {
    const { cs: [a, b, c], room } = await lobbyOf(3);
    await sleep(30);
    await closed(a);
    await sleep(80);
    assert.equal(room.humans.find(h => h.name === 'Player 1').host, true, 'still host inside the grace');
    const nb = await wait(b, m => m.t === 'state' && m.lobby && m.state.host === true, 2000);
    assert.equal(nb.state.handoff, "You're the host now.");
    const nc = await wait(c, m => m.t === 'state' && m.lobby && m.state.humans.some(h => h.name === 'Player 2' && h.host));
    assert.equal(nc.state.handoff, '', 'lobby: only the new and old host get a note');
    ok('lobby: after the wait, Player 2 is host and reads "You\'re the host now."');
    const a2 = await conn(); a2.send({ t: 'join', code: room.code, token: a.tok });
    const back = await lstate(a2);
    assert.equal(back.state.host, false);
    assert.equal(back.state.handoff, 'Player 2 is the host now.');
    ok('lobby: the old host comes back and reads "Player 2 is the host now."');
    [a2, b, c].forEach(x => x.w.close());
  }

  // 2. mid-game: host closes the tab, the game goes on, then handoff
  {
    const { code, cs: [a, b, c], room } = await lobbyOf(3);
    await startThree([a, b, c]);
    const phase = room.g.phase;
    from(b); from(c);
    await closed(a);
    const gone = await wait(b, m => m.t === 'state' && !m.lobby && m.state.away && m.state.away.length);
    assert.notEqual(gone.state.phase, 'over');
    assert.notEqual(gone.state.winBy, 'left');
    assert.equal(room.g.phase, phase);
    assert.equal(gone.state.host, false, 'still the original host during the grace');
    ok('mid-game: closing the host tab does not end the game');
    const nb = await wait(b, m => m.t === 'state' && !m.lobby && m.state.host === true, 2000);
    assert.equal(nb.state.phase === 'over', false);
    assert.equal(nb.state.handoff, "You're the host now.");
    const nc = await wait(c, m => m.t === 'state' && !m.lobby && m.state.handoff);
    assert.equal(nc.state.host, false);
    assert.equal(nc.state.handoff, 'Player 2 is the host now.');
    ok('mid-game: Player 2 becomes host and every other phone reads the note');
    from(b);
    b.send({ t: 'lobby', a: 'clock', on: true });
    const clocked = await wait(b, m => m.t === 'state' && !m.lobby && m.state.clockStopped === false);
    assert.equal(clocked.state.clockStopped, false);
    ok('mid-game: the new host can turn the timer on');
    const a2 = await conn(); a2.send({ t: 'join', code, token: a.tok });
    const back = await play(a2);
    assert.notEqual(back.state.phase, 'over');
    assert.equal(back.state.host, false);
    assert.equal(back.state.handoff, 'Player 2 is the host now.');
    assert.equal(back.state.role, 'blue');
    from(a2);
    a2.send({ t: 'lobby', a: 'clock', on: false });
    const err = await wait(a2, m => m.t === 'error' || (m.t === 'state' && !m.lobby && m.state.clockStopped === true), 1500).catch(() => null);
    assert.ok(err && err.t === 'error', 'old host cannot take the timer');
    assert.equal(room.clock, true);
    ok('mid-game: the old host comes back to their seat, is not host, and cannot use host controls');
    [a2, b, c].forEach(x => x.w.close());
  }

  // 3. mid-game: host Leave while others are playing — computer takes the seat, new host at once
  {
    const { cs: [a, b, c], room } = await lobbyOf(3);
    await startThree([a, b, c]);
    from(b); from(c);
    a.send({ t: 'act', a: 'leave' });
    const nb = await wait(b, m => m.t === 'state' && !m.lobby && (m.state.host === true || m.state.phase === 'over'), 2000);
    assert.notEqual(nb.state.phase, 'over');
    assert.notEqual(room.g.winBy, 'left');
    assert.equal(room.players.blue.bot, true);
    assert.ok(room.bots.includes('blue'));
    assert.equal(nb.state.host, true);
    assert.equal(nb.state.handoff, "You're the host now.");
    const nc = await wait(c, m => m.t === 'state' && !m.lobby && m.state.handoff);
    assert.equal(nc.state.handoff, 'Player 2 is the host now.');
    ok('mid-game Leave: the game goes on, a computer takes the host seat, Player 2 is host at once');
    [a, b, c].forEach(x => x.w.close());
  }

  // 4. only bots left: Leave ends the game
  {
    const { cs: [a], room } = await lobbyOf(1);
    a.send({ t: 'lobby', a: 'bots', n: 1 });
    a.send({ t: 'lobby', a: 'role', role: 'blue' });
    await wait(a, m => m.t === 'state' && m.lobby && m.state.canStart);
    a.send({ t: 'lobby', a: 'start' });
    await play(a);
    from(a);
    a.send({ t: 'act', a: 'leave' });
    const over = await play(a);
    assert.equal(over.state.phase, 'over');
    assert.equal(over.state.winBy, 'left');
    assert.equal(over.state.leftName, 'The ostrich left.');
    ok('Leave with only computers left ends the game');
    a.w.close();
  }

  // 5. mid-game: a quick return inside the grace keeps the host, no note
  {
    const { code, cs: [a, b], room } = await lobbyOf(2);
    a.send({ t: 'lobby', a: 'role', role: 'blue' });
    b.send({ t: 'lobby', a: 'role', role: 'red' });
    await wait(a, m => m.t === 'state' && m.lobby && m.state.canStart);
    a.send({ t: 'lobby', a: 'start' });
    await play(a); await play(b);
    await closed(a);
    const again = await conn(); again.send({ t: 'join', code, token: a.tok });
    const st = await play(again);
    assert.equal(st.state.host, true);
    assert.ok(!st.state.handoff, 'no note for a quick reload');
    await sleep(500);
    assert.equal((room.roster || []).find(r => r.role === 'blue').host, true);
    assert.ok(!room.handoff, 'no handoff for a quick reload');
    ok('mid-game: a host back inside 10 seconds stays host, no note');
    [again, b].forEach(x => x.w.close());
  }

  console.log(passed + ' host handoff checks passed');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
