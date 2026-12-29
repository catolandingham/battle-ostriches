// Hunter win progress for the chip bar (Brian, 2026-11-28, F3).
// Works in the browser (window.HunterWin) and in Node.
// Approved lines are used only when they are exactly true for that mode.
(function (root) {
  const LINES = {
    both: 'Knock out an ostrich and a vulture to win.',
    ostrich: 'Knock out an ostrich to win.',
    vulture: 'Knock out a vulture to win.'
  };
  const none = () => ({ fadeO: false, fadeV: false, line: '' });
  const kindOf = id => (id === 'blue' || id === 'o1' || id === 'o2' || (typeof id === 'string' && id[0] === 'o')) ? 'o' : 'v';

  // 5-player full rules: the hunter wins at one ostrich and one vulture knocked out by catches
  // (team.js firstGoal). Those are the only seats where the approved lines are exactly true.
  // 5-player simple rules: any 2 birds win, so those lines would be wrong, and every still-in bird still counts.
  // 3-player: both birds must be out, but the hunter can also win if the vulture is out and the eggs go cold,
  // without knocking out the ostrich, so the approved lines are not exactly true. Nothing fades (each still-in bird still counts).
  // Hunters (4 players): both birds out, then a race on knock-outs and catches. The approved lines are not
  // exactly true for one hunter. Nothing fades. The per-hunter scratches stay as a score.
  function progress(S) {
    const h = S && S.h3;
    if (!h) return none();
    const fiveFull = h.n === 5 && !h.hunt && !S.simple;
    if (!fiveFull) return none();
    const needO = !h.hkos || (h.hkos.o | 0) < 1;
    const needV = !h.hkos || (h.hkos.v | 0) < 1;
    const show = S.role === 'hunter' && S.phase === 'play';
    const line = !show ? '' : needO && needV ? LINES.both : needO ? LINES.ostrich : needV ? LINES.vulture : '';
    return { fadeO: !needO, fadeV: !needV, line };
  }

  // A still-in bird whose kind no longer counts toward the hunter's win (5-player full rules only).
  // Out birds are not faded: they keep the OUT look (and the scratches across their hearts if the hunter caught them).
  function fades(S, id, bird) {
    const b = bird || (S && S.h3 && S.h3.birds && S.h3.birds[id]);
    if (!b || b.out) return false;
    const p = progress(S);
    return kindOf(id) === 'o' ? p.fadeO : p.fadeV;
  }

  // The marks on the hunter's chip: one per bird it still has to knock out to win, { kind: 'o' | 'v' | 'b' (any bird), done: null | 'caught' | 'out' }.
  // 3 players: both birds out, caught or starved. (The hunter can also win a little sooner, when the vulture is out and the last egg is gone.)
  // 5 players, full rules: one ostrich and one vulture, by catches, so a starved ostrich crosses nothing off. If both ostriches starve there is no ostrich left to catch; the marks could not be true, so there are none.
  // 5 players, simple rules: any two birds, by catches.
  // No marks in Hunters (it keeps its scratch score), without a hunter, or when CONFIG.hunterGoal is set to another goal.
  function marks(S) {
    const h = S && S.h3; if (!h || h.hunt || !h.birds) return [];
    const goal = m => { const r = S.rules && S.rules.modes && S.rules.modes[m]; return r && r.goal ? r.goal.kind : null; };
    const mark = (kind, done) => ({ kind, done: done || null });
    if (!h.team && h.birds.blue && h.birds.red) {
      if ((goal('3') || 'all') !== 'all') return [];
      return [['o', h.birds.blue], ['v', h.birds.red]].map(([k, b]) => mark(k, b.out && (b.why === 'caught' ? 'caught' : 'out')));
    }
    if (h.n !== 5 || !h.hkos) return [];
    const o = h.hkos.o | 0, v = h.hkos.v | 0;
    if (S.simple) return [0, 1].map(i => mark('b', i < o + v && 'caught'));
    if ((goal('5') || 'first') !== 'first') return [];
    const canStill = (n, a, b) => n > 0 || !h.birds[a].out || !h.birds[b].out;
    if (!canStill(o, 'o1', 'o2') || !canStill(v, 'v1', 'v2')) return [];
    return [mark('o', o > 0 && 'caught'), mark('v', v > 0 && 'caught')];
  }

  const API = { LINES, progress, fades, kindOf, marks };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.HunterWin = API;
})(typeof window !== 'undefined' ? window : global);
