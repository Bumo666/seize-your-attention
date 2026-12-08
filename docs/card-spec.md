# Rule Card Spec (v0.1)

A rule card is one piece of expert know-how that the rewrite engine may inject into a user's rough prompt.
One card = one YAML file in `cards/<source>/<id>.yaml`. A build script later compiles all cards into `cards.json`
for the browser extension and the Windows client.

## Fields

```yaml
id: sharpen.outside-check          # <source-prefix>.<kebab-name>, unique, = file name
title: Ask for an outside check     # <= 8 words, English
title_zh: 要求外部验收方式            # 中文短标题
source:
  name: "pstack /sharpen"           # human-readable source
  url: "https://github.com/backnotprop/pstack/blob/main/skills/sharpen/SKILL.md"
  license: MIT                      # MIT | anthropic-paraphrase
task_types: [coding, research, writing]   # from the fixed list below, 1-4 items
when: >                             # English. The observable signal in the user's prompt that makes this card relevant.
  The prompt asks for a result but never says how to tell it is correct.
skip_when: >                        # English. When NOT to apply even if `when` matches (keeps simple prompts simple).
  Casual questions, one-line factual lookups, or the user already named a test.
add: >                              # English. ONE imperative sentence, ready to be woven into the user's prompt.
  Before finishing, show evidence the result is correct that does not rely on your own judgment (a test, a dataset check, a reproducible step).
add_zh: >                           # 同一句的中文版本
  完成前，给出不依赖你自己判断的正确性证据（测试、数据核对或可复现步骤）。
guard: >                            # English. Intent-preservation limit: what this card must never cause.
  Do not invent new features or change the goal to make it testable.
example:
  before: "帮我写个脚本把这些 CSV 合并"
  after: "帮我写个脚本把这些 CSV 合并。完成前，用两三个小样例文件跑一遍，给出合并后行数与原文件行数之和的核对。"
weight: 2                           # 1 = nice to have, 2 = usually helps, 3 = high impact
```

## Fixed task_types

`coding`, `debugging`, `refactor`, `research`, `data`, `writing`, `design`, `learning`, `agent`, `general`

## Rules for writing cards

1. **Deeper, not bigger.** A card adds a professional's angle, not more words or more features.
2. **Never decide for the user.** Product, taste and preference choices stay with the user; a card may ask the AI to
   *surface* such choices, never to make them.
3. **Own words for Anthropic material.** Anthropic docs are not open-licensed: paraphrase the idea, never copy a
   sentence (no run of 8+ consecutive words from the source). pstack is MIT: short quotes are allowed but still prefer
   own words.
4. **One idea per card.** If you need "and" to describe `add`, split it.
5. `example.before` is a realistic rough prompt (mix Chinese and English across cards); `example.after` keeps the
   user's wording and only weaves in the card's `add`.
