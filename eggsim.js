// EXPERIMENT harness (2026-11-30): bot-vs-bot games on the real rules, hunter egg sense off / sense / memory.
// Usage: BO_HUNTER_EGGS=off|sense|memory node eggsim.js <mode: 3hyena|3badger|4hunters|5hyena|5badger> <games> [seed-ignored]
// Prints one JSON line of totals. Each bot sees only its own seat's view (the same shapes the server bots use).
const B = require('./game.js'), AI = require('./ai.js'), T = require('./three.js'), H = require('./hunt.js'), HA = require('./huntai.js'),
  TT = require('./team.js'), TA = require('./teamai.js'), ES = require('./eggsense.js'), K = B.key, D = B.dist;
// a bird that saw the badger dig still knows where it is buried (the bots otherwise only react to hunters they can see)
const moundFor = (bur, mound, at, bird) => bur && mound && mound.seenBy && mound.seenBy.includes(bird) && K(mound.at) === K(at) ? at : null;
const near = (p, eggs) => !!p && eggs.some(e => e.pos && D(e.pos, p) <= 1);
function rec(st, c, eggs) { st.catches.push({ round: c.round, nearEgg: near(c.at, eggs), onEgg: eggs.some(e => e.pos && K(e.pos) === K(c.at)), by: c.by || 'hunter', walked: !!c.walked, ambush: !!c.ambush }); }
function play3(kind) {
  const g = T.newGame3(kind), mem = { red: {}, hunter: {} }, st = { catches: [] }; let k = 0, seen = 0;
  while (g.phase !== 'play') { const m = AI.ostrich(g); g.phase === 'setupEggs' ? B.placeEgg(g, m.p) : (T.placeOstrich3(g, m.p) || T.placeOstrich3(g, g.eggs[1].pos)); }
  while (g.phase === 'play' && k++ < 600) {
    const r = g.turn, t = g.three, eggsBefore = ES.eggs1(g);
    let hv = T.hunterSeenBy(g, r) ? t.h : null, reach = T.hunterRange(g) + (kind === 'hyena' ? 1 : 0);
    if (!hv && r !== 'hunter') { const mm = moundFor(t.burrowed, t.mound, t.h, r); if (mm) { hv = mm; reach = 1; } }
    let ok;
    if (r === 'hunter') { if (t.lastCatch && seen !== t.lastCatch.seq) { seen = t.lastCatch.seq; mem.hunter.reset = true; mem.hunter.lastCatch = t.h.slice(); }
      const v = { cfg: g.cfg, round: g.round, marks: B.visible(g).marks, hunter: t.h, kind: t.kind, sense: t.sense, senseSeq: t.senseSeq, senseRange: T.T3.sense, pounce: t.pounce, burrowed: t.burrowed, dig: t.dig || 0, hmoves: T.hunterMoves(g), seenBirds: T.ambushSight(g) };
      if (ES.on(g)) v.hunterEggs = ES.view(g, t, ES.eggs1(g));
      const m = AI.hunter(v, mem.hunter); ok = m.a === 'hmove' ? T.hunterMove(g, m.p) : T.hunterStay(g); }
    else if (r === 'red') { const v = AI.redView(g), m = AI.dodge(AI.vulture(v, 'normal', mem.red), g.vulture, v.fly.map(p => ({ a: 'fly', p })), hv, reach); ok = m.a === 'fly' ? T.vultureFly3(g, m.p) : T.vultureThrow3(g, m.p); }
    else { const m = AI.ostrichReact(AI.ostrich(g), { at: g.ostrich, hunger: g.hungerLeft, cfg: g.cfg, hv, reach, kicks: T.kickTargets3(g), guard: B.onEgg(g),
        legal: (B.canCarry(g) ? B.ostrichMoves(g, true).map(p => ({ a: 'carry', p })) : []).concat(B.ostrichMoves(g).map(p => ({ a: 'step', p }))) }); ok = T.ostrichAct3(g, m.a, m.p); }
    if (!ok) { st.bad = (st.bad || 0) + 1; T.timeout(g); }
    if (t.lastCatch && t.lastCatch.seq !== st.cseq) { st.cseq = t.lastCatch.seq; rec(st, t.lastCatch, eggsBefore); }
  }
  return { g, st, w: g.winner === 'hunter' ? 'hunter' : g.winner, hunterSide: ['hunter'] };
}
function play4() {
  const g = H.newHunt(), mem = {}, st = { catches: [] };
  for (let i = 0; i < 20 && g.phase !== 'play'; i++) HA.act(g, 'blue', HA.move(g, 'blue', {}));
  for (let i = 0; i < 3000 && g.phase === 'play'; i++) {
    const r = g.turn, eggsBefore = ES.eggs1(g), mm = mem[r] || (mem[r] = {}); let m;
    if (H.isH(r)) { const t = g.hunt; if (t.lastCatch && t.lastCatch.by === r && mm.seenCatch !== t.lastCatch.seq) { mm.seenCatch = t.lastCatch.seq; mm.reset = true; mm.lastCatch = t.hs[r].p.slice(); }
      const v = HA.hunterView(g, r); if (ES.on(g)) v.hunterEggs = ES.view(g, t.hs[r], ES.eggs1(g)); m = AI.hunter(v, mm); }
    else { m = HA.move(g, r, mm); const b = g.hunt.hs.badger;
      if (!H.seen(g, r, 'badger') && moundFor(b.burrowed, g.hunt.mound, b.p, r)) { const at = H.pos(g, r), alt = r === 'blue' ? (B.ostrichMoves(g).map(p => ({ a: 'step', p }))) : B.flyTargets(g).map(p => ({ a: 'fly', p }));
        if (m.p && K(m.p) === K(b.p)) { const a = alt.filter(x => K(x.p) !== K(b.p)); if (a.length) m = a[Math.random() * a.length | 0]; } void at; } }
    if (!HA.act(g, r, m)) { st.bad = (st.bad || 0) + 1; H.timeout(g); }
    const lc = g.hunt.lastCatch; if (lc && lc.seq !== st.cseq) { st.cseq = lc.seq; rec(st, lc, eggsBefore); }
  }
  return { g, st, w: g.winner, hunterSide: ['hyena', 'badger'] };
}
function play5(kind) {
  const g = TT.newTeam(5, kind), mem = {}, st = { catches: [] };
  for (let i = 0; i < 20 && g.phase === 'setup'; i++) for (const s of TT.OS) { const x = TT.setupStep(g, s); if (x !== 'done') { const m = TA.setup(g, s); TT.place(g, s, m.p); } }
  for (let i = 0; i < 3000 && g.phase === 'play'; i++) {
    const s = g.turn, mm = mem[s] || (mem[s] = {}), eggsBefore = TT.eggsT(g);
    let hv = g.h && TT.hunterSeenBy(g, s) ? g.h.p : null, reach = TT.hunterRange(g) + (g.h && g.h.kind === 'hyena' ? 1 : 0);
    if (!hv && s !== 'hunter') { const m0 = moundFor(g.h.burrowed, g.mound, g.h.p, s); if (m0) { hv = m0; reach = 1; } }
    let ok;
    if (s === 'hunter') { if (g.lastCatch && mm.seenCatch !== g.lastCatch.seq) { mm.seenCatch = g.lastCatch.seq; mm.reset = true; mm.lastCatch = g.h.p.slice(); }
      const v = { cfg: g.cfg, round: g.round, hunter: g.h.p, kind: g.h.kind, sense: g.h.sense, senseSeq: g.h.senseSeq, senseRange: TT.TM.sense, pounce: g.h.pounce, burrowed: g.h.burrowed, dig: g.h.dig, hmoves: TT.hunterMoves(g), seenBirds: TT.ambushSight(g), marks: Object.fromEntries(Object.entries(g.marks).filter(([, m]) => m !== 'spotted')) };
      if (ES.on(g)) v.hunterEggs = ES.view(g, g.h, TT.eggsT(g));
      const m = AI.hunter(v, mm); ok = m.a === 'hmove' ? TT.hunterMove(g, m.p) : TT.hunterStay(g); }
    else if (TT.isO(s)) { const m = TA.ostrich(g, s, 'normal', hv, reach); ok = TT.ostrichAct(g, s, m.a, m.p); }
    else { const m = TA.vulture(g, s, 'normal', mm, hv, reach); ok = m.a === 'fly' ? TT.vultureFly(g, s, m.p) : !!TT.vultureThrow(g, s, m.p); }
    if (!ok) { st.bad = (st.bad || 0) + 1; TT.timeout(g); }
    if (g.lastCatch && g.lastCatch.seq !== st.cseq) { st.cseq = g.lastCatch.seq; rec(st, g.lastCatch, eggsBefore); }
  }
  return { g, st, w: g.winner, hunterSide: ['hunter'] };
}
function run(mode, N) {
  const tot = { mode, flag: ES.mode({ cfg: B.CONFIG }), N, win: {}, hunterWins: 0, draws: 0, catches: 0, catchesNearEgg: 0, catchesOnEgg: 0, walked: 0, ambush: 0, firstCatchRounds: [], gamesWithCatch: 0, rounds: 0, bad: 0, unfinished: 0, by: {} };
  for (let i = 0; i < N; i++) {
    const r = mode === '4hunters' ? play4() : mode.startsWith('5') ? play5(mode.slice(1)) : play3(mode.slice(1));
    const { g, st, w } = r; if (g.phase !== 'over') tot.unfinished++;
    tot.win[w] = (tot.win[w] || 0) + 1; tot.by[g.winBy] = (tot.by[g.winBy] || 0) + 1;
    if (r.hunterSide.includes(w)) tot.hunterWins++; if (w === 'none') tot.draws++;
    tot.catches += st.catches.length; tot.catchesNearEgg += st.catches.filter(c => c.nearEgg).length; tot.catchesOnEgg += st.catches.filter(c => c.onEgg).length;
    tot.walked += st.catches.filter(c => c.walked).length; tot.ambush += st.catches.filter(c => c.ambush).length;
    if (st.catches.length) { tot.gamesWithCatch++; tot.firstCatchRounds.push(st.catches[0].round); }
    tot.rounds += g.round; tot.bad += st.bad || 0;
  }
  return tot;
}
module.exports = { run, play3, play4, play5 };
if (require.main === module) { const t = run(process.argv[2], +process.argv[3] || 200); const f = t.firstCatchRounds; t.firstCatchMean = f.length ? f.reduce((a, b) => a + b, 0) / f.length : null; delete t.firstCatchRounds; console.log(JSON.stringify(t)); }
