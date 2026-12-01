// Tap-the-animal action ring. Legal actions only; the buttons under the board stay for keyboard and screen readers.
// North is toward the top of the board (row 0). Sense bearings name that grid; they do not point at a bird.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BORing = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const IDS = ['step', 'carry', 'sit', 'kick', 'fly', 'throw', 'hstay', 'hburst', 'hide'];
  function bearing(dx, dy) {
    if (!dx && !dy) return { key: 'here', name: 'here', dx: 0, dy: 0 };
    const ns = dy < 0 ? 'north' : dy > 0 ? 'south' : '';
    const ew = dx > 0 ? 'east' : dx < 0 ? 'west' : '';
    const name = ns && ew ? ns + ew : (ns || ew);
    const key = name.replace('north', 'N').replace('south', 'S').replace('east', 'E').replace('west', 'W');
    return { key, name, dx, dy };
  }
  function arrowGlyph(dx, dy) {
    const x = Math.sign(dx), y = Math.sign(dy);
    return { '0,-1': '↑', '1,-1': '↗', '1,0': '→', '1,1': '↘', '0,1': '↓', '-1,1': '↙', '-1,0': '←', '-1,-1': '↖' }[x + ',' + y] || '';
  }
  // stored is localStorage bo_timers: '1' on, '0' off. Missing follows the server, and with no server value the timer is off.
  function timersShown(state, stored) {
    if (state && state.clockStopped) return false;
    if (stored === '0') return false;
    if (stored === '1') return true;
    return !!(state && state.showTimers);
  }
  // Step and Fly stay on the ring so the default action can be selected. The glowing squares still do the move.
  function hideItem(S) {
    if (!S.simple || !(S.hideLeft > 0)) return null;
    const me = (S.h3 && S.h3.mySeat) || S.role;
    if (S.veil && (S.veil[me] || (S.role === 'blue' && S.veil.blue) || (S.role === 'red' && S.veil.red) || S.veil.hunter)) return null;
    return { id: 'hide', label: 'Hide', detail: String(S.hideLeft | 0), enabled: true, run: 'hide', count: S.hideLeft | 0 };
  }
  function legalActions(S, mode) {
    if (!S || S.god || S.phase !== 'play' || !S.myTurn) return [];
    const hid = hideItem(S);
    const C = S.cfg || {};
    if (S.role === 'hunter') {
      const k = (S.h3 && S.h3.kind) || S.kind || 'hyena';
      if (S.simple) return [hid, { id: 'hstay', label: 'Stay', detail: 'End your turn.', enabled: true, run: 'hstay' }].filter(Boolean);
      if (S.pounce) return [{ id: 'hstay', label: 'Stay', detail: 'Skip the extra move.', enabled: true, run: 'hstay' }];
      if (k === 'badger') {
        if (S.burrowed) return [{ id: 'hstay', label: 'Stay', detail: 'Stay hidden.', enabled: true, run: 'hstay' }].concat(S.canBurst ? [{ id: 'hburst', label: 'Burst out', detail: 'Come up and shove the hyena away.', enabled: true, run: 'hburst' }] : []);
        return [{ id: 'hstay', label: 'Burrow', detail: S.sense ? 'A bird will see you dig in.' : 'No bird will see you dig in.', enabled: true, run: 'hstay' }];
      }
      return [{ id: 'hstay', label: 'Stay', detail: 'End your turn.', enabled: true, run: 'hstay' }];
    }
    if (S.role === 'blue') {
      const items = [];
      if (mode === 'carry') items.push({ id: 'step', label: 'Move', detail: '', enabled: true, mode: 'step' });
      else if ((S.moves || []).length) items.push({ id: 'step', label: 'Walk', detail: '', enabled: true, mode: 'step' });
      if (S.onEgg && S.can && S.can.carry) items.push({ id: 'carry', label: 'Carry', detail: 'Move the egg 1 square.', enabled: true, mode: 'carry' });
      if (S.onEgg && S.can && S.can.sit) items.push({ id: 'sit', label: 'Sit', detail: 'Warm the egg. The vulture sees you.', enabled: true, act: 'sit' });
      if (S.kickNear) items.push({ id: 'kick', label: 'Kick', detail: mode === 'carry' ? "You can't kick while carrying an egg." : 'A vulture goes straight back. A hunter lands on a random square.', enabled: mode !== 'carry' && !!(S.can && S.can.kick), act: 'kick' });
      if (hid) items.push(hid);
      return items;
    }
    const items = [];
    const stones = S.stones | 0;
    items.push({ id: 'fly', label: 'Fly', detail: '', enabled: true, mode: 'fly' });
    if (stones > 0) items.push({ id: 'throw', label: 'Throw', detail: `Throw at your square or one next to it. Stones ${stones}/${C.stones}.`, enabled: true, mode: 'throw' });
    if (hid) items.push(hid);
    return items;
  }
  function omittedNotes(S) {
    if (!S || S.god || S.phase !== 'play' || !S.myTurn) return [];
    const notes = [];
    if (S.role === 'red' && (S.stones | 0) < 1) notes.push('No stone. Land on a rock pile to pick one up.');
    return notes;
  }
  function hunterNearLabel(kind) { return kind === 'badger' ? 'Badger near!' : 'Hyena near!'; }
  function hunterAlerts(prevKinds, nowKinds) {
    const prev = new Set(prevKinds || []);
    return (nowKinds || []).filter(k => k && !prev.has(k));
  }
  function seenHunterKinds(S) {
    if (!S || S.phase !== 'play' || S.god || S.role === 'hunter' || !S.h3) return [];
    const h = S.h3, me = h.mySeat || S.role, b = h.birds && h.birds[me];
    if (b && b.out) return [];
    if (h.hunt) return (h.hunters || []).filter(x => x && !x.me && x.p && x.p[0] >= 0 && !(x.kind === 'badger' && x.burrowed)).map(x => x.kind);
    if (h.hunter && h.hunter[0] >= 0 && !(h.kind === 'badger' && h.burrowed)) return [h.kind || 'hyena'];
    return [];
  }
  function showSniffPop(blue, yes, found) {
    if (found) return true;
    if (blue && !yes) return false;
    return true;
  }
  let open = false, turnKey = '';
  function clearRing() {
    const root = document.getElementById('aring');
    if (root) root.remove();
  }
  function anchor(S) {
    const board = document.getElementById('board');
    if (!board || !S) return null;
    if (S.role === 'hunter') {
      const pc = board.querySelector('.pc.ph.mine') || board.querySelector('.pc.ph:not(.rival)');
      return pc && pc.closest('.cell');
    }
    return board.querySelector('.cell[data-tags~="me"]');
  }
  function selected() {
    const b = document.querySelector('#actions button.on');
    if (!b) return '';
    const t = b.textContent.replace(/^✓\s*/, '').toLowerCase();
    if (t.startsWith('walk')) return 'step';
    if (t.startsWith('carry') ) return 'carry';
    if (t.startsWith('kick')) return 'kick';
    if (t.startsWith('fly')) return 'fly';
    if (t.startsWith('throw')) return 'throw';
    if (t.startsWith('stop')) return 'hstay';
    return '';
  }
  function arm(el, fn) {
    let t = 0;
    el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    el.addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); t = Date.now(); fn(e); }, { passive: false });
    el.addEventListener('click', e => { e.stopPropagation(); if (Date.now() - t > 600) fn(e); });
  }
  function draw(S, cell) {
    clearRing();
    const items = legalActions(S, selected()).filter(it => IDS.includes(it.id) && it.enabled);
    if (!items.length) { open = false; return; }
    const root = document.createElement('div');
    root.id = 'aring';
    root.setAttribute('role', 'menu');
    root.setAttribute('aria-label', 'Actions');
    root.style.pointerEvents = 'none';
    const board = document.getElementById('board');
    const r = cell.getBoundingClientRect();
    const br = board ? board.getBoundingClientRect() : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    const colW = 104, pillH = 44, gap = 8;
    const colH = items.length * pillH + (items.length - 1) * gap;
    const vw = window.innerWidth, vh = window.innerHeight;
    const blocksMove = (x, y, w, h) => {
      const nodes = document.querySelectorAll('#board .cell.legal');
      for (const n of nodes) {
        const b = n.getBoundingClientRect();
        if (x < b.right - 0.5 && x + w > b.left + 0.5 && y < b.bottom - 0.5 && y + h > b.top + 0.5) return true;
      }
      return x < r.right - 0.5 && x + w > r.left + 0.5 && y < r.bottom - 0.5 && y + h > r.top + 0.5;
    };
    const spots = [
      [br.right + 8, r.top],
      [br.left - colW - 8, r.top],
      [br.left, br.bottom + 8],
      [vw - colW - 8, br.bottom + 8],
      [4, br.top - colH - 8],
      [vw - colW - 8, 4],
      [4, vh - colH - 8],
    ];
    let left = 4, top = 4, placed = false;
    for (const [x0, y0] of spots) {
      const x = Math.max(4, Math.min(x0, vw - colW - 4));
      const y = Math.max(4, Math.min(y0, vh - colH - 4));
      if (!blocksMove(x, y, colW, colH)) { left = x; top = y; placed = true; break; }
    }
    if (!placed) {
      open = false;
      const tap = cell.querySelector('.ring-tap');
      if (tap) {
        tap.classList.remove('open');
        const word = tap.querySelector('.ring-word');
        if (word) word.textContent = 'Actions';
        tap.setAttribute('aria-label', 'Actions');
        tap.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    const on = selected();
    items.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'aring-btn' + (on === it.id ? ' on' : '');
      b.textContent = it.count != null ? it.label + ' ' + it.count : it.label;
      b.title = it.detail;
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-label', it.label + '. ' + it.detail);
      b.style.left = left + 'px';
      b.style.top = (top + i * (pillH + gap)) + 'px';
      b.style.width = colW + 'px';
      b.style.pointerEvents = 'auto';
      arm(b, () => {
        open = false;
        clearRing();
        if (!window.UI) return;
        if (it.mode) UI.setMode(it.mode);
        else if (it.act) UI.act(it.act);
        else if (it.run === 'hstay') UI.send({ t: 'act', a: 'hstay' });
        else if (it.run === 'hide') UI.send({ t: 'act', a: 'hide' });
        else if (it.run === 'hburst') UI.send({ t: 'act', a: 'hburst' });
      });
      root.appendChild(b);
    });
    document.body.appendChild(root);
  }
  function sync(S) {
    if (typeof document === 'undefined') return;
    refreshTimers(S);
    open = false;
    turnKey = '';
    clearRing();
    document.querySelectorAll('.ring-tap').forEach(n => n.remove());
  }
  function refreshTimers(S) {
    if (typeof document === 'undefined') return;
    const stopped = !!(S && S.clockStopped);
    const on = S ? !stopped && S.showTimers !== false : timersShown(S, localStorage.getItem('bo_timers'));
    document.body.classList.toggle('timers-off', !on);
    const b = document.getElementById('timerToggle');
    if (!b) return;
    const host = !S || S.host !== false;
    // Non-hosts still see whether the timer is on, but the button is not tappable.
    if (S && S.host === false) {
      b.disabled = true;
      b.setAttribute('aria-disabled', 'true');
    } else {
      b.disabled = false;
      b.removeAttribute('aria-disabled');
    }
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('on', on);
    if (!b.dataset.icon) { b.dataset.icon = '1'; b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'; } // a clock symbol: lit while the shot clock is on
    const action = host ? (on ? 'Turn timer off' : 'Turn timer on') : (on ? 'Timer on' : 'Timer off');
    b.setAttribute('aria-label', action);
    b.title = action;
  }
  function init() {
    const b = document.getElementById('timerToggle');
    if (b && !b.dataset.wired) {
      b.dataset.wired = '1';
      arm(b, () => {
        const S = window.UI && UI._S ? UI._S() : null;
        if (S && S.host === false) return;
        const on = b.classList.contains('on');
        localStorage.setItem('bo_timers', on ? '0' : '1');
        if (window.UI && UI.send) UI.send({ t: 'lobby', a: 'clock', on: !on });
        refreshTimers(S ? Object.assign({}, S, { clockStopped: on, showTimers: !on }) : S);
      });
    }
    if (!document.body.dataset.ringDoc) {
      document.body.dataset.ringDoc = '1';
      document.addEventListener('click', e => {
        if (!open) return;
        if (e.target.closest && e.target.closest('#aring, .ring-tap')) return;
        open = false;
        clearRing();
        document.querySelectorAll('.ring-tap').forEach(n => { n.classList.remove('open'); const w = n.querySelector('.ring-word'); if (w) w.textContent = 'Actions'; n.setAttribute('aria-label', 'Actions'); n.setAttribute('aria-expanded', 'false'); });
      });
      window.addEventListener('resize', () => { if (open && window.UI && UI._S) sync(UI._S()); });
    }
    refreshTimers(null);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  return { legalActions, omittedNotes, showSniffPop, hunterAlerts, hunterNearLabel, seenHunterKinds, bearing, arrowGlyph, timersShown, sync, refreshTimers, IDS };
});
