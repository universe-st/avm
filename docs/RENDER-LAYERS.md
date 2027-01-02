# 渲染层级与模块边界

> 状态：v1.0（2026-10-25，第一章第一节落地）
> 唯一深度真值：`src/render/layers.ts`
> 唯一资源 key 分组：`src/assets/keys.ts`

## 0. 一句话

**地图在底、角色按脚底排序、CG 盖住世界、Compose UI 的 UIRoot depth 固定 10000，永远在 CG/debug 之上；代码按 `world / actors / ui / cg` 分文件，资源按 `map / character / cg / ui / battle` 分目录。**

## 1. 原生层（Phaser）

从下到上：

```
┌────────────────────────────────────────────┐
│ Compose UI（HUD / 对话 / 按钮 / 模态）        │  UI_ROOT_DEPTH = 10000（MVVM 层）
├────────────────────────────────────────────┤
│ screen（立绘/遮幅/字卡/速度线/硬切）         │  SCREEN_LAYERS = 6900–7060
│  └ 追踪的屏幕边界箭头                        │  SCREEN_LAYERS.questArrow = 6900
├────────────────────────────────────────────┤
│ debug（碰撞/交互半径）                       │  LAYERS.debug = 6000
│ CG（全屏剧情图）                             │  LAYERS.cg = 5000
│ cinematic（章节卡/黑边）                     │  LAYERS.cinematic = 4000
│ input（摇杆等原生输入）                      │  LAYERS.input = 3200
│ effects（交互提示/飘字/HP 条/光效）          │  LAYERS.effects = 3000
│ questMarker（追踪目标的黄色五角星）           │  LAYERS.questMarker = 2600
│ headerMask（页眉内容带遮罩，盖住世界物件）   │  LAYERS.headerMask = 2400
│ characters（角色；depth = 1000 + 脚底 y）    │  LAYERS.characters = 1000
│ fog（视野迷雾）                              │  LAYERS.fog = 500
│ headerScrim（页眉 HUD 衬底，压过全部世界薄雾） │  LAYERS.headerScrim = 502
│ markers（交互点/地面箭头）                   │  LAYERS.markers = 200
│ props（家具/地面贴花）                       │  LAYERS.props = 100
│ background（房间/战斗背景）                  │  LAYERS.background = 0
└────────────────────────────────────────────┘
```

| 层 | 常量 | 归属 | 例子 |
| --- | --- | --- | --- |
| background | `LAYERS.background` | `world/` / 战斗场景 | 寝室房间图、梦域金殿背景 |
| props | `LAYERS.props` | `world/` / 战斗场景 | 家具、地面阴影、战斗尘埃底 |
| markers | `LAYERS.markers` | `world/` | 交互点、`Zzz` |
| headerScrim | `LAYERS.headerScrim` | `ui/hud-kit.ts` `addHeaderScrim` | 页眉渐隐衬底：压在全部世界雾/薄雾（`fog` 500、薄雾 501/501.6）之上、角色之下，只负责内容带以下的渐隐 |
| characters | `LAYERS.characters + feetY`（小图）；大图用有界映射 | `actors/` | 周全、郑卿、小白、矿工 |
| headerMask | `LAYERS.headerMask` | `ui/hud-kit.ts` `addHeaderScrim` | 页眉内容带不透明遮罩：盖住内容带内全部世界物件（角色/敌人/宝箱/立物 1000–1900 带），低于任务星标 2600 / 出屏箭头 6900 / Compose UI 10000 |
| questMarker | `LAYERS.questMarker` | `ui/quest-marker.ts` | 追踪目标的黄色五角星（压过迷雾、在角色之上） |
| effects | `LAYERS.effects` | 场景/UI 辅助 | `[E]` 提示、伤害数字、HP 条 |
| input | `LAYERS.input` | `ui/joystick.ts` | 触屏摇杆 |
| cinematic | `LAYERS.cinematic` | `ui/cinematic.ts` | 章节卡、过场 |
| cg | `LAYERS.cg` | `ui/cg-overlay.ts` | 手机白光、醒来 CG |
| debug | `LAYERS.debug` | `world/`（debug 参数） | 碰撞格、交互半径 |
| Compose UI | `UI_ROOT_DEPTH` = 10000 | `ui/*-hud.ts` / `ui/*-modals.ts` | 目标条、对话框、按钮、模态 |

### 1.1 三条硬规则

1. **原生层不写魔法 depth**：一律 `LAYERS.*`；角色用 `characterDepth(feetY)`。
2. **CG 必须盖住角色**：`LAYERS.cg > characterDepth(maxY)`；小图当前 5000 vs 角色约 2000。
3. **Compose UI 永远在原生层之上**：`MVVMPlugin.configure({ depth: UI_ROOT_DEPTH })`；HUD/对话/按钮不要用原生 `Text` 去画控制层。

> **2026-10-31 大图**：`characterDepth` 改为有界映射 `characterDepth(feetY, mapHeight)` → `characters..characters+900`（1000–1900），御膳房 64 行 × 96 = **6144** 高时角色不会盖过 `effects`/`cinematic`/`cg`。
>
> **2026-12-12 追踪标记两态（邮件 256 第 2 条）**：脚下的天蓝指引盘整个退场（用户原话「画风太突兀，不要了」），
> 换成「屏内黄星 / 屏外蓝箭头」。星标是世界层 `LAYERS.questMarker = 2600`——**压过迷雾**（目标常在没探索的黑处）、
> 又在角色动画带（1000–1900）之上，不会被下一个角色盖住；箭头是屏幕层 `SCREEN_LAYERS.questArrow = 6900`，
> `setScrollFactor(0)` 钉在屏幕上、在立绘/遮幅之下。旧的 `LAYERS.guide = 520` 已删除，别再建回来。
>
> **2026-12-31 页眉衬底压过薄雾（`LAYERS.headerScrim` = 502，规则 41n）**：`cining-fog.ts` 的全图薄雾 TileSprite 在 `fog + 1` / `fog + 1.6`，随镜头滚动并逐帧漂移；页眉衬底原先是 `fog + 1` 的半透明渐变，薄雾从「地图」等 HUD 文字笔画下透出，字形边缘抗锯齿逐帧变色 → 看着发颤。现在衬底固定 `LAYERS.headerScrim`(502)、页眉内容带（0–200 设计 px）内 alpha=1，只在内容带以下收渐变（数值表 `src/ui/hud-scrim-plan.ts`，护栏 `test/hud-header-scrim-solid.test.ts`）。新增世界雾/氛围全屏层时，深度不得越过 `headerScrim`。
>
> **2027-01-02 页眉黑带不露世界物件（邮件 uid=299，规则 41n）**：宝箱/角色/立物按 `characterDepth()` 落在 1000–1900 带，会画在旧 `headerScrim`(502) 之上——慈宁宫顶部黑带里于是露出红金宝箱。现 `addHeaderScrim` 额外画一张内容带（`-HEADER_SCRIM_BLEED..HEADER_SCRIM_SOLID`，`HEADER_MASK_HEIGHT`）纯墨色不透明遮罩 `LAYERS.headerMask`(2400)：高于角色带最高档（1900，坤宁宫个别同类 +4），低于任务星标 `questMarker`(2600)、出屏蓝箭头 `SCREEN_LAYERS.questArrow`(6900) 与 Compose UI（10000）。渐隐衬底仍是 `headerScrim`(502)，只负责内容带以下 100px；两层共用同一个显隐同步、都不吃点击。新增世界物件层级不得越过 `headerMask`；任务星标/屏幕箭头/effects 仍按既有层级在它之上。
>
> **2026-10-31 迷雾下移（重要）**：`LAYERS.fog` 由 2500 改到 **500**，也就是 **在 `markers`(200) 之上、`characters`(1000) 之下**。
> 原因：角色高 245px ≈ 2.5–3.5 格，脚所在格以北几格只要没探索，原本压在角色上面的黑幕就会把上半身整块吃掉，看起来像「人被切了一半」。
> 迷雾是**地面上的黑暗**，不是盖在所有东西上的黑布；角色的可见性由 `npcSeen()` + 180ms alpha 自己负责，不需要雾来盖人。
> 连带效果：区域名/门牌/地标（`markers`）在未探索区不再穿透显示。

## 2. 代码模块

```text
src/
  world/
    ch01-dorm-room-view.ts   # 地图背景/家具/交互标记/Zzz/debug
  actors/
    player-actor.ts          # 角色 sprite、四向静态图/行走 sheet、脚底 depth
  ui/
    ch01-hud.ts              # 寝室 Compose HUD（目标/对话/交互）
    ch01-modals.ts           # 寝室 Compose 结束卡/退出确认
    battle-hud.ts            # 战斗 Compose HUD（HP/指令/日志/行动表）
    battle-ch01-modals.ts    # 剧情战 Intro/战败/退出
    cg-overlay.ts            # 全屏 CG + 轻量特效
    emotion-bubble.ts        # 角色头顶表情气泡（原生 effects 层）
    cinematic.ts             # 章节卡/星空/震屏等通用视觉
    quest-marker.ts          # 追踪标记：世界层黄星 + 屏幕层边界蓝箭头
    quest-marker-geometry.ts # 上面两态的屏幕空间判定（纯函数，可单测）
    quest-panel.ts           # 任务列表/详情（Compose 模态）
    joystick.ts              # 触屏摇杆（原生输入，非 Compose）
    pixel.ts                 # NEAREST 纹理
  render/
    layers.ts                # 深度契约（唯一真值）
  assets/
    keys.ts                  # map / char / cg / battle / audio key 分组
  scenes/
    ch01-dorm-scene.ts       # 编排：流程、输入、碰撞、对话、转场
```

- **world** 只画地图，不搬角色、不弹 UI。
- **actors** 只画角色，不读剧情、不做碰撞。
- **ui/cg-overlay** 只显示/隐藏 CG，不读台词。
- **scenes** 负责“什么时候显示什么”，调用以上模块。
- 剧情数据仍在 `src/story/`，地图数据/纯碰撞在 `src/map/`，战斗数据/纯逻辑在 `src/battle/`。

## 3. 资源目录与 key

```text
public/assets/img/
  map/<chapter>/...          img.map.<chapter>.<name>
  character/<chapter>/...    img.char.<chapter>.<name>
  cg/<chapter>/...           img.cg.<chapter>.<name>
  battle/<chapter>/...       img.battle.<chapter>.<name>
  ui/...                     img.ui.<name>
  title/... / prologue/...   img.title.* / img.prologue.*
```

第一章示例：

| 类别 | 文件 | key |
| --- | --- | --- |
| 地图 | `map/ch01/dorm_room.png` | `img.map.ch01.dorm_room` |
| 地图道具 | `map/ch01/chair.png` | `img.map.ch01.chair` |
| 角色静态 | `character/ch01/zhou_down.png` | `img.char.ch01.zhou_down` |
| 角色行走 | `character/ch01/zhou_walk_down.png` | `img.char.ch01.zhou_walk_down` |
| 角色坐姿 | `character/ch01/zhou_sit.png` | `img.char.ch01.zhou_sit` |
| CG | `cg/ch01/phone.webp` | `img.cg.ch01.phone` |
| 战斗背景 | `battle/ch01/dream_hall.webp` | `img.battle.ch01.dream_hall` |
| 呼噜 SFX | `audio/sfx/ch01_snore.mp3` | `audio.sfx.ch01_snore` |

- key 统一从 `src/assets/keys.ts` 取；不要在场景/剧情里手写字符串。
- `assets-src/` 与 `public/assets/img/` 同构：`map/`、`character/`、`cg/`、`battle/`。
- 新增资源仍必须走 `bundles.ts` + `assets:scan` + `assets:check`。

## 4. 战斗场景的同一套层

战斗背景使用 `background`，敌人/玩家用 `characterDepth`，HP 条/伤害数字用 `effects`，战败/胜利面板用 Compose 模态。战斗不需要地图层，但仍遵守“背景 → 角色 → 特效 → UI”。

## 5. 验收

- `pnpm check`：类型、单测、资源检查。
- 视觉：390×844/1200×648；确认 CG 盖住角色、对话面板在 CG 之上、调试层只在 `debug=1` 出现。
- 代码 review：场景里搜 `setDepth(`，只允许 `LAYERS.*` / `characterDepth()`；搜 `img.ch01.` 旧 key 应为 0。

## 6. 变更记录

- v1.0（2026-10-25）：第一章第一节落地；新增 `LAYERS`、`CH01_ASSET_KEYS`、`PlayerActor`、`Ch01DormRoomView`、`CgOverlay`；资源按 map/character/cg/battle 分目录。

## 8. 过场（cinematic）的两条硬规则（2026-10-31 补，踩过坑）

1. **镜头推拉只能缩放「世界层容器」，不能改 `cameras.main.zoom`。**
   相机 zoom 会把 Compose 页面（对话框）一起放大，出现「镜头一推，对话框飞出屏幕」。
   做法：地图与角色都 add 进一个 `worldRoot` 容器，推拉 = 改容器的 `scale` 与位置（以屏幕中心为锚点）。
2. **贴在屏幕上的东西，depth 只能取 `SCREEN_LAYERS`。**
   立绘/遮幅/字卡/速度线属于屏幕层，必须高于 `LAYERS.debug` 且低于 `UI_ROOT_DEPTH`；
   以前用 40–46 这种小数字，结果立绘被角色挡住、黑边压不住人物——现已归入 7000 段。

`test/render-layers.test.ts` 里有两条守卫：屏幕层区间有序（且低于 UI 根），以及
`cinematic-director.ts / portrait-layer.ts / ch01-palace-scene.ts` 里出现写死的 `setDepth(数字)` 直接失败。

## 迷雾渲染：从「格子方块」到「累积暗幕 + 射线扇形」（2026-11-01）

用户要求「视野是扇形或者圆形的，不是固定格子」。改法只动渲染层，判定完全没变。

**判定仍然是格子**：`visibleTiles()` 继续返回 `col,row` 集合，巡逻/背刺/发现判定全用它。改判定等于重做关卡平衡，不做。

**渲染换了两样东西**：

1. **连续朝向**：`facing` 只有 8 档，扇形会每 45° 跳一下。场景新增 `headingRad`（由输入向量 `atan2` 得来），`facing` 只负责选贴图。
2. **累积暗幕**：`LAYERS.fog` 上不再是一堆 `fillRect`，而是一张 **CanvasTexture**（房间尺寸 ÷8 = 384×768，显示时 8× 线性放大）：
   - 创建时整张填 `#05060a`；
   - 每次视野更新（100ms 节流，且只在玩家挪动 >6px 或转向 >0.02rad 时触发）用 `destination-out` 把**扇形多边形**擦掉；
   - 擦除是累积的 —— "已探索"天然等于历代扇形的并集，**边界是弧线不是台阶**，且不需要另存一张探索图；
   - 扇形边缘用径向渐变淡出（射程 55% 内全亮，到边缘归零），脚下 2.5 格另擦一圈柔光圆。

**射线**：`src/map/core/vision.ts` 新增 `castRay()`（DDA 逐格步进，撞到 `blocksSight` 的格子即停）与 `castVisionPolygon()`（视锥内均匀打 72–96 条射线连成多边形）。于是**墙和柱子后面会真的出现影子**，这是格子版做不出来的。敌人视锥 (`LAYERS.markers+20`) 同样改成扇形。

**开销实测**（390×844，Chromium）：待机 58fps / 行走 59fps / 关掉暗幕 60fps —— 暗幕约 1–2fps。

**坑**：
- 多边形只给弧上的点，直接 `closePath()` 会连成一道弦，把玩家自己那格擦不到（贴脸一条暗缝）。必须 `moveTo(脚下)` 再连弧 → 画成「扇形」而不是「弓形」。
- DDA 里"到下一条格线的距离"必须减去原点坐标；写成绝对坐标会让**正方向**（右下）的射线永远打空，扇形只剩脚下那圈光。四象限都要有单测。
- `RenderTexture.erase()` 在这套 Phaser 下不稳定（整张没变黑），换 CanvasTexture + `destination-out` 一次就对。

### 玩家视野收回「略超一屏」的有限射程（2026-11-30）

用户原话：**「玩家视野不再设成无限了。比屏幕的高度远一点就可以。」**

- 射程从「房间对角线」改成 `getViewportPlan().designHeight * 1.2`（390×844 上 ≈ 1870px ≈ 39 格）。
- 玩家在屏幕中心，到屏幕上下边只有 `designHeight/2`，所以**屏幕内依旧全亮、看不出视野边界**；
  但站在一处不会再点亮一屏之外的走廊 —— 迷雾恢复「一段一段摸过去」的节奏，`tilesInPolygon()` 的格子数也降下来。
- 判定方式不变（射线多边形 → 反推格子），只是 `range` 从无限变有限；`castVisionPolygon` 本身早就按 `range` 停下，
  所以这次是**一个常量**的改动 + 一条纯逻辑护栏（`test/kitchen-vision-range.test.ts`）。
- 历史的「无限射程」记录保留在下一节，作为演进过程；**当前实现以上面这条为准**。

### 玩家视野改为「射程无限，只受墙阻挡」（2026-11-01，已被 2026-11-30 取代）

用户要求：「把玩家（非怪物）视野半径改成无限的（受墙壁阻挡）」。
- 射程直接取房间对角线（`Math.hypot(w, h)`），射线撞墙即停，所以"无限"落到画面上就是"到墙为止"。
- **判定也跟着改了**：`visibleTiles()` 是「全房间每格算一次 LOS」，无限射程下每次 2048 格 × 上千采样，直接卡死。
  改成先算射线多边形（遮挡已经在里面），再用 `tilesInPolygon()` 反推格子集合（格心在多边形内，或离边界 < 半格 → 算看见）。
  渲染和逻辑共用**同一份多边形**，不会出现"看得见却没算看见"。
- 敌人视野不变（仍是各自 `rangeTiles`），只有玩家是无限的。
- 实测：灶房正中朝上，扇形最远打到 39.2 格（原来是 7.5 格），可见格 505，fps 58。
- 坑（第二次踩）：`castVisionPolygon()` 只给弧上的点，`tilesInPolygon` 如果直接拿它做点内判定，
  靠近玩家的那块会被判成"外面"——必须把圆心补进多边形才是扇形。渲染和判定两处都要补。

### 已探索区域压暗（2026-11-01 晚，用户「压暗」）

之前是「探索过 = 永久全亮」，配上无限射程，走一遍整张图就全亮了，没有"我在哪、哪儿去过"的层次。
现在暗幕是**三层**：

| 状态 | 暗幕不透明度 | 读法 |
| --- | --- | --- |
| 没探索过 | 255（全黑） | 什么都看不见 |
| 探索过但当前不在视野里 | ≈71（压暗） | 看得见地形，但明显暗一档 |
| 当前视野内 | 0（全亮） | 正常亮度 |

实现要点：
- 新增一张 **`exploredCanvas`**（同尺寸 CanvasTexture）当"看见过多少"的遮罩：**白色累积**（`source-over`），
  0 = 没去过、1 = 去过。和暗幕分开存，因为暗幕要每帧重算。
- 每次视野更新：先把扇形画进遮罩（积累），再用遮罩**重画整张暗幕**：
  全黑铺底 → `destination-out` + `globalAlpha = EXPLORED_DIM` 把遮罩挖掉 → 再用 `destination-out` 画当前扇形。
- `EXPLORED_DIM = 0.72`（一个常量调档位，调小＝更黑）。
- 开销：待机 56fps / 行走 58fps（比两层时低 1–2fps）。

**踩的坑**：遮罩的语义一开始写反了——在遮罩上做 `destination-out`（记"剩余黑暗"），
渲染时又用 `destination-out` 把遮罩从暗幕里挖掉，两次取反等于没压暗，而且**越探索越黑**。
判据：量一下雾的 alpha，期望是 `探索过 ≈ 255×(1-0.72) ≈ 71`、`未探索 = 255`、`视野内 = 0`。

## 设备倍率与视口重排（2026-11-02 修「手机上对话框/轮盘偏移」）

用户手机截图：对话框左边被切、摇杆整个跑出屏幕。

根因：`planViewport()` 原来按「物理像素 / 720」算渲染倍率（dpr 3 的手机会到 2.5），
配合 `MVVMPlugin.configure({ designResolution })` 本来是想让 UI 走设备分辨率。
但 UIRoot 实际没有跟着放大，而相机 `setZoom(scale)` 把整页放大了一档 →
HUD 的坐标和屏幕对不上，越靠边越明显（摇杆在角落，所以直接飞出去）。

修法两条：

1. **渲染倍率钉死 `scale = 1`**（`src/app/viewport.ts`）：画布缓冲 = 设计尺寸，交给 CSS 放大。
   `gameSize === designSize`，相机 zoom=1，HUD 与设计坐标 1:1。代价是高 DPR 手机上像素略软。
2. **视口变化要重排**（`watchViewport`）：真机 WebView 常在启动后变一次 `innerHeight`（系统栏/全屏切换）。
   设计框是启动那刻算的，不重算就会留黑边 + HUD 按旧框排。现在检测到显著变化就按新尺寸重新加载一次
   （`sessionStorage` 防抖，每个尺寸只重载一次）。

顺带把 `MAX_DESIGN_HEIGHT` 从 1600 提到 **1700**：19.5:9 的手机要 1613，卡在 1600 会留 13 设计像素黑边。

验收：360×780 / 390×844 / 394×644 / 428×960 / 430×932 五个视口，canvas 全部等于视口、黑边 0。

## 慈宁宫地景与立物层（2026-12-19 美化版）

- **水域（2026-12-20 邮件 268 起，唯一真值 `src/world/cining-water.ts`）**：从下到上严格递增——
  `background(0)` 地形底图（水底渐变/水纹/浮瓣/池岸；荷叶已拆出不再烘焙）
  `< CINING_WATER_LAYERS.ripples(101)` 水纹/落瓣 Graphics
  `< koi(102)` 8 条锦鲤（`buildKoi()`，`setDepth(CINING_WATER_LAYERS.koi)`，不改鱼 alpha/tint）
  `< surface(102.2)` 整池半透明水面罩层 Graphics（`buildWaterSurface()`，按 `CINING_MAP_WATER_RECTS` 的 3 个矩形铺同一 `CINING_WATER_SURFACE = { color: 0x4c7b74, alpha: 0.30 }`：南池西/东水带 + 北池一致）
  `< decor(102.4)` 拆出的荷叶/莲苞装饰层 `CINING_MAP_WATER_DECORS`（`water-deco-{2,3,4,5}.webp`，RGBA 透明底、与地形同块同坐标，`buildWaterDecor()`）
  `< C4 bridgeDeck(103)` 桥面容器（`cining-puzzles-art.ts` `CiningBridgeVisual`，未升起沉 34px/alpha 0.22）与 C4 水槽/门扇 `props+3..+7`
  `< LAYERS.fog(500)` 白雾三态
  `< LAYERS.characters(1000–1900)` 角色/敌人/宝箱/立物。
  因此大顺序恒为 **鱼 < 半透明水面/荷叶 < 桥面 < 白雾 < 角色/芦苇**；`CiningGarden` 的 `debug()` 暴露 `waterSurfaceRects: 3`、`waterDecorBlocks: 4`、`koi: 8`。`test/cining-water-occlusion.test.ts` 断言 `ciningWaterDepthOrder()` / `ciningWaterLayersOrdered()` 与 C4 桥面 `LAYERS.props+3`、白雾 `500`、角色 `1000` 的交叉顺序。
- **立物与装饰分类**：8 丛芦苇仍是独立 standee（`CINING_MAP_STANDEES` 中 `name:'reeds'`，根格都在水内：西 3 / 东 3 / 北 2），深度 `ciningPropDepth(y)` = 1289–1577（>500 白雾、>102.4 荷叶），显隐/alpha 仍由 `cining-garden-reveal` 按白雾三态收敛，本次未改其逻辑；6 簇荷叶（南池西/东各 2、北池 2）由底图拆成 decor 层（`CINING_MAP_WATER_LOTUS` 记录根底中心与包围盒供验收），同样在 `fog` 之下随底图一起被白雾遮罩。其余树/牡丹/叠石/石灯/绿篱/玉簪共 84 处/10 类仍走原 `ciningPropDepth(y)` 前后遮挡；`petals` 落瓣堆仍烘底图，半截檐 `eave`/残碑 `stele`/白石栏 `rail`/望柱 `post` 已删除。未探索剪影 `fog+1`(501)。地景不接管 C4 的门/桥/四狮/水槽。
- 历史记录：2026-12-19 美化版曾写「lotus/petals 已烘入底图、南池倒影 props+2、北池倒影 props+3」；北池倒影于 260-B 删除、南池倒影于邮件 263/锦鲤替换删除；邮件 268 起荷叶不再烘入底图，改走 `decor 102.4`。`docs/CINING-VISUAL-REVIEW.md` §13 记录对照、GIF 与像素证据。

### 高处屋檐 / 墙体的 overhead 纵深层（2026-12-25 邮件 uid=277 第 5 条 · 契约）

- **问题**：金琉璃屋檐 / 屋面烘焙在 8 块地形底图（`LAYERS.background = 0`）里，永远低于所有立物/角色；
  石狮（`CiningLionVisual`，深度 `ciningPropDepth(base.y + 12)`，1000–1900 带）的须弥座一和南侧墙檐像素重叠，
  就会把屋檐压在下面（实测：SE 石狮 [28,27] 底座 × 墙行 28 cols 24–28 的屋檐；SW 石狮 [20,27] 南侧墙行 29 同理）。
- **契约真值** `src/world/cining-overhead.ts`：
  - `ciningOverheadDepth(bottomY)` 直接转调 `characterDepth(bottomY, 72*96)`——与 `ciningPropDepth`、角色、敌人、宝箱同一张 y 表；
    底缘 y 更大（更靠南）画得更晚；`ciningOverheadCovers(propFootY, runBottomY) = propFootY < runBottomY`。
  - `ciningOverheadReveal(tileKeys, visible, explored)` 与立物/石狮雾三态同源（`ciningRevealFromState`，不写死雾数值）：
    段内任一格 `visible` → alpha 1；否则任一格 `explored` → `1 − ciningFogAlpha('explored')`；否则隐藏。
  - 元数据 `CINING_MAP_OVERHEAD`（`src/world/cining-map.gen.ts`，由 `tools/compose-cining-map.py` 从 `draw_walls` 实际画到的
    `walls − skip_walls` 格按行合并、跨 24×18 底图块切开，共 55 段：源纹理矩形 `sx/sy/sw/sh` + 世界设计矩形 `x/y/w/h` +
    `bottomY = y + h`）。**不新增图片资源 / 资源 key**：运行期 `ciningOverheadCells()` 把 55 段展开成**逐墙格**裁帧
    （1652 格；`texture.add('overhead-<sx>-<sy>', 0, sx, sy, 48, 48)`，源 48px/格 → 96 设计 px/格），
    `CiningGarden.buildOverhead()` 按 `setDisplaySize(96, 96)` 与 `setDepth(ciningOverheadDepth((row+1)*96))` 重绘。
    **必须按格而不是整段**：白雾三态按格（`visible`/`explored` 集合）判定，整段 5×2/2×11 共用一张图时任一格被环境光/视锥
    擦亮就会把整段（含雾里未看见的部分）一起点亮 = 穿雾漏光；按格裁帧后每格只跟随自己那格的雾态（unknown 隐藏不产生绘制）。
    `syncOverhead()` 每帧按 `visionRevision` + explored 引用/大小做闸门收敛（世界暂停时也收敛；`destroy()` 清理）。
- **层级结果**：`background(0)` 仍烘地砖/水面/墙檐底图 → `…` → `fog(500)` + `mist(501/501.6)` → `characters/立物/角色/敌人/石狮/overhead 墙格(1000–1900)`
  （全部按同一 `characterDepth` 表排序；墙檐段 visible 时与底图像素逐像素重合，explored 时按 `1 − exploredAlpha` 半透明，
  unknown 隐藏，不穿雾/不破坏探索记忆）→ `effects/cinematic/...`。性能：55 个 Image、零额外纹理/解码，雾态重算只在
  `visionRevision` 变化时发生。
- **以后新增任何高出地面的墙檐/屋顶/立物**：必须按上面同一张 y 表与雾三态比较（立物走 `ciningPropDepth`，墙檐/屋顶进
  `CINING_MAP_OVERHEAD` 或同一 `ciningOverheadDepth` 契约），**禁止**把会在视觉上压住角色的顶面结构只烘在 `background`，
  也禁止手写魔法 depth。改了墙格就重跑 `node/py tools/compose-cining-map.py` 并跑 `test/ch01-cining-mail277.test.ts`。
- 护栏：`test/ch01-cining-mail277.test.ts`（55 段覆盖全部真实墙格/互不重叠/在块内/不覆盖门桥格；SE/SW 石狮底座与屋檐重叠处
  `ciningOverheadDepth(run.bottomY) > ciningPropDepth(lionFootY)`；雾三态；garden 裁帧/深度/初始隐藏/静止不重算/销毁）；
  `test/cining-garden-north.test.ts` 图像计数含 `CINING_MAP_OVERHEAD.length`。
- 同批（不涉层级）：已探索雾 `CINING_FOG.exploredAlpha` 0.13 → 0.039（×0.30）；G2 触发收窄到沉桥可见区；
  开幕刺杀后 10 秒局内太监善变；善变中照镜被拒放行 G3-W；G7 等石狮转向完全落位（`lionsSettled`）。
  （2026-12-31 邮件 uid=291 起该公共真值再调回并最终按用户要求取 **0.40**，层序不变；见 `docs/CINING-IMPLEMENTATION.md` §291。）

## 区域地图面板屏幕层（2026-12-21 邮件 271 起，两关共用）

- 御膳房与慈宁宫的「地图」面板都由公共 `src/ui/area-map.ts` 的 `AreaMapOverlay` 建在**原生屏幕层**：容器 `setScrollFactor(0).setDepth(SCREEN_LAYERS.stamp + 2)`（=7042，压在 `stamp` 字卡 7040 之上、`cut` 7060 与 Compose `UI_ROOT_DEPTH` 10000 之下；不写魔法 depth），遮罩 `AREA_MAP_SCRIM = { color: 0x05060a, alpha: 0.88 }` 铺满设计画面，地图画布纹理由 `src/ui/area-map-draw.ts` 的 `drawAreaMap()` 现场绘制（整图或 8 块分块贴图 → 未探索 `#05060a` → 网格/分区名/可选标记 → 金点/外环/可选朝向扇形），标题/提示/关闭提示用 `makeSceneText` 并逐个 `setScrollFactor(0)`；纹理读的 key 只从 `CH01_KITCHEN_ASSET_KEYS.map.kitchen` / `CINING_ASSET_KEYS.map.terrain` 分组取。打开时两个场景都靠各自既有的 `mapOpen`（现在委托给 `AreaMapController.isOpen`）把世界更新与输入冻结，`hardPaused()` / `restoreControl()` 不改分层；`pointerdown` 监听与 160ms 防误触由 `AreaMapController` 统一收放，场景销毁时 `destroy()` 一并释放 `kitchen-map-preview` / `cining-map-preview` 纹理。护栏：`test/area-map.test.ts`、`test/kitchen-encounter-lifecycle.test.ts`、`test/cining-map-cache.test.ts`、`test/cining-scene.test.ts`。
