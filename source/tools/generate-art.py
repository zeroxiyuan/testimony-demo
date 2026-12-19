"""Generate the painted case illustrations used by the v2 UI.

Everything is deterministic and drawn procedurally with Pillow/numpy so the
art can be regenerated without external assets.
"""
from __future__ import annotations

import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "v2" / "assets" / "art"
W, H = 1600, 600
S = 2
PW, PH = W * S, H * S


def p(*values: float) -> tuple[float, ...]:
    return tuple(v * S for v in values)


def canvas(top: tuple[int, int, int], bottom: tuple[int, int, int], glow: tuple[int, int, int] | None = None) -> Image.Image:
    t = np.array(top, dtype=float)
    b = np.array(bottom, dtype=float)
    y = np.linspace(0, 1, PH)[:, None, None]
    arr = t[None, None, :] * (1 - y) + b[None, None, :] * y
    arr = np.repeat(arr, PW, axis=1)
    if glow:
        x = np.linspace(0, 1, PW)[None, :, None]
        yy = np.linspace(0, 1, PH)[:, None, None]
        g = np.exp(-((x - 0.62) ** 2 / 0.16 + (yy - 0.48) ** 2 / 0.025)) * 0.32
        arr = arr + np.array(glow, dtype=float)[None, None, :] * g
    arr += np.random.default_rng(1976).normal(0, 2.2, arr.shape)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").convert("RGBA")


def blur_glow(img: Image.Image, cx: float, cy: float, rx: float, ry: float, color: tuple[int, int, int], alpha: int, blur: float = 28) -> None:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([(cx - rx) * S, (cy - ry) * S, (cx + rx) * S, (cy + ry) * S], fill=(*color, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(blur * S))
    img.alpha_composite(layer)


def soft_poly(img: Image.Image, pts: list[tuple[float, float]], color: tuple[int, int, int, int], blur: float = 10) -> None:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).polygon([(x * S, y * S) for x, y in pts], fill=color)
    layer = layer.filter(ImageFilter.GaussianBlur(blur * S))
    img.alpha_composite(layer)


def draw(img: Image.Image, fn) -> None:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    fn(ImageDraw.Draw(layer))
    img.alpha_composite(layer)


def line(d: ImageDraw.ImageDraw, pts: list[tuple[float, float]], fill, width: float = 2) -> None:
    d.line([(x * S, y * S) for x, y in pts], fill=fill, width=max(1, round(width * S)), joint="curve")


def rect(d: ImageDraw.ImageDraw, box: tuple[float, float, float, float], fill=None, outline=None, width: float = 2) -> None:
    d.rectangle((box[0] * S, box[1] * S, box[2] * S, box[3] * S), fill=fill, outline=outline, width=max(1, round(width * S)))


def poly(d: ImageDraw.ImageDraw, pts: list[tuple[float, float]], fill=None, outline=None, width: float = 2) -> None:
    d.polygon([(x * S, y * S) for x, y in pts], fill=fill, outline=outline, width=max(1, round(width * S)))


def ellipse(d: ImageDraw.ImageDraw, box: tuple[float, float, float, float], fill=None, outline=None, width: float = 2) -> None:
    d.ellipse((box[0] * S, box[1] * S, box[2] * S, box[3] * S), fill=fill, outline=outline, width=max(1, round(width * S)))


def tiled_roof(d: ImageDraw.ImageDraw, x0: float, y0: float, x1: float, y1: float, rise: float, fill, edge, rows: int = 8) -> None:
    mid = (x0 + x1) / 2
    poly(d, [(x0, y0), (mid, y0 - rise), (x1, y0), (x1 + 10, y0 + 10), (mid, y0 - rise + 16), (x0 - 10, y0 + 10)], fill=fill, outline=edge, width=2.4)
    for k in range(rows):
        t = (k + 1) / (rows + 1)
        yy = y0 - rise * (1 - t) + 4
        xa = x0 + (mid - x0) * (1 - t)
        xb = x1 - (x1 - mid) * (1 - t)
        line(d, [(xa, yy), (xb, yy)], edge, 1.2)


def beam_light(img: Image.Image, pts: list[tuple[float, float]], color: tuple[int, int, int], alpha: int, blur: float = 16) -> None:
    soft_poly(img, pts, (*color, alpha), blur)


def stars(img: Image.Image, seed: int, count: int = 90, ymax: float = 230) -> None:
    rng = random.Random(seed)

    def draw_stars(d: ImageDraw.ImageDraw) -> None:
        for _ in range(count):
            x = rng.uniform(0, W)
            y = rng.uniform(0, ymax)
            r = rng.choice([0.6, 0.8, 1.0, 1.3])
            a = rng.randint(30, 120)
            ellipse(d, (x - r, y - r, x + r, y + r), fill=(214, 194, 160, a))

    draw(img, draw_stars)


def birds(img: Image.Image, seed: int, n: int, x: float, y: float, span: float) -> None:
    rng = random.Random(seed)

    def b(d: ImageDraw.ImageDraw) -> None:
        for i in range(n):
            bx = x + rng.uniform(-span, span)
            by = y + rng.uniform(-span * 0.35, span * 0.35)
            w = rng.uniform(6, 11)
            line(d, [(bx - w, by + 1), (bx, by - 3), (bx + w, by + 1)], (38, 29, 21, 180), 1.3)

    draw(img, b)


def fog(img: Image.Image, seed: int, base_y: float, strength: int = 1) -> None:
    rng = random.Random(seed)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(10 * strength):
        y = base_y + rng.uniform(-55, 55)
        x = rng.uniform(-100, W + 100)
        rx = rng.uniform(160, 360)
        ry = rng.uniform(26, 70)
        d.ellipse([(x - rx) * S, (y - ry) * S, (x + rx) * S, (y + ry) * S], fill=(154, 135, 110, rng.randint(10, 24)))
    layer = layer.filter(ImageFilter.GaussianBlur(22 * S))
    img.alpha_composite(layer)


def hatching(img: Image.Image, seed: int, strength: int = 1) -> None:
    rng = random.Random(seed)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(720 * strength):
        x = rng.uniform(0, W)
        y = rng.uniform(0, H)
        length = rng.uniform(12, 80)
        angle = rng.choice([-0.25, 0.05, 0.3, 1.2, 1.5])
        x2 = x + math.cos(angle) * length
        y2 = y + math.sin(angle) * length
        d.line([(x * S, y * S), (x2 * S, y2 * S)], fill=(15, 11, 7, rng.randint(3, 11)), width=rng.choice([1, 1, 2]))
    layer = layer.filter(ImageFilter.GaussianBlur(0.4 * S))
    img.alpha_composite(layer)


def grain_and_vignette(img: Image.Image, seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.asarray(img.convert("RGB"), dtype=float)
    noise = rng.normal(0, 6.0, (arr.shape[0], arr.shape[1], 1))
    arr = np.clip(arr + noise, 0, 255)
    yy, xx = np.mgrid[0:PH, 0:PW]
    nx = (xx - PW / 2) / (PW / 2)
    ny = (yy - PH / 2) / (PH / 2)
    v = np.clip(1.18 - 0.48 * (nx * nx * 0.8 + ny * ny * 0.55), 0, 1.25)
    arr = np.clip((arr * v[:, :, None]) * 1.12 + 5, 0, 255)
    out = Image.fromarray(arr.astype(np.uint8), "RGB").resize((W, H), Image.Resampling.LANCZOS)
    return out


def paper_texture(img: Image.Image, seed: int) -> Image.Image:
    rng = random.Random(seed)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(55):
        x = rng.uniform(-200, W)
        y = rng.uniform(0, H)
        length = rng.uniform(300, 1500)
        line(d, [(x, y), (x + length, y + rng.uniform(-30, 30))], (230, 206, 162, rng.randint(2, 7)), rng.uniform(12, 42))
    layer = layer.filter(ImageFilter.GaussianBlur(8 * S))
    img.alpha_composite(layer)
    return grain_and_vignette(img, seed)


def window(d: ImageDraw.ImageDraw, x: float, y: float, w: float, h: float, frame=(56, 39, 25, 255), lit=None, bars: int = 2) -> None:
    rect(d, (x, y, x + w, y + h), fill=(24, 18, 13, 255), outline=frame, width=4)
    if lit:
        rect(d, (x + 5, y + 5, x + w - 5, y + h - 5), fill=(*lit, 255))
    for i in range(1, bars + 1):
        xx = x + w * i / (bars + 1)
        line(d, [(xx, y + 4), (xx, y + h - 4)], frame, 2)
    line(d, [(x + 4, y + h / 2), (x + w - 4, y + h / 2)], frame, 2)


def figure(d: ImageDraw.ImageDraw, x: float, y: float, scale: float = 1.0, color=(20, 15, 11, 255)) -> None:
    ellipse(d, (x - 14 * scale, y - 84 * scale, x + 14 * scale, y - 56 * scale), fill=color)
    poly(d, [(x - 24 * scale, y - 56 * scale), (x + 24 * scale, y - 56 * scale), (x + 17 * scale, y - 10 * scale), (x - 18 * scale, y - 10 * scale)], fill=color)
    line(d, [(x - 8 * scale, y - 10 * scale), (x - 12 * scale, y + 16 * scale)], color, 5 * scale)
    line(d, [(x + 8 * scale, y - 10 * scale), (x + 13 * scale, y + 16 * scale)], color, 5 * scale)


def save(img: Image.Image, name: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    final = paper_texture(img, sum(ord(c) * (i + 1) for i, c in enumerate(name)) % 100000)
    final.save(OUT / name, optimize=True)


def tree(d: ImageDraw.ImageDraw, x: float, y: float, height: float, color, seed: int, lean: float = 0) -> None:
    rng = random.Random(seed)

    def branch(bx: float, by: float, angle: float, length: float, width: float, depth: int) -> None:
        ex = bx + math.cos(angle) * length
        ey = by - math.sin(angle) * length
        line(d, [(bx, by), (ex, ey)], color, width)
        if depth <= 0:
            return
        for _ in range(2 + (1 if depth > 2 else 0)):
            a = angle + rng.uniform(-0.62, 0.62) + (0.11 if rng.random() > 0.5 else -0.11)
            branch(ex, ey, a, length * rng.uniform(0.58, 0.78), max(1, width * 0.62), depth - 1)

    branch(x, y, math.pi / 2 + lean, height * 0.42, max(3, height * 0.018), 4)


def rain(img: Image.Image, seed: int, n: int, slant: float = -0.32, alpha: int = 30) -> None:
    rng = random.Random(seed)

    def r(d: ImageDraw.ImageDraw) -> None:
        for _ in range(n):
            x = rng.uniform(-120, W + 120)
            y = rng.uniform(-20, H)
            length = rng.uniform(18, 70)
            line(d, [(x, y), (x + length * slant, y + length)], (172, 180, 173, rng.randint(max(8, alpha - 16), alpha)), rng.uniform(0.6, 1.4))

    draw(img, r)


def fence(d: ImageDraw.ImageDraw, x0: float, x1: float, y: float, height: float, color, posts: int = 10) -> None:
    for i in range(posts):
        x = x0 + (x1 - x0) * i / (posts - 1)
        line(d, [(x, y), (x + 2, y - height)], color, 3)
        line(d, [(x - 2, y - height * 0.7), (x + 6, y - height * 0.8)], color, 1.5)
    for frac in (0.35, 0.66):
        line(d, [(x0, y - height * frac), (x1, y - height * frac)], color, 2)


def brick_lines(d: ImageDraw.ImageDraw, x0: float, y0: float, x1: float, y1: float, rows: int, color, alpha: int = 70) -> None:
    for r in range(rows):
        yy = y0 + (y1 - y0) * r / rows
        line(d, [(x0, yy), (x1, yy)], (*color, alpha), 1)
        for c in range(int((x1 - x0) / 34) + 1):
            xx = x0 + c * 34 + (17 if r % 2 else 0)
            line(d, [(xx, yy), (xx, yy + (y1 - y0) / rows)], (*color, alpha), 1)


def lantern(d: ImageDraw.ImageDraw, x: float, y: float, size: float = 1.0, glow: bool = True) -> None:
    line(d, [(x, y - 34 * size), (x, y - 8 * size)], (66, 45, 28, 255), 2 * size)
    ellipse(d, (x - 11 * size, y - 8 * size, x + 11 * size, y + 22 * size), fill=(155, 49, 36, 255), outline=(220, 169, 94, 255), width=2)


def dusty(img: Image.Image, seed: int) -> None:
    rng = random.Random(seed)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(900):
        x = rng.uniform(0, W)
        y = rng.uniform(0, H)
        r = rng.choice([0.5, 0.8, 1.1, 1.5])
        d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=(19, 14, 10, rng.randint(7, 26)))
    layer = layer.filter(ImageFilter.GaussianBlur(0.6 * S))
    img.alpha_composite(layer)


def detail_well(img: Image.Image) -> None:
    def f(d: ImageDraw.ImageDraw) -> None:
        tree(d, 102, 545, 430, (17, 13, 10, 255), 71, 0.08)
        tree(d, 1510, 545, 360, (17, 13, 10, 255), 72, -0.1)
        fence(d, 0, 430, 520, 64, (44, 33, 22, 240), 14)
        fence(d, 1000, 1600, 500, 58, (40, 29, 20, 235), 16)
        brick_lines(d, 1082, 336, 1332, 470, 9, (99, 72, 40), 55)
        brick_lines(d, 238, 394, 386, 490, 8, (99, 72, 40), 50)
        # path stones
        for i in range(15):
            x = 230 + i * 74
            y = 552 + (i % 3) * 11
            ellipse(d, (x, y, x + 58, y + 10), fill=(39, 31, 22, 220), outline=(83, 65, 41, 120), width=1)
        # hanging cloth / laundry line
        line(d, [(1120, 356), (1420, 346)], (63, 47, 31, 210), 2)
        for i, x in enumerate([1180, 1268, 1360]):
            poly(d, [(x, 352), (x + 40, 350), (x + 46, 406), (x + 4, 412)], fill=(53, 42, 29, 235), outline=(100, 77, 44, 160))
        # detail on well wall
        for i in range(9):
            line(d, [(520 + i * 27, 466), (534 + i * 27, 496)], (103, 78, 44, 140), 1.5)
        # dark foreground edges
        ellipse(d, (0, 540, 420, 640), fill=(13, 10, 8, 180))
        ellipse(d, (1200, 548, 1660, 650), fill=(13, 10, 8, 170))

    draw(img, f)
    birds(img, 75, 8, 880, 180, 220)
    chimney_smoke = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(chimney_smoke)
    for i in range(8):
        blur_glow(img, 1220 + i * 9, 266 - i * 13, 70, 25, (112, 97, 78), 10, 30)


def detail_moved(img: Image.Image) -> None:
    def f(d: ImageDraw.ImageDraw) -> None:
        tree(d, 80, 540, 370, (15, 12, 9, 255), 81, 0.1)
        tree(d, 1550, 540, 300, (15, 12, 9, 255), 82, -0.12)
        fence(d, 0, 240, 520, 58, (35, 27, 19, 230), 9)
        fence(d, 1180, 1600, 520, 62, (32, 24, 17, 230), 14)
        brick_lines(d, 130, 176, 920, 500, 11, (81, 59, 35), 45)
        # car details
        line(d, [(316, 392), (730, 392)], (96, 72, 42, 200), 2)
        line(d, [(520, 360), (520, 462)], (77, 57, 35, 220), 2)
        line(d, [(560, 374), (560, 458)], (77, 57, 35, 180), 2)
        ellipse(d, (400, 430, 436, 466), fill=(35, 28, 20, 255), outline=(118, 90, 52, 220), width=2)
        # puddles
        for x, y, w in [(270, 548, 180), (700, 560, 230), (1120, 552, 190), (1380, 568, 170)]:
            ellipse(d, (x, y, x + w, y + 9), fill=(78, 70, 55, 130), outline=(143, 111, 65, 80), width=1)
        # hanging cable and lamp cone
        line(d, [(0, 340), (410, 292), (510, 250)], (21, 18, 15, 230), 2)
        # foreground dirt
        ellipse(d, (0, 550, 560, 660), fill=(12, 10, 8, 190))
        ellipse(d, (1000, 556, 1660, 670), fill=(11, 9, 8, 190))

    draw(img, f)
    rain(img, 83, 110, -0.28, 26)
    dusty(img, 84)


def detail_two(img: Image.Image) -> None:
    def f(d: ImageDraw.ImageDraw) -> None:
        # floor
        rect(d, (0, 520, 1600, 600), fill=(29, 21, 15, 255))
        for i in range(10):
            line(d, [(0, 528 + i * 17), (1600, 516 + i * 17)], (58, 40, 25, 180), 2)
        # bookcase left
        rect(d, (20, 118, 250, 500), fill=(30, 22, 16, 255), outline=(105, 75, 41, 255), width=4)
        for r in range(3):
            yy = 140 + r * 118
            line(d, [(28, yy + 96), (242, yy + 96)], (83, 58, 34, 255), 3)
            for c in range(7):
                bx = 40 + c * 27 + (r * 7) % 11
                h = 75 + (c * 13 + r * 17) % 18
                rect(d, (bx, yy + 96 - h, bx + 16, yy + 96), fill=(46 + (c * 9) % 24, 34, 22, 255), outline=(104, 77, 43, 180), width=1)
        # curtains
        for x, flip in [(1038, 1), (1518, -1)]:
            pts = [(x, 108), (x + flip * 58, 108), (x + flip * 28, 250), (x + flip * 72, 432), (x, 432)]
            poly(d, pts, fill=(72, 44, 30, 230), outline=(122, 86, 48, 180))
            for k in range(7):
                line(d, [(x + flip * (8 + k * 9), 120), (x + flip * (2 + k * 7), 428)], (39, 27, 18, 170), 1.4)
        # floorboards + desk shadow
        ellipse(d, (100, 498, 900, 560), fill=(18, 14, 11, 160))
        # extra papers and ink marks
        for i, (x, y, r) in enumerate([(470, 395, -9), (520, 412, 8), (340, 428, 2)]):
            poly(d, [(x, y), (x + 98, y - 12), (x + 106, y + 28), (x + 8, y + 42)], fill=(184, 166, 127, 255), outline=(91, 65, 37, 255), width=1)
            for k in range(3):
                line(d, [(x + 14, y + 10 + k * 7), (x + 82, y + 2 + k * 7)], (98, 70, 40, 150), 1.4)
        # scattered books
        poly(d, [(900, 500), (1080, 488), (1092, 520), (912, 534)], fill=(40, 29, 20, 255), outline=(119, 86, 49, 255), width=2)
        poly(d, [(930, 520), (1110, 510), (1124, 538), (944, 550)], fill=(53, 37, 24, 255), outline=(119, 86, 49, 255), width=2)
        # dust in light
        for _ in range(24):
            pass

    draw(img, f)
    dusty(img, 92)


def detail_seventh(img: Image.Image) -> None:
    def f(d: ImageDraw.ImageDraw) -> None:
        # wooden pillars
        for x in [80, 430, 1000, 1430]:
            rect(d, (x, 350, x + 26, 560), fill=(44, 31, 19, 255), outline=(108, 76, 39, 230), width=2)
            for k in range(8):
                line(d, [(x + 4, 380 + k * 20), (x + 22, 372 + k * 20)], (83, 58, 33, 160), 1)
        # grain spill
        ellipse(d, (1060, 470, 1510, 570), fill=(167, 134, 72, 150))
        rng = random.Random(101)
        for _ in range(850):
            x = rng.uniform(1020, 1550)
            y = rng.uniform(490, 560)
            ellipse(d, (x, y, x + 2, y + 1.5), fill=(201, 167, 94, rng.randint(70, 180)))
        # scale and weights
        line(d, [(120, 350), (120, 420)], (139, 103, 55, 255), 3)
        line(d, [(80, 350), (160, 350)], (139, 103, 55, 255), 3)
        ellipse(d, (40, 340, 90, 368), fill=(65, 45, 27, 255), outline=(183, 140, 75, 255), width=2)
        ellipse(d, (130, 346, 165, 378), fill=(57, 39, 23, 255), outline=(183, 140, 75, 255), width=2)
        # hanging list
        rect(d, (1110, 170, 1370, 280), fill=(207, 188, 145, 255), outline=(92, 65, 36, 255), width=2)
        for i in range(5):
            line(d, [(1132, 190 + i * 15), (1338, 190 + i * 15)], (80, 57, 34, 180), 2)
            ellipse(d, (1300, 184 + i * 15, 1328, 198 + i * 15), fill=(83, 58, 35, 220))
        # foreground sacks
        for x, y, w, h in [(820, 490, 170, 90), (540, 510, 150, 80)]:
            ellipse(d, (x, y, x + w, y + h), fill=(100, 77, 44, 255), outline=(158, 123, 68, 255), width=2)
        # worker silhouette near table
        figure(d, 760, 545, 0.8, (17, 13, 10, 255))
        # roof shadow
        line(d, [(0, 165), (520, 100), (1600, 180)], (24, 18, 13, 180), 4)

    draw(img, f)
    dusty(img, 102)


def detail_cabinet(img: Image.Image) -> None:
    def f(d: ImageDraw.ImageDraw) -> None:
        # floor boards
        rect(d, (0, 540, 1600, 600), fill=(27, 20, 14, 255))
        for i in range(6):
            line(d, [(0, 548 + i * 10), (1600, 544 + i * 10)], (62, 44, 28, 160), 2)
        # desk left
        rect(d, (90, 390, 520, 420), fill=(64, 45, 27, 255), outline=(124, 90, 50, 255), width=3)
        poly(d, [(130, 420), (160, 420), (150, 610), (120, 610)], fill=(48, 33, 21, 255))
        poly(d, [(450, 420), (480, 420), (490, 610), (460, 610)], fill=(48, 33, 21, 255))
        # papers on desk
        poly(d, [(190, 356), (350, 346), (370, 392), (210, 402)], fill=(204, 185, 145, 255), outline=(92, 65, 36, 255), width=2)
        for k in range(4):
            line(d, [(222, 368 + k * 8), (330, 360 + k * 8)], (92, 65, 36, 160), 1.5)
        # ink pot / lamp
        ellipse(d, (382, 366, 430, 396), fill=(22, 17, 13, 255), outline=(182, 137, 72, 255), width=2)
        ellipse(d, (390, 352, 424, 380), fill=(182, 137, 72, 130))
        # cabinet wood grain
        for i in range(10):
            line(d, [(792 + i * 45, 178 + (i % 3) * 6), (782 + i * 45, 520)], (103, 73, 40, 65), 1.4)
        # keyholes and drawer pulls
        for y in [204, 300, 396, 470]:
            ellipse(d, (827, y + 24, 841, y + 36), fill=(31, 22, 15, 255), outline=(180, 136, 73, 220), width=1)
            line(d, [(834, y + 30), (834, y + 43)], (24, 18, 13, 255), 2)
        # broken lock + fragments
        poly(d, [(890, 420), (934, 411), (946, 437), (902, 446)], fill=(116, 96, 61, 255), outline=(190, 146, 79, 255), width=2)
        # fireplace left edge glow
        blur_glow(img, 270, 545, 210, 70, (209, 88, 40), 70, 24)
        for i in range(28):
            rng = random.Random(130 + i)
            x = rng.uniform(80, 470)
            y = rng.uniform(510, 565)
            ellipse(d, (x, y, x + rng.uniform(3, 10), y + rng.uniform(2, 4)), fill=(225, 108, 48, rng.randint(100, 220)))
        # broken chair leg / chair
        poly(d, [(1140, 530), (1240, 512), (1260, 560), (1160, 585)], fill=(31, 22, 14, 255), outline=(105, 75, 41, 255), width=2)
        # smoke wisps
        for i in range(7):
            blur_glow(img, 520 + i * 20, 250 - i * 20, 80, 24, (114, 99, 80), 15, 28)

    draw(img, f)
    dusty(img, 131)



def case_well() -> None:
    img = canvas((18, 22, 25), (56, 38, 27), (110, 75, 44))
    stars(img, 1, 75, 190)
    birds(img, 2, 5, 1080, 120, 150)
    blur_glow(img, 1260, 118, 64, 64, (218, 190, 140), 45, 46)
    blur_glow(img, 1260, 118, 26, 26, (243, 219, 170), 95, 8)

    def far(d: ImageDraw.ImageDraw) -> None:
        poly(d, [(0, 390), (240, 320), (480, 360), (720, 300), (960, 352), (1210, 300), (1420, 338), (1600, 318), (1600, 600), (0, 600)], fill=(25, 25, 22, 255))
        # distant roofs
        for x, y, w in [(70, 372, 150), (310, 340, 170), (930, 354, 190), (1180, 334, 210)]:
            poly(d, [(x, y), (x + w * 0.16, y - 34), (x + w * 0.84, y - 14), (x + w, y + 2)], fill=(25, 22, 18, 255), outline=(57, 43, 29, 255))
            line(d, [(x - 8, y + 2), (x + w + 8, y + 2)], (74, 54, 33, 255), 2)
        # gate house right
        poly(d, [(1040, 288), (1210, 240), (1380, 288), (1378, 314), (1040, 314)], fill=(40, 28, 18, 255), outline=(107, 78, 43, 255))
        rect(d, (1080, 314, 1335, 472), fill=(25, 19, 14, 255), outline=(62, 45, 29, 255), width=2)
        window(d, 1132, 338, 70, 86, frame=(85, 61, 35, 255), lit=(184, 107, 53), bars=2)
        window(d, 1240, 338, 55, 86, frame=(85, 61, 35, 255), lit=(92, 63, 39), bars=1)
        # roof tile lines
        for i in range(24):
            x = 1050 + i * 13.5
            line(d, [(x, 290), (x + 5, 270 + abs(8 - i) * 1.1)], (96, 70, 39, 170), 1)
        # well house left
        tiled_roof(d, 210, 380, 410, 392, 80, (40, 28, 18, 255), (103, 76, 43, 255), 8)
        rect(d, (238, 390, 386, 492), fill=(29, 22, 16, 255), outline=(64, 45, 27, 255))
        line(d, [(248, 450), (248, 492)], (63, 45, 27, 255), 6)
        line(d, [(272, 398), (272, 492)], (92, 66, 37, 255), 2)
        line(d, [(286, 412), (360, 412)], (83, 58, 32, 255), 2)

    draw(img, far)
    # moonlit haze
    img.alpha_composite(Image.new("RGBA", img.size, (0, 0, 0, 0)))
    fog(img, 4, 475, 2)
    # yard
    def yard(d: ImageDraw.ImageDraw) -> None:
        poly(d, [(0, 466), (480, 438), (900, 468), (1600, 450), (1600, 600), (0, 600)], fill=(28, 22, 16, 255))
        poly(d, [(0, 520), (430, 492), (820, 514), (1280, 500), (1600, 520), (1600, 600), (0, 600)], fill=(20, 16, 12, 255))
        # reeds left and right
        rng = random.Random(7)
        for side in [(0, 200), (1390, 1600)]:
            for _ in range(42):
                x = rng.uniform(*side)
                y = rng.uniform(470, 560)
                h = rng.uniform(25, 94)
                line(d, [(x, y), (x + rng.uniform(-16, 16), y - h)], (89, 74, 48, 220), rng.uniform(1, 2.4))
        # stone well
        ellipse(d, (505, 400, 790, 506), fill=(38, 31, 22, 255), outline=(125, 96, 55, 255), width=5)
        ellipse(d, (520, 414, 775, 490), fill=(22, 19, 14, 255), outline=(88, 66, 38, 255), width=3)
        ellipse(d, (552, 432, 742, 472), fill=(12, 17, 17, 255), outline=(96, 82, 52, 255), width=2)
        # brick arc marks
        for i in range(15):
            x = 514 + i * 18
            line(d, [(x, 482 + (i % 3) * 2), (x + 8, 500)], (104, 79, 45, 170), 2)
        # water glint + moon reflection
        for i, (x, y, r) in enumerate([(610, 449, 20), (632, 446, 10), (674, 452, 16), (698, 449, 7)]):
            ellipse(d, (x - r, y - 2, x + r, y + 2), fill=(204, 173, 112, 150 - i * 14))
        # wooden well frame
        line(d, [(540, 425), (540, 302), (760, 302), (760, 425)], (86, 59, 34, 255), 8)
        tiled_roof(d, 520, 303, 780, 315, 58, (46, 32, 20, 255), (112, 82, 45, 255), 6)
        line(d, [(648, 303), (648, 382)], (104, 76, 42, 255), 2)
        line(d, [(648, 382), (648, 412)], (92, 68, 38, 255), 1.5)
        ellipse(d, (634, 404, 662, 430), fill=None, outline=(123, 95, 54, 255), width=3)
        # figure by well
        figure(d, 855, 510, 0.95, (19, 15, 11, 255))
        # lantern accent
        line(d, [(1228, 268), (1228, 326)], (68, 43, 27, 255), 2)
        ellipse(d, (1212, 324, 1244, 362), fill=(142, 46, 34, 255), outline=(217, 164, 91, 255), width=2)
        blur_glow(img, 1228, 344, 46, 46, (198, 96, 48), 60, 25)

    draw(img, yard)
    detail_well(img)
    fog(img, 9, 520, 3)
    hatching(img, 12, 2)
    save(img, "case-well.png")


def case_moved() -> None:
    img = canvas((16, 21, 26), (34, 27, 22), (92, 67, 40))
    stars(img, 21, 55, 180)
    blur_glow(img, 1270, 150, 60, 60, (210, 185, 140), 40, 40)
    blur_glow(img, 1270, 150, 22, 22, (235, 211, 160), 70, 7)
    # garage wall
    def garage(d: ImageDraw.ImageDraw) -> None:
        rect(d, (120, 170, 930, 510), fill=(34, 26, 19, 255), outline=(74, 53, 32, 255), width=3)
        poly(d, [(70, 178), (510, 95), (970, 178), (965, 204), (510, 127), (75, 204)], fill=(48, 33, 21, 255), outline=(114, 82, 44, 255), width=3)
        for i in range(38):
            x = 90 + i * 23
            line(d, [(x, 176), (x + 10, 144 - abs(19 - i) * 0.6)], (91, 64, 37, 160), 1.5)
        rect(d, (250, 245, 780, 482), fill=(16, 14, 12, 255), outline=(83, 58, 34, 255), width=3)
        for i in range(6):
            y = 250 + i * 38
            line(d, [(256, y), (774, y)], (62, 45, 29, 255), 4)
        # car
        poly(d, [(292, 458), (316, 390), (382, 356), (530, 350), (588, 390), (704, 402), (744, 458)], fill=(15, 14, 14, 255), outline=(112, 83, 49, 255), width=3)
        poly(d, [(382, 390), (416, 368), (520, 366), (560, 391)], fill=(32, 35, 36, 255), outline=(96, 76, 48, 255), width=2)
        line(d, [(382, 390), (560, 391)], (75, 56, 35, 255), 2)
        ellipse(d, (330, 440, 400, 510), fill=(8, 8, 8, 255), outline=(103, 78, 45, 255), width=4)
        ellipse(d, (600, 440, 670, 510), fill=(8, 8, 8, 255), outline=(103, 78, 45, 255), width=4)
        ellipse(d, (348, 458, 382, 492), fill=(90, 70, 42, 255))
        ellipse(d, (618, 458, 652, 492), fill=(90, 70, 42, 255))
        # car headlight dim
        ellipse(d, (710, 416, 746, 438), fill=(190, 146, 80, 160))
        blur_glow(img, 728, 427, 38, 18, (200, 144, 72), 30, 20)
        # garage lamp
        line(d, [(510, 160), (510, 236)], (84, 61, 36, 255), 2)
        poly(d, [(476, 236), (544, 236), (524, 252), (496, 252)], fill=(46, 35, 23, 255), outline=(142, 108, 61, 255))
        blur_glow(img, 510, 258, 80, 80, (190, 130, 61), 50, 30)

    draw(img, garage)
    # foreground road + drag marks
    def road(d: ImageDraw.ImageDraw) -> None:
        poly(d, [(0, 496), (960, 470), (1600, 502), (1600, 600), (0, 600)], fill=(21, 18, 15, 255))
        for i in range(5):
            y = 512 + i * 14
            line(d, [(250 - i * 22, y), (750 + i * 14, y - 30 - i * 6)], (90, 54, 38, 140 - i * 16), 3 + i * 0.5)
        # wet reflections
        for x, y, w in [(360, 534, 90), (620, 546, 135), (930, 520, 120), (1200, 540, 160)]:
            ellipse(d, (x, y, x + w, y + 5), fill=(109, 90, 60, 70))
        # streetlamp right
        line(d, [(1420, 150), (1420, 480)], (21, 19, 17, 255), 10)
        line(d, [(1420, 160), (1320, 160), (1296, 184)], (21, 19, 17, 255), 7)
        ellipse(d, (1278, 178, 1314, 200), fill=(217, 175, 105, 240))
        blur_glow(img, 1296, 190, 120, 120, (207, 151, 74), 60, 30)
        beam_light(img, [(1296, 190), (1110, 520), (1540, 540)], (188, 139, 74), 26, 22)
        # silhouette outside garage
        figure(d, 1020, 555, 1.05, (13, 12, 11, 255))
        # sign board on wall
        rect(d, (790, 250, 900, 330), fill=(59, 43, 27, 255), outline=(130, 96, 54, 255), width=2)
        line(d, [(808, 272), (880, 272)], (151, 113, 63, 150), 3)
        line(d, [(808, 292), (862, 292)], (151, 113, 63, 120), 3)
        # bare branch
        line(d, [(0, 390), (150, 330), (240, 240), (330, 196)], (17, 13, 10, 255), 3)
        line(d, [(180, 304), (150, 232)], (17, 13, 10, 255), 2)

    draw(img, road)
    detail_moved(img)
    fog(img, 22, 508, 2)
    hatching(img, 23, 2)
    save(img, "case-moved.png")


def case_two() -> None:
    img = canvas((18, 18, 20), (38, 27, 22), (105, 74, 45))
    # interior wall
    def wall(d: ImageDraw.ImageDraw) -> None:
        rect(d, (0, 0, 1600, 600), fill=(38, 27, 20, 255))
        rect(d, (0, 0, 1600, 86), fill=(24, 19, 15, 255))
        line(d, [(0, 88), (1600, 88)], (83, 60, 35, 255), 3)
        # window right
        rect(d, (1030, 110, 1510, 430), fill=(20, 28, 31, 255), outline=(77, 54, 31, 255), width=8)
        ellipse(d, (1220, 142, 1350, 272), fill=(198, 179, 138, 150))
        blur_glow(img, 1285, 207, 110, 110, (195, 172, 124), 30, 36)
        for x in [1150, 1270, 1390]:
            line(d, [(x, 112), (x, 428)], (67, 48, 28, 255), 6)
        line(d, [(1034, 266), (1506, 266)], (67, 48, 28, 255), 6)
        for _ in range(20):
            pass
        # desk
        rect(d, (110, 338, 900, 380), fill=(73, 49, 29, 255), outline=(112, 81, 44, 255), width=3)
        poly(d, [(150, 380), (190, 380), (180, 610), (140, 610)], fill=(48, 33, 21, 255))
        poly(d, [(820, 380), (860, 380), (850, 610), (810, 610)], fill=(48, 33, 21, 255))
        # desk front panels
        for x in [250, 420, 590, 730]:
            line(d, [(x, 382), (x, 560)], (46, 32, 21, 255), 6)
        # papers / letters
        poly(d, [(270, 310), (410, 286), (436, 340), (294, 358)], fill=(194, 174, 135, 255), outline=(92, 67, 38, 255), width=2)
        poly(d, [(430, 300), (568, 318), (548, 370), (420, 350)], fill=(207, 188, 148, 255), outline=(92, 67, 38, 255), width=2)
        for i in range(4):
            line(d, [(302 + i * 6, 316 + i * 2), (386, 303 + i * 3)], (95, 69, 39, 170), 2)
            line(d, [(462, 326 + i * 4), (538, 337 + i * 4)], (95, 69, 39, 150), 2)
        # ink pot + lamp
        ellipse(d, (600, 304, 666, 346), fill=(20, 17, 14, 255), outline=(206, 161, 87, 255), width=2)
        blur_glow(img, 633, 325, 90, 90, (204, 142, 64), 50, 30)
        line(d, [(690, 320), (690, 252)], (46, 31, 20, 255), 3)
        poly(d, [(658, 252), (724, 252), (708, 230), (676, 230)], fill=(225, 199, 146, 230))
        blur_glow(img, 692, 254, 85, 85, (224, 172, 92), 62, 25)
        # rope hanging from beam
        line(d, [(910, 88), (910, 300)], (72, 53, 36, 255), 4)
        ellipse(d, (902, 300, 918, 316), fill=(16, 12, 9, 255))
        for k in range(3):
            ellipse(d, (900 - k * 5, 310 + k * 8, 930 + k * 5, 344 + k * 8), fill=None, outline=(124, 91, 51, 220), width=3)
        # shelf/books
        rect(d, (960, 350, 1000, 600), fill=(28, 21, 15, 255))
        # chair silhouette
        line(d, [(760, 480), (760, 600)], (31, 23, 16, 255), 8)
        line(d, [(660, 480), (860, 480)], (31, 23, 16, 255), 8)
        line(d, [(690, 480), (690, 600)], (31, 23, 16, 255), 6)
        line(d, [(830, 480), (830, 600)], (31, 23, 16, 255), 6)
        # figure shadow
        figure(d, 1230, 550, 0.9, (17, 14, 12, 255))

    draw(img, wall)
    detail_two(img)
    fog(img, 31, 500, 1)
    hatching(img, 32, 2)
    save(img, "case-two.png")


def case_seventh() -> None:
    img = canvas((23, 22, 20), (55, 37, 24), (118, 80, 43))
    stars(img, 41, 40, 160)
    blur_glow(img, 1300, 100, 68, 68, (211, 181, 129), 35, 40)
    # warehouse
    def warehouse(d: ImageDraw.ImageDraw) -> None:
        poly(d, [(0, 260), (240, 208), (490, 250), (760, 214), (960, 262), (1180, 214), (1420, 256), (1600, 230), (1600, 600), (0, 600)], fill=(36, 28, 20, 255))
        # roof left
        poly(d, [(120, 236), (540, 154), (950, 236), (942, 264), (540, 188), (128, 266)], fill=(54, 38, 24, 255), outline=(118, 85, 46, 255), width=3)
        for i in range(38):
            x = 145 + i * 21
            line(d, [(x, 232), (x + 12, 200 - abs(19 - i) * 0.7)], (100, 72, 40, 150), 1.4)
        rect(d, (235, 272, 360, 478), fill=(24, 19, 14, 255), outline=(85, 60, 35, 255), width=2)
        rect(d, (500, 272, 620, 478), fill=(24, 19, 14, 255), outline=(85, 60, 35, 255), width=2)
        # warm door opening
        rect(d, (660, 290, 880, 470), fill=(29, 22, 15, 255), outline=(112, 80, 44, 255), width=3)
        poly(d, [(670, 296), (870, 296), (850, 464), (690, 464)], fill=(126, 77, 38, 190))
        blur_glow(img, 780, 380, 130, 150, (196, 120, 55), 40, 35)
        # sacks
        for i, (x, y, w, h) in enumerate([(1030, 360, 120, 92), (1150, 330, 130, 120), (1290, 365, 125, 95), (1110, 420, 150, 80), (1240, 438, 115, 75)]):
            ellipse(d, (x, y, x + w, y + h), fill=(108, 83, 48, 255), outline=(165, 128, 70, 255), width=2)
            ellipse(d, (x + w * 0.18, y + h * 0.12, x + w * 0.4, y + h * 0.26), fill=(133, 102, 58, 200))
            ellipse(d, (x + w * 0.12, y + h * 0.72, x + w * 0.75, y + h * 0.94), fill=(59, 42, 25, 150))
        # table and paper in front
        rect(d, (120, 430, 470, 462), fill=(43, 30, 19, 255), outline=(103, 73, 39, 255), width=3)
        poly(d, [(160, 462), (194, 462), (180, 610), (146, 610)], fill=(35, 25, 17, 255))
        poly(d, [(400, 462), (434, 462), (450, 610), (416, 610)], fill=(35, 25, 17, 255))
        poly(d, [(215, 366), (382, 350), (400, 424), (232, 438)], fill=(202, 184, 145, 255), outline=(100, 72, 40, 255), width=2)
        for i in range(5):
            line(d, [(242, 380 + i * 11), (356, 369 + i * 9)], (103, 76, 44, 170), 2.4)
        line(d, [(300, 356), (314, 434)], (147, 47, 37, 220), 4)
        line(d, [(338, 355), (352, 430)], (147, 47, 37, 220), 4)
        # hanging lantern
        line(d, [(980, 110), (980, 200)], (75, 55, 34, 255), 2)
        ellipse(d, (958, 198, 1002, 244), fill=(152, 49, 35, 255), outline=(228, 177, 95, 255), width=2)
        blur_glow(img, 980, 222, 64, 64, (210, 108, 52), 60, 28)
        # worker silhouette right
        figure(d, 1480, 535, 0.9, (18, 15, 11, 255))

    draw(img, warehouse)
    detail_seventh(img)
    fog(img, 43, 480, 2)
    hatching(img, 44, 2)
    save(img, "case-seventh.png")


def case_cabinet() -> None:
    img = canvas((15, 16, 18), (40, 28, 21), (157, 86, 48))
    # back room wall
    def room(d: ImageDraw.ImageDraw) -> None:
        rect(d, (0, 0, 1600, 600), fill=(35, 26, 19, 255))
        line(d, [(0, 548), (1600, 548)], (97, 70, 39, 255), 4)
        # window left with smoke/light
        rect(d, (70, 100, 430, 380), fill=(17, 27, 31, 255), outline=(69, 49, 29, 255), width=7)
        ellipse(d, (160, 150, 260, 250), fill=(186, 170, 130, 125))
        blur_glow(img, 210, 200, 90, 90, (184, 166, 124), 30, 30)
        for x in [190, 300, 410]:
            line(d, [(x, 104), (x, 378)], (68, 49, 30, 255), 5)
        line(d, [(74, 246), (428, 246)], (68, 49, 30, 255), 5)
        # window light shaft
        beam_light(img, [(80, 380), (430, 380), (650, 560), (300, 560)], (168, 145, 101), 26, 25)
        # cabinet
        rect(d, (780, 118, 1310, 518), fill=(45, 31, 19, 255), outline=(133, 97, 52, 255), width=5)
        poly(d, [(742, 122), (1346, 122), (1380, 94), (710, 94)], fill=(58, 39, 23, 255), outline=(143, 104, 57, 255), width=3)
        rect(d, (760, 138, 1330, 170), fill=(56, 38, 22, 255), outline=(139, 101, 54, 255), width=2)
        for i, y in enumerate([180, 274, 368, 444]):
            rect(d, (800, y, 1290, y + 72), fill=(56, 39, 23, 255), outline=(146, 106, 57, 255), width=3)
            ellipse(d, (1030, y + 28, 1060, y + 42), fill=(182, 139, 76, 255), outline=(55, 38, 22, 255), width=2)
            line(d, [(818, y + 14), (1272, y + 14)], (75, 52, 29, 255), 2)
        # open third drawer, pulled out
        poly(d, [(818, 374), (1280, 374), (1316, 414), (850, 420)], fill=(28, 20, 13, 255), outline=(160, 114, 59, 255), width=3)
        poly(d, [(850, 420), (1316, 414), (1316, 480), (850, 486)], fill=(67, 45, 25, 255), outline=(126, 89, 48, 255), width=3)
        # folder in drawer
        poly(d, [(920, 370), (1140, 358), (1178, 398), (956, 410)], fill=(188, 163, 118, 255), outline=(77, 55, 32, 255), width=2)
        line(d, [(966, 380), (1110, 371)], (84, 59, 34, 255), 2)
        # scorched paper at cabinet foot
        poly(d, [(620, 478), (760, 462), (790, 506), (650, 526)], fill=(166, 143, 104, 255), outline=(64, 45, 28, 255), width=2)
        poly(d, [(700, 480), (748, 475), (760, 500), (718, 508)], fill=(78, 51, 32, 255))
        for i in range(4):
            line(d, [(674 + i * 18, 486 + i * 3), (694 + i * 18, 482 + i * 3)], (234, 143, 74, 180), 2)
        # embers / glow lower left
        blur_glow(img, 560, 526, 130, 45, (211, 94, 41), 74, 25)
        for i in range(22):
            rng = random.Random(50 + i)
            x = rng.uniform(480, 680)
            y = rng.uniform(505, 560)
            ellipse(d, (x - 4, y - 2, x + 4, y + 2), fill=(224, 112, 48, rng.randint(100, 220)))
        # chair silhouette
        line(d, [(1090, 470), (1090, 600)], (28, 20, 14, 255), 8)
        line(d, [(1000, 470), (1200, 470)], (28, 20, 14, 255), 7)
        line(d, [(1020, 470), (1020, 600)], (28, 20, 14, 255), 6)
        # smoke
        for i in range(10):
            blur_glow(img, 780 + i * 12, 90 - i * 9, 80, 24, (120, 102, 83), 12, 30)

    draw(img, room)
    detail_cabinet(img)
    fog(img, 53, 540, 2)
    hatching(img, 54, 2)
    save(img, "case-cabinet.png")


def menu_town() -> None:
    img = canvas((14, 15, 18), (44, 30, 21), (130, 85, 42))
    stars(img, 61, 120, 220)
    blur_glow(img, 1180, 130, 58, 58, (211, 185, 138), 45, 44)
    blur_glow(img, 1180, 130, 20, 20, (236, 211, 164), 85, 8)
    birds(img, 62, 7, 780, 150, 240)

    def town(d: ImageDraw.ImageDraw) -> None:
        # distant hills
        poly(d, [(0, 360), (220, 305), (460, 340), (700, 288), (960, 338), (1180, 294), (1420, 342), (1600, 318), (1600, 600), (0, 600)], fill=(26, 23, 19, 255))
        # skyline houses
        roofs = [(70, 360, 180, 65), (300, 350, 150, 50), (520, 378, 210, 80), (760, 330, 160, 55), (990, 356, 190, 68), (1250, 342, 230, 82)]
        for i, (x, y, w, rise) in enumerate(roofs):
            rect(d, (x, y, x + w, 500), fill=(22, 18, 14, 255), outline=(66, 48, 30, 255), width=2)
            mid = x + w / 2
            poly(d, [(x - 18, y + 4), (mid, y - rise), (x + w + 18, y + 4)], fill=(34, 25, 17, 255), outline=(86, 62, 36, 255), width=2)
            for k in range(4):
                wx = x + 26 + k * 34
                if wx + 14 < x + w:
                    ellipse(d, (wx, y + 36, wx + 11, y + 59), fill=(194, 130, 63, 150 + (k % 2) * 35))
            line(d, [(x + 9, y + 6), (x + w - 9, y + 6)], (72, 52, 31, 255), 2)
        # big central roof
        poly(d, [(380, 418), (590, 300), (800, 418), (790, 440), (590, 336), (390, 440)], fill=(49, 34, 21, 255), outline=(121, 87, 47, 255), width=3)
        rect(d, (450, 436, 730, 560), fill=(20, 16, 12, 255), outline=(77, 55, 33, 255), width=2)
        for i in range(7):
            line(d, [(460 + i * 40, 436), (460 + i * 40, 560)], (54, 38, 24, 255), 3)
        # well mid-left
        ellipse(d, (170, 455, 330, 545), fill=(27, 22, 16, 255), outline=(122, 91, 52, 255), width=5)
        ellipse(d, (190, 470, 310, 530), fill=(11, 16, 17, 255), outline=(82, 63, 38, 255), width=2)
        line(d, [(198, 455), (198, 368), (304, 368), (304, 455)], (88, 62, 37, 255), 7)
        tiled_roof(d, 178, 368, 326, 378, 50, (42, 29, 18, 255), (109, 79, 43, 255), 5)
        # road
        poly(d, [(0, 530), (520, 512), (900, 538), (1600, 520), (1600, 600), (0, 600)], fill=(19, 15, 12, 255))
        for i in range(8):
            x = 150 + i * 190
            ellipse(d, (x, 548 + (i % 3) * 9, x + 110, 556 + (i % 3) * 9), fill=(93, 73, 47, 55))
        # lanterns
        for x, y in [(320, 410), (930, 398), (1360, 392)]:
            line(d, [(x, y - 34), (x, y - 8)], (69, 47, 29, 255), 2)
            ellipse(d, (x - 11, y - 6, x + 11, y + 22), fill=(154, 49, 36, 255), outline=(221, 173, 97, 255), width=2)
            blur_glow(img, x, y + 9, 40, 40, (196, 100, 47), 45, 20)
        # foreground reeds
        rng = random.Random(67)
        for _ in range(80):
            x = rng.uniform(0, 1600)
            y = rng.uniform(546, 600)
            h = rng.uniform(25, 90)
            line(d, [(x, y), (x + rng.uniform(-12, 12), y - h)], (82, 67, 43, 180), rng.uniform(1, 2))

    draw(img, town)
    fog(img, 63, 510, 3)
    hatching(img, 64, 2)
    save(img, "menu-town.png")


if __name__ == "__main__":
    case_well()
    case_moved()
    case_two()
    case_seventh()
    case_cabinet()
    menu_town()
    print("generated", [p.name for p in sorted(OUT.glob("*.png"))])
