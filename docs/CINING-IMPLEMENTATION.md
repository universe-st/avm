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

- 普通探索采用 10 秒善变。西线必须冒充掌花太监，镜前按交互时判身份。提前击败、超时或读档失去身份，在漏窗主动重映原来的绕背机会，无额外掉落、无刷经验、无强制罚站。打倒门卫不能跳过验身。
- 持钥金吾卫背刺后留下需主动拾取的关键物，落点随进度保存，失效时回东院固定可达点。正面战胜该目标则直接登记。钥匙不占背包，其他同型怪和增援不掉钥匙。普通战利品遵照现行规则。
- 各半桥从门后分别开启，合起来开双闩。四狮按西北、东北、东南、西南顺序记方向，初始北、西、东、南，目标东、南、西、北。每次顺时针转 90°，正确水槽当场通水。红绸仅作地标。北庭只有水中海棠，巡逻在外围。狮谜不用记前院暗号。坤宁宫只保留出口提示。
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
