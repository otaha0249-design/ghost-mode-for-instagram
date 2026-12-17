"""Generates an original ink-wash wallpaper (white ink wisps on black) for the public release.
Fully procedural, so it can be shared under the project's licence.
Usage: python make_wallpaper.py <output.jpg>
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

W, H = 1920, 1080
rng = np.random.default_rng(1997)


def value_noise(shape, cells):
    """Smooth random field: random grid upscaled with bicubic interpolation."""
    gh, gw = cells
    grid = rng.random((gh + 3, gw + 3)).astype(np.float32)
    img = Image.fromarray((grid * 255).astype(np.uint8), "L")
    img = img.resize((shape[1], shape[0]), Image.BICUBIC)
    return np.asarray(img, dtype=np.float32) / 255.0


def fbm(shape, base, octaves=5):
    total = np.zeros(shape, np.float32)
    amp, norm = 1.0, 0.0
    for o in range(octaves):
        c = (base[0] * 2 ** o, base[1] * 2 ** o)
        total += amp * value_noise(shape, c)
        norm += amp
        amp *= 0.5
    return total / norm


shape = (H, W)
# Domain warping: bend the coordinates with noise so the field looks like flowing smoke/ink
wx = fbm(shape, (3, 5)) - 0.5
wy = fbm(shape, (3, 5)) - 0.5
field = fbm(shape, (2, 4), 6)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
sx = np.clip(xx + wx * 520, 0, W - 1).astype(np.int32)
sy = np.clip(yy + wy * 300, 0, H - 1).astype(np.int32)
warped = field[sy, sx]

# Thin bright "ink edges": take the narrow bands where the field crosses a few levels
bands = np.zeros_like(warped)
for level, width, strength in [(0.42, 0.010, 1.0), (0.50, 0.007, 0.8), (0.58, 0.012, 0.9), (0.66, 0.006, 0.6)]:
    bands += strength * np.exp(-((warped - level) ** 2) / (2 * width ** 2))

# Soft smoke body under the strokes
smoke = np.clip((warped - 0.45) * 2.2, 0, 1) ** 1.6 * 0.35

img = np.clip(bands * 0.85 + smoke, 0, 1)

# Diagonal sweep of light (top-left), dark lower-right like a manga splash page
grad = np.clip(1.15 - (xx / W * 0.55 + yy / H * 0.75), 0.25, 1.0)
img *= grad

out = Image.fromarray((img * 255).astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(1.2))
out.save(sys.argv[1], quality=86, optimize=True)
print("saved", sys.argv[1], out.size)
