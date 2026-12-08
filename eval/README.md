# Eval runner

Implements the measurement plan in [`../docs/eval.md`](../docs/eval.md). It compares four variants of each
prompt from [`prompts.jsonl`](./prompts.jsonl):

- **A** — the original prompt.
- **B (ours)** — the rewriter with the built cards (`dist/cards.json`).
- **C (strong baseline)** — the same rewriter model, no cards, a strong generic "improve this prompt" system prompt.
- **D (ablation)** — same constraints as B, but with a seeded random sample of the same number of cards (seed = prompt id).

A worker model answers A, B, C (and D); a judge model checks that B and C kept the intent and compares the
answers blind, in both orders (B vs A, B vs C, and D vs B). Before answering, a user-simulator call fills any
`[...]` placeholders in a variant with plausible values, and the worker answers that filled text. Variants that are
identical after trimming share one worker answer and are auto-tied (no judge call); the headline win rate is restricted
to the non-identical pairs.

Prompts are split by [`split.json`](./split.json) into `dev` (tune here) and `holdout` (final report only); trivial
prompts are in both.

## Quick start

```bash
npm run build:cards                 # writes dist/cards.json (variant B needs it)

export SYA_BASE_URL=... SYA_API_KEY=... SYA_MODEL=...                  # rewriter
export SYA_JUDGE_BASE_URL=... SYA_JUDGE_API_KEY=... SYA_JUDGE_MODEL=... # worker + judge

node scripts/eval.ts --label smoke --limit 5
node scripts/eval.ts --label full --set dev
node scripts/eval.ts --label final --set holdout      # final report only
```

Each `SYA_JUDGE_*` variable falls back to the matching `SYA_*` variable, so a single endpoint can run
everything. The runner prints which model is used for each role and the reasoning effort (never the keys) and warns
when the judge model equals the rewriter model (self-grading).

## Options

| Option | Meaning |
|---|---|
| `--label <name>` | Required. Results go to `eval/runs/<YYYY-MM-DD>-<name>/`. |
| `--set dev\|holdout\|all` | Which split set to run (default `dev`). `holdout` prints a loud reminder. |
| `--no-ablation` | Skip the random-card ablation D (saves cost). |
| `--limit <n>` | Only the first `n` prompts, for smoke runs. |
| `--concurrency <n>` | Prompts run in parallel (default 4). |
| `--ids a,b,c` | Only these prompt ids. |
| `--resume <run dir>` | Continue an existing run, skipping prompts already in `results.jsonl`. |
| `-h`, `--help` | Print usage. |

## Output

`eval/runs/<date>-<label>/` contains:

- `results.jsonl` — one line per prompt: variants, filled texts, answers, judge verdicts, timings and failures.
- `summary.md` — models, reasoning effort, set, limitations, counts, failures and metrics M1–M5 (with 95 % CIs),
  should-change-but-unchanged rates, identical auto-tie counts and the non-identical headline, plus most-used and
  never-used cards.
- `cache/` — one file per model call, so `--resume` does not pay for finished work twice.

Every model call is retried up to two times on transport errors or invalid JSON, and failures are recorded
in `results.jsonl` instead of aborting the run. An empty worker reply is retried once without `reasoningEffort`.

## Notes

- The runner needs network access to the configured endpoints; the unit tests do not (`tests/eval.test.ts`
  only exercises the pure logic in `scripts/eval-lib.ts`).
- Run `tools/qtests.cmd` for typecheck and unit tests.
