# P10 — real-site fixes from the 2026-12-10 review

Source: a read-only DeepSeek-Flash review of the current code, checked by Claude. Fix the items below. For each one,
first confirm the failure with a test that fails before your change (unit test in `tests/`, or a check in
`tests/e2e/extension.e2e.mjs` when it needs a browser), then fix it.

Do NOT change: `extension/src/options.html`, `extension/src/options.ts` (Claude is editing them in parallel),
`src/core/elicitPrompt.ts` (prompt changes need an eval), `promo/`, `docs/` except this file's "Result" section.
Keep the existing behaviour that a plain Enter is held while the question panel is open (deliberate: the half
prompt must not be sent by accident) and that Tab moves through the panel.

## Items

1. **Append lands inside a trailing block** (`editable.ts` `appendContentEditable` / `lastTextNode`). When the draft in a
   contenteditable ends inside `pre`, `code` block, `li`, `h1`–`h6`, `blockquote` or `td`, the appended sentence must
   start in a new paragraph after that block, not inside it. Add an e2e fixture whose draft ends with a
   `<pre><code>` block and one ending with a `<ul><li>`; the original markup must stay an exact prefix and the
   appended text must be outside the block.
2. **Stale cancel aborts the next request** (`content.ts` `sya:cancel`, `background.ts` `cancelTab`). Send the
   `requestId` with `sya:cancel`; the service worker aborts only the controller of that request id.
3. **Typing on a focused question card is lost** (`content.ts` `focusFirst`, question blocks). When a question card has
   focus and the person types a printable character (not 1–4 while the card has options, not with Ctrl/Alt/Meta),
   move focus into that card's "or type…" input and let the character land there. Digits 1–4 still pick options.
4. **Undo/failure fallback flattens a rich editor** (`content.ts` `restoreDraft`, `performUndo`; `editable.ts`
   `replaceContentEditable`). For contenteditable targets never fall back to rewriting the whole editor with plain
   text: try native undo up to the recorded steps; if the box still differs, leave it and show the existing "kept
   edits" / copy fallback. Textarea/input keep the current behaviour.
5. **Reasoning models reject the request** (`src/core/llm.ts`). When `reasoningEffort` is set, do not send
   `temperature`. On an HTTP 400 whose body mentions `temperature`, `reasoning_effort` or `max_tokens`, retry once
   without that field. Map any remaining 400 to a plain message (add a label in `panelText.ts`, zh + en, and
   `localizedError`) instead of raw JSON. Unit-test with a fake fetch.
6. **Theme misread for modern colour syntax** (`content.ts` `pageTheme`, `visualBox`). Normalise computed colours
   through a 1×1 canvas (`fillStyle` then `getImageData`) or equivalent before computing luminance/alpha, so
   `oklch()`, `lab()`, `color(display-p3 …)` work. Prefer `getComputedStyle(document.documentElement).colorScheme`
   when it is exactly `dark` or `light`. Re-evaluate the theme on each render. Unit-test the parsing as a pure
   function (move it to a small module if that helps).
7. **Accessibility**: `.sya-panel` gets `role="dialog"`, `aria-label` = product name; `.sya-toast` gets
   `role="status"` / `aria-live="polite"`. Chips: one tab stop per option row is NOT required now; just make sure
   every chip is reachable with Tab (`tabIndex=0`) and has `aria-pressed`.
8. **English errors before the language is known** (`content.ts` early `errorPanelModel` calls). Seed `lang` from the
   last detected language (keep it in a module variable) or `navigator.language` (zh* → zh) for errors shown before
   any text is read. Add a distinct message for a refused private field (password, card number…): zh
   「这个输入框看起来是私密信息，插件不会读取。请点击聊天输入框再试。」 en "This field looks private, so it is never
   read. Click your chat box and try again."
9. **Scroll jank** (`content.ts` `trackPosition` / `positionPanel`): coalesce scroll/resize updates to one
   `requestAnimationFrame`; skip the work when the target rect, viewport size and panel height are unchanged.

## Acceptance

- `npx tsc --noEmit -p .` clean; `npx vitest run` and `npm run test:e2e` all pass (new checks included).
- No other behaviour changes; no new dependencies; no network access needed (the e2e uses a local fake server).
- Write a short "Result" section at the end of this file: what changed per item, file:line, new tests.

## Result

1. Rich editors append a new paragraph after trailing blocks and can undo that paragraph by removing the inserted node. The list and pre/code browser fixtures verify the exact original markup prefix and the paragraph's position. `extension/src/editable.ts:150`, `tests/e2e/extension.e2e.mjs:694`.
2. Cancel includes the request ID and aborts only the matching controller. The browser test delivers an old cancel during a new request, then cancels the new request with Escape. `extension/src/content.ts:309`, `extension/src/background.ts:48`, `tests/e2e/extension.e2e.mjs:1080`.
3. A printable key on the focused question card enters its answer input. The browser test checks the first character, the live preview, digit shortcuts, and modified keys. `extension/src/content.ts:652`, `tests/e2e/extension.e2e.mjs:1104`.
4. Rich-editor write failures offer the copy fallback. Undo uses the recorded native steps or removes the tracked append, and reports kept edits if restoration fails. The browser test covers blocked and partial rewrites and refused Undo. `extension/src/editable.ts:139`, `extension/src/content.ts:441`, `tests/e2e/extension.e2e.mjs:1146`.
5. Reasoning requests omit temperature. HTTP 400 responses get one retry with the rejected field omitted and a localized settings message if the endpoint still returns 400. Fake-fetch tests cover all three fields and the final error. `src/core/llm.ts:56`, `extension/src/panelText.ts:239`, `tests/llm.test.ts:21`.
6. Each render reads the page theme. Canvas supplies sRGB luminance and alpha for modern CSS colors, and an explicit root color scheme takes priority. Unit and browser tests cover color parsing, scheme changes, and transparent and painted wrappers. `extension/src/content.ts:288`, `extension/src/content.ts:890`, `extension/src/pageTheme.ts:2`, `tests/page-theme.test.ts:4`, `tests/e2e/extension.e2e.mjs:1174`.
7. The panel has a named dialog role, the toast has a polite status role, and Tab reaches every chip with its pressed state exposed. Browser checks exercise all three. `extension/src/content.ts:781`, `extension/src/content.ts:1157`, `tests/e2e/extension.e2e.mjs:1113`.
8. Early errors use the browser language until a nonempty draft supplies the language. Browser checks cover initial Chinese errors and the dedicated private-field message in both languages. `extension/src/content.ts:109`, `extension/src/content.ts:209`, `extension/src/panelText.ts:103`, `tests/e2e/extension.e2e.mjs:1201`.
9. Scroll and resize events share one animation-frame update. Unchanged geometry skips placement. The browser test counts geometry reads and style writes and checks that the panel follows a moved target. `extension/src/content.ts:821`, `tests/e2e/extension.e2e.mjs:1247`.

`npx tsc --noEmit -p .` passed. `npx vitest run` passed all 328 tests. The sandbox blocked esbuild's parent-directory lookup during `npm run test:e2e`, before Chromium launched. A workspace-only esbuild resolver allowed the same build script to produce the bundle for `node tests/e2e/extension.e2e.mjs`. The Chromium suite reproduced the regressions on the original code and passed all 140 checks on the fixed code. The existing options check now waits for the reasoning selector to be attached so it works inside the collapsed settings section (`tests/e2e/extension.e2e.mjs:561`).
