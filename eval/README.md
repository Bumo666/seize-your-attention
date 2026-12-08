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

## Elicit eval (v3)

`scripts/eval-elicit.ts` measures **elicit mode** (`docs/design-elicit.md`, "Eval v3") against hidden context. It is
separate from the v2 rewriter runner above; both share `scripts/eval-lib.ts` (cache, bootstrap CI, Wilson, pair
parsing, seeded sampling).

Each non-trivial prompt meets three to five **hidden facts** the person knows but did not write
([`hidden.jsonl`](./hidden.jsonl): `{"id", "hidden": [...], "key": [indices that change a good answer]}`). Five
variants are built:

- **A** — the original prompt.
- **B** — `elicit()` with the selected cards → simulated person answers → `compose()`.
- **C** — `elicit()` with **no cards** (`selectOverride: () => []`) → answers → `compose()`.
- **D** — `elicit()` with a **seeded random** card sample of the same size as B's candidates (seed = prompt id).
- **O** — oracle upper bound: the original plus every hidden fact, one sentence each.

For each question, a **simulated person** (worker model, temperature 0) sees the original, the hidden facts, the
question and its options, and returns `{"answer": string | null, "fact": number | null}`: an option or a short free
answer taken only from the hidden facts, or null when they do not cover it. `fact` is the 0-based hidden-fact index
used. The final prompt is `compose(original, questions, answers)`.

A **worker** answers A, B, C, D and O (`maxTokens = 3000`, empty reply retried once without `reasoningEffort`).
Identical final prompts (after trimming) share one worker answer and are auto-tied, as in v2.

**Judges** compare B vs A, B vs C, D vs B (unless `--no-ablation`) and O vs A in both orders, seeing the original
request, the hidden facts ("the person's real situation") and the two anonymous answers. Judge 1 is the worker model
(self-grading; the summary says so); judge 2 is `SYA_JUDGE_*` when `SYA_JUDGE_MODEL` is set, otherwise it falls back
to judge 1.

```bash
export SYA_BASE_URL=... SYA_API_KEY=... SYA_MODEL=...                  # elicitor
export SYA_WORKER_MODEL=...                                           # optional, worker/person/judge 1
export SYA_JUDGE_BASE_URL=... SYA_JUDGE_API_KEY=... SYA_JUDGE_MODEL=... # optional, judge 2

node scripts/eval-elicit.ts --label elicit-dev --set dev
node scripts/eval-elicit.ts --help
```

| Option | Meaning |
|---|---|
| `--label <name>` | Required. Results go to `eval/runs/<YYYY-MM-DD>-<name>/`. |
| `--set dev\|holdout\|all` | Which split set to run (default `dev`); `holdout` prints a reminder. |
| `--no-ablation` | Skip variant D (saves cost). |
| `--concurrency <n>` | Prompts in parallel (default 4). |
| `--ids a,b,c` | Only these prompt ids. |
| `--resume <run dir>` | Continue a run, skipping prompts already in `results.jsonl`. |
| `-h`, `--help` | Print usage. |

`summary.md` reports models, judges, set and reasoning effort; limitations (judge 1 self-grading); per judge the
W/T/L, ties-as-half win rate and paired bootstrap 95% CI for each comparison, the same rows on non-identical pairs,
**judge agreement** (share of prompts where both judges agree) and **gap closed**
`(winrate(B vs A) − 0.5) / (winrate(O vs A) − 0.5)` (skipped when the denominator ≤ 0.05); questions per prompt
(mean and 0/1/2/3 distribution), **answerable rate** and **key-fact hit rate** for B, C and D; trivial prompts with
zero questions; elicit-B latency (median/p90); and card usage (questions with a non-null card id, top cards).

`tests/eval-elicit.test.ts` covers only the pure logic (oracle composition, answer parsing, question/answerable and
key-fact metrics, gap-closed maths, two-judge agreement); it needs no network.

