// Builds the promo soundtrack (promo/audio/mix.<lang>.wav) from CC0 clips in promo/audio/candidates/ (sources in
// docs/promo/audio-sources.md), timed from promo/shots.json and the demo step markers, with the same timing
// formulas as promo/compositor.html. Pacing follows Beauty4AI/动效/宣传片规范.md: a soft tick on every nature cut,
// a whoosh as the question mark drops into the chat box, a quiet click on each tap in the product, and the bed
// thinning out under the end card.
//
//   node scripts/mix-promo.mjs [--lang zh|en] [--bed <music file>] [--bed-start <s>] [--bed-vol <0-1>] [--score <wav>] [--no-bed] [--no-ticks] [--plan <shots.json>] [--out <wav>]
//   --no-bed keeps only the sound effects (for platforms where the music is picked inside the app)
//   A plan with a "music" block (promo/shots.fast.json) cuts that track to the film: it starts on a beat at film 0,
//   dips (low-pass, quieter) before the drop, ducks under the product, stops at music.stop and rings out on an
//   echoed slice of the next beat. Output then defaults to promo/audio/mix.fast.<lang>.wav.
//   --score <wav> uses a piece written for the film (scripts/score-promo.py) as is: it already carries its own
//   build, breath, stop and ring-out, so it is only placed at film 0, without dips, ducking or ticks.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const j = process.argv.indexOf(`--${k}`); return j > 0 ? process.argv[j + 1] : d; };
const lang = arg("lang", "zh");
const noBed = process.argv.includes("--no-bed");
const promo = path.join(root, "promo");
const plan = JSON.parse(fs.readFileSync(path.resolve(arg("plan", path.join(promo, "shots.json"))), "utf8"));
const rec = JSON.parse(fs.readFileSync(path.join(promo, "assets", `demo.${lang}.json`), "utf8"));
const M = Object.fromEntries(rec.steps.map((s) => [s.name, s]));
const D0 = M.type.t - plan.demo.lead;
let filmOf = (d) => plan.demo.start + (d - D0);
if (plan.demo.remap) {
  // same piecewise re-timing as promo/compositor.html
  const A = plan.demo.remap.map(([k, o, f]) => [M[k].t + o, f]);
  filmOf = (d) => {
    if (d <= A[0][0]) return A[0][1] + (d - A[0][0]);
    for (let n = 1; n < A.length; n++) if (d <= A[n][0]) return A[n - 1][1] + (A[n][1] - A[n - 1][1]) * (d - A[n - 1][0]) / (A[n][0] - A[n - 1][0]);
    return A.at(-1)[1] + (d - A.at(-1)[0]);
  };
}
const endStart = filmOf(M.outcomeEnd.t) + 0.2;
const pace = plan.end.pace ?? 1;
const music = arg("score") ? { full: true, track: arg("score"), vol: Number(arg("bed-vol", "0.9")), ticks: false }
  : !arg("bed") && !process.argv.includes("--no-bed") ? plan.music : null;
const total = plan.length ?? endStart + plan.end.duration; // a plan with 'scenes' gives its length

const clip = (id) => path.join(promo, "audio", "candidates", `${id}.mp3`);
const BED = arg("bed") ? path.resolve(arg("bed")) : clip("04211b58"); // default: Long Ambient Pad, 48 s
const bedStart = Number(arg("bed-start", "0")), bedVol = Number(arg("bed-vol", "0.8"));
const TICK = clip("04a39373"); // Click_2
const UI = clip("aa763a9d"); // Soft UI Button Click
const WHOOSH = clip("70ebf580"); // digital_whoosh_soft
const CHIME = clip("fb4a3bc0"); // Soft Dreamy Beep

const named = { ui: UI, tick: TICK, whoosh: WHOOSH, chime: CHIME };
// a plan may list its own sound cues: [[name, film s, volume], ...]
const events = plan.sfx ? plan.sfx.map(([k, t, v]) => [named[k], t, v]) : [
  // a cut tick on every nature shot; --no-ticks when the music's own beat marks the cuts
  ...(process.argv.includes("--no-ticks") || plan.music?.ticks === false ? [] : plan.shots.slice(1).map((s) => [TICK, s.start, 0.35])),
  [WHOOSH, filmOf(M.hotkey.t) - 0.35, 0.5],
  // the click lands 0.85 s (recording time) after each pick marker
  ...["pick1", "pick2", "pick3"].map((k) => [UI, filmOf(M[k].t + 0.85), 0.45]),
  [UI, filmOf(M.insert.t), 0.4],
  [UI, filmOf(M.send.t + 0.1), 0.45],
  [CHIME, endStart + 1.5 * pace, 0.35],
];
let inputs, filters;
if (music?.full) {
  inputs = ["-i", path.resolve(root, music.track), "-f", "lavfi", "-t", "0.1", "-i", "anullsrc=r=48000:cl=stereo"];
  filters = [`[0:a]atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS,volume=${music.vol},apad,atrim=0:${total.toFixed(3)}[bed]`];
} else if (music) {
  const mu = music, T = path.resolve(root, mu.track), stop = mu.stop, db = (x) => Math.pow(10, x / 20);
  const f = (x) => x.toFixed(3);
  // w = 1 inside the dip (short ramps), u = 1 inside the duck
  const w = `clip((t-${f(mu.dip.from)})/0.12,0,1)*clip((${f(mu.dip.to)}-t)/0.03,0,1)`;
  const u = `clip((t-${f(mu.duck.from)})/0.1,0,1)*clip((${f(mu.duck.to)}-t)/0.3,0,1)`;
  const ms = Math.round(stop * 1000);
  inputs = ["-ss", String(mu.start), "-i", T, "-ss", String(mu.start + stop), "-t", "0.5", "-i", T];
  filters = [
    `[0:a]atrim=0:${f(stop)},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,asplit=2[mf][ml]`,
    `[ml]lowpass=f=${mu.dip.lowpass},lowpass=f=${mu.dip.lowpass},volume='${f(db(mu.dip.db))}*${w}':eval=frame[ml2]`,
    `[mf]volume='1-${w}':eval=frame[mf2]`,
    `[mf2][ml2]amix=inputs=2:normalize=0,volume='${mu.vol}*(1-${f(1 - db(mu.duck.db))}*${u})':eval=frame,afade=t=out:st=${f(stop - 0.06)}:d=0.06[body]`,
    // the loop stops on the beat; one more beat rings out through an echo and fades to silence before the end
    `[1:a]asetpts=PTS-STARTPTS,aecho=0.8:0.9:140|310|520|780|1100|1500|1980|2550|3200:0.6|0.5|0.42|0.35|0.29|0.23|0.18|0.13|0.09,lowpass=f=6000,` +
      `afade=t=out:st=0.25:d=${f(total - stop - 0.8)},volume=${mu.vol},adelay=${ms}|${ms}[tail]`,
    `[body][tail]amix=inputs=2:normalize=0:duration=longest,apad,atrim=0:${f(total)}[bed]`,
  ];
} else {
  inputs = noBed ? ["-f", "lavfi", "-t", total.toFixed(2), "-i", "anullsrc=r=48000:cl=stereo"] : ["-ss", String(bedStart), "-i", BED];
  // the bed swells in, sits under the product, then drops back as the end card appears and fades out at the end
  filters = [
    `[0:a]atrim=0:${total.toFixed(2)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=2.5,` +
      (noBed ? "" : `volume='if(lt(t,${endStart.toFixed(2)}),${bedVol},${bedVol}-${(bedVol * 0.44).toFixed(3)}*min(1,(t-${endStart.toFixed(2)})/1.2))':eval=frame,`) +
      `afade=t=out:st=${(total - 2.5).toFixed(2)}:d=2.5[bed]`,
  ];
}
const n0 = music ? 2 : 1; // inputs before the cue files
const labels = ["[bed]"];
events.forEach(([file, t, vol], k) => {
  inputs.push("-i", file);
  const ms = Math.max(0, Math.round(t * 1000));
  filters.push(`[${k + n0}:a]volume=${vol},adelay=${ms}|${ms}[e${k}]`);
  labels.push(`[e${k}]`);
});
filters.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.9[mix]`);
// loudnorm can return a few ms short; pad so the film's last frames (the fade to black) keep their sound bed
// without music, loudness normalisation would blow the clicks up to full level: leave them as they are
filters.push(`[mix]${noBed ? "anull" : "loudnorm=I=-16:TP=-1.5:LRA=11"},asetpts=N/SR/TB,apad[out]`);
const out = path.resolve(arg("out", path.join(promo, "audio", `mix.${music ? (music.full ? "score." : "fast.") : ""}${lang}${noBed ? ".sfx" : ""}.wav`)));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[out]", "-ar", "48000", "-t", total.toFixed(2), out]);
console.log(`${events.length} cues, ${total.toFixed(1)} s → ${out}`);
