# 探索攻击反馈 / 演出公共控制器与同类表现漂移审计（邮件 260-A）

> 状态：有效 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

2026-12-20 · 范围：**只做探索层攻击表现组织方式**（公共控制器 + 同类表现审计）。
战斗敌人的攻击帧素材与北池树倒影是 260-B 的范围，**260-A 当时没有动**（后续 260-B 已落地，见 `CINING-IMPLEMENTATION.md`「260-B」与 `ASSET-CREDITS.md` §15.6.1/§39），260-A 没有动
`battle-ch01-scene.ts` / `keys.ts` / `bundles.ts` / 贴图 / 树倒影 / `compose-cining-map.py`，
也没有改任何玩法判定与数值。

用户邮件（uid 260）原话：

> 1. 为什么现在偷袭、攻击，角色都没动画了？慈宁宫的怪在战斗中的攻击动画也没生成。
> 2. 这里就没有这个树，水上显示倒影干什么？

用户随后在会话里补充拍板：

> 先回答我一下，为啥会出现御膳房偷袭有动画但是慈宁宫偷袭无动画的情况，两个场景间代码和逻辑没有复用吗？
> 并且慈宁宫接近怪的时候，也没有跟在御膳房一样怪脚下出现提示。难道就没抽公共逻辑，一个场景一个实现？这样不太好吧。

> 那就这么修吧，确保别的地方没这个问题，该交给公共的逻辑交给公共。

本文件记录 260-A 的公共控制器、两场景改动、同类表现审计表、护栏与实机取证。

## 1. 原因（修复前）

- 规则层已经共用：`src/ui/attack-target.ts`（状态词/颜色）、`src/map/core/stealth.ts` 的
  `resolveEngagement()`、`src/battle/layout.ts` 的 `meleeStrikePoint()`、
  `src/map/core/collision.ts` 的 `facingFromVector()`、`interactHint()`、玩家刺击帧条 `CH01_Q_BACKSTAB`。
- 但**表现层是两套私有实现**：
  - 御膳房 `ch01-kitchen-scene.ts` 有一套完整的 `attackTargetRing` / `attackLock` / `attackBadgeText` +
    `syncAttackFeedback` / `playAttackFeedbackSwitch` / `hideAttackFeedback`，以及 `onAttack()` 里 140ms 冲刺 +
    8 帧 `showStrikeFrame` + `flashStrikeHit`（目标红闪、相机白闪、斜斩、`impactRing`、`sparkBurst`）。
  - 慈宁宫 `world/cining-enemies.ts` 的 `beginStrike` 只起一个 320ms 的墙钟（reduced 180ms），到点
    `live.actor.flash` + `playStrikeFlash`（相机白闪 + 一条斜斩，没有 `impactRing`/`sparkBurst`，也从不调用
    `player.showStrikeFrame`）；`ch01-cining-scene.ts` 只画了一个 106×54 的私有 `attackRing`，没有锁定角标、
    没有 `◆ 目标名 · 状态` 头顶徽标。
  - 所以「御膳房有动作、慈宁宫只有闪一下」不是素材问题，而是**同一件事被写了两遍**。

## 2. 公共控制器（唯一真值）

| 文件 | 职责 |
| --- | --- |
| `src/world/explore-attack-controller.ts` | `ExploreAttackController`：锁定反馈与出招时间线的**唯一实现**（Phaser 层） |
| `src/world/explore-attack-plan.ts` | 无 Phaser 的纯参数/几何：常量、徽标收拢/顶部避让、脚环落点、冲刺几何、时长、切换动效参数（Node 可单测） |
| `src/ui/attack-target.ts`（未改） | 状态词 / 徽标文案 / 颜色 / 环透明度的唯一真值；控制器只调用，不重新判定 |

`ExploreAttackController` API：

| API | 说明 |
| --- | --- |
| `sync(name, state, anchor)` | 显示/更新锁定反馈：脚底椭圆环（156×64，`anchor.y + 8`、2px 描边、`attackToneAlpha`）、环下沿锁定角标（贴 `anchor.y + 8 + 32`）、头顶 `◆ 目标名 · 状态` 徽标（左右 56px 换边 + 相机 `worldView` 左右 12px 内收 + 顶部 `topReserve` 避让）；仅切换目标/状态时重建描边、重绘角标、播一次切换动效。`name=null`/`state='none'`/无锚点 = `hide()`。 |
| `hide()` | 收掉徽标 / 角标 / 脚环并停掉呼吸与放大 tween。 |
| `play(request)` | 一次出招：背刺音效 → 冲刺（`reduced` 0ms / 否则 140ms，`Quad.easeOut`，`speed` 等比缩放）→ `setStrikeOverride(true)` + 逐帧 `showStrikeFrame(CH01_Q_BACKSTAB)`（8 帧 × 55ms，帧 3 = 命中帧）→ 命中帧目标红闪 + 相机白闪 + 斜斩 + `impactRing` + `sparkBurst` + `onHit?` → 播完 `setStrikeOverride(false)` → 才调用 `onComplete`。缺帧条贴图时降级为「命中特效 + 80/260ms 等待 + 收势」，不断玩法。 |
| `cancel()` | 中止当前出招（不触发 `onComplete`）并复位玩家串帧。 |
| `destroy()` | 停止所有 tween/定时器、复位玩家串帧、销毁三件世界层对象、解绑 SHUTDOWN 监听。 |
| `playing` / `snapshot` | 只读：是否在演出；徽标文字/显隐/缩放、环显隐/透明度、角标显隐、出招帧号（验收用，不参与判定）。 |

`reduced` 口径：切换动效由纯函数 `exploreAttackSwitchMotion(reduced, state)` 给出——减弱动效下
`badgeScaleFrom=1 / badgeScaleMs=0 / ringPulse=false`，**不建任何 tween**；出招时 `reduced` 只把冲刺置 0、
命中特效时长/线宽缩短，帧条仍按 8 帧播完（与御膳房现状一致；慈宁宫旧实现是 180ms 墙钟、无帧条）。

**不在控制器里的东西（仍归各场景）**：目标选择、`resolveEngagement()`、谁先手、进战斗/变身的条件、
`strikeBusy/strikePlaying` 输入锁、草堆/飞行剧本特判、背刺时的「崩解」（`onHit` 回调）、结算分支
（背袭变身、进战斗、映影散场、掉钥匙、战利品、清怪、`CINING_FLOWER_ID` 变身）、camera 之外的转场
（dream-warp）和隐藏/锁定奖励等。控制器源码里不出现 `resolveEngagement` / `requestBattle` /
`beginEncounter` / `spawnLoot` / `beginDisguise` 等玩法字样（护栏会查去注释后的代码）。

## 3. 两场景改了什么

### 3.1 御膳房 `src/scenes/ch01-kitchen-scene.ts`

- 删除私有字段/常量/对象：`attackBadgeText` / `attackLock` / `attackTargetRing` / `attackBadgeKey` /
  `attackBadgeTween` / `attackRingTween`、`ATTACK_BADGE_OFFSET_X/Y`、`ATTACK_RING_WIDTH/HEIGHT`。
- 删除私有方法：`syncAttackFeedback` / `playAttackFeedbackSwitch` / `hideAttackFeedback` / `flashStrikeHit`。
- 创建 `this.attackFx = new ExploreAttackController(this, { reduced, topReserve })`；所有隐藏/同步改调
  `this.attackFx?.hide()` / `this.attackFx?.sync(...)`；`debugSnapshot` 的 `attackBadgeText` /
  `attackRingVisible` / `attackBadgeScale` / `attackRingAlpha` 改读 `attackFx.snapshot`（字段名与语义保留）。
- `onAttack()` 只保留：草堆特判 → `engagementFor` → 清按钮/关反馈 → 设 `strikePlaying` / 关摇杆 / 退潜行 →
  `attackFx.play({ player, from, target, tileSize, targetActor, onHit, onComplete })`；
  `onHit` 里 stealth 才 `target.dissolve`；`onComplete` 里恢复 `strikePlaying=false` 并走原来的分支：
  stealth = `removeClearedEnemy` / `recap.ambushes++` / `spawnGroundDrop` / `beginStealthDisguise`；
  否则 `beginEncounter({ clearedId, chasers: 1, kinds, initiative, chase, skipCatchDelay: true })`——参数逐字未改。
- 背刺帧条、冲刺参数、命中特效、音效（0.9）现在只有控制器一处实现。

### 3.2 慈宁宫 `src/world/cining-enemies.ts` + `src/scenes/ch01-cining-scene.ts` + `cining-context.ts`

- `cining-enemies.ts` 删除 `StrikeRuntime`、`private strike`、`beginStrike` / `updateStrike` / `finishStrike` /
  `playStrikeFlash`；新增 `private readonly attackFx: ExploreAttackController`（一个实例）与
  `private strikeResult`、`finishStrikeResult()`。
- `attack()` 的四个分支全部走 `playStrike(live, echo, onComplete)`（内部 `attackFx.play`）：
  - 映影正面/侧面：先播同一段冲刺 + 刺击帧条，收势后 `endEcho('spotted')`（提示文案不变；**语义说明见 §6**）；
  - 映影背后：收势后 `finishBackstabEcho`（`clearEcho(true)` → `beginDisguise({ ...spec, id: CINING_FLOWER_ID,
    kind: 'eunuch' })` → notify）；
  - 活怪非 stealth：出手时先按**原位置/朝向**构造 `CiningBattleRequest`
    （`chasers:1 / kinds / initiative / chase / keyHolder / clearedIds / point: battlePoint()` 逐字保留），
    再 `playStrike`，收势回调里才 `requestBattle(request)`；
  - 活怪 stealth：收势后 `finishBackstabLive`（摘怪 → `dissolve` → `addCleared` → 持钥者 `placeKeyDrop` →
    `spawnLoot` → `beginDisguise` → `updateAttackLabel`，逐字保留）。
- `playStrike` 里：出招前把下蹲贴图临时切回站姿（与御膳房一致），收势恢复；`volume: 0.85` 保持慈宁宫旧音量；
  `strikeDeadline = now + exploreStrikeDurationMs(reduced) + 400`（墙钟兜底：场景停步时 `attackFx.cancel()` +
  `finishStrikeResult()`，与旧实现一样会执行结算分支）。
- `update()`：`if (this.strikeBusy) { 到点兜底; return; }`（世界冻结、巡逻/曝光不推进，与原 `if (this.strike)` 一致）；
  `battlePending` / `isWorldPaused()` 时额外 `attackFx.hide()`。
- `updateAttackLabel()`：仍只读 `resolveTarget()` 的 `resolveEngagement()` 结果 → `attackStateFromReason` →
  `interactHint(attackVerbFor(state), CINING_ATTACK_KEY)`；然后 `attackFx.sync(name, state, anchor)`。
  名字取 `live.spec.label ?? echo.spec.label`，锚点取 `live.unit.position ?? echo.walker.position`。
- `busy`：`strikeBusy && now < strikeDeadline` 或 `battlePending && now < battlePendingUntil`（口径不变）；
  `canAct()` / `handleRoomChange()` 的 `strike` 判改读 `strikeBusy`；`resumeAfterReturn()` 改 `attackFx.cancel()`；
  `destroy()` 调 `attackFx.destroy()`；`beginDisguise` / `startEcho` 等有 `attackFx.hide()`。
- `ch01-cining-scene.ts`：删除私有 `attackRing` 字段、创建、同步与 destroy；三处原来写 `attackRing.setVisible(false)`
  的地方改调 `this.enemies?.hideAttackFeedback()`；上下文新增可选 `safeAreaTop: () => this.mvvm.root.safeAreaInsets.top`；
  `debugSnapshot()` 新增 `attackBadgeText / attackRingVisible / attackRingAlpha / attackLockVisible /
  attackBadgeScale / attackStrikePlaying / attackStrikeFrame`（来自 `enemies.debug().attackFx`）。
- 场景冻结分支从 `player.moveTo(player.position, facing, false, 0)` 改成 `player.sync()`：因为 tween 在
  Phaser 的 UPDATE 阶段**先于 scene.update** 更新，冲刺的 `moveTo(..., walking=true, 16)` 会被每帧的
  `moveTo(false, 0)` 清掉 `pose.walking`，改成 `sync()` 只重贴当前姿态、不再抹掉冲刺的行走帧（只影响表现）。
- 控制器顶部避让：`safeAreaTop() + 184`（页眉 ~149 + 提示行之下），与御膳房 `safeAreaInsets.top + 184 + 40 + 22`
  同一口径；左右收拢和 12px 边距共用同一份 `exploreAttackBadgeLayout`。

## 4. 同类表现漂移审计

对比御膳房与慈宁宫探索层的同类交互表现。判定分四类：**已共用** / **同规则同表现却漂移（该合）** /
**规则不同不能硬合** / **只一个场景有（设计使然）**。

| # | 表现 / 系统 | 御膳房（改前） | 慈宁宫（改前） | 判定 | 本轮处理 |
| --- | --- | --- | --- | --- | --- |
| 1 | 攻击锁定反馈（脚底环/角标/头顶徽标） | 私有 156×64 环 + 角标 + `◆ 目标名 · 状态`（A08） | 只有私有 106×54 环，无角标、无徽标 | 同规则同表现漂移 | **已合并**进 `ExploreAttackController.sync()`（两场景同一尺寸/颜色/呼吸/收拢） |
| 2 | 出招时间线（冲刺/帧条/命中反馈/收势/音效） | 140ms 冲刺 + 8 帧 + 红闪/白闪/斜斩/冲击环/火花 + 音效 | 320ms 墙钟；无玩家动作/帧条，命中只有红闪 + 相机闪 + 斜斩 | 同规则同表现漂移 | **已合并**进 `ExploreAttackController.play()`；慈宁宫补齐帧条与冲击环/火花 |
| 3 | 攻击目标选择 / 结算判定 | `resolveEngagement()` + `findAttackTarget()` + 草堆/飞行剧本 | `resolveEngagement()` + `resolveTarget()`（活怪/映影，映影先 `gradeAmbush`） | 规则层共用；候选集与剧本不同 | **保留各自**（不硬合；控制器不碰判定） |
| 4 | 攻击搜索半径/背刺半径 | `ATTACK_RANGE_TILES` / `BACKSTAB_RANGE_TILES`（`stealth.ts`） | 同常量 | 已共用 | 保持 |
| 5 | 交互金圈 | `highlightRing` 180×78、2px `GOLD` 0.75、depth `markers+10` | `highlightRing` 72×36、3px `#ffd166` 0.92、depth `markers+8` | 同类但**风格参数不同**（没有错，但不一致） | **报告后续**（可抽公共 ring 组件/常量；本轮不动，避免影响 258/259 刚验收的立物/金圈画面） |
| 6 | 交互提示文案 / 键位 | `interactHint()` → 底部 `interactLabel` | 同 `interactHint()` → 底部 `interactLabel` | 已共用（`ui/interaction-hint.ts`） | 保持 |
| 7 | 攻击键动作词 / 状态色 | `attackVerbFor()` / `attackToneColor()` / `attackToneAlpha()`（`ui/attack-target.ts`） | 同 | 已共用 | 保持（控制器也只调这三个超集函数） |
| 8 | 背刺后 10 秒伪装（替身/倒计时/收尾） | `beginStealthDisguise` / `syncStealthBadge` / `endStealthDisguise`：PairActor 木偶替身 + 头顶电子屏（112×50）+ HUD 隐藏攻击键；`STEALTH_DISGUISE_MS` | `beginDisguise` / `updateBadge` / `endDisguise`：`CiningDisguiseBody` + 头顶电子屏（`DISGUISE_BADGE_OFFSET=300`）+ HUD「善变 名字 倒计时」+ 镜子身份/花匠身份；同样 `STEALTH_DISGUISE_MS` | 规则同源（10 秒；`formatStealthCountdown`/`stealthCountdownCritical` 已共用），但替身 actor、电子屏绘制、身份判定/HUD 各自实现 | **报告后续**（可抽公共倒计时电子屏/变身收尾小件；涉及两套替身与身份规则，本轮不动） |
| 9 | 御膳房 60 秒「善变」（老肯/老麦剧本） vs 慈宁宫「映影」 | 60 秒剧本变身 + 疑心/应答 | 10 秒映影替身/重映 | 规则完全不同 | **不合**（保留各自状态机） |
| 10 | 变身/收尾的闪光与音效 | `beginStealthDisguise` flash(60/150,150,240,255) + transform 0.35；`endStealthDisguise` flash(40/110,235,250,255) + 0.3/rate1.2 | `beginDisguise` flash(60/140,…)+0.32；`endDisguise` flash(40/110,…)+0.28/rate1.2 | 近似重复、参数略异（同源） | **报告后续**（可抽 `transformFx` 小函数）；本轮不动 |
| 11 | 宝箱 | `KITCHEN_CHESTS` + `ChestView` + `chestOpened` + `FieldBag` + `destroyExplorePickup` | `CINING_CHESTS` + **同一 `ChestView`** + `FieldBag.openCiningChest` + **同一 `destroyExplorePickup`**；可见性/已开压亮规则不同 | 表现组件已共用（2026-12-20 邮件 263 起奖励表现统一为寝室 `DormPickup` 卡片；开箱音 `ciningSfx.chestOpen` 共用）；开箱规则/存储按各自周目模型 | 保持（规则不同，不硬合） |
| 12 | 地面拾取 | `groundDrops` 私有精灵/光晕/呼吸，`DROP_PICK_RADIUS=132` 仅看距离；`dropsForKitchenKind`/`dropSummaryText`/`dropBundleTint` | `markers` 私有 container + 地面铜钥优先；`CINING_PICKUP_TILES=1.15` 且要 `hasLineOfSight`（隔墙拿不到）；`dropsForCiningKind`/`dropSummaryText`/`dropBundleTint` | 掉落表/摘要文案/颜色已共用；拾取规则不同（视线/半径/钥匙）；标记视觉各自实现 | **保留规则**（不同）；标记视觉组件化**报告后续** |
| 13 | 出口 / 门交互 | 传膳门交互点 + 对话/门开（剧情门） | `openKitchenExitConfirm`（共用弹窗）+ 北出口 action + 身份门/铃门/双闩/四狮机关 | 规则不同；退出确认弹窗已共用 | 保持 |
| 14 | 草堆偷袭 / 看飞机秒杀 | `doTakedown()` / 飞行刺杀（剧本秒杀） | 无 | 剧本专属 | 保留（不属于普通出招控制器） |
| 15 | 视野 / 视锥 / 雾 | 视野多边形 + 暗幕（`FOG_RT_SCALE`）+ 暖色视锥描边 | 视野多边形 + `CiningFog` 三态白雾 + 暖/冷视锥描边 | 几何判定已共用（`vision.ts`）；介质/规则不同（室内暗幕 vs 室外探索雾记忆） | 不硬合（规则不同） |
| 16 | 敌人受击红闪接口 | `KitchenEnemy.flash(color, ms)` | `CiningEnemyActor.flash(color, ms)` | 各自演员实现，接口一致 | 控制器只依赖最小接口 `{ flash(color, ms) }`，不合并演员 |
| 17 | 草堆可偷袭状态（已躲藏 + 老肯走近） | 专属 | 无 | 剧本专属 | 保留（仍走控制器 `sync(ken.name,'backstab',…)`） |

### 已处理

1. 锁定反馈（环 156×64 + 锁定角标 + 相邻角标 + 头顶徽标 + 相机边缘收拢/顶部避让 + 切换/呼吸动效）→
   公共 `ExploreAttackController`（两场景同一份）。
2. 出招时间线（冲刺/镜像/帧条/命中回调/红闪/相机闪/斜斩/冲击环/火花/收势/缺帧条降级/reduced/speed/音效）→
   公共 `ExploreAttackController.play()`（两场景同一份）。
3. 删除两套私有实现与慈宁宫场景私有 `attackRing`；新增源码级护栏禁止回归。
4. 顺带修正慈宁宫「冲刺时 scene.update 每帧 `moveTo(false,0)` 会抹掉冲刺行走帧」的帧序问题（改 `sync()`）。
5. 顺带把慈宁宫进战请求的 `point` 在冲刺前算好，保证战败返场点不被冲刺位移带偏。

### 报告为后续项（本轮有意没做）

- ~~交互金圈的尺寸/颜色/深度两场景不一致（#5）：可抽公共「可交互金圈」组件或常量表。~~ **2026-12-31 已完成**：统一 `EXPLORE_HIGHLIGHT_RING`（180×78 / 2px `0xd8b76a` 0.75 / `effects+2`），见 `docs/EXPLORE-ARCHITECTURE.md` §9。
- 10 秒伪装的替身 actor / 头顶电子屏 / 收尾闪光音效（#8、#10）：规则同源、代码两套，参数略异；**2026-12-31 头顶电子屏已统一为 `DISGUISE_BADGE`（112×50 / 柔光 / 两位秒数 / 末 3 秒 `#ffd79a`），坤宁宫「太监 Ns」废除**；替身 actor / 收尾闪光音效仍待收敛。涉及
  两套替身（PairActor 木偶 vs `CiningDisguiseBody`）与慈宁宫身份机制，建议另开一棒，不塞进攻击控制器。
  （2026-12-20 邮件 265：只把「变身中攻击槽 → 恢复键」的映射 / 文案 / 图标 / 恢复入口抽成公共
  `src/ui/attack-slot.ts` 并接入两场景，替身 actor / 电子屏 / 收尾闪光仍是两套，未合并；详见
  `docs/CH01-ACCEPTANCE.md` §65。）
- 地面标记/掉落视觉组件（#12 的表现部分）：规则不同（视线判定、钥匙优先），只可统一外观，不可统一判定。
- 慈宁宫「映影」正面/侧面的 `gradeAmbush === 'back'` 提示（「还差半步」）没有走动画（与旧语义一致）；
  其余映影攻击/背刺已走同一时间线。

## 5. 护栏与测试

- 新增 `test/explore-attack-shared.test.ts`（21 条）：
  - 纯函数单测：锁定反馈常量（156×64 / 偏移 / 8 / 56 / 280 / 12 / 140 / 红闪色）、帧条 8×55=440 与命中帧 3、
    `exploreStrikeDurationMs`（普通 580 / reduced 440 / speed 2 → 290 / 220 / 非法倍率回退）、
    `exploreAttackRingPose`、`exploreAttackBadgeLayout`（默认右侧、换左侧、左右边界收拢、右侧可用边界、
    顶部避让 `view.top + topReserve`、够高时保持头顶 280）、`planExploreStrike`（右/左镜像/下/斜向 facing 与
    `meleeStrikePoint` 落位）、`exploreAttackSwitchMotion`（普通 1.14→1/180ms/可偷袭呼吸 780ms；
    reduced 下全部静态、不建 tween）；
  - 源码护栏：两场景/模块都 import 并使用公共控制器；御膳房旧字段/方法/常量（`attackTargetRing` /
    `syncAttackFeedback` / `playAttackFeedbackSwitch` / `hideAttackFeedback` / `flashStrikeHit` / `attackBadgeText` /
    `attackLock` / `ATTACK_BADGE_OFFSET` / `ATTACK_RING_HEIGHT` / `showStrikeFrame` / `setStrikeOverride` /
    `impactRing(` / `sparkBurst(`）消失；慈宁宫 `cining-enemies.ts` 无 `StrikeRuntime` / `beginStrike` /
    `updateStrike` / `playStrikeFlash` / `private strike:` / 帧条/override 调用/`sparkBurst`/`impactRing`；
    慈宁宫场景无 `attackRing` / `attackToneColor` / `attackToneAlpha`，改为 `enemies.hideAttackFeedback()`；
    `src/` 里 `.showStrikeFrame(` 与 `.setStrikeOverride(` 只有控制器调用，`attackTargetHint(` 只有
    `attack-target.ts` 定义 + 控制器调用；命中反馈/背刺音效只在控制器一份；控制器有 SHUTDOWN 监听、
    `finishStrike` 先 `setStrikeOverride(false)` 再 `onComplete`、`destroy` 先 `cancel()`；
    控制器去注释代码里不出现 `resolveEngagement` / `requestBattle` / `beginEncounter` / `spawnGroundDrop` /
    `spawnLoot` / `placeKeyDrop` / `beginStealthDisguise` / `beginDisguise` / `CINING_FLOWER_ID`，且慈宁宫
    四条结算分支仍逐字保留（`finishBackstabEcho` / `finishBackstabLive` / `endEcho('spotted')` /
    `keyHolder: live.spec.keyCarrier` / `clearedIds: [live.spec.id]` / `CINING_FLOWER_ID` / `placeKeyDrop` / `spawnLoot`）。
- 更新受影响的旧护栏（保留原语义，仅把真值文件换成公共控制器或新方法名）：
  `test/ch01-kitchen-attack-feedback.test.ts`（7 条，仍守 A08 的「徽标只写 ◆ 目标名·状态 / 底部唯一出口 /
  判定同源 / 六态 / 目标定位 / 主题与 reduced / 草堆可偷袭」）、`test/ch01-kitchen-backstab-drops.test.ts`
  （切片终点改 `removeClearedEnemy`）、`test/kitchen-encounter-lifecycle.test.ts`（断言 `attackFx.play` +
  控制器里的 `setStrikeOverride`/`showStrikeFrame`）、`test/cining-enemies-wiring.test.ts`（四个 `playStrike`
  分支、`request` 在冲刺前构造、`finishBackstabEcho` / `finishBackstabLive`、`strikeBusy` 换旧 `strike`）、
  `test/battle-defeat-wiring.test.ts`（御膳房 `chase: engagement.reason === 'chase'` 改从 `onAttack` 读）、
  `test/d05a-icons.test.ts`（锁定角标断言改到控制器）。
- `pnpm check`：**通过**——`pnpm typecheck`；vitest **245 文件 / 2599 用例**；`assets:check` **406 key / 406 url**；
  `assets:pass` 可走格 **509 / 1782**（与 RoomDef.ascii 完全一致）。日志 `.evidence/email/260-a/check.log`。
  本轮没有新增/改资源键（406 与 259 收尾时一致）。

## 6. 判定语义变化说明（只改表现顺序，不改判定）

- **慈宁宫活怪普通/先手/遭遇攻击**：旧实现是 `attack()` 里同步 `requestBattle`（角色无动作）；
  现在先播公共出招（默认 580ms；reduced 440ms），收势后再 `requestBattle`。谁先手、`chasers/kinds/keyHolder/
  clearedIds/point/chase/initiative` 在出手时按**出手前的位置/朝向**算好，逐字未改。
- **慈宁宫映影正面/侧面**：旧实现立刻 `endEcho('spotted')`；现在先播同一段出招（玩家冲向映影），
  收势后再 `endEcho('spotted')`。提示文案「映影停下来看了你一眼，散在了墙影里。」逐字未改，
  仍不进战斗、不给身份、不写 cleared；区别只是散场发生在动作之后（推荐口径）。「还差半步——贴到背后再动手。」
  的背面提示仍不走动画，与旧语义一致。
- **慈宁宫映影背后 / 活怪背后**：结果逻辑逐字未动，只是动作结束回调里执行。
- **慈宁宫出招时长**：从旧私有 320ms（reduced 180ms）变为公共时间线 580ms（reduced 440ms，冲刺 0ms）；
  期间 `strikeBusy` / `busy` 冻结世界与输入的语义与旧实现一致（墙钟兜底 400ms 余量）。
- **下蹲**：出招期间临时切站姿贴图，收势恢复；不改变场景 `sneak` 状态与曝光姿态。

## 7. 实机取证（390×844、DPR 2、`hud=0`、真 Chromium / CDP）

全部在 `.evidence/email/260-a/`（gitignored）；脚本 `capture-260a.mjs`（驱动）、`build-gifs.py`（拼 GIF/帧条）。
预览 URL：`?stage=scene.ch01.kitchen&phase=explore&spot=backstab&hud=0` 与 `?stage=scene.ch01.cining&hud=0`；
慈宁宫用预览定位（与 258/259 相同的 `player.moveTo` + `camera.centerOn` 摆位，在站桩金吾卫背后 0.6~1.55 格），
真实 `K` 键（CDP `Input.dispatchKeyEvent` KeyK/75）触发出招；御膳房先按一次 K 确认攻击教程（教程不代开战）再按 K 出招。

| 场景 | 截图 / 帧条 / GIF | 测量 |
| --- | --- | --- |
| 御膳房 · 锁定反馈（背袭） | `screens/kitchen-lock-backstab.png` | `attackState=backstab`、`attackBadgeText=◆ 御厨 · 背袭`、`attackRingVisible=true`、环 alpha≈0.94（呼吸中） |
| 御膳房 · 偷袭逐帧 | `boards/kitchen-backstab-frames.jpg`（14 帧）、`gifs/kitchen-backstab.gif` | 出招 `playing=true` 581ms（采样 36 帧）；帧 0..7 首次出现 +164/+214/+263/+316/+381/+431/+481/+547ms；命中帧 3 ≈ +316ms（冲刺 140 + 3×55 = 305ms + 采样粒度）；位移 x 1200→1254（dash 右冲 54px）；贴图 `walk_right` → `backstab` 0..7 → 恢复 `right`；之后 `stealthDisguised=true`、倒计时 09 |
| 慈宁宫 · 锁定反馈（背袭） | `screens/cining-lock-backstab.png` | `attackState=backstab`、`◆ 金吾卫 · 背袭`、脚环/角标同屏（金环呼吸 alpha≈0.55） |
| 慈宁宫 · 锁定反馈（交战） | `screens/cining-lock-attack.png` | `attackState=attack`、`◆ 金吾卫 · 交战`（暗红）、环可见 |
| 慈宁宫 · 偷袭/背刺逐帧 | `boards/cining-backstab-frames.jpg`、`gifs/cining-backstab.gif` | `playing=true` 570ms（采样 28 帧）；帧 0..7 首次出现 +172/+215/+261/+319/+381/+445/+486/+550ms；位移 x 3235→3274；之后 `disguiseId=guard.east`、`disguiseLabel=金吾卫`、HUD「善变 金吾卫 09」+ 头顶电子屏 09、`拾取掉落` 出现（`screens/cining-after-backstab.png`） |
| 慈宁宫 · 普通攻击（进战斗）逐帧 | `boards/cining-attack-frames.jpg`、`gifs/cining-attack.gif` | `playing=true` 586ms（采样 28 帧）；帧 0..7 首次出现 +185/+227/+294/+334/+394/+450/+510/+548ms、命中帧 3 ≈ +334ms；位移 x 3163→3270；出招后进入 `battle-ch01`（`after.active=[battle-ch01, loader]`，`battleAt` 记录）；`screens/cining-after-attack.png` |

- 三张 GIF 各 14 帧（覆盖冲刺、8 帧刺击、命中特效/闪光、收势/结算，可见玩家确实在冲刺/刺击而不是只闪一下）。
- `report.json`：`consoleErrors=0`、`exceptions=0`、`consoleWarnings=0`；`storageBefore === storageAfter`（均为 `{}`，
  预览未写正式存档）。
- 绘制检查：`boards/lock-feedback-compare.jpg` 三联板（御膳房背袭 / 慈宁宫背袭 / 慈宁宫交战）——两场景同一套
  环 + 角标 + `◆ 名字 · 状态` 样式（仅各自顶部 HUD 下方避让）。

## 8. 遗留 / 未覆盖

- 260-B 的两件事在 260-A 当时未做、也未动相关文件：战斗敌人攻击帧素材（`battle-ch01-scene.ts` 等）与北池树倒影（地图合成/贴图）。**后续 260-B 已完成**：四条太监/金吾卫攻击帧接入公共查表与 `battle.kitchen`，北池倒影整套删除；证据/护栏/文档见 `CINING-IMPLEMENTATION.md`「260-B」。
- 未做实体手机 / Android WebView 验收；实机取证为桌面 Chromium（390×844 DPR2 模拟）。
- inline GIF 在取证目录（`.evidence/` 不入库）；本轮无 APK、无 git commit/push、无邮件发送。
- 审计表中列为「报告后续」的几项（交互金圈样式、10 秒伪装电子屏/替身/变身闪光音效的公共化、地面掉落视觉）
  未在本轮合，原因与边界见 §4。

## 9. HUD 层：攻击键「可偷袭」的视觉与提示音（2026-12-20）

用户原话：「当按钮从攻击变成偷袭时，增加音效提示，并且按钮出现阴影，以及边缘有类似霓虹彩灯的光照流转。」

- **公共装饰** `decorateAttackButton(button, state)`（`src/ui/attack-button-fx.ts`）：两套 HUD 的 `actionKey()`
  `tintSource` 分支各调一次。纯参数 `attack-button-plan.ts`（圆角矩形周界取点、等弧长彩灯、1800ms 相位、
  减弱动效静态、7 层柔边阴影 + 深影、240ms 入场）；色带 `src/theme/attack-neon-colors.ts`；
  每帧读 `button.appliedRect`，按钮销毁时摘 UPDATE 监听。
- **公共提示音** `AttackOpportunityCue`（`src/ui/attack-opportunity.ts`）：两场景各自
  `this.backstabCue = new AttackOpportunityCue()`，在可操作帧 `sync(ready, attackState.value)`；
  内部复用 `OpportunityCue` 的边沿判定，只在进入 `backstab` 的那一帧调 `audioDirector.playOpportunity()`；
  专属资源 `audio.sfx.opportunity`（core bundle），不再用点击音变调。
- 护栏 `test/attack-button-fx.test.ts`（9 条）；实机证据与截图见 `docs/CH01-ACCEPTANCE.md` §64。
