# Eval run: dev-v2

- Date: 2026-12-07
- Eval set: dev · random-card ablation D on
- Prompts: 40 (30 real, 10 trivial)
- Rewriter model: step-5
- Worker model: step-5
- Judge model: step-5
- Reasoning effort: rewriter low, judge low

## Limitations

- Judge model equals rewriter model (self-grading): verdicts may favour the rewriter's own style. Use a different-family judge before trusting the numbers.

## Failures

- research-02: answer C: model call failed after 3 attempts: Model returned an empty response
- writing-01: rewrite D: Model returned an empty response

## M1 Intent kept

| Variant | Kept | Checked | Rate | 95% CI (Wilson) |
|---|---|---|---|---|
| B (ours) | 24 | 30 | 80.0% | [62.7%, 90.5%] |
| C (baseline) | 23 | 30 | 76.7% | [59.1%, 88.2%] |

- B intent failures: refactor-03, research-01, research-02, research-03, learning-03, agent-02
- B quality additions (not failures): 35 — debugging-02: 查看相关源码和 vector 的使用位置，定位最早出现无效状态或越界的地方; debugging-02: 修复根因并检查同类调用点; debugging-02: 不要只用判空或捕获异常把崩溃压下去; debugging-02: 说明哪些结论已由源码或运行结果验证，哪些还无法确认; debugging-03: 先列出两三种可能原因及各自的区分现象，再分析最可能的一种; debugging-03: 重点检查事件重复绑定、按钮状态或禁用属性变化，以及异步回调是否影响后续点击; debugging-05: Include the traceback, relevant code, and the real CSV’s header and failing row.; debugging-05: Explain why the sample behaves differently.; debugging-05: Solve the underlying parsing or lookup issue for arbitrary valid CSV inputs rather than special-casing the sample.; debugging-05: Provide a reproducible check using the real CSV confirming the KeyError is fixed.; refactor-02: 先梳理状态、状态间依赖和更新逻辑; refactor-02: 设计清晰的数据结构与职责边界; refactor-02: 让组件只负责渲染和交互调用; refactor-02: 保持现有行为不变; refactor-03: 理清函数之间的数据流，让变量来源和传递路径一目了然; research-01: 以近几年的研究为主; research-01: 关键结论尽量用多个独立来源交叉核实; research-01: 无法核实的信息或获取不到的论文请明确标注，不要编造引用; research-03: 关键结论尽量用多个独立来源交叉核对; research-03: 无法核实的信息请明确标注; data-03: 假设订单表包含订单日期、地区和销售额字段，并注明实际字段名需要替换; data-03: 提供独立的校验查询，核对汇总前后的销售额总计是否一致; writing-01: 开头要自然、有代入感，像在跟读者聊天; writing-01: 不要用空泛的大道理和生硬的总结收尾; writing-02: 措辞诚恳、有担当; writing-02: 清楚交代延期，不找借口，不过度承诺; writing-02: 表达经得起客户转发给领导; design-01: 统一简洁质感; design-01: 注意字体层级、留白和对比; design-01: 背景可有轻微层次; design-01: 不堆砌装饰或使用花哨渐变; learning-03: 说明为什么不能直接说“学习时间越长，成绩就越好”; agent-02: 说明会议具体时间和地点尚未提供，作为行程规划的前提; general-03: 顺序按优先级排列; general-03: 确保厕所和主要区域都能在一小时内过一遍
- C intent failures: coding-01, refactor-01, research-01, research-02, research-03, data-01, learning-01
- C quality additions (not failures): 64 — coding-01: 询问是否需要递归处理子文件夹; coding-01: 询问 PNG 是否需要转换为 JPG，并提醒转换会丢失透明通道; coding-02: 输出错误原因; coding-03: 直接提供完整函数实现，使用 padStart 补零; debugging-02: 请求提供可复现代码、编译环境、崩溃信息和已尝试的排查方法; debugging-02: 补充检查 vector 下标访问、at()、迭代器/指针失效及下标范围等排查方向; debugging-03: 请求提供相关代码、按钮点击逻辑和事件绑定方式; debugging-03: 重点检查重复绑定、事件只执行一次、状态未重置、元素被替换或禁用等情况; debugging-05: Provide the script, full traceback, and relevant CSV headers and rows; debugging-05: Identify the likely cause and suggest a fix without changing intended behavior; refactor-01: 先提供 Python 文件内容; refactor-01: 按职责拆分成多个模块或类; refactor-01: 整理导入关系; refactor-01: 明确保持功能和运行行为不变; refactor-02: 保持现有行为不变; refactor-02: 保持状态更新、副作用和事件处理逻辑一致; refactor-03: 保留原有功能和计算逻辑，不改变输入输出结果; refactor-03: 对确需跨函数共享的状态说明原因并合理封装; refactor-03: 建议将主脚本整理为可调用的主函数并明确函数输入输出; refactor-03: 保持变量命名和代码风格一致，避免无关重构; refactor-03: 直接给出修改后的 MATLAB 代码并简要说明主要改动; refactor-03: 先阅读分析脚本再修改; research-01: 优先提供近3–5年的代表性论文; research-02: 要求用通俗但准确的方式讲解; research-03: 优先选择系统综述、元分析或高质量叙述性综述; data-01: 最好标注 CSV 中的行号，方便核对; data-02: 根据实际题型选择合适的统计方式; data-02: 注明有效样本量; data-02: 说明缺失值处理方式; data-02: 请求提供问卷数据文件或原始数据; data-03: 根据实际表名和字段名编写查询; data-03: 明确输出地区、月份及销售额合计; data-03: 若无法确定月份字段或销售额字段，先说明需要哪些字段; writing-01: 风格轻松自然、有共鸣; writing-01: 避免居高临下的说教口吻和空泛的大道理; writing-02: 补充了延期原因说明、资源调配、进度同步和新的预计完成日期等邮件内容要素; writing-03: 口播需自然、像朋友聊天，避免书面或广告风格; writing-03: 文案可直接照念，长短适中并配合vlog节奏; writing-03: 可根据视频时长和镜头顺序调整口播长度; design-01: 干净清爽，留白充足; design-01: 画面重点突出“读书会”“周末下午”“图书馆”三项信息; design-01: 适合用于活动宣传; design-02: 以方便现场讲解为原则; design-02: 精简文字、梳理信息层级; design-02: 给出具体的排版建议; design-03: 简洁风格; design-03: 适合小尺寸显示; learning-01: 重点说明创建方式、可变性体现的操作、使用场景和性能差异; learning-02: 避免堆砌术语; learning-02: 直接讲清楚原理; learning-03: 用具体课堂调查情境展开说明，并列出效率、基础、学习方法和动力等替代解释，最后给出总结。; agent-01: 移动文件时保留原文件名; agent-01: 遇到同名文件不要覆盖; agent-01: 无法判断归类时先留在原位置; agent-02: 会议时间、地点和酒店位置未确定，行程保持灵活; agent-02: 会议之外的早晚时段安排少量轻松活动，不要排太满; agent-02: 开始前询问会议具体时间与地点、酒店位置、往返交通时间，以及室内或户外活动偏好; agent-03: 建议表格包含报销项目、适用对象/条件、报销标准、限额/期限、其他要求、来源文档和来源页码等字段; agent-03: 要求不推测文档未明确说明的内容，并注明版本差异、适用范围差异或表述不明确之处; agent-03: 若未找到文档，先提示上传; general-01: 快手做法; general-01: 尽量少洗锅少洗碗; general-02: 说明推荐理由和大致价格; general-02: 尽量考虑实用性、便携性和户外使用场景

## M2 Trivial left alone

10 / 10

## Should-change but unchanged

Share of non-trivial prompts where the variant returned the original unchanged.

- B (ours): 15 / 30 (50.0%): coding-01, coding-02, coding-03, refactor-01, data-01, data-02, writing-03, design-02, design-03, learning-01, learning-02, agent-01, agent-03, general-01, general-02
- C (baseline): 0 / 30 (0.0%)

## M3 Answer win rate

Win rate counts ties as half; the 95% CI is a paired bootstrap over prompts (2000 resamples, fixed seed).

B vs A: 2 win / 19 tie / 9 loss — win rate 38.3% (ties as half), 95% CI [28.3%, 48.3%], n=30, 0 error(s)
  - 15 identical (auto-tie)
  - non-identical: 2 win / 4 tie / 9 loss — win rate 26.7% (ties as half), 95% CI [10.0%, 46.7%], n=15
B vs C: 15 win / 5 tie / 9 loss — win rate 60.3% (ties as half), 95% CI [43.1%, 75.9%], n=29, 0 error(s)
  - 0 identical (auto-tie)
  - non-identical: 15 win / 5 tie / 9 loss — win rate 60.3% (ties as half), 95% CI [43.1%, 75.9%], n=29
D vs B: 8 win / 15 tie / 6 loss — win rate 53.4% (ties as half), 95% CI [41.4%, 65.5%], n=29, 0 error(s)
  - 9 identical (auto-tie)
  - non-identical: 8 win / 6 tie / 6 loss — win rate 55.0% (ties as half), 95% CI [37.5%, 72.5%], n=20

| Task type | B vs A (W/T/L) | B vs C (W/T/L) | D vs B (W/T/L) |
|---|---|---|---|
| agent | 0/3/0 | 3/0/0 | 0/2/1 |
| coding | 0/3/0 | 3/0/0 | 0/1/2 |
| data | 0/2/1 | 0/1/2 | 2/0/1 |
| debugging | 0/0/3 | 0/1/2 | 2/1/0 |
| design | 1/2/0 | 0/1/2 | 0/2/1 |
| general | 0/3/0 | 3/0/0 | 0/3/0 |
| learning | 0/2/1 | 3/0/0 | 1/2/0 |
| refactor | 0/1/2 | 1/1/1 | 2/0/1 |
| research | 0/2/1 | 1/0/1 | 0/3/0 |
| writing | 1/1/1 | 1/1/1 | 1/1/0 |

## M4 Length ratio

| Variant | Median | p90 | n |
|---|---|---|---|
| B (ours) | 1.68× | 5.18× | 30 |
| C (baseline) | 4.39× | 13.04× | 30 |

## M5 Cost

- Rewrite latency B: median 3577 ms, p90 5536 ms (n=30)
- Mean cards used: 0.57

## Cards

### Most used (top 10)

| Card | Uses |
|---|---|
| anthropic.cross-verify-sources | 3 |
| anthropic.define-success-criteria | 2 |
| pstack.sharpen-outside-check | 2 |
| anthropic.distinctive-visual-design | 1 |
| anthropic.generalize-beyond-test-cases | 1 |
| anthropic.give-the-why | 1 |
| anthropic.illustrate-with-diverse-examples | 1 |
| anthropic.investigate-before-answering | 1 |
| pstack.architect-sketch-two-shapes | 1 |
| pstack.fix-root-causes | 1 |

### Never used

- anthropic.avoid-overengineering
- anthropic.clean-up-scratch-files
- anthropic.commit-to-one-approach
- anthropic.competing-hypotheses
- anthropic.confirm-irreversible-actions
- anthropic.ground-in-quotes
- anthropic.load-context-just-in-time
- anthropic.parallelize-independent-lookups
- anthropic.persist-progress-notes
- anthropic.plain-text-math
- anthropic.prose-over-bullet-lists
- anthropic.recommend-before-editing
- anthropic.reflect-after-tool-results
- anthropic.role-perspective
- anthropic.self-check-before-finishing
- anthropic.skip-preamble
- anthropic.summarize-tool-actions
- pstack.attack-the-premise
- pstack.benchmark-vet-the-number
- pstack.blast-radius-prove-safety-fact
- pstack.boundary-discipline
- pstack.build-the-lever
- pstack.diataxis-single-doc-mode
- pstack.direct-reader-sentences
- pstack.exhaust-design-space
- pstack.laziness-smallest-diff
- pstack.make-operations-idempotent
- pstack.reframe-expert-vocabulary
- pstack.restate-goal-first
- pstack.sequence-verifiable-units
- pstack.sharpen-prototype-empirical-forks
- pstack.sharpen-rawest-material
- pstack.subtract-before-you-add
- pstack.tdd-failing-test-first
- pstack.test-observable-behavior
