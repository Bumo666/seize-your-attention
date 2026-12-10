"""Redact the owner's ChatGPT screen recordings before they go into the promo.

Covers, frame by frame (1920x1080, full-screen dark ChatGPT):
  - the left sidebar (product logo, account avatar, nav icons): painted page black;
  - the composer placeholder ("Ask ...", it names the product) when the composer is docked at the bottom;
  - the "... can make mistakes" line above the docked composer, found by template match, so answer text
    scrolling through the same strip is left alone.
Writes <name>.clean.mp4 next to clean/ ; audio is dropped (the promo has its own score).

    python scripts/redact_real.py promo/footage/real/with-plugin-fullscreen.mp4 [...]
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

W, H = 1920, 1080
SIDEBAR = 68                       # x < SIDEBAR is the app sidebar
DOCK_PROBE = (1007, 1027, 1150, 1190)  # inside the docked composer, right of the text
COMPOSER_GREY = 26
PLACEHOLDER = (998, 1038, 572, 760)    # y0, y1, x0, x1
CENTRE_PH = (520, 560, 570, 770)       # the placeholder while the empty composer sits mid-screen
PH_TEMPLATE = Path(__file__).resolve().parent.parent / "promo" / "footage" / "real" / "placeholder.png"
NOTE = (950, 984, 800, 1190)           # the disclaimer line above the docked composer (ends above its edge)


def redact(src: Path) -> Path:
    out_dir = src.parent / "clean"
    out_dir.mkdir(exist_ok=True)
    out = out_dir / (src.stem + ".clean.mp4")
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate",
         "-of", "csv=p=0", str(src)], capture_output=True, text=True, check=True).stdout.strip().split(",")
    w, h, rate = int(probe[0]), int(probe[1]), probe[2]
    dec = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", str(src), "-vf", f"pad={W}:{H}:0:0:black,crop={W}:{H}:0:0",
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{W}x{H}", "-r", rate, "-i", "-", "-c:v", "libx264", "-crf", "12",
                            "-preset", "slow", "-pix_fmt", "yuv420p", str(out)], stdin=subprocess.PIPE)
    from PIL import Image
    tmpl = np.asarray(Image.open(PH_TEMPLATE).convert("L")) > 100  # 40x200 mask of the placeholder glyphs
    size = W * H * 3
    n = notes = docked = centred = 0
    y0, y1, x0, x1 = NOTE
    while True:
        buf = dec.stdout.read(size)
        if len(buf) < size:
            break
        f = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy()
        f[:, :SIDEBAR] = 0
        # mid-screen placeholder: same glyph mask as the template (typed text is brighter and differently shaped)
        c0, c1, c2, c3 = CENTRE_PH
        for dy in range(-4, 5):
            region = f[c0 + dy:c1 + dy, c2:c3].max(axis=2) > 100
            inter = (region & tmpl).sum()
            union = (region | tmpl).sum()
            if union and inter / union > 0.6:
                f[c0 - 2:c1 + 2, c2:c3] = COMPOSER_GREY
                centred += 1
                break
        py0, py1, px0, px1 = DOCK_PROBE
        if abs(int(f[py0:py1, px0:px1].mean()) - COMPOSER_GREY) <= 3:
            docked += 1
            a0, a1, b0, b1 = PLACEHOLDER
            f[a0:a1, b0:b1] = COMPOSER_GREY
            # The disclaimer: one short grey line centred over the composer. It slides down a few px as it
            # appears, so look for it anywhere in the strip; answer text is left-aligned and never centred there.
            strip = f[y0:y1, x0:x1].max(axis=2)
            lit = strip > 25
            if lit.any():
                rows = np.where(lit.any(axis=1))[0]
                cols = np.where(lit.any(axis=0))[0]
                centre = x0 + (cols[0] + cols[-1]) / 2
                if abs(centre - 993) < 25 and 300 < cols[-1] - cols[0] < 400 and rows[-1] - rows[0] < 20:
                    f[y0 + max(0, rows[0] - 2):y0 + rows[-1] + 3, x0:x1] = 0
                    notes += 1
        enc.stdin.write(f.tobytes())
        n += 1
    enc.stdin.close()
    enc.wait()
    dec.wait()
    print(f"{src.name}: {n} frames ({w}x{h}), composer docked in {docked}, centre placeholder in {centred}, disclaimer removed in {notes} -> {out}")
    return out


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        redact(Path(arg))
