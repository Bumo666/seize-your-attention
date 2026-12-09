# Task P6e1 — Write the intake cards

Read `docs/card-spec.md` (section "Intake cards") and `docs/research/2026-12-09-intake-research.md`.

Write one YAML file per intake item into `cards/intake/` (create the folder). Only write files in `cards/intake/`.
Do not change anything else. Do not run git.

- Section 1 of the research (checklists per task type, ~55 items) → one card each. `task_types`: the section's type,
  plus up to 2 other types where the same question clearly applies (e.g. "what must stay unchanged" fits refactor and
  coding and agent). Merge true duplicates across sections into one card with several task_types.
- Section 3 (card-implied questions): add a card only when it is NOT already covered by a section-1 card.
- `id` = `intake.<first task_type>.<kebab-name>`, file name = id without `intake.` + `.yaml`
  (e.g. `cards/intake/debugging.moment-of-failure.yaml`).
- `source`: pick the most specific file/section named in the research "Src". URL for pstack files:
  `https://github.com/backnotprop/pstack/blob/main/<path>`; for Anthropic:
  `https://docs.claude.com/en/docs/build-with-claude/prompt-engineering/claude-prompting-best-practices` (BP),
  `https://docs.claude.com/en/docs/build-with-claude/prompt-engineering/overview` (OV),
  `https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents` (CE), with license
  `anthropic-paraphrase`. Items marked GP: license `original`, name `Seize Your Attention eval analysis`, url
  `https://github.com/Bumo666/seize-your-attention/blob/main/docs/research/2026-12-09-intake-research.md`.
- `ask` <= 15 English words, `ask_zh` <= 20 Chinese characters, natural Chinese (not a literal translation).
- `weight`: 3 when the research says it changes correctness/scope (must-keep rules, real input odd cases, moment of
  failure, working-vs-failing difference, audience/purpose for reading tasks); 2 usually; 1 for "ask last" items.
- Every Anthropic-sourced text must be in your own words (no 8+ consecutive words from the source).

Finish with a list: number of cards per task type.
