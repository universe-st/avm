# 全量代码审查与优化（2026-12-20 · 0.1.102）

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
