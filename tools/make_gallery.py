"""Original, fully procedural dark-fantasy manga wallpapers for Ghost Mode 2.0.
Nothing here is traced or copied from any artwork: shapes, noise and screentone are generated.
Usage: python make_gallery.py <out_dir>
Writes <name>.jpg (1920x1080) and <name>.thumb.jpg (480x270) for each scene.
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1920, 1080
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

CRIMSON = np.array([165, 31, 43], np.float32)
WINE = np.array([120, 29, 41], np.float32)
PAPER = np.array([232, 229, 223], np.float32)


def rng_for(seed):
    return np.random.default_rng(seed)


def value_noise(rng, cells):
    gh, gw = cells
    grid = rng.random((gh + 3, gw + 3)).astype(np.float32)
    img = Image.fromarray((grid * 255).astype(np.uint8), "L").resize((W, H), Image.BICUBIC)
    return np.asarray(img, np.float32) / 255.0


def fbm(rng, base, octaves=5):
    tot = np.zeros((H, W), np.float32)
    amp = norm = 0.0
    amp = 1.0
    for o in range(octaves):
        tot += amp * value_noise(rng, (base[0] * 2 ** o, base[1] * 2 ** o))
        norm += amp
        amp *= 0.5
    return tot / norm


def warp(rng, field, strength=(400, 240), base=(3, 5)):
    wx = fbm(rng, base) - 0.5
    wy = fbm(rng, base) - 0.5
    sx = np.clip(xx + wx * strength[0], 0, W - 1).astype(np.int32)
    sy = np.clip(yy + wy * strength[1], 0, H - 1).astype(np.int32)
    return field[sy, sx]


def norm01(a):
    a = a - a.min()
    return a / (a.max() + 1e-6)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def screentone(tone, cell=5, angle=45):
    """Manga screentone: dot size follows the tone (0 black .. 1 white)."""
    a = math.radians(angle)
    u = (xx * math.cos(a) + yy * math.sin(a)) / cell
    v = (-xx * math.sin(a) + yy * math.cos(a)) / cell
    du = u - np.round(u)
    dv = v - np.round(v)
    d = np.sqrt(du * du + dv * dv)  # 0 at the dot centre .. ~0.7 at the corner
    r = np.sqrt(np.clip(tone, 0, 1) / math.pi)  # dot radius giving that coverage
    return smooth(r + 0.08, r - 0.08, d)


def hatch(tone, period=7, angle=-30, width=0.18):
    """Parallel ink lines, denser (thicker) where the tone is dark."""
    a = math.radians(angle)
    p = (xx * math.cos(a) + yy * math.sin(a)) / period
    f = np.abs(p - np.round(p))
    w = width * (1 - np.clip(tone, 0, 1))
    return smooth(w + 0.04, w - 0.04, f)  # 1 on the line


def grain(rng, amount=0.05):
    return (rng.random((H, W)).astype(np.float32) - 0.5) * amount


def ss_layer(draw_fn, scale=2):
    """Draw shapes on a 2x supersampled mask and return a smooth 0..1 mask."""
    img = Image.new("L", (W * scale, H * scale), 0)
    draw_fn(ImageDraw.Draw(img), scale)
    img = img.resize((W, H), Image.LANCZOS)
    return np.asarray(img, np.float32) / 255.0


def compose(gray, red=None, red_color=CRIMSON):
    """gray: 0..1 ink image; red: 0..1 crimson accent amount."""
    rgb = gray[..., None] * PAPER[None, None, :]
    if red is not None:
        r = np.clip(red, 0, 1)[..., None]
        rgb = rgb * (1 - r) + (red_color[None, None, :] * (0.35 + 0.65 * gray[..., None]) + rgb * 0.15) * r
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")


def vignette(strength=0.65):
    cx, cy = W / 2, H * 0.45
    d = np.sqrt(((xx - cx) / (W * 0.62)) ** 2 + ((yy - cy) / (H * 0.7)) ** 2)
    return 1 - strength * smooth(0.45, 1.15, d)


def save(img, name):
    img.save(os.path.join(OUT, name + ".jpg"), quality=86, optimize=True, progressive=True)
    img.resize((480, 270), Image.LANCZOS).save(os.path.join(OUT, name + ".thumb.jpg"), quality=82, optimize=True)
    print("wrote", name)


# ---------------------------------------------------------------- Eclipse
def eclipse():
    rng = rng_for(1689)
    cx, cy, R = W * 0.6, H * 0.36, 150
    dx, dy = xx - cx, yy - cy
    r = np.sqrt(dx * dx + dy * dy)
    th = np.arctan2(dy, dx)
    # corona: streaky rays fading outwards
    rays = np.zeros_like(r)
    for k, amp in ((7, .5), (13, .3), (29, .2), (61, .12)):
        rays += amp * (0.5 + 0.5 * np.sin(th * k + rng.random() * 6.28 + np.sin(th * 3) * 1.5))
    rays = rays / 1.12
    outside = np.clip(r - R, 0, None)
    corona = np.exp(-outside / (70 + 120 * rays)) * (r > R)
    rim = np.exp(-np.abs(r - R - 2) / 3.0)
    # storm clouds, lit from the eclipse
    clouds = norm01(warp(rng, fbm(rng, (2, 4), 6), (520, 260)))
    light = np.exp(-r / 900)
    sky = clouds * (0.15 + 0.55 * light) + 0.03
    sky = sky * smooth(-0.2, 0.55, 1 - yy / H * 0.9)
    tone_img = screentone(sky * 0.95, cell=4.5, angle=35) * 0.55 + sky * 0.35
    lines = hatch(sky, period=6, angle=-22) * smooth(0.25, 0.0, sky) * 0.35
    gray = tone_img + corona * 0.35 + rim * 0.9 - lines
    gray = np.where(r < R, 0.0, gray)
    # jagged horizon of rock spires
    def ridge(d, s):
        pts = [(0, H * s)]
        x = 0.0
        while x < W:
            x += rng.uniform(20, 70)
            spike = rng.random() < 0.12
            y = H * (0.78 + 0.06 * math.sin(x / 240)) - (rng.uniform(120, 260) if spike else rng.uniform(0, 60))
            if spike:
                pts += [(x * s - 18 * s, H * 0.8 * s), (x * s, y * s), (x * s + 18 * s, H * 0.8 * s)]
            else:
                pts.append((x * s, y * s))
        pts += [(W * s, H * s), (0, H * s)]
        d.polygon(pts, fill=255)
    hill = ss_layer(ridge)
    gray = gray * (1 - hill)
    red = corona * 0.95 * (r > R + 1) + 0.07 * light * clouds * (1 - hill)
    gray = np.clip((gray + grain(rng, .05)) * vignette(.6), 0, 1)
    save(compose(gray, red * (1 - (r < R))), "eclipse")


# ---------------------------------------------------------------- Gothic castle
def castle():
    rng = rng_for(1347)
    mx, my, MR = W * 0.74, H * 0.27, 112
    r = np.sqrt((xx - mx) ** 2 + (yy - my) ** 2)
    crater = norm01(fbm(rng, (6, 10), 4))
    moon = (r < MR) * (0.78 + 0.22 * crater)
    halo = np.exp(-np.clip(r - MR, 0, None) / 160) * 0.35
    clouds = norm01(warp(rng, fbm(rng, (2, 5), 6), (600, 140)))
    sky = 0.05 + 0.22 * clouds * np.exp(-r / 1100) + halo
    sky = np.clip(sky, 0, 1)
    gray = screentone(sky, cell=4, angle=0) * 0.5 + sky * 0.45
    gray -= hatch(sky, period=5, angle=0, width=.12) * smooth(.2, 0, sky) * .4
    gray = np.maximum(gray, moon)

    def draw(d, s):
        # cliff
        cliff = [(0, H), (0, H * .62), (W * .08, H * .6), (W * .18, H * .55), (W * .26, H * .57), (W * .33, H * .64),
                 (W * .4, H * .7), (W * .48, H * .8), (W * .6, H * .86), (W * .8, H * .9), (W, H * .88), (W, H)]
        d.polygon([(x * s, y * s) for x, y in cliff], fill=255)
        base = H * .57
        towers = [(W * .05, 40, 200), (W * .1, 52, 280), (W * .155, 34, 170), (W * .2, 58, 330),
                  (W * .25, 40, 220), (W * .29, 30, 150)]
        # curtain wall with battlements
        d.rectangle([W * .03 * s, (base - 110) * s, W * .31 * s, (base + 30) * s], fill=255)
        x = W * .03
        while x < W * .31:
            d.rectangle([x * s, (base - 126) * s, (x + 11) * s, (base - 110) * s], fill=255)
            x += 22
        for tx, tw, th in towers:
            top = base - th
            d.rectangle([(tx - tw / 2) * s, top * s, (tx + tw / 2) * s, (base + 30) * s], fill=255)
            # spire roof
            d.polygon([((tx - tw / 2 - 8) * s, top * s), (tx * s, (top - tw * 2.6) * s), ((tx + tw / 2 + 8) * s, top * s)], fill=255)
            d.line([(tx * s, (top - tw * 2.6) * s), (tx * s, (top - tw * 2.6 - 34) * s)], fill=255, width=3 * s)
            # pennant
            py = top - tw * 2.6 - 34
            d.polygon([(tx * s, py * s), ((tx + 30) * s, (py + 6) * s), (tx * s, (py + 12) * s)], fill=255)
        # flock of birds
        for _ in range(9):
            bx, by, bs = rng.uniform(W * .4, W * .66), rng.uniform(H * .12, H * .45), rng.uniform(6, 14)
            d.line([((bx - bs) * s, (by - bs * .4) * s), (bx * s, by * s), ((bx + bs) * s, (by - bs * .4) * s)], fill=255, width=2 * s)
    sil = ss_layer(draw)
    # lit windows
    def win(d, s):
        base = H * .57
        for tx, tw, th in [(W * .1, 52, 280), (W * .2, 58, 330), (W * .25, 40, 220)]:
            for k in range(3):
                wy = base - th + 30 + k * 55
                d.rounded_rectangle([(tx - 4) * s, wy * s, (tx + 4) * s, (wy + 20) * s], radius=4 * s, fill=255)
    windows = ss_layer(win)
    gray = gray * (1 - sil) + windows * 0.5
    red = windows * 0.9 + halo * 0.0
    gray = np.clip((gray + grain(rng, .05)) * vignette(.55), 0, 1)
    save(compose(gray, red, WINE), "castle")


# ---------------------------------------------------------------- Lone sword in the storm
def sword():
    rng = rng_for(1990)
    clouds = norm01(warp(rng, fbm(rng, (2, 3), 6), (700, 300)))
    sky = 0.04 + 0.3 * clouds * smooth(1.1, 0.0, yy / H)
    gray = screentone(sky, cell=4, angle=60) * 0.5 + sky * 0.45
    # rain
    rain = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(rain)
    for _ in range(2600):
        x, y, L = rng.uniform(-200, W), rng.uniform(-50, H), rng.uniform(20, 70)
        d.line([(x, y), (x + L * .35, y + L)], fill=int(rng.uniform(40, 110)), width=1)
    rainm = np.asarray(rain.filter(ImageFilter.GaussianBlur(.6)), np.float32) / 255
    # lightning
    bolt = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(bolt)
    x, y = W * .22, 0.0
    pts = [(x, y)]
    while y < H * .55:
        x += rng.uniform(-40, 40); y += rng.uniform(25, 60)
        pts.append((x, y))
    d.line(pts, fill=255, width=3)
    for i in range(2, len(pts) - 1, 3):
        bx, by = pts[i]
        d.line([(bx, by), (bx + rng.uniform(-90, 90), by + rng.uniform(40, 110))], fill=160, width=1)
    boltm = np.asarray(bolt.filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
    glow = np.asarray(bolt.filter(ImageFilter.GaussianBlur(40)), np.float32) / 255 * 6
    gray = gray + rainm * .5 + boltm + np.clip(glow, 0, .5)

    cx = W * .66
    def draw(d, s):
        hill = [(0, H), (0, H * .84), (W * .3, H * .8), (W * .55, H * .74), (W * .7, H * .73), (W * .85, H * .77), (W, H * .8), (W, H)]
        d.polygon([(x * s, y * s) for x, y in hill], fill=255)
        ground = H * .735
        blade_top = H * .3
        bw = 64
        d.polygon([((cx - bw / 2) * s, blade_top * s), ((cx + bw / 2) * s, blade_top * s),
                   ((cx + bw / 2 - 6) * s, (ground + 30) * s), ((cx - bw / 2 + 6) * s, (ground + 30) * s)], fill=255)
        d.rectangle([(cx - 120) * s, (blade_top - 26) * s, (cx + 120) * s, blade_top * s], fill=255)  # crossguard
        d.rectangle([(cx - 15) * s, (blade_top - 170) * s, (cx + 15) * s, (blade_top - 26) * s], fill=255)  # grip
        d.ellipse([(cx - 26) * s, (blade_top - 212) * s, (cx + 26) * s, (blade_top - 160) * s], fill=255)  # pommel
    sil = ss_layer(draw)
    # rim light on the blade's left edge
    def rimf(d, s):
        blade_top = H * .3
        d.line([((cx - 32 + 3) * s, blade_top * s), ((cx - 32 + 9) * s, (H * .735) * s)], fill=255, width=2 * s)
    rim = ss_layer(rimf)
    gray = gray * (1 - sil) + rim * .7
    horizon = np.exp(-np.abs(yy - H * .74) / 40) * (1 - sil)
    red = horizon * 0.6 * smooth(0, 0.4, clouds)
    gray = np.clip((gray + horizon * .15 + grain(rng, .05)) * vignette(.6), 0, 1)
    save(compose(gray, red), "sword")


# ---------------------------------------------------------------- White feathers (hawk)
def feathers():
    rng = rng_for(1863)
    wash = norm01(warp(rng, fbm(rng, (2, 4), 6), (500, 300)))
    gray = 0.03 + 0.16 * wash
    gray = screentone(gray, cell=4, angle=45) * .4 + gray * .6
    acc = np.zeros((H, W), np.float32)
    for depth in range(3):  # far (blurred, dim) -> near (sharp, bright)
        layer = Image.new("L", (W * 2, H * 2), 0)
        d = ImageDraw.Draw(layer)
        n = (14, 8, 4)[depth]
        for _ in range(n):
            L = rng.uniform(90, 160) * (1 + depth * .55) * 2
            x0, y0 = rng.uniform(0, W * 2), rng.uniform(0, H * 2)
            ang = rng.uniform(0, math.pi * 2)
            bend = rng.uniform(-.25, .25)
            ca, sa = math.cos(ang), math.sin(ang)
            spine = []
            for i in range(41):
                t = i / 40
                off = bend * L * t * t
                spine.append((x0 + ca * L * t - sa * off, y0 + sa * L * t + ca * off))
            d.line(spine, fill=255, width=int(2 + depth))
            for i in range(4, 40):
                t = i / 40
                width = L * .2 * math.sin(math.pi * min(1, t * 1.15)) ** .7
                px, py = spine[i]
                tx, ty = spine[i][0] - spine[i - 1][0], spine[i][1] - spine[i - 1][1]
                tl = math.hypot(tx, ty) or 1
                tx, ty = tx / tl, ty / tl
                for side in (-1, 1):
                    jitter = rng.uniform(.8, 1.1)
                    ex = px + (-ty * side) * width * jitter + tx * width * .55
                    ey = py + (tx * side) * width * jitter + ty * width * .55
                    if rng.random() > .08:  # small gaps like a real vane
                        d.line([(px, py), (ex, ey)], fill=int(170 + 60 * rng.random()), width=1 + depth)
        layer = layer.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur((4, 1.6, 0)[depth]))
        acc = np.maximum(acc, np.asarray(layer, np.float32) / 255 * (.35, .6, .95)[depth])
    halo = np.exp(-np.sqrt((xx - W * .5) ** 2 + (yy - H * .3) ** 2) / 520) * .18
    gray = np.clip((gray + acc + halo + grain(rng, .045)) * vignette(.6), 0, 1)
    red = smooth(.9, .0, yy / H) * 0  # no red: the white hawk is all white ink
    save(compose(gray, None), "feathers")


# ---------------------------------------------------------------- Abyss (God Hand inspired, abstract)
def abyss():
    rng = rng_for(1997 + 7)
    cx, cy = W * .5, H * .46
    dx, dy = xx - cx, yy - cy
    r = np.sqrt(dx * dx + dy * dy) + 1
    th = np.arctan2(dy, dx)
    n = fbm(rng, (3, 5), 5)
    spiral = 0.5 + 0.5 * np.sin(5 * th + 7.5 * np.log(r) + n * 6)
    spiral2 = 0.5 + 0.5 * np.sin(-3 * th + 11 * np.log(r) + n * 4)
    band = smooth(.55, .95, spiral) * .8 + smooth(.7, 1, spiral2) * .3
    fade = smooth(40, 260, r) * np.exp(-r / 1200)
    gray = band * fade * .85
    gray = screentone(gray, cell=4, angle=20) * .45 + gray * .5
    core = np.exp(-r / 120)
    gray = gray * (1 - np.exp(-r / 70))  # black heart
    red = core * 1.4 + band * fade * .06
    gray = np.clip((gray + grain(rng, .05)) * vignette(.5), 0, 1)
    save(compose(np.maximum(gray, core * .25), red), "abyss")


for f in (eclipse, castle, sword, feathers, abyss):
    f()
