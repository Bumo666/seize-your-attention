"""Re-cut the promo's nature shots to a song's beat (local analysis only; nothing is uploaded).

Finds the song's beats, picks the moment the music "drops" (or takes --drop), starts the song so that
moment lands on the bridge (the question mark flying into the chat box, end of S8), then moves every
nature cut to the nearest beat. Writes an alternative shot plan plus the song offset for mix-promo.

    python -I scripts/beat-sync.py <song> [--drop <s>] [--bridge 14.0] [--out <plan.json>]
    then: node scripts/mix-promo.mjs --plan <plan.json> --bed <song> --bed-start <offset> --no-ticks --out <wav>
          node scripts/render-promo.mjs --plan <plan.json> --audio <wav> --out <mp4>

Needs ffmpeg on PATH, numpy and scipy.
"""
import argparse
import json
import pathlib
import subprocess

import numpy as np
from scipy.ndimage import uniform_filter1d

SR, HOP, NFFT = 22050, 256, 2048
FPS = SR / HOP  # onset frames per second


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def onset_envelope(y):
    # log-magnitude spectral flux, half-wave rectified
    n = 1 + (len(y) - NFFT) // HOP
    frames = np.lib.stride_tricks.as_strided(y, (n, NFFT), (y.strides[0] * HOP, y.strides[0]))
    mag = np.abs(np.fft.rfft(frames * np.hanning(NFFT), axis=1))
    logm = np.log1p(100 * mag)
    flux = np.maximum(0, np.diff(logm, axis=0)).sum(axis=1)
    flux = np.concatenate([[0], flux])
    flux -= uniform_filter1d(flux, int(FPS))  # remove slow loudness changes
    flux = np.maximum(flux, 0)
    return flux / (flux.max() + 1e-9), mag


def tempo(env):
    # autocorrelation, weighted towards ~110 BPM
    ac = np.correlate(env, env, "full")[len(env) - 1:]
    lags = np.arange(len(ac))
    bpm = 60 * FPS / np.maximum(lags, 1)
    ok = (bpm >= 60) & (bpm <= 180)
    w = np.exp(-0.5 * (np.log2(bpm / 110) / 0.9) ** 2)
    lag = lags[ok][np.argmax((ac * w)[ok])]
    return lag  # beat period in frames


def track(env, period, tightness=100):
    # dynamic-programming beat tracker (Ellis 2007)
    n = len(env)
    score, back = env.copy(), np.full(n, -1)
    for t in range(n):
        lo, hi = t - int(2 * period), t - int(period / 2)
        if hi <= 0:
            continue
        prev = np.arange(max(lo, 0), hi)
        pen = -tightness * np.log((t - prev) / period) ** 2
        k = np.argmax(score[prev] + pen)
        score[t] += score[prev[k]] + pen[k]
        back[t] = prev[k]
    t = int(np.argmax(score[-int(period):])) + n - int(period)
    beats = []
    while t >= 0:
        beats.append(t)
        t = back[t]
    return np.array(beats[::-1]) / FPS


def find_drop(mag, beats, bridge):
    # biggest rise in low-end + overall energy between two consecutive 2-second windows, at a beat
    low = mag[:, : int(200 / (SR / NFFT))].sum(axis=1)
    e = np.log1p(mag.sum(axis=1)) + np.log1p(low)
    win = int(2 * FPS)
    best, when = -1e9, None
    for b in beats:
        i = int(b * FPS)
        if b < bridge or i + win >= len(e):  # the song must already be playing at film 0
            continue
        rise = e[i:i + win].mean() - e[i - win:i].mean()
        if rise > best:
            best, when = rise, b
    return when


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("song")
    ap.add_argument("--drop", type=float, help="second in the song that should land on the bridge")
    ap.add_argument("--bridge", type=float, default=14.0, help="film second of the bridge (end of S8)")
    ap.add_argument("--plan", default=str(pathlib.Path(__file__).resolve().parent.parent / "promo" / "shots.json"))
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    y = load(a.song)
    env, mag = onset_envelope(y)
    period = tempo(env)
    beats = track(env, period)
    bpm = 60 * FPS / period
    drop = a.drop if a.drop is not None else find_drop(mag, beats, a.bridge)
    drop = beats[np.argmin(abs(beats - drop))]  # snap to the beat grid
    offset = drop - a.bridge

    # beat grid in film time, with half beats when the tempo is slow
    grid = beats - offset
    if 60 / bpm > 0.5:
        grid = np.sort(np.concatenate([grid, (grid[:-1] + grid[1:]) / 2]))

    plan = json.load(open(a.plan, encoding="utf-8"))
    shots = plan["shots"]
    cuts = [s["start"] for s in shots[1:]]  # S1..S8 start times; S8 ends on the bridge
    new, last = [], shots[0]["start"]
    for c in cuts:
        cand = grid[(grid > last + 0.6) & (grid < a.bridge - 0.6)]
        c2 = float(cand[np.argmin(abs(cand - c))]) if len(cand) else c
        new.append(round(c2, 3))
        last = c2
    for s, c in zip(shots[1:], new):
        s["start"] = c
    for s, nxt in zip(shots, shots[1:]):
        s["end"] = nxt["start"]
    shots[-1]["end"] = a.bridge
    plan["beatSync"] = {"song": pathlib.Path(a.song).name, "bpm": round(float(bpm), 1), "offset": round(float(offset), 3),
                        "drop": round(float(drop), 3)}
    json.dump(plan, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(json.dumps({**plan["beatSync"], "cuts": new}, ensure_ascii=False))


if __name__ == "__main__":
    main()
