// Records the README demo: the built extension on demo/stage.html, replaying a real recorded model reply
// (demo/recorded-reply.json) from a local fake endpoint. Frames come from the Chrome screencast (which
// delivers CSS-pixel frames, so the WebP is scaled up from the stage size); ffmpeg turns them into an animated WebP (no GIF banding on the gradient background).
// Needs `npm run build:ext` and ffmpeg on PATH.
//
// Stage and pacing follow Beauty4AI/动效/dinggao-规范.md (one object, whitespace, aura, holds > moves).
//
//   node scripts/record-demo.mjs [--lang zh|en] [--bg coral|white|night] [--out docs/img/demo.<lang>.webp] [--keyframes <dir>]
//   promo clip: --size 1600x900 --scale 1.6 --format mp4 --bg night --out promo/assets/demo.zh.mp4
//
// --keyframes writes six PNG key frames into <dir> instead of the animation (check before rendering).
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
const bg = arg("bg", "coral");
const still = arg("keyframes", null);
if (still) fs.mkdirSync(path.resolve(still), { recursive: true });
const out = path.resolve(arg("out", path.join(root, "docs", "img", `demo.${lang}.webp`)));
const recorded = JSON.parse(
  fs.readFileSync(path.join(root, "demo", lang === "en" ? "recorded-reply.en.json" : "recorded-reply.json"), "utf8"),
);
const answersFile = path.join(root, "demo", `recorded-answers.${lang}.json`);
const outcome = fs.existsSync(answersFile) ? JSON.parse(fs.readFileSync(answersFile, "utf8")) : null;
const stageHtml = fs.readFileSync(path.join(root, "demo", "stage.html"), "utf8");
const iconSvg = fs.readFileSync(path.join(root, "extension", "icons", "icon.svg"), "utf8");

const server = http.createServer((req, res) => {
  if (req.method === "POST") {
    req.resume();
    req.on("end", () =>
      setTimeout(() => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions: recorded.questions }) } }] }));
      }, 1600 * SLOW),
    );
    return;
  }
  if (req.url === "/InterVariable.woff2") {
    res.writeHead(200, { "Content-Type": "font/woff2" });
    res.end(fs.readFileSync(path.join(root, "extension", "fonts", "InterVariable.woff2")));
    return;
  }
  if (req.url === "/icon.svg") {
    res.writeHead(200, { "Content-Type": "image/svg+xml" });
    res.end(iconSvg);
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(stageHtml);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://localhost:${server.address().port}`;

const extDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-ext-"));
fs.cpSync(path.join(root, "extension", "dist"), extDir, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://localhost/*"];
fs.writeFileSync(path.join(extDir, "manifest.json"), JSON.stringify(manifest));

// --size 1600x900 records a 16:9 stage (for the promo film); --format mp4 writes H.264 (native size, keyframe every 12) at --fps (default 24)
const [sw0, sh0] = arg("size", "1120x1240").split("x").map(Number);
const size = { width: sw0, height: sh0 };
const format = arg("format", "webp");
const scale = Number(arg("scale", "2"));
const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-profile-")), {
  channel: "chromium",
  headless: true,
  viewport: size,
  deviceScaleFactor: scale,
  colorScheme: bg === "night" ? "dark" : "light",
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});
// Slow-motion capture: page animations run at 1/SLOW speed (CDP Animation.setPlaybackRate) and every script
// pause is stretched by SLOW, so the screencast catches ~SLOW× more frames per real second; the encoder then
// divides each frame's duration by SLOW. Result: a smooth 50 fps animation at normal speed.
const SLOW = still ? 1 : 8;
const pause = (ms) => new Promise((r) => setTimeout(r, ms * SLOW));
const frameDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-frames-"));
const frames = [];
// step markers for the promo film: wall-clock time (same clock as the screencast timestamps) and, when given,
// the element's box in stage pixels; written next to the mp4 as <out>.json with times in playback seconds
const marks = [];
let capturing = false, captureLoop = null; // mp4 screenshot loop (outside try so finally can stop it)

try {
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  await sw.evaluate(
    (b) => chrome.storage.local.set({ "sya.settings": { baseUrl: b, apiKey: "demo", model: "replay", maxCards: 3, mode: "ask", mock: false } }),
    `${base}/v1`,
  );
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(`${base}/?bg=${bg}&lang=${lang}`);
  await page.evaluate(() => document.fonts.ready);

  let cdp = null;
  if (!still && format === "mp4") {
    // the screencast only delivers 1x frames, so the promo clip is grabbed with full-resolution screenshots in a
    // loop instead (at 1/SLOW speed a 2560x1440 grab every ~75 ms real is ~10 ms of playback, plenty for 24 fps)
    cdp = await context.newCDPSession(page);
    await cdp.send("Animation.enable");
    await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW });
    capturing = true;
    captureLoop = (async () => {
      while (capturing) {
        const t = Date.now() / 1000;
        // Playwright's screenshot renders at the device scale factor (raw CDP captures come back at 1x)
        const shotData = await page.screenshot({ type: "jpeg", quality: 92, caret: "initial" }).catch(() => null);
        if (!shotData) continue;
        const file = path.join(frameDir, `f${String(frames.length).padStart(5, "0")}.jpg`);
        fs.writeFileSync(file, shotData);
        frames.push({ file, t });
      }
    })();
  } else if (!still) {
    cdp = await context.newCDPSession(page);
    cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
      const file = path.join(frameDir, `f${String(frames.length).padStart(5, "0")}.jpg`);
      fs.writeFileSync(file, Buffer.from(data, "base64"));
      frames.push({ file, t: metadata.timestamp });
      await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await cdp.send("Animation.enable");
    await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
  }

  // the pointer rests on the send button between loops (start and end of the animation)
  const sendBox = await page.locator("#send").boundingBox();
  const sendAt = [sendBox.x + sendBox.width / 2, sendBox.y + sendBox.height / 2];
  await page.evaluate(([x, y]) => {
    document.getElementById("pointer").style.transform = `translate(${x - 6}px, ${y - 4}px)`;
  }, sendAt);

  // pointer helpers: a drawn cursor glides to each target, then a real (trusted) click lands there
  // The pointer travels like a hand: a gently curved path (quadratic Bezier, bend 10% of the distance,
  // always to the same side), minimum-jerk timing (smootherstep, as in the dinggao spec) with a 3% settle
  // overshoot, and a duration that grows with distance (380-820 ms). Driven by Web Animations, so the
  // slow-motion capture slows it too.
  let at = [sendAt[0] - 6, sendAt[1] - 4];
  const glide = async (x, y) => {
    const [x0, y0] = at;
    const [x1, y1] = [x - 6, y - 4]; // the tip of the arrow sits at (6, 4) in its 26 px box
    const dx = x1 - x0, dy = y1 - y0, dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const duration = Math.round(Math.min(820, 380 + dist * 0.45));
    const bend = 0.1 * dist;
    const cx = (x0 + x1) / 2 - (dy / dist) * bend, cy = (y0 + y1) / 2 + (dx / dist) * bend;
    const steps = 48;
    const frames = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s5 = t * t * t * (t * (t * 6 - 15) + 10);
      const u = s5 + Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 2) * 0.03 * (1 - t);
      const px = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * x1;
      const py = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * y1;
      frames.push({ transform: `translate(${px.toFixed(2)}px, ${py.toFixed(2)}px)` });
    }
    await page.evaluate(([kf, d]) => {
      // keep pointer, ripple and keycaps above the panel host, which is appended to <html> later
      document.documentElement.append(document.getElementById("keys"), document.getElementById("ripple"), document.getElementById("pointer"));
      const el = document.getElementById("pointer");
      el.animate(kf, { duration: d, easing: "linear", fill: "forwards" });
    }, [frames, duration]);
    at = [x1, y1];
    await pause(duration + 60);
  };
  const clickAt = async (x, y) => {
    await glide(x, y);
    await page.evaluate(([px, py]) => {
      document.getElementById("pointer").classList.add("press");
      const r = document.getElementById("ripple");
      r.style.left = `${px}px`;
      r.style.top = `${py}px`;
      r.animate(
        [{ transform: "scale(0.35)", opacity: 0.9 }, { transform: "scale(1.25)", opacity: 0 }],
        { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }, [x, y]);
    await page.mouse.click(x, y);
    await pause(140);
    await page.evaluate(() => document.getElementById("pointer").classList.remove("press"));
  };
  const centre = async (locator) => {
    const box = await locator.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const showKeys = async (keys, holdMs) => {
    await page.evaluate((k) => {
      const el = document.getElementById("keys");
      document.documentElement.append(el);
      el.innerHTML = k.map((x) => `<kbd>${x}</kbd>`).join("");
      el.classList.add("on");
    }, keys);
    await pause(holdMs);
    await page.evaluate(() => document.getElementById("keys").classList.remove("on"));
  };

  const shot = async (name) => {
    if (still) await page.screenshot({ path: path.join(path.resolve(still), `${name}.png`) });
  };
  const mark = async (name, selector) => {
    const box = selector ? await page.locator(selector).first().boundingBox() : null;
    marks.push({ name, wall: Date.now() / 1000, box });
  };
  const aura = (hot) => page.evaluate((h) => document.getElementById("aura").classList.toggle("hot", h), hot);
  const home = [size.width / 2 + 300, size.height - 60];

  // 1. type the rough prompt
  await pause(700);
  await clickAt(...(await centre(page.locator("#prompt"))));
  await mark("type", "#dock");
  await page.keyboard.type(recorded.prompt, { delay: 60 * SLOW });
  await pause(500);
  await mark("typed", "#dock");
  await shot("1-typed");
  // 2. the capsule glides down to make room, then the hotkey
  await page.evaluate(() => document.getElementById("dock").classList.add("low"));
  await pause(650);
  await glide(...home);
  const keysDone = showKeys(["Alt", "Shift", "S"], 1300);
  await pause(250);
  // __syaRunRewrite resolves only when the model's reply is in, so don't await it here: the panel opens now
  const run = sw.evaluate(() => globalThis.__syaRunRewrite());
  run.catch(() => {});
  await mark("hotkey", "#dock");
  if (SLOW > 1) {
    // the "waited N s" hint runs on real timers, so in slow motion it would show SLOW times the real wait: hide it
    await page.waitForFunction(() => document.querySelector("#seize-your-attention-root")?.shadowRoot, null, { timeout: 5000 * SLOW });
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = ".sya-wait-hint { display: none !important; }";
      document.querySelector("#seize-your-attention-root").shadowRoot.append(style);
    });
  }
  await aura(true);
  await pause(300);
  await shot("2-asking");
  await keysDone;
  await run;
  await page.locator(".sya-question").first().waitFor({ timeout: 40000 });
  await mark("questions", ".sya-panel");
  await pause(1500);
  await shot("3-questions");
  if (still) {
    // report which real fonts render the panel (key-frame mode only)
    const probe = await context.newCDPSession(page);
    await probe.send("DOM.enable");
    await probe.send("CSS.enable");
    const { root } = await probe.send("DOM.getDocument", { depth: -1, pierce: true });
    for (const sel of [".sya-question-text", ".sya-chip", ".sya-why"]) {
      const { nodeId } = await probe.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#seize-your-attention-root" });
      const host = (await probe.send("DOM.describeNode", { nodeId, depth: 1, pierce: true })).node;
      const shadowId = host.shadowRoots?.[0]?.backendNodeId;
      const { nodeIds } = await probe.send("DOM.pushNodesByBackendIdsToFrontend", { backendNodeIds: [shadowId] });
      const found = await probe.send("DOM.querySelector", { nodeId: nodeIds[0], selector: sel });
      const fonts = await probe.send("CSS.getPlatformFontsForNode", { nodeId: found.nodeId });
      console.log(`fonts ${sel}: ${fonts.fonts.map((f) => `${f.familyName}×${f.glyphCount}`).join(", ")}`);
    }
  }
  // 3. answer, one chip at a time; the hold after each is longer than the move
  const chip = (q, label) => page.locator(".sya-question").nth(q).locator(".sya-chip", { hasText: label }).first();
  for (const [q, label] of recorded.picks.map((label, i) => [i, label])) {
    await mark(`pick${q + 1}`, ".sya-panel");
    await clickAt(...(await centre(chip(q, label))));
    await pause(900);
  }
  await shot("4-answered");
  if (still) {
    // a panel-only shot for the README (pointer hidden, 28 px of stage around the panel)
    await page.evaluate(() => { for (const id of ["pointer", "dock"]) document.getElementById(id).style.visibility = "hidden"; });
    const box = await page.locator(".sya-panel").boundingBox();
    const pad = 28;
    await page.screenshot({
      path: path.join(path.resolve(still), "panel.png"),
      clip: { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 },
    });
    await page.evaluate(() => { for (const id of ["pointer", "dock"]) document.getElementById(id).style.visibility = ""; });
  }
  // 4. insert
  await glide(...home);
  const ctrlEnter = showKeys(["Ctrl", "Enter"], 1200);
  await pause(300);
  await page.keyboard.press("Control+Enter");
  await mark("insert");
  await aura(false);
  await pause(700);
  await mark("inserted", "#dock");
  await shot("5-inserted");
  await ctrlEnter;
  await pause(1100);
  // 5. send: the pointer clicks the send button, the capsule leaves
  const sendNow = await centre(page.locator("#send"));
  await glide(...sendNow);
  await mark("send", "#dock");
  await page.evaluate(([px, py]) => {
    document.getElementById("pointer").classList.add("press");
    document.getElementById("send").classList.add("down");
    const r = document.getElementById("ripple");
    r.style.left = `${px}px`;
    r.style.top = `${py}px`;
    r.animate(
      [{ transform: "scale(0.35)", opacity: 0.9 }, { transform: "scale(1.25)", opacity: 0 }],
      { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, sendNow);
  await pause(160);
  await page.evaluate(() => {
    document.getElementById("pointer").classList.remove("press");
    document.getElementById("send").classList.remove("down");
    document.querySelector("#seize-your-attention-root")?.shadowRoot?.querySelector(".sya-toast")?.remove();
  });
  await pause(200);
  if (outcome) {
    // 6. the outcome: the same model's real answers to the prompt as typed and after asking
    await page.evaluate(() => document.getElementById("dock").classList.add("sent"));
    await page.evaluate((o) => {
      const sql = (text) => (text.match(/```sql\n([\s\S]*?)```/) ?? [null, text])[1].replace(/\n$/, "");
      const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      for (const side of ["before", "after"]) {
        const data = o[side];
        const marks = side === "before" ? data.miss ?? [] : data.hit ?? [];
        const cls = side === "before" ? "miss" : "hit";
        document.querySelector(`[data-t="${side}"]`).textContent = o.labels[side];
        document.querySelector(`[data-code="${side}"]`).innerHTML = sql(data.answer)
          .split("\n")
          .map((line) => `<span class="${marks.some((m) => line.includes(m)) ? cls : ""}">${esc(line) || " "}</span>`)
          .join("");
        const more = document.querySelector(`[data-more="${side}"]`);
        more.textContent = data.more ?? "";
        more.hidden = !data.more;
        document.querySelector(`[data-notes="${side}"]`).innerHTML = data.notes
          .map((n) => `<li><b>${side === "before" ? "✗" : "✓"}</b><span>${esc(n)}</span></li>`)
          .join("");
      }
      document.querySelector("[data-stat]").innerHTML = o.labels.stat;
      document.getElementById("result").hidden = false;
    }, outcome);
    const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
    await page.evaluate((e) => {
      document.querySelectorAll(".card").forEach((card, i) =>
        card.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }],
          { duration: 620, delay: i * 140, easing: e, fill: "forwards" }));
    }, ease);
    await pause(1300);
    await page.evaluate(() => document.querySelectorAll(".card pre span.hit, .card pre span.miss").forEach((l) => l.classList.add("on")));
    await pause(500);
    await page.evaluate((e) => {
      document.querySelectorAll(".card li").forEach((li, i) =>
        li.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
          { duration: 420, delay: (i % 3) * 160 + (li.closest(".after") ? 220 : 0), easing: e, fill: "forwards" }));
    }, ease);
    await pause(1300);
    await page.evaluate((e) => {
      document.querySelector("[data-stat]").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: e, fill: "forwards" });
    }, ease);
    await pause(700);
    await mark("outcome", "#result");
    await shot("6-outcome");
    await pause(4200);
    await mark("outcomeEnd", "#result");
    // fade the outcome away
    await page.evaluate(() => {
      document.getElementById("result").animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" });
    });
    await pause(560);
  } else {
    await pause(1600);
  }
  // 7. back to the opening frame: empty capsule in the middle, pointer resting on its send button
  await page.evaluate(() => {
    const t = document.getElementById("prompt");
    t.value = "";
    t.style.opacity = "1";
    const dock = document.getElementById("dock");
    dock.classList.remove("low", "sent");
  });
  await pause(80);
  await glide(...sendAt);
  await page.evaluate(() => {
    const r = document.getElementById("result");
    r.hidden = true;
    r.getAnimations().forEach((a) => a.cancel());
    document.querySelectorAll(".card, .card li, [data-stat]").forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
  });
  await pause(900);
  await shot("6-loop");
  if (captureLoop) {
    capturing = false;
    await captureLoop;
  } else if (cdp) await cdp.send("Page.stopScreencast");
} finally {
  // stop the screenshot loop even if the run failed, before the browser goes away
  capturing = false;
  if (captureLoop) await captureLoop;
  await context.close();
  server.close();
}

if (!still) {
  const gaps = frames.slice(1).map((f, i) => (f.t - frames[i].t) * 1000).sort((a, b) => a - b);
  const q = (x) => Math.round(gaps[Math.floor(gaps.length * x)]);
  console.log(`capture: ${frames.length} frames over ${((frames.at(-1).t - frames[0].t) / SLOW).toFixed(1)} s of playback; gap ms (playback) median ${Math.round(q(0.5) / SLOW)}, p90 ${Math.round(q(0.9) / SLOW)}`);
  // Resample to a fixed 50 fps ourselves (ffmpeg's concat of images snaps timestamps to 25 fps): for each
  // output tick take the newest captured frame, then encode the numbered sequence.
  const FPS = format === "mp4" ? Number(arg("fps", "24")) : 50;
  const seqDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-seq-"));
  const t0 = frames[0].t;
  const total = (frames.at(-1).t - t0) / SLOW + 0.8;
  let k = 0;
  for (let n = 0; n < Math.ceil(total * FPS); n++) {
    const at = t0 + (n / FPS) * SLOW;
    while (k + 1 < frames.length && frames[k + 1].t <= at) k++;
    fs.copyFileSync(frames[k].file, path.join(seqDir, `s${String(n).padStart(5, "0")}.jpg`));
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const input = ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(seqDir, "s%05d.jpg")];
  execFileSync("ffmpeg", format === "mp4"
    ? [...input, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "14", "-preset", "medium", "-g", "12", out]
    : [...input, "-vf", "scale=1600:-1:flags=lanczos", "-c:v", "libwebp_anim", "-lossless", "0", "-quality", "90", "-compression_level", "6", "-loop", "0", out]);
  if (format === "mp4") {
    const t0w = frames[0].t;
    const steps = marks.map((m) => ({ name: m.name, t: Number(((m.wall - t0w) / SLOW).toFixed(3)), box: m.box }));
    fs.writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({ stage: size, fps: FPS, steps }, null, 2));
  }
  console.log(`${frames.length} frames → ${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
} else {
  console.log(`key frames → ${path.resolve(still)}`);
}
