# Task P4 — Extension: safe write-back + polished panel

Read `docs/research/2026-12-08-review.md` (decisions #3, #4), `extension/src/*`, `tests/e2e/extension.e2e.mjs`.
**Use the `beauty4ai` skill** (folder `E:\AI_Agent\Beauty4AI`, read-only) for every visual decision.

**You may edit**: `extension/**`, `tests/editable.test.ts`, `tests/e2e/extension.e2e.mjs`.
**Do not edit** `src/`, `cards/`, `scripts/eval*`, `eval/`. No installs. Another agent is editing `scripts/eval*` —
don't touch it. Shell: only `tools/qtests.cmd` (typecheck + unit tests) and `tools/qe2e.cmd` (build + real-browser e2e).

## Safety (must)

1. **IME guard.** Track `compositionstart`/`compositionend` on the target; while composing (or `event.isComposing`),
   Enter/Tab must NOT accept — they belong to the input method.
2. **Revalidate before writing.** Remember the exact draft text read at trigger time. On accept, re-read the box; if it
   changed (user kept typing) or the element is gone/disconnected, don't write — show "Your draft changed — copy the
   rewrite instead" with a Copy button.
3. **Verify after writing.** After replacing, re-read; if the box doesn't contain the rewrite, restore nothing silently
   — show the Copy fallback and say "This site blocked the edit".
4. **Undo only if untouched.** Ctrl+Z/Undo restores the original only if the box still holds exactly the rewrite.
5. **Never** press Enter or click Send on the site.
6. **Privacy line** in the panel footer, small: "Sent only to <host of your API>" (host from settings). Options page:
   a "Clear key & settings" button.
7. **Reasoning effort** setting in options: Auto (omit) / Low (default) / Medium / High → `reasoningEffort` in the
   ChatConfig built in `background.ts` (`ChatConfig.reasoningEffort` already exists in `src/core/llm.ts`).

## UI polish

- Panel appears **above** the input box when there is room (chat boxes sit at the bottom of the screen), else below.
- Remove the empty toast bubble that is visible in the corner when no toast is active.
- Additions list: show `title_zh` (or `title` for English prompts) as a small tag, the addition sentence, and the
  source as a quiet link. Keyboard hints in Chinese and English depending on the prompt language.
- Follow system light/dark. Quiet, compact, not "AI-looking" (no purple gradients, no emoji). Max width ~520 px.
- Options page restyled to match.

## Tests

- Unit tests for pure helpers you add (composition state, draft-changed check, panel placement maths).
- Extend `tests/e2e/extension.e2e.mjs`: (a) user types more after trigger → Enter shows the copy fallback and does
  NOT overwrite; (b) while a composition is active, Enter does not accept (dispatch `compositionstart` on the target,
  press Enter, assert unchanged, then `compositionend`); (c) panel is above the textarea when the textarea is near the
  bottom of the viewport; (d) existing 9 checks still pass. Save screenshots to the folder passed as argv[2].

## Done when

`tools/qtests.cmd` and `tools/qe2e.cmd` both pass. Report: files changed, e2e check count, screenshots folder.
