# Eval run (v3 elicit): elicit-v2

- Date: 2026-12-09
- Eval set: dev · ablation D off
- Prompts: 40 (30 real, 10 trivial)
- Elicitor model: step-5
- Worker model: step-5
- Simulated person model: step-5
- Judge 1 (worker): step-5
- Judge 2: gpt-6.2-sol
- Reasoning effort: elicitor low, worker low, judge 1 low, judge 2 low

## Limitations

- Judge 1 is the worker model, which produced every worker answer (self-grading): its verdicts may favour its own style. Judge 2 should be a different model family.

## Failures

- coding-03: judge 2 B vs C: model call failed after 3 attempts: Model request timed out after 30000 ms
- data-01: judge 1 A' vs A: model call failed after 3 attempts: reply was not valid JSON
- design-01: judge 1 B vs A: model call failed after 3 attempts: reply was not valid JSON

## Answer win rate — judge 1 (step-5)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 14/15/0 | 74.1% | [65.5%, 82.8%] | 29 | 1 |
| B vs C | 17/6/7 | 66.7% | [51.7%, 81.7%] | 30 | 0 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |
| A' vs A (noise: same prompt answered twice) | 7/14/8 | 48.3% | [34.5%, 62.1%] | 29 | 1 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 14/6/0 | 85.0% | [72.5%, 95.0%] | 20 |
| B vs C | 17/3/7 | 68.5% | [51.9%, 85.2%] | 27 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |
| A' vs A (noise: same prompt answered twice) | 7/14/8 | 48.3% | [34.5%, 62.1%] | 29 |

Agreement with judge 2 (same outcome on judged pairs):
- B vs A: 15/20 (75.0%)
- B vs C: 22/26 (84.6%)
- O vs A: 30/30 (100.0%)
- A' vs A (noise: same prompt answered twice): 18/29 (62.1%)

Gap closed (B vs A, non-identical): 70.0%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Answer win rate — judge 2 (gpt-6.2-sol)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 17/11/2 | 75.0% | [63.3%, 86.7%] | 30 | 0 |
| B vs C | 19/4/6 | 72.4% | [56.9%, 86.2%] | 29 | 1 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |
| A' vs A (noise: same prompt answered twice) | 16/4/10 | 60.0% | [43.3%, 76.7%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 17/2/2 | 85.7% | [71.4%, 97.6%] | 21 |
| B vs C | 19/1/6 | 75.0% | [57.7%, 90.4%] | 26 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |
| A' vs A (noise: same prompt answered twice) | 16/4/10 | 60.0% | [43.3%, 76.7%] | 30 |

Agreement with judge 1 (same outcome on judged pairs):
- B vs A: 15/20 (75.0%)
- B vs C: 22/26 (84.6%)
- O vs A: 30/30 (100.0%)
- A' vs A (noise: same prompt answered twice): 18/29 (62.1%)

Gap closed (B vs A, non-identical): 71.4%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Questions per prompt

| Variant | Mean | 0 | 1 | 2 | 3+ | Asked | Answered | Answerable | Key-fact hit |
|---|---|---|---|---|---|---|---|---|---|
| B | 1.77 | 5 | 7 | 8 | 10 | 53 | 38 | 71.7% | 30/90 (33.3%) |
| C | 2.20 | 2 | 5 | 8 | 15 | 66 | 42 | 63.6% | 33/90 (36.7%) |

## Trivial prompts

8 / 10 with zero questions
- Asked a question anyway: trivial-06, trivial-09

## Latency (elicit B)

median 6577 ms, p90 10296 ms (n=30)

## Card usage (B questions)

53 of 53 questions carry a card id.

| Card | Questions |
|---|---|
| intake.general.situational-constraints | 6 |
| intake.writing.required-facts | 5 |
| intake.coding.must-stay-unchanged | 4 |
| intake.coding.runtime-compatibility | 4 |
| intake.data.output-format | 3 |
| intake.data.row-membership | 3 |
| intake.coding.real-input | 2 |
| intake.learning.sticking-point | 2 |
| intake.refactor.change-appetite | 2 |
| intake.refactor.hidden-callers | 2 |
