// EXPERIMENT (2026-11-30, not built into the game): a hunter senses eggs the same way the vulture does.
// Flag: CONFIG.hunterEggs = 'off' (default) | 'sense' | 'memory'. The env var BO_HUNTER_EGGS overrides it (sims only).
//  - 'sense': after each of its moves (or a stay) the hunter learns yes/no whether a living egg is on its square or next to it
//    (cfg.smellRange, like a vulture landing). Standing on an egg finds it (an exact mark, cleared when the egg moves or dies,
//    like the vulture's found mark). The "egg may be here" outline is the last landing only, like the vulture's.
//  - 'memory': the same, but every "egg may be here" outline is kept until the eggs it smelled are gone (cold or broken).
// Only the hunter itself is told. Nothing here changes what any other seat sees.
const B = require('./game.js'), K = B.key, D = B.dist;
const mode = g => { const m = process.env.BO_HUNTER_EGGS || (g.cfg && g.cfg.hunterEggs) || 'off'; return m === 'sense' || m === 'memory' ? m : 'off'; };
const on = g => mode(g) !== 'off';
// tuning for the experiment (env for sims): range = how far the hunter smells (vulture: cfg.smellRange = 1; 0 = only the egg it stands on);
// fade = forget an outline or found mark after this many rounds (0 = never)
const tune = g => ({ range: process.env.BO_HUNTER_EGG_RANGE != null ? +process.env.BO_HUNTER_EGG_RANGE : g.cfg.smellRange, fade: +(process.env.BO_HUNTER_EGG_FADE || 0) });
// eggs: [{ id, pos, ground }] the living eggs with where they are now (a carried egg counts where its ostrich stands; ground = lying on the board)
function sniff(g, x, at, eggs, guarded) {
  if (!on(g) || !x || !at || at[0] < 0) return null;
  if (process.env.BO_HUNTER_EGG_ONLY && x.kind !== process.env.BO_HUNTER_EGG_ONLY) return null; // tweak test: only this hunter senses eggs
  const M = mode(g), r = tune(g).range, ids = eggs.filter(e => e.pos && D(e.pos, at) <= r).map(e => e.id);
  const here = eggs.find(e => e.ground && e.pos && K(e.pos) === K(at)), found = !!(here && !(guarded && guarded(at)));
  x.eggSniff = { p: at.slice(), yes: ids.length > 0, round: g.round };
  x.eggFound = x.eggFound || {};
  if (found) { x.eggFound[K(at)] = here.id; (x.eggFoundAt = x.eggFoundAt || {})[K(at)] = g.round; }
  const keep = !found && ids.length ? { p: at.slice(), ids, round: g.round } : null;
  if (M === 'memory') { x.eggMem = x.eggMem || []; if (keep) x.eggMem.push(keep); }
  else x.eggMem = keep ? [keep] : [];
  return x.eggSniff;
}
// Call when eggs move or die: a found mark goes when its egg is no longer on that square; outlines go when all their eggs are dead.
function prune(g, x, eggs) {
  if (!on(g) || !x) return;
  const byId = Object.fromEntries(eggs.map(e => [e.id, e]));
  for (const k of Object.keys(x.eggFound || {})) { const e = byId[x.eggFound[k]]; if (!e || !e.ground || K(e.pos) !== k) delete x.eggFound[k]; }
  x.eggMem = (x.eggMem || []).filter(o => o.ids.some(id => byId[id]));
  const f = tune(g).fade; if (f) { x.eggMem = x.eggMem.filter(o => g.round - o.round < f); for (const k of Object.keys(x.eggFound || {})) if (g.round - ((x.eggFoundAt || {})[k] || 0) >= f) delete x.eggFound[k]; }
}
// What the hunter's own phone (and its bot) may know.
function view(g, x, eggs) {
  if (!on(g) || !x || (process.env.BO_HUNTER_EGG_ONLY && x.kind !== process.env.BO_HUNTER_EGG_ONLY)) return null; if (eggs) prune(g, x, eggs);
  return { mode: mode(g), range: tune(g).range, sniff: x.eggSniff || null, found: Object.keys(x.eggFound || {}).map(k => k.split(',').map(Number)), outlines: (x.eggMem || []).map(o => ({ p: o.p.slice(), round: o.round })) };
}
// The living eggs in the 2/3/4-player shape (one ostrich: g.ostrich, g.carrying).
const eggs1 = g => B.aliveEggs(g).map(e => ({ id: e.id, pos: e.pos || (g.carrying === e.id && g.ostrich && g.ostrich[0] >= 0 ? g.ostrich : null), ground: !!e.pos }));
const guard1 = g => p => !!(g.ostrich && g.ostrich[0] >= 0 && K(g.ostrich) === K(p));
// The EGGS room (Brian, 2026-11-30): a room whose code is EGGS plays every game with hunter egg sense, using the vulture's last-landing outlines (not memory of every sniff).
const VARIANT_CODE = 'EGGS';
const isVariantRoom = room => !!(room && String(room.code || '').toUpperCase() === VARIANT_CODE);
function armRoom(room) { if (isVariantRoom(room) && room.g && room.g.cfg && room.g.cfg.hunterEggs !== 'sense') room.g.cfg = Object.assign({}, room.g.cfg, { hunterEggs: 'sense' }); return room; }
module.exports = { VARIANT_CODE, isVariantRoom, armRoom, mode, on, sniff, prune, view, eggs1, guard1 };
