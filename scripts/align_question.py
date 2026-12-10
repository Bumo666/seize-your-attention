"""Question-mark framing for the fast-cut nature shots.

Every shot shows only the part of a real subject that runs along one shared question-mark curve (hook from the
upper left, over the top, back into a vertical stem; no dot, the orange dot is added in the edit). The curve sits
in the middle of the frame at about 70 % of the frame height, leaving calm space on both sides.

  python -I scripts/align_question.py bases <out folder>
      writes three guide images, 2048 x 1152, light grey background with a dark grey question-mark stroke, in
      three stroke widths: thin (roads, rivers, smoke, line drawings), mid (necks, stems, iron), thick (bodies,
      horns, carved wood)
  python -I scripts/align_question.py align <image> [<image> ...] [--out <folder>] [--tier thin|mid|thick]
                                           [--nudge dx,dy,scale]
      finds where the subject's curve lies (matching the guide stroke against the image's contrast with its own
      background) and moves the image with a uniform scale and a translation only, so the curve sits on the
      guide; output 1920 x 1080 <name>-首帧.png and a <name>.check.png with the guide drawn on top.
      --nudge adds a manual correction in output pixels / as a factor, after looking at the check image.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_W, OUT_H = 1920, 1080
BASE_W, BASE_H = 2048, 1152
# the hook and stem, in the 128-unit space of the extension's icon
SEGS = [((36, 52), (38, 40), (46, 30), (60, 27)), ((60, 27), (76, 24), (90, 31), (90, 44)),
        ((90, 44), (90, 56), (68, 57), (65.5, 66)), ((65.5, 66), (64, 72), (63.5, 78), (63.5, 84))]
UNIT = 9.8  # output px per unit: the hook and stem span about 52 % of the frame height (70 % with the dot)
ANCHOR = (63, 65.5)  # this unit point sits at (50 %, 52 %) of the frame
WIDTH = {"thin": 26, "mid": 60, "thick": 110}  # stroke width in output px
LIGHT, DARK = (200, 200, 200), (60, 60, 60)
ZOOM_LIMIT = 1.10  # up to 10 % short: zoom in a little
PAD_LIMIT = 1.25  # up to 25 % short at an edge is filled by extending the edge pixels (blurred); beyond that the image is zoomed


def curve(w, h, scale=1.0, dx=0.0, dy=0.0, n=400):
    """Points of the guide curve for a w x h frame (relative scale and offset in that frame's pixels)."""
    u = UNIT * w / OUT_W * scale
    cx, cy = w * 0.5 + dx, h * 0.52 + dy
    pts = []
    for (x0, y0), (x1, y1), (x2, y2), (x3, y3) in SEGS:
        for t in np.linspace(0, 1, n):
            a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
            x = a * x0 + b * x1 + c * x2 + d * x3
            y = a * y0 + b * y1 + c * y2 + d * y3
            pts.append((cx + (x - ANCHOR[0]) * u, cy + (y - ANCHOR[1]) * u))
    return pts


def stroke(w, h, width, scale=1.0, dx=0.0, dy=0.0, ss=1, fill=255, bg=0):
    im = Image.new("L", (w * ss, h * ss), bg)
    d = ImageDraw.Draw(im)
    r = width * w / OUT_W * scale * ss / 2
    for x, y in curve(w, h, scale, dx, dy):
        d.ellipse([x * ss - r, y * ss - r, x * ss + r, y * ss + r], fill=fill)
    return im.resize((w, h), Image.LANCZOS) if ss > 1 else im


def make_bases(folder):
    os.makedirs(folder, exist_ok=True)
    for name, wd in WIDTH.items():
        m = np.asarray(stroke(BASE_W, BASE_H, wd, ss=3), float)[..., None] / 255
        img = (np.array(LIGHT) * (1 - m) + np.array(DARK) * m).astype(np.uint8)
        Image.fromarray(img).save(os.path.join(folder, f"底图-{name}.png"))
        print("wrote", name)


def foreground(im, w=480):
    """How much each pixel stands out from the calm background (estimated from the left and right edges)."""
    h = round(w * im.height / im.width)
    g = np.asarray(im.convert("RGB").resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1)), float)
    side = np.concatenate([g[:, : int(w * 0.12)], g[:, int(w * 0.88):]], 1).reshape(-1, 3)
    mu = np.median(side, 0)
    dist = np.sqrt(((g - mu) ** 2).sum(2))
    blur = np.asarray(Image.fromarray(g.astype(np.uint8)).filter(ImageFilter.GaussianBlur(10)), float)
    local = np.sqrt(((g - blur) ** 2).sum(2))
    f = dist / (np.percentile(dist, 99) + 1e-6) + 0.5 * local / (np.percentile(local, 99) + 1e-6)
    return np.clip(f, 0, 1.5), w, h, g


def fftcorr(a, k):
    """c[t] = sum over x of a(x + t) k(x), for every shift t (circular)."""
    F = np.fft.rfft2(a)
    K = np.fft.rfft2(k)
    return np.fft.irfft2(F * np.conj(K), a.shape)


def search(f, w, h, tier, scales):
    best = None
    for s in scales:
        m = np.asarray(stroke(w, h, WIDTH[tier], s), float) / 255
        ring = np.asarray(stroke(w, h, WIDTH[tier] + 70, s), float) / 255 - m
        # the kernels sit where the guide is, so a shift t means "the curve is t away from the guide"
        score = fftcorr(f, m) / m.sum() - fftcorr(f, ring) / max(ring.sum(), 1)
        lim_x, lim_y = int(w * 0.15), int(h * 0.15)
        sc = np.roll(np.roll(score, lim_y, 0), lim_x, 1)[: 2 * lim_y + 1, : 2 * lim_x + 1]
        iy, ix = np.unravel_index(np.argmax(sc), sc.shape)
        if best is None or sc[iy, ix] > best[0]:
            best = (sc[iy, ix], s, ix - lim_x, iy - lim_y)
    return best


def find(im, tier):
    """Two passes: first by contrast with the background, then by the subject's own colour, sampled along the
    curve found in the first pass (a pink neck, a turquoise wave, red-hot iron), which ignores busy backgrounds."""
    f, w, h, g = foreground(im)
    scales = np.arange(0.78, 1.30, 0.02)
    v, s, ix, iy = search(f, w, h, tier, scales)
    for _ in range(2):
        m = np.asarray(stroke(w, h, max(WIDTH[tier] * 0.5, 8), s, ix, iy), float) > 128
        if m.sum() < 20:
            break
        col = np.median(g[m], 0)
        d = np.sqrt(((g - col) ** 2).sum(2))
        sig = max(18.0, 1.5 * np.median(d[m]))
        f2 = np.exp(-((d / sig) ** 2))
        v2, s2, ix2, iy2 = search(f2, w, h, tier, scales)
        if (s2, ix2, iy2) == (s, ix, iy):
            break
        v, s, ix, iy = v2, s2, ix2, iy2
    return v, s, ix * OUT_W / w, iy * OUT_W / w


def align(path, out_dir, tier, nudge=(0, 0, 1)):
    im = Image.open(path).convert("RGB")
    v, s, dx, dy = find(im, tier)
    # source fitted to 1920 wide; the subject's curve is the guide scaled by s and moved by (dx, dy) about the guide
    base = OUT_W / im.width
    k = base / s * nudge[2]
    # the guide anchor in output space, and where that point is in the source image
    gx, gy = OUT_W * 0.5, OUT_H * 0.52
    sx, sy = (gx + dx) / base, (gy + dy) / base
    # keep the frame covered: zoom more if needed (the curve then ends up a little larger than the guide)
    need = max(gx / (sx * k), (OUT_W - gx) / ((im.width - sx) * k), gy / (sy * k), (OUT_H - gy) / ((im.height - sy) * k))
    warn = ""
    if 1.0001 < need <= ZOOM_LIMIT:  # a few per cent bigger is invisible; better than a smeared edge
        warn = f"  (zoomed {need:.3f}x more to keep the frame filled)"
        k *= need
        need = 1.0
    elif need > PAD_LIMIT:
        warn = f"  (zoomed {need:.3f}x more to keep the frame filled: the subject is now {need:.0%} of the guide size)"
        k *= need
    big = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    left, top = round(sx * k - gx - nudge[0]), round(sy * k - gy - nudge[1])
    if 1.0001 < need <= PAD_LIMIT:
        # a little short at an edge: fill the gap from the picture's own edge (the calm part of these frames),
        # so the subject keeps the guide size
        warn = f"  (edge extended and blurred, up to {max(-left, -top, left + OUT_W - big.width, top + OUT_H - big.height)} px)"
        # extend the picture's own edge pixels outward, blur the extension, keep the real picture sharp
        x0, y0 = max(0, left), max(0, top)
        x1, y1 = min(big.width, left + OUT_W), min(big.height, top + OUT_H)
        part = np.asarray(big.crop((x0, y0, x1, y1)), float)
        pads = ((y0 - top, top + OUT_H - y1), (x0 - left, left + OUT_W - x1), (0, 0))
        ext = np.pad(part, pads, mode="edge")
        soft = np.asarray(Image.fromarray(ext.astype(np.uint8)).filter(ImageFilter.GaussianBlur(24)), float)
        mask = np.zeros(ext.shape[:2])
        mask[pads[0][0] : pads[0][0] + part.shape[0], pads[1][0] : pads[1][0] + part.shape[1]] = 1
        mask = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), float)[..., None] / 255
        mask = np.minimum(mask * 2, 1)  # feather only just inside the real edge
        out = Image.fromarray((ext * mask + soft * (1 - mask)).astype(np.uint8))
    else:
        out = big.crop((left, top, left + OUT_W, top + OUT_H))
    name = os.path.splitext(os.path.basename(path))[0].replace("-原图", "")
    os.makedirs(out_dir, exist_ok=True)
    dst = os.path.join(out_dir, f"{name}-首帧.png")
    out.save(dst)
    chk = out.convert("RGBA")
    line = stroke(OUT_W, OUT_H, 6, ss=1)
    overlay = Image.new("RGBA", chk.size, (60, 220, 255, 0))
    overlay.putalpha(line.point(lambda p: int(p * 0.85)))
    chk = Image.alpha_composite(chk, overlay).convert("RGB")
    chk.resize((960, 540), Image.LANCZOS).save(os.path.join(out_dir, f"{name}.check.png"))
    print(f"{name}: curve found at scale {s:.2f}, offset ({dx:+.0f},{dy:+.0f}) px, match {v:.2f} -> "
          f"zoom {k / base:.3f}{warn} -> {os.path.relpath(dst)}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("bases", "align"):
        print(__doc__)
        sys.exit(1)
    if a[0] == "bases":
        make_bases(a[1] if len(a) > 1 else ".")
        sys.exit(0)
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    out, tier = opt("--out", None), opt("--tier", "mid")
    nudge = tuple(float(x) for x in opt("--nudge", "0,0,1").split(","))
    files = [f for i, f in enumerate(a[1:], 1) if not f.startswith("--") and a[i - 1] not in ("--out", "--tier", "--nudge")]
    for f in files:
        align(f, out or os.path.join(os.path.dirname(f) or ".", "aligned"), tier, nudge)
