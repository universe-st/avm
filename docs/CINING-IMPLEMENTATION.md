# 慈宁宫落地清单

> 状态：记录（只追加） · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

依据 [皇城首区计划](PLAN-CINING-PALACE.md)。2026-12-19 开工，基线 `2edacc0`。按下表六个可验收的交付项执行，每项留截图、命令结果与改动清单，分别汇报。全部完成后另做独立复验。任务编号同时用作测试与截图索引。

| 编号 | 范围及责任边界 | 验收条件 |
| --- | --- | --- |
| C1 地图与路线 | 地图数据、通行变化、九个巡逻点、二十箱点位、路线单测 | 48×72，96 设计像素一格。西东任意顺序。每座桥只能从各自门后升起，单侧不能到北庭。逐格核查开关、巡逻与 20 箱可达性，留实测路线图 |
| C2 探索场景 | 地图展示、白雾、视锥、操作与 HUD、预览、御膳房正式交接 | 传膳门白闪后直接可走，无剧情。当前清楚、记忆浅雾、未知乳白。整墙和转身不漏光，屏幕地图同步。触屏与键鼠均可操作 |
| C3 潜入与战斗 | 场上敌人、识别物、AI、背刺善变、战斗与结算、返场 | 5 太监幻影、4 金吾卫。仅这两种对手；背刺太监·幻影不入战、10 秒伪装，背刺金吾卫进战·我方先手（2027-01-01 与坤宁宫统一，`backstabEntersBattle`），追击和先手沿用。胜败返场保留已清目标，预览隔离 |
| C4 机关与出口 | 身份门、重映、钥匙门、左右桥闩、四狮、北出口、机关视效 | 目标提前击败仍能重试，拾钥和打赢都能过关。四狮可以逐尊重转，按正确方向通水。出口只记完成，可折返，不进坤宁宫 |
| C5 宝箱与持续进度 | 宝箱与奖励、周目状态、继续、三槽读写、旧档、探索菜单 | 20 箱不妨碍通关。超量、重复、写失败无损失。离开、交战、重进、读档均保留本周目已确认状态。新周目清空，预览不写盘 |
| C6 宫苑表现 | 正交地景、分区、梦境碎片、海棠三态、庭院战斗背景、局部动效与声音、资源清单 | 从真实网格生成画面。角色八向站走核对，演示门桥水狮动效，减动效保留解谜信息，纹理尺寸和白雾性能检查 |

## 计划中有不同表述的地方按以下规则实现

- 普通探索采用 10 秒善变。西线必须冒充掌花太监，镜前按交互时判身份。**掌花太监被清除（背刺或战斗胜利）后 30 秒（只在世界推进时计时）自动回到巡逻起点重新刷出**，读档/战斗返场保留剩余时间；玩家正冒充掌花太监时到点先等伪装结束。等待的 30 秒里仍可在漏窗主动重映映影练绕背（可选），本体回来时映影散场；两者都不额外给掉落/经验，不强制罚站。打倒门卫不能跳过验身。
- 持钥金吾卫是金吾卫：2027-01-01 统一后背刺也进战（我方先手、`keyHolder=true`、`clearedIds=['key']`），战胜该目标直接登记双齿铜钥（不再有背刺落地拾取路径；旧档遗留的 `keyDrop` 兜底仍可拾取）。钥匙不占背包，其他同型怪和增援不掉钥匙。普通战利品遵照现行规则。
- 各半桥从门后分别开启，合起来开双闩。四狮按西北、东北、东南、西南顺序记方向，初始北、西、东、南，目标东、南、西、北。每次顺时针转 90°，正确水槽当场通水。红绸仅作地标。北庭无实体海棠（2026-12-20 邮件 260 第 2 条已删旧水中树倒影），巡逻在外围。狮谜不用记前院暗号。坤宁宫只保留出口提示。
- 乳白雾遮住敌人本体、视锥、宝箱和金圈。按计划 §4.3，四格内无遮挡的近身敌人可露淡剪影及警觉符号，墙后始终不可见。任务只标已知目标。御膳房预览保留结束卡，正式完成和旧 `kitchen.done` 都能继续入园，无新增对白。

## 协作接口

各模块由 `src/scenes/ch01-cining-scene.ts` 统一调度。下列名称给并行实现对接，最终以类型和单测为准。交接调整由两个责任人同步，同一个文件同一时间只由一个人写。

- C1 交付 `src/map/rooms/ch01-cining.ts`。`CINING_ROOM: RoomDef` 含 `patrols`，`ciningRoom(state)` 根据两扇门、两座半桥和四狮方向计算通行。`northOpen` 仅缓存双闩是否开启。北拱门还要求四狮全对，缺少朝向时保持关闭。`CINING_CHESTS` 采用 `id/at/chips` 结构。`CINING_POINTS` 含 `mirror/echo/lock/westBridge/eastBridge/northGate/exit/keyFallback/kitchenReturn` 的可站交互格和 `lions` 四座基座格。`CINING_GATES` 记录各动态格集合，画面与通行共用。地图和数据的数组坐标统一为零基 `[列,行]`，原点 (0,0)。巡逻用稳定 ID `flower` 掌花太监、`key` 持钥金吾卫。`kind: 'guard'` 为金吾卫。
- C5 交付 `src/app/cining-state.ts`。`CiningState` 可变字段为 `westDoor/eastDoor/westBridge/eastBridge/northOpen/completed/hasKey` 布尔、`lions: number[]`（0 北 1 东 2 南 3 西）、`cleared: string[]`、`keyDrop: MapPoint | null`（世界像素）、`explored: string[]`（格键）。`newCiningState()` 返回新对象。C5 与场景、战斗协定从 `FieldBag` 周目读写、跨场景和手动存档恢复，所有变更只有一份真值。C5 负责 `src/app/progress.ts` 和 `src/app/save/`，检查点 `cining.explore`，模块 `ch01Cining`。
- C2 交付场景、输入、阶段、模块、预览以及共享上下文 `src/scenes/cining-context.ts`。`CiningContext` 公开 `scene: Phaser.Scene, room: RoomDef, state: CiningState, bag: FieldBag, player: PlayerActor, preview: boolean, reduced: boolean, visible: Set<string>, explored: Set<string>, notify(text: string): void, changed(): void`。`changed` 负责刷新动态房间、雾和保存。各模块共享同一个上下文引用。`CiningAction` 含 `label: string, at: MapPoint, run(): void`。C2 负责整合调用，优先级机关、地面拾取、宝箱。公开只读 `__avmCining()` 供验收，预览走 `?stage=scene.ch01.cining&hud=0`，禁止在正式场景开作弊接口。
- C3 交付 `src/world/cining-enemies.ts` 的 `CiningEnemies(ctx)`，`update(dtMs: number)`、`attack()`、`pickup(): CiningAction | null`、`destroy()`，只读 `disguiseId: string | null, attackLabel: string | null, busy: boolean, exposure: number`（0–100），`debug()`。重映目标由 C3 提供 `startEcho(): void`，C4 的交互触发。C3 另负责 `src/battle/`、`src/scenes/battle-ch01-scene.ts`、怪物掉落。C2、C3、C5 对齐战斗往返数据。
- C4 交付 `src/world/cining-puzzles.ts` 的 `CiningPuzzles(ctx, enemies)`，`update(dtMs: number)`、`action(): CiningAction | null`、`objective(): string`、`destroy()`。C5 交付 `src/world/cining-chests.ts` 的 `CiningChests(ctx)`，`update()`、`action(): CiningAction | null`、`destroy()`。C6 交付 `src/world/cining-garden.ts` 的 `CiningGarden(ctx)`，`update(dtMs: number)`、`destroy()`，静态底图与独立装饰由它画，动态通行格由 C4 画。C6 独占 `src/assets/` 和资源登记，模块依赖变更通知 C2。

## 验收顺序

每项先跑专测并保留真实截图。整合后独立复验两种开门顺序、无箱通关、20 箱全收集、伪装失效、战胜或背刺持钥者、失败和连续战斗、查看出口后回走、标题继续与读档。检验 360、390、394、430、788 宽，含高 DPR、触屏、减动效和预览零写盘。全量检查、构建通过后提交推送，打签名 APK，核对包名、版本、证书、远端文件和摘要。

## 260-A 探索攻击反馈公共控制器（2026-12-20）

慈宁宫探索层的攻击锁定反馈与出招演出已并入公共 `ExploreAttackController`
（`src/world/explore-attack-controller.ts` + 纯函数 `explore-attack-plan.ts`），与御膳房同一份实现：
- 脚底环（156×64）+ 环下沿锁定角标 + 头顶 `◆ 目标名 · 状态` 徽标（相机边缘收拢/顶部避让）现在两场景一致；
- 出招走公共时间线：140ms 冲刺（reduced 0ms）→ `CH01_Q_BACKSTAB` 8 帧逐帧刺击（帧 3 命中）→ 目标红闪/斜斩/
  冲击环/火花 → 收势复位；旧私有 `beginStrike/updateStrike/finishStrike/playStrikeFlash` 与场景私有 `attackRing` 已删；
- `attack()` 只保留目标选择 + 结算分支：活怪非 stealth 先播动画再 `requestBattle`（请求字段与出手前的 `point`
  逐字保留）；映影正面/侧面先播动画再 `endEcho('spotted')`；映影/活怪背刺结果不变（10 秒伪装、`CINING_FLOWER_ID`、
  掉钥/战利品/清怪）——2027-01-01 口径统一后金吾卫背刺改走进战分支（我方先手），太监·幻影仍背刺变身；
  `CiningBattleRequest` 在冲刺前构造，冲刺不会带偏返场点；
- 同类表现审计（已共用 / 同规则漂移已合 / 规则不同不硬合 / 后续项）见 [EXPLORE-ATTACK-REUSE.md](EXPLORE-ATTACK-REUSE.md)。
护栏 `test/explore-attack-shared.test.ts`；`pnpm check` 全绿（245 文件 / 2599 用例 / 406 资源键）；实机证据
`.evidence/email/260-a/`（锁环同屏截图、御膳房偷袭 + 慈宁宫背刺/进战各 14 帧 GIF/帧条、console 0 error）。

## 260-B 慈宁宫敌人攻击帧与北池倒影删除（2026-12-20）

### 敌人攻击帧接入

- 新增 `tools/make-eunuch-guard-attack.py`（first-frame / sheet / manifest / verify），生成四条左向 10×400×400 WebP q92：`eunuch_attack_sweep`、`eunuch_attack_oil`、`guard_attack_sweep`、`guard_attack_oil`，全部归 `battle.kitchen`（`battle.cining` dependsOn 复用，御膳房同 art 共用；`battle.ch01`/`battle.common` 不加载）。
- `src/assets/keys.ts` 新增 `BATTLE_EUNUCH_ATTACKS`（拂尘横扫 / 袖里阴风）与 `BATTLE_GUARD_ATTACKS`（铁臂横扫 / 禁军冲撞）及唯一纯查表 `enemyAttackStripFor(art, skillId)`；`battle-ch01-scene.ts` 的 `enemyArt()` 按 art 挂表，`enemyStrikeStrip()` 只调用公共查表，保留缺条/缺素材时的程序化回落，不改战斗数值/技能表/行动规则。
- 四个技能都有独立帧条，`hitFrame` 4/4/4/6（按最大前伸/接触帧实测），`originX` 按首帧脚底重心在成品帧内量得；帧条均 4000×400<4096、无裁切/裁边、站定高 371（guard.sweep 落盘 372 在 ±2 内）、边框 alpha=0。护栏 `test/battle-cining-attacks.test.ts`，来源与作废旧 job 见 `docs/ASSET-CREDITS.md` §15.6.1。
- 实机 390×844 DPR2 `hud=0`：`battle.ch01.cining&phase=mid&hud=0&enemies=4&kinds=eunuch,guard&seed=1`，真实待机推进回合，四个技能各 10 帧全部由角色本体帧条播放（texture key = `img.char.battle.*_attack_*`，右向 flip 时 `originX=1-基础originX`），console 0 error/0 exception。证据 `.evidence/email/260-b/attack-report.json`、`attacks/attack-overview.jpg`、`attacks/gifs/*.gif`、`attacks/strips/*.jpg`。御膳房资源闭包另证：同 4 key 已载入，`BattleLaunchData(kinds:eunuch,guard)` 下两 actor 的 `attacks` 表正确（`kitchen-shared-report.json`）。

### 北池树倒影整套删除（邮件 260 第 2 条）

- 2026-12-20 邮件 uid=260 原话「这里就没有这个树，水上显示倒影干什么？」——北庭没有实体海棠，北池两态树倒影（含北池红绸倒影）是多余旧表现，整套删除、不保留替代贴图；南池断桥池两岸有实体海棠，`reflection.webp` 保留不动。
- 数据/生成：`CINING_TREES` 只剩 `tree.west(bloom, [8,54])` 与 `tree.east(bare, [43,56])`，类型/字面量去掉 `north`/`reflection`；`CINING_MAP_TREES`/`CINING_MAP_SILK_ANCHORS` 同源只剩两株/两处。`tools/compose-cining-map.py` 的 `draw_reflection(water, seed)` 只生成南池；移除 `north_pond`/`half_parts`/`whole_parts`/`north_silk`、`CINING_MAP_NORTH_REFLECTION` 与两张 north webp 输出。重跑 compose 未改写任何既有地图/缩略图输出：重生成后、手动删除 north 两张前，地图目录 26 个文件与 `core/save_cining.webp` 的 sha256 全部与改前相同；除 `src/world/cining-map.gen.ts` 外无内容变化。随后删 north 两张，现存 24 个地图资产（8 地形+南池 reflection+4 红绸+10 立物+石狮图集）字节不变。
- 运行期/资源：`CiningGarden` 删除全部北池倒影字段/方法/update 分支/debug 字段/lionsAligned 依赖，只保留南池倒影轻摆与两处实体树红绸；`CINING_ASSET_KEYS.map` 删除 `reflectionNorthHalf/Whole`，`ch01.cining` bundle 删除两条，public 两张 webp 删除，`assets:scan` 后 catalog 不登记；`ch01.cining` 24 张共 3,131,992 B。
- **狮谜反馈仍在（非只靠倒影）**：`CiningPuzzles.onLion()` 在 solved 时 `ctx.notify(CINING_PUZZLE_NOTICES.lionsSolved)`；`archGate.setOpen(true, reduced)` 打开北拱门并排 `latch`/`door` 音效，随后通知 `northArchOpened`；对齐/错位另有 `water`/`stoneWrong` 音效，石转有 `stoneTurn`。删掉的只是 garden 的额外倒影表现，不影响解谜判定/存档/UI/开门反馈。
- 护栏：`test/cining-garden.test.ts` 改为两株/两处锚点/无北池残留，并断言 keys/bundles/catalog/gen/脚本/运行期不引用、public 两文件不存在；`test/cining-garden-north.test.ts` 改为假场景「四狮解/未解都不生成北池对象、南池照旧」+ 纯逻辑 `rotateCiningLion` 返回 `solved/archOpenedNow` 且 C4 通知/开门/音效源码护栏；`test/cining-map.test.ts` 同步两株断言。
- 实机：390×844 DPR2 `hud=0` 真 Chromium 于北池南岸 (24,26)/(22,26)/(26,26) 朝北看，池水可见、无树影/红绸影残留；`northImages=0`、`reflectionImageCount=1`（仅南池）、`silkCount=2`，两个机位北池 28/28 格已探索，console 0 error。证据 `.evidence/email/260-b/after/*.png`、`board-north-before-after.jpg`、`board-north-after.jpg`、`report-cining-after.json`。说明见 `docs/CINING-VISUAL-REVIEW.md` §9。

## 261 慈宁宫花坛土面程序纹理（2026-12-20）

- 用户邮件 uid=261：「花坛的泥土太单调了，想办法用生成素材或者别的方法让它更真实一点。」无 AI 生成 / 无计费。
- 新增 `tools/cining_soil.py`：256×256 可无缝平铺的频域噪声土纹 + 卵石 / 土块 / 碎叶 / 细枝 / 砂砾 / 苔点，`paint_soil_bed()` 裁进石沿内侧圆角矩形并叠沿边遮蔽、暖反光、湿痕苔点与高斯软植被暗影，`paint_soil_ellipse()` 用于 5g 树池；`--check` / `--selftest` 自检。
- `tools/compose-cining-map.py` 5c / 5d / 5g 三处土面去掉平涂 `P["soil"]` 与两块不透明深绿椭圆，土面范围、石沿、牡丹摆位与碰撞不变；重跑后只 8 张 `terrain-*.webp` 与 `core/save_cining.webp` 字节变化（`ch01.cining` 24 张 3,131,992→3,185,634 B），`cining-map.gen.ts` / `reflection.webp` / `silk-*.webp` / 立物 / 石狮图集不变；`pnpm assets:scan` 后资源 key 仍 408。
- 护栏 `test/cining-soil-texture.test.ts`（4 条）；`python3 tools/cining_soil.py --check` 14 块花坛内圈 std 11.8–21.8、梯度 4.24–6.18、纹理接缝 5.39/6.04 与内部中位 5.30/5.56 同量级。实机 390×844 CSS DPR2 `hud=0` 真 Chromium：改前 / 改后各 14 机位（覆盖全部花坛），standees=84、console 0 error；证据 `.evidence/email/261/`（`board-before-after-email.jpg`、`board-bed-closeups.jpg`、`board-after-beds.jpg`、`after/`、`before/`、`report-*.json`）。说明见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §10。

## 262 去掉「雾气噪声」+ 测试入口宫苑 BGM 可见（2026-12-20）

- 用户邮件 uid=262：「慈宁宫的雾气噪声去掉。」判断为 `CiningGarden` 构造时启动的露天环境床（`ciningSfx.startAmbience(scene, { level: 0.55 })`，`CiningSoundGraph.startBed` 风/树叶白噪 + 带通/LFO 合成），是宫里唯一常驻噪声底床。
- 改法：`CiningGarden` 移除 `cining-sound` import、`startAmbience` 启动与 `destroy()` 里的 `stopAmbience`；进出/重进/销毁都不再创建或停止环境床。**保留** BGM `ch01Outdoor` 与机关短音（`stoneTenon/bronzeBell/waterIntake`，由 `cining-puzzles` 调 `ciningSfx`）；`cining-sound.ts` 的环境床 API 保留给其它场景复用（`docs/AUDIO-BGM.md` §3.0.5）。
- 护栏：`test/cining-garden.test.ts` 源码无 `startAmbience/setAmbienceLevel/stopAmbience/ciningSfx`；`test/cining-garden-north.test.ts` 构造/update/destroy 均不调用环境床；`test/cining-sound.test.ts` 生产代码零 `ciningSfx.startAmbience` 等调用点且 API 仍在。
- 同封邮件前半「慈宁宫的 bgm 在首页测试窗口看不到」：真 Chromium 复现为测试入口音乐区固定 3 行（390×844 触屏）/5 行（桌面）的内滚窗把排第 9 的《梁上君子 · 变调》藏在视口外；改为 2 列 `Grid` 全量展示 `bgmMenuItems()`（短标题由 `BGM_TRACKS.label` 的《…》派生，播放中 ▶ 前缀 + 高亮 + 状态行），触屏场景区可见行数 3→2。证据 `.evidence/email/262/`、`docs/STAGE-PREVIEW.md` §13。


## 263 探索开箱 / 石狮音效与寝室同款「获得物品」动画（2026-12-20）

用户邮件 uid=263：「宝箱打开时、石狮子转动时应该有音效。探索中获得物品时，出现的动画效果应该照搬寝室里获取物品时的动画效果。」

### 宝箱开箱音（御膳房 15 箱 + 慈宁宫 20 箱共用）

- 新增 `CiningSoundGraph.chestOpen` / `CiningSoundEngine.chestOpen`（`src/audio/cining-sound.ts`）：盖板弹开带通噪声 + 下滑正弦托底 + 锁扣轻响 + 三颗上行清亮音（880 / 1174.66 / 1568 Hz，含很轻的八度泛音），不新增资源、不新建 AudioContext，走 `settings.sfx` 与 `settings.muted`，独立 `chest` 节流 slot（与 `stone` / `bell` / `water` 互不抢占）。
- `ChestView.playOpen()` 在打开瞬间调 `ciningSfx.chestOpen({ volume: 0.5 })`，位置在 `reduced` 短路**之前**：减弱动效仍播开箱音、只跳视觉位移；重复 / 已开 / 动画中调用仍 `return false` 不重复响。御膳房原先只在 `!this.reduced` 下播的 `latch` 已移除，慈宁宫此前无开箱音；现在两关同源、由共享 `ChestView` 一处触发。合成器不可用（HTML5 / 无音频宿主）静默降级，不阻断开箱。
- DEV 可观测：`window.__avmCiningSfx.last === 'chest'`、`count` 递增、`probe().peak` 可测；`settings.muted` / 零音量时 `chestOpen()` 返回 false，不建节点、不占节流名额、不记录 trace。

### 石狮转动音（此前已接线，本次增强可听度）

- 审计：`CiningPuzzles.onLion()`（`src/world/cining-puzzles.ts`）在 `lions[index].rotateTo(...)` 同一拍调 `play('stoneTurn')` → `ciningSfx.stoneTenon({ aligned, volume })`；`CiningLionVisual.update → CiningLionTurn.update` 驱动 48 帧转动（420ms/90°）；对齐 / 错位后 180 / 240ms 再补 `stoneWrong` / `water`。实机探查证明旧版已触发（`__avmCiningSfx.last=stone/stone-aligned`），但旧合成分是三段低频（96→58Hz 闷响、222/260Hz 带通噪声、900Hz 细砂砾），手机扬声器几乎放不出（实测输出峰值仅 ~0.04–0.13）——这就是「石狮子转动时没听到」的原因。
- 改法：`stoneTenon` 补「石磨」扫频带通噪声（1150→520Hz、0.34 增益）与 430/520Hz 撞击层，砂砾提到 0.24；对位再加一记 780Hz 清响；`onLion` 音量 0.36/0.5 → 0.46/0.6（`aligned = rate >= 0.8` 约定不变、仍与 `rotateTo` 同拍）。不新增素材、不改机关判定 / 存档。

### 探索「获得物品」动画（寝室同款 `DormPickup`）

- 抽取 / 扩展：`DormPickup`（`src/ui/dorm-pickup.ts`）增加可选 `PickupDisplayOptions`（`cardY` 固定屏幕 y、`toScreen` 入队时世界→屏幕换算）；**不传时寝室行为/观感完全不变**（仍 `feetY > 830` 让到 440、默认 930；图标起点不扣相机）。识能碎屑卡片图标补 `CHIP_GEM_COLOR` 暖金 tint（寝室原有物品不涉及）。
- 新增 `src/ui/explore-pickup.ts`：`ExplorePickup` 直接包 `DormPickup`——同一张「获得物品 / 物品名 ×数量 / 用途」卡片、同一套 360ms 升起 → 420ms 数量滚动 → 1650ms 阅读 → 340ms 飞向右上菜单（`stage-header-menu` 中心）的节奏；减弱动效下直接静态显示终值 1650ms（同寝室语义）。`cardY` 设计 930（矮屏 `min(930, height−140)`）；入队时按相机 `getWorldPoint(0,0)` 与 zoom 换算屏幕坐标（卡片 / 图标都是 `scrollFactor 0`，相机滚动后仍在屏幕层正确位置）；每场景一个实例（`getExplorePickup(scene, reduced)` / `destroyExplorePickup(scene)`），`sync(dt, available, page)` 每帧推进，`available=false`（模态 / 暂停）隐藏并停表。
- 适配：`src/ui/dorm-feedback-model.ts` 新增 `chestPickupRows(ChestReward[])`（按 `ITEM_ORDER` 排、同 id 合并、≤0 / 非物品丢弃）与 `dropPickupRows(DropBundle)`（只取背包物品，含碎屑；情绪 / 品格碎片仍走原提示，不是背包物品）；`pickupRows` 返回类型收成 `PickupRow[]`。
- 接入：慈宁宫 `CiningChests.open → ChestView.playOpen → getExplorePickup`（`reduced` 仍把奖励入队为静态卡片）；`CiningEnemies.collectLoot` 拾取战利品时 `showDrops`（图标从掉落点升起）；御膳房 `chest.view.playOpen` 同上，`pickUpGroundDrop` 调 `showDrops`。两场景 `update()` 最前 `explorePickup.sync(...)`（御膳房仅 `phase==='explore'` 且无对话 / 选项 / 菜单 / 地图 / 教学 / 演出时 available；慈宁宫 `!hardPaused()`）；`create()` 取实例并重置，`SHUTDOWN` 调 `destroyExplorePickup(this)` 并置空（场景实例复用）。
- 删除旧 `src/ui/chest-reward-fx.ts`（`ChestRewardFx` / 飞入「收纳」徽记，已无任何 `src/` 调用）；`test/chest-presentation.test.ts` 改为覆盖共享开箱音、`chestPickupRows/dropPickupRows` 与两关接线，旧 `ChestRewardFx` 单测移除；新增 `test/explore-pickup.test.ts`（升起 / 数量滚动 / 飞行 / 多件排队 / 减弱动效 / available 暂停 / 相机换算 / 离场清理 / 不写存储 / 寝室原有观感回归）。
- 资源：`CH01_KITCHEN_ASSET_KEYS.chest.badge` / `chest_badge.png` 保留登记但当前无运行期引用（不删 key / 资源，避免牵动 bundles / catalog / 资源计数）。

### 验证（2026-12-20）

- `pnpm check` exit 0：typecheck + **248 文件 / 2626 用例** + `assets:check` 408 key / 408 url + 通行格（509 / 1782）全部通过。定向新增 / 更新：`test/chest-presentation.test.ts`、`test/explore-pickup.test.ts`、`test/cining-sound.test.ts`、`test/cining-chest-world.test.ts`、`test/ui-c10-dorm-feedback.test.ts`。
- 实机 390×844 DPR2 触屏真 Chromium 证据 `.evidence/email/263/`：`report.json`（采样 / 峰值 / 断言全过，四个场景 console 0 error）；关键帧 `cining-chest-01-rise.png`、`cining-chest-02-card-roll.png`、`cining-chest-03-card-full.png`、`cining-chest-04-read.png`、`cining-chest-05-fly.png`、`cining-chest-06-after.png`、`cining-reduced-card.png`、`kitchen-chest-01..04-*.png`、`kitchen-muted-card.png`、`cining-lion-before/turning/after/water.png`；脚本 `.evidence/scripts/verify-mail-263-chest-sfx-pickup-2026-12-20.mjs`（另有探查脚本 `probe-263*.mjs`）。
- 实机要点：慈宁宫按 E 开箱 → `__avmCiningSfx.last=chest`（count 2 = `attach()` 的 ambient-stop + chest）、probe 峰值 0.1687、卡片 `(360,930)` scrollFactor 0、图标从箱口屏幕坐标 (360,1126) 升起、数量 ×0→×1、飞向右上菜单 `(632,112)` 后清零；减弱动效卡片直接 `识能碎屑 ×1` 静态可见 1650ms 且开箱音仍响（last=chest）；御膳房开箱同 trace + 卡片（「喵仔小馒头 ×1」→「识能碎屑 ×1」，多件排队），静音对照箱 count 不变但卡片照出；石狮按 E 状态 `[0,3,1,2]→[1,3,1,2]`、`last=stone-aligned`、峰值 0.088，第二次转 `last=stone`、状态 `[2,3,1,2]`；全部预览场景 localStorage 前后一致、console 0 error。
- 未覆盖：未重打包 APK、未做实体手机听感验收（听感结论基于合成参数量化与 Chromium headless 输出峰值）；未在正式整章自然流程里重走开箱（沿用预览 + 单测同一条 `interact → FieldBag → ChestView` 路径）。

## 2026-12-20 掌花太监：帽上缺瓣金花 + 消失 30 秒后重刷

用户原话：「慈宁宫的掌花太监身上有特殊的方便辨认的标记。并且，消失30秒后会重新刷出来。」

### 记号：帽上缺瓣金花

- 排查发现两件事：旧版「缺瓣拂尘坠子」程序标记虽然注释说缺右上角一瓣，**实际五颗小圆点画满了五瓣**（与花门铜镜的缺口不一致）；并且它挂在高约 -108 的腰侧，而掌花太监停步的落花砖 (8,50) 正被南侧海棠树冠按脚底 y 纵深压住下半身（只剩帽子和脸露在花冠上方），实机根本看不到腰侧记号。
- 现在记号是**别在帽檐右侧（x=14, y=-214）的一枚五瓣亮金花**：深色圆底 + 金色外圈、四片亮金花瓣、**右上角那一瓣只留淡轮廓（空瓣）**、朱红花心、三缕红穗。颜色用亮金 + 深底而不是粉/珊瑚红（西花院满树海棠就是粉白 + 珊瑚色，粉花会混进花冠）。
- 几何/配色唯一真值 `src/map/core/cining-role-marker.ts`：`CINING_FLOWER_PETAL_ANGLES` 与 `CINING_FLOWER_MISSING_PETAL`（索引 1，角度 1.9π ≈ -18°，右上）同时被花门铜镜（`src/world/cining-puzzles-art.ts` 改为直接 import 同一组常量）和两处绘制共用；可见即可比对「敌人身上的缺口 == 镜上的缺口」。
- 绘制唯一真值 `src/actors/cining-role-marker.ts`：`CiningEnemyActor` 的 `drawRoleMarker()` 只转调 `drawCiningRoleMarker(this.marker, this.spec.role, this.ghost)`（剪影/映影不画）；`CiningDisguiseBody` 在冒充掌花太监时也挂同一枚金花（`beginDisguise` 传 `markerRole`，换成别的身份会重建替身不残留）。「持钥金吾卫」的双齿铜钥观感不变；铜镜「错身份」提示改为「帽上金花不缺角，镜纹对不上。」（`src/story/cining-puzzle.ts`）。

### 30 秒重刷

- 纯规则 `src/map/core/cining-enemy-rules.ts`：`CINING_FLOWER_RESPAWN_MS = 30_000`、`CINING_FLOWER_PRESENT_MS = -1`、`ensureFlowerRespawnClock` / `tickFlowerRespawn` / `isFlowerRespawnReady`、`CINING_FLOWER_RESPAWN_NOTICE = '掌花太监又出现在了西花院。'`。
- 存档状态 `CiningState.flowerRespawnMs`（`src/app/cining-state.ts`）：`-1` = 本人在场；`0..30000` = 已消失、剩余毫秒。进快照白名单，`sanitizeCiningSnapshot` 走同一支 `ensureFlowerRespawnClock`：旧档/缺字段已清 flower → 从 30 秒整起算；未清除一律回到 -1；合法剩余值夹在 0..30000 原样保留（暂停/存档不清零倒计时）。
- `CiningEnemies`：`update()` 在 `isWorldPaused()` 闸门之后依次 `tickDisguiseState(dt)` → `tickFlowerRespawn(dt)`（菜单/地图/暂停/对话/出招/战斗交接不扣秒）；`syncSharedState()` 每帧规整时钟（背刺首帧、战斗返场、旧档、回场都由它收敛，不再有第二份内存计时）；到点且没在冒充掌花太监时 `respawnFlower()`：收掉映影 → 从 `state.cleared` 去掉 `flower` → 时钟回 -1 → 按原巡逻定义重建 `PatrolUnit` + `CiningEnemyActor` → 淡金扩散环 + 短提示 → `ctx.changed()`。若到点还在冒充他（例如刚背刺了映影），时钟停在 0 等 10 秒伪装结束再刷，不会同屏出现两个掌花太监。
- 花门已开也照常重刷；不补发经验/掉落/钥匙，`addCleared` 仍只在活怪背刺分支调用一次。调试快照 `__avmCining()` 新增 `flowerRespawnMs`（`state.flowerRespawnMs`）与 `enemies.debug().flowerAlive`。

### 护栏与验证

- 新增/更新单测：`test/cining-role-marker.test.ts`（8 条：五瓣只缺右上、与铜镜同源、尺寸与帽上位置、亮金/深底对比、演员/替身接线与旧标记已删）；`test/cining-enemy-rules.test.ts` +6 条（30 秒时钟/旧档起算/不扣成负/冒充中等待）；`test/cining-save-state.test.ts` +2 条（快照白名单夹取与周目往返）；`test/cining-enemies-wiring.test.ts` +3 条（更新顺序/时钟规整/重刷不改收益与状态归位）。
- `pnpm check` exit 0：typecheck + **250 文件 / 2654 用例** + `assets:check` 409 key/409 url + 通行格 509/1782 通过；`pnpm build` exit 0（主脚本 2,861.76 kB，gzip 816.33 kB）。
- 实机（真 Chromium headless，390×844 CSS / DPR 2 / 触屏 / 预览 `?stage=scene.ch01.cining&phase=explore&hud=0&spot=24,66`）脚本 `.evidence/scripts/verify-cining-flower-respawn-2026-12-20.mjs`，报告 `.evidence/cining-flower-respawn/report.json`，全过、console 0 error、localStorage 前后一致（预览不写盘）：
  - 等到掌花太监在 (8,50) 朝北停步，传送到 (8,51)：帽子上的亮金缺瓣花在树冠上方完整可见，攻击键为「偷袭」；按 K 背刺后 649ms 收势：场上不再有 `flower`、`cleared=['flower']`、`flowerRespawnMs=29945.66`、`disguiseId='flower'`（HUD 名「掌花太监」），替身在入口空地截图也挂同一枚金花。
  - 打开地图 1.3 秒：`flowerRespawnMs` 28998.32 → 28998.32（完全不动）；关地图后继续递减（→28638.34）。
  - 第一次重刷：清怪到回场墙钟 30.87s（其中地图暂停 1.44s；计时按帧 delta 累加，轮次里两次截图阻塞 rAF 使墙钟略短于 30s，属正常）；回场后 `flower` 在 (8,50) 附近朝西开始原巡逻、`cleared=[]`、时钟 -1、提示「掌花太监又出现在了西花院。」、`echoAvailable=false/echoBlock='alive'`（本体回来不再显示重映）。
  - 第二轮：本体重生后约 3.6s 走到 (5,50) 朝西停步，从 (6,50) 背后再背刺 → 第二次同样在 ~30s 后回场（墙钟 29.36s、状态同样归位），证明可反复重刷。
- 成品图：`docs/images/cining-flower-marker/evidence-board.png`（记号放大 / 落花砖现场 / 伪装替身 / 重刷回场四格）与 `marker-hat-zoom.png`。

## 266 慈宁宫初始落点改到南门洞 + 可返回御膳房（2026-12-20）

用户邮件 uid=266 原话：「将主角进入慈宁宫的初始位置设置在这里，并且可以通过这里返回御膳房。」截图（`.evidence/email/266/img0.jpg`）定位：玩家站在南夹道最南端、南墙三格门洞（cols 23–25 × row 70）中间，脚底世界坐标约 (2400,6787)，落在 row 70、门洞中列，面朝上；上方是南夹道北口（rows 58–59 × cols 23–25）金瓦墙与白石门墩，下方是南墙金瓦（row 70 两侧 + 门洞内 row 71）。**确切 tile = `[24, 70]`**（门洞中央格，朝上）。

### 唯一真值

- 新增 `src/map/core/cining-kitchen-door.ts`：`CINING_KITCHEN_DOOR_TILE=[24,70]`、`CINING_KITCHEN_RETURN_RADIUS_TILES=1.5`、`KITCHEN_FROM_CINING_TILE=[15,6]` + `KITCHEN_FROM_CINING_FACING='down'`、`KITCHEN_POSTGAME_FLAG='kitchen.postgame'`、`KITCHEN_POSTGAME_CHECKPOINT='cining.explore'`；纯判定 `ciningKitchenDoorReachable()` / `isKitchenReturnPayload()` / `isKitchenPostgameFlags()`。
- 新增 `src/story/cining-kitchen-return.ts`：`CINING_RETURN_KITCHEN_LABEL='返回御膳房'`、`KITCHEN_RETURN_CINING_LABEL='前往慈宁宫'`（均 5 字，与「查看传膳门」同宽）；御膳房完成态目标 `KITCHEN_OBJECTIVES.postgame='御膳房已探索完成，仍可回走'`（`src/story/ch01-kitchen.ts`）。
- C1 `src/map/rooms/ch01-cining.ts`：`CINING_ROOM.spawn` 与 ASCII 唯一 `P` 迁到 `[24,70]` 朝上（旧 `[24,66]` 恢复为 `.`）；`CINING_POINTS.kitchenReturn=CINING_KITCHEN_DOOR_TILE`；`validateCiningData()` 校验该点可站；`CINING_ROOM.spawn.at === CINING_POINTS.kitchenReturn === CINING_KITCHEN_DOOR_TILE`。

### 入口处理与行为

- **进入慈宁宫的初始落点**（全部「无存档落点」入口统一读 `CINING_ROOM.spawn.at`，现在即 `[24,70]` 朝上）：
  - 御膳房正式完成 `finishKitchen → showDone` → `enterModule('ch01Cining', { resume: 'explore' })`（未改调用，只改落点）；
  - 标题「继续游戏」`continueDestination('kitchen.done' | 'cining.explore')` → `ch01Cining { resume: 'explore' }`；
  - 预览 `?stage=scene.ch01.cining`（无 `spot`，或 `spot=kitchenReturn`）同样落 `[24,70]`；
  - 被梦域吐出 `handleExpel()` 回 `room.spawn`（南夹道入口）；
  - 读档（`restore`）仍回 `resolvePlayerRestore` 的存档坐标、战斗返场仍回遇敌点 `ret.point`（**不覆盖**）。
- **慈宁宫「返回御膳房」交互**：`pickAction()` 契约顺序扩展为「机关 > 地面拾取 > 宝箱 > 南门洞返程」；站在门洞 1.5 格内（`[24,70]` 与 `[23,69] [24,69] [25,69] [23,70] [25,70]`）底部交互键显示「返回御膳房」（桌面 `[E] 返回御膳房`、触屏只动作名），金圈锚在门洞中心；离 2 格不显示；不与机关 / 宝箱 / 狮座 / 出口重叠。按下 → `commitStateNow()` 先把门桥/四狮/宝箱/已清怪/探索格提交进周目 → `enterModule('ch01Kitchen', { fromCining: true })`；预览带 `preview: true` 不写盘；转场期间用 `expelling` 冻结世界，失败可恢复。
- **御膳房「通关回传膳门」态（`postgame`）**：
  - 从慈宁宫返回（`{fromCining:true}`）或读回通关态存档（`flags['kitchen.postgame']=true`）进入；落点 `[15,6]` 朝下（传膳门 `(15,5)` 正南一格，在门半径 195 内）；`phase='explore'`、`ended=false`、`gateOpen/gatePlayed=true`；目标 `KITCHEN_OBJECTIVES.postgame`。
  - **巡逻/站桩敌人重置刷新（2026-12-20 用户修正：「从慈宁宫返回御膳房之后，巡逻敌人是要刷新的。走过的剧情和教学当然不会再出现。」）**：每次从慈宁宫返回（`{fromCining:true}`）时 `init()` 清空 `clearedEnemies`、`resetState()` 复位 `encountering/groundDrops/provoked/exposure` 等一次性闩，`createWorld()` 按正常探索态完整巡逻配置重建 9 只（`patrol.west/east/pantry/south/woodshed/pantry2/pantry3` + `cook.tutorial` + `guard.larder`），全新警觉 0、位置回到各自初始路点；返程落点 `[15,6]` 不在任何敌人 4.5 格视距内，`beginPostgame()` 另设 `gazeGraceUntil = now + REENTRY_GRACE_MS`（2.5s 返场宽限，沿用战斗返场同一套 `stepExposure` seenBy=0 不涨警觉）。潜行 / 躲藏点 / 偷袭背刺 / 被盯上追击 / 被追上进战斗等敌人相关玩法全部恢复为正常探索态逻辑（不再有 `postgame` 闸门）。
  - **走过的剧情与教学不再出现**：`offerLesson` 在 postgame 早退（无教学弹窗）；`buildQuestViews()=[]`、`canOpenQuests()=false`（无任务列表/任务引导）；开场卡、推门、屏风/跟随/草堆/飞机等剧情幕不触发（`phase='explore'`、`gateOpen/gatePlayed=true`）；传膳门交互改为「前往慈宁宫」不再播 `gate-repeat`；可重复的环境交互（灶台锅盖/后门短句）与普通探索态一致保留；目标仍是「御膳房已探索完成，仍可回走」。
  - **战斗 / 逐出返场自洽**：通关态进战载荷带 `postgame:true`（预览另带 `allowReturn:true`）；战斗 `settleBattleOnce` 在 postgame 不写 `kitchen.explore`（故事检查点保持 `cining.explore`），返场载荷带回 `postgame:true`，`init` 认 `retry.postgame` 继续通关自由活动态（胜利带 `cleared` 保留刚打赢的那只 / 战败不带；不重播剧情/教学/任务）；被逐出后 `reenter()` 按 `postgame` 回到通关目标并给 2.5s 宽限。
  - 保留剩余宝箱、地图、菜单、走动与存档；探索遮罩保留（不清厨房 fog 记忆）。
  - 传膳门交互名改「前往慈宁宫」，按下 `returnToCining()` → `enterModule('ch01Cining', { resume: 'explore' })`（预览带 `preview:true`）；慈宁宫仍落 `[24,70]`，周目 `run.cining` 与已探索状态保留。
  - **不调用 `saveProgress`**：自动进度检查点保持 `cining.explore`，不会回退 `kitchen.explore`；预览全程不写 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*`。
  - 通关态手动存档：`saveToSlot` 只写 `flags['kitchen.postgame']=true`（postgame 不写 `kitchen.cleared`）、`checkpoint='cining.explore'`、通关目标文案；读档 `init()` 认 flags → `startFromPhase → beginPostgame()`（`applyRestoredPlayer` 落回存档位置，忽略旧清怪记录按正常配置全员 9 只在场，不崩、不变成无敌人），仍可再进慈宁宫。普通御膳房存档不受影响（无 flag、清怪记录/检查点仍 `kitchen.explore` 语义）。
- **原有出口不破坏**：`CINING_POINTS.exit=[28,5]`、`CINING_GATES.northArch`、四狮/双闩/北拱门判定未改；看出口仍记 `completed`、提示「坤宁宫暂未开放。慈宁宫已探索完成。」、目标变「慈宁宫已探索完成，仍可回走」，之后仍可折返并从南门洞返回御膳房。

### 护栏

- 新增 `test/cining-kitchen-return.test.ts`（19 条）：门洞真值/半径/无冲突/文案；慈宁宫场景接线（`pickAction` 顺序、`leaveToKitchen` 预览与提交、HUD、调试快照）；御膳房通关态（init/resetState 分工、**巡逻/站桩照常生成并重置刷新**、返场宽限、落点、不写 `saveProgress`、传膳门变「前往慈宁宫」、躲藏不再被 postgame 关闭、战斗载荷透传 postgame/allowReturn、战斗结算不写 `kitchen.explore`、失败重开保持 postgame、逐出返场保持通关目标、存档只写 `kitchen.postgame` 不写 `kitchen.cleared`、读档全员在场、预览存档拦截、9 只巡逻配置与落点视距护栏）；`continueDestination` 两个检查点入口。
- 更新 `test/cining-map.test.ts`（spawn/ASCII `P`/`CINING_POINTS.kitchenReturn`/点位冲突 9 点）、`test/kitchen-encounter-lifecycle.test.ts`（探索记忆保留条件加 `!this.postgame`）；`test/ch01-kitchen-fetch-food.test.ts` 回退到原来的躲藏条件（postgame 不再关闭躲藏）。

### 验证（2026-12-20）

- `pnpm typecheck` exit 0；相关 9 个测试文件 170 用例全过；最终 `pnpm check` exit 0（typecheck + vitest **278 文件 / 2837 用例** + vendor + `assets:check` **419 key / 419 url** + `assets:pass` 可走格 509 / 1782；数字含同工作树 267、268 的未提交改动）。
- 真 Chromium headless 390×844 CSS / DPR 2 / 触屏：脚本 `.evidence/email/266/verify-mail-266.mjs`，报告 `.evidence/email/266/report.json`，`ok=true`、console errors=0：
  - 预览（`?stage=scene.ch01.cining&phase=explore&hud=0`）：进入落 `[24,70]` 朝上 `(2352,6768)`、`interactLabel=返回御膳房`、`lastActionSource=return`；传送到 `[24,68]` 不提示（`reachable=false`）、`[23,70]` 仍可交互；按 E → 御膳房 `preview=true / postgame=true / phase=explore / ended=false / objective=御膳房已探索完成，仍可回走 / enemies=9 / cleared=[] / grace>0 / 落 [15,6] 朝下 / interactLabel=前往慈宁宫 / controlEnabled=true / quests=0 / tutorialOpen=false / hidden=null`；离开传膳门到 `[15,12]` 不提示、回 `[15,6]` 又有；再按 E → 慈宁宫仍落 `[24,70]` 朝上「返回御膳房」；预览往返全程 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot1..3` 一字不变。
  - 北出口回归：预览内置全开 + 四狮对齐后传送到 `[28,5]` 显示「查看去向」（`lastActionSource=puzzle`）→ 按 E `completed=true`、目标「慈宁宫已探索完成，仍可回走」、提示「坤宁宫暂未开放。慈宁宫已探索完成。」；回 `[24,70]` 仍可返回御膳房。
  - 正式（标题「继续游戏」，预置 `avm.progress.v1` checkpoint=`cining.explore`）：落 `[24,70]` 朝上、`preview=false`；按 E 返回御膳房 `preview=false / postgame=true / 落 [15,6] / enemies=9 / cleared=[] / grace>0 / objective=通关目标 / interactLabel=前往慈宁宫`，进度仍 `cining.explore`，`avm.run.v1` 的 `cining.explored` 保留离开前 262 格；移到 `(15,12)` 存档槽 1 → `module=ch01Kitchen, checkpoint=cining.explore, flags={kitchen.postgame:true}, objective=御膳房已探索完成，仍可回走`；场景内读档回 `(15,12)`、仍 `postgame=true`、`enemies=9`、进度仍 `cining.explore`；回传膳门按 E 再进慈宁宫 `preview=false`、落 `[24,70]` 朝上、`state.explored` 保留。
- **2026-12-20 用户修正后的实机深测**（`.evidence/email/266/verify-postgame-enemies.mjs`，报告 `.evidence/email/266/report-postgame-enemies.json`，390×844 CSS / DPR 2 / 触屏，`ok=true`、errors=0）：
  - 预览返回即：`enemies=9`（正常探索态全部巡逻/站桩）、`cleared=[]`、全部 `alert=0`/`phase=patrol`/位置距各自初始路点 0–25px、`grace=2450ms`、目标通关、`quests=0`、`tutorialOpen/cardVisible/dialogueOpen=false`。
  - 宽限：宽限内传送到 `cook.tutorial` 正前视锥（`[14,38]`）420ms，`exposure=0`（敌人个体 alert 0.21 但地图警觉不涨）；宽限 2.5s 到期后再站到其正前（`[15,36]`）650ms，`exposure=10.07`（恢复正常检测）。
  - 躲藏：草堆 `[5,45]` 提示「躲进干草堆」→ E 进入 `hidden=hide.hay`（交互键「离开」）→ E 离开 `hidden=null`。
  - 潜行：屏风墙边 `[18,6]` `nearCover=true` → Shift 进入 `sneaking=true` → 再按恢复。
  - 偷袭：`patrol.pantry` 路点停步时传送到背后，「偷袭」高亮 → K 背刺成功 `cleared=['patrol.pantry']`、场上 9→8、进入 10 秒伪装（`attackSlot=restore`）→ 再 K 恢复本体。
  - 被追上进战斗：站到 `patrol.south` 正前，3.29s 内被其发现→追击→抓住进 `battle-ch01`（`encounterId=battle.ch01.kitchen`、`returnTo=kitchen`、`postgame=true`、`preview=true`、`allowReturn=true`）；走 `returnToOrigin(true)` 返场 → 仍 `postgame=true`、目标通关、`enemies=8`、`cleared=['patrol.south']`、`grace>0`、无任务/教学。
  - 再次往返：`enemies` 重新刷新为 9、`cleared=[]`、`grace=2500ms`；预览全程 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*` 一字不变。
  - 正式：返回即 `preview=false / postgame=true / enemies=9 / cleared=[] / grace=2450ms`；等 2.2s 仍 `tutorialOpen/cardVisible/dialogueOpen=false`、`quests=0`、目标通关；故意清过 `patrol.west` 后存档 → `flags={kitchen.postgame:true}`（无 `kitchen.cleared`）、`checkpoint=cining.explore`；读档 → 回存档坐标 `(15,12)`、`postgame=true`、`enemies=9`、`cleared=[]`、`grace>0`、进度仍 `cining.explore`；再往返一次仍刷新 9 只。
- 截图（390×844 CSS，780×1688 px，位于 `.evidence/email/266/`）：`01-cining-entry-390x844.png`、`02-kitchen-return-390x844.png`、`03-cining-reenter-390x844.png`、`04-formal-cining-entry-390x844.png`、`05-formal-kitchen-return-390x844.png`、`06-formal-kitchen-load-postgame-390x844.png`、`07-formal-cining-reenter-390x844.png`、`08-cining-exit-still-viewable-390x844.png`、`09-cining-done-back-at-door-390x844.png`；原图 / 改后 / 返回御膳房对照板 `board-before-after.jpg`；**修正新增**：`10-postgame-enemies-return-390x844.png`、`11-postgame-hide-prompt-390x844.png`、`12-postgame-stealth-backstab-390x844.png`、`13-postgame-caught-battle-390x844.png`、`14-postgame-battle-return-390x844.png`、`15-postgame-second-return-refreshed-390x844.png`、`16-formal-postgame-enemies-390x844.png`、`17-formal-postgame-loaded-390x844.png`、`18-formal-second-return-refreshed-390x844.png`。

## 267 慈宁宫半桥栏杆碰撞与可行走带（2026-12-20）

用户邮件 uid=267 原话：「修改主角在桥上可行走的区域判定，让主角的脚不能站在桥两边的栏杆上。」截图（`.evidence/email/267/img0.jpg` 站在半桥桥面、`img1.jpg` 面朝上站在上侧栏杆上、脚压栏杆）。

### 唯一真值（碰撞与美术同源）

- 新增纯模块 `src/map/core/cining-bridge-geometry.ts`：`CINING_BRIDGE_ART` 记录两桥共用贴图 `bridge.webp` 的源尺寸 1344×576（7×3 格设计 672×288 的 2×）与栏杆内沿——上侧石栏底沿 `railTopSourceY=138`（基座底沿暗缝实测约 y=133，桥面从 y≥136 起，取 138 留 2px 余量）、下侧石栏顶沿 `railBottomSourceY=444`（望柱顶最高实测约 y=446，取 444 留 2px 余量）。
- `ciningBridgeGeometry(span, tileSize, origin)` 由 C1 桥格跨度算出贴图整矩形、两栏之间的 `deck` 矩形（设计 y 69–222px）与 `railTop`/`railBottom` 禁区；`ciningBridgeFootBand(geometry, foot)` 给出脚底 y 安全带；`ciningBridgeFootBlockers()` 输出两条石栏禁区。
- 两座半桥尺寸完全一致：西桥 cols 16–22 × rows 42–44（x 1536–2208）、东桥 cols 26–32 × rows 42–44（x 2496–3168），贴图/桥面世界 y 均 4032–4320（`deck` 内沿 y 4101–4254）。玩家脚盒 `KITCHEN_PLAYER_FOOT = {width:66, height:24, padding:6}`（上探 30、下探 6）→ **桥面安全脚底带 y∈[4131, 4248]**（117px；row 43 中心 y=4176 正在其中）。row 42 格心 y=4080、row 44 格心 y=4272 都在安全带外，不再可站。
- `src/map/types.ts` 新增 `FootBlockerRect` 与 `RoomDef.footBlockers?`；`src/map/core/room.ts` 的 `canStandAt()` 在原有格探针通过后，再对 `room.footBlockers` 做脚盒（含 padding）AABB 相交判定（边界相接不算压入），因此 `moveWithCollision()` 真正挡住走向栏杆，而非只改贴图或表现。
- `src/map/rooms/ch01-cining.ts` 的 `ciningRoom(state)` 仅在各自 `westDeck = westBridge && westDoor` / `eastDeck = eastBridge && eastDoor` 成立时注入对应桥的两条栏杆禁区（`ciningBridgeBlockers()`，每桥 2 条，双开共 4 条）；桥未升起或门未开时桥格仍是水 `o`、`footBlockers=[]`，照旧不可走。其它地图无 `footBlockers`，不受影响；桥外桥座/池心台/南岸等普通石面也不受影响。
- `src/world/cining-puzzles-art.ts` 的 `CiningBridgeVisual` 不再自己按 `bridge.from/to` 算摆放，改为 `ciningBridgeGeometry(bridge, tileSize, origin)` 取中心/长度/高度（`setDisplaySize(length, deckH)` 仍铺满 7×3 格），与碰撞禁区读同一份几何。
- **敌人同样受桥栏约束（2026-12-21 追加，用户原话「267：敌人也需要约束。」）**：
  - 新增统一敌人脚盒常量 `CINING_ENEMY_FOOT = ENEMY_FOOT = { width: 66, height: 24, padding: 6 }`（`src/map/player-foot.ts`，与主角 `KITCHEN_PLAYER_FOOT` 同尺寸；上探 30、下探 6，半桥安全脚底带同为 `y∈[4131,4248]`）。
  - `src/map/core/room.ts` 抽出 `blockerAtPoint(room, feet, foot)`：`canStandAt()`（主角）与敌人移动共用同一 AABB 判定；`src/map/core/patrol.ts`、`src/map/core/cining-enemy-echo.ts` 通过新增纯模块 `src/map/core/enemy-motion.ts` 共用 `enemyWaypoint()`（落在栏杆带的路点推回安全带内沿：row42 格心→4131、row44 格心→4248）、`enemyCanOccupy()`、`enemyTileOpen()`、`slideAroundFootBlockers()`（横向被挡沿竖直滑向栏杆内侧安全带；纵向被挡沿水平滑向最近桥端）、`nextEnemyWalkTile()`（BFS 节点须放得下敌人脚盒）；两模块都不复制 `cining-bridge-geometry.ts` 的任何像素/坐标常数。
  - **全部敌人移动入口已覆盖**：① `PatrolUnit.updatePatrol → moveToward → slideAroundFootBlockers`（巡逻；`pathPoints` 构造/`rebindRoom`/`reset` 时经 `enemyWaypoint` 清洗，不会生成/停在栏杆上）；② `PatrolUnit.updateChase → advanceChase → advanceGreedy`（追击/被挑衅 `provoke()` 的同一条路；候选步先查 `blockerAtPoint` 再查 `isWalkableAt`，被桥栏挡住时 `stepOffFootBlocker()` 沿垂直方向滑向栏杆内侧安全带，例如目标在对岸 row42/44 桥座也能绕下安全带过桥）；③ `PatrolUnit.updateSearch → advanceGreedy`（搜寻最后目击点）；④ `PatrolUnit.updateReturn → advanceWalk`（回岗：直线改 `enemyCanOccupy`，被挡改 `nextEnemyWalkTile` 的脚盒感知 BFS，只把放得下脚盒的 tile 当节点，row42/44 桥格被绕开，row43 安全带可过桥，路点步进再经 `slideAroundFootBlockers` 滑行）；⑤ `CiningEchoWalker.update`（重映影：路点同样 `enemyWaypoint` 清洗；下一步会压栏杆时改 `nextEnemyWalkTile` 沿安全带走，再 `slideAroundFootBlockers` 兜底，仍到达原路点）；⑥ `src/world/cining-enemies.ts` 的 3 处 `new PatrolUnit(..., CINING_ENEMY_FOOT)`（`rebuildLive` / `reconcileLive` add / `respawnFlower`）与 `new CiningEchoWalker(..., { foot: CINING_ENEMY_FOOT })`（`startEcho`）。`CiningEnemyActor` / `CiningDisguiseBody` 只消费上述位置或跟随玩家（走主角 `canStandAt`），无独立位移入口。
  - 现有 9 个 Cining 巡逻配置（5 太监 + 4 金吾卫）的路点、整段与生成位置均不在桥栏带；开桥/闭桥房间中这 9 只巡逻与重映影的逐帧位置完全一致（非桥面路径不变）。无 `footBlockers` 的其它地图（御膳房等）仍按原 `isWalkableAt`/BFS 口径逐位一致。

### 行为

- 桥中央（row 43 的 7 格中心、两桥中心 `(1872,4176)` / `(2832,4176)`）可站，脚底 y 被上下栏杆钳在 `[4131, 4248]`；上栏挡在脚盒（含 padding）上沿 ≥4101，下栏挡在脚盒（含 padding）下沿 ≤4254，脚不压栏杆。
- 从桥座 row 43 中心可顺畅走过桥端、桥中央、池心台到对岸；若从桥座 row 42 直接冲桥面会在桥端被栏杆禁区挡住（脚盒右沿贴住桥左端 1536），下移到 row 43 安全带后即可正常上桥。
- 敌人（金吾卫 / 太监·幻影）同样在 row 43 沿安全带跨两桥巡逻、追击、搜寻、回岗；从 row 42/44 追对岸目标时会自动滑到安全带再过桥，贴栏杆时脚底被钳在 `[4131, 4248]`，不压在石栏上。

### 护栏

- 新增 `test/cining-bridge-walkband.test.ts`（12 条）：几何矩形/安全带/两桥一致；脚盒 AABB；桥中可行、上下栏杆被挡并钳位（西/东各一）；仅西桥/仅东桥/双桥生效；未升桥或门未开仍为水 `o` 且 21 格不可走；其它地图与桥外普通石面不受影响；过桥路线（含 row 42 被挡后下到安全带再过桥）；`tools/check-cining-bridge-band.py` 读取 `bridge.webp` 实测栏杆内沿（上栏暗缝行/望柱顶行）与 `CINING_BRIDGE_ART` 常量互校；源码护栏确认 `CiningBridgeVisual` 与 `ciningRoom` 都调用同源几何函数。
- 新增 `test/cining-bridge-walkband-enemies.test.ts`（16 条）：敌人脚盒常量与双桥安全带；`blockerAtPoint`/`enemyCanOccupy`/`enemyWaypoint`；9 个巡逻路点/整段/生成/24s 轨迹不在栏杆带；开桥/闭桥与普通无 `footBlockers` 房间逐帧位置一致；巡逻沿 row43 过桥、栏杆带路点被推到安全带后仍过桥；`provoke` 追击跨两桥并追上；row42 对岸目标自动下滑安全带到东桥座追上；search 沿安全带追最后目击点；return 的 advanceWalk BFS 从池心台绕 row42 栏杆带沿安全带回西桥座岗位；`nextEnemyWalkTile` 跳过 row42/44 桥格；EchoWalker 沿安全带跨两桥、row42 自动绕行到对岸路点、row44 路点被推回带内；主角行为不回归；源码断言 `patrol.ts`/`cining-enemy-echo.ts`/`enemy-motion.ts` 共用同源判定且不含栏杆像素/坐标常数，`cining-enemies.ts` 全部构造点都传 `CINING_ENEMY_FOOT`。
- 更新 `test/cining-enemies-wiring.test.ts`（`startEcho` / `respawnFlower` 源码断言补上 `CINING_ENEMY_FOOT` 参数）；既有 `test/cining-map*.test.ts`、`test/cining-puzzle-bridge-visual.test.ts`、`test/cining-puzzle-art-assets.test.ts`、`test/map-collision.test.ts` 等保持全绿。

### 验证（2026-12-20）

- `pnpm typecheck` exit 0；`pnpm check` exit 0：主 vitest **280 文件 / 2877 用例**全过（含玩家 12 条 + 敌人 16 条），vendor 四包 281/314/426/404 用例全过，`assets:check` 419 key / 419 URL，`assets:pass` 可走格 509 / 1782。日志 `.evidence/email/267/check-enemies.log`（玩家轮日志 `check.log`）。
- 真 Chromium headless 390×844 CSS / DPR 2 / 触屏，dev server 新端口 5201，脚本 `.evidence/email/267/verify-mail-267.mjs`，报告 `.evidence/email/267/report.json`，`ok=true`、console errors=0、预览全程不写 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*`：
  - 全开门桥后 `scene.room.footBlockers` 四条与几何逐字段一致；西桥座 `[15,43]` 向右真键盘走到桥中央 `(1862.97,4176)` row 43；东桥中央 `[29,43]` 可站 `(2832,4176)`。
  - 真键盘按住上/下：西桥上栏 `y=4134.33`（脚盒上沿 4104.33 ≥ 上栏内沿 4101）、下栏 `y=4246.84`（脚盒下沿 4252.84 ≤ 下栏内沿 4254）；东桥上栏 `y=4132.25`、下栏 `y=4246.83`——均停在安全带内一帧步长（≤6px）处，脚不压栏杆。
  - 从西桥座一路按住右：71 个轨迹采样 x 1517→3608.75 单调递增、全程 y=4176（row 43），依次经过西桥中央 `(≈1872)`、池心台 cols 23–25、东桥中央 `(≈2832)`，最终到东桥座 col 37。
  - 仅开西门、桥未升：桥格 `o`、`footBlockers=[]`，从西桥座向右被挡在池边 `x=1496.34 col15`；升起西桥后同位置按右可走上桥到 `x=1746.32 col18`、y 仍 4176。
- 敌人实机验证（2026-12-21，真 Chromium 390×844 / DPR 2 / 触屏 / 预览，dev server 新端口 5209）：脚本 `.evidence/email/267/verify-mail-267-enemies.mjs`，报告 `.evidence/email/267/report-enemies.json`，`ok=true`、console errors=0、预览不写 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*`：
  - 金吾卫 `guard.east` 摆到西桥座 `(1488,4176)` 并 `provoke()` 追击：60 个采样全部脚盒不压栏杆/在桥 x 范围内时 y 恒为 4176；西桥中央截图 `x=1821.45,y=4176`，东桥中央截图 `x=2767.46,y=4176`，最终越到东桥座 `x=3224.13,y=4176`，全程 `phase=chase`、`reveal=full`。
  - 太监·幻影 `east.patrol` 从西桥中央 `(1872,4176)` 追西桥座 row42 的玩家：被上侧石栏挡住停在 `(1720.44, 4137.65)`，脚盒上沿 `4107.65 ≥ 4101`（不压栏杆）；再摆回西桥座沿 row43 追击，61 个采样全程 y=4176，西桥截图 `x=1807.75`、东桥截图 `x=2768.78`，最终到东桥座 `x=3228.10,y=4176`，全程 `phase=chase`。
  - 最终快照全部 9 只存活敌人脚盒均不压栏杆；预览 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*` 一字不变。
- 截图（390×844 CSS，780×1688 px，位于 `.evidence/email/267/`）：玩家轮 `01-west-bridge-center-390x844.png`（西桥中央可行走）、`02-west-bridge-top-rail-blocked-390x844.png`（西桥上栏被挡、脚不压栏杆）、`03-west-bridge-bottom-rail-blocked-390x844.png`（西桥下栏被挡）、`04-east-bridge-center-390x844.png`、`05-east-bridge-top-rail-blocked-390x844.png`、`06-east-bridge-bottom-rail-blocked-390x844.png`、`07-crossed-west-to-east-seat-390x844.png`（过桥到东桥座）、`08-west-bridge-lowered-blocked-390x844.png`（桥降下/水面挡住）、`09-west-bridge-raised-walkable-390x844.png`（升桥后可走上桥）；敌人轮 `guard-west-bridge-center-390x844.png`、`guard-east-bridge-center-390x844.png`、`eunuch-blocked-at-top-rail-390x844.png`、`eunuch-west-bridge-center-390x844.png`、`eunuch-east-bridge-center-390x844.png`，对照板 `board-enemies.jpg`。
- 遗留：旧存档若恰停在 row 42/44 栏杆带（旧版可站位置），`resolvePlayerRestore` 会按既有 `blocked` 兜底回 `[24,70]` 出生点；未改通用读档恢复语义。敌人只约束脚盒栏杆禁区，未改原有 tile 级墙体/水格寻路能力；未重打 APK、未做实体手机验收。

## 268 慈宁宫水域遮挡：游鱼沉在半透明水面下 + 荷叶/芦苇盖在鱼上（2026-12-20）

用户邮件 uid=268 原话：「游鱼在水中时应该被半透明的水遮挡。并且和荷叶、水草等装饰物重叠时，应该被装饰物遮挡，而不是游到荷叶上面。」截图 `.evidence/email/268/img0.jpg`（南池西半北带红白锦鲤压在荷叶丛上）。

### 唯一真值（深度与水面参数）

- 新增 `src/world/cining-water.ts`：
  - `CINING_WATER_LAYERS = { ripples: LAYERS.props+1(101), koi: LAYERS.props+2(102), surface: LAYERS.props+2.2(102.2), decor: LAYERS.props+2.4(102.4) }`；
  - `CINING_BRIDGE_DECK_DEPTH = LAYERS.props+3(103)`（对拍 `cining-puzzles-art.ts` 的 `CiningBridgeVisual` 既有桥面容器）；
  - `CINING_WATER_SURFACE = Object.freeze({ color: 0x4c7b74, alpha: 0.30 })`（冻结；青绿色取池塘水面实测中位色调，与 `tools/cining_art.py` 的 `water_deep/water_shallow` 同色系；`alpha=0.30` 让鱼明显沉在水色下又能看清 4 种花色与游动）；
  - 纯函数 `ciningWaterDepthOrder()` / `ciningWaterLayersOrdered()`：严格递增 `background(0) < ripples(101) < koi(102) < surface(102.2) < decor(102.4) < bridgeDeck(103) < fog(500) < characters(1000)`。
- 场景只准从 `CINING_WATER_LAYERS` / `CINING_WATER_SURFACE` 取这些值（`CiningGarden` 不再写 `LAYERS.props+2`；源码护栏禁止 `setDepth(数字)`、禁止对鱼 `setAlpha/setTint`）。

### 行为与分层方案（各池 / 各装饰物）

- **水面罩层**：新增 `CiningGarden.buildWaterSurface()` 静态 Graphics，`fillStyle(0x4c7b74, 0.30)` 后按 `CINING_MAP_WATER_RECTS` 整矩形铺满 **3 处水池**——南池西半 `[16,39,23,48]`、北池 `[21,22,28,26]`、南池东半 `[26,39,33,48]`；三池颜色/透明度完全一致，不按池微调、不改鱼本体透明度或 tint。`reduced` 下仍存在（只停动画，不改遮挡关系）。
- **荷叶（原烘焙 → 拆成独立透明装饰层）**：`tools/compose-cining-map.py` 新增与全图同尺寸的透明 `deco_img`；6 簇 lotus（南池西/东各 2：`(18.0,41.7) w126`、`(21.2,46.2) w112`、`(28.0,41.7) w126`、`(31.1,46.2) w112`；北池 2：`(23.4,24.5) w104`、`(26.5,22.9) w96`）由 `bake_sprite(..., target=deco_img)` 烘进该层，并用 `draw_light_wash(..., alpha=16, preserve_alpha=True)` 保持与底图同一色调且不给透明区染色；导出 4 块非空 `water-deco-{2,3,4,5}.webp`（1152×864 RGBA，7,956 / 10,130 / 19,392 / 19,392 B，合计 56,870 B）→ `CINING_ASSET_KEYS.map.waterDecor`、`ch01.cining` bundle 4 条、`src/world/cining-map.gen.ts` 新增 `CINING_MAP_WATER_DECORS`（4 块）与 `CINING_MAP_WATER_LOTUS`（6 簇世界包围盒，供验收对拍）。`CiningGarden.buildWaterDecor()` 按底图同坐标/同显示尺寸（2304×1728）/ `setDepth(CINING_WATER_LAYERS.decor)` 铺放，盖在鱼与水面罩层之上；白雾(500)仍统一罩住整池，不单独接 standee 三态。
- **芦苇（独立 standee，无需改深度）**：8 丛 `reeds` 一直是 `CINING_MAP_STANDEES` 独立精灵，根格全在水格（西 3 / 东 3 / 北 2），`ciningPropDepth(y)=1289–1577`（角色/立物同表）——本来就高于鱼(102)、现在仍高于半透明水面(102.2)与荷叶(102.4)，并在白雾之上按三态 reveal；本次不改其逻辑，只用护栏锁住。
- **桥面 / 白雾 / 角色 / 其它立物**：C4 桥面容器 `LAYERS.props+3=103`（未升起沉 34px/alpha 0.22）、水槽/门扇 `props+4..+7` 均高于荷叶 102.4 不变；白雾 `LAYERS.fog=500` 三态揭示不变；角色/其它 84 处/10 类立物 `ciningPropDepth(y)` 不变；未探索剪影 `fog+1` 不变。`CiningGarden.debug()` 新增 `waterSurfaceRects: 3`、`waterDecorBlocks: 4`。
- **底图与包体变化**：`terrain-2..5.webp` 去掉烘焙荷叶后 244,808/250,320/325,752/275,778 → 242,892/241,202/319,008/278,628 B（其余 4 块地形、4 帧红绸、锦鲤 4 strip、10 张立物、3 张机关、石狮图集字节未变）；`core/save_cining.webp` 3974→3982 B。`ch01.cining` 30→**34 张，4,043,920→4,085,862 B**（约 3.90 MiB，预算 12 MiB）；资源键 415→**419**，catalog 424→**427** 文件。素材来源仍为既有 `assets-src/cining-polish/slices/lotus.png`（ASSET-CREDITS §33），**零新增 AI 生成/计费**；登记见 ASSET-CREDITS §44、RESOURCE-SPEC C06、RENDER-LAYERS「慈宁宫地景与立物层」、CINING-VISUAL-REVIEW §13。

### 护栏

- 新增 `test/cining-water-occlusion.test.ts`（10 条）：深度契约值/冻结参数/负例（水面放回鱼下、荷叶放到桥面等必须判否）、C4 桥面 `container.setDepth(LAYERS.props + 3)` 与冻结顺序；Garden 源码只用契约层且不改鱼 alpha/tint；真/假场景三池水面罩层矩形与唯一 `fillStyle(color, alpha)`；8 鱼全在 koi 层且仅在南池四条水带；4 块荷叶层 key/坐标/尺寸/深度；素材 key/bundle/文件尺寸 alpha/体积与合成脚本 `target=deco_img`/`preserve_alpha=True`/旧烘焙写法不得回归；6 簇分布（西 2 / 北 2 / 东 2）；8 丛芦苇全在水内且深度高于荷叶/白雾/角色带；鱼轨迹与 4 个南池荷叶簇 + 南池 6 丛芦苇必有重叠（含 t=0 fish0/fish6 静态锚点）；reduced 下层级不变、鱼停静态姿态第 0 帧。
- 更新 `test/cining-koi.test.ts`（koi 深度改契约层 102）、`test/cining-garden.test.ts`（keys 含 waterDecor；源码护栏加 CINING_WATER_LAYERS/surface/decor）、`test/cining-garden-north.test.ts`（构造清单 = 8 底图 + 8 锦鲤 + 2 红绸 + 84 立物 + 4 荷叶层 = 106 张；鱼深契约层）。

### 验证（2026-12-20）

- `pnpm typecheck` exit 0；相关 `pnpm vitest run test/cining-water-occlusion.test.ts test/cining-koi.test.ts test/cining-garden.test.ts test/cining-garden-north.test.ts test/cining-garden-layers.test.ts test/cining-visual-coherence.test.ts test/cining-map.test.ts test/cining-puzzle-art-assets.test.ts`：**8 文件 / 98 用例全绿**；`pnpm assets:scan`（427 文件）、`pnpm assets:check`（419 key / 419 URL）通过；完整 `pnpm check` exit 0：主 vitest **278 文件 / 2834 用例**全过（较上一轮 +1 文件 / +10 用例），vendor 四包 281 / 314 / 426 / 404 用例全过，`assets:pass` 可走格 509 / 1782。日志 `.evidence/email/268/check.log`。`tools/compose-cining-map.py` 连续重跑输出字节完全一致（地形/水装饰/缩略图 sha256 全同）。
- 真 Chromium headless 390×844 CSS / DPR 2 / 触屏，dev server 新端口 **5202**，脚本 `.evidence/email/268/verify-mail-268.mjs`，报告 `.evidence/email/268/report.json`：`PASS`，`checks={layers:true,previewNoSave:true,reducedStatic:true}`，29 张 390×844 实机截图/关键帧，console errors=0；预览内存升桥+标已探索，全程不写 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*`。
- **运行期深度快照**：8 条锦鲤全 `depth=102`；水面罩层 `Graphics depth=102.2`；4 块 `waterDeco2..5` 全 `102.4`（世界位置/2304×1728 显示与地形块一致）；桥面 Container 2 个 `103`（(1872,4210)/(2832,4210)）；白雾 `cining-fog` `500`；8 丛芦苇 `1289/1304/1510/1510/1571/1571/1576/1577`；玩家 depth 1881 → `102 < 102.2 < 102.4 < 103 < 500 < 1289`。`reduced` 900ms 内 8 鱼位置/朝向/帧零变化。
- **实机对照 + 像素证据**（`pixel-evidence.json`，patch 取实时鱼中心 ±9/±12 物理 px）：
  - 西桥 t≈8.0s 红白鱼 (1731,3898)：改前暖色鱼像素 74.5% / 荷叶绿 5.0% → 改后暖色鱼 0% / 荷叶绿 100%（均值 RGB (145.1,96.5,88.6)→(76.4,128.3,77.6)；该点 `water-deco` alpha 255）。东桥 t≈28.6s 三色/墨鲤/南带墨鲤同样由鱼色（暖色 12% 或黑 81% 等）→ 改后绿叶 98–100%。
  - 开阔水域橙金鱼 (1720.8,4442.4)：改前 (162.8,140.1,119.9) → 改后 (153.4,145.4,127.4)；按 30% 水色混合预测 (150.1,144.6,128.5)，各通道误差 3.3 / 0.8 / 1.1；鱼与水面色差 54.2→40.2（保留 74.2%）——鱼仍可辨花色/轮廓/游动。
  - 芦苇：东桥 t≈5.3s 三色鱼中心被东北芦苇 (2957,3917) alpha 255 像素盖住，西桥 t≈48.4s 红白鱼被西北芦苇 (1651,3917) 盖住；改前(HEAD 临时 worktree 同机位)与改后均遮挡（芦苇原本已在鱼上，本次未退化；新荷叶层仍在芦苇下）。
- 证据（`.evidence/email/268/`）：`report.json`、`pixel-evidence.json`、`verify-mail-268.mjs`、`make-evidence.py`、`check.log`；`before/`（改前同机位，含原工作树 t0/t8000/t54400/east t0/t28600/t174800/north-pool + HEAD 补芦苇 t5000/t48000）、`after/`（常态 9 张 390×844：west t0/t8000/t48000/t54400、east t5000/t28600/t0/t174800、north-pool）、`after-reduced/`（3 张）、`frames/`（西 9 + 东 8 关键帧）；对照板 `board-west-bridge-t8000.jpg`、`board-east-bridge-t28600.jpg`、`board-reed-east-t5000.jpg`、`board-north-pool.jpg`、`board-reduced.jpg`；动态 `koi-lotus-west.gif`（鱼游近荷叶→被叶遮→游出）、`koi-lotus-east.gif`。文档用图在 `docs/images/cining-water/`。
- 遗留/边界：纯表现层，不改通行/碰撞/交互/存档与鱼轨迹动画；北池本无鱼（2 簇荷叶 + 2 丛芦苇已确认与三池共用同一层级与水色罩层）；南带西侧荷叶簇鱼中心不穿过叶心、仅鱼身包络与叶缘相交，遮挡由图层统一保证；未改 C4 机关与其它 84 处立物。

## 269 慈宁宫已探索地区白雾 alpha 再减半（2026-12-20）

用户邮件 uid=269 原文：「慈宁宫已探索地区的白雾alpha再减少一半。」（无截图）

### 唯一真值与派生路径核对

- 唯一真值 `src/world/cining-fog.ts` 的 `CINING_FOG.exploredAlpha`：**0.26 → 0.13**（旧值减半；`unknownAlpha: 1`、当前视野 0 不变）。「再减少一半」口径 = 旧 0.26 减半到 0.13。
- `ciningFogAlpha(state)`：unknown → `CINING_FOG.unknownAlpha`(1)，explored → `CINING_FOG.exploredAlpha`(0.13)，visible → 0；屏幕地图算法 `ciningMapTileStyle` 的 0.52/0.94 是地图面板独立样式，不由白雾常量派生，未改。
- `CiningFog.renderFog()`：先以 `ctx.globalAlpha = 1 - CINING_FOG.exploredAlpha` 对探索遮罩做 `destination-out`，遮罩 1 处恰好剩 `exploredAlpha`（0.13）；`featherVisionEdges()` 同样用 `1 - CINING_FOG.exploredAlpha` 把羽化带提回背景档位，全模块无第二份浅雾常数。
- `src/world/cining-garden-reveal.ts`：三态冻结结果都取 `1 - ciningFogAlpha(state)`：unknown=0（隐藏）、explored=0.87（淡出）、visible=1（不透明）。84 处立物、2 处红绸（`CiningGarden` 立物/丝带）与四向石狮（`CiningLionVisual` 经 `ciningRevealForCell`）统一走这三态，不写死 0.26/0.74；改真值会自动同步。
- 268 的 4 块荷叶装饰层（`waterDecorBlocks`, depth=102.4）不走单件淡出：它在 `LAYERS.fog=500` 之下随整张白雾统一遮罩；鱼(102) < 半透明水面(102.2) < 荷叶装饰(102.4) < 桥面(103) < 白雾(500) < 芦苇/角色 的层序未动，`src/world/cining-water.ts`、`CiningGarden.buildWaterSurface()` / `buildWaterDecor()` 未改。
- 全图常驻薄雾 TileSprite 的 `mistAlpha 0.055 / mistReducedAlpha 0.035` 是氛围层，不随已探索 alpha 派生，未改。

### 护栏与文档

- `test/cining-fog.test.ts`：更新为 0.13 并断言 `0.13 × 2 = 0.26`、未知 1 / 已探索 0.13 / 当前 0；新增源码护栏锁两处 `1 - CINING_FOG.exploredAlpha`、禁止 0.26/0.74 残留，并核对 `cining-garden-reveal` / `cining-lion-art` / `cining-garden` 的派生关系。
- `test/cining-garden-reveal.test.ts`：锁定未知 0 / 已探索 0.87 / 当前 1，`ciningRevealForCell` 同值。
- 原 `test/cining-garden-layers.test.ts`、`test/cining-lion-turn.test.ts` 的 `1 - CINING_FOG.exploredAlpha` 自动随真值变化；`test/cining-water-occlusion.test.ts` 等 268 护栏保持全绿。
- 同步 `docs/CINING-ACCEPTANCE.md` 历史读数注记并新增 269 记录。

### 验证（2026-12-20）

- `pnpm typecheck` exit 0；相关 vitest 7 文件 / 70 用例全绿（fog、garden-reveal、garden-layers、lion-turn、water-occlusion、garden、koi）；完整 `pnpm check` exit 0：主 vitest **278 文件 / 2840 用例**，vendor 四包 13/281、11/314、28/426、18/404 用例，`assets:check` 419 key / 419 URL，`assets:pass` 可走格 509 / 1782。日志 `.evidence/email/269/{typecheck,vitest-related,check}.log`。
- 真 Chromium headless，390×844 CSS / DPR 2 / 触屏，独立 dev server 端口 **5204**，脚本 `.evidence/email/269/verify-mail-269.mjs before|after`；报告 `.evidence/email/269/{before,after,report}.json`、`.evidence/email/269/pixel-evidence.json`、对照板 `.evidence/email/269/board-before-after.jpg`。预览不改存档/进度，console 0 error；改前/后同机位、同玩家与朝向、同视锥多边形、同 visible/explored 格集、同探索遮罩哈希。
- 白雾画布（576×864）格心实测：南门通道 [24,62]、北池石狮旁 [20,22]、西桥南池 [19,47] 均为 **α=66 → 33**（0.259 → 0.129，0.5×）；未知格 [22,58] / [17,25] 为 **255 → 255**；当前视野内圈 [24,66] / [20,26] / [19,43] 均为 **0 → 0**；整图画布 `alpha=255` 像素数前后完全一致（438993 / 417355 / 390157），平台值 `alpha=66` 峰迁到 `alpha=33`。
- 最终成图（非仅画布）5×5 物理像素均值：南门已探索格 RGB (119.14,127.49,126.00) → (99.31,110.94,109.37)，亮度 −17.26；北池石狮旁 −13.83；西桥南池 −14.07；三处未知格 [233,229,219] → [233,229,219]（Δ0），当前视野地面探针 Δ0。
- 268 复核：三机位运行期 8 锦鲤全 depth=102、水面罩层 Graphics depth=102.2、4 块荷叶 depth=102.4、两桥 103、白雾 500、8 芦苇 1289–1577、玩家 1331/1544/1831；池机位 `garden.debug` 为 3 水面 / 4 荷叶 / 8 鱼；改前后层序与冻结 t=0 的位置/帧一致，成图见对照板第三行。
- 证据路径与边界：截图 `after/*-390x844.png`（780×1688 px）、`before/*-390x844.png`、`board-before-after.jpg`、`pixel-evidence.json`；本轮未提交/推送、未发邮件、未打包 APK、未做实体手机验收。仅改白雾真值及测试/文档；`src/world/cining-fog.ts` 的视野几何、地图/碰撞/268 水域逻辑未动。

## 270 慈宁宫所有同款石灯显示宽高减半（2026-12-20）

用户邮件 uid=270（主题「avm-慈宁宫修改5」）原话：「这个灯以及所有一样的灯，宽高都调整到原本的一半。」
截图 `.evidence/email/270/img0.jpg`：南露台东侧 col38 两座同款石灯（道具格 `[38,61]` / `[38,68]`）列在主角右侧，灯体明显比主角大一圈。口径：8 座 `name: "lantern"` / key `img.map.ch01.cining.standee.lantern` 显示尺寸 **164×280 → 82×140 设计 px**（宽高各 0.5×）。

### 唯一真值与生成链路

- **唯一真值** `tools/compose-cining-map.py`：新增 `STANDEE_DISPLAY_FACTOR = { "lantern": 0.5 }`（相对默认 2× 显示的倍率）。`add_standee()` 按倍率把源 alpha 占位从 82×140 缩为 41×70（LANCZOS）后计算探针，输出 `w/h = aw*2/ah*2 = 82/140`；`x/y` 根底锚点（`cx, cy+34`）、`col/row` 锚定格、`flip` 不动。底图根脚接触影同比减半：`A.draw_contact_shadow(img, cx + 4*f, cy + 34, 26*f, 10*f, alpha=88)`（偏移 4→2、rx 26→13、ry 10→5）。**石灯素材不重切、不重生成**：`public/assets/img/map/ch01/cining/standees/lantern.webp` 保持 82×140，运行时按 1× 源图显示（原为 2× NEAREST）。
- **重生成**：`python3 tools/compose-cining-map.py` 重写 `src/world/cining-map.gen.ts`：8 条 lantern 全部 `w: 82, h: 140`，坐标/深度/锚定格与 `flip:false` 不变；旧 9 格探针（跨 col±1、含 row-3）收敛为锚定格 3 行 3 格（权重 0.533 / 0.12 / 0.053，合计 0.706）。同时更新 `src/assets/catalog.gen.json`（`pnpm assets:scan`：4 块地形字节 + mail 268 既有未登记 save_cining/terrain-2..5/water-deco-2..5 字节）。
- **产物字节差**：仅 `terrain-2/3/6/7.webp` 因石灯投影缩小变化：242,892→242,984 / 241,202→241,170 / 312,500→312,480 / 292,892→292,944 B；其余 4 块地形（terrain-0/1/4/5）、`water-deco-2..5.webp`、`silk-0..3.webp`、`core/save_cining.webp`、10 张立物 webp（含 lantern 本身）逐字节不变（sha256 对拍）。`CINING_MAP_STANDEES` 仍 84 处 / 10 类，无立物增删。
- **8 座坐标清单（根底锚点世界设计 px / 锚定格 / 深度 = ciningPropDepth(y)）**：
  1. `(528, 2996)` 格 `5,31`（道具格 `5,30`）深度 1390；
  2. `(1008, 5972)` 格 `10,62`（道具格 `10,61`）深度 1778；
  3. `(1008, 6644)` 格 `10,69`（道具格 `10,68`）深度 1865；
  4. `(1296, 2132)` 格 `13,22`（道具格 `13,21`）深度 1278；
  5. `(3408, 2132)` 格 `35,22`（道具格 `35,21`）深度 1278；
  6. `(3696, 5972)` 格 `38,62`（道具格 `38,61`）深度 1778；
  7. `(3696, 6644)` 格 `38,69`（道具格 `38,68`）深度 1865；
  8. `(3888, 3092)` 格 `40,32`（道具格 `40,31`）深度 1403。
- **不变项**：石灯不是碰撞体，通行仍只读 `CINING_ROOM_ASCII` 的 8 个 `o` 格 / `CINING_PROPS` 的 8 条 `kind:'lantern'`，`CiningGarden` 不读立物尺寸做碰撞；深度仍 `ciningPropDepth(meta.y)` 与角色同表；白雾三态仍由 `prepareCanopyReveal` / `ciningRevealForPreparedCanopy` 决定（unknown 隐藏 alpha 0 / explored alpha 0.87 / visible alpha 1），半尺寸探针仍覆盖灯体最大不透明格 `o` 与锚定格，`nearActor` 4 格规则不变。

### 护栏与文档

- `test/cining-visual-coherence.test.ts` 新增 4 条：① 8 座 `w=82 h=140`、key 一致不翻转、x/y/col/row/深度逐处等于清单，深度集合 `[1278,1390,1403,1778,1865]`；② 每座探针仅锚定格 3 行 3 格（0.533/0.12/0.053），不得残留旧左右列/更远行；③ 8 个 `o` 格与 `CINING_PROPS` 对应、立物数 8，Garden 只用 `setDisplaySize(meta.w, meta.h)` 且不写碰撞词；④ 生成器含 `STANDEE_DISPLAY_FACTOR = { "lantern": 0.5 }`、alpha 缩放、接触影同比缩放、`"w": aw * 2`，素材 webp 实测 82×140，生成物注释与 8 行 `w:82 h:140` 同步。
- `test/cining-garden-layers.test.ts` 新增 1 条：假场景实例化 `CiningGarden` 逐座断言 8 张石灯 Image `displayW=82, displayH=140`、`depth=ciningPropDepth(y)`、origin `(0.5,1)`；unknown 全隐；仅探索 `38,61` → 上方石灯 alpha 0.87 可见、相邻同款仍隐藏；加 `visible` 后 alpha 1。
- 同步 `docs/CINING-VISUAL-REVIEW.md` §14（坐标/探针表、实机对照）与本记录、`docs/CINING-ACCEPTANCE.md` 邮件 270 节。

### 验证（2026-12-20）

- `pnpm typecheck` exit 0；相关 vitest 8 文件 / 109 用例全绿（visual-coherence、garden-layers、garden、garden-reveal、garden-north、map、fog、water-occlusion）；完整 `pnpm check` exit 0：主 vitest **278 文件 / 2845 用例**全绿，vendor 四包 13/281、11/314、28/426、18/404 用例，`assets:check` 419 key / 419 URL，`assets:pass` 可走格 509 / 1782。日志 `.evidence/email/270/check.log`、`typecheck.log`、`vitest-related.log`、`assets-scan.log`。
- 真 Chromium headless，390×844 CSS / DPR 2 / 触屏，独立 dev server 新端口 **5205**（改前基线采完重启后再采改后），脚本 `.evidence/email/270/verify-mail-270.mjs before|after`；报告 `.evidence/email/270/report.json`（+`before.json`/`after.json`/`evidence.json`），`ok=true`，checks 全 true，console 0 error，预览不改存档三槽/进度键。
- **运行期调试快照**：`overview-all-8` 等 8 个状态逐座读取 8 张 Phaser lantern Image：改前 `displayWidth=164 displayHeight=280` → 改后 `displayWidth=82 displayHeight=140`（ratio 0.5/0.5），x/y/depth 8 处不变（1390/1778/1865/1278/1278/1778/1865/1403），origin `(0.5,1)`，`prepared.probeKeys` 全在锚定格（3 个/座）。对照机位 `east-pair-north`（用户截图位置 col38 两座灯，玩家 `[36,64]` 朝北）、`east-pair-east`（`[35,64]` 朝东两座灯同框当前可见）、`west-pair-north`（西侧 col10 两座灯）与 `overview-all-8`（整图已探索 + 相机 0.20× 单帧覆盖 8 座）。
- **白雾/减弱**：`fog-visible` 两座灯 visible alpha 1；`fog-explored`（玩家北侧 6 格朝北）两座灯 explored visible alpha 0.87；`fog-unknown`（预览 `spot=24,14` 朝北）8 座全 unknown alpha 0 隐藏，相机移到东侧两座灯未知区（`after/fog-unknown-east-area-390x844.png`）只见乳白雾与建筑轮廓、无异常石灯剪影；`reduced`（`prefers-reduced-motion: reduce`）`h.reduced=true`/`garden.debug().reduced=true`，900ms 内 8 锦鲤位置/朝向/帧零变化、红绸停第 0 帧，石灯仍 82×140 正常。
- 证据（全部 `.evidence/email/270/`）：对照板 `board-before-after.jpg`（三组同机位 before/after）、`board-overview-all-8.jpg`（8 座编号总览 before/after）、`board-fog-reduced.jpg`（改后白雾三态+reduced）、`board-user-ref-vs-after.jpg`（用户原图 vs 改后同位置）；390×844 CSS（780×1688 px）改后截图 `after/*-390x844.png` 8 张 + 改前 `before/*-390x844.png` 8 张；`report.json`/`before.json`/`after.json`/`evidence.json`；脚本 `verify-mail-270.mjs`/`make-evidence.py`；`before.log`/`after.log`/`regenerate.log`/`check.log`。
- 遗留/边界：仅表现尺寸、元数据、探针、底图投影与资源目录字节；未改碰撞/通行/白雾算法/存档/关卡判定；未提交/推送、未发邮件、未打包 APK、未做实体手机验收。

## 271 慈宁宫地图面板改用与御膳房同一套贴图预览（2026-12-21）

用户邮件 uid=271（2026-12-20T21:14:23+08:00，主题「avm-慈宁宫修改6」）原话：「慈宁宫的地图看起来跟御膳房不一样，不是御膳房这种带完整贴图的。是否没有复用逻辑？是的话请复用。」截图 `.evidence/email/271/img0.jpg`（慈宁宫米黄底示意格 + 分区标题、无场景贴图）对照 `img1.jpg`（御膳房暗色遮罩 + 完整贴图缩略图，未探索格涂黑，去过区域显示完整细节与分区名、金色玩家点）。核实：改前御膳房 `buildMapPreview()/openMap()` 与慈宁宫 `drawCiningMap()/CiningMapOverlay` 确实是两套独立实现（慈宁宫按 ASCII 字符填米黄/灰蓝色块，未读任何地形贴图）；本次不是复制样式，而是把两关合并到同一公共件。

### 公共件（唯一真值）

- **`src/ui/area-map-model.ts`（纯函数，不 import Phaser）**：`AREA_MAP_IGNORE_POINTER_MS = 160`、`AREA_MAP_PALETTE`（底色/未探索 `#05060a`、网格 `rgba(242,239,230,0.06)`、分区暗底 `rgba(5,6,10,0.62)` + 米黄字 `rgba(242,239,230,0.92)`、金点 `#ffd166`、外环 `rgba(255,209,102,0.75)`、朝向扇形 `rgba(255,209,102,0.55)`、边框 `rgba(242,239,230,0.22)`、marker 开 `#ffd166` / 关 `#aab3c0` / 暗描边）、`AREA_MAP_TEXTS`（`深色 = 还没去过` / `点任意处关闭`）、`AREA_MAP_SCRIM = { color: 0x05060a, alpha: 0.88 }`、`AREA_MAP_TEXT_STYLE`（标题 26 / 提示 16 / 关闭 18，颜色与描边同御膳房旧值）、`planAreaMapLayout()`（720×设计高内居中 y = height/2+18，标题 mapTop−30、提示 mapBottom+26、关闭 mapBottom+62，`fit = min(1, (H−260)/mapH, (W−56)/mapW)`；390×844 两关 `fit=1`，御膳房坐标与改前逐项相同）、`areaMapPointToDesign()`、`areaMapZoneSeen()`。
- **`src/ui/area-map-draw.ts`（`drawAreaMap(scene, spec, key)`，仅 type import Phaser，便于假 canvas 单测）**：两关唯一画布代码。① `#05060a` 铺底 → 底图：`terrain.single` 整图铺满（御膳房 `CH01_KITCHEN_ASSET_KEYS.map.kitchen`）或 `terrain.blocks` 逐块按 `col/row/cols/rows × tile` `drawImage` 拼（慈宁宫 8 块 terrain-0..7）；② 未探索格逐格 `fillRect(#05060a)` 整格涂黑 + 全图极淡网格；③ 分区名：`areaMapZoneSeen`（矩形内至少一格去过）才画，暗底条宽 `max(52, 文本宽+16)` × 高 20 + 米黄字 13px Songti；④ 可选 `markers`：门（矩形 + 关时中央竖闩）、桥（桥面线 + 上下栏杆，关时冷灰虚线 / 开时暖金实线）、狮（菱形）、出口（上箭头），全部暖金=开 / 冷灰=关 + 深色描边（`markerOutline`），形状区分不靠颜色；⑤ 玩家：可选朝向扇形（半径 11、±0.42rad，在金点之下）→ 暗晕 r7 → 金点 r4.5 → 金外环 r7.5（1.5px）；⑥ 外框 `rgba(242,239,230,0.22)` 2px；缺任何贴图或建 canvas 失败返回 `null`，不静默空画布。
- **`src/ui/area-map.ts`（`AreaMapOverlay` + `AreaMapController`）**：屏幕层容器 `setScrollFactor(0).setDepth(SCREEN_LAYERS.stamp + 2)`（实测 7042），遮罩 `AREA_MAP_SCRIM`，图按 `fit` 缩放，标题/提示/关闭用 `makeSceneText` 同款字号颜色描边。`AreaMapController.open(spec)` 统一处理：单实例互斥、可选 `signature` 缓存（同签名 + 纹理还在则复用，否则 `drawAreaMap` 重画；失败不打开）、打开后 `scene.time.now + 160` 防误触、`scene.input.on('pointerdown')` 任意处关闭（`isPointerCloseBlocked` 可让御膳房首次看地图教学聚光挡住关闭）、`close()` 收监听/销毁覆盖层/默认释放纹理（`keepTextureOnClose: true` 时保留，慈宁宫签名缓存用）、`reset()/destroy()` 供场景复用/关停释放纹理与签名。`onOpened(layout)` 给御膳房聚光提供 `layout.toDesign()` 与 `hideCloseHint()`。

### 两关接线（不复制画布 / 不复制打开逻辑）

- **御膳房 `src/scenes/ch01-kitchen-scene.ts`**：删除 `buildMapPreview()`、`onMapPointerDown()`、`destroyMapOverlay()` 及 `mapOpen/mapOverlay/mapIgnorePointerUntil`；改为 `areaMapCtl: AreaMapController` + `get mapOpen()`（沿用 `restoreControl()`/`canOpenQuests()`/`onBack()` 等既有 `this.mapOpen` 读取点）。`openMap(onLocated?)` 仍保留全部既有守卫（菜单/对话/卡面/转场/出招/结束），只把 `{ room, tile: 12, explored, terrain: { single: CH01_KITCHEN_ASSET_KEYS.map.kitchen }, zones: KITCHEN_ZONES, player }` 交给 `areaMap().open({ textureKey: 'kitchen-map-preview', title: '${room.title} · 地图', ... })`；打开成功后收底部操作条 `actionHidden=true` + 禁用摇杆；`isPointerCloseBlocked` 对应原 `if (this.tutorial?.active) return;`；`onClosed` 恢复 `actionHidden=false` + `restoreControl()`；`onLocated` 聚光用同一 `layout.toDesign(player.position)`（与旧公式逐值相同）。`closeMap()` 仅 `this.areaMapCtl?.close()`；`resetState()`/`onShutdown()` 调 `destroy()` 并置空。
- **慈宁宫 `src/scenes/ch01-cining-scene.ts`**：删除 `CiningMapOverlay/drawCiningMap` 直连、`mapOpen/mapOverlay/mapSignature/mapIgnorePointerUntil` 字段与 `onMapPointerDown()`；改为 `areaMapCtl: AreaMapController`（`keepTextureOnClose: true`、`onClosed: () => syncHud()`）+ `get mapOpen()`。`openMap()` 保留 `if (this.mapOpen || this.hardPaused() || this.enemies?.busy === true) return;`，构造 `CiningMapView` 后 `areaMap().open({ textureKey: CINING_MAP_TEXTURE_KEY, title: '${room.title} · 地图', signature: ciningMapSignature(view), draw: ciningAreaMapDrawSpec(view) })`；打开后 `look.reset()` + `syncHud()`；失败 `notify('地图绘制失败')`。`closeMap()` 仅委托 `close()`；`init()`/`onShutdown()` 调 `destroy()` 并置空（`destroy` 负责移除 `cining-map-preview` 纹理与签名）。`onBack()`（返回键）/HUD「地图」按钮再点一次仍走 `closeMap()`。
- **慈宁宫适配器 `src/ui/cining-map.ts`**：由 238 行画布/覆盖层实现缩为纯数据适配——`CINING_MAP_TEXTURE_KEY='cining-map-preview'`；`CINING_MAP_TERRAIN_BLOCKS` 把 `CINING_MAP_BLOCKS`（8 块 24×18）逐块映射为 `{ key: CINING_ASSET_KEYS.map.terrain[block.index], col, row, cols, rows }`（不手写资源 key）；`ciningAreaMapDrawSpec(view)` 返回 `{ room, tile: CINING_MAP_TILE=12, explored, terrain: { blocks }, zones: view.zones, markers: ciningMapMarkers(view), player: view.player, facingRad: ciningMapFacingWedge(view.facing) }`。**保留/迁移的附加信息**：门（西花门/东铃门/北拱门，开/关形状与颜色区分）、桥（西半桥/东半桥/双闩，开实线暖金 / 关虚线冷灰）、四狮（菱形，金=北庭已通 / 冷灰=未通）、出口（上箭头，完成金/未完冷灰）、玩家朝向扇形、14 个分区名（仅已去分区）全部保留；`ciningMapMarkers(view)` 仍只在整组门/桥/狮/出口/分区至少一格已探索时才输出（未探索一个不画）。
- **`src/ui/cining-map-model.ts`**：保留 `CINING_MAP_TILE`（11→**12**，48×72 → 576×864）、`CiningMapRect/GateSet/View`、`CiningMapMarker`、`ciningMapMarkers`、`ciningMapSignature`、`ciningMapFacingWedge`；删除旧米黄三态画法专用的 `CINING_MAP_COLORS` / `CiningMapTileStyle` / `ciningMapTileStyle`（带贴图预览不再按 ASCII 填色块）。

### 护栏与测试

- 新增 `test/area-map.test.ts`（14 条）：模型数值与御膳房旧值逐项对齐（布局 384×768 → 中心 797/标题 383/提示 1207/关闭 1243；`toDesign` 与旧公式同值；遮罩/字号/文案/160ms）；慈宁宫 576×864 在 720×1558 内不溢出、矮屏 fit 缩小仍不叠；假 canvas 逐条断言 `drawAreaMap`：单图铺满、未探索 `16−3` 格 `#05060a` 涂黑、6 条网格线 0.06、只画已去分区（未去不画）、玩家金点/外环/朝向扇形顺序与半径、8 块贴图 2 列 × 4 行 `drawImage` 目标矩形 `[0/288, 0/216/432/648, 288, 216]`、门/桥/狮/出口形状与开/关配色及暗描边、缺贴图返回 null；慈宁宫适配器 8 块坐标/key 与 `CINING_MAP_BLOCKS`/`CINING_ASSET_KEYS.map.terrain` 对齐、`ciningAreaMapDrawSpec` 全字段接线；源码级护栏：两场景都 `new AreaMapController` + `this.areaMap().open` + `close/destroy`，场景与适配器内无 `createCanvas/drawImage/makeSceneText/on('pointerdown')/setDepth` 第二份实现，全仓库地图 canvas 只在 `area-map-draw.ts`（1 处 `createCanvas`）。
- 更新 `test/cining-scene.test.ts`（旧三态米黄测试改为贴图预览数据/12px/适配器接线；init 断言改控制器复位；地图源码护栏改共享接线）、`test/cining-map-cache.test.ts`（签名交给公共控制器复用、`keepTextureOnClose:true`、销毁释放）、`test/kitchen-encounter-lifecycle.test.ts`（地图预览走公共 `drawAreaMap`/场景无画布代码；原生屏幕层控制器与三关闭路径；160ms/actionHidden/恢复回调）、`test/cining-scene-quests.test.ts`（openMap 切片终点改 `closeMap`）。`test/cining-map.test.ts`（28 条）、`test/cining-map-cache.test.ts` 原有模型/缓存用例保持通过。

### 验证（2026-12-21）

- `pnpm typecheck` exit 0；相关 vitest 8 文件 / **154 用例**全绿（`area-map`、`cining-scene`、`cining-map-cache`、`cining-scene-quests`、`kitchen-encounter-lifecycle`、`kitchen-movement`、`ch01-kitchen-guide`、`cining-map`）；完整 `pnpm check` exit 0：主 vitest **279 文件 / 2858 用例**（较上一轮 +1 文件 / +13 用例），vendor 四包 13/281、11/314、28/426、18/404 用例，`assets:check` 419 key / 419 URL，`assets:pass` 可走格 509 / 1782。日志 `.evidence/email/271/{typecheck,vitest-related,check}.log`。资源未增删，无需重跑 `assets:scan`。
- 真 Chromium headless，390×844 CSS / DPR 2 / 触屏 / 移动端，独立 dev server 新端口 **5206**（旧进程未复用），脚本 `.evidence/email/271/verify-mail-271.mjs before|after`（before 基线由改前旧代码重建于独立临时副本端口 5207 采集，未回滚工作树），报告 `.evidence/email/271/report.json` `ok=true`、15 项 checks 全 true、console 0 error、预览不改存档三槽/进度键。
- **慈宁宫部分探索**（677/3456 格；见 `after/cining-partial-390x844.png`）：纹理 576×864（12px/格，Image 显示 576×864@360,797，`fit=1`，容器 depth 7042、scrollFactor 0）；未探索黑格 `2739/2739` 内部像素全部 `#05060a`（另有 40 个未探索格被已去分区的标题条/玩家圆点覆盖，不计入纯黑判定）；已探索 `673/677` 有贴图细节（`stdL` 均值 15.39），与独立拼出的 8 块 1152×864 地形整图逐像素吻合 `635/677`（未吻合为分区名/标记/玩家覆盖，吻合格平均通道差 ≤2.5 判定线内）；去过的 6 个分区（南夹道/南岸三岔/断桥池/西花院/石花桥座/南露台）有米黄标题（wheat 像素 213–494），未去的 8 个（东石院/铜铃桥座/西廊/东廊/四狮水庭/北夹道/殿后夹道/往坤宁宫）标题区域 0 亮像素；玩家金点 5×5 邻近 25 像素全金、外环 24/24 方向暖色增量、朝北扇形相对纯地形暖色增量成立；西花门/西半桥标记可见（冷灰关态）。
- **慈宁宫全部探索**（3456/3456 格；`after/cining-full-390x844.png`）：整张彩色贴图铺满 576×864，未探索 0 格；`3447/3456` 格有贴图细节，`3335/3456` 格与拼图逐像素吻合（其余为 14 分区名 12 门/桥标记 4 狮 1 出口 1 玩家覆盖）；14 个分区名全部出现（wheat 158–739）；金点 + 外环 + 朝下扇形正确。对照板 `board-after-three-states.jpg` 可见金/灰色门桥狮出口、14 个分区名与完整宫苑地形。
- **御膳房对照（不回归）**：384×768（32×64@12px）纹理与改前逐项相同；Image 384×768@360,797、标题「御膳房 · 地图」383、提示 1207、关闭 1243、遮罩 `0x05060a/0.88`、depth 7042、三条文本字号/颜色/描边与改前 `before.json` 完全相等；未探索 `1609/1609` 纯黑、已探索 `414/419` 与整张 `img.map.ch01.kitchen` 逐像素吻合。改前/改后同机位整页截图 `beforeAfterPixelDiff.kitchen-map = 0`（0 像素变化）；与改代码前原始旧截图（`before-original/kitchen-map-390x844.png`，hud=1）裁掉顶部 HUD/工具条后的中央面板区域逐像素最大差 0（`baselineCrossCheck`）。
- **交互**（改后两关各一轮真键鼠）：打开后 160ms 内同一下 `pointerdown` 不关闭（防误触）；地图打开时按住 W 650ms 玩家位置不变（慈宁宫另断言巡逻敌人位置不变，世界暂停）；真实鼠标点击屏幕任意处关闭；关闭后按住 W 玩家恢复移动（慈宁宫巡逻恢复移动）；再次打开后按 `Escape`（框架 back 链 → `onBack`）关闭；御膳房打开时 `actionHidden=true`/摇杆禁用、关闭恢复；预览 localStorage 三槽+进度键全程不变。
- 证据（全部 `.evidence/email/271/`）：改前/改后对照板 `board-before-after.jpg`（三行：慈宁宫部分探索 / 慈宁宫全探索 / 御膳房对照）、改后三态板 `board-after-three-states.jpg`；390×844 CSS（780×1688 px）截图 `after/cining-partial-390x844.png`、`after/cining-full-390x844.png`、`after/kitchen-map-390x844.png` 与 `before/` 同名基线（`before-original/` 保留改代码前第一轮原始旧截图，hud=1）；`report.json` / `before.json` / `after.json` / `pixel-evidence.json`；脚本 `verify-mail-271.mjs` / `make-evidence.py` 与 `before.log` / `after.log` / `typecheck.log` / `vitest-related.log` / `check.log`。
- 边界/遗留：只改地图面板表现与共享模块，未改 `cining-map-model.ts` 纯标记/签名/朝向语义（除删旧米黄填色函数、`CINING_MAP_TILE` 11→12）、地图/碰撞/白雾/探索/存档/战斗/资源；未重跑 `tools/compose-cining-map.py`（直接使用现成 8 块已更新地形贴图），未新增素材；未 git commit/push、未发邮件、未打包 APK、未做实体手机验收。


## 272 慈宁宫海棠树按完整树冠重新切片（2026-12-21）

用户邮件 uid=272（主题「avm-慈宁宫修改7」）原话：「这颗桃花树，素材右边被裁剪了一点，显得很不自然。请想办法解决。」截图 `.evidence/email/272/img0.jpg`。

### 根因与修法（零 AI 计费，纯重新切片）

- 源图 `sheet-B-standees.png` 两格树冠完整（alpha>16：左上格 x 56..967 / y 99..950、右上格局部 x 60..959 / y 110..945）；根因是 `tools/slice-cining-materials.py` 旧切片窗口宽 940、右界 936（盛花）/894（枯枝），裁掉 x 936..967 / 894..959 的右侧花枝（alpha>16 共 1736 / 803 像素）。不需要重生成素材。
- 脚本改为 `TREE_CROP_WIDTH = 1080`、根脚中心由 `tree_root_cx()` 实测：盛花 460、枯枝 452（旧枯枝 424 偏左 28px）；纵向基线不变（y 82..938 / 92..938，只裁 y≥938 泥地/落瓣）；`build_tree_slice()` 断言源 bbox 距窗口左右 ≥24 源px、顶部 ≥8、输出切片左右 ≥8 整列 alpha==0。新增只读体检 `--check` / 反向自检 `--selftest`（不写文件）。
- 产物：`assets-src/cining-polish/slices/tree-bloom.png` 384×304（旧 334×304）、`tree-bare.png` 388×304（旧 338×304）；`public/assets/img/map/ch01/cining/standees/tree-bloom.webp` 56,204 B / `tree-bare.webp` 54,306 B（仍 q92/method=6）；最右 alpha>16 内容列距边界 11 / 12 px，完全透明列 9 / 9；与源图按新窗口重切的 alpha 逐像素相等（内容完整）。
- 重跑 `tools/compose-cining-map.py`：仅 `src/world/cining-map.gen.ts` 两株树立物变化——`tree-bloom w 668→768`、`tree-bare w 676→776`，h 仍 608，x/y/col/row/flip 与深度（1684 / 1709）不变；探针盛花 35→36 格、最大列 11→12（新增 (12,51,0.123) 等），枯枝 28 格、最大列 45→46（新增 (46,53,0.096) 等）；探针覆盖 alpha>24 树冠像素 99.66% / 97.29%（右 1/4 100% / 97.44%）。8 块地形、4 块水面装饰、4 张红绸、`core/save_cining.webp` 重生成后字节全部不变（底图树影/落瓣/红绸锚点不动）。
- 白雾/遮挡：`add_standee()` 自动按新 alpha 重算探针；`ciningRevealForPreparedCanopy` 逻辑与 nearActor 4 格规则未改；实机三态 visible alpha 1 / explored 0.87 / unknown 隐藏 0。通行/碰撞只读 ASCII 与 `CINING_PROPS`，不受立物 w/h 影响。

### 护栏与文档

- `test/cining-visual-coherence.test.ts` 新增 3 条（邮件 272）：切片/运行时 webp 右缘透明余量与源图 alpha 逐像素一致（含旧窗口自检判红）、gen 两株 w/h/锚点/翻转/深度/探针与切片重算一致、设计定位/红绸锚点不变与生成器不退回窄窗。
- 同步 `docs/CINING-VISUAL-REVIEW.md` §15、`docs/ASSET-CREDITS.md` §33、`docs/ASSET-PIPELINE.md`「慈宁宫海棠树切片护栏」。

### 验证（2026-12-21）

- `python3 tools/slice-cining-materials.py --check --selftest` exit 0（`ok=true`，`sourceChecked=true`，`failures=[]`）；旧切片体检 exit 1（右缘透明列 0、与源图重切不一致）。
- `python3 tools/slice-cining-materials.py` 重生 12 张切片：仅 4 个树文件（2 PNG + 2 webp）哈希变化；`python3 tools/compose-cining-map.py` 重生后仅 `src/world/cining-map.gen.ts` 两行树立物变化，其余生成资产哈希全部不变。
- `pnpm assets:scan`（427 文件）→ `pnpm assets:check`（419 key / 419 url）通过。
- 真 Chromium headless 390×844 CSS / DPR 2 / 触屏，独立 dev server 新端口 5208（旧进程未复用，采完已停）；`verify-mail-272.mjs before|after` 均 PASS（改后 checks: twoTrees / anchorsDepthUnchanged / previewNoSave / fogThreeStates / edgesNotCut / sourcePixelComplete / probesCoverRightCrown / terrainUnchanged / otherAssetsUnchanged 全 true，console 0 error）。
- `pnpm typecheck` exit 0；相关 vitest 11 文件 / 157 用例全绿（`test/cining-visual-coherence.test.ts` 18 条，其中邮件 272 新增 3 条；另有 garden / garden-layers / garden-reveal / garden-north / map / fog / water-occlusion / koi / map-cache / scene）；完整 `pnpm check` exit 0：主 vitest **279 文件 / 2861 用例**全绿，vendor 四包 13/281、11/314、28/426、18/404 用例，`assets:check` 419 key / 419 URL，`assets:pass` 可走格 509 / 1782。日志 `.evidence/email/272/{typecheck,vitest-related,check}.log`。
- 证据（全部 `.evidence/email/272/`）：对照板 `board-before-after.jpg`、`board-slice-right-edge.jpg`；390×844 改后截图 `after/west-bloom-centered-390x844.png`、`after/west-bloom-follow-390x844.png`、`after/west-bloom-hud-390x844.png`、`after/east-bare-centered-390x844.png`、`after/east-bare-follow-390x844.png` 与改前 `before/` 同名；`report.json`/`before.json`/`after.json`/`slice-check.json`/`slice-check-old.json`/`pixel-evidence.json`/`gen.diff`；脚本 `verify-mail-272.mjs`、`make-evidence.py`；日志 `verify-before.log`/`verify-after.log`/`regenerate-slice.log`/`regenerate-compose.log`/`typecheck.log`/`vitest-related.log`/`check.log`。
- 遗留/边界：仅重新切片 + 元数据/探针；未改通行/碰撞/白雾算法/剧情/存档/红绸落点；零 AI 计费；未 git commit/push、未发邮件、未打包 APK、未做实体手机验收。

## 273 慈宁宫白雾：主角离开后已擦开区域又变回浓白（2026-12-21）

用户邮件 uid=273 原文：「这里白雾区域在主角离开之后又会变回去。请修复这个问题。」两张 530×1188 真机截图（`.evidence/email/273/img0.jpg` / `img1.jpg`）：西花院铜镜一带，img0 主角贴墙站立、左下方蓝灰地砖与墙体已擦开；img1 主角向右走开几步后，原先那片区域又变回浓白雾。只移动、不开箱、不触发机关即可发生。

### 根因（三态白雾的「雾面笔触」与「探索遮罩/explored」不同源）

- 慈宁宫白雾每帧整张重画：`CiningFog.renderFog()` = 全乳白底（`CINING_FOG.color`）→ 按 `exploredCanvas` 擦出已探索浅雾（`destination-out, globalAlpha = 1 - CINING_FOG.exploredAlpha` = 0.87，剩 0.13）→ 再按当前视野 `paintVision()` 擦清楚。**离开后能留下什么，只由探索遮罩与 `explored` 集合决定**。
- `CiningFog.paintVision()` 有三支笔：120° 视锥地面扇形（`floorPoints`）、命中的第一层整格墙（`wallTiles`）、**脚底 2.5 格全向环境光**（`polygon.ambient`，不看朝向、不被墙挡的圆）。前两支对 `surface === 'mask'` 与 `'fog'` 都画；唯独 `ambient` 整段被写在 `if (surface === 'fog') { featherVisionEdges(...); if (polygon.ambient) { destination-out 径向渐隐擦除 } }` 里 —— **只在雾面擦亮，探索遮罩上不写一笔**（对比：御膳房 `ch01-kitchen-scene.ts` 的 `paintVision()` 第 3265 行 `if (polygon.ambient)` 对两种 surface 都执行，从未漏掉）。
- 场景 `updateVision()` 的 `explored` 口径只取 `tilesInPolygon(this.room, player.position, polygon.points, polygon.wallTiles)`（120° 视锥 ∪ 第一层墙格）去累加 `this.explored`；`tilesInPolygon()` 不含环境光圈 —— 于是站定瞬间，脚后方/侧面被环境光擦亮的格子 `fog alpha` 已到 0~200（已擦开），但 `explored=false、mask alpha=0`；`recorded` 也从未收录它们。玩家一移动（>6px）或转向（>0.02rad），`fog.update()` 重画：这些旧格既不在遮罩、又不在新视锥/新环境光圈里，直接回到未探索的 `alpha=255` 浓白。这是渲染笔触漏记 + `explored` 格集漏收的同一处根因，与 269 把 `exploredAlpha` 从 0.26 降到 0.13 无关（0.26 时只是浓白略不明显）；3a8a27f 对 `cining-fog.ts` 只改了这一个常量，没有引入新逻辑。
- 实机数值（改前 `before.json`，[12,48] 朝上站定后真键盘 ArrowRight 走到 [15,48] 朝右）：站定时 `litUnrecordedCount=17`（被擦亮却不在 explored：如 `11,48`/`12,49` fog α=0、`10,48` α=132、`12,50` α=151、`11,50` α=200，全部 mask=0）；离开后旧位置 10 格整块回退到 α=255/mask=0/unknown（`11,48`、`12,49`、`10,48`、`11,49`、`10,49`、`11,50`、`12,50` 等），只有站定时就在视锥里的 `12,47`（关着的西花门第一层墙格）等保留 α=33。explored 266→295（离开时）。

### 修法（唯一真值仍是 `CINING_FOG` / vision 几何）

- `src/world/cining-fog.ts` `paintVision()`：`polygon.ambient` 移出 `surface === 'fog'` 的语句体，对两种表面都画 —— 雾面仍是 `destination-out` 径向渐隐 `erase(1)→erase(0)`（脚下清楚有过渡）；探索遮罩侧 `source-over` 画**实心白圆** `rgba(255,255,255,1)`（半径 `polygon.ambient.radius / CINING_FOG.scale`，只增不减、不羽化）。数值仍只读 `CINING_FOG`，不新增第二套浅雾常数。
- `src/map/core/vision.ts` 新增纯函数 `tilesInAmbient(room, origin, radius)`：与雾面环境光同源（按格心、圆半径、不分朝向、不被墙挡；radius ≤0/NaN 返回空集）。
- `src/scenes/ch01-cining-scene.ts` `updateVision()`：`tilesInAmbient(this.room, this.player.position, polygon.ambient?.radius ?? 0)` 的格子并入 `this.explored`（只增不减 → 同时触发 `added` 的探索防抖落盘/地图/立物三态/探索遮罩补圈）；**只并入 explored、不并入 `visible`** —— `visible` 仍是 120° 视锥格，敌人 `ciningReveal` / 宝箱 `visible` 判定口径不变。
- 机制（已写进 AGENTS.md 规则 64）：三态雾「雾面上擦开的每一笔，探索遮罩上都要有对应的一笔，explored 集合也要同源收录」。以后新增任何擦除笔触（环境光/剧情揭示/新锥形）先同时补遮罩笔触与 explored 收录，不要靠调亮 `exploredAlpha` 或只在雾面上补擦。

### 护栏与文档

- `test/cining-fog.test.ts` 新增 4 条：①`paintVision()` 源码护栏 —— `polygon.ambient` 不被关在 `surface === 'fog'` 里，遮罩侧 `source-over` 实心白圆、雾面侧 `destination-out` 径向渐隐，羽化分支不含 ambient；②`tilesInAmbient` 纯函数（背后/侧面格在圈内、隔墙也照、3 格外不在、半径 0/NaN 为空）；③**真实地图回归**：用 `ciningRoom(newCiningState())` + 真实 `castVisionPolygon`，[12,48] 朝上 → [15,48] 朝右；站定时 `12,49`/`11,48`/`13,48`/`12,50` 不在 `tilesInPolygon` 视锥但在 `tilesInAmbient` 环境光里并进入 `explored`；离开后不在新视锥/新环境光里，`ciningFogState='explored'`、`ciningFogAlpha=0.13`（不是 `unknown` 的 1.0）；真正未去过的 `30,30` 仍 unknown 1.0；视锥内已探索的 `12,47` 对照离开后仍浅雾。
- `test/cining-scene.test.ts` 新增 1 条：`updateVision` 导入并调用 `tilesInAmbient(this.room, this.player.position, polygon.ambient?.radius ?? 0)`，把 `ambientTiles` 只并入 `explored`（带 `added=true`）、不并入 `visible`。
- 同步 AGENTS.md 规则 64（三态白雾铁律）。

### 验证（2026-12-21）

- `pnpm typecheck` exit 0；相关 vitest 48 文件 / **684 用例**全绿（全部 `cining-*.test.ts` + `kitchen-fog-memory` + `vision*` + `kitchen-vision-wall-*` + `beautify-wp4-kitchen` + `area-map`；日志 `.evidence/email/273/vitest-related.log`）。
- 完整 `pnpm check` exit 0：主 vitest **280 文件 / 2881 用例**全绿；vendor 四包 13/281、11/314、28/426、18/404 全绿；`assets:check` 419 key / 419 URL；`assets:pass` 可走格 509 / 1782 与 RoomDef/pass-grid 一致（日志 `.evidence/email/273/check.log`）。
- 真 Chromium headless 390×844 CSS / DPR 2 / 触屏，独立 dev server 端口 **5215**（自起自停），脚本 `.evidence/email/273/verify-mail-273.mjs before|after`：两阶段均 PASS、console 0 error、预览不写存档（`avm.progress.v1` / `avm.run.v1` / 三槽逐键比对相同）。机位与走位：传送到铜镜旁 `[12,48]` 朝上 → 真键盘 `ArrowRight` 走到 `[15,48]` 朝右。
- 改后读数（`after.json` / `report.json`）：站定 `[12,48]` 朝上 `explored=292`、`visible=4`、`litUnrecorded=0`；走开后 `[15,48]` 朝右 `explored=319`（离开瞬间）、`visible=6`、`revertedFromStand=0`（改前 10 格回退）：

| 格（角色 `.`/`#`） | 改前站定 α/mask/explored → 走开后 α/mask/explored | 改后站定 α/mask/explored → 走开后 α/mask/explored |
| --- | --- | --- |
| `12,49` 正后方地板 | 0 / 0 / false → **255 / 0 / false（回退）** | 0 / 255 / true → **33 / 255 / true** |
| `11,48` 左侧地板 | 0 / 0 / false → **255 / 0 / false（回退）** | 0 / 255 / true → **33 / 255 / true** |
| `10,48` 左两格地板 | 132 / 0 / false → **255 / 0 / false（回退）** | 17 / 255 / true → **33 / 255 / true** |
| `12,50` 下方两格地板 | 151 / 0 / false → **255 / 0 / false（回退）** | 20 / 255 / true → **33 / 255 / true** |
| `11,50` 左下地板 | 200 / 0 / false → **255 / 0 / false（回退）** | 26 / 255 / true → **33 / 255 / true** |
| `12,47` 视锥内第一层墙格（对照） | 0 / 255 / true → 33 / 255 / true | 0 / 255 / true → 33 / 255 / true |
| `15,48` 走开后新位置 | 255 / 0 / false → 0 / 255 / true（当前视野） | 255 / 0 / false → 0 / 255 / true（当前视野） |

- 33 = 圆整 `255 × 0.13`（已探索浅雾档）；改后旧位置整圈保持浅雾、不再回浓白；`13,49` 因站在新位置时仍在 2.5 格环境光边缘带内为过渡值（改后 α=13），不是回退。离开后仅剩 1 像素级毛边格 `16,52`（α=248、mask=8，擦除量 <3%、肉眼不可见，是相邻已探索格柔边圆的抗锯齿余量，不在被擦亮集合内）。
- 证据（全部 `.evidence/email/273/`）：改前 `before/stand-12-48-390x844.png`、`before/left-15-48-390x844.png`、`before.json`；改后 `after/stand-12-48-390x844.png`、`after/left-15-48-390x844.png`、`after.json`；对照 `report.json`；日志 `vitest-related.log`、`check.log`、`dev-5215.log`；脚本 `verify-mail-273.mjs`（另有探索脚本 `explore-probe.mjs` / `explore-probe2.mjs` / `debug-1652.mjs`）。截图均为 780×1688 物理像素（390×844 CSS / DPR 2）。
- 遗留/边界：只改慈宁宫白雾遮罩/explored 同源、回归测试与文档；`CINING_FOG` 数值与三态函数未改，御膳房黑幕、敌人/宝箱 `visible` 口径、地图/碰撞/存档结构未改；未 git commit/push、未发邮件、未打包 APK、未做实体手机验收。御膳房 `explored` 集合历史上也不含 ambient 格（但它 `paintVision` 两表面都画 ambient，视觉不回退），按范围未动，留作后续统一项。

## 275 慈宁宫开幕剧本（2026-12-21 邮件 uid=275）

> 本条更新了上文「慈宁宫无剧情/无对白/无新增过场」的旧描述：C2 的探索玩法、路线、机关、宝箱、敌人不变，但**首次从御膳房正式进入慈宁宫**会先播一段 28 句/拍的开幕剧本（第二次及以后进入仍直接自由探索）。2026-12-21 用户拍板润色：旁白统一第二人称「你」，台词按审校稿修订，并在周全拒绝太监带路前插入 1 句内心独白（28 句）。

### 用户原文要点（`.evidence/email/275/body.txt`）

1. **A（御膳房补台词）**：「之前御膳房剧情里加几句，通过老麦和老肯明确一下，楚公公是让他们传膳到养心殿。」
2. **B（慈宁宫开幕）**：# 进场时（此时周全为老麦形象）→ 周全找老郑、问路 → 太监从前方走过 → 拍背 → 太监惊叹号气泡+转身 → 28 句对话（汉堡可乐、忘了养心殿怎么走、「贵人」变脸、沉默、路线、「大安宫那位爷」阴阳怪气、太上皇）→ 太监转身要走、周全变回原样掏出匕首刺击 → 太监「哎……哟……喂……」→ 周全变成太监的样子 → 太监形态最后一句「养心殿……先得出了这慈宁宫。老郑，你可别出事。」

### 唯一真值与节拍表

- 文案唯一真值：`src/story/ch01-cining-opening.ts` 的 `CINING_OPENING_BEATS`（= `CINING_OPENING_LINES` 28 句 + 6 个演出节拍 token）；场景不硬编码台词；舞台指示（`（此时周全为老麦形象）` / `（惊叹号气泡）（转身）` / `（冷笑，嘲讽）`）不进台词正文，映射到 `actor` 与 `cues`。旁白/动作行 `speaker: '旁白'`（面板不显示名字、走旁白配色、收立绘）**统一第二人称「你」**；周全内心独白保留全角括号；沉默统一双省略号 `…………`；太监台词显示名仍为「太监」，带稳定 `role: 'cining-eunuch'`；最后一句说话人 `周全（太监形态）`。初稿原文仍留在 `.evidence/email/275/body.txt` 作为来源存档，现行台词以本表与单测快照为准。

| lineIndex | 说话人 | 主角世界外观 | 太监 NPC / 节拍 | 现行台词（2026-12-21 润色稿） |
| --- | --- | --- | --- | --- |
| 0 | 周全 | oldMai | offstage | 得赶紧找到老郑。刚才那两个厨子说得明白——楚公公让他们把膳送到养心殿，老郑就在那儿。可这养心殿……怎么走来着？ |
| 1 | 旁白 | oldMai | walking · `eunuch-cross` 从前方走过 | 这时，一个太监从你前方走过。 |
| 2 | 周全 | oldMai | stopped | 不如，问问路？ |
| 3 | 旁白 | oldMai | approached · `approach-pat` 自动走近+拍背 | 你走上前，轻轻拍了拍太监的后背。 |
| 4 | 太监 | oldMai | turned · `eunuch-turn` 惊叹号气泡+转身 | 欸？麦御厨？咱家正要去御膳房寻您，倒在这儿碰上了——省得再跑一趟腿了。 |
| 5 | 周全 | oldMai | turned | 找我？ |
| 6 | 太监 | oldMai | turned | 可不是嘛。皇上啊，刚啃了俩香辣鸡腿堡，嘴里又干又辣，拍着桌子打发咱家来找您，劳驾您呐，再带两杯快乐水来。 |
| 7 | 周全 | oldMai | turned | 那皇上还是在养心殿吗？ |
| 8 | 太监 | oldMai | turned | 是啊。皇上除了上朝，哪天不在那儿？ |
| 9 | 周全 | oldMai | turned | 那个……这位公公，今儿养心殿那条道，怎么走来着？我这一急，叫御膳房的油烟给熏忘了。您给指个路？ |
| 10 | 太监 | oldMai | turned | 您忘了？您一天往养心殿跑十几趟，闭着眼都该摸得着道儿啊。 |
| 11 | 周全 | oldMai | turned | 我这不是贵人多忘事嘛。 |
| 12 | 太监 | oldMai | turned | 贵人？哟——麦御厨如今，真拿自个儿当贵人了。 |
| 13 | 旁白 | oldMai | turned | 太监直勾勾地盯着你，半晌没吭声。你这才意识到自己说错了话。 |
| 14 | 周全 | oldMai | turned | ………… |
| 15 | 太监 | oldMai | turned | 也是。您现在是贵人了，可不得多忘事嘛。走，咱家带您去吧。 |
| 16 | 周全 | oldMai | turned | （不成，我这变身坚持不了太久，一会儿就露馅了。） |
| 17 | 周全 | oldMai | turned | 不用不用。我这快乐水还得现熬，总不能叫您干等着。您先回去复命，我随后就到。先跟我说说，怎么走吧？ |
| 18 | 太监 | oldMai | turned | 那养心殿啊，打这儿往北，顺着宫墙再往东一绕就到了。不过麦御厨，有句话不知咱家当讲不当讲。 |
| 19 | 周全 | oldMai | turned | 您说。 |
| 20 | 太监 | oldMai | turned · `eunuch-sneer` 冷笑嘲讽表情气泡 | 这人呐，最怕一朝得宠，就忘了自己几斤几两。大安宫那位爷，可还康健着呢——心里可得掂量掂量，别到时候吃不了兜着走。 |
| 21 | 周全 | oldMai | turned | （啥情况？怎么突然阴阳怪气起来了。合着这老麦平时得有多招人恨啊？不对，他这话里有话啊……） |
| 22 | 周全 | oldMai | turned | 大安宫那位爷？您说的，可是太上皇吗？ |
| 23 | 太监 | oldMai | turned | 哟——看来您心里门儿清啊，咱家还当您得了新主子的宠，连这茬儿都忘了呢。得了，赶紧去准备那什么……快乐水吧，皇上可得等急了。 |
| 24 | 旁白 | **zhou** | struck · `revert-stab` 变回原样+匕首刺击 | 太监哼了一声，转身就要走。你突然变回了原本的模样，掏出匕首狠狠向前一戳。 |
| 25 | 太监 | zhou | struck · 受击前倾/红闪 | 哎……哟……喂…… |
| 26 | 旁白 | **eunuch** | gone · `transform-eunuch` 白闪/善变音效 | 白光一闪，站在原地的已是那太监的模样。 |
| 27 | 周全（太监形态） | eunuch | gone | 养心殿……先得出了这慈宁宫。老郑，你可别出事。 |

走位唯一真值 `CINING_OPENING_STAGE`（均在真实地图可站）：太监沿 row 68 从 `[20,68]` 走到 `[26,68]` 面朝东；周全从出生点 `[24,70]` 经 `[24,69]` 走到 `[25,68]`（太监背后）面朝东拍背；被拍后太监转向西（面朝主角）并冒惊叹号气泡。节拍/外观/NPC 状态由纯函数 `openingBeatAt/openingActorAt/openingCuesAt/openingNpcAt` 给出，场景只按 `openingCuesAt(index)` 分发表演。

### 进入与存档口径（`run.cining.openingSeen`）

- `CiningState` / `CiningSnapshotV1` 新增 `openingSeen: boolean`（`newCiningState()=false`，白名单序列化与 `sanitizeCiningSnapshot()` 保留；不占 `run.flags`）。
- **旧档兼容**：旧快照没有 `openingSeen` 字段时，若已有任意本区进度（`explored.length>0` / `chests` / `cleared` / `keyDrop` / 门桥 / `completed` / `hasKey`）视为已进过慈宁宫、`openingSeen=true`；完全没有进度（如旧档停在 `kitchen.done` 尚未踏入慈宁宫）为 `false`，首次进入补播一次。显式布尔字段以其为准（中途退出时仍为 false）。
- **唯一进入判定** `decideCiningOpeningEntry({ preview, previewPhase, restored, battleReturn, openingSeen })`：
  - 正式首次进入（御膳房 `showDone()` 白闪转入 `ch01Cining { resume:'explore' }`，无读档/无返场）且 `openingSeen=false` → `play`；
  - 已看过（`openingSeen=true`，包括从御膳房回程、标题继续已看过的档）→ `skip`；
  - 读档（`restore`）/战斗返场（`returnData`）→ 不播；若旧档 `openingSeen=false` → `skip-mark-seen`（跳过并置真，避免之后回程误触）；
  - 预览：只有 `phase=opening` 才 `play`（可反复看、不写盘）；默认 `phase=explore` 仍是原有自由探索，`CINING` 预览 `spot/debug` 行为不变。
- **中途退出/刷新**：开幕中不写 `openingSeen`；`create()` 已写检查点 `cining.explore`，下次从标题继续会得到 `openingSeen=false` 并从第一句重新播（确定、不卡死）。开幕进行中 `saveAvailability` 用 `cutscene: this.openingActive` 禁手动存档，避免把半截演出存成可玩局面。
- **收尾置真**：自然播完与跳过走同一个 `finishOpening()` → `this.state.openingSeen = true; this.commitStateNow();`；正式写 `avm.run.v1`，预览只写 `FieldBag` 内存样本（不碰 localStorage）。

### 立绘与替身方案

- **替身**：复用并扩展 `src/actors/cining-disguise.ts` 的 `CiningDisguiseBody` 支持 `oldMai` / `eunuch` / `guard`（`KITCHEN_CAST.oldMai` 与 `KITCHEN_CAST.eunuch` 八方向站姿 + 20 帧行走 + 脚底阴影，等比 `castScale()`，不拉伸、不用周全贴图染色）；新增 `setFacing`（转身）、`playBump`（拍背短促前探，tween 叠在 `update` 脚底坐标上不互抢）、`playHit`（受击前倾角度）、`flash`（满足公共攻击控制器 `ExploreAttackActor` 接口）。`ch01.kitchen` 已在 `ch01Cining` requires 内，素材闭包覆盖 oldMai/eunuch 的八向站走。
- **刺击**：复用公共 `ExploreAttackController`（与御膳房/慈宁宫探索攻击同一份时间线：冲刺 → `CH01_Q_BACKSTAB` 8 帧逐帧刺击 → 命中帧红闪/白闪/斜斩/冲击环/火花 → 收势复位）；场景不直接调用 `showStrikeFrame`/`setStrikeOverride`。受击真太监 `playHit` 前倾，下一句喊「哎……哟……喂……」。
- **立绘**：`src/story/portraits.ts` 的 `img.char.portrait.eunuch`（`ch01.portraits`，label「太监 · 半身立绘（慈宁宫开幕专属）」，url `assets/img/character/ch01/portrait_eunuch.png`）：初版（邮件 275）曾临时复用金殿侍卫图；**用户随后要求「太监立绘请重新生成」**，已改由游戏素材大师 Seedream 5.5 原生 Alpha 新生成（job `imxxc738v0f749d`，2 张采用第 2 张 `out/img-01.png`，`tools/make-eunuch-portrait.py` 裁成 720×900 RGBA、透明底、内容 615×887、左右透明边 52/53px、四角 alpha=0，616,363 B）。青白瘦脸、黑色圆顶内侍帽（银顶珠 + 两侧垂带）、深蓝圆领袍白领边与暗纹补子，与游戏内 `KITCHEN_CAST.eunuch` 造型一致；不再复用 `portrait_shiwei.png`（金殿侍卫原图保持不动）。慈宁宫模块与舞台 requires 保留 `ch01.portraits`，不必为一张脸加载 9 MB 的 `cutscene.ch01palace`。来源/提示词/参数/证据见 `docs/ASSET-CREDITS.md` §46、`.evidence/eunuch-portrait/report.json`。
  - 全局「太监」保持 `null`（御膳房巡逻幻影口径不变）；本剧本太监行带 `role: 'cining-eunuch'` → 太监立绘（右侧）；`周全（太监形态）` 在 `SPEAKER_PORTRAITS` 有精确表项（同一张太监立绘），且 `basePortraitForSpeaker` 先查精确表项再走 `includes('周全')` 兜底，避免挂上周全面孔；`emotionPortraitKey` 对精确表项优先，不给太监形态套周全差分。
  - 对话面板：`src/ui/cining-hud.ts` 增加 `dialogueVisible` 分支，复用 `buildDialoguePanel` + `buildStageHeader`（跳过/自动/快进/记录/菜单）；场景 `new DialoguePlayer` + `new DialoguePortrait` + `alignForLine(event.line)` + `DialogueReading` + `StoryControls` + `DialogueHistory`，与寝室/御膳房/金殿同一套；旁白收脸，谁开口显示谁的立绘。
- **观感护栏**：开场落点在地图最南端，正常相机边界会把玩家压在画面底部被面板盖住；开幕期间临时把相机下边界放宽一屏并 `centerOn(player.x, player.y - 40)`（只挪位置，不改 `cameras.main.zoom`），让老麦/太监/周全/太监替身完整露在对话框上方；收尾恢复原边界并 `centerOn`。reduced 下不做强白闪/震屏/拍背位移/受击摆动，但台词、惊叹号/冷笑气泡/外观阶段与状态变化不丢。

### 护栏

- 新增 `test/ch01-cining-opening.test.ts`：28 句 speaker/text 全量快照逐字（2026-12-21 用户拍板润色稿）+ 旁白第二人称「你」（不再出现「周全」）；舞台指示不混进台词；68/44 字分页与行首禁则；场景/HUD 不硬编码台词且接公共 `buildDialoguePanel`；6 节拍顺序/外观三阶段/NPC 状态/走位可站；立绘映射（全局太监 null、本剧本角色太监脸、周全（太监形态）太监脸）、逐句 `reducePortraitForLine`；资源 key/bundle/720×900 RGBA/requires/舞台目录 `phase=opening`；替身演员能力；`decideCiningOpeningEntry` 全分支；`openingSeen` 默认/旧档推断/往返；预览不写盘；跳过幂等/清理/`lifecycle` 守卫/SHUTDOWN/存档口径/`openingSeen` 唯一写点；御膳房新增台词逐字、原台词语句与 `FLIGHT_KILL_TRANSFORM_INDEX=3` 不变。
- 更新 `test/dialogue-portrait-registry.test.ts`（把新剧本纳入说话人表检查与场景 bundle 闭包）、`test/dialogue-linebreak.test.ts`（新剧本逐页折行检查）。既有 `cining-*`/`kitchen-*`/`explore-attack-shared`/`sprite-pose`/`attack-slot`/`sneak-button-visibility`/`area-map` 等全部保持通过。
- 实机脚本 `.evidence/email/275/verify-mail-275.mjs`（自起 dev server 5217、真 Chromium 153、390×844 CSS/DPR2/触屏）：预览完整走完 27 句（真实触屏点击推进）、跳过幂等、默认 explore 不播、正式流程（标题 + 既有 `kitchen.done` 检查点 + 动态 import 同一 `enterModule`）首次播放/自然收尾写盘/回程再次进入不重播/刷新后标题继续不重播、4 个视口（360×844 / 390×844 / 430×932 / 788×844，另 390×844 大字 2 页）布局探针、预览零写盘、console error=0、刺击→变身 GIF。

### 验证数据（2026-12-21）

> 以下为邮件 275 初稿（27 句）的验证记录；2026-12-21 用户拍板润色后现行台词为 28 句（见上表与单测快照），初稿实机证据保留作历史存档。

- `pnpm typecheck` exit 0。
- 相关 vitest（58 文件 / 883 用例）全绿；完整 `pnpm check` **exit 0**：`typecheck` 通过；主 vitest **282 文件 / 2926 用例**全绿（含新增 28 用例）；vendor 四包 13/281、11/314、28/426、18/404 全绿；`assets:scan` 428 文件（catalog 不变）、`assets:check` **421 key / 421 URL**；`assets:pass` 可走格 509/1782 与 RoomDef/pass-grid 一致。日志 `.evidence/email/275/typecheck.log`、`vitest-related.log`、`assets-check.log`、`check.log`。
- 实机 `.evidence/email/275/report.json`：`pass=true`，24 项 checks 全绿；台词日志 27 条 `lineIndex=0..26` 与原文快照逐字一致；节拍日志顺序 `eunuch-cross, approach-pat, eunuch-turn, eunuch-sneer, revert-stab, transform-eunuch`；外观 `oldMai`（0–22）→ `zhou`（23–24）→ `eunuch`（25–26）→ 收尾恢复 `zhou`；惊叹号气泡 `surprised`（第 4 句）与冷笑气泡 `annoyed`（第 19 句）挂太监头顶；刺击时 `attackStrikePlaying=true` 且变回周全本体贴图；变成太监后真太监 `npcVisible=false`、主角替身 `bodyVisible=true`；最后一句 `speaker='周全（太监形态）'`、`portraitKey='img.char.portrait.eunuch'`；收尾 `controlEnabled=true`，实测按 D 键移动（约 +142px）；预览 localStorage 存档键前后一致（仅 `avm.settings.v1`，无 progress/run/槽位写入）；跳过在第 4 句后 `active=false/finished=true/seen=true/actor=zhou/立绘清/气泡清`，重复调用幂等，跳过后可移动，重开预览从第 0 句老麦形象重播；正式首次 `preview=false/opening.active=true/actor=oldMai/run.cining.openingSeen=false（run 尚未落盘）`，播完 27 句后 `avm.run.v1.cining.openingSeen=true`；从慈宁宫→御膳房（fromCining）→慈宁宫 `opening.active=false`；刷新后标题继续 `opening.active=false` 且可操作。布局：360/430/788/390 面板均在 720 设计框内且 `playerScreenY`（884/820.5/694.5/819）低于面板顶（1469/1342/1090/1319）、第 16 句时太监也在面板上方，zoom=1；390 大字模式第 0 句 2 页、第 16 句 2 页翻页成功。御膳房新增两屏会话同样实机捕获：老肯「楚公公吩咐的，是让咱俩把这趟膳传到养心殿，给皇上送去的。」/ 老麦「对啊，皇上还在养心殿等着呢，赶紧端菜走人！」，说话人立绘分别为老肯/老麦，console error=0。GIF 360×779、9 帧、588,557 bytes。
- 证据（全部 `.evidence/email/275/`）：`verify-mail-275.mjs`、`report.json`；关键句截图 `01-enter-oldmai.png`、`02-eunuch-cross.png`、`02b-ask-way.png`、`03-approach-pat.png`、`04-eunuch-turn-bubble.png`、`05-eunuch-burger-cola.png`、`05b-eunuch-route.png`、`05c-zhou-inner.png`、`05d-emperor-father.png`、`06-silence.png`、`06b-eunuch-sneer.png`、`07-revert-stab.png`、`07b-eunuch-cry.png`、`08-transform-eunuch.png`、`09-final-eunuch-form.png`、`10-explore-restored.png`、`10b-after-move.png`；`opening-strike-transform.gif` + `keyframes/frame-00..08.jpg`；`skip-restored.png`、`skip-replay.png`；`11-formal-first-entry.png`、`12-reentry-no-replay.png`；御膳房 `13-kitchen-takedown-talk-context.png`、`14-kitchen-added-laoken.png`、`15-kitchen-added-laomai.png`；布局 `layout-360x844-*.png`、`layout-430x932-*.png`、`layout-788x844-*.png`、`layout-390x844-16-p1/p2.png`。
- 遗留/需用户拍板：①~~立绘复用金殿太监/侍卫那张蓝袍半身图（未新生成美术）~~ → **已按用户新要求「太监立绘请重新生成」完成专属新图**（2026-12-21，job `imxxc738v0f749d` 2 张取第 2 张，`assets/img/character/ch01/portrait_eunuch.png`，720×900 RGBA，详见 `docs/ASSET-CREDITS.md` §46 与 `.evidence/eunuch-portrait/report.json`）；后续是否满意表情/帽子/画风可按用户反馈微调。②最后一句后收尾按「恢复周全本体进入自由探索」（遵守「收尾恢复玩家本体」口径），剧情上此刻顶着太监脸，探索期默认仍为周全本体（善变玩法原有背刺 10 秒机制不变）——若希望收尾后保留太监外观进探索，需要另开口子；③御膳房补台词只在 `takedown-talk` 末尾追加老肯/老麦 2 句（不改任何旧行索引；`FLIGHT_KILL_TRANSFORM_INDEX` 等不动）；④本轮未 git commit/push、未发邮件、未打包 APK。

## 2026-12-25 慈宁宫后续解谜引导剧本落地（ch01-cining-guide）

用户 2026-12-25 拍板（「1. 开幕后走几步触发。2. 按推荐。5. 一并改掉。」）后，把此前审阅定稿的 [后续解谜引导台词剧本](CH01-CINING-PUZZLE-SCRIPT.md)（G1–G8 + 西线补救 + 桥上观景 G4-V）正式接进游戏；开幕 28 句不动。

- **台词唯一真值**：新增 `src/story/ch01-cining-guide.ts`：`CINING_GUIDE_SCRIPTS`（G1 三句黄色系统行、G2、G3-W、G3-W-R、G4-W/G4-E 两变体、G3-E 两分支、G5、G6、G7、G8（末句系统行）、`observe` 共 76 句；周全/小白沿用既有立绘与情绪差分）；纯函数 `nextCiningGuide(state, tile, disguiseId)`、`ciningBridgeRaisePlan(side, state)`、`ciningRejectedGuidePlan(event, state)`、`ciningObservationSpot(feet, tileSize, origin, state)`、`legacyCiningGuideIds(flags)`。
- **视野表现走系统提示**：G1 全段 3 句与 G8 末句用 `systemNote: true`（黄色系统行、收名收脸）；白雾/扇形视野等只作视野表现，不进旁白或角色台词。两株海棠的可选环境短句已全删，只保留画面地标。
- **存档**：`CiningState.guidesSeen: CiningGuideId[]`（白名单 id：`g1/g2/g3w/g3wr/g4w/g3e/g3eKey/g4e/g5/g6/g7/g8`，每段仅一次）进 `CiningSnapshotV1` / `readCiningState` / `writeCiningState` / 战斗 carry；`sanitizeCiningSnapshot()` 过滤未知 id、去重、按固定顺序排；旧档缺字段时 `legacyCiningGuideIds()` 按已有门桥/钥匙/四狮/完成进度推断，不补播；预览只写内存样本。G4-V 观景 `observe` 不写 `guidesSeen`，可重复观看。
- **触发与对话**：`src/scenes/ch01-cining-scene.ts` 的 `hardPaused()` 纳入 `this.dialogue !== null`；`update()` 在 `hardPaused()` 早退前推进引导对话（与开幕/御膳房同一套逐字、自动、记录、跳过；「跳过」仍走 `skipOpening()` 入口，非开幕分支走同一个 `finishDialogue()` → `onDone` 写 `guidesSeen`）；自由探索末尾 `flushGuideTriggers()` 每帧收敛，`canPlayGuide()` 在 `enemies.busy / underWatch` 时延后（不为附近有可攻击目标而卡住；**善变状态不阻塞**，2026-12-26 邮件 uid=280 修订）。G1 在开幕收尾后玩家走到 `row <= 66` 触发；G2 进 `southBank/brokenPool`；G3-W / G3-E 仅在机关主动交互被拒（`ctx.guideEvent`：`mirror-rejected` / `lock-rejected`）时触发；G3-E 分支 B 在 `hasKey && !eastDoor` 且未播 `g3e` 时播；G4-W/E 按另一侧桥是否已升选先/后变体，后完成变体紧接 G5；G6 进四狮内庭；G7 四狮全对齐；G8 `completed`（首次北出口「查看去向」）。
- **桥上观景 G4-V**：西桥中段 `[19,43]`、东桥中段 `[29,43]`，仅在对应半桥 `door && bridge` 可走且脚底 ≤1.2 格时出现交互键「观景」；`pickAction()` 顺序：机关 > 地面拾取 > 宝箱 > 南门洞返程 > 观景（`lastActionSource='observe'`）；可重复观看同一段 5 句，不改机关、不写进度。
- **旧文案一并改掉**：`src/story/cining-puzzle.ts` 的 `lionsSolved` 改为「四段水路首尾相接，北拱门机括松开。」；四狮任务 `detail` 尾句改为「北拱门的机括就会松开」（对齐已删除的北池海棠倒影）。
- **护栏**：新增 `test/ch01-cining-guide.test.ts`（28 条：剧本快照/系统行/立绘/分页/纯触发/去重/补救/观景/存档旧档/接线）；`test/ch01-cining-opening.test.ts` 仅更新 `skipOpening` 源码断言；`test/dialogue-linebreak.test.ts`、`test/dialogue-portrait-registry.test.ts` 纳入新剧本。
- **验证（2026-12-25）**：`pnpm typecheck` 通过；`pnpm check` exit 0：主 vitest **293 文件 / 3051 用例**全绿，vendor 四包 13/281、11/314、28/426、18/404 全绿，`assets:check` / `assets:pass`（509 / 1782 可走格）通过。真 Chromium headless（CDP，390×844 / DPR2 / 触屏）预览冒烟全过、console 0 error / 0 exception、预览未写 `avm.progress.v1 / avm.run.v1 / 三槽`：依次实测 G1（`dialogueTone='system'`、句首说话人「系统」、无立绘）→ G2 → G3-W（真按交互在镜前被拒）→ G3-W-R → G4-W（先完成）→ G3-E（真按交互无钥被拒）→ G4-E+G5（日志 5 句）→ G6 → G7 → G8（11 句，末句系统行）；G4-V 西/东桥中段均 `observeReachable=true`，播 5 句、可重复、`guidesSeen` 不变。证据 `.evidence/cining-guide/`（`smoke.mjs`、`report.json`、`01-g1-system.png`…`08-g4v-observe.png`、`check.log`）。

## 2026-12-25 邮件 uid=277 慈宁宫六项修改（G2 触发点 / 开幕 10 秒善变 / 善变中 G3-W / G7 等石狮落位 / 屋檐 overhead 纵深 / 已探索雾 ×0.30）

- **第 1 条 · G2 断桥对话触发点**：`src/story/ch01-cining-guide.ts` 新增 `CINING_G2_VIEW`（cols 16–32 × rows 42–46，闭区间）与纯谓词 `atCiningSunkenBridgeView(tile)`；`nextCiningGuide()` 的 G2 条件由 `inCiningZone(tile,'southBank') || inCiningZone(tile,'brokenPool')` 收窄为该谓词。刚进南岸三岔（rows 48–57）与石堤最南端 row 47 不触发；用户截图站位约 `[24,45]`（由宝箱 05 @[25,39] 与沉桥 rows 42–44 反推）与池心 `[24,43]` 触发。仍为每帧收敛、只播一次写 `guidesSeen` 的常驻触发；`legacyCiningGuideIds`（explored → g1/g2 已看）口径不变。护栏 `test/ch01-cining-guide.test.ts`。
- **第 2 条 · 开局刺杀太监后的 10 秒变身**：`src/map/core/cining-enemy-roles.ts` 新增 `CINING_STORY_EUNUCH_ID='story:eunuch'` 与 `CINING_STORY_DISGUISE_LABELS`（`ciningDisguiseDisplayLabel()` 对非巡逻剧情身份返回「太监」）；`CiningEnemies.beginStoryEunuchDisguise()` 调重构后的 `beginDisguiseIdentity(id, kind, markerRole=null)`（不挂缺角金花、`flowerIdentity=false`、不能通过铜镜验身），走既有 `tickDisguise` / `endDisguise(true)`：10 秒倒计时只在世界推进段扣、HUD 显示「善变 太监 + 10」、到点或按「恢复」回周全本体。场景在 `finishOpening()`（`resumeAfterReturn` 之后）调用一次——自然播完与「跳过」同一收尾都同样赐予这 10 秒（跳过只是快进同一段既成剧情；G2 首句「刚才那一下变身散得也太快了」也才接得上）；读档 / 战斗返场 / 再次进入（`openingEntry !== 'play'`）不经过 `finishOpening`，不会重复。纯运行时状态，不进 `CiningState`/存档。注意：~~`canPlayGuide()` 的伪装让位口径保留 → G1 起步提示在变身期间延后，约 10 秒变身结束后的第一帧补播（对话冻结世界，不消耗秒数）~~ —— **2026-12-26 邮件 uid=280 已推翻**：善变不再阻塞引导，开局太监善变中走到 `row <= 66` G1 立即弹出；对话打开期间世界冻结、倒计时不扣，播完从剩余时间继续倒数（见本文件末节）。护栏 `test/ch01-cining-mail277.test.ts`、`test/cining-scene-disguise-label.test.ts`、`test/cining-enemies-wiring.test.ts`、`test/attack-slot.test.ts`、`test/cining-role-marker.test.ts`。
- **第 3 条 · 变身金吾卫时西花门照镜 G3-W 照常触发**：原实现：`ch01-cining-scene.ts` 的 `canPlayGuide(allowDisguise=false)` 保留「常驻引导在 `disguiseId !== null` 时让位」，但 `flushGuideTriggers()` 先用 `canPlayGuide(true)` 消费瞬时被拒事件（`mirror-rejected → G3-W`、`lock-rejected → G3-E`），`startGuideDialogue(..., allowDisguise=true)` 同步放行；其余常驻位置/状态引导仍在变身结束后播。**（2026-12-26 邮件 uid=280 修订：`allowDisguise` 参数与善变门控已整体移除，所有引导在善变期同样放行；`nextCiningGuide` 的 G3-W-R 只排除 `disguiseId === 'flower'`。）**`CiningPuzzles.onMirror()` 对金吾卫善变（`flowerIdentity=false`）照旧产生 `mirror-rejected` 事件；对话期间 `hardPaused()` 冻结 `enemies.update()`，伪装倒计时不被吃掉，对话结束若变身未到期保持变身。护栏 `test/ch01-cining-guide.test.ts`（`canPlayGuide` / `flushGuideTriggers` / `startGuideDialogue` 源码护栏）。
- **第 4 条 · G7 等四狮完全转好**：`CiningLionTurn` 新增 `settled`（`elapsed === goal * stepMs`，不看朝向是否对齐；`flowing = aligned && settled` 语义不变）→ `CiningLionVisual.settled` → `CiningPuzzles.lionsSettled`（四尊 `every(settled)`）。`nextCiningGuide(state, tile, disguiseId, runtime = {})` 新增 `runtime.lionsSettled`（缺省 true 保持读档/旧调用可立即触发）；场景传 `this.puzzles?.lionsSettled ?? true`。逻辑对齐但动画未落位（`settled=false`）时 G7 返回 null；`CiningLionTurn.update` 落位后下一帧触发；`reduced`/读档 `setState` 当拍 `settled=true` 可立即触发。调试快照 `guides.lionsSettled`。护栏 `test/ch01-cining-mail277.test.ts` + `test/ch01-cining-guide.test.ts`。
- **第 5 条 · 石狮底座压在屋檐上的图层问题 + 通用 overhead 机制**：
  - 根因：金琉璃屋檐/屋面烘焙在 8 块地形底图（`LAYERS.background=0`），恒低于所有立物/角色；SE 石狮 `[28,27]` 的须弥座（150×150，深度 `ciningPropDepth(base.y + 12)`）与墙行 28 cols 24–28 的屋檐像素重叠时必然把屋檐压住（SW 石狮 `[20,27]` 南侧墙行 29 同理）。
  - 机制：`tools/compose-cining-map.py` 在 `draw_walls` 之后把实际画到的墙格（`walls − skip_walls`）按行连续段合并、跨 24×18 底图块切开，向 `src/world/cining-map.gen.ts` 输出 `CINING_MAP_OVERHEAD`（55 段元数据：`index/key` 所属底图块、源纹理矩形 `sx/sy/sw/sh`、世界设计矩形 `x/y/w/h`、`col/row/cols`、`bottomY=y+h`；覆盖 1652 个墙格）。**不新增图片资源 / 资源 key / bundle / catalog**（现有 8 块 terrain 字节重跑后零变化）。
  - 唯一契约 `src/world/cining-overhead.ts`：`ciningOverheadDepth(bottomY)` 直接 `characterDepth(bottomY, 72*96)`（与 `ciningPropDepth` 同表）；`ciningOverheadCells(runs)` 把 55 段展开成逐墙格裁帧（1652 格，`overhead-<sx>-<sy>`，48×48 源像素 → 96×96 设计 px，`bottomY=(row+1)*96`）；`ciningOverheadReveal(keys, visible, explored)` 与立物/石狮雾三态同源（visible→1 / explored→`1-ciningFogAlpha('explored')` / unknown→隐藏）；`ciningOverheadCovers(propFootY, runBottomY)=propFootY<runBottomY`。
  - 运行时 `CiningGarden.buildOverhead()`：对每个墙格用 `texture.add('overhead-<sx>-<sy>', 0, sx, sy, 48, 48)` 从同一张底图纹理裁帧（幂等，缺 API 的测试假场景安全跳过），`setOrigin(0,0).setDisplaySize(96,96).setDepth(ciningOverheadDepth((row+1)*96))` 重绘到角色纵深带。**按格而不是整段**：白雾三态按格判定，整段 5×2/2×11 共用一张图会被任一格环境光/视锥擦亮而把整段（含雾里未看见部分）一起点亮（首版实测穿雾漏光），按格后每格独立随自己那格的雾态（unknown 隐藏不产生绘制）。`syncOverhead()` 按 `visionRevision` + explored 引用/大小做闸门，静止零重算；`destroy()` 清理。效果：任何立物/角色/石狮底缘 y < 墙檐格底缘 y → 墙檐后画并盖住它（SE 石狮底座重叠像素被墙行 28 屋檐正确遮挡；SW 石狮南侧墙行 29 同理）；y 更大（更靠南）→ 立物画在墙檐前。雾/探索记忆/水层/敌我遮挡不回归：实机 390×844 同机位 `overheadVisible=16 / overheadExplored=38 / overheadUnknown=1598`，未探索区一像素不露；可见/已探索墙格在角色带（与立物/石狮一致，不再被漂浮 mist 蒙层，地面仍被蒙），overhead explored alpha=0.961（源自 0.039）。
  - 护栏 `test/ch01-cining-mail277.test.ts`：55 段元数据覆盖全部真实墙格（1652 格）、互不重叠、块内、不覆盖任何门/桥格；SE/SW 石狮问题位置 `ciningOverheadDepth(run.bottomY) > lionDepth` 回归；逐墙格裁帧/深度/初始隐藏；只探索 [27,28] 只点亮这一格、同段 [24,28] 仍隐藏（防粗粒度穿雾）；静止不重算/销毁；`test/cining-garden-north.test.ts` 图像计数纳入逐墙格图数量（1652）。文档 `docs/RENDER-LAYERS.md`「高处屋檐 / 墙体的 overhead 纵深层」+ `AGENTS.md` 41d。取舍/未覆盖：overhead 段按「底图块内同列范围连续墙行」合并出元数据（非最小矩形分解），运行期再按格展开；底图墙行顶端的 4px 脊饰（`y-2..y+5` 源像素）不入裁帧，仍留在底图；新增墙/屋檐须重跑 `compose-cining-map.py` 生成元数据。
- **第 6 条 · 已探索地区雾透明度 ×0.30**：`src/world/cining-fog.ts` 的 `CINING_FOG.exploredAlpha` 0.13 → **0.039**（0.13×0.30，精确值）；`unknownAlpha=1`、当前视野 0 不变；`ciningFogAlpha()`、探索遮罩/羽化带 `1 - exploredAlpha`（=0.961）、立物/红绸/石狮/overhead 淡出全部只读它。测试与文档同步（`test/cining-fog.test.ts`、`test/cining-garden-reveal.test.ts`、`cining-mist.ts` 注释、`RENDER-LAYERS.md`）。

### 验证数据（2026-12-25 邮件 277，真 Chromium 390×844 / DPR2 / GPU）

- `pnpm check` **exit 0**（日志 `.evidence/email/277/check.log`）：typecheck 通过；主 vitest **295 文件 / 3072 用例**全绿（新增 `test/ch01-cining-mail277.test.ts` 11 条 + 既有护栏更新）；vendor 13/281、11/314、28/426、18/404；`assets:scan` 427 文件（catalog 无变化）、`assets:check` **421 key / 421 URL**、`assets:pass` 可走格 509/1782 与 RoomDef/pass-grid 一致。
- 实机脚本 `.evidence/email/277/verify-mail-277.mjs`（自起 dev server 5277、真 Chromium CDP，headless 需 `--use-angle=metal --enable-gpu` 才跑满 60fps）+ `report.json`：**pass=true，61 项 assertions 全绿，console error=0 / exception=0**。逐条读数：
  1. **G2**：`[24,57]/[24,53]/[24,48]/[24,47]` 均 `activeId=null、seenG2=false`；teleport 到 `[24,45]` 触发 `activeId='g2'`，停在第 4 句（index 3）周全「等等——桥怎么沉水里了？这皇宫里的人平时都怎么过这池子的，憋气游过去？」（`guides.log` 4 句）；播完 `guidesSeen` 含 g2，再站同格不重播。截图 `item1-g2-sunken-bridge-dialogue-390x844.png`。
  2. **开幕 10 秒太监善变**：`phase=opening` 自然 advance 播完（28 句，收尾墙钟 ~1.7s）瞬间：`disguiseId='story:eunuch'`、`disguiseLabel=disguiseName='太监'`、`disguiseVisible=true`、`disguiseClock='10'`、`disguiseRemainingMs=9733`、`flowerIdentity=false`、`attackSlot='restore'`、`player.display.visible=false`、`openingSeen=true`；约 **10.18s** 墙钟后自动结束：`disguiseId=null`、`disguiseVisible=false`、`attackSlot='attack'`、本体贴图恢复 `true`；预览全程 localStorage 6 键前后逐字节一致（不落盘）；再次进入 `phase=explore` 不重播、不再赐予；`skipOpening()` 路径同样得到 `story:eunuch` 10 秒（`remainingMs=9733`）。截图 `item2-opening-end-disguise-hud-390x844.png`、`item2-after-10s-restored-390x844.png`。
  3. **金吾卫善变中 G3-W**：teleport `[15,48]`（guard.west 在 `[14,48]` 面西）→ `attackState='backstab'` → `attack()` 后 `disguiseId='guard.west'`、`disguiseLabel='金吾卫'`、`flowerIdentity=false`、`attackSlot='restore'`、`cleared=['guard.west']`（HUD「善变 金吾卫 10」+ 世界倒计时 10）；teleport `[12,48]` `interact()` 照镜被拒 → 立刻 `activeId='g3w'`（不再被伪装压住）、`pending.mirrorRejected=false`、对话中 `disguiseId` 仍 `guard.west`；停在第 2 句 `怪了，门上没锁眼，倒镶了面镜子……照一下就想让我过？`；对话中再等 700ms `remainingMs` 前后差 ≤30ms（冻结世界不吃秒）；对话播完 `guidesSeen=['g1','g3w']`、变身仍 `guard.west`（剩余 9417ms、`attackSlot='restore'`）；再 `attack()` 即恢复本体。截图 `item3-guard-disguise-hud-390x844.png`、`item3-g3w-mirror-while-guard-disguise-390x844.png`、`item3-after-g3w-guard-disguise-kept-390x844.png`。
  4. **G7 等石狮转好**：三对一错 `lions=[1,2,3,3]`，在 `[21,27]` 按下最后一尊 → 帧级 trace（8ms setInterval，记录 `sc.time.now`）：`state.lions` 变 `[1,2,3,0]` 于 gameT 4819.4，`lionsSettled` 首次 true 于 5236.1（**转动 416.7ms**，约 420ms），`activeId='g7'` 同拍 5236.1（滞后 0ms / 下一 tick ≤16ms），期间 44 帧 `settled=false` 且 `prematureG7=false`；转动中途暂停场景截图时 `lions=[1,2,3,0]、lionsSettled=false、activeId=null、dialogueVisible=false、lionFrames=[12,24,36,40]`（最后一尊 frame 40 未落位），落位后停在第 4 句小白「路径已通。穿过北拱门，顺着殿后夹道即可抵达出口。」；reduced 动效下 `lionFrames=[12,24,36,0]`、`lionsSettled=true`、G7 在 **46ms** 内触发。截图 `item4-lion-mid-rotation-no-g7-390x844.png`、`item4-g7-after-settle-390x844.png`。
  5. **屋檐 overhead**：`[29,28]` 同机位 `garden.debug()` → `terrainBlocks=8、overheadRuns=55、overheadCells=1652、overheadVisible=16、overheadExplored=38、overheadUnknown=1598`，石狮容器深度 SE `[28,27]`=1345 / SW `[20,27]`=1345，墙行 28 屋檐格底缘 `ciningOverheadDepth(2784)=1363 > 1345`；before（临时隐藏 overhead 图像=旧背景行为）vs after（`item5-overhead-before/after-390x844.png`、局部放大 `item5-lion-base-zoom-before-after.png`、`item5-overhead-crop-before-after.png`、diff `item5-overhead-diff-390x844.png`）：before 底座圆环/六边形压在屋檐脊线上，after 屋檐脊线盖住底座下缘（正确被遮）；离开到 `[24,53]` 后 `overheadExplored=54`、explored 段 alpha 全为 **0.961**（1−0.039），unknown 格仍隐藏不穿雾（按格收敛，首版整段 5×2 实测会穿雾，已改逐墙格）。取舍：墙格在角色带与立物/石狮一致，可见/已探索墙檐不再被漂浮 mist 蒙层（地面仍被蒙）。
  6. **已探索雾**：页面内 `import('/src/world/cining-fog.ts')` 读数 `CINING_FOG.exploredAlpha=0.039`、`ciningFogAlpha('explored')=0.039`、`unknown=1`、`visible=0`；截图 `item6-explored-fog-0039-390x844.png`（走过区域地面清透仍可辨认、未探索区仍乳白）。
- 证据（全部 `.evidence/email/277/`）：`verify-mail-277.mjs`、`verify.log`、`report.json`、`check.log`、`assets-scan.log`、`assets-check.log`、`dev-5277.log`，截图 `item1-*.png` / `item2-*.png` / `item3-*.png` / `item4-*.png` / `item5-*.png` / `item6-*.png`；收工已关闭 dev server 与 headless Chromium。
- 需用户拍板/说明：①「跳过」开幕是否也给 10 秒——本实现**给**（跳过只是快进同一段既成剧情，G2 首句「刚才那一下变身散得也太快了」才接得上；如希望跳过不给可改 `finishOpening` 只对 `reason==='complete'` 调 `beginStoryEunuchDisguise()`）；②~~变身 10 秒期间常驻引导（含 G1 起步系统提示）仍按原 `canPlayGuide()` 口径延后到变身结束后的第一帧补播~~ → **邮件 280 已改为立即触发**（对话期间倒计时仍冻结；HUD 善变倒计时 + 恢复键可见）；③`legacyCiningGuideIds`（explored → g1/g2 已看）口径不变；④未做真机 APK 冒烟（本轮不要求 android 构建）。

## 2026-12-26 邮件 uid=280 善变状态不再阻塞引导对话/剧情触发

用户原话：「善变状态一般情况下不应该影响对话、剧情的触发。这里开局要等从太监变回来才触发这个对话，这是不好的。」（现场：慈宁宫南夹道，玩家仍处于开局 10 秒 `story:eunuch` 太监善变，走到 G1 触发区后对话框要等变身结束才弹出。）

- **场景门控（`src/scenes/ch01-cining-scene.ts`）**：`canPlayGuide()` 移除 `if (!allowDisguise && enemies && enemies.disguiseId !== null) return false;` 并删掉 `allowDisguise` 参数；`flushGuideTriggers()` 的瞬时被拒事件（`mirror-rejected → G3-W`、`lock-rejected → G3-E`）与常驻位置/状态触发统一先走 `if (!this.canPlayGuide()) return;`，`startGuideDialogue()` 去掉第 4 参数；`playObservation()`（G4-V 桥上观景）沿用同一 `canPlayGuide()`，善变期同样放行。保留的让位条件不变：`enemies.busy || enemies.underWatch`（出招/被盯/追击）、`hardPaused()`、`dialogue !== null`、`openingActive`。
- **纯逻辑（`src/story/ch01-cining-guide.ts`）**：`nextCiningGuide()` 的 G3-W-R 条件由 `disguiseId === null` 改为 `disguiseId !== CINING_FLOWER_ID`。原因：`disguiseId === null` 是旧「任何善变都阻塞」口径的残留；但若完全去掉，背刺掌花太监后的 10 秒内（`cleared` 含 `flower`、`disguiseId === 'flower'`、花门未开、靠近铜镜/漏窗）会误播 G3-W-R「坏了，变身时间没赶上……人也让我给捅没了」——此时玩家正顶着掌花太监身份还能过铜镜，尚未「没赶上」。因此只保留「正冒充掌花太监本人」这一语义排除；开局 `story:eunuch` 与金吾卫善变一律不阻塞 G3-W-R 及其它全部常驻引导（G1/G2/G4/G6/G7 等）。
- **不变项**：对话打开期间 `update()` 在 `if (this.dialogue)` 分支早退，`enemies.update()` / `tickDisguiseState()` 不推进 → 变身倒计时冻结；对话播完从剩余时间继续倒数到点 `endDisguise(true)` 变回本体。G7 仍等四狮落位（`lionsSettled`）；`guidesSeen` 仍只播一次；出招/被追/警觉态仍让位。
- **文档同步**：`AGENTS.md` §0 与规则 41d、`docs/CH01-CINING-PUZZLE-SCRIPT.md` §3 抑制口径 / §5 表（场景行与 G3-W-R 行）及 280 修订小节、本节（277 小节保留历史并标注已被 280 修订）。
- **护栏**：`test/ch01-cining-guide.test.ts`（G3-W-R 增加 `'story:eunuch'` / `'guard.west'` 触发、`'flower'` 不触发断言；新增「善变不阻塞 G1/G2/G4/G6」纯逻辑用例；场景源码护栏改为断言 `canPlayGuide` 无 `disguiseId`/`allowDisguise`、`flushGuideTriggers` 无 `canPlayGuide(true)`、`playObservation` 无 `allowDisguise`）；`test/ch01-cining-mail277.test.ts` 新增「邮件 280」两条（`startDisguise`/`tickDisguise` 冻结与恢复、`story:eunuch` 善变中 `row <= 66` 立即给 G1、`canPlayGuide`/`flushGuideTriggers`/`playObservation` 源码护栏、对话分支早于 `enemies.update`）。
- **实机证据**：`.evidence/email/280/`（`verify-mail-280.mjs`、`report.json`、`verify.log`、390×844 截图见 `report.json`）：开局 `phase=opening` 自然收尾进入探索 → 10 秒 `story:eunuch` 善变剩余充足时向前走到 `row <= 66` → G1 立即弹出（`dialogueVisible=true`、`activeId='g1'`、`disguiseId='story:eunuch'`、`disguiseRemainingMs>0`）；对话期间等待 700ms 剩余毫秒冻结（差 ≤30ms）；推进/跳过对话后 `guidesSeen` 含 `g1`、剩余毫秒继续倒数直至 `disguiseId=null` 恢复周全本体。

## 2026-12-26 邮件 uid=281 慈宁宫西花院空气墙修复 + 海棠树冠遮挡半透明

用户原话：「这里有个空气墙，删掉。」「在角色被树遮挡时，树应该变成半透明，以便让玩家观察。」附 390×844 实机截图 `.evidence/email/281/img0.jpg`：周全站在西花院北侧靠墙砖地（HUD「慈宁宫 / 宫苑」「到西花院，照镜验身开西侧花门（任务）」），右侧/右下是盛开的粉色海棠（`tree.west`），左下是绿篱/玉簪。

### 1) 空气墙 = `lowwall` 顶格 `[7,48]`（ASCII `o` 在视觉空砖地上）

- **定位（实机按键实测）**：相机有 `setDeadzone(180, 270)`，截图里镜头比玩家偏右下：由左侧宫墙右缘（world x=384）、宝箱 `ch01.cining.06`@[4,48]、屋脊底缘（row 48 顶 y=4608）、花坛石沿顶（row 53 顶 y=5088）反推，截图玩家约 (627, 4670) = **[6,48]**，相机约 (665, 4804)。预览 `?stage=scene.ch01.cining&phase=explore&hud=1` 下实测：从 `[6,48]` 按住 → 800ms 只从 x=624 挪到 631（仍 [6,48]）；从 `[8,48]` 按住 ← 700ms 只从 816 挪到 809（仍 [8,48]）——都被 `o` 的 **[7,48]** 挡住。
- **根因**：`CINING_PROPS` 的 `lowwall` 是 [7,48]+[7,49] 两格（`o`，挡路不挡视线），但 `tools/compose-cining-map.py` 根据该连通块底边中心生成的绿篱 `hedge-h@(712,4808,296×144)` 与玉簪 `hosta@(752,4796,248×174)` 锚在下方：透明/不透明像素只覆盖 row 49 行走带（及 row 48 底部/row 50 顶边），[7,48] 上半截（含玩家脚底 y≈4640~4660 的行走带）在视觉上是空砖地（`f` 花径砖），于是成了看不见的空气墙；贴图实际横跨 cols 6–8，比碰撞（col 7）更宽，也不能按贴图反扩碰撞（会堵死 `flower` 沿 row 50 的 [8,50]→[5,50] 巡逻）。
- **改法**（`src/map/rooms/ch01-cining.ts`）：`CINING_ROOM_ASCII[48][7]` `o` → `.`；`CINING_PROPS` 的 `lowwall` 只保留 `[7,49]`（绿篱本体仍挡路）。`ciningRoom(state)` 的动态 ASCII 同步把 [7,48] 变为可走、[7,49] 保持 `o`。
- **重跑 `python3 tools/compose-cining-map.py`**：新的 lowwall 连通块（单格 [7,49]）bbox 底边中心不变 → `hedge-h@7,50` / `hosta@7,49` 锚点与探针、`CINING_MAP_STANDEES` 全部不变，`src/world/cining-map.gen.ts` 与既有 24 张地图资产**字节零 diff**；顺带重写了 0ebea99 误删的 `public/assets/img/map/ch01/cining/silk-2.webp`（红绸第 3 帧，`CINING_MAP_SILK.keys[2]` 一直引用它），随后 `pnpm assets:scan` 把它补回 `src/assets/catalog.gen.json`（+3 行）——否则 `assets:check` 报「catalog 缺少 assets/img/map/ch01/cining/silk-2.webp」。
- **护栏**：`test/cining-map.test.ts`（镜前/漏窗用例改为 [7,48] `.`、[7,49] `o`；新增 uid=281 用例：row 48 cols 4–15 全可走、从出生点可达 [4,48]/[6,48]/[7,48]、[7,49] 仍不可走、`CINING_PROPS` 无 `lowwall@7,48` 且有 `lowwall@7,49`）；`test/cining-visual-coherence.test.ts`（lowwall 只剩 `['7,49']`）。`pnpm assets:pass` 仍 509/1782 并与 RoomDef.ascii 一致。

### 2) 海棠树冠遮挡 → 树（与树上红绸）平滑变半透明

- **现象**：两株海棠立物 `tree-bloom`（根底 (816,5253)、768×608、探针 36 格）/ `tree-bare`（根底 (4176,5445)、776×608、探针 28 格）按 `ciningPropDepth(根底 y)` 与角色同表排序；玩家在树北侧/树冠下时树画在角色前面、整件不透明（alpha 1），在 390×844 竖屏下角色只剩头顶黑发露在花冠上方。
- **唯一真值 `src/world/cining-tree-occlusion.ts`**（纯函数、不读像素、零分配）：
  - `ciningActorBodyRect(feet, metrics)`：角色可见身体 bbox（贴图显示尺寸左右各收 14%、顶收 2%、底收 1%，不含脚下光圈/影子；真实场景读 `player.display.displayWidth/Height/originY`，缺省 `160×400×0.6138`、originY 0.985）。
  - `ciningTreeInFrontOfActor(treeBaseY, actorFeetY)`：`ciningPropDepth(treeBaseY) > ciningPropDepth(actorFeetY)`（同一张 `characterDepth` 表；平手不算）。
  - `ciningTreeCanopyCoverage(body, probes, 96)`：用立物元数据里预计算的探针格（`CINING_MAP_STANDEES[].probes`，构图期按贴图 alpha 遮罩算好，权重=该格不透明覆盖率）× 与身体 bbox 的交集面积 / 身体面积。
  - `ciningTreeOccludesActor({treeBaseY, actorFeetY, actorBody, probes})`：纵深在前 且 覆盖 ≥ `CINING_TREE_OCCLUSION_COVERAGE` **0.25**。
  - `ciningOcclusionFade(level, target, dtMs)`：淡入 160ms / 淡出 280ms、dt 夹 120ms、饱和到精确 0/1。
  - `ciningTreeAlphaWithOcclusion(revealAlpha, occlusion)` = `revealAlpha × (1 − k × (1 − 0.4))`；`CINING_TREE_OCCLUDED_ALPHA = 0.4`。
- **覆盖格实测**（真实探针 + 默认身体 bbox，standable 格中心逐格算）：盛花树遮挡 = [8,49]、[7,50]…[10,50]、[8,51]…[11,51]、[6,52]…[11,52]、[11,53] 共 16 格（覆盖 27%~98%）；北侧 row 48 走廊全列 0–5%（树梢权重 0.254 只擦到身体高度一小截，不触发）；[6,50] 24%、[9,49] 23%、[11,50] 18% 不触发；树南侧 row 56（覆盖 28% 但树在角色后面）不触发。枯树遮挡 = [41..43,53]、[41..43,54]、[42,43,55]、[42,56]（27%~61%）。
- **`CiningGarden` 接线（`src/world/cining-garden.ts`）**：`buildStandees()` 按 `CINING_MAP_TREES` 的 x/y 只给两株树建 `TreeCanopy`；`buildSilk()` 把两处红绸挂到同一棵树冠（`canopy.silk = silk`，树半透明时红绸同步淡出，不悬空）；`update()` 在 `isWorldPaused()` 早退**之前**每帧调 `syncTreeOcclusion(dt)`，**不经过** `syncStandees()` 的静止闸门（visionRevision / explored / actorCol,actorRow 不变时人在同一格内微移，遮挡也要逐帧更新）；只在 alpha 变化时 `setAlpha`；`debug().trees` 暴露 `{id, alpha, baseAlpha, state, visible, occluded, occlusion, silkAlpha}` 与 `treeOcclusionPasses`。
- **不变量**：白雾三态仍只由 `syncStandees` 的 reveal 决定——`reveal.visible=false`（unknown）不判遮挡、alpha 恒 0；explored/visible 的 `reveal.alpha` 是上限（explored 淡出档 0.961 被遮挡时 → 0.3844）；`reduced` 下照常生效；其它立物（牡丹/叠石/绿篱/石灯/芦苇）不参与。只覆盖玩家（含善变替身：位置仍是 `ctx.player.position`）；敌人/其它角色暂不参与。
- **护栏**：`test/cining-tree-occlusion.test.ts`（16 条：纯逻辑、真实探针格、假场景驱动真 `CiningGarden` 的淡入淡出/静止闸门内同格走位/unknown 不显形/explored 上限/枯树同规则/reduced/源码接线）；`test/cining-garden-layers.test.ts` 的「人站树冠下整棵 alpha 1」旧断言改为 uid=281 口径（reveal 仍 visible、baseAlpha 1，16ms → 0.94、160ms 后 0.4，红绸同步）。

### 3) 实机证据与命令

- 脚本 `.evidence/email/281/verify-mail-281.mjs`（390×844 CSS / DPR2 / 触屏真 Chromium；`MODE=before|after`，`lib-cdp.mjs` 为同目录 CDP 小工具）：`MODE=after` **25 项全过**（`report-after.json`），`MODE=before` **9 项全过**（`report-before.json`，temp 回退 [7,48] 与 `syncTreeOcclusion` 调用后拍摄、随后恢复），console 0 error / 0 exception，预览全程未写 localStorage 存档键。
- 空气墙（同一输入、同一 390×844 视口）：`from [8,48] (816,4656)` 按住 ← 700ms → 修前 `(809,4656)` 仍在 [8,48]、Δx **−7.49px**；修后 `(656,4656)` 到 **[6,48]**、Δx **−160.09px**。`from [6,48] (624,4656)` 按住 → 800ms → 修前 `(631,4656)` 仍在 [6,48]、Δx **+7.48px**；修后 `(805,4656)` 到 **[8,48]**、Δx **+181.1px**；沿 row 48 按住 → 1700ms 到 `[10,48] (1016,4656)`、Δx **+391.81px**。四邻仍挡：[6,48] 向上 500ms 停 y=4640（row 48，北宫墙）；[4,48] 向左 500ms 停 x=424（col 4，西宫墙）；[7,50] 向上 500ms 停 y=4832（row 50，花障本体 [7,49]）。动态房间 `ascii[48][7]='.'`、`ascii[49][7]='o'`。
- 树遮挡（`garden.debug().trees`）：修前 `[8,50]` tree.west `alpha=1 visible=true`；修后 `[8,50]` **`alpha=0.4, baseAlpha=1, state=visible, occluded=true, occlusion=1, silkAlpha=0.4`**（rAF 采样 32 帧：t=9ms 0.856 → … → 0.4）。从 [9,50] 真实按住 → 900ms 走到 [11,50]（x=1137.28）：离开瞬间 `occluded=false`，采样 55 帧从 0.4 单调回升（末帧 t=906ms 0.935），待淡出完成 → `alpha=1, occlusion=0`；[11,50] 复查 `alpha=1, silkAlpha=1`；[12,57] `alpha=1, occluded=false`。枯树 tree.east：[42,54] → `alpha=0.4, occluded=true, silkAlpha=0.4`；[43,52] → `alpha=1, occluded=false`。unknown（南夹道出生点）：两树 `alpha=0, visible=false, state=unknown`。北侧新通道 [8,48]：tree.west `alpha=1, occluded=false`（不误触发）。
- 截图（`.evidence/email/281/`，均为 390×844 / DPR2 像素 780×1688）：`before-airwall-left-from-8-48.png`、`after-airwall-left-from-8-48.png`、`before-airwall-right-from-6-48.png`、`after-airwall-right-from-6-48.png`、`before-tree-west-occluded-8-50.png`、`after-tree-west-occluded-8-50.png`、`after-tree-west-restored-11-50.png`、`after-tree-west-restored-12-57.png`、`after-tree-west-restored-after-walk.png`、`after-tree-east-occluded-42-54.png`、`after-tree-east-restored-43-52.png`；用户原图 `img0.jpg`；报告 `report-before.json` / `report-after.json`；日志 `check.log`、`compose.log`。预览截图顶部有预览调试条、HUD 处于 `hud=1` 预览态（正式包没有调试条）。
- `pnpm check` exit 0：typecheck + 主 vitest **297 文件 / 3111 用例** + vendor 13/281、11/314、28/426、18/404 + `assets:check` 421 key/421 url + `assets:pass` 可走格 509/1782 全绿。
- 说明：只改了慈宁宫；未改美术素材（`compose-cining-map.py` 仅重跑校验，图片除被误删的 `silk-2.webp` 恢复外零变化）；未 commit/push、未发邮件、未动 279/280 的改动。

## 2026-12-26 邮件 uid=282 慈宁宫开局流程：先到前面看看 → G2 → 才许去左右院

用户原话：「这里这段剧情不应该在完成左边解谜之后触发。」「这样处理吧，开局新增一个引导，让玩家到前面看看，此时玩家如果试图往左边或者右边去，周全会对话阻止（“先到前面看看吧。”）在桥附近增加触发点，到达时触发这个剧情。然后才可以到左右解谜。」（附 `.evidence/email/282/img0.jpg`：G2 旁白「青砖路笔直延伸到池心石台……」已在完成西花院解谜后才播。）

### 1) 新流程与真值

- **纯逻辑 `src/story/ch01-cining-guide.ts`**：
  - `CINING_GUIDE_IDS` 新增 `'g2go'`（位于 `g1` 与 `g2` 之间）；`CiningGuideRuntimeTag` 新增 `'forwardBlock'`（运行时、不持久化）。
  - `CINING_FORWARD_OBJECTIVE = '到前面看看'`、`CINING_FORWARD_LINE = '先到前面看看吧。'`；`CINING_GUIDE_SCRIPTS.g2go` 2 句（周全 frown「可算走出夹道了。前面一片水光……先到前面看看。」、小白 thinking「建议：先沿中央青砖路直行，确认前方的情况。左右两侧的岔路，等看清前面再作打算。」）；`CINING_GUIDE_SCRIPTS.forwardBlock` 1 句（周全 frown「先到前面看看吧。」）。G2 九句原文不动。全剧本总计 79 句（含 observe 5 句 + forwardBlock 1 句）。
  - `nextCiningGuide`：G1（`row<=66`，不变）→ **G2-GO**（`!seen('g2go') && seen('g1') && ciningForwardGuidePending(state) && tile.row <= 57`，写 `g2go`）→ **G2**（`ciningForwardGuidePending(state) && atCiningBridgeApproach(tile)`，写 `g2`）。G2 触发区 `CINING_G2_VIEW = { colMin: 23, colMax: 25, rowMin: 45, rowMax: 47 }`，`atCiningBridgeApproach` 为真值，旧名 `atCiningSunkenBridgeView` 保留为别名；旧 `cols16–32×rows42–46` 与「双桥未全升」条件作废。
  - `ciningSideProgressStarted(state)`（`westDoor/eastDoor/westBridge/eastBridge/hasKey/northOpen/completed` 任一）；`ciningForwardGuidePending(state) = !guidesSeen.includes('g2') && !ciningSideProgressStarted(state)`；`ciningGuideObjective(state, stageObjective)` 在 pending 时返回「到前面看看」，否则返回阶段目标。
  - `ciningForwardBranchSide(tile)`：西支路 = `rows 41..57 && col <= 15` ∪ `rows 52..54 && col 16..17`；东支路 = `rows 41..57 && col >= 33` ∪ `rows 52..54 && col 31..32`；其余（中央通道/石堤/南夹道/北庭）为 `null`。
  - `ciningForwardEntryBlocked(state, from, to)`：仅 pending 且 from 侧为 `null`、to 侧非 `null` 时为真（只拦「非分支 → 分支」入口；已在分支内的旧档/异常摆位放行）。
  - `legacyCiningGuideIds`：`explored || progressed` 时把 `g2go` 与 `g1/g2` 一起推断为已看；`sanitizeGuideIds` 因白名单自动接纳 `g2go`。
- **场景 `src/scenes/ch01-cining-scene.ts`**：
  - 顶部目标行：`ciningGuideObjective(this.state, this.puzzles?.objective() ?? DEFAULT_OBJECTIVE)`；`syncQuests()` 在 pending 时 `questViews=[]`（不提前显示「照镜开西侧花门」/不画西侧星标），G2 后恢复。
  - 移动结算 `updateMovement()`：先 `moveWithCollision` 得候选位置；`forwardGuardBlocks(from, next)`（内部调 `ciningForwardEntryBlocked`）为真时试 X-only / Y-only 单轴滑动，两轴都不行原地不动；结果均出自 `moveWithCollision`（必可站、不穿墙、不改 `RoomDef` 碰撞表）。候选被拦时在 `player.moveTo` 之前按 `forwardBlockArmed` 调 `startForwardBlockDialogue()`；触发后解除武装，`!moving` 或未被拦的移动帧重新武装（按住不连弹，松开再按才再拦）。
  - `startForwardBlockDialogue()`：复用 `startDialogue(CINING_GUIDE_SCRIPTS.forwardBlock, onDone, false)`（`this.dialogue` → `hardPaused()` 冻结世界/输入）；`activeGuideId='forwardBlock'`、`guideLog` 清空并逐句记录、`forwardBlockCount += 1`；onDone 只清 `activeGuideId`，**不写 `guidesSeen`**，可重复；`canPlayGuide()` 不满足时静默拦回、下次尝试再弹。
  - `forwardBlockArmed` / `forwardBlockCount` 在重置与 SHUTDOWN 清零；`debugSnapshot().guides` 增加 `forwardPending / forwardBlockCount / forwardBlockArmed`。

### 2) 修复前 vs 修复后真机读数（390×844 CSS / DPR2 / 真 Chromium）

- **修复前基线**：临时 `git worktree` 检出 HEAD `5c0cf36`（0.1.118），`baseline-before-282.mjs`（`.evidence/email/282/baseline-report.json`，7 项断言全过）：
  - 开局 HUD 目标行直接是「到西花院，照镜验身开西侧花门」；`CINING_GUIDE_IDS` 无 `g2go`、模块无 `CINING_FORWARD_LINE`；`row<=54` 无任何额外引导。
  - 从 `[24,54]`（x=2352）按住 ←：走到 **`[11,54]`**（x=1151.22，Δ−1200.78px，col10 墙挡住），穿过今日 col18 拦截线并进入西支路；按住 → 从 `[11,54]` 穿过中央走到 **`[36,54]`**（x=3457.79，东支路 cols≥33），全程 `activeId=null`、`guidesSeen=['g1']`。
  - 中央按住 ↑：`[24,47]` 不触发，旧 G2 区在 **`[24,46]`** 才触发 `activeId='g2'`。
- **修复后**：`verify-mail-282.mjs`（`.evidence/email/282/report.json`，从 `phase=opening` 自然收尾起全程真实方向键，**52 项断言全过**、console 0 error / exception 0、预览全程未写 localStorage 5 键）：

| 步骤 | 输入 | 读数（tile / x,y / 位移） | activeId / 说话人 / 文本 | guidesSeen |
| --- | --- | --- | --- | --- |
| 开幕收尾 | — | `[25,68]`，objective=「到前面看看」，forwardPending=true | null | `[]` |
| G1 | 按住 ↑ | `[25,66]` (2448, 6430.41) | `g1`（系统行） | 播完 `[g1]`；objective 仍「到前面看看」 |
| G2-GO | 按住 ↑ 到 row≤57 | `[25,57]` (2448, 5564.23) | `g2go` 第 1 句 周全「可算走出夹道了。前面一片水光……先到前面看看。」（portrait zhou）→ 第 2 句 小白（portrait xiaobai）；objective 仍「到前面看看」 | 播完 `[g1,g2go]` |
| 左拦（西） | row54 按住 ← | 起 `[25,54]` x=2448 → 停 **`[18,54]`** x=1731.77，Δ716.23px（col17 西咽喉被拦，未进西支路） | `forwardBlock` 周全「先到前面看看吧。」（portrait zhou；guideLog 记录） | `[g1,g2go]`（不写 forwardBlock） |
| 播完后 | — | 仍 `[18,54]`，forwardBlockCount=1 | null | `[g1,g2go]` |
| 左拦重复 | 松手后再按住 ← | 仍停 **`[18,54]`** | `forwardBlock` 第 2 次，周全「先到前面看看吧。」 | `[g1,g2go]` |
| 右拦（东） | row54 按住 → | 起 `[18,54]` x=1731.77 → 停 **`[30,54]`** x=2973.39，Δ1241.62px（col31 东咽喉被拦，未进东支路） | `forwardBlock` 第 3 次，周全「先到前面看看吧。」 | `[g1,g2go]` |
| G2 | 回 `[24,54]`，按住 ↑ | 踏进 **`[24,47]`** (2398.42, 4604.70) 触发；第 1 句 周全 awkward「啧，刚才那一下变身散得也太快了……行吧，先按那太监说的往北摸摸看。」→ 第 2 句 旁白「青砖路笔直延伸到池心石台，到头却撞上两扇紧闭的朱门，门上横着两道沉甸甸的门闩。」（portrait null）；触发时 objective 仍「到前面看看」 | 播完 `[g1,g2go,g2]`、forwardPending=false、objective 恢复「到西花院，照镜验身开西侧花门」 |
| G2 后旧区不重播 | 按住 ↑ 到 row≤45 | `[24,45]` (2398.42, 4408.03)，无对话 | null | `[g1,g2go,g2]`（g2 仅一次） |
| G2 后西支路 | 回 row54，按住 ← | `[24,54]` → **`[14,54]`**（x=1437.20，跨过原 col18 拦截线进入 cols≤15 西支路） | null（无阻止对话） | 不变 |
| G2 后东支路 | 按住 → | **`[36,54]`**（x=3457.95，跨过原 col30 拦截线进入 cols≥33 东支路） | null（无阻止对话） | 不变；forwardBlockCount 仍 3 |

### 3) 文件清单 / 命令 / 证据

- 改动：`src/story/ch01-cining-guide.ts`、`src/scenes/ch01-cining-scene.ts`、`test/ch01-cining-guide.test.ts`、`AGENTS.md`（§0 + 规则 41f）、`docs/CH01-CINING-PUZZLE-SCRIPT.md`、`docs/CINING-IMPLEMENTATION.md`（本节）。未动 279/280/281 的逻辑、未改地图/碰撞/存档 schema/`.dsh/avm-email/state.json`；未 commit/push、未发邮件。
- `pnpm check` exit 0（日志 `/tmp/mail282-check.log`）：typecheck 通过；主 vitest **297 文件 / 3119 用例**全绿（`test/ch01-cining-guide.test.ts` 37 条）；vendor 13/281、11/314、28/426、18/404；`assets:check` 421 key / 421 url；`assets:pass` 可走格 509/1782。
- 实机脚本与报告：`.evidence/email/282/verify-mail-282.mjs`、`report.json`、`baseline-before-282.mjs`、`baseline-report.json`；dev server 5282（主工作树）与 5382（临时 worktree，已移除）。预览舞台顶部调试条已在截图前用 `__AVM__.stages.hud(false)` 隐藏（正式包没有调试条）。
- 截图（`.evidence/email/282/`，390×844 CSS / DPR2 → 780×1688 px）：
  - `01-g2go-guide-forward-objective-390x844.png`（G2-GO 周全第一句＋HUD「任务 > ▾ 到前面看看」）
  - `02-g2go-guide-line2-xiaobai-390x844.png`（G2-GO 小白指路）
  - `03-forward-block-left-west-390x844.png`（左拦：周全「先到前面看看吧。」停 `[18,54]`）
  - `04-forward-block-left-repeat-390x844.png`（松手再按 ← 仍被拦）
  - `05-forward-block-right-east-390x844.png`（右拦：周全同句停 `[30,54]`）
  - `06-g2-bridge-narration-390x844.png`（G2 第 2 句旁白「青砖路笔直延伸到池心石台……」）
  - `07-after-g2-hud-stage-objective-390x844.png`（G2 播完 HUD 恢复「到西花院，照镜验身开西侧花门」）
  - `08-after-g2-west-branch-crossed-390x844.png`（G2 后跨原拦截线进入西支路 `[14,54]`）
  - `09-after-g2-east-branch-crossed-390x844.png`（G2 后跨原拦截线进入东支路 `[36,54]`）
  - `00-baseline-before-fix-arrowleft-reaches-west-390x844.png`、`00-baseline-before-fix-arrowright-reaches-east-390x844.png`（修复前 HEAD 对照）
- 说明 / 遗留：①旧版 `test/ch01-cining-guide.test.ts` 中断言旧 G2 触发区（cols16–32×rows42–46）、旧 76 句与旧 `g1→g2` 直通顺序的用例已按 uid=282 口径更新（79 句、g2go 插在 g1/g2 之间、新触发区、旧档推断加 g2go）；`test/ch01-cining-mail277.test.ts` 与其余护栏无需改动、全绿。②历史证据脚本 `.evidence/email/280/verify-mail-280.mjs` 的旧 G2 断言（`guidesSeen:['g1']` 在 `(24,45)` 直接给 g2）属于 280 当时版本快照，未回改；其口径（善变不阻塞 g2go/G2）已在新单测覆盖。③真机只跑了预览舞台（`?stage=scene.ch01.cining&phase=opening`，全新状态），未跑正式 APK 全流程/真实手机；触摸摇杆走的同一 `updateMovement` 分支，未单独真机点的验证项是「摇杆斜向贴边」——由同一 `tryAxis` + 纯函数单测覆盖。

## 2026-12-26 邮件 uid=283 慈宁宫 SE 石狮底座压住屋檐：底图烘焙顺序修复

用户原话：「这里石狮子的底座还是把下面屋檐盖住了，应该修复。」（截图 `.evidence/email/283/img0.jpg`：慈宁宫四狮水庭、任务「转动四尊石狮，让水绕庭一周」、玩家站 SE 石狮右侧）。

### 1) 根因：不是纵深顺序，是底图把石台烘在墙檐之上

- **实机复现**（真 Chromium 390×844 / DPR2 / `--use-angle=metal --enable-gpu`，`?stage=scene.ch01.cining&phase=explore&seed=1`，双闩/两桥已开、四狮未解、`guidesSeen` 全量，传送至 `[29,28]` 朝上）：HUD 任务「转动四尊石狮，让水绕庭一周」，站位与用户截图一致（SE 石狮 `[28,27]` 在画面中左，左上为中央池）。
- **运行时读数**（与用户实机观感相反，纵深顺序完全正确）：
  - 石狮容器 `CiningLionVisual.container`：`depth=1345`（`ciningPropDepth(base.y(2640)+12)`）、`visible=true`、`alpha=1`、bounds `{x:2648,y:2486,w:176,h:229}`，`children.list` 索引 **866**。
  - 覆盖底座下缘的两格 overhead（`[27,28]` / `[28,28]`，底缘 2784）：`depth=1363`（`ciningOverheadDepth(2784)`）、`visible=true`、`alpha=0.961`（explored）/`1`（visible，玩家朝上时 `[28,28]` 在视锥、`[27,28]` 仅在 2.5 格环境光 explored）、`children.list` 索引 **912 / 913**（均在石狮之后，`camera.renderList` 亦然）。
  - 同区域所有可见对象按 depth：terrain3(0) → waterDeco3(102.4) → fog(500) → mist(501/501.6) → **石狮容器(1345)** → 玩家(1356) → **overhead `[27,28]`(1363,0.961) / `[28,28]`(1363,1,frame `overhead-192-480`)**。
  - 实验：给 `[28,28]` 的 overhead 图 `setTint(0xff0000)` 后整格变红且像素取自该格底图（`(190,190,177)` → `(190,0,0)`），证明它**确实画在石狮容器之上**——但它的像素内容本身就是错的。
- **真因**：`tools/compose-cining-map.py` 第 5 段装饰的 **5a 四狮基座**（圆形石台 + 回纹圈）原本在 `A.draw_walls` **之后**才烘焙。SE 石台（源 px 椭圆 `cx±42, cy-30..cy+34`，即设计 px 直径 168、下缘 +68）下缘溢进 row 28 的墙格 `[27,28]`/`[28,28]`，把金瓦屋檐顶缘直接画成石台浅色石料像素（旧 `terrain-3.webp` 的 `[28,28]` 格顶部 14 源行有 **208** 个浅色石台像素、仅 77 个金瓦像素）。邮件 uid=277 的 overhead 机制从**同一张底图**裁帧重绘墙格，所以把「石台压檐」的错像素原样又画了一遍（277 的 after 截图放大后同样可见）。

### 2) 修法：四狮石台先于 `draw_walls` 烘焙（4a）

- `tools/compose-cining-map.py`：把 5a 的四狮石台循环挪到 `deep_walls` 计算之后、`A.draw_walls(img, walls, S, doors=skip_walls, deep=deep_walls)` 之前（新增 4a 注释说明根因）；原 5a 位置留注释，不再重画。其它图层/参数不动。
- 重跑 `python3 tools/compose-cining-map.py`：**仅 `public/assets/img/map/ch01/cining/terrain-3.webp`** 变化（7 块底图、4 张 water-deco、`cining-map.gen.ts`、`save_cining.webp`、`silk-2.webp` 字节零 diff；terrain-3 有意义像素差 >15 只落在源 px `(185..239, 478..494)` = 石狮 `[28,27]` 底 2px + 墙格 `[27,28]`/`[28,28]` 顶 14px；其余为 webp 重编码 ≤15 噪声）。修复后 `[28,28]` 顶部 14 源行：金瓦像素 **77 → 281**、石台浅色像素 **208 → 2**。
- 运行时机制不变：`ciningOverheadDepth(2784)=1363 > 石狮容器 1345`，overhead `[27,28]`/`[28,28]` 现为干净屋檐像素，真正盖住 150×150 须弥座的底缘（世界 y 2688..2715、x 2661..2784 部分）；x>2784 的底座右下角落在 col 29 空地上仍正常露出。合法前后关系保留：墙在石狮北侧（如 row 26 底缘 2592 → depth 1338 < 1345）时石狮仍画在屋檐前。

### 3) 实机读数（`verify-mail-283.mjs`，MODE=before/after 同一脚本同机位同 HUD）

- 站位 SE `[29,28]` 朝上，玩家 `(2832,2736)`，相机 `scroll=(2472,1957)`、`camera 720×1558`、canvas 390×843.9 CSS → 1.0833 物理 px/设计 px；底座×屋檐重叠区（world x 2688..2784、y 2688..2715 = 截图物理 px 234..338 × 792..821，共 3016 px）像素统计：
  - **修复前**：浅色石台像素 **966**、金瓦像素 **279**，中心 px `(189,188,170)`（石台）。
  - **修复后**：浅色石台像素 **4**、金瓦像素 **1333**，中心 px `(88,61,29)`（金瓦正脊暗线）。
- 四尊石狮逐一实机核对（`NW [21,20]`、`NE [29,20]`、`SE [29,28]`、`SW [21,28]`）：只有 SE 石狮底座矩形与墙格相交（`[27,28]`/`[28,28]`）；NW/NE/SW 的 `overlapCells=0`（底座与任何墙格都不相交）→ 无同类问题，截图均正常。北墙在石狮北侧时石狮仍在屋檐前（`containerDepth=1245 < wall depth`）。
- 控制台 0 error / exception 0；预览顶部调试条出现在截图里（正式包无调试条）。

### 4) 护栏 / 文件清单

- 新增 `test/ch01-cining-mail283.test.ts`（5 用例）：①PIL 读 `terrain-3.webp` 断言 row 28 墙格顶部 14 源行无石台浅色像素（≤5）且金瓦像素 ≥200（旧版 208/77）；②compose 生成器源顺序（石台循环在 `A.draw_walls` 之前、墙后不再画石台）；③站位 `[29,28]` 朝上用真 `castVisionPolygon/tilesInPolygon/tilesInAmbient` 得出 `[28,28]` visible、`[27,28]` explored；④真 `CiningGarden` + 真 `CiningLionVisual` 断言 `[27,28]`/`[28,28]` overhead 格 `visible=true`、alpha `1−CINING_FOG.exploredAlpha`/1、`depth=1363 > 石狮容器 1345`、按真实 depth 稳定排序在石狮容器之后、且北侧墙 depth 小于石狮；⑤NW/NE/SW 底座与墙格无相交，仅 SE 为 `[27,28]`/`[28,28]`。
- 文件清单：`tools/compose-cining-map.py`、`public/assets/img/map/ch01/cining/terrain-3.webp`、`test/ch01-cining-mail283.test.ts`、`AGENTS.md`（§0 + 规则 41g）、`docs/CINING-IMPLEMENTATION.md`（本节）、`docs/CINING-VISUAL-REVIEW.md`（§17）。未改运行时源码（overhead 契约与纵深表沿用 277）。
- 证据（`.evidence/email/283/`）：`verify-mail-283.mjs`、`report-before.json`/`report-after.json`、`before-lion-SE-390x844.png`、`after-lion-SE-390x844.png`、`after-lion-{NW,NE,SW}-390x844.png`、`before-lion-*.png`、`zoom-before.png`/`zoom-after.png`、`zoom-before-after-283.png`、`board-mail-283.jpg`、`after-four-lions-390x844-sheet.jpg`、`before-assets/terrain-3.webp`（修复前对照）、`compose.log`、`verify-before.log`/`verify-after.log`。


## 2026-12-28 邮件 uid=286 警觉条统一 + 满格回本次进入点

- **统一警觉条**：`syncExposureBar()` 改为消费公共 `ExploreAlertBar`（`src/ui/explore-alert-bar.ts` + 纯几何 `explore-alert-bar-plan.ts`），与御膳房完全同一位置/样式：屏幕层顶部居中、`safeTop + 196`、40 高胶囊、26 眼睛（`img.ui.ch01.kitchen.eye`，慈宁宫 `requires` 已含 `ch01.kitchen`，资源无新增）、232×10 轨道、55%/80% 刻度、四档色、critical 呼吸、colorAssist 斜纹/网纹+20 高、「即将被梦域驱逐」+两侧光带。`hardPaused()` / `enemies.busy` 时隐藏（自由探索始终显示，含 0 警觉）。topReserve 徽标避让 `ATTACK_BADGE_TOP_RESERVE = EXPLORE_ALERT_ATTACK_TOP_RESERVE = 258`。
- **顶部避让实测**：页眉 161、notice Label 161–189、菜单/地图按钮 24–106，胶囊 196–236 → 无重叠（旧 184 时 notice 与胶囊重叠 5px，故两图统一改 196）。
- **满格送回本次进入点**：`applyEntryPosition()` 末尾用 `captureExploreEntryAnchor` 记录实际落点（首次 [24,70] 朝上 / 战斗返场 `ret.point` / 读档落点 / 预览 spot），内存字段不写档；`handleExpel()` 落 `this.entryAnchor`、白闪 180ms、短提示「被梦域吐了出去，回到进入此地时的位置。」，`resumeAfterExpel()` 清警觉/复位怪/给宽限，`expelling=false` 恢复控制；`CiningEnemies.expel()` 不再发旧落点文案。
- **DEV 预览**：`__avmCining.setExposure(value)`（`setExposureForPreview`，只由预览后门调用），快照新增 `entryAnchor`、`alertBar`。
- **证据**：`.evidence/email/286/report.json`（37/37 通过、console error 0、pageerror 0）；`02-cining-alert-60/85-390x844.png`、`03-cining-notice-and-alert-bar-390x844.png`、`07-cining-returned-24-70-390x844.png`、`08-cining-spot-returned-24-68-390x844.png`。护栏 `test/explore-alert-bar-unified.test.ts`、`test/explore-entry-anchor.test.ts`。


## 291 已探索视野外白雾恢复可感知（2026-12-31，邮件 uid=291，0.1.143 草稿，未发版）

- 用户原话：「后面两个白天地图，自从上次改造之后，已探索的视野外地区的白色半透明遮罩几乎看不到了，这不好。需要让玩家能明白，他的身后是没有视野，可能出现敌人的。」同日追加：「『已探索但当前不在视野内』区域的白色半透明遮罩数值调到 0.4，现在还是不太明显」。截图 `.evidence/email/291/img0.jpg`（慈宁宫走廊）与 `img1.jpg`（坤宁宫暖色地砖/南横街）。
- **路径核实**（真 Chromium 运行期读 `scene.constructor.name` / `garden.constructor.name` / `fog.constructor.name`）：慈宁宫 `Ch01CiningScene` → `CiningGarden`（内部 `FieldGarden`，koi `fogReveal:false`），坤宁宫 `Ch01KunningScene` → `KunningGarden`（`FieldGarden`，koi `fogReveal:true`）；两图白雾层都是 `new CiningFog(...)`，唯一数值源都是 `src/world/cining-fog.ts` 的 `CINING_FOG`，立物/红绸/石狮/overhead/树冠/锦鲤三态都经 `cining-garden-reveal.ts` → `ciningFogAlpha()`。
- **唯一真值**：`CINING_FOG.exploredAlpha` **0.039 → 0.20 → 0.40**（最终按用户指定取 0.40；`unknownAlpha:1`、当前视野 0 不变）。派生全部只读它：`ciningFogAlpha()`（explored 0.40 / visible 0 / unknown 1）、`renderFog()` 与 `featherVisionEdges()` 的 `1 − exploredAlpha`（= 0.60，两处都只写 `1 - CINING_FOG.exploredAlpha`）、`cining-garden-reveal.ts`（unknown 0 / explored 0.60 / visible 1）、`cining-lion-art.ts` 经 `ciningRevealForCell`、`FieldGarden` 立物/锦鲤/overhead 淡出、树冠遮挡 `0.60 × 0.4 = 0.24`（被遮挡时叠加）。`src/explore/features/puzzles/lion-visual.ts` 通用 `defaultReveal` 里遗留的硬编码 `0.961` 已改为 `1 - ciningFogAlpha('explored')`，现在自动随之为 0.60，不再有第二份旧派生值。宝箱 `FIELD_CHEST_EXPLORED_ALPHA = 0.55` 是「已探索已开箱」的独立显示档，按原逻辑保持 0.55 不随雾变。语义检查：0.60 的立物/石狮/树冠/overhead 淡出仍清晰可辨，不会在已探索区变得看不见；已探索树冠遮挡玩家时 0.24 仍留轮廓。
- **最终取值 0.40 的理由**：按用户追加反馈指定 0.40（高于历史 0.26）；已探索区覆盖约四成白色罩层，与当前视野（清楚）、未知区（全白）形成三档明显分界，走过地形与地标仍可辨认。真机截图核对 0.40 下慈宁宫青灰石砖、坤宁宫暖色地砖的砖缝与石灯/花池等地标仍清晰可读。
- **修复后同屏实测**（真 Chromium 390×844 CSS / DPR2 / 触屏，`scene.ch01.cining&phase=explore&spot=12,17&hud=0` 与 `scene.ch01.kunning&phase=explore&spot=32,62&hud=0`，真实方向键向下走 9 / 16 格后松键停住；截图前 `game.loop.sleep()` 冻结一帧，保证采样框与截图帧完全一致；坤宁宫取证前 `forceState({cleared: all})` 临时清巡逻只为避免走位触发遭遇战，不碰雾/视野/画面；两图预览 localStorage 前后一致、console error 0）：
  - 同屏「已探索视野外地面 − 当前视野内地面」（CIELAB）：
    - 慈宁宫：ΔL* **−2.25 → +3.50 → +8.25**（0.039→0.20→0.40），ΔE76 **2.26 → 3.69 → 8.58**；0.40 的 RGB 差 [+25.53, +20.96, +18.14]。
    - 坤宁宫：ΔL* **−0.19 → +4.30 → +7.38**，ΔE76 **1.33 → 5.31 → 10.08**；0.40 的 RGB 差 [+14.03, +20.52, +31.44]（暖黄地砖被白雾明显去饱和、泛白）。
  - 同一批已探索格（三态都存在且同状态；慈宁宫 31 格 / 坤宁宫 36 格）三态均值：
    - 慈宁宫 RGB [127.23, 134.13, 131.11] → [141.70, 146.86, 142.68] → [155.45, 158.62, 152.81]；0.039→0.40 提亮 RGB +[28.22, 24.49, 21.70]（ΔL* **+9.61**）；0.20→0.40 提亮 +[13.75, 11.76, 10.13]（ΔL* **+4.58**）。
    - 坤宁宫 RGB [161.95, 152.52, 129.56] → [171.39, 162.69, 141.57] → [183.37, 176.36, 157.83]；0.039→0.40 提亮 RGB +[21.42, 23.84, 28.27]（ΔL* **+8.85**）；0.20→0.40 提亮 +[11.98, 13.67, 16.26]（ΔL* **+5.04**）。
  - 同一批可见格 before→after 仅 ΔRGB +[1.32, 1.16, 1.04]（慈宁宫 9 格）/ +[0.55, 1.69, 3.44]（坤宁宫 23 格），为薄雾相位噪声范围，视野内保持清楚。
  - fog 画布 α：已探索平台 **10 → 51 → 102/255**（0.039→0.20→0.40），视野内 0、未知区 255 不变。0.40 已探索区亮度标准差 stdL 为可见区 0.73–1.27 倍，地形纹理仍可读。
- **补充档位扫描**（首轮未冻结帧，用于确认趋势；0.13/0.18/0.20/0.26 已探索视野外−视野内 ΔL*：慈宁宫 +1.51/+2.31/+3.02/+5.58，坤宁宫 +1.88/+2.92/+3.79/+4.68；0.26 仍被用户认为不够明显，最终按追加反馈定 0.40）。
- **文件清单**：`src/world/cining-fog.ts`（唯一真值 0.40 + 注释）、`src/world/cining-mist.ts`（注释）、`src/explore/features/puzzles/lion-visual.ts`（此前已改为 `1 - ciningFogAlpha('explored')`，无硬编码）、`test/cining-fog.test.ts`（0.40 + `1 − exploredAlpha = 0.60` + 禁 0.039/0.961 + 单一真值/`lion-visual` 派生护栏）、`test/cining-garden-reveal.test.ts`（0.40 / 0.60）、`test/ch01-cining-mail277.test.ts`（0.6）、`test/ch01-cining-mail283.test.ts`（0.6/1 标题）、`test/cining-tree-occlusion.test.ts`（0.6/0.24）、`AGENTS.md`、`docs/CINING-IMPLEMENTATION.md`、`docs/KUNNING-IMPLEMENTATION.md`、`docs/RENDER-LAYERS.md`；未改 `package.json` / `cordova/config.xml` 版本号。
- **证据**（全部 `.evidence/email/291/`）：`before-{cining,kunning}-390x844.png`（0.039）、`prev020-{cining,kunning}-390x844.png`（0.20）、`after-{cining,kunning}-390x844.png`（0.40）、三列对照板 `board-before-after-390x844.jpg`（1218×1974，约 398 KB）、旧两列板 `board-039-020-390x844.jpg`、候选 `cand0{13,18,20,26}-{cining,kunning}-390x844.png`、`report-{before,prev020,after,cand*}.json`、`samples-*.json`、`stats-*.json`、`compare.json`（含 `matchedTiles` 同格统计）、脚本 `verify-mail-291.mjs` / `measure.py` / `make_board.py` / `lib-pw.mjs` / `vite-291.config.mts`、`dev-5291.log`、`check.log`。
- **`pnpm check`（`.evidence/email/291/check.log`，EXIT:0）**：`tsc -p tsconfig.json` 通过；主测 **353 文件 / 3890 用例全过**；vendor 四包 281 / 314 / 426 / 404 全过；`assets:check` 505 key / 505 url；`assets:pass` 可走格 509 / 1782 与 `RoomDef.ascii`、`pass-grid.json` 一致。首轮曾遇 vendor `phaser` 包 4 个文件 10s 钩子超时（并行任务负载所致，与本改动无关），重跑即全绿。
- **命令**：`PHASE=before|prev020|after node .evidence/email/291/verify-mail-291.mjs`、`python3 .evidence/email/291/measure.py <phase>`、`python3 .evidence/email/291/make_board.py`、`pnpm check`。


## 2027-01-01 两宫补景轮·慈宁宫：花坛加密 + 空场补立物 + 床面装饰（0.1.152）

- **花坛加密（带花立物 64 → 106 株）**：牡丹 63 → 91（main 30 / white 30 / pink 31，全局轮转均衡）、玉簪 1 → 7（坛角叶团）、粉团/鸢尾低矮花丛 8 丛。各坛：`[11-18,7]` 10→13、`[34-37,7]` 5→7、`[14-15,47]` 2→3、`[33-34,47]` 2→3、`[16-17,48-51]` 5→8、`[31-32,48-51]` 5→8、`[11-12,33-34]` 2→4、`[36-37,33-34]` 2→4、`[6-7,51]` 2→3、`[20-21,52-53]` 2→4、`[27-28,52-53]` 2→4、`[14-19,63-65]` 12→15、`[29-34,63-65]` 12→15。compose 5c/5d 摆花改 `FLOWER_BED_GRID` 显式网格错落 + `CLUSTER_BEDS` 8 丛 + `HOSTA_BEDS` 6 团。
- **空场补立物（立物 84 → 166；+40 件；可走 1565 → 1525）**：`CiningPropKind` 扩 `stone-bench/flowerpot/stone-table/bronze-vat/flower-cluster-pink/flower-cluster-iris/stone-spire`；compose 新增通用补景段（锚格底边中心 + 接触影 + `PROP_DISPLAY_SIZE` 显式尺寸，探针按 w/2,h/2 重采样 alpha）；ASCII 16 行新增 40 个 `o`。放置：石凳 ×14（北庭[8,5]/[39,5]、南露台[13,31]/[17,31]、南夹道[13,64]/[20,64]/[28,64]/[35,64]、西廊[6,18]/[10,18]、东廊[36,18]/[40,18]、西花院[13,50]、东石院[35,55]）；花缸 ×14（北庭[8,9]/[39,9]、南露台[9,31]/[38,31]、南夹道[9,60]/[39,69]、西廊[14,17]/[4,29]、东廊[34,17]/[43,29]、东石院[43,51]/[36,51]、西桥座室[15,41]、东桥座室[37,46]）；圆石桌 ×3（南露台[15,31]+凳[13,31]/[17,31]、西廊[8,18]+凳[6,18]/[10,18]、东廊[38,18]+凳[36,18]/[40,18]）；铜缸 ×2（南露台[20,31]/[27,31]）；石灯 8→12（北庭[21,5]/[26,5]、北夹道[19,11]/[23,11]）；石笋 ×3（东石院[40,51]/[36,53]、东桥座室[34,46]）。
- **床面装饰**：`_decorate_bed_surface`（苔点/小落瓣/小石子/细叶，仅落土面内）+ `_scatter_rim_petals`（每坛外沿 6–12 片落瓣）；`cining-map.gen.ts` manifest 增 `flowerBeds`；`public/assets/img/core/save_cining.webp` 随 compose 重生成。
- **新立物**：见 `docs/ASSET-CREDITS.md` §63；复用坤宁 `stone-bench`/`flowerpot` 用慈宁独立 key 指向同一 kunning 文件。
- **测试与证据**：`pnpm check` 全绿（365 文件 / 3987 用例 + vendor 281/314/426/404 + assets 528 key + pass-grid）；`test/cining-visual-coherence.test.ts`/`cining-garden-layers.test.ts`/`garden-critters.test.ts` 石灯 8→12 同步，`explore-map-packs.test.ts` 坤宁 75→147；实机截图 `.evidence/map-fill-20270101/`（before/after 54 张 + after-closeups 19 张 + after-fx 20 张；console/page error 0）。
