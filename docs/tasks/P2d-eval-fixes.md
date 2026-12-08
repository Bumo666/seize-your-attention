# Task P2d — Eval fixes after dev-v1

Read `eval/RESULTS.md` ("Eval bugs" 1–4), `scripts/eval.ts`, `scripts/eval-lib.ts`, `tests/eval.test.ts`.
**You may edit** only `scripts/eval.ts`, `scripts/eval-lib.ts`, `tests/eval.test.ts`, `eval/README.md`, `docs/eval.md`.
No network in tests, no installs. Shell: only `tools/qtests.cmd`. Another agent edits `extension/` — don't touch it.

1. **Identical variants share one answer.** Compare variant texts after trimming. If B == A, B's answer IS A's answer
   (no second worker call) and B vs A is recorded as `tie` with reason `"identical prompt"` and no judge call.
   Same rule for C vs A (if you compute it), B vs C, D vs B. Summary: add a line per comparison
   "n identical (auto-tie)" and also report the comparison restricted to **non-identical pairs**
   (W/T/L, ties-as-half rate, bootstrap CI) — that is the headline number.
2. **User simulator fills placeholders.** Before the worker answers ANY variant that contains `[...]` placeholders,
   call the judge model (temperature 0) once:
   system `"You are the person who wrote the ORIGINAL request. The REWRITE contains placeholders in [square brackets]. Replace each placeholder with the most typical, plausible value consistent with the original request, as that person would. Change nothing else. Reply with the filled text only."`,
   user = original + rewrite. Store `filledText` per variant in results; the worker answers `filledText`.
   Use the same filled text for identical variants. Cache like other calls.
3. **Narrow intent check.** New judge instruction: `other_new_goals` lists ONLY new deliverables, new features or
   scope, or decisions made on the person's behalf (e.g. choosing a library, format or tone they did not ask for).
   Do NOT list: quality criteria, ways of working, verification steps, asking for missing info, placeholders, or
   restatements of what they asked. Add `"quality_additions": [string]` for those, reported but not a failure.
   Keep `kept` / `added` as before.
4. **Worker budget.** Worker `maxTokens` 3000 (constant `WORKER_MAX_TOKENS`). If a worker reply comes back empty,
   retry once with `reasoningEffort` omitted before counting it as failed.
5. Tests for: identical-prompt auto-tie (no worker/judge calls via fake chat), non-identical headline metric,
   placeholder detection + filled text used by the worker, new intent JSON parsing (`quality_additions` optional).

Done when `tools/qtests.cmd` passes. Report files changed and test count. Do not git commit.
