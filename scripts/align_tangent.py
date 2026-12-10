"""Shared-tangent framing for the fast-cut nature shots.

Every shot shows only the top edge of its subject: an arc whose highest point touches the exact centre of the frame.
Three arc tiers keep the curvature differences on purpose:
  flat  - distant views (horizons, dune crests), radius 9000 px on a 2048 x 1152 frame
  mid   - ridges, backs, arches, radius 2200 px
  steep - extreme close-ups of small round things (only the top edge shows), radius 700 px

  python -I scripts/align_tangent.py bases <out folder>
      writes the three guide images (2048 x 1152: light grey above the arc, dark grey below)
  python -I scripts/align_tangent.py align <image> [<image> ...] [--out <folder>] [--match <flat|mid|steep>]
      finds the subject's top arc and moves the image (uniform scale and translation only, never squashed) so
      the arc's highest point sits on the centre of the frame; output is 1920 x 1080, plus <name>.check.png
      with the centre lines drawn for a visual check. --match also scales the image so its curvature matches
      the tier (limited to 0.85-1.25x); without it the scale is only what is needed to keep the frame filled.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2048, 1152
TIERS = {"flat": 9000, "mid": 2200, "steep": 700}
LIGHT, DARK = (200, 200, 200), (60, 60, 60)
OUT_W, OUT_H = 1920, 1080


def make_bases(folder):
    os.makedirs(folder, exist_ok=True)
    ss = 4  # supersample for a smooth edge
    for name, r in TIERS.items():
        y, x = np.mgrid[0 : H * ss, 0 : W * ss] / ss
        inside = (x - W / 2) ** 2 + (y - (H / 2 + r)) ** 2 <= r * r
        img = np.where(inside[..., None], np.array(DARK), np.array(LIGHT)).astype(np.uint8)
        im = Image.fromarray(img).resize((W, H), Image.LANCZOS)
        im.save(os.path.join(folder, f"底图-{name}.png"))
        print("wrote", name, "radius", r)


def top_edge(im):
    """For each column, the first row (from the top) where the image stops looking like its top background."""
    g = np.asarray(im.convert("RGB").resize((512, 288), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2)), float)
    h, w, _ = g.shape
    band = g[: int(h * 0.12)].reshape(-1, 3)
    mu, sd = band.mean(0), band.std(0).mean()
    dist = np.sqrt(((g - mu) ** 2).sum(2))
    thr = max(28.0, 5 * sd)
    sub = dist > thr
    ys = np.full(w, np.nan)
    run = 6  # need a few subject rows in a row, so specks of dust or noise do not count
    for x in range(w):
        col = sub[:, x]
        for y in range(int(h * 0.1), h - run):
            if col[y : y + run].all():
                # sub-pixel: where the difference from the background crosses half of the subject's level
                half = 0.5 * np.median(dist[y : y + run, x])
                y1 = y
                while y1 > 0 and dist[y1 - 1, x] > half:
                    y1 -= 1
                d0, d1 = dist[y1 - 1, x] if y1 > 0 else 0.0, dist[y1, x]
                ys[x] = y1 - 1 + (half - d0) / max(d1 - d0, 1e-6) + 0.5
                break
    return ys * (im.height / h), np.arange(w) * (im.width / w)


def fit_apex(xs, ys):
    """Fit y = a (x - x0)^2 + y0 around the highest part of the edge; drop outliers twice."""
    ok = ~np.isnan(ys)
    xs, ys = xs[ok], ys[ok]
    if len(xs) < 20:
        return None
    k = np.argmin(ys)
    span = (xs.max() - xs.min()) * 0.22
    m = np.abs(xs - xs[k]) < span
    x, y = xs[m], ys[m]
    for _ in range(3):
        c = np.polyfit(x, y, 2)
        res = y - np.polyval(c, x)
        keep = np.abs(res) < max(3.0, 2.5 * res.std())
        x, y = x[keep], y[keep]
    a, b, c0 = np.polyfit(x, y, 2)
    if a <= 0:
        return None
    x0 = -b / (2 * a)
    y0 = np.polyval([a, b, c0], x0)
    return x0, y0, 1 / (2 * a), len(x)


def align(path, out_dir, match=None):
    im = Image.open(path).convert("RGB")
    ys, xs = top_edge(im)
    fit = fit_apex(xs, ys)
    if fit is None:
        print(f"{os.path.basename(path)}: no arc found, left as is")
        return
    x0, y0, r, n = fit
    # work in output pixels: first fit the source to 1920 wide (16:9 sources become 1920 x 1080)
    base = OUT_W / im.width
    s = 1.0
    if match:
        target = TIERS[match] * OUT_W / W
        s = float(np.clip(target / (r * base), 0.85, 1.25))
    # smallest extra zoom that keeps the frame covered after moving the apex to the centre
    cx, cy = x0 * base, y0 * base
    w, h = im.width * base, im.height * base
    need = max(
        (OUT_W / 2) / max(cx, 1e-6), (OUT_W / 2) / max(w - cx, 1e-6),
        (OUT_H / 2) / max(cy, 1e-6), (OUT_H / 2) / max(h - cy, 1e-6),
    )
    s = max(s, need)
    k = base * s
    big = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    left, top = round(x0 * k - OUT_W / 2), round(y0 * k - OUT_H / 2)
    out = big.crop((left, top, left + OUT_W, top + OUT_H))
    name = os.path.splitext(os.path.basename(path))[0].replace("-原图", "")
    os.makedirs(out_dir, exist_ok=True)
    dst = os.path.join(out_dir, f"{name}-首帧.png")
    out.save(dst)
    chk = out.copy()
    d = ImageDraw.Draw(chk)
    d.line([(0, OUT_H / 2), (OUT_W, OUT_H / 2)], fill=(255, 120, 40), width=2)
    d.line([(OUT_W / 2, 0), (OUT_W / 2, OUT_H)], fill=(255, 120, 40), width=2)
    rr = r * k  # the fitted arc, for comparison
    pts = [(x, OUT_H / 2 + (x - OUT_W / 2) ** 2 / (2 * rr)) for x in range(0, OUT_W, 8)]
    d.line(pts, fill=(80, 200, 255), width=2)
    chk.resize((960, 540), Image.LANCZOS).save(os.path.join(out_dir, f"{name}.check.png"))
    tier = min(TIERS, key=lambda t: abs(np.log(TIERS[t] * OUT_W / W / max(rr, 1))))
    print(f"{name}: apex ({x0:.0f},{y0:.0f}) in source -> centre, zoom {s:.3f}, arc radius {rr:.0f} px "
          f"(closest tier: {tier}), {n} edge points -> {os.path.relpath(dst)}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("bases", "align"):
        print(__doc__)
        sys.exit(1)
    if a[0] == "bases":
        make_bases(a[1] if len(a) > 1 else ".")
    else:
        out = a[a.index("--out") + 1] if "--out" in a else os.path.join(os.path.dirname(a[1]) or ".", "aligned")
        match = a[a.index("--match") + 1] if "--match" in a else None
        files = [f for i, f in enumerate(a[1:], 1) if not f.startswith("--") and a[i - 1] not in ("--out", "--match")]
        for f in files:
            align(f, out, match)
