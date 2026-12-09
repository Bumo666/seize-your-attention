# Task P9 — Fix the extension review findings

Read `docs/reviews/2026-12-09-extension-review.md` (findings with file:line, scenario and suggested fix) and the
files it names. Fix **H1, H2, M1–M6, L1, L2, L4, L5**. L3, L6, L7, L8: fix only if small and safe; list what you
skipped and why.

Key requirements:
- H1: password/email/tel/url/number/hidden inputs and anything with `autocomplete` containing `password` or
  `cc-` are never targets (not even as the remembered last box); the panel's own fields are never targets (M2).
- H2: ask mode appends to the end of a rich editor as a new text run/paragraph without touching existing nodes;
  the existing content (formatting, links, code) must be byte-identical afterwards. Rewrite mode keeps today's
  behaviour.
- M6: the API key never reaches content scripts; only background reads it.
- M4: our undo restores the exact pre-insert content and a second Ctrl+Z does not bring the insert back (or leave
  undo to the browser when we can — explain your choice).
- M3: "Test connection" uses the same request builder as real calls.
- L4: ignore untrusted events (`event.isTrusted === false`) for panel actions; closed shadow root if feasible.
- L5: Esc / closing the panel aborts the in-flight model request.

**You may edit**: `extension/**`, `tests/editable.test.ts`, `tests/mock.test.ts`, new `tests/*.test.ts` for the
extension, `tests/e2e/extension.e2e.mjs`. **Do not edit** `src/`, `scripts/`, `eval/`, `cards/`. No installs, no
network. Shell: only `tools/qtests.cmd`, `tools/qe2e.cmd`.

Tests: add unit + e2e coverage for each fixed finding (password field refused; contenteditable with bold/link/code
keeps its exact innerHTML prefix after ask insert; hotkey inside panel answer field ignored; failed verification
restores; key absent from content script messages; untrusted click ignored; Esc aborts request — fake server sees
the abort).

Done when `tools/qtests.cmd` and `tools/qe2e.cmd` pass. Report per finding: fixed / skipped + reason, files, counts.
Do not git commit.
