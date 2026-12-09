# Eval run (v3 elicit): elicit-v1b

- Date: 2026-12-09
- Eval set: dev · random-card ablation D on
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

- coding-01: judge 2 D vs B: model call failed after 3 attempts: Model request timed out after 30000 ms
- research-03: judge 2 D vs B: model call failed after 3 attempts: Model request timed out after 30000 ms

## Answer win rate — judge 1 (step-5)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 10/16/4 | 60.0% | [48.3%, 71.7%] | 30 | 0 |
| B vs C | 5/11/14 | 35.0% | [21.7%, 48.3%] | 30 | 0 |
| D vs B | 9/14/7 | 53.3% | [40.0%, 66.7%] | 30 | 0 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 10/4/4 | 66.7% | [47.2%, 83.3%] | 18 |
| B vs C | 5/2/14 | 28.6% | [11.9%, 47.6%] | 21 |
| D vs B | 9/4/7 | 55.0% | [35.0%, 75.0%] | 20 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |

Agreement with judge 2 (same outcome on judged pairs):
- B vs A: 12/18 (66.7%)
- B vs C: 16/21 (76.2%)
- D vs B: 14/18 (77.8%)
- O vs A: 30/30 (100.0%)

Gap closed (B vs A, non-identical): 33.3%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Answer win rate — judge 2 (gpt-6.2-sol)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 10/12/8 | 53.3% | [38.3%, 66.7%] | 30 | 0 |
| B vs C | 5/12/13 | 36.7% | [23.3%, 51.7%] | 30 | 0 |
| D vs B | 9/13/6 | 55.4% | [41.1%, 67.9%] | 28 | 2 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 10/0/8 | 55.6% | [33.3%, 77.8%] | 18 |
| B vs C | 5/3/13 | 31.0% | [14.3%, 50.0%] | 21 |
| D vs B | 9/3/6 | 58.3% | [36.1%, 77.8%] | 18 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |

Agreement with judge 1 (same outcome on judged pairs):
- B vs A: 12/18 (66.7%)
- B vs C: 16/21 (76.2%)
- D vs B: 14/18 (77.8%)
- O vs A: 30/30 (100.0%)

Gap closed (B vs A, non-identical): 11.1%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Questions per prompt

| Variant | Mean | 0 | 1 | 2 | 3+ | Asked | Answered | Answerable | Key-fact hit |
|---|---|---|---|---|---|---|---|---|---|
| B | 1.50 | 8 | 2 | 17 | 3 | 45 | 25 | 55.6% | 19/90 (21.1%) |
| C | 1.57 | 8 | 5 | 9 | 8 | 47 | 33 | 70.2% | 24/90 (26.7%) |
| D | 1.60 | 7 | 3 | 15 | 5 | 48 | 33 | 68.8% | 23/90 (25.6%) |

## Trivial prompts

8 / 10 with zero questions
- Asked a question anyway: trivial-06, trivial-09

## Latency (elicit B)

median 1 ms, p90 1 ms (n=30)

## Card usage (B questions)

0 of 45 questions carry a card id.

None.
