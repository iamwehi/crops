#!/usr/bin/env python3
"""
Patches: the world-state overlays that are painted *into* a plate rather than stood on it.

A cut-out prop stands on the ground; a scraped board, a nailed plank, a closed shutter or a
poster is part of a wall. These are built here from the plate's own pixels (and, for the
posters, a portrait the game already has), so they share its palette, light and line, and
they are registered to it to the pixel. Nothing here is generated art: no model, no prompt.

    /Users/…/rembg/bin/python -I tools/patches.py            # writes src/v2/assets/props/patch-*.webp
    … tools/patches.py --preview DIR                          # also writes before/after crops to DIR

Needs Pillow, numpy and scipy (the rembg environment has all three). Deterministic: every
random choice is seeded. Each patch prints the line to put in the plate's JSON.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
PLATES = ROOT / 'src/v2/assets/plates'
PROPS = ROOT / 'src/v2/assets/props'
PREVIEW = Path(sys.argv[sys.argv.index('--preview') + 1]) if '--preview' in sys.argv else None

Pt = tuple[float, float]


def plate(k: str) -> np.ndarray:
    return np.asarray(Image.open(PLATES / f'{k}.webp').convert('RGB')).astype(np.float32) / 255


def poly_mask(shape: tuple[int, int], polys: list[list[Pt]], ss: int = 4) -> np.ndarray:
    """Antialiased coverage (0..1) of polygons, in plate coordinates."""
    h, w = shape
    im = Image.new('L', (w * ss, h * ss), 0)
    d = ImageDraw.Draw(im)
    for p in polys:
        d.polygon([(x * ss, y * ss) for x, y in p], fill=255)
    return np.asarray(im.resize((w, h), Image.BOX)).astype(np.float32) / 255


def homography(src: list[Pt], dst: list[Pt]) -> np.ndarray:
    a = []
    for (x, y), (u, v) in zip(src, dst):
        a.append([x, y, 1, 0, 0, 0, -u * x, -u * y, -u])
        a.append([0, 0, 0, x, y, 1, -v * x, -v * y, -v])
    _, _, vt = np.linalg.svd(np.asarray(a, dtype=np.float64))
    return vt[-1].reshape(3, 3)


def warp(src: np.ndarray, src_quad: list[Pt], dst_quad: list[Pt], shape: tuple[int, int]) -> np.ndarray:
    """Draw src (H×W×C, its quad given in its own pixels) into dst_quad on a canvas of `shape`. Returns RGBA."""
    h, w = shape
    inv = homography(dst_quad, src_quad)
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float64)
    den = inv[2, 0] * xs + inv[2, 1] * ys + inv[2, 2]
    sx = (inv[0, 0] * xs + inv[0, 1] * ys + inv[0, 2]) / den
    sy = (inv[1, 0] * xs + inv[1, 1] * ys + inv[1, 2]) / den
    out = np.zeros((h, w, 4), np.float32)
    for c in range(src.shape[2]):
        out[..., c] = ndi.map_coordinates(src[..., c], [sy, sx], order=1, mode='nearest')
    if src.shape[2] == 3:
        out[..., 3] = 1
    out[..., 3] *= poly_mask(shape, [dst_quad])
    return out


def noise(shape: tuple[int, int], rng: np.random.Generator, sx: float, sy: float) -> np.ndarray:
    """Smooth noise in -1..1 with the given grain size along x and y."""
    n = ndi.gaussian_filter(rng.standard_normal(shape).astype(np.float32), (sy, sx))
    return n / (np.abs(n).max() + 1e-6)


def over(base: np.ndarray, top: np.ndarray) -> np.ndarray:
    """Alpha-composite RGBA `top` over RGBA `base`."""
    a = top[..., 3:4]
    out = base.copy()
    out[..., :3] = top[..., :3] * a + base[..., :3] * (1 - a)
    out[..., 3:4] = a + base[..., 3:4] * (1 - a)
    return out


def shadow(alpha: np.ndarray, dx: int, dy: int, blur: float, strength: float) -> np.ndarray:
    """A soft dark layer cast by a shape; RGBA."""
    s = ndi.gaussian_filter(np.roll(alpha, (dy, dx), (0, 1)), blur) * strength
    out = np.zeros(alpha.shape + (4,), np.float32)
    out[..., :3] = (0.12, 0.09, 0.08)
    out[..., 3] = np.clip(s, 0, 1)
    return out


def save(name: str, k: str, rgba: np.ndarray, extra: str = '') -> None:
    """Crop to what is painted, write it, print its placement; optionally a before/after crop."""
    a = rgba[..., 3]
    ys, xs = np.where(a > 0.004)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    cut = np.clip(rgba[y0:y1, x0:x1], 0, 1)
    Image.fromarray((cut * 255 + 0.5).astype(np.uint8), 'RGBA').save(PROPS / f'{name}.webp', quality=92, method=6, exact=False)
    print(f'{k}  {{"prop":"{name}","at":[{(x0 + x1) / 2:g},{y1}],"patch":true{extra}}}')
    if PREVIEW:
        p = plate(k)
        m = 60
        bx0, bx1, by0, by1 = max(0, x0 - m), min(p.shape[1], x1 + m), max(0, y0 - m), min(p.shape[0], y1 + m)
        before = p[by0:by1, bx0:bx1]
        after = before * (1 - rgba[by0:by1, bx0:bx1, 3:4]) + rgba[by0:by1, bx0:bx1, :3] * rgba[by0:by1, bx0:bx1, 3:4]
        both = np.concatenate([before, np.ones((before.shape[0], 8, 3), np.float32), after], 1)
        im = Image.fromarray((np.clip(both, 0, 1) * 255).astype(np.uint8))
        if im.width < 1200:
            z = min(3, 1500 // im.width)
            im = im.resize((im.width * z, im.height * z), Image.LANCZOS)
        im.save(PREVIEW / f'{name}.png')


def canvas(p: np.ndarray) -> np.ndarray:
    return np.zeros(p.shape[:2] + (4,), np.float32)


# ------------------------------------------------------------------ a board scraped bare


def scrape(k: str, name: str, face: list[Pt], paper, grain: tuple[float, float], seed: int, remnants: int, extra: str = '', keep: list[Pt] | None = None, seams: bool = False, pale: float = 0.03) -> None:
    """
    Take the paper off a board. Where the plate has paper the board's own surface is grown in
    from around it; the places it hung stay a shade paler, and a few corners are left under
    their tacks (the plate's own pixels, untouched).
    """
    p = plate(k)
    rng = np.random.default_rng(seed)
    inside = poly_mask(p.shape[:2], [face]) > 0.5
    m = paper(p) & inside
    m = ndi.binary_closing(m, iterations=4)
    m = ndi.binary_opening(m, iterations=1)
    m = ndi.binary_dilation(m, iterations=3) & ndi.binary_erosion(inside, iterations=1)
    if keep:  # something standing in front of the board (the plate's occluder for it has the same outline)
        m &= poly_mask(p.shape[:2], [keep]) < 0.02
    bare = inside & ~ndi.binary_dilation(m, iterations=5) & ~ndi.binary_dilation(paper(p), iterations=2)
    if keep:
        bare &= poly_mask(p.shape[:2], [keep]) < 0.02
    # The surface under the paper: what is bare nearby, spread wide and then a little closer.
    w = bare.astype(np.float32)
    fill = np.zeros_like(p)
    for sigma, weight in ((46, 1.0), (18, 3.0)):
        den = ndi.gaussian_filter(w, sigma)
        layer = np.stack([ndi.gaussian_filter(p[..., c] * w, sigma) for c in range(3)], -1) / np.maximum(den, 1e-4)[..., None]
        wt = (np.clip(den * 6, 0, 1) * weight)[..., None]
        fill = fill + layer * wt
        if sigma == 46:
            total = wt.copy()
        else:
            total = total + wt
    fill = fill / np.maximum(total, 1e-4)
    # Its grain, as fine and as strong as the bare surface has it.
    hf = p.mean(-1) - ndi.gaussian_filter(p.mean(-1), 2.5)
    amp = float(hf[bare].std()) if bare.any() else 0.02
    g = noise(p.shape[:2], rng, grain[0], grain[1]) * amp * 2.2 + noise(p.shape[:2], rng, grain[0] * 6, grain[1] * 6) * amp * 1.4
    fill = fill * (1 + g[..., None])
    if seams:
        # Upright boards: whatever runs down the bare wood (a seam, a darker plank) runs on under the paper.
        lum = p.mean(-1)
        wide = ndi.gaussian_filter(lum * w, (0, 22)) / np.maximum(ndi.gaussian_filter(w, (0, 22)), 1e-4)
        dev = np.where(bare, lum / np.maximum(wide, 1e-4) - 1, 0)
        cnt = bare.sum(0)
        prof = np.where(cnt > 12, dev.sum(0) / np.maximum(cnt, 1), 0)
        fill = fill * (1 + np.clip(prof, -0.4, 0.2))[None, :, None]
    # Paler where the sheets hung, with a line of dust at their edges.
    core = ndi.gaussian_filter(ndi.binary_erosion(m, iterations=5).astype(np.float32), 1.6)
    grey = fill.mean(-1, keepdims=True)
    fill = fill + (pale * core)[..., None] + (grey - fill) * (pale * 3 * core)[..., None]
    rim = ndi.gaussian_filter((ndi.binary_erosion(m, iterations=3) ^ ndi.binary_erosion(m, iterations=6)).astype(np.float32), 1.2)
    fill = fill * (1 - 0.05 * rim)[..., None]
    alpha = ndi.gaussian_filter(m.astype(np.float32), 1.3)
    alpha = np.clip(alpha * 1.6, 0, 1) * poly_mask(p.shape[:2], [face])
    out = canvas(p)
    out[..., :3] = fill
    out[..., 3] = alpha
    # A few corners left under the tack heads.
    lab, n = ndi.label(ndi.binary_erosion(m, iterations=3))
    sizes = ndi.sum(np.ones_like(lab), lab, range(1, n + 1)) if n else []
    order = [i + 1 for i in np.argsort(sizes)[::-1] if sizes[i] > 500]
    rng.shuffle(order)
    for i in order[:remnants]:
        ys, xs = np.where(lab == i)
        j = int(np.argmin(ys * 2 + (xs if rng.random() < 0.5 else -xs)))  # a top corner
        cx, cy = int(xs[j]), int(ys[j])
        r = int(rng.integers(7, 13))
        yy, xx = np.mgrid[cy - r * 2 : cy + r * 2 + 1, cx - r * 2 : cx + r * 2 + 1]
        ok = (yy >= 0) & (yy < p.shape[0]) & (xx >= 0) & (xx < p.shape[1])
        yy, xx = yy[ok], xx[ok]
        d = np.abs(xx - cx) * rng.uniform(0.8, 1.3) + (yy - cy) * rng.uniform(0.8, 1.4) + rng.uniform(-1.5, 1.5, xx.shape)
        keep = (d < r) & (lab[yy, xx] == i)
        out[yy[keep], xx[keep], 3] = 0
        out[cy + 2 : cy + 5, cx - 1 : cx + 2, :3] = (0.2, 0.17, 0.15)
        out[cy + 2 : cy + 5, cx - 1 : cx + 2, 3] = 0.9
    save(name, k, out, extra)


# ------------------------------------------------------------------ a board papered over


def layer(k: str, name: str, face: list[Pt], paper, seed: int, sheets: int, slope: float, keep: list[Pt] | None = None, extra: str = '') -> None:
    """Paper a board thicker: the sheets already on it, hung again a little way along, over what is there."""
    p = plate(k)
    rng = np.random.default_rng(seed)
    inside = ndi.binary_erosion(poly_mask(p.shape[:2], [face]) > 0.5, iterations=3)
    if keep:
        inside &= ~ndi.binary_dilation(poly_mask(p.shape[:2], [keep]) > 0.02, iterations=2)
    m = ndi.binary_opening(ndi.binary_closing(paper(p) & inside, iterations=3), iterations=2)
    lab, n = ndi.label(ndi.binary_erosion(m, iterations=2))
    boxes = ndi.find_objects(lab)
    big = [i for i in range(n) if boxes[i] and (lab[boxes[i]] == i + 1).sum() > 1800]
    out = canvas(p)
    done = 0
    for _ in range(sheets * 60):
        if done >= sheets or not big:
            break
        i = big[int(rng.integers(len(big)))]
        ys, xs = boxes[i]
        # A window of the sheet (whole sheets overlap into great blots; a sheet's worth of one does not).
        w, h = min(xs.stop - xs.start, int(rng.integers(52, 84))), min(ys.stop - ys.start, int(rng.integers(70, 104)))
        x0 = int(rng.integers(xs.start, xs.stop - w + 1))
        y0 = int(rng.integers(ys.start, ys.stop - h + 1))
        dx = int(rng.integers(-150, 151))
        dy = int(round(dx * slope + rng.integers(-34, 35)))
        # A sheet hangs square to the board: upright sides, top and bottom along it.
        yy, xx = np.mgrid[0:h, 0:w]
        sy = yy + np.round((xx - w / 2) * slope).astype(int)
        src_y, src_x = y0 + sy, x0 + xx
        dst_y, dst_x = src_y + dy, src_x + dx
        ok = (src_y >= 0) & (src_y < p.shape[0]) & (dst_y >= 0) & (dst_y < p.shape[0]) & (dst_x >= 0) & (dst_x < p.shape[1])
        if not ok.all():
            continue
        if m[src_y, src_x].mean() < 0.93 or not inside[dst_y, dst_x].all():
            continue
        a = np.zeros(p.shape[:2], np.float32)
        a[dst_y, dst_x] = 1
        sheet = np.zeros(p.shape[:2] + (4,), np.float32)
        tint = 1 + rng.uniform(-0.05, 0.02)
        sheet[dst_y, dst_x, :3] = p[src_y, src_x] * np.asarray((tint, tint * rng.uniform(0.97, 1.0), tint * rng.uniform(0.9, 0.99)), np.float32)
        sheet[..., 3] = a
        edge = a - ndi.binary_erosion(a > 0.5, iterations=1)
        sheet[..., :3] *= (1 - 0.3 * edge)[..., None]
        out = over(out, shadow(a, 2, 3, 1.6, 0.34))
        out = over(out, sheet)
        done += 1
    print(f'  {done} sheets hung', file=sys.stderr)
    save(name, k, out, extra)


# ------------------------------------------------------------------ planks nailed across


def planks(k: str, name: str, bars: list[tuple[Pt, Pt, float]], seed: int, tone: tuple[float, float, float], scribble: int | None = None, extra: str = '') -> None:
    """Raw boards nailed across something: each from one point to another, so thick; grain along it, a nail at each end."""
    p = plate(k)
    rng = np.random.default_rng(seed)
    out = canvas(p)
    for n, ((ax, ay), (bx, by), th) in enumerate(bars):
        L = float(np.hypot(bx - ax, by - ay))
        W, H = int(L), int(th)
        t = np.empty((H, W, 3), np.float32)
        base = np.asarray(tone, np.float32) * rng.uniform(0.94, 1.05)
        streak = noise((H, W), rng, 26, 0.9) * 0.085 + noise((H, W), rng, 5, 0.5) * 0.03
        edge = np.minimum(np.arange(H), H - 1 - np.arange(H))[:, None] / H
        shade = 1 - 0.20 * np.clip(1 - edge * 5, 0, 1) + 0.07 * np.linspace(0.6, -0.6, H)[:, None]
        ends = np.minimum(np.arange(W), W - 1 - np.arange(W))[None, :]
        shade = shade * (1 - 0.16 * np.clip(1 - ends / 5, 0, 1))
        t[:] = base * (shade + streak)[..., None]
        if n == scribble:  # pencil on the plank: a short list, a line under it
            for row in range(3):
                y = int(H * (0.3 + row * 0.2))
                x = int(W * 0.34)
                while x < W * 0.62:
                    run = int(rng.integers(5, 13))
                    t[y : y + 1, x : x + run] *= 0.62
                    x += run + int(rng.integers(3, 7))
        for nx in (7, W - 8):  # nail heads
            for ny in (int(H * 0.3), int(H * 0.72)):
                t[ny - 1 : ny + 2, nx - 1 : nx + 2] = (0.16, 0.14, 0.13)
                t[ny - 1, nx - 1] = (0.5, 0.48, 0.46)
        # The plate's line: a dark edge all round.
        t[0, :] *= 0.45
        t[-1, :] *= 0.4
        t[:, 0] *= 0.5
        t[:, -1] *= 0.5
        # The bar keeps vertical sides, as everything on these walls does.
        quad = [(ax, ay - th / 2), (bx, by - th / 2), (bx, by + th / 2), (ax, ay + th / 2)]
        layer = warp(t, [(0, 0), (W - 1, 0), (W - 1, H - 1), (0, H - 1)], quad, p.shape[:2])
        out = over(out, shadow(layer[..., 3], 2, 5, 2.4, 0.42))
        out = over(out, layer)
    save(name, k, out, extra)


# ------------------------------------------------------------------ shutters pulled to


def shutters(k: str, name: str, windows: list[tuple[list[Pt], list[Pt], float]], extra: str = '') -> None:
    """Close a window with its own shutter: the open leaf, as painted, set twice across the opening (with a gap, if any, between)."""
    p = plate(k)
    out = canvas(p)
    for leaf, opening, gap in windows:
        (tlx, tly), (trx, try_), (brx, bry), (blx, bly) = opening
        mid_t = ((tlx + trx) / 2, (tly + try_) / 2)
        mid_b = ((blx + brx) / 2, (bly + bry) / 2)
        g = gap / 2
        left = [opening[0], (mid_t[0] - g, mid_t[1]), (mid_b[0] - g, mid_b[1]), opening[3]]
        right = [(mid_t[0] + g, mid_t[1]), opening[1], opening[2], (mid_b[0] + g, mid_b[1])]
        mirrored = [leaf[1], leaf[0], leaf[3], leaf[2]]
        for dst, src in ((left, leaf), (right, mirrored)):
            layer = warp(p, src, dst, p.shape[:2])
            out = over(out, shadow(layer[..., 3], 1, 2, 1.5, 0.3))
            out = over(out, layer)
        # A leaf in the reveal sits a little in the shade of it.
        inside = poly_mask(p.shape[:2], [opening])
        top = ndi.gaussian_filter(np.roll(1 - inside, 5, 0) * inside, 3)
        out[..., :3] *= (1 - 0.35 * top)[..., None]
    save(name, k, out, extra)


# ------------------------------------------------------------------ posters on a wall


def poster_sheet(portrait: Path, rng: np.random.Generator, spectacles: bool) -> np.ndarray:
    """One printed sheet, flat: a face on cream paper over a red band. No words; nobody could read them at this size."""
    W, H = 220, 300
    sheet = np.empty((H, W, 3), np.float32)
    sheet[:] = (0.905, 0.868, 0.765)
    face = Image.open(portrait).convert('RGBA')
    fw = int(W * 1.06)
    face = face.resize((fw, fw), Image.LANCZOS)
    f = np.asarray(face).astype(np.float32) / 255
    # Printed: two inks, a little thin.
    ink = f[..., :3].mean(-1, keepdims=True)
    printed = f[..., :3] * 0.45 + ink * np.asarray((0.62, 0.50, 0.42), np.float32) * 0.75 + 0.06
    x0, y0 = (W - fw) // 2 + 4, 14
    hh = min(fw, H - 70 - y0)
    a = f[:hh, :, 3:4] * 0.94
    xs0, xs1 = max(0, -x0), min(fw, W - x0)
    sheet[y0 : y0 + hh, x0 + xs0 : x0 + xs1] = printed[:hh, xs0:xs1] * a[:, xs0:xs1] + sheet[y0 : y0 + hh, x0 + xs0 : x0 + xs1] * (1 - a[:, xs0:xs1])
    if spectacles:  # somebody's pencil
        im = Image.fromarray((sheet * 255).astype(np.uint8))
        d = ImageDraw.Draw(im)
        s = fw / 600
        for cx, cy in ((305, 160), (392, 172)):
            d.ellipse([x0 + (cx - 34) * s, y0 + (cy - 30) * s, x0 + (cx + 34) * s, y0 + (cy + 30) * s], outline=(26, 24, 30), width=3)
        d.line([x0 + 339 * s, y0 + 158 * s, x0 + 358 * s, y0 + 162 * s], fill=(26, 24, 30), width=3)
        d.line([x0 + 271 * s, y0 + 152 * s, x0 + 225 * s, y0 + 140 * s], fill=(26, 24, 30), width=3)
        sheet = np.asarray(im).astype(np.float32) / 255
    band = slice(H - 70, H - 14)
    sheet[band, 12 : W - 12] = (0.60, 0.19, 0.16)
    sheet[H - 54 : H - 42, 34 : W - 34] = (0.92, 0.88, 0.78)
    sheet[H - 34 : H - 28, 62 : W - 62] = (0.92, 0.88, 0.78)
    sheet *= 1 + noise((H, W), rng, 14, 14)[..., None] * 0.035
    # The plate's line round the sheet, and a soft crease.
    sheet[:3, :] *= 0.55
    sheet[-3:, :] *= 0.55
    sheet[:, :3] *= 0.55
    sheet[:, -3:] *= 0.55
    sheet[H // 2 - 1 : H // 2 + 1, :] *= 0.95
    return sheet


def posters(k: str, name: str, quads: list[list[Pt]], portrait: Path, seed: int, specs: int, light: float = 1.0, extra: str = '') -> None:
    p = plate(k)
    rng = np.random.default_rng(seed)
    out = canvas(p)
    for i, q in enumerate(quads):
        s = poster_sheet(portrait, rng, i == specs) * light
        layer = warp(s, [(0, 0), (s.shape[1] - 1, 0), (s.shape[1] - 1, s.shape[0] - 1), (0, s.shape[0] - 1)], q, p.shape[:2])
        out = over(out, shadow(layer[..., 3], 2, 3, 1.8, 0.3))
        out = over(out, layer)
    save(name, k, out, extra)


# ------------------------------------------------------------------ the patches themselves


def bright(v: float, s: float):
    def f(p: np.ndarray) -> np.ndarray:
        mx, mn = p.max(-1), p.min(-1)
        return (mx > v) & ((mx - mn) / np.maximum(mx, 1e-4) < s)

    return f


def unlike(ref: Pt, at: tuple[int, int], tol: float):
    def f(p: np.ndarray) -> np.ndarray:
        x, y = at
        c = np.median(p[y - 4 : y + 5, x - 4 : x + 5].reshape(-1, 3), 0)
        return np.sqrt(((p - c) ** 2).sum(-1)) > tol

    return f


# The lamp post that stands in front of the Square's board; a.json's occluder for it is this outline.
LAMP_POST_A: list[Pt] = [(2451, 1000), (2467, 1000), (2433, 1385), (2434, 1410), (2441, 1440), (2437, 1470), (2435, 1540), (2432, 1578), (2378, 1578), (2384, 1540), (2389, 1470), (2391, 1440), (2408, 1410), (2410, 1392), (2418, 1380)]


def main() -> None:
    brandt = ROOT / 'src/assets/characters/brandt.webp'
    # Assembly Square: the long board along the east wall, scraped back to the wood.
    scrape('a', 'patch-a-scraped', [(1906, 948), (2884, 1290), (2862, 1520), (1900, 1118)], bright(0.55, 0.36), (0.7, 9), 11, 9, keep=LAMP_POST_A, seams=True)
    layer('a', 'patch-a-layered', [(1906, 948), (2884, 1290), (2862, 1520), (1900, 1118)], bright(0.62, 0.3), 21, 22, 0.35, keep=LAMP_POST_A)
    # Market Stair: the message board, scraped back to the cork; and planked over.
    scrape('b', 'patch-b-scraped', [(494, 1306), (746, 1237), (746, 1421), (494, 1496)], unlike((0, 0), (549, 1415), 0.095), (1.1, 1.1), 12, 3, ',"over":1570')
    planks('b', 'patch-b-planks', [((471, 1351), (753, 1272), 36), ((471, 1451), (753, 1372), 36)], 13, (0.63, 0.47, 0.30), scribble=1, extra=',"over":1570')
    # The hill's windows, shuttered in daylight.
    shutters(
        'b',
        'patch-b-shutters',
        [
            ([(1463, 467), (1495, 482), (1490, 625), (1457, 612)], [(1500, 482), (1561, 512), (1561, 652), (1500, 624)], 0),
            ([(2312, 495), (2350, 502), (2340, 622), (2300, 608)], [(2358, 506), (2440, 546), (2436, 648), (2358, 612)], 7),
        ],
    )
    # Brandt's posters.
    posters('a', 'patch-a-posters', [[(1622, 862), (1676, 838), (1676, 916), (1622, 940)], [(1722, 818), (1776, 794), (1776, 872), (1722, 896)]], brandt, 14, 1)
    posters('d', 'patch-d-posters', [[(1352, 450), (1402, 454), (1402, 526), (1352, 522)], [(1468, 540), (1518, 544), (1518, 616), (1468, 612)]], brandt, 15, 0)
    # Doors with a plank across them.
    planks('c', 'patch-c-door', [((1929, 697), (1973, 682), 19), ((1929, 650), (1973, 606), 15)], 16, (0.70, 0.56, 0.37))
    planks('e', 'patch-e-door', [((1786, 591), (2014, 546), 32), ((1786, 682), (2014, 642), 28)], 17, (0.70, 0.56, 0.37))


if __name__ == '__main__':
    main()
