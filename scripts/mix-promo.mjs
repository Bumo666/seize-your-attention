// Builds the promo soundtrack (promo/audio/mix.<lang>.wav) from CC0 clips in promo/audio/candidates/ (sources in
// docs/promo/audio-sources.md), timed from promo/shots.json and the demo step markers, with the same timing
// formulas as promo/compositor.html. Pacing follows Beauty4AI/动效/宣传片规范.md: a soft tick on every nature cut,
// a whoosh as the question mark drops into the chat box, a quiet click on each tap in the product, and the bed
// thinning out under the end card.
//
//   node scripts/mix-promo.mjs [--lang zh|en] [--bed <music file>] [--bed-start <s>] [--bed-vol <0-1>] [--no-bed] [--no-ticks] [--plan <shots.json>] [--out <wav>]
//   --no-bed keeps only the sound effects (for platforms where the music is picked inside the app)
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
const filmOf = (d) => plan.demo.start + (d - D0);
const endStart = filmOf(M.outcomeEnd.t) + 0.2;
const total = endStart + plan.end.duration;

const clip = (id) => path.join(promo, "audio", "candidates", `${id}.mp3`);
const BED = arg("bed") ? path.resolve(arg("bed")) : clip("04211b58"); // default: Long Ambient Pad, 48 s
const bedStart = Number(arg("bed-start", "0")), bedVol = Number(arg("bed-vol", "0.8"));
const TICK = clip("04a39373"); // Click_2
const UI = clip("aa763a9d"); // Soft UI Button Click
const WHOOSH = clip("70ebf580"); // digital_whoosh_soft
const CHIME = clip("fb4a3bc0"); // Soft Dreamy Beep

const events = [
  // a cut tick on every nature shot; --no-ticks when the music's own beat marks the cuts
  ...(process.argv.includes("--no-ticks") ? [] : plan.shots.slice(1).map((s) => [TICK, s.start, 0.35])),
  [WHOOSH, filmOf(M.hotkey.t) - 0.35, 0.5],
  ...["pick1", "pick2", "pick3"].map((k) => [UI, filmOf(M[k].t) + 0.85, 0.45]),
  [UI, filmOf(M.insert.t), 0.4],
  [UI, filmOf(M.send.t) + 0.1, 0.45],
  [CHIME, endStart + 1.5, 0.35],
];
const inputs = noBed ? ["-f", "lavfi", "-t", total.toFixed(2), "-i", "anullsrc=r=48000:cl=stereo"] : ["-ss", String(bedStart), "-i", BED];
// the bed swells in, sits under the product, then drops back as the end card appears and fades out at the end
const filters = [
  `[0:a]atrim=0:${total.toFixed(2)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=2.5,` +
    (noBed ? "" : `volume='if(lt(t,${endStart.toFixed(2)}),${bedVol},${bedVol}-${(bedVol * 0.44).toFixed(3)}*min(1,(t-${endStart.toFixed(2)})/1.2))':eval=frame,`) +
    `afade=t=out:st=${(total - 2.5).toFixed(2)}:d=2.5[bed]`,
];
const labels = ["[bed]"];
events.forEach(([file, t, vol], k) => {
  inputs.push("-i", file);
  const ms = Math.max(0, Math.round(t * 1000));
  filters.push(`[${k + 1}:a]volume=${vol},adelay=${ms}|${ms}[e${k}]`);
  labels.push(`[e${k}]`);
});
filters.push(`${labels.join("")}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.9[mix]`);
// loudnorm can return a few ms short; pad so the film's last frames (the fade to black) keep their sound bed
// without music, loudness normalisation would blow the clicks up to full level: leave them as they are
filters.push(`[mix]${noBed ? "anull" : "loudnorm=I=-16:TP=-1.5:LRA=11"},asetpts=N/SR/TB,apad[out]`);
const out = path.resolve(arg("out", path.join(promo, "audio", `mix.${lang}${noBed ? ".sfx" : ""}.wav`)));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[out]", "-ar", "48000", "-t", total.toFixed(2), out]);
console.log(`${events.length} cues, ${total.toFixed(1)} s → ${out}`);
