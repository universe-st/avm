# 全量代码审查与优化（2026-12-24 · 0.1.115）

> 状态：记录 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

本轮从 `main` 的 `0903431`（0.1.114）出发，对 `src/`、`tools/`、测试与资源做第四轮只读审计（核心逻辑 / 场景 / UI 音频资源 / 构建工具四路），主代理逐项复核后落地。玩法数值、剧情文案、地图几何不变。

## 1. 基线

| 项 | 改动前（0903431） | 改动后 |
| --- | --- | --- |
| 根 `pnpm check` | 283 文件 / 2936 用例 | **284 文件 / 2949 用例** |
| vendor 四包单测 | 70 文件 / 1425 用例 | 70 文件 / 1425 用例 |
| 资源 | 421 key / 421 url / 429 catalog 文件 | 421 key / 421 url / **427** catalog 文件（去重 2 份字节相同副本） |
| 发布版 Web 主包 | 403 模块，2,915.43 kB（gzip 832.95 kB） | **2,883.94 kB（gzip 821.50 kB）**，`dev/stage-*` 不再进发布包 |

## 2. 正确性修复

- **寝室 / 金殿键盘推进缺模态门与长按重复门**（`ch01-dorm-scene.ts`、`ch01-palace-scene.ts`）：退出确认弹窗背后按 E/Space/Enter 会穿透推进台词，按住 Space/Enter 会按系统重复连跳整段对话；按御膳房同款门补 `event.repeat` + `mvvm.modal.top`/`exitModal` 判断，覆盖 `advanceDialogue()/advance()/skip()`。
- **标题「测试」入口动态 import 竞态**（`title-scene.ts`）：切走场景后 Promise 仍可能用已 shutdown 的 `this.mvvm` 弹模态，快速双击会叠两个；加单飞闩 `stageListOpening` + 场景轮次令牌 `stageListToken`（shutdown 递增）并在 `then`/`onPick` 判 `scene.isActive()`。
- **`CiningEchoWalker` pauseMs=0 没推进路点**（`cining-enemy-echo.ts`）：到达当帧直接 return，下一帧仍盯回当前路点并每帧累加 `arrivals`，几帧后就在半路误判 finished；改为到达当帧转向下一路点（与 `PatrolUnit` 对齐），两点路径走完 A→B→A 一圈后才结束。同步修正 `test/cining-bridge-walkband-enemies.test.ts` 的计时预期为完整一圈。
- **`buildKitchenEncounter` 未知 kind 抛 TypeError**（`kitchen-encounter.ts`）：`perType.set(template.type)` 用了回退前的 `template`；改为 `chosen.type` 并保持 id 唯一。
- **同场景读档缺失败回滚**（`app/save/load.ts`）：同场景 `restart` 前也先 `captureRunStateBackup()`，同步抛错时逐字节还原周目且不提前切游玩时钟（对齐跨场景路径）。
- **`isTouchUi()` 缓存永不失效**（`app/input-mode.ts`）：监听 `(pointer: coarse)` 变化失效缓存，并导出 `resetInputModeCache()`。
- **慈宁宫音效长尾被提前掐断**（`audio/cining-sound.ts`）：`finishVoice()` 原来只挂数组末项的 `ended`，改等**全部**音源结束才清理（铜铃首分音 1.5s 长尾不再在 ~0.43s 被切）；`dispose()` 立即停掉并清理所有活跃 voice（切场不再残留尾音）；`attach()` 早退条件加入 `context.state !== 'closed'`，共享 AudioContext 被关闭后可重建合成图。
- **CG / 背景缺图状态机**（`ui/cg-overlay.ts`、`ui/cinematic.ts`）：CG 缺图时收掉旧图并复位 key；背景先确认纹理存在再更新 `currentKey`，补建纹理后重试能真正显示。
- **剧情选项退场窗口可重复点击**（`ui/story-choice.ts`）：`pick()` 加一次性 `picked` 闸，双击/连点只触发一次 `onPick`。
- **黑场胁迫 rig 释放后不可复用**（`ui/dark-pressure.ts`）：`start()` 在图层已拆时按当前舞台重建，并用 `disposeTimer` 撤销 320ms 内的旧延迟销毁，避免新一轮被旧定时器清掉。
- **梦域扭曲取消仍补闪镜头**（`ui/dream-warp.ts`）：保存 72% 预闪 timer，destroy 时移除并在回调检查 `destroyed`。
- **`FieldBag.resetCining()` / 死代码清理**：删除无调用且语义有误的 `resetCining()`、`writeCiningSnapshot()`、`ciningExploredSet()`、`willLabel()`、`goldenFingerCharacter()`、`grantFragments()`、`skillLevelsFor()`、`contactInitiative()`；`ai.ts` 删除恒不可达的 `anyReady` 分支；`enemySetupFromTemplate()` 收拢御膳房/慈宁宫 4 份模板→Setup 字段拷贝。

## 3. 性能优化

- **发布包摇树**：`main.ts` 不再静态 import `CgStageScene`/`BattleSandboxScene`（它们静态拖入 `dev/stage-catalog`、`dev/stage-runner`，发布版主包实际带着整套舞台目录），改由 `dev/stage-runner` 在首次启动对应舞台时动态 `import()` + `game.scene.add()`；发布版 `契约沙盒`/`沉睡症新闻回忆` 等字符串 0 命中，金手指版按需分包正常。
- **御膳房警觉条/追兵提示签名缓存**（`ch01-kitchen-scene.ts`）：POST_UPDATE 每帧的 `drawAlertMeter`/`drawChaseHints` 按状态签名跳过 `clear()`+重绘（危急/边线脉冲与隐藏切换仍即时重绘，气泡仍每帧同步）。
- **视野几何 memo**（`ch01-kitchen-scene.ts`、`ch01-cining-scene.ts`）：站定且朝向/朝向面/已探索数不变时，100ms 的 96 射线 + `tilesInPolygon` + `tilesInAmbient` 重算直接复用（`force` 调用不受限）。
- **御膳房任务视图缓存**（`ch01-kitchen-scene.ts`）：同一幕/躲藏/跟踪目标 1px 量化位置下复用 `questViews`，不再每帧 `kitchenQuestRows().map + resolveQuestTarget`（老麦/老肯移动时仍重建）。
- **慈宁宫 `syncSharedState()` 常态零分配**（`world/cining-enemies.ts`）：用 `some/find` 提前判断，常态不再每帧展开 `[...live]` 与两次 `filter`。
- **HUD 逐帧写缓存**（`ui/hud-kit.ts`、`ui/dialogue-reading.ts`）：页眉衬底显隐、目标信息 alpha、对话压暗层显隐只在值变化时调用 setter。
- **资源去重**：`silk2` 复用 `silk-0.webp`、`head_xiaobai` 复用 `ch01/xiaobai.png`，删除两份逐字节相同的公开资源；`catalog.gen.json` 重新扫描为 427 文件。
- **本地垃圾清理**：清掉仓库内 `.DS_Store` 与 `tools/__pycache__`（均 gitignored）。

## 4. 构建与发布工具加固

- **签名证书指纹硬校验**（`tools/build-edition.mjs`、`build-android.mjs`）：`ANDROID_EDITIONS` 增加 `signingCertSha256`（发布版 `8e9656…f6c5` / 金手指版 `c39631…ea50`）；release 构建解析 `apksigner verify --print-certs`，签名者不是恰好一个且 SHA-256 不符即失败。新增 `parseApkSignerCertSha256()` 与单测。
- **明文签名密码不残留**：`make-build-json.mjs` 写后显式 `chmod 0600`；`build-android.mjs` 每次 release 构建结束/异常都在 `finally` 删除 `cordova/build.json`。
- **失败构建保护上一版 APK**：构建前把 `dist/android/` 备份到临时目录，全部 edition 成功才保留新产物；失败时还原旧 APK。
- **MainActivity 迁移可回滚**：`relocateCordovaActivity()` 返回回滚函数，Cordova 失败后把 Java 文件还原到原包名目录。
- **`sync-cordova` 过滤 `.map`**：`SOURCE_MAP=1` 调试构建的 sourcemap 不再同步进 Cordova `www`/APK。
- **`versionCode` 上限**：`check-release-version.mjs` 增加 Android/Google Play 上限 `2100000000` 校验（超限拒绝，边界值通过有单测）。
- **冒烟脚本**：`prep-layout-smoke.mjs`/`lifecycle-smoke.mjs` 轮询等待时检查子进程 `exitCode`（端口被旧服务占用时不再对着旧服务假 PASS），失败路径用 `stopVite` 杀进程组。
- **舞台 HUD 卸载**：`unmountStageHud()` 同步清理顶层 toast 与定时器，不再盖住标题画面。

## 5. 验证记录（0.1.115）

- `pnpm check`：exit 0；根 vitest **284 文件 / 2949 用例**全过；vendor core 281 / layout 314 / phaser 426 / widgets 404 全过；`assets:check` 421 key/421 url；`assets:pass` 可走格 509/1782 一致。
- 新增 `test/optimization-round3.test.ts`（9 条）及既有测试扩展：`cining-enemy-echo`（pauseMs=0 一圈）、`cining-sound`（全部音源结束才收尾 / dispose 立即停声 / closed context 重建）、`build-edition`（证书指纹与解析）、`release-version`（上限）、`sync-cordova`（.map 过滤）。
- 发布版 / 金手指版 `pnpm build` 均成功：发布版主包 2,883.94 kB（gzip 821.50 kB）；金手指版按需分包 `stage-catalog`/`stage-runner`/`cg-stage-scene`/`battle-sandbox-scene`。

## 6. 0.1.115 发版记录

`pnpm android:release:both` 退出码 0；`apksigner` 指纹硬校验通过（发布版 `8e9656…f6c5`、金手指版 `c39631…ea50`）。

| 版本 | 本地产物（`dist/android/`） | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| 金手指版 | `assassins-vs-miners-0.1.115-goldenfinger.apk` | 99,991,027 | `68d95067c3f950b9e1e53d4d0f2f4381dc1f01c97d1d08d4250cf7584933e393` |
| 发布版 | `assassins-vs-miners-0.1.115-releaseedition.apk` | 99,970,713 | `a7c1e0ce19a8ba36127486b7b8323e85de1111af4b357fe6330d2e819129f202` |

- `aapt dump badging`：金手指版 `com.universest.avm.goldenfinger` / 发布版 `com.universest.avm`，versionCode 116 / versionName 0.1.115。
- APK 内容：发布版 `assets/www/assets/` 中 `stage-catalog`/`stage-runner`/`goldenfinger-panel`/`stage-list-modal`/`cg-stage-scene`/`battle-sandbox-scene` 0 个；金手指版 6 个按需分包齐全；两版 `.map` 0 个。
- 构建后 `cordova/build.json` 已自动删除，`cordova/config.xml` 恢复为发布版基准，`MainActivity.java` 回到 `com/universest/avm/`。
- 坚果云（`刺客大战矿工/`）上传成功并清理旧 0.1.114 两版 APK，目录保留：
  - `刺客大战矿工-Android-v0.1.115-20261224-0120-全量审查优化-发布版.apk`
  - `刺客大战矿工-Android-v0.1.115-20261224-0120-全量审查优化-金手指版.apk`
