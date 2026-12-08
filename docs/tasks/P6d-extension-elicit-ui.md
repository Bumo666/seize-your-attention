# Task P6d — Extension: question panel (elicit mode)

Read `docs/design-elicit.md`, `src/core/elicit.ts`, `src/core/compose.ts`, `extension/src/*`,
`tests/e2e/extension.e2e.mjs`. **Use the `beauty4ai` skill** (`E:\AI_Agent\Beauty4AI`, read-only) and keep the
existing Flexoki look.

**You may edit**: `extension/**`, `tests/editable.test.ts`, `tests/e2e/extension.e2e.mjs`.
**Do not edit** `src/`, `cards/`, `scripts/`, `eval/`. No installs. Shell: only `tools/qtests.cmd` and `tools/qe2e.cmd`.
Another agent edits `scripts/eval-elicit*` — don't touch it.

## Behaviour

1. Hotkey → background calls `elicit()` (not `rewrite()`) with the settings' config; `maxQuestions` 3.
2. Panel shows the person's original text (small, muted, read-only) and up to 3 questions. Each question: the
   question text, its options as one-click chips (single select; click again to unselect), and a small text field
   ("或者自己写…" / "or type…") that replaces the chip choice when filled. If a question has no options, show only
   the text field. Under each question, a quiet line: the motivating card's title + source link, or
   "常识 / common sense" when `card_id` is null.
3. A live preview at the bottom shows `compose(original, questions, answers)` as the person answers.
4. Keyboard: 1–4 picks an option of the focused question; Tab / Shift+Tab move between questions and fields
   (inside the panel, focus is trapped); **Ctrl+Enter** inserts the composed prompt (same safe write-back path as
   today: IME guard, revalidate, verify, copy fallback, undo); Esc closes. Plain Enter inside a text field must not
   insert (it would conflict with typing).
5. If `clear` is true: show "已经很清楚了，不需要补充" / "Already clear — nothing to add" for 2 s and close.
6. Settings: add "Mode: Ask (default) / Rewrite (classic)". Rewrite keeps today's behaviour unchanged.
7. Privacy line unchanged.

## Tests

- Unit: answer state (chip select/unselect, free text overrides chip, skip), preview = compose(...), keyboard map.
- e2e (fake model server returns elicit JSON when the system prompt contains "You help a person finish a request",
  otherwise the rewrite JSON): (a) panel shows 2 questions with chips; (b) click a chip + type in the other →
  preview updates; (c) Ctrl+Enter inserts original + both sentences, original text untouched as a prefix;
  (d) clear=true shows the "already clear" note and no change; (e) Rewrite mode still passes the old checks;
  (f) all safety checks still pass. Screenshots of the question panel light + dark.

Done when `tools/qtests.cmd` and `tools/qe2e.cmd` pass. Report files, e2e count, screenshot folder. Do not git commit.
