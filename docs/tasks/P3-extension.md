# Task P3 — Chrome / Edge extension (Manifest V3)

Project: "Seize Your Attention". Read `README.md`, `docs/card-spec.md`, and the engine in `src/core/` first.
The engine (`rewrite()` etc.) already exists and is tested — reuse it, do not rewrite it.

**Do not edit** `src/core/`, `cards/`, `sources/`, `docs/`, `eval/`. Stay inside this project folder.
No network, no package installs (the lead installs `esbuild` before you start). Shell: only `tools/qtests.cmd`.

## Behaviour (owner-confirmed)

1. Person types a rough prompt into a chat box (ChatGPT, Claude, Gemini, DeepSeek web, or any `<textarea>` /
   `contenteditable` on any site).
2. Presses the hotkey (default **Alt+Shift+S**, changeable at `chrome://extensions/shortcuts`).
3. A small panel appears just above the input box showing "Rewriting…", then:
   - the rewritten prompt,
   - a list "What was added and why": each addition text + the card's `title_zh`/`title` + a source link.
4. **Enter** or **Tab** = replace the box's text with the rewrite. **Esc** = close, change nothing.
   After accepting, **Ctrl+Z** inside 10 s (or an "Undo" button in a toast) restores the original text.
5. Never send the message. Never touch the box unless the person accepts.
6. If the engine says `unchanged` (trivial or no cards), show "Already clear — nothing to add" for 2 s.
7. Errors (no API key, HTTP 401, timeout) show a one-line readable message with a link to the settings page.

## Structure

```
extension/
  manifest.json          MV3; permissions: storage, activeTab, scripting; commands; options_page;
                         optional_host_permissions: ["https://*/*", "http://localhost/*"]
  src/background.ts      service worker: receives the hotkey, asks the content script for the text,
                         calls rewrite() (fetch runs here, not in the page), sends the result back
  src/content.ts         finds the focused/last-focused editable element, reads text, renders the panel
                         in a Shadow DOM (so site CSS can't break it), replaces text on accept
  src/editable.ts        read/replace text for <textarea>, <input>, and contenteditable (ProseMirror on
                         ChatGPT/Claude). Replace via selecting the element's contents + document.execCommand
                         ('insertText') so the site's own editor and React state update; fallback: set value +
                         dispatch input event.
  src/options.html/.ts   settings: Base URL, API key, Model, Max cards (1–6, default 5), "Test connection"
                         button. Save requests host permission for the Base URL origin. Store in
                         chrome.storage.local (never sync — the key stays on this computer).
  src/panel.css          panel styles (a later pass will polish the look; keep class names semantic)
scripts/build-extension.ts   esbuild bundle → extension/dist/ (copies manifest, html, css, dist/cards.json)
```

`package.json` script `build:ext` = build cards then bundle.

## Tests

- `tests/editable.test.ts` using vitest + jsdom-free approach: unit-test the pure helpers (finding the editable
  root, deciding textarea vs contenteditable, building the panel model from a rewrite result). DOM-heavy parts can
  be kept thin and tested later in a real browser by the lead.
- Keep all existing tests passing.

## Done when

- `npm run build:ext` produces a loadable `extension/dist/` (lead will load it unpacked in Edge).
- `tools/qtests.cmd` passes.
- Report: files created, how text replacement works on contenteditable, any site you expect to be tricky.
