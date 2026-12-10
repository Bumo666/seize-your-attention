// Renders the promo film frame by frame from promo/compositor.html (see docs/promo/storyboard.zh-CN.md).
// Shots without footage in promo/footage/<id>.mp4 render as labelled placeholders, so the same command gives
// an animatic now and the finished film once the owner has generated the clips in Google Flow.
//
//   node scripts/render-promo.mjs [--lang zh|en] [--audio promo/audio/mix.<lang>.wav] [--out dist/promo/promo.<lang>.mp4]
//   node scripts/render-promo.mjs --stills <dir>     # key frames (each nature shot, the bridge, each product step, the end)
//   node scripts/render-promo.mjs --plan promo/shots.fast.json ...   # the 28 s fast cut (clips in promo/footage/fast/)
// Needs the product clip first: node scripts/record-demo.mjs --lang <lang> --bg night --size 1600x900 --scale 1.6 --format mp4 --out promo/assets/demo.<lang>.mp4
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const lang = arg("lang", "zh");
const type = arg("type", "");
const stills = arg("stills", null);
const audio = arg("audio", null);
const out = path.resolve(arg("out", path.join(root, "dist", "promo", `promo.${lang}.mp4`)));
const promo = path.join(root, "promo");
// --plan <file>: an alternative shot plan (e.g. one re-cut to a song's beats by scripts/beat-sync.py)
const plan = JSON.parse(fs.readFileSync(path.resolve(arg("plan", path.join(promo, "shots.json"))), "utf8"));
const footageDir = path.join(promo, "footage");
// every clip under promo/footage/, as "<sub-folder>/<name>" without .mp4 (the fast cut keeps its clips in fast/)
const available = fs.existsSync(footageDir)
  ? fs.readdirSync(footageDir, { recursive: true }).map((f) => f.split(path.sep).join("/")).filter((f) => f.endsWith(".mp4")).map((f) => f.replace(/\.mp4$/, ""))
  : [];
const used = plan.shots.filter((s) => s.kind === "footage")
  .map((s) => s.src ?? (plan.footageDir ? `${plan.footageDir}/${s.id}` : s.id)).filter((k) => available.includes(k));

const types = { ".html": "text/html; charset=utf-8", ".png": "image/png", ".mp4": "video/mp4", ".json": "application/json", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  let file = null;
  if (url === "/" || url === "/compositor.html") file = path.join(promo, "compositor.html");
  else if (url === "/InterVariable.woff2") file = path.join(root, "extension", "fonts", "InterVariable.woff2");
  else if (url.startsWith("/footage/") || url.startsWith("/assets/")) file = path.join(promo, url.slice(1));
  if (file === null || !file.startsWith(promo) && !file.endsWith(".woff2") || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const body = fs.readFileSync(file);
  const range = req.headers.range;
  if (range && file.endsWith(".mp4")) {
    const [a, b] = range.replace("bytes=", "").split("-");
    const start = Number(a), end = b ? Number(b) : body.length - 1;
    res.writeHead(206, { "Content-Type": "video/mp4", "Content-Range": `bytes ${start}-${end}/${body.length}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
    res.end(body.subarray(start, end + 1));
    return;
  }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream", "Accept-Ranges": "bytes" });
  res.end(body);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://localhost:${server.address().port}`;

const [w, h] = plan.size;
const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const frameDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-promo-"));
try {
  await page.goto(`${base}/compositor.html?lang=${lang}${type ? `&type=${type}` : ""}`);
  await page.evaluate(([p, a]) => window.setup(p, a), [plan, available]);
  if (stills) {
    fs.mkdirSync(path.resolve(stills), { recursive: true });
    for (const [name, t] of await page.evaluate(() => window.stillTimes)) {
      await page.evaluate((x) => window.renderAt(x), t);
      await page.screenshot({ path: path.join(path.resolve(stills), `${name}.png`) });
    }
    console.log(`stills → ${path.resolve(stills)} (footage: ${used.join(", ") || "none"})`);
  } else {
    const total = await page.evaluate(() => window.totalDuration);
    // --from / --to (seconds) render just a slice, for quick checks
    const from = Number(arg("from", "0")), to = Math.min(total, Number(arg("to", String(total))));
    const n = Math.round((to - from) * plan.fps);
    for (let i = 0; i < n; i++) {
      await page.evaluate((t) => window.renderAt(t), from + i / plan.fps);
      await page.screenshot({ path: path.join(frameDir, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const args = ["-y", "-loglevel", "error", "-framerate", String(plan.fps), "-i", path.join(frameDir, "f%05d.jpg")];
    if (audio) args.push("-ss", String(from), "-i", path.resolve(audio), "-shortest", "-c:a", "aac", "-b:a", "192k");
    args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "slow", "-movflags", "+faststart", out);
    execFileSync("ffmpeg", args);
    console.log(`${n} frames → ${out} (${Math.round(fs.statSync(out).size / 1024)} KB; footage: ${used.join(", ") || "none, placeholders"})`);
  }
} finally {
  await browser.close();
  server.close();
  fs.rmSync(frameDir, { recursive: true, force: true });
}
