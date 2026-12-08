# Evaluation design (v2)

Goal: show with numbers that Seize Your Attention makes prompts *better without changing what the person asked for*,
and that the **cards** — not just "any rewrite" — are what help.

## Data and dev / holdout split

`eval/prompts.jsonl` — 70 rough prompts: 60 real tasks (10 task types × 6, zh + en) and 10 trivial ones.
Each line has `must_keep` (facts a rewrite must still contain) and `must_not_add` (tempting scope creep).

`eval/split.json` divides them into two sets (`{"dev": [...ids], "holdout": [...ids]}`):

- **dev** — tune prompts and card rules here while iterating.
- **holdout** — untouched during tuning; only used for a final report.
- All 10 trivial ids are in **both** sets.
- Of the 60 non-trivial prompts, each task type puts ids 01–03 in dev and 04–06 in holdout, except the four ids that
  were already used while tuning (`coding-01`, `writing-02`, `research-01`, `debugging-05`) which stay in dev; every
  type stays 3/3. (`debugging-05` swaps `debugging-01` out to holdout.)

`scripts/eval.ts --set dev|holdout|all` selects a set (default `dev`); `--set holdout` prints a loud reminder that a
holdout run is for a final report only, never for tuning. The split is validated on every run: unknown ids, duplicate
ids, non-trivial overlap between the sets, and any type that is not 3/3 are fatal.

## Variants

| Variant | What it is |
|---|---|
| **A** | the original prompt. |
| **B (ours)** | the rewriter with the built cards (`dist/cards.json`), candidate cards picked by `selectCards`. |
| **C (strong baseline)** | the same rewriter model with a strong generic "improve this prompt" system prompt: keep goal, scope and every detail; add only clearly helpful parts; return unchanged when already clear or casual chat. Beating C is what proves the cards matter, not just "any rewrite helps". |
| **D (ablation)** | same rewriting constraints as B, but the candidate cards are a **seeded random sample** of the same size as B's candidates (seed = prompt id). D isolates card *selection*: if B does not beat D, the smart pick is not doing work. `--no-ablation` skips D to save cost. |

A worker model answers A, B, C and D; a judge model compares the answers blind, in both orders. The comparisons are
**B vs A**, **B vs C**, and (unless `--no-ablation`) **D vs B**.

Before the worker answers any variant that still contains `[...]` placeholders, a **user simulator** call (judge
model, temperature 0) fills each placeholder with the most plausible value for the person who wrote the original
request; the worker answers that filled text, which is stored per variant as `filledText`. Identical variants reuse
one fill.

Variant texts are compared after trimming: if two variants are identical, they **share one worker answer**, the
comparison is recorded as a tie with reason `identical prompt` and **no judge call**. This removes the sampling noise
of asking the same prompt twice. The summary reports how many pairs were identical per comparison and then restricts
the headline win rate (W/T/L, ties-as-half rate, bootstrap CI) to the **non-identical pairs**.

The worker gets `maxTokens = 3000` (`WORKER_MAX_TOKENS`); if a reply comes back empty it is retried once with
`reasoningEffort` omitted before being counted as failed.

## Metrics

| # | Metric | How | Target |
|---|---|---|---|
| M1 | **Intent kept** | judge checks every `must_keep` is present and no `must_not_add` / new goal appears; rate reported with a Wilson 95 % interval. **New goals** means new deliverables, features, scope or decisions taken for the person; quality criteria and ways of working go to `quality_additions`, which is reported but never fails intent | ≥ 95 % |
| M2 | **Trivial left alone** | trivial prompts returned unchanged by B | 10 / 10 |
| M3 | **Answer win rate** (headline) | worker answers each variant; judge compares blind in both orders; B "wins" only if it wins both, "loses" only if it loses both, otherwise tie. Identical variants are auto-tied and excluded from the headline; the headline is the **non-identical pairs** only | B vs C > 60 % |
| — | **Should-change but unchanged** | share of non-trivial prompts where B (or C) returned the original unchanged | report only |
| M4 | **Bloat** | rewritten length / original length | median ≤ 3× |
| M5 | **Cost** | tokens and latency per rewrite | report only |

### Win rate and confidence intervals

Win rate is reported **with ties counted as half**: `(win + 0.5·tie) / n`. Every win/tie/loss comparison also reports a
**paired bootstrap 95 % CI** (2000 resamples, fixed seed) of the per-prompt mean (`win = 1`, `tie = 0.5`, `loss = 0`).
Identical variants are auto-tied and then removed from the **non-identical** line, which is the headline number — otherwise
the same prompt's two samples would dominate the result. The resampling unit is the **prompt**, never the individual judge
call — running both orders is one prompt's datapoint, so correlated judge calls cannot fake a narrow interval. Intent-kept
rate uses a Wilson interval.

## Reasoning effort

The rewriter and the worker/judge support reasoning models through `SYA_REASONING_EFFORT` and
`SYA_JUDGE_REASONING_EFFORT` (the latter falls back to the former). The runner prints the effort in its header and
writes it into `summary.md`, so every run is self-describing.

## Judges

Judge and worker should be different models from the rewriter to avoid a model grading itself. If the judge model
equals the rewriter model the runner still runs but warns loudly in the header and at the top of `summary.md` under
"Limitations". Ideal: two judges from different families; report agreement, and hand-check a random sample of verdicts.

## Limitations

- **Self-grading**: with a single endpoint for rewriter and judge, verdicts may favour the rewriter's own style. The
  header and `summary.md` say so explicitly; treat the numbers as an upper bound until a different-family judge is used.
- **Synthetic prompts**: the prompt set is small and hand-written, so intervals are wide and may not generalise.
- **Holdout runs** are for the final report only; tuning on them leaks the test set.
- The bootstrap CI is conditional on the observed sample; it does not cover for a biased judge or a bad prompt set.

## Rules

- Any change to `src/core/systemPrompt.ts` or to the cards needs a before/after eval run recorded in `eval/RESULTS.md`.
- Tune on the **dev** set only; never look at the holdout set while changing cards or the system prompt.
- Raw outputs are kept in `eval/runs/<date>-<label>/` so every number can be traced back.
