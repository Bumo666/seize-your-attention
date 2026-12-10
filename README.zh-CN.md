<div align="center">

# Seize Your Attention

**在任意 AI 聊天框里按下 `Alt+Shift+S`——不把你随手写的话改写成又长又套话的提示词，而是先问你 1–3 个专家开工前最想搞清楚的问题，再把你的回答接回你原本的话后面。**

[![CI](https://github.com/Bumo666/seize-your-attention/actions/workflows/ci.yml/badge.svg)](https://github.com/Bumo666/seize-your-attention/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Chrome%20%2F%20Edge-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)

[为什么追问](#为什么是追问而不是改写) ·
[工作原理](#工作原理) ·
[效果评测](#效果评测) ·
[快速开始](#快速开始) ·
[开发指南](#开发指南) ·
[English](README.md)

</div>

<p align="center">
  <img src="docs/img/demo.zh.webp" alt="Seize Your Attention 针对一句粗糙的 SQL 需求提出三个问题，并把回答接在原话后面" width="800" />
  <br />
  <sub>画面里的问题是 Step-5 的真实回答：评测时录下一次，在演示舞台上回放（<a href="scripts/record-demo.mjs">scripts/record-demo.mjs</a>，<a href="demo/recorded-reply.json">录下的问题</a>）。结尾的两段 SQL 是同一个模型分别对“原话”和“补充后”的真实回答（<a href="demo/recorded-answers.zh.json">录下的回答</a>）。原话一字不改，只在后面接上你的回答。</sub>
</p>

<details>
<summary>深色主题预览</summary>
<br />
<p align="center">
  <img src="docs/img/ask-panel-dark.zh.webp" alt="Seize Your Attention 深色主题面板（带一键选项与来源链接）" width="520" />
  <br />
  <sub>深色主题面板：提供一键选项、自由输入、专家清单来源链接与实时预览。</sub>
</p>
</details>

---

## 为什么是追问而不是改写

大多数“提示词优化工具”的做法，是把你简短的提问改写成一大段更复杂的要求。我们一开始也这么做了——从 Anthropic 官方提示词指南和 poteto 的 pstack 中提炼了 48 张规则卡片，让大模型把它们揉进用户的提问里——然后做了实测。

**结果回答反而变差了。** 在盲测两两对比中，改写后的提问输给了原始提问（**2 胜 9 负**）。那些凭空加上的“专家级要求”只会让回答变得更冗长、更保守，而且网页聊天框里的 AI 手头并没有你的代码、数据或工具去落实这些要求。

一句随手写的提问，真正缺的其实是**只有你知道的背景信息**：比如数据库用的是 MySQL、已取消的订单不算在内、程序崩溃发生在遍历 vector 时做删除操作。这些信息 AI 猜不到，再怎么换说法润色也变不出来。所以 Seize Your Attention 选择**先向你确认**。

## 核心特性

- **绝不篡改你的原话** — 你的原始内容一字不动；补充进去的每一句话都来自你的回答（点选预设选项或自己输入），插入前可实时预览最终内容。
- **每个问题都有据可查** — 背后是提炼自 Anthropic 文档与 pstack 实践手册的 53 张追问清单卡片（[`cards/intake/`](cards/intake/)），每个问题下方都会标明对应条目并附带原文链接。
- **该沉默时绝不打扰** — 表达已经足够清晰、或者只是随口闲聊的提问，不会弹出任何问题。
- **可控且随时可撤销** — 绝不会替你自动发送消息；按 `Ctrl+Enter` 将补充后的内容写回输入框，按 `Ctrl+Z` 即可一键恢复原提问。
- **自带密钥，也可离线试用** — Chrome / Edge 浏览器扩展（Manifest V3），支持任意 OpenAI 兼容接口；没有密钥也可以在清晰标注的模拟模式下本地体验。
- **保留传统改写模式** — 如果你仍需要完整改写，设置里依然保留了基于 48 张工作卡片（[`cards/anthropic`](cards/anthropic) 与 [`cards/pstack`](cards/pstack)）的经典改写模式。

## 工作原理

```mermaid
flowchart TD
    A["你的原始提问 (Alt+Shift+S)"] --> B["53 张追问卡片：专家开工前会先问什么"]
    B --> C1
    subgraph LLM ["单次大模型调用"]
        C1["1. 设想 3 个可能打出这句话的不同用户"] --> C2["2. 对照清单起草候选问题并评估影响度"]
        C2 --> C3["3. 保留 ≤ 3 个最能区分不同意图的提问"]
    end
    C3 --> D["追问面板：一键选项 + 自由输入，实时预览"]
    D --> E["Ctrl+Enter：原话 + 你的回答，安全写回输入框"]
```

追问卡片提炼自 pstack 实践手册与 Anthropic 官方提示词文档，全部以我们自己的语言重新整理，并保留原文链接。

<details>
<summary>研究依据与设计资料</summary>

- **提问筛选方法**：参考澄清式对话相关研究中的“歧义分化度（interpretation divergence）”与“信息期望价值（expected value of information）”，详见 [`docs/research/2026-12-09-clarify-literature.md`](docs/research/2026-12-09-clarify-literature.md)。
- **追问卡片库**：53 张 YAML 卡片及来源链接位于 [`cards/intake/`](cards/intake/)，背后的调研整理见 [`docs/research/2026-12-09-intake-research.md`](docs/research/2026-12-09-intake-research.md)。
- **经典改写模式**：原有的 48 张工作卡片位于 [`cards/anthropic`](cards/anthropic) 与 [`cards/pstack`](cards/pstack)，可在设置中切换启用。

</details>

## 效果评测

评测脚本 [`scripts/eval-elicit.ts`](scripts/eval-elicit.ts) 包含覆盖 10 类真实任务的 **60 条粗糙提问**，以及 **10 条无需追问的简单提问**，划分为开发集（dev）和留出测试集（holdout）。

每条提问都配有 3–5 条只有用户本人知道的**隐藏事实**。评测时，由模拟用户严格依据这些隐藏事实回答工具提出的问题，再让模型基于最终提问作答；最后由来自两个不同模型家族的裁判，在已知用户真实处境的前提下，以正反两种顺序对匿名答案进行盲测对比。

| 对照组 | 最终提问内容 |
|---|---|
| A | 用户的原始提问 |
| B | Seize Your Attention（结合追问卡片提问 → 拼接用户回答） |
| C | 同上，但不使用追问卡片 |
| O | 理想上限（Oracle）：原始提问 + 全部隐藏事实 |
| A′ | 用原始提问再回答一次（随机波动基线） |

**留出集结果**：30 条调参时从未用过的真实提问，跑之前就把配置冻结了。提问、作答、模拟用户都用 Step-5；平局算半场，方括号里是 95% 配对自助法置信区间。

| 对比 | 裁判 1（Step-5） | 裁判 2（gpt-6.2-sol） |
|---|---|---|
| **B vs A**：追问后 vs 原始提问 | **70.0%** [56.7, 81.7] | **63.3%** [50.0, 76.7] |
| B vs A′：同一轮生成的对照 | 66.7% [53.3, 80.0] | 68.3% [53.3, 81.7] |
| A′ vs A：随机波动基线 | 48.3% | 45.0% |
| O vs A：理想上限 | 100% | 96.7% |
| B vs C：用卡片 vs 不用卡片 | 55.0% [38.3, 71.7] | 48.3% [31.7, 65.0] |

- 问 0–3 个问题、把回答接在原话后面，明显优于原始提问，远高于随机波动，两个裁判结论一致。
- 它补上了与理想上限之间约 33%–46% 的差距。10 条简单提问里有 9 条没有被追问，中位延迟 6.6 秒。
- **没有被证实的部分**：在留出集上，追问卡片**没有**赢过“让模型自己决定问什么”（B vs C 打平）。卡片的价值在于让每个问题都能追溯到有出处的清单条目，我们不声称它能让答案更好。

所有评测记录、原始数据以及我们在自测过程中发现的评测缺陷，均完整公开在 [`eval/RESULTS.md`](eval/RESULTS.md)。

## 快速开始

有两种用法：

- **模拟模式**：用本地卡片里预设的问题演示完整流程，**不需要任何密钥、不联网**，建议先从这里试。
- **真实模式**：向真实模型提问，需要填**你自己的** API 密钥。插件里**没有内置任何密钥**，也不会使用别人的密钥。

本地试用模拟模式：

```bash
npm install
npm run build:ext        # 构建扩展到 extension/dist
npm run demo             # 在 http://localhost:5178 启动演示页面
```

1. 在 Chrome 或 Edge 地址栏打开 `chrome://extensions`，开启右上角的**开发者模式**。
2. 点击**加载已解压的扩展程序**，选择项目中的 `extension/dist` 目录。
3. 访问 `http://localhost:5178`，点进任意输入框后按 `Alt+Shift+S`。
4. 在未配置密钥的情况下，点击**用模拟模式试试**，面板上会标出“模拟模式 · 未调用 AI”。

更详细的图文步骤请参考 [`docs/demo-v0.1.md`](docs/demo-v0.1.md)。

## 配置说明

- **模拟模式（不需要密钥）**：使用本地卡片里预设的问题，不发起任何网络请求，面板上明确标出模拟状态，适合体验面板和快捷键流程。
- **真实模式（填你自己的密钥）**：在扩展设置里填入你自己账号下任意 OpenAI 兼容接口的地址、API 密钥和模型名。密钥只保存在你自己的浏览器里（`chrome.storage.local`，不同步）；提问只发往你填的那个地址，不经过我们的任何服务器（我们没有服务器）。命令行工具用环境变量 `SYA_BASE_URL`、`SYA_API_KEY`、`SYA_MODEL` 配置。
- **追问模式 vs. 改写模式**：默认启用**追问模式**（53 张追问卡片），最多提出 3 个高价值问题并将你的回答拼接在原话之后；如需传统整段改写，可在设置中切换为**改写模式**（48 张工作卡片）。

## 开发指南

```bash
npm run typecheck && npm test          # 严格 TypeScript 类型检查 + 单元测试
npm run test:e2e                       # 真实 Chromium + 本地模拟模型服务，无需密钥
npm run test:sites                     # 可选：不登录的真实网站（Duck.ai、Gemini、Kimi、通义千问），模拟模式，从不发送
npm run pack:ext                       # 生成 Chrome 应用商店上传包 → dist/store/
node scripts/record-demo.mjs --lang zh # 用保存的真实回答重录介绍页动图
npm run sya -- "your rough prompt"     # 命令行工具（需配置 SYA_BASE_URL / SYA_API_KEY / SYA_MODEL）
node scripts/eval-elicit.ts --help     # 评测脚本帮助
```

```text
seize-your-attention/
├── src/
│   ├── core/          # 核心引擎：任务分类、卡片筛选、追问生成、拼接、改写、LLM 客户端
│   └── cli/           # 命令行入口（sya.ts）
├── extension/         # Manifest V3 浏览器扩展（构建产物输出至 extension/dist）
├── cards/
│   ├── intake/        # 53 张追问卡片（YAML，构建时校验）
│   ├── anthropic/     # 提炼自 Anthropic 文档的工作卡片
│   └── pstack/        # 提炼自 pstack 的工作卡片
├── eval/              # 评测提问集、隐藏事实、运行记录与 RESULTS.md
├── scripts/           # 卡片与扩展构建脚本、演示服务器、eval-elicit.ts
├── tests/e2e/         # 基于真实 Chromium 的端到端测试
├── tests/sites/       # 可选：真实聊天网站检查（模拟模式）
└── docs/              # 设计文档、卡片规范、调研报告、任务简报与演示指南
```

<details>
<summary>CI 持续集成检查项</summary>

配置见 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)（`ubuntu-latest`，Node 26）：

1. `npm ci`
2. `npm run typecheck`（严格 TypeScript 检查）
3. `npm test`（Vitest 单元测试）
4. `npm run build:ext`（校验构建卡片并打包浏览器扩展）
5. Playwright 驱动真实 Chromium 运行端到端测试（`tests/e2e/extension.e2e.mjs`，使用本地模拟模型服务，无需 API 密钥）

</details>

## 路线图

- [x] 留出测试集（holdout）评测（见[效果评测](#效果评测)）
- [x] 不用登录的真实网站自动检查（`npm run test:sites`）
- [ ] 在需要登录的网站（ChatGPT / Claude）上手动实测，清单见 [`docs/manual-test.zh-CN.md`](docs/manual-test.zh-CN.md)
- [ ] 上架 Chrome 应用商店
- [ ] Windows 桌面端版本
- [ ] 面向编程 Agent 的提示词支持

## 来源与许可

| 来源 | 许可证 | 使用方式 |
|---|---|---|
| poteto 的 [pstack](https://github.com/backnotprop/pstack) | MIT | 提炼要点并附上链接；完整声明见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) |
| Anthropic 官方提示词工程文档与技术博客 | © Anthropic | 核心思路以我们自己的语言重新表述（未逐句照搬），每张卡片均链接至原文 |
| Rasmus Andersson 的 [Inter](https://github.com/rsms/inter) 字体 | SIL OFL 1.1 | 原样内置于面板；许可证随插件一起发布 |

## 致谢

- 感谢 poteto 开源的 **[pstack](https://github.com/backnotprop/pstack)**，为本项目的追问卡片与工作卡片提供了重要灵感与参考。
- 感谢 **Anthropic 提示词工程文档与技术博客** 提供的系统化方法论。
- 本项目由 **Bumo666** 与一支 AI Agent 团队协作完成（Claude 担任主控，DeepSeek、Step、MiniMax 和 Gemini 系列模型协同执行），协作过程记录见 [`docs/collaboration-log.md`](docs/collaboration-log.md)。

## 许可证

MIT — 详见 [`LICENSE`](LICENSE)。
