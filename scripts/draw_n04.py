"""N04, the "measured drawing" lane: a cello-scroll drafting sheet that draws itself along the shared question mark.

Code animation instead of AI video, so the curve is exactly the guide curve (scripts/align_question.py), no calibration.
24 frames (1.0 s at 24 fps); the film shows 0.3-0.8 s of it. Construction lines and the scale appear first, then the
ink outline runs from the neck (bottom, continuing out of frame) up the stem and round the hook into the volute,
then the peg holes and the dimension line. No numbers or letters anywhere.

  python -I scripts/draw_n04.py [--out promo/footage/fast/N04.mp4] [--still <png>]
"""
import math, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import align_question as aq

W, H, SS, FPS, N = 1920, 1080, 2, 24, 24
PAPER, GRID, GRID2, INK, PENCIL = (243, 236, 220), (214, 220, 222), (196, 204, 208), (38, 34, 30), (150, 146, 140)
rng = np.random.default_rng(4)


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def window(f, a, b):
    """0..1 progress of an element drawn between frames a and b."""
    return ease((f - a) / max(b - a, 1e-6))


def path_main():
    """The guide curve from the neck (bottom, below the frame) up the stem and round to the hook's end."""
    pts = aq.curve(W, H, n=300)[::-1]  # curve() runs hook -> stem; we draw stem -> hook
    x0, y0 = pts[0]
    neck = [(x0, y) for y in np.linspace(H + 40, y0, 60)[:-1]]
    return np.array(neck + pts)


def offset(p, d):
    """Parallel line at distance d (positive = left of the direction of travel)."""
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    return p + nrm * d


def wobble(p, amp=0.8):
    """A drafting pen is not a plotter: a slow, tiny wander."""
    k = np.arange(len(p))
    return p + np.stack([np.sin(k / 37.0 + 1.3), np.cos(k / 41.0 + 0.4)], 1) * amp


def spiral(cx, cy, r0, turns=2.2, start=math.pi * 0.95, n=400):
    th = np.linspace(0, turns * 2 * math.pi, n)
    r = r0 * np.exp(-th / (turns * 2 * math.pi) * 2.2)
    return np.stack([cx + r * np.cos(start - th), cy + r * np.sin(start - th)], 1)


def volute(outer, inner_end, R=62, turns=1.8, n=500):
    """The outer ink line carries on into the scroll's spiral, curling in towards the inside of the hook."""
    e = outer[-1]
    t = outer[-1] - outer[-6]
    t /= np.linalg.norm(t)
    best = None
    for side in (1, -1):
        nrm = np.array([-t[1], t[0]]) * side
        c = e + nrm * R
        if np.linalg.norm(c - inner_end) > np.linalg.norm(e - inner_end) + R * 0.5:
            continue  # curl towards the inner line, not away from it
        for sgn in (1, -1):
            a0 = math.atan2(e[1] - c[1], e[0] - c[0])
            th = np.linspace(0, turns * 2 * math.pi, n)
            r = R * np.exp(-th / (turns * 2 * math.pi) * 2.4)
            pts = np.stack([c[0] + r * np.cos(a0 + sgn * th), c[1] + r * np.sin(a0 + sgn * th)], 1)
            if np.dot(pts[3] - pts[0], t) > 0 and (best is None or side == 1):
                best = pts
    return wobble(best if best is not None else spiral(e[0], e[1], R), 0.5)


def draw_partial(d, pts, frac, width, fill):
    if frac <= 0:
        return
    k = max(2, int(len(pts) * frac))
    q = [(x * SS, y * SS) for x, y in pts[:k]]
    d.line(q, fill=fill, width=int(width * SS), joint="curve")


def paper():
    im = Image.new("RGB", (W * SS, H * SS), PAPER)
    d = ImageDraw.Draw(im)
    step = 40
    for x in range(0, W + 1, step):
        d.line([(x * SS, 0), (x * SS, H * SS)], fill=GRID2 if x % 200 == 0 else GRID, width=SS)
    for y in range(0, H + 1, step):
        d.line([(0, y * SS), (W * SS, y * SS)], fill=GRID2 if y % 200 == 0 else GRID, width=SS)
    a = np.asarray(im, float) + rng.normal(0, 3.5, (H * SS, W * SS, 1))  # paper grain
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def frame(f, base, main, outer, inner, vol, holes, cx, cy):
    im = base.copy()
    d = ImageDraw.Draw(im)
    # 1. construction: centre lines (dash-dot) and two light circles, frames 0-8
    p = window(f, 0, 8)
    if p > 0:
        for seg in range(0, int(W * p), 46):
            d.line([(seg * SS, cy * SS), ((seg + 28) * SS, cy * SS)], fill=PENCIL, width=SS)
            d.line([((seg + 36) * SS, cy * SS), ((seg + 39) * SS, cy * SS)], fill=PENCIL, width=SS)
        for seg in range(0, int(H * p), 46):
            d.line([(cx * SS, seg * SS), (cx * SS, (seg + 28) * SS)], fill=PENCIL, width=SS)
        u = aq.UNIT
        for r, c in ((26 * u, (cx - 0.0 * u, cy - 22 * u)), (12 * u, (cx - 24 * u, cy - 12 * u))):
            a1 = 360 * p
            d.arc([(c[0] - r) * SS, (c[1] - r) * SS, (c[0] + r) * SS, (c[1] + r) * SS], 180, 180 + a1, fill=PENCIL, width=SS)
    # 2. the scale: a vertical rule right of the stem with ticks, frames 4-14
    p = window(f, 4, 14)
    if p > 0:
        x = cx + 150
        top, bot = cy - 20, H + 10
        y1 = top + (bot - top) * p
        d.line([(x * SS, top * SS), (x * SS, y1 * SS)], fill=INK, width=int(1.4 * SS))
        for k, y in enumerate(np.arange(top, y1, 12)):
            L = 22 if k % 10 == 0 else (14 if k % 5 == 0 else 8)
            d.line([(x * SS, y * SS), ((x + L) * SS, y * SS)], fill=INK, width=int(1.1 * SS))
    # 3. the ink outline, neck -> stem -> hook, frames 3-17
    p = window(f, 3, 17)
    draw_partial(d, outer, p, 2.4, INK)
    draw_partial(d, inner, p, 2.4, INK)
    draw_partial(d, main, p, 1.0, PENCIL)
    # 4. the volute at the hook's end, frames 13-21
    draw_partial(d, vol, window(f, 13, 21), 2.2, INK)
    # 5. peg holes with cross marks, frames 15-21
    p = window(f, 15, 21)
    for i, (hx, hy) in enumerate(holes):
        q = window(f, 15 + i * 1.5, 18 + i * 1.5)
        if q <= 0:
            continue
        r = 13
        d.arc([(hx - r) * SS, (hy - r) * SS, (hx + r) * SS, (hy + r) * SS], 0, 360 * q, fill=INK, width=int(2 * SS))
        d.line([((hx - 22) * SS, hy * SS), ((hx + 22) * SS, hy * SS)], fill=PENCIL, width=SS)
        d.line([(hx * SS, (hy - 22) * SS), (hx * SS, (hy + 22) * SS)], fill=PENCIL, width=SS)
    # 6. a dimension line across the hook's width with arrowheads, frames 17-23
    p = window(f, 17, 23)
    if p > 0:
        xs = [x for x, _ in outer] + [x for x, _ in inner]
        x0, x1 = min(xs) - 4, max(xs) + 4
        yy = min(y for _, y in outer) - 46
        xm = (x0 + x1) / 2
        a, b = xm - (xm - x0) * p, xm + (x1 - xm) * p
        d.line([(a * SS, yy * SS), (b * SS, yy * SS)], fill=INK, width=int(1.4 * SS))
        for x, s in ((a, 1), (b, -1)):
            d.polygon([(x * SS, yy * SS), ((x + 16 * s) * SS, (yy - 5) * SS), ((x + 16 * s) * SS, (yy + 5) * SS)], fill=INK)
        for x in (x0, x1):
            d.line([(x * SS, (yy - 14) * SS), (x * SS, (yy + 60) * SS)], fill=PENCIL, width=SS)
    return im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.35))


def main():
    a = sys.argv[1:]
    out = a[a.index("--out") + 1] if "--out" in a else os.path.join("promo", "footage", "fast", "N04.mp4")
    still = a[a.index("--still") + 1] if "--still" in a else None
    m = path_main()
    half = aq.WIDTH["mid"] / 2 * 0.9  # the scroll's outline: two ink lines either side of the guide
    outer, inner = wobble(offset(m, half)), wobble(offset(m, -half), 0.7)
    vol = volute(outer, inner[-1])
    ys = np.linspace(H * 0.52 + 150, H - 110, 3)  # peg holes below the bend
    holes = [(m[0][0], y) for y in ys]  # inside the pegbox
    cx, cy = W * 0.5, H * 0.52
    base = paper()
    with tempfile.TemporaryDirectory() as tmp:
        for f in range(N):
            im = frame(f, base, m, outer, inner, vol, holes, cx, cy)
            im.save(os.path.join(tmp, f"{f:03d}.png"))
            if still and f == N - 1:
                im.save(still)
        os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", os.path.join(tmp, "%03d.png"),
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", out], check=True)
    print("wrote", out)


if __name__ == "__main__":
    main()
