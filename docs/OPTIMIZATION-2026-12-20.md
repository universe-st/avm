# 全量代码审查与优化（2026-12-20 · 0.1.102）

> 状态：记录 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

本轮从 `main` 的 `a7cde21`（0.1.101）出发，对 `src/` 全部模块做了只读审计、热点基准与回归测试，再按“一个改动一个提交”落地。四路审计分别覆盖：战斗/RPG/地图核心/存档、渲染/UI/音频/运行时、场景/剧情/舞台、测试/构建/发布工具；主代理逐项复核代码、补护栏并验收。玩法数值、剧情文案、地图几何与美术资源均未改动。

## 1. 基线

| 项 | 改动前（a7cde21） | 改动后（244 文件） |
| --- | --- | --- |
| `pnpm check` 测试 | 239 文件 / 2542 用例，vitest 19.49 s | 244 文件 / 2571 用例，热跑 vitest 约 7.4 s |
| 生产构建 | 376 模块，主脚本 2,846.54 kB（gzip 810.51 kB） | 377 模块，主脚本 `index-Cw4sd8QC.js` 2,849.00 kB（gzip 811.36 kB） |
| 性能基准（73 个真实玩家站位，视野多边形 + `tilesInPolygon`） | 中位数 47.20 ms / 73 tick（0.647 ms/tick） | 三次独立测量 17.34 / 16.76 / 16.55 ms，取中位 16.76 ms（0.230 ms/tick，约 2.8×） |
| 同基准：22 条敌人/同伴视锥 | 0.47 ms | 0.24 ms |
| 测试工程 | 三份重型 Python 素材护栏各起进程、重复全量解码约 10–14 s | 同一 `(脚本, 素材)` 内容指纹只算一次；热跑三文件 118 ms |

## 2. 正确性修复

### 2.1 战斗预计伤害按技能等级计算（`dbfd74b`）

- 问题：`previewPlayerAttack()` 用 `skill.power` 直接算伤害，而真实结算用 `skill.power × skillPowerMultiplier(level)`；技能升到 Lv.5 时 HUD「预计伤害」仍报 Lv.1 数值（回归用例实测正面 Lv.3 预览 13 / 实际 16，Lv.5 预览 13 / 实际 19）。
- 修复：抽出 `playerSkillPower(actor, skill)`，预览与 `applyBattleAction()` 共用；Lv.1 倍率 1.0，旧数据行为不变。
- 护栏：`test/battle-damage.test.ts` 增加 Lv.2 / Lv.3 / Lv.5「预览值 === 实际扣血」逐值对拍。

### 2.2 视野几何统一 `room.origin` 坐标（`e041fff`）

- 问题：`castRayHit()` 的 DDA 起点/格线、`tilesInPolygon()` 的扫描行列、`visibleTiles()` 的扫描范围都按世界坐标直接除 `tileSize`，没有先减 `room.origin`；其他函数（`worldToTile` / `tileCenter` / `hasLineOfSight`）是正确的。寝室就是非零原点（`origin.y` 随视口设计高度变化，本轮浏览器为 138），一旦使用这些函数就会扫错行/错格。审计脚本的平移对照中 24 条射线有 8 条不同，最大偏差 196px。
- 修复：三个函数的格坐标/扫描边界改用 `(world - room.origin)`；`origin=(0,0)` 的御膳房与慈宁宫逐位不变。
- 护栏：新增 `test/vision-origin-offset.test.ts` 3 条：同一房间平移 `(37,-52)`、`(96,96)`、`(-13,211.5)` 后墙格/交点/多边形/可见格一致；合成房间与真实寝室 origin 都覆盖。
- 快照：`.evidence/perf` 110 个场景中仅 11 个 `dorm@` 场景按预期改变，`player@` / `enemy@` / `pair@` / 边界场景输出零变化。

### 2.3 损坏周目存档拒绝写入（`f7ddb81`）

- 问题：`serializeSave()` 对内存中无法规整的 `save.run` 静默省略 `run` 字段并返回 JSON，`writeSlot()` 仍返回 `{ok:true}`；读回来会被当成 Lv.1 新周目，等级、背包与慈宁宫进度无声丢失。
- 修复：`serializeSave()` 遇到 `normalizeRunState(save.run) === null` 抛错；`writeSlot()` 原有 `catch` 将其转为 `{ok:false, reason:'serialize'}`，且不写槽位。
- 护栏：`test/save-store.test.ts` 增加「损坏 run → serialize 失败且槽位保持空」用例；旧档无 `run` 仍可正常解析。

## 3. 性能与工程优化

### 3.1 视野查询：预处理边 + 视线格栅缓存（`d0a65d1`）

- `tilesInPolygon()` 原先每个候选格都把「圆心 + 全部顶点」重新拷贝给 `pointInPolygon()` / `touchesPolygon()`，每条边反复计算向量/包围盒。现在多边形边只预处理一次；`touches` 先做严格安全的边 AABB 排除（向外留 `1e-7` 浮点余量，候选仍走原 `Math.hypot` 判定）；逐格不再分配格心对象。
- 挡视线格改为按 `RoomDef` 引用缓存的 `Uint8Array` 栅格：`hasLineOfSight` / `castRayHit` / `isSightBlockedTile` 不再逐格分配 `tileAt()` 对象；几何变化的房间总是换新对象，缓存不会串。
- 等价性：`.evidence/perf` 的 110 个场景全导出快照逐位一致；新增 `test/vision-tiles-polygon.test.ts`（4 条：三张真实地图 + 共线/重复顶点/触边临界/退化多边形对拍）与 `test/vision-sight-grid.test.ts`（3 条：全图/边界、`sightBlockers`、不同 `RoomDef` 缓存隔离）。
- 实测（同机、脚本 `.evidence/perf/bench.test.ts`，改动前 1 次、改动后 3 次独立干净运行）：见上表。快照与 `--check` 结果均无差异。

### 3.2 地面铜钥落点缓存（`cbddb8a`）

- 问题：`CiningEnemies.update()` 每帧在暂停早退之前调用 `syncSharedState()`；铜钥落地期间每帧调用 `ciningKeyDropPoint()`，内部对整个连通区域做 BFS 与逐格 `canStandAt`。审计脚本在真实房间实测关门态 0.43 ms/次、全开 0.72 ms/次（本机 Node），是 60fps 帧预算的 2.6–4.3%。
- 修复：新增 `keyDropCache`，以 `(room 引用, 当前落点, 上次结果)` 为键；房间换引用、读档换落点都会自动重算，同帧内「修复后的点」也命中缓存。`predicate`/`repair` 路径仍保留一次性校验与补偿闩。
- 护栏：`test/cining-enemies-wiring.test.ts` 新增「地面钥匙分支不得直接调 `ciningKeyDropPoint`，必须走缓存」的源码级断言；原有 115 条相关用例通过。

### 3.3 演员贴图/缩放幂等（`7277129`）

- 问题：玩家、厨房敌人、慈宁宫敌人、老麦老肯、善变替身每帧无条件 `setTexture()` / `setScale()`；Phaser 每次都会查纹理表、重设帧尺寸与显示原点，站定也照跑（慈宁宫常态同帧约 11 个演员）。
- 修复：新增 `src/actors/sprite-pose.ts` 的 `SpritePose`，记录上次 `(key, frame, scale)`，只写变化的字段；接入上述五类演员。`PlayerActor` 偷袭串帧直接改贴图前后 `reset()`，避免缓存把串帧当成常态。
- 护栏：`test/sprite-pose.test.ts` 9 条（重复 apply 零写入、单字段变化、reset 强制写回；五类演员源码级接入检查 + 串帧 reset 检查）。

### 3.4 宝箱视野状态幂等（`8c37710`）

- 问题：20 个慈宁宫宝箱每帧 `syncState` → `setVisible + setAlpha + clearTint/setTint` = 60 次属性写入；未开箱常态一直在重复。
- 修复：`ChestView` 缓存主图与光效子图已写入的 `(visible, alpha, tint)`；相同状态直接跳过 setter。开盖 tween 仍按真实变化更新光效；`destroyOverlays()` 清空子图缓存。
- 护栏：`test/chest-presentation.test.ts` 新增 60 帧同状态 sync 无 setter 调用，以及状态变化仍正确写回的断言。

### 3.5 宫苑水纹/落瓣限频（`d3ca273`）

- 问题：慈宁宫宫苑每帧 `drawWater()` + `drawPetals()` 各 clear 后重建 Graphics：3 池 45 条水纹 + 26 片落瓣，共 71 个图元/帧；减弱动效下仍在重画同一张静态水纹。
- 修复：常态按 `CINING_GARDEN_FX_INTERVAL_MS = 1000/30` 节流重绘（慢速环境动效 30Hz 视觉无差别），`dt` 的累加/取模保留；`reduced` 下构造时画一次静态水纹，之后不再重画。
- 护栏：`test/cining-garden-north.test.ts` 新增常态 12 帧 16ms 只重画 4–6 次、reduced 30 帧 0 次 clear 的断言。

### 3.6 慈宁宫任务视图每帧只构建一次（`cf9c99a`）

- 问题：`update()` 顶部 `syncQuests()` 建一次 `questViews`，末尾 `syncMarkersAndBar()` 又 `syncQuests()` 一次；每帧重复约 7 行视图对象及目标解析。
- 修复：`syncMarkersAndBar(syncQuests = true)` 只在直接调用路径同步任务；`update()` 的两个出口在顶部同步后传 `false` 复用。`openQuests`、`interact` 等路径仍会同步。
- 护栏：`test/cining-scene-quests.test.ts` 断言 `update()` 内只调用一次 `syncQuests()`，两处标记刷新显式传 `false`；原有星标/追踪断言保留。

### 3.7 伪装电子屏按变化重画（`cc49168`）

- 问题：`updateBadge()` 每帧对 `badge`/`badgeText` 写 `setVisible`（常态 2 次/帧）；10 秒伪装期间每帧 `clear()` 后重画圆角矩形与多层描边（即使玩家站定、颜色未变）。
- 修复：`badgeShown` 跟踪显隐，常态不再写 `setVisible(false)`；位置 `(x,y)` 与临界色 `amber` 未变时跳过 Graphics 重建；文字/位置/颜色仍只在实际变化时写。
- 护栏：`test/cining-enemies-wiring.test.ts` 新增电子屏显隐/位置/临界色缓存断言。

### 3.8 重型素材护栏结果缓存（`0df2e4c`）

- 问题：`kitchen-walk-assets.test.ts` 与 `kitchen-cast-heights.test.ts` 各自运行 `repair-kitchen-walk-assets.py --check --all --json`，一次全量 Python 解码约 10–14 s；两份并行时重复计算，`kitchen-dir-facing.test.ts` 的 `--check` / `--self-test` 也是重复重活。
- 修复：新增 `test/helpers/asset-cli-cache.ts`：缓存键为命令行 + 脚本/素材输入内容 SHA-256（`.tmp/asset-cli-cache/`，gitignored）；跨 worker 用锁文件单飞，等锁超时/owner 退出有清理；非零退出 JSON 也原样缓存，spawn 失败不缓存。三份素材测试改用该入口，断言本身不变。
- 实测：清缓存后全量 `pnpm check` 22.55 s（其中 vitest 18.69 s）；热缓存 11.58 s（其中 vitest 7.53 s）；三个素材测试热跑共 118 ms。新增 `test/asset-cli-cache.test.ts` 验证同输入只跑一次、素材变更与脚本变更都会失效重跑。

## 4. 验收记录（2026-12-20）

- `pnpm check`：244 个测试文件 / 2571 条用例、资源键与资源路径检查、`assets:pass` 全部通过（`typecheck` 包含测试文件）。
- `pnpm build`：见文末发版记录。
- 浏览器回归（DEV，390×844、DPR 2、CDP 真实键鼠事件）：20/20 通过，console error 0，未捕获异常 0；画布 rect 390×843.91，scrollWidth 390。
  - 慈宁宫 `scene.ch01.cining`：加载并 ready；初始任务/追踪存在；地图 canvas 纹理与 overlay 打开、关闭、再次打开正常；真实 `W` 键北移 2 格；白雾 revision 1→7；任务视图去重后仍为 1 份、追踪保持；无整页重载。
  - 寝室 `scene.ch01.dorm&phase=explore`：非零 origin（390×844 下 y=138）下自由活动加载、任务视图与目标正常。
  - 御膳房 `scene.ch01.kitchen&phase=explore&spot=kitchen`：teleport 到 (15,36)→(12,36) 后调用真实 `updateVision(120)`，探索格 310→353，仍处 `explore`、对话未打开。
  - 战斗 `battle.ch01.kitchen&phase=mid&seed=7`：arena=kitchen、party 1 / enemies 2、HP 100、skills 含基础攻击与解离突刺。
  - 证据：`.evidence/opt-review/browser-verify.json`、`browser-verify.log`、`browser-cining.png`、`browser-cining-map.png`、`browser-dorm.png`、`browser-kitchen.png`、`browser-battle.png`。
- 性能取证：`.evidence/perf/bench-before-20261220.log`、`bench-after-clean-3x-20261220.log`、`vision-snapshot-before-origin-20261220.json` / `vision-snapshot-after-origin-20261220.json`；全部 `.evidence/` 不入库。

说明：寝室与御膳房初始舞台的后门测试仍在「新手强引导」中（新手引导按设计先要求完成当前步骤），因此本轮浏览器验证对这两处使用舞台定位/真实函数调用验证；慈宁宫 W 键移动为真实键盘事件。未做实体手机验收；Android 模拟器结果见文末发版记录。

## 5. 审查后暂未改动的低优先项

- `CiningMap` 每次打开仍会重建 528×792 地图 canvas；可加探索/玩家状态签名缓存（典型移动后打开仍会失效，收益集中在反复开关）。
- `battle-actor.ts` 仍有自己的贴图/缩放同步路径，未纳入 `SpritePose`（战斗有独立串帧/动画时序，留待单独验证）。
- 发布工具尚无「`package.json` 版本 == `cordova/config.xml` 版本、`android-versionCode` 递增」自动护栏；本轮由人工核对。
- 本轮不改：预览伤害是否计入暴击/闪避（既有设计：预计伤害按未暴击未闪避展示，Lv.1 兼容性不变）。

## 6. 0.1.102 发版记录（2026-12-20 凌晨）

- 版本递增提交 `3ff083d`（`versionName 0.1.102 / versionCode 103`）；之前 11 个优化/修复提交均已单独推送 `origin/main`。
- `pnpm check`：244 文件 / 2571 用例、资源键/URL 与 `assets:pass` 全过（`.evidence/release-0.1.102/check-final.log`）。
- `pnpm android:release`：退出码 0，377 模块；主脚本 `dist/assets/index-Cw4sd8QC.js` 2,849.00 kB（gzip 811.36 kB）。产物 `dist/android/assassins-vs-miners-0.1.102.apk`，**97,846,156 字节**，SHA-256 `52f365ea7de1ba36c57db7afca078a0d4f5b18ee6876557df003a20a278c5c66`。
- `aapt dump badging`：包名 `com.universest.avm`，versionCode **103**，versionName **0.1.102**，minSdk 21 / target 36，标签「刺客vs矿工」。`apksigner`：v1/v2 均 true，单一签名 `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`（与 `docs/ANDROID.md` 一致）。
- APK 内容：902 个条目；`assets/www/` 421 个文件（排除 Cordova 注入的 `cordova.js`）与 `cordova/www` 逐文件 SHA-256 一致，0 差异；`keystore/build.json/.dsh/.env/.git/.evidence` 私密文件扫描 0 命中。
- Android 36 模拟器（`pmvvm_api36`，Android 16）：卸载旧包后安装成功；冷启动标题页左上显示 **v0.1.102**；从「测试」入口选择「第一章 · 皇城首区 慈宁宫」，等待载入成功（应用 pid 7074 存活），截图 `.evidence/release-0.1.102/android-cining-loaded.png`；应用致命/未捕获/控制台错误过滤 0 行。仅做标题、测试菜单与慈宁宫载入冒烟，未在模拟器重走完整路线。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.102-20261220-0030-全量审查优化.apk` 上传成功（97,846,156 字节）；重新下载后 SHA-256 与本地一致、`cmp` 逐字节一致（`.evidence/release-0.1.102/cloud-*`）。核实新包后删除云端旧 `刺客大战矿工-Android-v0.1.101-20261219-2347-梁上君子变调.apk`；目录最终保留 0.1.102 APK、御膳房流程 MP4、老麦八方向 ZIP。
- 发版取证：`.evidence/release-0.1.102/`（`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`cloud-*`、`adb-*`、`android-*.png`）。

## 7. 第二轮全量审查与优化（2026-12-20 · 0.1.107）

第一轮后仓库已推进到 `0.1.106`（`69efbd8`）。本轮以它为基线，重新按战斗/RPG/地图核心/存档、UI/音频/资源、构建工具/冗余素材、剧情/对话、寝室/金殿/开场、御膳房/慈宁宫/world 七路做只读审计，主代理逐条复核后按“一项一提交”落地。共 26 个代码/测试提交并单独推送，随后版本递增到 `0.1.107` / `versionCode 108`。

### 7.1 基线

| 项 | 改动前（`69efbd8`） | 改动后（`0.1.107`） |
| --- | --- | --- |
| 根 `pnpm test` | 253 文件 / 2683 用例 | **272 文件 / 2751 用例** |
| vendor 四包单测 | 未纳入 `pnpm check` | **70 文件 / 1425 用例**（`281 + 314 + 426 + 404`） |
| `assets:check` / `assets:pass` | 415 key/url；`.DS_Store` 被 catalog 收录 | 415 key/url；catalog 423 文件与磁盘逐项一致；可走格 509/1782 |
| `pnpm build` | 387 模块，2,864.02 kB（gzip 817.22 kB） | 387 模块，2,860.67 kB（gzip 816.58 kB） |
| 准备阶段冒烟 | `tools/prep-layout-smoke.mjs` 仍引用已删 `promptText`、三选项与结束卡 | 现行四选项/直进御膳房路径 **PASS**（390×844） |

### 7.2 正确性与生命周期修复

| 提交 | 问题与修复 | 护栏 |
| --- | --- | --- |
| `f0f8757` | **援军入场后永远不攻击**：AI 只从 `setup.enemies` 查技能表；改为同时查 `setup.reserve`，御膳房/慈宁宫援军相邻可出招并扣血。 | `test/battle-reinforcement-ai.test.ts`（6 条） |
| `5bf60c6` | **敌方先手行动表顺序错**：预览按数组顺序，实际按 SPD 降序；抽出 `compareSurpriseOrder()` 共用。 | `test/battle-surprise-preview.test.ts`（4 条，混速对拍） |
| `1dc6902` | **战斗演员**：reduced 仍启动呼吸；同朝向/姿态重复重建补间；攻击结束回创建时朝向而非当前朝向；死亡后重启呼吸。 | `test/battle-actor-idle.test.ts`（4 条，Phaser stub） |
| `dfd5997` | **巡逻搜寻/回岗穿墙**：search/return 不再用直线 `moveToward`；return 用可走格 BFS；站桩守卫 `speed:0` 能回岗；`pauseMs:0` 多路点不再卡死。追击保留既有封路语义。 | `test/patrol-navigation.test.ts`（3 条）；既有慈宁宫封路/换房测试保持绿 |
| `35181f9` | **开场场景二次进入黑场**：`init()` 复位 `leaving/hasStarted/看门狗计数/needsTap/muted/statusText`，收尾局部持有本轮过渡层，旧 handoff 不误删新层。 | `test/opening-reentry.test.ts` |
| `18467ea` | **金殿 hitstop 慢 20 倍且切场后永久 0.05 慢放**：还原改用真实时间 `setTimeout`（不经过被自己缩放的 Clock），`destroy()` 复位两套 timeScale。 | `test/cinematic-hitstop.test.ts`（3 条，假时钟） |
| `9f773eb` / `3b0c93a` | **加载页提前撤罩**：`endStandby()` 遇到 CG 首帧 `gateOverlay.isHeld` 时不再 `hideNow()`，交给 `release()`/超时；抽出纯函数 `shouldHideAfterStandby()`。 | `test/gate-overlay.test.ts`、`test/cg-reveal.test.ts`、两条 loader 护栏同步 |
| `2bb810f` | **御膳房退出确认窗不暂停世界、模态快捷键穿透**：`exitModal` 纳入 update 暂停、restoreControl、任务/拾取/存档入口；四个世界快捷键先查 `mvvm.modal.top`，interact/onAttack/advanceDialogue 同步拦截。 | `test/kitchen-exit-modal-guard.test.ts`（2 条） |
| `afb2f69` | **对话分页边界与大字档重复表现**：token 回拉与行首禁则交替到稳定；寝室/御膳房/战斗只在本行第一页做换脸、一次性音效、特效等表现型副作用。 | `test/dialogue-pagination-edge.test.ts`（4 条，44/68 字档） |
| `43c98c5` | **跨场景读档失败污染周目 / 预览读档丢进度**：切场失败逐字节回滚 `avm.run.v1` 且不碰 playClock；预览读档不再靠写盘，把存档 run 作为 FieldBag 内存样本传入三场景。 | `test/restore-save-failure.test.ts`（5 条） |
| `47a1e9e` | **寝室表演/章节卡计时器在菜单背后继续走**：在 `performing/cardVisible/transitioning/cutscene` 期间拒绝 openMenu/openExitConfirm（Android 返回键同样走此门）。 | `test/dorm-menu-timing-guard.test.ts` |
| `fabff55` | **起身 90ms 撑地窗口可被点击推进**：加 `getUpLock`，advanceDialogue 锁期间不推进；计时器在失效/跳过/重置/关停时统一清理。 | `test/dorm-getup-lock.test.ts` |
| `baf5f3b` | **序幕 reduced 只读缓存**：改 getter，设置或系统偏好变更后重进立即生效。 | `test/beautify-wp1-prologue.test.ts` 更新 |
| `cf3bc95` | **预览设置副本脱离最新设备值**：回到正式界面后设备设置若变化，再进预览重建副本；未变化时仍保留跨舞台预览共享修改。 | `test/ui-c06-settings.test.ts` 新增用例 |
| `e1d3abd` | **存档空白 objective 写入成功却读回损坏**：`text()` 对空白串回落 fallback，`createSaveData` 写入 `sceneLabel`；读档仍拒绝空白字段。 | `test/save-schema.test.ts` 新增往返用例 |
| `396c07b` | **C4 石狮缺 lions 抛 TypeError**：先归一数组再判已解；`ciningLionDirection` 对缺失数组回落初始值。 | `test/cining-puzzle-guards.test.ts`（4 条） |
| `7025f40` | **准备阶段单状态机存在直接完成后门**：`flow.interact('xiaobai')` 不再直接 `finishPrep()`；只允许出发前枢纽 ready 段播完显式完成。 | 同步三份旧测试断言 |

### 7.3 性能与工程清理

| 提交 | 内容 | 验证 |
| --- | --- | --- |
| `2bdbd98` | 慈宁宫屏幕地图纹理按 `ciningMapSignature()`（探索/视野/玩家/朝向/门桥/石狮/出口）缓存；关闭地图只销毁覆盖层、纹理留到 shutdown。 | `test/cining-map-cache.test.ts`（5 条） |
| `e9499d5` | 御膳房伪装电子屏、慈宁宫警觉条按状态签名重画；C4 reduced 下石狮水流/水槽静态只画一次，双闩未开不再逐帧 clear；漏窗 `flash()` 改真实时间包络，不再被 pulse 每帧覆盖。 | `test/frame-idle-cache.test.ts`（4 条） |
| `8c62dd5` | 新增 `tools/check-release-version.mjs`：构建前校验 package 与 config.xml 版本一致、versionCode 为正整数；`build-android.mjs` 在 vite build 前调用。 | `test/release-version.test.ts`（4 条） |
| `1a87721` | `sync-cordova.mjs` 过滤 `dist/android/`、`*.apk/*.aab`、点文件，独立执行 `android:sync` 不会把 95MB 安装包塞进 `cordova/www`；清掉工程里的 `.DS_Store`。 | `test/sync-cordova.test.ts`（2 条） |
| `f3ce797` | catalog 不再写易变的 `mtimeMs`、跳过 `.DS_Store`；`assets:check` 校验 catalog 与磁盘文件/字节完全一致，并识别非 bundle 的宫殿阴影标定素材（不再刷 8 条假警告）。 | `test/assets-tools.test.ts`（3 条） |
| `eb58182` | `gen-pass-grid.py --check` 读不到 RoomDef 或 `pass-grid.json` 过期时非零退出并说明原因，不再静默假绿。 | `test/assets-pass-tool.test.ts`（4 条） |
| `18893a8` | 更新 `tools/prep-layout-smoke.mjs`：按交互按钮/小白邻近读提示、按实际按钮矩形点标题、跳引导后走四选项、最后等待 `ch01-kitchen`（不再等结束卡）；脚本已实际 PASS。 | `test/prep-layout-smoke.test.ts`（2 条） |
| `8d1f713` | 根 `package.json` 新增 `vendor:test`，四包单测接入 `pnpm check`，保护本地 `@phaser-mvvm` 补丁。 | vendor 70 文件 / 1425 用例 |

### 7.4 验收与发版记录（0.1.107）

- **全量检查**（`.evidence/opt-2026-12-20-round2/check-final.log`）：`pnpm check` 退出码 0；root vitest **272 文件 / 2751 用例**；vendor **13+11+28+18 = 70 文件 / 1425 用例**；`assets:check` 415 key/url 通过；`assets:pass` 可走格 509/1782，与 RoomDef.ascii 与 pass-grid.json 均一致。
- **浏览器冒烟**（`.evidence/opt-2026-12-20-round2/prep-layout-smoke.log`）：`pnpm smoke:prep-layout` **PASS**。390×844：标题继续 → 寝室 prep；A 正式流程、B 原地存读、C 走到书桌再读档，小白相对坐标 A/B/C 一致且 C 不贴玩家头顶；回走交互→四选项（4 项原序）→选「准备好了。」→播完出发句→`ch01-kitchen` 激活；console error 0。脚本在测试上下文预置引导已读标记，避免引导层挡住移动；不改正式行为。
- **签名 APK**（`.evidence/opt-2026-12-20-round2/android-release.log`）：`pnpm android:release` 退出码 0；Vite 387 模块、主脚本 `index-CjKozOHO.js` 2,860.67 kB（gzip 816.58 kB）；产物 `dist/android/assassins-vs-miners-0.1.107.apk`，**99,312,660 字节**，SHA-256 `2142681a3cec7b39b1a46e4ed94f63a89f0038e6788f152687724cda490c35e7`。
- **APK 元数据与内容**：`aapt dump badging` 包名 `com.universest.avm`、versionCode `108`、versionName `0.1.107`、minSdk 21 / target 36；`apksigner verify --print-certs` 通过，签名者 `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`；包内 908 条目，`assets/www/` 428 文件（排除 cordova.js）与本地 `cordova/www` 427 文件逐文件 SHA-256 0 差异、0 缺失/多余，密钥/构建配置/证据误入扫描 0 命中。
- **Android 模拟器冒烟**（`.evidence/opt-2026-12-20-round2/adb-*.txt`、`android-title.png`）：`pmvvm_api36` 安装成功；`am start -W -n com.universest.avm/.MainActivity` 冷启动 1409ms、进程存活（pid 7605），截图显示标题页 `v0.1.107`；logcat 未见 `FATAL EXCEPTION`/`Process: com.universest` 崩溃。仅做安装与标题启动冒烟，未在模拟器重走完整路线或实体手机验收。
- **坚果云**：远端 `刺客大战矿工/刺客大战矿工-Android-v0.1.107-20261220-1816-全量审查第二轮优化.apk`；首次上传遇临时 HTTP 100，`jgy.py check` 全过后重试成功（94.7MB / 99,312,660 字节）；下载回读 SHA-256 与本地一致、`cmp` 逐字节一致；随后清理旧 `刺客大战矿工-Android-v0.1.106-...apk`，目录剩余 0.1.107 APK、御膳房 MP4、老麦 ZIP。证据在 `.evidence/opt-2026-12-20-round2/cloud-*`。

### 7.5 本轮未改的低优先项（已核实，留待后续专项）

- 御膳房 `drawAlertMeter()` 与 `drawChaseHints()` 在警觉为 0/无追兵时仍每帧重绘；本轮已缓存伪装电子屏与慈宁宫警觉条，但这两处保持原样，避免在发版前改动警觉条视觉。
- `PortraitLayer.ensureFadedTexture()` 生成的渐隐 canvas 纹理随源立绘/视口存在到页面结束，未做按源 bundle 回收。
- `stage-runner.restartActiveStage()` 不保留原 `hud:false`；`make-build-json.mjs` 注释仍提“CI 用环境变量覆盖”而实现只读本地 keystore 文件；均属低优先工具体验。
- 预览模式 `battle-ch01-scene.ts` 某条不可达返场分支的 `preview` 传递、`CiningEnemies.takeEvents()` 的微小数组累积，以及来源管线的若干重复源图（按文档保留，不建议清理）。
