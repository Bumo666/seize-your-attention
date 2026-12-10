# Eval run (v3 elicit): elicit-v2c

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

- coding-01: judge 2 O vs A: model call failed after 3 attempts: Model endpoint returned HTTP 400: {"error":{"message":"请求被拒绝","type":"invalid_request_error","param":"","code":null}}
- coding-02: judge 1 B vs C: model call failed after 3 attempts: reply was not valid JSON
- coding-03: judge 2 A' vs A: model call failed after 3 attempts: Model request timed out after 30000 ms
- debugging-05: judge 2 B vs C: model call failed after 3 attempts: Model request timed out after 30000 ms
- research-02: judge 2 A' vs A: model call failed after 3 attempts: Model endpoint returned HTTP 400: {"error":{"message":"请求被拒绝","type":"invalid_request_error","param":"","code":null}}
- research-03: answer B: model call failed after 3 attempts: Model returned an empty response; judge 2 O vs A: model call failed after 3 attempts: Model request timed out after 30000 ms
- data-01: judge 2 B vs C: model call failed after 3 attempts: Model request timed out after 30000 ms; judge 2 O vs A: model call failed after 3 attempts: Model request timed out after 30000 ms; judge 2 A' vs A: model call failed after 3 attempts: Model request timed out after 30000 ms
- data-02: judge 2 O vs A: model call failed after 3 attempts: Model request timed out after 30000 ms; judge 2 A' vs A: model call failed after 3 attempts: Model request timed out after 30000 ms; judge 2 B vs A': model call failed after 3 attempts: Model request timed out after 30000 ms
- data-03: judge 2 B vs C: model call failed after 3 attempts: Model request timed out after 30000 ms; judge 2 O vs A: model call failed after 3 attempts: Model request timed out after 30000 ms
- writing-01: judge 2 B vs C: model call failed after 3 attempts: Model request timed out after 30000 ms; judge 2 O vs A: model call failed after 3 attempts: Model request timed out after 30000 ms
- writing-03: judge 1 A' vs A: model call failed after 3 attempts: reply was not valid JSON
- general-01: judge 1 A' vs A: model call failed after 3 attempts: reply was not valid JSON

## Answer win rate — judge 1 (step-5)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 16/8/5 | 69.0% | [53.4%, 82.8%] | 29 | 0 |
| B vs C | 13/8/7 | 60.7% | [44.6%, 75.0%] | 28 | 1 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 | 0 |
| A' vs A (noise: same prompt answered twice) | 9/10/9 | 50.0% | [33.9%, 64.3%] | 28 | 2 |
| B vs A' (same-run answers) | 16/8/5 | 69.0% | [53.4%, 82.8%] | 29 | 0 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 16/2/5 | 73.9% | [56.5%, 89.1%] | 23 |
| B vs C | 13/5/7 | 62.0% | [44.0%, 78.0%] | 25 |
| O vs A | 30/0/0 | 100.0% | [100.0%, 100.0%] | 30 |
| A' vs A (noise: same prompt answered twice) | 9/10/9 | 50.0% | [33.9%, 64.3%] | 28 |
| B vs A' (same-run answers) | 16/2/5 | 73.9% | [56.5%, 89.1%] | 23 |

Agreement with judge 2 (same outcome on judged pairs):
- B vs A: 20/23 (87.0%)
- B vs C: 15/21 (71.4%)
- O vs A: 23/24 (95.8%)
- A' vs A (noise: same prompt answered twice): 14/24 (58.3%)
- B vs A' (same-run answers): 19/22 (86.4%)

Gap closed (B vs A, non-identical): 47.8%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 100.0%.

## Answer win rate — judge 2 (gpt-6.2-sol)

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

| Comparison | W/T/L | Win rate | 95% CI | n | errors |
|---|---|---|---|---|---|
| B vs A | 15/8/6 | 65.5% | [50.0%, 79.3%] | 29 | 0 |
| B vs C | 14/4/7 | 64.0% | [46.0%, 80.0%] | 25 | 4 |
| O vs A | 23/0/1 | 95.8% | [87.5%, 100.0%] | 24 | 6 |
| A' vs A (noise: same prompt answered twice) | 13/3/10 | 55.8% | [36.5%, 73.1%] | 26 | 4 |
| B vs A' (same-run answers) | 14/9/5 | 66.1% | [51.8%, 78.6%] | 28 | 1 |

Non-identical pairs only:

| Comparison | W/T/L | Win rate | 95% CI | n |
|---|---|---|---|---|
| B vs A | 15/2/6 | 69.6% | [52.2%, 87.0%] | 23 |
| B vs C | 14/1/7 | 65.9% | [45.5%, 84.1%] | 22 |
| O vs A | 23/0/1 | 95.8% | [87.5%, 100.0%] | 24 |
| A' vs A (noise: same prompt answered twice) | 13/3/10 | 55.8% | [36.5%, 73.1%] | 26 |
| B vs A' (same-run answers) | 14/3/5 | 70.5% | [52.3%, 86.4%] | 22 |

Agreement with judge 1 (same outcome on judged pairs):
- B vs A: 20/23 (87.0%)
- B vs C: 15/21 (71.4%)
- O vs A: 23/24 (95.8%)
- A' vs A (noise: same prompt answered twice): 14/24 (58.3%)
- B vs A' (same-run answers): 19/22 (86.4%)

Gap closed (B vs A, non-identical): 42.7%
- (win rate B vs A − 0.5) / (win rate O vs A − 0.5); O vs A win rate 95.8%.

## Questions per prompt

| Variant | Mean | 0 | 1 | 2 | 3+ | Asked | Answered | Answerable | Key-fact hit |
|---|---|---|---|---|---|---|---|---|---|
| B | 2.13 | 4 | 1 | 12 | 13 | 64 | 47 | 73.4% | 35/90 (38.9%) |
| C | 2.30 | 3 | 2 | 8 | 17 | 69 | 46 | 66.7% | 37/90 (41.1%) |

## Trivial prompts

9 / 10 with zero questions
- Asked a question anyway: trivial-06

## Latency (elicit B)

median 7102 ms, p90 9244 ms (n=30)

## Card usage (B questions)

64 of 64 questions carry a card id.

| Card | Questions |
|---|---|
| intake.general.situational-constraints | 6 |
| intake.coding.must-stay-unchanged | 5 |
| intake.coding.real-input | 5 |
| intake.research.decision-purpose | 5 |
| intake.writing.required-facts | 5 |
| intake.coding.runtime-compatibility | 3 |
| intake.data.row-membership | 3 |
| intake.design.user-context | 3 |
| intake.refactor.change-appetite | 3 |
| intake.research.scope-boundaries | 3 |
