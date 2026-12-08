# Task P6c — Eval v3 for elicit mode (hidden context, two judges)

Read `docs/design-elicit.md` ("Eval v3"), `eval/hidden.jsonl`, `eval/split.json`, `src/core/elicit.ts`,
`src/core/compose.ts`, `scripts/eval.ts`, `scripts/eval-lib.ts`.

**You may create/edit**: `scripts/eval-elicit.ts`, `scripts/eval-elicit-lib.ts`, `tests/eval-elicit.test.ts`,
`eval/README.md`, `docs/eval.md` (add a "v3 — elicit" section). Reuse helpers from `scripts/eval-lib.ts` by
importing them (bootstrap CI, Wilson, cache, arg parsing patterns); do not break the existing v2 runner.
**Do not edit** `src/`, `cards/`, `extension/`, `eval/*.jsonl`, `eval/split.json`. No network in tests. Shell: only
`tools/qtests.cmd`. Another agent edits `extension/` — don't touch it.

## Runner `node scripts/eval-elicit.ts --label <name> [--set dev|holdout|all] [--concurrency n] [--ids ...] [--no-ablation] [--resume dir]`

Models (env, keys never printed):
- elicitor = `SYA_BASE_URL/SYA_API_KEY/SYA_MODEL` (+ `SYA_REASONING_EFFORT`)
- worker = same as elicitor unless `SYA_WORKER_*` set
- simulated person = worker model
- judges: judge 1 = worker model; judge 2 = `SYA_JUDGE_BASE_URL/SYA_JUDGE_API_KEY/SYA_JUDGE_MODEL` if set (+
  `SYA_JUDGE_REASONING_EFFORT`). Print the list of judges.

Per non-trivial prompt (trivial prompts: only run B's elicit and record question count; must be 0):
1. Variants: A original; B `elicit()` with selected cards; C `elicit()` with `selectOverride: () => []`;
   D `elicit()` with seeded random cards (same count as B's candidates, seed = prompt id); O = original + all hidden
   facts appended as sentences (oracle).
2. For B/C/D: for each question, simulated person (temperature 0) gets original, hidden facts, question, options →
   JSON `{"answer": string | null}`: an option or a short free answer taken ONLY from the hidden facts; null if the
   facts don't cover it. Then `compose()`. Record per question: answered?, which hidden fact index it used (ask for
   `"fact": number | null` too).
3. Identical final prompts share one worker answer (auto-tie), as in v2.
4. Worker answers A, B, C, D, O (maxTokens 3000, same empty-reply retry as v2).
5. Each judge compares, both orders: B vs A, B vs C, D vs B (unless `--no-ablation`), O vs A. Judge system prompt:
   `"You judge which of two answers better serves a person. You see their request and their real situation (facts they know but may not have written). Prefer the answer that fits their real situation and actually solves their problem; longer is not better. Reply JSON only: {\"winner\": \"1\" | \"2\" | \"tie\", \"reason\": \"<one sentence>\"}"`.
   Combine orders like v2.

## Summary `eval/runs/<date>-<label>/summary.md`

- models, judges, set, effort; Limitations (self-grading for judge 1)
- per judge: W/T/L, ties-as-half win rate + paired bootstrap 95% CI for B vs A, B vs C, D vs B, O vs A;
  non-identical-only rows; **judge agreement** (share of prompts where both judges give the same outcome)
- **gap closed**: per judge, (winrate(B vs A) − 0.5) / (winrate(O vs A) − 0.5), with a note when the denominator ≤ 0.05
- questions per prompt (mean, distribution 0/1/2/3) for B, C, D; **answerable rate** (answered / asked) and
  **key-fact hit rate** (questions that retrieved a `key` fact / all key facts) for B, C, D
- trivial: x/10 with zero questions
- latency median/p90 of elicit B; card usage (questions with non-null card_id, top cards)

Unit-test the pure parts (oracle composition, answer parsing, key-fact hit rate, gap-closed maths, two-judge
agreement) with fake data. Done when `tools/qtests.cmd` passes and `node scripts/eval-elicit.ts --help` works.
Report files and test count. Do not git commit.
