# 慈宁宫验收记录

> 状态：记录 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

2026-12-19 · 第一章第三节 · Android 0.1.99（versionCode 100；视觉复审后的 0.1.100 见文末「0.1.100 发版」）

> **2026-12-21 邮件 uid=275 追加说明**：本验收记录成稿时慈宁宫「无剧情/无对白/无过场」，该描述已被 275 更新——首次从御膳房正式进入慈宁宫播放 28 句/拍开幕剧本（唯一真值 `src/story/ch01-cining-opening.ts`；含同日用户拍板润色：旁白统一第二人称「你」、修订台词、新增 1 句内心独白），一次性、可跳过、预览 `?stage=scene.ch01.cining&phase=opening` 可重看；C1–C6 的探索玩法与既有验收结论不变。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「275 慈宁宫开幕剧本」与 `.evidence/email/275/report.json`（初稿 27 句的 23 项检查通过）。

六项开发任务均通过独立复验。御膳房传膳门直接通往慈宁宫南夹道。北出口记录探索完成，提示坤宁宫暂未开放，玩家仍可折返。坤宁宫的内容和跨区接线保留为 **UNRESOLVED**。

## 六项复验结果

| 编号 | 检查内容 | 结果 |
| --- | --- | --- |
| C1 地图与路线 | 48×72 格，每格 96 设计像素，9 个巡逻点、20 个宝箱 | 对 32 组门桥组合及四狮解开前后逐格检查。东西两条路均可先走，单侧开桥到不了北庭。全关与全开分别可达 650 和 1552 格。按巡逻时序搜索，每个宝箱均有避开视锥的路线。 |
| C2 探索与入口 | 传膳门、移动、视野、地图、目标与菜单 | 在正式御膳房测试档定位到尾声后，自然读完和确认跳过各测一次，都只进园一次，落在 (24,66) 朝北，随即可走（2026-12-20 邮件 uid=266 起初始落点改为南门洞 (24,70)、可交互返回御膳房，见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「266」节）。原始验收轮原地转身时当前、走过、未知三种雾层透明度读数分别为 0、107、255（后续经 0.26 与 2026-12-20 邮件 uid=269 的 0.13 两次下调，现行读数为 0、33、255，见文末「邮件 269」）。第一面墙完整可见，墙后没有漏光。 |
| C3 潜入与战斗 | 5 名太监·幻影、4 名金吾卫，10 秒善变、先手、战斗与返场 | 浏览器模拟触控从标题继续进入正式流程，1 级角色分别打出胜利和战败。胜利轮 11/11 项通过，战败轮 14/14 项通过。背刺、主动拾钥、伪装到期与警觉状态也已复验。 |
| C4 机关与出口 | 掌花身份、漏窗重映、铜钥、双桥、四狮与北出口 | 零箱路线从西花院经东石院到达北出口，四狮从 `[0,3,1,2]` 转到 `[1,2,3,0]`，再回到南夹道，门桥、四狮与完成状态均保留。失去掌花身份后能通过重映再试。 |
| C5 宝箱与存档 | 20 箱、三槽存读、旧档、标题继续与预览隔离 | 浏览器检查 155/155 项通过。20 箱共获得 29 枚识能碎屑，额外物品与该测试档种子一致。每箱重复操作均无第二份奖励。存档分别保留已开箱、探索范围、地面铜钥或持钥状态。第 3 槽无 `run` 的旧御膳房档可读。 |
| C6 宫苑与动效 | 海棠倒影、角色八向站走、升桥、转狮、通水、红绸与减弱动效 | 动效及性能检查 36/36 项通过。两类角色均核对八向站姿和每方向 20 帧行走。减弱动效下保留桥面、狮子朝向和水线。庭院环境声、接水、石榫和铜铃在浏览器交互时均有输出。 |

## 怎样验证战斗与路线

- **正式战斗。** 预置 `kitchen.done` 检查点，点击标题「继续游戏」，用触屏仿真的摇杆和按钮走位、进战、下指令并点击「回慈宁宫」。胜利一轮从 100 HP 开始，击败两名幻影，最后一击后剩 26 HP，返回遇敌格 (18,62)，巡逻单位从 9 变为 8。战败一轮连续防御 17 次，返回 (17,61)，仍有 9 名巡逻单位，生命恢复至 100/100，获得 12 经验，无掉落。两次返场都能继续走动。
- **预览战斗。** 只有独立舞台显式请求胜利画面时使用 6 级演示队伍，按正常战斗规则推演。正式战斗读取当周目的实际角色。由探索预览进入战斗时，胜败都能带着本次探索状态返回，正式存档保持不变。
- **零箱路线。** 完整往返在 390×844 的预览中执行。掌花太监背后 (8,51) 和持钥金吾卫背后 (33,55) 各用一次预览定位，其余操作用方向键、E 和 K 完成。未开箱、未进入战斗。正式流程另测了从南夹道步行到西花院并背刺掌花太监。先东后西的可达性由地图测试覆盖，浏览器另测了东线先开的目标切换。
- **全收集。** 正式流程使用门桥全开、9 怪已清、20 箱未开的测试档，逐箱定位到相邻可站格。19 箱用 E 键，第 11 箱用触屏仿真。背包满和写盘失败由单元测试覆盖。
- **预览入口。** 标题左下角「测试」可进入「第一章 · 皇城首区 慈宁宫」。网页可用 `?stage=scene.ch01.cining&hud=0` 和 `?stage=battle.ch01.cining&phase=mid&hud=0`。

## 独立检查中修复的问题

| 问题 | 复验结果 |
| --- | --- |
| 开门换地图数据会打断追击 | 巡逻单位沿用原位置、警觉度和追击状态，重映也能沿原路线继续。 |
| 浮桥升起前后外观相近 | 未升起时桥面下沉 34 设计像素，透明度 0.22。升起后回到通行高度，透明度 1。东西两桥均核对了中间帧和减弱动效终态。 |
| 善变栏显示 `flower` 和 `key` | 分别显示「掌花太监」和「持钥金吾卫」。 |
| 开箱重建整片白雾，屏幕地图门桥图标重复 | 仅通行几何变化时重建白雾。全探索时门桥等标记从 65 个合并为 11 个，图例注明金点代表玩家。 |
| 探索预览战斗结束后缺少返场操作 | 胜败均可返回预览探索。正式战败卡也明确显示「回慈宁宫」。早期预览直接设置胜利结果的实现已移除。 |

## 工程与性能

`pnpm assets:scan` 复扫后清单一致。`pnpm check` 的类型检查、233 个测试文件中的 2488 条用例、390 个资源键和 URL 校验均通过。既有寝室通行表与房间数据一致（509/1782）。`pnpm build` 成功，371 个模块，主脚本 2804.46 kB，gzip 后 800.34 kB。构建仍提示脚本较大、像素字体运行时解析，字体在输出目录中。旧宫殿未引用图片和 `.DS_Store` 的资源提示仍在。

宫苑探索包 15 张图共 1,445,892 字节，地形拆为 8 张 1152×864 纹理。角色复用现有素材。浏览器测试采用 390×844、DPR 2，桌面硬件加速，性能采样前清空巡逻干扰。静止 2 秒内白雾没有重绘，移动和原地转向时重绘耗时的第 95 百分位分别为 4.7 ms 和 4.6 ms。减弱动效下机关约 70–90 ms 到达终态。

## Android 安装与交付

`794e8c8` 构建的签名包已推送至坚果云。`aapt` 确认包名 `com.universest.avm`、版本 0.1.99、版本代码 100。`apksigner` 验证签名为 `CN=Universest`，证书指纹与[项目发行证书](ANDROID.md)一致。逐一比对了包内的 15 张宫苑图、庭院战场、存档缩略图、像素字体和构建脚本，内容与本地构建一致。

在 1080×2400 的 Android 36 临时模拟器安装正式签名包，从标题页「测试」选择「第一章 · 皇城首区 慈宁宫」，用虚拟摇杆向北移动。镜头跟随、地图滚动和视野更新正常，启动与操作期间未见崩溃、应用无响应或 JavaScript 错误。测试浮条会挡住任务行左侧几个字，点浮条右端的「×」即可隐藏。正常剧情流程没有这条浮条。

- 坚果云文件为 `刺客大战矿工/刺客大战矿工-Android-v0.1.99-20261219-1804-慈宁宫.apk`。
- 文件大小为 92,807,955 字节。从云端重新下载后逐字节比对一致。
- SHA-256 为 `7ec08e134a120bce6ae0f408b8344a78c1b55ab1e3a757841e4b13f71d6f2d0a`。

## 验收边界

- 另查了 360、394、430、788 宽的窗口。788×844 保持全局等比居中，两侧留边。788×1600 和 788×1700 可铺满。宽屏没有跑完整路线。
- 零箱路线和全收集的定位条件见上文，尚未从正式入口无辅助连续走完两轮。东线先行时部分未探索目标只有文字提示。
- 四格内无遮挡的近身敌人可露淡剪影和警觉符号。墙后始终隐藏。普通地面掉落按既有规则不跨场景保留，关键铜钥单独保存。
- 浏览器耗时不代表手机性能。实体手机上的音频解锁、静音实时切换、低端设备帧率及旧版 WebView 兼容性尚未验证。

本地截图、动图和运行记录保存在 `.evidence/cining/`。`QA-route`、`QA-input`、`QA-collect`、`QA-motion` 和 `QA-review` 分别对应路线、战斗、收集、动效与代码复核。详见[任务清单](CINING-IMPLEMENTATION.md)、[地图维护说明](CINING-MAP-C1.md)和[关卡计划](PLAN-CINING-PALACE.md)。

## 发布后工作区复验（非该 APK）

以下为 0.1.99 发布后的当前工作区复验，非实体机验证，未重新打包或发布 APK，不替代上文 0.1.99 验收与安装记录。五项优化（地景立物、白雾、金吾卫走帧、两关宝箱、石狮转向）均在浏览器复验：地景立物 14 种 70 处（后经当日晚视觉复审调整为 13 种 57 处，见下节）与四向石狮 48 帧按新口径运行；白雾该轮下调已探索非当前视野档 0.42→0.26，格心 alpha 由 255/107/0 变为 255/66/0（.evidence/cining-polish/mist/；历史轮次，后续邮件 uid=269 已再减半为 0.13，见文末）；金吾卫左右走实景 3/3 通过，右/左头肩带比 1.000、前斜向 0.9892、脚底全为 394（.evidence/cining-polish/guard/）；宝箱用真实 E 键开箱 5/5 通过，碎屑 +1，奖励图标飞入 (648,499) 徽记后自动隐藏且无残留（.evidence/cining-polish/baseline/verified/chest-live.log）；石狮四向和连转已纳入本次流程验证。

综合实测见 `.evidence/cining-polish/baseline/verified/summary.md`：360×800、390×844、394×852、430×932、788×1700 五视口摇杆、按钮均落框且不重叠，0 报错，黑边最大 0.328 px；390×844 与 788×1700 各连续重进 3 轮，纹理 282、子节点 206、包装 283 均无增减，白雾稳定。该功能流程以 preview 起始，使用 teleport 定位配合真实 E/K 按键操作，不代表从正式入口无辅助徒步完成；21 步依次覆盖开箱去重、两侧机关、四狮转向至 `north-exit-completed`，箱子与状态保留，失败 0、警告 0。工程检查与构建见 `.evidence/cining-polish/final/{check,build}.log`：238 个测试文件 / 2534 条用例、409 个资源键与 URL 通过；构建 376 个模块，主脚本 2,848.27 kB（gzip 810.45 kB）。复验边界为桌面浏览器（非实体手机），本次未重新打包或发布 APK。

## 视觉复审（2026-12-19 晚，工作区）

本轮重新审查关卡路线、地图界面和 390×844 实机，无架构或路线改动；完整对照与结论见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md)。四类修改：地面去掉逐砖“回纹”刻花（实机读成反复的 `T / 门 / 弓` 符号）并收小、减淡青灰水渍；宫门、四狮座、水槽由冷灰金属机械感改为暖汉白玉/青石方墩、莲瓣八角须弥座与分节石槽；8 丛芦苇仅留水内根格，不再长在断桥池石堤和池岸；删除可走草格上的 5 处高花、4 株无花坛支撑的大花与 4 座半截檐立物，立物从 70 处调整为 57 处（14→13 类）。半截檐先在首轮被挪到宫墙下沿，用户随后贴出实机图指出仍不自然，追加轮将其整体删除并清理运行时贴图 `eave.webp`、资源键与切片源。新增护栏 `test/cining-visual-coherence.test.ts`。

- 同机位改前/改后见 `.evidence/cining-visual-review/compare/board-{a-ground-gate-lion,b-arch-pond}.jpg`，修改后六景联络板见 `after-contact.jpg`；机位与 0 console error 记录在 `.evidence/cining-visual-review/{before,after}/report-*.json`。
- `pnpm check`：类型检查、239 个测试文件 / 2538 条用例、408 个资源键与 URL 全过（仅有既有未引用图片和 `.DS_Store` 提醒）。`pnpm build` 成功，376 个模块，主脚本 2,845.63 kB（gzip 810.19 kB）。
- 浏览器集成回归 `.evidence/cining-visual-review/integration/summary.md`：五视口布局全过、黑边最大 0.328 px、0 报错；390×844 与 788×1700 各连续重进 3 轮，贴图 281 / 子对象 193 / 包装 282 无增减；21 步预览流程全过（`failures: 0, warnings: 0`）。
- 复审当时未重新打包 APK，也未做实体手机验收；随后的 0.1.100 发版见下节。白雾、角色、石狮图集、战斗和存档结构未改。

## 0.1.100 发版（2026-12-19 晚）

在视觉复审与半截檐删除后递增版本并重新打包。版本提交 `5660968`（versionCode 101 / versionName 0.1.100）已推送 `origin/main`。`pnpm check` 通过（239 个测试文件 / 2538 条用例、408 个资源键与 URL）；`pnpm android:release` 退出码 0，376 个模块，主脚本 2,845.63 kB（gzip 810.19 kB）。

- 产物：`dist/android/assassins-vs-miners-0.1.100.apk`，**95,059,608 字节**，SHA-256 `20529eaded847c5c2ffd5ed39b6c74adc7e675aca1e71bfd3463900a087d0bac`。
- `aapt dump badging`：包名 `com.universest.avm`，versionCode **101**，versionName **0.1.100**，minSdk 21 / target 36；标签「刺客vs矿工」。
- `apksigner verify -v --print-certs`：v1、v2 均 true，单一签名者；证书 DN `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`，与 `docs/ANDROID.md` 一致。
- APK 内容：901 个条目、`assets/www/` 421 条；除 Cordova 构建期注入的 `cordova.js` 外，与 `cordova/www` 逐文件 SHA-256 一致；慈宁宫 29 个文件，`eave.webp` 不存在；私密文件扫描 0 命中。
- Android 36 模拟器（AVD `pmvvm_api36`，Android 16）冒烟：临时模拟器上先卸载旧签名测试包，`adb install` 成功，冷启动到标题页且左上显示 `v0.1.100`；从「测试」入口选择「第一章 · 皇城首区 慈宁宫」，等待后载入场景，进程存活；重启段 logcat 过滤 `FATAL EXCEPTION / AndroidRuntime / chromium ERROR` 为 0 行。仅做标题与慈宁宫载入冒烟，未在模拟器上重走完整路线。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.100-20261219-2302-慈宁宫视觉复审.apk` 已上传（90.7 MB）。`stat` 报 95,059,608 字节；重新下载后 SHA-256 与本地一致、`cmp` 逐字节一致。核实新包后按约定删除云端旧 `刺客大战矿工-Android-v0.1.99-20261219-1804-慈宁宫.apk`，目录保留新 APK、御膳房流程 MP4 与老麦八方向 ZIP。
- 发版取证在 `.evidence/release-0.1.100/`（`check.log`、`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`cloud-*.log`、`adb-*.log`、`android-launch.png`、`android-cining.png`）。

## 0.1.101 发版（2026-12-19 深夜 · BGM《梁上君子 · 变调》）

用户选定候选 B 后接入：慈宁宫与权力之梦后续室外地图探索改为宫苑曲《梁上君子 · 变调》（`ch01Outdoor`）。原《梁上君子》仍留给御膳房；慈宁宫追击仍走 `ch01KitchenChase`。详见 [AUDIO-BGM.md](AUDIO-BGM.md) §3.0.4 与 [ASSET-CREDITS.md](ASSET-CREDITS.md) §36。

- 曲目：`public/assets/audio/bgm/ch01_outdoor.mp3`（174.013s 完整、2,785,152 B、MP3 128k CBR / 48k 立体声、−16.0 LUFS / TP −2.7 dBFS / LRA 4.7 LU，SHA-256 `06a7e2956993a0c34fa8316ea54fe0bffce7a3ae48ce642127621b2753349638`）；源文件 `assets-src/audio/ch01_outdoor_source.mp3`（4,273,686 B，候选 B 原始生成文件）。
- 资源：新增 `ch01.outdoor` 单曲包（预算 3072 KB，实测 2.66 MiB）；`CH01_ASSET_KEYS.audio.outdoorBgm` / `BGM_TRACKS.ch01Outdoor`；`SCENE_BGM[ch01Cining] = sceneTrack('ch01Outdoor')`；`MODULES.ch01Cining` 与 `STAGE_CATALOG scene.ch01.cining` 的 `requires` 增补 `ch01.outdoor`。`ch01Kitchen` 仍绑 `ch01Kitchen`，其资源闭包不含新包。
- 测试：`pnpm check` 通过——239 个测试文件 / 2542 条用例、409 key / 409 url（BGM 相关新增 4 条；`bgm.test.ts` 35 条、`cining-flow.test.ts` 12 条）。
- 浏览器实测（DEV，390×844 Chromium）：`?stage=scene.ch01.cining&hud=0` → `__avmBgm.snapshot()` 为 `currentId=ch01Outdoor`、`binding={kind:'track',id:'ch01Outdoor'}`、`isPlaying:true`、`durationMs:174013`，positionMs 1328→2928（1600ms 增 1600ms），`audio.bgm.ch01_outdoor` 已进缓存；切到 `?stage=scene.ch01.kitchen` 后 `currentId=ch01Kitchen`，新曲已从缓存释放；console 0 error。取证 `.evidence/release-0.1.101/browser-bgm-report.json`、`browser-cining-bgm.png`。
- 发版：`pnpm android:release` 成功（376 modules；主脚本 `index-CV5r7vUJ.js` 2,846.14 kB / gzip 810.34 kB）。产物 `dist/android/assassins-vs-miners-0.1.101.apk`，**97,845,145 字节**，SHA-256 `db39066f720657a18080024b7ad8639a4cc0fb7a23854a4f2dbb924bfe046e61`。
- `aapt dump badging`：`com.universest.avm` / versionCode **102** / versionName **0.1.101** / minSdk 21 / target 36；`apksigner` v1、v2 均 true，证书 DN 与 SHA-256 同 `docs/ANDROID.md`。APK 共 902 个条目、`assets/www` 422 条（除 `cordova.js` 外与 `cordova/www` 逐文件 SHA-256 一致，0 差异），包含 `assets/www/assets/audio/bgm/ch01_outdoor.mp3`（SHA-256 与本地一致）。
- Android 36 模拟器（AVD `pmvvm_api36`，Android 16）冒烟：卸载旧签名测试包后安装成功，冷启动到标题页左上显示 **v0.1.101**；从「测试」入口进入「第一章 · 皇城首区 慈宁宫」并载入成功（进程存活，pid 2550），logcat 过滤 `FATAL EXCEPTION / AndroidRuntime / chromium ERROR / Uncaught` 为 0 行。仅做标题与慈宁宫载入冒烟，未在模拟器重走路线。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.101-20261219-2347-梁上君子变调.apk` 上传成功（93.3 MB；`stat` 报 97,845,145 字节）。首次回读下载被截断到 14.0 MB（HTTP 200 提前结束），重试后 97,845,145 字节、SHA-256 与本地一致且 `cmp` 逐字节一致。核实后删除云端旧 0.1.100 APK，目录保留 0.1.101 APK、御膳房流程 MP4、老麦八方向 ZIP。
- 发版取证 `.evidence/release-0.1.101/`（`check.log`、`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`browser-*`、`adb-*`、`cloud-*`、`android-*.png`）。

## 0.1.102 发版（2026-12-20 凌晨 · 全量代码审查优化）

本轮对全部 `src/` 模块做了只读审计、热点基准与回归，按一项一提交修复/优化 11 项；完整报告见 [OPTIMIZATION-2026-12-20.md](OPTIMIZATION-2026-12-20.md)。要点：战斗预计伤害乘技能等级倍率；`castRayHit` / `tilesInPolygon` / `visibleTiles` 统一 `room.origin` 坐标；损坏 `run` 存档拒绝写入；视野多边形查询与视线格栅缓存（73 站位视野 tick 47.20 → 16.76 ms）；铜钥落点连通区缓存；演员贴图/缩放幂等；宝箱视野状态幂等；宫苑水纹/落瓣 30Hz 与 reduced 静态；慈宁宫任务视图每帧只建一次、伪装电子屏按变化重画；重型素材护栏内容指纹缓存与跨 worker 单飞（热跑 `pnpm check` 约 11.6 s）。玩法数值、剧情、地图与美术资源未变。

- 版本递增提交 `3ff083d`（versionName **0.1.102** / versionCode **103**）。`pnpm check` 通过：244 文件 / 2571 用例；`pnpm android:release` 成功：377 模块，主脚本 `index-Cw4sd8QC.js` 2,849.00 kB（gzip 811.36 kB）。
- 产物：`dist/android/assassins-vs-miners-0.1.102.apk`，**97,846,156 字节**，SHA-256 `52f365ea7de1ba36c57db7afca078a0d4f5b18ee6876557df003a20a278c5c66`。
- `aapt dump badging`：`com.universest.avm` / versionCode **103** / versionName **0.1.102** / minSdk 21 / target 36；`apksigner` v1/v2 均 true，单一签名 `CN=Universest`，证书 SHA-256 与 `docs/ANDROID.md` 一致。APK 共 902 条目；`assets/www/` 421 个文件（除 `cordova.js`）与 `cordova/www` 逐文件一致，私密文件扫描 0 命中。
- 浏览器回归（DEV，390×844、DPR 2、真实 CDP 键鼠）：20/20 通过，console error 0、未捕获异常 0；覆盖慈宁宫加载/地图开关/真实 W 键移动/白雾重画/任务视图去重、寝室非零原点加载、御膳房传送后真实 `updateVision` 重新探索（310→353）与战斗 mid 舞台加载。证据 `.evidence/opt-review/browser-verify.json`、`browser-*.png`。
- Android 36 模拟器（AVD `pmvvm_api36`，Android 16）：卸载旧包后安装成功；冷启动标题页显示 **v0.1.102**；从「测试」入口进入「第一章 · 皇城首区 慈宁宫」并载入成功（pid 7074 存活）；过滤应用致命/未捕获/控制台错误 0 行。仅做标题、测试菜单与慈宁宫载入冒烟，未在模拟器重走完整路线。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.102-20261220-0030-全量审查优化.apk` 上传成功（97,846,156 字节），回读下载 SHA-256 与本地一致、`cmp` 逐字节一致；核实后删除旧 0.1.101 APK，目录保留 0.1.102 APK、御膳房流程 MP4 与老麦八方向 ZIP。
- 发版取证 `.evidence/release-0.1.102/`（`check-final.log`、`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`cloud-*`、`adb-*`、`android-*.png`）。

## 0.1.103 发版（2026-12-20 · 邮件 258–260：慈宁宫立物、探索攻击共用与战斗攻击帧）

处理 2026-12-20 上午的三封邮件（uid 258/259/260）以及用户随后要求的「探索攻击表现抽公共控制器」。三封回信均已带截图/GIF 发出，水位推进到 `2026-12-20T08:45:58+08:00`。分项提交：

- `1dbfc1a` 邮件 258：删除慈宁宫 4 处石碑立物与发布资源、原格改可走、分区改「西廊 / 东廊」；牡丹三张切片整体等比缩到 0.55（单朵花头为主角头宽的 0.55–0.76）、5c/5d 摆花加密并修 5d 残留 `by1` 把花堆向北墙的旧 bug。见本文件 §7。
- `6b13ad0` 邮件 259：删除东院白石栏/望柱（rail/post）立物与资源，原 8 格改可走；西院绿篱保留。
- `957b6cf` 邮件 260-A：新增 `src/world/explore-attack-controller.ts` + `explore-attack-plan.ts`，御膳房与慈宁宫共用脚底环、锁定角标、`◆ 目标名 · 状态` 徽标、冲刺 + `CH01_Q_BACKSTAB` 8 帧刺击（命中帧 3）+ 命中特效；慈宁宫偷袭/普通攻击都会先播角色动作再结算。审计见 `docs/EXPLORE-ATTACK-REUSE.md`。
- `f0d5434` 邮件 260-B：太监 `eunuch.sweep` / `eunuch.oil`、金吾卫 `guard.sweep` / `guard.oil` 四条左向 10 帧 × 400×400 攻击条（frameMs 55，hitFrame 4/4/4/6，originX 0.61053/0.66998/0.51398/0.4527），登记进 `battle.kitchen`，按 `enemyAttackStripFor(art, skillId)` 公共查表，缺失仍程序化兜底；删除北池两态树倒影与红绸倒影（tree.north、CINING_MAP_NORTH_REFLECTION、两张 reflection-north 贴图、运行期绘制），南池倒影字节不变；四狮谜的文字提示/音效/北拱门反馈保留。素材记录见 `docs/ASSET-CREDITS.md` §15.6.1 / §39。
- 版本递增提交 `ff5e66c`（versionName **0.1.103** / versionCode **104**）。

验证与产物：

- `pnpm check` 退出码 0：**246 文件 / 2604 用例 / 408 资源键与 URL**，`assets:pass` 通过（`assets:pass` 行输出为可走格 509 / 1782）。
- 浏览器取证（390×844、DPR2、真 Chromium、`hud=0`）：`.evidence/email/258/`、`259/`、`260-a/`、`260-b/`；含石碑/白栏前后对照、花头与主角头宽实测、两场景锁定反馈对照、偷袭/普通攻击逐帧 GIF、四技能实机逐帧条、北池前后对照。console 0 error；预览 localStorage 未写入进度。
- `pnpm android:release` 退出码 0：379 模块；主脚本 `dist/assets/index-DzOzDnKr.js` 2,852.32 kB（gzip 811.98 kB）。产物 `dist/android/assassins-vs-miners-0.1.103.apk`，**98,384,609 字节**，SHA-256 `ee261f43c3e052b48a085f326733edcc79a2278ffb0ae25ac0eb1dc3dd9ebedf`。
- `aapt dump badging`：`com.universest.avm` / versionCode **104** / versionName **0.1.103** / minSdk 21 / target 36。`apksigner` 退出码 0；V2 Signer 证书 `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.103-20261220-1005-慈宁宫立物与攻击动画.apk` 上传成功（93.8 MB）；回读下载 98,384,609 字节、SHA-256 与本地一致、`cmp` 逐字节一致。核实后删除旧 `刺客大战矿工-Android-v0.1.102-20261220-0030-全量审查优化.apk`，目录保留 0.1.103 APK、御膳房流程 MP4 与老麦八方向 ZIP。
- 发版取证 `.evidence/release-0.1.103/`（`check-final.log`、`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`cloud-ls.txt`、`cloud-readback.txt`）。
- 本轮只做了真 Chromium 竖屏预览与 APK 构建/签名核验；未做实体手机验收。

## 2026-12-20 邮件 262 调整（慈宁宫去雾气噪声 · 测试窗口宫苑 BGM）

- 邮件 uid=262 原文两行：「慈宁宫的bgm在首页测试窗口看不到，加进去。后续加新bgm一律在这里添加。」「慈宁宫的雾气噪声去掉。」
- 音频：`CiningGarden` 不再启动/停止合成环境床（`ciningSfx.startAmbience/stopAmbience`），上方 C6 验收表里「庭院环境声」一项按此作废；机关短音（石榫/铜铃/接水）与 BGM `ch01Outdoor` 保留。口径见 `docs/AUDIO-BGM.md` §3.0.5、`docs/CINING-IMPLEMENTATION.md`「262」。
- 测试入口：音乐区从固定 3/5 行内滚窗改为 2 列全量展示（390×844 首屏可见并点播《梁上君子 · 变调》），新 BGM 只登记 `BGM_TRACKS` 自动出现；口径见 `docs/STAGE-PREVIEW.md` §13。

## 0.1.104 发版（2026-12-20 · 邮件 261–263：花坛土纹、测试窗口 BGM 与慈宁宫环境噪声、探索开箱音效与获得物品动画）

处理 2026-12-20 中午的三封邮件（uid 261/262/263），三封回信均已带截图发出，水位推进到 `2026-12-20T11:43:41+08:00`。分项提交：

- `a22e5de` 邮件 261：慈宁宫 14 块花坛/花池/树池土面由纯色平涂改为 `tools/cining_soil.py`（Pillow + numpy，固定种子）生成的写实土纹并铺进 `tools/compose-cining-map.py`，旧的深绿实心椭圆植被影改为柔和模糊影；8 张地形底图与缩略图重生成，碰撞/石沿/花位未动。护栏 `test/cining-soil-texture.test.ts`。
- `ecef831` 邮件 262：标题页「测试入口」音乐区去掉固定 3/5 行窄滚动窗，改为两列全量展示 `BGM_TRACKS` 全部 12 首（390×844 直接可见并点播慈宁宫 `ch01Outdoor`）；新增 BGM 只登记曲目表即自动出现。`CiningGarden` 不再启动合成风声/树叶环境床，BGM 与机关短音保留。
- `fa7f7b7` 邮件 263：`ChestView.playOpen()` 统一触发新做的开箱合成音（御膳房/慈宁宫共用，减弱动效仍响、静音仍静音）；石狮转动音本已接线但仅低频（手机听不见），补中高频石磨/清响/砂砾层并提高音量；探索开箱、地面掉落与战利品领取统一改用寝室同款 `DormPickup` 动画（经 `src/ui/explore-pickup.ts` 适配屏幕层与 `sync`），旧 `src/ui/chest-reward-fx.ts` 移除。
- 本提交含版本递增（versionName **0.1.104** / versionCode **105**）与发版记录。

验证与产物：

- `pnpm check` 退出码 0：**248 测试文件 / 2626 用例**全过，`assets:check` 408 key / 408 URL 通过，`assets:pass` 通过（可走格 509 / 1782）。
- 浏览器取证（真 Chromium、390×844 触屏/桌面等）：`.evidence/email/261/`（改前改后各 14 机位 + 对照板）、`262/`（测试窗口 12 首全显与点播慈宁宫曲、320–1200 多尺寸）、`263/`（两关开箱关键帧、石狮转动帧、`__avmCiningSfx` 触发与峰值记录、0 console error、预览不写存档）。
- `pnpm android:release` 退出码 0：379 模块；主脚本 `dist/assets/index-CL8jv_MJ.js` 2,852.35 kB（gzip 812.23 kB）。产物 `dist/android/assassins-vs-miners-0.1.104.apk`，**98,438,595 字节**，SHA-256 `02f48e5a92eca96ddb84ff578fa1460e3d77251dee3d548ccb8b2ca60483306b`。
- `aapt dump badging`：`com.universest.avm` / versionCode **105** / versionName **0.1.104** / minSdk 21 / target 36。`apksigner` 退出码 0；V2 Signer 证书 `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.104-20261220-1312-花坛纹理、BGM试听与探索开箱音效.apk` 上传成功；远端 stat 98,438,595 字节；回读下载（`/tmp/avm-0.1.104-readback2.apk`）SHA-256 与本地一致、`cmp` 逐字节一致。核实后删除旧 0.1.103 APK，目录保留 0.1.104 APK、御膳房流程 MP4 与老麦八方向 ZIP。
- 发版取证 `.evidence/release-0.1.104/`（`check-final.log`、`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`cloud-readback.txt`）。
- 本轮只做真 Chromium 竖屏预览与 APK 构建/签名核验；未做实体手机听感/实机验收。

## 2026-12-20 后续：掌花太监记号与 30 秒重刷

- 需求原话：「慈宁宫的掌花太监身上有特殊的方便辨认的标记。并且，消失30秒后会重新刷出来。」
- 改动与机制见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md) 末节。要点：记号改为帽檐右侧一枚缺右上角一瓣的亮金花（旧腰侧小圆点既没真缺瓣，又被落花砖南侧海棠树冠挡住），几何与缺口角度和花门铜镜共用 `src/map/core/cining-role-marker.ts`，伪装替身冒充掌花太监时也挂同一枚；被清除后 30 秒（只在世界推进时计时，读档/战斗返场保留剩余时间，冒充他时等伪装结束再刷）自动回巡逻起点重新刷出。
- 自动化：`pnpm check` exit 0（typecheck + 250 文件 / 2654 用例 + 409 资源键 + 通行格 509/1782）；`pnpm build` exit 0。新增护栏 `test/cining-role-marker.test.ts` 及 rules / save-state / enemies-wiring 用例。
- 实机（真 Chromium 390×844 CSS / DPR 2 / 触屏 / 预览，不写 localStorage）：`report.json` 全过、console 0 error。第一轮从 (8,51) 背刺 → 649ms 收势后 `cleared=['flower']`、时钟 29945.66、`disguiseId='flower'`；开地图 1.3s 时钟完全不动，关地图继续；30.87s 墙钟（含暂停 1.44s）后回到 (8,50) 附近朝西开始原巡逻，`cleared=[]`、时钟 -1、提示「掌花太监又出现在了西花院。」、重映不可用；第二轮在 (5,50) 背后再背刺，同样约 30s 后回场。证据 `.evidence/cining-flower-respawn/report.json`、脚本 `.evidence/scripts/verify-cining-flower-respawn-2026-12-20.mjs`，成品四格图 [evidence-board.png](images/cining-flower-marker/evidence-board.png)。
- 边界：未重打 APK、未做实体手机验收；未覆盖「到点时玩家正在冒充掌花太监」的实机等待（规则/源码护栏覆盖：时钟停在 0，伪装结束后再刷）。

## 0.1.105 发版（2026-12-20 · 偷袭按钮提示特效、掌花太监缺瓣金花与 30 秒重刷）

纳入 0.1.104 之后的两项功能提交：`8a79380`（攻击键变偷袭时加提示音、阴影与霓虹流光）与 `6b512da`（掌花太监帽上缺瓣金花与消失 30 秒后重刷）。功能验收见 `docs/CH01-ACCEPTANCE.md` §64 与本文件上一节。

- 版本递增提交 `b058c06`（versionName **0.1.105** / versionCode **106**）。
- `pnpm check` 退出码 0：**250 测试文件 / 2654 用例**全过，`assets:check` 409 key / 409 URL 通过，`assets:pass` 通过（可走格 509 / 1782）。
- `pnpm android:release` 退出码 0：385 模块；主脚本 `dist/assets/index-BZ9uU-1o.js` 2,861.76 kB（gzip 816.33 kB）。产物 `dist/android/assassins-vs-miners-0.1.105.apk`，**98,452,297 字节**，SHA-256 `7d654cca2d3326eb71f2ffe57fe568387e36bfdded85a747efb770e50ab92051`。
- `aapt dump badging`：`com.universest.avm` / versionCode **106** / versionName **0.1.105** / minSdk 21 / target 36。`apksigner verify -v --print-certs` 退出码 0，v1、v2 均 true；签名者 `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`。
- APK 内容：902 个条目、`assets/www/` 422 条；除 Cordova 构建期注入的 `cordova.js` 与未打入的 `.DS_Store` 外，与 `cordova/www` 逐文件 SHA-256 一致（0 差异）；新增提示音 `assets/audio/sfx/ui_opportunity.mp3` 在包内；私密文件扫描 0 命中。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.105-20261220-1504-偷袭按钮特效与掌花太监重刷.apk` 上传成功；远端 stat 98,452,297 字节；回读下载（`/tmp/avm-0.1.105-readback.apk`）SHA-256 与本地一致、`cmp` 逐字节一致。核实后删除云端旧 0.1.104 APK，目录保留 0.1.105 APK、御膳房流程 MP4 与老麦八方向 ZIP。
- 发版取证 `.evidence/release-0.1.105/`（`check-final.log`、`android-release.log`、`aapt-badging.txt`、`apksigner.txt`、`apk-sha256.txt`、`cloud-stat.txt`、`cloud-readback.txt`、`cloud-ls.txt`）。
- 本轮只做全量检查、APK 构建/签名/内容核验与云端回读；未做实体手机安装或操作验收。

## 2026-12-20 宝箱位置重排（墙角优先 · 全图分散）

- 用户原话：「慈宁宫宝箱位置调整一下：1. 尽量在墙角等地方。2. 散开一些，别有的地方三四个，有的地方一个没有。」
- 改前：20 箱按宏观 5 区 1/4/5/5/5 摆放（南夹道 1、南岸/中轴 4、西花院 5、东石院 5、北院 5）。按 `CINING_ZONES` 13 个可放箱分区统计只有 7 个分区有箱，断桥池/石堤、石花桥座、铜铃桥座、四狮水庭、北夹道、殿后夹道 6 区为 0；另有 1 箱 (`20`,`[25,16]`) 在北拱门南门道、不在分区表内。最近两箱 `[24,49]` 与 `[22,50]` 仅隔 2.24 格，西花院东北角与东石院东北角各有 3 箱扎堆。
- 改后：仅重排 `CINING_CHESTS` 的 `at`，20 个稳定 ID 与 `chips` 对应不变（总碎屑 29 不变）；覆盖除 `exit` 外全部 13 个分区、每区 1–3 箱、任意两箱直线距离至少 6 格（实测最小 6.32 格）、20/20 箱至少两面正交邻格为 `#`/`o`/`=`（墙角/水边/门边）。分阶段可达：开局 9 箱（01–07、09–10）→ 两门各开 +08/11（11 箱）→ 双闩开 +12–16（16 箱）→ 北拱门开 +17–20（20 箱）。

| 分区 | 数量 | 宝箱与位置 |
| --- | ---: | --- |
| 南夹道 | 3 | 01 西北角 (8,60) / 02 东南角 (40,69) / 03 西南角 (8,69) |
| 南岸三岔 | 1 | 04 西北角 (18,48)，贴墙临水 |
| 石堤（断桥池） | 1 | 05 北端东角 (25,39)，临水靠双闩门 |
| 西花院 | 2 | 06 西北角 (4,48) / 07 东南角 (15,57) |
| 西桥座 | 1 | 08 室内西北角 (11,41) |
| 东石院 | 2 | 09 东北角 (43,48) / 10 西南角 (33,57) |
| 东桥座 | 1 | 11 室内东北角 (37,41) |
| 南露台 | 2 | 12 西南角 (4,35) / 13 东南角 (43,35) |
| 西廊 | 1 | 14 西北角 (4,17) |
| 东廊 | 1 | 15 东北角 (43,17) |
| 四狮水庭 | 1 | 16 东北角 (31,17) |
| 北夹道 | 2 | 17 西室西北角 (14,11) / 18 东室东北角 (34,11) |
| 殿后夹道 | 2 | 19 西端壁龛角 (8,4) / 20 东南角 (40,9) |
| 往坤宁宫 `exit` | 0 | 出口不塞宝箱 |

- 改动文件：`src/map/rooms/ch01-cining.ts`（20 个 `at` 与注释）、`src/world/cining-chests.ts`（构造器加仅测试用的可选箱子列表注入，用于「多箱同时候选取最近」）、`test/cining-map.test.ts`、`test/cining-chest-world.test.ts`、`docs/CINING-MAP-C1.md`、`docs/PLAN-CINING-PALACE.md`、本文件与 `docs/images/cining-chests/before-after-overview.png`。碰撞、地形、机关、巡逻、奖励与资源均未改。
- 护栏：`test/cining-map.test.ts` 固化新坐标表、13 区全覆盖 / 每区 1–3 箱 / 任意两箱 ≥6 格 / 每箱 ≥2 面贴墙水门，以及按门 → 双闩 → 北拱门的分阶段可达；时空 BFS（避开全部实时视锥）与点位互不踩格照旧覆盖全部 20 箱。`test/cining-chest-world.test.ts` 用相邻合成箱继续覆盖近者优先。
- 验证与证据：`pnpm check` exit 0（typecheck + 250 文件 / 2654 用例，assets:check/assets:pass 全过）；新旧对照全图 [before-after-overview.png](images/cining-chests/before-after-overview.png)（脚本 `.evidence/cining-chests-rework/render-overview.py` 从真值生成，日志 `.evidence/cining-chests-rework-check.log`，均只作验收证据）。本轮未重打 APK、未做实体手机验收。

## 0.1.106 发版（2026-12-20 · 桥端拉直贴合、断桥池倒影换 24 帧游动锦鲤）

纳入 0.1.105 之后的视觉改动：`f558047`（桥与桥座生成物调色：降饱和 / 压高光 / 略偏冷白，实机桥面受光区 lum 0.80→0.68、sat 0.24→0.16）；`d70886f`（① `straighten_ends()` 把桥左右端拉直成垂直边，桥图 1344×576 整格贴合池岸；② 南池 `reflection.webp` 整套删除，断桥池换 8 条 24 帧游动锦鲤：4 张 3072×176 sprite strip，Seedream 静图 + 4 段 MiniMax-H3 5s 游动序列 → 24 帧绿幕抠像 → 统一缩放拼条，运行期 `prepareKoiFrames` / `CINING_KOI_ANIM` 帧动画 + 水带轨迹）。详见 `docs/CINING-VISUAL-REVIEW.md` §11.8 / §12、`docs/ASSET-CREDITS.md` §42–43。

- 版本递增提交 `1905de8`（versionName **0.1.106** / versionCode **107**）。
- `pnpm check` 退出码 0：**252 测试文件 / 2672 用例**全过，`assets:check` 415 key / 415 URL 通过，`assets:pass` 通过（可走格 509 / 1782）。
- `pnpm android:release` 退出码 0：主脚本 `dist/assets/index-DH3rt-Xc.js` 2,863.77 kB（gzip 817.23 kB）。产物 `dist/android/assassins-vs-miners-0.1.106.apk`，**99,313,150 字节**，SHA-256 `b1afc0f8d1a7a2b0ff01a950e2cf357ff0f569dee5ca0f879418246edce4f6ab`。
- `aapt dump badging`：`com.universest.avm` / versionCode **107** / versionName **0.1.106** / minSdk 21 / target 36。`apksigner verify -v --print-certs` 退出码 0，v1、v2 均 true；签名者 `CN=Universest, OU=Games, O=Universest, L=Shanghai, ST=Shanghai, C=CN`，证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`。
- APK 内容：908 个条目；`assets/www/assets/img/map/ch01/cining/koi/koi-swim-0..3.webp`（162,680 / 152,512 / 167,796 / 138,266 B）与 `puzzle/bridge.webp` 168,744 B 均在包内；`koi-swim-0.webp` 解包 SHA-256 与入库一致（`fe9987a830755a095088…`）；包内无 `reflection.webp`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.106-20261220-1639-桥端贴合与断桥池锦鲤游动.apk` 上传成功；远端 stat 99,313,150 字节；回读下载（`/tmp/avm-readback-0.1.106/`）SHA-256 与本地一致、`cmp` 逐字节一致。核实后删除云端旧 0.1.105 APK，目录保留 0.1.106 APK、御膳房流程 MP4 与老麦八方向 ZIP。
- 汇报邮件：已发 `kuangthree@qq.com`（messageId `<fd018161-7a75-4558-1abc-a9c319c48ace@qq.com>`），主题「慈宁宫：桥端拉直贴合 + 断桥池倒影改 24 帧游动锦鲤（含截图）」，附 4 张截图（board-pond-before-after.jpg / koi-contact.jpg / board-bridge-before-after.jpg / join-after.jpg）。
- 发版取证 `.evidence/release-0.1.106/`（check-final.log、android-release.log、aapt-badging.txt、apksigner.txt、apk-sha256.txt、cloud-stat.txt、cloud-readback.txt、cloud-ls.txt、apk-content-koi.txt）。
- 本轮只做全量检查、APK 构建 / 签名 / 内容核验与云端回读；未做实体手机安装或操作验收。

## 邮件 267 慈宁宫半桥栏杆碰撞与可行走带（2026-12-20）

- 需求原话（uid=267）：「修改主角在桥上可行走的区域判定，让主角的脚不能站在桥两边的栏杆上。」
- 改动：新增纯几何 `src/map/core/cining-bridge-geometry.ts` 作为两座半桥贴图矩形/栏杆禁区/脚底安全带的唯一真值（bridge.webp 1344×576、7×3 格 2×，上栏底沿源图 y=138、下栏顶沿 y=444 → 设计桥面 y 69–222px）；`RoomDef.footBlockers` + `canStandAt()` 做脚盒（66×24 + padding 6）AABB 拦截；`ciningRoom(state)` 仅对已升起且门开的桥注入 2 条石栏禁区（双开 4 条）；`CiningBridgeVisual` 读同一几何摆放。两桥一致，脚底安全带 y∈[4131,4248]（row 43 中心 4176）。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「267」节与 [CINING-MAP-C1.md](CINING-MAP-C1.md) §3/§4。
- 护栏：新增 `test/cining-bridge-walkband.test.ts`（12 条）与 `tools/check-cining-bridge-band.py` 像素实测互校；覆盖桥中可行、上下栏杆被挡并钳位、两桥都生效、未升桥/门未开仍为水 o 不可走、其它地图/桥外地面不受影响、真实过桥路线、美术与碰撞同源。
- 自动化：`pnpm typecheck` exit 0；`pnpm check` exit 0（主 vitest 277 文件 / 2824 用例，vendor 四包 281/314/426/404，`assets:check` 415 key/URL，`assets:pass` 可走格 509/1782），日志 `.evidence/email/267/check.log`。
- 实机（真 Chromium 390×844 CSS / DPR 2 / 触屏 / 预览，新端口 5201，不写 localStorage）：`.evidence/email/267/report.json` `ok=true`、console 0 error。西桥座→桥中央 `(1862.97,4176)`；按住上/下分别停在 `y=4134.33`/`4246.84`（西桥）与 `4132.25`/`4246.83`（东桥），脚盒上下沿分别不越过栏杆内沿 4101/4254；真键盘一路向右 71 个采样点从西桥座 `x=1488` 走到东桥座 col37 `x=3608.75`，全程 y=4176 经过两桥中央与池心台；未升桥从西桥座被挡在 `x=1496.34 col15`，升桥后同位置可走到 `x=1746.32 col18`。
- 截图（390×844，780×1688 px）：`.evidence/email/267/01-west-bridge-center-390x844.png`、`02-west-bridge-top-rail-blocked-390x844.png`、`03-west-bridge-bottom-rail-blocked-390x844.png`、`04-east-bridge-center-390x844.png`、`05-east-bridge-top-rail-blocked-390x844.png`、`06-east-bridge-bottom-rail-blocked-390x844.png`、`07-crossed-west-to-east-seat-390x844.png`、`08-west-bridge-lowered-blocked-390x844.png`、`09-west-bridge-raised-walkable-390x844.png`。
- 遗留：旧档恰停在 row42/44 栏杆带时按既有 blocked 兜底回 `[24,70]`；未重打 APK、未做实体手机验收。（敌人也受桥栏约束的追加记录见本节末「2026-12-21 追加」。）

### 追加：敌人也需要约束（2026-12-21，uid=267 用户原话「267：敌人也需要约束。」）

- 改动：`src/map/player-foot.ts` 新增统一敌人脚盒 `CINING_ENEMY_FOOT = ENEMY_FOOT = {66,24,padding6}`（与主角同尺寸，半桥安全带同为 y∈[4131,4248]）；`src/map/core/room.ts` 抽出 `blockerAtPoint()` 供主角 `canStandAt()` 与敌人移动共用；新增 `src/map/core/enemy-motion.ts`（`enemyWaypoint` / `enemyCanOccupy` / `enemyTileOpen` / `slideAroundFootBlockers` / `nextEnemyWalkTile`），`PatrolUnit`、`CiningEchoWalker` 全部接上；`src/world/cining-enemies.ts` 3 处 `new PatrolUnit(..., CINING_ENEMY_FOOT)`（rebuildLive/reconcileLive/respawnFlower）与 `new CiningEchoWalker(..., { foot: CINING_ENEMY_FOOT })` 全部显式传同一脚盒。覆盖入口：巡逻、追击（含 `provoke()` 助战/挑衅）、搜寻、回岗 `advanceWalk`（BFS 只把放得下脚盒的格当节点，row42/44 桥格绕开、row43 安全带可过）、`CiningEchoWalker` 重映影。现有 9 个巡逻路点/整段/生成位置均不在栏杆带；非桥面路径和无 `footBlockers` 地图逐帧不变。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「267」节敌人小节与 [CINING-MAP-C1.md](CINING-MAP-C1.md) §3/§6。
- 护栏：新增 `test/cining-bridge-walkband-enemies.test.ts`（16 条，覆盖巡逻/追击/`provoke`/搜寻/回岗/echo 的栏杆阻挡与安全带过桥、9 巡逻配置、非桥面与其它地图不变、主角不回归、源码级共用同一约束真值且不复制常数、全部构造点显式传 `CINING_ENEMY_FOOT`）；更新 `test/cining-enemies-wiring.test.ts` 的 2 条源码断言补上 `CINING_ENEMY_FOOT` 参数。
- 自动化：`pnpm typecheck` exit 0；相关 vitest 6 文件 / 122 用例全过；完整 `pnpm check` exit 0（主 vitest **280 文件 / 2877 用例**，vendor 四包 281/314/426/404，`assets:check` 419 key/URL，`assets:pass` 可走格 509/1782），日志 `.evidence/email/267/check-enemies.log`。
- 实机（真 Chromium 390×844 CSS / DPR 2 / 触屏 / 预览，新端口 5209，不写 localStorage）：脚本 `.evidence/email/267/verify-mail-267-enemies.mjs`，报告 `.evidence/email/267/report-enemies.json`，`ok=true`、console 0 error。金吾卫 `guard.east` 从西桥座 `(1488,4176)` 追击跨两桥：60 个采样全程 y=4176 不压栏杆，西桥截图 `x=1821.45`、东桥截图 `x=2767.46`、终点东桥座 `x=3224.13`，全程 `phase=chase / reveal=full`；太监·幻影 `east.patrol` 追 row42 玩家被上栏挡在 `(1720.44,4137.65)`（脚盒上沿 4107.65 ≥ 4101），再沿 row43 跨两桥 61 个采样全程 y=4176，西桥 `x=1807.75`、东桥 `x=2768.78`、终点 `x=3228.10`；最终 9 只存活敌人均不压栏杆。
- 截图（390×844，780×1688 px）：`.evidence/email/267/guard-west-bridge-center-390x844.png`、`guard-east-bridge-center-390x844.png`、`eunuch-blocked-at-top-rail-390x844.png`、`eunuch-west-bridge-center-390x844.png`、`eunuch-east-bridge-center-390x844.png`；对照板 `board-enemies.jpg`。
- 遗留：旧档恰停在 row42/44 栏杆带时仍按既有 blocked 兜底回 `[24,70]`；敌人仅增加脚盒栏杆禁区，未改原有 tile 级墙体/水格寻路能力；未重打 APK、未做实体手机验收。

## 邮件 269 慈宁宫已探索白雾再减半（2026-12-20）

- 需求原话（uid=269）：「慈宁宫已探索地区的白雾alpha再减少一半。」无截图；口径为旧 0.26 减半到 0.13。
- 改动：唯一真值 `src/world/cining-fog.ts` 的 `CINING_FOG.exploredAlpha` 0.26 → 0.13，未知 1 / 当前 0 不变；`ciningFogAlpha()`、探索遮罩与羽化带 `1 - exploredAlpha`、立物/红绸/石狮淡出 `1 - ciningFogAlpha()` 全由该真值派生；268 荷叶层随白雾统一罩住，层序未改。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「269」节。
- 护栏：`test/cining-fog.test.ts` 锁未知 1 / 已探索 0.13 / 当前 0 与两处 `1 - CINING_FOG.exploredAlpha`；`test/cining-garden-reveal.test.ts` 锁立物三态 0 / 0.87 / 1。
- 自动化：`pnpm typecheck` exit 0；相关 vitest 7 文件 / 70 用例；完整 `pnpm check` exit 0（主测试 **278 文件 / 2840 用例**，vendor 13/281、11/314、28/426、18/404，419 资源 key/URL，可走格 509/1782），日志 `.evidence/email/269/check.log`。
- 实机：真 Chromium 390×844 CSS / DPR 2 / 触屏，独立 dev server 新端口 **5204**，改前/后同状态三机位，脚本 `.evidence/email/269/verify-mail-269.mjs`，报告 `report.json` / `pixel-evidence.json` / `board-before-after.jpg`；`ok=true`、console 0 error、预览不写存档三槽与进度键。白雾画布格心 α：南门 [24,62] 66→33、北池石狮旁 [20,22] 66→33、西桥南池 [19,47] 66→33（0.259→0.129）；未知 [22,58]/[17,25] 255→255；当前内圈 [24,66]/[20,26]/[19,43] 0→0；成图已探索探针亮度分别下降 17.26 / 13.83 / 14.07，未知与当前地面 Δ0。268 层序（鱼 102 < 水面 102.2 < 荷叶 102.4 < 桥 103 < 白雾 500 < 芦苇/角色）前后一致。
- 截图（390×844 CSS，780×1688 px）：`.evidence/email/269/after/south-gate-right-390x844.png`、`north-lion-right-390x844.png`、`pond-bridge-up-390x844.png` 及 `before/` 同名基线；对照板 `board-before-after.jpg`。
- 遗留：未提交/推送、未发信、未重打 APK、未做实体手机验收；仅白雾真值及测试/文档变动，268 水域逻辑未动。

## 邮件 270 慈宁宫所有同款石灯显示宽高减半（2026-12-20）

- 需求原话（uid=270）：「这个灯以及所有一样的灯，宽高都调整到原本的一半。」截图 `.evidence/email/270/img0.jpg`（南露台东侧 col38 两座同款灯明显大于主角）。
- 改动：`tools/compose-cining-map.py` 新增唯一真值 `STANDEE_DISPLAY_FACTOR = { "lantern": 0.5 }`；8 座石灯显示尺寸 **164×280 → 82×140 设计 px**（宽高各 0.5×），alpha 探针按半尺寸重算为锚定格 3 格（0.533/0.12/0.053），底图根脚接触影同比减半（rx 13 / ry 5 / 偏移 +2）；素材 `lantern.webp` 不重切仍 82×140（运行时 1× 源图）。x/y 锚点、col/row 锚定格、按 y 的深度（1390/1778/1865/1278/1278/1778/1865/1403）全部不变；石灯仍不是碰撞体，8 个 `o` 格通行不变。重生成只改 `cining-map.gen.ts` 8 条石灯行/注释、`terrain-2/3/6/7.webp` 与 `catalog.gen.json` 字节。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「270」节与 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §14。
- 护栏：`test/cining-visual-coherence.test.ts` +4 条（8 座 82×140/锚点深度逐项不变、探针 3 格、o 格与立物对应非碰撞、生成器倍率/接触影/素材 82×140）；`test/cining-garden-layers.test.ts` +1 条（运行时 8 座 displayW/H、深度、白雾三态 alpha 0/0.87/1）。
- 自动化：`pnpm typecheck` exit 0；相关 vitest 8 文件 / 109 用例；完整 `pnpm check` exit 0（主测试 **278 文件 / 2845 用例**，vendor 281/314/426/404，419 资源 key/URL，可走格 509/1782），日志 `.evidence/email/270/check.log`。
- 实机：真 Chromium 390×844 CSS / DPR 2 / 触屏，独立 dev server 新端口 5205，改前/后同机位同状态；脚本 `.evidence/email/270/verify-mail-270.mjs`，`report.json` `ok=true`、console 0 error、预览不写存档/进度。运行期调试快照 8 张石灯 Image 全部 164×280→82×140，x/y/depth 不变；白雾可见 alpha1 / 已探索 alpha0.87 / 未知 alpha0 隐藏无剪影；`reduced` 下鱼与红绸静止、石灯正常。
- 截图与对照板（`.evidence/email/270/`）：`after/east-pair-north-390x844.png`（用户截图位置两座灯）、`after/east-pair-east-390x844.png`、`after/west-pair-north-390x844.png`、`after/overview-all-8-390x844.png`（8 座总览）等 8 张改后 + `before/` 同名基线；`board-before-after.jpg`、`board-overview-all-8.jpg`、`board-fog-reduced.jpg`、`board-user-ref-vs-after.jpg`。
- 遗留：未提交/推送、未发邮件、未重打 APK、未做实体手机验收；仅石灯显示尺寸/元数据/探针/底图投影/资源目录与测试/文档变动。

## 邮件 271 慈宁宫地图面板改用完整贴图预览（2026-12-21）

- 需求原话（uid=271）：「慈宁宫的地图看起来跟御膳房不一样，不是御膳房这种带完整贴图的。是否没有复用逻辑？是的话请复用。」截图 `.evidence/email/271/img0.jpg`（米黄示意格）对照 `img1.jpg`（御膳房暗色完整贴图）。核实确为两套独立实现；本次抽出公共 `area-map-model.ts` / `area-map-draw.ts` / `area-map.ts`，御膳房与慈宁宫都调同一 `AreaMapController.open()` + `drawAreaMap()`，慈宁宫 `cining-map.ts` 只剩 8 块地形贴图/分区/标记/朝向的数据适配，不再有第二份画布或打开逻辑。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「271」节、[CINING-MAP-C1.md](CINING-MAP-C1.md) §7。
- 表现：慈宁宫 `CINING_MAP_TILE` 11→12 → 预览画布 576×864，8 块 1152×864 地形贴图（`CINING_ASSET_KEYS.map.terrain` + `CINING_MAP_BLOCKS` 格坐标）逐块拼成整图；未探索格整格 `#05060a` + 极淡网格 0.06；已探索显示完整贴图；去过的分区才标米黄暗底名（14 区）；保留门/桥/四狮/出口 marker（暖金开 / 冷灰关 + 形状区分 + 暗描边）与玩家朝向扇形，玩家金点 + 外环同御膳房；外框/标题「慈宁宫 · 地图」/提示「深色 = 还没去过」「点任意处关闭」/夜色遮罩 `0x05060a,0.88`/`SCREEN_LAYERS.stamp+2`(7042)/160ms 防误触/任意处或返回键关闭/暂停世界全部与御膳房共用同一实现。
- 护栏：新增 `test/area-map.test.ts`（14 条：布局与御膳房旧坐标逐项对齐、慈宁宫 390×844 不溢出、假 canvas 逐条绘制断言、8 块拼图矩形、marker 形状/配色、适配器全字段、两场景源码级不复制）；更新 `test/cining-scene.test.ts`、`test/cining-map-cache.test.ts`、`test/kitchen-encounter-lifecycle.test.ts`、`test/cining-scene-quests.test.ts`；`test/cining-map.test.ts` 28 条保持通过。
- 自动化：`pnpm typecheck` exit 0；相关 vitest 8 文件 / 154 用例；完整 `pnpm check` exit 0（主测试 **279 文件 / 2858 用例**，vendor 13/281、11/314、28/426、18/404，`assets:check` 419 key/URL，`assets:pass` 可走格 509/1782），日志 `.evidence/email/271/{typecheck,vitest-related,check}.log`。资源未增改，无需 `assets:scan`。
- 实机：真 Chromium 390×844 CSS / DPR 2 / 触屏，独立 dev server 新端口 **5206**，改前旧代码基线在独立临时副本端口 5207 采集；脚本 `.evidence/email/271/verify-mail-271.mjs before|after`，`report.json` `ok=true`、15 项 checks 全 true、console 0 error、预览不写存档/进度。慈宁宫部分探索：未探索黑格 `2739/2739` 纯 `#05060a`（另有 40 个未探索格被已去分区标题/玩家点覆盖另计）、已探索 `635/677` 与独立拼图逐像素吻合、6 个去过分区有标题 / 8 个未去分区 0 亮像素、玩家金点+外环+朝北扇形通过；全探索：`3335/3456` 吻合、14 分区全标、整张彩色贴图；御膳房 384×768 面板结构与改前逐项相同、截图 `beforeAfterPixelDiff = 0`，与改代码前原始旧截图中央面板裁剪逐像素最大差 0。交互两关实测：160ms 防误触、W 按住不动（暂停，慈宁宫巡逻敌人也不动）、真实点击任意处关闭、Escape 返回键关闭、关闭后恢复移动、御膳房操作条/摇杆恢复、预览 localStorage 不变。
- 截图与对照板（`.evidence/email/271/`）：`after/cining-partial-390x844.png`、`after/cining-full-390x844.png`、`after/kitchen-map-390x844.png`（均 780×1688 px）；`before/` 同机位改前基线、`before-original/` 原始旧代码留档（hud=1）；`board-before-after.jpg`、`board-after-three-states.jpg`、`pixel-evidence.json`、`report.json`。
- 遗留：未改地图/碰撞/白雾/探索/存档/战斗/资源，未新增素材，未重跑 compose，未提交/推送、未发邮件、未重打 APK、未做实体手机验收。
