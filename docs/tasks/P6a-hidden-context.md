# Task P6a — Hidden context for the eval set

Read `docs/design-elicit.md` (section "Eval v3") and `eval/prompts.jsonl`.
Write exactly one new file: `eval/hidden.jsonl`. Do not change any other file. Do not run git.

For each of the 60 NON-trivial prompts in `eval/prompts.jsonl` write one line:

```json
{"id": "data-03", "hidden": ["数据库是 MySQL 8", "订单表叫 orders，字段 order_date、region、amount、status", "已取消的订单（status='cancelled'）不算销售额", "要看 2026 年全年"], "key": [0, 2]}
```

- `hidden`: 3–5 short facts the person knows but did NOT write in the prompt. Same language as the prompt.
  Concrete and realistic (versions, sizes, names, audience, deadline, what they tried, constraints, preferences).
  Never contradict the prompt or repeat what it already says.
- `key`: indices (0-based) of the 2–3 facts that most change what a good answer looks like — a reader who knows them
  would write a clearly different answer than one who doesn't.
- Mix in facts a good assistant would plausibly ask about AND facts it would not think to ask about.
- No real people's names or personal data.

Exactly 60 lines, ids matching the non-trivial ids of `eval/prompts.jsonl`, valid JSON per line.
