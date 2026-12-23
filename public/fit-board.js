// Fits the whole board between the top bar and the action buttons (Brian, 2026-11-28).
// The board is as wide as the screen allows and its squares are square, so on a short phone (Safari with its bars showing, 390 x 544) the board is
// taller than the room the stage has. It was then clipped inside its own box and the bottom row slipped under the action button.
// FITBOARD.fit() clears any width it set, looks at whether the board is clipped, and if so makes the board just narrow enough for every row to show.
// Nothing changes when there is room: a tall phone keeps the full width. It runs after every paint, on every resize, and whenever the
// message line, the action bar or the hint card changes height (the card sits in its own row just above the buttons, see play-hints.js).
// It never reads anything about the game except the board size (UI._S().cfg), so it shows no hidden information.
(function (root) {
  const $ = id => document.getElementById(id);
  const imp = (el, k, v) => el.style.setProperty(k, v, 'important');
  let raf = 0, busy = false;

  function syncRows(board, cols, rows) {
    const cs = getComputedStyle(board), gap = parseFloat(cs.columnGap) || 0, pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const w = (board.clientWidth - pad - gap * (cols - 1)) / cols;
    if (w > 1) { board.style.gridAutoRows = '0'; board.style.gridTemplateRows = 'repeat(' + rows + ',' + w + 'px)'; }
    return w;
  }
  // Clipped = the last square runs past the bottom of the board's box. (scrollHeight is not used: a theme can draw things inside the board that overflow it for other reasons.)
  const clipped = board => {
    const cells = board.querySelectorAll('.cell'); if (!cells.length) return false;
    const last = cells[cells.length - 1].getBoundingClientRect(), br = board.getBoundingClientRect(), cs = getComputedStyle(board);
    return last.bottom > br.bottom - (parseFloat(cs.borderBottomWidth) || 0) + 1;
  };

  // keep the YOU tag over its square, and the sprites on their squares, when the board changes size
  function followBoard() {
    const board = $('board'), stage = $('stage'); if (!board || !stage) return;
    const cell = board.querySelector('.cell[data-you]'), flag = stage.querySelector('.youflag');
    if (cell && flag && !flag.classList.contains('surprise-you')) {
      const sr = stage.getBoundingClientRect(), cr = cell.getBoundingClientRect();
      flag.style.left = (cr.left - sr.left + cr.width / 2) + 'px'; flag.style.top = (cr.top - sr.top + 1) + 'px';
    }
    if (root.placeMsniff) stage.querySelectorAll(':scope>.msniff').forEach(e => root.placeMsniff(e, board));   // a teammate's sniff tag follows its square too
    const S = root.UI && UI._S && UI._S();
    if (root.FX && FX.relayout) { FX.relayout(); if (S && S.role !== 'hunter' && S.phase && FX.update) { try { FX.update(S, null); } catch (e) {} } }
  }

  function fit() {
    if (busy) return null;
    if ($('boardhold')) return null;   // a frozen picture of the board is up (cutaways.js): the board keeps its size under it, and is fitted when the picture goes
    API.runs = (API.runs || 0) + 1;   // tests read this to check that watching the rows does not start a resize loop
    const board = $('board'), S = root.UI && UI._S && UI._S();
    if (!board || !S || !S.cfg || !board.children.length || !board.offsetParent) return null;
    busy = true;
    try {
      const cols = S.cfg.cols, rows = S.cfg.rows;
      ['width', 'max-width', 'margin-left', 'margin-right'].forEach(k => board.style.removeProperty(k));   // start from the natural size
      const cw0 = syncRows(board, cols, rows);
      let width = null;
      if (cw0 > 1 && clipped(board)) {
        const cs = getComputedStyle(board), gap = parseFloat(cs.columnGap) || 0, rowGap = parseFloat(cs.rowGap) || 0;
        const edge = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
        const vert = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        const allotted = board.getBoundingClientRect().height;                        // the room the stage gives the board
        let cw = (allotted - vert - rowGap * (rows - 1)) / rows;                        // the largest square that lets every row show
        for (let i = 0; i < 10 && cw > 4; i++) {
          width = Math.floor(cw * cols + gap * (cols - 1) + edge);
          imp(board, 'width', width + 'px'); imp(board, 'max-width', width + 'px'); imp(board, 'margin-left', 'auto'); imp(board, 'margin-right', 'auto');
          syncRows(board, cols, rows);
          if (!clipped(board)) break;
          cw -= 1;                                                                    // rounding: a pixel smaller
        }
      }
      const out = { width, natural: width == null };
      followBoard();
      return out;
    } finally { busy = false; }
  }
  // one fit per frame, however many things ask
  function schedule() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; fit(); }); }

  function wire() {
    window.addEventListener('resize', schedule); window.addEventListener('orientationchange', schedule);
    if (window.visualViewport) visualViewport.addEventListener('resize', schedule);
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(schedule);
      ['app', 'msgslot', 'actions', 'playhint'].forEach(id => { const e = $(id); if (e) ro.observe(e); });
      root.FITBOARD_RO = ro;
      // Any row above the board (the header, the bird cards, the message line) that appears or changes height moves the board
      // without resizing it. Watch every row of #app, and rows added later, so the YOU tag and the Nature sprites move with the board (2026-11-29).
      const app = $('app');
      if (app) {
        const rows = () => { for (const e of app.children) ro.observe(e); };
        rows();
        if (typeof MutationObserver === 'function') new MutationObserver(() => { rows(); schedule(); }).observe(app, { childList: true });
      }
    }
  }
  const API = { fit, schedule, observe: e => { if (root.FITBOARD_RO && e) root.FITBOARD_RO.observe(e); } };
  root.FITBOARD = API;
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire(); }
})(typeof window === 'undefined' ? globalThis : window);
