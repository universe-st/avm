# 构建版本：金手指版 vs 发布版

> 来源：2026-12-20 邮件 uid=264「avm-打包流程及测试修改」。
> 代码真值：`tools/build-edition.mjs`（参数解析/APK 命名）、`vite.config.ts`（构建期 define）、
> `tools/build-android.mjs`（Android 打包）、`package.json`（脚本）。
> 护栏：`test/build-edition.test.ts`、`test/goldenfinger.test.ts`、`test/bgm-menu-model.test.ts`。

## 1. 定义

| | 金手指版（`edition=goldenfinger`） | 发布版（`edition=release`） |
| --- | --- | --- |
| 标题左下角「测试」入口 | 有（点开舞台清单 + 音乐试听） | **没有**（按钮、`stage-list-modal`、`dev/stage-*` 全部不进产物） |
| 设置里的「金手指」页 | 有：可改当前周目等级/经验/当前 HP/零钱/背包道具 | **没有**（页签与面板代码都不在产物里） |
| `?stage=` / `__AVM__.stages` | 可用（验收后门） | 不可用（BootScene 不解析 `stage`，`__AVM__.stages` 恒为 `null`） |
| 用途 | 作者/验收/调试（含 Android 可装「金手指包」） | 发给玩家/上传分发的正式包 |

**不要和 `--release` 混淆**：`tools/build-android.mjs --release` 一直表示「Cordova 签名发布构建」，
与这里说的「发布版 / 金手指版」是两个彼此独立的维度——两种版本都能走 `--debug`，
也都能走签名 `--release`。

## 2. 构建参数与默认值

`edition` 的判定顺序：**命令行 `--edition` > 环境变量 `AVM_EDITION` > 默认值**。
显式写的非法值（拼错/重复/`--both-editions` 与 `--edition` 同用）会直接报错，不悄悄回退。

| 场景 | 命令 | 默认/结果 |
| --- | --- | --- |
| Web 开发服务器 | `pnpm dev` | `vite`（command=serve）→ **金手指版** |
| Web 生产构建 | `pnpm build` | `vite build`（command=build）→ **发布版**（默认安全） |
| Web 金手指构建 | `pnpm build:goldenfinger` | `AVM_EDITION=goldenfinger vite build` |
| Web 发布版构建 | `pnpm build:releaseedition` | `AVM_EDITION=release vite build`（与 `build` 等价，显式写法） |
| 任意 vite 命令覆盖 | `AVM_EDITION=goldenfinger pnpm build` | 环境变量覆盖默认值（仅 `--edition` 优先于它） |
| Android 调试包 | `pnpm android:debug` = `node tools/build-android.mjs --debug` | 调试构建 + **发布版** |
| Android 签名包 | `pnpm android:release` = `node tools/build-android.mjs --release` | 签名构建 + **发布版** |
| Android 金手指调试包 | `pnpm android:debug:goldenfinger` | `--debug --edition=goldenfinger` |
| Android 金手指签名包 | `pnpm android:release:goldenfinger` | `--release --edition=goldenfinger` |
| 一条命令两版（调试） | `pnpm android:debug:both` | `--debug --both-editions` |
| 一条命令两版（签名） | `pnpm android:release:both` | `--release --both-editions`（**发版默认用这条**） |

也可以直接调脚本：`node tools/build-android.mjs --release --edition=goldenfinger` /
`--edition release`（空格或 `=` 均可）。`--both-editions` 会按 `goldenfinger` → `release`
的顺序各跑一遍完整的 `vite build → sync-cordova → cordova build → 校验/复制 APK`。

## 3. 产物命名

APK 统一放 `dist/android/`，文件名由 `androidApkFileName()` 生成：

| 构建 | 文件名 |
| --- | --- |
| 金手指版 + 签名发布构建 | `assassins-vs-miners-<ver>-goldenfinger.apk` |
| 发布版 + 签名发布构建 | `assassins-vs-miners-<ver>-releaseedition.apk` |
| 金手指版 + 调试构建 | `assassins-vs-miners-<ver>-goldenfinger-debug.apk` |
| 发布版 + 调试构建 | `assassins-vs-miners-<ver>-releaseedition-debug.apk` |

（Web 构建产物仍是 `dist/`；`pnpm build` 默认发布版，`pnpm build:goldenfinger` 默认金手指版。）

## 4. 发版 /「打包传坚果云」默认规则

**以后说「打包传坚果云」默认传两个版本（金手指版 + 发布版），除非用户明确说只要一个。**

```bash
pnpm check
pnpm android:release:both
# → dist/android/assassins-vs-miners-<ver>-goldenfinger.apk
# → dist/android/assassins-vs-miners-<ver>-releaseedition.apk
```

- 两个 APK 都用同一版号/同一签名密钥，都要 `apksigner verify --print-certs`（脚本对两版各自执行）。
- 上传坚果云时文件名带上版本名与版本身份，例如
  `刺客大战矿工-Android-v<ver>-<YYYYMMDD-HHmm>-金手指版.apk` 与 `…-发布版.apk`；
  回给用户/领队的清单里写清哪个是金手指版、哪个是发布版。
- 旧版本清理仍按「只留最新一版」：新版本的两个 edition 都保留，更早版本的 APK 删掉。
- 如果用户明确说「只要发布版」/「只要金手指版」，才只构建并只上传那一版
  （`pnpm android:release` 或 `pnpm android:release:goldenfinger`）。

## 5. 构建期隔离怎么做的

- `vite.config.ts` 把 `resolveEdition()` 的结果写进构建期常量：
  `__AVM_GOLDENFINGER__`（布尔）与 `__AVM_EDITION__`（字符串）；类型声明在 `vite-env.d.ts`。
- 所有金手指/测试入口都写在 `if (__AVM_GOLDENFINGER__) { … }` 里，且涉及的模块用**动态 `import()`**
  放在该分支内部：
  - `src/scenes/title-scene.ts`：左下「测试」按钮 + `import('../ui/stage-list-modal')` /
    `import('../dev/stage-runner')`；
  - `src/scenes/boot-scene.ts`：`?stage=` 解析与 `launchStage`（动态 import `stage-query`/`stage-hud`/`stage-runner`）；
  - `src/main.ts`：舞台控制台 `installStageConsole`（动态 import `dev/stage-runner`）；
  - `src/ui/settings-panel.ts`：「金手指」页签 + `import('./goldenfinger-panel')`。
- 发布版构建里 `__AVM_GOLDENFINGER__` 被替换成 `false`，rollup/esbuild 把整段分支摇掉，
  上述模块不会生成 chunk；可在 `dist/assets/` 里确认没有 `stage-list-modal` / `goldenfinger-panel` /
  「金手指」「测试入口」等字样（实机验证脚本见 `.evidence/scripts/verify-mail-264-*`，`dist/` 本身 gitignore）。
- 开发模式（`pnpm dev`）默认金手指版，行为与之前一致；要本地看发布版可 `AVM_EDITION=release pnpm dev`。

## 6. 金手指版「设置 → 金手指」改什么、怎么存

纯逻辑：`src/rpg/goldenfinger.ts`；落盘：`src/app/goldenfinger-store.ts`；UI：`src/ui/goldenfinger-panel.ts`。

- **可改**：当前角色等级（1..50）、当前等级内经验（0..`expToNext(level)-1`）、当前 HP（1..有效最大生命）、
  零钱（0..99,999,999）、全部背包道具数量（0..99）。
- **派生值不写死**：攻击/防御/暴击/速度/最大生命等永远由 `statsForRun()` / `maxHpForCharacter()`
  现算（等级 + 心图 + 活跃 buff），`RunState` 里不新增任何派生字段。
- **等级变化按升级规则**：新旧有效最大生命的差值加到当前 HP，再夹在 `1..新上限`（与战斗升级结算
  `settleBattle()` 同口径；降级同幅回退、至少 1）；等级内经验超过新等级上限时自动夹回。
- **背包**走既有 `addItem()` / `removeItem()`（保留「新物品」标记语义），不直接改 inventory。
- **每次修改立即落盘** `persistGoldenFingerRun()`：
  1. 写当前周目 `avm.run.v1`（`saveRunState`，正规序列化/规整）；
  2. 同步「最近使用的存档槽」：`writeSlot()` 成功或 `restoreSaveFromScene()` 读档成功时把槽位号
     写进 `avm.activeSlot.v1`（`src/app/save/active-slot.ts`，非存档格式、不升版本；新游戏
     `resetRunState()` 清掉），修改时只替换该槽的 `run` 快照，落点/目标/检查点/时间等其它字段不动；
  3. 没有最近槽位/槽为空或损坏时：当前周目照写，提示行明确说未同步（不伪造存档）；
  4. 预览模式（`preview === true`）控件全部禁用、不写当前周目、不碰任何手动槽（硬规则 14）。
- 测试面板音乐区（2026-12-20 uid=264）：默认折叠为「音乐 · 共 N 首 · 展开」按钮；展开后
  两列 `Grid` 放在音乐区自己的 `Scroll` 里，`bgmMusicViewportRows(12, 2, 6) = 6` 行整行对齐、
  12 首全部可见可点；更多曲目时超出 6 行的部分在该 Scroll 内滚动；再点「收起」回到只有按钮。
  播放/停止/加载/关面板恢复场景曲目的语义不变。

## 7. 验收命令与护栏

```bash
pnpm typecheck
pnpm vitest run test/build-edition.test.ts test/goldenfinger.test.ts test/bgm-menu-model.test.ts
pnpm check
pnpm build                       # 发布版 → dist/（默认）
pnpm build:goldenfinger          # 金手指版 → dist/（覆盖；验证完可再 build 回发布版）
```

护栏测试：`test/build-edition.test.ts`（edition 参数/默认值/APK 命名/构建接线源码护栏）、
`test/goldenfinger.test.ts`（属性规约、存档同步、预览不写盘、UI 主题/预览护栏）、
`test/bgm-menu-model.test.ts`（折叠按钮文案、可视行数、音乐区折叠/展开源码护栏）。

## 8. 0.1.108 发版记录（2026-12-20，邮件 uid=264/265）

首次用 `pnpm android:release:both` 出两版签名包（versionName `0.1.108` / versionCode `109`）。

- **构建踩坑（已修 + 护栏）**：Vite 构建默认清空 `dist/`，最初在构建前 `mkdir dist/android`，第一版构建后
  复制 APK 时目标目录已被清掉（`ENOENT`），而且即使只挪后 `mkdir`，第一版也会被第二遍 Vite 构建清掉。
  现在 `tools/build-android.mjs` 每版完成后先把 APK 暂存到系统临时目录，两版都构建成功后再统一
  复制进 `dist/android/` 并清掉暂存；`test/build-edition.test.ts` 已加源码护栏（12 条），技能 §8 已回写。
- **最终检查**：`pnpm check` exit 0（日志 `.evidence/email/final-check-0.1.108.log`）：typecheck 通过；
  主 vitest 275 文件 / 2791 用例全过；vendor core 281 / layout 314 / phaser 426 / widgets 404 全过；
  assets:check 415 key/415 url；assets:pass 可走格 509/1782 一致。
- **签名 APK（两版）**：

| 版本 | 本地产物（`dist/android/`） | 字节数 | SHA-256 |
| --- | --- | ---: | --- |
| 金手指版 | `assassins-vs-miners-0.1.108-goldenfinger.apk` | 99,319,266 | `abc480d0317ca9bb2901b6b36815ad86f7bb7f34fbc729906b5d1cb9bf24d5b2` |
| 发布版 | `assassins-vs-miners-0.1.108-releaseedition.apk` | 99,310,488 | `816212b3e2423ddacf83b50cfc9e8bc8b9a061f0f3972532440b13abbb998d3f` |

  两版 `aapt dump badging`：包名 `com.universest.avm`、versionName `0.1.108`、versionCode `109`、
  minSdk 21 / target 36；`apksigner verify --print-certs` 均通过，签名者
  `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256
  `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`。APK 文件表里
  `goldenfinger-panel`/`stage-list-modal` 条目：金手指版 2 个、发布版 0 个，证明两版不是同一个包。
- **坚果云**（`刺客大战矿工/`）：
  `刺客大战矿工-Android-v0.1.108-20261220-2005-金手指版.apk` 与
  `刺客大战矿工-Android-v0.1.108-20261220-2005-发布版.apk`；本次上传后做了下载回读（`cmp` 与 SHA-256 均一致），
  并清理了旧 `0.1.107` APK，目录只剩 0.1.108 两版 APK + 两个历史素材包。
- **回读口径更新**：用户随后指示「下回再校验这步没必要吧」——以后 `jgy.py put` 返回 `OK` 即算上传完成，
  不再默认下载回读/逐字节比对；只在失败或用户要求时校验（全局 rules 记忆 + 技能 §5/§8 已同步）。
- **实机证据**：uid=264 见 `.evidence/email/264/report.json`（两版 390×844，真实 Chromium，通过）；
  uid=265 见 `.evidence/email/265/report.json`（58/58，两场景手动/自动/K 键恢复，通过）。
  本版本未做实体手机或 Android 模拟器安装冒烟。
