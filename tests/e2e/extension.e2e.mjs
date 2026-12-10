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
// Per-test server controls: slow replies (L1 loading label), a request that never answers
// (L5 abort), and the bodies received (M3 request-shape comparison).
let responseDelayMs = 0;
let hangNext = false;
let hangSeen = 0;
let hangAborted = 0;
const requestBodies = [];
const PAGE = `<!doctype html><meta charset="utf-8"><title>SYA test</title>
<body style="font-family:sans-serif;padding:40px;max-width:720px">
<p>textarea</p><textarea id="ta" rows="4" style="width:100%"></textarea>
<p style="margin-top:200px">contenteditable</p>
<div id="ce" contenteditable="true" style="border:1px solid #999;min-height:60px;padding:8px"></div>
<p style="margin-top:24px">guarded</p><textarea id="guarded" rows="2" style="width:100%"></textarea>
<textarea id="bottom" style="position:fixed;left:20px;bottom:20px;width:420px;height:56px"></textarea>
<p>password</p><input id="pw" type="password" value="hunter2" style="width:100%">
<p>card autocomplete</p><input id="cc" type="text" autocomplete="cc-number" value="4111 1111" style="width:100%">
<p>short box (maxlength 8)</p><textarea id="short" maxlength="8" rows="2" style="width:100%"></textarea>
<p>single-line input</p><input id="inp" type="text" style="width:100%">
<p>rich editor</p>
<div id="rich" contenteditable="true" style="border:1px solid #999;padding:8px"><p>Please <b>fix</b> the <a href="https://example.com/parser">parser</a> and keep <code>API</code> stable</p><ul><li>first item</li></ul></div>
<div id="richpre" contenteditable="true" style="border:1px solid #999;padding:8px"><p>帮我重构这个 C++ 项目</p><pre><code>const x = 1;
return x;</code></pre></div>
<div id="richcode" contenteditable="true" style="border:1px solid #999;padding:8px"><p>重构 <b>parser</b> 里的 <code>parse()</code></p></div>
</body>`;
const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url?.endsWith("/chat/completions")) {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      modelCalls++;
      const parsedBody = JSON.parse(body);
      requestBodies.push(parsedBody);
      const { messages } = parsedBody;
      const system = messages[0].content;
      const user = messages[1].content;
      const originalMatch = /<<<\n([\s\S]*?)\n>>>/.exec(user);
      const original = originalMatch === null ? user : originalMatch[1];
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
            rewritten: original.includes("MULTILINE")
              ? `${original}\n完成前给出可复现的验证步骤。`
              : `${original}。完成前给出可复现的验证步骤。`,
            additions: [{ card_id: cardId, text: "完成前给出可复现的验证步骤。" }],
          };

      if (hangNext) {
        hangNext = false;
        hangSeen++;
        res.on("close", () => {
          if (!res.writableEnded) hangAborted++;
        });
        return;
      }

      const send = () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }));
      };
      if (responseDelayMs > 0) setTimeout(send, responseDelayMs);
      else send();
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
  locale: "zh-CN",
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
  // Record every message the service worker sends into a tab: M6 requires that the API key
  // never appears in any of them.
  await sw.evaluate(() => {
    const g = globalThis;
    g.__syaMessages = [];
    const original = chrome.tabs.sendMessage.bind(chrome.tabs);
    chrome.tabs.sendMessage = (tabId, message, ...rest) => {
      g.__syaMessages.push(message);
      return original(tabId, message, ...rest);
    };
  });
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
  const inContentWorld = (...args) => sw.evaluate(async (args) => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (action, value) => {
        if (action === "cancel") return chrome.runtime.sendMessage({ type: "sya:cancel", requestId: value });
        if (action === "count-position") {
          const target = document.querySelector("#bottom");
          const rect = target.getBoundingClientRect.bind(target);
          globalThis.positionReads = 0;
          target.getBoundingClientRect = () => {
            globalThis.positionReads++;
            return rect();
          };
          return;
        }
        if (action === "position-reads") return globalThis.positionReads;
        const exec = document.execCommand.bind(document);
        document.execCommand = (command, ...args) => {
          if (command === "undo") return false;
          if (command === "insertText" && value === "blocked") return false;
          if (command === "insertText" && value === "partial") {
            document.querySelector("#richcode").insertAdjacentHTML("beforeend", "<strong>partial write</strong>");
            return true;
          }
          return exec(command, ...args);
        };
      },
      args,
    });
    return injection.result;
  }, args);
  const waitFor = async (condition, timeout = 6000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await condition()) return true;
      await page.waitForTimeout(50);
    }
    return false;
  };
  const panelHidden = () =>
    page.evaluate(
      () => document.getElementById("seize-your-attention-root")?.shadowRoot?.querySelector(".sya-panel")?.hidden ?? true,
    );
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

  // 5. the panel no longer prints the API host (it is on the settings page; a relay address in the
  //    panel ends up in screenshots and recordings)
  await page.fill("#ta", rough);
  await page.click("#ta");
  await trigger();
  await waitPanel("可复现的验证步骤");
  const privacy = await panelText();
  check("panel does not print the API host", !/只发送到|localhost:\d+/.test(privacy), privacy.slice(-120));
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
  check("a blocked edit falls back to copying", /这个网站不允许自动写入/.test(blocked), blocked.slice(0, 160));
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
  check("question panel does not print the API host", !/只发送到|localhost:\d+/.test(askPanel), askPanel.slice(-120));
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
  // the panel grew with the preview; it must have been re-placed so it still clears the box
  await page.waitForTimeout(100);
  const overlap = await page.evaluate(() => {
    const panel = document.getElementById("seize-your-attention-root").shadowRoot.querySelector(".sya-panel");
    const p = panel.getBoundingClientRect();
    const t = document.getElementById("ta").getBoundingClientRect();
    const where = panel.dataset.placement;
    const ok = where === "above" ? p.bottom <= t.top + 1 : where === "below" ? p.top >= t.bottom - 1 : true;
    return { ok, where, panelBottom: Math.round(p.bottom), panelTop: Math.round(p.top), boxTop: Math.round(t.top), boxBottom: Math.round(t.bottom) };
  });
  check("the panel is re-placed when it grows and still clears the box", overlap.ok, JSON.stringify(overlap));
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
  await waitPanel("已经够清楚了，可以直接发送");
  check("clear shows the already-clear note", /已经够清楚了，可以直接发送/.test(await panelText()) && /即将自动收起/.test(await panelText()));
  check("clear leaves the box untouched", (await page.inputValue("#ta")) === rough);
  await page.screenshot({ path: path.join(shotDir, "19-already-clear.png") });
  await page.waitForTimeout(3800);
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
  check("the panel offers the copy fallback", /等待期间你改过输入框，为免覆盖没有写入/.test(askFallback), askFallback.slice(0, 160));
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
  check("a blocked edit falls back to copying", /这个网站不允许自动写入，请复制下面的提示词/.test(askBlocked), askBlocked.slice(0, 160));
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
  await options.waitForSelector("#reasoningEffort", { state: "attached" });
  check(
    "options page has reasoning effort and a clear button",
    (await options.locator("#reasoningEffort option").count()) === 4 &&
      (await options.locator("#clear").count()) === 1,
  );
  check("reasoning effort defaults to auto", (await options.inputValue("#reasoningEffort")) === "auto");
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
  await waitPanel("先试用模拟模式");
  check("no-key panel offers Try mock mode", (await panelText()).includes("先试用模拟模式"), (await panelText()).slice(0, 160));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(shotDir, "23-no-key-try-mock.png") });

  // clicking the button switches mock on and runs the ask flow with no key
  await page.locator("button", { hasText: "先试用模拟模式" }).click();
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

  // ================= P9 review findings =================
  const roughZh = "帮我重构这个 C++ 项目";
  const field = "#ta";

  // H1: password and payment/contact fields are never read, sent, or written.
  await setSettings("test-key", "rewrite");
  await page.goto(base);
  await page.bringToFront();
  await page.click("#pw");
  const pwCalls = modelCalls;
  await trigger();
  await page.waitForTimeout(600);
  check("H1 password field is not read (no model call)", modelCalls === pwCalls, `calls ${modelCalls - pwCalls}`);
  check("H1 password value untouched", (await page.inputValue("#pw")) === "hunter2");
  check("H1 panel explains the private field", /looks private|私密信息/.test(await panelText()), (await panelText()).slice(0, 120));
  await page.keyboard.press("Escape");

  await page.click("#cc");
  const ccCalls = modelCalls;
  await trigger();
  await page.waitForTimeout(600);
  check("H1 autocomplete=cc-number field is not read", modelCalls === ccCalls, `calls ${modelCalls - ccCalls}`);
  check("H1 cc-number value untouched", (await page.inputValue("#cc")) === "4111 1111");
  await page.keyboard.press("Escape");

  // A trailing list stays intact, with the new paragraph after it.
  await setSettings("test-key", "ask");
  await page.goto(base);
  await page.bringToFront();
  const richBefore = await page.evaluate(() => document.getElementById("rich").innerHTML);
  await page.click("#rich");
  await trigger();
  await waitPanel("用什么数据库？");
  check(
    "H2 rich editor is untouched while answering",
    (await page.evaluate(() => document.getElementById("rich").innerHTML)) === richBefore,
  );
  await page.locator(".sya-chip", { hasText: "MySQL" }).click();
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(500);
  const richAfter = await page.evaluate(() => document.getElementById("rich").innerHTML);
  check("P10.1 the list draft is an exact markup prefix", richAfter.startsWith(richBefore), richAfter);
  check(
    "P10.1 the answer starts in a paragraph after the list",
    (await page.locator("#rich > ul + p").allTextContents()).some((text) => text.includes("数据库是 MySQL")),
    richAfter,
  );
  check(
    "H2 bold, link and code survive",
    richAfter.includes("<b>fix</b>") &&
      richAfter.includes('<a href="https://example.com/parser">parser</a>') &&
      richAfter.includes("<code>API</code>"),
    richAfter.slice(0, 200),
  );
  check("H2 the answered sentence is appended", richAfter.includes("数据库是 MySQL"), richAfter.slice(-80));
  await page.screenshot({ path: path.join(shotDir, "27-rich-append.png") });

  await page.locator(".sya-toast-undo").click();
  check("P10.1 Undo removes the appended paragraph and preserves the list", (await page.locator("#rich").innerHTML()) === richBefore);

  const preBefore = await page.locator("#richpre").innerHTML();
  await page.locator("#richpre").focus();
  await trigger();
  await waitPanel("用什么数据库？");
  await page.keyboard.press("1");
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(500);
  const preAfter = await page.locator("#richpre").innerHTML();
  check("P10.1 the pre/code draft is an exact markup prefix", preAfter.startsWith(preBefore), preAfter);
  check(
    "P10.1 the answer starts in a paragraph after pre/code",
    (await page.locator("#richpre > pre + p").allTextContents()).some((text) => text.includes("数据库是 MySQL")),
    preAfter,
  );

  // H3: a draft ending in `code` must not turn the appended answer into code, and both Undo
  // (toast) and Ctrl+Z put the editor back byte-for-byte.
  for (const how of ["toast", "ctrl+z"]) {
    await page.goto(base);
    await page.bringToFront();
    const codeBefore = await page.evaluate(() => document.getElementById("richcode").innerHTML);
    await page.click("#richcode");
    await trigger();
    await waitPanel("用什么数据库？");
    await page.locator(".sya-chip", { hasText: "MySQL" }).click();
    await page.keyboard.press("Control+Enter");
    await page.waitForTimeout(500);
    const codeAfter = await page.evaluate(() => document.getElementById("richcode").innerHTML);
    if (how === "toast") {
      check("H3 the draft's code and bold are kept", codeAfter.includes("<b>parser</b>") && codeAfter.includes("<code>parse()</code>"), codeAfter);
      check("H3 the appended answer is outside the code", /<\/code>[^<]*数据库是 MySQL/.test(codeAfter), codeAfter);
      await page.locator(".sya-toast-undo").click();
    } else {
      await page.click("#richcode");
      await page.keyboard.press("Control+End");
      await page.keyboard.press("Control+z");
    }
    await page.waitForTimeout(300);
    const codeUndone = await page.evaluate(() => document.getElementById("richcode").innerHTML);
    check(`H3 undo via ${how} restores the exact draft`, codeUndone === codeBefore, codeUndone);
  }

  // H2: nothing answered means the composed prompt equals the original, so nothing is written.
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("用什么数据库？");
  await page.keyboard.press("Control+Enter");
  await page.waitForTimeout(400);
  check("H2 nothing answered writes nothing", (await page.inputValue(field)) === roughZh);
  check("H2 nothing answered closes the panel", await panelHidden());

  // M1: a write that lands wrong (maxlength truncation) is restored before the fallback.
  await setSettings("test-key", "rewrite");
  await page.goto(base);
  await page.bringToFront();
  await page.fill("#short", "帮我重构");
  await page.click("#short");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(600);
  check("M1 truncated write is restored to the draft", (await page.inputValue("#short")) === "帮我重构", await page.inputValue("#short"));
  check("M1 the panel offers the copy fallback", /不允许自动写入/.test(await panelText()), (await panelText()).slice(0, 120));
  await page.keyboard.press("Escape");

  // M1: a multi-line rewrite into a single-line input is folded, so verification passes.
  await page.fill("#inp", "please refactor the MULTILINE parser");
  await page.click("#inp");
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  const inpValue = await page.inputValue("#inp");
  check("M1 input write has no newline", !inpValue.includes("\n"), JSON.stringify(inpValue));
  check("M1 input write landed", inpValue.includes("完成前给出可复现的验证步骤"), inpValue);
  check("M1 the panel closes after a successful input write", await panelHidden());

  // M2: a second hotkey press while the questions are open is a no-op.
  await setSettings("test-key", "ask");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("用什么数据库？");
  await page.locator("input.sya-input").first().fill("半截答案");
  const m2Calls = modelCalls;
  await trigger();
  await page.waitForTimeout(600);
  check("M2 second press keeps the questions panel", /用什么数据库？/.test(await panelText()), (await panelText()).slice(0, 120));
  check("M2 second press keeps the typed answer", (await page.locator("input.sya-input").first().inputValue()) === "半截答案");
  check("M2 second press sends no model request", modelCalls === m2Calls, `calls ${modelCalls - m2Calls}`);
  check("M2 second press does not touch the box", (await page.inputValue(field)) === roughZh);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // M3: "Test connection" sends exactly the request body a real call sends.
  await setSettings("test-key", "rewrite");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("可复现的验证步骤");
  const realBody = requestBodies[requestBodies.length - 1];
  const optionsPage = await context.newPage();
  await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
  await optionsPage.waitForFunction((b) => (document.getElementById("baseUrl")?.value ?? "").startsWith(b), base);
  await optionsPage.click("#test");
  await optionsPage.waitForFunction(
    () => /Connection works|连接成功/.test(document.getElementById("status")?.textContent ?? ""),
    null,
    { timeout: 8000 },
  );
  const testBody = requestBodies[requestBodies.length - 1];
  const shape = (b) => ({
    model: b.model,
    temperature: b.temperature,
    reasoning_effort: b.reasoning_effort ?? null,
    max_tokens: b.max_tokens ?? null,
  });
  check(
    "M3 Test connection sends the real request shape",
    JSON.stringify(shape(testBody)) === JSON.stringify(shape(realBody)),
    `test=${JSON.stringify(shape(testBody))} real=${JSON.stringify(shape(realBody))}`,
  );
  await optionsPage.close();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // M4: Ctrl+Z is left to the browser; a second Ctrl+Z cannot bring the rewrite back.
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  check("M4 the accept wrote the rewrite", (await page.inputValue(field)).startsWith(`${roughZh}。完成前`), await page.inputValue(field));
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("M4 Ctrl+Z restores the exact original", (await page.inputValue(field)) === roughZh, await page.inputValue(field));
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(300);
  check("M4 a second Ctrl+Z does not bring the rewrite back", !(await page.inputValue(field)).includes("完成前给出可复现"), await page.inputValue(field));

  // M4: the toast's Undo button restores the exact pre-insert content too.
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  check("M4 the toast offers Undo", (await page.locator(".sya-toast-undo").count()) === 1);
  await page.locator(".sya-toast-undo").click();
  await page.waitForTimeout(300);
  check("M4 toast Undo restores the original", (await page.inputValue(field)) === roughZh, await page.inputValue(field));

  // M5: Esc during an input-method composition keeps the panel and its answers.
  await setSettings("test-key", "ask");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("用什么数据库？");
  await page.locator("input.sya-input").first().click();
  await page.evaluate(() => document.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "ni" })));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  check("M5 Esc during a composition keeps the panel open", !(await panelHidden()) && /用什么数据库？/.test(await panelText()));
  await page.evaluate(() => document.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "你" })));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  check("M5 Esc after the composition closes the panel", await panelHidden());

  // M6: the API key never appears in a message sent to a content script.
  await sw.evaluate(() => {
    globalThis.__syaMessages.length = 0;
  });
  await setSettings("sk-SECRET-KEY-123", "ask");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("用什么数据库？");
  const sentMessages = await sw.evaluate(() => globalThis.__syaMessages);
  const readMessages = sentMessages.filter((m) => m !== null && typeof m === "object" && m.type === "sya:read");
  check(
    "M6 sya:read carries mode, host and mock",
    readMessages.length > 0 &&
      readMessages.every(
        (m) =>
          m.settings !== null &&
          m.settings.mode === "ask" &&
          typeof m.settings.apiHost === "string" &&
          m.settings.apiHost.includes("localhost") &&
          m.settings.mock === false,
      ),
    JSON.stringify(readMessages[0] ?? null).slice(0, 200),
  );
  check(
    "M6 the API key never reaches a content-script message",
    !JSON.stringify(sentMessages).includes("SECRET-KEY-123"),
    JSON.stringify(sentMessages).slice(0, 200),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // L1: the very first press already uses the saved mode (no stale "Asking…").
  await setSettings("test-key", "rewrite");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  responseDelayMs = 700;
  const loadingRun = trigger();
  await waitPanel("正在改写");
  check("L1 the first press shows the rewrite loader", !(await panelText()).includes("正在看缺了什么"), (await panelText()).slice(0, 120));
  check(
    "L1 the loader does not print the API host",
    !/只发送到|localhost:\d+/.test(await panelText()),
    (await panelText()).slice(-80),
  );
  await page.screenshot({ path: path.join(shotDir, "28-first-press-loader.png") });
  responseDelayMs = 0;
  await waitPanel("可复现的验证步骤");
  await loadingRun;
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // L3: a slow model: the loading line moves on in stages (no stopwatch) after 4 s, the stage
  // is gone once the questions arrive, and it starts over on the next press.
  await setSettings("test-key", "ask");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  responseDelayMs = 4500;
  const slowRun = trigger();
  await waitPanel("正在看缺了什么");
  check("L3 the first stage, with the draft and the question skeleton", !(await panelText()).includes("正在整理") && (await page.locator(".sya-skeleton-card").count()) === 2, (await panelText()).slice(0, 120));
  check("L3 the loader offers Cancel, not a stopwatch", /取消/.test(await panelText()) && !/已等/.test(await panelText()));
  await page.waitForTimeout(4300);
  check("L3 the second stage appears after 4 s", /正在整理 1–3 个关键问题/.test(await panelText()), (await panelText()).slice(0, 160));
  await page.screenshot({ path: path.join(shotDir, "28b-wait-hint.png") });
  responseDelayMs = 0;
  await waitPanel("用什么数据库？");
  await slowRun;
  check("L3 the stage line is gone once questions arrive", !(await panelText()).includes("正在整理"), (await panelText()).slice(0, 120));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.fill(field, roughZh);
  await page.click(field);
  responseDelayMs = 1200;
  const quickRun = trigger();
  await waitPanel("正在看缺了什么");
  await page.waitForTimeout(600);
  check("L3 the stages restart on the next press", !(await panelText()).includes("正在整理"), (await panelText()).slice(0, 120));
  responseDelayMs = 0;
  await waitPanel("用什么数据库？");
  await quickRun;
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await setSettings("test-key", "rewrite");
  await page.goto(base);
  await page.bringToFront();

  // L2: every panel button is keyboard reachable, and Enter on a focused button activates
  // that button instead of accepting the rewrite.
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("可复现的验证步骤");
  const focusableButtons = await page.evaluate(
    () =>
      document
        .getElementById("seize-your-attention-root")
        .shadowRoot.querySelectorAll("button[data-sya-focus]").length,
  );
  check("L2 panel buttons carry data-sya-focus", focusableButtons >= 2, String(focusableButtons));
  await page.evaluate(() => {
    const root = document.getElementById("seize-your-attention-root").shadowRoot;
    const buttons = [...root.querySelectorAll("button.sya-btn")];
    buttons[buttons.length - 1].focus();
  });
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  check("L2 Enter on a focused Dismiss does not accept", (await page.inputValue(field)) === roughZh, await page.inputValue(field));
  check("L2 the focused button closed the panel", await panelHidden());

  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.keyboard.insertText(" 再补一句");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const fallbackButtons = await page.evaluate(
    () =>
      document
        .getElementById("seize-your-attention-root")
        .shadowRoot.querySelectorAll("button[data-sya-focus]").length,
  );
  check("L2 fallback copy and dismiss are keyboard reachable", fallbackButtons >= 2, String(fallbackButtons));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // L4: the page cannot drive the panel with synthetic (untrusted) clicks or keys.
  await setSettings("", "ask", false);
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("先试用模拟模式");
  const mockBefore = await sw.evaluate(
    async () => (await chrome.storage.local.get("sya.settings"))["sya.settings"].mock,
  );
  await page.evaluate(() => {
    const root = document.getElementById("seize-your-attention-root").shadowRoot;
    const button = [...root.querySelectorAll("button")].find((b) => b.textContent.includes("模拟模式"));
    button.click();
  });
  await page.waitForTimeout(600);
  const mockAfter = await sw.evaluate(
    async () => (await chrome.storage.local.get("sya.settings"))["sya.settings"].mock,
  );
  check("L4 an untrusted click cannot change settings", mockBefore === false && mockAfter === false, `${mockBefore} -> ${mockAfter}`);
  check("L4 the panel still shows the no-key error", (await panelText()).includes("先试用模拟模式"));

  await setSettings("test-key", "rewrite");
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  await trigger();
  await waitPanel("可复现的验证步骤");
  await page.evaluate(() =>
    document.getElementById("ta").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })),
  );
  await page.waitForTimeout(300);
  check("L4 an untrusted Enter does not accept", (await page.inputValue(field)) === roughZh, await page.inputValue(field));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // L5: Esc aborts the model request still in flight.
  await page.goto(base);
  await page.bringToFront();
  await page.fill(field, roughZh);
  await page.click(field);
  const seenBefore = hangSeen;
  const abortedBefore = hangAborted;
  hangNext = true;
  const hangingRun = trigger().catch(() => undefined);
  check("L5 the slow request reached the server", await waitFor(() => hangSeen > seenBefore));
  await page.keyboard.press("Escape");
  check("L5 Esc aborts the in-flight request", await waitFor(() => hangAborted > abortedBefore), `aborted ${hangAborted - abortedBefore}`);
  await hangingRun;
  await page.waitForTimeout(200);
  check("L5 the aborted request shows no error panel", await panelHidden());

  // P10.2: deliver a previous read's cancel while the next request is in flight.
  const previousRequestId = await sw.evaluate(() =>
    globalThis.__syaMessages.findLast((message) => message.type === "sya:read").requestId);
  const nextSeen = hangSeen;
  const nextAborted = hangAborted;
  hangNext = true;
  let nextFinished = false;
  const nextRun = trigger().finally(() => { nextFinished = true; });
  check("P10.2 the next request reached the server", await waitFor(() => hangSeen > nextSeen));
  await inContentWorld("cancel", previousRequestId);
  check("P10.2 a stale cancel leaves the next request running", !(await waitFor(() => nextFinished, 500)));
  await page.keyboard.press("Escape");
  check("P10.2 Escape still cancels the matching request", await waitFor(() => hangAborted > nextAborted));
  await nextRun;

  await setSettings("test-key", "ask");
  await page.goto(base);
  await page.locator("#ta").fill(roughZh);
  await trigger();
  await waitPanel("用什么数据库？");
  const questionCards = page.locator(".sya-question");
  const firstInput = questionCards.first().locator(".sya-input");
  await questionCards.first().focus();
  await page.keyboard.press("1");
  check("P10.3 digits still pick options", (await page.locator(".sya-chip").first().getAttribute("aria-pressed")) === "true");
  await page.keyboard.press("Control+b");
  check("P10.3 modified printable keys do not move focus", await questionCards.first().evaluate((card) => card.getRootNode().activeElement === card));
  await page.keyboard.press("Shift+A");
  await page.keyboard.press("b");
  check("P10.3 the first printable key lands once in the focused card's input", (await firstInput.inputValue()) === "Ab");
  check("P10.3 typing updates the preview", (await page.locator(".sya-preview").textContent()).includes("数据库是 Ab"));

  const dialog = page.getByRole("dialog", { name: "Seize Your Attention" });
  check("P10.7 the panel is a named dialog", (await dialog.count()) === 1);
  await questionCards.first().focus();
  const visitedChips = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    const chip = await page.evaluate(() => {
      const active = document.activeElement?.shadowRoot?.activeElement;
      return active?.matches(".sya-chip[tabindex='0'][aria-pressed]") ? active.textContent : null;
    });
    if (chip !== null) visitedChips.push(chip);
  }
  check("P10.7 Tab visits all four toggle buttons", visitedChips.join("|") === "MySQL|PostgreSQL|几万行|几百万行", visitedChips.join("|"));
  await page.keyboard.press("Control+Enter");
  await page.locator(".sya-toast").waitFor({ state: "visible" });
  const toast = page.locator(".sya-toast");
  check("P10.7 the toast is a polite status", (await toast.getAttribute("role")) === "status" && (await toast.getAttribute("aria-live")) === "polite");

  for (const scenario of ["undo", "blocked", "partial"]) {
    await setSettings("test-key", scenario === "undo" ? "ask" : "rewrite");
    await page.goto(base);
    const editor = page.locator("#richcode");
    const original = await editor.innerHTML();
    await editor.focus();
    await trigger();
    await inContentWorld("block-editing", scenario);
    if (scenario === "undo") {
      await waitPanel("用什么数据库？");
      await page.keyboard.press("1");
      await page.keyboard.press("Control+Enter");
      await page.locator(".sya-toast-undo").waitFor({ state: "visible" });
      const written = await editor.innerHTML();
      await page.locator(".sya-toast-undo").click();
      await page.waitForTimeout(100);
      check("P10.4 a refused native Undo keeps the rich draft", written !== original && (await editor.innerHTML()) === written);
      check("P10.4 a refused native Undo shows the kept-edits toast", (await toast.textContent()).includes("没有恢复"));
    } else {
      await waitPanel("可复现");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(300);
      const expected = original + (scenario === "partial" ? "<strong>partial write</strong>" : "");
      check(`P10.4 a ${scenario} rewrite keeps the rich markup`, (await editor.innerHTML()) === expected, await editor.innerHTML());
      check(`P10.4 a ${scenario} rewrite offers the copy fallback`, (await panelText()).includes("不允许自动写入"));
    }
  }

  await page.goto(base);
  const theme = () => page.locator("#seize-your-attention-root").getAttribute("data-theme");
  for (const [color, scheme, expected] of [
    ["oklch(98% 0 0)", "normal", "light"],
    ["lab(8% 0 0)", "normal", "dark"],
    ["color(display-p3 1 1 1)", "normal", "light"],
    ["color(display-p3 1 1 1)", "dark", "dark"],
    ["lab(8% 0 0)", "light", "light"],
  ]) {
    await page.evaluate(([color, scheme]) => {
      document.body.style.backgroundColor = color;
      document.documentElement.style.colorScheme = scheme;
    }, [color, scheme]);
    await page.locator("#ta").fill(roughZh);
    await trigger();
    await waitPanel("可复现");
    check(`P10.6 ${color} with color-scheme ${scheme} is ${expected}`, (await theme()) === expected);
    await page.keyboard.press("Escape");
  }

  await page.goto(base);
  await page.evaluate(() => {
    const target = document.querySelector("#bottom");
    const wrapper = document.createElement("div");
    wrapper.id = "composer";
    wrapper.style.cssText = "position:fixed;left:20px;bottom:20px;padding:20px";
    target.style.position = "static";
    target.before(wrapper);
    wrapper.append(target);
  });
  const panelTops = [];
  for (const bg of ["color(display-p3 1 1 1 / 0)", "color(display-p3 0.4 0.2 0)"]) {
    await page.locator("#composer").evaluate((wrapper, color) => { wrapper.style.backgroundColor = color; }, bg);
    await page.locator("#bottom").fill(roughZh);
    await trigger();
    await waitPanel("可复现");
    panelTops.push(await page.locator(".sya-panel").evaluate((panel) => parseFloat(panel.style.top)));
    await page.keyboard.press("Escape");
  }
  check("P10.6 positioning clears a painted P3 wrapper and ignores a transparent one", panelTops[0] > panelTops[1] + 10, JSON.stringify(panelTops));

  await page.goto(base);
  await trigger();
  check("P10.8 the first no-target error uses the browser language", (await panelText()).includes("请先点击文本框"));
  await page.keyboard.press("Escape");
  await page.locator("#ta").focus();
  await trigger();
  check("P10.8 an empty field retains the initial language", (await panelText()).includes("输入框是空的"));
  await page.keyboard.press("Escape");
  await page.locator("#pw").focus();
  await trigger();
  check("P10.8 the private-field error is distinct and localized", (await panelText()).includes("这个输入框看起来是私密信息，插件不会读取。请点击聊天输入框再试。"));
  await page.keyboard.press("Escape");
  await page.locator("#ta").fill("Please refactor this C++ project carefully");
  await trigger();
  await page.keyboard.press("Escape");
  await page.locator("#cc").focus();
  await trigger();
  check("P10.8 a private field uses the last detected draft language", (await panelText()).includes("This field looks private, so it is never read. Click your chat box and try again."));
  await page.keyboard.press("Escape");

  await page.goto(base);
  await page.locator("#bottom").fill(roughZh);
  await trigger();
  await waitPanel("可复现");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await inContentWorld("count-position");
  const { writes, moved } = await page.evaluate(async () => {
    const panel = document.getElementById("seize-your-attention-root").shadowRoot.querySelector(".sya-panel");
    const waitFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    let writes = 0;
    const observer = new MutationObserver((records) => { writes += records.length; });
    observer.observe(panel, { attributes: true, attributeFilter: ["style", "data-placement"] });
    for (let i = 0; i < 10; i++) {
      window.dispatchEvent(new Event("scroll"));
      window.dispatchEvent(new Event("resize"));
    }
    await waitFrames();
    observer.disconnect();
    const oldTop = panel.style.top;
    document.querySelector("#bottom").style.bottom = "70px";
    window.dispatchEvent(new Event("scroll"));
    await waitFrames();
    return { writes, moved: panel.style.top !== oldTop };
  });
  const rectReads = await inContentWorld("position-reads");
  check("P10.9 burst events coalesce, unchanged geometry skips writes, moved targets reposition", writes === 0 && rectReads === 2 && moved, JSON.stringify({ writes, rectReads, moved }));
} catch (error) {
  check("no unexpected error", false, String(error));
} finally {
  await context.close();
  server.close();
}

console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed. Screenshots: ${shotDir}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
