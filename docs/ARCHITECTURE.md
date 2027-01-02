# 架构

> 状态：有效（2027-01-02 按 0.1.153 审查整改轮更新；文档目录见 [INDEX.md](INDEX.md)）。
> 本文讲「模块怎么分、流程怎么走、资源/音频/存档/舞台预览怎么接」；规则与坑以 [AGENTS.md](../AGENTS.md) 与各契约文档为准。

## 1. 分层

```
scenes / ui / world / actors（表现层，可依赖 Phaser）
   │
   ├─ app/           视口 viewport、设置 settings、模块表 modules、场景门禁 director、
   │                 存档 save/* 与 run-store、进度 progress、CiningState、金手指 goldenfinger-store、
   │                 input-mode、scene-keys、scene-lifecycle、title-menu
   ├─ resource/      AssetService（串行队列/权重/进度/失败/beginHandoff/endHandoff）
   │                 + LoaderScene + scene-resources（加载门禁 + 目标 create 后回收）
   │        │
   │        └─ assets/bundles.ts（唯一资源清单）+ keys.ts（key 分组）+ catalog.gen.json（字节数）
   ├─ audio/         AudioDirector（SFX/解锁/后台暂停）+ BgmManager（曲目表/三态场景绑定/交叉淡化/运行时改绑）
   ├─ theme/         主题令牌（墨黑/鎏金/朱红、像素字体、攻击彩灯色带等）
   │
   ├─ 纯逻辑层（不 import Phaser，可 Node 单测）
   │   ├─ story/     剧本/任务/教学/引导、对话播放器 dialogue-player、各过场时间线与纯状态机
   │   ├─ map/       rooms/* 地图数据；core/*（room/collision/vision/cover/patrol/stealth/
   │   │             exposure/kitchen-movement/cining-puzzle 等）
   │   ├─ battle/    core/*（点位/跑条/伤害/AI/技能/暴击/闪避等）、data/*（战斗配置）
   │   ├─ rpg/       RunState、等级/属性/经验、掉落、碎片、心图、商店换算
   │   └─ dev/       舞台目录 stage-catalog、启动器 stage-runner、URL/控制台后门、随机源
   │
   └─ render/        层级常量 LAYERS / SCREEN_LAYERS / characterDepth

phaser-mvvm（vendor/phaser-mvvm/packages/*）+ Phaser 4.2.1
```

**硬规则：场景里不出现 `this.load.*`。** 所有资源先登记 `src/assets/bundles.ts`，只通过 `GameModule.requires` 声明；
切场景走 `enterModule` / `launchStage`，由 `AssetService` 在目标场景 `create` 后 `releaseExcept()` 回收（`core` / `ui` 常驻）。

## 2. 启动与场景流

```
BootScene.create
  ├─ applyCamera(scene)
  ├─ scene.launch('loader')              // 常驻加载场景
  ├─ await assetService.whenReady() / document.fonts.ready
  └─ ?stage=<id> ? launchStage(game, id, …) : enterModule(this, 'title')

launchStage(game, id, …)（src/dev/stage-runner.ts）
  ├─ findStage(id) / 资源门禁 loadSceneResources(entry.requires)（总是显示加载页）
  ├─ stop 所有内容场景（保留 loader）
  ├─ game.scene.start(hostSceneKey, StageLaunchContext)   // preview=true, seed, params, hud
  ├─ 目标 create 后 releaseExcept(entry.requires)
  └─ 舞台 HUD / 内测目录（?hud=0 可关；发布版整块摇掉）

正式流程（标题「开始游戏」）
  Title → Prologue（开幕文字过场，5 张配图）
        → Ch01OpeningScene（开场 CG，DOM <video> 直显，可跳过）
        → Ch01DormScene（寝室探索 → 金殿剧情战 battleCh01 → 战后/征召/命名 → 准备 prep）
        → Ch01KitchenScene（御膳房五幕探索 → 遭遇战 battleKitchen → kitchen.done）
        → Ch01CiningScene（首进 28 句开幕 → 自由探索 → 遭遇战 battleCining → 胜败返场 → 北出口）
        → Ch01KunningScene（首进开场 → 偏门盘问/借行头/突围 → 正殿心防 → 四狮引泉 → 蒋妃 Boss → 蒋妃形态过养心殿门禁 → 养心殿待续）

Ch01DormScene / Ch01KitchenScene / Ch01CiningScene / Ch01KunningScene / Ch01PalaceScene
（三张梦境图共用 ExploreScene 基类 + DataMapScene 数据驱动；坤宁宫/慈宁宫走 FieldGarden 能力库）
  ├─ 世界层：地图视图 + 角色/敌人演员 + 视野/暗幕 + 机关表现 + 特效（depth 走 LAYERS）
  ├─ 屏幕层：立绘 PortraitLayer、HUD、对话框、模态（SCREEN_LAYERS）
  ├─ 状态机：story 纯逻辑 + map/core 纯逻辑（碰撞/视线/潜行/巡逻/机关/遭遇）
  ├─ 遭遇 → enterModule(this, 'battleKitchen' | 'battleCining' | 'battleKunning', { encounterId, seed, preview, … })
  └─ 胜/败返场：保留已清目标、写回 RunState.maps（cining / kunning 快照），按 retry 数据回到遇敌点/检查点

BattleCh01Scene（一份场景，多套模块配置）
  ├─ battleCh01（金殿剧情必败）、battleKitchen（御膳房）、battleCining（慈宁宫）、
  │   battleKunning（坤宁宫普通遭遇 / 偏门突围 / 蒋妃 Boss）
  ├─ 纯逻辑：battle/core/* 只产出 BattleEvent；场景只消费事件与播表现
  ├─ 表现：battle-hud / battle-fx / battle-crit-fx / battle-dodge-fx / actors/battle-actor
  └─ 结算：buildPartyFromRun → settleBattle → 写回 RunState（含 run.maps 地图快照）

CgStageScene / BattleSandboxScene / PlaceholderScene
  └─ 只服务舞台预览与契约自检，不在正式流程出现
```

`enterModule(from, id, data?)` 是正式流程唯一的场景切换入口：内部用 `from.scene.start()`，并负责
「加载目标场景 bundle → 切场景 → 目标 `create` 后回收旧 bundle」。用全局 `game.scene.start()` 不会停旧场景，
会留下重叠的 UIRoot。`enterModule` 还会通过 `AssetService.beginHandoff/endHandoff` 让加载页撑到新场景画完第一帧。

舞台预览是唯一例外路径：`launchStage()` 先停掉所有内容场景（保留 loader），再启动目标场景宿主并注入
`StageLaunchContext`；预览模式 `preview=true` 不写存档/进度/设置。

### 2.1 内容模块与数据流

- **剧本唯一真值**在 `src/story/`：`prologue.ts`、`ch01-dorm.ts`、`ch01-palace.ts`、`ch01-after.ts`、`ch01-kitchen.ts`、
  `ch01-kitchen-follow.ts`、`ch01-cining-opening.ts`、`ch01-cining-guide.ts`、`ch01-kunning.ts`、`kunning-text.ts` 等；
  过场时间线都是无 Phaser 的纯逻辑 + 单测。
- **地图数据**在 `src/map/rooms/`：`ch01-dorm.ts`（33×54 整图）、`ch01-kitchen.ts`（32×64）、`ch01-cining.ts`（48×72，`ciningRoom(state)`）、
  `ch01-kunning.ts`（64×88）；通行/视野/潜行/巡逻/曝光/机关/跟踪在 `src/map/core/`，均不依赖 Phaser。
- **探索框架**在 `src/explore/` + `src/maps/`：`ExploreScene` 基类、`DataMapScene`、`cues/` 与 17 个 builtin feature（视野/白雾/宝箱/立物/敌人/机关/石狮/石灯/蝴蝶蜜蜂等）；
  三张梦境图数据包 `src/maps/ch01-kitchen`、`ch01-cining`、`ch01-kunning` 与零逻辑模板 `_template`；状态统一在 `RunStateV1.maps`。
- **战斗纯逻辑**在 `src/battle/core/`，数据在 `src/battle/data/`：十一点位四三四、跑条、技能窗、多怪/援军、闪避、
  确定性暴击、敌方 AI、结算事件；场景不得自己算伤害/顺序/命中。
- **角色进度唯一真值** `src/rpg/run-state.ts`（`RunStateV1`）：等级/经验/HP/背包/持续 buff/碎片/心图；战斗队伍只能由
  `buildPartyFromRun()` 生成，属性由 `statsForLevel()` 派生不存档。
- **探索表现公共件**在 `src/world/`：`ExploreAttackController`（御膳房/慈宁宫共用攻击锁定与偷袭演出）、
  视野渲染、慈宁宫机关/锦鲤/敌人表现等；角色贴图与行走动画在 `src/actors/`。
- **UI** 在 `src/ui/` + `src/theme/`：Compose 菜单/HUD/战斗界面，以及公共件 `attack-slot.ts`、`attack-button-fx.ts`、
  `attack-opportunity.ts`、`sneak-action.ts`、`interaction-hint.ts`、`area-map.ts` 等；颜色 hex 只进 `src/theme/`。
- **渲染层级**契约见 [RENDER-LAYERS.md](RENDER-LAYERS.md)：原生层 background → props → markers → characters → effects →
  cinematic → cg → debug，Compose UI 永远在最上面；屏幕层（立绘、遮幅、字卡等）走 `SCREEN_LAYERS`。

### 2.2 开幕剧情与开场 CG

- **文字过场**：`prologue.ts` 是文案/配图/节奏真值；`prologue-player.ts` 是 `typing → holding → leaving → awaiting-continue`
  状态机；`PrologueScene` 每帧把 `delta` 钳制到 100ms 后喂给 player。
- **开场 CG** 走 DOM `<video>` 直显（`src/ui/video-surface.ts`，不经 Phaser Video 纹理），门禁 hold 首帧后再播；
  `src/app/cg-handoff.ts` 负责收尾交接，`cg-reveal.ts` 负责淡入。详见 [CG-VIDEO-PERFORMANCE.md](CG-VIDEO-PERFORMANCE.md)。

## 3. 视口与设备分辨率

- 设计宽固定 **720**；设计高由 `planViewport()` 统一推导，下限由固定镜头房间反推 `MIN_DESIGN_HEIGHT = 1309`。
- 渲染倍率 `scale` **固定为 1**（不再按 `viewportW * dpr / 720` 放大）。
- `gameSize = 设计 × scale`，`Scale.FIT` + `CENTER_BOTH`。
- 相机：`setZoom(plan.scale)` + `centerOn(360, designH / 2)`；`MVVMPlugin.configure({ designResolution, textResolution: scale })`。
- 20:9、19.5:9、16:9 手机按比例无黑边；4:3 平板留上下边（主题背景）。
- 像素素材纹理 NEAREST；UI 文本与光效 LINEAR；`roundPixels: true`。
- 输入统一按设计坐标换算（`app/viewport.ts`、`app/canvas-touch.ts`），不读 `window.innerWidth` 做布局。

## 4. 资源框架

### 4.1 组成

| 文件 | 职责 |
| --- | --- |
| `src/assets/types.ts` | AssetDef / BundleDef / LoadState 类型 |
| `src/assets/bundles.ts` | 资源唯一真值：key、kind、url、required、label；依赖闭包 `expandBundleIds()`；常驻包 |
| `src/assets/keys.ts` | 资源 key 分组常量（场景只准引用这里） |
| `src/assets/catalog.gen.json` | `tools/scan-assets.mjs` 生成的字节数（权重来源） |
| `src/app/modules.ts` | 内容模块表（`GameModule.requires` / `gate`） |
| `src/resource/plan.ts` | 纯函数：权重、总权重、进度、必填失败、缺失筛选 |
| `src/resource/scope.ts` | 纯函数：`planRelease()` 计算场景切换后该释放的 bundle / 资源 key |
| `src/resource/progress-motion.ts` | 纯数值模型：加载进度渐近动效（`age/(age+900ms)`、`MilestoneQueue`） |
| `src/resource/asset-service.ts` | 单例队列、去重、加载、进度状态、失败策略、`releaseExcept()` 真正卸载、`beginHandoff/endHandoff` |
| `src/resource/scene-resources.ts` | 场景门禁：`loadSceneResources()` + 目标 create 后回收 |
| `src/resource/loader-scene.ts` | 常驻加载场景，订阅状态画进度条 |

### 4.2 状态机

```
idle ──ensure()──► loading ──全部完成──► ready
                        │
                        └─必填失败──► error

目标场景 CREATE ──releaseExcept(keep)──► 删除 keep 闭包外的 bundle / 资源
```

- 一个批次串行执行；`ensure()` 与 `releaseExcept()` 共用 Promise 链排队。
- 已加载的资源按 `textures.exists` / `cache.audio.exists` 跳过；但 `show:'always'` 仍会亮加载页。
- 进度按权重：`Σ已完成权重 / Σ总权重`，权重 = 字节/1KB（[1,4096]），不用 Phaser 文件计数；
  显示层经 `progress-motion.ts` 渐进逼近下一里程碑（`LoadState.nextProgress` / `milestoneSeq`，见 `RESOURCE-SPEC.md` §4.1）。
- 释放按依赖闭包算：保留目标 `requires` + 常驻包；删纹理前先删引用它的动画；音频只删 cache，不打断正在播放的 Sound。

### 4.3 加载 UI 与切场 hold

- LoaderScene 用 Phaser 原生对象画进度，**不依赖任何待加载资源**。
- 内容场景统一 `show:'always'`（由 `loadSceneResources` 固定），最短可见 520ms；显示/隐藏由真实进度驱动，
  进度条按 `progress-motion.ts` 渐进增长、`reduced` 直显真实进度、`error` 冻结。
- 切场景时 `enterModule` 使用 `AssetService.beginHandoff()` / `endHandoff()`：加载页要撑到目标场景 `create()` 画完第一帧才撤罩；
  静默门禁路径也要主动亮一页「正在进入…」，`LoaderScene.endStandby()` 无条件撤页。
- 禁止跨场景 `prefetch`，禁止场景里手工 `textures.remove` / `cache.*.remove`（规则 16）。

## 5. 音频

- `audio/bgm-tracks.ts`：纯数据——曲目表、**显式场景绑定表** `SCENE_BGM`（三态 `track` / `silence` / `hold`，没有「未登记=沿用」）、
  解析 `resolveSceneTrack()` 与运行时改绑 `withSceneBinding()`；单测不需 Phaser。
- `audio/bgm-plan.ts`：纯判定 `planBgmTransition()` → `start` / `continue` / `resume` / `silence` / `hold`。
- `audio/bgm-manager.ts`：`BgmManager` 在场景 `create()` 里 `enterScene(this)` 切曲；进入场景从头播放、整首循环；
  跨场景淡出由新场景 tween 驱动；`bindScene()` / `clearSceneBinding()` 可运行时改绑；`play(id)` 只服务场景内 cue。
- 追击曲《梁上君子·追击》（`ch01KitchenChase`）不进 `SCENE_BGM`：御膳房进入 chase 或「被追击进入战斗」时作入口 cue；甩掉 1.2s 后回场景绑定。
- `audio/audio-director.ts`：SFX（点击、逐字提示音、机会音效、开箱等）、WebAudio 首触解锁与后台暂停。
- 音量为管理器自记账后写回；`visibilitychange` 与 Cordova `pause/resume` 暂停/恢复全部音频；音量/静音存 `avm.settings.v1`。
- 细节见 [AUDIO-BGM.md](AUDIO-BGM.md)。

## 6. 存档、设置与进度

- 正式存档 3 槽 `localStorage`（`avm.save.v1.slotN`）+ 自动进度检查点（`dorm.*` / `ch01.complete` / `kitchen.explore` /
  `kitchen.done` / `cining.explore` / `kunning.explore` / `kunning.done`）；逐槽解析，未知版本不可读、损坏槽可兜底覆盖；旧档缺 `run` 按 Lv.1。
- `RunStateV1` 是角色进度唯一真值；`run.maps` 是通用地图快照桶（`cining` / `kunning` 等 plain object：
  宝箱、机关、已清敌人、掌花太监重刷计时、坤宁宫六幕进度等）；旧 `run.cining` / `run.kunning` 字段已删除不兼容。
- `Preview`（`StageLaunchContext.preview === true`）不得写存档/进度/设置；`?stage=` 会话一律 preview。
- 设置存 `avm.settings.v1`（音量、静音、动效偏好、操作布局、已读教学 `guideVersion` 等）；设备设置 `guideVersion: 2`。
- 细节见 [SAVE-SYSTEM.md](SAVE-SYSTEM.md)、[ONBOARDING.md](ONBOARDING.md)。

## 7. 主题与 UI

- `src/theme/theme.ts` 继承框架 DARK_THEME 改为「刺客终端」配色（墨黑/鎏金/朱红）与 720 设计宽对应字号/控件高；
  所有颜色走主题令牌（十六进制只在 `src/theme/` 与主题色带文件）。
- 专属/常驻资源：公共图进 `core`，章节专图随章节 bundle；像素字 24/36/48，缺字整串回退；支持 `prefers-reduced-motion`。
- 角色 / 物品 / 技能 / 心图菜单与探索 HUD 均走 Compose；HUD 交互提示、攻击键槽位、潜行键显隐、偷袭按钮特效等由
  `src/ui/` 公共模型驱动，场景只喂状态。

## 8. 新增一个模块（场景）

1. 在 `src/assets/bundles.ts` 登记资源（key 唯一、url 相对站点根）。
2. 在 `src/app/modules.ts` 加 `GameModule`：`requires`、`gate: { title }`（内容场景加载页固定 `always`，不要加 `prefetch`）。
3. 在 `src/app/scene-keys.ts` 登记场景 key，并加入 `CONTENT_SCENE_KEYS`。
4. 在 `src/dev/stage-catalog.ts` 登记舞台条目（`scene.<id>`，`requires` 与 `GameModule` 一致）。
5. 场景内只写视图；切换用 `enterModule(this, id)`。禁止 `this.load`，不要假设上一个场景的资源还在。
6. 跑 `pnpm assets:scan && pnpm check`（舞台目录单测会检查模块/场景覆盖与 gate 同步）。
7. 验收：进入/离开新场景后 `__AVM__.assets.bundles()` 只剩目标闭包 + 常驻包。

## 9. 舞台预览与测试后门

```
?stage=<id> ─┐                    ┌─ findStage(id) / 资源门禁 loadSceneResources(entry.requires)
__AVM__.stages.go(id) ─┼─► launchStage(game, id, { seed, skip, frame, params, hud })
HUD 目录 / 代码 ─┘         ├─ stopContentScenes(game)（保留 loader）
                           ├─ game.scene.start(hostSceneKey, StageLaunchContext)
                           ├─ 目标 create 后 releaseExcept(entry.requires)
                           ├─ trackSceneShutdown → 正常剧情跳转后自动收 HUD
                           └─ mountStageHud（DOM，`hud=0` 时不挂）
```

- **目录唯一真值**：`src/dev/stage-catalog.ts`，`scene` / `cg` / `battle` 三类；当前有 `scene.title`、`scene.prologue`、
  `scene.ch01.open`、`scene.ch01.dorm`、`scene.ch01.kitchen`、`scene.ch01.cining`、`scene.ch01.kunning`、`scene.ch01.palace`、
  `battle.ch01.first`、`battle.ch01.kitchen`、`battle.ch01.cining`、`battle.ch01.kunning`、`battle.ch01.kunning.gate`、
  `battle.ch01.kunning.boss`、`battle.sandbox`、`battle.sandbox.multi` 与各 `cg.*` 条目；以源码为准。
- **CG 通用化**：`CgStageScene` 按目录帧显示。
- **游戏内测试目录**：标题页左下角「测试」入口，由 `STAGE_CATALOG` 自动生成；只在金手指版存在，发布版构建期摇掉整个舞台/测试模块。
- **确定性随机**：`src/dev/random.ts` 的 `mulberry32` / `hashSeed`；预览/战斗随机必须走 seed。
- 细节、参数表与验收快照约定见 [STAGE-PREVIEW.md](STAGE-PREVIEW.md)。

## 10. 构建版本（发布版 / 金手指版）

- `tools/build-edition.mjs` 定义 `ANDROID_EDITIONS`（包名、显示名、签名配置、图标目录）与 `renderCordovaConfig()`；
  `cordova/config.xml` 始终是发布版基准，构建时临时渲染并在 `finally` 恢复。
- `tools/build-android.mjs` 支持 `--edition=release|goldenfinger` 与 `--both-editions`（`pnpm android:release:both`）；
  切包名前迁移 `MainActivity.java` 到目标包名目录；`make-build-json.mjs --edition=` 选签名；`verify-app-icon.py <apk> --edition=` 校验图标。
- 发布版：`com.universest.avm`、`刺客vs矿工`、原签名可覆盖升级；金手指版：`com.universest.avm.goldenfinger`、
  `刺客vs矿工·金手指版`、独立签名与角标图标，可同装，带测试入口与设置「金手指」面板。
- 细节见 [BUILD-EDITIONS.md](BUILD-EDITIONS.md)、[ANDROID.md](ANDROID.md)、[APP-ICON.md](APP-ICON.md)。

## 11. 已知边界

- 可玩范围到第一章第四节坤宁宫（以蒋妃形态过养心殿门禁后待续）；养心殿及后续章节未做，未经确认不扩章节。
- 多个可操控角色、EP/核心暴露未接入；学校地图与小卖部未做；幸福/尴尬等碎片暂无剧情掉落来源。
- 御膳房第四幕 60 秒剧本善变不接「恢复」键（只有背刺 10 秒伪装接恢复）。
- 开场/过场 CG 以 DOM `<video>` 呈现；DOM a11y 镜像沿用框架默认，尚未做完整游戏内无障碍适配。
- minSdk 21 只在 Android 36 模拟器验证过；实体手机全流程与两版 APK 同装冒烟仍是发布前人工项。
