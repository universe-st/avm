# 探索地图框架复用重构计划（新地图数据化 + 新能力可复用）

> 状态：**已实施（2026-12-30，Phase 0–4 全部落地）**。实施结果与现行契约见 [EXPLORE-ARCHITECTURE.md](EXPLORE-ARCHITECTURE.md)。
> 提交记录：Phase 0–1 `9e935fa`；Phase 2 `ae8f651`；Phase 3 `fa41b20`；Phase 4 `b4d77b9`；真机验收修复 `eae13ec`/`a8289d9`/`4ca6e87`；底图尺寸修复见 0.1.135。`pnpm check` 全绿（345 文件 / 3803 用例）。
> 依据：2026-12-30 盘查结论（御膳房 / 慈宁宫 / 坤宁宫三图复用量化）+ 用户拍板的 5 项决定。
> 实施时每完成一个阶段同步更新本文状态与 `docs/INDEX.md`，落地记录写进各阶段提交说明。

## 0. 用户拍板结论（2026-12-30）

1. **不再兼容旧档**：`RunStateV1` 直接改为通用的 `maps` 快照结构，旧字段 `cining` / `kunning` 删除，不写旧档迁移适配器；旧存档按“无该图进度”处理。
2. **认可地图数据用 TypeScript 数据模块**（不用 JSON）：保留类型检查与声明式条件表达式；所谓“只改数据”指不新增场景、控制器、HUD/弹窗等代码。
3. **御膳房纳入同一轮重构**：御膳房 6995 行场景一并迁到通用 `ExploreScene`；它的限时应答、跟随 NPC、躲藏点、教学步骤抽成公共能力，后续地图直接选配。
4. **目录与命名按建议**：新地图唯一目录 `src/maps/ch01-<id>/`；旧的 `src/world/kunning-*` / `cining-*` / `kitchen-*` 表现模块按阶段并入 `src/explore/` 后删除；`battle/data/` 数值模板跨图复用。
5. **验收口径为完整验证游戏流程**：真实浏览器从标题一路玩到第一章结束卡，全流程无辅助走正式路线；结构护栏、既有单测、三图舞台冒烟、截图抽帧对比全部作为门槛。

## 1. 背景：为什么必须重构

2026-12-30 盘查（只读）确认坤宁宫存在大量独立/复制逻辑：

| 层 | 坤宁宫 | 对照 | 重复程度 |
| --- | --- | --- | --- |
| 探索场景 | [ch01-kunning-scene.ts](../src/scenes/ch01-kunning-scene.ts) 4794 行 / 145 方法 | 慈宁宫场景 3039 行 / 98 方法 | 56 个同名方法高度相似（约 1175 行，约文件 1/4），22 个名称归一后逐字一致，10 个在三个场景里完全相同 |
| HUD | [kunning-hud.ts](../src/ui/kunning-hud.ts) 353 行 | [cining-hud.ts](../src/ui/cining-hud.ts) 335 行 | 改名后 diff 仅几十行（坤宁宫只多 3 个可选字段、“伪装”文案与地点名） |
| 宫苑表现 | [kunning-garden.ts](../src/world/kunning-garden.ts) 901 行 | [cining-garden.ts](../src/world/cining-garden.ts) 883 行 | 复用纯函数，但 `CiningGarden`→`KunningGarden` 整类重写（14 个同名方法） |
| 敌人控制器 | [kunning-enemies.ts](../src/world/kunning-enemies.ts) 1187 行 | [cining-enemies.ts](../src/world/cining-enemies.ts) 1842 行 | 复用演员/规格，但 51 个同名方法复制重写，再叠蒋妃“让路/禁攻” |
| 机关/水系 | [kunning-puzzles.ts](../src/world/kunning-puzzles.ts) 1535 行 + [kunning-waterworks.ts](../src/world/kunning-waterworks.ts) 260 行 | [cining-puzzles.ts](../src/world/cining-puzzles.ts) 979 行 | 代码重合 0%，只复用 `CiningLionVisual` 与配色/纹理；水系与门扇全自写 |
| 状态/存档 | [kunning-state.ts](../src/app/kunning-state.ts) 479 行 + [kunning-save.ts](../src/app/save/kunning-save.ts) | [cining-state.ts](../src/app/cining-state.ts) 430 行 + [cining-save.ts](../src/app/save/cining-save.ts) | 同构镜像：sanitize/read/write/carry/chestOpened 按前缀再写一遍 |
| 剧情/任务 | [ch01-kunning.ts](../src/story/ch01-kunning.ts) + [kunning-beat-timeline.ts](../src/world/kunning-beat-timeline.ts) + [kunning-guide-plan.ts](../src/map/core/kunning-guide-plan.ts) | 慈宁宫剧本/任务定义 | `KunningBeatTimeline` 仅坤宁宫有；任务文案一部分在 guide-plan、一部分硬编码在场景 `kunningQuestViews()`，没有统一数据真值 |
| 模态 UI | kunning-leave-modal.ts（已移除，0.1.143：坤宁宫南门改为直接返回、不再二次确认）、[kunning-ending-card.ts](../src/ui/kunning-ending-card.ts)、[kunning-edict-modal.ts](../src/ui/kunning-edict-modal.ts) | [kitchen-modals.ts](../src/ui/kitchen-modals.ts) | 确认框只差文案也另写了一个 modal 文件 |
| 区域地图规格 | [kunning-map.ts](../src/ui/kunning-map.ts) | cining-map / cining-map-model | 各自拼分区/标记；0.1.133 的“格坐标再乘 tileSize 卡死 3.5s”就出在这条独立坐标链 |

已真正复用的部分：地图核心（vision / collision / cover / stealth / exposure / alarm / patrol / room / kitchen-movement）、`CiningFog`、`ExploreAttackController`、`explore-entry-anchor`、`CiningLionVisual`、`CiningEnemyActor`/`CiningDisguiseBody`、`chest-field`+`ChestView`、`DialoguePlayer`、`AreaMapController`、`ExploreAlertBar`、任务追踪、`dream-warp`、存档框架、战斗核心与数值模板。

**根因**：三个地图是三个独立 Phaser 场景类（6995 / 3039 / 4794 行），复用只发生在叶子函数，编排层（输入/菜单/地图/存档/对话/战斗转场/任务同步/HUD）逐代复制；新能力以“地图专属 文件”落地，没沉淀成可复用能力。

## 2. 目标与验收口径

1. **新地图 = 1 个地图数据包**：房间/地形、立物/水面、敌人配置、交互点、宝箱、剧本/触发、任务/引导、战斗/出口全是数据；场景、HUD、存档、地图 UI 不新增文件、不改公共代码。
2. **新逻辑/新界面只能以“能力（feature）”形式新增**：放进统一目录、注册进能力表、带自己的配置 schema 与单测；任何地图在数据里写 `{ feature: 'xxx', config: {...} }` 即可复用，禁止再写 `kunning-xxx.ts` 这类地图专属控制器。
3. **行为与视觉不变**：现有三张地图的全部玩家可见行为、文案与画面在重构前后一致（结构护栏与既有单测持续通过）。
4. **完整流程可通关**：标题 → 开幕 → 开场 CG → 寝室 → 金殿剧情战 → 准备 → 御膳房 → 慈宁宫 → 坤宁宫 → 结束卡，真实输入无辅助走通。

## 3. 目标架构：1 个场景 + 1 套能力库 + N 个数据包

```text
src/maps/ch01-kunning/     ← 地图数据包（新地图只加这一层）
  index.ts   ExploreMapDef（id/sceneKey/标题/存档/资源/入口）
  room.ts    RoomDef、地形、点位、宝箱、巡逻
  garden.ts  GardenDef（底图块/屋檐/立物/水面/鱼/花）
  enemies.ts EnemyFieldDef（巡逻/身份/伪装/重刷/让路）
  story.ts   剧本 beats、触发规则、cue 参数
  quests.ts  阶段表（目标/任务/追踪同一真值）
  state.ts   状态 schema
  assets.ts  资源 key/关卡包声明

src/explore/               ← 公共引擎（只此一份）
  explore-scene.ts         通用 ExploreScene（目标 ≤800 行）
  registry.ts              MAP_REGISTRY / FEATURE_CATALOG / UI_REGISTRY
  state.ts                 通用地图快照（run.maps）
  guide-plan.ts            阶段解析（HUD/任务/追踪同源）
  area-map-spec.ts         通用区域地图规格生成
  validate-map-def.ts      地图数据包 schema 校验
  features/
    garden/                通用宫苑表现
    enemies/               通用巡逻/伪装/暴露/清怪/重刷
    chests/                通用宝箱
    lion-waterway/         石狮引水（可配置 N 狮、环形或直入池、槽位/池矩形）
    palace-gate/           宫门/门洞/门扇/门禁
    barrier/               空气墙/心防
    bridge-seat/ mirror-door/ bell-door/ key-door/
    story-interact/        点击触发剧本的交互点（废谕堆/偷听/查看手谕）
    hide-spot/ timed-response/ follow-npc/ tutorial-steps/（自御膳房抽）
  cues/                    参数化演出 cue 库（镜头/闪光/粒子/字卡/CG/替身变身…）

src/ui/explore-hud.ts      唯一 HUD（替代 cining-hud / kunning-hud）
src/ui/explore-modals.ts   通用确认/卡片/图查看弹窗
```

## 4. 核心数据契约（示意，实施时以 `src/explore/types.ts` 为准）

```ts
interface ExploreMapDef {
  id: string;                 // 'kunning' → run.maps.kunning
  sceneKey: SceneKey;
  title: string;
  checkpoint: CheckpointId;
  saveModule: SaveModule;
  assets: { bundle: string; stageRequires: string[]; battleBundles?: string[] };
  bgm: BgmId;
  room: RoomDef;
  garden: GardenDef;
  enemies: EnemyFieldDef;
  features: { feature: string; config: unknown }[]; // 所有机关/交互/演出能力
  story: { scripts: Record<string, ScriptDef>; triggers: TriggerRuleDef[] };
  guide: { stages: StageDef[] };                    // 阶段表
}

// 阶段条件用声明式表达式，匹配表中的第一条就是当前阶段；
// HUD 黄字 / 任务面板 / 追踪箭头全部消费同一个结果
interface StageDef {
  id: string;
  when: ConditionExpr; // { all: [ { field: 'edictClue', eq: true }, { computed: 'lionsAligned', eq: true } ] }
  objective: string;
  questId: string;
  title: string;
  target: { point: string } | { actor: string };
  targetLabel: string;
}

interface ExploreFeature {
  id: string;
  parseConfig(raw: unknown): Config;
  create(ctx: FeatureContext, cfg: Config): {
    update?(dtMs: number): void;
    destroy?(): void;
    actions?(): MapAction[];   // 交互键/金圈/触发半径
    markers?(): MapMarker[];   // 仅地图/世界层需求，不碰 UI 实现
    debug?(): unknown;
  };
}

// 剧本：beats 里台词与参数化演出拍混排；cue 处理函数来自共享 cue 库
type BeatDef =
  | { id: string; line: DialogueLine }
  | { id: string; cue: string; params?: Record<string, unknown> }
  | { id: string; waitMs: number };
```

**关键点**：地图数据用 TypeScript 数据模块（不引 JSON），保持类型检查和条件表达式；数据只描述“有什么、在哪、满足什么条件时干什么”，不写流程控制语句。真有特殊流程时写成已注册 feature 的配置或共享 cue/动作组合。

## 5. 现有模块归位表

| 现状 | 去向 |
| --- | --- |
| [ch01-kunning-scene.ts](../src/scenes/ch01-kunning-scene.ts)、[ch01-cining-scene.ts](../src/scenes/ch01-cining-scene.ts)、[ch01-kitchen-scene.ts](../src/scenes/ch01-kitchen-scene.ts) | 统一进 `src/explore/explore-scene.ts`；三者各剩 3–10 行薄壳（`mapId = 'kunning'` 等） |
| [kunning-hud.ts](../src/ui/kunning-hud.ts) + [cining-hud.ts](../src/ui/cining-hud.ts) | 合成 `src/ui/explore-hud.ts`；功能键由 feature 声明 `extraActions` 槽位 |
| kunning-leave-modal.ts（已移除，0.1.143：南门直接返回不再确认）、[kunning-ending-card.ts](../src/ui/kunning-ending-card.ts)、[kunning-edict-modal.ts](../src/ui/kunning-edict-modal.ts) | `src/ui/explore-modals.ts` 的通用确认/卡片/图查看弹窗，地图只给文案与图 key |
| [kunning-garden.ts](../src/world/kunning-garden.ts) + [cining-garden.ts](../src/world/cining-garden.ts) + [kunning-overhead.ts](../src/world/kunning-overhead.ts) + [cining-overhead.ts](../src/world/cining-overhead.ts) | `features/garden/` 一个 `FieldGarden`，地图只给 `GardenDef` 数据（坤宁宫的莲簇/宫灯晕变可选配置项） |
| [kunning-enemies.ts](../src/world/kunning-enemies.ts) + [cining-enemies.ts](../src/world/cining-enemies.ts) + [kunning-enemy-rules.ts](../src/map/core/kunning-enemy-rules.ts) + [cining-enemy-rules.ts](../src/map/core/cining-enemy-rules.ts) + [cining-enemy-roles.ts](../src/map/core/cining-enemy-roles.ts) + [cining-enemy-reconcile.ts](../src/map/core/cining-enemy-reconcile.ts) + [cining-enemy-echo.ts](../src/map/core/cining-enemy-echo.ts) | `features/enemies/` 一个 `FieldEnemies` 基体 + 可插拔能力：`disguise`、`respawn`、`story-guards`、`flower-identity`、`key-carrier`、`echo`、`yield`（坤宁宫蒋妃让路）；地图用配置开/关 |
| [kunning-puzzles.ts](../src/world/kunning-puzzles.ts) + [kunning-waterworks.ts](../src/world/kunning-waterworks.ts) + [cining-puzzles.ts](../src/world/cining-puzzles.ts) + [kunning-puzzle.ts](../src/map/core/kunning-puzzle.ts) + [cining-puzzle.ts](../src/map/core/cining-puzzle.ts) + [cining-bridge-geometry.ts](../src/map/core/cining-bridge-geometry.ts) + [cining-puzzles-art.ts](../src/world/cining-puzzles-art.ts) + [cining-lion-art.ts](../src/world/cining-lion-art.ts) + [cining-lion-turn.ts](../src/world/cining-lion-turn.ts) | 拆成 `features/lion-waterway`（N 狮、初值/正解、环形接龙或直入池由配置决定）、`palace-gate`（复用竖向门扇绘制）、`barrier`、`bridge-seat`、`mirror-door`、`bell-door`、`key-door`；美术类与配色/纹理继续共用 |
| [chest-field.ts](../src/world/chest-field.ts) + [kunning-chests.ts](../src/world/kunning-chests.ts) + [cining-chests.ts](../src/world/cining-chests.ts) + [ch01-kitchen-chests.ts](../src/map/rooms/ch01-kitchen-chests.ts) + [kitchen-chests.ts](../src/rpg/kitchen-chests.ts) + [cining-chests.ts](../src/rpg/cining-chests.ts) + [kunning-chests.ts](../src/rpg/kunning-chests.ts) | `features/chests/` 一个 `FieldChests` + 通用 `openFieldChest(def, run, seed)`，掉落表配在宝箱定义上 |
| [kunning-state.ts](../src/app/kunning-state.ts) + [cining-state.ts](../src/app/cining-state.ts) + [kunning-save.ts](../src/app/save/kunning-save.ts) + [cining-save.ts](../src/app/save/cining-save.ts) + [kitchen-explored.ts](../src/app/save/kitchen-explored.ts) + [field-bag.ts](../src/app/field-bag.ts) 专属方法 | `src/explore/state.ts`：`RunStateV1.maps[id]` 通用快照（explored/cleared/chests/respawnMs/flags 通用字段 + schema 扩展字段）；`FieldBag.mapState/mapChests/saveMapState`；旧 `cining`/`kunning` 字段与专属方法删除（不兼容旧档） |
| [kunning-guide-plan.ts](../src/map/core/kunning-guide-plan.ts) + 场景内 `kunningQuestViews()` + [cining-puzzle.ts](../src/story/cining-puzzle.ts) 的任务定义 | 全进地图包 `quests.ts` 阶段表；`src/explore/guide-plan.ts` 统一 `resolveGuidePlan`，HUD/任务/追踪只读它；`KUNNING_OBJECTIVES` 兼容表删除 |
| [ch01-kunning.ts](../src/story/ch01-kunning.ts) + [kunning-text.ts](../src/story/kunning-text.ts) + [kunning-script-cues.ts](../src/world/kunning-script-cues.ts) + [kunning-beat-timeline.ts](../src/world/kunning-beat-timeline.ts) | 剧本 beats 作为地图包 `story.ts`；`KunningBeatTimeline` 提升为 `src/story/beat-timeline.ts`；废弃的 `planKunningSegment` 迁移后删除；cue 改参数化进 `src/explore/cues/` |
| [kunning-map.ts](../src/ui/kunning-map.ts) + [cining-map.ts](../src/ui/cining-map.ts) + [cining-map-model.ts](../src/ui/cining-map-model.ts) | `src/explore/area-map-spec.ts` 由地图包头图块/门/区域/标记数据自动生成 `AreaMapDrawSpec`，场景不再拼坐标（0.1.133 那类“格坐标再乘 tileSize”从结构上消失） |
| [stage-catalog.ts](../src/dev/stage-catalog.ts)、[modules.ts](../src/app/modules.ts)、[scene-keys.ts](../src/app/scene-keys.ts)、[schema.ts](../src/app/save/schema.ts)、[run-state.ts](../src/rpg/run-state.ts) | 不再手写地图条目，统一从 `MAP_REGISTRY` 派生（地图包的 `index.ts` 一处声明，其余自动登记） |
| [kunning-battle.ts](../src/battle/data/kunning-battle.ts) 等 `battle/data/*` | 数值模板继续共用；遭遇/门战/Boss 的 `battleId`、触发条件、返回点写进地图包 `battles` 数据，战斗核心与场景网关保持通用 |

## 6. 新地图与新能力的接入方式（对应目标 1、2）

**普通新地图（例如养心殿）**：只新建 `src/maps/ch01-yangxin/` 下数据文件（`index/room/garden/enemies/story/quests/state/assets`），`features: []` 里选现有 `garden/enemies/chests/lion-waterway/palace-gate/story-interact` 等即可。HUD、菜单、地图、存档、对话、战斗转场、追踪一律零改动。

**剧情确实要新机制（比如养心殿要“屏风藏身”或“限时应答”）**：

1. 实现 `src/explore/features/hide-spot/`（配置解析 + 运行类 + 单测）；
2. 在 `FEATURE_CATALOG` 注册一行；
3. 地图数据里写 `{ feature: 'hide-spot', config: { points: [...], peek: true } }`。

以后任何地图要同样的屏风/躲藏，直接在 `features` 列表里写一项（甚至换配置调参数），**不再有“每个地图一套界面”**。新界面元素同理走 `UI_REGISTRY`（feature 声明按钮槽位/浮层，HUD 只按槽位渲染）。

## 7. 分阶段实施（每阶段独立可停、`pnpm check` 全绿）

### Phase 0 · 契约与注册表（纯新增，不改行为）

- 新增 `src/explore/types.ts`、`registry.ts`（`MAP_REGISTRY`、`FEATURE_CATALOG`、`UI_REGISTRY`）、`validate-map-def.ts`。
- 先把三张现有地图作为“元数据描述”登记进 `MAP_REGISTRY`（暂时指向旧场景），定义 `ExploreMapDef / Feature / StageDef / ConditionExpr / ScriptDef / GardenDef / EnemyFieldDef / StateSchema`。
- 验收：现有 321 文件 / 3464 用例全绿；新增 schema 校验单测；运行无差异。

### Phase 1 · UI / 状态 / 剧情基础去重（低风险）

1. `src/ui/explore-hud.ts` 合并两份 HUD（坤宁宫仅多 3 个可选字段，保留为可选模型字段）；新增 `extraActions` 槽位机制；删 `kunning-hud.ts`、`cining-hud.ts`。
2. `src/ui/explore-modals.ts` 通用确认/卡片/看图弹窗；`kunning-leave-modal.ts`（已移除，0.1.143：坤宁宫南门改为直接返回、不再弹二次确认）、`kunning-ending-card.ts`、`kunning-edict-modal.ts`、`kitchen-modals.ts` 的确认框改调通用组件，删除私有 modal 文件。
3. `src/explore/state.ts` + `RunStateV1.maps`：通用快照 sanitize/read/write/carry；**直接删除旧 `run.cining` / `run.kunning` 字段与专属读写方法**（用户拍板不兼容旧档；旧档读入时按无进度新快照处理）；`SAVE_MODULES`、`scene-keys` 等从注册表派生。
4. `src/story/beat-timeline.ts` 通用化 `KunningBeatTimeline`；`battle/kunning-scene-plan.ts` 与测试迁到新时间线后删 `planKunningSegment`。
5. `src/explore/guide-plan.ts` + 阶段表：坤宁宫目标/任务文案与完成项标题移入 `src/story/ch01-kunning.ts` 数据，删场景内硬编码任务行与 `KUNNING_OBJECTIVES` 兼容表；慈宁宫阶段表同格式。
6. `src/explore/area-map-spec.ts` 通用地图规格生成器，删 `ui/kunning-map.ts`、`cining-map*.ts` 的专用组装逻辑。
- 验收：HUD/任务/弹窗/存档/区域地图全部既有测试按新结构通过；三张地图实机冒烟截图对比无变化。

### Phase 2 · 世界控制器/机关抽成 feature（中风险）

- `features/garden/`：从 `CiningGarden`/`KunningGarden` 抽 `FieldGarden`，`GardenDef` 覆盖底图块、overhead、立物表、树冠遮挡、水面/koi/莲簇/落瓣/宫灯；删两个类文件，坤宁宫莲簇/宫灯变配置项。
- `features/enemies/`：抽 `FieldEnemies` + 能力模块（`disguise/respawn/story-guards/flower-identity/key-carrier/echo/yield`）；删除两个 enemies 类与 cining 专属规则拆分文件（规则并入能力模块）。
- `features/chests/`：抽 `FieldChests` + 通用开箱逻辑，删 cining/kunning/kitchen 各一份开箱函数与 `chest-field.ts`。
- `features/lion-waterway/`（吸收 `kunning-waterworks` 几何、`kunning-puzzle`/`cining-puzzle` 四狮部分）、`features/palace-gate/`（吸收 `KUNNING_GATE_LEAF_TEXTURE` 及几何）、`features/barrier/`、`features/bridge-seat/`、`mirror-door/`、`bell-door/`、`key-door/`。
- 验收：现有 `cining-*`/`kunning-*` 机关/敌人/宫苑 100+ 用例不改断言全绿（只改 import/path）；实机四狮解谜、偷听、门禁、Boss 流程回归无差异。

### Phase 3 · 通用 ExploreScene（核心收敛）

- 写 `src/explore/explore-scene.ts`：把三场景复制的 56 个方法（init/输入/移动/视野/对话/自动推进/历史/菜单/地图/存读档/进出战斗转场/驱逐/HUD 同步/任务同步/通知/调试钩子/shutdown）各留一份，拆成内部控制服务；目标 ≤800 行。
- `src/explore/cues/` 参数化演出库（镜头推拉、闪光切、世界爆发/光环、匾额字卡、线索图、CG 叠层、NPC 走位/奔跑、变身骨架、剪影偷听、震动、SFX），剧本 beats 里写 `{ cue: 'world-burst', params: {...} }`，删场景里的 `runCue` 硬编码 switch。
- 数据触发系统：`TriggerRuleDef`（条件=状态/区域/交互事件/世界是否空闲；动作=播剧本/写状态/进战斗/传送/结束卡），替代 `flushStoryTriggers` / `flushGuideTriggers` / 厨房幕触发器三类手写 if 链。
- 三个场景变薄壳（继承通用场景，只设 `mapId`）；御膳房的限时应答、跟随 NPC、躲藏点、教学步骤抽成 `features/timed-response`、`follow-npc`、`hide-spot`、`tutorial-steps`（以后地图直接选）。
- 验收：全流程冒烟 + 全部既有测试；场景文件行数预算（薄壳 <50 行、通用场景 <800 行）；三地图坐标/演出灯位实机抽帧对比。

### Phase 4 · 模板地图 + 结构护栏（锁定“只改数据”）

- `src/maps/_template/` 最小数据包（一间房 + 一个宝箱 + 一个巡逻 + 一段剧本 + 一个出口），**零逻辑文件**。
- `test/explore-data-only-map.test.ts`：把模板包注册进 `MAP_REGISTRY`，用真 `ExploreScene` 启动，断言移动/视野/开箱/存档读档/巡逻/对话/区域地图/出口全部工作 → 机器证明目标 1。
- `test/explore-architecture.test.ts`：①公共 `src/explore/**`、`src/ui/explore-hud.ts` 出现 `kunning|cining|kitchen` 字样直接失败；②地图包只允许 import 公共引擎/数据/资源；③所有 `features` 引用的 id 必须在 `FEATURE_CATALOG` 且配置通过 schema；④每个能力必须有配置实例化测试（证明可被别图复用）；⑤重复代码块扫描（跨 `src/maps/**` 6 行块重复超阈值失败）。
- 文档：新增 `docs/EXPLORE-ARCHITECTURE.md`、更新 `docs/INDEX.md`、`AGENTS.md` 加硬规则：“新地图只加 map pack；新逻辑/界面必须 feature + catalog 注册，禁止复制场景/控制器”。

## 8. 验收与护栏清单

1. **单测与静态检查**：每阶段 `pnpm check` 全绿（321 文件 / 3464 用例为基线，只允许新增不允许减少）。
2. **完整流程验证**：真实 Chromium 390×844 DPR2，从标题一路走到第一章第四节结束卡；不得用 debug 传送/强制状态替代正式路线；关键节点（首场战斗、御膳房五幕、慈宁宫双线解谜+北出口、坤宁宫六幕+Boss+变蒋妃过门）逐段留存截图/状态快照，console error 0。允许另做分段快速验证，但需与“完整通关”分开报告。
3. **三图舞台冒烟**：`?stage=scene.ch01.kitchen` / `scene.ch01.cining` / `scene.ch01.kunning` 各相位（预览/战斗/解谜/演出）实机截图对比改动前基线，视觉差异为 0（除本计划明确允许的等价重构）。
4. **存档**：新结构 `run.maps` 的 3 槽存/读/删/损坏兜底单测；不写兼容旧档代码，旧档读入按无进度处理。
5. **结构护栏**：Phase 4 的 `explore-data-only-map.test.ts` 与 `explore-architecture.test.ts` 进 `pnpm check`；后续新地图绕过能力库直接红。
6. **性能**：三图载入、地图打开（含 0.1.133 卡死复测）、探索帧率与改动前对比无退化。

## 9. 约束与风险

1. **不兼容旧档**：`RunStateV1` 直接改为 `maps` 快照，旧 `cining`/`kunning` 字段删除；已上线的 0.1.13x 旧档视为无该图进度。用户已拍板。
2. **visual parity 风险**：Phase 2/3 抽取大量表现代码，必须用改动前截图与实机走查逐图对比，发现偏差先修再进下一阶段。
3. **大文件迁移风险**：御膳房 6995 行、坤宁宫 4794 行、慈宁宫 3039 行并入通用场景是最大改动；按 Phase 0→4 顺序推进，每阶段保持可运行、可提交，不一次性大爆炸。
4. **并行子代理纪律**：按文件所有权切分任务，共享文件（`registry.ts`、`explore-scene.ts`、`types.ts`、`docs/INDEX.md`、`AGENTS.md`）由主会话统一改；各子包独立端口验证，主会话做合入与 `pnpm check` 终检、版本 bump、发版与上传。
5. **不新增玩法内容**：本轮只做复用/架构重构，不改任何数值、台词、美术、关卡设计；发现行为差异以重构前版本为准回滚修复，不顺手“优化”。

## 10. 实施纪律

- 每阶段独立提交、独立推送，提交信息写清阶段与改动范围；不攒大提交。
- 每阶段结束更新本文状态与 `docs/INDEX.md`；验收证据按项目惯例放 `.evidence/`（不入库），文档引用成品图放 `docs/images/`。
- 遇到需拍板的设计分叉（如 feature 边界、命名）先停下问，不在代码里私自扩 scope。
