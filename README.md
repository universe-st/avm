# 刺客大战矿工 / Assassins vs. Miners

竖屏回合制 RPG。现实是当代中国县城高中，梦里是别人的梦域——你扮演被灵能族征召的「刺客」，在矿工把梦主挖空之前解离梦域。

> 当前版本 **0.1.152（versionCode 153）**，范围为 **M1a · 第一章（第一至四节）**。
> 正式流程：标题 → 开幕文字过场 → 开场动画 → 第一章第一节《寝室》→ 金殿剧情战 → 准备阶段 → 第二节《御膳房》→ 第三节《慈宁宫》（首进播放可跳过的 28 句开幕）→ 第四节《坤宁宫》（六幕剧本：借行头→盘问突围→正殿心防→宫苑线索→四狮引泉→蒋妃 Boss→以蒋妃形态过养心殿门禁，养心殿待续）。
> 发布支持**发布版**与**金手指版**两条构建：独立包名、签名与图标，可同装；金手指版带标题左下角「测试」入口与设置中的属性修改。
> 完整的文档地图见 **[docs/INDEX.md](docs/INDEX.md)**。

## 现在能跑什么

- **启动流程**：资源加载（按权重真实进度）→ 标题界面 → 开幕文字过场（5 张配图、逐字文案与提示音、自动播放/跳过）→ 开场 CG（可跳过）→ 寝室
- **第一章第一节《寝室》**：单房间探索、交互、逐字对话；叫醒郑卿 → 找手机 → 小白登场 → 入梦 → 金殿 1v1 剧情战（必败）→ 被踢回寝室 → 征召与命名 → 准备阶段（可存档、可再准备）→ 白闪进入御膳房（正式流程无结束卡）
- **第一章第二节《御膳房》**：五幕探索（落点归位、门开前躲屏风、草堆背刺老肯、跟随应答、看飞机变老麦）、有限射程扇形视野与三层暗幕、巡逻警戒、限时应答与疑心、10 秒背刺善变（可点「恢复」变回本体）、遭遇战；正式完成后白闪进入慈宁宫
- **第一章第三节《慈宁宫》**：48×72 露天宫苑；首次进入播放可跳过的 28 句开幕；白雾三态、西花院/东石院双线潜入、掌花太监缺瓣金花标记与 30 秒重刷、10 秒善变与重映、身份门/双齿钥/双闩/四狮/北出口；太监·幻影与金吾卫两类敌人、背刺与遭遇战、胜败返场；20 个可选宝箱；北出口正式通往坤宁宫
- **第一章第四节《坤宁宫》**：64×88 宫苑；偏门拦问/借太监行头/盘问突围（`battle.ch01.kunning.gate`）/正殿心防/宫苑线索/手谕四狮引泉/蒋妃 Boss（`battle.ch01.kunning.boss`，帝心所钟·代承）/蒋妃形态让路与跪迎/以蒋妃身份过养心殿门禁；普通遭遇（`battle.ch01.kunning`）、蒋妃立绘与八方向行走 v2、Boss 曲《小皇帝的心事》152 BPM；两宫花坛加密 + 空场补立物 + 蝴蝶/蜜蜂氛围
- **战斗系统 v3.3**：十一点位四三四等距布局、真实网格坐标判定、无转向行动、多怪编制与援军、技能窗、小白图鉴、闪避、确定性暴击；敌种含普通矿工三单位（清除/巡逻/守卫，遭遇战 10% 蚀变）、太监·幻影、金吾卫、蒋妃 Boss；金殿剧情战、御膳房遭遇战、慈宁宫遭遇战、坤宁宫普通/突围/Boss 战
- **梦境探索**：四张探索图共用 `ExploreScene` + `DataMapScene` 框架（数据包 `src/maps/ch01-*`、feature 能力库）；白雾三态、有限射程视野、背刺/偷袭/善变、跟踪（贴到怪背后保持可偷袭距离）与警戒条统一；三张梦境图支持跟踪
- **成长与菜单**：等级/经验/属性/背包/持续 buff、情绪/品格碎片（各 7×4 档）、技能升级、心图（7 分支 × 4 节点）、识能碎屑兑零钱；角色 / 物品 / 技能 / 心图页签；3 槽存档（localStorage）与「继续游戏」
- **操作引导**：按需触发的强引导（除目标外遮黑不可点、逐步引导）；新手教学、键鼠与触屏两套文案
- **素材与音频**：角色八方向静图 + 行走帧、立绘与表情差分、地图/机关/宝箱/桥/锦鲤/立物与花圃等正式素材；BGM 按场景显式绑定（标题、开幕、寝室、御膳房、追击、慈宁宫室外、坤宁宫《小皇帝的心事》等）与全套 SFX
- **舞台预览**：任意场景/CG/战斗可用 `?stage=<id>`、`__AVM__.stages.go(id)` 或游戏内测试目录单独打开；带 seed/params、资源门禁、确定性重开；预览不写存档
- **双版构建**：`pnpm android:release:both` 一条命令产出发布版与金手指版签名 APK，上传坚果云交付
- Web 与 Android（Cordova，minSdk 21，签名 APK）同一套代码

## 环境

- Node ≥ 20（本机 22.23）
- pnpm 11（本机 11.7；`packageManager` 未锁，升级前先跑 `pnpm check`）
- Android：JDK 21（`/opt/homebrew/opt/openjdk@21`）、Android SDK 36、Cordova CLI 13

## 快速开始

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173
pnpm build        # 产物在 dist/
pnpm check        # typecheck + vitest + vendor 四包单测 + assets:check + assets:pass
```

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm preview` | Web 开发 / 构建 / 预览 |
| `pnpm typecheck` | TypeScript（含 vendor 源码） |
| `pnpm test` | Vitest 单测 |
| `pnpm check` | 类型检查 + 单测 + vendor 测试 + 资源清单/通行格校验 |
| `pnpm assets:scan` | 扫描 `public/assets` → `src/assets/catalog.gen.json` |
| `pnpm assets:check` | 校验资源 key 唯一、文件存在、未引用警告 |
| `pnpm android:release` | 发布版签名 APK（`--edition=release` 默认） |
| `pnpm android:release:both` | 发布版 + 金手指版两版签名 APK |
| `pnpm android:release:goldenfinger` / `pnpm android:debug:goldenfinger` | 只打金手指版 |
| `pnpm smoke:lifecycle` / `pnpm smoke:prep-layout` | 真浏览器冒烟（读档与场景生命周期 / 准备阶段布局） |

版本、签名与产物命名规则见 [构建版本](docs/BUILD-EDITIONS.md) 与 [Android 构建](docs/ANDROID.md)。每次出包 `versionName` 与 `versionCode` 各递增 1，坚果云只保留最新两版。

## 舞台预览（测试/验收）

```bash
pnpm dev
# 单场景
open 'http://127.0.0.1:5173/?stage=scene.prologue'
# 干净 CG 截图（无 HUD）
open 'http://127.0.0.1:5173/?stage=cg.prologue.disaster&hud=0'
# 第一章寝室 / 剧情战
open 'http://127.0.0.1:5173/?stage=scene.ch01.dorm&phase=explore&hud=0'
open 'http://127.0.0.1:5173/?stage=battle.ch01.first&phase=defeat&hud=0'
# 第一章第二节御膳房
open 'http://127.0.0.1:5173/?stage=scene.ch01.kitchen&phase=hide&hud=0'
open 'http://127.0.0.1:5173/?stage=battle.ch01.kitchen&phase=mid&hud=0'
# 第一章第三节慈宁宫（含开幕 / 玩法 / 遭遇战）
open 'http://127.0.0.1:5173/?stage=scene.ch01.cining&phase=opening&hud=0'
open 'http://127.0.0.1:5173/?stage=scene.ch01.cining&phase=explore&hud=0'
open 'http://127.0.0.1:5173/?stage=battle.ch01.cining&phase=mid&hud=0'
# 第一章第四节坤宁宫（六幕 / 普通遭遇 / 偏门突围 / 蒋妃 Boss）
open 'http://127.0.0.1:5173/?stage=scene.ch01.kunning&phase=explore&hud=0'
open 'http://127.0.0.1:5173/?stage=battle.ch01.kunning&phase=mid&hud=0'
open 'http://127.0.0.1:5173/?stage=battle.ch01.kunning.gate&phase=mid&hud=0'
open 'http://127.0.0.1:5173/?stage=battle.ch01.kunning.boss&phase=mid&hud=0'
# 战斗契约沙盒：seed + 敌人 + 回合
open 'http://127.0.0.1:5173/?stage=battle.sandbox&seed=7&enemies=miner.mask,miner.core&turns=10'
```

浏览器控制台：

```js
__AVM__.stages.list()
await __AVM__.stages.go('cg.prologue.disaster')
```

完整规则、参数表、新增场景/CG/战斗的接入步骤见 **[舞台预览与测试后门](docs/STAGE-PREVIEW.md)**。

## 目录

```
src/
  app/         视口、设置、模块表、场景门禁、存档/进度、金手指存储、CiningState
  assets/      bundle 清单（唯一真值）、key 分组与 catalog.gen.json
  resource/    AssetService / LoaderScene / 权重与进度 / 释放范围
  audio/       AudioDirector（SFX）与 BgmManager（曲目表/场景绑定/交叉淡化）
  scenes/      Boot / Title / Prologue / 开场 CG / 寝室 / 御膳房 / 金殿 / 慈宁宫 / 战斗 / 舞台宿主
  story/       剧本唯一真值、任务/教程/引导、对话播放器与时间线（无 Phaser）
  map/         地图数据（rooms）、通行/视野/潜行/巡逻/机关等纯逻辑（core）
  explore/     通用探索框架（ExploreScene 基类、DataMapScene、cues、17 个 builtin feature）
  maps/        三张梦境图数据包（ch01-kitchen / ch01-cining / ch01-kunning）与 _template
  world/       探索表现层（视野渲染、ExploreAttackController、慈宁宫/坤宁宫机关、锦鲤、敌人表现）
  actors/      角色/敌人/家具等表现与行走动画
  battle/      战斗纯逻辑（core）与数据（data）
  rpg/         RunState、等级/属性/经验、掉落/碎片/心图
  ui/ + theme/ Compose HUD/菜单/对话框/战斗界面与主题令牌
  dev/         舞台目录、URL/控制台后门、启动器、预览 HUD、确定性随机
  render/      层级常量与角色深度
public/assets/ 运行时资源（按 bundle 分目录）
vendor/phaser-mvvm/  内置的 phaser-mvvm 源码（可改，见 PATCHES.md）
cordova/       Cordova 工程（www、platforms、keys、build.json 均不入库）
reference/     小说原文与分卷切片（不参与构建）
tools/         资源扫描/合成、素材加工、Cordova 同步与构建、冒烟脚本
docs/          设计、契约、验收记录与文档索引（见 docs/INDEX.md）
design/        UX 交互规则与 quick-spec
drama/         短剧改编分镜与历史剧本快照
```

## 文档

完整目录与状态见 **[docs/INDEX.md](docs/INDEX.md)**。常用入口：

- [开发约定（AGENTS.md）](AGENTS.md)（硬规则、验证清单、已知坑）
- [架构](docs/ARCHITECTURE.md)
- [文档总索引](docs/INDEX.md)
- [渲染层级与模块边界](docs/RENDER-LAYERS.md)
- [对话 cue 契约](docs/CUE-CONTRACT.md) / [台词排版](docs/DIALOGUE-TYPOGRAPHY.md)
- [资源规范](docs/RESOURCE-SPEC.md) / [美术风格](docs/ART-STYLE.md) / [素材管线](docs/ASSET-PIPELINE.md)
- [战斗](docs/DESIGN-BATTLE.md) / [RPG](docs/DESIGN-RPG.md) / [养成](docs/DESIGN-GROWTH.md) / [存档](docs/SAVE-SYSTEM.md)
- [探索框架](docs/EXPLORE-ARCHITECTURE.md) / [御膳房探索](docs/DESIGN-CH01-EXPLORE.md) / [御膳房剧本](docs/CH01-KITCHEN-SCRIPT.md) / [慈宁宫地图](docs/CINING-MAP-C1.md) / [坤宁宫落地清单](docs/KUNNING-IMPLEMENTATION.md)
- [构建版本](docs/BUILD-EDITIONS.md) / [Android 构建](docs/ANDROID.md) / [App 图标](docs/APP-ICON.md)
- [舞台预览与测试后门](docs/STAGE-PREVIEW.md) / [操作引导规则](docs/ONBOARDING.md)
- [第一章验收总记录](docs/CH01-ACCEPTANCE.md) / [慈宁宫验收](docs/CINING-ACCEPTANCE.md)
- [素材版权与生成记录](docs/ASSET-CREDITS.md) / [BGM](docs/AUDIO-BGM.md)

## 已知限制

- **养心殿及之后章节未开放**：坤宁宫以蒋妃形态通过养心殿门禁后提示待续；未经确认不扩章节。
- **多可操控角色、EP/核心暴露** 未接入；学校地图与小卖部未做；幸福/尴尬等情绪与部分品格碎片暂无剧情掉落来源（预览可补足演示）。
- 御膳房第四幕 60 秒剧本善变不接「恢复」键（只有背刺 10 秒伪装接恢复）。
- 第一章各节的**实体手机全流程**与两版 APK 同装冒烟仍是发布前人工验收项；minSdk 21 只在 API 36 模拟器验证。
- 开场 CG 的 DOM 视频直显不进入 Phaser 纹理；a11y 仍沿用框架默认，未做完整无障碍适配。

## 密钥

发布签名与金手指版签名都在 `cordova/keys/`，**不入库、不上传网盘**。密码在 `cordova/keys/keystore.properties`（600），`cordova/build.json` 由 `tools/make-build-json.mjs` 临时生成（gitignore）。请把 `cordova/keys/` 离线双备份；keystore 丢失将无法覆盖升级。
