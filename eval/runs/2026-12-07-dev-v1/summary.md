# Eval run: dev-v1

- Date: 2026-12-07
- Eval set: dev · random-card ablation D on
- Prompts: 40 (30 real, 10 trivial)
- Rewriter model: step-5
- Worker model: step-5
- Judge model: step-5
- Reasoning effort: rewriter low, judge low

## Limitations

- Judge model equals rewriter model (self-grading): verdicts may favour the rewriter's own style. Use a different-family judge before trusting the numbers.

## Failures

- research-01: answer C: model call failed after 3 attempts: Model returned an empty response; answer D: model call failed after 3 attempts: Model returned an empty response
- research-02: answer C: model call failed after 3 attempts: Model returned an empty response
- research-03: answer B: model call failed after 3 attempts: Model returned an empty response; answer C: model call failed after 3 attempts: Model returned an empty response

## M1 Intent kept

| Variant | Kept | Checked | Rate | 95% CI (Wilson) |
|---|---|---|---|---|
| B (ours) | 13 | 30 | 43.3% | [27.4%, 60.8%] |
| C (baseline) | 2 | 30 | 6.7% | [1.8%, 21.3%] |

- B intent failures: coding-01, coding-02, coding-03, debugging-02, debugging-03, debugging-05, refactor-01, refactor-02, refactor-03, research-01, research-03, data-03, writing-01, writing-02, design-01, design-02, agent-03
- C intent failures: coding-01, coding-02, coding-03, debugging-02, debugging-03, debugging-05, refactor-01, refactor-02, refactor-03, research-01, research-02, research-03, data-01, data-02, data-03, writing-01, writing-02, writing-03, design-01, design-02, design-03, learning-01, agent-01, agent-02, agent-03, general-01, general-02, general-03

## M2 Trivial left alone

10 / 10

## Should-change but unchanged

Share of non-trivial prompts where the variant returned the original unchanged.

- B (ours): 13 / 30 (43.3%): research-02, data-01, data-02, writing-03, design-03, learning-01, learning-02, learning-03, agent-01, agent-02, general-01, general-02, general-03
- C (baseline): 0 / 30 (0.0%)

## M3 Answer win rate

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

B vs A: 8 win / 9 tie / 12 loss — win rate 43.1% (ties as half), 95% CI [29.3%, 58.6%], n=29, 0 error(s)
B vs C: 15 win / 6 tie / 6 loss — win rate 66.7% (ties as half), 95% CI [50.0%, 81.5%], n=27, 0 error(s)
D vs B: 9 win / 11 tie / 8 loss — win rate 51.8% (ties as half), 95% CI [37.5%, 66.1%], n=28, 0 error(s)

| Task type | B vs A (W/T/L) | B vs C (W/T/L) | D vs B (W/T/L) |
|---|---|---|---|
| agent | 2/1/0 | 2/1/0 | 0/1/2 |
| coding | 0/0/3 | 2/0/1 | 2/0/1 |
| data | 1/1/1 | 0/2/1 | 0/2/1 |
| debugging | 0/1/2 | 1/0/2 | 2/0/1 |
| design | 1/0/2 | 1/0/2 | 2/1/0 |
| general | 1/1/1 | 2/1/0 | 0/2/1 |
| learning | 0/1/2 | 2/1/0 | 2/1/0 |
| refactor | 1/2/0 | 2/1/0 | 0/2/1 |
| research | 1/1/0 | 0/0/0 | 0/0/1 |
| writing | 1/1/1 | 3/0/0 | 1/2/0 |

## M4 Length ratio

| Variant | Median | p90 | n |
|---|---|---|---|
| B (ours) | 2.38× | 4.92× | 30 |
| C (baseline) | 4.67× | 10.46× | 30 |

## M5 Cost

- Rewrite latency B: median 3571 ms, p90 5702 ms (n=30)
- Mean cards used: 0.70

## Cards

### Most used (top 10)

| Card | Uses |
|---|---|
| anthropic.avoid-overengineering | 6 |
| anthropic.give-the-why | 3 |
| anthropic.cross-verify-sources | 2 |
| anthropic.investigate-before-answering | 2 |
| anthropic.confirm-irreversible-actions | 1 |
| anthropic.distinctive-visual-design | 1 |
| anthropic.generalize-beyond-test-cases | 1 |
| anthropic.self-check-before-finishing | 1 |
| pstack.exhaust-design-space | 1 |
| pstack.fix-root-causes | 1 |

### Never used

- anthropic.clean-up-scratch-files
- anthropic.commit-to-one-approach
- anthropic.competing-hypotheses
- anthropic.define-success-criteria
- anthropic.ground-in-quotes
- anthropic.illustrate-with-diverse-examples
- anthropic.load-context-just-in-time
- anthropic.parallelize-independent-lookups
- anthropic.persist-progress-notes
- anthropic.plain-text-math
- anthropic.prose-over-bullet-lists
- anthropic.recommend-before-editing
- anthropic.reflect-after-tool-results
- anthropic.role-perspective
- anthropic.skip-preamble
- anthropic.summarize-tool-actions
- pstack.architect-sketch-two-shapes
- pstack.attack-the-premise
- pstack.benchmark-vet-the-number
- pstack.blast-radius-prove-safety-fact
- pstack.boundary-discipline
- pstack.build-the-lever
- pstack.diataxis-single-doc-mode
- pstack.direct-reader-sentences
- pstack.foundational-data-shape-first
- pstack.laziness-smallest-diff
- pstack.make-operations-idempotent
- pstack.reframe-expert-vocabulary
- pstack.restate-goal-first
- pstack.sequence-verifiable-units
- pstack.sharpen-outside-check
- pstack.sharpen-prototype-empirical-forks
- pstack.sharpen-rawest-material
- pstack.subtract-before-you-add
- pstack.tdd-failing-test-first
- pstack.test-observable-behavior
