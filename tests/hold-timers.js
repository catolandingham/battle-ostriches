// Runs in the page, before any of the game's scripts (page.addInitScript). Some things are only on the screen for about a second (the frozen board under
// "Look out!", a badger's speech bubble). A slow machine can take longer than that to photograph or measure them. window.__holdTimers() stops the page's
// timers and its Date.now clock where they are; window.__releaseTimers() lets them run on, each with the time it had left. Nothing changes until it is asked.
module.exports = () => {
  const real = window.setTimeout.bind(window), clear = window.clearTimeout.bind(window), now = Date.now.bind(Date), waiting = new Map();
  let id = 1e9, heldAt = null, lost = 0;
  const arm = (k, t) => { t.at = performance.now(); t.real = real(() => { waiting.delete(k); t.f(...t.a); }, t.ms); };
  window.setTimeout = (f, ms, ...a) => { if (typeof f !== 'function') return real(f, ms, ...a); const t = { f, a, ms: +ms || 0 }; waiting.set(++id, t); if (heldAt === null) arm(id, t); return id; };
  window.clearTimeout = k => { const t = waiting.get(k); if (t) { clear(t.real); waiting.delete(k); } else clear(k); };
  Date.now = () => (heldAt === null ? now() : heldAt) - lost;
  window.__holdTimers = () => { if (heldAt !== null) return; heldAt = now(); for (const t of waiting.values()) { clear(t.real); t.ms = Math.max(0, t.ms - (performance.now() - t.at)); } };
  window.__releaseTimers = () => { if (heldAt === null) return; lost += now() - heldAt; heldAt = null; for (const [k, t] of waiting) arm(k, t); };
  // Holds the timers `after` ms after something matching `selector` first appears. Asked for before the thing can appear; the page's own shorter timers still run first.
  window.__holdWhen = (selector, after) => { const seen = () => { if (!document.querySelector(selector)) return false; o.disconnect(); if (after) real(window.__holdTimers, after); else window.__holdTimers(); return true; };
    const o = new MutationObserver(seen); o.observe(document.documentElement, { subtree: true, childList: true, attributes: true }); seen(); };
};
