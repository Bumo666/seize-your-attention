# Task P7 — v0.1 local demo (mock mode, demo page, demo doc)

Goal: anyone can load the extension and see the full flow locally **without an API key**, clearly labelled as mock.
Keep BYOK as is. Never auto-send. Read `extension/src/*`, `src/core/elicit.ts`, `src/core/compose.ts`,
`src/core/rewrite.ts`, `docs/design-elicit.md`, `README.md`.

**You may create/edit**: `extension/**`, `demo/**`, `scripts/demo-server.ts`, `package.json` (scripts only),
`docs/demo-v0.1.md`, `tests/**` (unit + e2e). **Do not edit** `src/core/*`, `cards/`, `eval/`, `scripts/eval*`.
No installs, no network. Shell: only `tools/qtests.cmd`, `tools/qe2e.cmd`.

1. **Mock mode** (`extension/src/mock.ts`, pure, unit-tested). Settings: "使用模拟模式（演示用，无需密钥，不调用 AI）" /
   "Mock mode (demo, no key, no AI call)", default off. When the hotkey fires and no API key is set, the panel offers a
   button "用模拟模式试试" / "Try mock mode" that switches it on.
   - Ask mode mock: `classify()` the text; take the top 2 intake cards for the detected types (`selectCards`); each
     becomes a question: text = `ask_zh` (Chinese input) or `ask` (otherwise), options `[]`, sentence
     `"补充：{answer}。"` / `"Note: {answer}."`, card_id = the card id. Trivial text → "already clear".
   - Rewrite mode mock: original + the `add_zh`/`add` of the top 1–2 work cards as additions with their card ids.
   - Mock results go through the same panel, preview and safe write-back. The panel shows a visible badge
     "模拟模式 · 未调用 AI" / "Mock · no AI call". Mock mode makes no network request and asks for no host permission.
2. **Demo page** `demo/index.html` (static, no external assets, Flexoki-like quiet styling): a textarea and a
   contenteditable box, plus sample buttons that fill the textarea: 写代码 / 排查报错 / 图片提示词
   ("帮我生成一张赛博朋克风格的城市夜景图，竖版，要有雨") / 视频提示词 ("做一段10秒的咖啡店开业短视频，温馨一点") /
   写邮件. Short on-page instructions (Alt+Shift+S, mock mode). `scripts/demo-server.ts` serves `demo/` on
   `http://localhost:5178` with node:http only; `npm run demo`.
3. **`docs/demo-v0.1.md`** (Chinese, simple words): what v0.1 does; build (`npm run build:ext`) and output path
   `extension/dist`; load unpacked in Chrome/Edge; open the demo page; demo script step by step (ask mode with mock,
   rewrite mode with mock, undo, BYOK setup with any OpenAI-compatible endpoint); the exact test commands and the
   actual results you got; "未验收" list (real ChatGPT/Claude sites need a manual test by the owner; real-model
   quality numbers are in `eval/RESULTS.md`).
4. **Tests**: unit tests for mock (zh/en, trivial, card ids, no network); e2e: with mock on, (a) ask flow shows the
   mock badge and 2 questions, typing an answer + Ctrl+Enter inserts original + "补充：…。"; (b) rewrite flow mock
   accept then undo restores the original; (c) the fake model server receives zero requests in mock mode;
   (d) no-key panel shows the "Try mock mode" button. Screenshot the demo page with the mock ask panel.

Done when `tools/qtests.cmd` and `tools/qe2e.cmd` pass. Report files, counts, screenshot paths. Do not git commit.
