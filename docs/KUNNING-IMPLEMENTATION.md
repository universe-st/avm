# 第一章第四节《坤宁宫》落地记录

> 状态：已实现并接入正式流程（2026-12-29，版本 0.1.127 / versionCode 128，随发布提交入库）。设计依据：[PLAN-KUNNING-PALACE.md](PLAN-KUNNING-PALACE.md)（2026-12-29 第二版）。逐字剧本真值在 `src/story/ch01-kunning.ts`，本文只做落地索引与口径说明，不复制台词。

## 1. 交付范围

- 64×88 格露天宫苑（10 分区、56 件立物、22 宝箱、12 巡逻、2 剧情哨兵、3 条进前庭路线）。2026-12-29 用户反馈返工：摊棚（stall）全部移除；8 种立物改由游戏素材大师（Seedream 5.5 原生透明）生成；废稿匣（draft-box）不再单独画，直接复用御膳房 / 慈宁宫同款宝箱 `chest_closed.png`（见 §11）。
- 六幕 15 段逐字剧本（73 行）与演出 cue；手谕线索只作爱心/水滴暗示。
- 六狮泉池心形机关（必须先偷听 + 看过手谕 + 在池边显影后才能转动；四向转动、顺时针、六狮全对齐开门）。
- 军师/心理防线：正殿内门「心防」膜（靠近触发 2-B、对齐后自动破开）。
- 三场战斗：普通遭遇（`battle.ch01.kunning`）、养心殿偏门突围战（`battle.ch01.kunning.gate`，增援+自动撤退）、蒋妃 Boss 战（`battle.ch01.kunning.boss`，帝心所钟 / 爱妃懿旨 / 凤袖斥退、HP 归零即胜、幸福凝珠×1+识能碎屑×3、BGM《小皇帝的心事》）。
- 战斗插话 5-A / 5-B（开战后与蒋妃 ≤70% HP 各一次）、突围插话 1-D、战后 5-C 偷袭变身蒋妃（形态保留为 8 向行走+静态）。
- 蒋妃形态通过养心殿偏门（巡逻垂首让路、门禁 6-A、白场收束结束卡），坤宁宫标记 `completed`。
- 慈宁宫北出口 G8 后直接进入坤宁宫；坤宁宫南门洞可返回慈宁宫（落回北出口旁，朝南）。
- 存档：3 槽新增 `ch01Kunning` / `battleKunning` 模块识别与 `kunning` 状态快照；检查点 `kunning.explore` / `kunning.done`。

## 2. 地图真值

真值：`src/map/rooms/ch01-kunning.ts`（ASCII 64×88、`KUNNING_ROOM` 全关基准、`kunningRoom(state)`、`validateKunningData()`）；底图合成：`tools/compose-kunning-map.py` → `src/world/kunning-map.gen.ts`、`public/assets/img/map/ch01/kunning/{terrain-0..19.webp,standees/*.webp}`（立物 webp 为游戏素材大师生成的只读输入，compose 不再重画；`draft-box` 读 `public/assets/img/ui/ch01/kitchen/chest_closed.png`）。护栏：`test/kunning-map.test.ts`（19 条）。

### 2.1 关键点位

| 名称 | 格坐标 `[col,row]` | 说明 |
| --- | --- | --- |
| `spawn` / `ciningReturn` | `[32,86]` | 出生点，南端门洞前（门洞 row 87 cols 31–33 恒开） |
| `frontPoolCenter` | `[32,44]` | 六狮泉池中心（池心石桥可站） |
| `innerGate` | `[32,22]` | 正殿内门（门格 cols 30–34 × rows 21–22，共 10 格，`innerOpen` 控制） |
| `yangxinGate` | `[56,20]` | 养心殿偏门前（门格 row 18 cols 55–57，`yangxinOpen` 控制） |
| `eavesdrop` / `eavesdropWall` | `[12,51]` / `[14,51]` | 西宫墙外巷绿篱拐角偷听站位 / 墙内剪影提示格 |
| `wastePile` | `[56,47]` | 御笔废谕堆互动站位（堆在 `[55,46]` 的 edict-pile） |
| `drafts` | `[52,44] [46,39] [51,56]` | 3 份可翻看废稿（回字内院 NW、西外廊、南外廊） |
| `lions` | `[29,39] [35,39] [29,44] [35,44] [29,49] [35,49]` | 六狮座 `o` 格，顺序 upperLeft, upperRight, middleLeft, middleRight, lowerLeft, lowerRight |
| `southWestSafe` | `[10,79]` | 突围战撤退落点 |
| `bossDefeatRespawn` | `[32,50]` | Boss 战败重来落点 |

其余门洞：`moonWest` cols 19–20 × rows 39–41、`moonEast` cols 44–45 × rows 39–41、`outerGate` row 61 cols 31–33（均常开）。`KUNNING_POINTS.innerGateDoor` / `yangxinDoor` 为门格数组。

### 2.2 分区（10）

`southEntrance`（南入口·承露夹道）、`southStreet`（外廓南横街）、`hydrangeaCourt`（西南海棠影壁院）、`westAlley`（西宫墙外巷·偷听角）、`backlane`（东南值房后巷）、`edictCourt`（东宫墙外巷·御笔废谕偏院）、`yangxinAlley`（养心殿偏门·长夹道）、`forecourt`（坤宁宫前庭外院/东西回廊）、`poolCore`（前庭核心·六狮泉池）、`innerGate`（正殿内门）。另含未单列的中轴夹道与东侧折巷。

### 2.3 宝箱与巡逻

- 22 箱 `ch01.kunning.01..22`，按区：南横街 4、海棠影壁院 3、西巷 3、后巷 2、废谕偏院 4、前庭 4、回廊/支巷 2；`chips` 1–3，全部可达、两两欧氏距离 ≥5。
- 12 巡逻（7 太监·幻影 + 5 金吾卫）：`south.0/1/2`、`hydrangea`、`west.alley`、`backlane.guard`、`edict.eunuch`、`edict.guard.0/1`、`court.eunuch`、`court.guard.0/1`；不跨墙、不进泉池安全区。
- 2 剧情哨兵：`yangxin.guard.0 @ [54,20]` 朝右、`yangxin.guard.1 @ [58,20]` 朝左，不进巡逻表。
- 连通性（2026-12-29 立物返工后重测）：全关基准 2258 可走格、spawn 可达 2223 格（唯一不可达是内门未开时的殿内 35 格）；两门全开 2271 格同一连通域。立物 56 件（9 种）223 个探针格全部在 `#/o`，零落可走格。移走摊棚 / 旧轮廓后释放的格已开放为可走；2 格新成死角的 `o`（[21,23]/[43,23]）封回墙体 `#`；宝箱 03 移至 [23,75]、19 移至 [41,23]、20 移至 [23,23] 以保持「至少两面被墙/水/立物挡住」。底图 20 块 768×864（约 3.74 MB）。

## 3. 状态、背包、存档与进度

- `KunningState` / `KunningSnapshotV1`（`src/app/kunning-state.ts`）：`openingSeen / eavesdropSeen / edictClue / draftsRead(1..3) / lionIntroSeen / barrierSeen / lions[6] / breakoutSeen / gateInterrogated / bossDefeated / jiangfeiForm / completed / hasWitnessedTransformation / cleared / respawnMs / explored / chests`。`sanitizeKunningSnapshot` 白名单校验；`jiangfeiForm ⇒ bossDefeated`；`completed ⇒ bossDefeated && jiangfeiForm`；`cleared` 去重 ≤64；`explored` ≤4096；`chests` 仅 01..22 ≤32；`draftsRead` 仅 `draft.1..3`；`respawnMs` 只保留已清除 id、0..30000（缺失/异常按 30000，超限夹 30000）。
- 巡逻清除/重刷：`clearKunningPatrol(state,id,now?)` 就地写 `cleared` 与 `respawnMs=30000`；`tickKunningRespawns(state,dtMs)` 回 `{ state, respawned }`，到 0 移除 cleared 与记录；只在世界推进段倒数（对话/菜单/战斗冻结）。
- 通行派生：`kunningRoomState(state)` → `{ innerOpen: areKunningLionsAligned(lions), yangxinOpen: state.completed === true }`。
- 周目：`RunStateV1.kunning?`（`src/rpg/run-state.ts`）；`FieldBag.kunning()/saveKunning()/kunningChests()/openKunningChest()/adoptKunningCarry()`（`src/app/field-bag.ts`）；`run-store.ts` 序列化补 `kunning` 缺省 `newKunningSnapshot()`；宝箱开箱真值 `src/rpg/kunning-chests.ts`（`openKunningChest`）。
- 模块与存档：`src/app/modules.ts` 增 `ch01Kunning`、`battleKunning`；`src/app/save/kunning-save.ts` + `schema` / `save-availability` / `restore-plan` 支持 `ch01Kunning`、`battleKunning`；存档缩略图 `img.ui.save.kunning`（96×96，`public/assets/img/core/save_kunning.webp`）。
- 检查点（`src/app/progress.ts`）：`kunning.explore`「坤宁宫 · 探索宫苑」、`kunning.done`「第一章 · 第四节 完」；`ContinueDestination.module` 含 `ch01Kunning`，两检查点均 `{ module:'ch01Kunning', data:{ resume:'explore' } }`。
- 护栏：`test/kunning-state.test.ts`（26）、`test/kunning-puzzle.test.ts`（18）、`test/kunning-chests` 相关、`test/progress.test.ts`、`test/run-state*.test.ts` 等。

## 4. 六狮谜题真值

真值：`src/map/core/kunning-puzzle.ts`。六狮顺序 `upperLeft, upperRight, middleLeft, middleRight, lowerLeft, lowerRight`；初值 `[1,2,0,3,2,0]`，目标 `[0,0,3,1,1,3]`，顺时针按压次数 `[3,2,3,2,3,3]`（0=北/1=东/2=南/3=西，方向 `kunningDirectionName`）。

- 阶段判定 `kunningPuzzleStage(state)` 顺序：`completed → done`；`jiangfeiForm → gate`；`bossDefeated && !jiangfeiForm → form`；`!eavesdropSeen → findClue`；`!edictClue → edict`；未全对齐 → `fountain`；全对齐 → `barrierSeen ? 'boss' : 'barrier'`。先决条件优先于脏档里「六狮对齐但没偷听/没手谕」。
- 转动 `rotateKunningLion(state|arr,index)`：对象入参就地更新 `state.lions`；必须 `edictClue===true` 且未锁定（`lionsLocked` / `gate` 阶段锁定），返回 `{ ok, reason, index, from, to, lions, aligned, solved, doorOpen }`；裸数组入参不做线索校验。
- `completeKunningGate(state)`：设 `completed=true`，幂等（`completed | already-complete`）。
- 自动目标 `kunningAutoObjective(state)` 取 `src/story/kunning-text.ts` 的 `KUNNING_OBJECTIVES`（findClue/edict/fountain/barrier/boss/form/gate/done）；动作与通知真值 `KUNNING_ACTIONS` / `KUNNING_NOTICES`。

## 5. 剧本、演出与场景接线

- 逐字剧本：`src/story/ch01-kunning.ts`，15 段 73 行：`opening`（3 对白+1 系统）、`gateUnmasked`、`gateInterrogate`、`gateRetreat`（3）、`escapeReturn`（3）、`barrier`、`eavesdrop`（5）、`edictPile`、`clueFound`（4）、`fountainIntro`、`fountainSolved`（7，蒋妃 4 句）、`bossTalkA`、`bossTalkB`、`bossFinish`、`gatePass`（8）。每段 `beats[{id,line?|cue?}]` 按序播放；`KUNNING_CUES` 25 个必需 cue + 辅助 `guards-surge / flashback-shatter / guards-rush / resolve-grip` 等；`KUNNING_SCRIPT_META` 给每段句数；`KUNNING_ALL_CUES`。对话立绘对位登记 `src/story/portraits.ts`（蒋妃/周全（蒋妃形态）→ jiangfei；太监甲/乙、金吾卫/甲/乙、周全（回忆）、郑卿（回忆））。
- 探索场景：`src/scenes/ch01-kunning-scene.ts`（约 3.4k 行）+ 世界模块 `src/world/kunning-{garden,enemies,puzzles,chests,overhead,script-cues,map.gen,context}.ts`、`src/actors/kunning-jiangfei.ts`、`src/map/core/kunning-{puzzle,enemy-rules}.ts`。场景触发链：
  1. `opening` 开幕（`openingSeen`；预览 `phase=opening`）。
  2. 到达养心殿偏门前（未变身）：未化身太监靠近 → `gateUnmasked`（喝退/警告）；顶着太监伪装靠近 → `gateInterrogate` 盘问（结束后 `gateInterrogated=true`）→ 自动 `requestBattle({mode:'gate'})` 进入突围战；战内到撤退条件后由战斗场景播 `gateRetreat` 3 行并白闪返回；返场只播 `escapeReturn`（`breakoutSeen`），落 `southWestSafe`。`battle.gate` 真战败（极端）同样落 `southWestSafe` 并可直接按已撤离处理。
  3. 心防：靠近内门（`!aligned`）触发 `barrier`（`barrierSeen`；弹回 + 刺膜特效；`edictClue` 前/后可重复提示）。
  4. 偷听：到 `eavesdrop` 自动 `eavesdrop`（`eavesdropSeen`）。
  5. 废谕堆：互动 `edictPile` → `clueFound`（`edictClue=true`，线索卡/提示）；`drafts` 3 处可翻看废稿（`draftsRead`）；泉池池底水痕仅在 `edictClue` 后显影（`lionIntroSeen`）。
  6. 泉池：首次进入并已得手谕触发 `fountainIntro`（`lionIntroSeen`）；六狮可转；全对齐触发 `fountainSolved`（水心成形、`KUNNING_ASSET_KEYS.sfx.heartForm/barrierShatter/gateOpen`、心防崩解、朱门开启、蒋妃登场）→ 自动进入 Boss 战（`enterModule('battleKunning', { encounterId: boss, returnTo:'kunning', carry:{run}, point: bossDefeatRespawn 世界坐标, allowReturn:true, preview })`）。
  7. Boss 战返场 `outcome:'boss-victory'` → 落 `bossDefeatRespawn`，`deferAfterEntry` 播 `bossFinish` 5-C（`bossDefeated/jiangfeiForm/hasWitnessedTransformation=true`，外观切蒋妃、`saveProgress('kunning.explore')`）。
  8. 蒋妃形态：巡逻/哨兵垂首让路（不引战、不涨警觉）；靠近养心殿偏门触发 `gatePass` 6-A（`gateInterrogated`，门开、白场收束、`completed=true`、`saveProgress('kunning.done')`、结束卡；预览保留卡）。
  9. 普通巡逻遭遇：`enterModule('battleKunning', { encounterId: CH01_KUNNING_BATTLE_ID, encounter: { chasers, kinds, initiative, chase, clearedIds, ... }, returnTo:'kunning', carry:{run}, point: 遇敌点, clearedIds, preview, allowReturn:true })`；返场 `outcome:'victory'|'defeat'`、`cleared` 写 `clearKunningPatrol`（`respawnMs=30000`），`defeat` 落回点。
  10. 南门返回：互动 `ciningReturn` → `enterModule('ch01Cining', { fromKunning:true, ... })`（回北出口旁朝南；不重播 G8/开幕）。
- 预览/调试：舞台 `scene.ch01.kunning` 支持 `phase=opening|explore|gate|eavesdrop|edict|fountain|barrier|boss|form|done`、`spot=`（entrance/southStreet/hydrangea/westAlley/eavesdrop/backLane/edict/yangxin/court/pool/inner/return/lion0..5/`col,row`）。DEV 下 `window.__avmKunning()` 返回只读快照（`phase/player/state/dialogue/enemies/puzzle/garden/lastActionSource/scriptLog/cueLog/...`），`preview/debug` 时附带 `teleport(col,row) / interact() / attack() / advance() / skipDialogue() / skipScript() / openMap() / closeMap() / setExposure() / setDisguise(ms) / forceState(partial)`。`*` 实测提示：`formatStealthCountdown` 输出 `0:03` 等，勿写 `03`。
- 慈宁宫联动：`src/scenes/ch01-cining-scene.ts` 增 `fromKunning` 落点（北出口旁朝南，不重置北出口对话）、G8 播完/北出口动作 `前往坤宁宫` 调 `leaveToKunning()`；失败 `expelling=false` 可重试。`src/story/ch01-cining-guide.ts` 的北出口标签改「前往坤宁宫」。
- 注册：`src/app/scene-keys.ts` 加 `ch01Kunning`；`src/app/modules.ts` 加 `ch01Kunning`/`battleKunning`；`src/dev/stage-catalog.ts` 加 `scene.ch01.kunning`、`battle.ch01.kunning`、`battle.ch01.kunning.gate`、`battle.ch01.kunning.boss`；`src/main.ts` 注册场景。

## 6. 战斗规则、数据与场景演出

真值：`src/battle/data/kunning-battle.ts`、`kunning-encounter.ts`、`kunning-gate-battle.ts`、`kunning-boss-battle.ts`、`src/battle/core/{battle,ai,slots}.ts`、`src/battle/data/skills.ts`、`src/rpg/drops.ts`、`src/battle/bgm.ts`；场景接线：`src/scenes/battle-ch01-scene.ts`、`src/battle/kunning-scene-plan.ts`、`src/ui/battle-ch01-modals.ts`。护栏：`test/battle-kunning-boss.test.ts`（28）、`test/battle-kunning-gate.test.ts`（8）、`test/battle-kunning-encounter.test.ts`（15）、`test/battle-kunning-scene-wiring.test.ts`（19）+ 既有 battle 回归。

### 6.1 三场 setup

| 场次 | id / 模块 | 布局 | 规则 |
| --- | --- | --- | --- |
| 普通遭遇 | `battle.ch01.kunning` / `battleKunning` | 动态 `buildKunningEncounter(input)`：`chasers`（默认 1，预览 4/8）→ 2×追击数、场上上限 4、reserve 补位；`kinds` 仅 eunuch/guard；玩家在左 | `arena:'kunning'`；不蚀变豁免（`applyMinerInfiltration` 率 10% 蚀变为三种矿工）；BGM 绑定《刺王杀驾》`ch01Battle`；真实队伍/道具由 `RunState` 覆盖（`buildPartyFromRun` + `run.inventory`）；胜利按敌掉落、战败 10% 经验回满血 |
| 养心殿偏门突围战 | `battle.ch01.kunning.gate` / `battleKunning`（静态 `CH01_KUNNING_GATE_BATTLE`，`buildKunningGateBattle`） | 金吾卫 `center` + `upperRight`；蒋妃未在场 | `noInfiltration:true`；`guardReinforce:{cap:4, everyActions:2, retreatAfterActions:4, retreatWhenFull:true}`：玩家每次行动后每死 1 金吾卫补 1（存活<4、有空位），每 2 次金吾卫行动补 1；`guardActions>=4` 或存活 4 且已有增援 → `phase='retreat'`；**撤退≠战败**：不结算、不发经验/掉落、保持 HP；结算面板不出现；节点 `gateRetreat` 对白后白闪返场 `outcome:'retreat'` |
| 蒋妃 Boss | `battle.ch01.kunning.boss` / `battleKunning`（静态 `CH01_KUNNING_BOSS_BATTLE`，`buildKunningBossBattle`） | 我方默认队形（`buildPartyFromRun(slot:'left')` + 小白，位于左侧），蒋妃 `right`、金吾卫 `center`、太监 `upperRight`、`lowerRight` | `noInfiltration:true`；`bossRules`；蒋妃 120 HP / 攻10 / 防4 / 速7 / 闪0 / 暴5 / Lv6，`stationary`，技能 `jiangfei.dixin`（被动）、`jiangfei.yizhi`（召唤，冷却 1）、`jiangfei.fengxiu`（power .65 单点正面）；随从 `chaser`；HP≤0 立即 `phase='victory'`（不论随从存活）；`fixedDrops:{fragmentId:'emo.happy.bead', fragmentCount:1, chips:3}` + 固定掉落覆盖普通累加；BGM `ch01KunningBoss` |

### 6.2 三技能口径

- **帝心所钟**（`jiangfei.dixin` passive）：仅当攻击目标带该被动（或 `codexId/art==='jiangfei'` 且技能表含 passive）且与蒋妃网格距离 1 内有其他存活友方时，单体普通攻击/解离突刺/破釜突刺/攻击道具改由友方代承；`hit==='all-slots'` AoE 不转移。承伤顺序 `KUNNING_REDIRECT_PRIORITY = [...MIDDLE_SEVEN_SLOTS, ...CORNER_SLOTS]`；蒋妃 `right` 的相邻点为 `upperRight / upperFarRight / center / lowerRight / lowerFarRight`，代承优先序 `upperRight → center → lowerRight → upperFarRight → lowerFarRight`。实际受击按承伤友方 slot/facing 重算防/闪/背袭/落位；事件 `targetId/targetSlot` 为承伤友方并带 `redirectedFrom/redirectedTo`；日志「帝心所钟：<友方> 替蒋妃挡下了攻击。」；`previewPlayerAttack` 同步返回实际目标与转移字段。场景 `animateAttack` 打实际承伤友方，叠金色护盾/光链/「帝心所钟」小字（不闪蒋妃），目标预览追加「帝心所钟：将由友方代承」，蒋妃名牌追加「· 帝心所钟」。
- **爱妃懿旨**（`jiangfei.yizhi` summon，冷却 1）：仅当存活敌方（含蒋妃）< `summonThreshold=3` 且冷却就绪且中间七点/蒋妃相邻有空位时为意图；召唤类型按 `bossSummons % 2 === 0 ? 太监·幻影 : 金吾卫`（第 1 次太监、第 2 次金吾卫、第 3 次太监…），满血、`gauge=0`、朝左、id 为下一个 `<codexId>#N`，只入 `state.enemies`（不进 reserve）；发 `summon` 事件 `{kind,actorId,actorName,unitId,unitCodexId,unitName,unitArt,slot,text}` + 日志；`bossSummons++`。冷却实现为技能表/`bossRules` 写 1、行动后写 `cooldowns[id]=base+1=2` 抵消 `beginTurn` 预减（行为＝隔一次自身行动，不能连发）。无空位/冷却中等待，不移动。
- **凤袖斥退**（`jiangfei.fengxiu`）：存活敌方 ≥3 且玩家与蒋妃网格相邻 → 对相邻玩家单点正面 0.65 伤害；不相邻或人数不足/冷却时端坐等待；永不移动。
- `SkillKind` 加 `'summon'`；`EnemyIntent` 加 `summon` 变体（`formatIntent` 已支持）；图鉴技能标签 `battle-ch01-modals.ts` 补「召唤」；`EnemyArtId` 加 `'jiangfei'`、`BattleArena` 加 `'kunning'`、`BattlePhase` 加 `'retreat'`。

### 6.3 战斗场景演出（`battle-ch01-scene.ts`）

- 舞台：`BATTLE_ASSET_KEYS.stage.kunningCourt`（720×1280 坤宁宫前庭殿前石阶），暖金/粉白斜光束+浮尘；`enemyArtFor('jiangfei')` 用 `BATTLE_ASSET_KEYS.jiangfei.dirs` + `BATTLE_JIANGFEI_ART`（0.458、371、shadow 104）、`BATTLE_JIANGFEI_ATTACKS`（`attack_fengxiu` hitFrame 3 / originX 0.71；`cast_yizhi` hitFrame 4 / originX 0.5；55ms×12）；缺图回退 guard；`BATTLE_HEAD_KEYS.jiangfei` 头像已接入行动表/图鉴。
- `summon` 动画：暖金/粉白光柱+光环+「爱妃懿旨」小字显形落位；`reinforce` 用 `actorId` 从 `state.enemies` 查新单位生成（真实浏览器实测 `guard-cining#3`）；`attack.redirectedFrom/redirectedTo` 表现见 6.2；`retreat` 事件→`handleKunningRetreat()` 只播 3 行 `gateRetreat` → 隐藏 HUD → 白闪/淡出 → `enterModule('ch01Kunning', {retry:'explore', victory:false, retreat:true, outcome:'retreat', battleId:gateId, cleared:[], point:launchPoint, carry:{...carry, run:this.run}, preview})`，全程不调 `settleBattleOnce`、不判败、不发经验/掉落、不播胜败曲/结算面板、不接受操作。
- 5-A / 5-B：`afterAction` 下一次回合开始前判定，`nextKunningBossTalk` 纯函数（`kunning-scene-plan.ts`）：5-A `!aPlayed && phase 非终局 && state.playerActions>=1`（4 行）；5-B `aPlayed && !bPlayed && bossHp>0 && bossHp<=floor(bossMaxHp*0.7)=84`（6 行）；同次行动同时跨过两阈值按 5-A→5-B 补播；Boss 归零直接胜利，不补播 5-B；播话期间 `busy/actionsDisabled` 冻结输入，播完续 `beginTurn()`。台词取 `KUNNING_SCRIPT.bossTalkA/B.lines`。
- 结算/返场：`dropsForSetup(this.setup)`；预览内存周目 `settleKunningPreviewRun`；Boss 胜利/战败、gate 真战败、普通遭遇统一 payload `{retry:'explore', victory, outcome, battleId, cleared, point, carry:{...carry, run:this.run}, preview}`；Boss 胜利 `outcome:'boss-victory'` → 探索场景播 5-C；普通遭遇 `cleared` 清巡逻；按钮文案「回坤宁宫」。
- 预览：`phase=victory` 的 Boss 预览用 Lv10 演示周目 `KUNNING_BOSS_VICTORY_PREVIEW_LEVEL=10` + `kunningBossVictoryPreviewRun()`，真实 reducer 打穿（打不赢退回 mid）；`phase=mid` 用 `buildKunningBossMidPreview`（真实 `createBattle + startNextTurn`，不把玩家从 right 挪走）避免与蒋妃 right 冲突；普通遭遇预览 `enemies=4|8`、`kinds`、`initiative`、`chase`、`infiltrate`；gate 预览 `phase=mid/victory/defeat`。
- 调试快照 `__avmBattle()` 增 `setupId / arena:'kunning' / returnTo / kunningCarryKeys / kunningHasCarryRun / kunning{encounterId,encounter,returnTo,clearedIds,bossTalkAPlayed,bossTalkBPlayed,gateRetreatStarted} / playerActions / bossSummons / guardActions / reinforcementsSpawned / bossHp / bossMaxHp / redirected`。

### 6.4 掉落与 BGM

- `dropsForEnemy('jiangfei') = { fragments:{'emo.happy.bead':1}, items:{chip:3} }`；`dropsForSetup(setup)`（别名 `dropsForKunningSetup`）对 gate 空、boss 固定、普通逐敌累加；`dropsForEncounter(enemies, setup?)` 传 setup 按上；测试验证 boss 不累计随从掉落。
- `battleEntryBgmId('battle.ch01.kunning.boss') = 'ch01KunningBoss'`；其它 `battle.ch01.kunning*` 返回 `undefined`（场景绑定 `ch01Battle`，即《刺王杀驾》）；胜利/失败曲沿用 `ch01Victory`/`ch01Defeat`。BGM 曲目登记 `src/audio/bgm-tracks.ts`（`ch01KunningBoss`：标题《小皇帝的心事》，`ch01Kunning` 场景探索仍绑 `ch01Outdoor`）。
- 注：`stage-catalog` 普通遭遇的 `chase` 选项描述虽提到追击曲，当前 `battleEntryBgmId` 对 Kunning 普通遭遇一律走 `ch01Battle`（与厨房追击曲不同）；已在遗留项记录，未在本轮改 core。

## 7. 资源、生成与登记

- bundle（`src/assets/bundles.ts`）：`ch01.kunning`（20 底图 + 8 张 AI 立物 webp + 线索图 + 蒋妃 8 向静态/8 向行走/2 技能帧条/头像 + 4 SFX + 存档缩略图；`draft-box` 复用 `ch01.kitchen` 依赖提供的 `img.ui.ch01.kitchen.chest.closed`，`stall`/`draft-box` 独立 key 与 bundle 条目已删）；`battle.kunning`（战斗舞台 `kunning_court.webp` + 蒋妃战斗素材/帧条/头像）；`ch01.portraits` 增 `jiangfei`（`portrait_jiangfei.png`）；`core` 增 `img.ui.save.kunning`；`ch01.bgm` / `battle.kunning` 依赖关系以 `modules.ts` / `stage-catalog.ts` 为准（`ch01Kunning.requires` 含 `ch01.outdoor`、`ch01.portraits`、`ch01.cining` 复用的太监/金吾卫素材；`battleKunning` 复用 `battle.kitchen` 的太监/金吾卫帧）。
- key 常量：`src/assets/keys.ts` 的 `KUNNING_ASSET_KEYS`、`BATTLE_ASSET_KEYS.jiangfei`、`BATTLE_ASSET_KEYS.stage.kunningCourt`、`BATTLE_JIANGFEI_ART`、`BATTLE_JIANGFEI_ATTACKS`、`BATTLE_HEAD_FOR_ART.jiangfei`、`PORTRAIT_ASSET_KEYS.jiangfei`、`KUNNING_WALK_FRAME`（224×400×18）。
- 素材来源与 job 见 `docs/ASSET-CREDITS.md` §51；`assets-src/kunning/jiangfei-manifest.json` 为全量哈希/帧参数/降级记录（`right=left` 镜像、`up_right=up_left` 镜像，原视频 0.75s 后背景变色/转向弃用；`cast_yizhi` 采用固定锚定单缩放 + 椭圆羽化光效窗，非完整大环）。
- 音频：BGM `public/assets/audio/bgm/ch01_kunning_boss.mp3`（2026-12-31 邮件 uid=294 战斗重制：113.736s / 128kbps CBR / 48kHz 立体声 / −16.3 LUFS / TP −4.1 dBFS / 152 BPM 4/4，Suno job `amybk5u1tded51b`、选候选 B `song-df334cab…`；旧圆舞曲 v1 源存档 `ch01_kunning_boss_source_v1_waltz*`，详见 `docs/ASSET-CREDITS.md` §60 与 `docs/AUDIO-BGM.md` §3.0.8）；SFX `kunning_water_chime.mp3` 1.368s、`kunning_heart_form.mp3` 1.92s、`kunning_barrier_shatter.mp3` 1.272s、`kunning_gate_open.mp3` 1.92s（Seed-Audio 真实 take，无兜底）。auto 指标通过，**尚无人耳试听**（上线前建议人工听一遍）。
- 生成工具：`tools/make-jiangfei-portrait.py`、`tools/kunning-assets/*.py`（10 个）、`tools/compose-kunning-map.py`、`tools/kunning_art.py`；证据 `.evidence/kunning-assets/`（65 项）、`.evidence/kunning-map/`。
- 清单：`pnpm assets:scan`（506 文件 → `src/assets/catalog.gen.json`）、`pnpm assets:check`（499 key/499 URL；1 条历史 unreferenced `cining/silk-2.webp`，非本轮）。

## 8. 自动化测试与阶段证据（截至实现完成）

| 范围 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过（收尾时由 lead 复核） |
| 新地图/状态/谜题/剧本 | `kunning-map` 19、`kunning-state` 26、`kunning-puzzle` 18、`ch01-kunning-script` 34、`kunning-enemies-rules` 10 全通过 |
| 新战斗核心/场景 | `battle-kunning-boss` 28、`battle-kunning-gate` 8、`battle-kunning-encounter` 15、`battle-kunning-scene-wiring` 19 全通过 |
| 新探索场景 | `ch01-kunning-scene-wiring` 13 通过；scene 实机脚本 `.evidence/kunning-scene/flow-report.json` 15 用例通过、console error 0 |
| 全量 vitest（阶段） | 318 文件 / 3436 用例全通过（battle-scene 交付时；此后场景打磨再由 lead 全量复跑） |
| 实机 | 探索场景 390×844 DPR2 冒烟/流程（`.evidence/kunning-scene/`）；战斗 10 个预览用例 390×844 DPR2 console error 0（`.evidence/kunning-battle/`）；Boss mid BGM `ch01KunningBoss`、蒋妃纹理/缩放/攻防转移/召唤/增援/撤退均已验证 |

## 9. 验收与发布（收尾追加）

见文末「收尾验收记录」。

## 10. 已知取舍 / 遗留项

1. Boss `phase=mid` 预览与蒋妃 `right` 冲突在场景侧用 `buildKunningBossMidPreview` 绕过，未改核心 `preview.ts`。
2. Kunning 普通遭遇 `chase=true` 时仍播 `ch01Battle` 而非厨房追击曲（`battleEntryBgmId` 返回 undefined）；如需追击曲另行改 core。
3. BGM/SFX 仅客观指标与自动审核，无人耳试听；`cast_yizhi` 光环收束为周身光晕，非原生完整大环；`up` 行走首帧 360h/底390 略矮于其它向（364–371h）。
4. Boss 战演示 victory 预览用 Lv10（设计上 Lv1 演示队打不穿），正式流程按玩家实际周目等级；是否需要进一步平衡关注真机试玩反馈。

## 11. 2026-12-29 用户反馈返工（立物 AI 重做 / 移除摊棚 / 复用宝箱与公共逻辑）

用户原话：
> 你的邮件附件02-standees.png里有些素材是直接画的？有些不好看，改成游戏素材大师生成吧。
> 还有这图上面那个stall太莫名其妙了，不要这个物件。
> 还有宝箱之类的不应该和之前的地图用一个素材吗？
> 新地图应该尽量复用以前地图的代码、架构和逻辑。

### 11.1 8 种立物全量改由游戏素材大师生成

- 旧 `tools/kunning_art.py` 的 Pillow 程序绘 10 种立物全部废弃（`tools/kunning_art.py` 已裁剪为只保留 `K` 配色表，无任何 `draw_*` / `standee` 绘制函数）；`tools/compose-kunning-map.py` 不再生成或覆写立物 webp，只**只读校验** AI 图尺寸/alpha 并烘进 preview / 探针（`standee_image(name)` / `STANDEE_SOURCE_SIZES`）。
- 8 种生成走 `game_material.action=call` 的 image 模块：`createImageJob` → `saveImageJob`（2K、Seedream 5.5、keyBackdrop=transparent、count:1、prompt 含「背景完全透明（真实 RGBA 透明通道）」）→ `runImageJob` → `getImageJob` 选型；2K 原图 → alpha 裁切 → premultiplied LANCZOS contain 进精确源画布（四周 ≥2px 透明边、底边锚定）→ RGBA webp q92 method=6。共生成 **11 次计费 11 次**（首轮 8 + `hedge` / `lantern` / `tree-bare` 各 1 次重跑修正比例）。
- 最终 job：`rockery imy8tm6l45da072`（144×140）、`flowerbed imy8tmlh17d8621`（144×92）、`stele imy8tmlhce8ebfa`（96×140）、`hedge imy8tpusm24445d`（144×46）、`lantern imy8tpuswef4242`（44×92）、`edict-pile imy8tmlhv8c4d00`（144×94）、`tree-bloom imy8tmli125fd5c`（144×188）、`tree-bare imy8tput50d9762`（144×188）。
- 产物：8 张在 `public/assets/img/map/ch01/kunning/standees/`（旧图已覆盖；`stall.webp`、`draft-box.webp` 已删除）；源 PNG 与选中 2K 原始图在 `assets-src/kunning/standees/`（`README.md` 列生成记录）；报告 `.evidence/kunning-props/report.json`、前后对比板 `.evidence/kunning-props/board-before-after.jpg`、2× NEAREST 预览 `.evidence/kunning-props/preview-2x-nearest.png`；文档图 `docs/images/kunning/standees-ai-before-after.jpg`、`standees-ai-2x.jpg`；来源登记 `docs/ASSET-CREDITS.md` §52。

### 11.2 摊棚（stall）移除

- `KUNNING_PROPS` 删去 5 条 `{name:'stall'}`（原 [12,78]、[24,81]、[38,77]、[53,82]、[51,66]），`KunningPropName` 去掉 `'stall'`；`KUNNING_ASSET_KEYS.map.standees.stall` 与 bundle 条目删除；`standees/stall.webp` 已删；`KUNNING_MAP_STANDEES` 由 61 → 56 件。
- ASCII 中由 5 座摊棚探针占用的 60 格改为 `.`（可走），新 AI 立物轮廓缩小后不再覆盖的 23 格 `o` 也开放；其中 [21,23]/[43,23] 成为封闭死角而封回 `#`（TERRAIN 同步 `x`）；连通性重测为全关 2258 可走 / spawn 可达 2223 / 不可达 35（殿内），全开 2271。

### 11.3 宝箱 / 废稿匣复用旧地图素材

- 22 个可开宝箱本来就共用 `ChestView` + `img.ui.ch01.kitchen.chest.closed/open/sheet`（同御膳房、慈宁宫）；本次把 5 个**废稿匣**（`draft-box`）的独立手绘红箱也删掉：preview 与运行时立物均直接读旧地图同一张 `public/assets/img/ui/ch01/kitchen/chest_closed.png`（key `img.ui.ch01.kitchen.chest.closed`，尺寸 112×112 → 立物显示 188×184 设计 px），经 `ch01.kunning` 依赖的 `ch01.kitchen` bundle 提供，不新增字节。
- `draft-box` 立物条目保留在原 5 处（交互点「翻看废稿」不变），`KUNNING_ASSET_KEYS.map.standees.draftBox = CH01_KITCHEN_ASSET_KEYS.chest.closed`；`standees/draft-box.webp` 已删，bundle 条目删除。

### 11.4 复用旧地图代码 / 架构 / 逻辑

- 新增 `src/world/chest-field.ts`：`FIELD_CHEST_RADIUS=120`、`FIELD_CHEST_EXPLORED_ALPHA=0.55`、`chestFeetY`、`fieldChestVisible`、`canReachFieldChest`；`CiningChests` 与 `KunningChests` 都改为调用它（两边导出名 `CINING_CHEST_*` / `KUNNING_CHEST_*`、`ciningChestVisible` / `kunningChestVisible`、`canReachCiningChest` / `canReachKunningChest` 保持兼容，只留各自 FieldBag 提交与文案接线）。
- 坤宁宫既有的复用项再确认：`CiningFog`（同一白雾 / 探索记忆）、`ChestView`（同一宝箱开合动画 / 光效 / 奖励卡）、`CiningEnemies` 的演员与伪装表现、`setPixelTextures` / `ciningPropDepth` 纵深、`ciningGardenReveal` 可见性三态、`PlayerActor` 等；本返工把「宝箱/废稿匣素材」「立物贴图管线」「宝箱交互纯逻辑」也并到与慈宁宫同一条线上。
- 宝箱位置微调（保持 22 箱 / 分区数量 4/3/3/2/4/4/2 / 两两 ≥5 格 / 每箱 ≥2 面被墙·水·立物挡住）：03 `[23,82]→[23,75]`、19 `[40,23]→[41,23]`、20 `[24,23]→[23,23]`。

### 11.5 返工后验证（阶段）

- `pnpm typecheck`：通过。
- `pnpm exec vitest run`：**319 文件 / 3443 用例全部通过**（含更新后的 `test/kunning-map.test.ts` 19 条：9 种立物、8 张 AI webp + draft-box 复用宝箱、stall/draft-box webp 不存在、连通性 2258/2223、无空气墙）。
- `pnpm assets:scan`：506 文件；`pnpm assets:check`：499 key/499 URL 通过（仅历史 unreferenced `cining/silk-2.webp`）。
- `python3 tools/compose-kunning-map.py`：exit 0，20 底图 + 56 立物（223 探针全在 `#/o`）+ 94 overhead 段；新底图/立物已进 preview（`.evidence/kunning-map/kunning-full.png`）、`src/world/kunning-map.gen.ts`。
- 真 Chromium 390×844 DPR2 冒烟：`?stage=scene.ch01.kunning&phase=explore&spot=explore&hud=0`、`spot=pool` 截图 `.evidence/kunning-smoke/scene-explore.png` / `scene-pool.png`；废稿匣宝箱复用截图与纹理断言 `.evidence/kunning-smoke/chest-check.png`（5 个 `img.ui.ch01.kitchen.chest.closed` 立物，frame `__BASE`，显示 188×184，console 0 error）。
- 全量 `pnpm check` / 真实全流程回归 / 视频重录 / 两版 APK 重打见文末「收尾验收记录」。

## 12. 收尾验收记录（2026-12-29）

- **最终自动验证**：`pnpm check` exit 0（`.evidence/kunning-qa/check.log`）——主 vitest 319 文件 / 3443 用例全通过；vendor 281/314/426/404；assets 499 key / 499 URL；pass-grid 一致；`pnpm typecheck` / `compose-kunning-map.py` / `assets:scan` 均通过。详见 [CH01-ACCEPTANCE.md](CH01-ACCEPTANCE.md) §73。
- **真 Chromium 终验**（`.evidence/kunning-qa/final-report.json`）：`pass=true`、`issues=0`、console/page error 0。任务 A 主流程 **20/20**（flow1 15/15 覆盖开场→偷听→废谕堆/旧日学堂闪回→三废稿→心防→六狮→4-B→Boss 真实 23 行动/3 召唤/帝心所钟/结算→5-C 变身→让路→门禁→结束卡；flow2 2/2 突围 4 行动撤退/无结算；flow3 1/1 普通遭遇；flow4 2/2 南北往返）；新地图/立物/宝箱专项 **7/7**；多视口布局 **15/15**（360/390/394/430/788）；reduced-motion 逐像素零差异通过。
- **视频（新地图返工后重录）**：247.967s（4:08）、390×844、H.264 High 30fps、AAC 48k 立体声，−15.8 LUFS / −1.5 dBFS；真实游戏音轨（`ch01_outdoor` / `ch01_kunning_boss` / `ch01_victory` + `kunning_*`/`ui_click` 等 SFX）；坚果云 `我的坚果云/刺客大战矿工/刺客大战矿工-坤宁宫全流程-20261229-2323.mp4`（OK），本地视频与 raw 中间件已按约定删除；报告/封面/抽帧仍在 `.evidence/kunning-qa/`。
- **两版 APK**：`pnpm android:release:both` exit 0；发布版 116,777,073 B（`com.universest.avm`，v2 证书 `8e965642…f6c5`）、金手指版 116,798,229 B（`com.universest.avm.goldenfinger`，`c39631aa…ea50`），均 0.1.127 / versionCode 128；已上传坚果云 `刺客大战矿工-Android-v0.1.127-20261229-2308-发布版.apk` 与 `…-金手指版.apk`（均 OK）。
- **统一汇报与提交**：最终汇总邮件发往 `kuangthree@qq.com`（Message-ID `<ba316b3c-a492-fb3a-5ce6-c6b493ac4b87@qq.com>`，250 OK queued，附件 10 张 JPG 见 `.evidence/kunning-mail/final/`）；代码推送至 origin/main `127e208`（分片提交，无 force）。遗留口径：Boss 演示为预览内存 Lv10；BGM/SFX 未人耳试听；实体手机/两版同装冒烟仍为发布前人工项；普通遭遇与突围 BGM 仍 `ch01Battle`。


---

## 13. 2026-12-30 全面优化与「四狮引泉」重做

> 本节是 2026-12-30 全面优化的**首轮口径**；其中立物数/种类、`draft-box`、横置门扇、配殿屋面与匾额等条目已被 **§14 二次审图返修**修订（其余仍有效）。§1–§12 为 2026-12-29 首版与当次返工的历史记录，凡与六狮/爱心泉/旧立物表/旧 15 段 73 行冲突处一律以本节/§14 与 `AGENTS.md` 规则 41l 为准。用户指令原话：「请对坤宁宫的地图、剧情以及所涉及内容进行全面的优化……1. 修改一切视觉上不正常的点。2. 石狮子沿用慈宁宫的素材，可重新写整个解谜机关，现在这个看起来太奇葩了。3. 地图美化与调整，部分地方可以重绘或者用游戏素材大师生成的素材代替。4. 其他一切你认为需要优化、美化的地方。」随后追加：「闪回插图整个重新生成就行，现在这个太离谱了」。

### 13.1 谜题替换：六狮爱心泉 → 四狮引泉
- 石狮直接复用慈宁宫 `CiningLionVisual`（`src/world/cining-lion-art.ts` 新增可选 `mapHeight`）与 `CiningWaterways`（`src/world/cining-puzzles-art.ts` 新增可选 `links`，不传保持慈宁宫原逻辑）。
- 四狮位置 `KUNNING_POINTS.lions = [[29,37],[35,37],[35,51],[29,51]]`（顺序 NW/NE/SE/SW，均为 `o` 且 4 邻格可站）；前庭 6 个小水池改为东西两块长条海棠莲池（`cols 27–30` / `34–37` × `rows 39–49`）夹中轴汉白玉御桥（`cols 31–33`）。
- 常量：`KUNNING_LION_COUNT=4`、`ORDER=['northWest','northEast','southEast','southWest']`、`INITIAL=[1,3,0,2]`、`TARGET=[0,1,2,3]`（NW→北、NE→东、SE→南、SW→西）、`PRESSES=[3,2,2,1]`，线索门控仍须 `edictClue`。
- 水系几何 `src/world/kunning-waterworks.ts`：`links=[0,1,2,3]` 让渠 i 流向石莲盂 `bowls[i]`（`[29.5,34.8]`、`[38.6,37.5]`、`[35.5,54.4]`、`[26.4,51.5]` 格坐标），再经四条正交 `spillPaths` 溢入对应莲池（离狮心 ≥0.85 格、不穿御桥）。全对莲池暖金波纹贯通，无爱心。
- 存档兼容 `src/app/kunning-state.ts`：旧 6 项 `lions` 截前 4 规整；`bossDefeated || jiangfeiForm || completed` 为真强制写 `TARGET` 保持内门开启。
- 线索 `public/assets/img/kunning/edict_clue.png`（640×800）：Seedream 宣纸墨迹底图（无字无爱心）+ `tools/kunning-assets/build_edict.py` 读 `KUNNING_LION_TARGET` 画方池、四圈与短线（NW 上、NE 右、SE 下、SW 左）。特写卡标题/图/底注三段实测 404.37 < 439、1044 < 1080 零重叠。
- 删 `src/world/kunning-heart.ts`、`test/kunning-heart-vista.test.ts`；新增 `playWaterConverge()`/`waterConverged`（`playHeartForm` 留兼容别名，`heartVisible` 恒 false）；cue `waterHeart` → `waterConverge: 'water-converge'`。

### 13.2 地图重绘、立物替换与运行时美化
- 底图 `tools/compose-kunning-map.py` 全量重写（立物不烘焙进底图、绝不用 Pillow 画立物）：内院墙按横/竖走向整段画朱红墙身 + 深黛青琉璃墙帽（无梯子纹/金黄竹签）；外轮廓与配殿画分块深黛筒瓦屋面（无死蓝平板）；`#` 格 terrain 一律 `x`（无灰框/红绿块）；正殿金琉璃重檐大屋顶（鸱吻/垂戗脊/筒瓦瓦当/斗拱彩画/描金匾框）坐深黛瓦裙房上、立面朱红柱廊格扇、门前白石台基；门槛石改**横向抛光石板**（无竖白栏杆），内门下沿横向白石底槛 + 两侧朱红门梃 + 门内柔暗前室，不画孤立白块；`overhead` 改 1×1 格唯一帧名 `koh-sx-sy` 且 `kunningOverheadDepth` 传 `mapHeight=88*96`；地面删跑道线、删通长白镶边线、`f=0`，`g` 仅 10 座带白石牙石边且内有种花的花圃。修掉 Pillow 半透明直绘打孔与 2× 阴影画布 x 漏乘 2 两处根因。
- 立物 73 件、15 种全覆盖：9 类复用慈宁宫 `img.map.ch01.cining.standee.*`（`ch01Kunning.requires` 与舞台 `requires` 加 `ch01.cining`），旧 6 张坤宁宫立物 webp 与 `flowerbed` key 删除；新增 AI `flowerpot`（136×124 青花瓷海棠）、`censer`（144×150 香炉）、`crane`（112×152 瑞鹤）与重绘 `edictPile`（纸堆非牛角包），另加非碰撞水面莲簇 `lotusCluster`（160×160）。`draft-box` 继续复用 `chest_closed.png`。
- `kunning-garden.ts`：删未探索金框剪影；树冠遮挡每帧推进淡到精确 0.4、unknown 隐藏；8 条锦鲤（`ciningKoiPose` + 慈宁宫 koi strip）在两池游动不上岸；12 簇 `lotusCluster` 摆水面不压御桥。

### 13.3 内门与心防表现
- `kunning-puzzles.ts` 门扇用 `CINING_PUZZLE_TEXTURES.gateWoodLeaf` 切纯面帧 `kunningWoodLeafFace`（`32,0,282,96`），绕左右铰链 `easeOutCubic` 内开 90°，内门 `hingeY` 在 `row 21.75`，容器 depth 走 `characterDepth(hingeY+…, mapHeight)`、alpha 走 `gateAlpha`（避免被雾层/墙皮盖住）。心防改门洞上方竖立圆角金线冷青光膜（`h=1.2*tile`），带菱形金印结与波纹扩散，全解化金粉。

### 13.4 剧情、闪回 CG 与探索叠层
- 两张 1080×1920 全屏食堂 CG（§53）经 `line.cg` + `CgOverlay`（组件源头补 `setScrollFactor(0)`，修卷动地图画到镜头外）接入 `edictPile-5/6`，第 7 句无 cg 自动收图回立绘；自然完与跳过共用 `finishDialogue()` 收 CG，进战 warp/离图/shutdown 同样收净；`flashback-warm`/`flashback-shatter` 只做外圈 26px 轻暖边光不遮 CG，旧相框代码删除。
- 跳过闭环：跳过 `edictPile` 自动经 `onDone` 进入 `clueFound` 线索卡，跳过或看完即 `edictClue=true` 不漏线索（真 Chrome 第 5 行真实按钮跳过→确认→线索卡→再跳过实测 `cgKey=null`、残留 CG 0 张、`edictClue=true`、目标变引水入渠、预览零写档）。
- 叠层收敛：`update()` 公共段（在提前 return 之前）每帧收 `questMarkers`/`alertBar`/`highlightRing` 并清空对话期 `objective`，`canOpenQuests()` 排除 dialogue 与 CG，不再把蓝箭头/警觉条/任务黄字叠在 CG 上。不改已验收的 `ExploreAlertBar` 外观、摇杆禁用变暗与 `summarizeBattleText`。
- 偷听改真实太监贴图淡影（`KITCHEN_CAST.eunuch.still` 与地图同尺寸）+ 单气泡 `……手谕……`（宽 `text.width+44` 居中不溢出），收尾统一回收并恢复镜头与雾。
- 剧本 16 段 77 行（新增 `gateEdictRejected` 4 行、15s 冷却、不写 `gateInterrogated`），`clueFound` 只讲读图规则不报四方向；清除爱心/六狮/水心表述，完整保留 5-B 心理弧光、郑卿只暗恋零交流、不知宇航员梦红线。

### 13.5 蒋妃素材：整套回退原 Q 版（正常头身比重生成已撤回）
- **最终定稿：蒋妃整套回退原 Q 版（2026-12-30 二次真机反馈）**：上午曾做 5.08 头身重生成（原 Q 版 3.12 头身）并把 `displayScale` 从 0.458 调到 0.549；但用户两张真机截图先后指出显小、放大后写实头身比与 Q 版周全/太监/金吾卫放一起违和，原话「这头身比和边上的其他怪在一起就是很违和啊，之前这个挺好的改它干什么」。最终把 19 个正式文件（8 向静态 + 8 向行走 + 2 技能条 + 头像）与 `assets-src/kunning/jiangfei-manifest.json` 整套回退 0.1.127 原 Q 版（SHA-256 对旧备份逐一核验），`BATTLE_JIANGFEI_ART` 回到 `displayScale 0.458 / figureHeight 371`、`BATTLE_JIANGFEI_ATTACKS` 回到 `originX 0.71 / 0.5`（hitFrame 3/4），头像恢复旧版 `CROP_RATIO=0.4`；真机 390×844 DPR2 复验：缩放 0.458、两条技能慢放停原脚底 `(532,758)`、console error 0。`docs/ASSET-CREDITS.md` §54 的新写实素材仅作历史尝试存档；护栏 `test/battle-kunning-boss.test.ts` 锁住 0.458 / 0.71 / 0.5。

### 13.6 验证与证据
- `pnpm check` **EXIT 0**：`vitest` 321 文件 / 3463 用例全过，vendor 四包 281/314/426/404 全过，`assets:check` 499 key / 499 URL 过（仅历史提示 `cining/silk-2.webp` 未引用），`assets:pass` 一致。
- 真 Chrome 390×844 DPR2（独立无 HMR 端口）实测四狮真实转动对齐通水、内门心防弹退、真木门扇开合与金线光膜、内门走入触发 Boss 战、闪回自然链与两连跳、手谕卡零重叠、树冠遮挡 0.4、锦鲤游动、偷听单气泡、Boss 静态同框与两技能播放均 0 console error、预览正式存档零写入。证据目录：`.evidence/kunning-opt/`（`phase1/`、`phase2/`、`map-after/`、`story-scene/`、`jiangfei/`）与 `.evidence/kunning-map/`。

---

## 14. 2026-12-30 二次审图返修（0.1.131 / versionCode 132）

> 用户原话：「地图其他地方违和的还是太多了。石碑容易让人联想到死人，不要设了。而且大宝箱是个什么鬼。再多查查。」本节覆盖 §13 中与以下冲突的条目（立物 72 件/13 种、无 `stele`/`draft-box`、竖向双扇宫门、悬山青瓦屋面、端柱、祥云匾额）。

### 14.1 立物与地图数据（`src/map/rooms/ch01-kunning.ts`）
- **石碑彻底撤除**：`KunningPropName`/`KUNNING_PROPS` 删除 `stele`（原 `[23,82]` 192×280）；`KUNNING_ASSET_KEYS.map.standees.stele` 与 `ch01.kunning` bundle 键删除；运行时 `public/assets/img/map/ch01/kunning/standees/stele.webp` 已 `git rm`；生成源图/raw 仅留档在 `assets-src/`（本轮无新增生成/计费）。
- **5 处放大宝箱改废稿纸堆**：`draft-box` 类型与映射删除（原 188×184 复用 `chest_closed.png`，比 22 个真宝箱 112×112 大 1.7 倍）；原 5 处改 `edict-pile` 纸堆 144×94（与 288×188 源图严格等比；探针 2×1 格不溢出），3 个「翻看废稿」交互点文案与交互范围不变（实机 `[52,44]/[46,39]/[51,56]` 均 `[E] 翻看废谕` 可用）；22 个真宝箱仍走 `ChestView` + `chest_closed/open` 不变。
- **开放旧占位格（15 格）**：`(50,43)(51,43)(47,40)(48,40)(49,54)(50,54)(55,54)(56,54)(59,47)(60,47)(23,80)(23,81)(22,82)(23,82)(24,82)` 由 `o` 改 `.`（石碑/旧宝箱/纸堆腾出的非碰撞格不留空气墙）；`[10,79]` terrain `o→g` 补平西南花圃成 4×4 整圃；`KUNNING_PROPS` 72 件/13 种。
- 测试护栏：`test/kunning-map.test.ts` 新增「2026-12-30 再修护栏」（资源/键/立物表/纸堆尺寸/开放格/花圃全量断言），并更新 draft 用例。

### 14.2 底图合成（`tools/compose-kunning-map.py`）
- **配殿/外圈深黛屋面重写** `draw_slate_roof_block`：悬山青瓦平行大瓦垄（约 16px 源 px 一垄，2× 超采样，逐格瓦弧与淡阴影带），不再从正脊向四角放射扇面；深黛边框与红檐口/瓦当保留，`facing='north'` 与竖长屋脊分支同步；消除缩略图/1:1 下的「空调散热片/铁皮雨棚」感。
- **院墙自由端补端柱** `draw_courtyard_walls`：横/竖墙带自由端加汉白玉方柱 + 黛瓦帽 + 铜方钉，断墙不再平头截断；墙段走向/碰撞/门格不变。
- **匾额去「眼睛」**：蓝底描金匾额由金色椭圆弧线改为宝相花（含心莲瓣）+ 两侧祥云卷纹 + 双菱点，保留原尺寸与金框。
- 其余门槛/白石/花圃牙石绘制不变；重新生成 `terrain-0..19.webp` 20 块（2,422 KB）与 `src/world/kunning-map.gen.ts`（72 立物、499 探针全部在 `#/o`、无 uncovered、walkable 2149 / walls 2960）。

### 14.3 正殿内门与养心殿偏门：竖向双扇宫门
- 根因：§13 复用的 `gateWoodLeaf`（320×96）是慈宁宫**横门木板**规格，在 5×2 格正殿门洞里只形成 40px 高横条，观感像一条红木板压在白色门槛格上。
- `src/world/kunning-puzzles.ts` 新增 `KUNNING_GATE_LEAF_TEXTURE = 'kunning.palace.gate.leaf'` 与 `ensureKunningGateLeafTexture()`：480×384 2× Canvas 程序绘制（朱漆渐变、三横板缝、四列金钉、中央铺首衔环、金线角花），与匾额/门框同一套红金配色。
- `buildGate`：`hingeY=(minR+rows/2)*tile`，门扇 `leafHeight=rows*tile`、`leafWidth=opening/2`，左右两扇在门洞内闭合填满 5×2 格（内门）/3×1 格（偏门）；右扇 `origin(1,0.5)+flipX`，容器绕左右门轴 `easeOutCubic` + `scaleX` 收拢到 0.07 模拟内开（保留 `gateAlpha` 雾态收敛与 `characterDepth` depth）。心防 `drawBarrier`/glow 以门洞中心 `(centerX, hingeY)` 重定位，depth 压过门扇、低于门前角色。
- 实机复验：内门关着为完整红漆金钉双扇门，狮子对齐后门扇收拢露出红毯前室，入场皆 0 console error；养心殿偏门同套竖向双扇正常。

### 14.4 验证与证据
- `python3 tools/compose-kunning-map.py` exit 0：20 块 / 2422 KB，72 立物 13 种，499 探针全在 `#/o`，walkable 2149、walls 2960、overhead 82 段、无 uncovered。
- `pnpm assets:scan` → 505 文件；`pnpm check` **EXIT 0**：vitest 321 文件 / 3464 用例、vendor 281/314/426/404、assets 498 key / 498 URL（仅剩历史未引用 `cining/silk-2.webp`）、pass-grid 一致。
- 真 Chrome 390×844 DPR2（独立无 HMR 端口 5357，console error 0）：南街石碑原址已无石碑（`after-01-south-no-stele`）、东院 5 处纸堆与端柱（`after-02-east-court-piles`）、西南花圃补齐（`after-03-sw-bed-fixed`）、养心殿偏门（`after-04-yangxin-gate-closed`）、内门关（`after-05-inner-gate-closed`）/开（`after-06-inner-gate-open`）、1:1 屋面（`after-10/11/12`）、正殿匾额（`after-15-main-hall`）。证据在 `.evidence/kunning-opt/map-audit/` 与 `.evidence/kunning-opt/map-full-after.png`。
- 未改动：剧本/台词/闪回 CG/蒋妃素材/音乐音效/Boss 数值；无新增 AI 生成与计费。


## 15. 2026-12-30 UX 全面排查后修复轮（0.1.132 / versionCode 133）

### 15.1 背景与交付流程

用户指令「全面排查坤宁宫还存在哪些影响用户体验的问题」后先做六路只读审查（剧本与演出 / 战斗与数值 / 存档与生命周期 / 视觉与地图美术 / 时间与执行 / 实机探索动线，报告在 `.evidence/kunning-audit-20261230/*/REPORT.md`），汇总确认问题后用户拍板「那就照着改。每个改完都向 kuangthree@qq.com 汇报一下。改完之后提交并推送，打 APK 发坚果云」。
实现拆为 6 个无重叠文件白名单的子包并行开发（`impl-common` / `impl-map-art` / `impl-water-gates` / `impl-timeline` / `impl-battle` / 主会话总装 `ch01-kunning-scene.ts` 与文案/时间线整合），所有子代理停止后统一集成，完成非预览（`preview:false`、本地正式存档槽读写、不走 stage 预览钩子）真 Chromium 分批验证，并按 8 个主题分别向 `kuangthree@qq.com` 发出带 JPG 证据附件的修复汇报邮件（8 封 SMTP 回执全部 `250 OK`）。

### 15.2 八个修复包核心机制

1. **公共警觉条 / 立绘对位 / 进度 / 排版（`impl-common`）**：`EXPLORE_ALERT_DEPTHS` 解决底板盖眼睛的深度倒挂（plate 7040 < eye 7041 < warning 7042）并补轨道金描边与眼睛基础透明度 0.78；`reducePortraitForLine` 同 key 不同 speaker 返回 `soft:true` 切侧；`saveProgress` 防低检查点覆盖高（`startNewGame` 走 `clearProgress` 不受影响，寝室重看传 `force:true`），`resolvePlayerRestore` 落点受阻用 `nearestStandable` BFS 就近恢复；坤宁宫 16 段剧本全部接入 `test/dialogue-linebreak.test.ts`，行宽真值 `DIALOGUE_CONTENT_WIDTH=628`、孤行清零。
2. **六幕顺序引导与可达性（主会话 + `impl-logic` 纯逻辑）**：新增 `src/map/core/kunning-guide-plan.ts` 的 `kunningGuidePlan` 统一 HUD 目标、任务与追踪箭头；新增 13 号巡逻 `yangxin.eunuch`（`path [[58,26],[59,26]]`），借行头推荐点 `[56,26]` 到偏门触发圈最短 6 格、纯步行 250px/s 仅 2.3s（10s 善变可达）。顺序软门控 `trySequenceBlock`（未撞心防误入西墙给拦截短句、离开重武装，老档按进度推断放行），`canTriggerStory` 加 `enemies.underWatch !== true`；内门已对齐未打 Boss 改为内门主动交互「挑战蒋妃」。心防改纯函数 `src/map/core/kunning-barrier.ts` 的 `resolveKunningBarrierStep`（只钳 `y=membraneY+36` 不改 `x`、停点可站、550ms 冷却波纹音效，消除径向力场振荡）。
3. **手谕图与纸堆交互**：`tools/kunning-assets/build_edict.py` 重绘 `edict_clue.png`（两方竖池夹御桥、4 朱圈箭头指向池内对应四狮正解、无印章霉斑）；`clueFound` 第 1–4 句全程挂图，`pool-reveal` 池景拍暂收回补；拿到线索后主纸堆按钮接 `viewEdict` 打开 `src/ui/kunning-edict-modal.ts` 随时回看（E 开 E 关）。情书引文用宣纸特写卡（`ink` 墨团 / `strike` 涂黑，按全局行号 `globalIndex` 判定）。6 纸堆真值 `KUNNING_PAPER_PILES`（主堆 + `draft.1..5`，统一 144×94），按 `pileAt` 距离 ≤1.85 格 + `hasLineOfSight` 判定防隔墙翻纸，金圈画纸堆本体；5 处废稿各有 `KUNNING_DRAFT_DIALOGUES` 2 句彩蛋并写 `draftsRead`（可重看）。
4. **存档 / 旧档 / 通关后状态**：出生点 `[32,84]` 避开南门交互圈，非对话 Enter 不触发 `interact()`；南门离图直接 `leaveToCining()` → `leaveToCiningNow()`（0.1.143 起不再弹「返回慈宁宫？」二次确认，`kunning-leave-modal.ts` 已删除；此前为 `openKunningLeaveConfirm` 确认，见 §20.10）；`completed` 时 `saveAvailability` 传 `ended:false` 允许手动存档，`cutscene` 只在 `openingActive` 为真；结束卡明示「养心殿尚未开放」并提供返回慈宁宫按钮，偏门交互改「查看去向」提示；`completeGatePass` 同步 `openYangxinGate`/`refreshRoom`/`syncDoorsFromState`。`puzzleRuleVersion=2` 迁移 0.1.127 六狮与 0.1.128–131 旧四狮（未过 Boss 重置 `lions=[1,0,3,2]`），`fountainSolvedSeen` 落盘防重进重播 4-B；Boss 胜利落盘即写 `run.kunning.bossDefeated=true` 防重领奖励，探索进入 `bossDefeated && !jiangfeiForm` 自动补播 5-C。
5. **四狮水系重做（`impl-water-gates`）**：正解改相向入池 `[2,2,0,0]`、初值 `[1,0,3,2]`；四狮常态喷水（未对齐洒岸、对齐注池），移除外圈石钵与长绕管改贴岸短接水槽；狮座中性化不剧透正解（慈宁宫默认参数不动）；`updateVisual`/`lionsSettled`/`forceSettleLionsToState` 根治过场快按冻狮与悬空水花；清理水声误导与心防碎/门开音效双叠。
6. **时间线与演出重做（`impl-timeline` + 主会话）**：纯逻辑 `src/world/kunning-beat-timeline.ts` 的 `KunningBeatTimeline`（连续台词组共用 `DialoguePlayer` 与全局行号映射，纯 cue 独立步停留，并行白名单仅 3 对同构图拍，`runCue` 零状态写入、收尾幂等）。4-B 四镜（池水汇→内门碎心防→内门开→蒋妃跑到玩家身边 2.2 格停稳面朝玩家→台词差分→真精灵 3 人护驾入画）→自然进 Boss；5-C 池畔五阶段（踉跄→绕背弯月刀光→三人化金色光屑→暖光裹身换 `visualFormOverride`→`face('down')` 正面亮相再念 4 句），跳过/快进均收束一致；`open-eyes` 屏幕层「坤宁宫」匾额字卡、`pool-reveal` 镜头去池看水、偷听平滑同框与气泡贴头、对话期隐藏摇杆与头顶变身倒计时牌。另修带手谕去偏门被拒每 15s 自动循环重播（改到访一次、手动 45s 冷却，`kunning-script-cues.ts`）。
7. **战斗三包（`impl-battle`）**：`src/battle/core/enemy-skills.ts` 让运行时动态召唤物与突围增援获得技能会打人（原只查静态 `setup` 导致 0 攻击）；召唤冷却 1→2（300 局/配置模拟：冷却 1 修输出后 Lv4 胜率 0.7%–24.7%，冷却 2 后 Lv5/Lv6 全 ≥99.7%、Lv4 有道具 ~100% / 无道具 66%），蒋妃 HP120/攻10/防4/SPD7 不动。帝心所钟修图鉴 `markEnemyKnown`、代承者+预计伤害提示、落点按 `preview.targetSlot`、面粉包代承计算与动画、头顶代承浮标和底栏「帝心所钟·X代承」摘要。突围撤退走 `src/battle/core/retreat-settlement.ts` 的 `settleBattleRetreat`（扣 `itemsUsed`、扣 buff 场次、HP 写结算值不回满），撤退落点改 `[32,68]` 并自动播 `escapeReturn`（可跳过）后目标直指内门。5-A 改 `playerAttackActions>=1` 触发、5-B 至少隔一次后续行动、插话带「跳过」并真实执行 `resolve-grip`/`guards-surge`；`guard.oil` 改名「金吾卫冲撞」。主会话补 `kunning-enemies.ts` 主动迎击把同批 `chase` 追击者（上限 4）带进 `clearedIds`。
8. **地图美术与空气墙（`impl-map-art`）**：碰撞 `o` 改按立物接地底座算（523→283，`m`/`s` 上 `o=0`，树冠视觉探针与碰撞解耦），立物归位（72 件、6 纸堆 144×94、22 宝箱可达、130 花圃 `g` 统一不可踩），`compose-kunning-map.py` 重绘圆月门、落地宫灯柔光、正殿朱柱门洞与金瓦竖瓦垄、对称祥云宝相花匾额、墙帽端柱与牙石。宫门 `kunning-puzzles.ts` 改单扇门叶画布（两铜环贴中缝、落地门垛与门楣、贴门头不超门顶）。场景 `updateVision` 把 ambient 擦亮格纳入宝箱可见判定（修亮地宝箱隐形），`poolCore` 改记 `explored` 而非强塞 `visible`（修雾上漂花盆墙檐）。

### 15.3 蒋妃情绪差分与资源

新增 `portrait_jiangfei_{frown,shocked,awkward,happy}.png`（720×900 RGBA 原生 Alpha，Seedream 5.5 jobId `imy9n6oeu57f914` / `imy9n6of2abb0cc` / `imy9n1b3y5c655e` / `imy9n7eze407a77`），只登记 `SPEAKER_PORTRAIT_EMOTIONS['蒋妃']`，探索 4-B 与战斗 5-A/5-B 非预览实测切到 `jiangfei_shocked` / `jiangfei_frown` / `jiangfei_awkward`。完整来源、哈希与后处理脚本见 `docs/ASSET-CREDITS.md` §56 与 `docs/RESOURCE-SPEC.md` 末节。

### 15.4 验收记录与遗留拍板项

- 单测与全链路：新增/更新约 20 个测试文件（含时间线 6 项、心防 3 项、空气墙 6+19 项、引导单一真值、跨 cue 全局行号情书护栏、runCue 零状态护栏、撤退结算幂等、召唤输出与冷却平衡测试）；最终全量 `pnpm check` 退出码 0：typecheck 0 错、vitest **329 文件 / 3578 用例全绿**、vendor **281/314/426/404** 全绿、`assets:check` **502 key / 502 URL** 通过、`pass-grid` 509 格与 RoomDef.ascii/pass-grid.json 完全一致。
- 非预览浏览器实测（Chromium 390×844 DPR2，正式 `localStorage` 三槽与 `avm.run.v1`/`avm.progress.v1` 读写，零预览写钩子）：开局 3 次 Enter 不误返、南门确认 E 开 Esc 关（0.1.143 已改为交互直接返回，不再弹确认，见 §20.10）；偏门借行头 2.3s 可达与顺序拦截；主堆 8 邻格「翻找手谕」与隔墙 null、5 废稿彩蛋与 `draftsRead` 落盘、回看弹窗 E 开 E 关；情书 ink/strike 切换与 CG 后第 7 句回周全立绘；`clueFound` 4 句图卡保留与池景拍镜头入画回补；四狮真实交互转到 `[2,2,0,0]` 触发 4-B 四镜全入画与 3 真精灵护驾自然进非预览 Boss；Boss 内帝心所钟提示/代承掉血与标签/5-A `frown`/5-B `awkward`/两次跳过不连播与 `resolve-grip` 执行；突围撤退吃包子后 `bun 3→2`、HP 136→133 不回满、落 `[32,68]`；0.1.127 六狮档读档重置与新图回看；原空气墙点按 S 走 1.1s 位移 300px。各测 `console/pageerror` 均为 0。
- 遗留与拍板（已随第 05–08 包邮件告知用户）：
  1) `jiangfei.yizhi` 召唤冷却 1→2 的取舍（可改回 1 但 Lv4 极难）；
  2) Boss 固定掉落「幸福的凝珠」（`emo.happy.bead`）暂无消耗渠道（建议后续给解离突刺补 `happy` 情绪标签或入小卖部兑换），本次未擅自新增养成出口；
  3) `ch01Kunning.requires` 传递闭包含 `ch01.cining` 等约 71MB 传输 / 615MB 显存（缓存后无碍，拆独立小包涉及全局 bundle 契约，留后续专项）；
  4) 偏门 `P` 字符保留在 `[32,86]` 门洞语义、实际出生点 `[32,84]`，`test/kunning-map.test.ts` 对通用 `validateRoom` 的 spawn-at-P 单条规则做显式豁免（专属 `validateKunningData()` 返回 `[]`）；
  5) P3 微打磨：玩家紧贴石狮正后方 1 格时狮嘴水弧线视觉层在角色之上会轻擦角色后背（可把 `stream` 起点前移避开）；`gates` 包 276px 门高规格实际视觉顶略低（贴门站头不再出门顶、铜环靠中缝，如需门更魁梧可后续调门垛画高）；`cover.ts` 只认 `#` 掩体未改（保持规则 26），潜行提示已写实。


## 16. 2026-12-30 坤宁宫点击地图卡死修复（0.1.133 / versionCode 134）

### 16.1 根因

- `ch01-kunning-scene.ts` 的 `openMap()` 把 `KUNNING_ZONES` 的格坐标 `[c0,r0,c1,r1]` 误乘 `room.tileSize`（96）当成世界像素，又 `+1` 后再乘一遍，得到如 `[2016,2208,4224,5760]` 的假格坐标。
- `area-map-draw.ts` 的 `drawAreaMap()` 直接把它交给 `areaMapZoneSeen(explored, rect)`：`for row = r0..r1 { for col = c0..c1 { explored.has(tileKey(col,row)) } }`，10 个分区合计约 **2 亿次**字符串拼接 + Set 查找，主线程同步阻塞约 3.5s（桌面无头 Chrome 实测），真机更长，表现为点「地图」后整个游戏卡死。
- 同时分区标题因坐标越界从未按正确位置绘制。

### 16.2 修复与机制

1. **单一真值收回 UI 适配器**：`src/ui/kunning-map.ts` 的 `kunningAreaMapDrawSpec` 直接从 `KUNNING_ZONES` 生成 `zones: { title, rect }`（闭区间格坐标，与慈宁宫/御膳房同一口径）；`KunningMapView` 删除场景传入的 `zones` 字段，`openMap()` 不再拼分区，杜绝坐标单位换算错。
2. **公共绘制兜底**：`src/ui/area-map-model.ts` 新增 `clampAreaMapZoneRect(rect, cols, rows)`，`drawAreaMap()` 在 `areaMapZoneSeen` 之前先收敛到网格：完全落在地图外的矩形丢弃、部分越界裁到边界，错误坐标最多扫一遍整图（≤ cols×rows），结构上不再可能卡死主线程。
3. **护栏**：
   - `test/area-map.test.ts`：计数 Set 限 20 万次 `has` 调用；把真实 `KUNNING_ZONES` 再乘 96 的错坐标喂给 `drawAreaMap`，错坐标分区被全部丢弃、只扫描 ≤64×88+36 次，并断言标题输出。
   - `test/kunning-map.test.ts`：`kunningAreaMapDrawSpec` 的 10 个分区标题/矩形与 `KUNNING_ZONES` 逐项一致且全部落在 64×88 网格内。
   - `test/ch01-kunning-scene-wiring.test.ts`：源码级断言场景不再出现 `zone.rect[0] * this.room.tileSize` 或 `zones: KUNNING_ZONES.map`。

### 16.3 实测

- 修前：无头 Chromium 390×844 DPR2，`openMap()` 首次 3545ms（CPU profile：72% 在 `areaMapZoneSeen`、21% 在 `drawAreaMap`）。
- 修后：首次 145ms（与慈宁宫 143ms 同档，含首次纹理合成），后续开关 3–7ms；HUD 真点「地图」可开、点任意处关闭；地图正确显示「外廓南横街」「南入口 · 承露夹道」等分区名；console error 0。证据 `.evidence/kunning-map-freeze/`。
- `pnpm check` EXIT 0：typecheck 0 错、vitest **329 文件 / 3581 用例全绿**（新增 3 条护栏）、vendor **281/314/426/404**、`assets:check` 502 key / 502 URL、pass-grid 509 格一致。

### 16.4 发版与坚果云

- 修复提交 `f7a4727` 已推送 `origin/main`。
- `pnpm android:release:both` 成功：两版签名 APK 112.8MB，签名校验通过（金手指 `c39631…dea50` / 发布 `8e9656…7f6c5`）。
- 坚果云 `刺客大战矿工/` 已上传返回 OK：`刺客大战矿工-Android-v0.1.133-20261230-1520-发布版.apk`、`刺客大战矿工-Android-v0.1.133-20261230-1520-金手指版.apk`；旧 0.1.126–0.1.132 两版 APK 已清理，目录只留 0.1.133 两版与历史视频/素材。

## 17. 2026-12-30 坤宁宫门禁对话「疯狂闪烁」修复（未发版）

### 17.1 现象与根因

- 用户反馈：「变成太监期间在门禁对话，整个画面会一直疯狂闪烁？」
- 1-C `gateInterrogate` 段首的 `disguise-flicker` 拍设计要求是「对话期间身上微光闪烁」，但 `ch01-kunning-scene.ts` 的 `updateCueAnimations` 把它实现成每 260ms 调一次 `this.cameras.main.flash(70, 190, 235, 255)`：闪的是整个相机（全屏白闪），而非替身本体。
- `updateCueAnimations` 在 `update()` 的对话分支之前执行，`disguiseFlickering` 只在 `finishDialogue` / `resetState` / 破伪装时清掉，因此整段门禁盘问（第 1–5 句）期间持续约 4 次/秒全屏刷白，观感就是「疯狂闪烁」。

### 17.2 修复与机制

1. **替身本体柔光**：`src/actors/cining-disguise.ts` 的 `CiningDisguiseBody` 新增 `addSoftGlow` 胸口柔光（半径 108、冷白蓝、depth 在角色本体之下），`setFlicker(on)` / `pulseFlicker(dtMs, position)` 做 alpha 0.12–0.42、周期 620ms 的柔和呼吸，`setVisible(false)` / 关闭 / `destroy()` 一并收掉。
2. **场景唯一驱动**：`KunningEnemies.setDisguiseFlicker(on, dtMs)` 只转调替身柔光；`ch01-kunning-scene.ts` 的 `updateCueAnimations` 删除 `cameras.main.flash` 与 `nextFlickerAt`，改为 `this.enemies?.setDisguiseFlicker(this.disguiseFlickering && !this.reduced, dtMs)`，对话冻结时也能逐帧推进。破伪装、跳过、收尾、重开即关；`reduced` 动效下微光熄灭。
3. **护栏**：`test/ch01-kunning-scene-wiring.test.ts` 断言 `updateCueAnimations` 内不得出现 `cameras.main.flash(`、不存在 `nextFlickerAt`、场景走 `setDisguiseFlicker` 且带 `!this.reduced`，并锁定替身 `addSoftGlow` / `setFlicker` / `pulseFlicker` / `destroy` 与 `KunningEnemies` 的转调。

### 17.3 实测（真 Chromium 390×844 DPR2，`?stage=scene.ch01.kunning&phase=gate&hud=0`）

- 对话期间包住 `cameras.main.flash` 计数：`cameraFlashes = []`（0 次）；替身柔光 alpha 持续在 0.12–0.42 之间呼吸，glow depth 1209 < sprite depth 1210（在本体之下），`console/pageerror` 0。
- 峰值/谷值截图像素差分在 y<1050 只落到替身周围（前段立绘区为立绘自身动画），无整屏变化。
- `prefers-reduced-motion: reduce`：`reduced=true`、glowVisible=false、glowAlpha=0、cameraFlashes=0。
- 强行跳过 `gateInterrogate`：`disguiseFlickering=false`、`disguiseBody` 已销毁、`disguised=false`；其后只有进战斗转场的一次闪白，对话期间无相机闪。
- 证据：`.evidence/kunning-disguise-flicker/`（`report.json`、`glow-peak.png`、`glow-trough.png`、`glow-crop-compare.png`、`check.mjs`、`check-cleanup-reduced.mjs`）。

## 18. 2026-12-31 坤宁宫剧情流程重设计（0.1.137 / versionCode 138）

> 客户邮件方案：`《坤宁宫》剧情流程重设计计划`（2026-12-31，kuangthree@qq.com，正文存 `.evidence/kunning-redesign-plan/`）。四个拍板点全部按推荐执行：偏门 1-B/1-C/1-D 改可选遭遇、偷听改靠近自动触发、看过心防后无追踪箭头、两处分区改名。

### 18.1 口径变化（知识驱动、任意顺序）

- 推进只认「玩家知道了什么」：`barrierSeen`（看过心防）/ `eavesdropSeen`（听过墙外闲话，可选）/ `edictClue`（拿到手谕图样）互不依赖；手谕堆无条件可读；西墙闲话靠近自动触发（无 `倾听墙内` 交互键，无按键泄底）；已拿手谕后才首次走到墙根则不播闲话。
- 删除全部顺序软闸：`KUNNING_SEQUENCE_HINTS` 三句（innerBeforeGate / eavesdropBeforeBreakout / eavesdropBeforeBarrier）、`needEavesdropFirst` 通知、场景 `sequenceBlockArmed` / `trySequenceBlock` 及数据包 `sequence-*` 剧本与触发器。
- 偏门 1-B/1-C/1-D 只在拿到蒋妃形态前主动去偏门时触发；先解完宫里再去偏门，直接以蒋妃形态走 6-A，不缺口信息。
- 新增 `KunningState.gateWarned`（1-B 看过才把引导切到「弄一身行头」）与 `edictRejectedSeen`（带废谕去偏门被拒只首次触发一次）；旧档缺省 false，无需迁移。
- 剧本系统黄字 5 条全部删除（开场/偷听/手谕/变身/通关），相关下一步交给 HUD 目标与角色对白；`opening` 改为 3 句、`gateUnmasked` 4 句（「借行头」动机挪到亲眼见过门岗之后）、`clueFound` 3 句（不再假设去过门岗）、`bossFinish` 末句改小白、`gatePass` 7 句、`gateEdictRejected` 末句去元叙述。
- HUD/任务文案唯一真值：`KUNNING_GUIDE_OBJECTIVES`（`src/story/kunning-text.ts`）→ `KUNNING_GUIDE_STAGES`（`src/map/core/kunning-guide-plan.ts`，11 分支）→ HUD/任务/箭头同源；`KUNNING_OBJECTIVES` 旧 8 段表改为从同一真值派生。`find-clue` 阶段 `noArrow: true`（任务 target 与 targetLabel 置 null，只留文字）。
- 初始引导改为「去东北边的养心殿偏门看看」→ 1-B 之后才切「弄一身太监行头，好混进偏门」，借行头目标固定巷口参考格 `[56,26]`（`KUNNING_GUIDE_DEFAULT_DISGUISE_TILE`），不再点某个巡逻太监。
- 地图分区改名：`西宫墙外巷 · 偷听角` → `西宫墙外巷`；`东宫墙外巷 · 御笔废谕偏院` → `东宫墙外巷`（`src/map/rooms/ch01-kunning.ts`，同步 `src/world/kunning-map.gen.ts`）。
- 无手谕转石狮通知改为「石狮底座刻着「奉谕引泉」四个字。水口像是认谕不认人。」
- 10 秒善变减压：门岗对话/演出期间世界冻结，倒计时不走（实测 2200ms 内 `remainingMs` 9967→9967）。

### 18.2 护栏与实测

- 新增 `test/kunning-guidance-no-spoilers.test.ts`（8 条：剧透/说教词扫描、目标行不报解法、分区与任务标题、软闸删除、0 系统黄字、1-B 后才借行头、知识解耦源码断言、计时冻结）；重写 `test/kunning-guide-plan.test.ts`（11 分支契约 + 优先级 + 乱序 + 方向不变量）；同步 `kunning-puzzle` / `kunning-dialogue-cg` / `kunning-state` / `ch01-kunning-script` / `ch01-kunning-scene-wiring` / `kunning-puzzles-wiring` / `kunning-beat-timeline` / `explore-map-packs`。
- 真 Chromium 390×844 DPR2 实测（`?stage=scene.ch01.kunning&phase=explore&hud=0`，脚本 `.evidence/kunning-redesign-verify/check.mjs`，`report.json`）：8 条场景全通过、console/pageerror 0：
  1. 初始 `go-yangxin`（目标「去东北边的养心殿偏门看看」、箭头指偏门）；
  2. 先撞心防（没去偏门没偷听）→ `find-clue`「在坤宁宫里找找打开内门的线索」、`target/targetLabel` 均 null（无箭头）；
  3. 直接翻废谕堆（没偷听没心防）→ `edictClue=true`、`eavesdropSeen=false`、`solve-lions`；
  4. 直接走近西墙根（没心防没偏门）自动播 `eavesdrop`，交互键保持通用「交互」；播完 `to-edict-pile`；
  5. 1-B 前目标仍是初始句，播完 `gateWarned=true` 切「弄一身太监行头，好混进偏门」，箭头 `[5424,2544]=[56,26]` 偏门外巷；
  6. 门岗盘问 2.2 秒内善变剩余 9967ms 不变；
  7. 已有手谕后靠近西墙不再播闲话（`eavesdropSeen=false`、无脚本）；
  8. 区域地图显示「西宫墙外巷」「东宫墙外巷」（无偷听角/御笔废谕偏院）。
- 证据图：`.evidence/kunning-redesign-verify/*.png`（9 张）。`pnpm check` 全绿（347 文件 / 3826 用例；vendor 281/314/426/404）。

## 19. 2026-12-31 坤宁宫「门禁先行」开场锁定（0.1.138 / versionCode 139）

> 起因：0.1.137 的知识驱动在「玩家先把宫内探索完、再去偏门」这条线上露出未学先知——5-C 小白「此形态可通行养心殿偏门」、4-B 周全叫「蒋妃娘娘」、任务标题「见蒋妃」都早于主角获得「蒋妃 / 偏门放行规则」这条知识。用户拍板：门禁前周全对宫内一切还不感兴趣——不看纸片、不触发推进剧情的对话、遇阻就离开找别的路；本轮按此落地。

### 19.1 机制：`kunningInteriorUnlocked()`

- 新增纯函数 `kunningInteriorUnlocked(state)`（`src/map/core/kunning-guide-plan.ts`，结构性接口 `KunningInteriorKnowledge` 不依赖 `KunningState`，无新存档字段）：**新档只在 `gateInterrogated`（1-C 盘问收尾守卫说出「只放肯、麦二位御厨和坤宁宫蒋妃娘娘，旁人凭手谕」）或 `breakoutSeen`（1-D 突围撤退 → 2-A `escapeReturn` 回想结束）之后解锁**。`gateWarned`（1-B 拦路）与 `edictRejectedSeen` 不算知道规则，不解锁。
- 旧档零迁移：任何已有宫内剧情进度的状态（`barrierSeen / eavesdropSeen / edictClue / lionIntroSeen / fountainSolvedSeen / bossDefeated / jiangfeiForm / completed` 任一为真）视为已解锁，0.1.137 及更早的存档不倒退。
- 解锁后完全恢复 0.1.137 的知识驱动任意顺序（心防、西墙闲话、东墙纸堆谁先都行）；`gateInterrogated` 之后 HUD 走 `to-inner-gate`「去找坤宁宫的蒋妃娘娘」。

### 19.2 门禁前的具体行为（只锁「推进剧情 / 给线索」的交互，不锁宝箱、巡逻、背刺借行头）

1. **东墙纸堆**：`edictAction()` 在锁定态返回 null（无金圈、无「翻找手谕 / 翻看废稿」按钮）；`readWastePile()` / `readPaperDraft()` 入口同样加锁。
2. **西墙根**：`flushStoryTriggers` 里 eavesdrop 触发条件加 `isInteriorUnlocked()`，靠近不播太监闲话。
3. **正殿内门**：不播 2-B 六句 `barrier` 段；首次靠近只给一句内心 `KUNNING_PREGATE_DEFLECT_LINES`（`src/story/ch01-kunning.ts`）：「（门关得死死的，推不开。……算了，我要进的是养心殿，先去偏门看看。）」；之后 4 秒冷却只给轻提示 `KUNNING_NOTICES.preGateInnerGate`「正殿的门推不开，先去养心殿偏门看看。」；不写 `barrierSeen`、不设 `preGateDeflectShown` 之外的进度。`innerGateAction()` 锁定态返回 null（不出现「查看正殿内门」按钮）。
4. **心防光膜不显形**：`KunningPuzzles.barrierVisible` 增加 `kunningInteriorUnlocked(this.ctx.state)`——门禁前正殿内门就是关着的普通朱门（实测 `barrierVisible=false`），解锁后才显形并播 2-B。
5. **移动拦截与贴膜**：`applyMovementGuard` 锁定时不震屏、不调 `playBarrierBounce()`、不报「心防」；只给中性轻提示（与内门短反应共用 4 秒冷却）。
6. **四狮 / 莲池**：`pickAction()` 锁定时不取 `puzzles.action()`（无「转动石狮」）；`fountainIntro`（4-A）与 `fountainSolved`（4-B）触发条件均加 `isInteriorUnlocked()`（叠加原有的 `edictClue` / `aligned` 门控）。
7. **1-B 之后空手再回偏门**：`triggerYangxinGate` 在 `state.gateWarned` 时不再重播整段 4 句 `gateUnmasked`，只给 `KUNNING_NOTICES.gateWarnRevisit`「门岗盘查极严，穿成这样过不去。」（4 秒冷却；行为等同于 forceInteract 时同提示）。
8. **文案真值**：门禁前短内心在 `src/story/ch01-kunning.ts`，两条轻提示在 `src/story/kunning-text.ts`；均不含心防 / 梦主 / 蒋妃 / 手谕 / 偷听等未获知识（护栏断言）。

### 19.3 护栏与实测

- `test/kunning-guidance-no-spoilers.test.ts` 新增 3 条：解锁谓词契约（fresh / gateWarned / edictRejectedSeen 不解锁；gateInterrogated / breakoutSeen 与 8 个旧档进度位解锁）＋门禁前锁定面源码断言（纸堆 / 内门 action / 读纸堆 / pickAction 四狮 / eavesdrop / 心防 deflect / 4-B / applyMovementGuard / `barrierVisible`）＋门禁前短台词不含未获知识＋1-B 重访只给轻提示。`test/kunning-water-geometry.test.ts` 假世界默认 `gateInterrogated=true`，新增「门禁前 barrierVisible=false、解锁后 true」用例；`test/kunning-puzzles-wiring.test.ts` 三处场景接线正则同步。
- `pnpm check` EXIT 0：vitest **347 文件 / 3830 用例全绿**；vendor 281 / 314 / 426 / 404；assets 502 key；pass-grid 509 格一致（日志 `.evidence/kunning-pregate-lock-check.log`）。
- 真 Chromium 390×844 DPR2（`?stage=scene.ch01.kunning&phase=explore&hud=0`，脚本 `.evidence/kunning-pregate-lock/check.mjs`，`report.json`，9 场景，console/pageerror = 0）：
  1. **全新开局**：`interiorUnlocked=false`、`guideKey=go-yangxin`、目标「去东北边的养心殿偏门看看」、任务目标 `[5424,1968]` 指偏门；HUD/任务文案不含「蒋妃」「心防」。
  2. **先撞正殿内门**：只出单句内心（无 scriptId、不播 barrier）、`barrierSeen=false`、`barrierVisible=false`、`interiorUnlocked=false`，播完/跳完仍是 `go-yangxin`。
  3. **站到东墙纸堆旁**：`interactAvailable=false`、`currentAction=null`（没有「翻找手谕 / 翻看废稿」）；按交互无对话、`edictClue=false`、`draftsRead=[]`。
  4. **走到西墙根**：1.4s 内无 eavesdrop、`eavesdropSeen=false`、仍 `go-yangxin`。
  5. **站到石狮旁**：`interactAvailable=false`、`currentAction=null`；按交互无动作，`lions` 仍为初值 `[1,0,3,2]`、`lionIntroSeen=false`。
  6. **真走 1-B**：`gateUnmasked` 4 句播完 `gateWarned=true`、`interiorUnlocked=false`、`guideKey=borrow-disguise`、目标「弄一身太监行头，好混进偏门」、箭头 `[5424,2544]=[56,26]` 偏门外巷；离开再空手回来只给轻提示「门岗盘查极严，穿成这样过不去。」（不重播整段、`scriptPlaying=false`）。
  7. **真播 1-C（善变用 `setDisguise(10000)` 测试仪表预置）**：门岗盘问开始前 `interiorUnlocked=false`、`gateInterrogated=false`；播完/跳过瞬间 `gateInterrogated=true`、`interiorUnlocked=true`、`battlePending=true`（随后照旧进偏门突围战）。
  8. **解锁后（用 `forceState({gateWarned:true, gateInterrogated:true})` 仪表模拟「1-C 已过」）**：`to-inner-gate`「去找坤宁宫的蒋妃娘娘」→ 内门播 2-B、`barrierVisible=true`、`barrierSeen=true` → `find-clue`「在坤宁宫里找找打开内门的线索」且 `target/targetLabel=null`（无箭头）→ 西墙自动播 eavesdrop → `to-edict-pile` → 纸堆出现「翻找手谕」、完整播完 `edictPile → clueFound` 得 `edictClue=true` → `solve-lions` → 莲池播 `fountainIntro`、`lionIntroSeen=true` → 石狮出现「转动石狮」。
  9. **旧档兼容**：仅 `barrierSeen=true`（从未去过偏门）→ `interiorUnlocked=true`、`guideKey=find-clue`、无箭头，不倒退。
- 证据：`.evidence/kunning-pregate-lock/`（`check.mjs`、`report.json`、`run.log`、11 张 PNG、`jpg/` 7 张压缩图、`build.log`）。说明：1-B / 1-C 为真实走近偏门触发播放；1-C 的「已借到行头」与场景 8/9 的「1-C 已过」为测试仪表预置状态，未改产品代码。

### 19.4 发版

- 版本 **0.1.138（versionCode 139）**；`pnpm android:release:both` 成功：发布版 118,272,324 B（签名校验 `8e9656…7f6c5`）、金手指版 118,293,650 B（签名校验 `c39631…dea50`）。
- 坚果云 `我的坚果云/刺客大战矿工/` 已上传返回 OK：`刺客大战矿工-Android-v0.1.138-20261231-1130-坤宁宫门禁先行-发布版.apk`、`…-金手指版.apk`；旧 0.1.137 两版已清理，目录只留最新两版 APK。
- 汇报邮件已发 kuangthree@qq.com（附 7 张 JPG 截图）。

## 20. 2026-12-31 坤宁宫地图美术修改轮（0.1.139 / versionCode 140）

依据 2026-12-31 邮件《坤宁宫地图美术评审 + 修改计划》（17 项问题 / 4 批计划，评审证据 `.evidence/kunning-art-review-20261231/`）。用户回「按计划进行。至于需要拍板的点，按你的想法大胆改就行」，6 个拍板点由主会话定稿后分 4 个并行子包实施（`art-walls` / `art-ground` / `art-props` / `art-runtime`），主会话总装。**全程不动玩法、数值、剧本、存档、碰撞与探针规则**。

### 20.1 拍板定稿

| 拍板点 | 决定 |
| --- | --- |
| 院墙画法 | 改：瓦帽盖满墙顶，朱红墙身 + 汉白玉下碱只出现在朝南一面，自由端望柱 = 柱身 + 柱头压在帽端 |
| 立物尺度 | 石狮底座 150 → **200** 设计 px（狮身 ×4/3，碰撞仍 1 格）；香炉 288×300 → **160×167**、瑞鹤 224×304 → **120×163**、花缸 272×248 → **160×146**（源图不改，只改 `KUNNING_PROPS` 的 `w/h`） |
| 立物笔触 | 统一 1 源 px 深色描边（`#1a1410`），只对坤宁宫开，慈宁宫不受影响 |
| 地面 | 按分区换材质，交界加牙石压边 |
| 白雾 | 不动（`cining-fog` 公共层）；2026-12-31 邮件 uid=291 起公共真值 `exploredAlpha=0.40`（坤宁宫同享，见 `docs/CINING-IMPLEMENTATION.md` §291） |
| 新增立物 | 允许，只加 3 处：南横街石凳 ×2 + 八角井栏 ×1 |

### 20.2 批次 A · 可读性（`tools/compose-kunning-map.py`）

- **A1 月门透景**（`draw_moon_gates` 重写）：西 cols 19–20 / 东 cols 44–45 × rows 39–41 洞内不再画深色实心，改取两侧邻格地面平移一格（砖缝与两侧连续，中缝 8 源 px 交叉淡化），门洞厚度软影只压内缘一圈（最深 30%，洞心不压），保留汉白玉圆环与内侧高光；外圈椭圆柔影删除。
- **A2 院墙画法统一**（`draw_courtyard_walls` 重写）：1 格厚 = 上 60% 瓦帽 + 下 40% 墙身；多格厚 = 北侧整格帽 + 南侧一格墙身（不再两条并行瓦帽夹红）；腰线 + 汉白玉下碱；自由端望柱带柱头。墙外柔影删除（投影唯一真值归 `kunning_ground.paint_shadows`）。
- **A3 东南角**：cols 59–60 × rows 73–86 并入东外圈屋面（同一块 L 形 `cells` 掩膜，与 cols 61–63 连成一片），只留 col 58 一格墙带。ASCII 未动。
- **A4 屋面升级**（`draw_slate_roof_block` 重写 + 新增 `cells` 掩膜参数）：两坡明暗差、正脊 + 两端吻兽、左右垂脊、檐口朱红封檐板 + 青黛瓦当 + 汉白玉压边；每块按 `seed_off` 取不同整体色偏与深浅斑，去掉 8 块复制感；外圈三面（约 707 格）同法。正殿金顶与南立面未动。
- **A5 瓦帽错位 bug**：`h_band` 的共享中心改用**段内各列帽区间的交集**（原用段首列的竖向墙厚，首列是贯通竖墙时中心被夹到地图顶部，导致 row 0 与西北 rows 17–18 墙带的瓦帽被画到 rows 1–2）。
- **A6 天沟/火巷**（`draw_skywell_lanes` 重写）：整条压暗约 25%（66,78,82 → 50,58,62）+ 邻屋面一侧 13 源 px 阶梯落影 + 3 源 px 青石压边 + 每隔一格一枚排水石箅。

### 20.3 批次 B · 光影与地面（新增 `tools/kunning_ground.py`）

compose 新增三个固定钩子（行内带 `[HOOK-GROUND]` 标记）：`paint_ground`（第 2/3 步后）、`paint_water`（第 4 步）、`paint_shadows`（第 5 步后、立物接触影前）。**投影唯一真值**：`paint_shadows` 负责所有落在非墙格上的建筑投影，墙与屋面绘制函数不再烘地面柔影。

- **B2 分区地面**：`paint_ground` 只重画地表码 `s` / `o`（1971 格：s 232 / o 1739），其余地表码不碰。前庭与池岸青白大石板、御路暖金大砖（南入口夹道同材质）、南横街小条青砖、四个巷道区（西巷 / 废谕偏院 / 值房后巷 / 长夹道）夯土碎石加落叶、海棠院石板花径加落瓣；每种材质 3–4 变体 + 整层低频明度起伏；`s` 与非 `s` 交界 5 源 px、两种 `o` 材质交界 4 源 px 牙石压边。
- **B3 砖面圆点**：`o` / `s` 重画后蓝灰圆点自然消失（缺棱改短暗线），慈宁宫共用贴图未动。
- **B1 全局投影**：光从左上、影落右下，中性灰正片叠底。三档高度：正殿屋檐 22 源 px（44 设计 px）/ 配殿屋面 18（36）/ 宫墙与火巷 10（20），强度 0.36 / 0.32 / 0.28；墙脚最暗、远端淡出；树冠另加 20% 柔影；门洞封顶 30%、水面 22%、正殿内殿红毯不接收。
- 亮度实测（Rec.601 luma，可走格）：整体 116.58 → 118.34（**+1.5%**），标准差 27.30 → 24.27（−11%）；前庭石板有意 +25%，靠整层有界校准（增益 0.9566）压回。
- 耦合常量：`NO_SHADOW_RECTS` / `GALLERY_BAND_COLS` / `OUTER_GATE_LINTEL` 与回廊暗带、外门门楼位置绑定，改动需同步。

### 20.4 批次 C · 立物尺度、描边、门廊与内殿

- **C1 石狮放大**：`src/world/kunning-waterworks.ts` 新增 `KUNNING_LION_SCALE = 4/3`、`KUNNING_LION_PEDESTAL_SIZE = 200`、`KUNNING_SPOUT_START_PX` 54 → 72；`lion-visual.ts` 新增可选 `lionScale` / `pedestalSize`（**默认 1 / 150，慈宁宫行为不变**），狮身图集 176 → 234.67、脚底锚点 y=12 不变；喷水弧起点随倍率外移，**落水点不变**（未对齐落干岸、正解落位入池）。石座半径 100 距御桥 cols 31–33 与莲池 rows 39–49 各余 44 设计 px。
- **C2 导水槽同步**：`KUNNING_FEEDER_START_TILES` 0.72 → **1.13**（108.48 设计 px，底座外沿外 8.48 px），岸唇终点 1.46 不变，槽长 71.04 → 31.68 px；4 条全在 `t` 干岸、不在 cols 31–33。
- **C3 立物描边**：新模块 `src/explore/features/garden/standee-outline.ts`（纯函数 `standeeOutlinePixels` + `ensureStandeeOutlineTexture`），从**现有源纹理**派生同尺寸 CanvasTexture（NEAREST，只描外轮廓、源像素逐字节不变），key 形如 `<源key>::outline-1a1410-1px-<w>x<h>`；`FieldGardenDef.standeeOutline?` **缺省即关闭**，只有 `KUNNING_GARDEN_DEF` 显式开启；不改源 webp、不新增资源 key、不进 bundles，派生纹理约 1.6 MB。
- **C4 外门与内殿**：新增 `draw_outer_gatehouse`（门楼檐 + 朱红描金门楣 + 金钉画在 row 61 内 cols 30–34，不占 row 60 可走格；两扇门向内敞开贴门梃，门洞保持通透；两侧汉白玉门枕石）与 `draw_inner_hall_interior`（rows 16–20 × cols 30–34 红毯细菱格织纹 + 左右描金边、北侧 1.6 格进深压暗渐变最深 34%、汉白玉门槛）。
- **C6 回廊**：新增 `draw_gallery_edges`（墙脚檐下暗带 9 源 px 最深 28%，只落 `m` 格；靠院落一缘 5 源 px 汉白玉压边石；柱影约 20×14 源 px）；石狮烘焙底衬 38×35 → 50×46 源 px、接触影 20×9 → 27×12。

### 20.5 批次 D · 水面

`paint_water` 先用 2026-12-30 原画法打底（`A.draw_water_region` + `A.draw_bank_edges`，seed=29，origin 规则不变），再叠岸影（北/西 24%、南/东 12%）、池心加深 12%、御桥桥影 22%、静态倒影（alpha 0.30，8 个北岸水格）。运行时波光 / 锦鲤 / 荷叶莲花簇未动。水面平均 RGB (62,104,103) → (55,93,92)。

### 20.6 新增立物（game_material 真实计费 2 张）

| 立物 | jobId | 源图（2× 显示） | 显示 px | 摆放 |
| --- | --- | --- | --- | --- |
| `stone-bench` 汉白玉石条凳 | `imyb32ivj9f9131` | `standees/stone-bench.webp` 320×146 | 160×73 | `[21,74]`、`[44,74]`（flip） |
| `well` 八角石井栏 | `imyb32ivt0f362a` | `standees/well.webp` 256×200 | 128×100 | `[52,80]` |

Seedream 5.5 原生透明 Alpha（`watermark=false`），raw 归档 `.evidence/kunning-art-fix-20261231/props/raw/`；后处理沿用 §53.3 `fit_standee`（去底影 → bbox 裁切 → premultiplied LANCZOS contain → 底边留 2px → WebP q92/method6/exact）。底座各严格 1 格。立物 **72 件 / 13 种 → 75 件 / 15 种**，底座探针 **84 → 87** 格，可走 **2393 → 2390**（3 个底座格转 `o`）。资源登记：`src/assets/keys.ts`（`KUNNING_ASSET_KEYS.map.standees.stoneBench` / `.well`）、`bundles.ts`（`ch01.kunning`，`required:false`）、`docs/ASSET-CREDITS.md` §57、`docs/RESOURCE-SPEC.md`。

### 20.7 护栏与实测

- `test/kunning-map.test.ts` / `test/kunning-airwall-regression.test.ts`：契约立物名 +2、尺寸断言、`baseProbeCells` 84→87、`baseProbeAudit` 72→75（**安全断言一条未放宽**：探针全在 `#`/`o`、不压可走格、22 宝箱可达、不可达 35 不变、6 个 `edict-pile` 仍 144×94、禁 `stele`/`stall`/`draft-box`）。
- `test/kunning-water-geometry.test.ts` 12 → 16 条（倍率与石座尺寸、四狮格位与 1 格碰撞不变、底座不盖御桥不压莲池、导水槽全在干岸且入池点仍在池内；原有 16 组合「未落位落干砖 `t`、正解落位入 `w`」未放宽）。
- 新增 `test/kunning-standee-outline.test.ts`（11 条：默认关闭不派生、慈宁宫 def 未开启 + 坤宁宫显式开启、派生纹理与源同尺寸且描边像素确实存在、源像素不变、NEAREST、源纹理不存在仍跳过、树冠遮挡半透明不受影响）。
- `test/explore-map-packs.test.ts`：地景立物数 72 → 75。
- compose：`ALL CHECKS PASSED`（o-derivation 双射、base probes 87 / water 88 / lions 4 / grass 130、props 75）、20 块 1512 KB、overhead 80 runs、水面矩形 `[[27,39,31,50],[34,39,38,50]]`、walkable 2390 / walls 2956；同输入连跑两次 20 块 md5 一致。
- `pnpm check` EXIT 0：vitest **348 文件 / 3845 用例全绿**；vendor 281 / 314 / 426 / 404；assets 504 key / 504 url；pass-grid 509 格一致。
- 真 Chromium 390×844 DPR2（`.evidence/kunning-art-fix-20261231/capture-after.mjs`）：去雾 15 张全景 + 28 点 1:1 + 实况 9 点（含区域地图），console error 0 / pageerror 0 / 失败请求 0；前后对照板 `overview-before-after.jpg`、`pair-key.jpg`、`pair-sheet-1..5.jpg`、`pair-live-1.jpg`。

### 20.8 绿篱返工（0.1.140 / versionCode 141，2026-12-31）

用户真机反馈（857×1920）：「这个灌木是不是有些出戏」「而且灌木的角度也不太对」。两条根因与修法：

1. **角度 + 压墙**：坤宁宫沿用慈宁宫 `hedge-h.webp`（平视侧立的灌木墙，296×144 = 3 格宽、正立面占 ~62%），与地图的俯视斜投影不符；
   且贴图以锚格为中心、比 2 格底座各宽出半格，东/西月门两侧 4 丛直接压到旁边宫墙上。
   → 新生成坤宁宫专属**正俯视绿篱** `standees/hedge.webp`（384×192 源图 / 显示 **192×96 = 2×1 格**，顶面 ~70% + 很矮的正立面），
   资源 key `img.map.ch01.kunning.standee.hedge`（`KUNNING_ASSET_KEYS.map.standees.hedge` 改指它；慈宁宫 `hedgeH` 未动）；
   `KunningProp` 新增可选 **`offsetX`**（设计 px，只挪贴图与底座盒、不改锚格与 ASCII `o`），8 丛按各自底座两格的中线给 `±48`；
   compose 新增 `prop_anchor_x_src()`，底座探针 / 接触影 / meta `x` / 预览统一读它。
   探针不变：每丛仍是原来两格（`interFrac` 0.263、`boxSolid` 0.88–0.90），底座探针 87 / 审计 75 / 可走 2390 全部不变。
2. **描边像贴纸**：批次 C 的 1 源 px 深色描边落在细碎叶尖上变成硬黑锯齿。
   → `FieldGardenStandeeOutlineDef` 新增可选 `skipNames`；`KUNNING_STANDEE_OUTLINE` 跳过
   `hedge / tree-bloom / tree-bare / peony / peony-white / hosta / reeds`，硬质器物（花缸 / 香炉 / 瑞鹤 / 宫灯 / 石凳 / 井栏 / 假山 / 纸堆）保留描边。

AI 真实计费 4 张（v1 `imyb5v9ttbecbf3` 两张俯角不足未采用；v2 `imyb5xjnf70c7df` 两张采用 `img-01`），详见 `docs/ASSET-CREDITS.md` §58。
护栏：`test/kunning-standee-outline.test.ts` 新增 `skipNames` 用例（被跳过的立物不派生纹理、同 def 其它立物照常派生）；
`test/kunning-map.test.ts` 的 `hedge` 源文件路径、慈宁宫复用名单与 meta `x` 断言（`+ offsetX`）同步。
实测：`pnpm check` EXIT 0（vitest 348 文件 / 3846 用例；vendor 281/314/426/404；assets 505 key / 505 url；pass-grid 509 格一致）；
真机 390×844 DPR2 复拍 15 张全景 + 28 点 + 实况 9 点（`.evidence/kunning-art-fix-20261231/after-hedge/`，console error 0 / pageerror 0），
前后对照 `hedge-before-after.jpg`。

### 20.9 绿篱花池（0.1.141 / versionCode 142，2026-12-31）

用户真机反馈：「你让这玩意儿长地砖上是什么意思」——0.1.140 换上的正俯视绿篱直接坐在地砖 / 夯土上，
读起来像从砖缝里长出来的一丛草。

- **做法**：`tools/kunning_ground.py` 新增 `_draw_planter_beds()`，在 `paint_ground` 末尾（地面层之后、墙与屋面之前）
  给每丛 `hedge` 画一方**汉白玉围边花池**：外框比绿篱贴图左右各外扩 7 源 px、上 7、下 5，6 源 px 直角白石边 + 四角柱头石，
  池内深褐泥土带碎石点，底下压一圈柔影。画法与 compose 的 `draw_square_tree_pits`（树池）同一套。
- **为什么放在地面钩子里**：压到墙格上的那几像素会被后面的宫墙 / 屋面自然盖掉，月门两侧贴墙的 4 丛不会被石边糊到墙上。
- **不改玩法**：只画底图装饰，贴图、锚格、ASCII `o`、底座探针（87）、审计（75）、可走（2390）全部不变；
  花池外框压到邻格 14 设计 px（1/7 格），纯视觉。
- 实测：compose `ALL CHECKS PASSED`（20 块 1515 KB，花池 8 处）；`pnpm assets:scan` 后 `pnpm check` EXIT 0
  （vitest 348 文件 / 3846 用例；vendor 281/314/426/404；assets 505 key / 505 url；pass-grid 509 格一致）；
  真机 390×844 DPR2 复拍 15 张全景 + 28 点 + 实况 9 点（`.evidence/kunning-art-fix-20261231/after-planter/`，console error 0 / pageerror 0），
  前后对照 `planter-before-after.jpg`。

### 20.10 坤宁宫南门直接返回慈宁宫（0.1.143 / versionCode 144 草稿，2026-12-31，邮件 uid=289）

用户反馈「返回并不需要这个弹窗提示。」（附截图：坤宁宫南门交互后的「返回慈宁宫？」二次确认弹窗，两个按钮「继续留在坤宁宫 / 返回慈宁宫」与说明文字）。

- **行为**：`src/world/kunning-scene-core.ts` 的 `leaveToCining()` 正式流程与预览统一——仍保留原有安全前置判断
  （`ready / warping / expelling / pendingBattle / scriptPlaying`），通过后直接调用 `leaveToCiningNow()`，
  不再打开 `openKunningLeaveConfirm`。南门（`KUNNING_POINTS.ciningReturn` = `[32,86]`）交互后直接进入慈宁宫
  （`enterModule(this, 'ch01Cining', payload)`，预览仍带 `preview:true` 不写档）。
- **清理**：删除 `src/ui/kunning-leave-modal.ts`（`openKunningLeaveConfirm`，无其它引用）及 `kunning-scene-core.ts` 中的
  import、`leaveModal` 字段、`onBack()` 的弹窗关闭分支、`resetMapEntryState()` / `resetMapTransientState()` 的重置清理。
  通用 `openConfirmModal`（`src/ui/explore-modals.ts`）仍被御膳房退出确认与 `data-map-scene.ts` 使用，保留不动。
- **结局卡**：`openEndingCard()` 的「返回慈宁宫」按钮原本就直调 `leaveToCiningNow()`，同样不经确认弹窗，无需改动。
- **护栏**：`test/explore-ui-shared.test.ts` —— 断言 `src/ui/kunning-leave-modal.ts` 不存在、
  `src/world/kunning-scene-core.ts` 不得再出现 `kunning-leave-modal` / `openKunningLeaveConfirm` / `leaveModal` /
  「返回慈宁宫？」/「继续留在坤宁宫」，并锁定 `leaveToCining()` 正文保留安全前置判断后直接 `this.leaveToCiningNow()`
  （无 `this.preview` 分支、无 `openConfirmModal`），结局卡 `onReturnCining` 直调 `leaveToCiningNow()`。
- **证据**：真 Chromium 390×844 DPR2 预览（`?stage=scene.ch01.kunning&spot=return&hud=0`，不写存档）——
  交互前停在坤宁宫南门交互点，屏幕出现「返回慈宁宫」交互按钮且无弹窗；调用南门交互后直接切换到慈宁宫场景，
  全程 `window.__AVM__.game.scene.getScene('ch01-kunning')` 不再出现任何模态、DOM/文本无「返回慈宁宫？」确认弹窗。
  脚本与截图在 `.evidence/email/289/`，报告 `report.json`。

## 21. 帝心所钟代承动画：周全仍朝蒋妃出招、挡刀怪移到攻击线上拦刀（0.1.143 草稿，2026-12-31，邮件 uid=293）

用户反馈「改一下动画效果，攻击蒋妃时应该是周围的怪移动到周全攻击的方向上，抵挡伤害，而不是周全打歪。」

### 21.1 根因

`src/scenes/battle-ch01-scene.ts` 的 `animateAttack` 在 `event.redirectedFrom` 存在时，直接拿 `event.targetSlot`
（实际承伤友方所在槽位）做 `meleeStrikePoint` 与 `lungeToStrike` 的目标，于是周全冲向挡刀友方、朝它出招，
视觉上像「打歪了」。战斗核心规则本身正确（伤害由挡刀怪承担、蒋妃 HP 不变），问题只在表现层。

### 21.2 改法

- **纯几何模块** `src/battle/dixin-anim.ts`：`planDixinRedirectAnimation({ from, intended, spacing })` 返回
  `playerStrike`（= `meleeStrikePoint(from, intended)`，朝原选中的蒋妃）、`intercept`（在「蒋妃 → 玩家刀位」连线上、
  离蒋妃脚底 `gap × 0.5` 夹 `minOffset 18` 的位置，严格在刀锋与蒋妃之间）、`facesRight`（按蒋妃 x 判断）；
  `DIXIN_INTERCEPT` 统一收口 `gapRatio / minOffset / enterMs / returnMs`。同点 / 非法坐标退化返回 `null`，调用方回退既有行为。
- **玩家动画** `animateAttack`：`intendedSlot = unitById(event.redirectedFrom)?.slot`，代承且未 `dodged` 时
  `lungeToStrike` 传 `intendedSlot`（蒋妃槽位）、`strike` 取 `plan.playerStrike`、朝向按蒋妃位置；冲刺残影/速度线/刀刃起点同样沿玩家→蒋妃方向。
  闪避、取不到原目标槽位等边界保持旧行为。
- **挡刀友方动画**：与玩家同一拍起跑（同 duration 但先创建 tween、先落位）用 `moveActorFeet(..., 'Quad.easeOut')` 从自己的槽位
  移到 `plan.intercept`；命中帧把 `targetPoint` 刷新为挡刀友方此刻的 `headPoint`，之后受击 `flash`、`playDixinGuardFx`（光链
  蒋妃 → 拦截位置的挡刀怪 + 护盾弧 + 「帝心所钟 · 代承」小标）、`bladeTrail`/`hitBurst`、伤害数字/暴击/破绽、命中音效等全落在它身上。
- **血条**：新增 `animateRedirectTargetHp(actor, oldHp, newHp, maxHp)`，在挡刀友方拦截位置头顶画一条临时血条（旧→新滚血后淡出），
  不再挪用选中目标（蒋妃）的 `targetHpFill`；蒋妃名牌与血条保持不动。`reduced` 只留静态短显。
- **收势**：命中动画结束后玩家（或解离突刺 `holdsForLanding` 留位等落点）与挡刀友方各自 `returnToSlot`
  （玩家回 `event.from`、挡刀友方回 `event.targetSlot`），用 `remaining` 计数汇合两边都完成才 `next()` 一次；
  `reduced` 下 `returnToSlot` 同步回调照常收尾。解离突刺留位时玩家保持冲刺位、挡刀友方回位后再推进落点选择。
- **攻击道具** `animateItemAttack`：同样按 `planDixinRedirectAnimation({ from: 玩家槽位, intended: 蒋妃槽位 })`
  让挡刀友方先移到飞行线拦截点（`reduced` 原地不动），在该点结算面粉包命中与临时血条、随后回位，`next()` 只调用一次。

### 21.3 护栏与实测

- 新增 `test/battle-kunning-dixin-anim.test.ts`（8 条）：纯几何（玩家冲刺落点 = 朝蒋妃的 `meleeStrikePoint`、拦截点严格在
  玩家→蒋妃连线上且贴近蒋妃、斜向/蒋妃在左朝向正确、退化返回 null）+ 场景源码接线（`animateAttack` 用 `intendedSlot` 冲刺/朝向、
  挡刀移动先于 lunge、命中点刷新、`animateRedirectTargetHp`、收势汇合 `next()` 一次、`animateItemAttack` 对齐、`reduced` 分支）。
  既有 `battle-kunning-{scene-wiring,boss,ux-fixes}.test.ts` 与 `battle-feedback-polish.test.ts` 保持全绿。
- 真 Chromium 390×844 DPR2 触屏，`?stage=battle.ch01.kunning.boss&phase=mid&hud=0`（预览不写存档；脚本准备：周全站 `center`、
  金吾卫挪去 `lowerLeft`、`eunuch-phantom#1` 仍在 `upperRight`；真实点按「攻击 → 普通攻击 → 点蒋妃目标区 → 确认攻击」）：
  - 玩家冲刺终点 `(464,758)`，与「玩家→蒋妃」方向夹角 **0°**、到攻击线偏差 **0px**（旧实现会冲向挡刀友方 `upperRight` 槽位）；
  - 挡刀怪拦截点 `(498,758)`，到「玩家→蒋妃」攻击线最短距离 **0px**，距蒋妃 34px、距玩家刀位 34px（设计 px，间距 172）；
  - 蒋妃 HP **120 → 120**（全程 120，无闪白 tint 恒白），挡刀怪 `eunuch-phantom#1` HP **38 → 30**，`lastRedirect={from:'jiangfei', to:'eunuch-phantom#1'}`；
  - 收势后玩家 / 挡刀怪均回到各自原点位（`playerFromHome=0`、`blockerFromHome=0`），`next()` 正常推进（`seq`/`playerActions` 递增）；
  - `motion:'reduced'`：玩家与挡刀怪全程最大位移 **0.00px**，命中、扣血（蒋妃 120→120、挡刀怪 38→30）与流程收尾正常；
  - 录制 74 帧（`stream/`）+ 6 张全质量关键帧：`00-before.png` / `01-player-lunge.png` / `02-blocker-on-line.png` / `03-hit.png` /
    `04-return.png` / `05-after-return.png`、`keyframes-board.jpg`、全过程 GIF `attack-293.gif`；`report.json` 记录每帧读数；
    `console/pageerror = 0`；`localStorage` 无 `avm.run*` / `avm.progress*` 写入（预览不写档）。
  - 证据目录 `.evidence/email/293/`（脚本 `verify-mail-293.mjs`、独立端口无 HMR 配置 `vite-293.config.mts`）。

## 22. 蒋妃 8 向行走素材重生成：端正步态 v2（0.1.143 草稿，2026-12-31，用户对话任务）

用户「蒋妃现在走路摇头晃脑的不好，请重新生成八方向素材，走路姿势要端正。」

- **范围**：只换 `public/assets/img/character/kunning/jiangfei/walk_*.webp` 8 个行走 sheet（4032×400、18×224×400、WebP q92，共 3,540,850 B）；
  原 Q 版画风/服装/体型/8 向站立静态图、`KUNNING_WALK_FRAME`、探索与战斗代码均未改。
- **生成**：sprite 项目 `pmy8qfxxe036485`（auto 审核）`runVideos({regenerate:true})` 逐向重生成 8 段视频（269.8s，8/8 ready）；
  提示词锁定「固定机位、纯 #00FF00 绿幕、抬头挺胸、上身挺直、双肩水平、头部端正稳定、不摇头晃脑/不点头/不歪头/不低头、视线平视前方、原地稳健行走、双腿在裙下交替迈步、双臂小幅摆」+ 逐向朝向约束；全文见 `.evidence/jiangfei-walk/prompts-v2.json`。
  7 向直接采用新视频；`up_right` 新视频整段漂成朝右正侧脸未采用，成品取新 `up_left` 逐帧水平镜像（与静态 `jiangfei_up_right.png` 同源，与旧版镜像做法一致），manifest `fallbacksAndDeviations` 已登记。
- **抽帧**：`tools/kunning-assets/build_walk_sheets.py`（严格绿筛选 → 软键抠像 → 18 帧步态周期搜索 → 并集缩放到身高 371/底边 394/头中心 cx112 → q92 → 回读 QA），`--mirror-map "up_right=up_left"` 处理镜像向。
- **量化（`tools/kunning-assets/check_jiangfei_walk.py`，新旧对比）**：头部横向摆动极差 5.62–15.26px → 1.12–2.07px（降 70–92%）、头部横向 std 1.84–5.44 → 0.29–0.55px（降 75–95%）、头顶起伏 5–8 → 0–2px；
  上身上轴倾角极差 down 8.61→2.96°、down_left 2.96→1.58°、down_right 3.02→2.46°（侧/背向因袖摆/披帛轮廓略升，非头部摇摆）；
  下肢轮廓运动量 0.0278–0.0380 → 0.0306–0.0416（均 ≥ 旧版 82%，仍正常迈步，非僵直滑行）；循环接缝/相邻帧差 0.217–0.406、无绿边（`edgeGreenP95=0.0`、`greenDominantPx=0`）、无贴边、身高 370–372/底边 394。
- **护栏与验证**：`test/kunning-jiangfei-walk.test.ts`（3 条：sheet 尺寸/帧数/格式、站立图与美术定稿未动、摇头与步态 QA 阈值）；`pnpm check` 全绿（354 文件 / 3893 用例，vendor 281/314/426/404，assets 505 key）；
  真 Chromium 390×844 DPR2 坤宁宫 `?stage=scene.ch01.kunning&phase=form`、[32,55] 真实方向键 8 向行走 38/38、console 0、预览不写存档；证据 `.evidence/jiangfei-walk/`（素材层 `walk-old-8dir.gif`/`walk-new-8dir.gif`/`walk-old-vs-new-8dir.gif`、实机 `live/live-walk-8dir.gif`、`live/live-board-full-walk-390x844.jpg`、`live/report.json`、`doc-summary.md`）。
- **raw 归档**：新 `assets-src/kunning/jiangfei/raw/walk/*.mp4`、旧 `raw/walk-v1/*.mp4` 共约 180MB，仅留本机（`.gitignore` 已忽略，不入库）；清单 `assets-src/kunning/jiangfei-manifest.json` 记录新 `videoTaskId`/sha256/cycle/quality。来源详见 `docs/ASSET-CREDITS.md` §61。


### 22.1 头顶水平裁切修复（0.1.144，2026-12-31）

- 用户反馈「为啥这个蒋妃八方向行走素材里，头上都被水平切了一点？」。根因：`build_walk_sheets.py` `compose_cells()` 的 scale-trend 临时画布把脚底基线写死为 `py = 600 + shift_y - size_h`；新版源人物在 WORK 768 宽下 bbox 高超过 600px，`py<0` 时 `alpha_composite` 静默裁掉头顶，随后 `wboxes` 又以被裁后的高度当作完整身高缩到 371 → 每帧头顶落在同一水平线（v2 的 `topRowOpaque` 45–82px；旧 v1 人物略矮未触发）。
- 修复：按最高帧动态画布（headroom/footroom 各 128px，`baseline_y = max_h + 128`），任何帧越界直接抛 `RuntimeError`；新增 `topRowOpaque`（最顶行 alpha>60 像素数）QА 护栏 `topNotFlatCutLe32`（正常 8–27px，静态立绘 9–16px，裁切 bug 45–82px），`check_jiangfei_walk.py` 同步输出 `topRowOpaqueMax`。
- 用现有原视频重抽 8 向（无新视频/无 AI 计费、无新增 videoTaskId）；修复后 `topRowOpaqueMax`：down 21 / down_left 18 / down_right 27 / left 16 / right 24 / up 22 / up_left 20 / up_right 21；8 个成品共 3,557,318 B；`check_jiangfei_walk.py` `allPass=true`（`up` 的 `lowerAreaRange` 因人物按真实高度一致缩放为 556，阈值 600→500；各向 `lowerMotion` 0.0308–0.041 仍 ≥ 旧版 75%）。
- 真 Chromium 390×844 DPR2 坤宁宫蒋妃形态 8 向行走复验通过、console 0、预览不写存档；素材层证据 `.evidence/jiangfei-walk/topcut/`（`topcut-before-after-board.jpg` 为 8 向修复前/后头顶特写对照；`staging-report.json`、`staging-quality.json`、`topcut-v2-vs-fixed.json`），`.evidence/jiangfei-walk/walk-old-vs-new-8dir.gif`、`walk-new-8dir.gif`、`live/live-walk-8dir.gif`、`live/live-board-full-walk-390x844.jpg` 已按修复后素材重生成；旧 v2（裁切版）备份 `.evidence/jiangfei-walk/before-topcut-fix-v2/`。

---

## 23. 全剧本与台词文案润色（2027-01-01）

在不改动玩法机制、触发条件、29 个演出 `cue` 拍序、全屏 CG 绑定、13 个说话人与情绪差分结构以及全部既有红线（门禁先行、零系统黄字、四狮莲池口径、郑卿单向暗恋零交流、无剧透）的前提下，对坤宁宫全部玩家可见文本做了一轮文学性与逻辑润色：

- **修正 2 处前文衔接穿帮**：
  - `opening-1` 由「老郑说的养心殿，就在东北边」改为「按那太监指的路，养心殿应该还在东北边」，对齐慈宁宫开幕太监指路与 G8；
  - `escapeReturn-1` 由「手谕没有，御厨也进不去」改为「手谕没有，肯、麦那俩御厨又早甩在后头了」，修正与 1-C 金吾卫放行规则相悖的表述。
- **消除 3-C（`clueFound`）与 4-A（`fountainIntro`）说明书复读**：3-C 聚焦发现纸背怪图与联想前庭布局，4-A 聚焦看眼前四狮实景、一对照即悟，不再重复背诵图样构成。
- **人物声线与情绪张力精修**：补足周全高二少年嘴碎吐槽感、太监甲乙碎嘴宫廷感与 6-A 假扮蒋妃「怕走成顺拐」的喜剧余味；蒋妃 `fountainSolved-2` 改「陛下，您终于——……不对，你不是陛下。」紧扣 `jiangfei-run`→`jiangfei-freeze` 由喜骤冷的瞬间，去掉偏现代白话的「危险刺客」改为「图谋不轨的刺客」；5-A/5-B 强化虚实反差与心理跨越。
- **配套文案收口**：润色 5 组废稿彩蛋 `KUNNING_DRAFT_DIALOGUES`、门禁前拦截句 `KUNNING_PREGATE_DEFLECT_LINES`、`KUNNING_GUIDE_OBJECTIVES`、`KUNNING_NOTICES` 以及 `src/battle/data/kunning-battle.ts` 战斗氛围短句（并消灭 `KUNNING_BOSS_DEFEAT` 中残留旧词「泉池」→「莲池」）。
- **测试加固**：同步 `test/ch01-kunning-script.test.ts`、`test/kunning-guide-plan.test.ts`、`test/kunning-puzzle.test.ts`、`test/battle-kunning-scene-wiring.test.ts`、`test/battle-kunning-ux-fixes.test.ts` 字面断言；`test/dialogue-linebreak.test.ts` 将 `KUNNING_DRAFT_DIALOGUES` 与 `KUNNING_PREGATE_DEFLECT_LINES` 一并纳入普通 34px + 大字 40px 双模式无 `<5` 字短尾孤行校验。

---

## 24. 2027-01-01 邮件 295–297：台词 / 蒋妃出门步行 / 让路跪迎气泡（0.1.150 / versionCode 151）

### 24.1 台词修改（邮件 uid=295）

- `src/story/ch01-kunning.ts`：偷听末句 `eavesdrop-4` 周全内心「老郑在憋什么大招，去瞧瞧。」→「老郑在搞什么名堂，去瞧瞧。」（其余不变）。
- 东墙外废纸堆第 2 份废稿彩蛋 `KUNNING_DRAFT_DIALOGUES[1]`：旁白改为「草稿：昨夜梦见与你同游御花园，朕写了两句诗：风光无限好，只是近黄……不对……」，周全吐槽改为「老郑，不怕李商隐找你算账啊……而且这诗能这么用吗？」（保留 `草稿：` 前缀与 happy 情绪）。
- `test/ch01-kunning-script.test.ts` 同步；`pnpm exec vitest run test/ch01-kunning-script.test.ts test/dialogue-linebreak.test.ts` 61/61。真 Chromium 390×844 DPR2 实机 `.evidence/email/295/`（01 偷听末句 / 02 草稿旁白 / 03 周全吐槽逐字核对，console 0、预览不写档）。

### 24.2 4-B 蒋妃从门口连续走到玩家面前（邮件 uid=296）

- 旧两段式出场已删除：不再在 `cueProgress >= 0.42` 时由 `advanceJiangfeiRunStageB()` 把 `jiangfeiNpcPos` 瞬移到 `meet.y - tile*2.2` 再 tween 到落点。
- 新增纯逻辑 `src/world/kunning-jiangfei-walk.ts`（无 Phaser）：
  - 起点 = `KUNNING_POINTS.innerGate` 格中心南移 `JIANGFEI_DOOR_STEP_OFFSET = 52px` 的门口台阶点（`(3120,2212)`，贴着门槛外沿；depth 高于宫门容器，拍头对门时不会被门框挡没）；终点 = `pickJiangfeiMeetPoint(room, playerPos, KITCHEN_PLAYER_FOOT)`（旧口径 8 个候选偏移、距玩家 1.2–2.5 格可站格中心）。
  - 路径 = 可站格中心（`canStandAt(tileCenter, foot)`）4 邻 BFS（优先向下沿前庭中轴御道）+ 8px 步长全脚盒采样 `walkSegmentClear()` string-pull 拉直；触发区全部 365 个可站玩家格可达，最长 34 格 3264px，不穿墙/池/立物。
  - `sampleJiangfeiWalk(plan, elapsedMs)`：门口停顿 `JIANGFEI_WALK_START_DELAY_MS = 300ms` → 匀速走完全程 → 停在落点。
- 时间线：`KUNNING_CUE_TIMING[KUNNING_CUES.jiangfeiRun] = { holdMs: 4800, reducedHoldMs: 350 }`（原 `1450 / 350`；4800 = 起步停顿 300 + 纯走路 4380 + 拍尾余量 120，步速随距离自适应，最长路径 ≈745px/s、上限 <900px/s）。cue 顺序不变；`fountainSolved-2` 只在蒋妃走到落点停稳并面向玩家后出现。
- 场景 `KunningSceneCore.updateCueAnimations` 每帧按 delta（钳制 ≤100ms）推进 `jiangfeiWalkElapsed`，同步 `jiangfeiNpcPos` 并交给 `KunningJiangfeiBody.update(dtMs, pos)`（位移算八方向朝向 + 累计路程驱动 18 帧 gait 行走素材）；镜头拍头瞬时对门 → 300ms 停顿 → 逐帧跟拍 → 尾段 72%–96% 平滑拉到「玩家 + 落点」中点同框（沿用 `panCameraTo`，不改 zoom），全程蒋妃脚底/头顶在 `worldView` 内。reduced-motion 不播连续走位，直接落点就位并面向玩家（无 tween、无中途闪现）。`finishJiangfeiRunLanding()` / 跳过 / 快进 / 重进幂等，清空 `jiangfeiWalk/jiangfeiWalkElapsed` 与坐标残留 tween；走路本身不创建位移 tween。
- 调试读数 `__avmKunning().jiangfei` 新增 `visible/x/y/facing/staged/walking/arrived/progress/meet/pathLength/points/camera`。
- 护栏 `test/kunning-jiangfei-walkin.test.ts`（15 条：动线可站/覆盖 365 格/步速上限/60fps 逐帧 ≤20px/拍时长/cue 顺序/源码禁旧瞬移/幂等）。真 Chromium 390×844 DPR2 26/26（515 帧采样、相邻帧最大位移 12.8px=0.133 格、全程在屏、到达→台词间隙 935ms 停稳位移 0、快进/整段跳过/中段跳过/刷新重进幂等、reduced 单坐标无 tween、console 0、localStorage 无存档键）；证据 `.evidence/email/296/`（`00-start-at-gate` / `01-walk-mid` / `02-arrived-dialogue` 截图、`board-keyframes-390x844.jpg`、`trajectory.json`、`report.json`）。

### 24.3 蒋妃形态让路：删头顶文字 → 漫画气泡敬语 + 八向跪迎（邮件 uid=297）

- 删除旧文字机制：`YieldConfig.markText/guardMarkText`、`StoryGuardsConfig.markText`、`FieldEnemies` 的 `mark/ensureMarks/positionMark` 全部移除；6-A `bowYield` cue 保留（只留金环+音效，不显示文字）；代码与实机场景 Text 扫描「躬身让路/停步让路」0 命中。
- 纯逻辑 `src/explore/features/enemies/yield.ts`：`YIELD_REACTION`（进入 3.0 格 / 退出 4.5 格滞回 / 淡入淡出 160ms / 气泡尾巴尖在脚底上方 2.05 格 / depth 3002 / 浅底 `#fffaf0` + 深墨 `#2b2118` 3px 粗描边 + 圆角 + 22×12 朝下小尾巴 / 30px 粗体深墨字 / minWidth 132）；`stepYieldReaction(state, input)`；`yieldGreetingFor(id, kind)` 按稳定 id FNV-1a+avalanche 确定性分配敬语：金吾卫池「参见娘娘 / 参见娘娘金安 / 参见娘娘千岁」、太监池「娘娘万福金安 / 给娘娘请安 / 愿娘娘凤体安康」。
- `src/ui/yield-bubble.ts` 负责白底深描边漫画气泡渲染，每帧按 NPC 脚底坐标跟随；`FieldEnemies` 对 13 条巡逻（8 太监 + 5 金吾卫）与偏门 2 名剧情哨兵统一 `tickYieldNpc → setKneeling → syncYieldBubble`：仅在 `jiangfeiForm` 激活 + `reveal === 'full'` 时可见，未探索/剪影不弹；yield 形态继续 `syncAlertBubble(false)`。`CiningEnemyActor` 新增 `setKneeling / isKneeling / textureKey`，跪姿切 `KUNNING_KNEEL_CAST` 八向静帧，走远 >4.5 格或退出蒋妃形态立即恢复站立贴图与正常巡逻。冻结帧（门禁对话/剧本 `hardPaused()`）由 `KunningSceneCore.update()` 调 `enemies.updateYieldPresentation(dt)` 只推进让路表现层（AI/曝光/倒计时/存档不动）。
- 新素材（游戏素材大师真实生成，来源详见 `docs/ASSET-CREDITS.md` §62）：金吾卫 image job `imycg7wuh104ddc`（Seedream 5.5，参考 `pmvx6m43lfd5e4a/source/guard-v2-q.png`，1024×1536）→ sprite 转圈项目 `pmycgat59be4e92`；太监 image job `imycg7wuq6cde1d`（参考 `pmvx29apx5002be/source/eunuch-q.png`）→ `pmycgat5j991f28`。成品 `public/assets/img/character/kunning/kneel/{guard,eunuch}_{down,up,left,right,down_left,down_right,up_left,up_right}.png`（16 张 224×400 RGBA，底边 394 / 水平中心 112，沿用站立 `castScale`，共约 1.2MB）；`assets-src/kunning/kneel/manifest.json` 记参数/度量/sha256，raw 中间产物留本机（`.gitignore` 新增 `assets-src/kunning/kneel/raw/`）；导入工具 `tools/import-kunning-kneel-stills.py`。新 key 16 个 `img.char.kunning.kneel_{guard,eunuch}_<dir>` 登记进 `ch01.kunning` bundle（`src/assets/keys.ts` `KUNNING_KNEEL_CAST/kneelKeyFor`、`bundles.ts`、`catalog.gen.json`；`pnpm assets:scan` 512→528 文件、`pnpm assets:check` 521 key 全通过）。
- **朝向修正（用户追加反馈「你这面朝哪儿跪呢？」）**：转圈视频前后静止头帧导致默认等间隔 8 帧把左右/斜向配错，初版左侧金吾卫用了实际朝左的 `kneel_guard_right`、右侧用了实际朝右的 `kneel_guard_left`（两人朝外跪、没有面向蒋妃），太监多张正面重复。①贴图映射：改为按 `assets-src/kunning/kneel/turn-map.json` 从 32 等分帧人工核对取帧（金吾卫 down=0/down_right=24/right=21/up_right=20/up=15/up_left=12/left=10/down_left=7，8 向全是真实帧；太监 turn.mp4 只朝屏幕右侧转过去再转回，32 帧里没有任何朝左帧——追加反馈「太监修正之后和原来不是一样吗？」后确认原 left=22 与 right=12 实际都朝右、故看着没变——现太监 down=0/down_right=10/right=12/up_right=14/up=17 取真实帧，down_left/left/up_left 由对应朝右帧水平镜像（mirror:true、mirrorOf 记来源方向、frame 同为 10/12/14）），重出 16 张成品（仍 224×400、底边 394、中心 112、`castScale` 不变；零新增 AI 计费），manifest 记录每向 `turnFrameIndex` + `mirrored`（镜像向另记 `mirrorOf`），importer 对 mirror 项做 `rgba[:, ::-1, :]` 翻转；测试锁定（帧号+镜像）组合唯一、金吾卫 8 真帧、太监左向三向必须镜像自对应右向、importer 必须真翻转并写清单。②行为朝向：跪迎不能沿用巡逻/站岗朝向——`yieldFaceRad(position, player)`（atan2，0=右/π2=下，与 `directionFromRad` 同口径）每帧算出面向蒋妃的方向；`CiningEnemyActor.setKneeling(on, faceRad)` 记 `kneelFacingKey`，`updateAnimation` 的跪迎分支按 `castDir(this.cast, this.kneelFacingKey ?? this.facingKey)` 取 kneel 贴图；走远/退出形态 `setKneeling(false)` 清空回原朝向并恢复站立巡逻；`enemies` 调试快照暴露 `kneelFacing`。真 Chromium 390×844 DPR2 复验 30/30：门禁前左侧金吾卫 `downRight`、右侧 `downLeft` 均面向蒋妃，太监（蒋妃在其左）`left`（水平镜像贴图真正朝左面向蒋妃，与修正前朝右背对明显不同）、巡逻金吾卫（蒋妃在其下）`down`，贴图 key 与朝向逐项一致；console 0、不写档。证据 `.evidence/email/297/`（`board-kneel-facing-before-after.jpg` 修正前/后对照、`eunuch-kneel-8dir-after.jpg` 太监八向、`04-eunuch-kneel-AFTER-mirror-left.png`、`01`/`04`/`06` 截图、`report.json`、`kneel-directions-audit-before/after-*.jpg`）。
- 护栏 `test/kunning-yield-bubble-kneel.test.ts`（15 条：纯逻辑阈值/滞回/淡入淡出/台词分配、源码禁旧文字与接线、素材尺寸-catalog-manifest、朝向帧映射与跪迎面向蒋妃）与 `test/field-enemies.test.ts` 同步。真 Chromium 390×844 DPR2 30/30：门禁对话冻结帧中偏门 2 哨兵仍跪姿+气泡（「参见娘娘」「参见娘娘金安」，2.83 格）且朝中间面向蒋妃；真实方向键走远 4.55 格恢复站立贴图无气泡；太监（「娘娘万福金安」，2.0 格，朝左面向蒋妃）与巡逻金吾卫（朝下面向蒋妃）同样近跪远起；console 0、localStorage 前后零变化。证据 `.evidence/email/297/`（01–07 截图、`kneel-bubble-board-297.jpg`、`near-far-loop-297.gif`、`report.json`）。
- 本批合计 `pnpm check` 全绿：vitest 363 文件 / 3961 用例、vendor 281/314/426/404、assets 521 key、pass-grid pass。


## 25. 两宫补景轮·坤宁宫：花坛加密 + 空场补立物 + 床面碎花落瓣（2027-01-01，0.1.152）

- **背景**：用户「慈宁宫和坤宁宫地图有些空旷，尤其是花坛。看看能加点什么？」→ 出计划 → 用户拍板四项（加 AI 新立物 / 中等偏满密度 / 新立物占 `o` 格 / 动态氛围同做）→ 开子代理并行实施。
- **花坛加密（19 → 56 株）**：10 块 `g` 花圃 130 格不变；peony 15 / peony-white 16 / peony-pink 10（新加入坤宁）/ hosta 5 / flower-cluster-pink 5 / flower-cluster-iris 5；每床 6/6/6/5/5/4/5/7/6/6；原 19 株全保留。`KUNNING_PROPS` 追加，`STANDEE_SOURCES`/`BASE_PROBE_SPEC`/`KunningPropName`/`validateKunningData` 同步 `peony-pink` 与 5 新种。
- **空场补立物（立物 75 → 147，21 种；+35 件）**：花缸 10→22（+12）、石凳 2→11（+9，含石桌配凳）、宫灯 12→18（+6）、圆石桌 ×3（南横街[17,79]+凳[15,79]/[19,79]、废谕院[53,49]+凳[50,49]/[56,49]、西巷[13,42]）、铜缸 ×2（北露台[27,25]/[37,25]）、石笋 ×3（叠石脚[24,59]/[40,59]/[25,60]）。其余：南横街 花缸[8,75]/[56,75]、宫灯[27,76]/[37,76]、石凳[18,74]/[47,74]；东巷 花缸[46,52]/[60,55]；西巷 花缸[18,37]/[18,44]；后巷 石凳[48,60]/[56,72]、花缸[46,67]/[58,71]；海棠院 石凳[10,63]、花缸[7,66]/[17,57]；长夹道 花缸[51,19]/[60,19]、宫灯[51,34]/[60,34]；北露台 宫灯[24,24]/[40,24]。
- **可走/探针**：可走 2390 → 2355；底座探针 87 → 159；`g` 130 不变；compose `ALL CHECKS PASSED: o-derivation exact bijection (base probes 159 cells, water 88, lions 4, grass g 130), no o on s/m, probes on o/# ok, props 147`。
- **床面贴地细节**：`tools/kunning_ground.py` 新增 `_draw_flowerbed_details`（`paint_ground` 末尾，确定性 `rng_for(SEED,501/502,…)`）：130 个 g 格各 2–4 处碎花点（粉/白/淡黄/淡紫 2–4 源 px）/苔点/细叶/落瓣；10 坛外沿铺地每坛 6–12 片低 alpha 落瓣。
- **新立物落地**：见 `docs/ASSET-CREDITS.md` §63；5 种新美术 + `peony-pink` 均从 `ch01.cining` bundle 引用。
- **测试**：`test/kunning-map.test.ts` / `test/kunning-airwall-regression.test.ts` 更新计数并新增每床株数/新立物分类/尺寸/资源键断言（`pnpm exec vitest run test/kunning-*.test.ts` 19 文件/236 用例全过）；全量 `pnpm check` 365 文件 / 3987 用例 + vendor 281/314/426/404 + assets 528 key + pass-grid 全绿。
- **实机证据**：`.evidence/map-fill-20270101/`（before = git HEAD dd4ca02 pristine 0.1.151，after 同机位 54 张：坤宁去雾 29 + 实况 3；慈宁去雾 19 + 实况 3；after-closeups 19 + after-fx 20 帧；console/page error 0、不写档）；对比板 `boards/email1..4-*.jpg`。
