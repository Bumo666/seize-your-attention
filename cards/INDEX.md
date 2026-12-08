# Rule Cards Index

Total cards: 48 (24 Anthropic, 24 pstack)

| id | title_zh | task_types | weight | source |
| --- | --- | --- | --- | --- |
| anthropic.avoid-overengineering | 严格限制改动范围，拒绝过度设计 | coding, debugging, refactor | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.clean-up-scratch-files | 结束前清理临时脚本与草稿文件 | agent, coding, data, debugging | 1 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.commit-to-one-approach | 选定可行方案后推进到底 | coding, agent, general | 1 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.competing-hypotheses | 建立竞争假设并逐一证伪 | research, debugging, data, learning | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.confirm-irreversible-actions | 高风险或不可逆操作前先确认 | agent, coding, data | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.cross-verify-sources | 跨多个独立信源交叉核实事实 | research, learning, writing, data | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.define-success-criteria | 动手前先明确合格标准 | general, writing, design, learning | 2 | [Anthropic Prompt Engineering Overview](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview) |
| anthropic.distinctive-visual-design | 确立鲜明统一的视觉层级与风格 | design, coding | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.generalize-beyond-test-cases | 实现通用逻辑而非迎合样例硬编码 | coding, debugging, data | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.give-the-why | 结合实际使用场景理解并泛化限制条件 | writing, design, coding, general | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.ground-in-quotes | 长文分析前先摘录原文关键引文 | research, data, learning, writing | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.illustrate-with-diverse-examples | 用典型加边界的多样示例阐明规则 | learning, writing, design, general | 2 | [Anthropic Effective Context Engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) |
| anthropic.investigate-before-answering | 先查阅相关文件再下结论 | coding, debugging, research, agent | 3 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.load-context-just-in-time | 先看结构线索再按需加载细节 | agent, data, research, coding | 3 | [Anthropic Effective Context Engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) |
| anthropic.parallelize-independent-lookups | 并行执行互不依赖的检索与读取 | agent, research, coding | 1 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.persist-progress-notes | 长任务中用外部笔记持续记录状态 | agent, research, coding, general | 2 | [Anthropic Effective Context Engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) |
| anthropic.plain-text-math | 使用纯文本可直接阅读的数学记号 | learning, data, writing | 1 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.prose-over-bullet-lists | 用连贯段落展开论述而非堆砌要点 | writing, research, learning | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.recommend-before-editing | 意图偏探讨时先给方案再改文件 | coding, refactor, design, agent | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.reflect-after-tool-results | 审视每次工具返回结果再决定下一步 | agent, debugging, research, data | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.role-perspective | 以对应领域的专业视角审视问题 | learning, writing, research, general | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.self-check-before-finishing | 输出前逐项复核计算与约束条件 | data, learning, coding, general | 2 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.skip-preamble | 直接输出结果，省去寒暄铺垫 | writing, data, coding, general | 1 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| anthropic.summarize-tool-actions | 多步工具调用后给出简明事实小结 | agent, coding, research | 1 | [Anthropic Prompting Best Practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) |
| pstack.architect-sketch-two-shapes | 写代码前先草拟两种接口形态对比 | design, coding, refactor | 3 | [pstack /architect](https://github.com/backnotprop/pstack/blob/main/skills/architect/SKILL.md) |
| pstack.attack-the-premise | 连续修复失败时先检验背后的共同前提 | debugging, research, data, agent | 3 | [pstack /principle-attack-the-premise](https://github.com/backnotprop/pstack/blob/main/skills/principle-attack-the-premise/SKILL.md) |
| pstack.benchmark-vet-the-number | 报告性能数据前核实有效执行、波动与瓶颈 | data, coding, research | 3 | [pstack /benchmark-checklist](https://github.com/backnotprop/pstack/blob/main/skills/benchmark-checklist/SKILL.md) |
| pstack.blast-radius-prove-safety-fact | 追踪隐性下游耦合并用运行证据验证安全前提 | refactor, debugging, coding | 3 | [pstack /blast-radius](https://github.com/backnotprop/pstack/blob/main/skills/blast-radius/SKILL.md) |
| pstack.boundary-discipline | 在系统边界一次性解析校验，保持核心纯函数 | coding, refactor, data | 2 | [pstack /principle-boundary-discipline](https://github.com/backnotprop/pstack/blob/main/skills/principle-boundary-discipline/SKILL.md) |
| pstack.build-the-lever | 先手工核对单条样例，再写脚本批量执行验证 | data, refactor, agent, coding | 2 | [pstack /principle-build-the-lever](https://github.com/backnotprop/pstack/blob/main/skills/principle-build-the-lever/SKILL.md) |
| pstack.diataxis-single-doc-mode | 按单一文档模式组织内容，不混杂体裁 | writing, learning | 2 | [pstack /technical-writing](https://github.com/backnotprop/pstack/blob/main/skills/technical-writing/SKILL.md) |
| pstack.direct-reader-sentences | 每句只表达一层意思，前置条件写在动作之前 | writing, learning, general | 2 | [pstack /technical-writing](https://github.com/backnotprop/pstack/blob/main/skills/technical-writing/SKILL.md) |
| pstack.exhaust-design-space | 面对开放设计问题先给出两三种方案横向对比 | design, writing | 2 | [pstack /principle-exhaust-the-design-space](https://github.com/backnotprop/pstack/blob/main/skills/principle-exhaust-the-design-space/SKILL.md) |
| pstack.fix-root-causes | 追查并修复第一现场根因，不用防御分支掩盖故障 | debugging, coding | 3 | [pstack /principle-fix-root-causes](https://github.com/backnotprop/pstack/blob/main/skills/principle-fix-root-causes/SKILL.md) |
| pstack.foundational-data-shape-first | 写业务分支前先定好核心数据结构与访问路径 | coding, design, data | 3 | [pstack /principle-foundational-thinking](https://github.com/backnotprop/pstack/blob/main/skills/principle-foundational-thinking/SKILL.md) |
| pstack.laziness-smallest-diff | 优先做减法，用最小干净改动解决问题 | refactor, coding, debugging | 2 | [pstack /principle-laziness-protocol](https://github.com/backnotprop/pstack/blob/main/skills/principle-laziness-protocol/SKILL.md) |
| pstack.make-operations-idempotent | 让状态变更操作具备幂等与断点重跑能力 | data, coding, agent | 2 | [pstack /principle-make-operations-idempotent](https://github.com/backnotprop/pstack/blob/main/skills/principle-make-operations-idempotent/SKILL.md) |
| pstack.reframe-disambiguate-problem | 描述对应多种问题时先给出区分信号 | general, debugging, research, learning | 2 | [pstack /reframe](https://github.com/backnotprop/pstack/blob/main/skills/reframe/SKILL.md) |
| pstack.reframe-expert-vocabulary | 将大白话需求映射为精准专业术语与邻域解法 | learning, research, design, general | 3 | [pstack /reframe](https://github.com/backnotprop/pstack/blob/main/skills/reframe/SKILL.md) |
| pstack.restate-goal-first | 动手前先用自己的话复述核心目标 | general, design, refactor, writing | 2 | [pstack /in-your-own-words](https://github.com/backnotprop/pstack/blob/main/skills/in-your-own-words/SKILL.md) |
| pstack.sequence-verifiable-units | 拆分为每步可独立验证的小单元顺序推进 | refactor, agent, coding | 2 | [pstack /principle-sequence-verifiable-units](https://github.com/backnotprop/pstack/blob/main/skills/principle-sequence-verifiable-units/SKILL.md) |
| pstack.sharpen-outside-check | 要求给出不依赖自评的外部验收证据 | coding, research, data, writing | 3 | [pstack /sharpen](https://github.com/backnotprop/pstack/blob/main/skills/sharpen/SKILL.md) |
| pstack.sharpen-prototype-empirical-forks | 可实测的分歧用实验验证，偏好选择留给用户 | coding, data, design, agent | 2 | [pstack /sharpen](https://github.com/backnotprop/pstack/blob/main/skills/sharpen/SKILL.md) |
| pstack.sharpen-rawest-material | 从最原始的一手材料入手而非二手摘要 | research, data, debugging, learning | 2 | [pstack /sharpen](https://github.com/backnotprop/pstack/blob/main/skills/sharpen/SKILL.md) |
| pstack.subtract-before-you-add | 扩写或演进前先清理废弃分支与冗余内容 | refactor, coding, writing | 2 | [pstack /principle-subtract-before-you-add](https://github.com/backnotprop/pstack/blob/main/skills/principle-subtract-before-you-add/SKILL.md) |
| pstack.tdd-failing-test-first | 修 Bug 前先写出能稳定复现失败的测试 | debugging, coding | 3 | [pstack /tdd](https://github.com/backnotprop/pstack/blob/main/skills/tdd/SKILL.md) |
| pstack.test-observable-behavior | 针对外部可观测行为写测试，不绑定内部实现 | coding, refactor, debugging | 3 | [pstack /principle-test-behavior-not-implementation](https://github.com/backnotprop/pstack/blob/main/skills/principle-test-behavior-not-implementation/SKILL.md) |
| pstack.unslop-cut-ai-tells | 剔除 AI 腔套话，用具体事实与平实动词表达 | writing, research, general | 3 | [pstack /unslop](https://github.com/backnotprop/pstack/blob/main/skills/unslop/SKILL.md) |
