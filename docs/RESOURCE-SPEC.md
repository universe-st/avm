# 资源规范与场景作用域

> 状态：有效 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

> 目的：每个场景只持有自己需要的资源；进入新场景前一定经过加载页；离开后自动回收。
> 后续资源会越来越多，**禁止把资源当成全局常驻**。

## 1. 唯一真值

资源清单只有一个地方：`src/assets/bundles.ts`。

```ts
interface AssetDef {
  key: string;          // 全局唯一，Phaser cache key
  kind: 'image' | 'audio' | 'json';
  url: string;          // 相对站点根，如 assets/img/title/title_bg.webp
  weight?: number;      // 可选，缺省按 catalog 字节/1KB
  required?: boolean;   // 默认 true；false 时失败只降级
  label?: string;       // 加载页显示名
}
```

- 改资源先改 `bundles.ts`，再跑 `pnpm assets:scan`（更新字节数）与 `pnpm assets:check`。
- key 命名：`img.<bundle>.<name>` / `audio.bgm.<name>` / `audio.sfx.<name>` / `font.<name>`。
- 文件路径：`public/assets/{img,audio,font,data}/<bundle>/<name>[@2x].<ext>`。
- `BundleDef.persistent: true` 只给真正的全局资源（`core` / `ui`）。章节、剧情、战斗包**不要**标常驻。

## 2. 当前 bundle 表

| bundle | 内容 | 预算 | 常驻 | 加载点 |
| --- | --- | --- | --- | --- |
| `core` | 基础纹理（白像素）、按钮点击音、**「可偷袭」专属提示音（`audio.sfx.opportunity`，`ui_opportunity.mp3`，2026-12-20 补；不再复用点击音变调）**、命名确认音（D06 从 `ch.01` 移到 `core`，两场探索任务完成共用；**2026-12-25 起兼作技能升级 / 心图点亮 / 存档成功的确认音 `UI_CONFIRM_KEY`**）、逐字提示音（通用 ×3 + 角色声线 ×4）、播放控制图标 ×2、角色头像 ×1 + 道具图标 ×7 + 道具槽 ×6（2026-12-19 补麦乐鸡 / 可乐）、道具使用音、**线性图标集 ×22（`UI_ICON_KEYS`）+ 卡片插画 ×2（`UI_CARD_KEYS`，2026-12-12）**、存档地图缩略图 ×2（`SAVE_THUMB_KEYS`，新增 8616 字节）、**养成系统「心图」UI ×11（`GROWTH_UI_ASSET_KEYS`，2026-12-16，10 图标 + 1 星盘背景，合计 599,216 字节）**；实测 **1743 KB** | 2 MB | ✅ | 冷启动（之后每批自动带上） |
| `ui` | 设置弹窗/通用 UI（本期为空，用主题绘制） | 1 MB | ✅ | 冷启动（之后每批自动带上） |
| `title` | 默认 `img.title.bg`（`title_bg.webp`，720×1280，120660 B），有进度用 `img.title.dream`（`title_dream.webp`，1080×1920，236864 B）及 `img.title.layers`（`title_layers.webp`，480×432，34064 B），均在 `assets/img/title/`、徽记（2026-12-12 换成正式 logo：512×512 透明底 PNG，259 KB）、标题 BGM | 6 MB | — | 进入标题 |
| `ch.00` | 序章占位背景 | 2 MB | — | 进入占位页 |
| `cutscene.prologue` | 开幕剧情 5 张配图 + 开幕曲《星夜梦境》 | 6 MB | — | 点击开始 / 进入开幕 |
| `cutscene.ch01opening` | 开场动画 `ch01-opening.mp4`（720×1280、12.8s、带同轨声音） | 5 MB | — | 开幕结束 / 跳过 → 进开场动画 |
| `cutscene.ch01phone` | 手机 CG `ch01-phone.mp4`（720×1280、20.2s、三镜、带同轨声音） | 6 MB | — | 进入寝室时随场景加载；「查看手机」时全屏播放 |
| `cutscene.ch01palace` | 梦域金殿地图 `hall.png`（1056×1728）+ 14 张殿上角色图（200×420）+ 4 张半身立绘（720×900：郑卿 / 楚公公 / 小白 / 周全慌张） | 8 MB | — | 金殿过场 `scene.ch01.palace`（战斗 v2 用自己的 `battle.ch01` 舞台图，不再复用殿图） |
| `cutscene.ch01palace.walk` | 郑卿 / 楚公公 八方向行走 sheet（各 8 张 × 16 帧 × 200×420，WebP） | 12 MB | `cutscene.ch01palace` | 只在金殿过场加载；走位时播帧，停下回静态图 |
| `cutscene.ch01palace.sfx` | 金殿音效 14 条（环境/脚步/跪地/裂皮/心跳…，mp3 24kHz 单声道，共约 300 KB） | 1 MB | `cutscene.ch01palace` | 过场音效；缺失时静默跳过，不阻断 |
| `ch.01` | 33×54 寝室整图（重组窗光版）、郑卿睡床 4 帧、周全 Q 版八向/行走、小白/郑卿、沉睡症新闻 CG、呼噜/拳击/手机 SFX、寝室环境音与木地板脚步 A/B；`img.char.ch01.zhou_sit_right`（坐地朝右正式图 160×400）+ `img.char.ch01.zhou_stand_up`（起身 8 帧 × 160×400 横排）+ `img.char.ch01.zhou_idle_right`（正侧面站立 idle 160×400，t39 入库、暂未接场景）；依赖 `ch01.bgm`（寝室曲 + 回忆 cue） | 12 MB | — | 进入第一章 |
| `ch01.bgm` | 第一章共享 BGM 五首：《午后小憩》`ch01_dorm`（寝室）、《危机来临》`ch01_crisis`（回忆/御膳房）、《清除协议》`ch01_dream`（裂皮之后/金殿过场 + 第一场矿工战；**2026-12-28 Suno 重做 123.2s 版**，1,971,840 B）、《小皇帝的早朝》`ch01_palace`（金殿过场前半）、《刺王杀驾》`ch01_battle`（御膳房/慈宁宫遭遇战与沙盒，**完整 180s 版**）；实测 9162 KB（8.95 MiB） | 6 MB（`budgetKB: 6144`；**实测已超预算约 3.0 MB（3018 KB）**，是否上调由 lead 拍板） | — | `ch.01` / `battle.ch01` / `battle.kitchen` 依赖它；`ch01Kitchen` / `ch01Palace` 显式 requires |
| `ch01.char` | 周全 Q 版八向静态 ×8（160×400）+ 八向行走 sheet ×8（20 帧 × 168×400，WebP）+ 小白；依赖 `ui` | 4 MB | — | `ch.01` / `ch01.kitchen` 依赖它（共享主角单独成包，避免同一个 key 在两个包重复登记） |
| `ch01.portraits` | 对话半身立绘 9 张（720×900 RGBA 透明底）：周全 平常/皱眉/震惊/快乐/尴尬、小白 平常/思索、郑卿 睡着、矿工；依赖 `core`；实测 6232 KB | 7 MB | — | 寝室 / 御膳房 / 各场战斗（含坤宁宫）共用的说话人立绘（郑卿 / 楚公公 / 侍卫 / 周全慌张在 `cutscene.ch01palace`，老麦 / 老肯在 `ch01.kitchen`） |
| `ch01.stealth` | 御膳房潜入曲《梁上君子》（149.1s）+ 周全下蹲潜行八向静态 ×8 + 八向潜行步 8 帧 sheet ×8 + 偷袭突刺（右向 8 帧，320×400）；依赖 `ui`；实测 6746 KB | 5.25 MB（`budgetKB: 5376`；**实测已超预算 1.3 MB**） | — | 御膳房探索（追击曲 2026-12-12 已拆到 `ch01.chase`） |
| `ch01.kitchen` | 御膳房地图 `kitchen.webp`（32×64）、老麦 / 老肯 / 御厨 / 太监 / 禁军八向与行走 sheet、老麦 / 老肯半身立绘、地图道具与 SFX，共 99 个文件；依赖 `ui` + `ch01.char`；实测 19791 KB | 14 MB（`budgetKB: 14336`；**实测已超预算 5.3 MB**） | — | 御膳房探索 / 御膳房战斗（`battle.kitchen` 依赖它取御厨八向） |
| `battle.common` | 战斗 v3.1 公共：周全起手式/格挡/解离突刺 12 帧横排（320×400）、行动表头像 `head_zhou`（128×128）、图鉴按钮 `head_xiaobai`（96×96，复用第一章小白图）、打击/背袭/格挡/闪现 SFX、**敌人转向/横扫/核心脉冲 SFX `audio.sfx.battle_turn` / `battle_sweep` / `battle_quake`（2026-12-25 从 `battle.ch01` 迁入：各场战斗（含坤宁宫）+ 沙盒的敌方出招都用，原只在金殿包导致御膳房/慈宁宫/沙盒静默）**、**专属闪避 SFX `audio.sfx.battle_dodge`（`battle_dodge.mp3`，2026-12-21 补；`animateDodge` 专用，不复用 blink）**、**专属矿工蚀变 SFX `audio.sfx.battle_infiltration`（`battle_infiltration.mp3`，1.595s，2026-12-28 晚补；`animateInfiltration` 专用，不复用 blink）**、**胜利曲《小赢一把》`audio.bgm.ch01_victory`（28.0s，439 KB）**、**失败曲《驱逐》`audio.bgm.ch01_defeat`（52.0s，833 KB）**、**矿工·清除单元 Q 版三头身素材 12 key（2026-12-28 重生成：八向 **320×400×8**［Q 版大头盔 276 宽，原 272 会压矮到 365，帧宽放宽到 320］、三技能左向 12 帧 **340×400**、行动条头像 `head_miner` 128×128）**；依赖 `ui` | 4 MB | — | 各场战斗共用（含坤宁宫；周全是各场都上场的角色，头像放公共包，避免同一 key 在两个包重复登记；小白图鉴按钮也各场共用；胜利曲/失败曲两场 + 多怪沙盒都要放；**遭遇战蚀变后御膳房/慈宁宫也会出现矿工·清除单元，所以矿工素材必须在公共包**） |
| `battle.ch01` | 金殿战斗舞台 `miner_hall.webp`、旧单面兜底、矿工技能/协议/胜利 SFX；依赖 `battle.common`（矿工三套素材 2026-12-28 移入）+ `ch01.bgm` | 6 MB | — | 金殿剧情战（第一场不蚀变） |
| `ch01.chase` | **只装御膳房追击曲《梁上君子 · 追击》`audio.bgm.ch01_kitchen_chase`（54.8s，857 KB）**：御膳房探索的 chase cue 与「被追击进入战斗」的战斗曲是同一首，`ch01Kitchen` / `battleKitchen` 的 `requires` 都依赖它（2026-12-12 邮件 uid=257 从 `ch01.stealth` 拆出：战斗模块不依赖 stealth，闭包里没有它就会静音） | 1 MB | — | 御膳房探索 + 御膳房战斗 |
| `ch01.outdoor` | **只装宫苑室外探索曲《梁上君子 · 变调》`audio.bgm.ch01_outdoor`（174.0s，2,785,152 B，约 107.7 BPM，−16.0 LUFS / TP −2.7 dBFS）**：御膳房《梁上君子》的变奏曲（D 宫、古筝/云锣/隔院笛声、宫苑混响）。`ch01Cining` 与舞台 `scene.ch01.cining` 的 `requires` 显式带上它；御膳房不依赖本包 | 3 MB（`budgetKB: 3072`） | — | 慈宁宫 + 权力之梦后续室外地图探索（2026-12-19 用户选定候选 B） |
| `battle.kitchen` | 御膳房战斗舞台 `kitchen_hall.webp`（720×1280，本地从 `kitchen.webp` 合成）、御厨三技能左向 10 帧（400×400 → 4000×400）、行动表头像 `head_cook`/`head_eunuch`/`head_guard`（128×128）、**拿到「解」之后的匕首素材四张**（`zhou_dagger_idle_right.png` 160×400、`zhou_dagger_guard_right.png` 320×400、`zhou_attack_basic_right.webp` 8×320、`zhou_attack_jielitusi_right.webp` 12×320）、**太监/金吾卫四技能左向 10 帧**（`eunuch_attack_{sweep,oil}.webp`、`guard_attack_{sweep,oil}.webp`，各 400×400 → 4000×400）、**矿工·巡逻/守卫单元 Q 版三头身（2026-12-28 重生成）：巡逻八向 272×400×8、守卫八向 448×400×8、头像 `head_miner_patrol`/`head_miner_guard` 128×128、巡逻帧条 `miner_patrol_attack_{scout,info}.webp`（{scout,info} 均 340×400×12；2026-12-28 晚改 AI 序列）、守卫 `miner_guard_attack_fist.webp`（340×400×12）**、依赖 `battle.common` + `ch01.kitchen`（御厨/太监/禁军八向）+ `ch01.bgm` | 3 MB（`budgetKB: 3072`；实测直接资源含新矿工 32 个约 3.3 MiB，略超预算，是否上调由 lead 拍板） | — | 御膳房双怪遭遇战；帮厨复用厨子，慈宁宫太监/金吾卫经 `battle.cining → battle.kitchen` 复用同套攻击帧；**匕首与四条新攻击帧只进这个包**（金殿第一场不能带匕首/御膳房美术）；**新矿工两套素材也只进这个包**（金殿第一场不蚀变） |

- **2026-12-20 新资源**：`audio.sfx.opportunity`（`assets/audio/sfx/ui_opportunity.mp3`，0.55s 单声道 44.1kHz 128kbps，10,075 B，sha256 `99e5bef42af3e128b4b037d2189f753571947c1d94c6c40127d996733d7da50a`，`required:false`，`core` 常驻）；`audioDirector.playOpportunity()` 播这一条专属提示音（音量 0.82 × `settings.sfx`）。来源与合成参数见 `docs/ASSET-CREDITS.md` §41，生成脚本 `tools/make-opportunity-sfx.py`。
- **2026-12-21 新资源**：`audio.sfx.battle_dodge`（`assets/audio/sfx/battle_dodge.mp3`，0.38s 单声道 44.1kHz 128kbps MP3，7,149 B，sha256 `f5dcf0b51ea5343876fea0688ffa223b470e8cfc849488e6d6abb57d6e3fa497`，`required:false`，`battle.common` 公共战斗包；ffmpeg volumedetect max −4.2 dB / mean −20.5 dB）；`battle-ch01-scene.ts` 的 `animateDodge()` 用 `this.playSfx(BATTLE_ASSET_KEYS.sfx.dodge, 0.86)`，静音/音量照旧。来源与合成参数见 `docs/ASSET-CREDITS.md` §45，生成脚本 `tools/make-dodge-sfx.py`；原有 `audio.sfx.battle_blink` 保留。
- **2026-12-28 新资源（矿工·巡逻单元 / 矿工·守卫单元）**：`battle.kitchen` 新增 **20 key**——巡逻八向 `img.char.battle.miner_patrol_{down,up,left,right,down_left,down_right,up_left,up_right}`（272×400）、守卫八向 `img.char.battle.miner_guard_*`（448×400）、头像 `img.char.battle.head_miner_patrol` / `head_miner_guard`（128×128 RGBA 圆形）、技能帧条（**2026-12-28 晚最终版：三条均为 4080×400、12×340，AI 动作序列**）`img.char.battle.miner_patrol_attack_scout`（hitFrame 5，originX 0.62609，scale 1.0192）、`img.char.battle.miner_patrol_attack_info`（hitFrame 4，originX 0.6064，scale 1.1968）、`img.char.battle.miner_guard_attack_fist`（hitFrame 4，originX 0.56618，scale 1.3156）。2026-12-28 同时把矿工·清除单元的 12 key（八向/三技能帧条/头像）从 `battle.ch01` 迁入 `battle.common`（各场共用；`battle.ch01` 闭包经 common 仍可加载）。来源与早期/最终 job 记录见 `docs/ASSET-CREDITS.md` §48–§50、`assets-src/character/battle/miner-chibi-manifest.json`。
- **2026-12-28 晚新资源（六招 AI 动作帧条 + 蚀变 SFX/特效）**：`battle.common` 新增 `audio.sfx.battle_infiltration`（`assets/audio/sfx/battle_infiltration.mp3`，24kHz 单声道 112k，1.595s / 23,565 B，mean −19.0 dB / max −4.2 dB，`required:false`）；`battle.common` 的 `miner_attack_{sweep,thrust,quake}` 与 `battle.kitchen` 的 `miner_patrol_attack_{scout,info}`、`miner_guard_attack_fist` 全部替换为 **MiniMax-H3 AI 动作序列 12 帧 ×340×400（4080×400）**，元数据见 `BATTLE_MINER_ATTACKS` / `BATTLE_MINER_PATROL_ATTACKS` / `BATTLE_MINER_GUARD_ATTACKS`（均带 `scale` 倍率，出招收势回 `baseScale`）；命中和施法叠加 `src/ui/miner-strike-fx.ts`，幻影→矿工蚀变叠加 `src/ui/miner-infil-fx.ts`（`animateInfiltration` 专属音效）。来源与实测见 `docs/ASSET-CREDITS.md` §50、`docs/CH01-ACCEPTANCE.md` §69.3。
- **2026-12-25 音频精修（无新增 key；文件字节数已同步 catalog.gen.json）**：可复现脚本 `tools/polish-audio.py`（`--apply` / `--check` / `--report`），原件备份 `assets-src/audio/polish-2026-12-25/`，说明与实测表见 `docs/ASSET-CREDITS.md` §47、`docs/AUDIO-BGM.md` §9。
  - **BGM**：`ch01_dorm.mp3` 从 `assets-src/audio/ch01/ch01_campus_source.m4a` 正确重切 **12–92s（80.0s，48kHz 立体声 128kbps）**，0.6s 淡入 / 0.8s 淡出，LUFS **−16.5**、峰值 −2.3 dBFS、首尾样本≈0；旧成品实际只截到 80s、末尾 12.0s 为数字静音且首样本 0.437。
  - **循环类 SFX**：`ch01_ambience_day`（30.04s→29.53s，−21.6 LUFS，等功率 400ms 交叉淡化）、`ch01_kitchen_ambience`（45.0s→44.41s，**−32.1→−21.5 LUFS**，500ms 交叉淡化，峰值 −1.8 dBFS）、`ch01_dark_pressure`（10.55s→10.25s，300ms 交叉淡化，循环接缝样本差 0.125→0.006；原文「10.55s 无缝循环」按本条作废）；`palace_hall_ambience` 峰值 +0.96→−1.9 dBFS（8.0s 循环时长不变）。
  - **SFX**：32 条统一裁掉 >55ms 的死静音头（`ch01_kitchen_door` 255→0ms、`ch01_kitchen_latch` 105→10ms、`palace_gasp` 290→10ms、`palace_whoosh_heavy` 230→5ms、`ch01_naming_confirm` 100→10ms、`item_use` 150→5ms、`palace_*` 140–185→5–10ms 等），尾部裁静音至 ≤45ms，峰值统一 ≤−1.5 dBFS（`palace_*` 9 条曾 +0.4～+1.1 dBFS 削波，一并消除，并在 `atrim` 硬切处补 25–35ms 淡出）；LUFS 离群者补偿：`ch01_kitchen_door` −29.7→−22.3、`ch01_kitchen_latch` −26.8→−21.6、`ch01_naming_confirm` −21.1→−20.0、`ch01_kitchen_step_a` −23.0→−19.6（向 step_b −18.1 对齐）。格式（采样率/声道/96k 或 128k 码率）全部保持原样；33 个目标文件合计 3,053,779→2,954,169 B（−3.3%）。
  - **确认音**：`UI_CONFIRM_KEY = 'audio.sfx.ch01_naming_confirm'`（core 常驻），`audioDirector.playConfirm()`（volume 0.62、rate 1.25），接入 `game-menu.ts` 的技能升级成功、心图点亮成功、存档成功三处（此前 `action('custom')` 后完全无声）。`dark_heartbeat` 删 145ms 死静音头后为 1.11s（原登记 1.25s，按本条更新）。

后续：`ch.NN`（单章 ≤ 8 MB）、`battle.<id>`（≤ 5 MB）、`cutscene.<id>`（单段 ≤ 8 MB）。
章节包不得互相依赖；公共资源上移到 `ui` / `battle.common`。

### 2.1 线性图标集、卡片插画与字体（2026-12-12 基座）

**线性图标集**（`UI_ICON_KEYS`，`src/assets/keys.ts`；全部在 `core`）：

- 规格：96×96 RGBA、纯白 #F2EFE6 线条/图形、透明底、四周留 8px、线宽 6–8px、**圆头端点与转角**；
  程序绘制 `tools/make-avm-icons.py`（4× 超采样后 Lanczos 缩回 96），不依赖 AI。
- 用法：key `img.ui.icon.<name>`，url `assets/img/core/icon_<name>.png`；运行时 `setTint` 染色、
  LINEAR 采样、按 26–40 设计 px 显示。审阅拼图：`.evidence/beautify/base/icons-sheet.png`（96px + 32px 对照）。
- 清单：菜单 `save` / `load` / `settings` / `volume` / `credits` / `back`；探索 `interact` / `backstab` / `sneak` / `map`；
  战斗 `attack` / `move` / `guard` / `item` / `wait`。上述 15 枚 `required: false`。
- D05a（2026-12-15）同一脚本补 `thrust` / `life` / `speed` / `dodge` / `crit` / `will` / `buff`，并强化 `backstab` 和 `attack`。新增 7 张合计 26,460 字节，含两张改图后常驻净增 28,465 字节。七属性卡显示 40 设计 px，攻击键 48，技能卡 64，战斗状态 28–34。脚环锁定角标由 Graphics 绘制，不占用纹理。

**卡片插画**（`UI_CARD_KEYS`；全部在 `core`）：

- 规格：720×360（2:1）WebP 带 alpha，主体压在中央 60%（不透明核心约 468×234），四周椭圆羽化到透明，无文字。
- `img.ui.card.kitchenFail`（「被发现了」）→ `assets/img/core/card_kitchen_fail.webp`；
  `img.ui.card.kitchenEnd`（「养心殿待续」）→ `assets/img/core/card_kitchen_end.webp`。
  来源、提示词与后期见 `docs/ASSET-CREDITS.md`。

**字体**（方舟像素字体，OFL-1.1）：

- 文件：`public/fonts/ark-pixel-12px.woff2`（12px 比例版 zh_hans 子集）。**故意不放 `public/assets/`** ——
  `pnpm assets:scan` 只扫 `public/assets`，放进去会被 `assets:check` 报成未引用资源。
- CSS 家族名固定 **`"Ark Pixel 12px"`**（`index.html` 的 `@font-face`，相对路径 `./fonts/…`，`font-display: block`）。
- `boot-scene` 进标题 / `launchStage` 之前 `document.fonts.load('24px "Ark Pixel 12px"', '刺客大战矿工')`，最多等 1.5s；
  `loader-scene` 建成后等字体到位，把自己那几行标题/提示文本 `setFontFamily` + `updateText`（字体不走场景 loader，加载页仍零资源依赖）。
- 取不到 / 子集化失败 / 超时 → 保持系统字体栈，不阻断启动。Ark Pixel 12px 仍在开发，缺少量常用字
  （当前源码里 40 个汉字，如「然/热/即/警/窗」），这些字由系统字体逐字兜底。

第一章资源说明：

- `ch.01` 的寝室改用 33×54 俯视整图 `dorm_q.png`（1056×1728，32px/格，按 720 宽显示），配套郑卿睡床 4 帧与 Q 版周全 160×400 帧（场景缩放 **0.6138** = 原 0.682 × 0.9，`headOffset` 232；按需求在 2026-10-29 整体缩到 90%）;旧 `dorm_room.png` 仅留作历史资源。
- 周全四向静态图/行走 sheet 由游戏素材大师 sprite 模块生成；小白/矿工/郑卿由参考设定图的精灵图裁切。
- 周全静态帧 `CH01_Q_FRAME` 仍为 160×400，行走独立读 `CH01_Q_WALK_FRAME` 168×400，潜行走帧 240×400。20 帧行走整张 3360×400，WebP q92，八向共 2,700,860 字节。两场景按设计路程推进，普通两步 180px，潜行两步 100px。脚底 `origin(0.5, 394/400)` 和场景缩放 0.6138 不变。
- D04 周全行走重放用 `tools/align-zhou-walk.py`，原版 `make-ch01-q-walk20.py` 仅提供视频处理函数，直接执行旧版会输出旧 160 宽。校验命令与指标见 [素材流水线](ASSET-PIPELINE.md)。
- 资源路径/key 按 `map / character / cg / battle / ui` 分组，key 统一从 `src/assets/keys.ts` 取，详见 `docs/RENDER-LAYERS.md`。当前 `ch.01` 共 40 个文件。
- 2026-12-08（邮件 251）：老麦 8 张行走 sheet 从 **20×192×400** 改成 **20×200×400**（整张 4000 宽，仍 < 4096）——
  东北向并集 184 宽，放大到静态图的 371 高要 193px，192 装不下。帧宽改为**按角色声明**
  （`KITCHEN_CAST.<slug>.walkFrameWidth`：老麦 200、其余 192），单帧高与脚底基线不变（400 / 394）。
  细节见 `docs/ASSET-PIPELINE.md`「行走 sheet」铁律④，来源与实验见 `docs/ASSET-CREDITS.md` §23。
- 2026-12-19：`guard_walk_{right,left,down_right,down_left}.webp` 原地重抽替换，规格仍 **20×192×400 = 3840×400**、WebP q92，key/url/bundle 与 `KITCHEN_CAST.guard.walkHeightByDir` 不变；`right/down_right` 对齐静态头肩带、脚底 394，另一侧 20 帧逐帧镜像。慈宁宫善变替身、金吾卫巡逻/敌人与战斗静态共用 `KITCHEN_CAST.guard`（`ch01.cining` 依赖 `ch01.kitchen`），来源见 `docs/ASSET-CREDITS.md` §31，比例护栏见 `docs/ASSET-PIPELINE.md`「金吾卫走帧侧向压扁」。
- 2026-10-29 新增：沉睡症新闻回忆 CG `img.cg.ch01.news`（1080×1920 黑白 WebP，257 KB）与回忆 BGM `audio.bgm.ch01_crisis`（84s，1.34 MB）。Q 版 8 向 20 帧行走 sheet 占约 3.2 MB，章节包实际约 10.2 MB；`budgetKB` 已按实际登记为 12 MB，后续压缩行走帧时再回收。
- BGM/SFX 标 `required:false`：音频失败只静音，不阻断剧情。
- 2026-12-05：战斗胜利曲《小赢一把》`audio.bgm.ch01_victory` 入库 `battle.common`。规格 **28.0s / -16.3 LUFS /
  TP -5.0 dBFS / MP3 128 kbps 44.1 kHz 立体声 / 439 KB**，首尾 0.25s / 0.4s 淡化，可循环；它不是场景绑定，
  由战斗场景的胜利 cue 播放（见 `docs/AUDIO-BGM.md` §3.0.2）。
- 2026-12-12（邮件 uid=257）：①失败曲《驱逐》`audio.bgm.ch01_defeat` 入库 `battle.common`
  （**52.0s / −16.1 LUFS / TP −5.1 dBTP / 833,036 B**，战败 cue，见 `docs/AUDIO-BGM.md` §3.0.3、
  出处 `docs/ASSET-CREDITS.md` §24）；②追击曲 `audio.bgm.ch01_kitchen_chase` 从 `ch01.stealth`
  搬到新的 **`ch01.chase`**（`ch01.stealth` budget 6144→5376KB），`ch01Kitchen` / `battleKitchen` 两处
  `requires` 与两个舞台条目都带上它——「被追击进入战斗」的战斗曲要用。
  资源闭包护栏 `test/bgm.test.ts`、`test/battle-defeat-wiring.test.ts`。
- 2026-11-21（黑场收尾趴姿）：`ch.01` 新增 `img.char.ch01.zhou_prone` → `assets/img/character/ch01/zhou_prone.png`
  （250×400 RGBA，人物横躺 225×100、底边 392、水平中心 125；人物长度≈站立高 228，所以画布比站立宽）。
  由游戏素材大师 `image` 模块生成（job `imwpx1zuvb80bfe`，带 `zhou_idle_right` / `zhou_sit_right` 参考图）后抠像 + 去绿边 + 等比缩放合成；见 `docs/ASSET-CREDITS.md` §14。
- 2026-11-21（战斗系统 v2 素材）：
  - `battle.common`：`img.char.battle.zhou_idle_right.png`（160×400，图高 371 / 底边 394 / 中心 80）、
    `zhou_guard_right.png`（同基准）、`zhou_attack_right.webp`（**12 × 320×400 = 3840×400**，< 4096；
    突刺有横向位移，160 宽会裁掉刀锋/前脚）；`audio.sfx.battle_{slash,hit,backstab,guard,blink}.mp3`。
  - `battle.common`（2026-12-28 起从 `battle.ch01` 迁入）：`img.char.battle.miner_{down,up,left,right,down_left,down_right,up_left,up_right}.png`
    （Q 版三头身各 **320×400**，图高 371 / 底边 394 / 水平中心 160；Q 版大头盔正面宽 276，320 宽才不裁/不压矮；巡逻 272×400 中心 136、守卫 448×400 中心 224）；
    `img.battle.ch01.miner_hall.webp`（沿用）；`audio.sfx.battle_{turn,sweep,quake,protocol,victory,infiltration}.mp3`（`infiltration` 2026-12-28 晚随 `battle.common` 公共包加载）。
  - `battle.kitchen`：`img.battle.ch01.kitchen_hall.webp`（720×1280，109.5 KB；由 `tools/compose-kitchen-battle-plate.py`
    从 `kitchen.webp` 裁传膳廊区域 + 聚光/暗角，纯 Pillow、确定性）；御厨八向来自 `ch01.kitchen` 的 `cook_*`；
    御厨三技能左向 10 帧 `img.char.battle.cook_attack_{sweep,oil,quake}`（400×400，4000×400 < 4096）。
  - 怪物技能帧：`battle.common` 的 `img.char.battle.miner_attack_{sweep,thrust,quake}`（**2026-12-28 晚最终版：Q 版 AI 动作序列 12 帧，均 340×400**；`hitFrame` 5/5/5、`originX` 0.69565/0.69339/0.66828、`scale` 1.0306/1.0848/1.2408），
    `battle.kitchen` 的 `img.char.battle.cook_attack_{sweep,oil,quake}`（10 帧，400×400）；都只做**左向**，
    右侧三方位运行时 `flipX` 镜像，帧元数据在 `BATTLE_MINER_ATTACKS` / `BATTLE_COOK_ATTACKS`。
  - **2026-12-20（邮件 260-B · 太监/金吾卫四技能攻击帧）**：`battle.kitchen` 新增
    `img.char.battle.eunuch_attack_{sweep,oil}`、`img.char.battle.guard_attack_{sweep,oil}`，各 **10 帧 × 400×400 = 4000×400**
    （<4096；WebP q92 RGBA，frameMs 55），文件 `public/assets/img/character/battle/{eunuch,guard}_attack_{sweep,oil}.webp`。
    元数据在 `BATTLE_EUNUCH_ATTACKS` / `BATTLE_GUARD_ATTACKS`（`hitFrame` 4/4/4/6，`originX` 0.61053/0.66998/0.51398/0.4527）；
    公共纯查表 `enemyAttackStripFor(art, skillId)`，`battleKitchen`/`battleCining` 闭包含这 4 个资源，`battle.ch01`/`battle.common` 不含。
    实测体积 148,422 / 163,548 / 181,336 / 166,006 B；来源、prompt、作废旧 job 与实测见 `ASSET-CREDITS.md` §15.6.1。
  - 2026-11-22（战斗 v3.1 小白图鉴）：`battle.common` 新增 `img.char.battle.head_xiaobai`（96×96 RGBA），URL 为 `assets/img/character/battle/heads/xiaobai.png`；它直接复用 `assets/img/character/ch01/xiaobai.png` 的 URL（2026-12-24 去重：原逐字节副本已删除，`assets:check` 只校验 key 唯一 / URL 存在 / catalog 一致），不算新增美术。`head_xiaobai` 只用作底部 HUD「小白」按钮图标，图鉴窗文字由场景传入。
  - 2026-11-22（战斗 v3 双怪）：御膳房新增的「帮厨·幻影」**不新增任何资源 key**——复用 `battle.kitchen` 的 `head_cook`、`ch01.kitchen` 的厨子八向与 `cook_attack_{sweep,oil,quake}` 技能帧；行动表 chip 用 1/2 数字徽标区分（场上已不再显示名牌）。
  - 2026-12-07（邮件 247 · 拿到「解」之后手持匕首）：`battle.kitchen` 新增四个 key ——
    `img.char.battle.zhou_dagger_idle_right`（160×400，图高 371 / 底边 394 / 中心 80）、
    `img.char.battle.zhou_dagger_guard_right`（**320×400**，竖刃格挡的轮廓比 160 宽，改宽画布保 371 身高，
    身体中心仍在画布中心）、`img.char.battle.zhou_attack_basic_right`（普通攻击 8 帧 × 320×400 = 2560×400）、
    `img.char.battle.zhou_attack_jielitusi_right`（解离突刺 12 帧 × 320×400 = 3840×400，< 4096）。
    **不进 `battle.common`**：`test/battle-assets.test.ts` 断言 `battle.ch01` / `battle.common` 闭包里没有这四个 key。
  - 2026-11-22（行动条头像 chip）：`battle.common` 新增 `img.char.battle.head_zhou`，`battle.ch01` 新增
    `img.char.battle.head_miner`，`battle.kitchen` 新增 `img.char.battle.head_cook`；三张都是 **128×128 RGBA**
    （内容 116px + 四周 6px 透明边，圆形裁切已预裁进 PNG），由 `tools/make-battle-heads.py` 从现有正面全身图派生：
    `head_zhou` ← `assets/img/character/ch01/q/zhou_q_down.png`（Q 版头部约 107px；非 Q 版 `zhou_down.png` 仅 64×96，放大必糊）、
    `head_miner` ← `assets/img/character/battle/miner/miner_down.png`、`head_cook` ← `assets/img/character/ch01/kitchen/cook/cook_down.png`。
    裁切规则：alpha bbox 定人物头顶/身高 → 取人物高 40% 的方形（水平以头部 alpha 带中心对齐）→ 116px + 6px 边。
    游戏里按 44px 圆形显示（中心距 52px），LINEAR 采样；缺图时场景回退为「周/矿/厨」字母 chip。
  - `ch01.bgm`：`audio.bgm.ch01_battle.mp3`（《刺王杀驾》，**180.01s 完整版**，128kbps 立体声，-15.8 LUFS；整曲循环，不裁剪）。
- 2026-11-21（战后黑场胁迫段音效）：`ch.01` 新增 4 条 `required:false` 音效 →
  `assets/audio/sfx/ch01_dark_pressure.mp3`（**2026-12-25 起 10.25s 等功率交叉淡化无缝循环**，124 KB）、
  `ch01_dark_grip.mp3`（1.16s，15 KB）、`ch01_dark_release.mp3`（1.80s，23 KB）、
  `ch01_dark_heartbeat.mp3`（1.11s，由金殿心跳裁出的「一组两记」删 145ms 死静音头，14 KB）。
  前三条由游戏素材大师生成（Seed-Audio），原始 take 95% 能量在 120Hz 以下、手机外放等于没声音，
  后期各叠了一层 200–4kHz 的中频（见 `docs/ASSET-CREDITS.md` §4.2）；全部 24kHz 单声道 96kbps。
  接入：`src/ui/dark-pressure.ts`（压迫底噪 loop / 攥紧 / 释压 / 心跳）。
- 2026-11-15（t61 表情气泡音效）：`ch.01` 新增 `audio.sfx.ch01_bubble_pop` → `assets/audio/sfx/ch01_bubble_pop.mp3`（200ms、4.2 KB、峰值 -5.7 dBFS，`required:false`）。头顶气泡冒出时由 `EmotionBubble.show()` 走 `audioDirector.playSfxAt(key, { volume: 0.18, rate })` 播一记；120ms 节流，六情绪靠固定 rate 微变。音量 t68 按 t67 运行时 tap 复测下调（pop 有效峰值 −22.5 dBFS，比旁白 blip 低 6.1dB）。来源/后期见 `docs/ASSET-CREDITS.md` §4.1。
- 2026-11-06（t23 寝室入梦/起身表演白盒）：新增占位 key `img.char.ch01.zhou_sit_right`，url 先指向现有 `zhou_sit.png`（正式「坐地朝右」素材出来只改 url）；寝室模块 `ch01Dorm` 预载 `cutscene.ch01palace.sfx`（约 300 KB）作为白光/坐下/起身的占位音效，避免表演中途静音。
- 2026-11-07（t29 寝室演出重排）：新增占位 key `img.char.ch01.zhou_stand_up`（起身帧序列，url 先指向 `zhou_sit.png`）。正式素材约定：横排 strip **8 帧 × 160×400 = 1280×400**、透明背景、脚底 y≈394、65ms/帧；到位后只改 `bundles.ts` 的 url（`kind` 仍是 image，场景按 frameWidth 自动切帧）。坐姿显示缩放由 `sittingScaleFor(贴图源图高)` 按贴图换算，不再写死 `ZHOU_SIT_SCALE`。
- 2026-11-07（t28 坐地朝右 + 起身序列）：`img.char.ch01.zhou_sit_right` 换成正式图 `zhou_sit_right.png`（160×400，人物高 160 / 底边 394 / 水平中心 80，**按 scale 1.0 显示**，约 51 KB）；新增 `img.char.ch01.zhou_stand_up`（8 帧横排 1280×400 WebP q92，约 67 KB，65ms/帧，**同样 scale 1.0**，末帧高 228 = 站立帧 371×0.6138）。两份都由 `tools/make-zhou-sit-standup.py` 产出，帧元数据在 `CH01_ZHOU_STAND_UP` / `CH01_ZHOU_SIT_RIGHT`（`src/assets/keys.ts`）与 `assets-src/character/ch01/standup-manifest.json`；`test/ch01-sit-standup.test.ts` 守住宽度 < 4096、帧数、单调递增与头宽波动。旧的 `zhou_sit.png`（坐椅子 96×160）只留作 `resolveSittingKey()` 的第二级回退，不再上屏。
- 2026-11-07（合并 t28 ↔ t29 的缩放口径）：t29 的 `sittingScaleFor` 假设「正式坐姿图人物占满 400 高」，实际 t28 素材是**160 高人物 + 400 高画布**（留白只为脚底 y≈394 与站立帧对齐），按 `160/400=0.4` 显示会把人缩成 64px。现在场景对 `zhou_sit_right` / `zhou_stand_up` 直接取 `CH01_ZHOU_SIT_RIGHT.displayScale` / `CH01_ZHOU_STAND_UP.displayScale`（均 1.0），其余回退贴图仍走 `sittingScaleFor(源图高)`。
- 2026-11-07（t33 起身帧序列落地）：`wakeUp` 的起身步骤从 tween 缩放改成 `kind: 'frame-sequence'`（8 帧 × 65ms = 520ms，`Linear`；reduced 260ms 等比例减半）。帧号由纯函数 `standUpFrameAt(elapsedMs, frameCount=8, durationMs=520)` 决定，播完切回站立静态图；素材不可用时直接落回静态图，不再做「缩小的站立图」tween。新增 `CH01_ZHOU_STAND_FRAME`（站立 Q 帧 160×400 / 人物高 371 / 底边 394 / scale 0.6138），与 `CH01_ZHOU_SIT_RIGHT`、`CH01_ZHOU_STAND_UP` 共用底边 394，`test/ch01-sit-standup.test.ts` 守住三者对齐与屏显高 160 → 228。
- 2026-11-07（t39 侧面站立 idle）：新增 `img.char.ch01.zhou_idle_right` → `zhou_idle_right.png`（160×400，人物高 371 / 底边 394 / 水平中心 80，约 51 KB，正侧面朝右，与 `CH01_ZHOU_STAND_FRAME` 同一套画布基准、同一个 `displayScale` 0.6138）。存在理由：起身末帧是正侧面，`q/zhou_q_right.png` 是 3/4 朝镜头，切过去要 110ms 交叉淡入伪装转身；这张接在起身末帧后面不用转身。实测与起身末帧（归一到 371 高）头顶/肩高/脚底差均为 0、头宽 −3、剪影 IoU 0.882；基线在 `assets-src/character/ch01/idle-right-manifest.json`，`test/ch01-idle-right.test.ts` 守住包围盒。
- 2026-11-07（t41 起身接侧面 idle）：寝室 `wakeUp` 的起身序列末帧不再切 3/4 面的 `q.right`，直接硬切到 `zhou_idle_right`（朝向一致，`STANDUP_TO_IDLE_FADE_MS = 0`，原来 110ms 的「转身」交叉淡入删除；上限 `STANDUP_TO_IDLE_FADE_MAX_MS = 40`，真机若闪 1 帧才允许极短融合）。姿态由 `PlayerPose.sideIdle` 表达，贴图归属链抽成纯函数 `planPlayerTexture()`（坐姿 > 行走 > 侧面 idle > 站立）；只在「起身后、玩家还没动」生效，一迈步/转向就回八向逻辑。`test/ch01-standup-idle.test.ts` 锁场景接线与过渡层兜底销毁。
- 2026-11-17（t53 金殿补两张半身立绘）：`cutscene.ch01palace` 新增 `img.char.palace.portrait_xiaobai`（小白，517 KB）与 `img.char.palace.portrait_zhou_panic`（周全被按跪慌张，756 KB），都是 **720×900 RGBA 透明底**，与 `portrait_zheng` / `portrait_chu` 同一套画风与构图口径（`src/ui/portrait-metrics.ts` 按 720:900 算显示尺寸 = 屏高 15.8% × 18.4% 宽）。两张由 `tools/make-palace-portrait.py` 从「游戏素材大师」抠像输出裁成（左右各留 ≥24px 透明边，避免贴屏幕右侧时露出直切边）。`cutscene.ch01palace` 实测约 7.1 MB，`budgetKB` 由 6144 调到 8192。来源/任务/后期见 `docs/ASSET-CREDITS.md` §11.15。
- 2026-11-18（t54 金殿侍卫立绘）：`cutscene.ch01palace` 新增 `img.char.palace.portrait_shiwei` → `assets/img/character/palace/portrait_shiwei.png`（720×900 RGBA 透明底、820 KB，内容 696×812、左右各留 12px）。剧本「侍卫：是！」开口前 `portrait`（左侧）、说完 `portraitHide`。由 `tools/make-palace-portrait.py --margin-x 12` 从「游戏素材大师」抠像输出裁成；抠像必须 `bgTolerance 0`（深蓝袍子会被空间分割吃掉）。`cutscene.ch01palace` 实测约 7.9 MB，`budgetKB` 由 8192 调到 9216。来源/任务/后期见 `docs/ASSET-CREDITS.md` §11.16。
- 2026-11-18（t55 金殿矿工立绘）：`cutscene.ch01palace` 新增 `img.char.palace.portrait_miner` → `assets/img/character/palace/portrait_miner.png`（720×900 RGBA 透明底、936 KB，内容 696×826、左右各留 12px），以 `miner.png` 为身份基准。台词「入侵单元确认！执行矿场清除协议！」由 `PALACE_SPEAKER_PORTRAIT` 对位表自动上脸（左侧），不再留空。`cutscene.ch01palace` 实测约 8.9 MB，`budgetKB` 由 9216 调到 10240。来源/任务/后期见 `docs/ASSET-CREDITS.md` §11.17。
- 2026-11-24（t56 全场景对话立绘）：新增 3 张半身立绘并重排立绘归属——`img.char.portrait.zhou`（周全常态，`assets/img/character/ch01/portrait_zhou.png`）、`img.char.portrait.laomai`（老麦，`assets/img/character/ch01/kitchen/portrait_laomai.png`）、`img.char.portrait.laoken`（老肯，同目录），都是 720×900 RGBA 透明底、`tools/make-palace-portrait.py --margin-x 12` 裁切（内容 696×878 / 522×900 / 670×900）。
  为让寝室/御膳房/战斗也能挂脸，立绘 key 从 `img.char.palace.portrait_*` 统一改成 `img.char.portrait.*`，并按角色共用程度拆 bundle：**新增 `ch01.portraits`**（周全/小白/矿工，budget 3072；寝室、御膳房、金殿与各场战斗的 `requires` 都带上它），`ch01.kitchen` 收老麦/老肯（budget 12288 → 14336），`cutscene.ch01palace` 只留郑卿/楚公公/侍卫/周全慌张（budget 10240 → 8192）。`SPEC` 的注册护栏在 `test/palace-five-items.test.ts` 的「全部半身立绘」表里按 `文件 → key → bundle` 三元组逐张校验。


- 2026-11-27（t60 小白「思索/运算中」差分）：`ch01.portraits` 新增 `img.char.portrait.xiaobai_thinking`
  （`assets/img/character/palace/portrait_xiaobai_thinking.png`，720×900 RGBA、约 660 KB，budget 不变）；
  命名段三句用 `portraitEmotion: 'thinking'` 触发，见 `docs/ASSET-CREDITS.md` §11.21。
- 2026-11-25（t58 情绪差分立绘）：周全 4 张（`img.char.portrait.zhou` 换成新画的平常图，原皱眉图改名 `portrait_zhou_frown.png` 并赐 key `img.char.portrait.zhou_frown`；新增 `zhou_shocked / zhou_happy / zhou_awkward`），全部在共享 `ch01.portraits`（budget 3072 → 6144，实测约 5.5 MB）；郑卿 3 张（`zheng_shocked / zheng_happy / zheng_awkward`）在 `cutscene.ch01palace`（budget 保持 8192，实测约 6 MB）。文件：`assets/img/character/ch01/portrait_zhou_{neutral,frown,shocked,happy,awkward}.png`、`assets/img/character/palace/portrait_zheng_{shocked,happy,awkward}.png`，都是 720×900 RGBA 透明底。切换由台词行 cue `DialogueLine.portraitEmotion` + `SPEAKER_PORTRAIT_EMOTIONS` 决定，见 `docs/ASSET-CREDITS.md` §11.19。
- 2026-11-25（立绘去绿边）：全部 16 张半身立绘用 `tools/despill-portrait.py` 重做一次去绿边（key/文件名/bundle 不变，只是像素修正，体积略有变化），并重跑 `assets:scan`。根因与做法见 `docs/ASSET-CREDITS.md` §11.19 末尾。
- 2026-11-25（t59 立绘全量重出，原生透明 Alpha）：16 张立绘改用 Seedream 5.5 原生 Alpha 重出（`keyBackdrop=transparent`，不再绿幕+抠像），key/文件名/bundle 不变，仅替换像素；每张仍裁到 720×900 RGBA，实测绿色主导像素≈0。来源任务见 `docs/ASSET-CREDITS.md` §11.20。

- 2026-12-01（角色/物品菜单）：`core` 新增 `img.char.avatar.zhou_quan`（256×256 RGBA）、
  `img.item.{phone,spicy,bun,flour,bag}`（各 256×256 RGBA，透明 PNG），路径 `assets/img/ui/avatar/zhou_quan.png`
  与 `assets/img/ui/items/*.png`。头像/图标由游戏素材大师 Seedream 5.5 原生 Alpha 生成后缩到 256；
  道具图标走 `Button.icon`。同批新增通用道具使用音 `audio.sfx.item_use`（`assets/audio/sfx/item_use.mp3`，96k/24k 单声道）。详见 `docs/ASSET-CREDITS.md` §19/§20。

- 2026-12-19（御膳房道具：麦乐鸡 / 可乐 / 木质鎏金开闭箱）：`core` 新增
  `img.item.nuggets` / `img.item.cola` 与 `img.item.tile.nuggets` / `img.item.tile.cola`
  （图标各 256×256 RGBA、道具槽各 256×256 RGBA，路径 `assets/img/ui/items/{nuggets,cola}.png` 与
  `.../tiles/`）；对应 `RPG_UI_ASSET_KEYS.item` 和 `itemTile`。
  四件道具来自**同一张 2048×2048 四宫格原生 Alpha 图**（任务 `imxtty6991f4519`，1 次计费），
  切图与道具槽合成是本地 Pillow 处理。箱子交付图 `assets/img/ui/ch01/kitchen/chest_{closed,open}.png`
  （96×100、主体宽 88、底边留 2、游戏内 1:1）通过 `ch01.kitchen` 加载，键为
  `img.ui.ch01.kitchen.chest.closed` 和 `img.ui.ch01.kitchen.chest.open`，15 个宝箱共用。
  详见 `docs/ASSET-CREDITS.md` §29。
- 2026-12-19（宝箱最终版，替换上条 96×100 两态旧皮，旧条仅留作首版道具来源）：两关 15+20 箱共用 `CH01_KITCHEN_ASSET_KEYS.chest`（全在 `ch01.kitchen`，`ch01.cining` 依赖复用）；源图为入库资产 `assets-src/ui/ch01/chest/chest_4grid.webp`（job `imxub4pz70d70b7`，2048² 原生透明 Alpha；来源见 `docs/ASSET-CREDITS.md` §32）。
  - **资源/缩放**：`closed/open` 静态 112×112（`assets/img/ui/ch01/kitchen/chest_{closed,open}.png`）；中间帧只存**单图集** `assets/img/ui/ch01/chest/chest_open_sheet.png`（1008×112＝9×112，切 `f01..f09`），逻辑 11 帧＝`closed`→图集 9 帧→`open`，**不是 11 张独立文件**；另有 `chest_liner_glow.png` / `chest_glow.png` / `chest_badge.png` 三张表现件（112×112 / 128×128 / 96×96）。56×56 美术像素 2× 最近邻预放大为 112×112，游戏内 **1:1**、`origin(0.5,1)`、`depth=characterDepth(feetY,maxFeetY)`；开盖只换帧，不缩放/旋转/拉伸（屏幕层徽记 0.79＝76px、奖励图标 48px、柔光 190px 为光效/UI 例外）。
  - **奖励**：`grantChestRewards()` 共用；每箱保底识能碎屑 1–3（御膳房 15 箱共 20、慈宁宫 20 箱共 29），另按 `chestSeed`+稳定 id 至多 1 件零食（五种各 3/20、无额外 5/20；旧档 seed=0，开箱顺序无关）。成功带 `rewards: {id,count}[]`；任一增量超 99 整箱失败、周目不动；已领御膳房写 `run.flags['chest.<id>']`，慈宁宫写 `run.cining.chests`。
  - **奖励表现（2026-12-20 邮件 uid=263 起）**：旧的 `ChestRewardFx`「图标飞入屏幕右侧收纳徽记（`chest_badge.png`）」已删除，不再有任何运行期引用（`CH01_KITCHEN_ASSET_KEYS.chest.badge` / `chest_badge.png` 暂留登记，不删 key/资源）；改为 `ExplorePickup` 直接复用寝室 `DormPickup`——同一张「获得物品 / 物品名 ×数量 / 用途」屏幕层卡片（`SCREEN_LAYERS.stamp`，设计 y=930）、真实背包图标（碎屑 `GROWTH_UI_ASSET_KEYS.fragmentGem` 暖金 tint、零食 `img.item.*` 原色）从箱口屏幕坐标升起（360ms）→ 落卡后 420ms 数量滚动到真实增量 → 阅读 1650ms → 340ms 飞向右上菜单按钮（`stage-header-menu` 中心）；多件 / 多箱按 `ITEM_ORDER` 排队不叠卡；减弱动效不升起/不飞入、直接静态显示终值卡片 1650ms。
  - **生命周期**：纯表现不写数值/存档；先 `FieldBag.openChest/openCiningChest` 提交成功再 `ChestView.playOpen(result.rewards)`，失败/重复/已开不播且贴图不变。`playOpen` 同时触发一记共享开箱音 `ciningSfx.chestOpen({ volume: 0.5 })`（减弱动效仍播，静音由 `settings.muted` 管）。常态 35 箱各 1 张合成图；开盖 660ms 过 11 帧并叠 `linerGlow`/`glow` ADD 光效，结束回单张 `open` 并清光效；`syncState()` 动画中不覆盖当前帧；读档已开直接 `open` 不重播；减弱动效或无 tween 直接切 `open`；`destroy()` / `destroyExplorePickup(scene)` 清 tween、光效、卡片 / 图标 / 排队，幂等。

- 2026-12-03（t61 郑卿「睡着」差分）：`ch01.portraits` 新增 `img.char.portrait.zheng_sleeping`
  → `assets/img/character/ch01/portrait_zheng_sleeping.png`（720×900 RGBA 透明底、约 668 KB），
  给准备阶段郑卿那句梦话（`portraitEmotion: 'sleeping'`）。该包实测约 6.1 MB，`budgetKB` 由 6144 调到 **7168**；
  寝室模块 `ch01Dorm` 已经依赖 `ch01.portraits`，**没有新增加载点**，也**不要**塞进 `cutscene.ch01palace`
  （6 MB 金殿包不该为寝室多背一张）。来源/任务/后期见 `docs/ASSET-CREDITS.md` §11.22。

### 2.2 养成系统「心图」UI 素材（2026-12-16，AI 生成）

**唯一真值** `GROWTH_UI_ASSET_KEYS`（`src/assets/keys.ts`）；全部在 `core` bundle（常驻），
11 个文件合计 **599,216 字节**，`required: false`（缺图不阻断，心图 UI 自己兜底）。
来源、提示词与任务号见 `docs/ASSET-CREDITS.md`「UI · 心图素材（2026-12-16）」。

| key | url（`public/assets/` 下） | 规格 |
| --- | --- | --- |
| `img.ui.heart.sky` | `img/core/heart_sky.webp` | 1232×1120（11:10，对应 616×560 设计 px），WebP q88，49,688 B；中心区亮度 25.9/255 |
| `img.ui.heart.core` | `img/core/heart_core.png` | 256×256 RGBA 透明 PNG，84,769 B |
| `img.ui.heart.virtue.kind` | `img/core/heart_virtue_kind.png` | 256×256 RGBA，64,541 B（仁义） |
| `img.ui.heart.virtue.brave` | `img/core/heart_virtue_brave.png` | 256×256 RGBA，47,608 B（勇敢） |
| `img.ui.heart.virtue.loyal` | `img/core/heart_virtue_loyal.png` | 256×256 RGBA，59,897 B（忠诚） |
| `img.ui.heart.virtue.humble` | `img/core/heart_virtue_humble.png` | 256×256 RGBA，42,041 B（谦逊） |
| `img.ui.heart.virtue.reason` | `img/core/heart_virtue_reason.png` | 256×256 RGBA，76,113 B（理性） |
| `img.ui.heart.virtue.diligent` | `img/core/heart_virtue_diligent.png` | 256×256 RGBA，35,501 B（勤奋） |
| `img.ui.heart.virtue.temper` | `img/core/heart_virtue_temper.png` | 256×256 RGBA，50,176 B（节制） |
| `img.ui.fragment.gem` | `img/core/fragment_gem.png` | 256×256 RGBA，49,952 B（碎片通用宝石） |
| `img.ui.icon.pofu` | `img/core/icon_pofu.png` | 256×256 RGBA，38,930 B（技能「破釜突刺」） |

- 图标规格：纯白 + 暖金线稿、透明底、内容占 84%（四周各留 8% 边距）、**不染色**（已是成品色），LINEAR 采样。
  游戏内显示尺寸建议：核心徽记 ~104、品格徽记 ~48、碎片宝石 ~36、技能图标 ~44 设计 px。
- 背景规格：极暗深空星盘，中心留空、四周暗角，用于压在 616×560 的设计框里做界面底，前景金色节点在其上；
  **不是**全屏 CG，不要 `addCoverImage` 式等比铺满。
- 后处理脚本 `tools/make-heart-art.py`（Pillow，可复跑）：图标取 alpha 非零包围盒 → 居中补正方形 →
  Lanczos 到 256（透明像素 RGB 预填暖白 #FFFAEE，避免边缘暗边）；背景先合成到墨黑 #05060A → 居中裁 11:10 →
  1232×1120 → 中心区亮度超 26/255 就整体压暗 → WebP q88。
- 审阅拼图：`.evidence/growth/art/contact-sheet.png`（深色底，按游戏内显示尺寸排版）。

## 3. 场景资源作用域（核心机制）

实现位置：

| 文件 | 职责 |
| --- | --- |
| `src/assets/bundles.ts` | `expandBundleIds()` 依赖闭包、`persistentBundleIds()` 常驻包、`collectAssets()` 扁平资源 |
| `src/resource/scope.ts` | `planRelease()` 纯函数：算「切场景后该删哪些 bundle/资源 key」 |
| `src/resource/asset-service.ts` | 串行加载、已加载账本、`releaseExcept()` 真正删除纹理/音频/JSON |
| `src/resource/scene-resources.ts` | 场景门禁 `loadSceneResources()` + 目标场景 `create` 后回收 |
| `src/app/director.ts` | `enterModule()`：加载 → 切场景 → 回收 |
| `src/dev/stage-runner.ts` | 舞台预览走同一套门禁与回收 |

### 3.1 生命周期

```
enterModule(from, module)
  ├─ loadSceneResources(module.requires, { show:'always' })
  │    └─ AssetService.ensure(requires + 依赖闭包 + 常驻包)
  │         └─ LoaderScene 立即显示；加载完成后至少停留 520ms
  ├─ releaseSceneResourcesAfterCreate(target, module.requires)
  │    └─ 监听目标场景 CREATE（此时旧场景已 shutdown、GameObject 已销毁）
  ├─ from.scene.start(module.sceneKey, data)
  └─ 目标场景 CREATE 后 setTimeout(0)
       └─ AssetService.releaseExcept(module.requires)
            ├─ planRelease()：保留 requires 闭包 + 常驻包
            ├─ 删除非常驻 bundle 的 texture（先删引用该纹理的动画）
            └─ 删除非常驻 bundle 的 audio / json cache
```

为什么回收要等目标场景 `create`：

- 旧场景的 `SHUTDOWN` 早于新场景 `CREATE`；在 `CREATE` 里再让出一帧，旧 GameObject 已全部销毁，新场景的 `create()` 也已引用完自己的纹理；
- 新场景需要的 bundle 仍在 keep 闭包里，不会被误删；
- 正在播放的 Sound 实例在 Phaser 内部持有 `audioBuffer`，删 cache 不会打断 BGM 交叉淡化。

### 3.2 依赖闭包与常驻包

- `requires: ['battle.ch01']` 自动包含 `battle.common`、`ch01.bgm`、`ui`、`core`；御膳房战斗走 `['battle.kitchen']`，闭包里带 `ch01.kitchen` 与 `ch01.chase`（追击曲）。两个战斗模块共用场景 key `battle-ch01`，但资源闭包不同，别合并。
- `core` / `ui` 标 `persistent: true`：每个加载批次自动带上，切场景时永不释放。
- 两个 bundle 共享同一个资源 key 时，只要还有一个 bundle 保留，该 key 就不删（`planRelease` 已处理）。
- 运行时用 Canvas 生成的 UI 纹理（`__avm.scrim.*`、`__avm.cine.vignette` 等）是引擎级装饰，按设计常驻，不进入 bundle 账本；它们不含文件资源，体积极小。

### 3.3 禁止跨场景预取

**不要在场景里预取下一个场景的 bundle。** 预取会让「点击开始」时缓存命中，加载页一闪而过甚至完全不出现，既违背「每次进入新场景都有加载页」，也让内存里常驻了玩家可能永远不会去的资源。所有跨场景资源都在门禁里加载。

### 3.4 验收/调试

浏览器控制台：

```js
__AVM__.assets.bundles()  // 当前排队的 bundle（含依赖闭包）
__AVM__.assets.keys()     // 当前 cache 里真实存在的资源 key
```

切换场景前后对比即可确认：进入寝室后只剩 `core/ui/ch.01/ch01.bgm`（以及 `ch01.char`），回到标题后章节包与共享 BGM 包都已释放。

舞台预览不新增一套资源表：`scene.<id>` / `battle.<id>` 的 `requires` 必须与 `GameModule.requires` 或战斗模块声明一致；`cg.<id>` 的帧 key 必须在 `requires` 的依赖闭包里。`stage-catalog` 单测会校验。预览启动同样走 `loadSceneResources()` 与 `releaseSceneResourcesAfterCreate()`。

## 4. 进度契约

UI 只认 `LoadState`（`src/assets/types.ts`）：

```ts
{
  phase: 'idle' | 'loading' | 'ready' | 'error',
  progress: 0..1,        // 按权重、批次内单调递增
  nextProgress: 0..1,    // 下一里程碑：当前游标任务完成时将到达的进度（loading 时 progress <= nextProgress <= 1；ready=1）
  milestoneSeq: number,  // 游标任务完成/失败换下一件时递增（加载页据此重置渐进计时）
  currentKey, currentLabel,
  loaded, total,         // 文件计数
  bytesLoaded, bytesTotal,
  startedAt, show, holdMs, error
}
```

- **进度 = Σ已完成权重 / Σ总权重**；不用 Phaser 的 `load.progress`（文件计数）。
- 权重 = `bytes / 1024`，钳制 [1, 4096]；BGM 与 1×1 图标不会同权。
- `total = 0` 时进度视为 1（资源全在缓存）；仍然会先发一次 `loading` 再发 `ready`，让 `show:'always'` 能亮起加载页。
- 同一批次内进度只增不减；失败重试不回退。
- 必填资源失败 → `phase = 'error'` 并 reject；可选资源失败 → 继续并记为降级。
- `holdMs` 由调用方指定：场景门禁默认 520ms，舞台预览显式 420ms。
- 里程碑游标由纯类 `MilestoneQueue`（`src/resource/plan.ts`）维护：`pending` 队列顺序决定游标；
  非游标资源（并行下载、乱序完成）完成只抬高 `progress` 与 `nextProgress`；游标资源完成/失败才推进游标并 `milestoneSeq++`。
  权重口径不变（仍为 Σ已完成 / Σ总权重），`progress` 与 `nextProgress` 均来自同一实现。

### 4.1 加载页进度条渐进动效契约（`src/resource/progress-motion.ts`）

- 加载页显示值不是直接抄 `progress`，而由纯数值模型 `ProgressMotion` 驱动：
  - 任务进行中：`T(t) = progress + (nextProgress - progress) × A(age)`，其中
    `A(age) = age / (age + PROGRESS_APPROACH_TAU_MS)`（τ = 900ms）。
    `A(0)=0` 严格递增、任意有限时间 `< 1`：进度条持续朝下一里程碑增长，时间再长也只是无限接近、绝不提前到达。
  - 任务完成（`progress` 变化 / `milestoneSeq` 推进 / `ready`）：不硬跳；从事件瞬间的显示值出发，
    在 `PROGRESS_CATCH_UP_MS = 180ms` 内按 ease-out（`1-(1-x)^3`）快速追上并越过旧里程碑。
  - 同一批次内显示值只增不减（`max(旧显示值, 新目标)`）；可选资源失败跳过游标时保持平台不回退。
  - `ready` 后快速涨到 1（100%）；缓存全命中批次（起始 `progress=1`）从 0 在 180ms 内快进到 1。
  - `error` 返回真实 `progress`（停止渐进）；`reduced`（系统减弱动效 / 游戏内「动效：减弱」）不经模型，直接显示真实进度。
  - 百分比文字与填充条同源：`floor(shown × 100)`，`loading` 阶段封顶 99，只有 `ready` 且显示值到 1 才显示 100%。
  - 状态回调先把 `loading`/`ready` 喂给 `observe()`（含 `show:'never'` 静默批次），中途 `revealLoading()` 亮页即按已流逝时间落位；
    备用态（`beginStandby` 的 0.12 呼吸占位）期间逐帧推进不覆盖占位。
  - 不改变 `showNow / scheduleHide / hideNow` 时序：最短可见 520ms、ready 后 120ms 宽限、淡出 200ms；
    180ms 快进在宽限 + 淡出内涨满 100%。

## 5. 加载页策略

| 场景 | 行为 |
| --- | --- |
| 冷启动 | 进入标题前显示；加载 `core + ui + title` |
| 任意场景切换 | **总是显示**；`show:'always'`，同步亮起遮罩，最短 520ms，淡出 200ms |
| 缓存全命中 | 仍然显示 520ms，作为场景转场，不闪进目标画面 |
| 舞台预览 | 总是显示，最短 420ms |
| 取消显示 | 只有未来明确的资源预热才允许 `show:'never'`；当前无调用方 |
| 失败 | 立即显示错误文案，不自动隐藏 |

加载页是常驻的 `LoaderScene`，用 Phaser 原生 Rectangle/Graphics/Text 绘制，**不依赖任何待加载资源**；否则「加载字体/图集才能显示加载条」会变成死锁。

## 6. 硬规则

1. 场景 `create()` 里禁止 `this.load`；新增资源必须登记 bundle。
2. 进入任何内容场景前必须走 `enterModule()` / `launchStage()`；禁止绕过门禁直接 `scene.start()`。
3. 每个 `GameModule.requires` 必须覆盖该场景用到的所有资源 key；新增场景先补 `requires` 再写视图。
4. 只有 `core` / `ui` 允许 `persistent: true`；章节/剧情/战斗资源一律随场景回收。
5. 禁止跨场景预取（`prefetch` 已移除）；加载页必须真实反映本次进入所需的资源。
6. 资源回收只由 `AssetService.releaseExcept()` 负责；场景/UI 不要手工 `textures.remove()` 或 `cache.audio.remove()`。
7. 回收后重新进入同一场景必须能重新加载；新场景的 `create()` 不能假设上一个场景的资源还在。
8. 加载页三档保留：`always`（内容场景）、`auto`（预留）、`never`（预留）；内容场景只准用 `always`。
9. 防闪烁：`always` 同步显示、最短 520ms、完成后再停留 120ms 才淡出；`auto` 延迟 120ms。
10. 同一时刻只跑一个加载批次；`ensure()` / `releaseExcept()` 共用一条队列。
11. 弱网/省流量：加载页照常显示；不做静默预取。
12. 必填资源失败必须阻断并可重试；可选资源必须有占位。
13. 舞台预览与正常进入共用同一套门禁与回收；预览同样禁止 `this.load`。

> 以后若要接入「下一章空闲预取」，必须先改掉 `releaseExcept` 的淘汰口径，并在文档里重新定义加载页何时显示；不要偷偷恢复 `prefetch()`。

## 7. 失败与降级

- 单文件失败：Phaser 的 `loaderror` 记录 key；批次继续。
- 批次完成时：`requiredFailures()` 非空 → `error` + reject（加载页显示错误，不自动隐藏）。
- 可选失败：保留占位（目前是空纹理/静音），下次 `ensure` 仍会重试。
- 断网恢复：监听 `online` 后重新 `ensure` 即可（M1 在错误页提供按钮）。

## 8. 命名与格式

| 类别 | 规范 |
| --- | --- |
| 图像 | 2× 设计；WebP（含 alpha）优先，PNG 回退；单边 ≤ 2048；小图打图集，留 1px extrude + 2px padding。全屏过场图用 1080×1920（1.5× 设计）优先保证显存；标题梦境图同为 1080×1920，首版保留 720×1280，1440×2560 原稿仅保存在 assets-src/title |
| 音频 | BGM 60–120s 可循环，-16 LUFS；**战斗胜利短曲 20–30s 是例外**（《小赢一把》28.0s）；SFX ≤ 2s；MP3 128k（BGM）/96k（SFX）。≤ 50ms 的连续触发音（逐字提示音）用 22.05kHz / 16bit 单声道 WAV，避免 MP3 编码前导静音拖拍 |
| 字体 | WOFF2 子集；首屏前 `document.fonts.ready` 等待。现状：方舟像素字体 12px 比例版子集 `public/fonts/ark-pixel-12px.woff2`（OFL-1.1，家族名 `"Ark Pixel 12px"`，见 §2.1） |
| 数据 | JSON UTF-8 无 BOM |
| 体积 | 清单与 catalog 记录 bytes/hash/mtime |

## 9. 新资源接入清单

- [ ] `bundles.ts` 新增 AssetDef（key 唯一）
- [ ] 文件放到 `public/assets/...`
- [ ] `pnpm assets:scan`
- [ ] `pnpm assets:check`
- [ ] 目标场景的 `GameModule.requires` / 舞台条目的 `requires` 覆盖新 key（依赖闭包自动展开，不用手写依赖）
- [ ] 场景通过 `enterModule` 进入，不直接 `this.load`
- [ ] 如果需要新场景：同步登记 `scene-keys.ts`、`main.ts`、`stage-catalog.ts`
- [ ] 预算未超；可选资源标了 `required: false`
- [ ] 在 `ASSET-CREDITS.md` 登记来源
- [ ] 验收：`__AVM__.assets.bundles()` 在进入/离开场景后符合预期


### C05 存档地图缩略图

`core` 常驻两张 96×96 WebP，标题和场景内三槽共用，按 `module` 查 `SAVE_THUMB_KEYS`。从现有探索地图裁切，坐标为左、上、右、下，右下不含。用 Pillow LANCZOS 缩至 96×96，WebP quality 94。无新生成美术，沿用原图来源。

| key | `assets/img/core/` 文件 | `assets/img/map/ch01/` 原图 | 裁切框 | 字节 |
| --- | --- | --- | --- | ---: |
| `img.ui.save.dorm` | `save_dorm.webp` | `dorm_q.png` | (90,162,954,1026) | 4542 |
| `img.ui.save.kitchen` | `save_kitchen.webp` | `kitchen.webp` | (192,1536,1104,2448) | 4074 |


### D03 御膳房探索底图（2026-12-15）

`ch01.kitchen` 沿用 `assets/img/map/ch01/kitchen.webp`，1536×3072，48 px/格，2× 显示。Pillow 从仓内 28 个原贴片实例与石材合成，WebP q88 从 692058 B 增至 893146 B，增量 201088 B。原包超预算问题仍在。无新增键、纹理或动态光层。C05 存档缩略图沿用此前裁片，战场地板仍独立合成。复现见 [探索底图](DESIGN-KITCHEN-MAP.md#8-探索底图d032026-12-15)。

### D05b 角色档案（2026-12-15）

`RPG_UI_ASSET_KEYS.profile.zhouQuan` → `img.ui.profile.zhou_quan` → `assets/img/ui/avatar/zhou_profile.webp`，`core` 常驻可选图片，448×560 RGBA，57,974 字节。在角色档案原 224×280 设计框等比显示。角色未配图或纹理不可用时回落 `avatarKey`。原头像与 `ch01.portraits` 对话贴图不变。生成与裁切见 `ASSET-CREDITS.md` D05b。装饰仅用 Compose 和 Phaser Graphics，不新增纹理文件。

### D08 御膳房失败插画（2026-12-15）

`KITCHEN_FAILURE_KEYS` 的 `img.ui.card.fail.*` 对应 `assets/img/ui/ch01/kitchen/fail_<小写原因或发现者>.webp`。`ch01.kitchen` 新增 12 张可选 720×360 RGBA 插画，共 481388 B，解码为 RGBA8 约 11.87 MiB。包内文件合计 20948822 B，仍超过既有 14336 KiB 预算，未上调预算。返回标题随章节释放。常驻包无新增文件。预览和专图缺失时用 `UI_CARD_KEYS.kitchenFail`，两者均缺时保留固定教学区和失败文字操作。来源见 [D08 分镜](ASSET-CREDITS.md#d08-御膳房失败分镜2026-12-15)。

### C06 慈宁宫宫苑美术（2026-12-19 美化版：Seedream 5.5 切片 + Pillow 合成）

来源：Seedream 5.5 2048² 的 B/C 切片（A 仅底排 5 块材质作本地参考、不入库且生成器不读；任务与口径见 `docs/ASSET-CREDITS.md` §33）经 `tools/slice-cining-materials.py` → `tools/compose-cining-map.py` 合成；`tools/cining_art.py` 仍程序画地砖/墙檐/水面。现行非纯 Pillow：8 块底图、**1 张南池倒影**、4 帧红绸、10 张立物贴图（`CINING_MAP_STANDEES` 2026-12-20 邮件 259 后实摆 84 处/10 种）、1 张石狮转向图集（见 §34），lotus/petals 烘入底图。半截檐 `eave`（2026-12-19）、残碑 `stele`（2026-12-20 邮件 258）、东院白石栏板/望柱 `rail`/`post`（2026-12-20 邮件 259）与**北池两态树倒影**（2026-12-20 邮件 260 第 2 条）已按用户实机反馈从运行时删除。`tools/compose-cining-battle.py` 仍生成本地战斗地板。

**地图坐标**：48×72 格，96 设计 px/格；源图 48 px/格，游戏内整数 2× 显示 NEAREST。8 块分块 24×18 格 → 每块 **1152×864**（单边 < 2048 手机纹理上限），世界坐标 `(col×96, row×96)`。

> 下表为**首版历史清单**（字节/条数为旧值，现行以 `bundles.ts`/`catalog.gen.json` 为准；首版记录另见 `docs/ASSET-CREDITS.md` §30）。

| key | `assets/img/map/ch01/cining/` | 尺寸（RGBA） | 字节 | 用途 |
| --- | --- | --- | ---: | --- |
| `img.map.ch01.cining.terrain0..7` | `terrain-0..7.webp` | 1152×864 ×8 | 192252 / 189656 / 137672 / 135058 / 175324 / 154530 / 173928 / 158452 | 正交底图：青灰宫砖/旧暖砖/花径/台基/廊下/草土/水面/朱墙金琉璃檐/断桥残桩/花池/牡丹/假山/石灯/水岸（半截檐、残碑、东院白石栏/望柱立物已于 2026-12-19/20 删除） |
| `img.map.ch01.cining.koi0..3` | `koi/koi-swim-{0..3}.webp` | 3072×176 ×4 | 162680 / 152512 / 167796 / 138266 | 断桥池锦鲤游动：24 帧横排 sprite strip（单帧 128×176，90ms/帧循环 ≈2.16s），红白/橙金/三色/墨鲤；MiniMax-H3 5s 俯视游动（4 个 sequence job）→ 绿幕抠像 24 帧 → `tools/build-cining-koi-anim.py`（整条统一缩放、调色、q92）。**替代已整套删除的南池树倒影 `reflection.webp`** |
| `img.map.ch01.cining.silk0..3` | `silk-0..3.webp` | 36×34 ×4 | 442 / 426 / 442 / 454 | 同一截打两个结的红绸摆尾 4 帧（420ms/帧；减弱动效停第 0 帧）。锚点只剩西花树 / 东枯枝两处（`CINING_MAP_SILK_ANCHORS`） |
| `img.ui.save.cining` | `assets/img/core/save_cining.webp` | 96×96 | 3210 | `core` 常驻存档缩略图（`SAVE_THUMB_KEYS.ch01Cining`）；取全图最大水面为中心 26 格正方形 LANCZOS 缩至 96×96，WebP q94 |
| `img.battle.ch01.cining_court` | `assets/img/battle/ch01/cining_court.webp` | 720×1280 RGB | 38424 | 庭院战斗舞台（`battle.cining`，`required:false`）；中央 x∈[80,640] y∈[380,940] 硬净空，上空宫墙金檐月洞、下空台阶牡丹假山；无人物/点位圈/文字。生成 `tools/compose-cining-battle.py` |

- **机关美化（2026-12-20，`ch01.cining` 新增 3 张）**：Seedream 5.5 原生 Alpha 2048² 源图（job 与提示词见 `docs/ASSET-CREDITS.md` §42）经 `tools/build-cining-puzzle-assets.py` 裁边/等比缩放/q92 WebP 落盘；`CiningBridgeVisual` 与 `CiningBridgeSeatVisual` 显示这些入库贴图（旧的运行期拉伸石面与 60px 小图标/椭圆石台已删除）。

| key | `assets/img/map/ch01/cining/` | 尺寸（RGBA） | 字节 | 用途 |
| --- | --- | --- | ---: | --- |
| `img.map.ch01.cining.puzzle.bridge` | `puzzle/bridge.webp` | 1344×576 | 168744 | 两座半桥共用：汉白玉石桥俯视图（7×3 格设计 672×288 的 2×，铺满整格；端头用 `straighten_ends()` 逐行拉直成垂直边、正好落在池塘边线，运行期 `setDisplaySize(length, deckH)` 无搭接；确定性调色 GRADE）。见 ASSET-CREDITS §42 |
| `img.map.ch01.cining.puzzle.bellSeat` | `puzzle/bell-seat.webp` | 400×512 | 70044 | 东桥座立物：六角汉白玉须弥座 + 朱漆描金钟架 + 青铜鎏金古钟（显示 165×129 设计 px，底座下沿 at.y+0.36 格） |
| `img.map.ch01.cining.puzzle.stoneSeat` | `puzzle/stone-seat.webp` | 504×448 | 71946 | 西桥座立物：同款须弥座 + 八瓣石雕莲花按压机关（显示 102×115 设计 px，底座下沿 at.y+0.30 格） |

- **历史条目已删（2026-12-20 邮件 260 第 2 条）**：`img.map.ch01.cining.reflectionNorthHalf` / `reflectionNorthWhole`（`reflection-north-half.webp` / `reflection-north-whole.webp`，432×288）整条移除，不再生成/登记/发布。原因：北庭没有实体海棠，水面不应出现树倒影；对应 `CINING_MAP_NORTH_REFLECTION`、`tree.north`、北池红绸倒影锚点与 `CiningGarden` 的 half/whole 切换一并删除。现行 2 株实体海棠、2 处红绸、仅 1 张南池倒影，说明/对照图见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §9；狮谜反馈仍由 `lionsSolved` 通知、通水/门音效与北拱门承担。 随后同日傍晚，南池（断桥池）的 `img.map.ch01.cining.reflection` / `reflection.webp`（912×528，73,702 B）也整套删除（用户：「这个池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」）；`CiningGarden` 的倒影层/生成脚本/manifest 字段一并移除，断桥池改由 4 张锦鲤游动 strip 承担池中生气，**现无任何树倒影贴图**。
- （首版历史）探索包原 15 张图共 1,445,892 字节（约 1.38 MiB），预算 12 MiB；美化版新增立物等，现行清单/预算以 `bundles.ts` 与 `catalog.gen.json` 为准。战斗包 `battle.cining` 依赖 `battle.kitchen`，含 1 张可选底图，预算 2 MiB。`core` 增加 1 张 96×96 缩略图（约 3.2 KB）。
- **运行时（美化版，2026-12-20 邮件 260-B 后）**：底图 `LAYERS.background`，水纹/落瓣 `props+1`，**仅南池倒影 `props+2`**，两处实体树红绸在树层 `ciningPropDepth(y)+1`（兜底 `props+6`）；立物 `ciningPropDepth(y)`（与角色同表，白雾三态由 `cining-garden-reveal` 收敛）；未探索剪影 `fog+1`；详见 `docs/RENDER-LAYERS.md`。北池不再有倒影对象。
- **石狮（C4 机关）**：`img.map.ch01.cining.lionTurn` → `assets/img/map/ch01/cining/lion-turn.webp`，1408×1056＝8×6×176²（48 帧，脚底 166），534,302 B；独立图集不烘底图，北起顺时针四向/连转、近身显形与减弱动效见 `docs/ASSET-CREDITS.md` §34。
- **视觉复审后的当前清单（2026-12-19 晚，追加删除半截檐后）**：底图 `terrain-0..7.webp` 为 341814 / 340718 / 247540 / 253256 / 317030 / 272696 / 294580 / 271172 B；立物 57 处/13 类（芦苇只在水内 8、草格高花 5 与无花坛支撑的大花 4 移除、半截檐 4 全删）；机关石材改为暖汉白玉 / 青石，莲座、水槽、门框为程序绘制；`standees/eave.webp`、keys/bundles 对应项与源切片 `eave.png` 已删，资源 key 409→408。说明与对照图见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md)。
- **当前包体（磁盘实测，视觉复审后）**：`ch01.cining` 29 张共 3,253,150 B（约 3.10 MiB），预算 12 MiB；`battle.cining` 1 张可选底图 38,424 B，预算 2 MiB；`core` 存档缩略图 96×96 3,926 B。
- **邮件 259 后的当前清单（2026-12-20 东院白石栏/望柱删除后）**：8 块底图字节为 341670 / 340780 / 247540 / 253256 / 317030 / 272696 / 294580 / 271302 B（相对上一提交仅 `terrain-7.webp` 变化：271172→271302 B，去掉原石栏地面投影）；立物 84 处/10 类（`rail`/`post` 已从 `keys.ts`/`bundles.ts`/`catalog.gen.json`/发布贴图与生成物删除）。`ch01.cining` 26 张共 3,208,398 B（约 3.06 MiB），预算 12 MiB；`battle.cining` 1 张可选底图 38,424 B，预算 2 MiB。资源 key 408→406。说明与对照图见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §8。
- **邮件 260-B 后的当前清单（2026-12-20 北池倒影整套删除后）**：`ch01.cining` 24 张共 3,131,992 B（约 2.987 MiB，预算 12 MiB；较 259 后少的 2 张正是 `reflection-north-half.webp` 31,188 B 与 `reflection-north-whole.webp` 45,218 B）；重跑 compose 后 8 块地形、南池 `reflection.webp`、4 帧红绸、10 张立物、石狮图集与 96×96 存档缩略图 sha256 全部未变，只 `src/world/cining-map.gen.ts` 少了北池导出与 tree.north。`battle.kitchen` 因新增 4 条太监/金吾卫攻击帧变为 15 个直接资源共 2,127,266 B（≈2.03 MiB，预算 3072 KB 未超）；`battle.cining` 仍只直接登记 1 张可选底图 38,424 B（预算 2 MiB），经 dependsOn 拿到同套攻击帧。catalog 资源键 408 条（406 - 2 北池 + 4 攻击帧）。说明与对照图见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §9、[ASSET-CREDITS.md](ASSET-CREDITS.md) §15.6.1/§39。

- **邮件 261 后的当前清单（2026-12-20 花坛土面程序纹理后）**：8 块底图字节为 346496 / 343950 / 244808 / 250320 / 325752 / 275778 / 312500 / 292892 B（只换土面纹理，尺寸仍 1152×864）；`ch01.cining` 24 张共 3,185,634 B（约 3.04 MiB，预算 12 MiB；较 260-B +53,642 B），`core/save_cining.webp` 3974 B；`reflection.webp`、4 帧红绸、10 张立物、石狮图集、`cining-map.gen.ts` 内容不变，资源 key 仍 408 条，立物 84 处 / 10 类。说明与对照图见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §10、[ASSET-CREDITS.md](ASSET-CREDITS.md) §40。
- **2026-12-20 最新清单（两桥/桥座美化 → 桥端拉直 → 南池倒影换锦鲤游动）**：`ch01.cining` 30 张共 4,043,920 B（约 3.86 MiB，预算 12 MiB）：8 底图 + 4 红绸 + 10 立物 + 石狮图集 + 3 机关（桥 168,744 / 铜铃 70,044 / 石莲 71,946，均调色）+ 4 锦鲤游动 strip（162,680 / 152,512 / 167,796 / 138,266）；`reflection.webp` 已删。资源键 412→415（−1 倒影 +4 锦鲤），catalog 421→424 文件。桥为 1344×576（`straighten_ends()` 端头拉直、无搭接，见 `tools/build-cining-puzzle-assets.py`）；锦鲤为 24 帧 3072×176（`tools/build-cining-koi-anim.py`，`CINING_KOI_ANIM`：128×176 单帧 / 90ms）；调色 `grade_image()` / `GRADE`。两座桥仍走 `LAYERS.props+3` 容器（未升起沉 34px/alpha 0.22），桥座接地影/光晕/立物为 `LAYERS.props+2..4`（低于白雾与角色层），只有摇铃的瞬时声纹画在 `LAYERS.effects`，不影响遮挡与判定。护栏 `test/cining-puzzle-art-assets.test.ts`；说明与前后对照/动态 GIF 见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §11。

- **邮件 268 后的当前清单（2026-12-20 荷叶拆层 + 半透明水面罩层，零付费生成）**：`ch01.cining` **34 张共 4,085,862 B**（约 3.90 MiB，预算 12 MiB）：30 张既有（8 底图 + 4 红绸 + 10 立物 + 石狮图集 + 3 机关 + 4 锦鲤 strip）+ **4 张水面装饰层 `img.map.ch01.cining.waterDeco2..5`**（`water-deco-2..5.webp`，1152×864 RGBA 透明底，7,956 / 10,130 / 19,392 / 19,392 B，合计 56,870 B；由既有 `lotus.png` 切片在 `tools/compose-cining-map.py` 烘成独立 deco 层，不新增 AI 生成）。8 块 `terrain-0..7.webp` 当前字节：346,496 / 343,950 / 242,892 / 241,202 / 319,008 / 278,628 / 312,500 / 292,892 B（`terrain-2..5` 去掉烘焙荷叶后变化，其余 4 块不变；总 2,377,568 B）；`core/save_cining.webp` 3,982 B；`catalog.gen.json` 427 文件、bundle 419 key / 419 URL。运行期层级唯一真值 `src/world/cining-water.ts`：锦鲤 102 < 半透明水面罩层 102.2（`#4c7b74` alpha 0.30，按 `CINING_MAP_WATER_RECTS` 3 池同铺）< 荷叶装饰层 102.4 < C4 桥面 103 < 白雾 500 < 角色/立物（芦苇 1289–1577）。护栏 `test/cining-water-occlusion.test.ts`；说明/对照/GIF/像素证据见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §13、[ASSET-CREDITS.md](ASSET-CREDITS.md) §44、`.evidence/email/268/`。

- **2026-12-19 接入宫苑探索曲**：新增 `ch01.outdoor` 单曲包（`audio.bgm.ch01_outdoor`，`public/assets/audio/bgm/ch01_outdoor.mp3`，2,785,152 B ≈ 2.66 MiB，预算 3 MiB）；原始文件 `assets-src/audio/ch01_outdoor_source.mp3`（4,273,686 B，候选 B）。`ch01Cining` 与舞台 `scene.ch01.cining` 的 `requires` 增补 `ch01.outdoor`；`ch01.cining` 的 29 图清单未变。`ch01.stealth` 仍含御膳房原曲《梁上君子》，慈宁宫因潜行素材仍会带上旧曲，但绑定与播放的是新曲——后续若拆 `ch01.stealth` 时记得到时再瘦身。
- `src/audio/cining-sound.ts` 用 Web Audio 合成机关短音（石榫/铜铃/接水）。**2026-12-20 邮件 uid=262 起**：`CiningGarden` 不再启动或停止合成环境床（原 `startAmbience/stopAmbience` 调用已删，用户要求去掉「雾气噪声」）；环境床 API 保留给其它场景复用。慈宁宫探索的 BGM 为 `ch01Outdoor`（`ch01.outdoor` 单曲包，见上），脚步归 C2，机关短音仍由 `cining-puzzles` 调 `ciningSfx`。
- **复现/验收**：`python3 tools/slice-cining-materials.py` → `python3 tools/compose-cining-map.py`（约 6–10 s）→ `python3 tools/compose-cining-battle.py` → `pnpm assets:scan` → `pnpm assets:check`。专测见 `test/cining-garden*.test.ts` 与 `test/cining-visual-coherence.test.ts`；美化版前后实测见 `.evidence/cining-polish/garden/`（`capture-evidence.mjs`、`evidence-report.json`、`before/after/`）；视觉复审前后实测见 `.evidence/cining-visual-review/`。

## 2026-12-21 邮件 uid=275（慈宁宫开幕 / 御膳房补台词）

- 新增立绘 key **`img.char.portrait.eunuch`**，登记进 **`ch01.portraits`** bundle，label「太监 · 半身立绘（慈宁宫开幕专属）」。**2026-12-21 用户要求「太监立绘请重新生成」后**，url 从旧金殿侍卫图改指新专属文件 `assets/img/character/ch01/portrait_eunuch.png`（720×900 RGBA 原生透明底，616,363 B，内容 615×887、左右透明边 52/53px、四角 alpha=0；由游戏素材大师 Seedream 5.5 原生 Alpha 生成，job `imxxc738v0f749d` 2 张取第 2 张，经 `tools/make-eunuch-portrait.py` 裁切，见 `docs/ASSET-CREDITS.md` §46）。金殿侍卫原图 `assets/img/character/palace/portrait_shiwei.png` 未改动、继续由金殿使用。`pnpm assets:scan` catalog 428→429 文件；`ch01.portraits` 预算 7168 KB 仍可容纳（约 7.18 MB）。
- `src/app/modules.ts` 的 `ch01Cining.requires` 与 `src/dev/stage-catalog.ts` 的 `scene.ch01.cining.requires` 增补 **`ch01.portraits`**（周全平常立绘 + 太监立绘）；`ch01.kitchen` 早已在慈宁宫 requires 内，老麦/太监的八方向站走素材复用其中 `KITCHEN_CAST.oldMai` / `KITCHEN_CAST.eunuch`，无新图片/音频 key。脚本 `src/story/ch01-cining-opening.ts` 只引用既有 `audio.ch01.kitchen.transform` 与场景既有脚步音效。
- 御膳房 `src/story/ch01-kitchen.ts` 的 `takedown-talk` 末尾追加老肯/老麦 2 句台词，无资源变化。`pnpm assets:scan`/`pnpm assets:check` 结果见 `.evidence/email/275/check.log`。

## 2026-12-29 坤宁宫（第一章第四节，0.1.127）新增资源

- 新增 bundle：`ch01.kunning`（budgetKB 12288，dependsOn `ch01.char`、`ch01.kitchen`）与 `battle.kunning`（budgetKB 8192，dependsOn `battle.kitchen`）；`ch01.portraits` 增 `img.char.portrait.jiangfei`；`core` 增 `img.ui.save.kunning`（96×96 webp）；`ch01.bgm` 依赖下由 `battle.kunning` 使用 `audio.bgm.ch01_kunning_boss`（BGM 添加在 `src/audio/bgm-tracks.ts` 的 `ch01KunningBoss`，`ch01Kunning` 探索曲仍绑 `ch01Outdoor`）。`src/app/modules.ts` 的 `ch01Kunning` requires `ch01.outdoor`、`ch01.portraits` 等；`battleKunning` 复用 `battle.kitchen` 的太监/金吾卫素材。
- `ch01.kunning` 直接资源：底图 `img.map.ch01.kunning.terrain0..19`（20×768×864 webp，合计约 3.74 MB）+ 立物 `img.map.ch01.kunning.standee.{rockery,flowerbed,stele,hedge,lantern,edict-pile,tree-bloom,tree-bare}`（**8 张** RGBA webp，均为游戏素材大师 Seedream 5.5 原生透明生成，源尺寸分别为 144×140 / 144×92 / 96×140 / 144×46 / 44×92 / 144×94 / 144×188 / 144×188，合计 62,876 B；**`stall` 与独立 `draft-box` 已删除**，废稿匣复用 `ch01.kitchen` 依赖里的 `img.ui.ch01.kitchen.chest.closed`）+ `img.map.ch01.kunning.clue`（`edict_clue.png` 640×800）+ 蒋妃 8 向静态 `img.char.kunning.jiangfei.{down,up,left,right,down_left,down_right,up_left,up_right}`（320×400 PNG）+ 8 向行走 `walk_*`（18 帧×224×400 WebP，`KUNNING_WALK_FRAME`）+ 帧条 `img.char.kunning.jiangfei.attack_fengxiu` / `cast_yizhi`（12 帧×340×400 WebP，hitFrame 3/4，originX 0.71/0.50，55ms）+ 头像 `img.char.battle.head_jiangfei`（128×128）+ 4 条 SFX（`kunning_water_chime / heart_form / barrier_shatter / gate_open`）。
- `battle.kunning` 直接资源：战斗舞台 `img.battle.kunning.stage`（`kunning_court.webp` 720×1280，182,512 B）。蒋妃战斗八向/帧条/头像按 `BATTLE_ASSET_KEYS.jiangfei` 分组登记，`BATTLE_JIANGFEI_ART`（displayScale 0.458、figureHeight 371、shadowWidth 104；原 Q 版美术；2026-12-30 写实重生成与 0.549 档试调均已整套回退）；`battle-ch01-scene.ts` 缺图时回退金吾卫占位。
- **2026-12-29 返工后清单**：`pnpm assets:scan` 506 文件 → `pnpm assets:check` 499 key / 499 URL 通过（仅剩历史 unreferenced `cining/silk-2.webp`）；8 张新立物合计 62,876 B（替换原 10 张程序绘制 webp，删除 `standees/stall.webp` / `standees/draft-box.webp` 与对应 key/bundle 条目），`tools/kunning_art.py` 只剩 `K` 配色表、`tools/compose-kunning-map.py` 只读 `standees/*.webp` 与 `public/assets/img/ui/ch01/kitchen/chest_closed.png`、不再生成任何立物。生成脚本 `tools/make-jiangfei-portrait.py`、`tools/kunning-assets/*.py`、`tools/compose-kunning-map.py`；来源/job/降级记录见 `docs/ASSET-CREDITS.md` §51（蒋妃等）与 §52（8 张立物；11 次生成 jobId 见该节表）、`assets-src/kunning/jiangfei-manifest.json`、`assets-src/kunning/standees/README.md`、`.evidence/kunning-props/report.json`。
- 存档缩略图：`img.ui.save.kunning` → `public/assets/img/core/save_kunning.webp`（96×96，约 2.7 KB，由坤宁宫全景预览裁切）。


## 2026-12-30 坤宁宫全面优化资源变更（四狮引泉 / 慈宁宫立物复用 / 全屏闪回 CG）

- **模块与舞台依赖**：`ch01Kunning.requires`（`src/app/modules.ts`）与舞台 `scene.ch01.kunning.requires` 增补 **`ch01.cining`**（慈宁宫 bundle）。因此坤宁宫可直接复用慈宁宫 `lion-turn` 48 帧石狮图集（`img.map.ch01.cining.lionTurn`）、锦鲤 4 张 strip（`img.map.ch01.cining.koi0..3`）、以及 `CiningPuzzles`/`CiningGarden` 机关贴图（`CINING_PUZZLE_TEXTURES` 本地 canvas 烘焙，非 catalog 键）与石座立物；慈宁宫立物复用不复制 webp、不重复入 `ch01.kunning`。
- **`ch01.kunning` 立物清单更新**：移除旧直接资源键 `standee.{rockery, flowerbed, hedge, lantern, treeBloom, treeBare}`（对应 `public/assets/img/map/ch01/kunning/standees/` 下 6 张旧 webp 已删除；假山/圆润绿篱/石宫灯/海棠花树/枯枝树/芦苇/牡丹/玉簪改为引用 `img.map.ch01.cining.standee.*` 键，运行时经 `ch01.cining` 提供）。保留 `stele`（宫规残碑，仅少量使用）、`edictPile`（新 AI 废谕纸堆，136×124? 见下表精确源尺寸 144×94）与 `draftBox`（经 `ch01.kitchen` 复用 `chest_closed.png`）。新增 3 个坤宁宫专属立物 key 与 1 个水面莲簇 key：
  - `img.map.ch01.kunning.standee.flowerpot` → `assets/img/map/ch01/kunning/standees/flowerpot.webp`（136×124 RGBA，12,230 B）
  - `img.map.ch01.kunning.standee.censer` → `assets/img/map/ch01/kunning/standees/censer.webp`（144×150 RGBA，10,796 B）
  - `img.map.ch01.kunning.standee.crane` → `assets/img/map/ch01/kunning/standees/crane.webp`（112×152 RGBA，7,514 B）
  - `img.map.ch01.kunning.lotusCluster` → `assets/img/map/ch01/kunning/lotus-cluster.webp`（160×160 正俯视荷叶莲花簇 RGBA，11,528 B；贴在水面上层，非碰撞立物）
  - 更新覆盖：`edict-pile.webp`（144×94 RGBA，7,208 B）、`edict_clue.png`（`img.kunning.edict_clue` 键不变，640×800 RGB PNG，669,075 B，四狮引泉朱笔图样）。
- **新增全屏闪回 CG 键（进 `ch01.kunning` bundle）**：
  - `img.cg.ch01.kunning.flashbackA`（`KUNNING_ASSET_KEYS.cg.flashbackA`）→ `assets/img/cg/ch01/kunning_flashback_a.webp`（1080×1920 RGB WebP，210,132 B）
  - `img.cg.ch01.kunning.flashbackB`（`KUNNING_ASSET_KEYS.cg.flashbackB`）→ `assets/img/cg/ch01/kunning_flashback_b.webp`（1080×1920 RGB WebP，221,904 B）
  用于 3-B `edictPile-5` / `edictPile-6` 的 `DialogueLine.cg`（自动收半身立绘；配 `CgOverlay` 播放，跳过/结束必须 `hide`）。
- 说明：四狮引泉 SFX 仍复用原 `audio.sfx.kunning_heart_form` 文件与 key（标签已改为「坤宁宫 · 泉脉贯通」，音频内容不改）。蒋妃八向/行走/技能帧条/头像键不变、由同头身比重生成覆盖（见 ASSET-CREDITS §54 与本节后续更新）。

## 2026-12-30 坤宁宫二次审图资源变更（0.1.131 / versionCode 132）

- 删除 `img.map.ch01.kunning.standee.stele`：`ch01.kunning` bundle 项、`KUNNING_ASSET_KEYS.map.standees.stele` 与 `public/assets/img/map/ch01/kunning/standees/stele.webp` 一并删除；`KUNNING_ASSET_KEYS.map.standees.draftBox` 同步删除（不再把宝箱贴图当立物）。
- 坤宁宫 5 处废稿堆改用 `img.map.ch01.kunning.standee.edict-pile`（`edict-pile.webp`，w/h 144×94）；22 个真宝箱仍复用 `ch01.kitchen` 依赖的 `img.ui.ch01.kitchen.chest.closed/open`。
- 重新生成 `img.map.ch01.kunning.terrain0..19`（20 块，合计约 2,422 KB）；`KUNNING_MAP_STANDEES` 72 件（13 种）。资源键总数 499→498（`pnpm assets:check` 498 key / 498 URL，仅剩历史未引用 `cining/silk-2.webp`）。
- 本轮无新增 AI 素材、无新 key/bundle 条目、无新增计费；数据来源与镜头证据见 `docs/KUNNING-IMPLEMENTATION.md` §14 与 `docs/ASSET-CREDITS.md` §55。


## 2026-12-30 坤宁宫 UX 修复轮资源变更（0.1.132 / versionCode 133）

- **`ch01.portraits` 新增 4 个立绘差分 key（蒋妃原生 Alpha 720×900 RGBA，详见 `docs/ASSET-CREDITS.md` §56.1）**：
  - `img.char.portrait.jiangfei_frown`（`PORTRAIT_ASSET_KEYS.jiangfeiEmotions.frown`）→ `assets/img/character/ch01/portrait_jiangfei_frown.png`（720×900 RGBA，775,041 B）
  - `img.char.portrait.jiangfei_shocked`（`.shocked`）→ `assets/img/character/ch01/portrait_jiangfei_shocked.png`（720×900 RGBA，775,450 B）
  - `img.char.portrait.jiangfei_awkward`（`.awkward`）→ `assets/img/character/ch01/portrait_jiangfei_awkward.png`（720×900 RGBA，775,963 B）
  - `img.char.portrait.jiangfei_happy`（`.happy`）→ `assets/img/character/ch01/portrait_jiangfei_happy.png`（720×900 RGBA，775,392 B）
  - `ch01.portraits` `budgetKB` 由 10000 调整为 **10752**（容纳新增 4 张立绘）；场景内不允许 `this.load.*`，全部由 `enterModule` / `launchStage` 按 bundle 声明加载。
- **覆盖重出（key 与尺寸不变）**：`img.kunning.edict_clue`（`edict_clue.png` 640×800 RGB，678,629 B，新四狮相向入池朱线图）；`img.map.ch01.kunning.terrain0..19`（20 块底图重烘焙：底座探针碰撞、圆月门、落地宫灯、金瓦瓦垄与宝相花匾额、端柱与墙帽修正）。
- 本轮 `pnpm assets:scan` 502 key / `pnpm assets:check` 502 key、502 URL 通过（仅剩历史既有未引用提示 `cining/silk-2.webp`，不新增未引用资产）。


## 2026-12-31 坤宁宫美术修改计划 · 批次 C 资源变更（立物尺度 + 石凳 / 井栏）

- **`ch01.kunning` 新增 2 个立物 key（游戏素材大师 Seedream 5.5 原生透明，详见 `docs/ASSET-CREDITS.md` §57）**：
  - `img.map.ch01.kunning.standee.stoneBench`（`KUNNING_ASSET_KEYS.map.standees.stoneBench`）→ `assets/img/map/ch01/kunning/standees/stone-bench.webp`（320×146 RGBA，14,044 B；运行时显示 160×73）
  - `img.map.ch01.kunning.standee.well`（`KUNNING_ASSET_KEYS.map.standees.well`）→ `assets/img/map/ch01/kunning/standees/well.webp`（256×200 RGBA，18,902 B；运行时显示 128×100）
  - 两张均为同一批 AI raw 的二次收敛版（首版 384×176 / 288×224 → 显示 192×88 / 144×112，主会话拍板再收一档；未重新生成、未新增计费）。
  - 两张都是「源图 = 2× 设计显示尺寸」；`bundles.ts` 的 `ch01.kunning` 增 2 项（`required: false`，label「坤宁宫立物 · 汉白玉石条凳 / 八角石井栏」，tags `['map','kunning','standee']`）。既有 4 张坤宁宫立物 webp 一个字节未改。
- **立物显示尺寸收敛（`KUNNING_PROPS`，源图不变）**：`censer` 288×300→160×167（2 件）、`crane` 224×304→120×163（2 件）、`flowerpot` 272×248→160×146（10 件）；
  `KUNNING_PROPS` 72 → 75 件 / 13 → 15 种（新增 `stone-bench` 2 + `well` 1，追加在末尾，既有 `KUNNING_PAPER_PILES.propIndex` 不变）。
- **底图与探针**：`tools/compose-kunning-map.py` 的 `STANDEE_SOURCES` / `STANDEE_KEY` / `BASE_PROBE_SPEC` 增补 `stone-bench`（0.80/0.45/1）与 `well`（0.90/0.40/1）；
  重跑后 `KUNNING_MAP_STANDEES` 75 件、接地底座探针 87 格（石凳/井栏各 1 格）、可走格 2390。`test/kunning-map.test.ts` 与
  `test/kunning-airwall-regression.test.ts` 的契约立物名表与探针数（87 / 75）同步更新，安全断言未放宽。


## 2026-12-31 坤宁宫绿篱返工资源变更（正俯视绿篱 + 有机体不描边）

- **`ch01.kunning` 新增 1 个立物 key（游戏素材大师 Seedream 5.5 原生透明，详见 `docs/ASSET-CREDITS.md` §58）**：
  - `img.map.ch01.kunning.standee.hedge`（`KUNNING_ASSET_KEYS.map.standees.hedge` 改指它，不再复用慈宁宫 `hedgeH`）
    → `assets/img/map/ch01/kunning/standees/hedge.webp`（384×192 RGBA，41,796 B；运行时显示 192×96 = 2×1 格）。
  - `bundles.ts` 的 `ch01.kunning` 增 1 项（`required: false`，label「坤宁宫立物 · 正俯视绿篱（2×1 格）」，tags `['map','kunning','standee']`）。
  - 本轮 AI 真实计费 4 张（v1 两张未采用、v2 两张采用 `img-01`）；慈宁宫 `cining/standees/hedge-h.webp` 未改动、仍由 `ch01.cining` 提供。
- **立物数据**：`KUNNING_PROPS` 的 8 丛 `hedge` 显示尺寸 296×144 → 192×96，并新增可选 `offsetX`（±48 设计 px，贴图居中到 2 格底座的中线）；
  立物总数不变（75 件 / 15 种），接地底座探针 87 格、可走 2390 不变；`tools/compose-kunning-map.py` 新增 `prop_anchor_x_src()`。
- **描边**：`FieldGardenStandeeOutlineDef` 新增可选 `skipNames`；`KUNNING_STANDEE_OUTLINE` 跳过 `hedge / tree-bloom / tree-bare / peony / peony-white / hosta / reeds`。
- `pnpm assets:scan` 512 文件 → `pnpm assets:check` 505 key / 505 URL 通过（仅剩历史既有未引用提示 `cining/silk-2.webp`）。

## 2026-12-31 Q 版主角行走帧肤色校准资源变更（邮件 uid=290）

- 无新增 key / bundle / 文件，仅覆盖重出 16 个行走成品（尺寸、帧数、格式、alpha 不变）：
  `assets/img/character/ch01/q/zhou_q_walk_<8 向>.webp`（仍 3360×400×20，WebP q92，310–385KB）
  与 `assets/img/character/ch01/q/crouch/zhou_crouch_walk_<8 向>.png`（仍 1920×400×8，无损 PNG，374–564KB）。
- 调色工具 `tools/calibrate-zhou-walk-skin.py`；改前原件备份 `assets-src/character/ch01/q/skin-tone/originals/`，
  manifest `assets-src/character/ch01/q/skin-tone/manifest.json`；`pnpm assets:scan` 后 `catalog.gen.json` 同步最新字节数。
- 详见 `docs/ASSET-CREDITS.md` §59、`docs/ART-STYLE.md` §10、护栏 `test/zhou-walk-skin-tone.test.ts`。

## 2026-12-31 蒋妃 8 向行走素材重生成资源变更（端正步态 v2，用户对话任务）

- 无新增 key / bundle / 文件，仅覆盖重出 8 个行走 sheet：`assets/img/character/kunning/jiangfei/walk_{down,up,left,right,down_left,down_right,up_left,up_right}.webp`（仍 4032×400 = 18 帧×224×400，WebP q92，共 3,540,850 B；`KUNNING_WALK_FRAME`、8 向站立静态图、探索/战斗代码不变）。
- 来源：游戏素材大师 sprite 项目 `pmy8qfxxe036485` 新生成 8 段视频（7 向直接采用；`up_right` 新视频漂成侧脸未采用，改取新 `up_left` 逐帧镜像，与静态 `jiangfei_up_right.png` 同源）；抽帧工具 `tools/kunning-assets/build_walk_sheets.py`（`--mirror-map "up_right=up_left"`），质检 `tools/kunning-assets/check_jiangfei_walk.py`，护栏 `test/kunning-jiangfei-walk.test.ts`。
- 清单 `assets-src/kunning/jiangfei-manifest.json` 同步新 `videoTaskId`/sha256/cycle/quality；raw mp4（约 180MB）留本机 `assets-src/kunning/jiangfei/raw/`，已 gitignore 不入库。
- `pnpm assets:scan` 512 文件 → `pnpm assets:check` 505 key / 505 URL 通过（仅剩历史既有未引用提示 `cining/silk-2.webp`）；详见 `docs/ASSET-CREDITS.md` §61、`docs/KUNNING-IMPLEMENTATION.md` §22。


### 2026-12-31 蒋妃行走头顶裁切修复（0.1.144，资源变更）

- 仅覆盖重出 8 个行走 sheet：`assets/img/character/kunning/jiangfei/walk_*.webp`（规格不变 4032×400 / 18×224×400 / WebP q92；8 个共 3,557,318 B，比裁切版 3,540,850 B 略大因补回头顶）。无新增 key/bundle/文件；`src/assets/catalog.gen.json` 已 `pnpm assets:scan` 同步；manifest walk 段 sha256/bytes/topRowOpaqueMax 已更新。

## 2027-01-01 坤宁宫跪迎八向静帧资源变更（邮件 uid=297）

- 新增 16 个 image key（`ch01.kunning` bundle）：`img.char.kunning.kneel_guard_{down,up,left,right,down_left,down_right,up_left,up_right}`、`img.char.kunning.kneel_eunuch_{同上}` → `assets/img/character/kunning/kneel/{guard,eunuch}_<dir>.png`，每张 224×400 RGBA（底边 394 / 水平中心 112，共约 1.2MB）。
- `src/assets/keys.ts` 新增 `KUNNING_KNEEL_CAST` / `kneelKeyFor(kind, dir)`；`src/assets/bundles.ts` 的 `ch01.kunning` 登记 16 项；`pnpm assets:scan` 512→528 文件更新 `src/assets/catalog.gen.json`；`pnpm assets:check` 521 key/521 URL 通过。
- 来源：游戏素材大师 image（`imycg7wuh104ddc` / `imycg7wuq6cde1d`）+ sprite turn（`pmycgat59be4e92` / `pmycgat5j991f28`），清单 `assets-src/kunning/kneel/manifest.json`，raw 中间产物留本机（gitignore）。详见 `docs/ASSET-CREDITS.md` §62、`docs/KUNNING-IMPLEMENTATION.md` §24.3。
