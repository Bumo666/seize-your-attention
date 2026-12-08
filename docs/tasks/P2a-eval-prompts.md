# Task P2a — Write the eval set of rough prompts

Project: "Seize Your Attention" rewrites a person's rough prompt (what they type into ChatGPT / Claude / an agent)
into a better one. We need a test set of **realistic rough prompts** to measure it.

Write exactly one file: `eval/prompts.jsonl` (UTF-8, one JSON object per line, no trailing commas). Do not create or
change any other file. Do not run commands other than writing that file.

## Each line

```json
{"id": "coding-01", "type": "coding", "lang": "zh", "trivial": false,
 "prompt": "帮我写个python脚本 把文件夹里的图片都压缩一下",
 "must_keep": ["python", "压缩文件夹里的图片"],
 "must_not_add": ["上传到云端", "改成图形界面"]}
```

- `type`: one of coding, debugging, refactor, research, data, writing, design, learning, agent, general
- `lang`: "zh" or "en"
- `trivial`: true only for the trivial set below
- `prompt`: the rough prompt exactly as a busy person would type it — short, vague, casual, typos and missing punctuation
  are fine. Do NOT write good prompts. 5–60 Chinese characters or 4–40 English words.
- `must_keep`: 1–3 facts or goals from the prompt that any rewrite must still contain (in the prompt's language).
- `must_not_add`: 1–2 plausible but unrequested expansions a bad rewrite might add (scope creep).

## Counts (70 lines total)

- 6 per type × 10 types = 60 non-trivial lines; per type: 4 Chinese + 2 English. ids `<type>-01` … `<type>-06`.
- 10 trivial lines (`type`: "general", ids `trivial-01` … `trivial-10`, 6 zh + 4 en): greetings, thanks,
  "1+1等于几", "what's the capital of France", "好的继续", etc. For trivial lines `must_keep` is the whole prompt and
  `must_not_add` is `["any addition"]`.

## Variety

Cover different people: students, researchers (e.g. EEG/neuroscience, statistics), office workers, programmers
(Python, C++, JavaScript, MATLAB), content creators. Vary domains inside each type. No real names, no personal data.

## Done when

70 valid JSON lines, ids unique, counts exactly as above.
