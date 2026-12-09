# Task P8 — Improve the keyword task classifier (dev-only tuning)

Read `src/core/classify.ts`, `tests/classify*.test.ts`, `eval/prompts.jsonl` (each row has `type` and `trivial`),
`eval/split.json` (`dev` / `holdout` id lists).

The classifier's top-1 type is right on only 28/60 non-trivial prompts. Improve it with better keyword rules
(colloquial Chinese and English signals: e.g. 崩/没反应/不对/卡住/越界/KeyError-style `\w+Error`, "fails",
"not working" for debugging; 拆/抽成/合并重复/改成参数/clean up/turn into for refactor; 公众号/邮件/口播/总结/文案
for writing; 海报/图标/排版/布局/ppt/slides/poster for design; 帮我整理/找出/汇总成表/比较/排个行程 for agent; …).

Rules:
- **Tune only on the dev ids.** Never read holdout prompts while tuning. Report top-1 accuracy on dev before/after
  and on holdout after (holdout only measured once at the end).
- Keep it a small, readable keyword table; no ML, no new dependencies. Keep `trivial` detection behaviour.
- Add `scripts/classify-accuracy.ts` printing dev and holdout top-1 accuracy and the misses (`node scripts/classify-accuracy.ts`).
- Add unit tests for the new signals (generic sentences, not copies of eval prompts).

**You may edit**: `src/core/classify.ts`, `scripts/classify-accuracy.ts`, `tests/classify*.test.ts`.
Do not edit anything else. No installs, no network. Shell: only `tools/qtests.cmd`.
Done when `tools/qtests.cmd` passes. Report the three accuracy numbers. Do not git commit.
