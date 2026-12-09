# Seize Your Attention

> 按下快捷键，把你随手写的一句话，补全成“高手会这样写”的 AI 提示词。
> 名字致敬 *Attention Is All You Need*。

状态：**规划中（2026-12-07 立项）**，等主人回答“待定问题”后开工。

## 一句话定位

不是提示词模板库，也不是“把提示词写长”。它像一位懂行的同事：你说“帮我重构这个项目”，
它补上专家才会想到的东西（先分析耦合、保持接口兼容、分步验证），但**不改你的目标、不替你做决定、不自动发送**。

## 市场现状（2026-12-07 调研）

同类插件已经不少：PromptWise（MIT，ChatGPT/Claude/Gemini 内联建议）、AI-Prompt-enhancer（Tab 接受）、
AI Prompt Refinement、MetaPrompt 等。**“按键改写”本身不新**，所以差异化放在下面三点：

1. **有出处的专家知识**：改写依据是一张张“规则卡”，提炼自 Anthropic 官方提示词指南和 poteto（土豆姐）的 pstack；
   每条补充都能显示“为什么加、出自哪张卡”。
2. **意图守恒**：有专门的检查，发现改写偷偷扩大需求、换了目标就打回。简单的话保持简单。
3. **可量化的效果评测**：自带一套评测集，给出“优化前 vs 优化后”的分数和“意图偏离率”。
   这是写进简历最有分量的部分——别人只说“更好”，我们有数据。

## 语料与许可

| 来源 | 许可 | 用法 |
|---|---|---|
| pstack（poteto / Lauren Tan，`cursor/plugins` 与镜像 `backnotprop/pstack`） | MIT | 可引用、可改写，保留版权声明和链接 |
| Anthropic 官方提示词指南、Context Engineering 文章 | 版权归 Anthropic，无开源许可 | **只用自己的话提炼要点 + 附原文链接**，不复制原文 |
| 小小东 pstack 中文教程站 | MIT | 作为中文解读参考，同样注明出处 |

## 工作原理（第一版）

```
选中/输入框里的文字
   │  按快捷键
   ▼
① 判断任务类型（写代码 / 修 bug / 科研 / 写文案 / 闲聊…；简单话直接跳过）
② 从规则卡库挑 3–6 张相关的卡
③ 调大模型改写（带“意图守恒”约束）
④ 显示：改写结果 + 每处补充的理由和出处
⑤ 回车接受 / Esc 放弃 / Ctrl+Z 撤销
```

规则卡长这样（示意）：

```yaml
id: sharpen.outside-check
来源: pstack /sharpen（MIT） https://github.com/backnotprop/pstack
适用: [编码, 科研, 文档]
何时补: 任务没有说明“怎样算做对了”
补什么: 要求给出一个外部可检验的验收方式（测试、数据对照、可复现步骤）
不要做: 不替用户选择产品方向或个人偏好
```

模型接入：**自带 Key（BYOK）**，兼容 OpenAI 格式的接口即可（DeepSeek、通义、OpenAI、本地 Ollama 都能接）。
不逆向任何订阅网页接口。

## 路线图

| 阶段 | 内容 | 验收标准 |
|---|---|---|
| P0 规则卡库 | 读完两类语料，提炼 30–50 张规则卡 + 出处 | 每张卡都有来源链接；Claude 抽查 |
| P1 改写引擎 | 命令行版：输入一句话 → 输出改写 + 理由 | 单元测试通过；10 条样例人工看过 |
| P2 评测集 | 60 条“粗糙提示词”+ 打分脚本 + 意图偏离检查 | 出一张前后对比表 |
| P3 快捷键外壳 | 见待定问题 1 | 主人在真实输入框里按键能用 |
| P4 开源发布 | GitHub、MIT、演示 GIF、英文 README | 主人批准后公开 |

## 团队分工（现在 Codex 额度不多，按“省着用”排）

| 角色 | 负责 |
|---|---|
| Claude | 规划、设计规则卡格式和改写提示词、验收、向主人汇报 |
| Gemini 4 Carbon（agy） | 读语料提炼规则卡初稿；英文 README 和宣传文案 |
| Gemini 4 Neon（agy） | 规则卡第二审阅 |
| DeepSeek-Flash（Qoder） | 中小编码任务主力、代码审阅 |
| Step-5（dsh，每月 1000 元额度，额度最宽裕） | 最快：批量活、初稿、生成评测用的粗糙提示词、评测打分的“第二裁判”；它粗心，结果必须复核 |
| MiniMax-M4（Qoder） | 插件界面、设置页这类前端审美活（不赶时间时） |
| Codex | 只留给最难的一块（如 Windows 快捷键外壳的系统交互） |
| Kimi-K3.1-Pro | 暂不使用（主人 2026-12-07） |

## 待定问题（等主人选）

见对话。

## 多 Agent 协作日志

| 日期 | 角色 | 任务 ID | 结论 | 未决事项 |
|---|---|---|---|---|
| 2026-12-08 | Claude + 主人 | 方向调整 | 修好评测后新旧改写规则都输给原话（改过的题 2胜/9负），结论：聊天框里“加专家要求”让回答变长变绕。主人决定：先做“补信息”（原话不动，只问 2–3 个只有用户知道的关键信息），后做编程助手场景。第二裁判接 shawn 中转站 gpt-6.2-sol（主人自填密钥，已测通；中转站每次自带约 5000 token 系统提示）。Claude 写好 `docs/design-elicit.md` 与提问提示词并手测 5 例合格 | 规则卡在提问模式里多数没被用上（问题多来自常识），靠评测里“无卡对照组”检验卡片价值；dev-v1-rerun 原始记录因 Claude 操作顺序错误丢失，汇总数字已记录 |
| 2026-12-09 | DeepSeek-Flash（Qoder） | P7 v0.1 本地演示版 | 一次交付：无密钥模拟模式（面板标“模拟模式 · 未调用 AI”、零网络请求）、演示页 `npm run demo`（含图片/视频提示词示例）、`docs/demo-v0.1.md`；Claude 复跑 253/253、e2e 57/57，改两处：模拟模式按任务类型用精选提问卡（原先给“压缩图片”配了不搭的问题）、底部隐私行在模拟模式改为“不发送任何内容” | 真实 ChatGPT/Claude 网站需主人手动试一次 |
| 2026-12-09 | Claude（子代理调研） + Step-5 + DeepSeek-Flash | 提问模式第二版 | 子代理两份调研：从 pstack/Anthropic 提炼“高手开工前先问什么”（`docs/research/2026-12-09-intake-research.md`）、33 篇澄清提问论文（`…-clarify-literature.md`）。Step-5 写 53 张提问卡（`cards/intake/`，Claude 查无照抄、改正 2 张归类）；DeepSeek-Flash 接线（242/242、e2e 46/46）。Claude：发现 elicit-v1 拼接多加句号导致 12 题纯噪音并更正（v1b：问后略好，旧规则卡反而拖后腿）；写第二版提问规则（设想三种人、估影响）；分类器只对 28/60，改为把全部提问卡交给模型；评测加“同题答两次”的噪音基线 | v2 评测在跑；另一会话交接 v0.1 演示版，主人选“合并做、照旧推私有仓库”，P7 已派 DeepSeek-Flash |
| 2026-12-08 | MiniMax-M4（Qoder） | P6d 插件提问面板 | 一次交付：问题卡片 + 一键选项 + 自填框 + 实时预览，Ctrl+Enter 填回，设置里可切回旧“改写”模式；Claude 复跑单元 228/228、e2e 46/46，修了输入框超出卡片一行样式 | Qoder 权限读不到审美库 SKILL.md，这次沿用原 Flexoki 样式；下次派前端活要把该文件内容写进任务书 |
| 2026-12-08 | DeepSeek-Flash（Qoder） | P6c 评测 v3（隐藏背景、双裁判） | 一次交付 25 个测试；Claude 试跑 2 题后修了三处：拼接出现“。。”、模拟用户抄选项编号、中转站每分钟 10 次限速（加排队与 429 等待） | 完整 dev 评测在跑 |
| 2026-12-08 | DeepSeek-Flash（Qoder） | P6b 提问引擎 + 拼接 + 命令行 | 一次交付；Claude 复跑 183/183，命令行实测 SQL 题问出 3 问，拼接后原话一字不改 | 无 |
| 2026-12-08 | Step-5（dsh） | P6a 60 题隐藏背景 | 格式全对、内容真实；英文题的背景误写成中文，返工一次后合格 | 无 |
| 2026-12-08 | Step-5（dsh） | P4b 中英界面 | 交付；它的沙盒跑不了测试，Claude 代跑：165/165、e2e 23/23；把“制表键/退出键”改回 Tab/Esc | 无 |
| 2026-12-08 | MiniMax-M4（Qoder，按 beauty4ai） | P4 插件安全 + 美化 | 输入法组字保护、写回前复核草稿、写后核对失败转复制、撤销仅在未改动时生效、隐私提示、推理强度设置、面板在输入框上方、Flexoki 明暗配色。Claude 复跑：单测 153/153、真浏览器 e2e 23/23，看截图合格 | 中文面板里夹英文“Sent only to…”与缺密钥提示；设置页只有英文，需做中英界面 |
| 2026-12-08 | Step-5（评测）+ Claude | dev-v1 首次评测 | 见 `eval/RESULTS.md`：改过的题 1胜6平9负（输给原话），对强通用改写 66.7%，随机卡≈精选卡。查出评测 4 个漏洞（相同提示也比胜负、意图判太严、占位符没人填、答题字数截断）和改写 2 个问题（“别过度设计”“先确认”卡让回答变窄/反问）。Claude 收窄两张卡、改系统提示；派 P2d 修评测 | P2d 完成后重跑 dev |
| 2026-12-08 | DeepSeek-Flash | P2c 评测协议 v2 | 开发/留出拆分、强基线、随机卡消融、bootstrap 区间；Claude 复跑 48 项评测测试通过、核对拆分 | 无 |
| 2026-12-08 | Claude | 调研验收 + Git | 主人用 ChatGPT 调研（`docs/research/`）；Claude 抽查 6 项事实全部属实，采纳 6 条（见 `docs/research/2026-12-08-review.md`）：卖点收紧为“可审计的最小改写”、先锁评测协议、写回安全为发布门槛、首发两站。发现 Step-5 是推理模型，小额度时全花在思考上导致空回答；加 `reasoning_effort=low` 后改写 5–7 s。首批 7 次提交（署名 Bumo666 + 隐私邮箱），已推到私有仓库 Bumo666/seize-your-attention | 只有 Step-5 一个接口，裁判=改写器有自评偏差，需主人决定是否再接一个模型；派出 P2c（DeepSeek-Flash）与 P4（MiniMax-M4）并行 |
| 2026-12-07 | Claude | 版本管理 | 主人决定：GitHub 先私有、做好再公开；提交署名 Bumo666 + GitHub 隐私邮箱；LICENSE 版权人 Bumo666。已加 LICENSE、THIRD_PARTY_NOTICES.md，.gitignore 排除 sources/ 与构建产物 | 待 P2b 验收后做首批提交并建私有仓库；公开前 README 需改为英文主页 + 中文版，协作日志移到 docs/ |
| 2026-12-07 | DeepSeek-Flash（Qoder） + Claude | P3 浏览器插件 | DeepSeek 交付 MV3 插件；Claude 改超时 45 s、默认用卡 3 张、加测试触发入口，并写真浏览器测试 `tests/e2e/extension.e2e.mjs`（Playwright Chromium + 假模型服务器）：9/9 通过——textarea 与 contenteditable 的改写/接受/撤销/Esc、闲聊不调模型、缺密钥提示 | 面板出现在输入框下方（任务书写的是上方）；右下角有个空白 toast 气泡；界面待 MiniMax-M4 美化；真实网站（ChatGPT/Claude）需主人手动试 |
| 2026-12-07 | Claude | P1.1 接通 Step-5 + 调优 | 主人自己在 PowerShell 存了 SYA_API_KEY（Claude 只读给程序用、不显示）；接口 co.air-outer.com/v1 的 chat/completions 可用。真实试跑发现挑卡太死、措辞夹卡片术语 → 候选卡 10 张、模型最多用 3 张，系统提示加“像同事口吻、中文不夹英文”，JSON 前后有废话也能解析；复跑 3 例明显改善，测试 90/90 | 单次改写 9–17 秒，作为插件偏慢，待评测后考虑更快的模型 |
| 2026-12-07 | DeepSeek-Flash（Qoder，accept_edits，只许跑 tools/qtests.cmd） | P1 改写引擎 | Claude 复跑：tsc 通过、vitest 69/69、48 张真实卡打包通过、CLI --dry 中文/闲聊两例正确；读 rewrite.ts / llm.ts 无问题 | 真实模型调用未测（需主人提供 API Key）；模型若在 JSON 前后加废话会判失败，可加“截取首个 {…}”兜底 |
| 2026-12-07 | Gemini 4 Carbon（agy，accept-edits） | P0 规则卡 | status SUCCESS，约 21.7 万 token；交付 48 张卡（anthropic 24 + pstack 24）+ INDEX.md。Claude 复核：字段/类型/id/权重全合格，10 类任务均 ≥ 11 张，与 Anthropic 原文无连续 8 词重合；抽读 4 张内容合格 | 中文 add_zh 偏书面；几张 weight 1 的“代理执行类”卡对普通聊天用处小，等评测数据再决定去留 |
| 2026-12-07 | Step-5（dsh） | P2a 评测题 | 交付 `eval/prompts.jsonl` 70 条，格式与数量全对；Claude 修 2 条英文题里的中文 must_keep。首次调用因 dsh 默认模型被改报 NO_ADAPTER，加 `step5-default.patch.yml` 解决 | 无 |
| 2026-12-07 | Claude（+ web-fetch 子代理） | P-000 立项调研 | 确认 pstack 为 MIT；Anthropic 文档只能提炼+链接；调研到 4–6 个同类插件，差异化定为“有出处 + 意图守恒 + 量化评测” | 外壳形态、技术栈待主人选 |
