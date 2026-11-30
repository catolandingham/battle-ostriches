"""Build the stone-on-buried-badger cartoon into the game.

    python3 tools/cutaways/stone_buried_export.py [preview-folder]

Writes public/art/cutaways/spile.webp and sbstreak.webp, and adds (or replaces) the
stone-badger-buried scene in public/cutaway-scenes.js, leaving every other scene as it is.
export.py rewrites that file from the art box and does not know this scene: after running
export.py, run this again. With a preview folder it also writes every step, a contact sheet
and an mp4, drawn the way the phone draws the card.
"""
import sys, os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stone_buried as SB

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ARTDIR = os.path.join(REPO, 'public', 'art', 'cutaways')
SCENEJS = os.path.join(REPO, 'public', 'cutaway-scenes.js')
SRC = '/workspace/bw/scenes/art/moments-b/clean/mound-tunnel.png'
OUT = sys.argv[1] if len(sys.argv) > 1 else None


def make_spile():
    im = Image.open(SRC).convert('RGBA')
    w, h = im.size
    im = im.crop((int(w * 0.36), 0, w, h))  # drop the left-hand speed lines
    # Keep the approved greyscale ink; trim empty margin so the file is tight.
    a = np.array(im)
    ys, xs = np.where(a[..., 3] > 8)
    pad = 8
    x0, y0 = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
    x1, y1 = min(im.size[0], int(xs.max()) + pad + 1), min(im.size[1], int(ys.max()) + pad + 1)
    im = im.crop((x0, y0, x1, y1))
    # Sharp 3x master (~3 times the on-card width).
    tw = int(round(SB.PILE_W * 3))
    th = int(round(tw * im.size[1] / im.size[0]))
    im = im.resize((tw, th), Image.Resampling.LANCZOS)
    path = os.path.join(ARTDIR, 'spile.webp')
    im.save(path, 'WEBP', lossless=True, method=6)
    return path, im.size


def make_streak():
    # Short dark dash, used as a motion streak behind the flying stone.
    W, H, Q = 48, 16, 8
    im = Image.new('RGBA', (W * Q, H * Q), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.line([(2 * Q, H * Q // 2), ((W - 2) * Q, H * Q // 2)], fill=(17, 17, 17, 255), width=3 * Q)
    im = im.resize((W, H), Image.Resampling.LANCZOS)
    path = os.path.join(ARTDIR, 'sbstreak.webp')
    im.save(path, 'WEBP', lossless=True, method=6)
    return path


def to_game(steps):
    names = sorted({L[0] for ls in steps for L in ls})
    out = []
    for ls in steps:
        st = []
        for L in ls:
            name, x, y, w, h = L[0], L[1], L[2], L[3], L[4]
            rot = L[5] if len(L) > 5 else 0
            a = L[6] if len(L) > 6 else 1
            row = [names.index(name), round(float(x), 2), round(float(y), 2), round(float(w), 2), round(float(h), 2)]
            if rot or a < 1:
                row.append(round(float(rot), 2))
            if a < 1:
                row.append(round(float(a), 3))
            st.append(row)
        out.append(st)
    return {'sprites': names, 'steps': out}


def merge(data):
    src = open(SCENEJS).read()
    head, rest = src.split('  const ART = ', 1)
    body, tail = rest.split(';\n', 1)
    ART = json.loads(body)
    ART['sprites']['spile'] = '/art/cutaways/spile.webp'
    ART['sprites']['sbstreak'] = '/art/cutaways/sbstreak.webp'
    ART['sprites'] = dict(sorted(ART['sprites'].items()))
    ART['scenes'][SB.SID] = data
    open(SCENEJS, 'w').write(head + '  const ART = ' + json.dumps(ART, separators=(',', ':')) + ';\n' + tail)
    return ART


def draw_step(ART, scene, fi):
    pics = {}
    def pic(g):
        if g not in pics:
            pics[g] = Image.open(os.path.join(REPO, 'public') + ART['sprites'][g]).convert('RGBA')
        return pics[g]
    card = Image.new('RGBA', (ART['w'], ART['h']), (255, 255, 255, 255))
    names, steps = scene['sprites'], scene['steps']
    for row in steps[fi]:
        g = names[row[0]]
        x, y, w, h = row[1], row[2], row[3], row[4]
        rot = row[5] if len(row) > 5 else 0
        a = row[6] if len(row) > 6 else 1
        im = pic(g).resize((max(1, int(round(w))), max(1, int(round(h)))), Image.Resampling.LANCZOS)
        if rot:
            im = im.rotate(rot, expand=True, resample=Image.Resampling.BICUBIC)
        if a < 1:
            im = im.copy()
            alpha = im.split()[-1].point(lambda v, a=a: int(v * a))
            im.putalpha(alpha)
        # rotate expands; place so the unrotated box's center stays put, as the phone does
        if rot:
            cx, cy = x + w / 2, y + h / 2
            x, y = cx - im.size[0] / 2, cy - im.size[1] / 2
        card.alpha_composite(im, (int(round(x)), int(round(y))))
    return card


def preview(ART, data, folder):
    os.makedirs(folder, exist_ok=True)
    scene = ART['scenes'][SB.SID]
    frames = []
    for fi in range(len(scene['steps'])):
        im = draw_step(ART, scene, fi)
        path = os.path.join(folder, f'{fi:02d}.png')
        im.save(path)
        frames.append(im)
    # contact sheet
    tw, th = 168, 206
    thumbs = []
    for fi, im in enumerate(frames):
        t = im.resize((tw, th), Image.Resampling.LANCZOS).convert('RGB')
        t = ImageOps.expand(t, 1, fill=0)
        d = ImageDraw.Draw(t)
        d.text((4, 2), str(fi), fill=(0, 0, 0))
        thumbs.append(t)
    cols = 10
    while len(thumbs) % cols:
        thumbs.append(Image.new('RGB', thumbs[0].size, (128, 128, 128)))
    rows = []
    for i in range(0, len(thumbs), cols):
        row = thumbs[i:i + cols]
        r = Image.new('RGB', (row[0].size[0] * cols, row[0].size[1]), (255, 255, 255))
        for j, t in enumerate(row):
            r.paste(t, (j * t.size[0], 0))
        rows.append(r)
    sheet = Image.new('RGB', (rows[0].size[0], rows[0].size[1] * len(rows)), (255, 255, 255))
    for i, r in enumerate(rows):
        sheet.paste(r, (0, i * r.size[1]))
    sheet_path = os.path.join(folder, 'sheet.png')
    sheet.save(sheet_path)
    # mp4 at 20 fps, hold the last frame
    import subprocess, tempfile, shutil
    tmp = tempfile.mkdtemp()
    try:
        for i, im in enumerate(frames + [frames[-1]] * 8):
            im.save(os.path.join(tmp, f'{i:03d}.png'))
        mp4 = os.path.join(folder, 'scene.mp4')
        subprocess.check_call([
            'ffmpeg', '-y', '-framerate', '20', '-i', os.path.join(tmp, '%03d.png'),
            '-pix_fmt', 'yuv420p', '-crf', '18', mp4
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        shutil.rmtree(tmp)
    print('preview', folder)


def bounds(steps):
    out = []
    for fi, ls in enumerate(steps):
        for L in ls:
            x, y, w, h = L[1], L[2], L[3], L[4]
            if x < -1 or y < -1 or x + w > SB.W + 1 or y + h > SB.H + 1:
                out.append((fi, L[0], x, y, w, h))
    return out


if __name__ == '__main__':
    os.makedirs(ARTDIR, exist_ok=True)
    p, sz = make_spile()
    print('spile', p, sz)
    print('sbstreak', make_streak())
    steps = SB.named_steps()
    b = bounds(steps)
    print('out of card:', b if b else 'none')
    data = to_game(steps)
    ART = merge(data)
    print('scene', SB.SID, 'steps', len(data['steps']), 'sprites', data['sprites'])
    if OUT:
        preview(ART, data, OUT)
