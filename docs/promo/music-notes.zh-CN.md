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
