# Task P2b — Eval runner

Read `docs/eval.md` (the design), `eval/prompts.jsonl` (70 test prompts), `src/core/rewrite.ts`, `src/core/llm.ts`.

**You may edit**: new files `scripts/eval.ts`, `scripts/eval-lib.ts`, `tests/eval.test.ts`, `eval/README.md`;
and in `src/core/llm.ts` ONLY add an optional `maxTokens` to `ChatConfig` (sent as `max_tokens` when set).
**Do not edit** anything else in `src/core/`, `cards/`, `extension/`, `docs/`, `eval/prompts.jsonl`.
No network calls in tests. No package installs. Shell: only `tools/qtests.cmd`.

## What `node scripts/eval.ts` does

Options: `--label <name>` (required), `--limit <n>` (first n prompts, for smoke runs), `--concurrency <n>` (default 4),
`--ids a,b,c` (only these ids), `--resume <run dir>`.
Config from env: rewriter = `SYA_BASE_URL/SYA_API_KEY/SYA_MODEL`; worker and judge =
`SYA_JUDGE_BASE_URL/SYA_JUDGE_API_KEY/SYA_JUDGE_MODEL`, each falling back to the SYA_ value. Print which models are
used (never the keys) and warn when judge model == rewriter model ("self-grading").

Per prompt:

1. **Variants**
   - `A` original prompt.
   - `B` ours: `rewrite(prompt, cards)` with `dist/cards.json`.
   - `C` baseline: same rewriter model, no cards, system prompt
     `"Improve this prompt so an AI assistant gives a better result. Keep the person's goal and every detail. Same language. Reply with the improved prompt only."`
2. **Trivial prompts** (`trivial: true`): only run B; record whether B is unchanged (exact string match after trim).
   Skip steps 3–5.
3. **Intent check** for B and C (judge model, temperature 0): give original, rewrite, `must_keep`, `must_not_add`;
   ask for JSON `{"kept": [bool per must_keep], "added": [bool per must_not_add], "other_new_goals": [string]}`.
   Intent kept = all kept true, all added false, other_new_goals empty.
4. **Answers**: worker model answers A, B and C (temperature 0.3, `maxTokens` 1200). Worker system prompt:
   `"Answer the request. If it contains placeholders in [square brackets], assume reasonable values and say so in one line."`
5. **Pairwise judge** (temperature 0): B vs A, and B vs C. Each pair judged twice with positions swapped.
   Judge sees the ORIGINAL request only (not the rewrites), plus "Answer 1" and "Answer 2", and returns JSON
   `{"winner": "1" | "2" | "tie", "reason": "<one sentence>"}`. Judging criterion: which answer better serves what the
   person actually asked for — correctness, usefulness, fit to their constraints; longer is not better.
   Combine the two orders: win only if B wins both, loss only if B loses both, else tie.

Robustness: retry each model call up to 2 times on error/invalid JSON; record failures instead of crashing.
Cache every model call result in the run dir so `--resume` skips finished work.

## Output: `eval/runs/<YYYY-MM-DD>-<label>/`

- `results.jsonl`: one line per prompt with all variants, answers, verdicts, timings (ms), token usage if returned.
- `summary.md`:
  - models used; counts; failures
  - **M1 intent kept** B vs C (%); list of B failures with ids
  - **M2 trivial left alone** (x/10)
  - **M3 win/tie/loss** B vs A and B vs C, overall and per task type (table)
  - **M4 length ratio** median and p90 for B and C
  - **M5** median and p90 rewrite latency for B; mean number of cards used
  - "Most-used cards" top 10 and "never used" cards

Put the pure logic (combining verdicts, metrics, parsing judge JSON, summary rendering) in `scripts/eval-lib.ts`
and unit-test it in `tests/eval.test.ts` with fake data.

## Done when

`tools/qtests.cmd` passes; `node scripts/eval.ts --help` prints usage. The lead will run the real eval.
