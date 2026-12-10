"""Pre-cut the real-UI shots of the promo at their final size, so the browser never upscales video.

For every clip scene in the plan that has a `bake` block, cut [t0, t0 + length] (or up to `hold`) from its
source, crop it exactly to the interface element, scale with Lanczos to `crop width x scale`, sharpen
lightly, and write promo/footage/real/baked/<from>.mp4. The compositor then shows the file 1:1 and rounds
its corners with the element's own radius.

    python scripts/bake_ui_clips.py promo/shots.fast.json
"""
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
plan_path = Path(sys.argv[1])
plan = json.loads(plan_path.read_text(encoding="utf-8"))
scale = plan.get("uiScale", 1.35)
out_dir = root / "promo" / "footage" / "real" / "baked"
out_dir.mkdir(parents=True, exist_ok=True)

for k in plan["scenes"]:
    if k.get("type") != "clip" or "bake" not in k:
        continue
    b = k["bake"]
    scale = b.get("scale", plan.get("uiScale", 1.35))
    x, y, w, h = b["crop"]
    W, H = round(w * scale / 2) * 2, round(h * scale / 2) * 2
    end = b.get("hold", b["t0"] + (k["to"] - k["from"]))
    src = root / "promo" / b["src"].lstrip("/")
    name = f"ui-{k['from']:05.2f}.mp4"
    vf = (f"crop={w}:{h}:{x}:{y},scale={W}:{H}:flags=lanczos+accurate_rnd+full_chroma_int,"
          f"unsharp=5:5:{b.get('sharpen', 0.55)}:5:5:0")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{b['t0']}", "-to", f"{end + 0.05}", "-i", str(src),
                    "-vf", vf, "-an", "-c:v", "libx264", "-crf", "10", "-preset", "slow", "-pix_fmt", "yuv420p",
                    str(out_dir / name)], check=True)
    k["src"] = f"/footage/real/baked/{name}"
    k["crop"] = [0, 0, W, H]
    k["w"] = W
    k["t0"] = 0
    if "hold" in b:
        k["hold"] = round(b["hold"] - b["t0"], 3)
    else:
        k.pop("hold", None)
    k["radius"] = round(b.get("radius", 0) * scale, 1)
    if "bands" in b:  # dimming bands, given in source px of the crop
        k["bands"] = [[round(y0 * H / h, 1), round(y1 * H / h, 1), a] for y0, y1, a in b["bands"]]
    print(f"{name}: {w}x{h} -> {W}x{H}, {b['t0']}-{end}s")

plan_path.write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
