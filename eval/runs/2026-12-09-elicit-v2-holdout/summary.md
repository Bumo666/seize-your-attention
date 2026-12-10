# Eval run (v3 elicit): elicit-v2-holdout

- Date: 2026-12-09
- Eval set: holdout · ablation D off
- Prompts: 40 (30 real, 10 trivial)
- Elicitor model: step-5
- Worker model: step-5
- Simulated person model: step-5
- Judge 1 (worker): step-5
- Judge 2: gpt-6.2-sol
- Reasoning effort: elicitor low, worker low, judge 1 low, judge 2 low

## Limitations

- Judge 1 is the worker model, which produced every worker answer (self-grading): its verdicts may favour its own style. Judge 2 should be a different model family.
- This is a holdout run: only use it for a final report, never while tuning.

## Failures

None.

## Answer win rate — judge 1 (step-5)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 16/10/4 | 70.0% | [56.7%, 81.7%] | 30 | 0 |
| B vs C | 14/5/11 | 55.0% | [38.3%, 71.7%] | 30 | 0 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |
| A' vs A (noise: same prompt answered twice) | 6/17/7 | 48.3% | [36.7%, 60.0%] | 30 | 0 |
| B vs A' (same-run answers) | 16/8/6 | 66.7% | [53.3%, 80.0%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 16/6/4 | 73.1% | [57.7%, 86.5%] | 26 |
| B vs C | 14/5/11 | 55.0% | [38.3%, 71.7%] | 30 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |
| A' vs A (noise: same prompt answered twice) | 6/17/7 | 48.3% | [36.7%, 60.0%] | 30 |
| B vs A' (same-run answers) | 16/4/6 | 69.2% | [51.9%, 84.6%] | 26 |

Agreement with judge 2 (same outcome on judged pairs):
- B vs A: 19/26 (73.1%)
- B vs C: 23/30 (76.7%)
- O vs A: 28/30 (93.3%)
- A' vs A (noise: same prompt answered twice): 16/30 (53.3%)
- B vs A' (same-run answers): 20/26 (76.9%)

Gap closed (B vs A, non-identical): 46.2%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Answer win rate — judge 2 (gpt-6.2-sol)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 14/10/6 | 63.3% | [50.0%, 76.7%] | 30 | 0 |
| B vs C | 12/5/13 | 48.3% | [31.7%, 65.0%] | 30 | 0 |
| O vs A | 28/2/0 | 96.7% | [91.7%, 100.0%] | 30 | 0 |
| A' vs A (noise: same prompt answered twice) | 11/5/14 | 45.0% | [28.3%, 61.7%] | 30 | 0 |
| B vs A' (same-run answers) | 18/5/7 | 68.3% | [53.3%, 81.7%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 14/6/6 | 65.4% | [48.1%, 80.8%] | 26 |
| B vs C | 12/5/13 | 48.3% | [31.7%, 65.0%] | 30 |
| O vs A | 28/2/0 | 96.7% | [91.7%, 100.0%] | 30 |
| A' vs A (noise: same prompt answered twice) | 11/5/14 | 45.0% | [28.3%, 61.7%] | 30 |
| B vs A' (same-run answers) | 18/1/7 | 71.2% | [53.8%, 88.5%] | 26 |

Agreement with judge 1 (same outcome on judged pairs):
- B vs A: 19/26 (73.1%)
- B vs C: 23/30 (76.7%)
- O vs A: 28/30 (93.3%)
- A' vs A (noise: same prompt answered twice): 16/30 (53.3%)
- B vs A' (same-run answers): 20/26 (76.9%)

Gap closed (B vs A, non-identical): 33.0%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 96.7%.

## Questions per prompt

| Variant | Mean | 0 | 1 | 2 | 3+ | Asked | Answered | Answerable | Key-fact hit |
|---|---|---|---|---|---|---|---|---|---|
| B | 2.17 | 2 | 4 | 11 | 13 | 65 | 46 | 70.8% | 34/90 (37.8%) |
| C | 2.43 | 0 | 3 | 11 | 16 | 73 | 51 | 69.9% | 35/90 (38.9%) |

## Trivial prompts

9 / 10 with zero questions
- Asked a question anyway: trivial-06

## Latency (elicit B)

median 6571 ms, p90 7859 ms (n=30)

## Card usage (B questions)

63 of 65 questions carry a card id.

| Card | Questions |
|---|---|
| intake.coding.real-input | 7 |
| intake.writing.required-facts | 5 |
| intake.coding.must-stay-unchanged | 4 |
| intake.coding.runtime-compatibility | 4 |
| intake.general.situational-constraints | 4 |
| intake.coding.edge-case-rules | 3 |
| intake.research.scope-boundaries | 3 |
| intake.writing.medium-constraints | 3 |
| intake.data.row-membership | 2 |
| intake.debugging.exact-error | 2 |
