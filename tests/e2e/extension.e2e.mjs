// End-to-end test: loads the built extension into Playwright's Chromium, points it at a fake
// OpenAI-compatible server on localhost, and checks rewrite → accept → undo on a <textarea> and a
// contenteditable box. No real model, no API key.
// Run: npm run build:ext && node tests/e2e/extension.e2e.mjs [screenshot dir]
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const shotDir = process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "sya-e2e-shots-"));
fs.mkdirSync(shotDir, { recursive: true });
const DEMO_HTML = fs.readFileSync(path.join(root, "demo", "index.html"), "utf8");

// ---- fake model server + test page ----
let modelCalls = 0;
// null = the default two questions; [] = "already clear"; set per test.
let elicitQuestions = null;
const PAGE = `<!doctype html><meta charset="utf-8"><title>SYA test</title>
<body style="font-family:sans-serif;padding:40px;max-width:720px">
<p>textarea</p><textarea id="ta" rows="4" style="width:100%"></textarea>
<p style="margin-top:200px">contenteditable</p>
<div id="ce" contenteditable="true" style="border:1px solid #999;min-height:60px;padding:8px"></div>
<p style="margin-top:24px">guarded</p><textarea id="guarded" rows="2" style="width:100%"></textarea>
<textarea id="bottom" style="position:fixed;left:20px;bottom:20px;width:420px;height:56px"></textarea>
</body>`;
const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url?.endsWith("/chat/completions")) {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      modelCalls++;
      const { messages } = JSON.parse(body);
      const system = messages[0].content;
      const user = messages[1].content;
      const original = user.split("<<<\n")[1].split("\n>>>")[0];
      const cardId = /- id: (\S+)/.exec(user)?.[1] ?? null;

      // Ask mode: the elicit prompt. Everything else is the classic rewrite prompt.
      const reply = system.includes("You help a person finish a request")
        ? {
            questions: elicitQuestions ?? [
              {
                card_id: cardId,
                question: "用什么数据库？",
                options: ["MySQL", "PostgreSQL"],
                sentence: "数据库是 {answer}。",
              },
              {
                card_id: null,
                question: "数据量多大？",
                options: ["几万行", "几百万行"],
                sentence: "数据量是 {answer}。",
              },
            ],
          }
        : {
            unchanged: false,
            rewritten: `${original}。完成前给出可复现的验证步骤。`,
            additions: [{ card_id: cardId, text: "完成前给出可复现的验证步骤。" }],
          };
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }));
    });
    return;
  }
  if (req.method === "GET" && (req.url === "/demo" || req.url === "/demo/")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(DEMO_HTML);
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(PAGE);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://localhost:${port}`;

// ---- test copy of the extension with localhost host permission pre-granted ----
const extDir = fs.mkdtempSync(path.join(os.tmpdir(), "sya-ext-"));
fs.cpSync(path.join(root, "extension/dist"), extDir, { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
manifest.host_permissions = ["http://localhost/*"];
fs.writeFileSync(path.join(extDir, "manifest.json"), JSON.stringify(manifest, null, 2));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sya-profile-"));
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: true,
  viewport: { width: 900, height: 700 },
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

try {
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const setSettings = (apiKey, mode = "rewrite", mock = false) =>
    sw.evaluate(
      ([b, k, m, demo]) =>
        chrome.storage.local.set({
          "sya.settings": { baseUrl: b, apiKey: k, model: "fake", maxCards: 3, mode: m, mock: demo },
        }),
      [`${base}/v1`, apiKey, mode, mock],
    );
  await setSettings("test-key");

  const page = await context.newPage();
  await page.goto(base);
  await page.bringToFront();
  const panelText = () =>
    page.evaluate(() => document.getElementById("seize-your-attention-root")?.shadowRoot?.textContent ?? "");
  const trigger = () => sw.evaluate(() => globalThis.__syaRunRewrite());
  const waitPanel = (needle) =>
    page.waitForFunction(
      (n) => (document.getElementById("seize-your-attention-root")?.shadowRoot?.textContent ?? "").includes(n),
      needle,
      { timeout: 10000 },
    );

  // 1. textarea: rewrite → Enter accepts → Ctrl+Z restores
  const rough = "帮我重构这个 C++ 项目";
  await page.click("#ta");
  await page.keyboard.insertText(rough);
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.screenshot({ path: path.join(shotDir, "1-panel-textarea.png") });
  check("panel shows rewrite + reason", (await panelText()).includes("可复现"));
  check("textarea untouched before accepting", (await page.inputValue("#ta")) === rough);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const accepted = await page.inputValue("#ta");
  check("Enter replaces textarea text", accepted.startsWith(rough + "。完成前"), JSON.stringify(accepted));
  await page.screenshot({ path: path.join(shotDir, "2-accepted-textarea.png") });
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("Ctrl+Z restores original", (await page.inputValue("#ta")) === rough, await page.inputValue("#ta"));

  // 2. Esc leaves text alone
  await page.click("#ta");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("Esc keeps original", (await page.inputValue("#ta")) === rough);

  // 3. contenteditable
  await page.click("#ce");
  await page.keyboard.insertText("帮我写个python脚本 把文件夹里的图片都压缩一下");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const ce = await page.textContent("#ce");
  check("Enter replaces contenteditable text", ce.includes("完成前给出可复现"), JSON.stringify(ce));
  await page.screenshot({ path: path.join(shotDir, "3-accepted-contenteditable.png") });

  // 4. trivial input: no model call
  const before = modelCalls;
  await page.fill("#ta", "你好呀在吗");
  await page.click("#ta");
  await trigger();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shotDir, "4-trivial.png") });
  check("trivial input makes no model call", modelCalls === before, `calls ${modelCalls - before}`);
  check("trivial input text unchanged", (await page.inputValue("#ta")) === "你好呀在吗");
  await page.keyboard.press("Escape");

  // 5. the panel says where the text goes
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("可复现的验证步骤");
  const privacy = await panelText();
  check("panel names the API host", /只发送到 localhost:\d+/.test(privacy), privacy.slice(-120));
  await page.screenshot({ path: path.join(shotDir, "5-privacy-line.png") });

  // 6. typing after the trigger must never be overwritten
  await page.keyboard.insertText(" 再补一句");
  const typed = await page.inputValue("#ta");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  check("typing after the trigger blocks the write-back", (await page.inputValue("#ta")) === typed, await page.inputValue("#ta"));
  const fallback = await panelText();
  check("Enter offers the copy fallback", /草稿已更改，请复制改写结果/.test(fallback), fallback.slice(0, 160));
  await page.screenshot({ path: path.join(shotDir, "6-draft-changed.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 7. input method composing: Enter belongs to the IME
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.evaluate(() =>
    document.getElementById("ta").dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "ni" })),
  );
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  check("Enter during a composition does not accept", (await page.inputValue("#ta")) === rough, JSON.stringify(await page.inputValue("#ta")));
  await page.screenshot({ path: path.join(shotDir, "7-composing.png") });
  await page.evaluate(() =>
    document.getElementById("ta").dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "你" })),
  );
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  check("Enter accepts once the composition ended", (await page.inputValue("#ta")).startsWith(rough + "。完成前"), await page.inputValue("#ta"));
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);

  // 8. placement: a chat box at the bottom of the screen gets the panel above it
  await page.click("#bottom");
  await page.keyboard.insertText(rough);
  await trigger();
  await waitPanel("可复现的验证步骤");
  const geometry = await page.evaluate(() => {
    const panel = document
      .getElementById("seize-your-attention-root")
      .shadowRoot.querySelector(".sya-panel");
    const box = document.getElementById("bottom").getBoundingClientRect();
    const rect = panel.getBoundingClientRect();
    return {
      panelTop: Math.round(rect.top),
      panelBottom: Math.round(rect.bottom),
      panelWidth: Math.round(rect.width),
      boxTop: Math.round(box.top),
      placement: panel.dataset.placement,
    };
  });
  check("panel sits above a box at the bottom of the screen", geometry.panelBottom <= geometry.boxTop, JSON.stringify(geometry));
  check("panel stays within 520px", geometry.panelWidth <= 520, String(geometry.panelWidth));
  await page.screenshot({ path: path.join(shotDir, "8-panel-above-bottom-box.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 9. dark theme
  await page.emulateMedia({ colorScheme: "dark" });
  await page.click("#bottom");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.screenshot({ path: path.join(shotDir, "9-panel-dark.png") });
  await page.emulateMedia({ colorScheme: "light" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 10. an English prompt gets English wording
  await page.fill("#ta", "please refactor this C++ project and keep the tests green");
  await page.click("#ta");
  await trigger();
  await waitPanel("可复现的验证步骤");
  const english = await panelText();
  check("English prompt gets English hints", /Enter \/ Tab to accept/.test(english), english.slice(0, 200));
  await page.screenshot({ path: path.join(shotDir, "10-english-prompt.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 11. a site that refuses the edit is reported, not papered over
  await page.fill("#guarded", rough);
  await page.evaluate((text) => {
    // Stands in for a controlled editor that throws our write away.
    document.getElementById("guarded").addEventListener("input", (event) => {
      event.target.value = text;
    });
  }, rough);
  await page.click("#guarded");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const blocked = await panelText();
  check("a blocked edit falls back to copying", /这个网站挡住了写入/.test(blocked), blocked.slice(0, 160));
  check("the box keeps the person's text", (await page.inputValue("#guarded")) === rough, await page.inputValue("#guarded"));
  await page.screenshot({ path: path.join(shotDir, "11-blocked-edit.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 12. undo stands down once the person has typed again
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  await page.keyboard.insertText(" 再改一句");
  const edited = await page.inputValue("#ta");
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("Ctrl+Z does not restore the original after the person typed", (await page.inputValue("#ta")) !== rough, await page.inputValue("#ta"));
  check("Ctrl+Z says why nothing was restored", /not restored|没有恢复/i.test(await panelText()), (await panelText()).slice(-120));
  await page.screenshot({ path: path.join(shotDir, "12-undo-stood-down.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // ---- ask (elicit) mode ----
  await setSettings("test-key", "ask");

  // A. two questions with chips, the original text and the reason each was asked
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("用什么数据库？");
  const askPanel = await panelText();
  check("question panel shows both questions", /用什么数据库？/.test(askPanel) && /数据量多大？/.test(askPanel), askPanel.slice(0, 200));
  check("question panel shows the chips", (await page.locator(".sya-chip").count()) === 4, String(await page.locator(".sya-chip").count()));
  check("question panel shows the original text", askPanel.includes(rough));
  check(
    "question panel says which card asked, and common sense",
    (await page.locator(".sya-why .sya-source").count()) === 1 && /常识/.test(askPanel),
  );
  check("question panel keeps the privacy line", /只发送到 localhost:\d+/.test(askPanel), askPanel.slice(-120));
  check("the box is untouched while answering", (await page.inputValue("#ta")) === rough);
  await page.screenshot({ path: path.join(shotDir, "16-questions-light.png") });

  // keyboard: digits pick and unpick an option of the focused question
  await page.keyboard.press("1");
  let askPreview = await page.locator(".sya-preview").textContent();
  check("pressing 1 picks the first option", askPreview.includes("数据库是 MySQL。"), askPreview);
  await page.keyboard.press("1");
  askPreview = await page.locator(".sya-preview").textContent();
  check("pressing 1 again unselects it", !askPreview.includes("数据库是"), askPreview);

  // Tab stays inside the panel, and a plain Enter in a text field never inserts
  for (let i = 0; i < 8; i += 1) await page.keyboard.press("Tab");
  check(
    "Tab stays inside the panel",
    await page.evaluate(() => document.activeElement?.id === "seize-your-attention-root"),
  );
  await page.locator("input.sya-input").first().click();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  check("a plain Enter in a text field does not insert", (await page.inputValue("#ta")) === rough);

  // B. click a chip + type in the other question → the preview follows
  await page.locator(".sya-chip", { hasText: "MySQL" }).click();
  await page.locator("input.sya-input").nth(1).fill("十万行");
  askPreview = await page.locator(".sya-preview").textContent();
  check(
    "the preview follows the answers",
    askPreview.startsWith(rough) && askPreview.includes("数据库是 MySQL。") && askPreview.includes("数据量是 十万行。"),
    askPreview,
  );
  await page.screenshot({ path: path.join(shotDir, "17-questions-answered.png") });

  // C. Ctrl+Enter inserts the original plus both sentences
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  const inserted = await page.inputValue("#ta");
  check(
    "Ctrl+Enter inserts the original plus both sentences",
    inserted.startsWith(rough) && inserted.includes("数据库是 MySQL。") && inserted.includes("数据量是 十万行。"),
    inserted,
  );
  await page.screenshot({ path: path.join(shotDir, "18-inserted.png") });
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("Ctrl+Z restores the original after an insert", (await page.inputValue("#ta")) === rough, await page.inputValue("#ta"));

  // D. clear = nothing missing → the short note, no change, then it closes itself
  elicitQuestions = [];
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("已经很清楚了，不需要补充");
  check("clear shows the already-clear note", /已经很清楚了，不需要补充/.test(await panelText()));
  check("clear leaves the box untouched", (await page.inputValue("#ta")) === rough);
  await page.screenshot({ path: path.join(shotDir, "19-already-clear.png") });
  await page.waitForTimeout(2600);
  check(
    "the already-clear note closes itself",
    await page.evaluate(
      () => document.getElementById("seize-your-attention-root").shadowRoot.querySelector(".sya-panel").hidden,
    ),
  );
  elicitQuestions = null;

  // F. safety, ask mode: a changed draft, an input method, a site that refuses the edit
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("用什么数据库？");
  await page.click("#ta");
  await page.keyboard.insertText(" 再补一句");
  const askTyped = await page.inputValue("#ta");
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  check("typing after the trigger blocks the insert", (await page.inputValue("#ta")) === askTyped, await page.inputValue("#ta"));
  const askFallback = await panelText();
  check("the panel offers the copy fallback", /草稿已更改，请复制补充后的提示词/.test(askFallback), askFallback.slice(0, 160));
  await page.screenshot({ path: path.join(shotDir, "20-ask-draft-changed.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("用什么数据库？");
  // Nothing answered means the composed prompt equals the original; pick one so a real
  // write-back is attempted and the composition guard is what makes the difference.
  await page.locator(".sya-chip", { hasText: "MySQL" }).click();
  await page.evaluate(() =>
    document.getElementById("ta").dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "ni" })),
  );
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  check("Ctrl+Enter during a composition does not insert", (await page.inputValue("#ta")) === rough, await page.inputValue("#ta"));
  await page.evaluate(() =>
    document.getElementById("ta").dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "你" })),
  );
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  check("Ctrl+Enter inserts once the composition ended", (await page.inputValue("#ta")).startsWith(rough + "。"), await page.inputValue("#ta"));
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);

  await page.fill("#guarded", rough);
  await page.click("#guarded");
  await trigger();
  await waitPanel("用什么数据库？");
  await page.locator(".sya-chip", { hasText: "MySQL" }).click();
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  const askBlocked = await panelText();
  check("a blocked edit falls back to copying", /这个网站挡住了写入，请复制补充后的提示词/.test(askBlocked), askBlocked.slice(0, 160));
  check("the guarded box keeps the person's text", (await page.inputValue("#guarded")) === rough, await page.inputValue("#guarded"));
  await page.screenshot({ path: path.join(shotDir, "21-ask-blocked.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // the question panel in dark
  await page.emulateMedia({ colorScheme: "dark" });
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("用什么数据库？");
  await page.screenshot({ path: path.join(shotDir, "22-questions-dark.png") });
  await page.emulateMedia({ colorScheme: "light" });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // 13. missing key → readable error
  await setSettings("", "ask");
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(shotDir, "13-no-key.png") });
  check("missing key shows settings hint", /API key|Settings|设置/i.test(await panelText()), await panelText());

  // 14. options page
  const extensionId = new URL(sw.url()).host;
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.waitForSelector("#reasoningEffort");
  check(
    "options page has reasoning effort and a clear button",
    (await options.locator("#reasoningEffort option").count()) === 4 &&
      (await options.locator("#clear").count()) === 1,
  );
  check("reasoning effort defaults to low", (await options.inputValue("#reasoningEffort")) === "low");
  check(
    "options page has the ask / rewrite mode",
    (await options.locator("#mode option").count()) === 2 && (await options.inputValue("#mode")) === "ask",
  );
  check("options page has the mock toggle, off by default", (await options.locator("#mock").count()) === 1 && !(await options.isChecked("#mock")));
  await options.screenshot({ path: path.join(shotDir, "14-options-light.png") });
  await options.emulateMedia({ colorScheme: "dark" });
  await options.screenshot({ path: path.join(shotDir, "15-options-dark.png") });
  await options.close();

  // ---- mock mode: no key, no AI call ----
  const beforeMock = modelCalls;
  const mockRough = "帮我写一个 Python 脚本，把文件夹里的图片批量压缩一下";

  // (d) no key + mock off: the panel offers "Try mock mode"
  await setSettings("", "ask", false);
  await page.goto(base);
  await page.bringToFront();
  await page.fill("#ta", mockRough);
  await page.click("#ta");
  await trigger();
  await waitPanel("用模拟模式试试");
  check("no-key panel offers Try mock mode", (await panelText()).includes("用模拟模式试试"), (await panelText()).slice(0, 160));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotDir, "23-no-key-try-mock.png") });

  // clicking the button switches mock on and runs the ask flow with no key
  await page.locator("button", { hasText: "用模拟模式试试" }).click();
  await waitPanel("模拟模式 · 未调用 AI");
  check("mock ask shows the badge", (await panelText()).includes("模拟模式 · 未调用 AI"));
  const mockQuestionCount = await page.locator(".sya-question").count();
  check("mock ask shows 2 questions", mockQuestionCount === 2, String(mockQuestionCount));

  // (a) type an answer, then Ctrl+Enter inserts the original + "补充：…。"
  await page.locator("input.sya-input").first().fill("压缩到 500KB 以内");
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(300);
  const mockInserted = await page.inputValue("#ta");
  check(
    "mock ask inserts original + 补充：…。",
    mockInserted.startsWith(mockRough) && mockInserted.includes("补充：压缩到 500KB 以内。"),
    mockInserted,
  );
  await page.screenshot({ path: path.join(shotDir, "24-mock-ask-inserted.png") });
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("Ctrl+Z restores the original after a mock insert", (await page.inputValue("#ta")) === mockRough, await page.inputValue("#ta"));

  // (b) rewrite mock: accept appends card advice, undo restores the original
  await setSettings("", "rewrite", true);
  const mockRewriteRough = "帮我重构这个 C++ 项目";
  await page.fill("#ta", mockRewriteRough);
  await page.click("#ta");
  await trigger();
  await waitPanel("模拟模式 · 未调用 AI");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const mockAccepted = await page.inputValue("#ta");
  check(
    "mock rewrite accept appends card advice",
    mockAccepted.startsWith(mockRewriteRough) && mockAccepted !== mockRewriteRough,
    mockAccepted,
  );
  await page.screenshot({ path: path.join(shotDir, "25-mock-rewrite-accepted.png") });
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("Ctrl+Z restores the original after a mock rewrite", (await page.inputValue("#ta")) === mockRewriteRough, await page.inputValue("#ta"));

  // (c) mock mode never reaches the fake model server
  check("mock mode sends no model request", modelCalls === beforeMock, `calls ${modelCalls - beforeMock}`);

  // demo page with the mock ask panel (screenshot for the docs)
  await setSettings("", "ask", true);
  await page.goto(`${base}/demo`);
  await page.bringToFront();
  await page.click("#prompt");
  await page.keyboard.insertText(mockRough);
  await trigger();
  await waitPanel("模拟模式 · 未调用 AI");
  const demoQuestions = await page.locator(".sya-question").count();
  check("demo page mock ask shows 2 questions", demoQuestions === 2, String(demoQuestions));
  check("demo page shows the instruction text", (await page.textContent("body")).includes("Alt"));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotDir, "26-demo-mock-ask.png") });
} catch (error) {
  check("no unexpected error", false, String(error));
} finally {
  await context.close();
  server.close();
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed. Screenshots: ${shotDir}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
