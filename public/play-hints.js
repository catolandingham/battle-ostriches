// "Did you know?" hints: a short card that shows the first time a new action or rule matters.
// Pacing (Brian, 2026-11-28, P2): an EVENT hint shows once, at the moment its event first happens for that player (on your turn or while you wait).
// A GENERAL tip (what a mark or counter means, what waiting is) shows only between your turns, at most one every 2 rounds (GENERAL below lists them).
// At most one card per turn either way. The card sits in its own solid row just above the action button, never over the turn line (H3).
// Built on the existing just-in-time tips (tutorial.js TUT.tip): same once-only localStorage habit, same bo_tips_off master switch,
// the six old tips it covers (kick, warm, food, carry, sniff, throwtip) are handed over to it while hints are on, and every older tip follows the switch.
// All player-facing words are in the TABLE below (one line each).
// Numbers are never typed here: they come from the rules (state.rules, state.cfg), the same numbers the role card uses.
// Stacking (PR #96): above bubbles (300), below cutaways (400), so it sits at 350.
// Never shows to a computer player (a computer has no phone). In Pass & Play it shows on the phone in hand.
(function (root) {
  const SEEN = 'bo_hint_';            // + animal + '_' + id   (one per hint per animal)
  const DONE = 'bo_hints_done_';      // + animal              (a game finished in that role)
  const SWITCH = 'bo_hints';          // 'on' | 'off' | unset (unset = on for a new player, off after the first finished game)
  const TIPS_OFF = 'bo_tips_off';     // the master switch the older tips already obey
  const SHOW_MS = 15000;              // a hint leaves by itself after this long
  const MIN_MS = 6000;                // a hint stays at least this long, even when the turn moves on, so there is time to read it (Brian, 2026-12-19: hints "pop up super quickly and disappear")
  const OLD_TIPS = ['kick', 'warm', 'food', 'carry', 'sniff', 'throwtip'];

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  // ---- the numbers and positions every trigger reads ----
  const cheb = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  const key = p => p[0] + ',' + p[1];
  const valid = p => Array.isArray(p) && p[0] >= 0 && p[1] >= 0;
  function modeOf(S) {
    const h = S.h3 || {};
    return !S.three ? '2' : h.team ? String(h.n || 4) : h.hunt ? '4h' : '3';
  }
  function ctxOf(S) {
    if (!S || !S.rules || !root.Roles) return null;
    const h = S.h3 || {}, kind = S.role === 'hunter' ? (S.kind || h.kind) : h.kind;
    const animal = root.Roles.animal(h.mySeat || S.role, kind);
    if (!animal) return null;
    const mode = modeOf(S), R = S.rules, c = R.cfg, m = (R.modes && R.modes[mode]) || {};
    const me = animal === 'ostrich' ? S.ostrich : animal === 'vulture' ? S.vulture : (S.hunter || null);
    return { S, h, animal, kind, mode, c, m, me: valid(me) ? me : null, cfg: S.cfg || {}, ko: (m.ko && (m.ko[animal] || m.ko.hyena)) || 0 };
  }
  const sq = n => n === 1 ? '1 square' : n + ' squares';
  // hunters the player can see right now: [{p, kind}]
  function seenHunters(x) {
    const h = x.h, out = [];
    if (Array.isArray(h.hunters)) h.hunters.forEach(q => { if (q && !q.me && valid(q.p)) out.push({ p: q.p, kind: q.kind }); });
    else if (valid(h.hunter)) out.push({ p: h.hunter, kind: h.kind || 'hunter' });
    return out;
  }
  const wrecked = S => Object.keys(S.marks || {}).some(k => S.marks[k] === 'hit' || S.marks[k] === 'stone');
  const eggsOff = (x, mine) => (x.S.eggs || []).filter(e => e && e.alive && !e.carried && valid(e.pos) && (!x.me || key(e.pos) !== key(x.me)) && (mine ? e.mine !== false : e.mine === false));
  const dom = sel => typeof document !== 'undefined' && !!document.querySelector(sel);
  const COUNT = c => '#stats ' + c + ', #h3bar .bchip ' + c;   // a counter: in the top bar with two players, on its animal's chip in every other game
  const mateOf = seat => ({ o1: 'o2', o2: 'o1', v1: 'v2', v2: 'v1' })[seat] || null;
  const AIRY = ['ostrich', 'vulture', 'hyena', 'badger'], BIRDS = ['ostrich', 'vulture'], HUNT = ['hyena', 'badger'];
  const cooling = x => Math.ceil(x.c.warmth / 2);
  // Standing on a rock pile: a vulture only refills by flying and landing on one (game.js vultureFly, team.js too). Staying put after a throw does not.
  const onRock = x => !!(x.me && (x.cfg.rocks || []).some(r => key(r) === key(x.me)));
  // 5 players, hunter phone: the knock-out that just happened was the second of its kind (kind 'v' or 'o') and the hunter has none of the other kind yet.
  const needKind = (x, kind) => { const k = x.h.hkos, c = x.h.lastCatch; return !!(x.mode === '5' && x.h.team && k && c && c.ko && String(c.bird).charAt(0) === kind && k[kind] >= 2 && !k[kind === 'v' ? 'o' : 'v']); };

  // ---- THE TABLE: one row per hint. animal, id, when(x) is the trigger, text(x) is the line. ----
  // Order is priority: the first row that is true and not yet seen is the one shown (at most one per turn).
  // Approved by Snack Quest Chat on Brian's say-so, 2026-11-27 ('push ahead and make decisions and merge'); Brian has not read them yet.
  // A wording change is a one-line edit here.
  const TABLE = [
    // Ostrich (classic, 3 players, Hunters, and each ostrich in the team modes)
    { animal: 'ostrich', act: true, id: 'kick', when: x => !!(x.S.can && x.S.can.kick),
      text: x => `Did you know? As the Ostrich, you can kick an animal that's 1 square away. Tap Kick to push it ${sq(x.c.kick)}${x.mode === '4h' || x.kind === 'badger' ? ` (${x.c.kickBadger} for a badger)` : ''}.` },
    { animal: 'ostrich', id: 'hunter', when: x => x.mode !== '2' && x.mode !== '4' && seenHunters(x).length > 0,
      text: x => `Did you know? You only see a hunter within ${sq(x.m.see || 2)}. If it lands on your square it catches you, and ${x.ko} catches knock you out.` },
    { animal: 'ostrich', id: 'caught', when: x => !!(x.h.lastCatch && x.h.lastCatch.bird === (x.h.mySeat || x.S.role)),
      text: x => `Did you know? When a hunter catches you, you are set down ${sq(x.cfg.scramble || 3)} away. ${x.ko} catches knock you out.` },
    { animal: 'ostrich', id: 'cool', when: x => eggsOff(x, true).some(e => e.coldIn <= cooling(x)),
      text: x => `Did you know? An egg goes cold if you don't stand on it for ${x.c.warmth} rounds. The number on an egg is how many rounds it has left. Walk back to warm it.` },
    { animal: 'ostrich', id: 'mateCool', when: x => !!(x.h.team && eggsOff(x, false).some(e => e.coldIn <= cooling(x))),
      text: x => `Did you know? You can warm your teammate's eggs too. Stand on one before its number runs out.` },
    { animal: 'ostrich', id: 'food', when: x => x.S.hungerLeft <= Math.ceil(x.c.food / 2),
      text: x => `Did you know? You must step on a leaf every ${x.c.food} turns or you starve. You have ${x.S.hungerLeft} turns left.` },
    { animal: 'ostrich', id: 'found', when: x => (x.S.eggs || []).some(e => e && e.alive && valid(e.pos) && x.S.marks && x.S.marks[key(e.pos)] === 'spotted'),
      text: x => `Did you know? A filled egg means the vulture found it. It stays found until you carry it to a new square.` },
    { animal: 'ostrich', act: true, id: 'carry', when: x => !!(x.S.onEgg && x.S.can && x.S.can.carry),
      text: x => `Did you know? You can carry an egg ${sq(x.c.carryWalk)} to hide it somewhere new. Tap Carry, then a square.` },
    { animal: 'ostrich', act: true, id: 'sit', when: x => !!(x.S.onEgg && x.S.can && x.S.can.sit),
      text: x => `Did you know? Tap Sit to stay on your egg and keep it warm. Anyone who can see you can see you sitting.` },
    { animal: 'ostrich', id: 'bounce', when: x => valid(x.S.vulture) && x.me && cheb(x.me, x.S.vulture) <= x.c.throwRange,
      text: x => `Did you know? A stone thrown at your square is kicked back at the vulture. Eggs on the squares next to you are not protected.` },

    // Vulture (classic, 3 players, Hunters, and each vulture in the team modes)
    { animal: 'vulture', act: true, id: 'fly', when: x => !!(x.S.fly && x.S.fly.length),
      text: x => `Did you know? Tap a square to fly up to ${sq(x.c.fly)}. Every landing sniffs for an egg ${sq(x.c.smell)} away.` },
    { animal: 'vulture', id: 'sniff', when: x => !!x.S.sniff,
      text: x => `Did you know? "Egg nearby" means an egg is within ${sq(x.c.smell)} of where you landed, but not which square. A dashed egg marks where one may be.` },
    { animal: 'vulture', id: 'mateSniff', when: x => !!(x.h.team && x.h.mateSniff),
      text: x => `Did you know? You and your teammate share every sniff. Your teammate's answer shows on your board too.` },
    { animal: 'vulture', act: true, id: 'onEgg', when: x => !!(x.me && x.S.marks && x.S.marks[key(x.me)] === 'spotted' && x.S.stones > 0),
      text: x => `Did you know? Landing on an egg finds it. Tap Throw on your own square to smash it.` },
    { animal: 'vulture', act: true, id: 'throw', when: x => x.S.stones > 0 && !!(x.S.throw && x.S.throw.length),
      text: x => `Did you know? Tap Throw to drop your stone on your square or ${sq(x.c.throwRange)} away. It wrecks the square and smashes any egg there.` },
    // 2026-11-28 (Brian): when the vulture is already on a pile with no stone, staying put does not refill. This line comes before noStone so that turn shows this, not "Land on a rock pile".
    { animal: 'vulture', id: 'leavePile', when: x => x.S.stones < 1 && onRock(x),
      text: x => `Did you know? You have to leave this rock pile and land on one again to pick up a new stone.` },
    { animal: 'vulture', id: 'noStone', when: x => x.S.stones < 1 && !onRock(x),
      text: x => `Did you know? You are out of stones. Land on a rock pile to pick up another.` },
    { animal: 'vulture', id: 'kicked', when: x => !!(x.me && valid(x.S.ostrich) && cheb(x.me, x.S.ostrich) <= 1),
      text: x => `Did you know? An ostrich next to you can kick you ${sq(x.c.kick)} straight away from it. Fly out of its reach if you can.` },
    { animal: 'vulture', id: 'hunter', when: x => x.mode !== '2' && x.mode !== '4' && seenHunters(x).length > 0,
      text: x => `Did you know? You only see a hunter within ${sq(x.m.see || 2)}. If it lands on your square it catches you, and ${x.ko} catches knock you out.` },
    { animal: 'vulture', id: 'caught', when: x => !!(x.h.lastCatch && x.h.lastCatch.bird === (x.h.mySeat || x.S.role)),
      text: x => `Did you know? When a hunter catches you, you are set down ${sq(x.cfg.scramble || 3)} away. ${x.ko} catches knock you out.` },
    { animal: 'vulture', id: 'eat', when: x => x.S.hungerLeft <= Math.ceil(x.c.food / 2),
      text: x => `Did you know? The ostrich starves if it does not eat every ${x.c.food} turns. The leaf number at the top is its turns left.` },

    // Hyena and Badger (3 players, Hunters, 2 vs 2 + hunter)
    { animal: 'hyena', id: 'walk', when: x => !!(x.S.hmoves && x.S.hmoves.length),
      text: x => `Did you know? Tap a square to walk up to ${sq(x.m.walk || 2)}. Land on a bird and you catch it. ${x.ko} catches knock a bird out.` },
    { animal: 'hyena', id: 'sense', when: x => x.S.sense != null,
      text: x => `Did you know? Each time you move you learn yes or no: is a bird within ${sq(x.S.senseRange || x.m.sense || 2)}? It does not say which way. A dashed bird outline shows where one may be.` },
    { animal: 'hyena', id: 'pounce', when: x => !!x.S.pounce,
      text: x => `Did you know? You smelled a bird and missed, so you may move ${sq(x.m.pounce || 1)} more. That's a pounce. Tap Stay to skip it.` },
    { animal: 'hyena', id: 'rival', when: x => x.mode === '4h' && seenHunters(x).some(q => x.me && cheb(x.me, q.p) <= 1),
      text: x => `Did you know? If you move onto the other hunter, you push it away.` },
    // 5 players: the hunter wins by knocking out one ostrich and one vulture (Brian, 2026-11-28). Right after it knocks out the second bird of one kind with the other kind untouched, it is told what is still needed. Hunter phone only.
    { animal: HUNT, id: 'needOstrich', when: x => needKind(x, 'v'),
      text: x => `Did you know? Both vultures are out. You still need to knock out an ostrich to win.` },
    { animal: HUNT, id: 'needVulture', when: x => needKind(x, 'o'),
      text: x => `Did you know? Both ostriches are out. You still need to knock out a vulture to win.` },
    { animal: 'hyena', id: 'caught', when: x => !!(x.h.lastCatch && x.h.lastCatch.ko),
      text: x => `Did you know? ${x.ko} catches knock a bird out.${x.mode === '3' && x.m.boost ? ` After a knock-out you move ${sq(x.m.boost)}, with no pounce.` : ''}` },
    { animal: 'badger', id: 'walk', when: x => !!(x.S.hmoves && x.S.hmoves.length),
      text: x => `Did you know? Tap a square to walk up to ${sq(x.m.walk || 2)}. Land on a bird and you catch it. ${x.ko} catches knock a bird out.` },
    { animal: 'badger', id: 'burrow', when: x => !x.S.burrowed,
      text: x => `Did you know? Tap Burrow to hide. Birds within ${sq(x.m.see || 2)} see where.` },
    { animal: 'badger', id: 'sense', when: x => x.S.sense != null,
      text: x => `Did you know? Each time you move you learn yes or no: is a bird within ${sq(x.S.senseRange || x.m.sense || 2)}? It does not say which way. A dashed bird outline shows where one may be.` },
    { animal: 'badger', id: 'ambush', when: x => !!(x.S.burrowed && x.S.seenBirds && x.S.seenBirds.length),
      text: x => `Did you know? A burrowed badger sees the exact square of any bird next to it.` },
    { animal: 'badger', id: 'rival', when: x => x.mode === '4h' && seenHunters(x).some(q => x.me && cheb(x.me, q.p) <= 1),
      text: x => `Did you know? If you move onto the other hunter, you push it away.` },
    { animal: 'badger', id: 'caught', when: x => !!(x.h.lastCatch && x.h.lastCatch.ko),
      text: x => `Did you know? ${x.ko} catches knock a bird out.${x.mode === '3' && x.m.boost ? ` After a knock-out you move ${sq(x.m.boost)}.` : ''}` },

    // ===== What the marks and shadings mean (first time one is on your screen; tap the mark any time to see it again) =====
    // cell: the board square it explains (a tap on a matching square shows it again). head: a header or strip piece it explains. Both are CSS selectors.
    { animal: AIRY, act: true, id: 'mLegal', kind: 'mark', cell: '.cell.legal:not(.target)', when: x => dom('#board .cell.legal:not(.target)'),
      text: x => x.animal === 'vulture' ? `Did you know? Highlighted squares are where you can fly this turn. Tap one to go there.` : `Did you know? Highlighted squares are where you can go this turn. Tap one to go there.` },
    { animal: AIRY, id: 'mYou', kind: 'mark', head: '.youtag', when: x => dom('.youtag'),
      text: x => `Did you know? The YOU tag shows which animal is yours.` },
    { animal: 'vulture', id: 'mTarget', kind: 'mark', cell: '.cell.target', when: x => dom('#board .cell.target'),
      text: x => `Did you know? Marked squares are where you can throw your stone. Tap one to throw.` },
    { animal: 'vulture', id: 'mRockCall', kind: 'mark', cell: '.cell.rockcall', when: x => dom('#board .cell.rockcall'),
      text: x => `Did you know? A glowing rock pile is where you can pick up a stone. You hold up to ${x.c.stones}.` },
    { animal: 'vulture', id: 'mDashed', kind: 'mark', cell: '.cell:has(.cmark.cm-egg:not(.is))', when: x => dom('#board .cmark.cm-egg:not(.is)'),
      text: x => `Did you know? A dashed egg in a corner means an egg may be on that square. You do not know yet.` },
    { animal: 'vulture', id: 'mFilled', kind: 'mark', cell: '.cell.spotted,.cell:has(.cmark.cm-egg.is)', when: x => dom('#board .cell.spotted, #board .cmark.cm-egg.is'),
      text: x => `Did you know? A filled egg means you found an egg on that square. It stays found until the ostrich moves it.` },
    { animal: 'vulture', id: 'mFlash', kind: 'mark', cell: '.cell.snyes,.cell.snno', when: x => dom('#board .cell.snyes, #board .cell.snno'),
      text: x => `Did you know? After you land, the squares around you flash. A yes flash means an egg is within ${sq(x.c.smell)}. A no flash means there is none.` },
    { animal: ['ostrich', 'vulture', 'hyena', 'badger'], id: 'mStripes', kind: 'mark', cell: '.cell.sense', when: x => dom('#board .cell.sense'),
      text: x => x.animal === 'vulture' ? `Did you know? Striped squares are as far as your landing sniffs: ${sq(x.c.smell)} around you.`
        : x.animal === 'ostrich' ? `Did you know? Striped squares are as far as you can see a hunter: ${sq(x.m.see || 2)} around you. Past the stripes a hunter stays hidden.`
        : `Did you know? Striped squares are as far as you can sense a bird: ${sq(x.S.senseRange || x.m.sense || 2)} around you (just the squares next to you when burrowed).` },
    { animal: BIRDS, id: 'mFog', kind: 'mark', cell: '.cell.fog', when: x => x.mode !== '2' && x.mode !== '4' && dom('#board .cell.fog'),
      text: x => `Did you know? Squares farther than ${sq(x.m.see || 2)} from you are fogged: a hunter standing there is hidden from you.` },
    { animal: 'ostrich', id: 'mEggNum', kind: 'mark', cell: '.cell:has(.wnum)', when: x => dom('#board .wnum'),
      text: x => `Did you know? The number on an egg is how many rounds it has left before it goes cold. Standing on it sets it back to ${x.c.warmth}.` },
    { animal: 'ostrich', id: 'mMyEgg', kind: 'mark', cell: '.cell:has(.ic-myegg)', when: x => dom('#board .ic-myegg'),
      text: x => `Did you know? A small egg in a corner is one of your eggs. Only you${x.h.team ? ' and your teammate' : ''} can see where they are.` },
    { animal: AIRY, id: 'mWreck', kind: 'mark', cell: '.cell.hit,.cell.stone', when: x => dom('#board .cell.hit, #board .cell.stone'),
      text: x => `Did you know? An X marks a wrecked square. It is out for good: nobody can land on it.` },
    { animal: AIRY, id: 'mFood', kind: 'mark', cell: '.cell[data-tags~="food"]', when: x => dom('#board .cell[data-tags~="food"]'),
      text: x => x.animal === 'ostrich' ? `Did you know? A leaf is food. Step on one to eat and fill your food count back up.` : `Did you know? A leaf is food for the ostrich. If it does not reach one in time, it starves.` },
    { animal: AIRY, id: 'mRock', kind: 'mark', cell: '.cell[data-tags~="rock"]', when: x => dom('#board .cell[data-tags~="rock"]'),
      text: x => x.animal === 'vulture' ? `Did you know? A rock pile gives you a stone. Land on one to pick up a stone (you hold up to ${x.c.stones}).` : `Did you know? A rock pile is where the vulture picks up a stone to throw.` },
    { animal: HUNT, id: 'mMayBird', kind: 'mark', cell: '.cell.maybird', when: x => dom('#board .cell.maybird'),
      text: x => `Did you know? A dashed bird outline marks a square where a bird may be. It is a guess from your sense, not a sighting.` },
    { animal: AIRY, id: 'mMound', kind: 'mark', cell: '.cell:has(.pc.bur)', when: x => dom('#board .pc.bur'),
      text: x => x.animal === 'badger' ? `Did you know? The mound is you, burrowed. Move to come back up.` : `Did you know? A mound is a badger that burrowed. A bird within ${sq(x.m.see || 2)} sees where it dug in.` },
    { animal: AIRY, id: 'mHearts', kind: 'mark', head: '.heart', when: x => dom('.heart'),
      text: x => `Did you know? Each heart is one catch a bird can still take. A caught bird loses a heart, and with none left it is knocked out.` },
    { animal: AIRY, id: 'mClaws', kind: 'mark', head: '.claws', when: x => dom('.claws'),
      text: x => `Did you know? Each set of scratches on a hunter is one catch it has made.` },
    { animal: AIRY, id: 'mFoodChip', kind: 'mark', head: COUNT('.hh'), when: x => dom(COUNT('.hh')),
      text: x => x.animal === 'ostrich' ? `Did you know? The leaf number at the top is how many turns you have left to eat.` : `Did you know? The leaf number at the top is how many turns the ostrich has left to eat.` },
    { animal: AIRY, id: 'mStoneChip', kind: 'mark', head: COUNT('.hs'), when: x => dom(COUNT('.hs')),
      text: x => `Did you know? The stone number at the top is the stones the vulture holds, out of the most it can hold (${x.c.stones}).` },
    { animal: AIRY, id: 'mEggChip', kind: 'mark', head: COUNT('.he'), when: x => dom(COUNT('.he')),
      text: x => `Did you know? The egg number at the top is the eggs still alive, out of the eggs at the start.` },
    { animal: AIRY, id: 'mRound', kind: 'mark', head: '#roundsLeft', when: x => x.S.round > 1,
      text: x => `Did you know? The round counter at the top shows the round out of ${x.c.rounds}. ${x.animal === 'ostrich' ? `You win if an egg is still alive at the end.` : x.animal === 'vulture' ? `If an egg lasts all ${x.c.rounds} rounds, you lose.` : `If an egg lasts all ${x.c.rounds} rounds, the hunters lose.`}` },
    { animal: AIRY, id: 'sTimer', kind: 'scene', head: '#timerToggle', when: x => x.S.showTimers !== false && x.S.clockLeft != null && x.S.clockLeft >= 0,
      text: x => `Did you know? Each turn has a timer of ${Math.round(((x.h.clockMs || x.S.clockMs || 10000)) / 1000)} seconds. When it runs out, your turn ends. Only the host can turn the timer off, with the clock button at the top.` },

    // ===== Scenarios: what is going on right now =====
    { animal: AIRY, id: 'sWait', kind: 'scene', wait: true, when: x => !x.S.myTurn && !x.S.god,
      text: x => `Did you know? When it is not your turn, the other players move. The line above the board says whose turn it is.` },
    { animal: AIRY, id: 'sBot', kind: 'scene', wait: true, when: x => !x.S.myTurn && !x.S.god && !!(x.S.ai || Object.values(x.h.seats || {}).includes('bot')),
      text: x => `Did you know? A computer player takes its turn by itself, by the same rules as you.` },
    { animal: AIRY, id: 'sCutaway', kind: 'scene', when: x => cutNow(x) && !x.S.god,
      text: x => `Did you know? The short cartoon shows what just happened.` },
    { animal: 'ostrich', id: 'sEggGone', kind: 'scene', when: x => (x.S.eggs || []).some(e => e && !e.alive) || x.S.lastCold > 0,
      text: x => `Did you know? A broken or cold egg is gone for good. You win if any egg is still alive after round ${x.c.rounds}.` },
    { animal: 'vulture', id: 'sEggGone', kind: 'scene', when: x => x.S.eggsLeft < (x.cfg.eggs || 0) || x.S.lastCold > 0,
      text: x => `Did you know? Every broken or cold egg counts toward your win. You win when every egg is broken or cold.` },
    { animal: AIRY, id: 'sLast', kind: 'scene', when: x => x.S.round >= x.c.rounds - 2,
      text: x => x.animal === 'ostrich' ? `Did you know? These are the last rounds. Keep one egg alive until round ${x.c.rounds} and you win.`
        : x.animal === 'vulture' ? `Did you know? Only a few rounds are left. If an egg lasts until round ${x.c.rounds}, you lose.`
        : `Did you know? Only a few rounds are left. If an egg lasts until round ${x.c.rounds}, the hunters lose.` },
    { animal: BIRDS, id: 'sMateOut', kind: 'scene', wait: true, when: x => { const m = mateOf(x.h.mySeat), b = x.h.birds; return !!(m && b && b[m] && b[m].out); },
      text: x => `Did you know? Your teammate was knocked out. You play on, and your team's goal is the same.` },
    { animal: BIRDS, id: 'sOut', kind: 'scene', wait: true, god: true, when: x => !!x.S.god,
      text: x => `Did you know? You are out, but you can keep watching. You now see the whole board.` },
  ];

  // ---- event or general (Brian, 2026-11-28, P2) ----
  // General tips are the ones about something that is simply always there: what a mark, a counter or waiting is. They have no moment of their own,
  // so they show only between your turns, at most one every 2 rounds. Every other row is an EVENT hint: it shows once, when its moment first happens.
  // (sTimer is general: the turn timer is on screen from the first turn.) To move a hint from one kind to the other, add or remove its id here.
  const GENERAL = ['mYou', 'mFood', 'mRock', 'mHearts', 'mClaws', 'mFoodChip', 'mStoneChip', 'mEggChip', 'mRound', 'sTimer', 'sWait', 'sBot'];
  const GENERAL_GAP = 2;      // rounds between two general tips
  TABLE.forEach(r => { r.gen = GENERAL.indexOf(r.id) >= 0; });

  // ---- the switch ----
  const seenKey = (animal, id) => SEEN + animal + '_' + id;
  const isNew = animal => !ls.get(DONE + animal);
  // on: the player's choice if they made one, else on for a player who has not finished a game in this role.
  // bo_tips_off ('1') is the existing master off switch; it wins (the test suites set it).
  function enabled(animal) {
    if (ls.get(TIPS_OFF) === '1') return false;
    const v = ls.get(SWITCH);
    if (v === 'on') return true;
    if (v === 'off') return false;
    return animal ? isNew(animal) : true;
  }
  // what the menu label says: the choice if made, else what the next game will do for this player's role
  function labelOn() {
    const S = root.UI && UI._S && UI._S(), x = S && ctxOf(S);
    return enabled(x ? x.animal : null);
  }
  // Turning hints on starts over: every hint can show again, and the older tips and first-time guides (ui.js bo_g_*) with them.
  // Turning them off silences all of it (bo_tips_off is the older tips' switch, bo_hs_off the guides').
  function setOn(on) {
    ls.set(SWITCH, on ? 'on' : 'off');
    if (on) {
      ls.del(TIPS_OFF); ls.del('bo_hs_off');
      try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && (k.indexOf(SEEN) === 0 || k.indexOf('bo_tip_') === 0 || k.indexOf('bo_g_') === 0)) localStorage.removeItem(k); } } catch (e) {}
    } else { ls.set(TIPS_OFF, '1'); ls.set('bo_hs_off', '1'); hide(); }
    paintSwitch();
  }
  function paintSwitch() {
    const on = labelOn(), t = on ? 'Hints on' : 'Hints off';
    ['menuHints', 'hintsBtn2'].forEach(id => { const el = document.getElementById(id); if (!el) return; el.textContent = t; el.setAttribute('aria-label', t); el.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }

  // ---- the card ----
  // Tall phones (Brian, H3): the card is a row of its own in the page flow, just above the action button, covering nothing.
  // Short phones (Brian, 2026-11-28, V2): the card is taken out of the flow and sits over the bottom of the board, so the squares stay full size.
  // It never covers the YOU square or tag, the turn line, or the action button. The card body ignores taps (the X does not), so a square under it can still be tapped.
  // The fill is solid in every theme.
  const SHORT_H = 620;                 // 390x544 (Safari with its bars) is short; 390x844 is tall
  const FLOW_KEEP = 0.9;               // on a short screen the card may sit in the page flow if the board keeps this share of its width
  const isShort = () => typeof window !== 'undefined' && window.innerHeight <= SHORT_H;
  let el = null, hideT = null, shownTurn = null, retryT = null, cur = null, lastGen = null;
  function css() {
    if (document.getElementById('hintsCss')) return;
    const s = document.createElement('style'); s.id = 'hintsCss';
    s.textContent = '#playhint{position:relative;z-index:350;flex:none;align-self:stretch;box-sizing:border-box;display:flex;gap:8px;align-items:flex-start;background:#fff;background-color:#fff;color:#111;border:3px solid #111;border-radius:12px;padding:8px 8px 8px 12px;font:600 15px/1.3 system-ui,sans-serif;box-shadow:0 2px 0 #111;pointer-events:none;width:auto;max-width:none;margin:auto 0 0 0}'
      + '#playhint:not(.hidden)+#actions{margin-top:0!important}'   // on a tall phone the spare room goes above the card, so the card stays right on top of the button
      + '#playhint.overboard{position:absolute;left:0;right:0;width:auto;max-width:none;margin:0;z-index:350}'
      + '#playhint.hidden{display:none}#playhint .hx{pointer-events:auto;flex:none;min-width:44px;min-height:44px;margin:-8px -8px -8px 0;background:transparent;border:0;border-radius:0;box-shadow:none;font:700 22px/1 system-ui,sans-serif;color:#111;cursor:pointer}'
      + '#playhint .ht{flex:1;padding:2px 0;overflow-wrap:anywhere}'
      + '@media (max-width:340px){#playhint{font-size:13px;line-height:1.25;padding:5px 4px 5px 8px;gap:4px}#playhint .hx{margin:-5px -4px -5px 0}}'   // zoomed-in browser: smaller words so the card is shorter
      // bw.css clears every background with html[data-theme="bw"] body *:not(#_a):not(#_b); this has the same :not() padding plus an id, so it wins. A hint and a coach mark keep a solid fill in black and white.
      + '#playhint .hx:not(#_a):not(#_b){border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important}'
      + 'html[data-theme="bw"] #playhint:not(#_a):not(#_b),html[data-theme="bw"] #playhint:not(#_a):not(#_b) .ht,html[data-theme="bw"] #coach:not(#_a):not(#_b){background:#fff!important;background-color:#fff!important;color:#111!important;border-color:#111!important}'
      ;
    document.head.appendChild(s);
  }
  function refit() { if (root.FITBOARD) FITBOARD.fit(); }
  const hits = (a, b) => !!(a && b && a.bottom > b.top + 0.5 && a.top < b.bottom - 0.5 && a.right > b.left + 0.5 && a.left < b.right - 0.5);
  function youBox() {
    const cell = document.querySelector('#board .cell[data-you]');
    const tag = document.querySelector('#stage .youflag, #stage .youtag, .youflag');
    const rs = [];
    if (cell) rs.push(cell.getBoundingClientRect());
    if (tag && tag.offsetParent !== null && !tag.classList.contains('hidden')) rs.push(tag.getBoundingClientRect());
    if (!rs.length) return null;
    return { top: Math.min(...rs.map(r => r.top)), bottom: Math.max(...rs.map(r => r.bottom)), left: Math.min(...rs.map(r => r.left)), right: Math.max(...rs.map(r => r.right)) };
  }
  function clearOver() {
    if (!el) return;
    el.classList.remove('overboard');
    el.style.top = ''; el.style.bottom = ''; el.style.left = ''; el.style.right = ''; el.style.width = ''; el.style.margin = '';
  }
  // On a short phone, park the card just above the button, over the bottom of the board. If that would hide YOU, park it just under the turn line instead.
  function placeOver() {
    const app = document.getElementById('app'), act = document.getElementById('actions'), msg = document.getElementById('msgslot');
    if (!app || !act || !el) return;
    if (getComputedStyle(app).position === 'static') app.style.position = 'relative';
    el.classList.add('overboard');
    const appR = app.getBoundingClientRect(), actR = act.getBoundingClientRect(), h = el.offsetHeight, gap = 6;
    const minTop = (msg && msg.offsetHeight ? msg.getBoundingClientRect().bottom : appR.top) + 4;
    const maxBottom = actR.top - gap;
    const boxAt = top => ({ top, bottom: top + h, left: appR.left, right: appR.right });
    const you = youBox();
    let top = maxBottom - h;
    if (top < minTop) top = minTop;
    if (you && hits(boxAt(top), you)) {
      const alt = minTop;
      if (!hits(boxAt(alt), you)) top = alt;
      else {
        const above = you.top - gap - h, below = you.bottom + gap;
        if (above >= minTop - 0.5 && above + h <= maxBottom + 0.5) top = above;
        else if (below + h <= maxBottom + 0.5 && below >= minTop - 0.5) top = below;
        else {   // no room on the board (a zoomed-in short phone): cover the turn line, and the chips if it must, before the player's own square
          const hud = document.getElementById('hud'), hi = hud && hud.offsetHeight ? hud.getBoundingClientRect().bottom + 2 : appR.top;
          if (above >= hi - 0.5) top = above;
          else if (you.top - gap - hi >= h * 0.5 && !hits(boxAt(hi), you)) top = hi;
        }
      }
    }
    if (top + h > maxBottom) top = maxBottom - h;
    if (top < 0) top = 0;
    el.style.top = (top - appR.top) + 'px'; el.style.bottom = 'auto'; el.style.left = '0'; el.style.right = '0';
  }
  // Put the card in #app, right before the action bar. On a tall phone it stays in the page flow. On a short phone it is pulled out of the flow and laid over the board. Runs on every show and every resize.
  function place() {
    if (!el) return;
    const app = document.getElementById('app'), act = document.getElementById('actions');
    if (app && act && act.parentNode === app) { if (el.parentNode !== app || el.nextElementSibling !== act) app.insertBefore(el, act); }
    else if (app) { if (el.parentNode !== app) app.appendChild(el); }
    else if (el.parentNode !== document.body) document.body.appendChild(el);
    let overlay = isShort() && !el.classList.contains('hidden');
    if (overlay && root.FITBOARD) {   // a zoomed-in browser is short AND narrow: the board is small and there can be spare room under it. Try the card in the page flow; keep it there when the board keeps at least nine tenths of its width and the buttons stay on screen, so the card covers nothing.
      const bd = document.getElementById('board'), size = () => bd ? bd.getBoundingClientRect() : { width: 0, height: 0 };
      el.classList.add('overboard'); FITBOARD.fit(); const full = size();
      clearOver(); FITBOARD.fit(); const now = size(), a = act && act.getBoundingClientRect();   // width AND height: in some themes a squeezed board keeps its width and loses rows instead
      if (full.width > 0 && now.width >= full.width * FLOW_KEEP && now.height >= full.height * FLOW_KEEP && a && a.bottom <= window.innerHeight + 0.5) overlay = false;
    }
    if (!overlay) clearOver();
    else el.classList.add('overboard');   // out of the flow before the board is measured, so the squares stay full size
    refit();
    if (overlay) placeOver();
  }
  // The action the player has picked right now (Fly, Throw, Walk, Kick, Carry...), or null when it is not their turn.
  const actNow = () => { try { return root.UI && UI._mode ? UI._mode() : null; } catch (e) { return null; } };
  function hide() { clearTimeout(hideT); hideT = null; if (el) { el.classList.add('hidden'); clearOver(); } cur = null; refit(); }
  function show(text, id, tk, remind, row) {
    css();
    if (!el) {
      el = document.createElement('div'); el.id = 'playhint'; el.className = 'hidden'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<div class="ht"></div><button type="button" class="hx" aria-label="Close hint">×</button>';
      const x = el.querySelector('.hx'); let t = 0;
      x.addEventListener('touchend', e => { e.preventDefault(); t = Date.now(); hide(); }, { passive: false });
      x.addEventListener('click', e => { e.preventDefault(); if (Date.now() - t > 600) hide(); });
      window.addEventListener('resize', () => { if (el && !el.classList.contains('hidden')) place(); });   // re-place on every resize
      if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (el && !el.classList.contains('hidden')) place(); });
    }
    el.querySelector('.ht').textContent = text; el.dataset.hint = id; el.classList.remove('hidden'); place(); cur = { id, key: tk, remind: !!remind, act: !!(row && row.act), mode: actNow(), at: Date.now() };
    clearTimeout(hideT); hideT = setTimeout(hide, SHOW_MS);
  }

  // ---- when it is a good moment ----
  function quiet() {
    const q = root.STATUS_QUEUE, st = q && q.state ? q.state() : null;
    if (st && (st.active || st.pending.length)) return false;                       // an announcement is up or waiting
    if (root.CUTAWAYS && (CUTAWAYS.flushing || (CUTAWAYS.busy && CUTAWAYS.busy()))) return false; // a cutaway is playing
    for (const sel of ['#rolecard', '#handoff', '#tut', '#rules']) { const e = document.querySelector(sel); if (e && !e.classList.contains('hidden')) return false; } // a card, the phone hand-over, the intro or the rules is up
    if (document.getElementById('surprise-go')) return false;
    return true;
  }
  function turnKey(x) { return [x.S.round, x.S.turn, x.h.mySeat || x.S.role].join(':'); }

  // The cartoon hint (Brian, 2026-11-28): only right after a cartoon actually played on this phone, in the same turn, never turns later.
  // CUTAWAYS.busy() is true only while a cartoon is on screen (flushing alone is a quiet catch-up with nothing shown).
  let cut = null;           // null, { playing: true } while one is up, then { key } = the turn it ended in
  const cutNow = x => !!(cut && !cut.playing && cut.key === turnKey(x));
  const mine = (r, x) => r.animal === x.animal || (Array.isArray(r.animal) && r.animal.indexOf(x.animal) >= 0);
  const safe = (r, x) => { try { return !!r.when(x); } catch (e) { return false; } };

  // Called at the end of every paint.
  const again = () => { clearTimeout(retryT); retryT = setTimeout(() => { const T = root.UI && UI._S && UI._S(); if (T) check(T); }, 400); };
  function check(S) {
    clearTimeout(retryT); retryT = null;
    const x = S && ctxOf(S);
    if (!x) return hide();
    const tk = turnKey(x);
    if (root.CUTAWAYS && CUTAWAYS.busy && CUTAWAYS.busy()) cut = { playing: true };
    else if (cut && cut.playing) cut = { key: tk };
    else if (cut && cut.key !== tk) cut = null;                                      // the turn moved on: too late to say "just happened"
    if (cut && cut.playing) again();                                                // look again when it is over: a cartoon ending does not repaint by itself
    if (S.phase === 'over') { if (!ls.get(DONE + x.animal)) ls.set(DONE + x.animal, '1'); cut = null; lastGen = null; hide(); return; }
    paintSwitch();
    if (S.phase !== 'play' || S.simple) { hide(); return; }
    // a hint about one action closes as soon as the player switches to another action (Brian, 2026-11-29)
    if (cur && cur.act && actNow() !== cur.mode) hide();
    // a hint belongs to the turn it came up in
    // ...but with computers or quick players the turn can move on in under a second, and the hint is already marked as seen.
    // So it stays until it has been up MIN_MS, then closes. No other hint replaces it in that time.
    if (cur && cur.key && cur.key !== tk && !cur.remind) { if (Date.now() - cur.at < MIN_MS) { again(); return; } hide(); }
    if (!enabled(x.animal)) { hide(); return; }
    if (shownTurn === tk) return;                                                   // one per turn
    if (lastGen != null && S.round < lastGen) lastGen = null;                       // a new game
    // Every unseen row whose moment is true. A knocked-out player (god view) only gets the rows made for it.
    const open = TABLE.filter(r => mine(r, x) && !ls.get(seenKey(x.animal, r.id)) && (S.god ? r.god : !r.god) && safe(r, x));
    // An event hint shows now (the cartoon one first: it is only true for a moment). A general tip waits for a gap between turns, one every GENERAL_GAP rounds.
    // The hunter's "still need one more kind" hint goes first: it is the one that changes what the hunter does next. Then the cartoon hint (true only for a moment), then the other event hints in table order.
    let row = open.find(r => /^need(Ostrich|Vulture)$/.test(r.id)) || open.find(r => r.id === 'sCutaway') || open.find(r => !r.gen);
    if (!row && !S.myTurn && !S.god && (lastGen == null || S.round - lastGen >= GENERAL_GAP)) row = open.find(r => r.gen);
    if (!row) return;
    if (!quiet()) { again(); return; }
    shownTurn = tk; ls.set(seenKey(x.animal, row.id), '1'); if (row.id === 'sCutaway') cut = null; if (row.gen) lastGen = S.round;
    show(row.text(x), x.animal + ':' + row.id, tk, false, row);
  }

  // Reminders: tap a mark on the board (not a square you can move to), or a counter at the top, to read its explanation again.
  // Always works, even when hints are off or the first-round hints are done. It never counts as a seen hint.
  function remind(S, row, x) { show(row.text(x), 'remind:' + row.id, null, true, row); setTimeout(() => { if (root.UI && UI._tip) UI._tip(null); }, 0); }
  function onTap(e) {
    const S = root.UI && UI._S && UI._S(), x = S && ctxOf(S); if (!x) return;
    const t = e.target; if (!t || !t.closest) return;
    if (t.closest('#playhint')) return;
    const cell = t.closest('#board .cell');
    let hit = null;
    if (cell) {
      if (cell.classList.contains('legal') || cell.classList.contains('target')) return;
      const ms = TABLE.filter(r => r.cell && mine(r, x) && (() => { try { return cell.matches(r.cell); } catch (er) { return false; } })());
      hit = ms.find(r => r.id !== 'mStripes' && r.id !== 'mFog') || ms[0];   // a mark on the square beats the stripes under it
    }
    else hit = TABLE.find(r => r.head && mine(r, x) && t.closest(r.head));
    if (hit) remind(S, hit, x);
  }

  // The older tips this table replaces step aside while hints are on, so one moment never shows two cards.
  function wrapTips() {
    const T = root.TUT; if (!T || !T.tip || T.tip.wrapped) return;
    const old = T.tip, wrapped = (id, text) => {
      const S = root.UI && UI._S && UI._S(), x = S && ctxOf(S);
      if (x && (!enabled(x.animal) || OLD_TIPS.indexOf(id) >= 0)) return; // hints off: no older tips either. Hints on: the table says it instead.
      return old(id, text);
    };
    wrapped.wrapped = true; T.tip = wrapped;
  }

  function wireMenus() {
    const tap = (id) => {
      const b = document.getElementById(id); if (!b || b.dataset.hw) return; b.dataset.hw = '1'; let t = 0;
      const go = () => setOn(!labelOn());
      b.addEventListener('touchend', e => { e.preventDefault(); t = Date.now(); go(); }, { passive: false });
      b.addEventListener('click', e => { e.preventDefault(); if (Date.now() - t > 600) go(); });
    };
    tap('menuHints'); tap('hintsBtn2'); paintSwitch();
    document.addEventListener('click', onTap, true);
    // the menus repaint their labels when opened
    ['moreBtn', 'homeGear'].forEach(id => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => setTimeout(paintSwitch, 0)); });
  }

  const API = { TABLE, GENERAL, GENERAL_GAP, SHORT_H, MIN_MS, check, enabled, setOn, labelOn, hide, ctxOf, modeOf, seenKey, isNew, SWITCH, SEEN, DONE, current: () => cur && cur.id, place };
  root.HINTS = API;
  if (typeof document !== 'undefined') {
    wrapTips();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireMenus); else wireMenus();
  }
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window === 'undefined' ? globalThis : window);
