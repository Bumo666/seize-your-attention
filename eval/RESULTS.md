# Eval results log

Every change to the system prompt or cards needs a before/after row here. Numbers are from the **dev** set unless
marked. All runs so far use Step-5 as rewriter, worker and judge (self-grading — treat as optimistic).

## 2026-12-07 · dev-v1 (baseline of v0.1)

Run: `eval/runs/2026-12-07-dev-v1/` · 30 real + 10 trivial · reasoning effort low.

| Metric | Value |
|---|---|
| Trivial left alone | 10/10 |
| B unchanged on real prompts | 13/30 |
| B vs A (as reported) | 8W/9T/12L, 43.1% [29.3, 58.6] |
| **B vs A, changed prompts only** (hand count) | **1W/6T/9L** |
| B vs C (strong baseline) | 15W/6T/6L, 66.7% [50.0, 81.5] |
| D (random cards) vs B | 9W/11T/8L, 51.8% [37.5, 66.1] |
| Length ratio median B / C | 2.38× / 4.67× |
| Rewrite latency median | 3.6 s |
| Mean cards used | 0.70 |

### Review (Claude)

Eval bugs:
1. When B == A, B's answer is a second sample of the same prompt; its "win/loss" vs A is pure sampling noise
   (7W/3T/3L on 13 identical prompts). Must reuse A's answer → automatic tie.
2. The intent judge counts every added sentence as an "other new goal", including quality criteria ("list title,
   authors, DOI", "don't fabricate citations"). M1 as measured is meaningless; narrow it to new deliverables,
   features, scope or decisions taken for the user.
3. Unfilled `[placeholders]` reach the worker, which then asks back instead of answering; in real use the person fills
   them before sending. Add a user-simulator step that fills placeholders for all variants.
4. Worker `maxTokens` 1200 truncates long answers and still yields empty replies on research prompts → raise.

Rewriter problems (real):
1. `anthropic.avoid-overengineering` is the most used card (6/30) and narrows chat answers ("only what's needed");
   the judge keeps preferring the fuller answer. The card fits agents editing an existing codebase, not one-off chat
   requests.
2. "Wait for my confirmation before …" and placeholders make the assistant ask instead of answer.
3. Cards barely used (0.70 per rewrite) and random cards do as well as selected ones → selection adds nothing yet.

Good news: B beats the strong generic rewrite (66.7%) while staying much shorter (2.4× vs 4.7×).

## 2026-12-08 · dev-v2 vs dev-v1-rerun (eval fixes applied to both)

Same fixed eval (identical prompts auto-tie, simulated user fills placeholders, narrow intent check, 3000-token
answers). `dev-v1-rerun` = old rewriter (commit 61cd59a), `dev-v2` = tuned rewriter (b66dc5b).

| Metric | old rewriter | tuned rewriter |
|---|---|---|
| Intent kept (B) | 80.0% [62.7, 90.5] | 80.0% [62.7, 90.5] |
| B unchanged on real prompts | 12/30 | 15/30 |
| **B vs A, non-identical** | 2W/7T/9L, 30.6% [16.7, 47.2] | 2W/4T/9L, 26.7% [10.0, 46.7] |
| B vs C (strong generic rewrite) | 62.1% [46.6, 77.6] | 60.3% [43.1, 75.9] |
| D (random cards) vs B, non-identical | 55.3% [36.8, 76.3] | 55.0% [37.5, 72.5] |
| Length ratio median B / C | 2.20× / 4.07× | 1.68× / 4.39× |

### Conclusion (Claude)

The tuning did not help. In one-shot chat, adding expert requirements makes answers **worse** than the original
prompt: judge reasons repeat "answer 1 gives an immediately actionable command, answer 2 is long and asks for more
information" (debugging 0/0/3 in both runs), "the extra validation query was not requested" (data-03). The assistant
has no code, data or tools in a chat box, so verification / root-cause / cross-check instructions have nothing to act
on. The cards were written for agents that can read code and run commands.

Caveat: Step-5 is rewriter, worker and judge (self-grading). The pattern is consistent across 30 prompts, so a second
judge is unlikely to reverse it, but it must be confirmed.

Owner decision (2026-12-08): pivot in two steps — (1) the extension asks for the missing information the person
knows but did not write ("elicit"), with cards deciding *what to ask*; (2) later, bring the cards to coding-agent
prompts where they can act. Second judge: a second OpenAI-compatible relay.

Note: the raw `results.jsonl` of `dev-v1-rerun` was lost when the temporary worktree was removed before copying
(Claude's mistake). The numbers above were read from its `summary.md` before removal. To reproduce: check out
`src/core/systemPrompt.ts` and the two cards from 61cd59a and run `--set dev`.

## 2026-12-08 · elicit-v1 (dev, eval v3: hidden context, two judges)

Elicitor/worker/person = Step-5 (effort low); judge 1 = Step-5 (self-grading), judge 2 = gpt-6.2-sol (relay).

| Comparison | Judge 1 (Step-5) | Judge 2 (gpt-6.2-sol) |
|---|---|---|
| **B (ask) vs A (original)** | 16W/6T/7L, **65.5%** [50.0, 79.3] | 16W/3T/11L, **58.3%** [41.7, 75.0] |
| B (with cards) vs C (no cards), non-identical | 42.9% [23.8, 61.9] | 40.5% [19.0, 61.9] |
| D (random cards) vs B, non-identical | 50.0% | 50.0% |
| O (all hidden facts) vs A | 100% | 100% |
| Gap closed (B vs A over O vs A) | 31.0% | 16.7% |

Judges agree on 72–79% of pairs. Questions: B 1.5/prompt, answerable 55.6%, key-fact hit 21.1% (C: 70.2%, 26.7%).
Trivial: 8/10 asked nothing. Latency median 3.9 s.

### Conclusion (Claude)

1. **Direction confirmed.** Asking reverses the rewrite result (26.7% → 58–66% vs the original), with an independent
   judge agreeing in direction. Not yet significant for judge 2 (CI includes 50%); holdout run needed before claims.
2. **Big headroom.** Knowing everything wins 30/30; asking recovers only 17–31% of that gap. Questions find just 21%
   of the key facts — they ask what an assistant could guess (database type) instead of what changes the answer
   (cancelled orders excluded, use-after-free while erasing in a loop).
3. **The cards do nothing here.** 0 of 45 questions carried a card id; no-card C is slightly better. The cards
   describe how an expert *works*, not what an expert *asks*. Next: give cards an intake side (what an expert needs
   to know for this kind of task), then re-run.

## 2026-12-09 · elicit-v1b — elicit-v1 corrected

Bug found in elicit-v1: when no question was answered, `compose()` still appended "。", so B ≠ A and 12 of 30
prompts were judged on two random samples of the same request (judge 1 scored that pure noise 6W/3T/3L). Fixed
(nothing answered → original byte-for-byte) and recomputed from the same cache.

| Comparison | Judge 1 (Step-5) | Judge 2 (gpt-6.2-sol) |
|---|---|---|
| B vs A, all 30 | 10/16/4, 60.0% [48.3, 71.7] | 10/12/8, 53.3% [38.3, 66.7] |
| B vs A, 18 changed | 66.7% [47.2, 83.3] | 55.6% [33.3, 77.8] |
| **B (work cards) vs C (no cards)** | **35.0%** [21.7, 48.3] | **36.7%** [23.3, 51.7] |
| D (random cards) vs B | 53.3% | 55.4% |
| Gap closed | 33.3% | 11.1% |

Corrected reading: asking helps a little (both judges above 50%, neither CI clear of it); **the work cards make
the questions worse** (no-card C beats B with both judges) — they pull questions toward process, not facts. This is
why elicit v2 replaces them with intake cards (`cards/intake/`, 53 cards distilled from pstack and Anthropic docs)
and adds interpretation divergence + an impact check (`docs/research/2026-12-09-*`).

## 2026-12-09 · elicit-v2 (dev) — intake cards + readings/impact prompt

| Comparison | Judge 1 (Step-5) | Judge 2 (gpt-6.2-sol) |
|---|---|---|
| B vs A, all 30 | 14/15/0, 74.1% [65.5, 82.8] | 17/11/2, 75.0% [63.3, 86.7] |
| B (intake cards) vs C (no cards) | 66.7% [51.7, 81.7] | 72.4% [56.9, 86.2] |
| A′ vs A (noise floor) | 48.3% [34.5, 62.1] | 60.0% [43.3, 76.7] |
| Gap closed | 70.0% | 71.4% |

Questions: B 1.77/prompt, answerable 71.7%, key-fact hit 33.3% (v1: 21.1%). Every B question carries an intake card id.
Latency median 6.6 s, p90 10.3 s (v1: 3.9 s).

Two problems found after the run (so these numbers are **not** final):
1. **Stale baseline.** A and O answers were reused from the 12-07 cache while B/C/A′ were generated on 12-09.
   Judge 2 prefers the fresh A′ over the cached A 60% of the time, so part of "B vs A" may be model drift.
2. **Dropped questions.** In 8 of 66 elicitor replies the model wrote final questions with the candidates' short
   key `q`; the parser required `question`, so those questions were silently dropped (fixed in 36dd6aa, aliases
   accepted). B was under-counted.

→ `elicit-v2c`: fresh run, no cache reuse, all variants answered in the same run, plus B vs A′.

## 2026-12-09 · elicit-v2c (dev) — fresh run, all variants answered together

Same prompt and cards as elicit-v2 plus the `q`/`draft` alias fix (36dd6aa). Nothing reused from older caches;
A, A′, B, C and O were all answered in this run. Ablation D off.

| Comparison | Judge 1 (Step-5) | Judge 2 (gpt-6.2-sol) |
|---|---|---|
| B vs A | 16/8/5, 69.0% [53.4, 82.8] | 15/8/6, 65.5% [50.0, 79.3] |
| B vs A′ (same-run answers) | 16/8/5, 69.0% [53.4, 82.8] | 14/9/5, 66.1% [51.8, 78.6] |
| B (intake cards) vs C (no cards) | 60.7% [44.6, 75.0] | 64.0% [46.0, 80.0] |
| A′ vs A (noise floor) | 50.0% [33.9, 64.3] | 55.8% [36.5, 73.1] |
| O vs A (oracle ceiling) | 100% | 95.8% |
| Gap closed (non-identical pairs) | 47.8% | 42.7% |

Questions: B 2.13/prompt, answerable 73.4%, key-fact hit 38.9%. 9/10 trivial prompts got zero questions.
Latency median 7.1 s, p90 9.2 s. Judges agree on 87% of B vs A pairs.
12 failed calls (judge 2 mostly timed out at 30 s on a slow relay); judge-2 timeout raised to 90 s for later runs.

### Conclusion (Claude)
- With a clean baseline the gain is smaller than v2 showed (74–75% → 66–69%), which confirms part of v2 was drift.
  It is still clearly above the noise floor (50–56%) and both judges agree; the CI lower bound touches 50% for judge 2.
- Intake cards help but the B-vs-C CIs include 50%: on dev alone "cards beat no cards" is suggestive, not proven.
- Config frozen here. Next: one holdout run with the same config (`--set holdout`); that is the number to quote.

## 2026-12-10 · elicit-v2-holdout — final, config frozen at v2c

30 real + 10 trivial holdout prompts, never used while tuning. No failed calls (judge-2 timeout 90 s).

| Comparison | Judge 1 (Step-5) | Judge 2 (gpt-6.2-sol) |
|---|---|---|
| B vs A | 16/10/4, 70.0% [56.7, 81.7] | 14/10/6, 63.3% [50.0, 76.7] |
| B vs A′ (same-run answers) | 16/8/6, 66.7% [53.3, 80.0] | 18/5/7, 68.3% [53.3, 81.7] |
| B (intake cards) vs C (no cards) | 14/5/11, 55.0% [38.3, 71.7] | 12/5/13, 48.3% [31.7, 65.0] |
| A′ vs A (noise floor) | 48.3% [36.7, 60.0] | 45.0% [28.3, 61.7] |
| O vs A (oracle) | 100% | 96.7% |
| Gap closed (non-identical) | 46.2% | 33.0% |

Questions: B 2.17/prompt, answerable 70.8%, key-fact hit 37.8%. 9/10 trivial prompts got zero questions. Latency median 6.6 s, p90 7.9 s.

### Conclusion (Claude)
- **Asking works.** B beats A on both judges, with the CI lower bound at or above 50% and the noise floor at 45–48%. B vs A′, both answered in the same run, gives the same picture (67–68%). These are the résumé numbers.
- **Cards do not add measurable value over model-only asking.** B vs C is 55% and 48%, with CIs centred on a tie. The dev hint (61–64%) did not replicate. The README says so explicitly, and the cards are kept for traceability (each question cites its checklist item), not as a quality claim.
- Next research question, if any: whether cards help on weaker elicitor models, or for the coding-agent prompts planned in step (2).

## 2026-12-10 · after the holdout: collapse guard (not a new score)

Post-holdout analysis ([analysis-2026-12-10-cards.md](analysis-2026-12-10-cards.md)) traced part of the tie to *collapse*: the card-guided call sometimes breaks its output format and asks nothing (9/90 calls vs 2/90 without cards), and every such prompt lost. `elicit` now retries once without cards when that happens. On a fresh elicitor-only pass over the 60 non-trivial prompts it fired once and rescued that prompt. The holdout numbers above are **not** updated: the holdout has been looked at now, so any new B-vs-C claim needs new prompts.
