# 构建版本：金手指版 vs 发布版

> 状态：有效（含历次发版记录） · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

> 来源：2026-12-20 邮件 uid=264「avm-打包流程及测试修改」。
> 代码真值：`tools/build-edition.mjs`（参数解析/APK 命名/Android 安装身份/配置渲染）、
> `vite.config.ts`（构建期 define）、`tools/build-android.mjs`（Android 打包）、`package.json`（脚本）。
> 护栏：`test/build-edition.test.ts`、`test/app-icon.test.ts`、`test/goldenfinger.test.ts`、`test/bgm-menu-model.test.ts`。

## 1. 定义

| | 金手指版（`edition=goldenfinger`） | 发布版（`edition=release`） |
| --- | --- | --- |
| 标题左下角「测试」入口 | 有（点开舞台清单 + 音乐试听） | **没有**（按钮、`stage-list-modal`、`dev/stage-*` 全部不进产物） |
| 设置里的「金手指」页 | 有：可改当前周目等级/经验/当前 HP/零钱/背包道具 | **没有**（页签与面板代码都不在产物里） |
| `?stage=` / `__AVM__.stages` | 可用（验收后门） | 不可用（BootScene 不解析 `stage`，`__AVM__.stages` 恒为 `null`） |
| Android 包名 | `com.universest.avm.goldenfinger` | `com.universest.avm`（不变） |
| Android 显示名 | `刺客vs矿工·金手指版` | `刺客vs矿工`（不变） |
| Android 图标 | `cordova/res/icon/android-goldenfinger/`（左下角金手指角标） | `cordova/res/icon/android/`（原图标） |
| Android 签名 | `cordova/keys/avm-goldenfinger.keystore`（独立） | `cordova/keys/avm-release.keystore`（原 key） |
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

### 3.1 两版可同时安装（2026-12-20 追加）

金手指版与发布版是两个独立 Android App，同一台手机可同时安装、各自更新：

- **包名不同**（Android 安装身份由 applicationId 决定）：金手指版 `com.universest.avm.goldenfinger`，
  发布版保持 `com.universest.avm`。这是「能同时安装」的根本；
- **签名不同**：金手指版用独立 keystore `cordova/keys/avm-goldenfinger.keystore`（alias `avm-goldenfinger`，
  RSA 4096，证书 SHA-256 `C3:96:31:AA:CA:B9:1B:1A:18:17:59:05:BC:54:7D:A7:82:5F:CE:13:85:C2:84:17:93:8F:AF:C8:0D:CD:EA:50`）；
  发布版继续用原 `avm-release.keystore`（alias `avm`、原包名、原签名），所以已装 0.1.108 发布版的玩家
  可以正常覆盖升级到 0.1.109，不会因换签名被迫卸载；
- **显示名不同**：`刺客vs矿工·金手指版` / `刺客vs矿工`，桌面上能区分两份；
- **图标不同**：金手指版六密度传统图标与自适应前景层左下角叠一枚原创金手指角标（墨黑圆底 + 鎏金环 +
  金色上指食指），不依赖第三方 emoji 字体；生成器 `python3 tools/make-goldenfinger-icon.py`，
  输出 `cordova/res/icon/android-goldenfinger/`，预览板 `docs/images/build-editions/goldenfinger-icon.png`。

实现方式：`ANDROID_EDITIONS`（`tools/build-edition.mjs`）是包名/显示名/图标目录/签名配置名的唯一真值；
`cordova/config.xml` 仍是发布版基准模板，`build-android.mjs` 每版 `cordova build` 前用
`renderCordovaConfig()` 临时改写 widget `id`、`<name>` 与三处图标目录，`finally` 原样恢复；
`make-build-json.mjs --edition=<edition>` 按版本选择 `cordova/keys/keystore.properties`（发布版）或
`cordova/keys/keystore.goldenfinger.properties`（金手指版）。两个 properties 与 keystore 都在 gitignored 的
`cordova/keys/`，发布版 properties 已单独离线备份；**金手指版的新 keystore 与密码也需要另做离线备份**，
丢失后已装的金手指版无法覆盖升级。

## 4. 发版 /「打包传坚果云」默认规则

**以后说「打包传坚果云」默认传两个版本（金手指版 + 发布版），除非用户明确说只要一个。**

```bash
pnpm check
pnpm android:release:both
# → dist/android/assassins-vs-miners-<ver>-goldenfinger.apk
# → dist/android/assassins-vs-miners-<ver>-releaseedition.apk
```

- 两个 APK 用**同一版号**（`0.1.109+`），但包名、显示名、图标与**签名密钥各自独立**（见 §3.1）；
  两版都要 `apksigner verify --print-certs`（脚本对两版各自执行），核验发布版仍是原证书、
  金手指版是新证书。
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

## 9. 0.1.109 发版记录（2026-12-20：两版独立包名、签名、图标）

按用户追加要求「金手指版和发布版用不同的包名和签名，两个可以同时安装，金手指版图标左下角有个金手指图标」
完成安装身份拆分（versionName `0.1.109` / versionCode `110`）。

- **首次构建踩坑（已修 + 护栏）**：换包名后 Cordova 第一次构建报
  `No Java files found that extend CordovaActivity.`——`cordova-android/lib/prepare.js` 只在**新包名目录**
  里找既有 `MainActivity.java`，不会先去旧目录找。`build-android.mjs` 新增 `relocateCordovaActivity()`，
  在 `cordova build` 前把现有 `MainActivity.java` 迁到目标包名目录并改写 `package` 行；两版来回构建自动迁回。
  失败时 `finally` 仍会把 `cordova/config.xml` 恢复为发布版基准。
- **两版 APK 实测（`pnpm android:release:both` exit 0）**：

| 版本 | 包名 | 显示名 / Activity | 签名证书 SHA-256 | 字节数 / SHA-256 |
| --- | --- | --- | --- | --- |
| 金手指版 | `com.universest.avm.goldenfinger` | `刺客vs矿工·金手指版` / `…goldenfinger.MainActivity` | `c39631aacab91b1a18175905bc547da7825fce1385c28417938fafc80dcdea50`（`CN=Universest GoldenFinger`） | 99,314,863 / `8b241b25af2e93c6ec7e2fd5d63e2938f73ef4af1b10b1be40ed8338cf227323` |
| 发布版 | `com.universest.avm` | `刺客vs矿工` / `…avm.MainActivity` | `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`（`CN=Universest`，原 key） | 99,310,484 / `50b61e35cba5d0423fa82ee11b08e94452373bc0ae61c082cd0e1fe923e02f01` |

  - 两版 `aapt dump badging` 均为 versionCode 110 / versionName 0.1.109；包名与签名证书均不同；
    发布版仍是原包名 + 原签名，旧发布版可覆盖升级；金手指版是独立 applicationId，可与发布版同装。
  - 图标：`python3 tools/verify-app-icon.py <apk> --edition=goldenfinger|release` 两版均通过——APK 内
    六密度传统图标、自适应前景/背景与各自源图逐像素一致，`application-label` 与包名符合各自身份；
    金手指版源图标左下角带原创金手指角标（`docs/images/build-editions/goldenfinger-icon.png`），发布版图标未改。
  - 发布版 APK 仍无 `goldenfinger-panel`/`stage-list-modal` 分包（0 个），金手指版有 2 个。
- **文档**：`docs/ANDROID.md`（两套签名/包名/显示名、MainActivity 迁移、模拟器双装命令）、
  `docs/APP-ICON.md` §10（金手指版图标生成器/几何/护栏）、`AGENTS.md` 顶部 0.1.109 条。
- **未做**：实体手机 / Android 模拟器安装冒烟；可同装由包名不同 + 两份 APK 签名独立 + Android 安装语义确认。


## 10. 0.1.115 发版记录（2026-12-24：第四轮全量审查与优化）

- `pnpm check`：根 vitest 284 文件 / 2949 用例、vendor 70 文件 / 1425 用例、`assets:check` 421 key/421 url、`assets:pass` 509/1782 全过。
- `pnpm android:release:both` exit 0；新增签名证书 SHA-256 硬校验（发布版 `8e9656…f6c5`、金手指版 `c39631…ea50`）、构建后删除 `cordova/build.json`、失败回滚旧 APK 与 `MainActivity.java`。
- 产物：`dist/android/assassins-vs-miners-0.1.115-goldenfinger.apk`（99,991,027 B，SHA-256 `68d95067c3f950b9e1e53d4d0f2f4381dc1f01c97d1d08d4250cf7584933e393`）、`dist/android/assassins-vs-miners-0.1.115-releaseedition.apk`（99,970,713 B，SHA-256 `a7c1e0ce19a8ba36127486b7b8323e85de1111af4b357fe6330d2e819129f202`）；两版 versionCode 116 / versionName 0.1.115。
- 发布版包内 0 个 `stage-catalog`/`stage-runner`/`goldenfinger-panel`/`stage-list-modal`/`cg-stage-scene`/`battle-sandbox-scene` 分包（首次把预览专用场景从 main.ts 改为 stage-runner 按需动态注册）；两版 `.map` 0 个。
- 坚果云：`刺客大战矿工-Android-v0.1.115-20261224-0120-全量审查优化-发布版.apk` 与 `…-金手指版.apk`；旧 0.1.114 两版已清理。详见 [OPTIMIZATION-2026-12-24.md](OPTIMIZATION-2026-12-24.md)。


## 11. 0.1.116 发版记录（2026-12-25：第五轮美术·动效·音效精修）

- 发版内容：`929f985`…`badac59` 六项美术/动效/音效精修（标题/开幕呼吸层与 reduced、御膳房暖光浮尘与慈宁宫流动薄雾/落花、HUD 禁用可读性与菜单层级、暗场软边与命名符号环、战斗反馈闭环与敌方 SFX 归位 `battle.common`、音效/BGM 专项），详见 [VISUAL-POLISH-2026-12-24.md](VISUAL-POLISH-2026-12-24.md)。
- `pnpm check`：根 vitest 292 文件 / 3023 用例、vendor 70 文件 / 1425 用例、`assets:check` 421 key/421 url、`assets:pass` 509/1782 全过；`node tools/check-release-version.mjs` → 0.1.116（versionCode 117）。
- `pnpm android:release:both` exit 0；apksigner 指纹硬校验通过（金手指版 `c39631…ea50`、发布版 `8e9656…f6c5`）；两版 `verify-app-icon.py` 均通过；`cordova/build.json` 已删除，`cordova/config.xml` 仅版本号改动。
- 产物：`dist/android/assassins-vs-miners-0.1.116-goldenfinger.apk`（99,896,069 B，SHA-256 `78037a1fba2f8f39f6873081c761dc3aba8f5ece7155b19a739ea547238d473d`）、`dist/android/assassins-vs-miners-0.1.116-releaseedition.apk`（99,876,004 B，SHA-256 `4939a8cad60435f93c8666c6ec18edda26b6f2e96334f7b2f17d2c0ae90b4ad0`）。
- `aapt dump badging`：金手指版 `com.universest.avm.goldenfinger` / `刺客vs矿工·金手指版`，发布版 `com.universest.avm` / `刺客vs矿工`，两版 versionCode 117 / versionName 0.1.116。
- APK 内容：两版 `.map` 0 个；发布版 `assets/www/assets/` 中 `stage-catalog`/`stage-runner`/`goldenfinger-panel`/`stage-list-modal`/`cg-stage-scene`/`battle-sandbox-scene` 0 个，金手指版 6 个按需分包齐全。
- 坚果云（`刺客大战矿工/`）：`刺客大战矿工-Android-v0.1.116-20261225-0605-美术动效音效精修-发布版.apk` 与 `…-金手指版.apk` 上传返回 OK；旧 0.1.115 两版已清理，目录只留最新两版（另有两个历史附件 mp4/zip）。
- 未做：实体手机全流程、两版 APK 同装冒烟（发布前人工项）；音效静音环境无法人耳盲测，`ch01_kitchen_door` 限幅补偿后的外放听感建议真机确认。

## 12. 0.1.117 发版记录（2026-12-25：慈宁宫后续解谜引导）

- 发版内容：`931c4c9` 落地慈宁宫后续解谜引导剧本（`src/story/ch01-cining-guide.ts`，G1–G8 + 西线补救 + G4-V 桥上观景共 76 句）、`CiningState.guidesSeen` 白名单持久化与旧档推断、`cining-puzzle.ts` 两处旧文案对齐；详见 [CH01-CINING-PUZZLE-SCRIPT.md](CH01-CINING-PUZZLE-SCRIPT.md) 与 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md) 「2026-12-25 慈宁宫后续解谜引导剧本落地」。`931c4c9` 已推送至 `origin/main`。
- `pnpm check`（发版前）：exit 0；根 vitest **293 文件 / 3051 用例**、vendor 四包 13/281、11/314、28/426、18/404、`assets:check` 421 key / 421 URL、`assets:pass` 509/1782 全过；`node tools/check-release-version.mjs` → 0.1.117（versionCode 118）。
- `pnpm android:release:both` exit 0；apksigner 指纹校验通过（金手指版 `c39631aacab91b1a18175905bc547da7825fce1385c28417938fafc80dcdea50`、发布版 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`）；两版 `tools/verify-app-icon.py` 均通过；`cordova/build.json` 已删除，`cordova/config.xml` 仅版本号改动。
- 产物：`dist/android/assassins-vs-miners-0.1.117-goldenfinger.apk`（99,902,577 B，SHA-256 `5b4c5aee140d9526c01ec434d425592fc323d3d05e6371f0984dab40eda63612`）、`dist/android/assassins-vs-miners-0.1.117-releaseedition.apk`（99,882,141 B，SHA-256 `c1bf560fa8ef4a802a57d6ab35d8c07cbacd9bab8a4e00f507307c6af0a2e0ea`）。
- `aapt dump badging`：金手指版 `com.universest.avm.goldenfinger` / `刺客vs矿工·金手指版`，发布版 `com.universest.avm` / `刺客vs矿工`，两版 versionCode 118 / versionName 0.1.117。
- APK 内容：两版 `.map` 0 个；发布版 `assets/www/assets/` 中 `stage-catalog`/`stage-runner`/`goldenfinger-panel`/`stage-list-modal`/`cg-stage-scene`/`battle-sandbox-scene` 0 个，金手指版 6 个按需分包齐全。
- 坚果云（`刺客大战矿工/`）：`刺客大战矿工-Android-v0.1.117-20261225-2134-慈宁宫解谜引导-发布版.apk` 与 `刺客大战矿工-Android-v0.1.117-20261225-2134-慈宁宫解谜引导-金手指版.apk` 上传返回 OK（发布版首次上传报 `ERROR: 上传失败：HTTP 100`，重试成功）；旧 0.1.116 两版已清理，目录只留最新两版（另有两个历史附件 mp4/zip）。按 2026-12-20 指示未做下载回读校验。
- 未做/待人工：实体手机全流程、两版 APK 同装冒烟。

## 13. 0.1.118 发版记录（2026-12-26：邮件 276–278）

- 发版内容：①uid=276 寝室交互按流程状态选行（`dormNodeLines()`：未与郑卿交互看窗只播前 3 句，不含「救护车」；交互后保留原 4 句；其余交互点审计不改）；②uid=277 慈宁宫六项（G2 改到沉桥入画位置 `CINING_G2_VIEW` rows 42–46 触发；开幕 `finishOpening()` 后 10 秒 `story:eunuch` 太监善变，非花身份不落盘；金吾卫善变中照镜被拒照常播 G3-W 且对话冻结倒计时；G7 等四狮落位 `lionsSettled` 后触发（实测 416.7ms）；屋檐/墙体入 overhead 纵深带 `CINING_MAP_OVERHEAD` / `cining-overhead.ts` 通用机制；已探索雾 `exploredAlpha` 0.13→0.039）；③uid=278 御膳房 answer1 删除内心旁白（`closer: []`，装配 `followAnswerOutcomeLines()`，稿本 v1.11）。详见 AGENTS 规则 41d、docs/CH01-ACCEPTANCE.md §66、docs/CINING-IMPLEMENTATION.md 末节。
- `pnpm check`（发版前，领队全量重跑）：exit 0；根 vitest **295 文件 / 3074 用例**、vendor 四包 13/281、11/314、28/426、18/404、`assets:check` 421 key / 421 URL、`assets:pass` 509/1782 全过；`node tools/check-release-version.mjs` → 0.1.118（versionCode 119）。
- `pnpm android:release:both` exit 0；apksigner 指纹校验通过（金手指版 `c39631aacab91b1a18175905bc547da7825fce1385c28417938fafc80dcdea50`、发布版 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`）；两版 `tools/verify-app-icon.py` 均通过；`cordova/build.json` 已删除，`cordova/config.xml` 仅版本号改动。
- 产物：`dist/android/assassins-vs-miners-0.1.118-goldenfinger.apk`（99,904,800 B，SHA-256 `6c0b1722e98aa0da5139f97a9ba4ceca561ebe668557b3f24ec9a8619c99f752`）、`dist/android/assassins-vs-miners-0.1.118-releaseedition.apk`（99,884,441 B，SHA-256 `98c6d31aace6d53e0fa95d5d1cbc2a8da75abc3dcbb42d8cf1cbf9cecbedeb0d`）。
- `aapt dump badging`：金手指版 `com.universest.avm.goldenfinger` / `刺客vs矿工·金手指版`，发布版 `com.universest.avm` / `刺客vs矿工`，两版 versionCode 119 / versionName 0.1.118。
- APK 内容：两版 `.map` 0 个；发布版 `assets/www/assets/` 中 `stage-catalog`/`stage-runner`/`goldenfinger-panel`/`stage-list-modal`/`cg-stage-scene`/`battle-sandbox-scene` 0 个，金手指版 6 个按需分包齐全。
- 坚果云（`刺客大战矿工/`）：`刺客大战矿工-Android-v0.1.118-20261226-0010-发布版.apk` 与 `刺客大战矿工-Android-v0.1.118-20261226-0010-金手指版.apk` 上传返回 OK；旧 0.1.117 两版已清理，目录只留最新两版（另有两个历史附件 mp4/zip）。按 2026-12-20 指示未做下载回读校验。
- 未做/待人工：实体手机全流程、两版 APK 同装冒烟；277 回信里已向用户列明三条待拍板口径（跳过开幕也给 10 秒、G1 延后到变身结束补播、overhead 墙檐不再蒙薄雾）。
