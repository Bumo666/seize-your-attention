"""Write the 28 s promo score on the film's timeline and play it with recorded instrument samples.

Samples: VSCO 2 Community Edition (CC0, real recorded instruments), downloaded to promo/audio/samples/vsco/ or the folder named by SYA_VSCO_DIR.
No synthesis: every note is a recorded sample, only moved in pitch by at most a few semitones.

  python -I scripts/score-promo.py [--variant A|B|C|all]   (C = groove version, after the first listening notes)

Writes promo/audio/score/score-<variant>.wav (48 kHz stereo, 28 s) and promo/music/cut_points.json.

Timeline (120 BPM, one beat = 0.5 s, the film's cuts all fall on beats):
  0-4 s      motif alone: one instrument, a three-note figure (3+3+2 eighths), dry
  4-8 s      the same instrument gets denser and climbs; a low root enters
  8-10.5 s   hold the breath: one soft long chord, no pulse (fog window)
  10.5 s     land on the root; light groove under the product demo
  18.5 s     lift: motif an octave up, fuller
  22.5 s     last downbeat, then a hard stop at 23.0: only the room tail rings
  24.0 s     one soft root and the motif once more, ringing out by 28 s (loops back to the start)
"""
import json, os, re, sys, random
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample, fftconvolve, butter, sosfilt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# The samples are large and not in the repository: set SYA_VSCO_DIR to wherever VSCO 2 CE lives on this machine
# (default promo/audio/samples/vsco/).
SAMP = os.environ.get("SYA_VSCO_DIR") or os.path.join(ROOT, "promo", "audio", "samples", "vsco")
if not os.path.isdir(SAMP):
    raise SystemExit(f"VSCO 2 CE samples not found at {SAMP}: download them or set SYA_VSCO_DIR")
SR, TOTAL, BEAT = 48000, 28.0, 0.5
STOP, REPRISE = 23.0, 24.0
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def midi(name):  # "A#1" -> 34
    m = re.fullmatch(r"([A-G]#?)(-?\d)", name)
    return NOTE[m.group(1)] + 12 * (int(m.group(2)) + 1)


# ---------- instruments: folder, how to read pitch and loudness from the file name ----------
DYN = {"ppp": 0.15, "pp": 0.25, "p": 0.35, "mp": 0.45, "mf": 0.6, "f": 0.8, "ff": 0.95, "fff": 1.0, "v1": 0.3, "v2": 0.6, "v3": 0.9, "v4": 1.0}
INSTR = {
    "piano": ("Keys/Upright Nr1", 0.0),
    "vln_pizz": ("Strings/Solo Violin/Pizz", 0.0),
    "vln_spic": ("Strings/Solo Violin/spic", 0.0),
    "cello_sus": ("Strings/Cello Section/susvib", 0.0),
    "cello_spic": ("Strings/Cello Section/spic", 0.0),
    "bass_pizz": ("Strings/Solo Contrabass/Pizz", 0.0),
    "shaker": ("VSCO 1 Percussion/varWood/Camo's Shaker", None),
    "snare": ("VSCO 1 Percussion/drums/snare/drum1", None),
    "kick": ("VSCO 1 Percussion/drums/bass", None),  # muted concert bass drum, used as a soft kick
}
_cache = {}


def index(inst):
    folder, _ = INSTR[inst]
    d = os.path.join(SAMP, folder)
    out = []
    for f in sorted(os.listdir(d)):
        if not f.lower().endswith(".wav"):
            continue
        toks = re.split(r"[_.]", f)
        pitch = next((midi(t) for t in toks if re.fullmatch(r"[A-G]#?-?\d", t)), None)
        dyn = next((DYN[t.lower()] for t in toks if t.lower() in DYN), 0.6)
        out.append((pitch, dyn, os.path.join(d, f)))
    return out


def load(path):
    if path not in _cache:
        sr, x = wavfile.read(path)
        if x.dtype.kind == "i":
            x = x.astype(np.float32) / float(np.iinfo(x.dtype).max)
        x = x.astype(np.float32)
        if x.ndim == 1:
            x = np.stack([x, x], 1)
        x = x[:, :2]
        # line the audible attack up with the beat: where the 10 ms envelope first reaches 20 % of its peak,
        # minus 15 ms so the transient is not clipped (low strings and bows build up more slowly than a pluck)
        w = max(1, int(sr * 0.01))
        env = np.convolve(np.abs(x).max(1), np.ones(w) / w, "same")
        k = int(np.argmax(env > env.max() * 0.2))
        x = x[max(0, k - int(sr * 0.015)):]
        _cache[path] = (sr, x)
    return _cache[path]


IDX = {}
rng = random.Random(7)


def sample(inst, pitch, vel):
    if inst not in IDX:
        IDX[inst] = index(inst)
    cands = IDX[inst]
    if pitch is None or cands[0][0] is None:  # unpitched (shaker, drums): nearest loudness layer
        dyn = min({c[1] for c in cands}, key=lambda d: abs(d - vel))
        p = rng.choice([c for c in cands if c[1] == dyn])
        sr, x = load(p[2])
        return resample(x, int(len(x) * SR / sr)) if sr != SR else x
    best = min(abs(c[0] - pitch) for c in cands)
    near = [c for c in cands if abs(c[0] - pitch) == best]
    dyn = min({c[1] for c in near}, key=lambda d: abs(d - vel))
    sr, x = load(rng.choice([c for c in near if c[1] == dyn])[2])
    shift = pitch - near[0][0]
    n = int(len(x) * SR / sr / 2 ** (shift / 12))
    return resample(x, n) if n != len(x) else x


# ---------- the score: (instrument, start beat, midi pitch, length in beats, velocity 0-1) ----------
def score(variant):
    if variant == "C":
        return score_groove()
    lead = "piano" if variant == "A" else "vln_pizz"
    dense = "piano" if variant == "A" else "vln_spic"
    N = []

    def add(inst, beat, name, length, vel):
        N.append((inst, beat, None if name is None else midi(name), length, vel))

    # chord of each bar and the motif over it (three notes, rising): Am F C G
    motif = {"Am": ["C5", "E5", "A5"], "F": ["C5", "F5", "A5"], "C": ["C5", "E5", "G5"], "G": ["B4", "D5", "G5"]}
    root = {"Am": "A1", "F": "F1", "C": "C2", "G": "G1"}
    up = lambda n, k=12: [f"{nm[:-1]}{int(nm[-1]) + k // 12}" for nm in n]
    tres = [0, 1.5, 3]  # 3+3+2 eighths

    # 0-4 s: motif alone, dry and restrained
    for bar, ch in enumerate(["Am", "F"]):
        for k, nm in enumerate(motif[ch]):
            add(lead, bar * 4 + tres[k], nm, 1.4, 0.7 + 0.06 * k)

    # 4-6 s: eighths, climbing, root enters
    run = ["C5", "E5", "G5", "C6", "E5", "G5", "C6", "E6"]
    for k, nm in enumerate(run):
        add(dense, 8 + k * 0.5, nm, 0.6, 0.5 + 0.03 * k)
    # 6-8 s: sixteenths, climbing further
    six = ["B4", "D5", "G5", "B5", "D5", "G5", "B5", "D6", "G5", "B5", "D6", "G6", "B5", "D6", "G6", "B6"]
    for k, nm in enumerate(six):
        add(dense, 12 + k * 0.25, nm, 0.3, 0.55 + 0.025 * k)
    for b in range(8, 16):
        ch = "C" if b < 12 else "G"
        add("bass_pizz", b, root[ch], 0.9, 0.55 if b % 2 == 0 else 0.4)
        if b >= 12:
            for h in (0, 0.5):
                add("cello_spic", b + h, up([root[ch]])[0], 0.4, 0.5)

    # 8-10.5 s: hold the breath, E sus chord, no pulse
    for nm in ["E3", "A3", "B3", "E4"]:
        add("piano", 16, nm, 5, 0.28)
    add("cello_sus", 16, "E3", 5, 0.3)

    # 10.5-22.5 s: six bars of groove from beat 21
    prog = ["Am", "F", "C", "G", "Am", "F", "C", "G"]
    for i, ch in enumerate(prog[:6]):
        b0 = 21 + 4 * i
        mot = up(motif[ch]) if i >= 4 else motif[ch]
        for k, nm in enumerate(mot):
            add(lead, b0 + tres[k], nm, 1.4, 0.55 + 0.06 * k + (0.1 if i >= 4 else 0))
        if variant == "B" and i in (2, 3):  # the piano answers the violin once
            for k, nm in enumerate(motif[ch]):
                add("piano", b0 + tres[k] + 0.5, nm, 1.0, 0.35)
        for off in tres:  # bass on the same 3+3+2 as the motif
            add("bass_pizz", b0 + off, root[ch], 1.2, 0.7)
        add("bass_pizz", b0 + 3.5, up([root[ch]])[0], 0.4, 0.45)
        for e in range(8):  # light shaker, accent off the beat
            add("shaker", b0 + e * 0.5, None, 0.5, 0.5 if e % 2 else 0.28)
        if i >= 4:  # lift: chord in the left hand, cello eighths
            for nm in up([root[ch]], 12 * 1) + up([root[ch]], 24):
                add("piano", b0, nm, 3.5, 0.5)
            for e in range(8):
                add("cello_spic", b0 + e * 0.5, up([root[ch]])[0], 0.4, 0.55 if e % 2 == 0 else 0.4)
    # 20.5-22.5 s (bar 7, G): sixteenths climb into the last downbeat
    for k, nm in enumerate(six):
        add(dense, 41 + k * 0.25, nm, 0.3, 0.6 + 0.025 * k)
    for off in tres:
        add("bass_pizz", 41 + off, "G1", 1.2, 0.75)
    for e in range(8):
        add("shaker", 41 + e * 0.5, None, 0.5, 0.55 if e % 2 else 0.32)
        add("cello_spic", 41 + e * 0.5, "G2", 0.4, 0.6)
    # 22.5 s: the last downbeat on A, cut hard at 23.0
    for nm in ["A1", "A2", "A3", "C4", "E4", "A4"]:
        add("piano", 45, nm, 1, 0.6)
    add("bass_pizz", 45, "A1", 1, 0.9)
    add("cello_spic", 45, "A2", 1, 0.8)
    add(lead, 45, "A5", 1, 0.85)

    # 24.0 s: one soft root and the motif once more
    add("cello_sus", 48, "A2", 7, 0.25)
    add("piano", 48, "A2", 7, 0.3)
    for k, nm in enumerate(motif["Am"]):
        add(lead, 48 + tres[k], nm, 5, 0.38)
    return N


def score_groove():
    """Variant C, after Gemini's listening notes on A/B ("clean but too polite, 4/10"): a staccato hook with rests,
    a backbeat (snare + short piano stabs on 2 and 4), an octave-jumping bass, swung 16th shaker, and syncopated
    tutti pushes instead of classical 16th runs. Piano leads throughout."""
    N = []

    def add(inst, beat, name, length, vel):
        N.append((inst, beat, None if name is None else midi(name), length, vel))

    hook = {"Am": ["A4", "C5", "G5"], "F": ["A4", "C5", "G5"], "C": ["G4", "C5", "E5"], "G": ["G4", "B4", "D5"]}
    stab = {"Am": ["C4", "E4", "G4", "A4"], "F": ["C4", "E4", "F4", "A4"], "C": ["C4", "E4", "G4"], "G": ["D4", "G4", "B4"]}
    root = {"Am": "A1", "F": "F1", "C": "C2", "G": "G1"}
    nxt = {"Am": "F", "F": "C", "C": "G", "G": "Am"}
    HK = [0, 1.5, 2.5]  # hit on 1, the and of 2, the and of 3; beat 4 rests
    tr = lambda n, k: [f"{x[:-1]}{int(x[-1]) + k}" for x in n]

    def semis(name, k):  # move a note by k semitones
        m = midi(name) + k
        names = [n for n in NOTE if NOTE[n] == m % 12]
        return f"{names[0]}{m // 12 - 1}"

    def hook_bar(b0, ch, vel, octave=0, notes=None, pickup=None):
        for k, nm in enumerate(tr(notes or hook[ch], octave)):
            add("piano", b0 + HK[k], nm, 0.45 if k < 2 else 0.9, vel + 0.05 * k)
        if pickup:  # a 16th on the and-a of 4 leading into the next bar
            add("piano", b0 + 3.75, pickup, 0.3, vel)

    def groove_bar(b0, ch, full=False):
        for b in (0, 2):
            add("kick", b0 + b, None, 1, 0.55 if full else 0.45)
        for b in (1, 3):  # backbeat: snare (4 a little harder than 2) + a short piano stab
            add("snare", b0 + b, None, 0.5, (0.5 if full else 0.4) + (0.08 if b == 3 else 0))
            for nm in stab[ch]:
                add("piano", b0 + b, nm, 0.15, 0.5 if full else 0.42)
        r = root[ch]
        for off, nm, ln in ((0, r, 0.6), (1.5, tr([r], 1)[0], 0.4), (2.5, semis(r, -2), 0.4), (3.5, root[nxt[ch]], 0.25)):
            add("bass_pizz", b0 + off, nm, ln, 0.75)
        acc = [0.42, 0.12, 0.28, 0.18]
        for k in range(16):  # 16th shaker, swung (every second 16th late), louder on the backbeat
            t = k * 0.25 + (0.015 if k % 2 else 0)  # light swing, about 53 %
            v = acc[k % 4] + (0.15 if k in (4, 12) else 0)
            add("shaker", b0 + t, None, 0.25, v)

    def push_bar(b0, ch, peak):  # syncopated tutti climbing into a single accent
        pos = [0, 0.75, 1.5, 2.25, 3.0]
        for i, off in enumerate(pos):
            v = 0.35 + 0.1 * i
            for nm in tr(stab[ch], 1 if i >= 3 else 0):
                add("piano", b0 + off, nm, 0.3, v)
            add("bass_pizz", b0 + off, root[ch], 0.4, v + 0.1)
            add("cello_spic", b0 + off, tr([root[ch]], 1)[0], 0.4, v)
            add("snare", b0 + off, None, 0.3, v - 0.05)
        add("kick", b0 + peak, None, 1, 0.8)

    # 0-4 s: the hook alone, staccato
    hook_bar(0, "Am", 0.72)
    hook_bar(4, "F", 0.72)
    # 4-6 s: hook plus two answering notes, bass eighths
    hook_bar(8, "C", 0.78)
    add("piano", 8 + 3.0, "C5", 0.4, 0.6)
    add("piano", 8 + 3.5, "E5", 0.4, 0.65)
    for k in range(8):
        add("bass_pizz", 8 + k * 0.5, "C2", 0.4, 0.55 + 0.02 * k)
    # 6-8 s: syncopated push, last accent at 7.5 s, then nothing until the breath
    push_bar(12, "G", 3.0)
    # 8-10.5 s: hold the breath; two soft snare taps lead into the landing
    for nm in ["E3", "A3", "B3", "E4"]:
        add("piano", 16, nm, 5, 0.28)
    add("cello_sus", 16, "E3", 5, 0.3)
    for k in range(6):  # the shaker breathes back in under the held chord (9.0-10.5 s)
        add("shaker", 18 + k * 0.5, None, 0.25, 0.1 + 0.04 * k)
    add("snare", 20, None, 0.5, 0.3)
    add("snare", 20.5, None, 0.5, 0.38)
    # 10.5-18.5 s: four bars of groove under the product, hook on top
    for i, ch in enumerate(["Am", "F", "C", "G"]):
        b0 = 21 + 4 * i
        groove_bar(b0, ch)
        if i == 2:  # question ...
            hook_bar(b0, ch, 0.6, notes=["A4", "C5", "A5"])
        elif i == 3:  # ... and answer, with a pickup into the lift
            hook_bar(b0, ch, 0.62, notes=["G4", "B4", "E5"], pickup="G5")
        else:
            hook_bar(b0, ch, 0.58)
    # 18.5-20.5 s: lift, hook an octave up, cello eighths
    groove_bar(37, "Am", full=True)
    hook_bar(37, "Am", 0.7, octave=1)
    for e in range(8):
        add("cello_spic", 37 + e * 0.5, "A2", 0.4, 0.42 if e % 2 == 0 else 0.32)
    # 20.5-22.5 s: push again
    push_bar(41, "G", 3.0)
    # 22.5 s: one short tutti hit on A; only the room rings after it
    for nm in ["A1", "A2", "A3", "C4", "E4", "A4"]:
        add("piano", 45, nm, 0.4, 0.62)
    add("bass_pizz", 45, "A1", 0.5, 0.85)
    add("cello_spic", 45, "A2", 0.4, 0.7)
    add("kick", 45, None, 1, 0.75)
    add("snare", 45, None, 0.4, 0.6)
    # 24.0 s: a light plucked root and the hook once more, no held strings
    add("bass_pizz", 48, "A1", 1.5, 0.45)
    add("piano", 48, "A2", 3, 0.3)
    for k, nm in enumerate(hook["Am"]):
        add("piano", 48 + HK[k], nm, 0.45 if k < 2 else 4, 0.42)
    return N


# ---------- render ----------
GAIN = {"piano": 0.9, "vln_pizz": 1.8, "vln_spic": 0.8, "cello_sus": 0.7, "cello_spic": 0.55, "bass_pizz": 1.2, "shaker": 0.35, "snare": 0.45, "kick": 0.9}
PAN = {"piano": 0.0, "vln_pizz": 0.15, "vln_spic": 0.15, "cello_sus": -0.25, "cello_spic": -0.25, "bass_pizz": -0.05, "shaker": 0.3, "snare": 0.05, "kick": 0.0}
SEND = {"piano": 0.22, "vln_pizz": 0.3, "vln_spic": 0.3, "cello_sus": 0.35, "cello_spic": 0.25, "bass_pizz": 0.12, "shaker": 0.22, "snare": 0.32, "kick": 0.05}


def room_ir(seconds=2.2, rt60=1.7):
    """A room tail: decaying noise, darker as it fades (a standard algorithmic reverb, no tones)."""
    r = np.random.default_rng(3)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    env = 10 ** (-3 * t / rt60)
    ir = r.standard_normal((n, 2)) * env[:, None]
    sos = butter(2, 5000, "low", fs=SR, output="sos")
    ir = sosfilt(sos, ir, axis=0)
    ir[: int(0.012 * SR)] = 0  # pre-delay
    return ir / np.sqrt((ir ** 2).sum(0)).max()


def level(x, thresh_db=-22.0, ratio=3.0, att=0.01, rel=0.2):
    """Gentle bus compressor so the quiet opening and the loud last bar sit closer together."""
    env = np.abs(x).max(1)
    a, r = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))
    hop = 64  # follow the envelope on blocks, then spread the gain back to samples
    blocks = env[: len(env) // hop * hop].reshape(-1, hop).max(1)
    pk, g = np.abs(x).max(), np.zeros(len(blocks))
    e = 0.0
    for i, v in enumerate(blocks / pk):
        c = a ** hop if v > e else r ** hop
        e = c * e + (1 - c) * v
        db = 20 * np.log10(e + 1e-9)
        g[i] = 10 ** (min(0.0, (thresh_db - db) * (1 - 1 / ratio)) / 20) if db > thresh_db else 1.0
    gain = np.repeat(g, hop)
    gain = np.concatenate([gain, np.full(len(x) - len(gain), gain[-1])])
    return x * gain[:, None]


def render(variant):
    n = int(TOTAL * SR)
    dry, send = np.zeros((n, 2), np.float32), np.zeros((n, 2), np.float32)
    notes = score(variant)
    for inst, beat, pitch, length, vel in notes:
        t0 = beat * BEAT
        x = sample(inst, pitch, vel)
        rs = 0.05 if length * BEAT < 0.3 else 0.25  # staccato notes are damped quickly
        keep = int((length * BEAT + rs) * SR)
        x = x[:keep].copy()
        rel = min(len(x), int(rs * SR))  # damper / bow release
        if len(x) >= keep:
            x[-rel:] *= np.linspace(1, 0, rel)[:, None]
        g = GAIN[inst] * (0.35 + 0.65 * vel)
        p = PAN[inst]
        x = x * g * np.array([np.sqrt((1 - p) / 2), np.sqrt((1 + p) / 2)]) * np.sqrt(2)
        i0 = int(t0 * SR)
        i1 = min(n, i0 + len(x))
        if t0 < STOP <= t0 + len(x) / SR:  # hard stop at 23.0: whatever is still ringing is cut (10 ms fade)
            i1 = int(STOP * SR)
            fade = int(0.01 * SR)
            x = x[: i1 - i0].copy()
            x[-fade:] *= np.linspace(1, 0, fade)[:, None]
        dry[i0:i1] += x[: i1 - i0]
        send[i0:i1] += x[: i1 - i0] * SEND[inst]
    wet = fftconvolve(send, room_ir(), axes=0)[:n]
    out = dry + wet * 0.9
    out = level(out)
    # the reprise rings out to silence before 28 s so the piece loops cleanly
    t = np.arange(n) / SR
    out *= np.clip((TOTAL - 0.15 - t) / 2.0, 0, 1)[:, None]
    out /= np.abs(out).max() / 0.89
    path = os.path.join(ROOT, "promo", "audio", "score", f"score-{variant}.wav")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wavfile.write(path, SR, (out * 32767).astype(np.int16))
    return path, notes


def cut_points():
    plan = json.load(open(os.path.join(ROOT, "promo", "shots.fast.json"), encoding="utf-8"))
    cuts = [s["start"] for s in plan["shots"][1:]]
    beats = [round(b * BEAT, 3) for b in range(int(TOTAL / BEAT) + 1)]
    return {
        "bpm": 120, "beat": BEAT, "length": TOTAL,
        "sections": {"motif": 0.0, "build": 4.0, "breath": 8.0, "land": 10.5, "lift": 18.5,
                     "last_downbeat": 22.5, "stop": STOP, "reprise": REPRISE, "silence": TOTAL - 0.15},
        "bar_lines": [0.0, 2.0, 4.0, 6.0, 8.0, 10.5, 12.5, 14.5, 16.5, 18.5, 20.5, 22.5],
        "motif_hits": [round(x, 3) for x in [0, 0.75, 1.5, 2, 2.75, 3.5] + [10.5 + 2 * i + o for i in range(6) for o in (0, 0.75, 1.5)] + [24, 24.75, 25.5]],
        "film_cuts": cuts,
        "cuts_on_beat": all(abs(c / BEAT - round(c / BEAT)) < 1e-6 for c in cuts),
        "beats": beats,
    }


if __name__ == "__main__":
    v = sys.argv[sys.argv.index("--variant") + 1] if "--variant" in sys.argv else "all"
    for var in (["A", "B", "C"] if v == "all" else [v]):
        path, notes = render(var)
        print(var, len(notes), "notes ->", os.path.relpath(path, ROOT))
    cp = os.path.join(ROOT, "promo", "music", "cut_points.json")
    os.makedirs(os.path.dirname(cp), exist_ok=True)
    json.dump(cut_points(), open(cp, "w", encoding="utf-8"), indent=1)
    print("cut points ->", os.path.relpath(cp, ROOT))
