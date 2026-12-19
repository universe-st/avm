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
| 2 | `unsupported-module` | 模块不是 `ch01Dorm` / `ch01Kitchen`（金殿、战斗、标题） | 纯剧情演出 / 战斗不能存档 |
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
| `ch01Palace`（金殿） | ❌（模块级拒绝，与 phase 无关） | | | | | |
| `battleCh01`（金殿剧情战） | ❌（同上） | | | | | |
| `battleKitchen`（御膳房遭遇战） | ❌（同上） | | | | | |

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
| `module` | `'ch01Dorm'｜'ch01Kitchen'` | 读档进哪个场景 | `saveLoadRoute()` → `enterModule` / `scene.restart` |
| `checkpoint` | `CheckpointId` | 写盘那一刻的检查点，与标题「继续游戏」对齐 | 只展示/校验；读档走 `restore` 数据，不改进度 |
| `sceneLabel` | string | 列表第二行「寝室 / 御膳房」 | 只展示 |
| `chapterLabel` | string | 列表第一行「第一章 · 第一节」 | 只展示 |
| `objective` | string | 列表里的目标摘要；寝室恢复后 HUD 目标 | 寝室：进 `Ch01Flow` 快照 / 直接写 `objective.value` |
| `bgmId` | `BgmId｜null` | **状态型 cue**：场景绑定表只知道默认曲 | `enterScene()` 之后 `planBgmRestore()` 决策 → `bgmManager.play(id)` |
| `player.x/y` | number | 精确落点（**房间局部坐标**，不含 `room.origin`） | `resolvePlayerRestore()`：加回 origin → 边界/可走格校验 → `moveTo` |
| `player.facing` | `Facing`（八向） | 读档后朝向一致 | 同上；非法朝向回落出生朝向 |
| `dorm.talkedZheng` | boolean | 寝室：郑卿是否已被叫醒（决定能否查看手机/目标） | 进 `Ch01Flow({ snapshot })` |
| `dorm.phoneFound` | boolean | 寝室：手机是否已找到（决定目标/结局推进） | 同上 |
| `flags` | `Record<string, string｜number｜boolean>` | 预留通用桶；寝室准备阶段写 `{ prep: true }` | `flowSnapshotFromSave()` 读 `flags.prep` → 恢复成 `prep`（否则回 `explore`）；解析只放行标量 |
| `run`（可选） | `RunStateV1` | 2026-11-30 起的角色进度快照：等级 / 经验 / 当前 HP / 背包 / 持续 buff | `readRestorePayload()` 校验后由 `adoptRunState()` 写回当前周目；**旧档没有这个字段就按 Lv.1 新周目，不升版本、不做 v1→v2 迁移**；字段存在但版本/形状读不懂 → 整档按坏档处理（不再静默降成 Lv.1） |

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
| 御膳房的视野已探索区域 | 属于当次潜入的即时信息，读档重开一块新视野更符合「重新潜入」；也避免为它存一大块位图 |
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
