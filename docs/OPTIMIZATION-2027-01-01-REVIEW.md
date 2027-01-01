# 2027-01-01 代码审查与优化轮（基于 0.1.151，未发版）

> 状态：已落地 · 日期：2027-01-01 · 基线：`f68bcdd`（0.1.151）
> 目标：按审查结果做低风险、可量化、可回归的优化；不改玩法数值、剧情、存档口径、碰撞与界面语义。
> 证据：`.evidence/code-review-20270101/`（gitignore；A/B 截图、ab-report.json、sort-ab.json、profile-detail-after.json）。

## 1. 审查方式与范围

四路并行审查 + 真 Chromium 复核（390×844 DPR2，Playwright + CDP CPU Profiler 200µs 采样；与上一轮同法）：

1. 探索热路径：`ExploreScene` / `DataMapScene` / `FieldEnemies` / `FieldGarden` / `CiningFog` / 机关视觉 / HUD。
2. 生命周期与资源：事件监听、tween/定时器、CanvasTexture、音频/视频、跨场景单例。
3. 战斗场景与 UI 每帧开销：`battle-ch01-scene.ts`、战斗特效/飘字、`syncHud`。
4. 代码质量：重复逻辑、关键 `any`、状态口径、死导出、魔数复制真值。

基线 `pnpm check` 全绿（364 文件 / 3969 用例）。

## 2. 审查发现与本轮落地

### 2.1 每帧多余 `setDepth` 触发整张显示列表深度排序（已修，收益最高）

- 根因：Phaser 的 `depth` setter 无条件 `displayList.queueDepthSort()`，`Systems.render` 遇到 flag 就重排**整张**显示列表。角色/敌人 `sync()` 每帧（含静止）都调用 `setDepth(characterDepth(y))`；坤宁宫当时显示列表有 3206 个对象。
- 修复：`src/render/layers.ts` 新增 `setDepthIfChanged(target, depth)`（同值零写入）；接入 `PlayerActor`、`CiningEnemyActor`、`KitchenEnemyActor`、`CiningDisguiseActor`、`KunningJiangfeiBody`、`PairActor`、`BattleActor` 的逐帧/移动路径。构造期一次性的 `setDepth` 保持原样。
- 实测（坤宁宫 [32,62]，2s 窗口，A/B 同机）：

| 场景 | depthSort 入队 before→after | depthSort 总耗时 before→after |
| --- | --- | --- |
| idle | 731 → 58 次（−92%） | 25.8 → 2.3 ms（−91%） |
| move（按住 W） | 850 → 173 次 | 19.7 → 2.1 ms（−89%） |

巡逻兵真实改变 y 时仍会排序（所以 sorts 次数不必为 0），但列表已缩到约 1/12，单次成本可忽略。采样里 `sortByDepth` / `StableSort` 从坤宁宫 idle 热点 0.60%+0.34% 降到 0.07%+0.06%。

### 2.2 隐藏的 overhead 裁块占满显示列表（已修，延续 0.1.145「已知边界」）

- 根因：`FieldGarden.buildOverhead()` 把每块 overhead 展开为 1×1 格裁块：坤宁宫 2956 个、慈宁宫 1652 个，全部在创建时加入显示列表后仅 `visible=false`；实际只亮几到二十几块。默认路径的 `getVisibleChildren`/渲染遍历与任何一次深度排序都要为数千个看不见的对象买单。
- 修复：`FieldGarden` 在 `scene.make.image({ add:false })` 创建（不在显示列表），雾态首揭时 `addToDisplayList()`，回到不可见时 `removeFromDisplayList()`；测试假场景没有 `make`/列表 API 时退回原 `scene.add.image` + `visible` 行为。`debug()` 增加 `overheadInDisplayList` 供验收。
- 实测（[32,62] 等点位与行走）：

| 场景 | 显示列表 before→after | visible 数（应不变） | overheadInDisplayList |
| --- | --- | --- | --- |
| 坤宁宫 [32,62] | 3206 → 253 | 83 → 83 | 3（=可见 3 + 已探索 0） |
| 坤宁宫 向北走 1.8s | 3206 → 270 | 113 → 113 | 20（=可见 12 + 已探索 8） |
| 慈宁宫 [24,61] | 1911 → 261 | 114 → 114 | 2 |
| 慈宁宫 [19,45] | 1911 → 280 | 136 → 136 | 21 |
| 御膳房 explore | 86 → 86 | 27 → 27 | — |

### 2.3 白雾 `collectFresh` 每次更新全量扫描 explored（已修）

- 根因：`CiningFog.collectFresh()` 在每次雾更新（移动时 ~10Hz）遍历整个 `explored` Set；后期有数千格，且每调用都新建数组。
- 修复：利用 `recorded ⊇ explored`（recorded 只增，rebuild 时一起清空）做 O(1) 快路径：`explored.size === recorded.size` 直接返回 `[]`。

### 2.4 偷袭攻击键装饰层每帧重画（已修）

- 根因：`src/ui/attack-button-fx.ts` 的 UPDATE 回调每帧 `clear()` 并重画阴影/灯晕/灯芯 3 个 Graphics；`motion=reduced` 时相位恒 0、入场透明度恒 1，仍在逐帧做相同绘制并重建 `data.attackFx` 快照。
- 修复：按 `尺寸×圆角×透明度×相位×reduced` 生成 `drawKey`，与上次相同即跳过重画与快照重建；离开偷袭态/状态切换时清空。

### 2.5 生命周期残留（已修）

| 发现 | 修复 |
| --- | --- |
| `portrait-layer.ts` 的渐隐立绘 CanvasTexture（`__avm.portrait.fade.*`，约 0.4MB/张）从不释放，换说话人/尺寸只增不减 | 增加模块级引用计数 `fadedTextureRefs` + `PortraitLayer.destroy()` 逐一释放；多图层共用同一张时引用归零才 `textures.remove` |
| `cutscene-video.ts` 400ms 兜底触发的 6s 二次等待 `delayedCall` 未保存，`finish()` 不会取消 | 保存为 `stallTimer`，`finish()` 统一 `remove()` |
| `audio-director.ts` SHUTDOWN 后仍持有已关闭的 Scene | SHUTDOWN 收尾后 `this.scene = null`（下一次 attach 前安全空转） |
| `cining-sound.ts` `stopBed()` 的 180ms `setTimeout` 不可取消，dispose 后仍会操作旧节点 | 保存到 `bedStopTimers`，`dispose()` 中清理；已 dispose 时立刻停源不再排程 |

### 2.6 正确性/契约修复（已修）

- **carry 周目未经白名单规整**：`kunning-scene-core.ts returnCarryRun()` 原实现只看 `typeof run.version === 'number'` 就 `as RunStateV1`，预览路径直接 `bag.write(carryRun)`，缺 `inventory/party` 的脏 carry 可让 FieldBag 抛错；改为 `normalizeRunState(run)`。`ch01-cining-scene.ts` 预览写 carry.run 前同样规整。
- **撤退结算 HP 口径分叉**：`battle/core/retreat-settlement.ts` 原 `find(...) ?? state.party[0]` 会在找不到同 id 时把 0 号位 HP 写给别人；改为只按 id 匹配，缺失保持原 HP，与 `settleBattle`（`rpg/run-state.ts`）一致。
- **蒋妃步行拍时长重复真值**：`kunning-scene-core.ts` 的 `?? { holdMs: 4800, reducedHoldMs: 350 }` 与 `KUNNING_CUE_TIMING[jiangfeiRun]` 两处维护；抽出 `KUNNING_JIANGFEI_RUN_TIMING` 与 `kunningCueTiming(cue)` 单一入口。

## 3. 已确认但本轮未改（后续建议）

- **任务视图/引导计划每帧整表重建**：`ExploreScene.syncQuests()` 每帧调 `questViewsForState()`；坤宁宫每帧 2 次 `kunningGuidePlan()`，`ciningQuestRows().map()`、`dataMapQuestViews()` 同理。纯分配、无重绘；建议按 state 版本号缓存（需先给状态提交口统一版本号，避免缓存漏刷新），本轮不动以免引入刷新延迟。
- **坤宁宫机关每帧重画**：`KunningPuzzles.updateVisual()` 每帧 `drawFeederWater/drawBarrier/drawPoolGlow/syncGatesVisual`；门扇 28 条色带 + 10 条门槛光在门静止时也重画。建议烘焙成贴图/加脏检查，收益集中在门附近与解谜时常驻画面。
- **跟踪模式每帧 LOS/BFS 快照**：`explore-scene.ts syncTrack()` 每帧 `trackEnemies()`/`findTarget`/`planFollow`；仅在 4 格内才贵，可 10Hz 节流或缓存。
- **战斗场景 `syncHud` 无脏检查**：29 个调用点、每次重算行动条与 4–5 个 Graphics；一次施法爆发一次创建 57 个对象 + 63 个 tween；命中飘字每次新建带描边 Text。建议后续专轮处理。
- **代码质量项**：`clamp01` 12 份 / `isRecord` 7 份、`cining-save.ts` 与 `kunning-save.ts` 结构重复、`kitchen-core.ts` 的 `options: any` 等关键契约、`map/rooms/ch01-kunning.ts` ASCII `P` 与 spawn [32,84] 不一致（当前由数据包副本兜底）、若干 0 引用导出（`dropsForKunningSetup`、`kunningCueIds`、`dataMapTriggerActionList`、`KUNNING_EUNUCH_CODEX_ID`、`FxOptions`、`KunningFogView`）。
- **首帧着色器编译尖峰**：坤宁宫某些狮嘴刻度的 Graphics 线型首次渲染时 `getProgramParameter` 可占采样数个点（一次性 80–120ms）；属于 Phaser 懒编译，非循环开销，未改。

## 4. 护栏与验证

- 新增 `test/code-review-20270101.test.ts`（7 条）：`setDepthIfChanged` 行为、7 个 Actor 的 depth 写入口径、撤退 HP 不串人、cue 时长单一真值、carry 规整、生命周期接线、攻击键跳帧绘制。
- `test/field-garden.test.ts` 新增 1 条（6 条）：有 `make`/显示列表 API 时隐藏裁块不入列、揭示才挂回；无 API 的旧夹具保持 `visible=false` 行为。
- 同步旧护栏 2 处（保持原意）：`test/cining-role-marker.test.ts`（roleMarker 改用 `if` + `setDepthIfChanged`）、`test/kunning-jiangfei-walkin.test.ts`（改为 `kunningCueTiming(...)`）。
- 真 Chromium（390×844 DPR2）：
  - 冻结帧 A/B 截图（`motion=reduced`、`hud=0`，`ab-frozen`）：坤宁宫 [32,62]/[32,50]/[32,45]、御膳房 explore 与基线逐像素 0 差异；慈宁宫四个点位（[24,61]/[24,48]/[19,45]/[28,28]）0 差异。
  - 全点位 console error 0；`overheadInDisplayList = overheadVisible + overheadExplored` 逐点成立；行走揭示后同步增长。
- 最终 `pnpm check`：见提交说明（364 文件 / 3969 用例 + vendor 281/314/426/404 + assets pass）。
