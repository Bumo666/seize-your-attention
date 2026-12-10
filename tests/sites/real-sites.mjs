// Opt-in check on real chat sites that work without signing in: does "insert" land in their editor
// in a way the site itself accepts? Mock mode only (no AI call), and nothing is ever sent: the script
// never presses the site's send button. Needs network. Usage:
//   npm run build:ext && node tests/sites/real-sites.mjs [--headed] [--only chatgpt,copilot]
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const argv = process.argv.slice(2);
const headed = argv.includes("--headed");
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1].split(",") : null;

// Sites that open a chat box without signing in (checked 2026-12-10). ChatGPT, Copilot and
// Perplexity answer an automated browser with a "verify you are human" page, which this script does
// not try to get past; HuggingChat, LMArena and Le Chat did not show a usable box signed out.
// Those are covered by the manual checklist (docs/manual-test.zh-CN.md).
const SITES = [
  { id: "duckai", url: "https://duck.ai/", editor: "textarea" }, // plain textarea
  { id: "gemini", url: "https://gemini.google.com/app", editor: ".ql-editor, rich-textarea [contenteditable]" }, // Quill
  { id: "kimi", url: "https://www.kimi.com/", editor: ".chat-input-editor, [contenteditable='true']" }, // rich editor
  { id: "qwen", url: "https://chat.qwen.ai/", editor: "textarea, [contenteditable='true']" },
].filter((s) => !only || only.includes(s.id));

const ROUGH = "write sql for monthly sales by region, the orders table is here";

const extDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-sites-ext-"));
fs.cpSync(path.join(root, "extension/dist"), extDir, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
manifest.host_permissions = ["<all_urls>"]; // the test hook has no hotkey gesture, so activeTab never fires
fs.writeFileSync(path.join(extDir, "manifest.json"), JSON.stringify(manifest, null, 2));
const shots = fs.mkdtempSync(path.join(os.tmpdir(), "sya-sites-shots-"));

const context = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "sya-sites-profile-")), {
  channel: "chromium",
  headless: !headed,
  locale: "en-US",
  viewport: { width: 1280, height: 860 },
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});
const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
await sw.evaluate(() =>
  chrome.storage.local.set({
    "sya.settings": { baseUrl: "http://localhost:9/v1", apiKey: "", model: "mock", maxCards: 3, mode: "ask", mock: true },
  }),
);

const shadow = (page, fn, arg) =>
  page.evaluate(
    ([src, a]) => new Function("root", "a", src)(document.getElementById("seize-your-attention-root")?.shadowRoot, a),
    [fn, arg],
  );
const editorText = (loc) => loc.evaluate((el) => ("value" in el && typeof el.value === "string" ? el.value : el.innerText));

const rows = [];
for (const site of SITES) {
  const row = { site: site.id, editor: "-", panel: "-", clear: "-", inserted: "-", undo: "-", accepted: "-", note: "" };
  rows.push(row);
  const page = await context.newPage();
  try {
    await page.goto(site.url, { waitUntil: "domcontentloaded", timeout: 30000 });
    const editor = page.locator(site.editor).filter({ visible: true }).first();
    await editor.waitFor({ state: "visible", timeout: 20000 });
    row.editor = "ok";
    await editor.click();
    await page.keyboard.type(ROUGH, { delay: 5 });
    await page.bringToFront();
    const askAndInsert = async (first) => {
      await sw.evaluate(() => globalThis.__syaRunRewrite());
      await page.waitForFunction(
        () => (document.getElementById("seize-your-attention-root")?.shadowRoot?.querySelectorAll(".sya-question").length ?? 0) > 0,
        null,
        { timeout: 10000 },
      );
      if (first) row.panel = "ok";
      await page.waitForTimeout(400);
      // the panel must not sit on top of the box being typed in
      const panelBox = await shadow(page, "const r = root.querySelector('.sya-panel').getBoundingClientRect(); return [r.top, r.bottom];");
      const editorBox = await editor.evaluate((el) => { const r = el.getBoundingClientRect(); return [r.top, r.bottom]; });
      if (first) row.clear = panelBox[1] <= editorBox[0] || panelBox[0] >= editorBox[1] ? "ok" : "COVERS";
      if (first && row.clear !== "ok") row.note += ` panel=${panelBox.map(Math.round)} editor=${editorBox.map(Math.round)}`;
      // answer every question with real clicks and typing (the panel ignores synthetic events):
      // the first option when there is one, otherwise type into its box
      const questions = page.locator(".sya-question");
      for (let i = 0; i < (await questions.count()); i += 1) {
        const q = questions.nth(i);
        if ((await q.locator(".sya-chip").count()) > 0) await q.locator(".sya-chip").first().click();
        else await q.locator(".sya-input").fill(`answer ${i + 1}`);
      }
      await page.waitForTimeout(200);
      const preview = (await shadow(page, "return root.querySelector('.sya-preview')?.textContent ?? '';")).trim();
      await page.keyboard.press("Control+Enter");
      await page.waitForTimeout(800);
      const after = (await editorText(editor)).trim();
      const once = after.split(ROUGH).length - 1 === 1;
      if (first) row.inserted = after.replace(/\s+/g, " ") === preview.replace(/\s+/g, " ") && once ? "ok" : "MISMATCH";
      if (first && row.inserted !== "ok") row.note += `editor="${JSON.stringify(after).slice(0, 140)}" preview="…${preview.slice(-60)}"`;
      return preview;
    };
    await askAndInsert(true);
    // the toast's Undo puts the original back
    await page.waitForFunction(
      () => document.getElementById("seize-your-attention-root")?.shadowRoot?.querySelector(".sya-toast-undo") != null,
      null,
      { timeout: 4000 },
    );
    await page.locator(".sya-toast-undo").click();
    await page.waitForTimeout(600);
    const undone = (await editorText(editor)).trim();
    row.undo = undone === ROUGH ? "ok" : "FAILED";
    if (row.undo !== "ok") row.note += ` after-undo=${JSON.stringify(undone).slice(0, 120)}`;
    await editor.click();
    const preview = await askAndInsert(false);
    // does the site's own state hold the inserted text? Type one more character at the end: a
    // framework that missed the insert re-renders from stale state and the added sentences vanish.
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("!");
    await page.waitForTimeout(500);
    const typed = (await editorText(editor)).trim();
    row.accepted = typed.replace(/\s+/g, " ").startsWith(preview.replace(/\s+/g, " ")) && typed.endsWith("!") ? "ok" : "LOST";
    if (row.accepted !== "ok") row.note += ` after-typing="…${typed.slice(-90)}"`;
  } catch (error) {
    row.note = String(error.message ?? error).split("\n")[0].slice(0, 120);
  }
  await page.screenshot({ path: path.join(shots, `${site.id}.png`) }).catch(() => undefined);
  await page.close();
}
await context.close();

console.table(rows);
console.log(`screenshots: ${shots}`);
