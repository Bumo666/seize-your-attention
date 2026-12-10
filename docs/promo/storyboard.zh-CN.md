# 宣传片分镜：《先问一句》（约 28 秒，16:9，24 fps）

开源项目 Seize Your Attention 的宣传片。主人在 2026-12-10 选定方向 1：**形状匹配剪辑**。

**手法**
- 画面中央始终保留一个固定图形：我们自己图标里的**一笔画问号和橙色圆点**。
- 每一镜的画面里，都有一条线正好对上这个问号；问号随剪辑一镜比一镜画得更完整。
- 问号画完后变成插件图标，最后接产品画面。

**谁来做**
- **Flow 生成的部分**：只有 S1–S8 的背景镜头，由主人在 Google Flow 网页里生成。
- **我们自己做的部分**：问号叠加、图标变形、文字和产品画面，都由 `promo/compositor.html` 代码生成。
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
   - Flow 生成内容的使用条款以 Flow 网页内的条款为准，由主人在生成前确认；Claude 无法登录查看。
   - 如果条款不允许用于开源宣传，改用方案 3，即纯界面动效，不用 Flow。
6. 画面里不出现可识别的真人面孔，只拍手部和物件。

## 镜头表

表中“问号进度”指这一镜结束时问号画到了多少。

| 镜头 | 时间（秒） | 画面 | 和问号对齐的线 | 问号进度 |
|---|---|---|---|---|
| S0 | 0.0–1.6 | 黑场，橙点慢慢亮起 | — | 0% |
| S1 | 1.6–3.8 | 铅笔尖悬在白纸上方，将落未落 | 笔尖正好落在橙点的位置 | 8% |
| S2 | 3.8–6.0 | 俯拍一杯拿铁，奶泡拉花的漩涡 | 漩涡外沿对上问号的上弧 | 22% |
| S3 | 6.0–8.2 | 木桌上自然卷曲的充电线 | 线的弯钩对上问号上弧向右下的转弯 | 36% |
| S4 | 8.2–10.4 | 一滴墨在清水里卷起烟丝 | 烟丝的回卷对上问号中间的小圈 | 50% |
| S5 | 10.4–12.6 | 从上往下看旋转楼梯 | 扶手的弧线对上问号的整个上半部 | 64% |
| S6 | 12.6–14.8 | 逆光下正在舒展的蕨菜嫩芽 | 卷芽本身就是问号的钩 | 78% |
| S7 | 14.8–17.0 | 海螺螺纹特写，慢慢转动 | 螺纹外圈对上问号的弧 | 90% |
| S8 | 17.0–19.4 | 一根手指在起雾的玻璃窗上画出问号 | 手指画的问号正好与叠加的问号重合 | 100% |
| S9 | 19.4–23.0 | 黑场：白色问号变成插件图标（纸白圆角方块 + 墨色问号 + 橙点），上移；下面出现产品名和标语 | — | — |
| S10 | 23.0–28.0 | 产品画面：真实面板在提问；底部写“Open source · MIT” | — | — |

片尾字体（主人 2026-12-10 选衬线方案后精修）：产品名 Noto Serif SC 500、56px，入场时从轻微模糊变清晰、字距从 0.08em 收到 -0.005em；名字下方一条 28px 橙色细线；标语 Noto Serif SC 400、20px、字距 0.3em，逗号改成留白，“AI”不拉开（英文版字距 0.12em）。

标语：中文“先问一句，再让 AI 动手”，英文“Ask first. Then let AI work.”。成片前可以再请 Gemini Carbon 出几个备选。

## 给 Flow 的提示词（S1–S8）

**怎么生成**
- 每条提示词都是英文，在 Flow 里选 16:9、8 秒、文生视频。每条生成 2–4 个版本，挑曲线最清楚、最居中的一个，下载为 MP4。
- 如果画面里的曲线不在正中，不用重新生成：在 `promo/shots.json` 里改对应镜头的 `fit` 参数（缩放、位移、旋转、从第几秒开始）就能对齐。

**每条提示词共用的结尾**，直接接在各条后面：

> Cinematic macro shot, 16:9, very slow push-in, shallow depth of field, soft natural light, muted warm palette with deep shadows, calm and quiet mood. The curve described above sits exactly in the centre of the frame and fills about the middle 45% of the frame height. No text, no logos, no brand names, no human faces. Photorealistic, 24 fps.

| 镜头 | 提示词 |
|---|---|
| S1 | A sharpened graphite pencil held by a relaxed hand hovers a few millimetres above a blank sheet of off-white paper, about to touch it, then pauses. The pencil tip is the focal point at the lower centre of the frame. |
| S2 | Top-down view of a ceramic cup of latte on a dark wooden table. The milk foam forms a single smooth spiral swirl whose outer edge curves like the upper arc of a question mark, opening to the lower right. |
| S3 | A white phone charging cable lies loosely on a warm oak desk, its end curling into one smooth hook shape, like the top of a question mark. Morning light from the left. |
| S4 | A single drop of dark blue ink falls into clear water in a glass tank and blooms into a slow curling plume that loops back on itself once, against a dark background. |
| S5 | Looking straight down a white spiral staircase from the top floor, the handrail forming one elegant curve that sweeps around the centre of the frame. |
| S6 | A young fern frond slowly uncurling in a forest, backlit by soft sun. Its tightly coiled tip forms a natural spiral hook in the centre of the frame. Gentle movement, dew drops. |
| S7 | Extreme close-up of a pale seashell's spiral, slowly rotating, its outer whorl tracing a smooth curve around the centre of the frame. Neutral grey background. |
| S8 | A fingertip draws a single question mark on a fogged-up window pane, one continuous stroke, then lifts away. City lights blurred behind the glass at dusk. The drawn question mark is centred in the frame. |

## 声音（成片阶段）

- **底乐**：一条舒缓、渐强的 CC0 氛围乐。前 19 秒克制，S9 图标出现时到达最亮处，S10 收尾。
- **切镜音效**：每次切镜配一个很轻的 CC0 “嗒”声，与剪辑点对齐；S9 的问号变形配一个柔和的上扬音。
- **来源**：在 Openverse 搜索，只选 CC0。下载后放 `promo/audio/`，来源记在 `SOURCES.md`。混音交给 ffmpeg，用 `--audio promo/audio/mix.wav` 合进成片。
