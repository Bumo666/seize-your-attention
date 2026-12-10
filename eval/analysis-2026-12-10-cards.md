# Cards vs no cards: where the tie comes from (post-holdout analysis, 2026-12-10)

Read-only analysis of saved runs by a Claude subagent. No model calls. Claude verified the code claims. Data: `elicit-v2-holdout` (30 real prompts) plus `elicit-v2c` (30 dev prompts, same frozen config), pooled n = 60. J1 = Step-5, J2 = gpt-6.2-sol. Win rate counts ties as half.

**Every call saw all 53 cards.** This is by design: the keyword classifier is right about half the time, so the model gets the whole checklist and picks (`rankAll` in `src/core/elicit.ts`). Ablation D (random cards) was off in the v2 runs, so *selection* was never tested. Only the model's choice of which card to cite was.

## By category (B = cards vs C = no cards, pooled)

| Category | J1 | J2 |
|---|---|---|
| debugging | 83% | 90% |
| research | 70% | 80% |
| refactor | 67% | 67% |
| design | 67% | 58% |
| coding | 60% | 67% |
| learning | 58% | 50% |
| agent | 50% | 50% |
| writing | 50% | 50% |
| data | 50% | 0% (0/0/4) |
| general | 25% | 33% |

Cards look useful where they encode real expert intake (exact error, hidden callers), and harmful for general and data prompts. Each cell has only 6 prompts, so this is a hypothesis to test on new prompts, not a result.

## What differs in the questions (holdout)

| | B (cards) | C (no cards) |
|---|---|---|
| Questions per prompt | 2.17 | 2.43 |
| Prompts with 0 questions | 2 | 0 |
| Answerable from hidden facts | 71% | 70% |
| Distinct key facts found | 32/90 | 32/90 |
| Generic OS/version/runtime questions | 5 | 5 |
| Malformed elicitor output (non-string readings) | 5 | 2 |
| Two-in-one questions (v2c + holdout, regex) | 23/129 | 2/142 |

- **Collapse.** On three prompts, the card-guided call returned 0 questions while the no-card call asked 2–3, and all three lost under both judges. Two of them had malformed output (a candidate object inside `readings`). Across all three runs, malformed output appeared in 9/90 card-guided calls vs 2/90 without cards. Leaving these three prompts out moves pooled B vs C from 58%/55% to 61%/59%.
- **Compound card questions.** Several cards have compound `ask` fields ("budget, location, deadline…"), so B asks two-in-one questions.
- **Anchoring options.** Card-shaped options pulled the simulated person toward wrong values. Examples: "Under $300" for a budget given in yuan; "job hunting" for an internal review.
- **Weak cards.** `general.situational-constraints` scored 33%/33% over 6 prompts, and `data.row-membership` scored 60%/33%. Strong cards: `debugging.exact-error` 100%/100%, `refactor.hidden-callers` 100%/100%, `coding.runtime-compatibility` 83%/86%.

## Noise

The per-prompt SD of the B-vs-C score is about 0.46. At 80% power, α = .05, detecting a true 60% needs about 166 prompts, 65% about 74, and 70% about 41.

## Recommendations and status

1. **Collapse guard. Done (2026-12-10).** When the card-guided reply is unusable (not JSON, no questions array, every question invalid, or non-string readings), retry once without cards. A deliberate "nothing to ask" is not retried. On a fresh pass over the 60 non-trivial prompts the guard fired once (data-04) and rescued it (2 questions); the three learning prompts with 0 questions were deliberate clear verdicts. Unit tests: `tests/elicit.test.ts`, "elicit collapse guard".
2. Category gating: cards for debugging, refactor and research; no cards for general and data. Needs new prompts, about 40 per arm.
3. Rewrite cards. Split compound `ask` fields, drop or narrow the two weak cards, and forbid options that introduce units or values absent from the request.
4. Turn ablation D back on, or cap the list at 8–10, to test whether selection matters at all.
