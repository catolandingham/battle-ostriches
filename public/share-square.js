// Two or more animals on one square (Brian, 2026-12-23): each is drawn whole, side by side, none over another.
// The board draws its pieces from three places (ui.js, three-ui.js, and the caught bird), each one filling the square as if it were alone, so they stacked.
// SHARE.apply runs once every piece is on the board and gives each a slot; the slots themselves are in board-layout.css (data-share, data-slot).
// It only counts pieces already drawn on this phone, so it can say nothing the phone was not already showing.
(function (root) {
  const S = () => root.UI && UI._S && UI._S();
  // this phone's own piece on that square, if it is there
  function own(cell) {
    const s = S(); if (!cell || !s || s.god) return null;
    if (s.role === 'hunter') return cell.querySelector(':scope>.pc.ph.mine') || cell.querySelector(':scope>.pc.ph');
    const vulture = s.role === 'red' || /^v/.test(s.role || '');
    return [...cell.querySelectorAll(vulture ? ':scope>.pc.pv,:scope>.pc.ph.bur' : ':scope>.pc.po,:scope>.pc.ph.bur')].find(p => !p.classList.contains('other')) || null;
  }
  // The themes that draw moving birds hide the plain ones. On a hunter's phone nothing stands in for them, so a hidden bird takes no room there.
  const drawn = p => { const s = S(); return !(s && s.role === 'hunter') || getComputedStyle(p).visibility !== 'hidden'; };
  function square(cell) {
    if (!cell) return 1;
    let pcs = [...cell.querySelectorAll(':scope>.pc')];
    if (pcs.length > 1) pcs = pcs.filter(drawn);
    cell.querySelectorAll('[data-slot]').forEach(e => e.removeAttribute('data-slot'));
    if (pcs.length < 2) { cell.removeAttribute('data-share'); return pcs.length; }
    // your own animal comes first (left, or top left), so the YOU tag always has a clear edge to sit on
    const me = own(cell); if (me && pcs.includes(me)) pcs = [me, ...pcs.filter(p => p !== me)];
    cell.dataset.share = Math.min(4, pcs.length);
    pcs.forEach((p, i) => { p.dataset.slot = Math.min(3, i); });
    // a bird's number goes with its bird
    cell.querySelectorAll(':scope>b.snum').forEach(n => {
      const p = n.classList.contains('me') ? me : n.previousElementSibling;
      if (p && p.dataset && p.dataset.slot != null) n.dataset.slot = p.dataset.slot;
    });
    return pcs.length;
  }
  function apply(board) { if (board) for (const c of board.querySelectorAll('.cell')) if (c.dataset.share || c.querySelector(':scope>.pc~.pc')) square(c); }
  // Where the YOU tag hangs: over the middle of the square, or right on top of your own animal when the square is shared (above an egg, so the egg stays clear).
  function flagAt(cell) {
    const c = cell.getBoundingClientRect(), me = cell.dataset.share ? own(cell) : null;
    if (!me) return { x: c.left + c.width / 2, y: c.top + 1 };
    const p = me.getBoundingClientRect();
    return { x: p.left + p.width / 2, y: cell.querySelector('.cm-egg') ? c.top + 1 : p.top - 2 };
  }
  function flag() {
    const stage = document.getElementById('stage'), cell = document.querySelector('#board .cell[data-you]'), f = stage && stage.querySelector('.youflag:not(.surprise-you)');
    if (!cell || !f) return;
    const s = stage.getBoundingClientRect(), at = flagAt(cell); f.style.left = (at.x - s.left) + 'px'; f.style.top = (at.y - s.top) + 'px';
  }
  // One animal slides off a square where another stays (push-motion.js): the one that stays keeps to its slot until the slide is over.
  // Returns the box the moving one starts from, or null when nobody stays behind.
  function hold(cell, mover, side) {
    if (!cell || ![...cell.querySelectorAll(':scope>.pc')].some(p => p !== mover && drawn(p))) return null;
    const t = mover.cloneNode(true); t.style.cssText = 'opacity:0'; t.removeAttribute('data-slot');
    const first = side < 0 || mover.classList.contains('hhyena') ? cell.querySelector(':scope>.pc') : null;
    cell.insertBefore(t, first); square(cell);
    if (!t.dataset.slot) { t.remove(); square(cell); return null; }
    const r = t.getBoundingClientRect(); t.remove(); flag();
    return r;
  }
  function release(cell) { if (!cell || !cell.dataset.share) return; cell.classList.add('parting'); square(cell); flag(); setTimeout(() => cell.classList.remove('parting'), 260); }
  root.SHARE = { apply, own, flagAt, flag, hold, release };
})(window);
