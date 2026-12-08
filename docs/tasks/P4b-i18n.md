# Task P4b — Consistent Chinese / English UI

Files you may edit: `extension/src/panelText.ts`, `extension/src/content.ts`, `extension/src/options.html`,
`extension/src/options.ts`, `extension/src/background.ts` (only its user-facing error strings), `tests/editable.test.ts`.
Do not edit anything else. Do not run git.

Problems:
1. In a Chinese panel some lines are still English: the privacy line "Sent only to <host>", the missing-key message
   "No usable API key. Add one in Settings.", and possibly other error strings from `background.ts` /
   `panelModel.ts`. Every user-visible string in the panel must come from `panelText.ts` in the prompt's language
   (zh or en, as `panelText.ts` already detects). Chinese wording: plain, short, e.g. "只发送到 <host>",
   "还没有可用的 API 密钥，请到设置里填写。" Error messages coming from the network layer may keep their technical
   detail but get a translated lead sentence.
2. The options page is English only. Make it bilingual by browser language: `navigator.language` starting with "zh"
   → Chinese, else English. Put both string tables in `options.ts`; `options.html` gets ids/data attributes only.
   Chinese labels: 接口地址（Base URL）, API 密钥, 模型, 最多使用的卡片数, 推理强度（自动 / 低 / 中 / 高）,
   保存, 测试连接, 清除密钥和设置; intro: "使用你自己的 API 密钥。密钥只保存在这台电脑的浏览器里（chrome.storage.local），不同步，只发往下方的接口地址。"
3. Add unit tests in `tests/editable.test.ts` asserting: zh panel strings contain no ASCII letters except the host,
   model or product name; every key in the zh table exists in the en table and vice versa.

Check: run `E:/AI_Agent/SeizeYourAttention/tools/qtests.cmd` and `E:/AI_Agent/SeizeYourAttention/tools/qe2e.cmd`;
both must pass (update e2e text expectations only if they assert the exact old English strings). Report files changed.
