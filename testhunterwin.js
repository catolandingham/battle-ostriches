// Hunter win chips (Brian, 2026-11-28, F3): which birds fade, and when the approved reminder is shown.
const assert = require('assert');
const HW = require('./public/hunter-win.js');
const B = require('./game.js'), T = require('./three.js'), TT = require('./team.js'), H = require('./hunt.js'), S = require('./simple.js');

const ok = (name, fn) => { fn(); console.log('ok', name); };

ok('approved lines', () => {
  assert.equal(HW.LINES.both, 'Knock out an ostrich and a vulture to win.');
  assert.equal(HW.LINES.ostrich, 'Knock out an ostrich to win.');
  assert.equal(HW.LINES.vulture, 'Knock out a vulture to win.');
});

function fiveView(opts = {}) {
  const g = TT.newTeam(5, 'hyena');
  g.phase = 'play';
  if (opts.simple) S.arm(g);
  const hkos = opts.hkos || { o: 0, v: 0 };
  g.h.kos.o = hkos.o; g.h.kos.v = hkos.v;
  const birds = {
    o1: { out: !!opts.o1out, why: opts.o1out ? 'caught' : null, catches: opts.o1out ? 2 : (opts.o1catch || 0) },
    o2: { out: !!opts.o2out, why: opts.o2out ? 'caught' : null, catches: opts.o2out ? 2 : 0 },
    v1: { out: !!opts.v1out, why: opts.v1out ? 'caught' : null, catches: opts.v1out ? 2 : 0 },
    v2: { out: !!opts.v2out, why: opts.v2out ? 'caught' : null, catches: opts.v2out ? 2 : 0 }
  };
  return {
    role: opts.role || 'hunter', phase: opts.phase || 'play', simple: !!g.simple,
    h3: { n: 5, team: true, hunt: false, hkos: { ...g.h.kos }, birds }
  };
}

ok('5p full, start: both-kinds line, nothing fades', () => {
  const S = fiveView();
  assert.deepEqual(HW.progress(S), { fadeO: false, fadeV: false, line: HW.LINES.both });
  assert.equal(HW.fades(S, 'v2', S.h3.birds.v2), false);
  assert.equal(HW.fades(S, 'o1', S.h3.birds.o1), false);
});

ok('5p full, one vulture out: ostrich line, remaining vulture fades, ostriches do not, out bird does not fade', () => {
  const S = fiveView({ hkos: { o: 0, v: 1 }, v1out: true });
  assert.deepEqual(HW.progress(S), { fadeO: false, fadeV: true, line: HW.LINES.ostrich });
  assert.equal(HW.fades(S, 'v1', S.h3.birds.v1), false, 'out bird is not faded');
  assert.equal(HW.fades(S, 'v2', S.h3.birds.v2), true);
  assert.equal(HW.fades(S, 'o1', S.h3.birds.o1), false);
  assert.equal(HW.fades(S, 'o2', S.h3.birds.o2), false);
});

ok('5p full, both vultures out: ostrich line, no still-in vulture to fade', () => {
  const S = fiveView({ hkos: { o: 0, v: 2 }, v1out: true, v2out: true, o1catch: 1 });
  assert.deepEqual(HW.progress(S), { fadeO: false, fadeV: true, line: HW.LINES.ostrich });
  assert.equal(HW.fades(S, 'v1', S.h3.birds.v1), false);
  assert.equal(HW.fades(S, 'v2', S.h3.birds.v2), false);
  assert.equal(HW.fades(S, 'o1', S.h3.birds.o1), false);
});

ok('5p full, one ostrich out: vulture line, remaining ostrich fades', () => {
  const S = fiveView({ hkos: { o: 1, v: 0 }, o1out: true });
  assert.deepEqual(HW.progress(S), { fadeO: true, fadeV: false, line: HW.LINES.vulture });
  assert.equal(HW.fades(S, 'o2', S.h3.birds.o2), true);
  assert.equal(HW.fades(S, 'v1', S.h3.birds.v1), false);
});

ok('5p full, the line is only on the hunter phone, and only while playing', () => {
  const bird = fiveView({ role: 'o1', hkos: { o: 0, v: 1 }, v1out: true });
  assert.equal(HW.progress(bird).line, '');
  assert.equal(HW.progress(bird).fadeV, true, 'fade is public: the remaining vulture no longer counts');
  const over = fiveView({ phase: 'over', hkos: { o: 1, v: 1 }, v1out: true, o1out: true });
  assert.equal(HW.progress(over).line, '');
});

ok('5p simple: no line and no fade, even after one vulture is out (any 2 birds win)', () => {
  const S = fiveView({ simple: true, hkos: { o: 0, v: 1 }, v1out: true });
  assert.equal(S.simple, true);
  assert.deepEqual(HW.progress(S), { fadeO: false, fadeV: false, line: '' });
  assert.equal(HW.fades(S, 'v2', S.h3.birds.v2), false);
});

ok('3-player: no line and no fade (eggs going cold can also win after the vulture is out)', () => {
  const S = { role: 'hunter', phase: 'play', simple: false, h3: { kind: 'hyena', hunt: false, birds: { red: { out: true, catches: 2 }, blue: { out: false, catches: 1 } } } };
  assert.deepEqual(HW.progress(S), { fadeO: false, fadeV: false, line: '' });
  assert.equal(HW.fades(S, 'blue', S.h3.birds.blue), false);
});

ok('Hunters: no line and no fade (the win is a race once both birds are out)', () => {
  const S = { role: 'hyena', phase: 'play', simple: false, h3: { n: 4, hunt: true, hkos: { hyena: 1, badger: 0 }, birds: { red: { out: true, catches: 2 }, blue: { out: false, catches: 0 } } } };
  assert.deepEqual(HW.progress(S), { fadeO: false, fadeV: false, line: '' });
  assert.equal(HW.fades(S, 'blue', S.h3.birds.blue), false);
});

// Sanity: the real 5p engine counts only catch knock-outs toward firstGoal (starved ostrich does not bump kos.o).
ok('5p engine: a starved ostrich plus a caught vulture does not meet the first goal', () => {
  const g = TT.newTeam(5, 'hyena');
  for (const p of [[2, 1], [2, 3]]) TT.place(g, 'o1', p); TT.place(g, 'o1', [1, 1]);
  for (const p of [[6, 1], [6, 3]]) TT.place(g, 'o2', p); TT.place(g, 'o2', [7, 1]);
  TT.knockout(g, 'v1', 'caught');
  TT.knockout(g, 'o1', 'starved');
  assert.equal(g.phase, 'play');
  assert.deepEqual(g.h.kos, { o: 0, v: 1 });
  const view = { role: 'hunter', phase: g.phase, simple: false, h3: { n: 5, hkos: { ...g.h.kos }, birds: { v1: { out: true }, v2: { out: false }, o1: { out: true }, o2: { out: false } } } };
  assert.equal(HW.progress(view).line, HW.LINES.ostrich);
  assert.equal(HW.fades(view, 'v2', view.h3.birds.v2), true);
  assert.equal(HW.fades(view, 'o2', view.h3.birds.o2), false);
});

// The marks on the hunter's chip: one per bird it still has to knock out, crossed off when that bird counts. Read off the real engines.
const RULES = require('./public/roles.js').rulesFromModules();
const five = (g, role) => ({ role: role || 'hunter', phase: g.phase, simple: !!g.simple, rules: RULES, h3: { n: 5, team: true, hkos: { ...g.h.kos }, birds: Object.fromEntries(Object.keys(g.b).map(s => [s, { ...g.b[s] }])) } });
const three = g => ({ role: 'hunter', phase: g.phase, simple: !!g.simple, rules: RULES, h3: { n: 3, birds: JSON.parse(JSON.stringify(g.three.birds)) } });
const marks = v => HW.marks(v).map(m => m.kind + ':' + (m.done || '-')).join(' ');
const new5 = simple => { const g = TT.newTeam(5, 'hyena'); g.phase = 'play'; g.turn = 'v1'; for (const [i, s] of ['o1', 'o2'].entries()) g.b[s].pos = [6 + i, 5]; [[2, 1, 0], [6, 1, 1]].forEach(([x, y, n], id) => g.eggs.push({ id, nest: n, pos: [x, y], alive: true, lastWarm: 0 })); if (simple) S.arm(g); return g; };
const new3 = () => { const g = T.newGame3('hyena', undefined, [3, 3]); for (const p of [[2, 1], [6, 1], [2, 5]]) B.placeEgg(g, p); T.placeOstrich3(g, [6, 5]); return g; };

ok('marks, 3 players: an ostrich and a vulture; a caught bird and a starved bird both count, and all crossed off is a win', () => {
  let g = new3(); assert.equal(marks(three(g)), 'o:- v:-');
  g.three.birds.red.catches = 1; assert.equal(marks(three(g)), 'o:- v:-', 'one catch is not a knock-out');
  T.knockout(g, 'red', 'caught'); assert.equal(g.phase, 'play'); assert.equal(marks(three(g)), 'o:- v:caught');
  T.knockout(g, 'blue', 'starved'); assert.equal(g.winner, 'hunter'); assert.equal(marks(three(g)), 'o:out v:caught');
});
ok('marks, 5 players full rules: only a catch crosses a mark off, and both crossed off is a win', () => {
  let g = new5(); assert.equal(marks(five(g)), 'o:- v:-'); assert.equal(marks(five(g, 'o1')), 'o:- v:-', 'every phone');
  TT.knockout(g, 'o1', 'starved'); assert.equal(marks(five(g)), 'o:- v:-', 'a starved ostrich does not count');
  TT.knockout(g, 'v1', 'caught'); assert.equal(marks(five(g)), 'o:- v:caught'); assert.equal(HW.progress(five(g)).line, HW.LINES.ostrich);
  TT.knockout(g, 'o2', 'caught'); assert.equal(g.winner, 'hunter'); assert.equal(marks(five(g)), 'o:caught v:caught');
  g = new5(); TT.knockout(g, 'v1', 'caught'); TT.knockout(g, 'v2', 'caught'); assert.equal(g.phase, 'play'); assert.equal(marks(five(g)), 'o:- v:caught', 'two vultures are one mark');
  g = new5(); TT.knockout(g, 'o1', 'starved'); TT.knockout(g, 'o2', 'starved'); assert.equal(g.phase, 'play'); assert.equal(marks(five(g)), '', 'no ostrich is left to catch, so the marks could not be true');
});
ok('marks, 5 players simple rules: any two birds, by catches', () => {
  const g = new5(true); assert.equal(marks(five(g)), 'b:- b:-');
  TT.knockout(g, 'o1', 'starved'); assert.equal(marks(five(g)), 'b:- b:-');
  TT.knockout(g, 'v1', 'caught'); assert.equal(marks(five(g)), 'b:caught b:-');
  TT.knockout(g, 'v2', 'caught'); assert.equal(g.winner, 'hunter'); assert.equal(marks(five(g)), 'b:caught b:caught');
});
ok('marks: none in Hunters, without a hunter, or when the goal setting is another one', () => {
  const g = new3(), v = three(g); assert.equal(marks({ ...v, h3: { ...v.h3, hunt: true } }), ''); assert.equal(marks({ role: 'red', phase: 'play' }), '');
  assert.equal(marks({ role: 'v1', phase: 'play', h3: { n: 4, team: true, birds: {} } }), '');
  const other = (m, goal) => ({ ...RULES, modes: { ...RULES.modes, [m]: { ...RULES.modes[m], goal } } });
  assert.equal(marks({ ...v, rules: other('3', { kind: 'catches', n: 4 }) }), ''); assert.equal(marks({ ...five(new5()), rules: other('5', { kind: 'all', n: 0 }) }), '');
});

console.log('PASS testhunterwin.js');
