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
