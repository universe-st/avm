# 探索地图框架架构（通用 ExploreScene + 能力库 + 地图数据包）

> 状态：**Phase 0–4 已落地（2026-12-30）**。计划与拍板依据见 [PLAN-EXPLORE-FRAMEWORK.md](PLAN-EXPLORE-FRAMEWORK.md)。
> 目标：新地图只写数据包就能落地；剧情需要的新逻辑/新界面做成注册过的 feature，后续地图直接选配。硬规则见 `AGENTS.md` §2 规则 69。

## 1. 分层总览

```
src/maps/ch01-kitchen|ch01-cining|ch01-kunning|ch01-yangxin/ 四张数据包（room/garden/enemies/features/story/quests/state/assets/index）
src/maps/_template/                                零逻辑最小数据包（数据-only 验收样板）
src/maps/index.ts                                  BUILTIN_MAPS / BUILTIN_MAP_IDS 聚合

src/explore/
  types.ts                 ExploreMapDef / ConditionExpr / StageDef / ScriptDef / TriggerRuleDef /
                           ExploreFeature / GardenDef / EnemyFieldDef / StateSchema / UI 类型
  registry.ts              MAP_REGISTRY / FEATURE_CATALOG / UI_REGISTRY（内置地图从 src/maps 派生）
  validate-map-def.ts      validateExploreMapDef：永不抛异常，返回 { ok, errors }
  state.ts                 run.maps 通用快照：readMapSnapshot/writeMapSnapshot/MapCarry/createMapStateAccessors + 公共 sanitize
  guide-plan.ts            声明式 ConditionExpr 求值 + resolveGuidePlan（HUD/任务/追踪同源）
  area-map-spec.ts         buildAreaMapSpec 通用区域地图规格 + marker helper
  triggers.ts              TriggerEngine：ConditionExpr + 优先级/once/cooldown/安全门控
  cues/index.ts            参数化 cue 库：screenRect/flashCut/worldBurst/worldRing/ScriptCamera 等
  explore-scene.ts         抽象 ExploreScene 基类：生命周期/输入/移动/视野/潜行/对话/HUD/任务/地图/菜单/
                           存读档/战斗转场/被逐/通知/调试钩子/SHUTDOWN 逆序销毁 + 地图钩子
  data-map-model.ts        纯逻辑装配层（Node 可用）
  data-map-scene.ts        DataMapScene extends ExploreScene：完全由 ExploreMapDef + feature runtime 装配
  features/
    garden/                FieldGarden（terrain/overhead/water/koi/petals/standees/lotus/silk/silhouettes/lantern/trees 配置驱动）
    enemies/               FieldEnemies 底座 + capabilities：disguise/respawn/story-guards/yield/flower-identity/key-carrier/echo
    chests/                FieldChests + openFieldChest（chest-field 纯逻辑唯一实现）
    puzzles/               lion-rotation / lion-waterway / palace-gate / barrier / bridge-seat / mirror-door /
                           key-door / bell-door / exit-gate（PUZZLE_FEATURES）
    kitchen/               kitchen-core（御膳房专属中间基类）+ hide-spot / timed-response / follow-npc / tutorial-steps
    builtin.ts             注册 19 个内置 feature（9 机关 + garden/enemies/chests/story-interact/hide-spot/follow-npc/timed-response/tutorial-steps/scrutiny-patrol/story-sequence）

src/scenes/ch01-kunning-scene.ts   92 行薄入口 → src/world/kunning-scene-core.ts（KunningSceneCore extends ExploreScene，坤宁宫专属剧本/演出/门禁/Boss）
src/scenes/ch01-cining-scene.ts    1741 行（extends ExploreScene，慈宁宫专属逻辑）
src/scenes/ch01-kitchen-scene.ts   3982 行（extends KitchenSceneCore → ExploreScene，厨房剧情胶水）
src/ui/explore-hud.ts              唯一探索 HUD（旧 cining-hud/kunning-hud 为薄兼容包装）
src/ui/explore-modals.ts           通用确认/卡片/看图模态（旧 kunning-* modal 为薄包装）
src/story/beat-timeline.ts         通用 BeatTimeline（旧 KunningBeatTimeline 为其子类/配置包装）
```

## 2. 数据契约（`src/explore/types.ts`）

- `ExploreMapDef`：`id / sceneKey / title / checkpoint / saveModule / assets / bgm / tags / room / points / garden / enemies / features / story{scripts,triggers} / guide{stages} / state / ui / battles / entry`。`battles[]` 显式登记 encounter id 到战斗 module 的路由，避免运行时按地图名推导。
- `ConditionExpr`：`{ field, eq|ne|in|truthy }`、`{ computed, ... }`、`all/any/not` 组合；`guide-plan.ts` 的求值器与 `validate-map-def.ts` 校验共用同一套结构。
- `StageDef`（数据包层）：`when / objective / questId / questTitle / target: {point}|{actor} / targetLabel`；`guide-plan.ts` 的运行时阶段用 `GuideStageDef`（目标点可解析/函数），由数据包把命名点位解析为 tile。
- `ScriptDef`：`{ id, beats: {line? | cue+params? | waitMs?}[], once?, skippable? }`；`TriggerRuleDef`：`{ id, when, do, once?, priority?, cooldownMs? }`，动作支持 `play-script / set-state / teleport / notify / battle / ending-card`。
- `ExploreFeature<Config>`：`{ id, title?, parseConfig(raw), create(ctx,cfg) => { update?, destroy?, actions?, markers?, debug? }, ui? }`。
- `StateSchema`：`fields`（type/default/min/max/maxLength/pattern/enum/nullable…）+ `maxExplored/maxCleared/maxChests/chestIdPattern/exploredKeyPattern`。

实现差异提示：数据包的 `guide.stages` 使用 `src/explore/types.ts` 的 `StageDef`；`src/explore/guide-plan.ts` 导出运行时的 `GuideStageDef`，两者不要混用名字。

## 3. 状态与存档（用户拍板：不兼容旧档）

- `RunStateV1.maps?: Readonly<Record<string, unknown>>`，每个地图一个快照；`starterRun()` 带 `maps: {}`。
- 旧 `run.cining` / `run.kunning` 字段已删除，`normalizeRunState()` 直接忽略旧字段，不做迁移（旧档按无该图进度处理）。
- 地图读写：`readMapSnapshot(run, mapId)` / `writeMapSnapshot(run, mapId, snapshot)`（不可变写回）；carry 形状 `MapCarry { maps: { [mapId]: snapshot } }`。
- 地图模块用 `createMapStateAccessors(adapter)` 组装自己的 `read/write/openedChests/chestOpened/withChestOpened/makeCarry/readCarry`；通用 sanitize：`sanitizeBool / sanitizeIds / sanitizeExploredTiles / sanitizeRespawnClock / tileKey / parseTileKey`。
- 宝箱：`openFieldChest(run, id, chests, { isOpened, withOpened, seed?, unavailableMessage? })` 原子发奖并写回；各地图开箱函数与 FieldChests 均走它。固定奖励可声明 `fixed`（物品/碎片），任一奖励栏溢出则整箱回滚、不标记已开。

## 4. 新增一张地图（数据-only 流程）

以模板包 `src/maps/_template/index.ts` 为最小样板：

1. 新建 `src/maps/ch01-<id>/` 数据文件（`index/room/garden/enemies/features/story/quests/state/assets`），导出 `ExploreMapDef`。
    - `features` 只填 `FEATURE_CATALOG` 中已注册的 id + config（例如 `garden`、`enemies`、`chests`、`story-interact`、`exit-gate`、`lion-waterway`、`palace-gate`、`story-sequence`、`scrutiny-patrol` 等）。每个 feature 自行解析纯数据，scene 在 FeatureStage 装配时注入 Phaser 演出端，Node 可单独测试配置、数据引用和 destroy 生命周期。
   - 不要 import 场景、运行期控制器或地图专属代码；数据包只允许 import 公共类型/纯数据/已有 feature 定义（护栏见 `test/explore-architecture.test.ts`）。
2. 标准地图直接用 `DataMapScene`（`src/explore/data-map-scene.ts`）装配：状态/房间/巡逻/视野/移动/FieldGarden/FieldEnemies/FieldChests/story-interact/exit-gate/剧本 beats/TriggerEngine 持久化/HUD/引导/区域地图/存读档全部由数据驱动，不需要写新场景类。
3. 需要专属剧情演出时：优先用 `story` beats + `src/explore/cues/` 参数化 cue 组合；确需新逻辑时写成 feature（见 §5），而不是写地图专属控制器。
4. 注册：在 `src/maps/index.ts` 的 `BUILTIN_MAPS` 加入该包（`registerMap` 由 registry 统一处理），并写 `test/explore-map-packs.test.ts` 风格的 validate 测试。
5. 正式纳入流程时的额外登记（当前仍需手填的边界项）：`SCENE_KEYS`（场景 key）、`SaveModule`/`Checkpoint`/`BGM`（闭合联合类型）、资源 bundle、`stage-catalog.ts`、`main.ts` 场景注册。模板包用 `SCENE_KEYS.exploreTemplate` 预览 key，只验证数据驱动场景可启动；后续可继续把这几处从 `MAP_REGISTRY` 自动派生。

### DataMapScene 当前能力边界（2026-12-30）

已接线并验证（`test/explore-data-only-map.test.ts` + `tools/explore-template-smoke.mjs` + `test/yangxin-runtime.test.ts`）：状态 schema、房间/移动/碰撞/视野/潜行、FieldGarden 地形块与立物/花瓣数据、FieldEnemies 巡逻/视锥/暴露/警觉及礼遇查验、FieldChests 开箱/重复拦截与固定物品/碎片奖励整箱原子回滚、story-interact、exit-gate 的 destination/payload 出口事务、story-sequence beats + TriggerEngine once 持久化、HUD 目标/任务/引导、区域地图、存读档/重启恢复。白雾可由地图声明 `palace-tristate` 模式。

剧情锁期间，`ExploreScene.syncControl` 在同步摇杆启用状态后再次根据 `warping / expelling / extraOverlayOpen` 收敛摇杆显隐。这样 `VirtualJoystick.setEnabled` 的内部显隐不会让摇杆重新出现在选项、过场或切场遮罩上，普通对话仍可保持灰态行为。

历史限制：overhead/立物/水面/koi/落瓣/莲簇适配器、敌人 yield 与查验、显式战斗模块路由和 exit-gate destination 曾未映射；养心殿现已接通这些数据路径。后续地图如需新增表现字段，应扩展通用 `GardenDef`/feature 契约，不按 mapId 分支。

## 5. 新增一个可复用能力（feature）

1. 在 `src/explore/features/<capability>/` 实现：导出 `ExploreFeature` 对象（`id / parseConfig / create`）；纯规则放无 Phaser 模块，表现/运行时放 runtime 类，全部参数来自 config，禁止按地图 id/sceneKey 分支、禁止 import `src/scenes/*` / `src/maps/*` / 地图 scene-core。
2. 在 `src/explore/features/builtin.ts` 注册（或运行期 `registerFeature`），保持 `id` 唯一、`parseConfig` 对坏配置抛错。
3. 写单测：合法/非法 config、纯逻辑边界、`create` 返回 runtime 的 actions/markers/debug；确保现有 `test/explore-architecture.test.ts` 的 19 个内置 feature 实例化覆盖仍通过。
4. 任何地图在数据包 `features` 里写 `{ feature: '<id>', config: {...} }` 即可复用；场景不需要改。若新能力需要新 UI 元素，走 feature 声明的 actions/slots 或 `src/ui/explore-modals.ts` 的通用模态，不得给地图另写一套 HUD/modal。
5. 现有 legacy 资产 key 常量（如 `__avm.cining.*` 纹理名）允许留在 feature 内作为资源 key；它们不代表逻辑分叉，但不得作为地图行为分支依据。

## 6. 公共层与地图的边界

- 顶层公共引擎 `src/explore/*.ts`、`src/explore/cues/**`、`src/ui/explore-hud.ts`、`src/ui/explore-modals.ts`：**禁止出现 kitchen/cining/kunning 字面量**（含注释）。
- features 目录：允许历史资源 key/纯数据命名；**禁止** `mapId === '...'` / `sceneKey === '...'` 之类地图分支，禁止 import 场景/maps/scene-core。
- 既有三张手写地图场景：`ch01-kunning-scene.ts` ≤150 行薄壳；`ch01-cining-scene.ts` ≤2200 行；`ch01-kitchen-scene.ts` ≤4500 行；`explore-scene.ts` ≤2200 行；核心类不得复制基类方法体（AST 检查）。养心殿直接使用 `DataMapScene` + `src/maps/ch01-yangxin` 数据包，不新增手写场景类。
- `src/maps/**` 6 行滑窗重复块阈值（跨地图目录）：基线 36 组 / 78 次 / 最长 15 行；护栏阈值 80 组 / 220 次 / 最长 40 行（为 `_template` 留余量）。
- 守卫实现：`test/explore-architecture.test.ts`（12 条）、`test/explore-data-only-map.test.ts`（23 条，含无地图名/无 template 分支检查）、`test/explore-registry.test.ts`、`test/explore-map-packs.test.ts`。

## 7. 验收命令

- `pnpm check`：typecheck + vitest + vendor 四包 + assets:check + assets:pass。
- 模板地图真浏览器冒烟（需本机 playwright-core + Chromium）：
  `PLAYWRIGHT_CORE=/Users/kuangshensheng/codes/JieQi/node_modules/playwright-core/index.mjs pnpm explore:template:smoke`
  通过项：intro 触发/跳过、移动/explored、巡逻移动、开箱+重复拦截、告示牌 once、出口剧本/传送、HUD 目标切换、区域地图、存读档恢复、警觉积累、console 0 error。
- 四图舞台预览：`?stage=scene.ch01.kitchen` / `scene.ch01.cining` / `scene.ch01.kunning` / `scene.ch01.yangxin`（`?stage=battle.ch01.*` 等按既有 `docs/STAGE-PREVIEW.md`）。

## 8. 实施记录（2026-12-30）

- `9e935fa`：Phase 0–1——契约/registry/validate、HUD/模态合并、BeatTimeline/guide-plan/area-map-spec 通用化、RunStateV1.maps 通用状态（不兼容旧档）。
- `ae8f651`：Phase 2——garden/enemies/puzzles/chests 通用 feature 抽取，旧类薄包装，行为不变。
- `fa41b20`：Phase 3——ExploreScene 基类 + cues + triggers + 慈宁/坤宁/御膳房三场景迁移 + 三图数据包 + builtin features。
- `b4d77b9`：Phase 4——DataMapScene + `src/maps/_template` 零逻辑模板 + data-only 测试 + 浏览器冒烟脚本 + 架构护栏 + 顶层共享层字面量清理。
- `eae13ec` / `a8289d9` / `4ca6e87`：真机全流程验收发现并修复 3 个迁移回归 P0——厨房 `ExploreScene.ctx` 未初始化（移动/视野/世界更新整帧早退）、草堆躲藏时 `worldBusy` 拦死键盘 K 背刺、`TimedResponseRuntime` 构造期捕获未注入的 `this.mvvm`（限时应答/看飞机弹窗崩）。均补回归护栏。
- 发版 **0.1.134（versionCode 135）**：`pnpm check` 全绿（345 文件 / 3802 用例），双版 APK 通过签名校验，坚果云 `刺客大战矿工/` 上传返回 OK：`刺客大战矿工-Android-v0.1.134-20261230-2212-探索框架重构-发布版.apk`、`…-金手指版.apk`；旧 0.1.133 两版已清理。
- **0.1.135（versionCode 136）底图尺寸回归修复**：`CINING_MAP_BLOCKS`/`KUNNING_MAP_BLOCKS` 的 `w/h` 是源贴图像素（慈宁宫 1152×864），Phase 2 抽 `FieldGarden` 后直接透传导致 8 块慈宁宫底图按一半尺寸渲染、大片露底。根因修复：新增纯函数 `gardenTerrainBlocksFromGrid(blocks, tileSize)`（`src/explore/features/garden/garden-types.ts`），按 `col/row/cols/rows × tileSize` 生成设计像素 `x/y/w/h`，慈宁/坤宁底图统一走它；护栏 `test/cining-garden.test.ts`（8 块覆盖 4608×6912 + 源码必须换算不得直传）。真机回归证据 `.evidence/cining-terrain-fix-20261230/`（开场/池心/西花院截图，console 0 error）。`pnpm check` 全绿（345 文件 / 3803 用例）。
- 2027-01-02：养心殿成为首张正式 `DataMapScene` 地图。新增注册型 `story-sequence`（数据驱动演出/选项/CG/跳过幂等）与 `scrutiny-patrol`（正面持续查验、接触退回并保留进度）；补齐 `GardenDef.field` 景物数据、`FeatureStage` 宿主注入、显式 `battles[].module` 路由、`exit-gate.destination` 携带参数往返、固定宝箱奖励；仅新增公共能力与数据，不按 mapId 分支。落地与验收见 `docs/YANGXIN-IMPLEMENTATION.md`。

遗留边界（不阻塞本计划验收，供后续收敛）：见 §4 的 DataMapScene 能力边界与正式流程登记项；`key-door` 当前无内置地图引用但已有配置实例化测试；旧 `docs/KUNNING-IMPLEMENTATION.md` 等历史文档仍按当时阶段描述（现状以本文为准）。

## 9. UI 一致性（2026-12-31）

用户反馈坤宁宫与别的地图 UI 仍不一致（对话框不贴边、善变头上多「太监」两字、任务卷宗为空、宝箱金圈大小不同）。根因不是数据差异，而是 Phase 0–4 重构为了「保持旧行为」把历史样式差异做成了逐图开关保留在共享层之外：

| 项目 | 旧分歧 | 现统一真值 |
| --- | --- | --- |
| 对话框 | `ExploreHudModel.dialogueLayout: 'stacked'` 给坤宁宫套 `Column(alignItems:center, gap:10)`，固定 672 宽居中（左右留边）、菜单图标在对话中隐藏；慈宁宫 `plain` 贴底贴边、菜单常显 | `buildExploreHud` 只有一份 `buildDialoguePanel`（贴底贴边）；`dialogueLayout` / `menuHiddenInDialogue` 字段删除；`dialogueBoxVisible` / `cinematicShot` 仅保留给纯画面分镜拍（提示文字绝对定位、不占排版） |
| 善变 | 坤宁宫 `KunningEnemies` 配 `badge: { width: 118, glow: false, critical '#ffc35b', label: 太监 Ns }`、HUD 档签写「伪装」 | 唯一 `DISGUISE_BADGE`（112×50、外圈柔光+双缺口、两位秒数、末 3 秒 `#ffd79a`）；`DisguiseConfig` 只留 `labelFor` / `backstabGivesDisguise`；档签统一「善变」 |
| 任务卷宗 | 基类 `openQuests()` → 私有 `syncQuests()` → `questViewsForState()` 默认 `[]`；坤宁宫自己写了 `syncKunningQuests()` 却没覆写 `questViewsForState()`，打开面板前被重算成 0 条 | 基类 `canOpenQuests()`（`!hardPaused && !worldBusy && 无模态置顶`）与 `syncQuests()` protected 唯一；地图只覆写 `questViewsForState()`；坤宁宫删除 `syncKunningQuests` / `canOpenKunningQuests` |
| 交互金圈 | 基类 72×36 / 3px `#ffd166` 0.92 / `markers+8`；御膳房 `onExploreReady` 改成 180×78 / 2px 金 0.75 / `markers+10`；坤宁宫又每帧提到 `effects+2` | 唯一 `EXPLORE_HIGHLIGHT_RING`（180×78、2px、`0xd8b76a`、0.75）在 `src/explore/scene-types.ts`；基类创建在 `LAYERS.effects+2`，场景只定位/显隐 |

顺带收敛：坤宁宫不再覆写 `syncHud` / `syncMarkersAndBar` / `syncExposureBar`——让路形态攻击键隐藏改读 `ExploreEnemyHudView.attackHidden`（`FieldEnemies` 已有 getter），潜行抑制与结束卡遮罩走 `sneakSuppressed()` / `extraOverlayOpen()` 钩子，警觉条在善变/让路形态下所有地图统一收起；`attackHidden` ref 上收基类，DataMapScene / 慈宁宫 / 坤宁宫同一份 HUD 模型。

护栏 `test/explore-ui-consistency.test.ts`（HUD 无样式开关、电子屏单规格、金圈单规格、任务单入口）与 `test/explore-ui-shared.test.ts` 更新；实现记录见 `.evidence/explore-ui-unify-20261231/`（对话框左右边距 0、头顶电子屏坤宁/慈宁同为 `08`、坤宁任务卷宗「进行中 1 已完成 0」、三图金圈运行时均为 180×78 / depth 3002、console 0 error）。
