// 2026-11-28 lobby and rejoin decisions (Brian): away people, the 10-second host wait, "Back again?",
// the away list on every phone, the timer pause while someone is away, and the Rejoin button right away.
process.env.PORT = 3991; process.env.BO_NOSTORE = '1'; process.env.BO_CLOCKMS = '10000';
process.env.BO_LOBBY_DROP_MS = '700'; process.env.BO_HOST_GRACE_MS = '350'; process.env.BO_AWAY_PAUSE_MS = '1200';
delete process.env.BO_REJOIN_GRACE_MS;
const assert = require('assert');
const WS = require('ws');
const LB = require('./lobby.js');
const server = require('./server.js');
const conn = () => new Promise(res => { const w = new WS('ws://localhost:3991/ws'); const q = []; w.on('message', d => q.push(JSON.parse(d.toString()))); w.on('open', () => res({ w, q, send: o => w.send(JSON.stringify(o)) })); });
const wait = (c, f, ms = 4000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { const m = c.q.slice().reverse().find(f); if (m) { clearInterval(i); res(m); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error('timeout ' + JSON.stringify(c.q.slice(-2)).slice(0, 600))); } }, 15); });
const from = c => { c.q.length = 0; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const closed = c => new Promise(res => { c.w.on('close', res); c.w.close(); });
const lstate = c => wait(c, m => m.t === 'state' && m.lobby && !m.state.claim);
let passed = 0; const ok = s => { passed++; console.log('ok ' + s); };

async function lobbyOf(n) {
  const a = await conn(); a.send({ t: 'create', friends: 1 });
  const aj = await wait(a, m => m.t === 'joined' && m.lobby);
  const cs = [a];
  for (let i = 1; i < n; i++) { const c = await conn(); c.send({ t: 'join', code: aj.code }); c.tok = (await wait(c, m => m.t === 'joined')).token; cs.push(c); }
  a.tok = aj.token;
  await wait(a, m => m.t === 'state' && m.lobby && m.state.humanCount === n);
  return { code: aj.code, cs, room: server.rooms.get(aj.code) };
}

(async () => {
  assert.equal(LB.rejoinGraceMs(), 0, 'bench B: Rejoin is offered right away');

  // 1. away line data, then the away person is dropped and the count is right again
  {
    const { code, cs: [a, b, c], room } = await lobbyOf(3);
    from(a); await closed(c);
    const s1 = await wait(a, m => m.t === 'state' && m.lobby && m.state.away && m.state.away.length === 1);
    assert.deepEqual(s1.state.away, ['Player 3']);
    assert.equal(s1.state.humanCount, 3, 'still counted while away');
    ok('a closed page is away: "Player 3" in the away list, still counted');
    const s2 = await wait(a, m => m.t === 'state' && m.lobby && m.state.humanCount === 2, 3000);
    assert.deepEqual(s2.state.away, []);
    assert.equal(room.humans.length, 2);
    ok('after the drop time the away person leaves the lobby and the count is 2');
    const d = await conn(); d.send({ t: 'join', code });
    await wait(d, m => m.t === 'joined');
    const s3 = await wait(a, m => m.t === 'state' && m.lobby && m.state.humanCount === 3);
    assert.ok(s3.state.humans.some(h => h.name === 'Player 3'), 'the free name is used again');
    assert.equal(new Set(s3.state.humans.map(h => h.name)).size, 3, 'no two people share a name');
    ok('a newcomer after the drop joins straight in with a free name');
    [a, b, d].forEach(x => x.w.close());
  }

  // 2. the host keeps the job for the grace time, then the longest-present person takes it
  {
    const { cs: [a, b, c], room } = await lobbyOf(3);
    await sleep(30);
    await closed(a);
    await sleep(120);
    assert.equal(room.humans[0].host, true, 'still host inside the grace');
    ok('the host keeps the job right after leaving');
    const nb = await wait(b, m => m.t === 'state' && m.lobby && m.state.host === true, 2000);
    assert.equal(nb.state.handoff, "You're the host now.");
    const nc = await wait(c, m => m.t === 'state' && m.lobby && m.state.humans.some(h => h.name === 'Player 2' && h.host));
    assert.equal(nc.state.handoff, '', 'only the new and old host get a note');
    ok('after the wait, Player 2 (here longest) is host and reads "You\'re the host now."');
    const a2 = await conn(); a2.send({ t: 'join', code: room.code, token: a.tok });
    const back = await lstate(a2);
    assert.equal(back.state.host, false);
    assert.equal(back.state.handoff, 'Player 2 is the host now.');
    ok('the old host comes back and reads "Player 2 is the host now."');
    from(b); b.send({ t: 'lobby', a: 'role', role: 'blue' });
    const seen = await wait(b, m => m.t === 'state' && m.lobby && m.state.humans.some(h => h.you && h.role === 'blue'));
    assert.equal(seen.state.handoff, '', 'the note goes after the new host taps');
    ok('the host note goes away after that person taps');
    // quick return inside the grace keeps the host
    const r2 = await lobbyOf(2);
    await closed(r2.cs[0]);
    const again = await conn(); again.send({ t: 'join', code: r2.code, token: r2.cs[0].tok });
    const st = await lstate(again);
    assert.equal(st.state.host, true);
    await sleep(500);
    assert.equal(r2.room.humans[0].host, true);
    assert.ok(!r2.room.handoff, 'no handoff for a quick reload');
    ok('a host back inside 10 seconds stays host, no note');
    [a2, b, c, again, r2.cs[1]].forEach(x => x.w.close());
  }

  // 3. never a ghost host: everyone leaves, then a newcomer arrives after the host was dropped
  {
    const { code, cs: [a, b], room } = await lobbyOf(2);
    await closed(a); await closed(b);
    await sleep(900);
    assert.equal(room.humans.length, 0, 'both dropped');
    const n = await conn(); n.send({ t: 'join', code });
    const s = await lstate(n);
    assert.equal(s.state.host, true);
    ok('a lobby left empty gives the next person the host job');
    n.w.close();
  }

  // 4. "Back again?": claim screen, only away places, only from that screen
  {
    const { code, cs: [a, b, c], room } = await lobbyOf(3);
    b.send({ t: 'lobby', a: 'role', role: 'red' });
    await wait(a, m => m.t === 'state' && m.lobby && m.state.humans.some(h => h.name === 'Player 2' && h.role === 'red'));
    await closed(b);
    await wait(a, m => m.t === 'state' && m.lobby && m.state.away.length === 1);
    const n = await conn(); n.send({ t: 'join', code });
    const cl = await wait(n, m => m.t === 'state' && m.lobby && m.state.claim);
    assert.deepEqual(cl.state.claims.map(x => x.name + ' · ' + x.shown), ['Player 2 · Vulture']);
    assert.equal(room.humans.length, 3, 'the person on the claim screen is not in the lobby yet');
    ok('no saved place + someone away: "Back again?" lists only Player 2 · Vulture');
    const p1 = room.humans.find(h => h.name === 'Player 1');
    from(n); n.send({ t: 'lobby', a: 'takeover', id: p1.id });
    const no = await wait(n, m => m.t === 'error');
    assert.equal(no.msg, 'That seat is taken.');
    assert.ok(p1.ws && p1.ws.readyState === 1, 'Player 1 keeps their place');
    ok('a present player cannot be taken');
    // someone already in the lobby cannot take an away place
    from(c); c.send({ t: 'lobby', a: 'takeover', id: room.humans.find(h => h.name === 'Player 2').id });
    await sleep(150);
    assert.ok(!c.q.some(m => m.t === 'joined'), 'no token for a player already in');
    assert.ok(!(room.humans.find(h => h.name === 'Player 2').ws), 'Player 2 still away');
    ok('a player already in the lobby cannot take an away place');
    from(n); n.send({ t: 'lobby', a: 'takeover', id: room.humans.find(h => h.name === 'Player 2').id });
    const j = await wait(n, m => m.t === 'joined');
    assert.equal(j.token, b.tok, 'gets Player 2\'s own place back');
    const me = await lstate(n);
    assert.equal(me.state.you, 'Player 2');
    assert.equal(me.state.humans.find(h => h.you).role, 'red');
    assert.equal(me.state.humanCount, 3);
    ok('tapping "Player 2 · Vulture" takes that place back, animal kept, count 3');
    // new here
    await closed(c);
    await wait(a, m => m.t === 'state' && m.lobby && m.state.away.length === 1);
    const n2 = await conn(); n2.send({ t: 'join', code });
    await wait(n2, m => m.t === 'state' && m.lobby && m.state.claim);
    n2.send({ t: 'lobby', a: 'newhere' });
    const nn = await lstate(n2);
    assert.equal(nn.state.humanCount, 4);
    assert.equal(nn.state.you, 'Player 4');
    ok('"I\'m new here" joins as a new player');
    // the list empties (away person dropped): the waiting phone joins on its own
    const n3 = await conn(); n3.send({ t: 'join', code });
    await wait(n3, m => m.t === 'state' && m.lobby && m.state.claim);
    const auto = await wait(n3, m => m.t === 'state' && m.lobby && !m.state.claim, 3000);
    assert.ok(auto.state.you, 'admitted');
    ok('when nobody is away any more, the claim screen turns into the lobby');
    [a, n, n2, n3].forEach(x => x.w.close());
  }

  // 5. in game: every phone (the hunter too) hears who is away; timer pause up to the limit; Rejoin right away
  {
    const { code, cs: [a, b, c], room } = await lobbyOf(3);
    a.send({ t: 'lobby', a: 'role', role: 'blue' });
    b.send({ t: 'lobby', a: 'role', role: 'red' });
    c.send({ t: 'lobby', a: 'role', role: 'hyena' });
    await wait(a, m => m.t === 'state' && m.lobby && m.state.canStart);
    a.send({ t: 'lobby', a: 'clock', on: true });
    await wait(a, m => m.t === 'state' && m.lobby && m.state.clock === true);
    a.send({ t: 'lobby', a: 'start' });
    await wait(a, m => m.t === 'state' && !m.lobby && m.state.phase);
    room.g.phase = 'play'; room.g.turn = 'red'; server.broadcast(room);
    assert.ok(room.deadline, 'clock running');
    from(a); from(c);
    await closed(b);
    const ha = await wait(c, m => m.t === 'state' && !m.lobby && m.state.away && m.state.away.length === 1);
    assert.deepEqual(ha.state.away, ['vulture']);
    const oa = await wait(a, m => m.t === 'state' && !m.lobby && m.state.away && m.state.away.length === 1);
    assert.deepEqual(oa.state.away, ['vulture']);
    assert.ok(!JSON.stringify(ha.state.away).match(/\d/), 'names only, no squares');
    ok('the hunter and the ostrich both get away: ["vulture"]');
    assert.equal(room.deadline, null, 'clock paused while the vulture is away');
    assert.ok(room.clockAskPause && room.clockAskPause.left > 0);
    assert.equal(oa.state.clockPaused, true);
    ok('the turn timer pauses while someone is away');
    const t0 = Date.now();
    while (!room.deadline && Date.now() - t0 < 3000) await sleep(20);
    assert.ok(room.deadline, 'clock runs again after the pause limit');
    assert.equal(room.clockAskPause, null);
    assert.ok(Date.now() - t0 >= 900, 'waited for the limit');
    ok('after the limit the timer runs again');
    const late = await conn(); late.send({ t: 'join', code });
    const bench = await wait(late, m => m.t === 'state' && m.lobby && m.state.between);
    assert.equal(bench.state.note, LB.LATE_NOTE_REJOIN);
    assert.deepEqual(bench.state.offline.map(o => o.action), ['Rejoin as the vulture']);
    ok('a phone with no saved place sees "Rejoin as the vulture" at once');
    late.send({ t: 'claim', seat: 'red' });
    const ask = await wait(a, m => m.t === 'state' && !m.lobby && m.state.rejoinAsk);
    assert.equal(ask.state.rejoinAsk.seat, 'red');
    ok('the rejoin still asks the table');
    const bb = await conn(); bb.send({ t: 'join', code, token: b.tok });
    await wait(bb, m => m.t === 'state' && !m.lobby && m.state.role === 'red');
    const after = await wait(a, m => m.t === 'state' && !m.lobby && Array.isArray(m.state.away) && !m.state.away.length && !m.state.rejoinAsk);
    assert.ok(after);
    ok('the vulture returns with its own place: the away list and the ask clear');
    [a, c, late, bb].forEach(x => x.w.close());
  }

  // 6. 2-player game: the other phone hears "ostrich" away
  {
    const { cs: [a, b], room } = await lobbyOf(2);
    a.send({ t: 'lobby', a: 'role', role: 'blue' }); b.send({ t: 'lobby', a: 'role', role: 'red' });
    await wait(a, m => m.t === 'state' && m.lobby && m.state.canStart);
    a.send({ t: 'lobby', a: 'start' });
    await wait(b, m => m.t === 'state' && !m.lobby && m.state.phase);
    from(b); await closed(a);
    const v = await wait(b, m => m.t === 'state' && !m.lobby && m.state.away && m.state.away.length);
    assert.deepEqual(v.state.away, ['ostrich']);
    ok('2-player: the vulture hears the ostrich is away');
    b.w.close();
  }

  // 7. robots: a role that turns disabled is skipped quickly
  {
    const { claim } = require('./robots/claim.js');
    const clicks = [];
    const loc = (sel) => ({ count: async () => 1, first: () => ({ click: async (o) => { clicks.push([sel, o && o.timeout]); if (sel.includes('badger')) throw new Error('disabled now'); } }) });
    const page = { locator: loc };
    const t0 = Date.now();
    const got = await claim(page, ['badger', 'hyena'], 50);
    assert.equal(got, 'hyena');
    assert.ok(Date.now() - t0 < 1000);
    assert.equal(clicks[0][1], 50, 'short click timeout');
    ok('robots claim(): a failed click moves to the next role');
  }
  console.log(passed + ' lobby away checks passed');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
