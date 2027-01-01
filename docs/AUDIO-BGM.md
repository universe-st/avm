# BGM 绑定与从头播放

> 状态：有效 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

> 目的：**每个内容场景的音乐都由显式声明决定**（曲子 / 静音 / 明确沿用），不允许「没登记就悄悄继承上一首」；
> **进入场景时该场景的曲目从 0 开始、整首循环到尾**；场景内 cue 可续播；运行时能改绑。

## 1. 三层职责

| 文件 | 职责 | 依赖 |
| --- | --- | --- |
| `src/audio/bgm-tracks.ts` | 曲目表、场景绑定表、三态解析（`resolveSceneTrack`）、改绑表合成（`withSceneBinding`） | 无（纯数据，可 Node 单测） |
| `src/audio/bgm-plan.ts` | 绑定 → 播放器动作（`start` / `continue` / `resume` / `silence` / `hold`）的纯判定 | 无（可 Node 单测） |
| `src/audio/bgm-manager.ts` | 执行：建实例、入场重头、场景内续播、交叉淡化、音量记账、运行时改绑、解锁补播 | Phaser |

场景只做两件事：`create()` 里 `bgmManager.enterScene(this)`；剧情/阶段切曲用 `bgmManager.play(id)`（cue）或 `bgmManager.applySceneBinding()`（回到场景绑定）。**战斗场景例外：开场卡期间不提前起战斗曲（沿用上一场景 BGM），`intro` 关闭/`skip=1` 后才 `enterScene` 从 0 起播。**

## 2. 绑定三态

```ts
type SceneBinding =
  | { kind: 'track'; id: BgmId }  // 这个场景有自己的曲子，切过去
  | { kind: 'silence' }           // 明确静音：当前曲目淡出
  | { kind: 'hold' };             // 明确沿用当前曲目，不打断
```

写绑定表用 `sceneTrack('ch01Dorm')` / `SCENE_SILENT` / `SCENE_HOLD`。

- 绑定表类型是 `Record<ContentSceneKey, SceneBinding>`：往 `CONTENT_SCENE_KEYS` 加场景却忘了登记，`pnpm typecheck` 直接报错。
- `test/bgm.test.ts` 再兜一层：`missingSceneBindings()` 必须为空、表里不能有内容场景之外的多余 key、每个 `track` 的音频 key 必须真的在 **该场景 requires 闭包** 里（防止「表里登记了、场景没加载」的静音 bug）。

## 3. 当前绑定表

| 场景 key | 绑定 | 理由 |
| --- | --- | --- |
| `title` | 《潜入》`title` | 标题曲 |
| `prologue` | 《星夜梦境》`prologue` | 开幕剧情曲 |
| `placeholder` | 静音 | 资源门禁占位页，明确收尾 |
| `ch01-opening` | 沿用（hold） | 开场 CG 自带同轨环境声，且可能在标题页单点预览；沿用当前曲目，正常流程里是开幕曲的尾巴 |
| `ch01-dorm` | 《午后小憩》`ch01Dorm` | 寝室日常 |
| `ch01-kitchen` | 《梁上君子》`ch01Kitchen` | 2026-11-29 起的潜入曲（**106 BPM、欢快但鬼祟**：低音拨弦走句 + 短促断奏 + 留白；v3 频谱重心 917 Hz）。资源在 **`ch01.stealth`**（只有御膳房加载）；旧绑定《危机来临》仅保留给回忆段 |
| `ch01-cining` | 《梁上君子 · 变调》`ch01Outdoor` | 2026-12-19 用户选定候选 B 后接入的宫苑室外探索曲（约 107.7 BPM、174.0s、−16.0 LUFS；拨弦走句/琵琶断奏/木鱼保留，五声上翻纯五度到 D 宫，加古筝、云锣/磬、隔院笛声与宫苑混响，见 §3.0.4）。资源在 **`ch01.outdoor`** 单曲小包；追击仍走场景内 cue `ch01KitchenChase` |
| `ch01-palace` | 《小皇帝的早朝》`ch01Palace` | 前半是荒诞早朝（诙谐宫廷古风）；太监裂皮那一刻由剧本 cue 硬切《清除协议》，随后第一场矿工战沿用《清除协议》（开场卡关闭后从 0 起播，见 §3.0.7） |
| `battle-ch01` | 《刺王杀驾》`ch01Battle` | 御膳房 / 慈宁宫遭遇战与沙盒的默认战斗曲：**开场卡期间不起播，intro 关闭/跳过开场后从 0 开始**，两场之间不续播。例外全走入口 cue / `play`：第一场矿工战 → 《清除协议》（§3.0.7），被追击进入 → 《梁上君子 · 追击》（§3.0.1），胜利 → 《小赢一把》（§3.0.2），战败 → 《驱逐》（§3.0.3） |
| `cg-stage` | 沿用（hold） | 调试用 CG 查看器，不要打断当前曲目 |
| `battle-sandbox` | 沿用（hold） | 调试用战斗沙盒 |

### 3.0.1 御膳房的追击曲（场景内 cue，不是绑定）

`phase === 'explore'` 且**有怪进入 chase** 时 `bgmManager.play('ch01KitchenChase')` 切到《梁上君子 · 追击》
（120 BPM、弦乐 tremolo + 急梆子 + 低频心跳，54.8s 循环）；追击结束 **1.2s 后** `applySceneBinding()` 切回潜入曲。
两首曲子同响度（−16 LUFS），交叉淡化不跳。**不要**把追击曲写进 `SCENE_BGM`——它是一次场景内状态 cue，
写进绑定会让读档/重进也从头放追击曲。

**2026-12-12 起它也是「被追击进入战斗」的战斗曲**（邮件 uid=257）：「追击态进战斗」= 被追到
（`enemy.caught`）或主动打「!」的怪（`resolveEngagement().reason === 'chase'`），御膳房把这件事写进
`encounter.chase` → `BattleSetup.chase`，战斗场景在 `startBattleBgm()` 里用**入口 cue**：

```ts
bgmManager.enterScene(this, this.setup.chase === true ? sceneTrack('ch01KitchenChase') : undefined);
```

入口 cue 只覆盖这一次进入，**不写 `SCENE_BGM`、不 `bindScene`**（写绑定会让读档/重进战斗都顶着追击曲，
并把跨场景解析污染成「战斗一律追击曲」）。「?」态/正面主动攻击不算追击进战斗，仍是《刺王杀驾》。
资源在 **`ch01.chase`**（只装这一首的小包）：`ch01Kitchen` 与 `battleKitchen` 的 `requires` 都依赖它——
原来它躺在 `ch01.stealth` 里，而战斗模块不依赖那个包，实机会静音。

### 3.0.2 战斗胜利曲《小赢一把》（场景内 cue，不是绑定）

战斗场景在**判定胜利的那一刻** `bgmManager.play('ch01Victory')`：战斗曲淡出、胜利曲进去（fadeIn 220ms），
随后才弹结算面板；旧的 `audio.sfx.battle_victory` 号角不再播放（和新曲叠在一起会双响）。
资源在 **`battle.common`**（各场战斗（金殿/御膳房/慈宁宫/坤宁宫）+ 多怪沙盒都加载），不在 `ch01.bgm`——胜利曲只有战斗场景需要。

- 曲子：**28.0s、-16.3 LUFS / TP -5.0 dBFS、MP3 128 kbps / 44.1 kHz 立体声**；首尾 0.25s/0.4s 淡化，`loop:true`。
- **不是场景绑定**：不要写进 `SCENE_BGM`，否则读档/重进战斗也会从头放胜利曲。
- **回御膳房后不能还在响**：厨房场景 `create()` 的 `bgmManager.enterScene(this)` 按 `ch01Kitchen` 绑定从 0 起播，
  胜利曲随旧场景交叉淡出销毁。验收读 `__avmBgm.snapshot().currentId`：结算时 `ch01Victory`、回厨房 `ch01Kitchen`。
- 白盒护栏：`test/battle-victory-wiring.test.ts`（源码级「播新曲 / 不叠 SFX / 回厨房换曲」）。

### 3.0.3 战斗失败曲《驱逐》（场景内 cue，不是绑定）

战斗场景在**判定战败的那一刻** `bgmManager.play('ch01Defeat')`：战斗曲淡出（fadeOut 500ms）、
失败曲进来（fadeIn 320ms），随后才弹失败结算卡（倒地演出 160–520ms 已覆盖，预览 `phase=defeat` 同样起播）。
用户口径（2026-12-12 邮件 uid=257）：「失败结算也生成一个失败音乐，名为《驱逐》，电子乐风格，绝境中带着希望。」

- 曲子：**52.0s、−16.1 LUFS / TP −5.1 dBTP、MP3 128 kbps / 44.1 kHz 立体声、833,036 B**；可循环。
  出处（任务 / Suno 模型 / 截取区间 / 提示词）见 `docs/ASSET-CREDITS.md` §24。
- 资源在 **`battle.common`**（各场战斗（金殿/御膳房/慈宁宫/坤宁宫）+ 多怪沙盒都加载），不是 `ch01.bgm`——它只有战斗场景需要。
- **不是场景绑定**：不要写进 `SCENE_BGM`，否则读档/重进战斗也会从头放失败曲。
- **回御膳房/重开/回标题后不能还在响**：与胜利曲同一条路径——下一个场景 `create()` 的
  `enterScene` 按自己的绑定从 0 起播，失败曲随旧场景交叉淡出销毁。
  验收读 `__avmBgm.snapshot().currentId`：失败结算时 `ch01Defeat`，回厨房 `ch01Kitchen`、重开战斗 `ch01Battle`。
- 只起一次：场景用 `defeatBgmStarted` 闩住（`animateDefeat` 与 `showDefeatOverlay` 两条路径都会提前调）。
- 白盒护栏：`test/battle-defeat-wiring.test.ts`（曲目/闭包/不写绑定/只起一次）。

### 3.0.4 宫苑室外探索曲《梁上君子 · 变调》（场景绑定）

2026-12-19 用户选定候选 B 后接入：慈宁宫（`ch01-cining`）与权力之梦后续室外地图的探索 bed，
是御膳房《梁上君子》的姊妹曲——保留拨弦八分走句、琵琶短促断奏与木鱼/梆子脚步；五声骨架从
G–A–B–D–E（G 宫）上翻纯五度到 D–E–F♯–A–B（D 宫），加古筝刮奏、云锣/磬一两记长尾与隔院笛声，
露天宫苑的开阔混响代替厨房的干近声场。完整 174.0s 不裁，−16.0 LUFS / TP −2.7 dBFS。
出处、prompt 与实测见 `docs/ASSET-CREDITS.md` §36。

- 绑定：`SCENE_BGM[ch01Cining] = sceneTrack('ch01Outdoor')`；御膳房仍是 `ch01Kitchen`。
  **不要把原曲写回慈宁宫**，也不要把 `ch01KitchenChase` 写进绑定（它只是场景内 cue）。
  权力之梦后续室外地图沿用 `ch01Outdoor` 这一绑定。
- 资源：**`ch01.outdoor`**（只装这一首的 2.66 MB 小包），`ch01Cining` 与舞台
  `scene.ch01.cining` 的 `requires` 都带上它；`ch01.bgm` / `ch01.stealth` 不重复登记。
- 读档/检查点：`kitchen.done` 与 `cining.explore` 的继续目的地都是慈宁宫，解析出的曲目是
  `ch01Outdoor`（`test/bgm.test.ts` 的检查点表已更新）。
- 回归：`test/bgm.test.ts`（绑定/唯一 bundle/闭包）、`test/cining-flow.test.ts`（模块与舞台闭包）。

### 3.0.5 慈宁宫去掉「雾气噪声」（2026-12-20 邮件 uid=262）

用户原话（邮件标题「avm-音频修改」）：「慈宁宫的雾气噪声去掉。」

- 判断：指 `CiningGarden` 构造时启动的露天环境床——`ciningSfx.startAmbience(scene, { level: 0.55 })`，
  由 `CiningSoundGraph.startBed` 用白噪声缓冲 + 带通/LFO 合成「风过树叶」的持续底噪。它是慈宁宫里
  唯一常驻的噪声床（石子/水/铜铃都是瞬态机关短音，BGM 是 `ch01Outdoor`）。
- 改法：`CiningGarden` **不再启动也不再停止**环境床（不 import `cining-sound`、不调 `startAmbience /
  setAmbienceLevel / stopAmbience`）。场景反复进出、销毁都不会留残留循环；`docs/CINING-ACCEPTANCE.md` 里
  旧验收记录的「庭院环境声」按本条作废。
- 保留：宫苑 BGM `ch01Outdoor`（`SCENE_BGM[ch01Cining] = sceneTrack('ch01Outdoor')`）与机关短音
  `stoneTenon` / `bronzeBell` / `waterIntake`（`cining-puzzles` 调 `ciningSfx`）不变。
- `src/audio/cining-sound.ts` 的环境床合成能力（`startAmbience` / `startBed` 等）**保留**给其它场景复用，
  单测继续覆盖「复用宿主 context / 不叠第二张床 / stop 断开 / shutdown 收尾」；
  但生产代码里不再有任何 `ciningSfx.startAmbience` 调用点。
- 护栏：`test/cining-garden.test.ts`（源码无环境床引用）、`test/cining-garden-north.test.ts`
  （构造 / update / destroy 都不调用环境床）、`test/cining-sound.test.ts`（环境床 API 保留 +
  生产代码零调用点）。

### 3.0.6 宝箱开启 / 石狮转动音效（2026-12-20 邮件 uid=263）

用户原话：「宝箱打开时、石狮子转动时应该有音效。」

- **宝箱**：`ciningSfx.chestOpen({ volume: 0.5 })`（`CiningSoundEngine` / `CiningSoundGraph.chestOpen`）由共享 `ChestView.playOpen()` 在打开瞬间调一次——御膳房 15 箱与慈宁宫 20 箱同源；在 `reduced` 短路之前调用，**减弱动效仍播**、只跳视觉位移；`settings.muted` / `sfx=0` 时引擎直接返回 false（不建节点、不记录 trace、不占节流）。合成层：盖板弹开带通噪声 + 下滑正弦托底 + 锁扣窄带噪声 + 三颗上行清亮音（880 / 1174.66 / 1568Hz，轻八度泛音），不新增资源、不新建 AudioContext、仍接 `masterMuteNode`。
- **石狮**：`CiningPuzzles.onLion()` 仍在 `rotateTo(...)` 同一拍调 `play('stoneTurn')` → `ciningSfx.stoneTenon({ aligned, volume })`（`aligned = rate >= 0.8`）。旧版仅在代码上接通但三段全低频（58–260Hz）在手机外放几乎不可闻；本次 `stoneTenon` 增补石磨扫频（1150→520Hz）与 430/520Hz 撞击层、对位加 780Hz 清响，`onLion` 音量 0.36/0.5→0.46/0.6。不改机关判定 / 存档 / 提示。
- 节流：`stone` 与 `chest` 是两个独立 slot（各 90ms），互不抢占也不与铃 / 水共用 slot；DEV 后门 `__avmCiningSfx.last` 分别是 `chest` / `stone` / `stone-aligned`。
- 护栏：`test/cining-sound.test.ts`（chestOpen 节点数 / 静音 / 独立节流 / DEV trace；石榫增强源数与 onLion 音量接线）、`test/chest-presentation.test.ts`（`ChestView.playOpen` 触发一次、含 reduced；两关源码接线且无 `!reduced` 音效闸门）、`test/cining-chest-world.test.ts`（慈宁宫减弱动效 ctx 仍触发）。

### 3.0.7 第一场矿工战《清除协议》（入口 cue，2026-12-28）

用户 2026-12-28 原话：「选A，并且用作第一场和矿工战斗的bgm。」——选定重做的《清除协议》候选 A，并用在第一场 `battle.ch01.first`（梦域 · 金殿，矿工·清除单元）。

- 曲子：**123.2s、−16.0 LUFS / TP −3.7 dBFS、MP3 128 kbps / 48 kHz 立体声、1,971,840 B**；首 10 ms 淡入、尾 1.5 s 淡出，`loop:true`。金殿过场太监裂皮那一拍仍由剧本 `play('ch01Dream', { hard: true })` 硬切进入；出处 / 提示词 / 母带见 `docs/ASSET-CREDITS.md` §47。
- 入口 cue：`battleEntryBgmId(setup)`（`src/battle/bgm.ts`）是唯一判定——`setup.id === 'battle.ch01.first'` → `ch01Dream`；`setup.chase === true` → `ch01KitchenChase`；其余 `undefined`（走 `SCENE_BGM[battleCh01] = ch01Battle`《刺王杀驾》）。`startBattleBgm()` 把返回 id 用 `sceneTrack()` 包成入口 cue 传给 `enterScene`，**不写 `SCENE_BGM`、不 `bindScene`**；开场卡期间不起播，卡关闭 / 跳过开场后才从 0 起《清除协议》（预览 `phase=mid|defeat` 同理）。
- 流程：金殿过场《小皇帝的早朝》→ 裂皮硬切《清除协议》→ 战斗开场卡（继续播）→ 卡关闭后从 0 起《清除协议》→ 战败切《驱逐》（§3.0.3）。验收读 `__avmBgm.snapshot().currentId`：第一场 `ch01Dream`，御膳房 / 慈宁宫 / 坤宁宫（非 Boss）默认 `ch01Battle`，被追击进战斗 `ch01KitchenChase`，蒋妃 Boss 用 `ch01KunningBoss`。
- 护栏：`test/battle-entry-bgm.test.ts`（纯函数 + 场景绑定不动 + 资源闭包 + 源码接线）、`test/ch01-palace-audio.test.ts`（裂皮硬切 cue）、`test/battle-defeat-wiring.test.ts`（入口 cue 不 bindScene）；资源仍在 `ch01.bgm`（`audio.bgm.ch01_dream`）。

### 3.0.8 坤宁宫蒋妃 Boss 曲《小皇帝的心事》战斗重制（2026-12-31 邮件 uid=294）

用户原话：「《小皇帝的心事》应该是战斗曲，但是没有战斗的节奏感，请重新生成。」

- **现行曲子**（`ch01KunningBoss`，key/资源路径不变 `audio.bgm.ch01_kunning_boss` → `public/assets/audio/bgm/ch01_kunning_boss.mp3`）：
  **113.736s（105–125s 内）、128kbps CBR、48kHz 立体声、−16.3 LUFS、LRA 4.2 LU、TP −4.1 dBFS（≤ −1）、1,820,025 B**，
  sha256 `ff3ac43e921fa1b2…`；首 10 ms 淡入、尾 1.5 s 淡出，`loop:true`。
- **重制参数**：Suno `chirp-v6`、custom、instrumental；job `amybk5u1tded51b`、generation `gmybk5wij406239`，
  两首候选 A `song-82b54769-e717-4192-9985-759b43cf1367` / B `song-df334cab-d474-4dd1-8737-2ca64eee4c99`，选 **B**；
  `duration=115`、`style_weight=0.85`、`weirdness_constraint=0.25`、`is_max_mode=true`；
  negative_tags：`vocals, choir, spoken word, slow, waltz, romantic ballad, soft, ambient drone, sad, calm, lo-fi`。
  完整 prompt/tags/候选指标见 `docs/ASSET-CREDITS.md` §60 与 `assets-src/kunning/jiangfei-manifest.json` 的 `bgm`（现行）/`bgm.v1`（旧版）。
- **方向**：152 BPM、4/4 古风 Boss 战斗曲——大鼓/堂鼓/战鼓 + 电子鼓点推进、低音合成器与 ostinato bass、
  紧张弦乐/琵琶轮指/古筝扫弦 riff、唢呐/铜管/笛子主题号角动机；保留《小皇帝的早朝》《小皇帝的心事》的宫廷五声骨架
  与俏皮机灵气质，但不再圆舞曲、不轻飘；段落为蓄势 intro → 爆发主题 → 循环收尾。
- **客观对比（旧圆舞曲版 → 战斗重制版）**：BPM 104.0（3/4）→ **152.0**（4/4）；节拍自相关 0.601 → **0.707**；
  低频鼓（30–150Hz）包络锁相 104.5 BPM / 强度 0.296 → **152.0 BPM / 0.616**；30–120Hz 能量占比 9.45% → **24.94%**；
  2k–6k 高频占比 0.52% → **9.74%**；onset 密度 3.05/s → **4.29/s**；频谱质心 619 Hz → **834 Hz**；
  −16.4 → −16.3 LUFS，TP −2.5 → −4.1 dBFS；首 1s 电平 −17.1 → −21.0 dBFS（蓄势更轻）、尾 1s −44.5 → −46.1 dBFS，
  首尾静音 0.029/0.457s → 0.028/0.333s，可循环。证据 `.evidence/email/294/analysis_final.json` / `analysis_final.png` /
  `old_boss.mp3` / `new_boss.mp3`。
- **接线不变**：`battleEntryBgmId('battle.ch01.kunning.boss')==='ch01KunningBoss'`，仅 Boss 战入口 cue；
  Kunning 普通遭遇/突围仍返回 `undefined` → 场景绑定 `ch01Battle`；`ch01Kunning` 探索仍绑 `ch01Outdoor`；
  真 Chromium 预览 `__avmBgm.snapshot().currentId === 'ch01KunningBoss'`、资源 key `audio.bgm.ch01_kunning_boss`。
- **旧版存档**：v1 圆舞曲源保留为 `assets-src/audio/ch01_kunning_boss_source_v1_waltz.mp3` /
  `ch01_kunning_boss_source_v1_waltz_raw.m4a`；现行源 `assets-src/audio/ch01_kunning_boss_source.mp3` /
  `ch01_kunning_boss_source_raw.m4a` 为新版 B 候选。后期脚本 `tools/kunning-assets/process_audio.py bgm` 已同步新源。
  这几份源母带体积较大（4.6MB / 2.0MB / 4.6MB / 2.1MB），只留本机 `assets-src/audio/`，已由 `.gitignore` 忽略不入库；成品 `public/assets/audio/bgm/ch01_kunning_boss.mp3` 正常入库。

### 3.1 寝室开场的特例

寝室「睡觉戏」要求**只有呼噜声、不播 BGM**（`CH01-ACCEPTANCE.md` 的截图口径），但 `dorm.explore / dorm.after / ch01.complete` 三个检查点又要求进场景立刻有寝室曲。
所以寝室 `create()` 传入口 cue：

```ts
bgmManager.enterScene(this, this.isOpening() ? SCENE_SILENT : undefined);
```

入口 cue 只覆盖**这一次**进入，不写改绑表；进探索时 `startExploreAudio()` 调 `applySceneBinding()` 回到表里的曲子。
**常规跨场景的音乐差异一律改 `SCENE_BGM`，不要滥用入口 cue。**

## 4. 进场景从头 / 场景内续播规则

用户口径（2026-11-22）：**每个场景的 BGM 进入场景时从 0 开始，整首循环到尾。**

- 场景 `create()` 里的 `enterScene` 传 `restart: true`：`track` 绑定即使与当前同曲也 `start` 新实例，旧实例直接 stop + destroy（不走淡出，避免同曲两轨叠响），进度从 0。
- **战斗开场卡例外**：`battle-ch01` 在 `create()` 时不调用 `enterScene`；开场卡期间沿用上一场景 BGM，`intro` 的 `onClose` / `skip=1` 路径才 `startBattleBgm()` → `enterScene` 从 0 起战斗曲，第一回合紧随其后。
- 场景内 `play` / `bindScene` / `applySceneBinding` 不传 `restart`：同曲 `continue` / `resume`，换曲 `start`。
- `hold` 场景（CG 预览 / 沙盒）沿用前曲；`silence` 淡出。

| 时机 | 当前状态 | 绑定 | 动作 | 实例 |
| --- | --- | --- | --- | --- |
| **进入场景** | 任意（含正在播 X） | X | `start` | 新建，**0** |
| 场景内 cue / 改绑 | 正在播 X | X | `continue` | 不变，进度连续 |
| 场景内 cue / 改绑 | 暂停的 X | X | `resume` | 不变，暂停点继续 |
| 场景内 cue / 改绑 | 实例已丢的 X | X | `start` | 新建 |
| 任意 | 正在播 X | Y | `start` | 新建 Y，X 淡出销毁 |
| 任意 | 任意 | 静音 / 沿用 | `silence` / `hold` | — |

`enterScene` 先 `attach` 新场景，把随旧场景 shutdown 一起失效的 tween 记账删掉；
同曲重播先掐旧实例；不同曲交叉淡化。淡出中的旧曲目如果宿主场景没了，会立刻 stop + destroy，不会卡在半音量继续循环。

## 5. 运行时改绑

```ts
import { bgmManager } from '../audio/bgm-manager';
import { sceneTrack } from '../audio/bgm-tracks';

// 某检查点之后寝室换曲：改的是「绑定」，不只是当前这一首
bgmManager.bindScene(SCENE_KEYS.ch01Dorm, sceneTrack('ch01Crisis'));

// 显式改回表里的默认值
bgmManager.clearSceneBinding(SCENE_KEYS.ch01Dorm);
```

- 改绑**立刻生效**（改的就是当前场景时直接切曲），并一直保留到 `clearSceneBinding()`；后续每次进入该场景都按改绑后的值解析。
- 只影响被改的场景；别的场景仍走 `SCENE_BGM`。
- 解析是纯函数：`resolveSceneTrack(sceneKey, overrides)` / `withSceneBinding(overrides, key, binding | null)`，可在 Node 单测。
- **剧情 cue 不要用改绑**：对话 `bgm` 字段、场景内的阶段切曲仍然用 `bgmManager.play(id)`；它只切当前曲目，不写表，所以不会把剧情切曲「打回默认值」。
- **对话 `bgm` 是状态型 cue**：它挂在台词上，但真正生效靠节点收尾的幂等归约（`reduceStateCues` → 场景 `flushStateCues()`），跳过与自然过完走同一条收尾；`applyLineCue()` 里不许切曲。分类与检查清单见 [对话 cue 契约](CUE-CONTRACT.md) 与 `AGENTS.md` §2 第 17 条。
- **需要「一帧翻脸」时用 `play(id, { hard: true })`**：旧曲不做淡出、当场掐掉，新曲 160ms 起来。
  例：金殿太监裂皮那一刻从《小皇帝的早朝》硬切《清除协议》——600ms 交叉淡化会把惊吓抹平。
  默认的 600–900ms 交叉淡化仍然适用于「换场/换幕」这类平滑过渡。
- 场景内换阶段、需要回到绑定曲（例如寝室睡觉戏结束进探索）用 `bgmManager.applySceneBinding()`，不要在场景里写死曲目 id，否则会把运行时改绑盖掉。

## 6. 资源：BGM 必须在场景的 requires 闭包里

音频 key 只是登记在 bundle 里还不够——切换场景后 `AssetService.releaseExcept()` 会释放不属于目标场景的资源，
`BgmManager.play()` 发现 `cache.audio` 不存在时只会 `console.warn` 并静音（不阻断流程），表现出来就是「场景没音乐」。

第一章的共享曲子都在 **`ch01.bgm`**（`audio.bgm.ch01_dorm` / `ch01_crisis` / `ch01_dream` / `ch01_palace` / `ch01_battle`，5 首实测约 9.2 MB）；
四个例外：
- 《梁上君子》（潜入曲）在 **`ch01.stealth`**（只有御膳房加载）；
- 《梁上君子 · 变调》（宫苑室外探索曲）在 **`ch01.outdoor`**（只装这一首的小包；慈宁宫与权力之梦后续室外地图共用，见 §3.0.4）；
- 《梁上君子 · 追击》在 **`ch01.chase`**（只装这一首的小包；御膳房探索与御膳房战斗都要用它，见 §3.0.1）；
- 胜利曲《小赢一把》与失败曲《驱逐》在 **`battle.common`**（只有战斗场景需要，见 §3.0.2 / §3.0.3）。

- `ch.01`、`battle.ch01` 通过 `dependsOn` 依赖它；
- `ch01Kitchen` / `ch01Palace` 的 `MODULES.requires` 和舞台目录的 `requires` 都显式带上它；
- 单测会遍历所有模块/舞台，断言「绑定的曲子在 requires 闭包里」。

新增一首 BGM：

1. `public/assets/audio/bgm/*.mp3` 放文件；
2. `bundles.ts` 的某个 bundle 加 `AssetDef`（`kind:'audio'`，建议 `required:false`）；
3. `bgm-tracks.ts` 的 `BGM_TRACKS` 加曲目；
4. `SCENE_BGM` 给场景写绑定；
5. 确认该场景的 `requires` 闭包含这首曲子；
6. `pnpm assets:scan && pnpm check`。

## 7. 新增内容场景的登记清单

- [ ] `src/app/scene-keys.ts` 的 `SCENE_KEYS` + `CONTENT_SCENE_KEYS`
- [ ] `SCENE_BGM` 写显式绑定（曲子 / `SCENE_SILENT` / `SCENE_HOLD`），漏了 typecheck 就红
- [ ] 场景 `create()` 里 `bgmManager.enterScene(this)`
- [ ] `modules.ts` / `stage-catalog.ts` 的 `requires` 带上绑定曲所在的 bundle
- [ ] `pnpm check`（含 `test/bgm.test.ts` 的完整性/requires 闭包断言）
- [ ] 实机看 `window.__avmBgm.snapshot()`

## 8. 调试与验收

DEV 构建暴露只读后门（`src/main.ts`）：

```js
__avmBgm.snapshot()
// { sceneKey, currentId, instanceId, isPlaying, isPaused, volume,
//   positionMs, durationMs, binding }

__avmBgm.instanceId()   // 每次进场景重播/换曲会变；场景内续播不变
__avmBgm.positionMs()   // 进场景后应从 0 开始；场景内 cue 后继续增长
__avmBgm.bindingOf('ch01-dorm')  // 某场景当前生效的绑定（含改绑）
```

验收口径：标题 →「继续游戏」进任一检查点后，`currentId` 必须是该场景的曲目、`audio.bgm.title` 不能再响；
**每次进场景 `positionMs` 应从 0 开始、`instanceId` 变化**；同一首跨场景（如各场战斗）不续播。`hold` 场景（CG 预览/沙盒）除外。
**战斗开场卡**：`introOpen=true` 时 `currentId` 不应是战斗曲；关闭 `intro` 后第一场矿工战 `currentId=ch01Dream`（§3.0.7）、御膳房 / 慈宁宫默认 `currentId=ch01Battle`，`positionMs≈0`，1 秒后约 1000ms。

## 9. 2026-12-25 音频精修（BGM 重切 / 循环接缝 / SFX 起音与响度 / 成功确认音）

> 可复现脚本 `tools/polish-audio.py`（`--check` 体检 / `--apply` 重写 / `--report` 导出前后指标）；
> 被覆盖的旧成品备份在 `assets-src/audio/polish-2026-12-25/`；完整前后读数见 `docs/ASSET-CREDITS.md` §47。

- **寝室 BGM《午后小憩》`ch01_dorm.mp3` 根因与修复**：旧成品（80.0s）实际是从
  `assets-src/audio/ch01/ch01_campus_source.m4a` 的 **12–80s** 截出来的（互相关 0.9999），后面
  **12.0s 是纯数字静音**，且首样本 0.437（无淡入）——每一圈结尾空场 12 秒再「咔」一声回到满音量。
  源文件 12–92s 全程有音乐；现在按文档原口径重切 **12–92s**，首 0.6s / 尾 0.8s 余弦淡化，
  线性增益到 **−16.5 LUFS / 峰值 −2.3 dBFS**（48kHz 立体声 128kbps，80.0s，1,281,069 B），
  首尾样本均为 0（`seam_jump=0`），`__avmBgm.snapshot().durationMs` 仍为 80000 且 `positionMs` 正常推进。
- **其余 11 首 BGM 已审无问题**：integrated loudness 实测 −15.1～−16.4 LUFS（与各自文档口径一致），
  首尾样本差 ≤0.0005（−66 dBFS 以下），尾静音 ≤1.4s 且有 0.35–2.2s 淡出——属于既有「loop:true 硬循环前收到静音」的
  house style，**不为追「无缝」去改它们的首尾淡化**（会破坏既有听感与文档口径）。
- **循环环境音 / 底噪**：
  - `ch01_ambience_day`（寝室，−21.0 LUFS，文档口径）与 `ch01_kitchen_ambience`（御膳房）都以
    `volume 0.22` 播放；后者实测 **−32.1 LUFS**（比寝室低 11.1 dB，实机几乎听不见）。现在御膳房环境音
    归一到 **−21.5 LUFS**（峰值 −1.8 dBFS），两者同增益下有效响度差 <0.6 dB；
  - 两者原本首尾各淡到静音（循环处 0.2–0.25s 空拍），改为**等功率尾部→头部交叉淡化**
    （400ms / 500ms），循环接缝跳变不超过信号自身自然相邻样本步进（0.93× / 0.27×）；
  - `ch01_dark_pressure` 10.55s 循环首样本 −0.1236、末样本 +0.0010（−18 dBFS 级咔哒），
    改 300ms 交叉淡化（10.25s）后接缝 0.0056（自然步进 0.36×）。节奏类循环
    `ch01_kitchen_heartbeat`（2.0s）与 `ch01_snore`（6.03s）首尾本就在静音区，**不改时长与节拍**。
- **SFX 起音 / 响度**：AI 生成与 `atrim` 批次普遍带 100–290ms 死静音头与截断尾。32 条统一裁到
  起音 ≤10ms、尾 ≤45ms、峰值 ≤−1.5 dBFS，离群者按 LUFS 实测补偿（门 −29.7→−22.3、门闩 −26.8→−21.6、
  命名确认 −21.1→−20.0、厨房脚步 A −23.0→−19.6 向 B 对齐）。稀疏瞬态（`palace_knock_head` 两次敲击）
  只看峰值不抬 RMS；`ch01_dark_grip` / `dark_release` 实测 −25.1 / −24.9 LUFS 相互一致，不改响度。
- **成功反馈缺口**：`game-menu.ts` 里技能升级成功、心图点亮成功（以及 `commitSave` 成功）此前
  `audioDirector.action('custom')` 把默认点击音吃掉后**没有任何声音**（失败却有 reject 点击）；现在三处统一
  `audioDirector.playConfirm()`（`UI_CONFIRM_KEY` = core 常驻的 `ch01_naming_confirm`，volume 0.62、rate 1.25），
  与任务完成音（rate 1.45）区分。实机钩取：技能升级 / 心图点亮 / 存档成功各触发一次
  `audio.sfx.ch01_naming_confirm`（volume 0.496 = 0.62×0.8，rate 1.25），且不再叠默认点击音。
- **已审无问题 / 不采纳**：背景音乐交叉淡化逻辑（`bgm-plan.ts` / `bgm-manager.ts`：入场重播、同曲续播、硬切、
  SHUTDOWN 清理、解锁补播）代码审计无缺陷；`cining-sound.ts` 的合成机关音（石榫/铜铃/接水/开箱）已有 24 条测试
  覆盖，不复改；`type_blip_*.wav` / `voice_blip_*.wav` 为 22.05kHz 16bit 短 WAV、起音 0ms，符合规范；
  `ch01_bubble_pop` 音量 0.18 为既有实机 tap 调校值，不动；`battle_victory` 为已被胜利曲取代的保留资源，不删。

## 2026-12-29 坤宁宫 BGM / SFX（0.1.127）

- 新增 Boss 曲 `ch01KunningBoss`《小皇帝的心事》（**v1 圆舞曲版，2026-12-31 邮件 uid=294 已重制为战斗版，现行规格见 §3.0.8**）：`audio.bgm.ch01_kunning_boss` → `public/assets/audio/bgm/ch01_kunning_boss.mp3`（113.952s，128kbps CBR，48kHz 立体声，−16.4 LUFS，TP −2.5 dBFS，LRA 3.9，1,823,481 B）；`battleEntryBgmId('battle.ch01.kunning.boss')='ch01KunningBoss'`，仅 `battle.ch01.kunning.boss` 使用；Kunning 普通遭遇与突围战仍用《刺王杀驾》`ch01Battle`（`battleEntryBgmId` 对 `battle.ch01.kunning*` 返回 undefined）；探索场景 `ch01Kunning` 仍绑 `ch01Outdoor`。来源：Suno 文本生成（job `amy8q9b4w07cc6c`，方向同《小皇帝的早朝》爱情喜剧变调；平台无音频 cover，非严格原曲变奏），两首候选 B 入选，详见 `docs/ASSET-CREDITS.md` §51。
- 新增 4 条 SFX（Seed-Audio 真实 take，无兜底；`ch01.kunning` bundle `required:false`）：`audio.sfx.kunning_water_chime`（1.368s，−25.0 LUFS）、`kunning_heart_form`（1.92s，−17.8 LUFS）、`kunning_barrier_shatter`（1.272s，−21.2 LUFS）、`kunning_gate_open`（1.92s，−21.0 LUFS），mono 24kHz 112kbps CBR。场景 `kunning-puzzles.ts` 用以转狮/水心成形/破膜/开门；`playSfx(scene,key,{volume,rate})` 带空 key 保护。
- 自动指标通过（ffprobe/loudness/峰值/首尾），**尚未人耳试听**。
