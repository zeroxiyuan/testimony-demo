"""Grade the Three.js/Poly Haven stills for the case pages.

Adds subtle halation, film grain and a vignette.  Keeps the renders vector-era
framing intact while avoiding a flat CG look.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "external" / "renders"
OUT = ROOT / "src" / "v2" / "assets" / "art3d"
OUT.mkdir(parents=True, exist_ok=True)

JOBS = {
    "case-well.png": ("case-well.png", 1.08),
    "case-moved.png": ("case-moved.png", 1.05),
    "case-two.png": ("case-two.png", 1.12),
    "case-seventh.png": ("case-seventh.png", 1.08),
    "case-cabinet.png": ("case-cabinet.png", 1.08),
    "case-lastpage.png": ("case-lastpage.png", 1.08),
    "case-menu.png": ("menu-town.png", 1.06),
}


def grade(img: Image.Image, brightness: float) -> Image.Image:
    img = ImageEnhance.Brightness(img).enhance(brightness)
    img = ImageEnhance.Contrast(img).enhance(1.05)
    img = ImageEnhance.Color(img).enhance(1.04)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    # Halation around practical lights.
    lum = arr.mean(axis=2)
    mask = np.clip((lum - 0.58) / 0.32, 0, 1) ** 2
    halo = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(16)), dtype=np.float32) / 255.0
    arr = np.clip(arr + halo[:, :, None] * np.array([0.22, 0.12, 0.045], dtype=np.float32) * 0.75, 0, 1)
    # Gentle teal shadows / warm highlights.
    shadows = (1 - lum)[:, :, None]
    arr[:, :, 0] += shadows[:, :, 0] * 0.012
    arr[:, :, 2] += shadows[:, :, 0] * 0.028
    # Film grain.
    rng = np.random.default_rng(1976 + arr.shape[0])
    grain = rng.normal(0, 0.012, (arr.shape[0], arr.shape[1], 1))
    arr = np.clip(arr + grain, 0, 1)
    # Vignette.
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    nx = (xx - w / 2) / (w / 2)
    ny = (yy - h / 2) / (h / 2)
    vig = 1.0 - 0.36 * np.clip((nx * nx * 0.85 + ny * ny * 0.55), 0, 1)
    arr *= vig[:, :, None]
    out = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGB")
    out = out.resize((1600, 600), Image.Resampling.LANCZOS)
    out = out.filter(ImageFilter.UnsharpMask(radius=1.1, percent=55, threshold=2))
    return out


_wanted = set(sys.argv[1:])
for src_name, (out_name, brightness) in JOBS.items():
    if _wanted and src_name not in _wanted and out_name not in _wanted:
        continue
    src = SRC / src_name
    if not src.exists():
        print("missing", src_name)
        continue
    img = Image.open(src).convert("RGB")
    grade(img, brightness).save(OUT / out_name, optimize=True)
    print("wrote", out_name)
