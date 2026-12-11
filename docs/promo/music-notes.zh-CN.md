# 宣传片配乐笔记（2026-12-10）

## Gemini 对旧配乐的点评（摘要）
- 旧配乐是一条无节奏、无旋律的长音（Long Ambient Pad），45 秒一条直线，没跟画面走。
- 14 秒（问号飞进聊天框）这个最大的转场，音乐零变化；片尾没有落回主和弦，只是线性淡出。
- 理想规格：温暖、好奇、克制；约 112 BPM；D 大调；毛毡钢琴 + 柔和拨弦/马林巴 + 极轻有机打击；
  0–14 s 渐进推进 → 14 s 干净落下、抽掉紧迫感 → 28.5 s 轻微提亮 → 38.5 s 三音收束动机、自然衰减。
- 不要：无变化的长音、EDM 重鼓、尤克里里/拍手式“企业宣传片”套路、冷科幻合成器、人声。

## CC0 候选（Freesound，Gemini 逐首试听打分，满分 10）
来源和授权见 `docs/promo/audio-sources.md`。用法：
`node scripts/mix-promo.mjs --lang zh --bed promo/audio/candidates/bgm/fs<编号>.mp3 --bed-start <秒> --bed-vol <0-1>`

| 编号 | 曲名 | 起点 | 分数 | 一句话 |
|---|---|---|---|---|
| 858479 | Friendly UI App Jingle | 1 s | 7 | 温暖极简钢琴/拨弦，约 116 BPM，自带收尾；14 s 是加层不是抽离 |
| 713517 | Perspire (Loop) | 1 s | 6 | 结构利落，但企业宣传片味偏重，没有自然结尾 |
| 414557 | Jazzy Ambient Piano (Mansion) | 41 s | 6 | 音色最温润，14 s 能往回收；没有律动，偏慵懒 |
| 其余 12 首 | | | 2–5 | 太悲伤、太廉价（MIDI 音色）、太冷或太短 |

结论：没有 8 分以上的；要发布级，可用规格里的提示词让 AI 音乐工具定向生成。

## 抖音 / TikTok：在 App 里选歌
母版只带音效：`node scripts/mix-promo.mjs --lang zh --no-bed` → `promo/audio/mix.zh.sfx.wav`。
发布时在 App 曲库里选歌（平台授权只在该平台有效）；不要把歌混进视频文件再上传。卡点方法：找到歌里鼓点/高潮落下的那一拍，起点往前倒推约 14 秒。
带人声的歌，配乐音量压到 15–25%；纯音乐 25–45%。企业号/商用账号的曲库里可能搜不到下面这些歌。
以下为 Gemini 推荐，BPM 和秒数多为估计，以 App 里实听为准。

- 纯音乐：Windy Hill（羽肿）、The Truth That You Leave（Pianoboy 高至豪）、夜的钢琴曲五（石进）、所念皆星河（CMJ）、
  Intro（The xx）、Aruarian Dance（Nujabes）、Awake（Tycho）、Ylang Ylang（FKJ）、Sunset Lover（Petit Biscuit，无词人声切片）
- 中文/英文人声：春风吹（方大同）、My Jinji（落日飞车）、Good Days（SZA）
- 小语种：Plastic Love（竹内玛莉亚，日）、東京フラッシュ（Vaundy，日）、Palette（IU，韩，避开说唱段）、
  Canopée（Polo & Pan，法）、Garota de Ipanema（Stan Getz & João Gilberto，葡）、Me Gustas Tú（Manu Chao，西）、
  I Like Us（Billkin，泰）、Musica Leggerissima（Colapesce & Dimartino，意）
- Gemini 认为对字幕干扰最小：Canopée、Plastic Love（前奏长）、Garota de Ipanema、以及各纯音乐。
- 搜索词：抖音“温暖 极简 钢琴 纯音乐”“质感 科技 产品展示 轻音乐”“专注 Lo-fi 轻爵士”；
  TikTok “minimalist felt piano warm”“warm lofi focus chill instrumental”“aesthetic calm groove no vocals”。

## 第二轮：按作者的音乐审美重选（2026-12-10）
作者听了上面的纯音乐推荐，觉得都不适配。作者的审美参考是 Beauty4AI 里的两段视频（Apple 卡点视频、“高级感设计参考”）。
Gemini 拆解两段参考的共同点：
- 干净的弹性律动：105–125 BPM，鼓点紧实干脆，贝斯有弹性（Nu-Disco / Funk / Chic House / R&B 律动）。
- 情绪偏摩登、聪明、带点酷和玩味；不抒情、不治愈、不史诗。
- 声场干爽，没有大混响钢琴、Lo-fi 噪点或刺耳夜店电音。
- 切点踩重拍或小节线；高潮段可每拍、半拍一切。
- 上一轮错在：抒情钢琴太软、太老气；Lo-fi 和氛围电子太慵懒、太发飘，撑不起加速剪辑和 14 秒的转折。

新推荐（适配度从高到低，BPM 为估计）：Back on 74（Jungle）、Makeba（Jain）、NIGHT DANCER（imase）、
The Less I Know The Better（Tame Impala，约 0:16 全套鼓进入，从 0:02 起剪即可对上 14 秒）、Vanille Fraise（L'Impératrice，纯音乐）、
Don't Start Now（Dua Lipa）、(It Goes Like) Nanana（Peggy Gou）、Attention（NewJeans）、きらり（藤井风）、Manta（刘柏辛）、
R&B All Night（KnowKnow）、This Girl（Kungs vs Cookin' on 3 Burners）。
搜索词：“苹果发布会 卡点 律动”“复古放克 Nu-Disco 纯音乐”“法式电子 时髦 丝滑转场”；“Nu-Disco French Touch instrumental”“Chic Funk Pop modern tech”。
这也说明母版配乐的方向要改：CC0 或 AI 生成时，按“干净弹性律动的 Nu-Disco / Funk”找，不再找毛毡钢琴。

## 第三轮：用 Lyria 3.5 生成，在配乐2号（Perspire, fs713517）基础上提升（2026-12-10）
作者最喜欢配乐2号。Gemini 的判断：保留约 120 BPM 的明快、开头的颗粒脉冲和 14 秒那一下；
改掉公司宣传片味（延迟吉他 + 一直推的四拍底鼓），11–14 秒先收后放，14–28 秒退到后面，28.5 秒提亮，
37 秒停鼓、38.5 秒落一个解决和弦，最后 4 秒自然衰减。三个提示词（Gemini 4 Neon 写）：

### A 进阶版配乐2号

```text
Instrumental only, no vocals. Modern minimalist indie-electronic groove, 118 BPM, D major. Clean, smart, tactile, subtly cool. Tight dry punchy drums, elastic warm bass, muted plucks, wooden marimba accents, warm electric piano. Dry, uncluttered mix leaving clear midrange space for soft UI clicks and reading.

0:00-0:01: Single warm pluck and soft pulse from silence.
0:01-0:11: Crisp rhythmic pluck motif with light rimshots and tight hi-hats, steadily building momentum.
0:11-0:14: Held breath; drums pull back to airy chords and a brief muted bass pickup.
0:14-0:28: Crisp downbeat hit at 0:14, then settles into a calm, bouncy pocket of elastic bass and light dry percussion.
0:28-0:37: Warm lift at 0:28.5 with brighter electric piano chords, crisp shaker, and a subtle melodic counter-pluck.
0:37-0:42: Beat stops cleanly at 0:37; a clear resolved chord lands gently at 0:38.5.
0:42-0:46: Natural ringing decay of warm chords into silence, no forced fade-out.

Avoid: vocals, corporate echo guitar, relentless four-on-the-floor kick, muddy reverb, epic risers, abrupt cut.
```

### B 俏皮记忆点版

```text
Instrumental only, no vocals. Playful, smart, kinetic groove, 120 BPM, G major with a cool E Dorian edge. Bouncy and slightly cheeky, never cheesy. Catchy staccato lead blending dry pizzicato plucks and sleek analog synth, punchy dry kick, snappy rimshots, tight claps, springy bass. Ultra-dry, airy mix leaving midrange space for soft UI clicks and reading.

0:00-0:01: Single crisp plucked note sparking from silence.
0:01-0:11: Playful staccato motif with ticking hi-hats and dry rimshots, building kinetic bounce.
0:11-0:14: Held breath; drums cut to a sparse plucked pulse and quick upward bass slide.
0:14-0:28: Punchy dry drop at 0:14 landing the hook, then strips back to springy bass and light snaps for calm demo focus.
0:28-0:37: Confident lift at 0:28.5 as the catchy staccato lead returns with crisp claps and bright stabs.
0:37-0:42: Rhythm halts cleanly at 0:37; a crisp two-note plucked cadence lands at 0:38.5.
0:42-0:46: Clean natural decay of the final chord into silence, no forced fade-out.

Avoid: vocals, vocal chops, cheesy whistling, corporate delay guitar, heavy club kick, reverb wash, abrupt cut.
```

### C 松弛律动版

```text
Instrumental only, no vocals. Laid-back modern funk and R&B groove, 108 BPM, F major 7. Effortless, sleek, smart, subtly playful. Elastic fingerstyle bass with slick slides, dry muted funk guitar chanks, warm electric piano 9th chords, tight dry pocket drums and light shaker. Warm yet dry, clean mix leaving midrange space for soft UI clicks and reading.

0:00-0:01: Soft warm electric piano chord blooming from silence.
0:01-0:11: Dry muted funk guitar chops and tight hi-hats enter, building smooth momentum.
0:11-0:14: Held breath; drums pause on a floating chord with a slick muted bass slide pickup.
0:14-0:28: Crisp pocket drop at 0:14, settling into elastic bass, light rimshots, and sparse electric piano for calm demo space.
0:28-0:37: Smooth lift at 0:28.5 with crisp funk guitar accents, brighter chords, and tight snare groove.
0:37-0:42: Beat stops cleanly at 0:37; a warm bass note and lush major-9th chord land at 0:38.5.
0:42-0:46: Natural ringing decay of the electric piano chord into silence, no forced fade-out.

Avoid: vocals, vinyl crackle, corporate echo guitar, four-on-the-floor EDM kick, muddy reverb, cheesy lounge jazz, abrupt cut.
```

生成的音频放 `promo/audio/lyria/`（不进仓库）。Lyria 输出带 SynthID 水印；使用条款由作者在生成页面确认。

## 第四轮：Lyria 生成结果（2026-12-10）
作者生成 3 首（Geometry of a Click、Morning Blueprint、Satin Pavement），觉得都不如配乐2号抓耳。Gemini 选 Satin Pavement，实测重拍在曲子 19.45 s（Gemini 估 19.2 s），从 5.435 s 起播对齐影片 14 s，37.2 s 接曲尾 144 s 的收束和弦。Gemini 的对比和两个更有驱动力的新提示词如下。

### 1. 三首新曲评价与选择

- `Geometry_of_a_Click.mp3`（66.8 s）：速度最接近配乐 2 号、后段有 House-Funk 弹性，但前奏干涩的曼陀林/拨弦音色偏谐趣小品，且中段频繁断鼓留白，与片子温润克制的质感不搭。
- `Morning_Blueprint.mp3`（63.4 s）：马林巴与电钢的音色舒适柔和，但整体是偏困倦的慢速 Lo-fi 轻律动、鼓点瞬态太软且中段整段撤鼓飘垫底，撑不起产品演示的节奏推进。
- `Satin_Pavement.mp3`（149.5 s）：三首中审美与制作水准最高的一首，温润电钢、扎实 Funk 贝斯与利落真鼓的 Neo-Soul 律动完美贴合影片的琥珀咖啡色调与暗色 UI，只是速度偏中慢、前 45 秒缺少抓耳的高音主奏钩子。

**最终选择**：最喜欢、也最适合这部片子的是 **`Satin_Pavement.mp3`**——它是唯一在 14–37 秒产品演示区间能保持完整、不断气律动，且气质完全不廉价的新曲。

---

### 2. 选中曲目的精准对点与剪辑处理

DROP_SECOND=19.2 TRACK=Satin_Pavement.mp3

- **对齐影片 14.0 秒的落点（曲子 19.2 秒）**：曲子在 **18.2–19.1 秒**有一段短促干脆的军鼓/通鼓加花（drum fill）拉满张力，紧接着 **19.2 秒**正拍落下——扎实的底鼓、脆爽军鼓/踩镲、极富弹性的电贝斯 Funk 低音 Riff 与饱满电钢和弦瞬间齐发，刚好咬死 14.0 秒问号落入输入框的主撞点。
- **曲子起始播放位置**：`19.2 - 14.0 = 5.2 秒`。
  - 影片 `0.0–4.4 s`（曲子 `5.2–9.6 s`）：温润电钢和弦托起露珠、咖啡、绕线等慢镜质感；
  - 影片 `4.4–13.0 s`（曲子 `9.6–18.2 s`）：清脆响指/边击准时切入，伴随水墨、楼梯、蕨叶、窗雾画问号加速蓄势；
  - 影片 `13.0–14.0 s`（曲子 `18.2–19.2 s`）：鼓花收口，14.0 秒准点炸入完整律动。
- **影片 37.2 秒对应情况与结尾处理**：影片 37.2 秒对应曲子 `5.2 + 37.2 = 42.4 秒`。此时原曲正处在第二段完整律动（38.4 秒刚推入更密的踩镲与贝斯行进）的中腹，鼓组和贝斯仍在全速跑，**不会自动停住，必须另做结尾处理**。
  - **推荐做法（拼接原曲尾奏）**：在 37.2 秒黑屏切 Logo 的瞬间，直接把原曲末尾 **144.0–149.5 秒**那记干净的收束吊镲 + 温润电钢/清音吉他长和弦自然衰减剪接过来，让 Logo 与 41–45.7 秒 End Card 落在干净的余韵里。
  - **备选做法（单轨快速处理）**：若只截单段不拼接，在 37.2 秒卡正拍做快速低通滤波扫频（LPF sweep）+ 1.5–2.0 秒干脆淡出，不要让全鼓律动拖进 End Card。

---

### 3. 诚实对比：为什么配乐 2 号（`fs713517.mp3`）节奏更强、更抓耳？

- **鼓与速度（最核心差距）**：配乐 2 号是约 124–125 BPM 的四四拍直线推进（Four-on-the-floor 底鼓每拍顶着往前冲），配利落的 2/4 拍击掌与细密 16 分音符高频打击乐，完美贴合 1.2–11.2 秒的加速剪辑和产品节奏；而 `Morning_Blueprint`（约 92 BPM）与 `Satin_Pavement`（约 100 BPM）都是向后靠（laid-back）的中慢速摇摆口袋，重“慵懒律动”而非“向前推进”。
- **贝斯**：配乐 2 号的贝斯紧贴底鼓、稳定跑八分音符跟和弦根音换位，方向感极强；`Satin_Pavement` 的贝斯演奏其实更高级，但属于横向切分律动，推进速度感不如前者；`Morning_Blueprint` 低音过软；`Geometry_of_a_Click` 低音过于干瘪点状。
- **主奏动机（抓耳度决定因素）**：配乐 2 号从第 0 秒到结尾一直挂着一条明亮的 16 分附点延迟拨弦琶音钩子（ostinato hook），听一遍就能记住，既托节奏又钩耳朵；三首新曲在前 40 秒里都缺这种“立刻能哼出来的高音记忆点”——`Satin_Pavement` 的清音吉他主奏要到 1 分 16 秒才出来，前 45 秒基本全是伴奏织体；`Morning_Blueprint` 只有零散马林巴碎音；`Geometry_of_a_Click` 虽有拨弦动机，但音色偏卡通滑稽。
- **音色**：配乐 2 号高频瞬态（2k–6kHz）明亮脆利，在笔记本/手机外放里颗粒感极强；三首新曲整体偏暖、暗、圆润，高级感上去了，但听觉锐度和穿透力明显变弱。
- **混音**：配乐 2 号是典型的商业紧绷母带，底鼓侧链清晰、响度扎实、开声即提气；三首 Lyria 新曲动态偏松，鼓点起音（attack）偏保守。
- **结构与 Lyria 提示词效应**：**是的，Lyria 确实把“退让、留白”执行得过头了。** 配乐 2 号从第 1 秒起就给完整脉冲、14 秒无缝推开副歌、28.5 秒再加一层能量，全程不掉链子；而 Lyria 一旦看到克制/留白类词汇，就会把前奏拖到 19–22 秒才给满鼓，还在 `Morning_Blueprint`（27–35 秒）和 `Geometry_of_a_Click`（33–38 秒、46–52 秒）中段擅自撤鼓空场，直接打断产品演示的心流。

---

### 4. 两个新的 Lyria 提示词（英文，可直接复制）

#### 提示词 A：利落独立电子脉冲（124 BPM，保留配乐 2 号的直线驱动力与抓耳拨弦钩子，换掉企业模板味）

```text
Instrumental only, no vocals. Upbeat indie-electronic track at 124 BPM in D Dorian, pairing warm analog texture with crisp, kinetic drive and zero corporate-stock cliches. Anchored by an instantly catchy, bright syncopated synth-pluck hook, punchy four-on-the-floor kick, snappy snare, driving 8th-note bass, and tight 16th-note hi-hats. Modern, punchy, studio-polished mix with sharp transients and nonstop forward energy.

0:00-0:14: Immediate driving pulse from beat one with the bright plucked hook, tight kick, crisp rim clicks, and ascending bass tension, launching via a tight 1-bar drum fill at 0:13.
0:14-0:28: Main drop lands hard on 0:14 with full punchy drums, crisp clap, groovy driving bassline, warm electric piano stabs, and the catchy pluck hook locked right in front.
0:28-0:37: Bright second lift adding shimmering open hi-hats, tambourine, an octave-up lead counter-motif, and fuller chord energy driving to a taut peak.
0:37-0:46: Full beat stops decisively on the 0:37 downbeat with one crisp crash and warm resonant chord hit, decaying naturally with clean reverb tail into silence by 0:45.
```

#### 提示词 B：摩登 Nu-Disco / 轻放克驱动（122 BPM，结合 Satin Pavement 的温润真乐器高级感 + 配乐 2 号的强节奏与即时主奏钩子）

```text
Instrumental only, no vocals. Sleek, upbeat nu-disco and modern funk-pop at 122 BPM in E minor, pairing warm organic instruments with tight dancefloor propulsion—stylish, crisp, and free of corporate-stock cliches. Driven by an infectious muted-electric-guitar riff, bright percussive bell-synth hook, punchy four-on-the-floor kick, snappy snare, and bouncy electric bass. Vibrant, tight, punchy mix with crisp highs.

0:00-0:14: Starts immediately in motion with the catchy funk-guitar riff, tight kick pulse, crisp snaps, and rising bass drive, hitting a snappy 1-bar drum fill at 0:13.
0:14-0:28: Energetic drop right on 0:14 with full punchy live drums, bouncy syncopated bass, crisp 16th-note shaker, warm electric piano chords, and the hooked guitar-and-bell motif driving forward.
0:28-0:37: Bright second lift adding sparkling open hi-hats, crisp handclaps, richer chord voicings, and a catchy upper-octave bell phrase pushing to the peak.
0:37-0:46: Decisive full beat stop on the 0:37 downbeat with one crisp crash and a lush warm guitar-and-electric-piano final chord, ringing out and decaying naturally to silence by 0:45.
```



---

## 第五轮：自己写谱 + 真乐器采样（弃用 Lyria）

- **做法**：按画面时间轴写乐谱（`scripts/score-promo.py`），每个音都用真实录音的乐器采样发声，不用合成器。采样来自 [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE)（CC0，可商用、无需署名），只下用到的乐器（立式钢琴、独奏小提琴拨弦/跳弓、大提琴组、低音提琴拨弦、沙锤，约 500 MB，放在不入库的 `promo/audio/samples/vsco/`，或用环境变量 `SYA_VSCO_DIR` 指向别处的采样文件夹）。
- **乐谱**：120 BPM，A 小调 Am–F–C–G，一拍 0.5 秒，画面切点全部落在拍上（`promo/music/cut_points.json` 记了拍点、小节线、段落和切点）。三音动机用 3+3+2 八分音符的节奏，开头独奏、低音贝斯也走同一个节奏型。
  - 0–4 秒动机独奏 → 4–8 秒同一乐器八分再十六分爬升、低音进 → 8–10.5 秒 Esus 长和弦屏息 → 10.5 秒落 A，轻律动 → 18.5 秒提八度、加左手和大提琴 → 22.5 秒最后一个重拍 → 23.0 秒骤停只留房间尾音 → 24 秒低音加动机再现，28 秒前消散，可循环。
  - A 版钢琴领奏；B 版小提琴拨弦领奏、钢琴应答一次。
- **处理**：采样起音按“包络到峰值 20% 的位置提前 15 ms”对齐到拍上（实测误差 ≤ 5 ms）；变调最多约 ±3.5 个半音；混响用衰减噪声做的房间尾音；一个轻压缩让开头和高潮的响度差在 6 dB 左右。
- **混音**：`node scripts/mix-promo.mjs --plan promo/shots.fast.json --score promo/audio/score/score-A.wav`，曲子原样放在 0 秒，不再做低通、压低和加回声（这些已经写在谱里）。
- **Gemini 试听（2 轮）**：A 版 4/10、B 版 4.5/10。两版都“干净但太文雅”，B 版高把位拨弦变调后发假。按它的 5 条意见写了 C 律动版：断奏钩子落在第 1 拍、2 拍后半、3 拍后半，第 4 拍空；第 2、4 拍真军鼓加短钢琴和弦；第 1、3 拍闷底鼓；低音提琴八度跳进并抢拍；沙锤十六分轻摇摆；用切分齐奏代替十六分音阶跑动。C 版得 7/10。第二轮再改：钢琴和弦挪到 C4 以上，避免低频打架；第 3、4 小节旋律一问一答，末尾加抢拍；屏息段后半沙锤慢慢回来；收尾去掉大提琴长音；6 秒处音量不再跳。Gemini 报的时间点常常差 1–2 秒，按谱核对后才采用。
