"""Render the Blender-lane shots (precision objects) on the shared question-mark curve and encode them.

  python -I scripts/blender_shots.py N01 [--frames 24] [--still]   # --still: one frame, saved as <id>-still.png

Writes promo/footage/fast/<id>.mp4. Bloom is added here, not in Blender (its glare node left a dark box).
"""
import json, os, subprocess, sys, tempfile
import numpy as np
import math
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import align_question as aq

BLENDER = os.environ.get("BLENDER", r"E:\Tools\Blender\blender.exe")
SHOTS = {"N01": "n01_hook.py", "N08": "n08_papercut.py"}
BLOOM = {"N01"}
W, H = 1920, 1080


def curve_json(path):
    p = aq.curve(W, H, n=120)[::-1]  # stem -> hook's end
    x0, y0 = p[0]
    neck = [(x0, y) for y in np.linspace(1500, y0, 40)[:-1]]  # the handle runs on below the frame
    json.dump([[float(a), float(b)] for a, b in neck + p], open(path, "w"))


def resample(c, step):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    s = np.arange(0, d[-1], step)
    return np.stack([np.interp(s, d, c[:, 0]), np.interp(s, d, c[:, 1])], 1)


def papercut_mask(path, S=2):
    """N08's cut pattern, white = paper. A fiddlehead along the guide: a stem with leaflets both sides, the hook's
    end winding into a tight curl, all inside a sawtooth-edged opening. The frond joins the sheet below the frame."""
    p = np.array(aq.curve(W, H, n=400)[::-1], float)
    neck = np.array([(p[0][0], y) for y in np.linspace(H + 120, p[0][1], 60)[:-1]])
    c = resample(np.vstack([neck, p]), 2.0)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    turn = np.sign(np.cross(t[-40], t[-1]))  # keep turning the way the hook turns
    # the curl: carry on from the hook's end with a shrinking radius, about 1.5 turns
    h = math.atan2(t[-1][1], t[-1][0])
    q, curl, r = c[-1].copy(), [], 70.0
    while r > 9:
        h += turn * 2.0 / r
        q = q + 2.0 * np.array([math.cos(h), math.sin(h)])
        curl.append(q.copy())
        r *= 0.992
    curl = np.array(curl)
    full = np.vstack([c, curl])
    n_main = len(c)
    big = Image.new("L", (W * S, H * S), 255)
    d = ImageDraw.Draw(big)

    def disc(x, y, rad, fill):
        d.ellipse([(x - rad) * S, (y - rad) * S, (x + rad) * S, (y + rad) * S], fill=fill)

    # 1. the opening, its edge cut into sawteeth (a classic paper-cut edge)
    tt = np.gradient(full, axis=0)
    tt /= np.linalg.norm(tt, axis=1, keepdims=True)
    R = np.array([78.0 if i < n_main else 78 - 22 * min(1.0, (i - n_main) / len(curl)) for i in range(len(full))])
    for i, (x, y) in enumerate(full):
        disc(x, y, R[i] - 7, 0)
    for i in range(0, len(full), 8):  # a tooth every 16 px, both sides
        x, y = full[i]
        tx, ty = tt[i]
        for side in (1, -1):
            nx, ny = -ty * side, tx * side
            b0, tip = R[i] - 9, R[i] + 7
            d.polygon([((x + nx * b0 - tx * 8) * S, (y + ny * b0 - ty * 8) * S),
                       ((x + nx * tip) * S, (y + ny * tip) * S),
                       ((x + nx * b0 + tx * 8) * S, (y + ny * b0 + ty * 8) * S)], fill=0)
    # 2. the stem, tapering into the curl
    for i, (x, y) in enumerate(full):
        w = 13 if i < n_main - 60 else 13 - 7.5 * min(1.0, (i - (n_main - 60)) / (60 + len(curl)))
        disc(x, y, w, 255)
    # 3. leaflets: teardrops leaning towards the tip, smaller near the curl, a vein slit in each
    for i in range(10, n_main - 20, 17):  # every 34 px
        frac = i / n_main
        k = 1.0 if frac < 0.72 else max(0.0, 1 - (frac - 0.72) / 0.24)
        if k <= 0.05:
            continue
        x, y = full[i]
        tx, ty = tt[i]
        j0, j1 = max(0, i - 6), min(n_main - 1, i + 6)
        kappa = float(np.cross(tt[j0], tt[j1])) / ((j1 - j0) * 2.0)  # signed curvature, 1/px
        for side in (1, -1):
            nx, ny = -ty * side, tx * side
            inner = kappa * side > 0  # this side faces the centre of the bend: room is short there
            ks = min(1.0, (1 / abs(kappa)) / 170) if inner and abs(kappa) > 1e-6 else 1.0
            ang = math.radians(38)  # lean forward
            ax = nx * math.cos(ang) + tx * math.sin(ang)
            ay = ny * math.cos(ang) + ty * math.sin(ang)
            L, wmax = 50 * k * ks, 11 * k * max(ks, 0.6)
            if L < 8:
                continue
            pts = []
            for u in np.linspace(0, 1, 24):
                hw = wmax * math.sin(math.pi * min(1, u * 1.15)) ** 0.8
                px, py = x + ax * (10 + L * u), y + ay * (10 + L * u)
                pts.append(((px - ay * hw) * S, (py + ax * hw) * S))
            for u in np.linspace(1, 0, 24):
                hw = wmax * math.sin(math.pi * min(1, u * 1.15)) ** 0.8
                px, py = x + ax * (10 + L * u), y + ay * (10 + L * u)
                pts.append(((px + ay * hw) * S, (py - ax * hw) * S))
            d.polygon(pts, fill=255)
            if L > 30:  # the vein: a thin slit, not reaching either end
                d.line([((x + ax * (10 + L * 0.28)) * S, (y + ay * (10 + L * 0.28)) * S),
                        ((x + ax * (10 + L * 0.78)) * S, (y + ay * (10 + L * 0.78)) * S)], fill=0, width=int(2.2 * S))
    big.resize((W * S, H * S)).save(path)


def bloom(im, thresh=0.72, radii=(6, 18, 48), gain=0.55):
    a = np.asarray(im, np.float32) / 255
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    hi = a * np.clip((lum - thresh) / (1 - thresh), 0, 1)[..., None]
    src = Image.fromarray((hi * 255).astype(np.uint8))
    glow = sum(np.asarray(src.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255 for r in radii) / len(radii)
    out = 1 - (1 - a) * (1 - glow * gain * 2)  # screen blend
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def main():
    a = sys.argv[1:]
    sid = a[0]
    frames = int(a[a.index("--frames") + 1]) if "--frames" in a else 24
    still = "--still" in a
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "promo", "footage", "fast")
    with tempfile.TemporaryDirectory() as tmp:
        cj = os.path.join(tmp, "curve.json")
        curve_json(cj)
        if sid == "N08":
            papercut_mask(os.path.join(tmp, "mask.png"))
            if "--mask" in a:
                Image.open(os.path.join(tmp, "mask.png")).resize((W, H)).save(os.path.join(out_dir, "N08-mask.png"))
        raw = os.path.join(tmp, "raw")
        os.makedirs(raw)
        subprocess.run([BLENDER, "-b", "--factory-startup", "--python", os.path.join(root, "scripts", "blender", SHOTS[sid]),
                        "--", cj, raw, "1" if still else str(frames)], check=True, stdout=subprocess.DEVNULL,
                       creationflags=getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0))  # keep the PC usable; run one at a time
        files = sorted(f for f in os.listdir(raw) if f.endswith(".png"))
        assert files, "Blender wrote no frames"
        fin = os.path.join(tmp, "fin")
        os.makedirs(fin)
        for i, f in enumerate(files):
            im = Image.open(os.path.join(raw, f)).convert("RGB")
            (bloom(im) if sid in BLOOM else im).save(os.path.join(fin, f"{i:03d}.png"))
        if still:
            dst = os.path.join(out_dir, f"{sid}-still.png")
            os.replace(os.path.join(fin, "000.png"), dst)
        else:
            dst = os.path.join(out_dir, f"{sid}.mp4")
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "24", "-i", os.path.join(fin, "%03d.png"),
                            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", dst], check=True)
    print("wrote", dst)


if __name__ == "__main__":
    main()
