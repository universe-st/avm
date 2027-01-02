# 2027-01-02 全面代码审查与优化建议（0.1.152）

> 状态：只读审查记录 · 日期：2027-01-02 · 基线：`2f2dfec`（0.1.152 / versionCode 153）
> 本文记录审查时的代码与建议，不表示下述问题已修复。实施前应对照届时最新 `main` 重新核对。
> 本轮未修改源码、未提交审查前的修复；本文件只记录问题与方案。

## 1. 范围、方法与验证基线

- 审查范围：`src/` 应用、战斗、存档、探索、资源、音频、UI 与场景流程；`tools/build-android.mjs`；对应测试、vendor 测试配置、项目文档和本机 Phaser 4.2.1 源码。
- 方法：并行静态审查后逐条回读实现、调用方与已有测试；部分纯逻辑与失败路径使用 Node 24 内存/隔离子进程探针。没有改动被审查文件。
- 工作树审查前干净；审查基线为 `main...origin/main` 的 `2f2dfec`。
- `pnpm check` 实际通过：TypeScript strict typecheck；主测 365 files / 3987 tests；vendor core/layout/phaser/widgets 为 13/281、11/314、28/426、18/404；assets 528/528 key/URL；pass-grid 509/1782 可走格且与 RoomDef 一致。
- `assets:check` 有一项未引用资源提示：`assets/img/map/ch01/cining/silk-2.webp`。资产表中的 `silk2` key 指向 `silk-0.webp` 并注明字节复用；磁盘上 `silk-2.webp` 与 `silk-0.webp` 相同，地图生成脚本仍输出 `silk-2.webp`。这是复用导致的未引用警告，不是漏帧/素材缺失；若清理，需同步检查生成器、资源目录和资源表。
- 未运行浏览器 smoke、APK 构建、模拟器、真机或音频试听。因此不能据此声称 Android 运行通过、设备性能达标或 UI 画面通过。
- 引擎检查：未做独立引擎专家复核；只核对了本机 Phaser 4.2.1 源码与项目接线。实现代码与相关提交中未找到 ADR 引用，故未做逐条 ADR 符合性判断。

## 2. 优先修复项（P1）

### P1-1 切场忙时静默 fulfilled，读档可提交错误周目

**证据：** [`src/app/director.ts`](../src/app/director.ts) 的 `enterModule()` 在全局 `transitioning` 为真时警告后直接 `return`，调用方看到的是 fulfilled Promise；真正切场只在 `from.scene.start()` 排队。锁在 `finally` 中释放，早于 `afterScenePainted()` 的目标创建/首帧回调。与此同时 [`src/app/save/load.ts`](../src/app/save/load.ts) 在调用 `enterModule()` 前已 `adoptRunState()`，fulfilled 后又无条件记活动槽、启动 play clock。

**影响路径：** 两个不同槽的读档重叠时，后一个请求可能覆盖 `avm.run.v1`，但没有切到对应场景，却仍按“成功”更新槽位/时钟；先前请求随后可能切到另一槽的场景，形成 scene/run/slot 分叉。单次资源加载失败有回滚覆盖，但 busy fulfilled/no-op 没有。

**建议：** 为切场提供排队或显式失败结果，不能把忽略请求当作成功；切场令牌应覆盖目标场景创建/首帧；读档在真实提交成功后再切活动槽与 play clock，失败回滚初始 run。

**验收：** 同场景 restart、跨场景读档分别并发两份不同槽；另注入资源门禁拒绝与存储写失败。确认只有真实成功的事务能改变 scene/run/slot/clock，失败均保留原状态。

### P1-2 持久化失败被静默忽略，成功界面可能对应旧进度

**证据：** [`src/app/run-store.ts`](../src/app/run-store.ts) 的 `saveRunState()` 返回布尔结果；`adoptRunState()` 不返回该结果。读档入口在 `adoptRunState()` 后继续切场，目标正式场景再从 storage 读取周目，因此写失败会恢复旧 run。战斗 [`src/scenes/battle-ch01-scene.ts`](../src/scenes/battle-ch01-scene.ts) 结算保存忽略 `saveRunState(nextRun)` 的结果，仍能显示胜败结算。新游戏路径先重置 run，再清雾记忆/活动槽与进度；未先确认 run 写成功。

**影响路径：** `localStorage.setItem()` 因 quota 或存储不可用失败时，读档仍可能进入旧 run；战斗结算仍显示已获得经验/掉落但返场读到旧周目；新游戏可能保留旧 `avm.run.v1`、却清掉旧 checkpoint 和最近槽位。另 [`src/explore/explore-scene.ts`](../src/explore/explore-scene.ts) 的 `commitStateNow()` 在 persist 前清 dirty；保存槽流程忽略此提交是否成功，存在把旧状态写入槽并报告成功的风险。

**建议：** 统一持久化提交结果，让读档、结算、新游戏与探索提交都能处理失败；副作用只在对应数据写成功后提交。commit dirty 仅在持久化成功后清除；保存槽拒绝使用未成功提交的旧快照。

**验收：** 对 `avm.run.v1` 单独注入写失败，逐路径验证读档、胜负结算、新游戏、探索提交与保存槽。旧 run/checkpoint/slot/fog 不应被提前破坏；界面不可显示已保存成功，或需提供清楚的重试/失败状态。

### P1-3 蒋妃奖励与 Boss 击败标记未原子提交，可重复领取

**证据：** 胜利卡显示前 `showVictoryOverlay()` 调用 `settleBattleOnce(true)`；该结算将 `dropsForSetup()` 的固定掉落应用到 run 并保存。蒋妃专用掉落定义见 [`src/battle/data/kunning-boss-battle.ts`](../src/battle/data/kunning-boss-battle.ts)。但地图快照的 `bossDefeated=true` 在返回坤宁宫后才于 [`src/world/kunning-scene-core.ts`](../src/world/kunning-scene-core.ts) 的 `applyBattleReturn()` 写入。

**触发条件：** 正式击败蒋妃、胜利结算卡出现后关闭应用/刷新，奖励已进 `avm.run.v1`，但 `bossDefeated` 仍为 false。继续游戏后内门可再次开 Boss 战；再次胜利可再发固定掉落。5-C 补播也依赖该标记，当前所谓提前持久化只发生在返场。

**建议：** 把 Boss 胜利事实与固定奖励放入同一个可持久化结算提交，或为 battle result 加可持久化幂等 ID；返场仅负责表现，不成为唯一写闩时机。避免旧 `carry.maps` 在返场时覆盖已提交胜利状态。

**验收：** 胜利卡出现后立即刷新/杀进程再继续；Boss 已败且固定奖励仅一份。另测重复 return 回调、正常 5-C、中途退出后补播、预览不写正式档。

### P1-4 跨槽读档后房间级雾缓存可能混入新槽

**证据：** 房间雾缓存按 `roomId` 存在模块级 Map 中（[`src/world/kitchen-fog-memory.ts`](../src/world/kitchen-fog-memory.ts)）；新游戏才清全表，`adoptRunState()` 不换记忆代次。慈宁宫从坤宁宫南门回来时收到 `fromKunning`，不是 fresh entry，也没有 restore；[`src/scenes/ch01-cining-scene.ts`](../src/scenes/ch01-cining-scene.ts) 的 `prepareFogMemory()` 因此不清旧 room cache，并将缓存格与当前 state.explored 合并。慈宁宫 Fog 视图配置 `clearMemory:false`，所以没有后续层替它清缓存。

**触发条件：** A 槽探索过慈宁宫；读取 B 槽（坤宁宫）；从坤宁宫南门返回慈宁宫。A 的模块缓存可能进入 B 周目，再由后续提交写回 B。

**建议：** 给 room memory 增加 run/save generation；成功读档时切换 generation，失败回滚不动当前缓存；同一周目战斗返场和跨图访问保持同一 generation。不要用“每次进场都清”替代隔离，否则会破坏同档返场保雾。

**验收：** A→读 B→从坤宁返回时只保留 B 的雾；同槽跨战斗返场、同槽切图再返回仍保留已探索格；读档事务失败则旧缓存/旧 run 均不变。

### P1-5 慈宁宫二次创建地形时可能把 overhead 裁帧当整图

**证据：** [`src/explore/features/garden/field-garden.ts`](../src/explore/features/garden/field-garden.ts) 的 FieldGarden 先建地形；慈宁宫 terrain 未显式声明 frame。之后同一底图纹理用于 overhead，并向 Phaser Texture 添加裁帧。Phaser 4.2.1 `Texture.add()` 会将首个非 `__BASE` 帧设为 `firstFrame`；省略 frame 的 Image 会取 firstFrame（本机源码 `node_modules/phaser/src/textures/Texture.js`）。慈宁宫和坤宁宫模块资源闭包相互保留 `ch01.cining`，同场景 restart/地图往返存在复用同一纹理的路径。坤宁宫已显式指定 `frame: '__BASE'`，慈宁宫没有。

**限定：** 首次创建慈宁宫时地形建立在 overhead 裁帧之前，不能据此断言首次进入必现；风险位于缓存保留后的重建。

**建议：** FieldGarden 地形默认用 `__BASE`，仍允许地图/块配置显式覆盖。

**验收：** 同一 Phaser TextureManager 连续 build→destroy→build 两次，检查慈宁宫 8 块地形均使用 `__BASE` 与完整 frame 尺寸；再验证慈宁→坤宁→慈宁及慈宁同场景读档。

### P1-6 必填资源批次失败时，同批成功资源没有回滚/登记

**证据：** [`src/resource/asset-service.ts`](../src/resource/asset-service.ts) 发现必填项失败后拒绝整批；只有整批成功分支才把 bundle ID 加入 `loadedBundles`。其余已成功载入 cache 的 key 既未撤销也不进入 bundle 回收账本；`performRelease()` 以 `loadedBundles` 规划回收，后续 `releaseExcept()` 无从识别这些 key。资源目录 size 只能表示文件体积，不是驻留内存/显存；本文不据此给出运行时占用量。

**影响：** 重试或切换场景后，失败批次遗留 key 可能持续占 cache，loadedAssetKeys() 的账本视图也不会列出它们。

**建议：** 按 key 追踪批次新增资源，必填失败时回滚本批独占 key；或者建立 per-key 所有权/部分加载账本，确保后续可回收。

**验收：** 故障注入一个必填失败且同批其余文件成功，断言 cache 恢复到加载前；再次加载成功后切到不相关场景，cache 与账本保持一致。

### P1-7 APK 缺产物时 `process.exit()` 绕过 finally 回滚

**证据：** [`tools/build-android.mjs`](../tools/build-android.mjs) 在 Vite build 清理 dist 之前备份已有 APK、创建 staging/previous 临时目录。Cordova 返回后找不到预期 APK 时直接 `process.exit(1)`，从而不执行包住构建流程的 finally；签名错误则走 throw 并能进入 finally。隔离 Node 子进程探针验证：`process.exit` 不执行回滚清理，throw 会执行。

**建议：** 缺 APK 时抛错或延迟设置非零退出码，使统一 finally 恢复旧 APK 并清理暂存目录。

**验收：** 隔离进程模拟 Cordova 成功返回但 APK 缺失，确认旧 APK 字节恢复、staging/previous/build.json 与半成品清净，最终仍非零退出。避免只用源码 `toContain()` 代替流程故障测试。

## 3. 其它正确性与迁移风险（P2）

这些条目不应被误写成当前正式流程均已坏；按影响边界逐项修。

1. **慈宁宫呼援 `provoked` 记录可能永久保留。** [`field-enemies.ts`](../src/explore/features/enemies/field-enemies.ts) 仅在单位仍为 chase 时调用 `callForHelp()`；函数内“不是 chase 就 delete”分支因此无法通过正常巡逻更新触达。`resumeAfterReturn()` 会 reset 单位，但没有同步清 `provoked`。第二次 chase 可能不再召集同伴。建议在主 patrol loop/状态归约中清理；测 chase→search/return→patrol→再次 chase 与战斗返场。

2. **御膳房正式遭遇使用 fallback seed 1。** [`ch01-kitchen-scene.ts`](../src/scenes/ch01-kitchen-scene.ts) 的 battle payload 不含 seed；[`battle-ch01-scene.ts`](../src/scenes/battle-ch01-scene.ts) 缺 seed 时置 1。动态遭遇每战以相同种类序号重建 enemy ID，故矿工蚀变和点位在同样输入下重复。建议预览 seed 透传，正式种子以稳定 encounter serial/source 派生并可随读档重播；测试同一 encounter 稳定、不同战次变化、读档回放不漂移。若固定结果是预期设计，应将其明确记录而非随机化。

3. **突围战 `phase=defeat` 预览可能把 retreat 伪装成 defeat。** [`battle/core/preview.ts`](../src/battle/core/preview.ts) defeat 预览持续 guard；偏门 setup 有撤退终态。对种子 1–10 的内存探针，模拟状态都先进入 retreat，而场景仍按请求的 `phaseParam === 'defeat'` 播死亡并打开失败卡。建议以最终 `state.phase` 分发演出，或明确让此舞台 phase=defeat 回退 mid；该项属于预览行为。

4. **焦点按钮与场景推进可能并行消费键盘事件。** 序章的推进 handler 监听 Space；MVVM 焦点路由处理 Space 后仅 `preventDefault`，Phaser scene 的 `keydown-SPACE` 已先发出，随后通用 `keydown` 仍可被 MVVM 处理。因此 Tab 聚焦序章自动播放等按钮后按 Space，可能既推进台词又激活按钮；这不是必现断言，未做实机键盘验证。寝室和金殿同时注册 Space/Enter 场景推进 handler，也应一并复核。建议集中键盘路由并有明确消费标志。验收：聚焦自动/快进/跳过按钮后分别按 Space/Enter；应只执行目标动作，未聚焦控件时推进仍有效。

5. **video backdrop 错误被送进 foreground error 回调。** [`src/ui/video-surface.ts`](../src/ui/video-surface.ts) 对背景与前景媒体 error 调用同一 `options.onError`；开场 CG 和寝室手机 CG 都配置 `layout: 'fill'`，实际会创建 backdrop。开场把非 `play-rejected` error 当视频加载失败并取消 reveal；普通手机 CG 则以 error 收尾后进入对话。已核实的是错误回调归并和调用路径，未验证真实设备是否发生“只有 backdrop 出错”。建议背景错误仅移除/降级背景并记录诊断，不触发前景 fatal 回调；前景错误仍保留当前兜底。用 stub 分别触发 backdrop-only 与 foreground error 验证。

6. **DataMap 校验接受的 beat 序列超出当前执行器能力。** Schema 允许 line/cue/wait 混排；model 只收集所有 line 与首句之前 cue；Scene 遇到已有 dialogue 时会让后续 play-script 无声返回，一次性触发仍会标记已发生。当前正式三地图依旧使用专用场景。新 DataMap 地图迁移前应把 beat 变成可暂停/续播 timeline，或验证器限制为执行器实际支持的序列；加 line→wait→cue→line 与同 trigger 两段 script 的行为测试。

7. **宝箱 feature 的 `chestIds` 与实体定义分离，DataMap 复制模板时容易只注册不落地。** [`builtin.ts`](../src/explore/features/builtin.ts) 允许只有 chestIds；[`data-map-model.ts`](../src/explore/data-map-model.ts) 则从 `config.chests` 取位置/奖励，`DataMapScene` 仅在得到实体定义时建立 FieldChests。慈宁宫/坤宁宫专用 scene 有自己的宝箱实现，因此不是这两张图当前缺箱证据。建议为新 DataMap 接入提供单一类型化宝箱定义，装配时 fail-fast 并断言声明与实际实体数一致。

8. **BGM 淡出记录按 Scene 对象判断，未区分同实例新生命周期。** Phaser restart 复用 Scene 对象；shutdown 会停 Tween，但 BgmManager 的淡出表记录可能仍引用同一 Scene 对象且错过 onComplete。建议按 scene lifecycle generation 清理旧 fade 记录；同 Scene 对象多次 restart 并切歌，验 SoundManager 只保留当前曲。

## 4. 可量化/可维护的优化建议（无设备性能结论）

- [`src/world/kunning-puzzles.ts`](../src/world/kunning-puzzles.ts) 每次 visual update 重绘水、光膜与门。门可见时每道门约有 28 道渐变带和 10 条门槛带；两道门每次更新最多约 76 个 `fillRect` 命令。把静态门内景和动态脉冲拆分，静态部分按 reveal/open/geometry dirty 更新。用 Graphics 调用计数和逐像素画面回归验收；没有本机性能采样，不能宣称 FPS 增益。
- [`src/explore/explore-scene.ts`](../src/explore/explore-scene.ts) 每帧派生任务视图并 reconcile；坤宁宫也会重复派生 guide plan。若要缓存，先引入集中且完整的状态版本号；否则容易因遗漏 dirty 更新造成目标显示延迟。
- [`src/scenes/battle-ch01-scene.ts`](../src/scenes/battle-ch01-scene.ts) 约 6.3k 行，混合战斗流程、演出、HUD、结算/返场；[`src/battle/core/battle.ts`](../src/battle/core/battle.ts) 约 2k 行。后续可在不改玩法的前提下分离 settlement coordinator、presentation、HUD presenter；每块保留 reducer 契约和独立测试。
- `ch01-dorm-scene.ts`、`ch01-kitchen-scene.ts`、`kunning-scene-core.ts` 也属于大型编排模块。后续扩地图优先继续使用 ExploreFeature/DataMap 能力，而非继续把数据、状态恢复、UI 和演出加进 scene core。
- 两宫飞虫层采用 Graphics 定期重绘并带视口裁剪。建议只在目标移动端真机 profile 证实其占比后再降低 tick/减少绘图；目前无实体机性能证据。

## 5. P1 修复计划（已提出，未实施）

按下面顺序可减少事务约定冲突；每阶段应独立提交、独立验收。下次开工须从最新 `main` 重核引用与触发条件。

### A. 先定义可失败、可回滚的读档/切场事务

涉及 `src/app/director.ts`、`src/app/save/load.ts`、`src/app/run-store.ts`。定义 busy/queued/started/painted/failed 的明确结果；busy 不得 fulfilled-no-op。跨/同场景读档都应保留旧 run/slot/clock，只有目标场景真实创建后再提交。注入并发不同槽读档、门禁失败和 storage setItem failure，验证无 scene/run/slot/clock 分叉。

### B. 统一业务持久化结果与失败语义

涉及 `src/app/run-store.ts`、`src/scenes/battle-ch01-scene.ts`、`src/explore/explore-scene.ts`、`src/app/title-menu.ts`。让 adopt、战斗结算、新游戏、探索 state commit 都处理写失败；dirty 仅成功后清理；在新 run 能写入之前不清旧 progress/slot/fog。分别注入 run 写失败，确认旧数据没被破坏、UI 不假报成功；失败后可重试或显示明确保存失败态。

### C. 蒋妃掉落与 Boss 闩同次幂等提交

涉及 battle settlement、Kunning state reducer/持久化与返场 carry 合并。一次提交包含本战 ID（或 equivalent idempotency token）、bossDefeated 与奖励；旧 carry 不得覆盖新胜利闩。验胜利卡后进程中断、重复 return、5-C 中断续播和 preview isolation。

### D. 为 room fog cache 增加周目/读档代次

涉及 `src/world/kitchen-fog-memory.ts`、慈宁/御膳房 scene 的 prepareFogMemory 入口与 restore transaction。读档事务成功后切代次，失败不污染当前代次；同一档战斗返场继续保雾。验 A→B 换槽跨图、读档回滚与同槽战斗返场。

### E. 资源部分失败回滚 + FieldGarden 明确地形 frame

涉及 `src/resource/asset-service.ts`、`src/explore/features/garden/field-garden.ts`、`src/world/cining-garden.ts`。追踪 batch 新增 cache keys；required failure 回滚本批独占资源或记入所有权表。地形默认显式 `__BASE`，特例仍可覆盖。验部分失败后 cache/账本一致；同 TextureManager 连续重建 Cining/Kunning 及场景来回，地形维持整图帧。

### F. 让 Android 缺 APK 走统一 finally

涉及 `tools/build-android.mjs` 与 `test/build-edition.test.ts`。将 `process.exit(1)` 改为可进入统一 finally 的错误；必要时给命令/产物路径加入测试注入 seam。隔离子进程注入缺产物，确认旧 APK byte-for-byte 恢复、临时目录/build.json/半成品清理，进程最终仍返回非零。

## 6. 实施前必须避免的“假绿”

- 当前架构禁按 mapId/sceneKey 分支的测试在 [`test/explore-architecture.test.ts`](../test/explore-architecture.test.ts) 逐行匹配；跨行表达式和 `const id = ctx.mapId; if (id === ...)` 别名路径可能绕过。建议改 TypeScript AST 并加正/负 fixture，同时保留纯传递/诊断调用允许通过的测试。
- `test/code-review-20270101.test.ts` 对生命周期释放主要用源码文本断言；这不能保证实际 shutdown/finish/dispose 回调会执行或次序正确。优先抽 pure refcount/timer owner seam，加 fake texture/timer 运行测试，再补真实 Scene event smoke。
- Phaser 和 Widgets vendor package test scripts 都有 `--passWithNoTests`，将来配置误变成 0 tests 也可能通过。移除该旗标，或在 `pnpm check` 显式断言每包发现测试/执行数非零，并用故障注入验证。

## 7. 本轮边界与后续

本报告中的 P1–P2 仍是审查意见，不是修复验收结果。唯一已实跑的完整验证是审查基线上的 `pnpm check`；本轮没有修改实现、更新版本、生成 APK、上云或进行真机/音频验收。修复计划 A–F 已提出但尚未开始。

## 8. 整改结果（2027-01-02，0.1.153 / versionCode 154）

> 状态：已按 P1–P2、§6 假绿与 §4 首项整改并提交；本节记录实施结果，不改写上文审查原文。

### 8.1 P1（事务、持久化与资源）

- **P1-1 切场/读档事务**：`src/app/director.ts` 增加 `EnterModuleResult` 与 `enterModule` 的显式 `{ok:false,reason:'busy'}` 结果；切换令牌在资源门禁与目标场景两帧首帧之后才释放；`src/app/save/load.ts` 用 `restoreInFlight` 串行化读档，跨场景 `enterModule` 失败或同场景 `restart` 抛错时逐字节回滚 `avm.run.v1` 与雾代次，只有真实成功才写 `activeSlot` 与 `playClock.begin`。护栏：`test/review-20270102-transition.test.ts`（4 条）、`test/review-20270102-persistence.test.ts`（12 条，含并发两份不同槽/门禁拒绝/写失败/同场景 restart）。
- **P1-2 统一持久化结果**：`src/app/run-store.ts` 增加 `RunCommitResult`、`commitRunState`、`tryAdoptRunState`、`tryResetRunState`；`adoptRunState`/`resetRunState` 失败改为抛 `RunStatePersistenceError`。`src/app/title-menu.ts` 的 `startNewGame` 先写 run，成功后才清检查点、活动槽与雾，任一步失败回滚前三者且保留旧周目/手动槽。`ExploreScene.commitStateNow` 改为返回 boolean，仅成功清 dirty/防抖，失败保留重试并通知；`saveToSlot` 先确认提交成功再写槽。战斗胜负结算与突围撤退写盘失败时不更新 `this.run`、不打开正常结算卡，改为非关闭的“结算未保存/撤退未保存”模态，提供“重试保存/重试返回”和“返回标题”（`battle-ch01-scene.ts`）。标题页对新游戏/读档失败显示红色提示并允许重试。护栏：`test/review-20270102-persistence.test.ts`、`test/review-20270102-battle.test.ts`、`test/restore-save-failure.test.ts`、`test/optimization-round3.test.ts`。
- **P1-3 蒋妃 Boss 原子提交**：`src/app/kunning-state.ts` 新增 `isKunningBossDefeated` / `withKunningBossVictory`；战斗胜利把 `dropsForSetup` 固定掉落与 `maps.kunning.bossDefeated=true`（含 `lionIntroSeen/fountainSolvedSeen/lions` 正解）合成同一 `nextRun`，一次 `saveRunState` 落盘；已败不再重复发奖；返场 carry 以战后 `this.run` 为准，`KunningSceneCore.initMapState` 有 `carry.run` 时不再让旧 `maps.kunning` 覆盖。护栏：`test/review-20270102-battle.test.ts`（Boss 归约幂等、单次 JSON 往返、重复返场/预览隔离/5-C 补播基础状态）。
- **P1-4 雾记忆代次**：`src/world/kitchen-fog-memory.ts` 增加 `beginFogMemoryTransaction` / `commitFogMemoryTransaction` / `rollbackFogMemoryTransaction` / `fogMemoryGeneration`；成功读档换新代次、`clearAllFogMemory` 换新代次，失败回滚恢复旧 Map 引用。护栏：`test/review-20270102-persistence.test.ts` 的雾代次成功/失败/新游戏用例。
- **P1-5/P1-6 地形帧与资源回滚**：`FieldGarden` 地形显式传 `block.frame ?? def.frame ?? '__BASE'`；`AssetService` 必填失败时用 `rollbackBatch()` 从 cache/anims 移除本批新增资源且不写 `loadedBundles`。护栏：`test/field-garden.test.ts`、`test/review-20270102-assets.test.ts`（含同一 TextureManager 连续重建慈宁 8 块、必填/可选部分失败与重试）。
- **P1-7 Android 构建回滚**：`tools/build-android.mjs` 缺 APK 改为抛错进入 `finally`，恢复旧 `dist/android`、清理 staging/previous、`cordova/build.json` 与半成品并以非零退出。护栏：`test/build-android-rollback.test.ts`（隔离 Node 子进程实跑，旧 APK 逐字节恢复、临时目录清净、成功路径不变）。

### 8.2 P2（行为与能力契约）

- **P2-1 御膳房遭遇 seed**：`src/battle/core/preview.ts` 增加 `kitchenEncounterSourceKey` / `resolveKitchenEncounterSeed` / `deriveKitchenEncounterSeed` / `readKitchenEncounterSeedState`，`src/scenes/ch01-kitchen-scene.ts` 把持久化的 `run.maps.kitchen` serial/source 派生 seed 放进 battle payload（预览透传 seed）。同 encounter 重放稳定、不同 source 变化、读档往返不漂移；护栏在 `test/review-20270102-battle.test.ts`。
- **P2-2 突围 `phase=defeat` 预览**：`buildPreviewState` 与战斗场景在最终状态非 `defeat`（如 `retreat`）时回退重算 `mid`，不播假死亡/失败卡；seed 1–10 与合法 defeat 保留均有测试。
- **P2-3 键盘路由**：新增 `src/ui/ui-key-guard.ts` 的 `routeUiAdvanceKey`，在原生事件上写共享消费标志；序章/寝室/金殿/开场 Space/Enter 接入，vendor Phaser `handleKeyEvent` 识别场景已消费；焦点按钮/模态时只执行控件动作，不聚焦时推进有效。护栏：`test/review-20270102-keyboard.test.ts`、`vendor/.../plugin-key-consumption.test.ts`。
- **P2-4 视频错误隔离 / BGM 代次**：`video-surface.ts` backdrop error 只降级并记录诊断，不调用 `onError`，前景 fatal 回调保留；`bgm-manager.ts` 为 FadeRecord 增加 lifecycle generation + token，同 Scene 对象 restart 多次切歌后 SoundManager 只留当前曲、旧 tween 迟到回调不误删新记录。护栏：`test/review-20270102-media.test.ts`。
- **P2-5 DataMap 契约与宝箱**：`data-map-model.ts` / `validate-map-def.ts` / `data-map-scene.ts` 把 DataMap 剧本限制为 `cue*→line*`、禁止 `waitMs`、每 trigger 至多一个 `play-script`，先预检再写 fired/once，启动失败/对话占用不落标记；`builtin.ts` 增加类型化 `ChestDef` 校验，`dataMapChestConfig` / `assertDataMapChestBinding` 装配时 fail-fast 断言声明与实际实体一一对应。护栏：`test/review-20270102-datamap.test.ts`（19 条）。
- **P2-6 假绿护栏**：`test/explore-architecture.test.ts` 改为 TypeScript AST 污点分析（`test/helpers/map-branch-guard.ts`，抓跨行/别名/解构/字符串方法/索引分派并配正负 fixture）；`test/review-20270102-lifecycle.test.ts` 用 fake scene/EventEmitter/Graphics/timers 真实运行验证 portrait refcount、audio-director shutdown、cining-sound timers、cutscene stallTimer、attack-button 绘制跳过，并修复 `cining-sound.dispose()` 丢掉待停环境床回调的真实泄漏；vendor phaser/widgets 移除 `--passWithNoTests` 并做空测试目录故障注入。

### 8.3 可量化优化与验证边界

- `src/world/kunning-puzzles.ts` 把门内景（28 带）与门槛暖光（10 带）拆为静态 `interior` + 动态 `glow`；稳态只推进脉冲，静态层仅在显隐/开门比例/几何代次变化时重绘。fake Graphics 计数（两门同时可见、连续 60 次 `updateVisual`）：门层 `fillRect` 76→0/帧、全场景 `fillRect` 102→26/帧（−74.5%），开门动画只重画该门门槛 10 带，内景 0 次重画；同一状态序列逐命令 golden 与旧 77 条命令对拍。仅 Graphics 调用计数与命令级回归，**没有真机 FPS 结论**。
- §4 其余建议（探索任务视图缓存、`battle-ch01-scene.ts`/`kunning-scene-core.ts` 大模块拆分）属于架构级后续项，本轮不混入，留待独立计划。
- DataMap 严格契约默认仅对 DataMap 模板宿主启用；三张正式地图仍由专用场景运行并通过默认校验。若以后迁入 `DataMapScene`，需先清理：慈宁 `opening` line 后 cue；御膳房 `kitchen-takedown`/`kitchen-fetch-food` 各双 script；坤宁 8 段 line 后 cue（`gate-interrogate`、`gate-retreat`、`barrier`、`edict-pile`、`clue-found`、`fountain-solved`、`boss-talk-b`、`gate-pass`）。
- 验证：`pnpm check` 全绿——375 test files / 4117 tests；vendor core/layout/phaser/widgets 13/281、11/314、29/429、18/404；assets 528/528 key；pass-grid 509/1782 可走格；`typecheck` 通过。
- 真浏览器验收：真 Chromium `smoke:lifecycle` PASS（A 读档后手机 CG→小白台词、B 金殿离场清理/重进复位、C console 0 error）；标题 390×844 / 1200×648 与坤宁宫 `phase=barrier`、慈宁宫 `explore` 390×844 截图 console 0，canvas 填满/居中无滚动。双版签名 APK `0.1.153`（versionCode 154）经 `aapt dump badging` 核验包名/版本，上传坚果云 `刺客大战矿工/`：`刺客大战矿工-Android-v0.1.153-20270102-0939-审查整改轮-发布版.apk`（119,157,185 B）、`…-金手指版.apk`（119,178,643 B），远端 stat 字节数与本地一致；旧 0.1.152 两版已清理。
