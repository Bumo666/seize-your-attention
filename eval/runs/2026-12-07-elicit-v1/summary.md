# Eval run (v3 elicit): elicit-v1

- Date: 2026-12-07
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

- writing-01: judge 1 B vs A: model call failed after 3 attempts: reply was not valid JSON
- agent-01: judge 1 D vs B: model call failed after 3 attempts: Unterminated string in JSON at position 100 (line 1 column 101)

## Answer win rate — judge 1 (step-5)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 16/6/7 | 65.5% | [50.0%, 79.3%] | 29 | 1 |
| B vs C | 7/13/10 | 45.0% | [31.7%, 58.3%] | 30 | 0 |
| D vs B | 7/15/7 | 50.0% | [37.9%, 62.1%] | 29 | 1 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 16/6/7 | 65.5% | [50.0%, 79.3%] | 29 |
| B vs C | 7/4/10 | 42.9% | [23.8%, 61.9%] | 21 |
| D vs B | 7/5/7 | 50.0% | [28.9%, 68.4%] | 19 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |

Agreement with judge 2 (same outcome on judged pairs):
- B vs A: 21/29 (72.4%)
- B vs C: 16/21 (76.2%)
- D vs B: 15/19 (78.9%)
- O vs A: 30/30 (100.0%)

Gap closed (B vs A, non-identical): 31.0%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Answer win rate — judge 2 (gpt-6.2-sol)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 16/3/11 | 58.3% | [41.7%, 75.0%] | 30 | 0 |
| B vs C | 8/10/12 | 43.3% | [28.3%, 58.3%] | 30 | 0 |
| D vs B | 9/12/9 | 50.0% | [36.7%, 63.3%] | 30 | 0 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 16/3/11 | 58.3% | [41.7%, 75.0%] | 30 |
| B vs C | 8/1/12 | 40.5% | [19.0%, 61.9%] | 21 |
| D vs B | 9/2/9 | 50.0% | [27.5%, 70.0%] | 20 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |

Agreement with judge 1 (same outcome on judged pairs):
- B vs A: 21/29 (72.4%)
- B vs C: 16/21 (76.2%)
- D vs B: 15/19 (78.9%)
- O vs A: 30/30 (100.0%)

Gap closed (B vs A, non-identical): 16.7%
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

median 3939 ms, p90 4739 ms (n=30)

## Card usage (B questions)

0 of 45 questions carry a card id.

None.
