# 正式存档系统（3 槽 · localStorage）

> 状态：v1（2026-11-17，M1a 需求 B）
> 代码真值：`src/app/save/`（纯逻辑） + `src/ui/game-menu.ts` / `src/ui/save-slots.ts`（UI）
> 护栏：`test/save-schema.test.ts`、`test/save-store.test.ts`、`test/save-availability.test.ts`、
> `test/ch01-flow-snapshot.test.ts`、`test/save-restore-plan.test.ts`
> 相关契约：`docs/CUE-CONTRACT.md`（BGM 属状态型 cue）、`AGENTS.md` §2 第 14 条（预览不写盘）

## 1. 目标与范围

**目标**：让玩家在自由探索时能随时把「此刻」写进 3 个存档位之一，退出应用后从标题页读回来，
落点、目标、剧情进度与 BGM 都与存档那一刻一致。

范围（M1a）：

| 能存 | 不能存 |
| --- | --- |
| 第一章第一节《寝室》· 自由探索（`explore`）与准备阶段（`prep`，命名后、还没跟小白开口） | 寝室的开场演出/对话/梦域入梦/战后征召/收尾与切场 |
| 第一章第二节《御膳房》· 自由探索（`explore` 幕） | 御膳房的门卫/躲藏/配对/草堆/结束与失败 |
| 第一章第三节《慈宁宫》· 自由探索（`explore` 相位，2026-12-19 C5） | 慈宁宫的转场/战斗/菜单/弹窗中（见 §12） |
| — | 金殿（纯演出）、剧情战（回合制） |

**为什么不做「任意时刻存档」**：存档要能恢复成一个*可玩的局面*。对话/表演进行到一半时没有
可复现的游标（`DialoguePlayer` 的行号、`PalacePlayer` 的拍子、表演时间线的剩余步骤都不进存档），
硬存只会读回一段半截演出。所以判定收敛成一句：**只有玩家真的能自由走动时才允许存档**（§3）。

**入口**（需求 A）：

- 四个阶段场景（寝室/御膳房/金殿/剧情战）右上角都有**汉堡图标**（`hud-kit.ts` 的
  `buildMenuIcon()`：56×56 的可交互 Panel + 三条矢量 `Rect`，a11y 名字「菜单」，不引 png、不写文字）；
- 暂停卡上方显示队伍摘要和当前可用的角色、物品、任务入口。系统区提供音量设置、操作设置、保存存档和读取存档。主按钮「继续游戏」关闭暂停卡，最下方「返回标题」保留确认。
- 菜单打开期间**游戏暂停**：对话逐字与自动播放停住（`cancelAutoAdvance()` + `update()` 早退），
  SPACE/ENTER 与点屏推进被 `menuModal` 挡掉，点菜单面板不会顺带推进对话；
- 「返回标题」沿用各场景原有的二次确认（`openCh01ExitConfirm` / `openKitchenExitConfirm` /
  `openBattleExit`），菜单留在下面，取消后还能继续操作。

## 2. 分层

| 文件 | 职责 | 依赖 |
| --- | --- | --- |
| `src/app/save/schema.ts` | 格式/版本/字段白名单/解析/序列化/元信息/构造 | 无 Phaser |
| `src/app/save/save-store.ts` | 3 个 `localStorage` key 的读/写/覆盖/配额判断 | 无 Phaser（存储可注入） |
| `src/app/save/save-availability.ts` | 「现在能不能存档」的规则表与中文提示 | 无 Phaser |
| `src/app/save/restore-plan.ts` | 落点校验、BGM 恢复决策、寝室 flow 快照、读档路由 | 无 Phaser |
| `src/app/save/load.ts` | 场景跳转胶水（同场景 `restart`，跨场景 `enterModule`） | 只 import 类型 |
| `src/ui/game-menu.ts` | 菜单模态（Branch 切页：根/设置/存/读/确认/结果） | Compose |
| `src/ui/save-slots.ts` | 三行槽位列表（标题页读档与场景内菜单共用） | Compose |
| `src/scenes/*.ts` | 采集/恢复场景状态、暂停与输入屏蔽 | Phaser |

**为什么 UI 与逻辑分开**：解析、判定、落点、BGM 决策全部能在 Node 里跑，单测覆盖 60 条；
Phaser 侧只剩「把字段抄出来 / 抄回去」。

## 3. 自由活动判定表

唯一入口：`evaluateSaveAvailability(context)`。规则按 `SAVE_BLOCK_ORDER` 顺序求值，命中即返回原因：

| 顺序 | 原因 | 触发条件 | 菜单提示 |
| --- | --- | --- | --- |
| 1 | `preview` | `StageLaunchContext.preview === true`（预览一律不写盘） | 预览模式不写存档 |
| 2 | `unsupported-module` | 模块不是 `ch01Dorm` / `ch01Kitchen` / `ch01Cining`（金殿、战斗、标题） | 纯剧情演出 / 战斗不能存档 |
| 3 | `ended` | 本节结束（结束卡/失败卡/收尾后切场，正式流程也置 `ended`） | 本节已结束，不能存档 |
| 4 | `card` | 章节字卡在播 | 章节卡播放中不能存档 |
| 5 | `transition` | 正在切场景（入梦白场/进战斗） | 场景切换中不能存档 |
| 6 | `cutscene` | 手机 CG 播放中 | 过场动画播放中不能存档 |
| 7 | `performance` | 表演时间线进行中（`performing`） | 剧情演出中不能存档 |
| 8 | `dialogue` | 对话进行中 | 对话进行中不能存档 |
| 9 | `modal` | 有模态弹窗（记录/退出确认） | 有弹窗打开时不能存档 |
| 10 | `not-free-roam` | phase 不是该模块的自由探索 phase | 当前不是自由活动，不能存档 |

模块 × phase 矩阵（✅ = 可存）：

| 模块 | intro | explore | prep | dream/battle | after | gate/hide/pair/haystack | done/failed/complete |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ch01Dorm`（寝室） | ❌ | ✅ | ✅ | ❌ | ❌ | — | ❌ |
| `ch01Kitchen`（御膳房） | ❌ | ✅ | — | — | ❌ | ❌ |
| `ch01Cining`（慈宁宫） | — | ✅ | — | — | — | — |
| `ch01Palace`（金殿） | ❌（模块级拒绝，与 phase 无关） | | | | | |
| `battleCh01`（金殿剧情战） | ❌（同上） | | | | | |
| `battleKitchen`（御膳房遭遇战） | ❌（同上） | | | | | |
| `battleCining`（慈宁宫遭遇战） | ❌（同上） | | | | | |

再叠加：对话 ✕ / 表演 ✕ / 过场 ✕ / 切场 ✕ / 章节卡 ✕ / 结束 ✕ / 弹窗 ✕ / 预览 ✕。

场景侧传什么（`private saveAvailability()`）：

- 寝室：`module:'ch01Dorm'`、`phase: flow.state.phase`、`dialogue/performance/transition/cutscene/card/ended`
  全部取场景当前字段；
- 御膳房：`module:'ch01Kitchen'`、`phase: this.phase`；
- 金殿：`module:'ch01Palace'`（保存项恒禁用）；金殿战斗：`module:'battleCh01'`；御膳房战斗：`module:'battleKitchen'`。

## 4. 存档状态清单（逐字段：为什么存、怎么恢复）

格式（`SaveDataV1`，`version: 1`；2026-11-30 起新增可选 `run` 字段，版本号不变）：

| 字段 | 类型 | 为什么存 | 怎么恢复 |
| --- | --- | --- | --- |
| `version` | `1` | 格式版本；未知版本当不可读（不迁移） | 解析入口先判，`!== 1` → `unsupported-version` |
| `savedAt` | number(ms) | 槽位列表的时间；判断新旧档 | 只展示，不参与恢复 |
| `playTimeMs?` | 非负安全整数，毫秒 | 本周目已记录的游玩时长 | 缺失或非法只忽略此字段，仍能读档 |
| `partialPlayTime?` | boolean | 旧档开始计时之前的时长未知 | 仅有合法时长且为 true 时保留 |
| `slot` | `1｜2｜3` | 防串档：槽位号必须与 key 一致 | 与存储位置不符 → `corrupt` |
| `chapter` | `'ch01'` | 章节维度（为多章节预留） | 校验；不合法 → `corrupt` |
| `module` | `'ch01Dorm'｜'ch01Kitchen'｜'ch01Cining'` | 读档进哪个场景 | `saveLoadRoute()` → `enterModule` / `scene.restart` |
| `checkpoint` | `CheckpointId` | 写盘那一刻的检查点，与标题「继续游戏」对齐 | 只展示/校验；读档走 `restore` 数据，不改进度 |
| `sceneLabel` | string | 列表第二行「寝室 / 御膳房」 | 只展示 |
| `chapterLabel` | string | 列表第一行「第一章 · 第一节」 | 只展示 |
| `objective` | string | 列表里的目标摘要；寝室恢复后 HUD 目标 | 寝室：进 `Ch01Flow` 快照 / 直接写 `objective.value` |
| `bgmId` | `BgmId｜null` | **状态型 cue**：场景绑定表只知道默认曲 | `enterScene()` 之后 `planBgmRestore()` 决策 → `bgmManager.play(id)` |
| `player.x/y` | number | 精确落点（**房间局部坐标**，不含 `room.origin`） | `resolvePlayerRestore()`：加回 origin → 边界/可走格校验 → `moveTo` |
| `player.facing` | `Facing`（八向） | 读档后朝向一致 | 同上；非法朝向回落出生朝向 |
| `dorm.talkedZheng` | boolean | 寝室：郑卿是否已被叫醒（决定能否查看手机/目标） | 进 `Ch01Flow({ snapshot })` |
| `dorm.phoneFound` | boolean | 寝室：手机是否已找到（决定目标/结局推进） | 同上 |
| `flags` | `Record<string, string｜number｜boolean>` | 预留通用桶；寝室准备阶段写 `{ prep: true }`；御膳房通关回传膳门态写 `{ 'kitchen.postgame': true }` | `flowSnapshotFromSave()` 读 `flags.prep` → 恢复成 `prep`（否则回 `explore`）；御膳房 `init()` 读 `flags['kitchen.postgame']` → 恢复通关自由活动态（不进 `beginExplore`）；解析只放行标量 |
| `run`（可选） | `RunStateV1` | 2026-11-30 起的角色进度快照：等级 / 经验 / 当前 HP / 背包 / 持续 buff | `readRestorePayload()` 校验后由 `adoptRunState()` 写回当前周目；**旧档没有这个字段就按 Lv.1 新周目，不升版本、不做 v1→v2 迁移**；字段存在但版本/形状读不懂 → 整档按坏档处理（不再静默降成 Lv.1） |
| `run.cining?`（可选） | `CiningSnapshotV1`（白名单） | 慈宁宫本区进度：门桥/四狮/已清目标/铜钥/探索记忆/已开宝箱/解谜引导已看记录 `guidesSeen`（2026-12-19 C5；2026-12-25 追加引导记录） | `sanitizeCiningSnapshot()` 字段级规整，旧档缺失按「没打过」；缺 `guidesSeen` 的旧档按已有进度推断已走过段；**不进 `flags`**（见 §12） |
| `kitchenExplored?`（可选） | `string[]`（`"列,行"`，≤4096，去重、按行/列排序） | 御膳房本区已探索格（2026-12-26 邮件 uid=279）；**只存格集合不存遮罩像素**，全图 2048 格最坏约 16 KB（预算 20 KB），不会撑爆 localStorage | schema 只收 `ch01Kitchen` 存档里的合法格键（32×64 范围、整数、无前导零），非法项逐项丢弃；缺字段/坏形状按未探索。读档 `init()` 调 `adoptKitchenFogMemory()` 先清旧格与旧遮罩再并入 `fogMemoryFor('ch01.kitchen').tiles`；世界暗幕走既有「按格补柔边圆」重建，地图面板读同一份 `this.explored`；新周目 `resetRunState()` 调 `clearAllFogMemory()`；预览入口/离开清空、`saveToSlot()` 显式拦截不写盘 |

**为什么坐标存房间局部**：设计高度随设备比例变化（`app/viewport.ts` 的 `designHeight`），寝室的
`room.origin.y` 会跟着变。存世界坐标会在换视口/换设备后整体偏移，局部坐标与视口无关。
恢复时 `resolvePlayerRestore()` 还要过 `canStandAt()`（脚盒四角 + 底边中点必须落在可走格），
异常坐标回退出生点并在 console 留一行原因（`invalid` / `blocked`）。

**御膳房档的 `dorm` 字段**：写 `{ talkedZheng: true, phoneFound: true }`。能进第二节就说明第一节
已经打完，这是状态事实；读档时不会拿它恢复寝室流程（`flowSnapshotFromSave()` 只认寝室档）。

**准备阶段（`phase=prep`）的存档（2026-11-27 用户拍板「能存档」）**：存档 v1 没有 phase 字段，
用 `flags.prep = true` 标记；`createSaveData` 的 `checkpoint` 覆盖成 `dorm.after`
（这一段属于战后征召，标题「继续游戏」应回战后，而不是回寝室开头重新叫醒郑卿）。
读档后 `Ch01Flow` 直接落 `prep`，场景 `layoutPrep()` 把小白放回玩家右上方并点亮「跟小白对话」提示。

**通关后回传膳门的御膳房档（2026-12-20 邮件 uid=266，含当日用户修正）**：在慈宁宫南门洞「返回御膳房」后的
通关自由活动态里手动存档，`module` 仍是 `ch01Kitchen`，但 `flags` 只写 `{ 'kitchen.postgame': true }`
（**不写 `kitchen.cleared`**）、`checkpoint` 覆盖成 `cining.explore`（故事进度仍在慈宁宫，不能回退成
`kitchen.explore`）、`objective` 为 `KITCHEN_OBJECTIVES.postgame`。读档时 `init()` 认
`flags['kitchen.postgame']` → `beginPostgame()`（`applyRestoredPlayer()` 落回存档位置），不重播御膳房
剧情/教学/任务、不回退进度检查点；旧清怪记录不恢复——按正常探索态完整巡逻配置 9 只全员在场（不崩、
不变成无敌人），并给 2.5s 返场宽限。每次从慈宁宫返回御膳房都会清空清怪记录并按正常配置重置刷新巡逻/
站桩敌人；传膳门仍可再前往慈宁宫。标记与检查点常量在 `src/map/core/cining-kitchen-door.ts`。

**准备阶段的构图必须是纯函数，不能靠「她之前在哪」**（2026-11-28 用户报的 bug）：正常流程（命名段播完）
与读档回 `prep` 原来落在两个不同坐标，玩家恰好在书桌旁存档时她甚至留在手机位置上。规则：

- 落点唯一真值 `prepXiaobaiSpot(剧情锚点, tileSize)`（`src/story/ch01-performance.ts`）——
  正常流程、读档、以及 `phase=dark/naming` 的舞台预览都只调它，不许再手写 `+62 / +65` 这类像素；
- **锚点是剧情点，不是玩家当前位置**（2026-11-29）：场景用 `prepXiaobaiAnchor()`＝`CH01_SIT_TILE` 中心
  （命名段结束时主角站的位置）。用玩家位置算的话，读档把玩家放回存档点，小白就会跟着玩家走——
  她是「留在原地等玩家回来对话」的。`player.position` 绝不能喂给 `prepXiaobaiSpot()`（护栏会拦）；
- 场景摆位唯一入口 `placeXiaobaiForPrep()`：**先 `killTweensOf(xiaobai)` 再落位**——黑场收尾
  （`DarkPressureRig.restoreActors`）与起身漂浮的 tween 会在进入 `prep` 之后继续跑，不杀就会把
  刚摆好的构图拉回旧位置；已经在画面里时用 260ms 滑行（`prepSettle`，期间浮动 tween 让位），
  不可见/减弱动效时直接落位；
- 不许再用「离锚点超过 N px 才挪」的距离阈值：它既挡不住上面那条补间，也会让「离得不够远」的读档
  原地不动。

## 5. 格式、版本与损坏兜底

- **存储**：每槽一份 JSON，key `avm.save.v1.slot1` / `slot2` / `slot3`（`SAVE_KEY_PREFIX`）。
  逐槽独立解析：一个槽坏掉不影响另外两个。
- **版本**：`version` 不是本代码认识的数值 → `unsupported-version`，**不做字段级降级、不做迁移**。
  以后加 v2 就换 key 后缀（`avm.save.v2.slotN`）并保留 v1 读取路径，两者并存。
- **解析**：字段白名单，未知字段直接丢弃（旧档被删字段/手工加字段都能读）；`bgmId`、`module`、
  `checkpoint`、`facing` 都按枚举校验；`flags` 只收标量。
- **损坏兜底**：空/坏 JSON/缺字段/取值为非法 → `corrupt`；UI 显示「存档损坏」并**允许覆盖**；
  损坏槽不会让应用崩（解析全程 try/catch，`readSlot()` 拿不到存储也返回 `empty`）。
- **存储不可用/配额满**：`writeSlot()` 返回 `unavailable` / `quota` / `io` / `serialize`，
  菜单显示中文提示（`SAVE_WRITE_MESSAGES`），不抛异常。标题「读取存档」按钮只在
  `hasReadableSave()` 为真时点亮。
- **不做截图**：槽位从元信息和周目快照派生摘要，配预制地图局部（见 §8）。WebGL `snapshot` 在部分 WebView/Android
  GPU 上会返回空白或翻转图，还要多写一份 `dataURL` 撑爆 localStorage 配额；截图省下来的几百 KB
  换不来「读档能不能玩」这个真正重要的信息。

## 6. BGM 这类状态型 cue 的恢复

**问题**：BGM 是状态型（`docs/CUE-CONTRACT.md` §2）。场景绑定表 `SCENE_BGM` 只知道
「寝室默认放校园日常 / 御膳房默认放危机曲」。玩家在寝室回忆段结束后（BGM 已是 `ch01Crisis`）
存档，读档时 `enterScene()` 会把曲子切回 `ch01Dorm`——这就是 740ec3d / ede0145 修过的同一类坑。

**实现**（两个场景一致，顺序不能反）：

```ts
bgmManager.enterScene(this);   // 1. 场景默认绑定
this.applyRestoredBgm();       // 2. 存档里的 BGM 显式补播
```

- `applyRestoredBgm()` 读 `planBgmRestore({ saved, currentId, playing })`：
  - `saved === null` → 不动（静场存档）；
  - `saved === currentId && playing` → 不动（同实例续播，不重头播）；
  - 其他 → `bgmManager.play(saved)`（显式、在 `enterScene` 之后）。
- 寝室还有第二道保险：`startExploreAudio()` 原本会 `applySceneBinding()`，读档时会把曲子顶回默认。
  恢复成功后置 `restoredBgm = true`，该分支跳过绑定重放（蝉鸣等环境音照常起）。
- **验证**：`window.__avmBgm.snapshot().currentId` 必须等于存档里的 `bgmId`
  （DEV 构建暴露，见 `src/main.ts`）。浏览器验收记录见 `.evidence/docs/screenshots/2026-11-17-five-items/save-menu/`
  （取证截图，不入库）。

## 7. 不存什么，以及为什么

| 不存 | 理由 |
| --- | --- |
| 敌人巡逻位置/警觉值/已清除名单 | 御膳房只允许在 `explore` 幕存档：那时巡逻是「时间函数」，读档从初始相位重来才是可复现的；把半个追逐赛写进档反而会出现「读档即被抓」 |
| 对话逐字进度/行号/历史记录 | 存档只在没有对话时发生；历史记录是会话内的回看功能，跨读档保留会与「回到存档那一刻」矛盾 |
| 表演时间线剩余步骤 | 同上：可存时刻表演一定已经结束 |
| 御膳房遮罩像素 | 2026-12-26 起只持久化已探索格集合（`kitchenExplored`，见 §4/§14）；1/8 分辨率遮罩 `ImageData` 不落盘，读档由既有按格补柔边圆重建 |
| 战斗回合/血量 | 剧情战不许存档 |
| 截图 | 见 §5 最后一条 |

## 8. 分槽与覆盖

- C05 保持 1、2、3 固定顺序。`src/ui/save-slot-model.ts` 的 `latestReadableSlot` 只比较可读档的 `savedAt` 毫秒值，同刻取最小槽号，没有可读档不标记。标记与标题「继续游戏」使用的剧情检查点相互独立。
- `slotDetails` 从现有元信息读取章节、地点、本地日期时间和保存时的目标，从周目快照读取周全等级（缺 `run` 按 Lv.1）。按 `module` 选常驻 96×96 地图局部，不记录屏幕内容和图像数据。时长只读对应槽的冻结快照，旧档不从保存日期推算。浏览、切页和取消均不写槽。
- 保存时空槽直接存入，非空槽均须确认「覆盖第 N 槽？」。坏档和版本不兼容显示具体状态，可确认覆盖，不能读取。可读档的覆盖与读取确认复用原槽摘要。
- 读取时先二次确认「读取第 N 槽？读档会离开当前场景，未保存的进度会丢失」。
- 标题页「读取存档」直接选槽（没有当前场景状态需要丢弃），选中后
  `enterModule(route.module, { restore })`；场景内读档若目标就是当前场景，走 `scene.restart({ restore })`。

### 8.1 累计游玩时间（C05 补充）

- `src/app/play-time.ts` 按 `performance.now()` 的前台区间累计，跨段保留小数毫秒。前台剧情、探索与战斗均按实际经过时间计入，不读帧差、游戏速度、设备日期。暂停菜单（含子页）、场景门禁、网页隐藏、离页与 Cordova 后台分别阻塞计时，最后一项解除才继续。标题与舞台预览不启动正式时钟。
- 当前周目用独立的 `avm.playTime.v1`，仅存已累计的毫秒和历史不完整标记，不存绝对起点。暂停、进入加载与切后台时保存，运行中每 30 秒备份一次，存储异常保留内存值。新游戏实际启动时清零，已有进度须先确认，取消不动。标题「继续游戏」仍走剧情检查点，承接当前周目时长。
- 手动保存只复制当时的时长到目标槽，失败不修改旧槽，也不重置计时。标题与菜单都经 `restoreSaveFromScene` 接管所选槽的总时长，沿用同场景重开、跨场景资源门禁，不更改检查点。预览读取只看槽位，既不接管时钟也不写盘。
- 三槽与确认卡按总小时、分、秒展示，小时可超过 99。无时长时显示「游玩时长未记录」，从该档继续再存后显示「计时以来」，完整周目显示「累计游玩」。读取列表不会补写旧槽。

## 9. 测试矩阵

| 关注点 | 用例（文件） |
| --- | --- |
| 序列化往返 / 坐标取整 / `bgmId: null` | `test/save-schema.test.ts`（15） |
| 空/坏 JSON/缺字段/未知版本/串槽/未知字段丢弃/flags 白名单 | 同上 |
| 元信息（时间格式、章节、场景、目标） | 同上 |
| 逐槽解析、坏槽隔离、覆盖损坏槽、配额满、存储不可用、标题入口条件 | `test/save-store.test.ts`（13） |
| canSave 判定表（每个 phase × 对话/表演/过场/切场/章节卡/结束/弹窗/预览）与规则顺序 | `test/save-availability.test.ts`（9） |
| flow 快照往返 / 快照优先 resume / 非法快照回退 / 旧调用兼容 | `test/ch01-flow-snapshot.test.ts`（7） |
| 落点精确/越界/压墙回退、两种脚盒、BGM 恢复决策、寝室快照、标题读档路由 | `test/save-restore-plan.test.ts`（16） |
| 场景生命周期闩（读档 `restart` 后回调不许失效、旧轮回调不许串进新局） | `test/scene-lifecycle.test.ts`（8） |
| 准备阶段构图唯一真值 + 场景摆位护栏（不许距离阈值、必须先杀位移 tween） | `test/ch01-prep-layout.test.ts`（8） |
| 御膳房已探索格持久化：白名单清洗、v1 往返/旧档兼容、逐项丢非法 key、只属御膳房、配额、采集→恢复闭环、新周目/预览隔离、场景源码接线、地图读同一份集合、慈宁宫恢复核实 | `test/kitchen-save-explored.test.ts` |

```bash
pnpm vitest run test/save-schema.test.ts test/save-store.test.ts test/save-availability.test.ts \
  test/ch01-flow-snapshot.test.ts test/save-restore-plan.test.ts test/scene-lifecycle.test.ts \
  test/ch01-prep-layout.test.ts
pnpm typecheck
```

读档构图（`prep`）另有真浏览器冒烟：`pnpm smoke:prep-layout`（标题「继续游戏」→ 战后段 → `prep`、
原地存读档、走到书桌旁存读档三条路，断言小白的相对主角偏移完全一致；自起 vite，缺 Chromium 会明确报错）。

浏览器验收（2026-11-17，自起 `pnpm dev --port 5201`，用独立 Chromium 脚本走真实指针/键盘，
390×844 与 1200×648 两档；取证截图在 `.evidence/docs/screenshots/2026-11-17-five-items/save-menu/`，
`.evidence/` 不入库）：

| # | 验收项 | 结果 |
| --- | --- | --- |
| 1 | 汉堡图标外观（三条横线、无文字、无 png） | 390/1200 两档均显示；设计框内 `x=640 w=56`（右缘 696 = 720−24），不越界 |
| 2 | 四项菜单（音量设置/读取存档/保存存档/返回标题） | 寝室/御膳房/金殿/剧情战四个场景都可打开；对话框状态下列表齐全 |
| 3 | 音量滑杆实时生效 + 刷新保持 | 音乐滑杆 60→19：`settings.bgm=0.19` 落盘，`__avmBgm.snapshot().volume=0.19`；`location.reload()` 后 `avm.settings.v1.bgm` 仍 0.19 |
| 4 | 对话中保存被禁用并有提示 | `保存存档` 置灰；`saveAvailability()` = `{allowed:false, reason:'dialogue', message:'对话进行中不能存档'}`，面板下显示同一句 |
| 5 | 预览模式不写存档 | `?stage=scene.ch01.dorm&phase=explore`：reason=`preview`，三个槽位保持 `null` |
| 6 | 寝室存档 → 刷新 → 标题读档 | 存档 `player={x:316.36,y:272.73}`（房间局部）→ 读档世界坐标 `{316.36, 410.73}`（+origin.y 138）逐像素一致；`objective` 一致 |
| 7 | 寝室 BGM 状态型恢复 | 构造存档 `bgmId='ch01Crisis'` 读档：`__avmBgm.snapshot().currentId='ch01Crisis'`，而 `binding` 仍是 `{track:'ch01Dorm'}`；再存第 3 槽，`bgmId` 仍为 `ch01Crisis`（写盘取的是"当前曲"而非默认曲） |
| 8 | 御膳房存档 → 刷新 → 标题读档 | `player={x:624,y:5328}` 严格一致；`bgmId='ch01Crisis'` 读回 `currentId='ch01Crisis'` |
| 9 | 御膳房 BGM 覆盖场景绑定 | 构造 `bgmId='ch01Dream'` 读档：`currentId='ch01Dream'`，`binding` 仍是 `ch01Crisis` |
| 10 | 坏槽/空槽显示 | 槽 2 写坏 JSON → 列表显示「存档损坏」且按钮仍可用（可覆盖）；空槽显示「空档位」 |
| 11 | 覆盖确认 | 已有存档的槽按钮变「覆盖第 N 槽」，点开二次确认（显示该槽时间/章节/场景） |
| 11b | 场景内读档 | 菜单 → 读取存档 → 第 1 槽 → 二次确认（「读档会离开当前场景」）→ `scene.restart({restore})` 回寝室探索 |
| 12 | 控制台 | 寝室/御膳房/标题/金殿/战斗各流程 **0 error**（验收期间另一次金殿预览曾报 2 个竖版立绘缺图，是对面并行工程当时还没落 png，随后已补上） |

## 10. 验收中发现并修掉的真问题（留档）

| 现象 | 根因 | 修法 |
| --- | --- | --- |
| 御膳房点菜单"没反应"（其实弹窗已打开，只是画在屏幕外） | 御膳房的相机跟随玩家滚动，而 `mvvm.modal` 生成的模态层默认走 world 空间；`appliedRect` 是层内坐标，点到的是屏幕上的空处 | `openGameMenu()` / `openLoadSlotsModal()` 打开后 `modal.widget.setScrollFactor(0)`（与 `kitchen-modals.ts` 既有做法一致） |
| 寝室读档后目标/叫醒状态/BGM 全是默认值 | `init()` 读到 `restore`，但 `create()` 开头 `resetState()` 把 `this.restore = null` 清掉了 | `resetState()` 不再清 `restore`（`init()` 每轮都会重新赋值）；仓里注释写明原因，防回归 |
| 进入御膳房前的自由活动（`prep`）：小白的位置跟着「存档时玩家站的位置」走——在下方存档、读档后她就出现在下方（2026-11-29 用户实测；上一版 2026-11-28 修的是另一层：正常流程与读档落点不同） | 锚点算成了 `player.position`：读档把玩家放回存档坐标，构图自然跟着走。她是留在原地等玩家回来对话的，锚点应是剧情点 | 场景新增 `prepXiaobaiAnchor()`＝`CH01_SIT_TILE` 中心，`prepXiaobaiSpot()` 入参改为「剧情锚点」；`test/ch01-prep-layout.test.ts` 加源码护栏（不许 `prepXiaobaiSpot(this.player…)`），`pnpm smoke:prep-layout` 改为比**绝对坐标**并要求「玩家走远后她不跟过去、交互提示不出现」 |
| 进入御膳房前的自由活动（`prep`）：正常流程与读档后小白站的位置不同（正常流程停在主角 +100px，读档停在 +65px；玩家在书桌旁存档时读档甚至停在手机位置） | ① `layoutPrep()` 用「离锚点 >180px 才挪」的距离启发式，挡不住黑场收尾/起身漂浮的 tween 在进入 `prep` 之后把她拉回旧构图；② 读档时锚点离手机位置「不够远」，她根本不会被挪；③ 锚点像素在场景里写了两份（+62 / +65） | 落点收敛到纯函数 `prepXiaobaiSpot()`；场景只留一个 `placeXiaobaiForPrep()`（先 `killTweensOf(xiaobai)` 再落位，已可见时 260ms 滑行、浮动 tween 让位），`phase=dark/naming` 预览也改调同一函数。护栏 `test/ch01-prep-layout.test.ts` + 真浏览器 `pnpm smoke:prep-layout`（A 正式流程 / B 原地读档 / C 书桌旁读档，三条路偏移必须一致；把旧的距离启发式临时塞回去跑，A vs B 会红） |
| 读档后「查看手机」：CG 播完不接小白台词，一直自由行动（小白也不出现） | `scene.restart()`（菜单读档走的就是它）复用同一个场景实例；`SHUTDOWN` 里置位的 `shuttingDown = true` 从未在下一轮 `create()` 复位 → 手机 CG 的 `onDone` 被 `if (this.shuttingDown) return` 永久吞掉。同一个闩还吞掉了战后「坐 → 站」起身表演（离开寝室去金殿时寝室已经 SHUTDOWN） | 生命周期闩改由 `src/app/scene-lifecycle.ts` 的 `SceneLifecycle` 管理：`create()`（寝室是 `resetState()`）里 `beginRun()` 换 runId、SHUTDOWN 里 `close()`、异步回调先 `isLive(runId)`；`phoneCutsceneSeen` 一并按轮清零（读档后重走手机节点要重新播 CG）。顺手修了金殿：清理原本写在场景子类 `shutdown()` 里（Phaser 只派发 SHUTDOWN 事件，不调用该方法，等于没写），现注册到 SHUTDOWN 事件。护栏 `test/scene-lifecycle.test.ts` |

后续加"任意场景菜单"或新的跨帧回调（视频/CG/延时表演）时，这三条都会原样复现——尤其第二条：**`init()` 读到的启动数据不要在 `create()` 里清**；第三条：**重新 `create()` 之后，上一轮排的回调还该生效吗？**


### C06、C07 设置与存档隔离

暂停卡「继续游戏」只恢复当前现场。标题「继续游戏」读取剧情检查点，「读取存档」恢复选中的手动槽。暂停、调整偏好和回看教程均不创建存档。

`avm.settings.v1` 兼容原字段。旧数据仅有 `bgm`、`sfx`、`muted` 时由 `parseSettings` 补齐其余默认值，A10 三项操作偏好按字段保留。设备设置由深监听自动保存，存储不可用时仅当前会话生效。`launchStage` 切入独立的内存副本，预览间共享，回正式标题时切回设备对象。恢复默认只重置当前作用域的偏好，保留 `seenTutorials` 和 `seenBattles`。未改 `avm.run.v1`、手动槽、剧情进度或版本号。

C07 在设备偏好新增 `largeText` 和 `colorAssist`（默认 `false`）、`shake`、`autoSpeed` 和 `controls.sensitivity`（默认 `normal`）。旧偏好缺 `autoSpeed` 时按原打字档迁移一次，原即显取最接近的快档（等待倍率 0.6 调为 0.55）。已有独立档时只读该值。非法值逐项回退。重置同样覆盖五项，保留两个历史数组。

## 11. D07 御膳房本节回顾

`SaveDataV1` 的 `ch01Kitchen` 槽和 `ProgressV1` 的 `kitchen.explore`、`kitchen.done` 可带 `kitchenRecap`。仍用 v1。`src/story/kitchen-recap.ts` 对整份快照做白名单复制，计数为非负安全整数，世界时间允许小数毫秒，两个标记只收布尔。字段缺失或不合法时仍可读档。旧探索档从恢复时起计并保留 `partial=true`，回顾注明仅统计恢复后的经历。旧完成档直接说明未记录，反复继续不会生成虚假的全零快照。

| 字段 | 记录时机 |
| --- | --- |
| `exp`、`battles` | `settleBattleOnce` 在御膳房遭遇战结算后加一次，累加 `expGained`。胜败都算，败场折算、升级与反刷沿用原结算。排除寝室、金殿、未结算战斗、敌人数量及援军波次。 |
| `ambushes` | 自由背袭移除巡逻、草堆偷袭老肯、老麦身份替换各按成功事件加一。老麦换脸与对白跳过共用变身闩。普通攻击和战斗内背袭不计。 |
| `discoveries` | 自由探索里每名巡逻亲眼发现并从非追击态进入 `!` 计一次。仅短暂起疑 `?`、持续注视、同伴呼援、被抓进战斗与满警觉驱逐不另外计。脱离后重新发现可再计。剧本跟踪露馅、躲藏失败、越过队尾、身份失效按一次失败计。双次接话超时仅起疑，直接预览失败也不计。 |
| `tray` | `takeFetchFood` 真正端盘后置真，显示「黄金脆皮鸡（剧情）」。当前本节无新增背包奖励，端盘不改背包。掀锅盖台词、寝室物资、使用物品或直接跳到后续幕均不会生成所得。 |
| `exploreMs` | 五幕按世界推进帧的 `dt` 累加，沿用单帧 50 ms 上限，显示总分钟和秒，向下取整。包括等待、躲藏，排除教程、对话、选项、地图、菜单、任务面板、战斗、驱逐、扭曲、偷袭演出、门开及锁定过场、结束卡。独立于 C05 周目游玩时钟。 |

重试、驱逐重入和战斗返场延续本节，战后巡逻沿用原规则，胜利只带回本次目标，战败不带清怪记录。手动读档回到该槽快照，不与当前累计值相加。标题「继续游戏」使用检查点快照，`explore` 在进入自由探索和战斗结算时更新，仍从入口开始，检查点之后未存的活动不恢复。`done` 保存收尾快照，继续只回放。「重开本节」清空回顾并沿用现有角色进度。预览只用内存，包括从预览卡重开。验证见 `test/kitchen-recap.test.ts` 与 `CH01-ACCEPTANCE.md` §51。

## 御膳房一次性宝箱

- 保持 v1，正式新周目由 `resetRunState` 生成一次 `run.chestSeed`，随当前周目和手动槽保存。旧档缺失时按 0 计算。预览读取舞台种子，仅改 `FieldBag` 的内存样本。
- `src/rpg/kitchen-chests.ts` 以种子和稳定 ID 独立抽取每箱奖励。开箱顺序、读档及失败重试不改变结果。`run.flags['chest.ch01.kitchen.01']` 至 `run.flags['chest.ch01.kitchen.15']` 对应已领取的箱子，缺省视作未领取。
- `FieldBag.openChest` 一次提交库存、新品标记及开箱状态。任一物品将超过 99 件时整箱保留，先兑换碎屑或消耗对应物品后重试。写入失败不切换贴图，重复激活不重复发奖。
- 战斗返回、被逐重进与继续游戏从当前周目恢复，手动读档恢复该槽状态。新周目清空已领取标记。回归见 `test/kitchen-chests.test.ts`。

## 12. 慈宁宫持续进度（2026-12-19 · C5）

`docs/CINING-IMPLEMENTATION.md` 的 C5。慈宁宫**不改 `SAVE_VERSION` / `RUN_VERSION`**：进度挂在周目快照的可选字段 `run.cining`（`CiningSnapshotV1`，`src/app/cining-state.ts` 白名单），手动三槽、标题「继续游戏」、战斗重进都从同一份周目读取。

### 12.1 为什么不进 `run.flags`

`rpg/run-state.ts` 的 `sanitizeFlags()` 有 **64 项**上限（`MAX_FLAGS`），它和御膳房 15 个箱子的 `chest.ch01.kitchen.*`、`new.*` 物品亮标以及其它系统共用同一个桶。御膳房 15 项 + 慈宁宫 20 项 = 35 项，**本身并不会超过 64**；但继续叠加其它 flag 时存在触顶风险，且箱子/机关/铜钥/探索属于同一份本区进度，拆开放两个桶也不便校验。所以慈宁宫的进度是独立白名单结构 `run.cining`，**不占 flags**；旧档没有 `cining` 字段按「没打过」处理，`cining` 读不懂时只丢本区进度，不影响等级/背包/其它 flag。

### 12.2 字段（`CiningState` + `chests`）

| 字段 | 类型 | 含义 / 谁写 |
| --- | --- | --- |
| `westDoor` / `eastDoor` | boolean | 花门 / 铃门（身份门）已开；C4 置位 |
| `westBridge` / `eastBridge` | boolean | 两座半桥已升起；C4 在桥座交互后置位。双闩门由 C4 的 `syncCiningDoubleBolts()` 按 `westBridge && eastBridge` 派生 |
| `northOpen` | boolean | **双闩门（两桥双闩）**：恒等于 `westBridge && eastBridge`，与 C4 `syncCiningDoubleBolts()` 同口径；`sanitizeCiningSnapshot()` 每次读写都按两桥归约（坏档写 `true` 但不满足两桥会被归约掉）。北拱门由「双闩 && 四狮全对齐」派生，不另存字段 |
| `completed` | boolean | 玩家主动查看过北出口 = 本区完成；只置位不切场景 |
| `hasKey` | boolean | 双齿铜钥已取得（不占背包）；正面战胜持钥者或拾取地面钥匙后为真 |
| `lions` | number[4] | 四狮朝向，顺序 NW/NE/SE/SW，值 0 北 1 东 2 南 3 西；初始/正解/转动/是否全对齐的**唯一真值**在 C4 的 `src/map/core/cining-puzzle.ts`（`CINING_LION_INITIAL [0,3,1,2]`、`CINING_LION_TARGET [1,2,3,0]`、`rotateCiningLion`、`areCiningLionsAligned`），C5 只做白名单持久化 |
| `cleared` | string[] | 已确认清除的敌人稳定 id（≤64，去重） |
| `keyDrop` | `{x,y} \| null` | 背刺持钥者后**留在地上未拾取**的铜钥世界像素；拾取/正面战胜后 null。退出、读档、战斗重进都不丢。`hasKey=true` 时恒为 null；越出世界矩形（48×96 × 72×96）或非有限数视为损坏 |
| `explored` | string[] | 已探索格键（`"列,行"`，≤4096，只增不减） |
| `chests` | string[] | 已领取宝箱稳定 id（`ch01.cining.01`…`20`，≤20，去重）；只通过 `FieldBag.openCiningChest()` 写 |

**单一真值**：`RunStateV1.cining`。场景持有 `bag.cining()` 返回的可变工作副本，改动后调 `ctx.changed()` → `setCiningExplored()` + `bag.saveCining(state)` 整份写回（`writeCiningState()` 保留 `chests` 不动）。恢复/重进时 `FieldBag.cining()` **每次返回新对象**（不缓存旧引用）。

#### 12.2.1 sanitize 异常恢复（坏档不跳门 / 铜钥永远可再获取）

`sanitizeCiningSnapshot()`（`src/app/cining-state.ts`）对**所有入口**（旧档、手动槽、继续、carry、`writeCiningState`/`readCiningSnapshot`、`adoptCiningCarry`）统一做以下规整：

| 输入异常 | 规整结果 | 理由 |
| --- | --- | --- |
| `eastDoor: true` 但 `hasKey: false` | `eastDoor=false` | 铃门只有拿到铜钥才开（C4 `unlockCiningBellGate()` 要求 `hasKey`），坏档不能跳过铃门 |
| `westBridge: true` 但 `westDoor: false` | `westBridge=false` | 半桥只能在各自门后升起（C4 `raiseCiningBridge()` 要求门已开），坏档不能先升桥再等开门 |
| `eastBridge: true` 但 `eastDoor=false`（或 `hasKey=false`） | `eastBridge=false` | 同上，东桥须东门已开 |
| `northOpen: true` 但两桥不都为真 | `northOpen = westBridge && eastBridge` | 双闩门 = 两桥与；与 C4 `syncCiningDoubleBolts()` 一致，坏档不能凭空开双闩 |
| `hasKey: true` 且 `keyDrop` 非空 | `keyDrop=null` | 已登记的钥匙不留地面物，避免重复拾取 |
| `cleared` 含持钥者 `'key'`、`hasKey=false`、`keyDrop` 缺失/非有限数/越出世界界 | `keyDrop = CINING_KEY_FALLBACK_POINT` = `{3504, 4752}` | 持钥者已从场上消失，钥匙若同时丢失会软锁；恢复到东院固定可达点（`tileCenter(CINING_ROOM, CINING_POINTS.keyFallback=[36,49])`，与 C3 `options.keyFallback` 同点） |
| `cleared` 含 `'key'`、`hasKey=false`、`keyDrop` 为界内合法点 | 原样保留 | 真实掉落位置不被覆盖；压墙/不可站的迁移仍由 C3 `ciningKeyDropPoint()` 负责 |
| 持钥者未清除、`hasKey=false`、`keyDrop` 为空 | 保持 null | 钥匙还在持钥者身上，不凭空补发 |
| 布尔字段为 `'yes'`/`1` 等非 `true` 值、数组超长、id 不合白名单 | 分别回落 `false`/截到上限（探索 4096、已清 64、箱子仅 01–20）/丢弃 | 只认严格类型与白名单；`cining` 整块读不懂只丢本区，不影响角色/背包/其它 flag |

与 C3 协作：`CiningEnemies.syncSharedState()` 另加**一次性内存补偿**——若运行中 `!hasKey && keyDrop===null && isCiningCleared(cleared,'key')`，把 `keyDrop` 设为同一个东院固定点（经 `ciningKeyDropPoint()` 校验可站与连通，失败回退固定点）、`ensureKeyMarker()`、`ctx.changed()` 落盘一次（独立布尔闩只触发一次）。读档/写盘路径由 sanitize 恢复，内存路径由 enemies 补一次，两边落点一致、不双发。

### 12.3 20 个宝箱

- 地图数据 `CINING_CHESTS`（C1，`src/map/rooms/ch01-cining.ts`）：稳定 id `ch01.cining.01`–`20`、格坐标 `at`、保底碎屑 `chips`。奖励沿用御膳房口径（`src/rpg/chest-rewards.ts`：`run.chestSeed` + 稳定 id 独立抽取五种额外零食之一或只发碎屑；旧档缺种子按 0）。开箱顺序、读档、失败重试都不改变结果。
- `src/rpg/cining-chests.ts` 的 `openCiningChest()` 是纯函数：**先在副本上校验整份奖励增量**，任一物品会超过 99 就整箱失败（不写标记、不吞奖励）；成功才把 id 写进 `cining.chests`。`FieldBag.openCiningChest(id, CINING_CHESTS)` 再单次写周目，写盘失败返回「开箱保存失败，请重试」、内存状态不前进。
- 世界层 `src/world/cining-chests.ts` 的 `CiningChests(ctx)`：宝箱只在当前视野（`ctx.visible`）内画本体/可交互；已走过但当前不可见的**已开箱**以半透明保留在记忆里，未开箱与未知区不透视轮廓；深度 `characterDepth(feetY, mapHeight)` 走脚底排序层；交互半径 120 设计 px + `hasLineOfSight()`。动作优先级 30（机关 10 / 地面钥匙 20 先于开箱）。
- 预览（`preview === true`）：`FieldBag` 只改内存样本（`previewSeed` 定种子），不写 `avm.run.v1` / 手动槽 / 进度。

### 12.4 检查点与继续

- `CHECKPOINTS` 新增 `'cining.explore'`（标签「慈宁宫 · 寻找入宫的路」）；`continueDestination('cining.explore')` → `{ module: 'ch01Cining', data: { resume: 'explore' } }`。场景进入自由探索时 `saveProgress('cining.explore', { preview })`。
- **旧 `kitchen.done` 直达**：`continueDestination('kitchen.done')` 从 `ch01Kitchen` 改为 `{ module: 'ch01Cining', data: { resume: 'explore' } }`；`ProgressV1.kitchenRecap` 仍照旧保存、解析（不删旧档回顾数据），只是继续不再回御膳房回放结束卡。`kitchen.explore` 仍回御膳房原检查点。
- 手动三槽：`SAVE_MODULES` 增 `'ch01Cining'`；`SAVE_SCENES.ch01Cining = { sceneLabel: '慈宁宫', chapterLabel: '第一章 · 第三节', checkpoint: 'cining.explore' }`；`saveLoadRoute()` 接受它。**唯一写槽入口**是 `src/app/save/cining-save.ts` 的 `saveCiningSlot(input)`：场景 `saveToSlot(slot)` 先 `commitStateNow()` 再调它（`dorm` 写 `{ talkedZheng: true, phoneFound: true }` 状态事实，`module:'ch01Cining'`，`run: bag.read()`，`player` 房间局部坐标，`bgmId` 当前曲目）。2026-12-19 复核后已删掉未被使用的 `readCiningStateFromSave()` 封装，`createCiningSave` 收为模块内部函数，场景不再自行 `createSaveData(...)` 拼第二份分支（`test/cining-save.test.ts` 有源码护栏）。
- 读档：`restoreSaveFromScene()` 先 `adoptRunState(save.run)` 把 `cining` 写回当前周目，场景 `create()` 再 `bag.cining()`（旧档没有 `run` 时 `adoptRunState` 回 `starterRun()`，`bag.cining()` 给新周目默认值）。落点仍走 `resolvePlayerRestore()`。
- 可用性：`FREE_ROAM_PHASES.ch01Cining = ['explore']`；`SaveContextModule` 增 `'battleCining'`（战斗中一律 `unsupported-module`）。预览恒 `preview`。

### 12.5 战斗 / 背刺往返

- 战斗返场 payload 为 `CiningBattleReturn { retry:'explore', victory, cleared, keyEarned, point }`（C3 的 `ciningReturnPayload()` 算）。场景 `src/scenes/ch01-cining-scene.ts` 的 `applyEntryPosition()` 调唯一归约 `applyCiningReturn(state, ret)`（`src/scenes/cining-context.ts`）：胜利把参战 id 累加进 `state.cleared`，`victory && keyEarned` 才置 `hasKey` 并清 `keyDrop`；战败 `cleared` 为空、不清已有名单、不动 `hasKey/keyDrop`。随后 `commitStateNow()` → `bag.saveCining(state)` 把整份（含 `cleared/keyDrop/explored`）写进周目。C5 不再另写第二套战斗归约。
- **carry**：C2 进战时把 `makeCiningCarry(bag.read())`（`{ cining: CiningSnapshotV1 }`，含 `chests/explored/keyDrop`）放进 `CiningBattleLaunch.carry`，战斗只存不读、胜败两条返场原样带回；C2 `create()` 里先 `bag.adoptCiningCarry(ret.carry)` 恢复整份快照、再 `applyCiningReturn()` 叠胜利结果。正式流程即使不靠 carry 也能从 `avm.run.v1` 恢复（进战前已 commit；战斗 `settleBattle/applyDrops` 都展开 `run`，`saveRunState` 保留 `run.cining`），carry 兜底存储写失败与预览内存样本两条路。
- **2026-12-21 邮件 uid=275 追加字段 `openingSeen: boolean`**（`CiningSnapshotV1` 白名单内）：`newCiningState()=false`；旧档没有该字段时，若已有 `explored`/`chests`/`cleared`/`keyDrop`/门桥/`completed`/`hasKey` 任一进度即视作 `true`，空档保持 `false`（旧 `kitchen.done` 首进仍补播开幕）。仅在正式首次进入且 `openingSeen=false` 时播开幕；自然播完或跳过由场景 `finishOpening()` 置 `true` 并 `commitStateNow()` 写回 `avm.run.v1`（预览只写内存样本、不碰 localStorage）。开幕中途未看完时不写 `openingSeen`，靠已有检查点 `cining.explore` + `false` 下次重进从开头重播；开幕中手动存档被 `cutscene` 挡住。读档/战斗返场不播（旧档未记则跳过并置真）。详见 [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md)「275 慈宁宫开幕剧本」。
- **2026-12-25 追加载荷字段 `guidesSeen: CiningGuideId[]`**（`CiningSnapshotV1` 白名单内，真值 `src/story/ch01-cining-guide.ts` 的 `CINING_GUIDE_IDS`）：记录慈宁宫后续解谜引导（`g1/g2/g3w/g3wr/g4w/g3e/g3eKey/g4e/g5/g6/g7/g8`）已播完或跳过的段，每段只播一次。`sanitizeCiningSnapshot()` 按固定白名单过滤、去重、定序；旧档没有该字段且有进度时，由 `legacyCiningGuideIds()` 按已开的门/桥/钥匙/四狮/完成状态推断已走过段，不回头补播；预览只写内存样本。`G4-V` 桥上观景（`observe`）不写入 `guidesSeen`，可重复观看。
- 背刺持钥者不回执 `keyWon`：场景/C3 把地面落点写进 `state.keyDrop` 后 `ctx.changed()` 落盘。界内落点在 C5 侧原样持久化；压墙/不可站的迁移由 C3 的 `ciningKeyDropPoint(room, keyDrop, fallback)`（`src/map/core/cining-enemy-rules.ts`）就近挪到可站邻格或回退东院固定可达点。持钥者已清除但地面落点丢失/损坏/越界时，`sanitizeCiningSnapshot()` 恢复为东院固定点 `CINING_KEY_FALLBACK_POINT`（§12.2.1），`CiningEnemies` 在运行中再补一次一次性内存补偿。
- 已清目标在战斗返场与手动读档都保留（`cleared` 在周目里）；新周目 `resetRunState()` / `FieldBag.resetCining()` 清空。

### 12.6 测试

`test/cining-save-state.test.ts`（24 项：契约默认值/四狮持久化喂给 C4 转动与正解/格键/白名单/周目往返/flags 满 64 项仍不丢/旧档/`applyCiningReturn` 战斗往返/未取铜钥不丢/预览隔离/写失败重试/§12.2.1 的 sanitize 异常恢复——清除持钥者后坏 keyDrop 恢复到 (3504,4752)、坏门桥不跳门、northOpen 按两桥归约并喂给 `ciningRoom` 验证门格仍不可走/Try carry 恢复）、`test/cining-chests.test.ts`（20 箱稳定 id、种子、99 上限、额外物品超限整箱失败、单次写盘原子、新周目清空）、`test/cining-save.test.ts`（10 项：`saveCiningSlot` 实际入口写三槽互不影响、读档 `adoptRunState` → `bag.cining()` 接管、旧档无 cining、存储不可用、`cining.explore`、旧 `kitchen.done` 直达、可用性、源码护栏「场景确实调用 `saveCiningSlot` 且不再自行 `createSaveData`」）。`test/progress.test.ts` 同步更新检查点映射。实测见 `.evidence/cining/C5/`。

## 13. 金手指版属性修改与最近使用槽位（2026-12-20 邮件 uid=264）

- **只在金手指版**（`edition=goldenfinger`）的「设置 → 金手指」出现；发布版构建产物里没有页签、没有面板代码（详见 [BUILD-EDITIONS.md](BUILD-EDITIONS.md) §6）。入口不可达，存档格式不变（仍 `SaveDataV1` v1，不新增字段）。
- 可改：当前角色等级（1..50）、当前等级内经验、当前 HP、零钱、全部背包道具数量。每次修改都走 `src/rpg/goldenfinger.ts` 的不可变规约（`setRunLevel/setRunExp/setRunHp/setRunMoney/setRunItemCount`），派生属性永远由 `statsForRun()` / `maxHpForCharacter()` 现算、不写进存档；等级变化时当前 HP 按新旧有效最大生命差值调整（与 `settleBattle()` 升级同口径），经验夹在新等级上限内。
- **最近使用槽位**：新增 `src/app/save/active-slot.ts`，存储键 `avm.activeSlot.v1`（值为 `1|2|3`）。`writeSlot()` 成功时、`restoreSaveFromScene()` 非预览读档成功时记录；`resetRunState()` 新游戏时清除。它只是「金手指修改该同步哪个手动槽」的 UI 辅助指针，不是存档数据、不进 `SaveDataV1`、不改版本号，旧版本/损坏值按「没有最近槽位」处理。
- **每次修改立即落盘**（`src/app/goldenfinger-store.ts` 的 `persistGoldenFingerRun()`）：① 写当前周目 `avm.run.v1`（`saveRunState`）；② 最近槽位可读时 `writeSlot({ ...save, run })`，只替换该槽的 `run` 快照，落点/目标/检查点/`savedAt` 等其它字段原样保留；③ 没有最近槽位 / 槽为空或损坏：当前周目照写，界面提示明确写「未同步」，不伪造存档。
- **预览模式不写存档**（硬规则 14）：`preview === true` 时面板控件全部禁用、提示「预览模式不写存档：金手指属性修改已停用」，`persistGoldenFingerRun()` 直接返回且不碰 `avm.run.v1`、`avm.activeSlot.v1` 与任何槽。
- 护栏：`test/goldenfinger.test.ts`（等级/HP 派生与升级规则、经验/零钱/背包夹取、存档往返、最近槽同步、空/坏槽提示、预览零写入）、`test/build-edition.test.ts`（金手指页仅金手指版注册/动态 import）、`test/save-store.test.ts`（写槽行为不变）。实机取证 `.evidence/email/264/`。

## 14. 御膳房已探索格持久化（2026-12-26 · 邮件 uid=279）

**问题**：御膳房场景的探索记忆是模块级 `src/world/kitchen-fog-memory.ts`，此前只扛一次运行内的战斗返场，没写进存档。页面刷新后模块内存清零，读档回来世界暗幕与「地图」面板都退回未探索（用户截图：面板只有上部一小块亮着、下面大片黑）。

**口径**（`SaveDataV1` 仍为 v1，不加版本号）：

- 新增可选顶层字段 `kitchenExplored?: string[]`（只对 `module: 'ch01Kitchen'` 生效；其它模块即使有同名字段也会被丢弃）。格式 `"列,行"`（零基，32×64 内整数格），去重、按行/列排序；上限 4096（实际全图 2048 格），最坏 JSON 约 16 KB，预算 `KITCHEN_EXPLORED_MAX_JSON_BYTES = 20 KB`，远低于 localStorage 5 MB。**不存遮罩像素**。
- 清洗真值 `src/app/save/kitchen-explored.ts`：`sanitizeKitchenExplored()` 非数组/坏形状→`[]`；逐项丢弃越界（如 `32,0`、`0,64`）、负数、前导零、非字符串、重复项。`collectKitchenExplored()` 采集场景 Set；`adoptKitchenFogMemory()` 先 `clearFogMemory()`（清旧格 + 旧 `mask`）再并入 `fogMemoryFor(roomId).tiles`；`kitchenExploredJsonBytes()` 只用于体积断言。
- 场景采集：`ch01-kitchen-scene.ts` 的 `saveToSlot()` 把 `collectKitchenExplored(this.explored)` 传给 `createSaveData()`（同一份 `this.explored` 也是世界暗幕与地图面板的真值）；非 preview 才允许写槽（`saveAvailability()` 的 `preview` 规则 + `saveToSlot()` 内 `if (this.preview)` 显式防御）。
- 读档恢复：`init()` 识别 `this.restore` 后调 `adoptKitchenFogMemory(this.room.id, kitchenExploredFromSave(this.restore))`（`kitchenExploredFromSave()` 在 `restore-plan.ts`，旧档/非法值→`[]` 视为未探索）。`resetState()` 的 `this.explored = fogMemoryFor(this.room.id).tiles` 拿到并入后的集合；`createFogLayer()` 发现 `memory.mask === null` 且 `tiles.size > 0` 时走既有「按格补柔边圆」重建世界暗幕；`startFromRestore()` 仍按原逻辑 `revealAround` 落点附近 5×5。地图面板 `openMap()` 的 `explored: this.explored` 直接亮起已恢复格。
- 生命周期：从头进入御膳房（非 retried/restore/postgame）仍 `clearFogMemory()`；战斗返场（retried）、通关后从慈宁宫返回（postgame）、同一次运行内切场景保留；`resetRunState()`（新游戏/新周目，非预览）调 `clearAllFogMemory()` 清空所有房间记忆；预览入口（`isStageLaunchContext`）与离开（`onShutdown` 的 `if (this.preview)`）清空房间记忆，不把预览探索留给正式周目；预览也不写存档。
- 慈宁宫核实：`run.cining.explored` 已随周目持久化（§12）；`saveToSlot()` 先 `commitStateNow()` → `setCiningExplored(this.state, this.explored)` → `saveCiningSlot({ run: bag.read() })`；读档 `create()` 在 `freshEntry || preview || restore !== null` 时 `clearFogMemory(memoryId)`，随后 `for (const key of this.state.explored) this.explored.add(key)`，`CiningFog` 按格补柔边圆或 `stampCell`，地图 `openMap()` 也读 `this.explored`。链路完整，本轮未改慈宁宫行为。
- 护栏：`test/kitchen-save-explored.test.ts`（白名单清洗、v1 往返、旧档缺字段、逐项丢非法 key、只属御膳房、槽位读写与配额、采集→恢复闭环与地图面板同源、新周目/预览隔离、厨房/慈宁宫场景源码接线）；`test/kitchen-fog-memory.test.ts` 的 `clearAllFogMemory` 语义。实机 390×844 证据见 `.evidence/email/279/`。
