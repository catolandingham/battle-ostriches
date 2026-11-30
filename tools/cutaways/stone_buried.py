"""Stone hits a buried badger: dirt pile, no face; the stone hits the pile and the badger bursts out.

Brian picked this look on 2026-11-30 (version 3 of the review pictures). The vulture throw is the
same as the approved egg-smash (fly in with the stone in its beak, land, rear, flick). Layers are
in 336 x 412 game-card pixels, the same form public/cutaway-scenes.js uses.

Export with:  python3 tools/cutaways/stone_buried_export.py [preview-folder]
Do not run export.py for this scene: that rewrites the whole file and drops the bounce-* cartoons.
"""
import math

W, H = 336, 412
SID = 'stone-badger-buried'

# Ground and vulture poses are copied from egg-smash so the throw matches the approved motion.
GROUND = ('eground', 28.0, 334.46, 292.0, 3.19)
EV_EMPTY = ('evempty', 39.14, 102.27, 142.42, 207.16)
STONE_WH = (35.51, 31.52)

# Dirt pile sits on the ground on the right, with a little room so a squash or jolt stays inside the card.
PILE_W, PILE_H = 158.0, 92.0
PILE_X, PILE_Y = 162.0, 334.46 - 92.0 + 6.0  # 248.46
PILE = ('spile', PILE_X, PILE_Y, PILE_W, PILE_H)
PILE_CX = PILE_X + PILE_W / 2.0  # 241
# The stone lands on the top of the pile.
HIT_CX, HIT_CY = PILE_CX + 8.0, PILE_Y + PILE_H * 0.38
STONE_HIT = (HIT_CX - STONE_WH[0] / 2.0, HIT_CY - STONE_WH[1] / 2.0)

HOLE_W, HOLE_H = 110.5, 52.0
HOLE_X, HOLE_Y = PILE_CX - HOLE_W / 2.0, 334.46 - HOLE_H + 8.0
EYES_W, EYES_H = 122.97, 69.46
EYES_X, EYES_Y = PILE_CX - EYES_W / 2.0, HOLE_Y - 28.0
BPOP_W, BPOP_H = 144.39, 146.51
BPOP_X = PILE_CX - BPOP_W / 2.0
# Start mostly in the hole, then leap. Lifts are in game pixels (scaled from the review clip).
# Review lifts were [0, 50, 110, 165, 175, 158, 150] in a 1260-tall art box.
_SCALE = H / 1260.0
LIFTS = [round(v * _SCALE, 2) for v in (0, 50, 110, 165, 175, 158, 150)]
BPOP_START = HOLE_Y - 36.0  # head just out of the hole at lift 0

# Frame 16 is the last pose with the stone still leaving the beak (same as egg-smash).
STONE_LEAVE = (165.61, 159.32)
LEAVE_C = (STONE_LEAVE[0] + STONE_WH[0] / 2.0, STONE_LEAVE[1] + STONE_WH[1] / 2.0)
HIT_C = (HIT_CX, HIT_CY)


def ease_io(t):
    t = max(0.0, min(1.0, t))
    return 2 * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 2 / 2


def lerp(a, b, t):
    return a + (b - a) * t


def stone_arc(t, arch=28.0):
    """Center of the stone from the flick to the pile, with a small rise in the middle."""
    x = lerp(LEAVE_C[0], HIT_C[0], t)
    y = lerp(LEAVE_C[1], HIT_C[1], t) - math.sin(t * math.pi) * arch
    return x - STONE_WH[0] / 2.0, y - STONE_WH[1] / 2.0


def jolt(fi):
    if fi in (20, 21, 22):
        amp = {20: 3, 21: 4, 22: 2}[fi]
        return (amp if fi % 2 == 0 else -amp, -2 if fi == 21 else 0)
    return (0, 0)


def pile_at(fi):
    jx, jy = jolt(fi)
    # A little wider and shorter on the hit, without leaving the card.
    squash_w, squash_h = (1.05, 1.12) if fi in (20, 21) else (1.0, 1.0)
    w, h = PILE_W * squash_w, PILE_H / squash_h
    # keep the bottom on the ground
    x = PILE_X + (PILE_W - w) / 2.0 + jx
    y = PILE_Y + PILE_H - h + jy
    return ('spile', round(x, 2), round(y, 2), round(w, 2), round(h, 2))


def stone_at(x, y):
    return ('estone', round(x, 2), round(y, 2), STONE_WH[0], STONE_WH[1])


def streak(x, y, w=14.0, h=8.0):
    return ('sbstreak', round(x, 2), round(y, 2), round(w, 2), round(h, 2))


# Egg-smash vulture layers for frames 0-16 (ground + bird + held stone + tip), without the egg.
_FLY = {
    0: [('efly', 9.22, 5.73, 204.26, 150.33), ('estone', 165.19, 56.0, 35.23, 31.27)],
    1: [('efly', 10.42, 15.3, 201.08, 147.99), ('estone', 163.95, 64.79, 34.68, 30.79)],
    2: [('efly', 12.01, 38.44, 197.89, 145.64), ('estone', 163.12, 87.15, 34.13, 30.3)],
    3: [('efly', 13.21, 67.57, 194.71, 143.3), ('estone', 161.88, 115.49, 33.58, 29.81)],
    4: [('efly', 15.2, 97.09, 191.12, 140.66), ('estone', 161.14, 144.13, 32.96, 29.26)],
    5: [('efly', 16.8, 120.23, 187.94, 138.32), ('estone', 160.3, 166.48, 32.42, 28.77)],
    6: [('efly', 18.0, 129.8, 184.75, 135.97), ('estone', 159.07, 175.27, 31.87, 28.29)],
    7: [('efly', 18.8, 130.6, 183.16, 134.8), ('estone', 158.65, 175.68, 31.59, 28.04)],
    8: [('efly', 18.8, 145.76, 183.16, 134.8), ('estone', 158.65, 190.84, 31.59, 28.04)],
    9: [('evstand', 39.14, 102.27, 142.42, 207.16), ('estone', 162.41, 160.52, 35.51, 31.52), ('evstandtip', 159.23, 167.98, 11.98, 17.8)],
    10: [('evstand', 39.14, 102.27, 142.42, 207.16), ('estone', 162.41, 160.52, 35.51, 31.52), ('evstandtip', 159.23, 167.98, 11.98, 17.8)],
    11: [('evstand', 39.14, 102.27, 142.42, 207.16), ('estone', 162.41, 160.52, 35.51, 31.52), ('evstandtip', 159.23, 167.98, 11.98, 17.8)],
    12: [('evrear', 38.74, 92.7, 143.62, 208.9), ('estone', 143.66, 129.8, 35.51, 31.52), ('evreartip', 140.58, 137.42, 11.75, 17.63)],
    13: [('evrear', 38.74, 87.51, 143.62, 208.9), ('estone', 143.66, 124.62, 35.51, 31.52), ('evreartip', 140.58, 132.23, 11.75, 17.63)],
    14: [('evrear', 38.74, 85.92, 143.62, 208.9), ('estone', 143.66, 123.02, 35.51, 31.52), ('evreartip', 140.58, 130.64, 11.75, 17.63)],
    15: [('evthrow', 36.35, 90.31, 148.01, 215.28), ('estone', 162.02, 162.91, 35.51, 31.52)],
    16: [('evthrow', 36.35, 90.31, 148.01, 215.28), ('estone', 165.61, 159.32, 35.51, 31.52)],
}


def named_steps():
    """30 steps of named layers [name, x, y, w, h, rot?, a?]."""
    steps = []
    for fi in range(30):
        ls = [GROUND]
        if fi < 20:
            ls.append(PILE)
        if fi <= 16:
            ls.extend(_FLY[fi])
            if fi == 16:
                # short flick streak just ahead of the stone
                sx, sy = stone_arc(0.12)
                ls.append(streak(sx + 8, sy + 8, 10, 8))
        else:
            ls.append(EV_EMPTY)
            if fi <= 19:
                t = ease_io((fi - 16) / 4.0)
                sx, sy = stone_arc(t)
                ls.append(stone_at(sx, sy))
                if t > 0.08:
                    px, py = stone_arc(max(0.0, t - 0.22))
                    ls.append(streak((px + sx) / 2, (py + sy) / 2 + 4, 16, 9))
            elif fi <= 22:
                jx, jy = jolt(fi)
                if fi < 22:
                    ls.append(pile_at(fi))
                else:
                    ls.append(('holeeyes', round(EYES_X, 2), round(EYES_Y + 4, 2), EYES_W, EYES_H))
                ls.append(stone_at(STONE_HIT[0] + jx + 4, STONE_HIT[1] + jy - 6))
                r = 58 if fi == 21 else 48
                ls.append(('eimpact', round(HIT_CX - r / 2 + jx, 2), round(HIT_CY - r / 2 + jy - 8, 2), float(r), float(r)))
            elif fi == 23:
                ls.append(('holeeyes', round(EYES_X, 2), round(EYES_Y, 2), EYES_W, EYES_H))
                ls.append(stone_at(336 - STONE_WH[0] - 6, 334.46 - STONE_WH[1] - 2))
            else:
                ls.append(('holeempty', round(HOLE_X, 2), round(HOLE_Y, 2), HOLE_W, HOLE_H))
                i = min(fi - 23, 6)
                by = BPOP_START - LIFTS[i]
                ls.append(('bpop', round(BPOP_X, 2), round(by, 2), BPOP_W, BPOP_H))
                ls.append(stone_at(336 - STONE_WH[0] - 6, 334.46 - STONE_WH[1] - 2))
        steps.append(ls)
    # Frames 20-22 already added the pile (or eyes) above; frames 0-19 have the rest pile.
    # But 20-22 also got PILE from the `if fi < 20` branch only, then pile_at for 20-21. Good.
    # Wait: for fi 20-22 I did NOT add PILE in the first branch (fi < 20). Then in elif fi <= 22 I add pile_at or holeeyes. Good.
    return steps


def scene_layers():
    """scenes.py form is not used by export.py for this scene; kept so the scene lives next to the others."""
    return named_steps()


SPRITES = (
    'eground', 'efly', 'evstand', 'evstandtip', 'evrear', 'evreartip', 'evthrow', 'evempty',
    'estone', 'eimpact', 'spile', 'sbstreak', 'holeeyes', 'holeempty', 'bpop',
)
