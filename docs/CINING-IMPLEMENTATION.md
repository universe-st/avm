# 慈宁宫落地清单

依据 [皇城首区计划](PLAN-CINING-PALACE.md)。2026-12-19 开工，基线 `2edacc0`。按下表六个可验收的交付项执行，每项留截图、命令结果与改动清单，分别汇报。全部完成后另做独立复验。任务编号同时用作测试与截图索引。

| 编号 | 范围及责任边界 | 验收条件 |
| --- | --- | --- |
| C1 地图与路线 | 地图数据、通行变化、九个巡逻点、二十箱点位、路线单测 | 48×72，96 设计像素一格。西东任意顺序。每座桥只能从各自门后升起，单侧不能到北庭。逐格核查开关、巡逻与 20 箱可达性，留实测路线图 |
| C2 探索场景 | 地图展示、白雾、视锥、操作与 HUD、预览、御膳房正式交接 | 传膳门白闪后直接可走，无剧情。当前清楚、记忆浅雾、未知乳白。整墙和转身不漏光，屏幕地图同步。触屏与键鼠均可操作 |
| C3 潜入与战斗 | 场上敌人、识别物、AI、背刺善变、战斗与结算、返场 | 5 太监幻影、4 金吾卫（矿工伪造）。仅这两种对手，背刺不入战、10 秒伪装、主动拾取，追击和先手沿用。胜败返场保留已清目标，预览隔离 |
| C4 机关与出口 | 身份门、重映、钥匙门、左右桥闩、四狮、北出口、机关视效 | 目标提前击败仍能重试，拾钥和打赢都能过关。四狮可以逐尊重转，按正确方向通水。出口只记完成，可折返，不进坤宁宫 |
| C5 宝箱与持续进度 | 宝箱与奖励、周目状态、继续、三槽读写、旧档、探索菜单 | 20 箱不妨碍通关。超量、重复、写失败无损失。离开、交战、重进、读档均保留本周目已确认状态。新周目清空，预览不写盘 |
| C6 宫苑表现 | 正交地景、分区、梦境碎片、海棠三态、庭院战斗背景、局部动效与声音、资源清单 | 从真实网格生成画面。角色八向站走核对，演示门桥水狮动效，减动效保留解谜信息，纹理尺寸和白雾性能检查 |

## 计划中有不同表述的地方按以下规则实现

- 普通探索采用 10 秒善变。西线必须冒充掌花太监，镜前按交互时判身份。**掌花太监被清除（背刺或战斗胜利）后 30 秒（只在世界推进时计时）自动回到巡逻起点重新刷出**，读档/战斗返场保留剩余时间；玩家正冒充掌花太监时到点先等伪装结束。等待的 30 秒里仍可在漏窗主动重映映影练绕背（可选），本体回来时映影散场；两者都不额外给掉落/经验，不强制罚站。打倒门卫不能跳过验身。
- 持钥金吾卫背刺后留下需主动拾取的关键物，落点随进度保存，失效时回东院固定可达点。正面战胜该目标则直接登记。钥匙不占背包，其他同型怪和增援不掉钥匙。普通战利品遵照现行规则。
- 各半桥从门后分别开启，合起来开双闩。四狮按西北、东北、东南、西南顺序记方向，初始北、西、东、南，目标东、南、西、北。每次顺时针转 90°，正确水槽当场通水。红绸仅作地标。北庭无实体海棠（2026-12-20 邮件 260 第 2 条已删旧水中树倒影），巡逻在外围。狮谜不用记前院暗号。坤宁宫只保留出口提示。
- 乳白雾遮住敌人本体、视锥、宝箱和金圈。按计划 §4.3，四格内无遮挡的近身敌人可露淡剪影及警觉符号，墙后始终不可见。任务只标已知目标。御膳房预览保留结束卡，正式完成和旧 `kitchen.done` 都能继续入园，无新增对白。

## 协作接口

各模块由 `src/scenes/ch01-cining-scene.ts` 统一调度。下列名称给并行实现对接，最终以类型和单测为准。交接调整由两个责任人同步，同一个文件同一时间只由一个人写。

- C1 交付 `src/map/rooms/ch01-cining.ts`。`CINING_ROOM: RoomDef` 含 `patrols`，`ciningRoom(state)` 根据两扇门、两座半桥和四狮方向计算通行。`northOpen` 仅缓存双闩是否开启。北拱门还要求四狮全对，缺少朝向时保持关闭。`CINING_CHESTS` 采用 `id/at/chips` 结构。`CINING_POINTS` 含 `mirror/echo/lock/westBridge/eastBridge/northGate/exit/keyFallback` 的可站交互格和 `lions` 四座基座格。`CINING_GATES` 记录各动态格集合，画面与通行共用。地图和数据的数组坐标统一为零基 `[列,行]`，原点 (0,0)。巡逻用稳定 ID `flower` 掌花太监、`key` 持钥金吾卫。`kind: 'guard'` 为金吾卫。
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
  掉钥/战利品/清怪）；`CiningBattleRequest` 在冲刺前构造，冲刺不会带偏返场点；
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
