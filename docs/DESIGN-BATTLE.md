# 战斗系统设计（v3.3 · 十一点位四三四 / 无转向行动 / 多怪 / 技能窗 / 小白图鉴 / 状态修正 / 矿工蚀变）

> 状态：**v3.3 规则已实现并接入第一章全部战斗**：金殿剧情战（1 怪、必败）、御膳房遭遇战、慈宁宫遭遇战（太监·幻影 / 金吾卫）、坤宁宫普通遭遇 / 偏门突围 / 蒋妃 Boss（见 §13）。闪避与暴击反馈见 §下方对应小节与 `docs/CH01-ACCEPTANCE.md` §63–§65。
> 战场为 **11 点位（四三四）**，判定改按真实网格坐标算角度（邻点方向相差 60°）。
> v3.1 战场不画意图/常驻名牌/点位圈/朝向/目标白圈（**当前选中敌人脚下的闪烁绿圈、头顶名字/血条例外**），属性只在小白图鉴；攻击先弹技能窗；防御平减；解离突刺非背袭命中且有空位时可选落点。
> 多人队伍（多个可操控角色）只做了数据结构预留，队伍 UI/换人仍后置。
>
> 本文是战斗规则的**唯一真值**，代码真值在 `src/battle/`；场景只消费事件，不自己算伤害/顺序/命中。
>
> 关联：[第一章探索](DESIGN-CH01-EXPLORE.md)、[剧情圣经](STORY-BIBLE.md)、[美术风格](ART-STYLE.md)、[舞台预览](STAGE-PREVIEW.md)、[资源规范](RESOURCE-SPEC.md)、[素材版权](ASSET-CREDITS.md)。

## 0. 核心决策速览

- **11 个点位（四三四）**：上排 4（两端 + 内侧各二）、中排 3（`left`/`center`/`right`）、下排 4；一个点位同时只站一个单位。11 个点位语义完全一致，玩家/怪物都能站、都能走；中心空出后谁都能进。
- **跑条决定先后**：双方有 SPD，行动条 0–1000；行动后归零。**引擎保留，但顶部不再画 SPD 量条/意图行**，只画头像行动表（rail 64）。
- **怪物没有单独的转身行动**：一次行动只有「技能」或「移动」。
  - 技能可自由瞄准；执行时免费转身面向瞄准点。
  - 受击后免费转身面向**攻击来向**（不是落点）。
  - 移动后免费面朝移动方向。
- **攻击射程 = 相邻点位**：玩家解离突刺是单一目标，目标相邻才命中；怪物技能用 `hitPointsFor` 算命中集合。
- **背袭**：相对目标朝向 `≥120°`（正面 `≤60°`、侧面 `<120°`）；解离突刺背袭 **×1.5**，并**无视目标一半防御**（`backstabDefensePierce=0.5`）。
- **防御是平减法**：`max(1, round(atk×power×背袭 − 防御×(背袭?1−穿防:1)))`，防御动作最后 ×0.5。
- **落点选择**：解离突刺非背袭命中进入 `pendingMove`，可选目标相邻空闲点或留在原地；**不再自动镜像闪现**。
- **多怪**：`party[]` / `enemies[]` 按 N 单位设计；御膳房 2 怪，默认先选技能、再点敌人 sprite 选目标；所有怪 HP 0 才胜利。
- **小白图鉴**：攻击命中一次解锁该敌；图鉴是所有数值的唯一展示处，预览不写盘。**2026-12-28 邮件 uid=285 起改为列表 ↔ 详情**：点条目看该怪完整 7 项属性与每个技能的名称 + 描述（含被动技能说明），未知怪在列表/详情都只有剪影与问号，详见 §4.1。
- 手机竖屏：不做命中率/暴击/实时 ATB；闪避是唯一概率项（见 §5.4）；其他伤害与顺序确定，可回放、可单测。

### 0.1 v3.1 变更摘要（2026-11-22）

- 删除场上所有常显地面圈/文字：意图行、常驻怪物名字/HP/血条、点位方位文字、背袭楔形、朝向三角、AOE 红圈/文字、目标白圈、静态点位列/中心红环/敌人脚下红环。**地面圈只在普通移动/落点选择时出现；选目标阶段另有黄色虚线环、绿色实线环与四角、非法红叉；选中目标头顶显示名字/血条，其余不画。**
- `railHeight=64`、`fieldTop=192`，只有「行动表」标题 + 头像 chip + 清除协议倒计时。
- 攻击先弹技能窗（一个技能也弹）；未知怪不显示预计伤害，已知怪才显示。
- `SkillDef` 删除 `teleport`，新增 `postHitMove:'near-target'`、`backstabDefensePierce`；`BattleUnitSetup/Unit` 增加 `defense`；`BattleState` 增加 `pendingMove`；`BattleAction` 增加 `post-move`。
- 新增 `src/battle/codex.ts`（localStorage `avm.battle.codex.v1`）与 HUD「小白」按钮/图鉴弹窗。

### 0.2 v3.5 变更摘要（2026-11-30）

- **等级 / 暴击 / 意志 / 道具接入战斗**：玩家队伍由 `RunState` 经 `buildPartyFromRun()` 构建；敌人带 `level/crit`；`BattleUnit` 新增 `level/crit/will/willMax`。
- **HP 延续**：战斗开始用 RunState 当前 HP，胜利写回；战败回满血；升级时最大生命差值加到当前生命。不是每场满血。
- **伤害新增暴击乘区**：闪避优先；暴击率 `9x²/(9x²+160x+6500)`、暴伤 `1+(8x+100)/900`；`crit` 默认 0，旧数据不变。
- **意志**：技能消耗 `willCost`（解离突刺 1、普通攻击 0）；移动/防御/待机/战斗物品 +1；防御中受击每次 +1；攻击（含攻击道具）不回复；上限 = 意识强度。
- **新动作**：`wait`（待机）、`use-item`（战斗物品）、`attack-item`（攻击道具，算攻击）；底部五键一行。
- **持续 buff**：探索型最多同时 3 个、同名未消失不能再用；每场战斗结束剩余场次 −1，由 `settleBattle()` 统一提交。
- 规则/验收见 [等级属性物品](DESIGN-RPG.md)。

### 0.3 v3.6 变更摘要（2026-12-28）· 普通矿工三单位 / 临时状态 / 防御协议 / 遭遇战蚀变

- **三种普通矿工单位并列**：`矿工·清除单元`（遭遇战版，72 HP / Lv4 / 攻击 12，第一场金殿剧情战仍是 120 HP / 攻击 16 不动）、`矿工·巡逻单元`（60 HP / 攻击 11 / 速度 16；信息优势 + 侦查攻击）、`矿工·守卫单元`（78 HP / 攻击 12 / 防御 5；铁拳进攻 + 被动防御协议）。模板唯一真值 `src/battle/data/miner-units.ts`。
- **临时属性修正（具名状态，2026-12-28 邮件 uid=287 补）**：`BattleUnit.statuses`（暴击点/闪避点增减，持续到目标自己的下一次行动结束）；`effectiveCrit()`/`effectiveDodge()` 是唯一口径，`rollCrit`/`tryDodge`/状态面板/预估提示都走它。纯函数在 `src/battle/core/status-effects.ts`。巡逻矿工的两个状态具名为「**精准**」（buff，暴击点 +8、闪避点 +8）与「**露馅**」（debuff，暴击点 −6、闪避点 −6），名称/类型/数值/说明的唯一真值是 `src/battle/data/statuses.ts`；`BattleStatus` 带 `kind`（buff/debuff）与 `desc`，`SkillDef.statusId` 指向状态定义，技能描述/事件/状态面板/图鉴状态表全部从同一份真值派生。数值仍保持原有 +8/+8、−6/−6 与持续到目标下一回合结束，未收窄。
- **信息优势 / 侦查攻击 / 铁拳进攻 / 防御协议**：见 §5.2、§5.7、§5.8。信息优势施加「精准」、侦查攻击命中施加「露馅」。
- **遭遇战蚀变**：御膳房/慈宁宫/坤宁宫普通遭遇里每只梦域幻影（含援军）独立 10% 概率变成三种矿工之一（等概率 1/3）；坤宁宫突围战/蒋妃 Boss 战与金殿第一场不参与；开战播变化特效；首次（设备级，只播一次、新档不重放）且本场至少一只蚀变时播四句小白/周全对话；`intro.target` 仍显示原幻影名。纯函数 `src/battle/data/miner-infiltration.ts`；普通遭遇 seed 持久化逐场派生（`src/battle/core/encounter-seed.ts`）；预览旋钮 `infiltrate=1|0`。见 §7.5。
- **小白图鉴双阵营 + 状态表（2026-12-28 邮件 uid=287）**：图鉴同时展示我方（`state.party`，默认全部可见）与敌方（按 `codexId` 去重、未知怪继续剪影+问号）；条目详情新增「当前状态」，列表底部有「状态表 · 双方 buff / debuff」入口，状态表展示双方当前生效状态（按实例，同类型多只 `#n`）与从状态定义真值生成的「状态说明表」。见 §4.1。
- **状态叠加分类 + AI 不重复施放（2026-12-28 邮件 uid=288）**：buff/debuff 区分「可叠加 / 不可叠加」，巡逻单元的「精准」「露馅」均为**不可叠加**（数值 +8/+8、−6/−6 与持续回合不变）；`applyStatus` 对不可叠加同 id 刷新剩余行动数（取较大值、不累计数值），对可叠加新增独立层（各自剩余回合 / `appliedSeq` / 来源，数值按层累加、到期各自清理）。AI 选招统一按「目标是否已带该技能将施加的状态」过滤：辅助技能跳过已带状态的友方、带 debuff 的攻击技能不对已有该状态的目标重复施放（回落辅助 / 走位 / 等待）。见 §5.4、§5.7。
- **取消「金吾卫＝矿工伪造」**：显示名改回「金吾卫」，codexId `guard-forged` → `guard-cining`（旧档图鉴映射迁移），掉落按正常幻影（忧虑的残片 ×1 + 识能碎屑 ×1）。矿工三单位统一掉 勤奋的残片 ×1 + 识能碎屑 ×2（`miner.clear-unit` 原「结晶」作废）。
- **尺寸修订（2026-12-28 用户）**：三种普通矿工（含金殿清除单元）统一 `displayScale: 0.458`（人物高 371 × 0.458 ≈ 170 设计 px，与周全同档；原 0.7 ≈ 260 过大贴边）；`BATTLE_MINER_ART` / `BATTLE_MINER_PATROL_ART` / `BATTLE_MINER_GUARD_ART` 同值；`shadowWidth`：清除 80、巡逻 76、守卫 104（原 156/168）。**随后用户指出旧写实头身比例不合画风 → 三单位素材整体按 Q 版三头身重生成（0.1.123）**：清除 320×400×8 / 巡逻 272×400×8 / 守卫 448×400×8（图高均 371 / 底 394），6 条技能条程序化重出（sweep/thrust/quake/scout/fist 340×400、info 272×400），清单 `miner-chibi-manifest.json`、来源 `ASSET-CREDITS.md` §49。

## 1. 战场结构

### 1.1 十一点位（四三四）

```text
      upperFarLeft ─ upperLeft ────── upperRight ─ upperFarRight
            \          /   \            /   \          /
             \        /     \          /     \        /
              left ───────── center ───────── right
             /        \     /          \     /        \
            /          \   /            \   /          \
      lowerFarLeft ─ lowerLeft ────── lowerRight ─ lowerFarRight
```

- 三排：上排 4、中排 3、下排 4；新增的 4 个「端点」是第一行/第三行两端（`upperFarLeft` 左上端、`upperFarRight` 右上端、`lowerFarLeft` 左下端、`lowerFarRight` 右下端）。
- 坐标以**相邻间距 `s` 为单位、y 向上**（屏幕 y = 中心 y − 该值 × s）；真值表在 `src/battle/core/slots.ts` 的 `SLOT_COORDS`：

| 点位 | x/s | y/s | 从中心看的方向 | 邻点数 |
| --- | --- | --- | --- | --- |
| `upperFarLeft` 左上端 | −1.5 | +√3/2 | 150° | 2（`upperLeft`、`left`） |
| `upperLeft` 左上 | −0.5 | +√3/2 | 120° | 4 |
| `upperRight` 右上 | +0.5 | +√3/2 | 60° | 4 |
| `upperFarRight` 右上端 | +1.5 | +√3/2 | 30° | 2（`upperRight`、`right`） |
| `left` 左 | −1 | 0 | 180° | 5 |
| `center` 中 | 0 | 0 | — | 6 |
| `right` 右 | +1 | 0 | 0° | 5 |
| `lowerFarLeft` 左下端 | −1.5 | −√3/2 | 210° | 2 |
| `lowerLeft` 左下 | −0.5 | −√3/2 | 240° | 4 |
| `lowerRight` 右下 | +0.5 | −√3/2 | 300° | 4 |
| `lowerFarRight` 右下端 | +1.5 | −√3/2 | 330° | 2 |

- **相邻 = 网格距离恰好 1**，由坐标距离生成（`ADJACENT`），共 **20 条边**：四角 2 邻（死胡同，只能进出两个点）、上/下排内侧 4 邻、中排两侧 5 邻、中心 6 邻。不要手写边表。
- `SLOT_ORDER` 是空间顺序（上排左→右、中排左→右、下排左→右）；邻点表也按它排序，保证 AI 取「候选第一个」时确定。
- 布局唯一真值：`src/battle/layout.ts` 的 `planBattleLayout(720, designH)`。
  - `spacing = clamp(minSpacing 96, maxSpacing 172, min(availableAbove, availableBelow) / (√3/2))`；
  - 所有点：`x = centerX + coord.x × spacing`、`y = centerY − coord.y × spacing`（四舍五入）；
  - **172 是横向预算卡死的**：720 宽 − 最宽角色（矿工 `down` 正文 260px×0.7=182，半宽 91）×2 − 11px 边距×2 = 516，最外侧点在 1.5s 处 → `1.5s ≤ 258` → `s ≤ 172`（外角 x = 102/618）；
  - 纵向由「上排头顶离 `fieldTop` 留 8px、下排脚底离 `fieldBottom` 留 16px」中较小的一侧决定，短屏会被压到约 114。
- 占据互斥：一个点位最多一个单位。中心被占时不能进；怪物离开后玩家可以一步走进去。
- `layout.slots.center` = `layout.centerPoint` = 原 v2 `layout.monster` 的脚底坐标。
- 顶部预留 = 页眉 118 + 行动表 64 + 间距 10 = `fieldTop 192`；底部指令面板 360。
- 角色脚底锚点 `origin(0.5, 0.985)`；玩家屏显高约 170，矿工约 260（八向图 371 高），御厨约 200。
- 短屏（1100 高）三排脚底约 400 / 499 / 598，场地约 342×198；1280 高时 `s=172`，三排约 451 / 600 / 749，场地 516×298。

### 1.2 为什么是 11 点位

v2 的 6 环位能让「左/左上/左下都在它背后」，但中心只属于怪物，怪物也没有离开中心的理由。v3 让中心成为第 7 个合法点位：
怪物可以走到环位，中心空出来后玩家可以占；玩家占中心时，怪物从环位打中心是「向内」、玩家打它是「背袭」——站位第一次同时影响双方的攻防。

但 **7 个点位只能容纳 7 个单位**：四名角色 + 多只怪就装不下，走位余地也会被挤死。v3.3 在第一行/第三行两端各加一个可移动点位，形成「四三四」：
容量 7 → **11**，三排的横向跨度也把「绕背 / 堵路 / 换边」从一条环变成有宽度的阵地。
代价是四角是死胡同（只有 2 个邻点）、跨排遮挡更多；判定因此改为**按真实网格坐标**算角度，不再保留 v2「视觉等距、逻辑 45° 环」两套角度——邻点方向天然相差 60°，一步之内是正面、两步以上才是背袭。

### 1.3 初始点位

- 玩家默认 `left`；怪物点位由剧情写死，或未写时用 seed 从**池子**里随机（不重叠、可复现）。
- **池子由 `BattleSetup.enemySpawn` 决定，默认 `'middle-seven'`**（唯一真值 `src/battle/core/slots.ts` 的
  `MIDDLE_SEVEN_SLOTS` = 四三四去掉四个角：`upperLeft`/`upperRight`/`left`/`center`/`right`/`lowerLeft`/`lowerRight`）。
  2026-12-05 邮件 uid=240：怪被撒到四角时开局会变成「角落罚站」（四角只有 2 邻点，玩家站住相邻点就能堵死）。
  池子先扣掉已占用的点（我方 + 显式点位的敌人），所以玩家默认 `left` 时中七点实际只剩 6 个；
  装不下时 `placeUnits()` **直接抛数据错误**，不静默回退到全 11 点（正常编制场上 ≤4、我方 1 人不会触发）。
  显式写 `slot` 的敌人（金殿 `center`）完全不受影响；`enemySpawn: 'any'` 可恢复「全部空点位」的老行为。
- 怪物初始朝向 = 从它自己的点位指向第一个玩家角色；所以金殿那只站在 `center` 的矿工默认面向左，御膳房双怪按各自随机到的点朝向我方。
- 8 向美术只在朝向/移动/演出用；中心怪也可朝上/下，不再只限 6 个环位方向。

## 2. 跑条与行动表

- 常量：`GAUGE_MAX = 1000`；每个单位每「tick」累积 `spd` 点。
- 推进入口：`planNextActor(state)` 取所有存活单位到顶所需的最小 tick，统一推进；先到者行动。
- 同 tick 到顶：SPD 高者优先 → 敌方优先 → id 字典序（稳定、可复现）。
- 行动（攻击/移动/防御/怪物技能/怪物移动）结束把行动者 gauge 归零。
- 防御持续到该单位**下一次行动开始**；期间受伤 ×0.5。
- `previewOrder(state, n)` 给 HUD 的行动表；纯模拟，不改 state。
- **不是严格交替**：14 / 12 / 10 三只单位会出现「你→御厨→帮厨→你」的节奏。

| 单位 | SPD | 说明 |
| --- | --- | --- |
| 周全（两场相同） | 14 | 基准；金殿先手在矿工之后 |
| 矿工·清除单元 | 20 | 明显快于周全；第一场先手 |
| 御厨·幻影（甲） | 12 | 中心站桩；略慢于周全 |
| 帮厨·幻影（乙） | 10 | 右上追击；最慢 |

### 2.1 顶部只画行动表（不画量条）

- **删除**：标题「行动条」、两条 300×10 SPD 连续量条、顶部 `SPD 14 / 20` 文案、`drawGauges()`、每只怪一行意图。
- **保留**：标题「行动表」、头像 chip（直径 44、中心距 52、当前行动者 2px 白描边）、清除协议倒计时小字。
- `railHeight` 恒 **64**（`fieldTop=192`）；`battle-hud.ts` 的 Spacer 从 layout 传入。
- 顺序刷新走 `railTransition(prev, next)`：最左滑出渐隐 → 其余整体左移一格 → 末位从右侧 +1 格渐现，190ms；同组不重播；reduced-motion 直接落终态。
- 双御厨同头像时，chip 右下角加 1/2 编号区分（场上不再有名牌/HP）。
- 跑条值只留在 `__avmBattle()` 调试快照里，不上屏。

## 3. 朝向、区域、背袭与命中集合

### 3.1 两点方向

- `facingFromPoints(from, to)`：两点方向 → 最近 8 向。
- 角度差必须先 `normalizeDegrees(angle(to) - angle(from))`；不能分别归一化后相减（180→-180 会漏掉左上/左下）。
- 网格里两点的方向都是 30° 的倍数（中心→右上 60°、中心→左 180°），量化到 8 向最多 15° 误差；平局裁决（取 `|cos|` 更大的一向）只作浮点兜底，实际不会触发。

### 3.2 区域

`zoneOfPoint(attacker, target, targetFacing)`，`rel = normalize(angle(target→attacker) - targetFacing)`：

| 区域 | 判定 | 效果 |
| --- | --- | --- |
| 正面 front | `|rel| ≤ 60°` | 无加成 |
| 侧面 side | `60° < |rel| < 120°` | 无背袭；可躲开只打正面的技能 |
| 背面 back | `|rel| ≥ 120°` | 背袭；解离突刺 ×1.5、无视一半防御，且不位移 |

阈值来自网格本身：网格邻点的方向恰好相差 60°，所以「一步之内（正面三个方向）= 正面，两步以上 = 背面」。中心怪朝左时，左上/左/左下（相对 60°/0°/60°）仍然都在它正面。

- 背袭只影响伤害，不做暴击/命中率。
- 怪物在中心、玩家默认在左时，第一刀是正面；想背袭要绕到右侧。
- 受击后怪物免费转向攻击来向，所以同一位置连续砍第二刀通常变正面；想连续背袭要绕位。解离突刺非背袭命中且有空位时可选落点，背袭留在原地。

### 3.3 命中集合

```ts
hitPointsFor(origin, aim, hit): SlotId[]
```

- 先取 `origin` 的相邻点，再按 `aim` 方向过滤：
  - `single-front`：角差 ≤30°（网格里等于**只命中瞄准的那一个点**）
  - `front-arc`：角差 <120°（正面 + 侧面，背后打不到）
  - `all-slots`：全部 11 点
- 参考真值：

| origin | aim | single-front | front-arc |
| --- | --- | --- | --- |
| center | left | left | left / upperLeft / lowerLeft |
| center | upperRight | upperRight | upperLeft / upperRight / right |
| center | right | right | right / upperRight / lowerRight |
| left | center | center | center / upperLeft / lowerLeft |
| left | upperLeft | upperLeft | center / upperLeft / upperFarLeft |
| upperRight | center | center | center / right / upperLeft |

- `single-front` 在网格里**只命中瞄准点**：邻点方向相差 60°，±30° 只圈得住一个（端点也一样）。
- 端点只有 2 个邻点，`front-arc` 天然只能扫到其中一侧——这是四角死胡同的设计代价。
- **玩家解离突刺是单一目标**：目标相邻就命中，不走 `hitPointsFor` 的锥形集合。`hitPointsFor` 只服务怪物技能/意图。
- 意图不上屏；**怪物行动开始时按当前站位重新选目标**，不再锁死旧 aim。目标相邻才出技能，AOE 才远打；没有可命中目标/没有可走一步就等待，不空放。
- AOE 只能靠防御减半，走位躲不掉；v3.1 不再画 AOE 红圈/文字。

## 4. 玩家操作

**底栏（0.1.93 B01）**。`battle-hud.ts` 的 `buildCommands()` 固定单排，依次为鎏金主键攻击、实底次键移动与防御、弱底辅助键物品与待机。小白图鉴保留在状态行。图标与文字共用同一枚 `iconButton` 和同一块命中矩形，保留原禁用条件、回调与焦点顺序。

- `battle-command-width.ts` 只分配宽度。默认攻击占 166 设计 px，容纳「确认攻击」「确认投掷」。「取消移动」「留在原地」期间攻击已禁用，宽度让给移动键。其余四键均分剩余宽度，第二键右边界基本固定，后三键不会随长标签大幅位移。
- 触屏高度和净距沿用 `TOUCH.action`、`TOUCH.gap`，桌面取 md 高度和 6 设计 px 净距。指令面板沿用 360 设计 px 底部预算，触屏面板最多 336、下留 24，桌面最多 300、上下各留 24。后续增改状态与日志时，按双行提示、一行摘要、四字按键同屏复验，不改变战场点位。实测见 [第一章验收 §22](CH01-ACCEPTANCE.md)。

**玩家状态（0.1.93 B02）**。`buildStatus()` 和小白键等高，复用 `BATTLE_HEAD_KEYS.zhou` 和盾牌。上行是姓名等级、盾牌「防御中」、▲ 暴击加值和「属性」，下行是连续 HP 条、当前/上限与意志菱形格。意志移出提示行，提示仍最多两行。玩家行动生效时同步，敌方攻击在命中帧同步。扣血时实血直达新值，亮色残影短暂停留后收回，治疗从原值向右长出绿色。意志消耗收缩、回复由空心长满，未变化的格不动。两种槽分别绑定 480 ms 补间，减弱动效直达终值，切对白销毁控件时停止。

- 玩家可操作时按状态区打开只读属性卡，支持返回键、Esc 和点遮罩退出。打开时拦截指令和战场点位、目标输入，保留移动选择、选中敌人与待选落点。插话仍整块替换指令区。
- 面粉包只降低目标暴击。选中时在目标名后显示「▼暴击−实际累计值」，属性卡列出受影响的存活敌人。按实例 id 对照原始编制（含增援），不在周全身上显示敌方减益。详见 [第一章验收 §23](CH01-ACCEPTANCE.md)。

**攻击卡（0.1.93 B03）**。御膳房攻击窗显示当前意志。普通攻击用交叉双剑，注明相邻单体、原地攻击。解离突刺用匕首，区分非背袭命中可选落点与背袭穿半防、留在原地。费用、禁用与缺口见 [角色与物品设计](DESIGN-RPG.md)。攻击道具单独分区，显示物品分类图标、背包物品图与库存。

- 每张卡的图文共用一个可操作区域，触按和键盘聚焦显示金色边框。打开时不自动聚焦。点一次或按 Enter 直接收窗，默认进入手选目标阶段。收窗时不消耗意志、库存或行动。手动选敌后沿用「确认攻击」「确认投掷」与「取消」。
- 在卡窗点取消或按 Escape 一次回到指令区。金殿首击仍走剧情，技能窗不参与。见 [第一章验收 §24](CH01-ACCEPTANCE.md)。

**快捷攻击与取消（0.1.93 B05）**。标题和菜单共用「操作设置」。`avm.settings.v1` 的 `controls` 新增 `preselectTarget`、`doubleTapAttack`，只有布尔 `true` 开启，分别可设，默认均关。预览只改本次内存副本。见 [第一章验收 §26](CH01-ACCEPTANCE.md)。

- 御膳房点攻击时，按黄环同一判定寻找存活且相邻的敌人。没有合法目标直接提示先移动。可攻击时打开卡窗，本场上次选过的技能或道具标「上次」，缺意志仍禁用，耗尽的道具不显示。重新进场清除记忆。高亮不改变 Tab 顺序，不自动聚焦或施放。
- 选卡后「取消」键换成该卡图标，点图标、文字或聚焦后按 Enter 都退出选敌。若开启「唯一目标 → 预选」，恰有一个合法目标时显示选中绿环、名称、血条和确认键，照旧隐藏未知目标的预计伤害。多目标始终手选。
- 开启「双击确认」后，在已选中的同一合法敌人上完成两次短按，复用确认攻击或确认投掷。初选和换敌的那一下不计入。每次按住最多 240 ms，按住期间移动不得超过 14 设计 px，两次松开间隔不超过 350 ms、相距不超过 30 设计 px。多指、拖出再拖回、键盘输入、弹窗、失焦、取消、提交和换回合中断连点。正面突刺仍要选落点。

**战斗记录（0.1.93 B06）**。指令下方的提示和一行摘要共用「记录 ›」热区。`BattleState.log` 按本场追加顺序保留，回合开始与命中后转身标为 `detail`，仅展开可见。摘要取最近一条非 `detail` 记录，超长保留首尾。每次进场随战斗状态重新创建，不写存档。

- 玩家可操作时点击，或 Tab 聚焦后 Enter 打开只读记录。每页 8 条，从末页开始，按追加顺序编号，同一 `seq` 不合并。首页、上页、下页、末页可翻查，返回、Esc 或点遮罩关闭。翻页重新收集可聚焦按钮，开窗打断双击，保留选敌、移动及落点。演出与敌方行动期间不能打开，剧情对白替换指令区。
- 普通命中保留伤害飘字，暴击、闪避、背袭单独显示在行动表下方两侧。闪避只由 `dodge` 提示，背袭暴击合为一条。`backstabFactor` 取技能配置或默认 1.5，作用于扣防前的威力，最终扣血还受穿防、防御与暴击影响。减弱动效取消特殊文字缩放和伤害数字位移。详见 [第一章验收 §27](CH01-ACCEPTANCE.md)。

| 操作 | 规则 | 消耗 |
| --- | --- | --- |
| **攻击（解离突刺）** | 点攻击先弹技能窗；单一目标，目标必须相邻；`max(1, round(atk×power×背袭 − 防御×(背袭?1−穿防:1)))`；非背袭命中进入 `pendingMove`，可选目标相邻空闲点或留在原地；背袭不进入、无视一半防御 | 1 行动 |
| **移动** | 移动到相邻空点位（中心也算）；不能停在原格 | 1 行动 |
| **防御** | 到下一次行动前受伤 ×0.5；护盾环 + 格挡姿态 | 1 行动 |

**战术选择（0.1.93 B04）**

- 选好技能或粉包后，顶部提示「请选择攻击目标」。手动点敌人身体或脚下标记，点「确认攻击」「确认投掷」才行动，移动键改为「取消」。未选中时不显示目标名字或血条。选中后保留原名牌、血条和确认键脉冲。
- 相邻活敌脚下画黄色虚线环。选中改为绿色实线环加四角。可背袭时环左侧加双折箭，取自 `previewPlayerAttack().backstab`，投掷无此标记。点击远敌时脚边红叉与顶部「距离不够」同步闪三次，不改变选择。减弱动效下各环静止，红叉与原因静显约 720 ms。重复点击、取消、确认及场景关闭时清理反馈。
- `enemyTargetSize()` 保留身体上沿，点击区向下包住四角。两排热区重叠处优先响应脚边标记。移动只标相邻空位的蓝色空心环。突刺命中后，`pendingMove.slots` 用天蓝箭头从被击点朝各落点指示，白环为原位。移动和落点沿用 `slotHitCircle()`，普通移动不标不可点击的原位。退出选择立即收起标记。
- 普通攻击正面、背袭均留在原地，背袭有倍率加成。解离突刺背袭穿半防并留在原地，其余命中且有空位时可选落点。普通攻击、突刺、粉包只对已收录类型展示预计伤害，技能按未暴击且命中的基础值，粉包按 `flourDamage()`，暴击点减量取剩余点数与 `FLOUR_CRIT_DOWN` 的较小值。实际命中后照常显示伤害。
- **第一场攻击按钮只可点一次**：初始可点，点击走 `FIRST_BATTLE_ATTACK_BEATS`（一拳 0 伤害、按钮随后灰掉），不弹技能窗；之后提示「你还没有「解」——只能移动或防御」。
- 解离突刺非背袭命中并进入落点选择后 `activeId` 仍是玩家、gauge 先不归零；攻击/防御/换目标禁用，移动键变「留在原地」；选 `pendingMove.slots` 或当前点后发 `post-move`，才归零并进入下一动。
- 移动只允许相邻：`adjacentSlots()` 是唯一判定；中心空出后才能进。除选目标阶段战术标记外，普通移动/落点选择之外不画地面圈。

### 4.1 小白图鉴弹窗（2026-12-28 邮件 uid=285 · 列表 ↔ 详情；uid=287 · 双方资料与状态表）

- **入口不变**：战斗 HUD 状态行的「小白」按钮 / 快捷键调用 `openCodex()`；弹窗仍是 `ch01-battle-codex`、
  `MODAL_NO_AUTOFOCUS`、`dismissible: true`、点遮罩 / Esc / 返回键关闭，列表与详情底部都保留「关闭」。
- **数据装配**（纯逻辑 `src/battle/codex-entries.ts`，不 import Phaser）：`buildBattleCodexEntries(setup, state, known)`
  按 `codexId` 去重（含援军、保序），每条带 7 项属性（等级/生命/攻击/防御/速度/闪避/暴击）与完整技能数组
  `{ id, name, desc, kind }`——名称/描述/类型全部来自 `SKILLS` 的 `resolveSkill()` 真值，UI 不抄技能文案。
  被动技能（如 `miner.guard.protocol` 防御协议）带 `kind: 'passive'` 与含「被动：」的描述；`buff` 标「辅助」。
- **未知怪隐私口径收在纯函数**：`codexAttributes()` 对 `known === false` 返回 7 项 `？？？`，`codexVisibleSkills()` 返回空表，
  `codexRowSummary()` 只有 `HP ？？？ · 攻击 ？？？ · 防御 ？？？` / `技能 ？？？`；详情照片用程序剪影
  `__avm.battle.codex.unknown`，不显示真实等级/血量/技能名/技能描述，也不显示「被动」标签。
- **列表**：每行 592×136（72 头像/剪影 + 名字 + 关键数值 + 招式名 + › 指示），整行 `Panel({ interactive: true })`
  可点/可聚焦；一屏最多露 4 整行（`CODEX_LIST_VISIBLE_ROWS = 4`），超过 4 行在 `battle-codex-list`
  Scroll 里滚（视口高度按整行 + 间距现算，不切半行）。点行 `onActivate` → 详情；详情「返回列表」回列表。
- **详情**：顶部头像/剪影 + 名字 + 解锁状态；「详细属性」2 列 7 项；「技能 · N 项」每个技能一块
  `名称 + 类型标签 + 完整描述`（描述 `wrap` 不截断）；未知怪只有 `技能 ？？？` + 「攻击它一次解锁」提示。
  底部「返回列表」（`UI_ICON_KEYS.back`）+「关闭」；长内容在 `battle-codex-detail` Scroll 内滚（当前最多 3 招
  的怪无需滚动即可看全）。
- **滚动与焦点踩坑**：`Scroll` 的 WebGL 裁切相机按它在父容器里的局部 `x/y` 取景（`focusClipCamera()`）——
  直接放进前置了文字/金线的 Column 时内容整体下移、视口底边把末行切半（实测 y=34 时）。`codexScroll()`
  把 Scroll 包进只装它的 0 位移 Column（Scroll 局部 y=0）修正；并把 Scroll 本身 `focusable = false`，
  让 Tab 直接落在首行、方向键逐行移动、离屏行由 `ScrollView.revealDescendant()` 自动滚入视口；
  Branch 切换列表↔详情后下一帧 `mvvm.focus.refresh()` 重新收集焦点，不把焦点留在已销毁的行上。
- **跨战斗/跨会话记录语义不动**：仍走 `src/battle/codex.ts` 的 `avm.battle.codex.v1`；预览模式只更新内存
  `knownEnemies`，不写 localStorage（脚本前后快照一致）。
- **我方 + 敌方（uid=287）**：`buildBattleCodexEntries()` 先装我方——来自 `state.party`（实时 `hp/maxHp/level/atk/defense/spd`，`crit`/`dodge` 用
  `effectiveCrit()`/`effectiveDodge()` 计入当前状态），技能列表来自 `setup.party[].skills`（普通攻击 / 解离突刺 / 破釜突刺等，
  `skillLevels` 一并带出）并经 `resolveSkill()` 取名称/描述/类型；第一场剧情战 `skills=[]` 时列表摘要显示「技能：无」、详情显示「当前没有可用技能。」。
  我方条目 id 前缀 `party:`（如 `party:zhou-quan`），`side: 'party'`；敌方仍按 `codexId` 去重并保留 `side: 'enemy'`。列表按 `codexListItems()`
  先「我方」组、后「敌方」组；每组标题行高 28，行仍为 592×136 整行可点/可聚焦，一屏最多 4 整行，视口按「整项（分组头/整行）底边」对齐，不切半行。
- **当前状态（uid=287）**：每个已知条目带 `instances`（我方单个单位 / 敌方各存活实例；同类型多只标「名称#n」），每条状态带 `name / kind / kindLabel /
  stackable / stackableText / critDelta / dodgeDelta / effectText / desc / remainingTurns / skillId / skillName / sourceId / sourceName`。详情在技能下面增加「当前状态」：
  有状态逐条显示 `▲/▼ 状态名（增益/减益）· 叠加分类　效果，还剩 N 次自己的行动 · 来源：单位「技能」`；无状态明确显示
  「当前没有生效中的 buff / debuff。」。未知怪（`known === false`）的 `instances` 在装配时即置空，`codexVisibleInstances()` 也只对已知条目返回；
  详情显示「状态 ？？？」，不泄露真实状态、数值、来源技能或技能名/描述。
- **状态表页（uid=287）**：列表底部入口「状态表 · 双方 buff / debuff」（`codex-status-open`）切到 `view: 'status'`（`battle-codex-status` Scroll，
  0 位移 Column 包裹）；打开图鉴时由 `buildBattleCodexView()` 按当前 `BattleState` + `run.activeBuffs` 一次性生成快照（重新打开即最新，无上一场残留）。
  「当前生效」逐条列出我方每个单位与敌方每个存活实例（`HP 当前/最大 · 暴击 实时 · 闪避 实时`、状态名/类型/效果/剩余行动/来源单位；来源只给单位名，
  不向未知怪泄露技能名），无状态时明确显示「当前没有生效中的 buff / debuff」；有 `run.activeBuffs` 时列「持续效果」（名称/加成/剩余场次）。
  「状态说明表」从 `BATTLE_STATUS_DEFS` 生成（每行带 `stackableText` 标签）：精准（增益 · 不可叠加）暴击点 +8、闪避点 +8，持续到目标下一回合结束，不可叠加；露馅（减益 · 不可叠加）暴击点 −6、闪避点 −6，同样持续到下一回合结束，不可叠加。
  状态文案/数值不在 UI 硬编码；`BattleCodexHandle` 在 285 的 `openDetail` / `view` / `selectedId` 基础上扩展 `view: 'status'`、`openStatusTable`、`selectedSide`。
- 护栏：`test/battle-codex-detail.test.ts`（技能装配/被动描述/未知隐私/弹窗源码级）与 `test/battle-codex.test.ts`；
  实机 390×844 证据 `.evidence/email/285/`。
  uid=287 扩展该测试：我方条目/无技能空态、我方与敌方实时状态、状态表（双方当前生效/`#n` 实例/空态/状态说明表/持久效果/快照刷新）、未知隐私与源码接线；
  实机证据 `.evidence/email/287/`。

## 5. 怪物技能、AI 与意图

### 5.1 怪物的行动

| 行动 | 规则 | 消耗 |
| --- | --- | --- |
| **技能** | 自由选择瞄准点；执行时先免费转身面向瞄准方向，再出招；命中集合由 `origin + aim + hit` 算出 | 1 行动 |
| **辅助技能** | 只对友方/自己生效（`SkillDef.kind='buff'`）；不造成伤害、不掷闪避；执行时也免费面向目标 | 1 行动 |
| **移动** | 移动到相邻空点位；移动后面朝移动方向；目标点被占则移动失败（空耗行动） | 1 行动 |

- 不再有 `intent.kind='turn'`，也没有 `enemy-turn` 行动事件/380ms 大转向。
- 受击后免费转身面向攻击来向（`from`），伤害结算之后；被打死则不转。
- 进攻转身免费：执行时朝当前目标转身；不预先锁死旧瞄准点。
- 清除协议计数按**所有怪物行动数**（技能/移动都算），不是玩家回合数。

### 5.2 技能表

| 怪物 | 技能 | 命中 | 伤害（atk） | 冷却 |
| --- | --- | --- | --- | --- |
| 矿工·清除单元（金殿剧情战，atk 16） | 铁臂横扫 `miner.sweep` | 正面+侧面（角差 <120°）的相邻点 | 10 | 0 |
| | 钻头突进 `miner.thrust` | 只命中瞄准的那一个相邻点 | 18 | 2 次行动 |
| | 核心脉冲 `miner.quake` | 全部 11 点 | 6 | 3 次行动 |
| 矿工·清除单元（遭遇战版，atk 12） | 铁臂横扫 / 钻头突进 / 核心脉冲 | 同上 | 7 / 13 / 5 | 0 / 2 / 3 |
| 矿工·巡逻单元（atk 11） | 信息优势 `miner.patrol.info` | 辅助：一名友方（含自己），施加「精准」buff（不可叠加） | 暴击点 +8、闪避点 +8，持续到目标下一回合结束，不可叠加 | 2 |
| | 侦查攻击 `miner.patrol.scout` | 只命中瞄准的那一个相邻点，命中后施加「露馅」debuff（不可叠加） | 9；暴击点 −6、闪避点 −6，持续到目标下一回合结束，不可叠加 | 2 |
| 矿工·守卫单元（atk 12） | 铁拳进攻 `miner.guard.fist` | 只命中瞄准的那一个相邻点 | 12 | 0 |
| | 防御协议 `miner.guard.protocol`（被动） | 身边 1 距离友方被攻击前 | 30% 概率与其交换位置（见 §5.8） | 不占行动 |
| 御厨·幻影（atk 10） | 菜刀横扫 `cook.sweep` | 正面+侧面（角差 <120°）的相邻点 | 8 | 0 |
| | 热油泼洒 `cook.oil` | 只命中瞄准的那一个相邻点 | 11 | 2 |
| 帮厨·幻影（atk 7） | 菜刀横扫 `cook.sweep` | 同上 | 5 | 0 |
| | 热油泼洒 `cook.oil` | 同上 | 8 | 2 |

- 命中集合由 `hitPointsFor(origin, aim, hit)` 给出（内部）；场景不提前把受击点染红。
- 目标不在命中集合内 → 打空（仅防御/异常兜底会看到；AI 不会主动空放）。
- **全站位技能**（核心脉冲/灶台震地）是内部判定，命中全部 11 点、不靠朝向/距离；v3.1 不写「全站位」/红环/意图文案，只保留砸地/冲击波/伤害数字等技能动画。纯逻辑仍用 `SkillHit:'all-slots'`、`EnemyIntent.aoe=true`。
- 冷却在怪物回合开始时 −1；使用后写回技能表的 `cooldown`。
- 辅助技能没有命中集合与伤害；`SkillDef.kind='buff'` 的招式不吃 `hit` 的分类（`hit` 仅作占位），不进 `single/arc/aoe` 选招。
- 被动技能（`SkillDef.kind='passive'`）不进选招、不占行动，只在公共「命中判定前」钩子判定。

### 5.3 敌人行动（执行时重选）

- 每只怪物在自己行动**开始时**按当前站位/目标重选技能或移动；`state.intents` 仅作计划/调试，不锁死。
- 意图三种：
  - `skill`：`skillId / origin / aim / facing / targetId / targetSlot / hitSlots / hitsPlayer / aoe / text`
  - `move`：`from / to / facing / targetId / text`
  - `buff`：`skillId / skillName / sourceId / targetId / targetSlot / critDelta / dodgeDelta / turns / text`
- 意图不上屏；玩家通过走位、堵落点、防御、闪避来应对。
- 受击后免费转向攻击来向；下一次行动开始时再按新站位重选目标。

### 5.4 追击 AI（确定性）

1. 目标 = 最近的玩家角色（11 点图 BFS 步数）；平局取 HP 低者 → id 字典序。
2. 目标相邻：`single-front` → `front-arc` → `all-slots` 选冷却好的技能；都有冷却用第一个 0 冷却技能。
   - 2026-12-28 起：没有可出的伤害招时，若带冷却好的 `buff` 技能且有合法友方目标 → 放辅助技能（见下）；否则等待。
   - 2026-12-28 邮件 uid=288 起：带 debuff 的攻击技能若原目标已带该技能将施加的状态（`statusId`，缺省回落 `statModifier` 时 id = 技能 id，统一走 `skillAppliedStatusId` / `unitHasStatusFromSkill`），该技能本轮不选（不对同一目标重复挂）；回落顺序不变——先看可用的辅助技能，其次等待/走位，冷却规则不变。
3. 目标不相邻：
   - `all-slots` 冷却好 → 直接 AOE；
   - 否则 `buff` 冷却好且有合法目标 → 放辅助技能；
   - `chaser` 用 BFS 走一步缩短距离（避开占位）；无路可走 → **等待**（不空放）。
   - `buff` 目标：先过滤掉已带该技能将施加状态的单位；在合法友方里选「除自己外当前有效暴击点（`effectiveCrit`）最高」的存活友方（平局按 id 字典序）；其他友方都不合法时才考虑自己，自己已有该状态或没有任何合法目标时本轮不施放（回落走位/等待）。
4. `behavior:'stationary'`：**够得着就守点**，够不着时允许空等**一拍**，之后必须放弃守点朝目标走
   （`BattleUnit.turnsSinceAttack > 0`）；默认 `chaser`。
   - 为什么要有这条：v3 删掉旧的「`maxRounds` → 协议判负」之后，站桩怪 + 没 AOE + 玩家站在它够不着的
     点位一直防御 = **无限僵局**（2026-11-29 用户实测：御膳房只剩御厨·幻影，它每一动都「按住阵脚」，
     战斗永远不推进）。现在空等只可能发生一次，之后它每一动都会挪步。
   - 「走一步」不算出手：计数继续累加，所以它会连着走直到能打到人；不然会退化成「走一步、等一拍」，
     玩家一直跑就永远追不上。真正打到人（技能）才清零。被占位彻底堵死时仍然等待（不空放）。
   - 第一场教程战不会因此改变节奏：矿工有全站位「核心脉冲」，且 4 次怪物行动后清除协议收尾。

`planEnemyIntent(s)` 是纯函数；同 state 同计划，可单测。执行时还会按当前站位再计划一次，避免玩家移动后打旧点。

### 5.7 临时属性修正 / 具名状态（暴击点 / 闪避点，2026-12-28；uid=287 具名化）

- **状态定义真值**：`src/battle/data/statuses.ts` 的 `BATTLE_STATUS_DEFS` 是唯一来源：
  - 每个定义带叠加分类 `stackable: boolean` 与派生文案 `stackableText`（「可叠加」/「不可叠加」，`statusStackableText()` 是唯一派生函数），`desc` 末尾带上叠加规则；
  - 「精准」`precision`：`kind: 'buff'`，暴击点 +8、闪避点 +8，`turns: 1`（持续到目标下一回合结束），`stackable: false`（不可叠加），
    `desc: '暴击点 +8、闪避点 +8，持续到目标下一回合结束，不可叠加。'`——由 `miner.patrol.info`（信息优势）施加；
  - 「露馅」`exposed`：`kind: 'debuff'`，暴击点 −6、闪避点 −6，`turns: 1`，`stackable: false`（不可叠加），`desc: '暴击点 −6、闪避点 −6，持续到目标下一回合结束，不可叠加。'`——
    由 `miner.patrol.scout`（侦查攻击）命中且目标存活时施加（被闪避/打空/目标死亡不施加）。
  状态名/类型/数值/回合/说明只在状态表写一份：`skills.ts` 的 `statusId` / `statModifier`（`statusModifierFor`）与技能 `desc`
  （`statusSkillSentence`）都从它派生，状态面板/战斗记录/图鉴状态表也读同一份。
- `BattleStatus`：`{ id, skillId, name, kind, stackable, desc, sourceId, critDelta, dodgeDelta, remainingTurns, appliedSeq }`，挂在 `BattleUnit.statuses`；
  `id` 是状态定义 id（`precision` / `exposed`），`skillId` 仍是施加技能 id（`miner.patrol.info` / `miner.patrol.scout`）。
  `SkillDef.statusId` 指向状态定义，`makeStatus(skill, sourceId, appliedSeq)` 从中取名称/类型/叠加分类/说明/数值/回合；无具名定义时保留旧兜底（技能名当状态名），兜底状态 `stackable: false`（默认不可叠加）。
- 有效值唯一口径：`effectiveCrit(unit)` / `effectiveDodge(unit)` = 基础值 + 全部状态增减，夹到 ≥0。`rollCrit`、`tryDodge`、状态面板、粉包/预估提示共用这一口径；**不要在别处直接拿 `unit.crit` / `unit.dodge` 进公式**。
- 持续时间：目标**完成一次自己的行动**（攻击/移动/防御/待机/道具/怪物行动都算）后 `remainingTurns − 1`，到 0 移除。`turns: 1` = 「持续到目标下一回合结束」。
- **两种施加语义**（`applyStatus`）：
  - 不可叠加（`stackable: false`）：同一 `id` 重复施加**刷新剩余行动数（取较大值）、不叠加点数**（仍只保留一条）；`appliedSeq` 保证「同一行动内给自己加的状态」不在这次行动结束时立即扣掉（信息优势给自己时覆盖下一次自己的行动）。
  - 可叠加（`stackable: true`）：同一 `id` 再次施加**新增一层独立实例**，各自保留 `remainingTurns` / `appliedSeq` / `sourceId`；`statusTotals` / `effectiveCrit` / `effectiveDodge` 自然把每层数值相加，`tickStatusesOnActionEnd` 各层独立递减与到期清理。
- **AI 不重复施放（仅 AI 选招，玩家侧无施加上状态的技能）**：统一 helper `skillAppliedStatusId(skill)`（具名 `statusId` → 定义 id；缺省走 `statModifier` / `kind:'buff'` 旧兜底 → 技能 id；纯伤害 → null）与 `unitHasStatusFromSkill(unit, skill)`（目标 `statuses` 已有同 id 即不合法）。辅助技能过滤已带该状态的友方（其他友方均不合法才考虑自己，自己也有则不放；无合法目标本轮不施放，回落相邻等待 / 不相邻走位或等待）；带 debuff 的攻击技能若原目标已带该状态则本轮不选（回落可用辅助技能，其次走位/等待，冷却规则不变）。AI 不按技能名写分支。
- 来源：信息优势（施加「精准」+8/+8）；侦查攻击命中（施加「露馅」−6/−6）。
- 展示：`BattleEvent.status-apply` 新增 `statusId / statusName / statusKind / statusDesc`；`statusLines()` 显示 `▲/▼ 状态名（增益/减益）· 可叠加/不可叠加　暴击点 ±N、闪避点 ±N，还剩 N 次自己的行动。`；
  战斗记录文本同样带状态名/类型/效果、持续时长与叠加规则（走 `status.desc`）；图鉴条目与状态表从 `BattleStatus` / `BATTLE_STATUS_DEFS` 读取，状态说明表视图新增 `stackable` / `stackableText` 并在模态里展示，不另写一套文案。

### 5.8 防御协议（矿工·守卫单元被动，2026-12-28）

- 触发时机：**攻击命中判定前**；只对「本来会命中的单体/横扫式攻击」生效。全站位 AOE 与投掷道具（如粉包 `attack-item`）不触发；守卫自己被打不触发。
- 条件：目标同一阵营、身边 **1 距离**（11 点图相邻 `isAdjacentSlot`）的存活守卫，且其 `skills` 带 `miner.guard.protocol`（`kind:'passive'`）。
- 概率：每只候选守卫各掷一次 `battleRandom(seed, seq+1, 'guard-protocol:<guard>:<ally>:<attacker>:<skill>') < 0.3`；按守卫 id 升序，先成功的那只换位；一次攻击最多触发一次。不占行动、无冷却。
- 结果：守卫与目标**交换点位**（朝向不变、阵营不变），随后这次攻击改以守卫为受击者——命中/背袭/闪避/暴击/防御全部按换位后的守卫结算；原目标不掉血。事件顺序：`guard-swap` →（闪避 `dodge`）→ `attack`/`enemy-skill`（`targetId` 已是守卫）。
- 实现：`src/battle/core/guard-protocol.ts` 的 `planGuardProtocolSwap` / `swapUnitSlots`；玩家攻击在 `applyPartyAction` 的 `attack` 分支换位后继续原结算；`attack-item` 分支不经过它。
- **预览 / 意图 / 名牌同源（2027-01-02 邮件 uid=301）**：`previewPlayerAttack` 也调用同一 `planGuardProtocolSwap`，会换位时 `targetId/targetSlot/背袭/预计伤害` 全按守卫算并写 `guardSwappedFrom`，`attackHint` 显示「防御协议：由 X（slot）代承 · …」；换位后 `state.intents` 用 `planEnemyIntents(state, setup)` 按新站位整表重排；`animateGuardSwap` 把选中的原目标切到实际承伤的守卫并重画名牌/血条。
- 演出：`guard-swap` 事件由场景对调两只敌人的 actor 位置并浮字「防御协议」；`status-apply` 事件浮字
  「状态名（增益/减益） · 暴击点 ±N、闪避点 ±N」（如「精准（增益） · 暴击点 +8、闪避点 +8」），不再用技能名代替状态名。

### 5.5 闪避（2026-11-24）

- `BattleUnit.dodge` 是整数，闪避率 `1 - 200/(3x+200)`：0→0%，100→60%，越大越接近 100%，永不达到。
- 触发：防御方有相邻空位 + 掷骰成功 → 移动到相邻空位并**完全免伤**；没有相邻空位时**不掷骰**，直接命中。
- 范围攻击也可闪：只要目标有相邻空位且判定成功，就移动并无视这次 AoE 伤害。
- 目标空位选择：按 11 点图距离远离攻击者，平局按 `SlotId` 字典序；纯函数、seed 确定性。
- 当前数值：玩家周全 1（约 1.5%），御厨·幻影 2（约 2.9%），帮厨/矿工/杂役 0；图鉴显示怪物闪避点，点战斗状态区查看玩家闪避点与闪避率。
- 事件：`dodge`（actor/attacker/skill/from/to/aoe），场景播主角级大字「闪避」+ 专属音效 + 多重拖影/弧光/落点星芒 + 位移（详见 §8.3）；`attack`/`enemy-skill` 带 `dodged:true`、`amount:0`。

### 5.6 受击血条

- 选中目标：`targetHpFill` Rectangle 从旧 HP 宽度 tween 到新 HP（360ms），名字/背景条不变；死亡时 tween 到 0，随后随选择清除隐藏。
- 玩家受击：临时 `playerHpBar/playerHpFill` 出现在头顶，从旧值 tween 到新值，950ms 后隐藏；未受击/闪避不显示。
- 伤害数字、闪避浮字、目标绿圈/名字/血条同一套 `BattleEvent` 队列；reduced-motion 直接落终值。

## 6. 多怪

- 核心：`state.party[]` + `state.enemies[]`；行动表、跑条、意图、HP 全部按单位 id 处理；按 `activeId` 找当前行动者。
- 站位互斥：一个点位最多一个单位；玩家/怪物都不能移到被占点；怪物移动失败也消耗行动。
- 目标选择：默认先选技能，再点敌人 sprite 选中（唯一合法目标可按设置预选）；选目标阶段可选相邻敌人脚下黄色虚线环闪烁，选中有效目标变红色发光「确认攻击」，点它发动，移动键「取消」退出；选中目标脚下有闪烁绿圈、头顶显示名字/血条；点距离不够的非法目标会红叉闪 3 次 + 顶部闪「距离不够」，随后消失、不选中；只杀一只不结束，所有怪 HP 0 才胜利。未选中不画目标白圈/名字/HP。
- 御膳房双怪：
  - 御厨·幻影：`center`、stationary（够得着守点；连着够不着会朝玩家走，防僵局）、
    HP 40 / ATK 10 / DEF 3 / SPD 12、sweep + oil。
  - 帮厨·幻影：`upperRight`、chaser、HP 24 / ATK 7 / DEF 2 / SPD 10、sweep + oil。
  - 都复用厨子八向/头像/技能帧；只有行动表 chip 用 1/2 编号区分。
- 多怪沙盒：`battle.sandbox.multi`，厨房舞台、3 只厨系幻影、中七点随机点位（`enemySpawn: 'middle-seven'`），用来验收随机/追击/堵路/目标切换/落点选择。
- 图鉴：`src/battle/codex.ts` 跨战斗/会话记录被攻击过的敌人；命中一次解锁，属性只在图鉴展示。
- 未来多玩家：数据结构 N-ready；本轮只实现 1 个玩家角色，不做队伍 UI/换人。

### 6.1 动态编制（2026-11-29）

御膳房遭遇战不再写死两只怪，改由「刚才是几只怪同时在追你」推出：

| 追击数 N | 战斗总数 | 场上 | 援军队列 |
| --- | --- | --- | --- |
| 1 | 2 | 2（御厨 + 帮厨） | 0 |
| 2 | 4 | 4（+ 2 只残影） | 0 |
| 3 | 6 | 4 | 2 |
| ≥4 | 8 | 4 | 4 |

- 纯函数：`src/map/core/alarm.ts` 的 `battleGroupFromChasers()`（编制）+ `src/battle/data/kitchen-encounter.ts` 的 `buildKitchenEncounter()`（数据）。
- 场上同时最多 **4** 只（`BATTLE_FIELD_CAP`）；多出来的写进 `BattleSetup.reserve`。
- **援军**：场上死一只，队列补一只，从舞台边缘走进来（`BattleEvent.kind='reinforce'`，场景播 460ms 补间 + 落地闪）。`state.reserve` 非空时**不算胜利**（`allEnemiesDead()` 同时要求队列空）。
- 数值分层：第 1 只御厨（40/10，stationary）、第 2 只帮厨（24/7，chaser）、第 3 只起「幻影·残影」（18/5，chaser）。
  玩家 HP 在本场按 **110** 给（`buildKitchenEncounter` 默认值），双怪旧配置仍留 90。
- 图鉴按**类型**记（`codexId`：`cook-phantom` / `helper-phantom` / `shade-phantom`），不按 `id`（`cook-phantom#2` 只是第 2 只）。

### 6.2 先手回合（偷袭 / 被偷袭 / 主动出手）

2026-12-11 邮件 255 第 5 条起，探索侧的攻击结算只有一份真值
`resolveEngagement()`（`src/map/core/stealth.ts`），战斗场景只消费 `initiative`：

| 入口 | 判定（`resolveEngagement`） | 结果 | 战斗曲（2026-12-12 邮件 uid=257） |
| --- | --- | --- | --- |
| 背后背刺（`canBackstab`：1.2 格内、背后 120°、警觉 < 0.6） | `mode:'stealth'` | **不进战斗**：敌人消失、玩家变成他的样子 10 秒（无经验） | — |
| 「?」时攻击（`phase === 'suspicious'`） | `initiative:'party'` | 正常遭遇战，我方每个单位先行动一次 | 《刺王杀驾》 |
| 「!」追击中主动攻击（`phase === 'chase'`） | `initiative:null` | 正常跑条，按 SPD 决定先手 | **《梁上君子 · 追击》** |
| 其余主动攻击（正面/侧面、目标还没发现你） | `initiative:'party'` | 我方先手 | 《刺王杀驾》 |
| 被怪贴上（`enemy.caught`） | 场景固定 | `initiative:'enemy'`：敌方每个单位各行动一次 | **《梁上君子 · 追击》** |

- 主动攻击的搜索半径是 **2.2 格**（`ATTACK_RANGE_TILES`），比背刺的 1.2 格宽：被发现之后不需要先贴脸才能出手。
  键位仍是 K，按钮/头顶提示在可背刺时写「偷袭」、其余写「攻击」。
- 被追到**不再按「贴你的那只在不在玩家视野里」分支**：被追上就是被追上，敌方先手。
- **「被追击进入战斗」= 发起时 `phase === 'chase'`**：被追上、或主动打「!」的怪。场景把它写进
  `encounter.chase` → `BattleSetup.chase`，战斗场景只读这个布尔选入口 cue：
  `chase` → 《梁上君子 · 追击》，否则《刺王杀驾》。「?」态（我方先手）**不算**追击进战斗。
  判定仍只在 `resolveEngagement()` / `enemy.caught` 一处，**战斗场景不许再猜**。
- 纯逻辑：`nextSurpriseActor()`（按 SPD 降序、同速按 id）→ `beginTurn()`；`BattleState.surprise` / `surpriseActed`。
- 先手回合**不动跑条**（gauge 保持 0）：先手用完后从同一基准开始，不会出现「先手方白赚一截量条」。
- 场景侧只负责开场时给一句日志（「还没反应过来——你先出手。」/「抢在了你前面。」），不另算顺序。
- 背刺变身期的 10 秒内攻击键不可用；「被看见涨警觉」照旧（`src/map/core/exposure.ts`），满格回**地图入口**，
  不是检查点（邮件 255 第 5 条第 5 款）。
- 追踪剧情（`pair`/`haystack`/`return`/`follow`）里被巡逻或老麦/老肯看见是**判负**，不进入本表：
  见 `src/story/ch01-kitchen-detection.ts` 与 `docs/CH01-KITCHEN-SCRIPT.md` §3.3。

## 7. 各图战斗配置（金殿 / 御膳房 / 慈宁宫；坤宁宫见 §13）

### 7.1 金殿·矿工（`battle.ch01.first`）

| 项 | 值 |
| --- | --- |
| 周全 | HP 90 / ATK 16 / SPD 14；**无技能** |
| 矿工 | HP 120 / ATK 16 / SPD 20 / DEF 4 / center / stationary |
| 结束 | 第 4 次怪物行动后「清除协议」999 → 战败；HP 0 也战败 |
| 存档 | 战败写 `dorm.after` |
| 时长 | 约 15–20 秒 |

设计意图：不能赢。玩家只学会「移动、防御」和「它比你快」。怪物没有转向行动，所以每一动都在攻击；清除协议按行动数收尾。v3.1 不显示意图，玩家靠移动/防御试错。

第一场教程对话（2026-11-24）：进入战斗先插「周全/侍卫机器人」对白，机器人真攻击一次（-18），再给移动提示；首次点攻击触发「旁白→拼了→一拳→剧痛→小白提醒→按钮灰」；首次成功移动触发「惹不起→矿工真攻击→躲不开→小白：速度较快」；首次防御触发「不要过来→矿工真攻击→痛→小白：防御不足以抵抗」。文本/beat 在 `src/story/ch01-first-battle.ts`，场景只负责插话与动作；脚本攻击强制命中。**2026-11-25 起「首次移动/首次防御」的矿工回手改成指定全站位招式**（`miner.quake` 核心脉冲，走 `BattleAction.forceSkillId` + `planScriptedSkillIntent`，不看距离/冷却）：11 点位之后玩家一步就能走出矿工近战范围，普通招式会打空但剧本照旧播「哎哟！痛」，所以那两拍必须打成全站位；招式不在敌人 `skills` 里则回落正常 AI。**2026-11-24 起插入对话不再用居中模态卡**：与剧情同一套底部 `buildDialoguePanel`（672×300、打字机、分页、点任意位置补全/继续）+ `DialoguePortrait` 立绘（周全/侍卫机器人/白色小精灵）；对话框可见时整块替换底部指令区，并挡住选目标/落点 Zone 的点击；不接跳过/自动/记录（后面还接着真实攻击/出拳）。

### 7.2 御膳房·双幻影（`battle.ch01.kitchen`）

| 项 | 值 |
| --- | --- |
| 周全 | HP 90 / ATK 16 / SPD 14；**解离突刺**已解锁 |
| 御厨·幻影 | HP 40 / ATK 10 / DEF 3 / SPD 12 / center / stationary |
| 帮厨·幻影 | HP 24 / ATK 7 / DEF 2 / SPD 10 / upperRight / chaser |
| 结束 | 两只都 HP 0 → 胜利，回御膳房并标记巡逻清除；玩家 HP 0 → 战败回检查点（**结算：本场经验 10% 向下取整 + 回满血**） |
| 存档 | **不写** `dorm.after` |
| 目标 | 4–6 次玩家行动，胜利 HP ≥20（`test/battle-balance.test.ts`） |

伤害路径：正面 13（16−3）→ 进入落点选择、落到右侧（背后）→ 背袭 23（24−1.5）；两只合计约 64 血，实际 4–6 刀。帮厨第一动通常在右上往左上追击；v3.1 不显示意图，玩家靠站位/防御。

### 7.3.1 敌方种类跟地图来源一致（2026-11-29）

| 地图来源 | 战斗 art | 名字 | 图鉴 | 技能（数值同厨子，只换名） |
| --- | --- | --- | --- | --- |
| 御厨 / `cook.*` | `cook` | 御厨·幻影 | `cook-phantom` | 菜刀横扫 / 热油泼洒 |
| 帮厨 / `patrol.woodshed` 等 | `helper`（用厨子八向） | 帮厨·幻影 | `helper-phantom` | 同上 |
| 太监 / `patrol.pantry*`、`guard.larder` | `eunuch`（`KITCHEN_CAST.eunuch`） | 太监·幻影 | `eunuch-phantom` | 拂尘横扫 / 袖里阴风 |
| 门卫 / `guard.miner` | `guard`（`KITCHEN_CAST.guard`） | 禁军·幻影 | `guard-phantom` | 铁臂横扫 / 禁军冲撞 |
| 第 3 只起的分身 | `cook` | 幻影·残影 | `shade-phantom` | 菜刀横扫 |

- 场景侧 `beginEncounter` 传 `kinds`（第一个 = 你偷袭的那只 / 贴你的那只），`buildKitchenEncounter` 按它出第一只。
- 敌人技能帧统一按 `art + skillId` 走公共纯查表 `enemyAttackStripFor()`（`src/assets/keys.ts`）；`enemyArt()` 也挂对应 `attacks` 表。
  2026-12-20 邮件 260-B 起：太监 `eunuch.sweep` 拂尘横扫 / `eunuch.oil` 袖里阴风、金吾卫 `guard.sweep` 铁臂横扫 /
  `guard.oil` 禁军冲撞各有左向 10×400×400 帧条（`BATTLE_EUNUCH_ATTACKS` / `BATTLE_GUARD_ATTACKS`，`battle.kitchen` 共用，御膳房同 art 也自动生效）。
  素材缺失 / 未知技能返回 `undefined`，仍走 `playStrike` 的**程序化回落**（斩击弧/前冲），不阻断回合；本轮不改战斗数值、技能表或行动规则。
- 行动条头像：`head_eunuch` / `head_guard` 由 `tools/make-battle-heads.py` 从对应 down 静态图派生。

### 7.3 御膳房·动态遭遇（2026-11-29 起，替代写死的双怪）

`battle.ch01.kitchen` 现在由两个来源生成 `BattleSetup`：

1. **正式流程**：御膳房场景判定「被贴上 / 偷袭」→ 传 `encounter:{chasers, initiative, point}`，
   战斗场景调 `buildKitchenEncounter()`；胜利回御膳房的**遇敌点**（不是出生点）。
2. **舞台预览**：`?stage=battle.ch01.kitchen&enemies=4|8&initiative=party|enemy&chase=1` 直接造一场
   （`chase=1` = 按「被追击进入」演：战斗曲用《梁上君子 · 追击》）。
   不传 `enemies` 时仍是 `CH01_KITCHEN_BATTLE`（双怪静态配置，留给预览兜底/旧验收）。

### 7.4 慈宁宫遭遇战（`battle.ch01.cining`）

- 与御膳房共用 `BattleCh01Scene` 与动态编制/先手规则；对手只有两类：**太监·幻影**（`eunuch-phantom`）与**金吾卫**（`guard-cining`），技能/帧条见 §7.3.1。
- 正式流程：慈宁宫被追上/主动攻击进入，按 `kinds`（`eunuch` / `guard`）与追击来源生成场上 2 只 + 援军；`initiative` 沿用现有先手判定；胜利掉落按 `src/rpg/drops.ts` 的掉落表结算（金吾卫按正常幻影掉忧虑的残片与识能碎屑，太监·幻影沿用愤怒的残片）。
- 胜败返场回到遇敌点并保留已清目标/已开宝箱/机关状态（`CiningState`）；被清除的掌花太监 30 秒后重刷（`flowerRespawnMs`）。
- 战斗底图来自 `battle.cining`（庭院）；`phase=victory` 预览用 Lv6 演示队伍经真实 reducer 演算（仅预览）。
- 细节见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)、[STAGE-PREVIEW.md](STAGE-PREVIEW.md) 的 `battle.ch01.cining` 条目与 `test/cining-*.test.ts`。

### 7.5 遭遇战蚀变：梦域幻影 → 矿工（2026-12-28；2027-01-02 邮件 uid=300 补普通遭遇 seed）

- 范围：御膳房 / 慈宁宫 / 坤宁宫**普通遭遇**（`applyMinerInfiltration` 认 `arena: 'kitchen' | 'cining' | 'kunning'`）；坤宁宫突围战 / 蒋妃 Boss 战 `noInfiltration:true` 不参与；金殿第一场剧情战 `battle.ch01.first`（`arena:'palace'`）不蚀变。
- 概率：`MINER_INFILTRATION_RATES = { kitchen: 0.10, cining: 0.10 }`、`KUNNING_INFILTRATION_RATE = 0.10`（地图表，以后可单独调）。**每只梦域幻影独立掷骰**（含 `reserve` 援军；按 `enemy.id` 派生确定性 `battleRandom` key，同 seed 同输入同结果），命中后从 `MINER_UNIT_KINDS = ['clear','patrol','guard']` 等概率 1/3 取一种。已是矿工（`art` 为三种矿工之一或 `codexId` 为 `miner.*-unit`）不参与。
- 普通遭遇逐场 seed（邮件 uid=300）：慈宁宫 / 坤宁宫此前直接用 `ExploreScene.seed`（正式流程恒 1）导致常见编制恒定结果（例如慈宁宫 1 追击太监 = 2 只幻影的 roll 恒为 0.9608 / 0.8158，永远不蚀变）。现由 `src/battle/core/encounter-seed.ts` 持久化在 `run.maps.ciningEncounter` / `run.maps.kunningEncounter`：同 source 的战败重打 / 读档 / 战斗重开复用 `pending` 不重掷，胜利 `settleMapEncounterSeed(..., true)` 后清 pending，下一场（含 30 秒重刷的同一组巡逻）推进新 serial → 新 seed；旧档缺字段从 `{nextSerial:1,pending:null}`、`chestSeed ?? 0` 起步。坤宁宫必须先 `resolveEncounterSeed` 再 `battleCarry()`；预览透传 `this.seed` 不写档。护栏 `test/map-encounter-seed.test.ts`（两图各 1500 场统计均在 10% 附近）。
- 变换结果：实例 `id` 不变；`name / codexId / art / hp / level / crit / atk / spd / defense / dodge / skills / behavior` 全部换成矿工模板（`src/battle/data/miner-units.ts`）；`setup.infiltrations` 记录 `{ enemyId, kind, fromName, fromCodexId?, fromArt? }`；`intro.target` 保持原幻影名（开场卡不剧透）。
- 演出时序：开场卡关闭 → 战斗曲起 → 依次对每只变化敌人播「矿工侵蚀」（闪红/浮字/抖动/扩散环 + 音效）并原地替换 actor 贴图/头像 → 若本机第一次且本场至少一只蚀变（设备级 `settings.seenTutorials` 的 `battle.minerInfiltration`，跨周目、新开档都不重置不重播；预览只写内存不落盘）播四句对话 → `beginTurn()`。
  - 对话原文在 `src/story/ch01-miner-infiltration.ts`：小白「小心，矿工会侵蚀并伪装成梦域幻影的相貌。」／周全「这就有些棘手了……这些矿工伪造的幻影难道你认不出来？」／小白「否认。但是非必要我并不会提醒你。你早晚要面对矿工，和他们的战斗能令你积累更多经验。」／周全「好吧……」。
  - `reduced` 动效：跳过抖动/缩放/粒子，只做延迟 + 换图 + 浮字/白闪；`skip=1` 跳过开场卡与蚀变演出直接以变化后形态开打；`phase=mid|victory|defeat` 预览直接显示变化后形态。
- 预览旋钮：`infiltrate=1`（强制 100% 变化）/ `infiltrate=0`（关闭）；不传走地图表（10%）。任务对 `setup.infiltrations` 与变换后模板有单测（`test/battle-miner-units.test.ts`、`test/ch01-miner-infiltration-wiring.test.ts`）。
- 变化后的掉落/图鉴/经验全部按变化后的 `codexId` / `level` 走（矿工三单位：勤奋的残片 ×1 + 识能碎屑 ×2）。金吾卫已与「矿工伪造」脱钩：`codexId='guard-cining'`、名字「金吾卫」、掉落按正常幻影（忧虑的残片 ×1 + 识能碎屑 ×1）。

## 8. 表现与音效

- 御膳房战斗舞台 `kitchen_hall.webp` 是**纯地面**：从厨房地图裁地面、镜像纵向铺满、加聚光/暗角，不再有门洞/墙砖/架上墙；角色不会站在墙上。

| 事件 | 表现 | 音效 |
| --- | --- | --- |
| 待机 | 呼吸 scaleY 1.0↔1.015（不位移） | — |
| 玩家移动 | 弧线冲刺 + 2 个残影 + 落地环 + 尘（只走相邻一格） | `battle_blink`（低音量） |
| 玩家攻击 | **冲到目标身旁**（115ms）→ 按**所选技能**播帧条 + 命中冻结 + 斩击弧 + 金字伤害 → 快速回位（125ms） | `battle_slash` → `battle_hit` / `battle_backstab` |
| 普通攻击 vs 解离突刺 | 普通攻击 = 匕首短刺 8 帧 × 42ms（≈336ms，幅度小）；解离突刺 = 匕首冲刺 12 帧 × 46ms（≈552ms）+ 更长的冲刺（95ms）/ 3 层残影 / 速度线 / 命中白闪 / 更重的屏震（**只在演出层**） | 同上 |
| 落点选择 | 突刺进入落点选择时画当前点 + 目标相邻空闲点；**解离突刺冲出去后先停在目标身旁**；选点后从冲刺位 340ms 弧线落地；留在原地 = 从冲刺位退回原点位 | `battle_blink` |
| 防御 | 格挡姿态 + 护盾弧 + 冷白粒子 | `battle_guard` |
| 怪物出招 | 快速转身（8 向贴图，160ms）→ **近身技能先冲到玩家身旁（115ms）** → 技能 strip；flip 由 `aim` 左右决定；打完全站位（AOE）不冲 | 对应技能音 |
| 怪物受击转身 | 命中/伤害数字之后 160ms 转身；死亡不转 | `battle_turn`（低音量） |
| 怪物移动 | 260ms 弧线/踏步 + 落地尘 + 朝向切到移动方向；被堵则原地撞一下 + 「被挡住」 | `battle_blink`（低音量） |
| 横扫/突进/震地 | 前冲/挥击/震地环 + 受击点火花 | `battle_sweep` / `battle_quake` |
| 清除协议 | 压暗 + 红协议环 + 大字 + 震屏 | `battle_protocol` |
| 胜利/战败 | 怪物碎裂 / 玩家倒地 → **结算面板**（卡片上浮淡入、内容分块错峰、经验数字/进度条滚动、升级金色高光）；失败卡同样带经验（10%）、经验条、升级块与「生命 已恢复至 X/X」 | 胜利曲《小赢一把》（**不再叠 `battle_victory` SFX**）/ 失败曲《驱逐》（战败判定那一刻起播，场景内 cue，见 `docs/AUDIO-BGM.md` §3.0.3）/ 命中音 |

- **战斗形态（2026-12-07 邮件 247）**：周全的待机/格挡/出招按**有没有「解」**换素材，判定在 `src/battle/core/player-form.ts`（纯逻辑 + 单测），
  场景只消费——**不许在场景里查场景名/关卡 id**。金殿第一场（`battle.ch01.first`）玩家技能表为空 → `bare`（空手那三张，`battle.common`）；
  御膳房（`battle.ch01.kitchen`，队伍里有 `player.jielitusi`）→ `dagger`（匕首四张，只在 `battle.kitchen` 闭包里）。
  出招轨道由 `playerStrikeTrack(form, skillId)` 给出：`bare-thrust`（老那条 12 帧拳/突刺）/ `dagger-jab`（普通攻击短刺）/
  `dagger-dissolve`（解离突刺冲刺）；**普通攻击与解离突刺不共用同一条动画**，未知技能一律走 `dagger-jab`（绝不蹭解离突刺）。
  素材缺失（没生成完 / 发布包漏带）时自动退回空手，不把玩家渲染成占位剪影。护栏 `test/battle-player-form.test.ts` + `test/battle-assets.test.ts`。
- **近身攻击冲刺（2026-11-25）**：玩家攻击 / 怪物近身技能（非 `aoe`）/ 教程出拳，都先沿「攻击者→目标」连线冲到目标身前再出招，攻击帧播完快速退回原点位；落位点由纯函数 `meleeStrikePoint(from, target, spacing)`（`src/battle/layout.ts`）算——停在目标脚底前 `spacing×40%`（夹 42..68px），只做表现、不改判定。
  - **周全的解离突刺是例外**：非背袭命中触发落点选择时，攻击后**停在目标身旁不回位**（`playerStrikeHold`），等玩家选点后从冲刺位借势落地；选「留在原地」才退回原点位。期间 `syncActorPositions()` 必须跳过玩家，否则会被拉回原点（2026-11-25 实测过一次）。
  - 背袭 / 闪避 / 没有可选落点：照常攻击完回位；全站位（核心脉冲/灶台震地）原地砸地不冲。
- `prefers-reduced-motion`：去掉位移/震屏/白闪/残影，动画缩短；伤害数字/结果完整保留。**近身冲刺整段取消（原地出招），落点选择仍然成立、直接落位。**
- BGM：默认战斗曲是《刺王杀驾》（`audio.bgm.ch01_battle`）；**第一场矿工战（`battle.ch01.first`）**开场卡关闭 / 跳过开场后改放重做的《清除协议》（`audio.bgm.ch01_dream`，入口 cue，见 AUDIO-BGM §3.0.7）；**从御膳房被追击进入的那场**改放
  《梁上君子 · 追击》（`audio.bgm.ch01_kitchen_chase`，入口 cue，见上表）；
  **判定胜利那一刻**切《小赢一把》（`audio.bgm.ch01_victory`）、**判定战败那一刻**切《驱逐》
  （`audio.bgm.ch01_defeat`）——两首都是场景内 cue，不是绑定；回御膳房后由场景绑定换回《梁上君子》。
- 结算面板：`src/ui/battle-ch01-modals.ts` 的 `openBattleVictory`（胜）与 `openBattleDefeat`（败，
  2026-12-12 起也是结算卡）；纯展示逻辑（经验条比例 / 升级判定 / 错峰节拍）只有一份
  `src/ui/battle-victory-view.ts`（`buildSettlementView(report, kind)`），
  `prefers-reduced-motion` 下所有时长归 0、直接落终态。
- 音效在 `battle.common`（打击/闪现）与 `battle.ch01`（矿工技能/协议/胜利）分组；御膳房复用共享打击音 + 厨子八向。
- **常驻无名牌/HP/方位文字/背袭楔形/朝向三角/目标白圈/静态点位环**；地面圈只在普通移动/落点选择时出现，选目标阶段另有黄色虚线环、绿色实线环与四角、非法红叉；**选中目标头顶名字/血条是唯一例外**。属性只在「小白」图鉴。
- 双御厨同头像：只有行动表 chip 加 1/2 徽标。
- 技能窗：`src/ui/battle-ch01-modals.ts` 的 `openBattleSkill`；图鉴窗：`openBattleCodex`；HUD「小白」按钮用 `img.char.battle.head_xiaobai`（96×96 复用图）。

### 8.1 普通遭遇节奏（B07）

标题设置和游戏菜单共用「操作设置 → 遭遇战」。默认 ×1，另有 ×1.5、×2。`avm.settings.v1` 的 `controls.battleSpeed` 随偏好重置，`seenBattles` 保留已看记录。旧配置或非法倍率回到 ×1。预览沿用操作偏好的内存副本，演出记录从空表开始，跨舞台复用到刷新为止，互不写回。存档、周目和图鉴格式不变。

- 御膳房首次仍需按「迎战」。确认关卡片才记 `opening`。×1 每次都显示，加速档重遇自动略过此卡，仍经过原来的战斗曲入口与教程队列。金殿剧情战、插话和清除协议保持原速。
- `battle/playback.ts` 按已经生成的事件选取本次行动倍率。玩家与敌方按技能 id 识别首见，粉包按 `item:flour`。首见整段原速，完整播完才记，切场中断或减弱动效省掉帧条时不记。技能演出范围为本次事件队列，手动选择落点后是新行动。连续敌方回合空等由 420 降至 160 ms，减弱动效下由 140 降至 70 ms，再除以所选倍率。
- 倍率只调行动延时、位移、帧进度、命中冻结和退场等表现。上表为 ×1 基准。保留独立的文字阅读、飘字、提示、经验计数、音乐、B05 手势时钟。没有调场景或全局时钟，行动顺序与种子仍由战斗核心决定。
- 胜利和战败按 `victory`、`defeat` 分别记住经验滚动完成。首见正常播放，零收益或减弱动效直接显示终值且不记已看。重看时点标明「点按完成」的经验区，或激活下方操作键，当前操作只停本卡补间并显示最终数字、条宽和所有内容。下一次独立操作才能离场。快进不调用结算、音乐或存档入口。

### 8.2 结算事件与探索反馈（B08）

| 发生的事 | 玩家看到的反馈 | 后续路径 |
|---|---|---|
| 御膳房胜利 | 「战斗胜利」，遭遇名称放在题签，保留金色星徽 | 回御膳房并清除本次巡逻 |
| 御膳房战败 | 「遭遇战败」，红色裂纹徽记，显示本场经验的 10% 和恢复后的生命 | 按原遇敌点重来 |
| 金殿清除协议 | 「金殿 · 剧情事件」和「清除协议启动」，金色回纹，无胜负徽章，说明剧情必经 | 醒来，进入 `dorm.after` |
| 地图警觉满格 | 原黑幕中央显示「梦境排斥」，下方说明重进落点 | 跟小白说话后回御膳房入口 |
| 跟踪中暴露 | 原失败卡改为「行踪暴露」，保留具体原因 | 按原检查点重试 |

金殿由首战 ID 和实际 `protocol` 事件区分。若生命提前耗尽，显示「梦域连接中断」，仍走剧情。直接预览 `phase=defeat` 经防御推进，用脚本规定的敌方行动次数识别协议。`story` 仅影响视图，原始 `defeat`、经验和音乐不变。两类探索反馈都不触发战斗结算，不加确认步骤。

开卡前隐藏战斗页面、头顶血条、协议倒计时和行动表，取消行动表补间。终局预览在首帧即收起。关闭卡片和切场期间保持隐藏，下一次新建页面时再显示，原始战斗快照保留终局生命。预览重试沿用 `preview`，不写入进度。

### 8.3 闪避演出（2026-12-21 邮件 uid=274）

用户原话「当触发闪避时，应该有明显的闪避字样跳出，并且有闪避音效（可用游戏素材大师生成），另外加一个炫酷的特效。」

- **唯一口径**：`triggerDodge()`（玩家/敌人 `dodge` 事件共用）→ `playDodgeLabel()` + 非 reduced 的 `playDodgeBurst()`；参数/落点/时间表/触发比例在 `src/ui/battle-dodge-plan.ts`，绘制在 `src/ui/battle-dodge-fx.ts`。不再走 `showImpactBadge('闪避', …)`（32px 侧边提示保留给暴击等普通提示）。未配对 `dodge` 的兜底入口 `animateDodge()` 立即播 `triggerDodge()` + 沿用 140ms 步进（不吞事件）。
- **触发时机（2026-12-21 用户追加反馈：「闪避动作的触发时机在对方已经完成65%动作的时候」）**：**不改 core 事件顺序/判定/状态/日志**——`battle.ts` 仍是 `[dodge, attack(dodged:true)]` / `[enemy-face, dodge, enemy-skill(dodged:true)]`。场景 `playSteps()` 用纯函数 `dodgePairsWithAttack(dodge, attacker)` 配对相邻的 `dodge` 与其后的 `attack`/`enemy-skill`（`dodged:true` 且 `dodge.actorId===targetId`、`dodge.attackerId===actorId`、`skillId` 相同），跳过独立的 `dodge` 步骤，把 `DodgeEvent` 作为 `pairedDodge` 传给攻击方步骤。唯一常量 `DODGE_TRIGGER_FRACTION = 0.65`（`dodgeTriggerMs(actionMs) = Math.round(actionMs × 0.65)`）。
  - **正常帧条**：`BattleActor.playStrike()` 的 `BattleStrikeOptions.atFraction = { fraction: 0.65, fire }`，在 16ms 计时器里按动作进度 `attackElapsed >= total × fraction`（`total = strip.frameCount × strip.frameMs`）首次触发一次 `fire()`；命中卡肉 `attackFrozenUntil` 期间 `attackElapsed` 不走，因此按「动作完成度」而非墙钟。`onHit`（约 40–60%，dodged 分支直接 return）与 `onDone` 原语义不变。65% 前闪避者留在原格、攻击方朝旧 `targetSlot` 出招；65% 时才 `triggerDodge()`（闪身位移/翻转 + 大字+专属音效+拖影/弧光/星芒/轻震）。
  - **reduced / 缺帧兜底**：`playStrike()` 的 reduced 或缺 strip/纹理路径总时长 `80/speed`（非 reduced 缺帧 `160/speed`）按同一 fraction `Math.round(total × fraction)` 用 `delayedCall` 触发一次，`destroyed` 后不再触发。`animateEnemySkill()` 的无 strip 震地兜底总时长 `(reduced ? 180 : 780) / actionSpeed`、缺帧 `swingFallback` 总时长 `(reduced ? 180 : 580) / actionSpeed`，均由 `scheduleDodgeFallback(fireDodge, total)` 在 `dodgeTriggerMs(total)` 触发；玩家攻击缺 actor 的极端兜底同样按 `dodgeTriggerMs(total)`。近身 `lungeToStrike` 冲刺时间算在攻击动作开始前，65% 以攻击帧条/攻击动作本体时长为准。
  - **收势与回位**：`next()` 只在攻击方动作（含 `returnToSlot`）彻底结束后继续；同一 dodge 由 `onceDodgeTrigger()` 保证只触发一次；`lifecycle.isLive(runId)` 防销毁/切 runId 后悬挂。玩家闪避（敌人 `enemy-skill` 配对）与敌人闪避（玩家 `attack` 配对）两条路径都按此实现。
- **大字**：`DODGE_LABEL_TEXT='闪避'`，鎏金外圈 52px（`rimStroke 10`）+ 宣纸白主字 46px（`mainStroke 2`）+ 墨色描边；**2026-12-21 用户反馈「闪避两个字也不用那么大，小一些，原本一半的宽高就好」：整体缩为原宽高的一半（原 92/104、包围盒 228×124 → 46/52、包围盒 114×62 设计 px）**。`0.28 → 1.16`（Back.easeOut, 150ms）→ `1.0`（110ms）→ 停留 150ms → 斜向飞出淡出 240ms；非 reduced 带两层金色文字拖尾（逆闪避方向错开 12/22px），飞出位移同步减半为 22/23px。位置 `planDodgeLabel()` 对准闪避者头顶上方 96px，夹在 720 设计宽内（左右安全边 18px），文字下沿距头顶至少 64px，不压头顶名字/血条；若安全区把页眉压低导致上方塞不下，则自动切到闪避者侧旁（与血条横向让开 76px + 半字宽）。
- **专属音效**：`BATTLE_ASSET_KEYS.sfx.dodge = 'audio.sfx.battle_dodge'` 登记在 `battle.common`（`assets/audio/sfx/battle_dodge.mp3`，0.38s 单声道 44.1kHz，7,149 B，合成脚本 `tools/make-dodge-sfx.py`，非 AI）。`animateDodge()` 用 `this.playSfx(BATTLE_ASSET_KEYS.sfx.dodge, 0.86)`（仍乘 `settings.sfx`、静音生效）。原有 `sfx.blink` 原样保留给移动/闪现。
- **层次特效（仅非 reduced）**：起点三层斜向拖影（0.44/0.32/0.20 alpha）+ 落点余像、`speedLines()` 五线 + 7 条金白亮流线、双色月牙弧光（金色外弧 + 白色内弧，ADD）、落点金/白双冲击环（半径 76/46）、12+8 粒金白微粒、四长四短十字星芒（ADD，缩放 0.3→1.22 淡出）、落点 `actor.flash(PAPER, 90)`、`screenRumble({ms:110,intensity:0.0045,reduced})`。角色本体 90ms 沿路径冲到落点；所有特效对象一次性 tween 自毁，场景销毁/runId 切换不留悬挂对象。
- **reduced 降级**：仍播专属闪避音效 + 静态大字（scale 1，停留 420ms 后 160ms 淡出）；不播拖影/速度线/弧光/冲击环/星芒/微粒，不震屏、不闪；角色直接落位（与正常路径同样在攻击动作 65% 处触发）。测试 `test/battle-dodge-fx.test.ts` 锁源码顺序：音效与大字在 `if (this.reduced)` 之前、`playDodgeBurst` 在其后且内部 `if (options.reduced) return`。
- **验收**（390×844 DPR2 真 Chromium 触屏，`battle.ch01.kitchen` 预览）：玩家闪避（御厨攻击→周全闪到邻格）与敌人闪避（周全解离突刺→御厨闪避）各一组；读数实测 `progressAtTrigger = attackElapsed / total` 在 0.62–0.72（按 16ms 计时粒度；最后一次实测玩家 0.6655 / 敌人 0.6629；reduced 80ms 兜底按 tick 粒度放宽 0.55–0.86，实测 0.64），20%/40% 进度时目标仍在原格、无大字，65% 才触发；截图覆盖 65% 触发瞬间（攻击方挥到中段、闪避者刚闪开+大字/特效刚出现）/大字弹出峰值/残影与弧光展开/落点，GIF 13 帧；JSON 含 `kind:'dodge'`、`actorId`、`progressAtTrigger`、触发前后采样、`sfx key` 调用记录、大字屏幕内位置/缩放/存在、reduced 结果（保留字样+音效、无强动效）与 console error=0；预览前后 `avm.progress.v1`/`avm.run.v1`/存档槽不写。证据在 `.evidence/email/274/`（gitignored）。

### 8.4 暴击强化表现（2026-12-21 用户追加反馈「另外，战斗时的暴击最好也明显一些。」）

- **唯一口径**：玩家造成的暴击（`animateAttack` onHit，`event.crit === true`）与敌人造成的暴击（`resolveEnemyHit`，`event.crit === true`）共用 `showCritFeedback()` → `playCritBanner()` + `playCritImpact()`；强化伤害数字走 `floatDamage(..., crit=true)` → `floatNumber(..., crit=true)` → `playCritDamageNumber()`。纯参数/布局在 `src/ui/battle-crit-plan.ts`（`CRIT_LABEL_TEXT='暴击！'`、`CRIT_LABEL_STYLE`、`CRIT_FX_TIMING`、`CRIT_FLASH_RGB`、`planCritDamage()`、`planCritLayout()`），绘制在 `src/ui/battle-crit-fx.ts`。**纯表现**：不改暴击概率/倍率/伤害/事件顺序/core；`strikeBadge()` 与 `showImpactBadge()` 仍保留原语义（普通命中 / 普通背袭仍走旧 badge）。
- **暴击大字「暴击！」**：三层艺术字——朱红墨描边外圈 68px（`rimStroke 14`）+ 鎏金中圈 62px（`midStroke 6`）+ 宣纸白芯 56px（`mainStroke 3`），基础包围盒 218×82 设计 px，峰值倍率 `peakScale 1.22`；非 reduced 带斜切红金刀光底衬。弹入 0.35→1.22（Back.easeOut, 130ms）→ 回弹 1.0（90ms）→ 停留 300ms → 斜向飞出淡出 230ms。背袭 + 暴击时在下方显示二级小标签「背袭 ×1.5」（22px 金色），不再叠旧「背袭 · 暴击」badge，避免重复；普通背袭仍由 `showImpactBadge(strikeBadge(false,true,…))` 显示「背袭 ×1.5」。
- **布局**：`planCritLayout()` 把大字放在目标侧旁（优先右侧/左侧，避开头顶名字血条保守区 head.x±68 × headY-62..-6 与 64px 暴击数字放大后的包围盒；数字按 `damagePeakScale 1.48`、大字按 `peakBoundsScale 1.34` 计入 Back.easeOut 过冲），放不下时依次尝试伤害数字旁/正上/正下/侧旁下移到名字血条带以下；全程按峰值包围盒夹在 720 设计宽（左右安全边 18px）与 `layout.fieldTop..fieldBottom` 内。`planCritDamage()` 沿用普通 `floatDamage` 的 tight 判定（上排头顶空间不足时错到内侧肩旁），64px 数字文本仍为 `-amount`，夹在战场上下界与 720 宽内。11 点位 × 多视口（720×1558/1688/1560/1177/1100/1700 及 headerBottom 200）纯函数护栏验证不越界、不压名字血条、不遮伤害数字。
- **强化伤害数字**：普通 44px 保持不变；暴击 64px 三层（朱红外圈 70px + 鎏金中圈 67px + 白芯 64px，`crit-number-*`），弹入 0.45→1.36→1.0，停留 360ms 后上浮 42px 淡出；总时长约 920ms（普通 820ms 无弹入）。
- **专属暴击特效（仅非 reduced）**：`playCritImpact()` 在命中点绘制红/金双冲击波（`crit-shockwave-red/gold`，ADD）、X 形锐利斩痕（`crit-slash-glow` ADD + `crit-slash` 白芯，缩放 0.45→1.36）、12 条红金 + 8 条白色放射爆闪（`crit-rays`，ADD，缩放 0.35→1.4）、长十字星芒（`crit-starburst`，ADD，缩放 0.2→1.3）、三簇密集火花（朱红 16 + 鎏金 20 + 纸白 8，`sparkBurst`）。目标受击闪白/烫金加长到 170ms（普通 70/90ms）；玩家暴击 `screenRumble(240ms, 0.015)` + 暖金白闪 `CRIT_FLASH_RGB.player` 110ms；敌人暴击 `screenRumble(250ms, 0.015)` + 暖红闪 `CRIT_FLASH_RGB.enemy` 120ms（普通敌人命中仍 160ms/0.006 无闪）。暴击额外复用现有 `BATTLE_ASSET_KEYS.sfx.hit`（`audio.sfx.battle_hit`）以 `volume 0.6 / rate 0.72` 叠一记低音强调（不新增资源 key/bundle）。解离突刺命中暴击时保留刀光余像，暴击暖金白闪放在最后覆盖保证可感。
- **reduced 退化**：`playCritBanner()` 只创建静态三层「暴击！」（+ 背袭二级标签），`scale 1` 停留 560ms 后 160ms 淡出，不缩放/不飞出/无斜切底衬；`playCritDamageNumber()` 保留 64px 强化数字静态停留 900ms 后 260ms 淡出；`playCritImpact()` 直接 return（不创建冲击波/斩痕/放射/星芒/火花）；场景 `screenRumble` 传 `reduced:true` 内部跳过、`cameras.main.flash` 用 `!this.reduced` 守卫。信息层（暴击大字 + 64px 伤害数字）完整保留，不会退化成普通命中。
- **验收（实机 390×844 DPR2 真 Chromium 触屏，`battle.ch01.kitchen&phase=mid&hud=0` 预览；预览仅在内存改状态）**：普通命中（`player.basic`，crit=false，amount=8）显示 44px 红色 `-8`，无暴击大字/数字/红金特效、无 flash，屏震 110ms/0.005；玩家暴击（`player.jielitusi`，crit=true，amount=130，倍率 10）显示 `暴击！`（主字 56px，实测峰值缩放 1.304，布局模式 `above-damage`，设计包围盒 x217.8–502.2 / y270.5–377.5，CSS x118–272 / y146.5–204.5，距名字血条带 138.8px）与 64px `-130`（实测峰值缩放 1.448，设计 x255–465 / y397–503，CSS 内），六层红金特效均出现，暖金白闪 110ms RGB(236,196,120)、屏震 240ms/0.015、额外 hit 音 0.6/0.72、`showCritFeedback` 1 次、旧 badge 0 次、结束后对象销毁；敌人暴击（`cook.oil`，crit=true，amount=74，倍率 8.22）显示 `暴击！`（`side-right`，设计 x293–577 / y402.6–509.4）与 64px `-74`（设计 x103.9–272.1 / y431–537），六层特效齐全，暖红闪 120ms RGB(214,84,70)、屏震 250ms/0.015、距名字血条带 40.7px；背袭+暴击（amount=225，crit=true，backstab=true）显示 `暴击！` + 二级 `背袭 ×1.5` + 64px `-225`，旧 badge 0 次、无重叠；reduced（`prefers-reduced-motion: reduce`，玩家暴击 amount=130）仍显示 `暴击！`（静态 maxScale 1）与 64px `-130`（maxScale 1），无红金特效、flash=0、shake=0，结束后销毁；多视口 360×844、430×932、788×1288 均暴击事件为真、`暴击！`+64px 数字在屏内、六层特效出现、console error=0（前两视口 `above-damage`，788 宽 `side-right`）；全部场景预览前后存档键一致、console error=0。13 帧 GIF `crit-player.gif` 300×649 378,522 B。证据：`.evidence/battle-crit/verify-battle-crit.mjs`、`.evidence/battle-crit/report.json` 与同目录截图（gitignored）。

## 9. 代码结构与数据契约

```
src/battle/
  types.ts                # SlotId(11 点四三四)/Facing8/Zone/SkillDef/BattleSetup[party,enemies]/PendingMove
  layout.ts               # 11 点位（spacing 96..172）+ centerPoint + BATTLE_RAIL_HEIGHT=64
  codex.ts                # 小白图鉴：localStorage avm.battle.codex.v1，纯逻辑
  codex-entries.ts        # 小白图鉴展示装配（uid=285）：属性/技能{名称,描述,类型}/未知隐私口径；uid=287：我方+敌方/状态表/实时状态
  core/
    slots.ts              # SLOT_COORDS/ADJACENT（距离 1 生成）/角度/区域/背袭/命中集合/镜像/BFS 一步
    gauge.ts              # 跑条推进、并列裁决、N actor 顺序预览
    rail-transition.ts    # 行动表 chip 的 prev→next 位移（纯逻辑）
    damage.ts             # 伤害公式（平减防御 / 背袭穿防 / 防御动作）
    placement.ts          # 初始点位：剧情指定 / seed 从 enemySpawn 池（默认中七点）随机不重叠
    ai.ts                 # 每怪意图：无 turn、追击、AOE、移动（内部，不上屏）
    battle.ts             # createBattle / startNextTurn / applyBattleAction / pendingMove/post-move / 预览
    frame-sequence.ts     # 帧时钟（纯函数）
    preview.ts            # 舞台预览：opening/mid/victory/defeat（驱动器处理 pending）
  data/
    skills.ts             # 技能表（postHitMove / backstabDefensePierce）
    statuses.ts           # 具名状态定义真值（精准 buff / 露馅 debuff：名称/数值/回合/说明）
    ch01-first.ts         # 金殿剧情战（1 怪 stationary）
    ch01-kitchen.ts       # 御膳房（2 怪）
    sandbox-multi.ts      # DEV 多怪沙盒（3 怪随机点位）
src/scenes/battle-ch01-scene.ts   # 只消费事件：动画队列 / 目标点击区 / 落点选择 / HUD 同步
src/actors/battle-actor.ts        # 贴图/朝向/帧序列/受击/倒地
src/ui/battle-hud.ts              # Compose：顶栏 + 底部指令区 + 小白图鉴按钮
src/ui/battle-ch01-modals.ts      # 开场/胜负/技能窗/图鉴窗/离开
src/ui/battle-fx.ts               # 斩击/残影/护盾/协议（背袭扇区/朝向标记已不再调用）
```

- `core/` 不 import Phaser；场景不自己算伤害/顺序/命中。
- 随机：判定不用 RNG；只有未写 `slot` 的初始点位用 seed（`mulberry32`/`hashSeed`），同 seed 同画面；
  站位池见 §1.3（默认 `'middle-seven'`）。护栏 `test/battle-placement-middle-seven.test.ts`。
- 事件：`turn-start / move / attack / guard / enemy-face / enemy-move / enemy-skill / protocol / victory / defeat / log`；场景按队列播，播完再推进。解离突刺非背袭命中且有可选空位时 state 进入 `pendingMove`，场景用 `post-move` 收尾。
- 场景生命周期统一走 `SceneLifecycle`；SHUTDOWN 事件里 cleanup（不是依赖子类 `shutdown()`）。

### 9.1 2026-12-28 新增模块（矿工三单位 / 蚀变）

```
src/battle/core/status-effects.ts     # effectiveCrit/effectiveDodge/applyStatus/tickStatusesOnActionEnd（唯一口径）
src/battle/core/guard-protocol.ts     # 防御协议判定（30% 确定性）+ swapUnitSlots
src/battle/data/miner-units.ts        # 三种普通矿工模板（遭遇战版 clear 72 HP；patrol；guard）
src/battle/data/miner-infiltration.ts # applyMinerInfiltration(setup, seed, {rate?})：逐只独立 10% → 等概率三选一
src/story/ch01-miner-infiltration.ts  # 首次蚀变四句对话（小白/周全）
```

- 事件新增 `status-apply`、`guard-swap`；意图新增 `buff`；`BattleSetup.infiltrations?: MinerInfiltration[]`（变化前名字/codexId/art，供开场卡与演出用，不进逻辑结算）。
- `BattleUnit.statuses` 缺省空；`SkillDef.kind?/target?/statModifier?` 缺省时是旧行为（attack/enemy/无）。
- 矿工 art：`EnemyArtId` 新增 `miner-patrol`、`miner-guard`；`art:'miner'`（清除单元）八向/头像/帧条 2026-12-28 从 `battle.ch01` 移到 `battle.common`（三场战斗共用），两个新矿工资产放 `battle.kitchen`（慈宁宫经 `dependsOn: battle.kitchen` 复用）。
- 2026-12-28 用户追加（普通矿工不要这么大 → 再要求重新生成）：①三种矿工 `displayScale` 0.7 → **0.458**（屏显高 260 → 约 170，与周全同档），`enemyArtFor` 的 `shadowWidth` 同步收到 patrol 76 / guard 104 / clear 80；②用户「你还是重新生成素材吧。这头身比例不太符合一贯画风。」→ 三单位按 Q 版三头身全部重生成（Seedream 5.5 源图 + MiniMax turn 32 帧 + 人工选帧；守卫白底洞补抠），静态 320/272/448×400（图高 371/底 394），6 条技能帧条由新静态图程序化重出（sweep/thrust/quake/scout/fist 340×400、info 272×400，新 hitFrame/originX 见 `keys.ts`）；素材清单 `assets-src/character/battle/miner-chibi-manifest.json`。护栏 `test/ch01-miner-infiltration-wiring.test.ts`（0.458≈170 + 清单↔keys 对拍）与实机 A11（屏显高同档、包围盒在设计区 720×1558 内）。

## 10. 舞台预览与验收

```text
/?stage=battle.ch01.first&phase=opening|mid|defeat&hud=0
/?stage=battle.ch01.kitchen&phase=opening|mid|victory|defeat&hud=0
/?stage=battle.sandbox.multi&phase=opening|mid&hud=0
/?stage=battle.ch01.kitchen&skip=1&hud=0
/?stage=battle.ch01.kitchen&phase=opening&infiltrate=1&hud=0   # 强制 100% 蚀变：开场卡→蚀变特效→首次四句对话
/?stage=battle.ch01.cining&phase=mid&infiltrate=0&hud=0        # 关闭蚀变
```

- DEV 后门：`__avmBattle()` 返回 `{phase, activeId, party, enemies, intents, pendingMove, knownEnemies, order, gauges, selectedTargetId, playerHp, enemyHp, slot, facing, intent, log, busy, actionsDisabled, attackDisabled}`。
- 验收要点：
  - 顶部只有「行动表」+ chip + 清除协议倒计时；没有量条/意图行/名牌/点位圈/朝向/目标白圈（**选目标阶段的战术标记除外**）。
  - 默认先选技能、再点敌人选目标；顶部红字「请选择攻击目标」；可选相邻敌人脚下黄色虚线环闪烁，选中后变绿环加四角/红色发光「确认攻击」，头顶显示名字/血条，点它发动；非法目标（距离不够）红叉闪 3 次 + 顶部闪「距离不够」后消失、不选中；退出选择即收起战术标记；技能窗不显示目标；未知怪不显示预计伤害，已知怪才显示；目标可取消。
  - 落点选择：与「你的回合」同位置显示红色常驻「请选择移动位置」，下方提示选目标附近点位或「留在原地」。
  - 玩家能走进空出来的中心；普通移动只画相邻空位。解离突刺非背袭命中进入落点选择时，画原位白环及目标相邻空位箭头。背袭和普通攻击不进入。
  - 怪物受击后转身面向攻击来向；没有单独的转向回合。
  - 双怪：点选目标、只杀一只不结束、全灭胜利；帮厨追击/被堵。
  - 图鉴：未命中过显示 `？？？`，命中一次解锁 HP/攻击/防御/速度/技能；预览命中不写盘。
  - 第一场仍在第 4 次怪物行动触发清除协议，战败回寝室；攻击按钮只可点一次（教程对话后灰）、不弹技能窗；进入/首击/首移/首防四段对话见 §7.1。
  - `prefers-reduced-motion` 下无位移/白闪但信息完整。
- 布局：390×844、1200×648，另测 360/394/430/788 宽；canvas 填满、无黑边、按钮/行动表不重叠、console 0 error。
- 单测：`test/battle-slots/ai/flow/gauge/preview/layout/rail-transition/multi/balance/damage/frame-sequence/assets/pending/codex.test.ts`。

## 11. 未来扩展（不在本轮）

- 多个可操控角色：`party[]` 已 N-ready；需要队伍 UI/换人/多角色立绘与技能目标（友方/自身）。
- EP / 技能上限 / 冷却型玩家技能：`SkillDef` 已有 `cooldown`，加 `ep` 即可。
- 核心暴露 / 破核 / 更多 Boss 阶段：在 `damage` 里加 ×1.5 与处决标记（蒋妃 Boss 已按 §13 接入，后续章节延续）。
- 地图接敌四档（背袭/侧袭/正面/被袭）：在 `createBattle` 里加先制/初始点位/初始朝向参数，不改 reducer。

## 12. 版本

- v1.0（2026-10-25）：三排/换位/夹击/核心/EP 的完整回合制设计（未实现）。
- v2.0（2026-11-21）：六站位跑条制；1v1、跑条、方向性技能、背袭/镜像位移、意图锁定；第一章两场接入。
- v3.0（2026-11-22）：七点位（中心可站）、删除转向行动、怪物自由瞄准/受击转身/移动追击、御膳房双怪、点选目标、顶部只留行动表；多人队伍数据结构预留。
- v3.1（2026-11-22）：删场上意图/常驻名牌/点位圈/朝向/目标白圈/静态地面圈（保留选中目标闪烁绿圈 + 头顶名字/血条，v0.1.39）；rail 64；攻击技能窗；防御平减+背袭穿防；`pendingMove` 落点选择（删除自动闪现）；小白图鉴；攻击前未知怪隐藏预计伤害。
- v3.2（2026-11-24）：七点位视觉正六边形等距（逻辑角度不变）；敌人执行时重选目标/不空放；闪避属性与位移；目标/玩家受击血条动画；御膳房战斗背景纯地面。
- v3.3（2026-11-25）：**11 点位四三四**（上 4 / 中 3 / 下 4，新增 4 个端点），容量 7 → 11；判定改**真实网格坐标**——`POINT_VECTORS`/`RING_ANGLES` 删除，正面 ≤60°、背面 ≥120°，`single-front` ±30°（只命中瞄准点）、`front-arc` <120°；布局改 `maxSpacing 172`/`minSpacing 96`；四角是 2 邻死胡同。
- v3.4（2026-11-29）：**动态遭遇 + 先手 + 援军**。怪数 = 同时追击数 × 2（场上上限 4，其余从舞台边缘补位）；
  偷袭 → 我方先手回合，被怪从视野外贴上 → 敌方先手回合；图鉴改按 `codexId`（类型）记；
  新增 `BattleSetup.reserve` / `initiative`、`BattleState.reserve` / `surprise` / `surpriseActed`、
  `BattleEvent.kind='reinforce'`。护栏 `test/battle-initiative.test.ts`。
- v3.3.1（2026-11-29）：修站桩怪无限僵局——`stationary` 够不着时空等一拍后必须朝目标走，
  `BattleUnit.turnsSinceAttack` 只在真正出手时清零（挪步不清零，否则会「走一步、等一拍」）。
  护栏 `test/battle-antistall.test.ts`（规划规则 + 只防御必须能分出胜负）。
- v3.6（2026-12-28）：**普通矿工三单位 + 临时属性状态 + 防御协议 + 遭遇战蚀变**：`BattleUnit.statuses`/`effectiveCrit`/`effectiveDodge`；
  巡逻单元「信息优势 / 侦查攻击」、守卫单元「铁拳进攻 / 被动防御协议（30% 换位）」；遭遇战版清除单元 72 HP 与巡逻/守卫同档；
  御膳房/慈宁宫每只梦域幻影独立 10% 等概率蚀变成矿工；首次变化四句对话（设备级只播一次）；取消金吾卫矿工伪造（codexId `guard-cining`）。
  护栏 `test/battle-miner-units.test.ts`、`test/ch01-miner-infiltration-wiring.test.ts`、`test/battle-codex.test.ts`、`test/rpg-drops.test.ts`。

## 13. 坤宁宫扩展（v3.4+，2026-12-29，0.1.127）

- 数据与核心：`BattleArena` 加 `'kunning'`；`EnemyArtId` 加 `'jiangfei'`；`BattlePhase` 加 `'retreat'`；`SkillKind` 与 `EnemyIntent` 加 `'summon'`；`BattleSetup` 加 `noInfiltration / bossRules / guardReinforce / fixedDrops`；`BattleState` 加 `playerActions / bossSummons / guardActions / reinforcementsSpawned`；事件加 `summon`、`retreat`，`attack/item-attack` 加 `redirectedFrom/redirectedTo`。实现见 `src/battle/data/kunning-*.ts` 与 `src/battle/core/{battle,ai,slots}.ts`。
- **帝心所钟**：Boss 战蒋妃 `right` 带被动 `jiangfei.dixin`。单体普攻/解离突刺/破釜突刺/攻击道具指向蒋妃且其相邻（网格距离 1）存在其他存活友方时，按 `KUNNING_REDIRECT_PRIORITY=[...MIDDLE_SEVEN_SLOTS,...CORNER_SLOTS]` 取首个代承友方（蒋妃 right：upperRight→center→lowerRight→upperFarRight→lowerFarRight）；蒋妃 HP/位置不变，伤害、防/闪/背袭/落位按承伤友方结算；AoE（all-slots）不转移。`previewPlayerAttack` 同步实际目标；事件带 `redirectedFrom/To`；日志「帝心所钟：<友方> 替蒋妃挡下了攻击。」。场景绘制金色护盾/光链+「帝心所钟」小字与预览提示。
- **帝心所钟 · 代承动画（2026-12-31 邮件 uid=293）**：纯几何真值 `src/battle/dixin-anim.ts` 的 `planDixinRedirectAnimation()` + `DIXIN_INTERCEPT`（`gapRatio 0.5`、`minOffset 18`、`enterMs 115`、`returnMs 125`）。玩家（周全）在代承命中时仍朝**原选中的蒋妃槽位**用 `meleeStrikePoint` 冲刺/出招并按蒋妃位置决定朝向（不再朝 `event.targetSlot` 的挡刀友方冲，消除「打歪」）；挡刀友方与玩家同拍起跑（先创建 tween、先落位）从自己的槽位移到「蒋妃 → 玩家刀位」连线上的拦截点（点到攻击线距离 0、贴蒋妃身前）。命中帧以挡刀友方**此刻** `headPoint` 为落点：受击闪白、`bladeTrail`/`hitBurst`、伤害数字/暴击反馈、命中音效、临时血条（`animateRedirectTargetHp` 在挡刀怪头顶按旧→新滚血后淡出，不挪走选中目标蒋妃的名牌/血条）全落在挡刀友方身上；`playDixinGuardFx` 光链从蒋妃连到拦截位置的挡刀友方并保留「帝心所钟 · 代承」小标。收势时玩家（或解离突刺留位）与挡刀友方各自 `returnToSlot`（挡刀友方回 `event.targetSlot`），用计数器汇合两边都完成才 `next()` 一次；`reduced` 下双方不位移、原地受击、`returnToSlot` 同步回调照常收尾。攻击道具 `animateItemAttack` 复用同一拦截计划（从玩家槽位 → 蒋妃槽位的飞行线上挡下，命中后回位）。护栏 `test/battle-kunning-dixin-anim.test.ts`；实测证据 `.evidence/email/293/`（390×844 DPR2：玩家冲刺终点 (464,758) 与蒋妃方向夹角 0°、挡刀怪拦截点 (498,758) 在线距离 0px、蒋妃 HP 120→120、挡刀怪 38→30、`lastRedirect.from/to=jiangfei/eunuch-phantom#1`、reduced 零位移、console 0、不写存档）。
- **爱妃懿旨**：仅存活敌方（含蒋妃）<3、冷却就绪且中七点或蒋妃相邻有空位时空位时施放；按 `bossSummons%2` 交替召唤太监·幻影 / 金吾卫（满血、gauge=0、朝左、id `<codexId>#N`，入 `state.enemies` 不入 reserve）；`cooldowns[yizhi]=base+1=2` 抵消 `beginTurn` 预减 → 隔一次自身行动，不能连发；无空位等待。场景 `animateSummon` 暖金/粉白光柱+光环+「爱妃懿旨」。
- **凤袖斥退**：存活敌方 ≥3 且与蒋妃相邻时对该玩家单点正面 power 0.65；否则端坐等待，永不移动。蒋妃 120HP/攻10/防4/速7/闪0/暴5/Lv6，`stationary`。
- **HP 归零即胜**：任何伤害令蒋妃 HP≤0，立即 `phase='victory'`（残余随从不必清），日志驱散残影；掉落固定 幸福凝珠×1 + 识能碎屑×3（`dropsForSetup`/`dropsForEncounter(enemies,setup)`），Boss/突围战 `noInfiltration:true`，普通遭遇保留 10% 矿工蚀变。BGM：Boss `ch01KunningBoss`，其余 Kunning `ch01Battle`。
- **突围战**：`guardReinforce{cap:4, everyActions:2, retreatAfterActions:4, retreatWhenFull:true}`；每条行动结算后：每新死 1 名金吾卫→补 1（存活<4、有空位），若行动者是金吾卫且 `guardActions%2===0` 且存活<4→补 1；`guardActions>=4` 或 存活=4 且 `reinforcementsSpawned>=1` → 清意图/行动、`phase='retreat'`、写一次 `retreat` 事件与日志；此后所有行动空操作。场景 `retreat` 走短对白+白闪返场，不按战败结算。
- **场景**：`src/scenes/battle-ch01-scene.ts`（arena kunning、蒋妃美术与两技能帧条、summon/reinforce/redirected/retreat、5-A/5-B 插话阈值 `nextKunningBossTalk`、dropsForSetup、Boss victory Lv10 真实 reducer 预览）；护栏 `test/battle-kunning-{boss,gate,encounter,scene-wiring}.test.ts`。详见 `docs/KUNNING-IMPLEMENTATION.md` §6。
