# 28 秒快剪：新镜头题材（Gemini 4 Neon，2026-12-10）

> 作者决定整体重构：28 秒快剪；所有自然镜头用“先锁首帧（生图对准问号参考图）→ 首帧生成视频”重做；题材让 Gemini 重新想。作者用 Gemini 推荐的 13 镜 + 原雾窗镜（第 14 镜）。提示词页面由 Claude 生成（图 + 视频两段），文件放 `promo/footage/fast/`（不进仓库）。

已重新读完 `ref-key-analysis.zh-CN.md` 并复看 `ref-key.mp4`。

为了适配「先锁死中心问号参考图出静帧（16:9 居中于 `50%/49%`，含橙点总高约 36%，顶弧宽约 26%）→ 再在 Google Flow 做固定机位微动图生视频（I2V）→ 0.5 s 硬切」的工艺，下面 22 个全新备选全部避开了参考样片、知名广告与我们此前的旧题材，无人脸/人手/文字/品牌/多足动物，且每一条都按**问号真实几何走向（左上起笔 → 顺时针绕顶向右 → 回折至中心竖柄 → 下方留空落点）**校准了构图。

---

### 一、22 个全新自然/日常问号候选表

| 编号 | 题材（中文） | 和问号哪部分对上（头尾落点） | 尺度 | 主色和背景明暗 | 生成难度（含原因） | one-line English image prompt |
|---|---|---|---|---|---|---|
| **01** | 雪原冰河河曲 + 橙色地热泉 | **整个问号（弯钩+点）**：冰蓝河道从左上起弧、顺时针绕顶向右回折成中心竖段，正下方孤立圆形橙色地热泉眼落于底点 | 航拍 | 高调纯白雪地亮底 + 冰蓝河道 + 炽橙泉眼 | **低**：纯地貌刚性构图，静帧极易锁形，I2V 只需泉眼微弱白汽与水面细纹 | Top-down aerial view of a narrow glacial-blue river winding across a flat white snowfield, starting at upper-left, arching clockwise over top-right and curving inward into a short vertical center stem, with one small round vivid orange geothermal hot spring pool directly below the river tip as the dot, occupying the center third of the 16:9 frame. |
| **02** | 金色沙丘锐脊 + 孤立暗绿灌木 | **整个问号（弯钩+点）**：沙漠明暗交界沙脊自左上顺时针弯过右上并竖向收于中线，下方单丛圆形深绿灌木落于底点 | 航拍 | 明亮暖金沙面 + 深棕弧影 + 暗绿圆点 | **低**：沙脊线条利落，I2V 仅需极淡风沙微飘，几乎零漂移 | Top-down aerial view of a golden desert sand dune whose sharp sunlit ridge curves from upper-left, arches clockwise over top-right and turns straight down at the center, with one lone round dark-green desert shrub resting directly below the lower end of the ridge as the dot, centered in the 16:9 frame. |
| **03** | 暮色海湾防波堤 + 孤岩暖光灯塔 | **整个问号（弯钩+点）**：浅灰石砌弧形防波堤从左上绕顶向右折回中心口门，下方孤立暗礁与暖橙发光灯塔顶落于底点 | 航拍 | 深靛蓝暗海 + 浅灰白石堤 + 暖橙灯塔 | **低**：建筑刚体结构固定，I2V 仅保留微弱白沫拍岸与灯塔常亮微光 | Top-down aerial view of deep indigo twilight sea where a pale stone harbor breakwater curves from upper-left, arcs clockwise over top-right and straightens downward at the center, with one tiny isolated rock holding a single glowing warm-orange lighthouse lantern directly below the pier tip as the dot, centered in the 16:9 frame. |
| **04** | 翡翠茶园弧形小径 + 红叶孤树 | **整个问号（弯钩+点）**：浅米土径沿茶垄自左上顺时针拱过右上并直下中心，路径下方单棵圆润橘红秋树落于底点 | 航拍 | 浓郁翡翠绿中暗底 + 浅米弯径 + 橘红圆树 | **低**：静态地景对位极稳，I2V 仅靠微风轻拂树冠，不会脱轨 | Top-down aerial view of deep emerald green terraced tea fields where a single narrow pale-dirt footpath curves from upper-left, arcs clockwise over top-right and runs straight down to the center, stopping cleanly above one lone round autumn-orange tree standing directly below as the dot, centered in the 16:9 frame. |
| **05** | 红岩峡谷急弯河道 + 圆形沙洲 | **整个问号（弯钩+点）**：青绿河水绕赤陶岩角从左上顺时针弯过右上再竖切中线，下方水流中一颗圆形孤洲落于底点 | 航拍 | 炽暖赤陶红岩中明度 + 青碧河带 | **低**：峡谷岩壁边界硬朗，I2V 仅需河面极缓水流反光 | Top-down aerial view of a red terracotta sandstone canyon where a slender teal river bends from upper-left, loops clockwise over top-right around a rock promontory and flows straight down at the center, with one small round pale sandbar island centered directly below the bend as the dot, occupying the center third of the 16:9 frame. |
| **06** | 逆光深海海马 + 金色气泡 | **整个问号（弯钩+点）**：面朝左的海马，吻部起于左上、头冠与拱背顺时针绕顶向右再收腰竖直向下，正下方单颗金光气泡落于底点 | 微距 | 深海湛蓝暗底 + 暖金轮廓光 | **中**：活体动物 I2V 需严格锁死姿态，防止转头或游出锚点 | Side profile of a single seahorse facing left in deep dark-blue water, its snout starting at upper-left, its crown and arched back curving clockwise over top-right and tapering straight down at the center, with one tiny glowing golden-orange air bubble suspended directly below its tail tip as the dot, centered in the 16:9 frame. |
| **07** | 翠绿变色龙卷尾 + 橙红野果 | **整个问号（弯钩+点）**：仅拍尾部与暗枝，卷尾自左上顺时针绕过右上再自然垂顺为中心竖柄，下方暗枝上一枚圆润橙红浆果落于底点 | 微距 | 暗绿苔藓暗底 + 高饱和翠绿 + 橙红浆果 | **中**：需明确裁掉四肢只留尾巴，避免多趾畸变；I2V 保持尾巴静止仅微颤水光 | Close-up of only a vibrant emerald-green chameleon tail coiled from upper-left, arching clockwise over top-right and uncoiling straight down at the center against dark mossy bark, with one small round bright orange berry resting on a dark twig directly below the tail stem as the dot, no legs or body visible, centered in the 16:9 frame. |
| **08** | 寒枝孤柿（冬日枯枝弧弯 + 红柿） | **整个问号（弯钩+点）**：墨黑瘦枯枝自左上弯起、顺时针拱过右上并回折为中心短竖枝，正下方孤悬一颗圆润亮橙红柿落于底点 | 中景 | 高调冷灰白冬空亮底 + 墨黑细枝 + 亮橙柿子 | **低**：枝条与果实形态简单纯粹，I2V 仅需轻微寒风摇曳 | Eye-level view against a bright pale overcast winter sky of a single bare dark wooden branch curving from upper-left, arching clockwise over top-right and bending down into a short vertical center twig, with one round vivid orange ripe persimmon hanging directly beneath the twig tip as the dot, centered in the 16:9 frame. |
| **09** | 晨露葡萄藤卷须 + 悬垂露珠 | **整个问号（弯钩+点）**：嫩青半开卷须自左上起弧、顺时针绕顶向右回落中心竖尖，正下方一粒圆润晶莹露珠落于底点 | 微距 | 高调暖白晨雾亮底 + 嫩黄绿卷须 + 透亮水珠 | **低**：细卷须结构单一，I2V 只需微风轻摆与露珠高光轻闪 | Close-up against bright pale-cream morning mist of a single slender green grapevine tendril curling from upper-left, arching clockwise over top-right and curving down into a vertical center tip, with one round glistening water droplet clinging directly below the tip as the dot, centered in the 16:9 frame. |
| **10** | 盐湖浅水粉红火烈鸟弯颈 | **上半弧 + 竖柄**：鸟喙与头部垂于左上，珊瑚粉长颈顺时针向上绕过右上再折回中心竖直落入下颈（水面淡暖反光点微弱呼应底点） | 中景 | 明亮浅银蓝盐湖亮底 + 珊瑚粉红鸟颈 | **中**：鸟颈曲线极美但 I2V 偶有抬头风险，需强约束静止理羽状态 | Side profile against bright pale silver-blue salt lake water of a coral-pink flamingo neck forming a clean question-mark arch in the center of the 16:9 frame, its head and black-tipped beak tucked at upper-left, its long pink neck sweeping clockwise over top-right and descending straight down the vertical center, its body cropped cleanly below the lower third. |
| **11** | 背影黑猫高举的“问号尾” | **上半弧 + 竖柄**：黑猫背影端坐于画面中下，尾尖起于左上、长尾顺时针拱过右上再竖直落回中心尾根（不含独立底点） | 中景 | 明亮暖米磨砂窗亮底 + 纯黑剪影 | **中**：需隐藏猫爪只留圆润背影，I2V 仅让尾尖极轻晃动 | Rear silhouette view of a sleek black cat sitting quietly with paws hidden against a bright warm-cream frosted window, its long slender tail rising vertically from the center and arching clockwise over the top with the tail tip curving down at upper-left to form a crisp question-mark hook in the center of the 16:9 frame. |
| **12** | 熔融琥珀玻璃弯钩 + 垂落橙滴 | **整个问号（弯钩+点）**：炽热琥珀玻璃条从左上弯起、顺时针绕顶向右折回中心竖尖，正下方一颗将落未落的亮橙熔滴落于底点 | 微距 | 炭黑暗底 + 炽亮琥珀金橙 | **中**：静帧极准，I2V 需限制熔滴仅微微拉伸而不坠出画面 | Close-up against a near-black workshop background of a glowing molten amber-orange glass ribbon curving from upper-left, arching clockwise over top-right and turning straight down into a short vertical center stem, with one single bright incandescent orange glass drop detaching directly below the tip as the dot, centered in the 16:9 frame. |
| **13** | 大提琴红木琴头蜗旋 + 暖白弦钮 | **整个问号（弯钩+点）**：侧面望向琴头，雕刻蜗旋自左上顺时针绕顶向右回折进中心竖直弦箱，下方一枚居中圆润象牙/琥珀弦轴眼落于底点 | 微距 | 暗棕低明度背景 + 温润深酒红木色 | **低**：全刚性木器零形变，I2V 仅留一束微尘缓缓浮过 | Side close-up against a dim dark-brown room of the carved reddish-amber wooden scroll of a cello, the smooth spiral starting at upper-left, curving clockwise over top-right and flowing straight down into the vertical center pegbox, with one small round pale-warm ivory peg-end centered directly below the scroll stem as the dot, centered in the 16:9 frame. |
| **14** | 暮蓝天空铸铁街灯弯臂 + 暖橙球灯 | **整个问号（弯钩+点）**：哑光黑铁艺弧臂自左上拱起、顺时针绕顶向右折为中心短竖杆，正下方一颗发光圆润暖橙球形灯泡落于底点 | 中景 | 深钴蓝暮空（中暗底） + 纯黑铁艺 + 暖橙发光球 | **低**：刚性铁艺加圆灯几何最稳，I2V 仅留灯丝暖晕轻呼吸与远处微云 | Straight-on view against a deep cobalt-blue twilight sky of a matte-black wrought-iron lamp bracket curling from upper-left, arching clockwise over top-right and turning straight down into a short center stem, with one round glowing warm-orange glass globe bulb hanging directly beneath the tip as the dot, centered in the 16:9 frame. |
| **15** | 纯白瓷盘琥珀蜂蜜弧线 + 孤滴 | **整个问号（弯钩+点）**：一气呵成的琥珀蜜丝从左上顺时针弯过右上并收于中心短竖尾，下方独立一颗圆润金橙蜜滴落于底点 | 微距 | 极简纯白瓷面高调亮底 + 透亮琥珀金橙 | **低**：俯拍平面液体极易对齐参考图，I2V 仅靠表面高光缓慢流转 | Top-down close-up on a flat matte-white ceramic plate of a single glossy translucent amber honey ribbon drizzled from upper-left, arching clockwise over top-right and ending in a short vertical center stem, with one clean round golden-orange honey drop resting directly below the stem tip as the dot, centered in the 16:9 frame. |
| **16** | 新艺术风格磨砂白玻璃铜饰 + 琥珀珠 | **整个问号（弯钩+点）**：暗青铜弧线窗饰自左上顺时针拱过右上并竖直收尾于中心，下方镶嵌一枚圆润发光琥珀色玻璃圆珠落于底点 | 中景 | 高调冰白透光磨砂玻璃亮底 + 暗青铜 + 暖琥珀珠 | **低**：纯平面建筑装饰件，锁形精度最高，I2V 仅需玻璃后极轻光影流动 | Straight-on view of a luminous pale-white frosted glass panel inlaid with a single slender dark-bronze curved Art Nouveau scrollwork line starting at upper-left, arching clockwise over top-right and dropping straight down at the center, with one round glowing warm-amber glass cabochon set cleanly below the vertical tip as the dot, centered in the 16:9 frame. |
| **17** | 纯黑底单缕线香青烟 + 橘红火星（降噪首选） | **整个问号（弯钩+点）**：一缕极细银白青烟自左上顺时针卷过右上并垂落为中心细竖丝，正下方一点炽橙线香火星稳落底点 | 微距 | 近纯黑暗底 + 冰白青烟 + 橘红火星 | **中**：静帧好锁，I2V 必须强调烟雾极缓微动以免弧形飘散 | Against a solid near-black background, a single slender pale silver-blue ribbon of incense smoke curls cleanly from upper-left, arches clockwise over top-right and descends straight down at the center, directly above one pinpoint glowing orange incense ember centered beneath the smoke stem as the dot, occupying the center third of the 16:9 frame. |
| **18** | 纯黑夜色挂霜弯草 + 暖金萤火（降噪备选） | **整个问号（弯钩+点）**：一根滚满冰霜的细长枯草自左上起尖、顺时针拱过右上并直落中心，正下方一颗柔和暖金萤火光斑落于底点 | 微距 | 近纯黑夜底 + 银白冰霜 + 暖金光点 | **低**：草茎刚性比青烟更稳，I2V 只需萤火微弱明灭，零失形风险 | Against a pitch-black night background, a single slender frost-rimmed grass stalk curves cleanly from upper-left, arches clockwise over top-right and drops straight down at the center, with one small soft glowing warm-amber firefly orb hovering directly below the stalk tip as the dot, centered in the 16:9 frame. |
| **19** | 极夜翡翠极光弧带 + 孤星 | **整个问号（弯钩+点）**：一束清冽翡翠绿极光带在深邃夜空自左上顺时针扫过右上并垂落中心，下方一颗最亮的暖白孤星落于底点 | 中景 | 深墨蓝极夜暗底 + 荧光翡翠绿 + 暖白星点 | **中**：极光形态较自由，静帧锁准弧线后 I2V 靠柔和光幕闪烁即可 | Wide night-sky view over a dark distant horizon line of a single bright emerald-green aurora ribbon sweeping from upper-left, arching clockwise over top-right and tapering straight down at the center, with one crisp bright warm-white star shining directly beneath the lower tip as the dot, centered in the 16:9 frame. |
| **20** | 冰岛黑沙滩白浪弧痕 + 琥珀透光冰块 | **整个问号（弯钩+点）**：细白浪沫潮痕在湿黑火山沙上自左上顺时针弯过右上再收进中心短竖尾，下方孤立一块被夕阳透照的暖琥珀冰块落于底点 | 航拍 | 炭黑湿沙暗底 + 纯白浪沫 + 暖琥珀冰块 | **中**：需控制 I2V 潮水仅缓慢微退，避免浪形冲散问号弧 | Top-down aerial view of wet matte-black volcanic beach sand where a crisp lacy white sea-foam tide line curves from upper-left, arches clockwise over top-right and tapers straight down at the center, with one small translucent glacier ice chunk glowing warm amber in low sunlight resting directly below the foam tip as the dot, centered in the 16:9 frame. |
| **21** | 晴空下的垂弯金黄麦穗 | **上半弧 + 竖柄**：沉甸甸的金黄麦穗尖垂于左上，饱满穗体顺时针拱过右上再接入中心笔直麦秆向下延伸（靠下方柔和暖光斑弱呼应底点） | 中景 | 高调蔚蓝晴空亮底 + 灿烂暖金麦穗 | **低**：植物结构极清晰，I2V 仅需夏日微风极轻拂动 | Eye-level view against a bright clear cerulean-blue summer sky of a single ripe golden wheat stalk whose heavy grain head curves from upper-left, arches clockwise over top-right and connects straight down into the vertical center stem, centered in the 16:9 frame. |
| **22** | 深胡桃木上的卷曲浅桦木刨花 + 琥珀油滴 | **整个问号（弯钩+点）**：一片纸薄微透的浅米白木刨花自左上顺时针卷过右上并平顺收于中心竖端，下方一滴圆润金橙木油/松脂珠落于底点 | 微距 | 深胡桃木暗底 + 浅米暖白刨花 + 琥珀滴 | **低**：桌面静物最容易百分百锁死参考线，I2V 仅靠漂浮微木屑制造呼吸感 | Top-down close-up on a dark matte walnut workbench of a single delicate pale-birch wood shaving curling from upper-left, arching clockwise over top-right and ending straight down at the center, with one small round glossy amber wood-oil droplet resting directly below the shaving tip as the dot, centered in the 16:9 frame. |

---

### 二、推荐最佳 13 镜剪辑顺位（含 #14 雾窗桥段）

按 28 秒方案的节奏排布：**前 3 镜各 1.0 s（0.0–3.0 s 立规矩）→ 中段 9 镜各 0.5 s（3.0–7.5 s 极速硬切 + 顶部分 3 拍文字）→ 第 13 镜 0.5 s（7.5–8.0 s 纯黑降噪收敛）→ 第 14 镜 1.5 s（8.0–9.5 s 雾窗手指收笔急停）**。

这套顺位保证了**全部 13 次硬切零连续同尺度、零连续同色温/明暗**，且 13 镜中有 9 镜属于「低难度」、4 镜属于「中难度」、0 镜「高难度」：

| 顺位 | 对应编号与题材 | 时段（时长） | 尺度 | 色彩与明暗 | 剪辑切换逻辑（尺度 / 冷暖 / 明暗交替说明） |
|---|---|---|---|---|---|
| **#1** | **08 寒枝孤柿** | `0.0–1.0 s`（1.0 s） | 中景 | **亮白底** + 黑枝 + 炽橙柿 | **开场第一击**：零黑场直接抛高调极简亮白画面，墨枝与红柿 0.3 秒内把「弯钩+橙点」心智焊死 |
| **#2** | **03 暮色防波堤 + 暖光灯塔** | `1.0–2.0 s`（1.0 s） | 航拍 | **暗深靛蓝** + 灰白 + 暖橙 | **中景亮白 → 航拍暗冷蓝**：尺度猛然拉大、明暗骤沉，灯塔暖光精准接住前镜柿子的底点位置 |
| **#3** | **12 熔融琥珀玻璃 + 橙滴** | `2.0–3.0 s`（1.0 s） | 微距 | **炭黑暗底** + 炽热琥珀橙 | **航拍冷蓝 → 微距炽暖橙**：瞬间拉近至滚烫特写，品牌橙色拉满，完成开场三段式立规矩 |
| **#4** | **01 雪原冰河 + 橙色地热泉** | `3.0–3.5 s`（0.5 s） | 航拍 | **极亮纯白** + 冰蓝 + 炽橙 | **顶字第 1 拍「每个好答案」起**：从炭黑炽橙猛闪切到纯白极寒航拍，用全场最强明暗闪切点燃 0.5 s 快切 |
| **#5** | **13 大提琴红木琴头蜗旋** | `3.5–4.0 s`（0.5 s） | 微距 | **暗棕暖底** + 酒红木色 | **航拍极亮冷 → 微距暗暖木**：一冷一暖、一宏一微，用温润手工质感稳住高速硬切的节奏 |
| **#6** | **16 新艺术磨砂白玻璃铜饰** | `4.0–4.5 s`（0.5 s） | 中景 | **高调冰白** + 暗青铜 + 琥珀 | **微距暗暖 → 中景亮冰白**：再次拉高亮度，硬朗几何建筑装饰线在 0.5 s 内极其干脆 |
| **#7** | **04 翡翠茶园弯径 + 红叶孤树** | `4.5–5.0 s`（0.5 s） | 航拍 | **中暗翡翠绿** + 米白 + 橘红 | **顶字第 2 拍「都始于」起**：从亮冰白建筑跳切到高饱和鲜绿航拍，注入最强的自然生命力刷新感 |
| **#8** | **06 逆光深海海马 + 金色气泡** | `5.0–5.5 s`（0.5 s） | 微距 | **深海暗蓝** + 金色轮廓 | **航拍鲜绿 → 微距深蓝**：由陆地绿坡一头扎进深蓝海洋，活体生物剪影打破刚性景物循环 |
| **#9** | **21 晴空垂弯金黄麦穗** | `5.5–6.0 s`（0.5 s） | 中景 | **明亮蔚蓝** + 灿烂暖金 | **微距暗深蓝 → 中景亮晴蓝暖金**：同一蓝色系瞬间从深海压暗翻成通透晴空，暖金麦穗拉高情绪 |
| **#10** | **20 黑沙滩白浪弧 + 琥珀冰块** | `6.0–6.5 s`（0.5 s） | 航拍 | **湿黑暗沙** + 纯白 + 琥珀 | **顶字第 3 拍「先问一句。」起**：从晴朗金蓝猛切入冰岛黑沙白浪高反差航拍，把质感推向冷冽高级 |
| **#11** | **15 纯白瓷盘琥珀蜂蜜 + 孤滴** | `6.5–7.0 s`（0.5 s） | 微距 | **极亮纯白** + 透亮金橙 | **航拍湿黑 → 微距极亮白**：最后一次极致「黑→白」爆发闪切，为紧接而来的入夜收束蓄满落差 |
| **#12** | **14 暮蓝铸铁街灯 + 暖橙球灯** | `7.0–7.5 s`（0.5 s） | 中景 | **深钴蓝暮空** + 黑铁 + 暖橙 | **微距极亮白 → 中景深蓝夜幕**：由极亮回落至深蓝城市黄昏，暖橙灯泡像信号一样开始收拢视线 |
| **#13** | **17 纯黑底线香青烟 + 橘红火星** | `7.5–8.0 s`（0.5 s） | 微距 | **近纯黑底** + 银白烟 + 橘红点 | **降噪收敛桥**：中景深蓝 → 微距纯黑，把前 12 镜的全部色彩洗净成「一条白线 + 一点橙火」（若 I2V 烟弧难控，可直接平替为 **18 挂霜弯草 + 暖金萤火**） |
| **#14** | **雾窗手指画问号（保留桥段）** | `8.0–9.5 s`（1.5 s） | 中近景 | **冷灰暗蓝雾窗** + 窗外暖光 | **急停呼吸桥**：由近纯黑极简单线无缝承接到人类指尖在暗色雾窗上画完问号，节奏骤缓抽鼓，顺势缩进产品输入框 |

---

如果你认可这套 13+1 顺位，下一步我们可以直接定下**共用的风格后缀词**，并把选中的 13 条 prompt 逐条做最终定稿用于生成锁形静帧；或者你也可以先从 22 个候选里做替换调整（比如把 17 换成更稳的 18，或把 06 换成更低难度的 22 原木刨花）。


---

## v4：统一问号底图 + 局部结构（2026-12-10 定）

v3 曾试过“共切线弧顶”：每个镜头只拍顶部一段弧，弧顶贴在画面正中心。作者否掉了，理由是片子的核心是问号。v4 保留作者模板里的做法，只把统一的形状换回问号：
- **同一张问号底图**：13 个镜头的问号位置和大小完全一样，问号在正中，钩加竖约占画面高度 52%，算上点约 70%。底图不画点，橙点在剪辑时统一加。底图上浅灰、下深灰，按粗细分三档：细线（公路、河、烟、线稿）、中等（脖子、蕨、锻铁）、粗（尾巴、羊角、海马）。生成方法：`python -I scripts/align_question.py bases <文件夹>`。
- **只拍局部**：每个镜头只拍物体沿着问号走的那一段，比如火烈鸟的脖子、羊角、变色龙尾巴。小物件极近特写，只露一部分。其余地方是真实但安静的背景，两侧留白，视线锁在中间。
- **亮暗两张一组交替**：暗 N01–02、亮 03–04、暗 05–06、亮 07–08、暗 09–10、亮 11–12、暗 13（接雾窗）。
- **画风混搭**：每 3 张写实后插一张别的画风：N04 大提琴琴头工程图，N08 剪纸蕨芽，N12 海马铜版画。
- **13 镜**：锻铁卷钩、星系臂、火烈鸟脖子、琴头工程图、冰川河道、变色龙尾巴、雪山发卡弯、剪纸蕨芽、立交匝道、盘羊角、雾晨弯臂路灯、海马铜版画、暗室轻烟。完整中英提示词在 `fast-cut-shots-v4.json`。
- **校准**：先运行 `python -I scripts/align_question.py align promo/footage/fast/N01-原图.png --tier mid --out promo/footage/fast`。脚本把底图笔画和画面的“主体与背景反差”做匹配，在 0.78–1.30 倍、±15% 的范围里搜出主体的位置和大小，再只做等比缩放和平移，对到底图上。边缘差一点时，用边缘像素外延并模糊补齐。同时输出 `*.check.png` 叠线检查图，可以用 `--nudge dx,dy,scale` 手动微调。合成测试：缩放误差 ≤ 0.01，位置误差 ≤ 3 px。

### v5：第一轮生图后的修改（2026-12-10）

作者生成了 12 张图，N11 没生成。其中 N04（琴头工程图）、N06（变色龙尾巴）、N07（雪山发卡弯）、N09（立交匝道）、N12（海马铜版画）通过，已校准。

N09 的检查图暴露了一个问题：边缘外延会在公路末端留下拖影。所以校准脚本改成：差距不超过 10% 时直接放大，超过 10% 才外延边缘。

其余镜头按作者意见改：

| 镜头 | 作者意见 | 改法 |
|---|---|---|
| N01 | 锻铁卷钩下面应该连着把手 | 改成刚出炉的长火钩，长柄伸出画面 |
| N02 | 星系不够美 | 补上丰富的星场和星云 |
| N03 | 火烈鸟脖子弯得怪 | 脖子改成一条自然的 S 形，并且连着身体 |
| N05 | 看不出是河 | 改成黄昏航拍，河面倒映天光，两岸有河滩和松林 |
| N08 | 看不出是剪纸 | 写明多层卡纸、刀切边和层间阴影 |
| N10 | 想要活的盘羊露出角 | 改成活盘羊的头部侧面 |
| N11 | 路灯不现实 | 换成卷起的海浪 |
| N13 | 轻烟不够美 | 改成线香升起的烟，侧面橙光、背面冷蓝轮廓光 |

另外，所有提示词都新加了两条通用要求：
- 形状要保持真实东西的样子，不能出现它做不到的弯折。
- 主体要连着更大的东西，并延伸出画面底部。

完整提示词见 `fast-cut-shots-v5.json`。

### v6（2026-12-10）

第二轮生图后，N01 锻铁火钩、N03 火烈鸟、N05 黄昏的河、N10 盘羊、N11 海浪通过；N04、N07、N09 是上一轮通过的。这 8 张都已校准。其中 N10、N11 只有弯钩那段和问号重合，边缘补了一点模糊。

校准脚本加了第二遍匹配：先沿第一遍找到的位置采样主体颜色，比如粉色的脖子、青绿的浪，再按这个颜色重新搜一遍，这样背景再杂也不容易跑偏。

作者对剩下的镜头提了新要求：

| 镜头 | 作者意见 | 改法 |
|---|---|---|
| N06 | 变色龙看不出来 | 换成岩浆。作者认为只有一个镜头题材相近，不算抄袭，也没有用他们的画面 |
| N12 | 海马铜版画放进视频里显得惊悚 | 换成弯腰倒水的人形机器人，有 A 水彩、B 写实两版 |
| N13 | 不要线香 | 改成蚊香或铜香炉 |
| N08 | 剪纸要更明显 | 改成白色中国剪纸，突出镂空和刀口 |
| N02 星空 | 要震撼又好看 | 和 Gemini 讨论两轮后定为单条极光：在头顶褶皱回勾，侧着看收成竖直光柱，落进峡湾黑水里成为一条竖直倒影。Gemini 认为银河拱桥在物理上弯不出问号右侧的回勾，所以没选它 |

完整提示词见 `fast-cut-shots-v6.json`。

### v7（2026-12-10）

- N02 极光、N06 岩浆、N08 白色剪纸、N13 香炉轻烟已通过，并完成校准。
  - 极光太淡，自动搜索找不到它的轮廓，所以用 `--fit 0.95,10,40` 手动给出位置。
- 校准补边改用镜像：画面边缘的岩石、星空、水面、纸张接着延续，看不出接缝；补边上限放宽到 45%。
  - 之前是把边缘像素往外拉长再模糊，会留下拖影。
  - 镜像补边后，主体能保持底图的大小，不会被迫放大。
- N12 先后否掉了两个方案：倒水机器人生成效果不好，路灯之前已被作者否掉。
  - 和 Gemini 讨论两轮后，定为橘猫的“问号尾”：只拍背影，不露头和耳朵，尾尖垂在左边。
  - 画风出 A 印象派油画、B 透明水彩两版。
  - 生成视频时只让尾尖轻轻晃。
- 完整提示词见 `fast-cut-shots-v7.json`。

### 三路分工（2026-12-10）

按主体的物理属性，把镜头分给三种做法：

- **自然流体，用 AI 视频**：极光、火烈鸟、河、岩浆、雪山公路、立交匝道、盘羊、海浪、猫尾、香炉烟，共 10 个。
- **精密器物，用 Blender 3D**：
  - N01 烧红的锻铁钩：方钢沿问号弯成钩，钩尖发红，手柄是拧花的。
  - N08 白色剪纸蕨芽：两层纸，上层剪出蕨芽和锯齿纹剪口，低角度的光把剪口的影子投在下层纸上。
  - 运行 `scripts/blender_shots.py N01|N08` 生成，Blender 用 5.3.1 免安装版。
  - 光晕在渲染后另外加上，不用 Blender 的 Glare 节点，因为它会在画面里留下一个暗方块。
- **刻度手稿，用代码动画**：N04 琴头工程图，由 `scripts/draw_n04.py` 生成，1 秒内先画辅助线和刻度尺，再画墨线、涡卷、弦轴孔和尺寸线。

Blender 镜头和代码动画镜头都直接用问号的坐标生成，不用再校准。

N12 猫尾出了油画（A）和水彩（B）两版，都已校准。B 版自动匹配找到的尾巴偏大，改用 `--fit 0.86,-24,-30` 手动定位。
