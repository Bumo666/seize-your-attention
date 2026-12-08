# Task P6b — Elicit engine + CLI

Read `docs/design-elicit.md` (section "Engine contract"), `src/core/elicitPrompt.ts` (hand-written, DO NOT edit),
`src/core/rewrite.ts` (reuse its patterns: classify → selectCards → chat → tolerant JSON parse).

**You may edit/create**: `src/core/elicit.ts`, `src/core/compose.ts`, `src/core/types.ts` (add types only),
`src/cli/sya.ts`, `tests/elicit.test.ts`, `tests/compose.test.ts`.
**Do not edit** `src/core/elicitPrompt.ts`, `src/core/systemPrompt.ts`, `src/core/rewrite.ts`, `cards/`, `extension/`,
`scripts/`, `eval/`. No installs, no network in tests. Shell: only `tools/qtests.cmd`.

1. `src/core/elicit.ts` — `elicit(text, cards, config, opts?)` per the contract. `opts`: `chat` (injectable),
   `candidates` (default 10), `maxQuestions` (default 3), `signal`, `selectOverride?: (cards, types) => Card[]` (the eval
   will use it for random cards). Trivial input → `{ clear: true, questions: [], skipped: "trivial" }` with no model
   call. No candidate cards → still call the model with an empty card list (questions can come from common sense).
   Validate each question: non-empty `question`; `options` array of non-empty strings (0–4, drop extras);
   `sentence` contains `{answer}` exactly once (else drop the question); `card_id` must be null or one of the
   selected ids (else set to null); ids re-numbered q1..qn; at most `maxQuestions`. Broken JSON →
   `{ clear: true, questions: [], error }`. `clear` = no valid questions.
2. `src/core/compose.ts` — `compose(original, questions, answers: Record<string, string>)`: pure, per the contract.
   Full stop added only if the original ends without `。！？.!?…`; use "。" when the original contains CJK, else ".".
   Join added sentences with no extra space for CJK and a single space otherwise. Trim each answer; empty answer =
   unanswered. Never modify the original's characters (only trailing whitespace trimmed).
3. CLI: `sya` gets a mode flag: `--mode elicit` (new default) or `--mode rewrite` (old). Elicit mode prints the
   questions with numbered options; if stdin is a TTY, ask interactively (number = option, text = free answer,
   empty = skip) and print the composed prompt; otherwise (piped / `--json`) print the questions JSON. `--dry` as
   before.
4. Tests: compose (CJK/Latin punctuation, skip unanswered, `{answer}` filled, original untouched incl. internal
   spaces, empty answers), elicit with fake chat (trivial → no call; validation rules above; fenced/wrapped JSON;
   unknown card_id → null; max questions; selectOverride used).

Done when `tools/qtests.cmd` passes. Report files and test count. Do not git commit.
