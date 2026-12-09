# Task P6e2 — Wire intake cards into elicit mode

Read `docs/card-spec.md` ("Intake cards"), `src/core/types.ts` (`IntakeCard`, license `original` — already added),
`src/core/elicitPrompt.ts` (v2, hand-written: DO NOT edit; `buildElicitUserMessage(request, items: IntakeCard[])`).

**You may edit**: `scripts/build-cards.ts`, `scripts/build-extension.ts`, `src/core/select.ts`, `src/core/elicit.ts`,
`src/cli/sya.ts`, `scripts/eval-elicit.ts`, `scripts/eval-elicit-lib.ts` (only card loading/selection — not the
prompts, judges or metrics), `extension/src/background.ts`, `extension/src/elicitPanel.ts`, `extension/src/content.ts`
(only where card data is read), tests under `tests/` (not `tests/e2e/` fixtures except the cards they load).
**Do not edit** `src/core/elicitPrompt.ts`, `src/core/systemPrompt.ts`, `src/core/types.ts`, `cards/`, `eval/*.jsonl`.
Another agent is writing `cards/intake/*.yaml` right now — don't touch that folder. No installs, no network.
Shell: only `tools/qtests.cmd` and `tools/qe2e.cmd`.

1. `build-cards.ts`: cards under `cards/intake/` are intake cards. Validate: id `intake.<task_type>.<kebab>` = "intake."
   + file name; required `title`, `title_zh`, `source{name,url,license ∈ MIT|anthropic-paraphrase|original}`,
   `task_types` (1–3, fixed list), `ask`, `ask_zh`, `why`, `skip_when`, `weight` 1–3; unique ids. Work cards keep their
   current validation and must NOT pick up intake files. Write `dist/intake.json` next to `dist/cards.json` (an empty
   array is valid). Export `loadIntakeFromDir`.
2. `select.ts`: make `selectCards` generic over `{ id, task_types, weight }` so it works for both card kinds
   (same scoring).
3. `elicit.ts`: takes `IntakeCard[]` instead of `Card[]` (selection, `selectOverride`, `card_id` validation against the
   selected intake ids). The model reply now has `readings` and `candidates` before `questions`: parse only
   `questions` (ignore the rest; keep the tolerant JSON extraction). Expose the raw `readings` and `candidates` on the
   result as optional `debug` for the eval.
4. CLI: elicit mode loads `dist/intake.json` (`--intake <path>` to override); rewrite mode unchanged.
5. Eval v3: loads `dist/intake.json`; C = no intake cards, D = seeded random intake cards (same count as B's
   candidates); record `debug` (readings, candidates) per elicit in results.
6. Extension: build copies `dist/intake.json`; background loads it for ask mode (cards.json still for rewrite);
   the "why" line under a question shows the intake card's `title_zh`/`title` and source link, or 常识/common sense.
7. Tests: validator (good intake card, bad id, bad license, missing ask_zh, intake files not loaded as work cards),
   generic select, elicit with intake cards + extra JSON fields, CLI dry run still works with zero intake cards.

Done when `tools/qtests.cmd` and `tools/qe2e.cmd` pass. Report files and counts. Do not git commit.
