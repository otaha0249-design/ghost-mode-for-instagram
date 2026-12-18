"""Ghost Mode 2.0 toolbar icon: black eclipse disc, crimson corona ring, manga-white ghost."""
import math, sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
S = 512
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
c = S / 2
# corona: crimson ring with uneven rays, blurred
cor = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(cor)
for i in range(180):
    a = i / 180 * 2 * math.pi
    L = 0.86 + 0.12 * (0.5 + 0.5 * math.sin(i * 7.3) * math.sin(i * 2.1))
    r0, r1 = S * 0.33, S * 0.5 * L
    d.line([(c + r0 * math.cos(a), c + r0 * math.sin(a)), (c + r1 * math.cos(a), c + r1 * math.sin(a))], fill=(190, 36, 50, 200), width=7)
cor = cor.filter(ImageFilter.GaussianBlur(7))
img.alpha_composite(cor)
d = ImageDraw.Draw(img)
R = S * 0.36
d.ellipse([c - R - 7, c - R - 7, c + R + 7, c + R + 7], fill=(232, 229, 223, 255))   # thin white rim
d.ellipse([c - R, c - R, c + R, c + R], fill=(6, 6, 6, 255))
# ghost
g = Image.new("L", (S, S), 0)
gd = ImageDraw.Draw(g)
w, top, bottom = S * 0.34, S * 0.27, S * 0.71
x0, x1 = c - w / 2, c + w / 2
gd.ellipse([x0, top, x1, top + w], fill=255)
gd.rectangle([x0, top + w / 2, x1, bottom - S * 0.03], fill=255)
n = 4
for k in range(n):  # wavy hem
    bx0 = x0 + k * w / n
    gd.ellipse([bx0, bottom - S * 0.07, bx0 + w / n, bottom], fill=255)
er = S * 0.032
for ex in (c - w * 0.2, c + w * 0.2):
    gd.ellipse([ex - er, top + w * 0.42 - er * 1.3, ex + er, top + w * 0.42 + er * 1.3], fill=0)
ghost = Image.new("RGBA", (S, S), (232, 229, 223, 255))
img.paste(ghost, (0, 0), g)
for size in (16, 32, 48, 128):
    img.resize((size, size), Image.LANCZOS).save(f"{out}/icon{size}.png")
img.resize((128, 128), Image.LANCZOS).save(f"icon2_preview.png")
print("ok")
