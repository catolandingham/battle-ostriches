// Runs inside the phone page (page.evaluate). Returns a list of problems with the pieces drawn on the board right now:
// a piece whose box is not on its own square, a piece left hidden while nothing is animating, a YOU tag or ring away from the piece,
// a leftover held board or sliding copy after an animation, a theme sprite outside every square, and a hunter who sees a bird during setup.
function pieceCheck() {
  const out = [], board = document.getElementById('board'); if (!board) return out;
  const busy = !!(document.querySelector('.push-motion,.partial-motion,#cutaway,.cutaway-up,.surprise-slide') || document.documentElement.classList.contains('cutaway-up') || document.documentElement.classList.contains('surprise-slide') || (window.CUTAWAYS && CUTAWAYS.busy && CUTAWAYS.busy()));
  const br = board.getBoundingClientRect();
  for (const pc of board.querySelectorAll('.pc')) {
    const cell = pc.closest('.cell'); if (!cell) { out.push('pc outside any cell'); continue; }
    const r = pc.getBoundingClientRect(), c = cell.getBoundingClientRect(); if (!r.width) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < c.left - 2 || cx > c.right + 2 || cy < c.top - 2 || cy > c.bottom + 2) out.push('pc ' + pc.className + ' center off its cell by ' + Math.round(Math.max(c.left - cx, cx - c.right, c.top - cy, cy - c.bottom)));
    const s = getComputedStyle(pc); const themed = !['classic','bw',null,''].includes(document.documentElement.getAttribute('data-theme')); if (s.visibility === 'hidden' && !busy && !themed) out.push('pc hidden while idle ' + pc.className);
  }
  const ring = board.querySelector('.youring'); const tag = document.querySelector('#stage > .youflag');
  const mine = board.querySelector('.pc.pv, .pc.po, .pc.ph.mine');
  if (ring && !busy) { const rc = ring.closest('.cell'); const mp = [...board.querySelectorAll('.pc')].filter(p => p.closest('.cell') === rc); if (!mp.length) out.push('ring with no piece in its cell'); else if (getComputedStyle(mp[0]).visibility === 'hidden' && ['classic','bw'].includes(document.documentElement.getAttribute('data-theme'))) out.push('ring cell piece hidden');
    if (tag && !tag.classList.contains('surprise-hidden')) { const t = tag.getBoundingClientRect(), c = rc.getBoundingClientRect(); if (Math.abs((t.left + t.right) / 2 - (c.left + c.right) / 2) > 4 || t.bottom > c.top + 6 || t.bottom < c.top - 30) out.push('YOU tag not above ring cell'); } }
  for (const a of document.querySelectorAll('.push-actor')) { const r = a.getBoundingClientRect(); if (!busy) out.push('stray push-actor idle'); else if (r.top > br.bottom + 2 || r.bottom < br.top - 2 || r.left > br.right + 2 || r.right < br.left - 2) out.push('push-actor outside board'); }
  for (const s of document.querySelectorAll('#fx .spr')) { if (busy || s.style.visibility === 'hidden') continue; const r = s.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const inside = [...board.children].some(c => { const q = c.getBoundingClientRect(); return cx >= q.left - 3 && cx <= q.right + 3 && cy >= q.top - 3 && cy <= q.bottom + 3; }); if (!inside) out.push('theme sprite not in any cell'); }
  const S = window.UI && UI._S && UI._S();
  if (S && S.role === 'hunter' && /^setup/.test(S.phase) && board.querySelector('.pc.po,.pc.pv')) out.push('hunter sees a bird during setup');
  if (S && /^setup/.test(S.phase) && !busy && document.querySelector('#boardhold')) out.push('stale boardhold in setup');
  if (S && /^setup/.test(S.phase) && S.role !== 'blue' && S.role !== 'hunter' && board.querySelectorAll('.pc.po').length) out.push('non-ostrich sees ostrich in setup');
  return out;
}
module.exports = pieceCheck;
