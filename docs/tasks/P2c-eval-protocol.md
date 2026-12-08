# Task P2c — Eval protocol v2 (fair baseline, ablation, split, confidence intervals)

Read `docs/eval.md`, `docs/research/2026-12-08-review.md` (decision #2), `scripts/eval.ts`, `scripts/eval-lib.ts`,
`tests/eval.test.ts`, `eval/prompts.jsonl`.

**You may edit**: `scripts/eval.ts`, `scripts/eval-lib.ts`, `tests/eval.test.ts`, `eval/README.md`, `docs/eval.md`,
new file `eval/split.json`. **Do not edit** `src/`, `cards/`, `extension/`, `eval/prompts.jsonl`.
No network in tests, no installs. Shell: only `tools/qtests.cmd`. Another agent works in `extension/` — don't touch it.

## Changes

1. **Split.** Create `eval/split.json`: `{"dev": [...ids], "holdout": [...ids]}`. All 10 trivial ids go to BOTH sets.
   Of the 60 non-trivial: per task type, ids 01–03 → dev, 04–06 → holdout, EXCEPT these must be in dev because they
   were already used while tuning: `coding-01`, `writing-02`, `research-01`, `debugging-05` (swap with that type's
   lowest dev id moved to holdout, so each type stays 3/3). New option `--set dev|holdout|all` (default `dev`).
   Running `--set holdout` prints a loud reminder: "Holdout: only run for a final report, never while tuning."
2. **Strong baseline C.** Replace the baseline system prompt with:
   `"You improve a request someone is about to send to an AI assistant. Keep their goal, scope and every detail they gave; never add new goals or decide matters of taste for them. Add only what would clearly help an expert do this exact task well. If the request is already clear or is casual chat, return it unchanged. Same language. Reply with the improved request only."`
3. **Ablation D: random cards.** Same `rewrite()` but the candidate cards are a seeded random sample of the same
   size as B's candidates (seed = prompt id). Implement by passing a `selectCards` override — if `rewrite()` has no
   hook, build the call yourself with `buildSystemPrompt` / `buildUserMessage` from `src/core/systemPrompt.ts` and
   the same JSON parsing as `rewrite()` (copy the small parsing logic into eval-lib; do not edit src/).
   Answer D with the worker and judge **D vs B** (both orders) in addition to B vs A and B vs C.
   Option `--no-ablation` skips D (saves cost).
4. **Should-change-but-unchanged.** For non-trivial prompts, report the share where B returned unchanged (and same for C).
5. **Confidence intervals.** For every win/tie/loss comparison report win rate with ties counted as half, plus a
   paired bootstrap 95% CI resampling prompts (2000 resamples, fixed seed). The unit is the prompt, never the
   individual judge call. Same for intent-kept rate (Wilson interval is fine there).
6. **Reasoning effort.** Config already supports `reasoningEffort` via env `SYA_REASONING_EFFORT` /
   `SYA_JUDGE_REASONING_EFFORT`; print it in the header and write it into `summary.md`.
7. **Header warning** stays when judge == rewriter model; also write it at the top of `summary.md` under "Limitations".
8. Update `docs/eval.md` to describe v2 (sets, A/B/C/D, metrics, CIs, limitations).

## Tests

Unit-test: split loading/validation (every id exists, no overlap except trivial, 3/3 per type), seeded random card
sampling is deterministic, bootstrap CI on a known small example (e.g. all wins → [1,1]; half wins → contains 0.5),
ties-as-half win rate, should-change-but-unchanged metric.

## Done when

`tools/qtests.cmd` passes. Report files changed and test count.
