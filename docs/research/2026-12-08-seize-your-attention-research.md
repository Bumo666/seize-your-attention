# Seize Your Attention：竞品、评测、技术和发布调研

**查证日期：2026-12-08（UTC）。** 各章节如未另标，链接及公开页面状态均按该日核查。产品介绍属于一手功能声明，不等同于本项目独立实测；项目规模、价格和仓库活跃度仅是查证日看到的口径。未查到不等于不存在。文中“推断／建议”不是平台保证、商标清查结论或已跑出的评测结果。

**范围：** 以本次定义的 48 张规则卡、BYOK、70 条评测与浏览器扩展为研究对象；作图/作视频的上一轮设想不作为本报告产品前提。这里的“竞品全景”是对已打开的一手来源做可复核盘点；插件多有改名、地区限制、下架、私仓或不公开数据，不能证明穷尽了所有产品。GitHub stars、商店 Users 均不是收入、活跃用户、留存或质量指标。厂商功能不适用独立仓库许可/独立用户数的，标“不适用”。

## 决策摘要

1. **不建议把「一键专业改写」当核心卖点。** 页面内快捷改写、BYOK、模型自带优化和公开 prompt 工程评测均已存在。需要证明的是：**每条实质性新增能对应可审计的来源及推导，可逐条拒绝；如果没有有益新增，输出与原文相同。** 这是本项目的待验证主张，不是“业界首创”。详见第 1 节。
2. **70 条可以作为第一份公开回归套件，不足以声称跨场景普遍变好。** 先测意图和保护约束，再分别测下游实际收益；用强 baseline 排除“仅仅多跑了一次模型”的收益。详见第 2 节。
3. **网站接入是适配工程而不是稳定 API。** 每站分别记录支持级别、证据、回退和实测结果；Windows 首版限于选区，Chrome 首发少站点，商店授权与密钥数据流独立验收。详见第 3 节。
4. **推荐把公开发布物做成可复现的证据链。** 源码、采样/评分工具、版本化卡片和真实失败案例，比截图加“支持某某模型”更好评估。名称先作工作名，正式对外前复核。详见第 4 节。

## 1. 竞品全景

**结论：** 把产品分成四类才能看见真正的替代品：网页内一键改写、跨应用输入工具、厂商面向开发者的 optimizer、可安装或可调用的开源工具。比较证据不能只看营销词“保留原意”，也不能把模型决策解释、改写对照、外部资料引用三者合称“有出处”。各表每行查证日期均为 **2026-12-08 UTC**。U＝未查到；更新来自商店 Updated 或仓库 push 等指定口径。星数/用户数是快照。

### 1.1 浏览器扩展

| 名称及一手来源 | 形态 | 开源／许可 | 商店用户；更新（未注明为 2026） | 收费 | 理由／出处 | 公开评测 | BYOK／本地模型 |
|---|---|---|---|---|---|---|---|
| [MetaPrompt (Sensor Tower)](https://chromewebstore.google.com/detail/metaprompt-ai-prompt-opti/glkfhecdpcmaclfkhkibmoijipnnjkbf) | ChatGPT、Claude 内联 | U | 100,000；11-29 | 免费 200 次/月，Pro 5,000 次 | 历史指出缺什么；逐改来源 U | U | U |
| [Promptly](https://chromewebstore.google.com/detail/promptly-%E2%80%93-ai-prompt-enha/jjfoaldlbbcfgkhbfmadjjelphbgmngg) | 插件、库、导出 | U | 80,000；07-31 | 公共模板库免费；优化费 U | U | U | U |
| [Prompt Genie](https://chromewebstore.google.com/detail/prompt-genie-save-tokens/inafdkdkghgibhijaplaobmomoahefin) | token 节省＋改写 | U | 20K；11-06 | 免费层、Pro 增量 | 显示节省量，非逐改出处 | 未查到公开答案胜率 | 本地剪贴清理非本地模型；BYOK U |
| [Prompt Perfect: AI Prompt Helper](https://chromewebstore.google.com/detail/prompt-perfect-ai-prompt/kigfbkddbfgbdbdekajodpggpkpfdjfp) | 反馈、自动重写 | U | 10K；12-07 | 自动优化需付费方案 | 有个性化反馈；外部出处 U | U | U |
| [Promptr](https://chromewebstore.google.com/detail/promptr-ai-prompt-enhance/bejdjmblfnoamglechbeihpaofkfipkk) | ChatGPT／Claude／Gemini／DeepSeek | U | 3K；10-25 | U | 宣称原意不变；逐改依据 U | U | U |
| [Prompt Genius (FWAI)](https://chromewebstore.google.com/detail/prompt-genius/enipioejaemgepaclkihoooodbbnfpog) | 快捷键、Undo | U | 415；03-29 | U | U | U | U |
| [Prompt Optimizer (gdcb…)](https://chromewebstore.google.com/detail/prompt-optimizer/gdcbodccfgjcmpgalklepecanaclmkab) | Advisor、改写、Undo/Redo | U | 353；10-04 | U | 有独立 Advisor；并非逐改出处 | U | U |
| [Prompt Enhancer (pakg…)](https://chromewebstore.google.com/detail/prompt-enhancer/pakghacnbgiddmmbkpegnjclidbdjihn) | 澄清、可跳过、用户自己发送 | U | 246；10-06 | U | 可先问缺失条件；出处 U | U | U |
| [Prompt Engineer (Aeximius)](https://chromewebstore.google.com/detail/prompt-engineer-ai-prompt/aaaoinighicklehcpmglmgdbofmfngeb) | 聊天助手、侧栏 | U | 186；07-01 | U | U | U | U |
| [Better Prompt (gojc…)](https://chromewebstore.google.com/detail/better-prompt/gojcejnpmbgdhdcbolnlaoccbpcgegjl) | 页面内一键重写 | U | 107；03-28 | 每日免费，升级不限次 | 宣称保留原意；出处 U | U | U |
| [BetterPrompt (jjam…)](https://chromewebstore.google.com/detail/betterprompt/jjamgcngbbfjgjocagcfhdhjgogdhjbc) | 选区右键、历史对比 | U | 59；2025-04-03 | U | PINDOWN 结构分析；出处 U | U | U |
| [Prompt Pro](https://chromewebstore.google.com/detail/prompt-pro-ai-prompt-enha/fmdkfimgcpkjcibklbachcnknllgoaaj) | 聊天页重写、历史 | U | 45；11-12 | 试 2 次；$4.99/月或 $39/年 | U | U | U |
| [AI Prompt Enhancer (ccen…)](https://chromewebstore.google.com/detail/ai-prompt-enhancer/ccenpihjhigkgpamkpcdleongaaenmmd) | Tab 接受、切换模式 | U | 11；02-04 | 免费层、Pro | U | U | Gemini Key；本地 U |
| [PromptEnhancer (avi-B)](https://chromewebstore.google.com/detail/promptenhancer/hnlohppfjbdpcfaadomcknkcdchegncc) · [仓库](https://github.com/avi-B-AI-Dev/prompt-enhancer) | 三站扩展，36 类离线模板＋LLM | MIT | 10；04-22；GitHub 0★ | 规则免费，云调用自付 | 分类与画像；出处 U | U | 多家 BYOK、Ollama |
| [Prompt Enhancer (efkj…)](https://chromewebstore.google.com/detail/prompt-enhancer/efkjbbhpkfaelmfnkjljkkepdfkcgkci) | 内联及 follow-up 模式 | U | 10；04-23 | U | U | U | U |
| [Better Prompt (opni…)](https://chromewebstore.google.com/detail/better-prompt/opniocbfeneoikelapjfahphenmkgfdg) | 侧栏、语气／模板 | U | 6；03-23 | 有订阅配额；金额 U | U | U | U |
| [Prompt Optimizer – AI Prompt Assistant](https://chromewebstore.google.com/detail/prompt-optimizer-%E2%80%93-ai-pro/jaaejpbaakkbagenhocjnhppjfgdpgpg) | 草稿／选区／图转提示词 | U | U；12-06 | 基础 0 积分，诊断和图等用积分 | 有诊断；出处 U | U | 有本地规则兜底，BYOK/本地模型 U |

同名扩展按商店 ID 区分，不把模板库、只提供提示词收藏的产品算成增强器。商店文档上的“解释”只按其实际描述记录，不推断每条生成都能解释。

### 1.2 逐项解释类小体量扩展

| 名称及一手来源 | 形态 | 开源／许可 | 商店用户；更新（2026） | 收费 | 理由／出处 | 公开评测 | BYOK／本地模型 |
|---|---|---|---|---|---|---|---|
| [PromptClear](https://chromewebstore.google.com/detail/promptclear/mknanongideakdlmaomaijdiffelpjng) | 聊天插件 | U | 3；07-18 | U | 高亮改动＋短理由；占位而非填造缺失信息，可保留原文；外部出处 U | U | U |
| [Prompt Coach](https://chromewebstore.google.com/detail/prompt-coach-%E2%80%94-token-savi/odlhmhdfdjcckljbejggbcfgnckaemif) | 聊天插件 | U | 3；06-23 | U | 给逐项原因，标缺信息；规则出处 U | U | OpenAI／Anthropic BYOK，Ollama 完全本地 |


### 1.3 独立工具、桌面和开源项目

星数属整个仓库；下表仓库日期为所核版本默认分支提交日，和应用产品最后发布日期不是一回事。

| 名称及一手来源 | 形态 | 开源／许可 | GitHub ★；最近更新 | 收费 | 理由／出处 | 公开评测 | BYOK／本地模型 |
|---|---|---|---|---|---|---|---|
| [linshenkx/prompt-optimizer](https://github.com/linshenkx/prompt-optimizer)、[许可](https://raw.githubusercontent.com/linshenkx/prompt-optimizer/develop/LICENSE) | 中英 Web、桌面、Chrome、Docker、MCP | AGPL-3.0-only | 43.3K；2026-12-07 | 自部署，推理自付 | 有分析及资产 origin binding；并非逐改外部出处 | 多版本对比/Arena；未查到与本项目相同的公开盲测集和结果 | 多家 BYOK、本地兼容端点 |
| [PromptDC](https://github.com/Pvisilias/promptdc)、[桌面仓库](https://github.com/Pvisilias/promptdc-desktop_app)、[Changelog](https://promptdc.com/changelog) | Windows/macOS 热键、Chrome、IDE | 仓库标 MIT；桌面源码未公开（文档/下载） | 主仓 0；11-17；产品 11-16 | Pro $9/月；开发者终身 BYOK $69 起 | 可改元指令；逐改出处 U | U | 付费层 BYOK；本地 U |
| [Apeironics/prompt-refine-skill](https://github.com/Apeironics/prompt-refine-skill) | 跨宿主 Skill、默认静默 | MIT | 55；2026-11-03 | 指令免费，宿主推理 | 厂商规则、清楚可不改、source audit；非文本范围绑定 | [公开题目与裁判](https://github.com/Apeironics/prompt-refine-skill/tree/main/eval)，历史 120 题双位置比较，新版未复跑 | 依宿主 |
| [Samuel-Shek/prompt-optimizer-skill](https://github.com/Samuel-Shek/prompt-optimizer-skill) | 中英 Skill，按需改写 | MIT | 9；2026-11-16 | 指令免费，宿主推理 | +explain，原话优先、补充隔离；逐处出处 U | [公开验证](https://github.com/Samuel-Shek/prompt-optimizer-skill/blob/main/VALIDATION.md)：中英各 26，另 12 冻结题，注意版本 | 依宿主 |
| [Beagle PromptPerfect](https://github.com/Beagle-AI-automation/promptperfect)（非 Jina 产品） | Web、自托管 | MIT | 8；2026-05-18 | 源码免费、API 自付 | 有每处理由；外部出处 U | U | OpenAI/Anthropic/Gemini BYOK；本地 U |
| [Promptify](https://github.com/IdoHoresh/promptify) | Claude Code 插件，展示后会执行 | MIT | 1；2026-10-08 | 宿主推理 | 源于 Anthropic 指南，有一句理由，非逐改绑定 | U | 宿主 Claude |
| [Promptiply](https://github.com/Promptiply/promptiply-chrome) | 浏览器内联，profiles | GPL-3.0 | 3；2025-11-12 | 源码免费、云推理自付 | U | U | BYOK、浏览器 WebGPU/WebLLM 本地或 WebUI |
| [PRISM](https://github.com/infoknahmed/prism-extension) | 多站扩展 | MIT | 0；2026-11-15 | 离线免费，云自付 | 有维度诊断；逐改出处 U | 启发式评分，不是公开下游胜率 | 多家 BYOK、Ollama、离线规则 |
| [Ask Better](https://github.com/piyushdoorwar/ask-better) | 浏览器内联 | 源码可看，个人非商用、限制复制分发，非 OSI 开源 | 0；2026-12-07 | 个人非商用、API 自付 | 声明不加未请求要求；出处 U | U | 多家 BYOK；本地 U |
| [PROMPTIFY](https://github.com/AlmostArtist/PROMPTIFY) | 多站浏览器工作区 | MIT | 0；2026-10-19 | API 自付 | U | U | OpenRouter BYOK；本地 U |
| [Prompt Refiner](https://github.com/taiwoajasa245/prompt-refiner) | 网页选区至替换 | 源码公开；许可 U | 2；2026-08-09 | API 自付 | U | U | 多家 Key，兼容端点含 Ollama |
| [GodX-18/prompt-optimizer](https://github.com/GodX-18/prompt-optimizer) | Windows 桌面 | MIT | 2；2026-04-28 | 源码免费、API 自付 | 模板只出结果，不给理由 | U | BYOK；本地 U |
| [Claude Desktop Prompt Optimizer](https://github.com/knportal/prompt-optimizer) | Claude Desktop 扩展 | 源码公开；许可 U | 0；2026-05-15 | API 自付 | 有分数、建议及解释；出处 U | U | Anthropic BYOK；本地 U |
| [DeepSeek Harness Enhance](https://github.com/rongxingda/dsh-prompt-enhance) | 自托管 GUI 插件，非 DeepSeek 官网 | Apache-2.0 | 44；2026-11-28 | 宿主推理 | 预览、回填、Undo；逐改出处 U | 工程测试非下游评测 | 宿主 LLM |
| [talki-io](https://github.com/talki-io/prompt-optimizer) | 中英 Agent Skill | MIT | 7；2026-11-13 | 宿主推理 | 已清晰时不改或近乎不改；出处 U | U | 依宿主 |
| [Meta Prompt Ops](https://github.com/meta-llama/prompt-ops) | 开发者级 CLI/框架 | MIT | 980；2025-12-30 | 源码免费、推理自付 | 选择、度量候选；逐改出处 U | PDO、BBH/MS MARCO，任务不同 | 可配置推理提供方／端点 |
| [EYP-25 / Enhance Your Prompt](https://github.com/tushar117/EYP-25) | CIKM 2025 研究原型，不是商店扩展 | 源码可见但许可证专有，未授权不得运行／改编／再分发 | ★/最近更新 U | U | 4 级增强；逐改出处 U | 仓库同时列意图保持、下游质量、额外用户努力；作者自报，未独立复现 | U |

### 1.4 厂商功能与独立服务

| 名称及一手来源 | 形态 | 开源许可 | 使用数／更新口径 | 收费 | 理由／出处 | 公开评测 | BYOK／本地模型 |
|---|---|---|---|---|---|---|---|
| [Anthropic Prompt Improver](https://claude.com/blog/prompt-improver)、[退役公告](https://platform.claude.com/docs/en/release-notes/overview) | 历史 Console/Workbench；旧 experimental improve_prompt API 随 Workbench 退役，非 Claude.ai 普通聊天功能 | 非公开实现 | 独立用户 U；2026-08-17 退役公告 | 旧入口不可用 | 历史功能使用结构/示例；逐改原文 U | 厂商案例不等于跨域盲评 | 历史厂商账户；任意 BYOK／本地 U |
| [Microsoft Foundry Prompt Optimizer](https://learn.microsoft.com/en-us/azure/foundry/observability/how-to/prompt-optimizer) | Foundry Agent system instructions，逐段审查后再应用 | 非公开实现 | 独立用户数 U；官方文档 2026-07-31 | Azure 部署模型成本；优化器的独立费用 U | 每个被改段落有解释及原则，未查到精确到外部原文段落 | 支持验证流程；功能公开盲评 U | Azure 支持部署；并非任意 API 端点的 BYOK 扩展 |
| [Google Gemini Enterprise Prompt Optimizer](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/prompts/prompt-optimizer)、[zero-shot](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/prompts/zero-shot-optimizer)、[data-driven](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/prompts/data-driven-optimizer) | Cloud Console/SDK，zero/few-shot、数据驱动 | 服务非开源；不要把 SDK 许可等同服务许可 | 独立用户 U；文档 2026-12 更新 | 云端推理及优化作业成本 | zero-shot 有逐条类型/建议/解释，含 applicable_guideline、text_before_change、text_after_change；官方示例未绑定到外部原文章节 | 支持 ground truth、自定义指标；不等于该服务公开意图 benchmark | Cloud 身份；部分目标支持自定义部署模型，不等于任意 BYOK |
| [Amazon Bedrock Optimize a prompt](https://docs.aws.amazon.com/bedrock/latest/userguide/prompt-management-optimize.html) | Console/API；对目标模型快速改写 | 非公开实现 | 独立用户 U；最后更新 U | Bedrock 服务；该能力独立价格 U | 分析提示词组成再改写；逐处出处 U | Simple 模式明确不使用评估数据 | AWS 账户/受支持模型，不是扩展式 BYOK；本地 U |
| [OpenAI Dashboard Prompt Optimizer](https://developers.openai.com/api/docs/guides/prompt-optimizer) | 历史 dashboard；已换成以代码为主的 Promptfoo 指南 | 旧功能非公开实现 | 独立用户 U；2026-11-30 关闭 | 旧功能非当前可用产品 | 现指南从失败评估定位并迭代；非逐改出处产品 | 现用 Promptfoo 数据、grader 和回归；旧市场功能不当成在线能力 | 现指南可按工具配置；不是 dashboard 仍可 BYOK |
| [Jina PromptPerfect](https://promptperfect.jina.ai/api) | 历史 Web/API 的一手文档可打开；未实际发 API 请求验证可用性 | 许可 U | 独立用户及最新更新 U | 文档渠道历史为服务 API；当前计划 U | 目标模型改写、调参数；逐改出处 U | U | Jina 服务 Key，不等于自接任意厂商 Key；本地 U |
| [Gemini Gems](https://support.google.com/gemini/answer/15235603?hl=en) | Gem 创建器改写 Gem 指令，非聊天草稿 | U | 独立用户／更新 U | 单项 U | 自动建议，逐改出处 U | U | Gemini 账户；第三方 Key U |
| [AWS Bedrock Advanced Optimization](https://docs.aws.amazon.com/bedrock/latest/userguide/advanced-prompt-optimization-how.html)、[压缩更新](https://aws.amazon.com/about-aws/whats-new/2026/10/bedrock-prompt-optimization-shortening/) | 多模型模板/迁移 | U | 独立用户 U；2026-10-20 加入压缩 | Bedrock；单次费用 U | 原/新提示、得分、时延；逐项出处 U | 用户可配置样本/GT/裁判，不等于公开通用胜率 | AWS 账号及支持模型 |
| [阿里云百炼 Prompt 自动优化](https://help.aliyun.com/zh/model-studio/optimize-prompt) | 控制台单条提示词 | U | 独立用户及更新 U | 官方称优化本身不计费；非推理免费 | 总体策略；逐改出处 U | U | 百炼账号；本地 U |
| [火山 PromptPilot](https://promptpilot.volcengine.com/home)、[历史计费说明](https://docs.volcengine.com/docs/ark/promptpilot-billing?lang=zh) | 生成、调优、评估平台 | U | 独立用户 U；2026-11-19 历史定价文档 | 历史免费/订阅/积分；在售方案 U | 逐改原文 U | 支持评估，未查到公开通用胜率 | 官方服务；BYOK／本地 U |
| [pstack /sharpen](https://github.com/cursor/plugins/blob/main/pstack/skills/sharpen/SKILL.md)、[许可](https://github.com/cursor/plugins/blob/main/pstack/LICENSE) | 手工触发 Skill、上游强基线 | MIT | 单技能规模及更新 U | 宿主推理 | 专家方法、原材料、可核验，返回改写不执行；逐改原文 U | 独立对照 U | 宿主 |

### 1.5 三个差异点到底剩什么

- **已核实：改写理由不独有，出处也有部分先例。** Foundry 到段落，PromptClear、Prompt Coach 给局部原因；[Apeironics](https://github.com/Apeironics/prompt-refine-skill) 有 source audit，[Promptify](https://github.com/IdoHoresh/promptify) 有官方指南来源和一行理由。因此不能写“别人没有解释或引用”。**推断：** 较值得验证的是“原文跨度→实质变化→规则版本→确切一手小节→回退/拒绝”在浏览器中可操作。没找到该组合并不等于没有竞品。
- **已核实：守意图和 no-op 已有人做。** Apeironics、talki-io 明确有少改或不改；Promptr/Ask Better 对原意有声明，PromptClear 会留下不确定占位。**推断：** 差别来自可验的行为，而不是原则文案，例如决策仍留给用户、原生 no-op 字节相同、护栏测试公开。保留语义不只是“改得像原句”，也包括不虚构输入、不把可选补充变硬要求。
- **已核实：公开评测也不独有。** Apeironics 的历史版公开 120 题（中英各 60），240 次换序判断有 167 胜、52 负、21 平，平算半胜约 74.0%，不是 167/240 的纯胜率；作者注明新版没有重跑。EYP-25 同时测意图和下游质量，Samuel-Shek 报告清楚请求、强模型上改写不稳定获益。**推断：** 用这些做强基线，和普通同模型改写一起公开跑；同时开源坏案例、答案证据、重跑方法。若只比原稿好、不能比普通改写好，规则卡的额外价值未得到支持。（本节一手链接为上表相应行，2026-12-08。）

**复核入口（2026-12-08）：** [Apeironics 固定提交](https://github.com/Apeironics/prompt-refine-skill/commit/8fe3abe9b8475a15ddbf89ea3d027a8b7c0448df)与[source audit](https://github.com/Apeironics/prompt-refine-skill/blob/main/references/source-audit.md)、[Samuel-Shek 固定提交](https://github.com/Samuel-Shek/prompt-optimizer-skill/commit/6693d9f50562a87a6b0f9a0393854df4eccb8820)。按商店 ID/仓库去重；检索词包括 prompt enhancer/optimizer/refiner、explain each change、preserve intent、blind evaluation、source-backed、desktop 和提示词调优/自动优化。作图/视频生成器作为相邻品类（[Runway 内置扩写](https://help.runwayml.com/hc/en-us/articles/50012632982163-Enhancing-your-Prompts)、[Adobe Firefly 图像增强](https://helpx.adobe.com/firefly/web/work-with-images/generate-images/enhance-prompts-to-generate-images.html)），不与聊天输入框兼容性混算。证据来自公开说明/代码/数据，不是安装、付费或独立复跑。

## 2. 学术与工程方法

**结论：** 固定答题模型做配对是对的，但“改写后的回答更受裁判欢迎”不能证明它保留了意图，更不能归功于 48 张卡。至少独立测：**不越权、下游收益、逐改出处是否支持该变化**。与这里最接近的是 BPO、EnhanceMyPrompt 和 RECAP，不是任务级 APE/OPRO。下文各结果查证日 **2026-12-08 UTC**；论文结果均为作者报告，本次未跑分。

### 2.1 论文与开源框架

| 工作 | 核心方法 | 数据、评测与关键结论 |
|---|---|---|
| **APE**（2022 预印本，任务级） | 从输入输出例子生成多条候选指令，用执行效果筛选 | Instruction Induction 等，按下游任务效果评估。支持“搜索后实跑”方法，优化的是共用 instruction，不告诉我们每位用户的意图是否保真。[论文](https://arxiv.org/abs/2211.01910) · [代码](https://github.com/keirp/automatic_prompt_engineer) |
| **OPRO**（2023 预印本，任务级） | 把过去的候选及分数作为元提示，让模型提出下一轮指令 | GSM8K、BIG-Bench Hard 按正确率比较，作者报告部分任务有明显提升；最高提升不是跨任务平均。[论文](https://arxiv.org/abs/2309.03409) · [代码](https://github.com/google-deepmind/opro) |
| **DSPy**（2023 预印本，流水线级） | 声明检索/推理/作答模块，按示例及 metric 编译 prompt 与选例 | GSM8K 数值答案与 HotPotQA 多跳问答/检索，部分编译管线胜过标准 few-shot。可用来离线调选卡；错误 metric 会让优化器往错方向更稳定地走。[论文](https://arxiv.org/abs/2310.03714) · [框架](https://github.com/stanfordnlp/dspy) |
| **BPO**（ACL 2024，单实例） | 用偏好回答构造原提示→改写对，训练独立改写器，不更新答题模型 | Vicuna Eval、Self-Instruct、Dolly 子集和 BPO-test；比较原稿、通用改写和 BPO 的下游回答。作者摘要报告对 ChatGPT、GPT-4 的胜率改善约 22%、10%（作者口径，非绝对胜率）；偏好答案并不等于用户逐条同意新要求。[论文](https://aclanthology.org/2024.acl-long.176/) · [代码](https://github.com/thu-coai/BPO) · [数据卡](https://huggingface.co/datasets/zai-org/BPO) |
| **PromptWizard**（ACL Findings 2025，任务级） | 候选生成、批评、综合，联合优化 instruction 与 few-shot | 论文报告 45 项任务；代码对 GSM8K/SVAMP/AQUARAT 等可验证数字答案，对开放答案可用模型评价。支持按任务选评分方法，不证明任意无参考粗稿都受益。[论文](https://aclanthology.org/2025.findings-acl.1025/) · [代码](https://github.com/microsoft/PromptWizard) |
| **EnhanceMyPrompt / EYP-25**（CIKM 2025，单实例） | 对含糊聊天输入分四级改写，并微调较小模型 | 作者仓库以 LMSYS + Natural Questions 为来源，列用户意图、回答质量、改写质量与额外用户努力；自报某设置 Level 4 回答质量 +40%、意图保持逾 90%，不能直接与本项目比较。作者仓库可见但专有许可，不拿其代码或数据当可直接复制的开源 baseline。[指标、结果、限制](https://github.com/tushar117/EYP-25) · [作者发表记录](https://manasjain26.github.io/) |
| **GEPA**（2025 预印本，ICLR 2026，反思式程序优化） | 反思运行轨迹，改写 prompt，保留互补的 Pareto 候选 | 6 项任务含 AIME-2025，论文报告相对 GRPO 平均高约 6 个百分点、部分配置采样明显更少。可借鉴失败归因后离线调卡，不必每次热键在线运行进化。[论文](https://arxiv.org/abs/2507.19457) · [代码](https://github.com/gepa-ai/gepa) |
| **RECAP**（EACL Findings 2026，实例级） | 从多轮对话提炼当前意图，涵盖模糊、改口与混合目标，再据此写计划 | 作者数据卡 750 行；用模型比较下游计划偏好，提示式重写优于所比基线，DPO 有进一步收益。数据含对话，不能直接外推到只读最后一条草稿。[论文](https://aclanthology.org/2026.findings-eacl.105/) · [数据卡](https://huggingface.co/datasets/megagonlabs/recap) |
| **Prompt Adaptation as a Dynamic Complement**（ISR 2026） | 两个预注册真人实验，比较模型升级、用户学习提示和自动改写 | 3,750 人，约 37,000 条图像提示。目标图复现中用户适应约占模型升级收益一半，开放 Logo 任务主要由模型本身驱动；自动改写与目标不对齐时可抵消收益。视觉类应看最终成图，不可用文字回答胜率代替。[原文](https://pubsonline.informs.org/doi/10.1287/isre.2025.2029) |
| **Measuring Intent Comprehension in LLMs**（ICML 2026） | 把意图区别、同意图改措辞和模型随机性分开 | 在五个 LLaMA/Gemma 模型上跨域实验，规模不保证各处意图识别都提升。建议借鉴配对思路：同义改写的行为要稳定，真正改了一项约束必须敏感。[论文](https://proceedings.mlr.press/v306/kunievsky26a.html) |
| **Do Prompt Optimizers Break Requirements They Are Not Scored On?**（2026 预印本） | 用确定性校验查未进目标函数的硬约束 | GEPA/MIPROv2/TextGrad × HotpotQA/SQuAD2/IFEval；HotpotQA 低输出预算下正确率与引文有效性可反向变化，较高预算缩小了问题。应单列截断/解析与真实内容退化，并做预算敏感性；不是“提示词优化必破坏意图”。[论文](https://arxiv.org/abs/2610.13287) |

### 2.2 可以复用的数据，不是现成的 70 条金标准

**未查到**同时覆盖中英、多任务、单轮草稿、原作者意图、逐条新增、应否原样返回的通用基准。以下仅复用各自有标签的一部分，分开报告。

- **BPO：** [官方数据卡](https://huggingface.co/datasets/zai-org/BPO) 14,395 对，训练/验证/测试为 13,895/300/200。可抽测试题人工复核原稿、改写、偏好回答；优化稿由模型构造，不是用户的逐条金标。不得把 `good_res`、参考改稿、标准答案交给改写器。
- **RECAP / IN3：** [RECAP](https://huggingface.co/datasets/megagonlabs/recap)测改口、指代和混合目标；对只读最后草稿的系统，合理输出可能是保留或澄清，不能要求它猜到没给的对话。其数据页提示原数据再分发限制，先用加载器链接，不带原件。[IN3 数据](https://huggingface.co/datasets/hbx/IN3)及[交互版](https://huggingface.co/datasets/hbx/IN3-interaction)适合测参数缺失和该不该追问。
- **PAWS-X / IFEval / AmbigNQ：** [PAWS-X](https://aclanthology.org/D19-1382/)有中文语义对照，可测高重叠但主客体/方向倒转的情况，严格同义不等于「合理补充」。[IFEval](https://arxiv.org/abs/2311.07911)的格式/字数/关键字等可验硬约束可用于答题回归，不能当整套意图评分。[AmbigQA](https://aclanthology.org/2020.emnlp-main.466/)多个合理解释可用于“不代选”的反例。不要拿 BLEU 或 embedding 相似度做唯一指标。
- **本项目自建最关键：** 让真正写下粗稿的人分别标“必须保留、明确委托模型决定、不愿模型擅定、可选的专业补充、保持原样/轻改/需澄清”。非真人作者题明确标“评审约定”，不冒充真实意图。

### 2.3 LLM 裁判的已知偏差与对策

- **位置偏差：** 一边先出更容易被挑中，方向和幅度随任务/模型变。先随机 A/B，再交换**已生成的同一对**；两次都指向同一答案才算一致胜。裁判真正判平与换序翻转分列，冲突交匿名人工复核，不静默剔除。[MT-Bench](https://arxiv.org/abs/2306.05685) · [位置系统研究](https://arxiv.org/abs/2406.07791)。
- **长度和文风偏差：** 等长答案不是目标，给相同输出预算而非强行截断，报告 token 差、分层分析及原始结果；长度校正只作敏感性分析。不要让小标题、附录或术语替代理解正确。[LC-AlpacaEval](https://arxiv.org/abs/2404.04475)。
- **自我/同族偏好：** 改写器、回答器、裁判分角色；匿名去掉系统名、卡片标签及实验组，不去掉用户真实要求的结构。用不同家族的另一个裁判和随机匿名人工复核核对。相同答题模型控制了一个因素，并不消除规则卡诱导的风格混淆。[自我偏好原文](https://arxiv.org/abs/2404.13076)。
- **评分一致不等于正确：** 数学用可验算答案、编程用隐藏测试、格式用解析器；开放题冻结依据和 rubric。少量互盲人工样本报告人-人、人-模型一致率及 κ，公开典型分歧。[Anthropic 评测方法](https://www.anthropic.com/research/building-strong-safety-evaluations) · [2026 可靠性与有效性研究](https://arxiv.org/abs/2606.19544)。

### 2.4 可直接执行的配对协议（建议）

1. **冻结样本和评判口径。** 给 70 题预先按语言、领域、含糊/清晰、硬约束及应否修改分组，按共同模板而不是句子分割开发与留出集。如果已经用全部 70 题改过规则，就只能叫开发集/探索分析，另收未见样本。标注不可给改写器和答题器。明确零上下文版本不能暗中看聊天记录。
2. **公平对照与消融。** A 原稿，B 同模型同上下文同预算的强通用改写（明确保持意图、该不改就不改），C 分类＋检索＋规则卡。C 对 B 预注册为主比较，C 对 A 次比较；另抽样做无分类/随机等量规则/关闭自动保留。加 [Apeironics](https://github.com/Apeironics/prompt-refine-skill)、[pstack](https://github.com/cursor/plugins/blob/main/pstack/skills/sharpen/SKILL.md) 的固定版本作竞争对照，遵守许可和各组信息一致。
3. **同题独立作答、按原意评判。** 固定回答模型版本、系统提示、材料、工具权限、取样参数；不给另一组答案。预算允许时每组重复并交叉第二种答题模型，seed 只在真实支持时用。裁判只见原需求、冻结 rubric、匿名答案；以增强稿当评分基准会把新增要求“自证为正确”。报告首轮/复跑、超时、截断和错误，不只挑成功生成的题。
4. **指标分拆。** 意图保持＝所有必留项保留、无越权硬增、无擅自替用户决定；报漏项、越权率及互斥情况。闲聊原样率用逐字一致，另报该改未改率，避免“全部不改”刷满。下游报胜、平、负和换序冲突，优先硬约束。出处独立评 URL 可达、文献能支持卡片、卡片适用于当前语境、所有实质增量是否被覆盖四项。官方资料能证实方法，不能代替用户同意。记录费用与 p50/p95 延迟、用户接受/撤销/放弃率。 
5. **不把重复判断当样本。** 以题为单位做配对 bootstrap（按题重抽、保留不同条件的配对，若多模型预先指定如何汇总），报告 95% 区间及分母；不能把两次换序和三个裁判乘成六道新题。示例：70 个独立无平局比较赢 42，60% 的 Wilson 95% CI 约 48.3%–70.7%，不能宣称稳定超 50%。公开配置、数据许可、版本、失败类别和按题结果；有敏感文本则不打包。当作图/视频加入时单列以同素材同预算成图/成片双盲评估，不能复用文字分数。（依据见 2.1–2.3，核查 2026-12-08。）

## 3. 技术可行性与坑

### 3.1 四站输入框与替换策略

**结论：** 网站没有提供稳定的第三方编辑器写入 API。区分“公开首屏看到的 DOM 或样式”“首屏水合后的实际输入框”“第三方适配器曾经观察的选择器”。本次为公开页面及源码核查，不是四站登录态生产写入测试。不把只有 CSS 或类名的证据升级为所有账户都使用指定框架。下表每行核验日为 2026-12-08 UTC。

| 站点 | 已核实的一手证据 | 仍未查到／实测门槛 |
|---|---|---|
| ChatGPT | [厂商前端公开样式](https://chatgpt.com/cdn/assets/startup-v2/optimized/assets/10785c68781b.css)出现 ProseMirror；[第三方适配器源代码](https://github.com/fariqueparammel/LeechCode/blob/50ffac8155cb9dc1c6a81d5ee30f7b00606d12d0/browser-extension/src/content.js)使用 `#prompt-textarea` | 选择器历史上同时被当 textarea 与富文本使用，不按 ID 猜类型；真实焦点编辑节点、会话模式及写入可撤销须实测 |
| Claude.ai | [公开页面](https://claude.ai/new)首屏含 `textarea#static-composer-input`（首屏占位）；[厂商 CSS](https://assets-proxy.anthropic.com/claude-ai/v2/assets/v1/c6a992d55-14JvF2pE.css)含 ProseMirror/tiptap；[适配器源码](https://github.com/dliedke/ChatGPTExtension/blob/f1fe36e2bb0737756a3d92ed2ed43f36230e1d13/ai-config.json)针对富文本 | SSR 占位不能视为真实实例；登录态、富文本模式和带附件均需适配 |
| Gemini | [官方公开页面](https://gemini.google.com/app)内联样式包含 `rich-textarea .ql-editor`，第三方配置同样匹配它 | 可称 Quill-like 结构，不能仅据类名确认 Quill 包、版本或实例可访问；未查到当前通用写入 API |
| DeepSeek | [网页版](https://chat.deepseek.com/)本次公开匿名请求返回 HTTP 202 空体，未拿到可用编辑器 HTML；[第三方适配器源码](https://github.com/dliedke/ChatGPTExtension/blob/f1fe36e2bb0737756a3d92ed2ed43f36230e1d13/ai-config.json)使用 `textarea#chat-input` | **未查到**当前官方编辑器框架；textarea 只是适配器佐证，须在目标版本实测。四站均无足够证据认定为 Lexical |

**工程建议（推断）：**

1. adapter 按“当前站点＋确切可编辑节点＋上下文模式”匹配，先定位获得焦点的真实节点，再核对可编辑、非密码、非只读、目标唯一、页面未导航。不要读整个页面；待 API 返回时校验 tab/frame、节点、草稿、选区和版本号。输入变化过就只显示预览。
2. 标准 `textarea/input` 用明确验证过的 value/selection 路径，按需要用原生 setter 或范围编辑并发出冒泡的 input，再模拟用户继续手动键入后检查前端状态是否保留。React 受控值可能随重渲染回滚，改 DOM 或发合成事件不是成功证明。单独对 history undo 断言，不把 `setRangeText` 推定为建立原生撤销事务。[React textarea](https://react.dev/reference/react-dom/components/textarea)、[MDN setRangeText](https://developer.mozilla.org/en-US/docs/Web/API/HTMLTextAreaElement/setRangeText)（2026-12-08）。
3. 富文本不设 `innerHTML` 或直接删所有 DOM 子项，不因看到 `.ProseMirror` 就访问页面私有实例。对于自己掌控的 ProseMirror 文档，应由 editor transaction 更新；第三方网站不承诺暴露实例。在受支持页面对纯文本替换测试浏览器编辑路径（如已废弃、但特定环境保存 undo history 的 `execCommand('insertText')`）；Claude 的[适配器维护记录](https://github.com/opencues/opencues/blob/dc4ce86ae4a5db791a48c1f67810084ebf05bba0/integrations/chrome/CLAUDE.md)曾记录一次编辑拆成两次撤销。无法确保编辑状态、富文本 mention/附件或 Ctrl+Z 时，直接提供复制/手动粘贴。合成 `beforeinput`／`paste` 不等同由用户发起的浏览器编辑；不借调试器权限当商店发布捷径。[ProseMirror transactions](https://prosemirror.net/docs/guide/)、[MDN execCommand](https://developer.mozilla.org/en-US/docs/Web/API/Document/execCommand)、[Chrome Content Scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)（2026-12-08）。
4. 从 compositionstart 到 compositionend 阻止接受写回，并检查 `isComposing`；不要只依赖 keydown。预览在扩展的可控 UI 展示纯文本；取消从不改动。自带撤销仅在草稿仍与上次提交后的快照一致时恢复，避免覆盖用户后续键入。冒烟用真实用户操作验证：多段落、空行、中英输入法、撤销/重做、前端重渲染、同页面切会话、后台标签/失焦、粘贴失败、附件、权限撤销；禁止模拟 Enter 或点击 Send。[MDN InputEvent](https://developer.mozilla.org/en-US/docs/Web/API/InputEvent/isComposing)、[MDN beforeinput](https://developer.mozilla.org/en-US/docs/Web/API/Element/beforeinput_event)（2026-12-08）。

### 3.2 Manifest V3、Chrome Web Store 与 Microsoft Edge Add-ons

**结论｜已核实：** `Alt+Shift+S` 符合 Chrome 普通扩展命令的组合键规则，不代表在所有设备上可用；它不符合全局命令默认组合键规则。两个商店都没有在本次打开的规则中写出「BYOK 一定获准」；提交材料必须说明真实数据流。**推断：** Chrome 走最小权限、一次触发、显式目的地披露的路径；Edge 单独验证，不把 Chrome 的结论平移过去。

- **快捷键。** 快捷键需有 Ctrl 或 Alt，Shift 可选，不支持 Ctrl+Alt（AltGr 冲突）；最多设四条推荐键位；Chrome/系统保留键、其他扩展、输入法可能抢占。全局默认键只准 Ctrl+Shift+0–9，用户可在快捷键设置手动重绑。首次打开用 `commands.getAll()` 检查是否真的绑定；给行动按钮和重绑入口，不抢裸 Tab，不拿全局键代替 Windows 原生热键。[Chrome Commands](https://developer.chrome.com/docs/extensions/reference/api/commands)（2026-12-08）
- **最小访问。** 仅用户触发时读当前受支持站点的草稿。优先用 `activeTab` + `scripting`，不要求 `<all_urls>`；对用户选中的 HTTPS API 源按需请求 host permission。由扩展 service worker 处理网络和 Key，不把 Key 发给内容脚本，不接受内容脚本指定任意 URL；供应商改域时必须重新展示目的地并授权，避免凭据误发。模型输出只当数据、纯文本显示；可执行 JS 必须随扩展包交付。[activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)、[Cross-origin requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests)、[CWS Privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)（2026-12-08）
- **凭据与传输。** 默认 Key 会话内存，不跨重启；`storage.local` 是本地存储，不是加密保险箱；不要用 `storage.sync` 存密钥。若要「记住我」，让用户明示选择并实现口令加密解锁或原生凭据存储；不把解密密钥和密文同存。调试日志、崩溃报告、默认遥测都不写 Key、草稿；UI 明写「不会提交聊天，但会把这份草稿发送到你选择的 API」。提供清除凭据和数据的操作。[Chrome Storage](https://developer.chrome.com/docs/extensions/reference/api/storage)、[Protect user privacy](https://developer.chrome.com/docs/extensions/develop/security-privacy/user-privacy)（2026-12-08）
- **Chrome 审核。** 官方要求单一用途、最少数据、符合 Limited Use，隐私政策和后台勾选与真实行为一致；在数据处理前明显披露并在适用时取得肯定同意。有关用户指定服务器的 FAQ 示例不能自动推定为 AI API 豁免。填写权限理由、数据去向、保持多久和用途，给审核员可复现的测试步骤及不含正式密钥的测试办法：例如离线演示 + 隔离限额测试账号／端点；离线演示不替代审核员验证实际 BYOK。[CWS Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies)、[User Data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)、[Test instructions](https://developer.chrome.com/docs/webstore/cws-dashboard-test-instructions)（2026-12-08）
- **Edge 审核。** 1.5.2–1.5.6 要有隐私政策、明确数据实践与第三方、适当加密；第三方共享条文比「用户点了同意即可」更窄，高敏感信息另有限制。**未查到**官方专门解释用户直连自选模型端点是否一定落在允许范围。发行建议：只传本次文字；不经项目方服务、不转发会话史；在 Partner Center 描述确切链路及测试步骤；有疑义先小范围提交核验，不承诺通过。Chrome、Edge 分别测试授权撤销后扩展如何降级。[Edge Developer Policies §1.5](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies)、[Publish in Partner Center](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)（2026-12-08）

### 3.3 Windows C++/Qt

**结论｜推断：** 首版正式承诺「明确选中文本的预览与复制」，在通过实测的编辑器提供原位替换；不承诺读写任意进程、控件或整篇文档。不提权、不装内核驱动、不读密码框。Qt 做托盘、设置和预览；Win32/COM 负责前台交互，编辑器与规则引擎解耦。用全局热键自动开始是可行的，但不自动接管焦点、不替用户按 Enter。

| 路径 | 能做什么 | 已知边界和工程建议 |
|---|---|---|
| `RegisterHotKey` + UI Automation | 获取焦点、检查 `IsPassword`／只读，TextPattern 可读正文/选区；ValuePattern 可在支持控件设置整个值 | TextPattern 不等于可写；ValuePattern 没有通用的“替换选区”，可能重置样式与撤销。Win32 Edit、WPF、Chromium/Electron、Office 分开测；窗口可读不代表可安全原位写。UIA 出错或不确定时给复制按钮。[RegisterHotKey](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerhotkey)、[TextPattern](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-implementingtextandtextrange)、[ValuePattern](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-implementingvalue)（2026-12-08） |
| 剪贴板 + `SendInput` | 用户选区后触发 Ctrl+C，预览，确认才执行粘贴；许多常规桌面应用支持 | UIPI 不允许向更高完整性进程注入；还会遇到自定义快捷键、终端、远程桌面、异步剪贴板、富格式丢失、以及预览期间焦点改变。记录目标 HWND、进程、选区及剪贴板序列；粘贴前重新验证，无把握就只提供复制。不要用固定 sleep 当作成功凭据，也不要恢复时覆盖用户刚复制的内容；必须明确是否会改剪贴板。[SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)、[GetClipboardSequenceNumber](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclipboardsequencenumber)、[PowerToys Advanced Paste](https://github.com/microsoft/PowerToys/tree/main/src/modules/AdvancedPaste)（2026-12-08） |
| TSF 文本服务 | 在宿主暴露的文本上下文中请求受控读写，能与组合输入协作 | 要实现 COM 文本服务和编辑会话，部署与兼容成本更高，遇到非 TSF 控件仍不通用；首版不选。非剪贴板模拟输入与兼容性可参考 [espanso](https://github.com/espanso/espanso)，不要把它当对任意输入框读写的证明。[ITfContext::RequestEditSession](https://learn.microsoft.com/en-us/windows/win32/api/msctf/nf-msctf-itfcontext-requesteditsession)（2026-12-08） |

**建议的验收矩阵：** 记事本／浏览器标准输入框／Chromium 富文本／Electron（VS Code 普通编辑区和终端分别记录）／Office／Qt 自测宿主。测试中文组字、emoji、换行、反向选区、焦点被夺走、剪贴板竞争、超时、撤销、密码框与权限边界。对每个宿主分别发布「读取选区／粘贴／可撤销／仅复制」的结果，不能从 Windows 官方 API 文档推出某个宿主已经通过。本次未对上述原生宿主逐一实测。Windows 如需持久存 Key，可用用户范围 [DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata)，不是防同账号恶意进程（2026-12-08）。

## 4. 发布、简历和名称

**结论（推断）：** 先在中文和英文各一个能让人真正试用的社区找五到十个用户，别把排行榜当留存。简历重点写你实际处理的浏览器状态、回滚、最小权限和对照实验。名称可以继续作工作名，不能据此断言可以注册。下面事实和检索均查证于 2026-12-08 UTC。

### 4.1 开源发布：首批用户和第二批曝光不是一件事

- **V2EX「分享创造」适合国内早期反馈。** [Samzong 2025-06-11 的 Prompt 管理器发布帖](https://www.v2ex.com/t/1137960)有 6 条回复，读者举出代替工具，作者说明使用场景。[JohnTang 2025-11-22 的开源填入 Prompt 扩展发布帖](https://www.v2ex.com/t/1174396)是多站编辑器相邻案例。[2026-07-29 WebCLI 作者帖](https://www.v2ex.com/t/1230768)里，读者指出富文本吞输入并质疑相对竞品价值，作者回应并在 09-17 补上源码。互动不等于安装，部分是作者回复。建议公开一个“这条改写越权了吗”的本地可操作例子，请读者指出错的范围；给会中英混输的人一键提交复现信息，不收草稿/Key。
- **Show HN 先做可操作而非只有落地页。** [OpenRepoPrompt 作者 2025-04-07 帖](https://news.ycombinator.com/item?id=43580598)收到了 XML/纯文本与 Linux 相关反馈，核查时可见 9 分、8 条评论。[2026 年作者发布的 Juggler](https://news.ycombinator.com/item?id=48883305)用可查看上下文和操作/撤销的具体能力介绍开源开发工具。[2026 HN Companion](https://news.ycombinator.com/item?id=46962942)从开源插件补上 Web 试玩以减小安装顾虑；帖内既有人反馈长期使用、提交 issue，也有人试后说不需要。[Show HN 规则](https://news.ycombinator.com/showhn.html)要求东西能亲手试，尽量无注册门槛，不拉票。建议做明确标为“录制回放”的免 Key 体验，另设真实 BYOK 路线。
- **HelloGitHub 与 Product Hunt 更适合稳定版本后的曝光。** [HelloGitHub 第 111 期第 35 项](https://github.com/521xueweihan/HelloGitHub/blob/master/content/HelloGitHub111.md)收录了 `linshenkx/prompt-optimizer`，有[项目独立页](https://hellogithub.com/en/repository/linshenkx/prompt-optimizer)。[Onlook for Web 于 2025-08-25 的 Product Hunt 发布](https://www.producthunt.com/products/onlook-2?launch=onlook-for-web)当日第 4；已有产品扩张，不是零到一获客证明。等安装文档、已知限制、带坏例的结果齐再投，未测到活跃人数就写未查到，不把评论、榜单、star 换算为用户。
- **建议的观测：** 有明确同意的试用小队记录“看见→安装→成功触发→接受/主动保留原文→七天后再次触发”各步分母，另问“出现坏建议会不会卸载”。无需未经同意的遥测。做失败复现在 issue 加上站点、构建号与故障类型；原始对话、账号、密钥不需要。覆盖率是人群和样本口径，不是好看的图。

### 4.2 简历：用能被面试官追问的工程取舍取代技术栈清单

**已核实：** [Atlassian 工程面试指南](https://www.atlassian.com/company/careers/resources/interviewing/engineering)谈到设计取舍、可靠性、成本及既有项目技术挑战；[Automattic 招聘流程](https://automattic.com/work-with-us/how-we-hire-developers/)用贴近实际工程的任务观察问题分析和沟通。[Google 上海 SWE 暑期实习 JD](https://www.google.com/about/careers/applications/jobs/results/95046224276529862-software-engineering-intern/)把展示技术项目列为 Preferred qualification。这是这些雇主公开的考察点，不是所有招聘方的统一标准；**未查到**“调用第三方 API 本身扣分”或最低 star 数的一手规则。

**建议：** 让仓库能现场演示四件事：① 中文组字时拒绝回填，旧响应不会覆盖后来输入，撤销能恢复；② 一份 ADR 解释为什么不用 `innerHTML` 和全域权限；③ 固定预算的原文／普通改写／规则卡盲评与失败样例；④ 数据流图和不会泄露凭据或草稿的日志测试。只写“接入 10 个模型、开发 AI 优化器”而没有可靠性与效果证据，会显得像薄封装（推断）。Windows C++/Qt 未完成就只写路线图；已落地才写覆盖的控件范围和明确不支持的行为。简历可用的模板（不凭空填数字）：

> 实现 [N] 种 Web 编辑器的异步写回、冲突保护与撤销；在 [N] 条独立留出样本上，规则卡相较等预算通用改写的配对收益为 [x，95% CI]，并公开失败样例及复现脚本。

### 4.3 名称：没有查到完全同名实例，不是商标放行

- **GitHub 已实查：** [仓库搜索](https://github.com/search?q=SeizeYourAttention%20in%3Aname&type=repositories)分别用 `SeizeYourAttention in:name`、`seize-your-attention in:name`、`seize_your_attention in:name`、`"Seize Your Attention" in:description`，四项可见结果为空；不含私库/未索引产品。
- **软件商店有限实查：** [Chrome Web Store](https://chromewebstore.google.com/search/Seize%20Your%20Attention)首屏未见完全同名标题，仍有后页；其他商店未查到可复核的同名产品详情，非全量检索。
- **美国 USPTO 已实查：** [Trademark Search](https://tmsearch.uspto.gov/search/search-information)进入 Field tag and Search builder，`CM:"seize your attention"`、Live/Dead、无类别限制，结果 No results found。[USPTO 说明](https://www.uspto.gov/trademarks/search/likelihood-confusion)明确混淆可能来自近似外观、发音、含义及相关商品服务；精确无结果不等于没有近似冲突。
- **WIPO 已实查、中国未完成：** [WIPO Quick Search](https://branddb.wipo.int/en/quicksearch)精确匹配 Brand name `Seize Your Attention`，不筛国家或类别，无结果。[WIPO 官方页面](https://www.wipo.int/en/web/global-brand-database)提示应另查国家/地区注册簿。[中国商标网](https://sbj.cnipa.gov.cn/trademark-query)入口已打开，未取得中国全库结果；[CNIPA](https://www.cnipa.gov.cn/art/2025/10/20/art_707_438.html)说明查询有滞后、只供参考。不能写“中国无冲突”。

**名称建议（推断）：** 可加描述性副标题 `An evidence-backed prompt editor`；先用名称开发和招募试用，正式商业化前对目标国家、下载软件与在线软件服务、近似拼写/同音/中译名及未注册使用做进一步核查。此处是公开来源初筛，不是专业法律清查。

## 对这个项目的 5 条具体建议

按预计收益排序。以下均是项目建议，尚未实证。

1. **把“可审计的最小改写”做成核心交互，而不是改写结果下面摆链接。** 一张卡记录卡版本、适用条件、官方小节、是直接建议还是本项目推导；每个实质变更记录原文范围、替换文本、卡 ID、理由及类型（补充／澄清／可选）。Key、角色、时限、数字、引用和“不做什么”建保护清单。改动可逐条接受，互相依赖或重叠时成组处理；无足够依据时原样或另列澄清，不强制输出变更。出处由本地卡片索引解析，不让 LLM 自造链接。依据：第 1 节说明解释和纯改写都不是空白；[Anthropic 指南](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)并非所有建议跨模型通用；[pstack /sharpen](https://github.com/cursor/plugins/blob/main/pstack/skills/sharpen/SKILL.md)强调不代做产品偏好决定。**不做代价：** 卡片变成营销出处，创作者无法核实规则是否真的适用。
2. **先锁评测协议再调卡片。** 70 条至少分开发和锁定评估；保留中文、英文、数值限制、明确否定、闲聊、已经写好的稿、素材不足、跨任务及域外输入。原稿/普通改写/规则卡三组，做去检索或错误卡等消融；盲评前先冻结通过条件，报告不改率、误改率、硬约束触犯、成对胜平负、成本延迟和置信区间。依据：第 2 节的裁判偏差和意图数据缺口。[Anthropic Evals](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests)（2026-12-08）。**不做代价：** BLEU 类相似度或裁判偏好会掩盖用户意图改变，把回归样本当测试会高估收益。
3. **把“未写错框／未发消息／可以安全回退”作为发布门槛。** 首发先选两站中能通过矩阵的站，不强求四站同时上线。编辑事务与 AI 调用隔离，承诺写入前 revalidate；过期、组字、附件不明、失焦或未知 DOM 一律转为预览＋用户复制。不强依赖模拟 Enter 或私有 React state，公开兼容表和断言结果。依据：第 3 节；[Chrome Content Scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)（2026-12-08）。**不做代价：** 一个丢草稿或覆盖别人工作成果的缺陷就会抵消质量收益，还增加站点改版维护成本。
4. **把隐私和 API 兼容当成工程合同，不当成宣传语。** 默认不读上下文、不留草稿；Key 仅本地受控保存，明示每次只把哪一段发给哪个域，按域授权。供应商 adapter 明确承诺的协议子集（例如 Chat Completions 的纯文本非流式首版、结构字段校验、超时可取消和拒绝时保留原稿）；“OpenAI 兼容”不等于所有网关都支持全部功能。先用固定端点和隔离审核模式验证商店，再考虑自定义 Base URL 和原生协议。依据：第 3 节政策与 [DeepSeek Quick Start](https://api-docs.deepseek.com/)（2026-12-08）。**不做代价：** 易泄漏 API Key／草稿，或出现能安装但首个调用失败的产品。
5. **把第一个发行版当成带证据的用户试验，不先做 Windows 全兼容。** 双语 README 先告诉别人“什么时候它不会改”，用原句→候选→用户拒绝一项→最终答案的真实演示。不计安装当成功，试用者能用自己的例子复现且愿第二次启用更重要；GitHub Release 放验证命令、数据许可、版本号、失败样例和原始匿名结果。简历只写实测的分母/环境，另加个人承担的工程环节。依据：第 4 节发布案例和第 2 节评测设计。**不做代价：** 同时维护 Chrome、Edge、四站和 Windows，分散项目证据和面试可讲的工程主线。
