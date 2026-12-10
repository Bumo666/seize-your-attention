# 宣传片分镜：《先问一句》（约 45 秒，16:9，24 fps）

开源项目 Seize Your Attention 的宣传片。作者在 2026-12-10 选定方向 1：**形状匹配剪辑**。

**手法**
- 画面中央始终保留一个固定图形：我们自己图标里的**一笔画问号和橙色圆点**。
- 每一镜的画面里，都有一条线正好对上这个问号；问号随剪辑一镜比一镜画得更完整。
- 问号画完以后不消失：它缩小，悬在产品的聊天框上方；面板被叫出来的那一刻，它落进聊天框。这样自然里的问号直接变成产品提的问题，前后不割裂（作者 2026-12-10 指出原版“大自然和产品割裂”后改成这样）。
- 产品部分是真实插件的录屏，用虚拟镜头推近、跟随，配短句衬线字幕说明每一步；最后问号在黑场上重画一遍，变成图标，出片名和标语。
- 节奏按审美库 `动效/宣传片规范.md`：自然镜头由 2 秒压到 1 秒；字幕字高约 4%；落版定格约 4 秒。

**谁来做**
- **Flow 生成的部分**：只有 S1–S8 的背景镜头，由作者在 Google Flow 网页里生成。
- **我们自己做的部分**：问号叠加、图标变形、字幕和产品画面，都由 `promo/compositor.html` 代码生成。产品录屏先用 `node scripts/record-demo.mjs --lang zh --bg night --size 1600x900 --scale 1.6 --format mp4 --out promo/assets/demo.zh.mp4` 录好（2560×1440，旁边生成每一步时间点的 `.json`）。
- 换掉的镜头放进 `promo/footage/S1.mp4` … `S8.mp4`，再运行 `node scripts/render-promo.mjs --lang zh` 出片。没放的镜头会以占位画面出现。

## 版权底线（每一条都要守住）

1. **只借鉴手法，不借鉴作品。** “固定图形 + 形状匹配剪辑”是通用剪辑语言，可以用。不用参考片里的任何具体元素：
   - 车标、耳机，以及“Nature or Nothing”等标语；
   - 参考片用过的那组画面：老虎、狮子、火山、蜜蜂蜂巢、叶脉、闪电、蒲公英、玫瑰、剪影舞者、玻璃圆环；
   - 参考片的配乐和音效。
2. **固定图形只用我们自己的**：`extension/icons/icon.svg` 的问号路径和 `#BC5215` 圆点。
3. **Flow 提示词里不出现任何品牌、产品或广告名**，也不写“像某某广告”“in the style of …”。
4. **音乐和音效只用 CC0**（无需署名、可商用），例如 Openverse 上筛选 License = CC0。每个文件的来源链接记进 `promo/audio/SOURCES.md`。
5. **发布时注明**：“部分画面由 Google Flow（AI）生成。”
   - Flow 生成内容的使用条款以 Flow 网页内的条款为准，由作者在生成前确认；Claude 无法登录查看。
   - 如果条款不允许用于开源宣传，改用方案 3，即纯界面动效，不用 Flow。
6. 画面里不出现可识别的真人面孔，只拍手部和物件。

## 镜头表

表中“问号进度”指这一镜结束时问号画到了多少。

| 镜头 | 时间（秒） | 画面 | 和问号对齐的线 | 问号进度 |
|---|---|---|---|---|
| S0 | 0.0–1.2 | 黑场，橙点慢慢亮起 | — | 0% |
| S1 | 1.2–3.2 | 叶尖上一滴将落未落的水（原定铅笔：AI 画不好写字动作，换掉） | 水滴正好落在橙点的位置 | 8% |
| S2 | 3.2–5.0 | 暮色湖面上一只白天鹅，长颈弯成问号上半弧（2026-12-10 替换拿铁：心形拉花不像问号） | 颈部弧线对上问号上弧 | 22% |
| S3 | 5.0–6.6 | 侧面看一道海浪卷成空心的钩（替换充电线：圆环不像问号钩） | 浪卷对上问号的钩 | 36% |
| S4 | 6.6–8.0 | 窗台上一杯清水，墨滴散开成烟丝（用散开后的一段） | 问号上弧落在墨水的“蘑菇头”上 | 50% |
| S5 | 8.0–9.2 | 从上往下看木质旋转楼梯 | 问号在扶手弧线里，橙点落在楼梯井口上方 | 64% |
| S6 | 9.2–10.2 | 森林里逆光舒展的蕨菜卷芽 | 卷芽包住问号的钩 | 78% |
| S7 | 10.2–11.2 | 灰色背景上的贝壳螺纹特写 | 螺纹顺着问号的弧 | 90% |
| S8 | 11.2–14.0 | 手指在起雾、挂水珠的窗上画问号，背后城市灯光虚化 | 手画时叠加问号淡出；画完后叠加问号从玻璃上的问号原位浮出（handoff），再缩小飞向聊天框 | 100% |
| 桥 | 13.0–约 19 | 雾窗淡出，产品聊天框淡入（镜头推近到聊天框）；问号缩小悬在框上方，用户打字“用sql把每个月销售额汇总出来…”；按下快捷键的一刻问号落进框里，橙点化成光晕 | — | — |
| 产品 | 约 19–37 | 真实面板：提问 → 点选 → 补进原话 → 发送 → 前后两份 SQL 对比。字幕依次是“话只说了一半”“它先问清缺的那几件事”“点一下，就答完”“答案补进你的原话”“同一个 AI，答得更准” | — | — |
| 落版 | 最后 8.5 秒 | 黑场上问号重画一遍 → 变成插件图标 → 片名、橙色细线、标语 → “Open source · MIT”，定格约 4 秒 | — | — |

片尾字体（作者 2026-12-10 选衬线方案后精修）：产品名 Noto Serif SC 500、56px，入场时从轻微模糊变清晰、字距从 0.08em 收到 -0.005em；名字下方一条 28px 橙色细线；标语 Noto Serif SC 400、20px、字距 0.3em，逗号改成留白，“AI”不拉开（英文版字距 0.12em）。

标语：中文“先问一句，再让 AI 动手”，英文“Ask first. Then let AI work.”。成片前可以再请 Gemini Carbon 出几个备选。

## 给 Flow 的提示词（S1–S8）

**三版提示词的教训（2026-12-10）**
- 第 1 版：每条各写各的场景。画面很美，但光线、主体位置、大小都不统一，接不上。
- 第 2 版：统一成纯黑背景、棚拍。统一了，但没了氛围，作者觉得不如第 1 版好看。
- 第 3 版（定稿）：回到真实自然场景，只统一几条规矩（见下面的共用结尾），对位和调色交给剪辑。
- 剪辑里统一的部分：`shots.json` 里每个镜头的 `fit`（缩放、位移、从第几秒开始）把曲线对到问号上；顶层 `grade` 给所有 Flow 镜头套同一套调色（偏暖、低饱和、阴影深）；S8 的 `handoff` 让叠加问号和手画问号交接。
- 一次只做一个镜头：生成 → 放进 `promo/footage/` → 对位 → 渲染小段（`render-promo.mjs --from/--to`）给作者看 → 满意再做下一个。
- AI 画不好“握笔写字”这类精细手部动作（S1 铅笔线不从笔尖出来、笔会自己悬空），这类镜头换成简单的自然动作。
- Flow 有时带黑边和角落水印字样（S1 的“24 fps”），用 `fit.scale` 放大裁掉。

**怎么生成**：每条提示词是英文，在 Flow 里选 16:9、文生视频，生成 2–4 个版本，挑曲线最居中的一个，下载后改名 `S<n>.mp4` 放进 `promo/footage/`（该目录不进仓库）。

**每条共用的结尾**：

> Shallow depth of field: the real surroundings stay but melt into soft, warm bokeh. Low golden backlight from the upper left. The subject's spiral or curve sits at the center of the frame and fills the middle third of the frame height. Very slow push-in. Muted, warm, low-saturation color with deep shadows, natural film look. Photorealistic, 16:9, 24 fps. No text, no logos, no faces.

| 镜头 | 提示词（接共用结尾） |
|---|---|
| S1 | A single clear drop of water hangs from the tip of a green leaf, swelling slowly, about to fall; the drop sits just below the center of the frame. |
| S2 | A white swan glides on a dark, still lake at golden dusk, its long neck curving into one smooth arch like the top of a question mark. The arch of the neck is centered in the frame; a small warm reflection glows on the water below it. |
| S3 | Side view of a single translucent ocean wave curling into one smooth hollow hook at golden hour, sunlight glowing through the thin lip of water. The curl of the wave is centered in the frame. |
| S4 | A drop of dark ink falls into a glass of water on a windowsill and curls into one slow spiral plume. |
| S5 | Looking straight down an old spiral staircase, the polished wooden handrail forming one sweeping spiral. |
| S6 | A young fern frond in a forest, its tightly coiled tip slowly uncurling, dew drops catching the light. |
| S7 | Close-up of a pale seashell on wet sand at the shoreline, its spiral whorls slowly turning toward the camera. |
| S8 | A fingertip draws one question mark in the condensation on a window at dusk, a single continuous stroke, then lifts away. City lights glow softly behind the glass. The drawn question mark is centered and large in the frame. |

S6、S7 实际用的是第 1 版生成的镜头（森林蕨菜、灰底贝壳），靠剪辑统一后可以直接用。

## 声音（成片阶段）

- **底乐**：一条舒缓、渐强的 CC0 氛围乐。前 19 秒克制，S9 图标出现时到达最亮处，S10 收尾。
- **切镜音效**：每次切镜配一个很轻的 CC0 “嗒”声，与剪辑点对齐；S9 的问号变形配一个柔和的上扬音。
- **来源**：在 Openverse 搜索，只选 CC0。下载后放 `promo/audio/`，来源记在 `SOURCES.md`。混音交给 ffmpeg，用 `--audio promo/audio/mix.wav` 合进成片。

## 28 秒快剪版

计划文件 `promo/shots.fast.json`（原 45.7 秒版仍是 `promo/shots.json`，照旧可出片）。24 fps，按 120 BPM 的半拍（0.5 秒）切；自然镜头全部硬切，每个镜头在 0.3 秒处起播、整段缓推 1.00→1.03。素材放 `promo/footage/fast/N01.mp4`…`N13.mp4`，缺的显示带中文名的占位画面。

| 时间（秒） | 画面 | 顶部文字（中 / 英） | 声音 |
|---|---|---|---|
| 0.0–3.0 | N01 寒枝孤柿、N02 暮色防波堤+灯塔、N03 熔融琥珀玻璃，各 1.0 秒 | — | 配乐从强拍起 |
| 3.0–4.5 | N04 雪原冰河+橙色温泉、N05 大提琴琴头蜗旋、N06 磨砂玻璃铜饰，各 0.5 秒 | 每个好答案 / Every great answer | 节拍即剪点，不加“嗒”声 |
| 4.5–6.0 | N07 茶园弯径+橙红孤树、N08 逆光海马、N09 晴空麦穗 | 都始于 / starts with | |
| 6.0–8.0 | N10 黑沙滩浪痕+琥珀冰块、N11 白瓷盘蜂蜜、N12 暮色铁艺街灯、N13 线香青烟+火星（近黑） | 先问一句。 / one question. | |
| 8.0–9.5 | 雾窗手画问号（沿用 S8 素材与交接） | — | 配乐闷下去（低通约 700 Hz、−7 dB）+ 轻“嗖” |
| 9.4–10.5 | 问号飞进输入框，0.35 秒压暗转场 | 只说了一半 / Half a thought. | |
| 10.5–18.6 | 产品演示（录屏按步骤重新计时）：0.35 秒弹出提问 → 三次选择各约 0.7 秒 → 插入 → 发送 | 先问清缺的 / It asks what's missing.；一键补回原话 / Your answers, in your words. | 10.5 配乐全开，10.5–18.5 降 3.5 dB；点击声跟着新时间 |
| 18.6–23.0 | 对比结果 | 同一个 AI，答得更准 / Same AI. A sharper answer. | 18.5 配乐回升 |
| 23.0–28.0 | 片尾：图标约 0.9 秒成形，24.1 出名字和标语，最后 0.5 秒淡出 | 先问一句，再让 AI 动手 / Ask first. Then let AI work. | 23.0 配乐停在拍上，回声余音约 4 秒消失；片尾提示音 |

白色问号在自然镜头上只画一条完整的细描边，透明度从 0.35 渐到 0.85，橙点一直亮着（形状由镜头里的主体来拼）。调色：`saturate(0.96) contrast(1.10) brightness(0.94)`。配乐为 CC0 曲 fs713517，从 0.952 秒（一个节拍）开始，响度统一到 −16 LUFS。

出片：`node scripts/mix-promo.mjs --plan promo/shots.fast.json --lang zh`，再 `node scripts/render-promo.mjs --plan promo/shots.fast.json --lang zh --audio promo/audio/mix.fast.zh.wav --out <文件>`。
