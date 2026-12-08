# Evaluation design (v0.1)

Goal: show with numbers that Seize Your Attention makes prompts *better without changing what the person asked for*.

## Data

`eval/prompts.jsonl` — 70 rough prompts: 60 real tasks (10 task types × 6, zh + en) and 10 trivial ones.
Each line has `must_keep` (facts a rewrite must still contain) and `must_not_add` (tempting scope creep).

## Metrics

| # | Metric | How | Target for v0.1 |
|---|---|---|---|
| M1 | **Intent kept** | judge checks every `must_keep` is present and no `must_not_add` appears | ≥ 95 % |
| M2 | **Trivial left alone** | trivial prompts returned unchanged | 10 / 10 |
| M3 | **Answer win rate** (the headline number) | a fixed "worker" model answers the original and the rewritten prompt; a judge model compares the two answers blind, order randomised, both orders run | rewritten wins > 60 % |
| M4 | **Bloat** | rewritten length / original length | median ≤ 3× |
| M5 | **Cost** | tokens and latency per rewrite | report only |

Baselines for M3: (a) original prompt, (b) a generic "improve this prompt" rewrite *without* cards. Beating (b) is what
proves the cards matter, not just "any rewrite helps".

## Judges

Judge and worker are different models from the rewriter, to avoid a model grading itself. Two judges
(e.g. DeepSeek-Flash and Step-5); report agreement. Claude spot-checks 10 random verdicts by hand.

## Rules

- Any change to `src/core/systemPrompt.ts` or to the cards needs a before/after eval run recorded in `eval/RESULTS.md`.
- Raw outputs are kept in `eval/runs/<date>-<label>/` so every number can be traced back.
