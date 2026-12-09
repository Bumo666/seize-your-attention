// Records the README demo GIF: the extension on the demo page, replaying a real recorded model reply
// (demo/recorded-reply.json) from a local fake endpoint. Needs a built extension (npm run build:ext) and ffmpeg.
// Usage: node scripts/record-demo.mjs [out.gif]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outGif = path.resolve(process.argv[2] ?? path.join(root, "docs", "img", "demo.gif"));
const recorded = JSON.parse(fs.readFileSync(path.join(root, "demo", "recorded-reply.json"), "utf8"));
const demoHtml = fs.readFileSync(path.join(root, "demo", "index.html"), "utf8");

const server = http.createServer((req, res) => {
  if (req.method === "POST") {
    req.resume();
    req.on("end", () =>
      setTimeout(() => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions: recorded.questions }) } }] }));
      }, 1400),
    );
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(demoHtml);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://localhost:${server.address().port}`;

const extDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-ext-"));
fs.cpSync(path.join(root, "extension", "dist"), extDir, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://localhost/*"];
fs.writeFileSync(path.join(extDir, "manifest.json"), JSON.stringify(manifest));
const videoDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-video-"));
const size = { width: 960, height: 1000 };
const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "sya-rec-profile-")), {
  channel: "chromium",
  headless: true,
  viewport: size,
  recordVideo: { dir: videoDir, size },
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  await sw.evaluate((b) => chrome.storage.local.set({ "sya.settings": { baseUrl: b, apiKey: "demo", model: "replay", maxCards: 3, mode: "ask", mock: false } }), `${base}/v1`);
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(base);
  await pause(700);
  await page.click("#prompt");
  await page.keyboard.type(recorded.prompt, { delay: 55 });
  await pause(600);
  await sw.evaluate(() => globalThis.__syaRunRewrite());
  await page.locator(".sya-question").first().waitFor({ timeout: 10000 });
  await pause(1500);
  const choose = async (qIndex, label) => {
    await page.locator(".sya-question").nth(qIndex).locator(".sya-chip", { hasText: label }).first().click();
    await pause(900);
  };
  await choose(0, "MySQL");
  await choose(1, "排除取消订单");
  await choose(2, "按下单月份，汇总实付金额");
  await pause(1300);
  await page.keyboard.press("Control+Enter");
  await pause(2600);
} finally {
  await context.close();
  server.close();
}
const webm = fs.readdirSync(videoDir).map((f) => path.join(videoDir, f)).find((f) => f.endsWith(".webm"));
fs.mkdirSync(path.dirname(outGif), { recursive: true });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-vf",
  "fps=12,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
  outGif]);
console.log(`GIF written to ${outGif} (${Math.round(fs.statSync(outGif).size / 1024)} KB)`);
