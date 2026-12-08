# Task P0 — Distill rule cards

You are working in the project folder of "Seize Your Attention", an open-source tool that rewrites a user's rough
prompt into a better one by injecting expert know-how stored as "rule cards".

**You cannot run shell commands in this session. Only read and write files.** Do not access anything outside this
project folder and do not use the network.

## Read

1. `docs/card-spec.md` — the exact card format and writing rules. Follow it strictly.
2. Anthropic sources (copyrighted — paraphrase only, rule 3 of the spec):
   - `sources/anthropic/claude-prompting-best-practices.md`
     (url: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
   - `sources/anthropic/overview.md`
     (url: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview)
   - `sources/anthropic/context-engineering.txt`
     (url: https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
3. pstack sources (MIT, url base https://github.com/backnotprop/pstack/blob/main/):
   - `sources/pstack/skills/sharpen/SKILL.md`, `reframe`, `in-your-own-words`, `architect`, `tdd`,
     `technical-writing`, `unslop`, `blast-radius`, `benchmark-checklist`
   - every `sources/pstack/skills/principle-*/SKILL.md`

## Write

- **40 to 50 cards** in `cards/anthropic/*.yaml` and `cards/pstack/*.yaml` (roughly half each).
  Use id prefixes `anthropic.` and `pstack.` (e.g. `pstack.sharpen-outside-check`, `anthropic.give-the-why`).
- Cover all ten task_types; every type must appear on at least 3 cards. Include several cards useful for non-coding
  work (research, writing, learning, data).
- Skip ideas that only matter to someone building an API product (e.g. prefill, API parameters, token budgets) —
  our users are people typing into a chat box or an agent like Claude Code.
- `cards/INDEX.md`: a table with columns id | title_zh | task_types | weight | source, one row per card, sorted by id.

## Done when

- Every card has every field from the spec, valid YAML (quote strings that contain `:` or `#`).
- File name equals `<id>.yaml`.
- No Anthropic sentence copied (rule 3).
- INDEX.md row count equals card count.
