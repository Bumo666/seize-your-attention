# Code review — SeizeYourAttention extension (read-only)

Date: 2026-12-09. Scope: extension/src/*.ts, src/core/{elicit,compose,rewrite,llm,select,classify}.ts,
docs/design-elicit.md, docs/demo-v0.1.md. No files were changed. I traced every finding through the code from start to end.
Where a step depends on browser or editor behaviour that the code alone cannot prove, the finding says so.

No XSS found: there is no innerHTML/insertAdjacentHTML/outerHTML anywhere. All model and card text is set with
textContent, and links are limited to http(s) with `rel="noreferrer noopener"` (content.ts:685-693, 849-857, 1054-1056).

---

## HIGH

### H1. Password fields are valid targets: a password can be sent to the model endpoint and overwritten
- editable.ts:23 (`TEXT_INPUT_TYPES` includes `"password"`, also `"email"`, `"tel"`, `"url"`), content.ts:111-114, 171-187
- Failure scenario A: the person's focus is in a login form's password box and they press Alt+Shift+S (by
  accident or out of habit). `handleRead` reads `input.value` and returns it to background.ts:90, which sends it to
  the configured third-party endpoint (llm.ts:60). The password is also shown in the panel. If they accept, the
  rewrite is written into the password field.
- Failure scenario B: `onFocusIn` records the password box as `lastEditable`. Later the hotkey is pressed while focus is
  on the page body. The fallback at content.ts:173-174 picks the password box and sends it.
- Fix: remove `password` (and probably `email`/`tel`/`url`) from `TEXT_INPUT_TYPES`. Also refuse fields with
  `autocomplete` of `current-password`/`new-password`/`one-time-code`/`cc-*`. Consider dropping the `lastEditable`
  fallback, or using it only when it is still visible and was focused within the last few seconds.

### H2. Ask mode replaces a rich editor's whole content with plain text, which breaks "the original is never altered"
- editable.ts:60-65 (read = `innerText`, trimmed), editable.ts:78-95 (select all + `insertText(plain)`), content.ts:259-263, 282;
  compose.ts:411-426; promise in docs/design-elicit.md:13-17 ("the person's words are never edited").
- Failure scenario: on a ProseMirror composer (ChatGPT, Claude), `innerText` of `<p>a</p><p>b</p>` is `"a\n\nb"`.
  Insert selects the entire editor and inserts `"a\n\nb. Note: …"` as plain text. The result:
  inline code, links, bold, mention/file chips and any non-text nodes are lost. The person's paragraphs are probably
  separated by extra empty paragraphs, because each `\n` becomes its own paragraph break. Treat that part as likely
  and confirm it in e2e with a `<p>`-based fixture. Verification does not catch this because `holdsRewrite`
  ignores whitespace and only checks that the text is contained. Undo restores the same flattened `original`
  string, so the formatting cannot be recovered, and our Ctrl+Z interception stops native undo from restoring it
  (see M4). It also happens when nothing was answered: `compose` returns the original, and Insert still rewrites the
  whole editor (content.ts:262).
- Fix: in ask mode, do not replace the content; append to it. Collapse the selection to the end of the editor root
  (`range.selectNodeContents(root); range.collapse(false)`) and `insertText(suffix)`, where `suffix` is the composed
  text minus the original. For textarea/input, use `setSelectionRange(len,len)` and insert the suffix. Verify that the
  new text equals `draft + suffix`. If nothing was answered, close the panel without writing.

---

## MEDIUM

### M1. A failed verification leaves the box changed and gives no undo
- content.ts:282-286, safety.ts:170-173, editable.ts:97-114
- Failure scenario 1: the target is an `<input>`. Rewrite mode often returns several lines. `insertText` succeeds, but
  the input strips the newlines (`"line1\nline2"` becomes `"line1line2"`). `comparable(rewritten)` = `"line1 line2"` is not
  contained in it, so the code shows "This site blocked the edit — copy the rewrite instead". In fact the box was
  overwritten with the rewrite (newlines removed). The original is gone and no undo is offered.
- Failure scenario 2: a textarea with `maxlength` truncates the insert, and the same thing happens.
- Failure scenario 3: an editor that applies `beforeinput` changes asynchronously (Lexical batches updates in a
  microtask). The synchronous read sees the old text, so the panel says "blocked" and offers copy. The edit then lands
  anyway, and if the person pastes the copy, the text appears twice.
- Fix: after any write attempt, check whether the box still equals `draft`. If it does not and the rewrite is not
  exactly there, restore `draft` (or at least call `startUndo` so the person can revert) before showing the fallback.
  Run the check after a microtask or `requestAnimationFrame`, not synchronously. For `<input>` targets, either
  normalise newlines to spaces before writing or refuse multi-line rewrites.

### M2. Pressing the hotkey while typing an answer targets the panel's own answer field
- content.ts:163-174 (`deepActiveElement` goes into our own shadow root), 818-822, 204-209
- Failure scenario: questions are shown, focus is in a "or type…" field, and the person presses Alt+Shift+S again.
  `findEditableRoot` returns our `<input class="sya-input">` as the target. Its value (their half-typed answer) becomes
  `pending.text` and is sent to the model as a new prompt. `showPanel(loading)` clears the panel, which deletes the
  input and every answer typed so far. When the reply arrives, `handleShow` sees the target is disconnected and shows
  "The text box is gone". If the answer field was empty, the person gets "The box is empty" instead. In both cases the
  real `pending.target` is lost.
- Fix: in `handleRead`, ignore any active element inside `ui.host` (`ui?.host.contains(document.activeElement)`) and
  use `pending?.target ?? lastEditable` instead. Simpler: while an elicit panel is open, treat a second hotkey press
  as a no-op.

### M3. Test connection succeeds while every real request fails (different request shape)
- options.ts:236-246 vs background.ts:108-114, llm.ts:32, 49-58; defaults settings.ts:27-35
- Real requests send `temperature: 0.3` and, by default, `reasoning_effort: "low"` with the default model
  `gpt-4o-mini`. "Test connection" sends `temperature: 0` and no `reasoning_effort`. On OpenAI, non-reasoning models
  reject `reasoning_effort` with HTTP 400 "Unsupported parameter", and reasoning models (o-series/gpt-5) reject a
  non-default `temperature`. So the test reports "Connection works" and then the hotkey shows a raw 400. The options
  text "ignored by models that do not support it" (options.ts:75) is wrong for OpenAI. Exact provider behaviour should
  be checked against your endpoints. The code-level mismatch is certain.
- Fix: build the `ChatConfig` in one shared helper and use it in both options and background, so the test sends
  exactly what the hotkey sends. Default `reasoningEffort` to `"auto"`, which omits the parameter. Optionally, on a 400
  that mentions `reasoning_effort`/`temperature`, retry once without that parameter.

### M4. The Ctrl+Z takeover is worse than native undo, and a second Ctrl+Z brings the rewrite back
- content.ts:338-352, 308-327
- Failure scenario: after Accept/Insert the person presses Ctrl+Z in the box. We `preventDefault` and run a second
  `insertText(original)`. Native undo would have reverted our insertText exactly, including rich formatting (see H2).
  Instead, the browser undo stack now holds [insert rewrite, insert original]. If they press Ctrl+Z once more, as
  people often do, native undo removes our restoration and the box shows the rewrite again.
- Fix: within the undo window, if the box still holds exactly our text, let native undo run
  (`document.execCommand("undo")`, or do not intercept Ctrl+Z at all) and only clear the toast. Keep the custom
  restore for the toast's Undo button, and check after restoring that the box actually holds `original`.

### M5. Elicit key handling ignores IME composition for Esc and Tab (all answers lost)
- content.ts:357-362 (Esc before any IME check), 404-432; elicitPanel.ts:340-353
- Failure scenario (macOS Chrome, where keydown during composition keeps `key: "Escape"`/`"Tab"` with
  `isComposing: true`): the person types an answer with a Chinese IME and presses Esc to cancel the candidate. The
  panel closes and every answer is thrown away. Tab, which some IMEs use for candidate paging, moves focus out of
  the field in the middle of composition. Rewrite mode treats Tab as an IME key (content.ts:373), but the elicit path
  only checks IME for `insert`. Esc also closes a rewrite panel while the person is composing in the page box.
- Fix: at the top of `onKeyDown`, after the undo branch, return early without touching the event when
  `isImeKey(event, composition)` is true, for Escape and for every elicit action except the hold/swallow of Enter.

### M6. The API key is loaded into every page's content script
- content.ts:592-596 calls `loadSettings()` (settings.ts:68-71), which returns the full `Settings` including
  `apiKey`, inside the page's renderer process on every hotkey press.
- Scenario: the content script only needs `mode`, the API host and `mock`, but the secret is now held in each page
  renderer that used the hotkey. That weakens the "key stays in the extension" promise against renderer compromise or
  side channels. Chrome's guidance is to keep secrets out of content scripts.
- Fix: have background include `{mode, apiHost, mock}` in the `sya:read` message (it already loads settings), stop
  reading storage in content.ts, and call `chrome.storage.local.setAccessLevel({accessLevel: "TRUSTED_CONTEXTS"})`
  from background.

---

## LOW

### L1. The loading panel uses a stale mode on the first press of every page (and after any settings change)
- content.ts:83 (`mode = "ask"` initial), 177, 196, 592-606; background.ts:93, 116
- The content script is injected on demand at the first press (the manifest has no `content_scripts`), so `mode`
  is always the default when `handleRead` picks the loading model. `refreshSettings` is not awaited. A rewrite-mode
  user therefore always sees "Asking…" first, and the same happens after switching modes in options. The privacy
  line is also blank until settings load.
- Fix: background loads settings first and passes `mode`/`mock`/`apiHost` in `sya:read`.

### L2. Keyboard users cannot reach the buttons in fallback, error, and rewrite panels, and Enter on a focused Dismiss accepts
- Elicit fallback and elicit error panels: their buttons lack `data-sya-focus` (content.ts:747-750, 862-881), so `moveFocus`
  finds nothing, yet Tab is still swallowed (content.ts:416-418) and Enter is "hold" (elicitPanel.ts:343-348). Copy and
  Open settings cannot be reached by keyboard. Also, `render` removes the focused Insert button, so focus drops to body.
- Rewrite "ready": Enter/Tab are captured page-wide (content.ts:369-390). If focus is on the panel's Dismiss button or
  a source link (for example after a mousedown, or with a screen reader), Enter runs Accept and writes into the box,
  which is the opposite of what the person meant.
- Fix: mark every panel button `data-sya-focus`. In both modes, if the event target is a button or link inside the
  panel, let Enter and Space activate it normally.

### L3. The questions panel takes focus while the person may still be typing in their box
- content.ts:782 (`focusFirst()` when questions arrive)
- Scenario: the person presses the hotkey and keeps typing, for example "…version 2". The reply arrives and focus
  jumps to question 1, so an IME composition is broken off and the next "2" keystroke selects option 2. Insert is then
  correctly blocked as "draft-changed", but the stray pick and the broken composition are confusing.
- Fix: focus the panel only if the person has not typed since the press (compare the box with `pending.text`). If
  they have, leave focus alone and show a hint.

### L4. The page can drive the panel: open shadow root and untrusted events accepted
- content.ts:528 (`attachShadow({mode:"open"})`), 338 (no `event.isTrusted` check), 963-966; background.ts:225-230
- Scenario: a page script can reach `#seize-your-attention-root.shadowRoot` and `.click()` "Try mock mode". That
  sends `sya:enable-mock`, which permanently writes `mock: true` to the person's settings. The page can also click
  Accept/Insert or dispatch synthetic Enter/Ctrl+Z keydowns. Impact is limited (the page already owns its box), but
  a page should not be able to change settings.
- Fix: use `mode: "closed"`, ignore `!event.isTrusted` in `onKeyDown` and in button handlers, and have background
  re-confirm `enable-mock` only from the options page, or ask the person to confirm.

### L5. Pressing Esc or the hotkey again does not stop the model request
- background.ts:108-114, 130, 155 (no `signal` passed). Each extra press starts another full request and is billed
  for it. The `signal` plumbing already exists in llm.ts/rewrite.ts/elicit.ts.
- Fix: keep an `AbortController` per tab, abort it on a new press, and add a `sya:cancel` message that is sent on Esc.

### L6. Errors are not localised consistently
- content.ts:181 (`noTextTarget` rendered with the *previous* prompt's `lang`), 187-192 (`detectLang("")` is
  always `en`, so the "empty box" message is always English). Use `navigator.language` when there is no text.

### L7. The hotkey silently does nothing on pages it cannot reach
- background.ts:61-74, 87, 91: blocked URLs, the Web Store, PDF viewer, cross-origin iframes (no `allFrames`), and
  closed-shadow editors return null with only a `console.warn`. The person sees nothing.
- Fix: set an action badge or show a notification ("can't work on this page").

### L8. Smaller integration nits
- Duplicate model options are not de-duplicated (elicit.ts:293-300). The `chips` Map in content.ts:801-813 then
  overwrites the first chip, so clicking it never shows as pressed (content.ts:468-477).
- `handleShow` throws away a finished result when the target was re-rendered (content.ts:204-209). It could instead
  show the result with the "gone" copy fallback.
- `onFocusIn` uses the retargeted `event.target` (content.ts:111-114), so editors inside open shadow roots never
  become `lastEditable`. Use `event.composedPath()[0]`.
- Options: `sanitizeSettings` turns an empty Base URL/Model into defaults, so `text.required` (options.ts:215-218)
  can never show. Clearing the Base URL silently saves api.openai.com and asks for permission to it.
- Listeners are on `document` capture (content.ts:101-102). A site's `window`-capture keydown handler runs first,
  so "Enter can never send mid-rewrite" depends on the site. `window` capture would be more robust.
- In ask mode, the draft-changed copy fallback copies `old draft + answers` (content.ts:740-751), so the person's newer
  edits are dropped if they paste it. Since compose only appends, it could re-compose on the current box text instead.
- docs/design-elicit.md:12 says "presses Enter". The code and demo-v0.1.md use Ctrl+Enter, and plain Enter never inserts.

### Unverified (needs a runtime check, not counted above)
- content.ts:94-98: after the extension is reloaded or updated, an orphaned old content script may leave
  `__seizeYourAttentionLoaded` set in the shared isolated world. Then the re-injected script never calls `start()`,
  and the hotkey stays dead on already-open tabs until they are reloaded. Check by reloading the extension with a
  tab open.
