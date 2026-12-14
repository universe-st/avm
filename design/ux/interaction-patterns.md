# 交互模式（UI 交互规则）

本文件记录本游戏已经落地的交互规则，**按项追加**；新增交互需求时在末尾补一节，
写清适用画面、设备差异、判定真值与取证位置。不要在这里写一次性实现细节。

## A01 · 设备化操作提示（2026-12-13）

**适用画面**：御膳房探索新手指引（`kitchen.controls`），以及今后所有带键位提示的教程 / 提示文案。

| 规则 | 约定 |
| --- | --- |
| 设备判定 | 唯一真值 `src/app/input-mode.ts` 的 `isTouchUi()`；场景、文案、UI 组件都不自己读 UA / 触摸点 |
| 文案分层 | 文字真值在 `src/story/`。桌面保留原键位提示；触屏只替换「按什么键」的条目，规则信息（先手、耗时、限制条件）一个字不删 |
| 触屏措辞 | 点名屏幕上真实存在的按钮，用「」包住：`偷袭` / `攻击` / `潜行`；不出现 `K` / `Shift` / `E` 等实体键位 |
| 解析方式 | 纯解析函数显式收 `touch` 入参（如 `tutorialTip(id, touch)`），组件在**开卡那一拍**传入 `isTouchUi()`；文案层不读设备，保证两端可单测 |
| 排版 | 一张卡最多 5 条、每条 ≤19.5 em（620 宽卡片在 390 屏上一行装得下）；桌面与触屏两套文案都受同一上限约束 |
| 输入隔离 | 教程卡打开时冻结世界、关闭摇杆、吞掉方向键 / E / K / Shift / 回车；关闭后恢复移动，不能出现「点穿」到背后玩法 |
| 预览 | 预览模式只写内存已读，不写 `settings` / localStorage / 存档 |

**验收契约**：`docs/CH01-ACCEPTANCE.md` §12；护栏 `test/tutorials.test.ts`；
实机取证 `.evidence/docs/screenshots/ui-20261213/A01/`（独立 Chromium，390×844 DPR2.2 触屏 +
1200×648 非触屏，另附 360/394/430/788 竖屏）。

**今后追加格式**：`## A0x · <交互主题>（日期）` → 适用画面 / 规则表 / 真值文件 / 护栏 / 取证路径。

## A02 · 走 / 跑 / 潜行与暂停控制锁（2026-12-13）

**适用画面**：御膳房探索的移动输入与所有会压住控制权的模态（对话、卡面、地图、菜单、
任务面板、教程卡、应答 / 飞行选项、演出、转场、躲藏、失焦）。

| 规则 | 约定 |
| --- | --- |
| 跑是修饰键 | 桌面按住 `R` 跑步、松开回到走；**单按 R 不产生方向、也不跑**。`R` 只修饰有效键盘方向，方向键对消（W+S / A+D）后 `moving=false`，同样不跑 |
| 摇杆 | 触屏摇杆独立按幅度判跑：严格 `> 0.88` 才算跑，与 `R` 无关；没到阈值时按 R 也不会把它变成跑。**A06 起改为 90% 入跑 / 84% 出跑的力度分区，以 A06 一节为准** |
| 潜行优先 | `Shift` 潜行优先于跑步：潜行中按 R、摇杆推满都只按潜行速度走，不算跑步暴露 |
| 速度 | 走 250 / 跑 380 / 潜行 130（px/s）；速度映射只允许一处，场景不写第二套 if |
| 控制锁 | 任一暂停源压着时每帧 `running=false` 并清移动键；`this.keys` 只含 WASD/方向/R，E/K/Shift/回车是事件键，**不能混进每帧 reset** |
| 按键重复 | `keydown-*` 处理器先 `preventDefault()` 再 `event.repeat` 早退；开关型（Shift）与一次性动作（E/K/回车）都不接受系统重复 |
| 触屏文案 | 触屏不出现 `R` / `K` / `Shift`；移动提示只说「推方向」，动作只点名底部「偷袭」「攻击」「潜行」按钮 |

**真值文件**：`src/map/core/kitchen-movement.ts`（`kitchenMovement` + `RUN_STICK_THRESHOLD`）、
`src/scenes/ch01-kitchen-scene.ts`（`updateMovement` / `restoreControl` / 四个 keydown 处理器）。

**护栏**：`test/kitchen-movement.test.ts`（A02 时纯函数 8 例 + 源码接线 5 例；A06 扩到 18 例）、
`test/tutorials.test.ts`、`test/kitchen-input-bindings.test.ts`。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §12.2；实机取证
`.evidence/docs/screenshots/ui-20261213/A02/`（真实键盘输入 + 游戏帧计时，同起点 / 同时长走跑对照，
地图 / 失焦无粘键，390×844 DPR2.2 触屏教程保持 A01）。

## A03 · 标题页「继续游戏 / 新的游戏」（2026-12-13）

**适用画面**：标题主菜单、标题「新的游戏」确认卡。

| 规则 | 约定 |
| --- | --- |
| 无进度 | 主按钮仍是「开始游戏」（primary），「继续游戏」禁用（secondary）并显示「还没有进度：从「开始游戏」进入第一章」；点击直接进开幕，**不弹确认** |
| 有进度 | 主按钮变「继续游戏」（primary，排在最上），其下显示 `CHECKPOINT_LABELS` 的检查点文案；「开始游戏」降为「新的游戏」（secondary） |
| 确认闸 | 只有存在自动检查点时「新的游戏」才弹确认；无进度直接开始，没有任何东西会被覆盖 |
| 确认文案 | 第一行说明当前周目（等级 / 经验 / 背包）从头开始；第二行按 `hasReadableSave()` 分流：有手动存档才说「手动存档槽不会被清除…之前保存的进度」，没有就说「当前没有手动存档，之前周目的进度无法找回」，**不暗示能从「读取存档」找回不存在的东西** |
| 取消 | 「取消」、点空白、Esc / 返回键都只关卡片：不 reset、不清检查点、不写任何 localStorage |
| 确认落盘 | `startNewGame()` 先 `resetRunState()`（`avm.run.v1` → Lv.1），再 `clearProgress()` 清掉自动检查点；**3 个手动存档槽（`avm.save.v1.slot*`）原样保留**。清检查点的原因：否则在序章退出后重开，标题仍拿旧检查点提供「继续游戏」，但周目已被重置 |
| 预览 | `preview === true` 时 `startNewGame()` 既不写周目也不清检查点；确认后仍进 prologue，但 localStorage 三项（progress / run / slot）全部不变 |
| 读取存档 | 入口、槽位列表与读档路由都不动；只有「新的游戏」走确认卡 |
| 排版 / 焦点 | 确认卡复用 `card-kit` 的 `cardHeader` + `modal-guard` 的 `MODAL_NO_AUTOFOCUS` / `modalTransition` / `dismissible`；390×844 与 1200×648 下四个标题按钮和两个确认按钮都在画布内、可点 |

**真值文件**：`src/app/title-menu.ts`（`titleMenuLayout` / `newGameNeedsConfirm` / `newGameConfirmBody` / `startNewGame`）、
`src/scenes/title-scene.ts`（按钮分流、`requestNewGame` / `beginNewGame` / `openNewGameConfirm`）、
`src/app/progress.ts`（`CHECKPOINT_LABELS` / `clearProgress`）、`src/app/run-store.ts`（`resetRunState` 的 preview 护栏）。

**护栏**：`test/title-new-game.test.ts`（布局 / 确认闸 / 新游戏落盘与预览不写盘 / 取消不 reset 的源码级断言）、
`test/beautify-wp1-title.test.ts`（标题构图与像素字体契约同步 A03）。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §14；实机取证
`.evidence/docs/screenshots/ui-20261213/A03/`（独立 Chromium，390×844 DPR2.2 + 1200×648，
无进度 / 有进度 / 确认 / 取消 / 确认后开幕 / 无手动存档文案 / 预览不写盘，附 `report.json`）。

## A04 · 限时选项的剩余时间与进度条（2026-12-14）

**适用画面**：御膳房第四幕「搭话应答」（2.5 秒）、第五幕「看，飞机！」（5 秒；错过一次后补问 3 秒）。

| 规则 | 约定 |
| --- | --- |
| 只在限时选项出现 | 选项层用可选 `timeLimit` 开关：传了才建「限时应答 / 限时接话 + 剩余 X.X 秒 + 进度条」；普通分支（寝室 prep 四选项、提问菜单）不传，**一个计时节点都不建** |
| 显示与超时同源 | 读数读真正触发超时的那个计时器（Phaser `TimerEvent.getRemaining()`），进度条分母与超时时长是同一个常量 / 入参。**不要**在 UI 里另算 `windowMs - elapsed`：两条线一旦有半帧偏差，就会出现「进度条见底还没超时」或「已经超时还剩一截」 |
| 三态可读 | 满格 → 中段 → 最后 30% 转警示色；读数保留一位小数（「2.5 秒」），`ceil` 到 0.1 秒（还剩几十毫秒显示 0.1，不提前假装 0.0）。不闪烁、不缩放、不做倒计时音效 |
| 组件与配色 | 复用 `card-kit` 的 `progressBar`（轨道 `surfaceHover`、填充主题金、高 10）与 `AVM_THEME` 令牌；警示色用主题 `danger`，不在场景里写十六进制 |
| 不抢交互 | 不改自动聚焦（限时应答 / 看飞机必须一键应声，规则 38）、不可关闭、0.22 淡遮罩、按钮不编号。模态开着时方向键 / 点画面 / 触屏都不穿透 |
| 清理 | 选择或超时后窗口关闭，计时节点随退场移除；场景复用 / SHUTDOWN 把读数与计时器一起清零，不出现「新窗口第一帧还是上一窗的残数」 |
| reduced motion | 静态数值 + 变色，没有动画；跟随项目设置（系统 `prefers-reduced-motion` / 游戏内「动效：减弱」）不需要额外分支 |

**真值文件**：`src/ui/story-choice.ts`（`StoryChoiceTimeLimit` / 计时块的唯一渲染点）、
`src/ui/choice-countdown.ts`（比例 / 钳位 / 文案 / 警示色纯函数）、
`src/scenes/ch01-kitchen-scene.ts`（`choiceRemainingMs` + `syncChoiceCountdown()`，读 `getRemaining()`）。

**护栏**：`test/ch01-choice-countdown.test.ts`（比例 / 边界 / 文案 / 警示色 / 普通选项无计时 /
同源 / 清理）、`test/beautify-wp5-menus.test.ts`（选项层不自己起计时器）。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §15；实机取证
`.evidence/docs/screenshots/ui-20261213/A04/`（390×844 DPR2.2 触屏 + 1200×648 桌面，
2.5 / 5 / 3 秒的开始 / 中段 / 即将超时 / 超时结果 / 正常选择 / 普通四选项 / reduced-motion，
`report.json` 77 / 77 断言，console 0 error）。

## A05 · 触控热区、字号下限、安全区与平板留白（2026-12-14）

**适用画面**：第一章标题、剧情选项（寝室 prep 四选项 / 御膳房限时应答）、游戏菜单、
探索 HUD（页眉、底部操作键、摇杆）以及屏幕层的任务边界箭头。

| 规则 | 约定 |
| --- | --- |
| 触屏命中区 | `src/theme/touch-layout.ts` 按实际 FIT 比例换算 CSS 尺寸，避免重复乘 DPR。菜单图标扩大外层透明 Panel，通用键至少 44 CSS px，御膳房与战斗操作键约 46，键距约 7。命中与指针守卫共用布局矩形，对话顶栏按钮间隙不推进台词。桌面保留原尺寸。复测原边界外新增区域、相邻间隙和双指操作，见 `A05-hit/`。 |
| 字号下限 | 标题 / 选项 / 菜单 / 探索 HUD 的可见文字不小于主题 `xs=18` 设计 px；可操作按钮文字用 24 / 26 设计 px。`xs` 只给版本、版权、检查点、提示等次要信息；新增文案前先看 `AVM_THEME.fontSize`，不要写 14/15/16 |
| 文字完整 | 按钮文字不能被截断：验收遍历 `Label.truncated === false` 与 Button label 宽度 ≤ 按钮矩形；`maxLines` 只能用于正文目标/卡片，不用于按钮标签 |
| 安全区 | Compose UI 统一走 `UIRoot` 的 `safeArea` padding（`env()` → 设计 px），场景不再自己读 `window`/UA 做偏移；**屏幕层原生覆盖物**（如任务边界箭头）必须自己把 `mvvm.root.safeAreaInsets` 加进安全边界，否则会压进刘海/状态栏 |
| 平板 788×1288 | 设计高由固定镜头寝室反推 1309，FIT 后画布 708.4×1288、左右各 39.8px。**这是已知取舍**：不要为了铺满把 `MIN_DESIGN_HEIGHT` 改回 1100（会切南墙/门），也不要按侧留白再推一次 Compose padding（`insetsInsideCanvas` 会扣掉画布外的安全区） |
| 横屏桌面 | 1200×648 仍是竖屏设计居中留边（画布约 356×648），HUD 按 720 宽设计，不为横屏重排 |
| 预览 | 所有验收走 `preview === true`；标题/HUD/选项交互前后 localStorage 必须完全一致 |

**真值文件**：`src/app/viewport.ts`（`planViewport` / `MIN_DESIGN_HEIGHT`）、
`src/ui/hud-kit.ts`（`MENU_ICON_SIZE` / 页眉按钮预算）、`src/ui/quest-marker-geometry.ts`
（`QuestSafeInsets` / `placeQuestMarker`）、`src/ui/quest-marker.ts`（`QuestMarkerFrame.safeInsets`）、
`src/scenes/ch01-dorm-scene.ts` / `ch01-kitchen-scene.ts`（`syncQuestMarkers` 传入 `safeAreaInsets`）。

**护栏**：`test/quest-marker.test.ts`（安全区逐边推进 / 安全矩形反转 / 箭头本体内）、
`test/ui-a05-viewport-letterbox.test.ts`（390/788/1200 的 FIT 几何、平板侧留白、安全区不重复内缩）、
`test/viewport-content-fit.test.ts`（固定镜头房间装得下）。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §16；实机取证
`.evidence/docs/screenshots/ui-20261213/A05/`（动态 Vite + 独立 Chromium + `finally` 关闭；
390×844 DPR2.2 / 788×1288 DPR2 / 1200×648；标题、有进度标题、确认卡、探索、菜单、
prep 四选项、2.5 秒应答、安全区模拟；`report.json` 215 / 215，console 0 error）。

## A06 · 摇杆中心死区 / 力度分区 / 精细移动（2026-12-14）

**适用画面**：御膳房探索的触屏摇杆（`VirtualJoystick`）与 `kitchenMovement` 输入合成；
寝室仍是同一只摇杆组件，但**本轮不改寝室移动曲线**（寝室场景直接读 `joystick.vector`，
A06 的力度分区只接在御膳房）。键盘移动不受影响。

| 规则 | 约定 |
| --- | --- |
| 中心死区 | 幅度 `0–12%`（`STICK_DEADZONE=0.12`）不产生位移、不进入跑步；死区内的偏移也不参与方向合成，键盘直行不会被手指抖动带偏 |
| 力度分区 | `12–35%` 小步挪动（速度倍率 0.2→1.0）、`35–75%` 正常走（倍率恒 1）、`75–90%` 加速（1.0→380/250）、`90–100%` 跑步。分区门槛是唯一真值，场景不写第二套 if |
| 跑步迟滞 | 入跑 `>=0.90`、出跑 `>=0.84`（`RUN_STICK_EXIT_THRESHOLD`），中间 6 个百分点保持跑步；避免手指停在临界值上「跑→走→跑」每帧抖 |
| 基速不变 | 仍是走 250 / 跑 380 / 潜行 130；摇杆只改走路的倍率，不新增档位、不改敌人追击速度 |
| 键盘 | `R` 仍是修饰键：按住 R + 有效方向 = 跑（倍率 1.52），单按 R / 方向对消不跑；键盘是数字输入，**不吃摇杆模拟量**，走路恒为 250 |
| 潜行优先 | `Shift` / 「潜行」按钮优先：潜行中满摇杆也不跑，速度固定 130；摇杆外圈切苔绿（`AVM_THEME.colors.success`） |
| 视觉反馈 | 跑步时外圈加粗到 4px、改用焦点金（`focusRing`）并外扩一道细光圈，摇杆帽也加一圈；潜行时内外圈、刻度、帽芯切苔绿。`setMode` 幂等，只在状态变化时重画，正在推时按帽子原位重画 |
| 松手 | 摇杆向量归零、跑步锁存清空、`moveSpeed=0`；没有粘键或惯性滑步 |
| 预览 | 取证全程 `preview===true`，localStorage 前后一致 |

**真值文件**：`src/map/core/kitchen-movement.ts`（`STICK_DEADZONE` / `STICK_FINE_MAX` /
`STICK_WALK_MAX` / `RUN_STICK_THRESHOLD` / `RUN_STICK_EXIT_THRESHOLD` / `kitchenMovement`）、
`src/ui/joystick.ts`（`JoystickMode` / `setMode` / 外圈与帽的绘制）、
`src/scenes/ch01-kitchen-scene.ts`（`updateMovement` 传入 `stickRunning`、`setMode` 收敛、调试快照）。

**护栏**：`test/kitchen-movement.test.ts`（18 例：死区 / 四段分区 / 倍率连续 / 迟滞 / 松手清锁存 /
键盘两档 / 斜向归一化 / NaN / 源码接线）、`test/kitchen-input-bindings.test.ts`。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §12.3；实机取证
`.evidence/docs/screenshots/ui-20261213/A06/`（动态 Vite + 独立 Chromium + `finally` 关闭；
390×844 DPR2.2 / 788×1288 DPR2；真实 CDP 触摸拖动；跑前 / 死区内 / 斜向微调 / 明显移动 /
跑步阈值 / 迟滞 / 释放停止 / 潜行配色，`report.json` 58 / 58，console 0 error）。

**浮动中心** 由 A10 接入。默认固定，切换后仍复用这里的力度和跑步规则。

**与 A02 的关系**：A06 取代 A02 的「严格 > 0.88 判跑」单阈值；A02 的键盘 R、潜行优先、
控制锁、三档速度与失焦无粘键契约全部保留。

## A07 · 御膳房交互提示去重（2026-12-14）

**适用画面**：御膳房探索的交互物 / 躲藏点靠近提示（传膳门、后门、灶台、案台、屏风、草堆、柜子）。

| 规则 | 约定 |
| --- | --- |
| 一个动作一处文案 | 世界层不再画与右下按钮同名的交互文字；靠近目标只显示金圈，动作名与键位统一在右下交互按钮 |
| 设备分层 | 场景写 `interactLabel.value = interactHint(label)`：桌面 `[E] 查看传膳门`，触屏只显示「查看传膳门」。HUD 只渲染 ref，不判设备、不手写键位 |
| 职责分层 | 顶部任务=要做什么；场景星标 / 屏风 / 案台标记=目标在哪里；金圈=正在和哪个对象交互；右下按钮=按下之后会发生什么；临时提示=为什么现在不能操作 |
| 远距离指引 | 不随去重删除：`syncHideMarker()` 的「◆ 躲到屏风后」「◆ 端起黄金脆皮鸡」、任务星标、金圈都保留 |
| 躲藏态 | 进藏后按钮切「离开」；出藏回到动作名；世界层不重复「离开」 |
| 连续触发 | 键盘 `event.repeat` 早退；`interact()` 对对话/卡面/结束/转场/演出/待机锁早退；进藏 450ms 保护期，双击不会「进藏→立刻出藏」。**不新增全局防抖** |
| 不纳入本轮 | 攻击目标头顶的 `[K] 偷袭` / `[K] 攻击` 世界文字保留（同时承担目标定位），留给 A08；**A08 已改为「目标名 + 状态」并去掉动作重复，见下节** |

**真值文件**：`src/scenes/ch01-kitchen-scene.ts`（`updateNear` / `showInteractRing` /
`onInteractKey` / `interact`）、`src/ui/interaction-hint.ts`、`src/ui/ch01-kitchen-hud.ts`。

**护栏**：`test/ch01-kitchen-interact-dedup.test.ts`（6 例）；既有
`test/ch01-kitchen-fetch-food.test.ts` / `test/ch01-kitchen-hide-flow.test.ts` /
`test/beautify-wp4-kitchen.test.ts` / `test/interaction-hint.test.ts` 同步通过。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §17；实机取证
`.evidence/docs/screenshots/ui-20261213/A07/`（动态 Vite + 独立 Chromium + `finally` 关闭；
390×844 DPR2.2 / 788×1288 DPR2 / 1200×648；`report.json` **55 / 55**，console 0 error，
预览 localStorage 前后 `{}`）。

## A08 · 偷袭与攻击状态强化（2026-12-14）

**适用画面**：御膳房探索里按 K / 点底部攻击键之前的目标反馈；草堆偷袭老肯同样适用。

| 状态 | 底部攻击键 | 头顶徽标（世界层） | 目标高亮 |
| --- | --- | --- | --- |
| 没有目标 | 灰、禁用；桌面仍显示 `[K] 攻击` | 不显示 | 收掉 |
| 可以攻击 | 暗红图标 / 文字，动作「攻击」 | `◆ 目标名 · 交战` | 暗红脚底环（最克制） |
| 可以偷袭 | 金色图标 / 文字，动作「偷袭」 | `◆ 目标名 · 背袭` | 金色脚底环 + 呼吸（reduced 静态） |
| 敌人起疑 | 琥珀色，动作仍「攻击」 | `◆ 目标名 · 先手` | 琥珀脚底环 |
| 正在追击 | 朱红色，动作仍「攻击」 | `◆ 目标名 · 遭遇` | 朱红脚底环 |
| 伪装期间 | 隐藏攻击键，保留同尺寸占位 | 不显示（10 秒电子屏倒计时照旧） | 收掉 |

| 规则 | 约定 |
| --- | --- |
| 职责分层 | **头顶=目标定位 + 状态**（谁被锁定、背袭/交战/先手/遭遇）；**底部=动作名 + 键位**（桌面 `[K] 偷袭` / `[K] 攻击`，触屏只动作名）。世界层不再写 `[K] 偷袭` / `[K] 攻击`，避免同一动作两份 |
| 判定同源 | `updateNear()` 与 `onAttack()` 都调 `engagementFor()`，内部**唯一**调 `resolveEngagement()`；`attackStateFromReason()` 只映射 `reason`，UI 不另写背后/警觉/先手判定。战斗判定一个字没改 |
| 目标定位 | 徽标含目标名（`KitchenEnemy.displayName` / `PairActor.name`），挂在目标名字左/右侧并避开 `?`/`!` 气泡；脚底环跟着目标。目标切换/离开 2.2 格时徽标与环一起更新/收掉 |
| 设备差异 | 底部动作名与键位仍走 `interactHint(attackVerbFor(state), BACKSTAB_KEY)`；触屏不出现 `[K]` |
| 颜色 | 只取主题令牌：`AVM_THEME.colors.focusRing`（金）/ `warning`（琥珀）/ `textDisabled`（灰）+ `AVM_STATE_COLORS.attack`（暗红）/ `chase`（朱红）；HUD 不写十六进制 |
| 动效 | 切换目标/状态时徽标短促放大、可偷袭时脚底环呼吸；`prefers-reduced-motion` 下只换字/换色，不放大、不呼吸 |
| 伪装 | 背刺成功后的 10 秒伪装隐藏攻击键并留同尺寸占位（另外两键不跳位），头顶电子屏倒计时照旧；第四幕「善变」60 秒是另一套，不混用 |
| 不新增防抖 | 沿用 `event.repeat` 早退与 `onAttack()` 的对话/卡面/结束/演出闸门；本轮没有新增任何全局 debounce / throttle |

**真值文件**：`src/ui/attack-target.ts`（状态映射 / 徽标文案 / 颜色 / 环透明度）、
`src/scenes/ch01-kitchen-scene.ts`（`engagementFor()` / `syncAttackFeedback()` / `playAttackFeedbackSwitch()`）、
`src/ui/ch01-kitchen-hud.ts`（`attackState` 驱动按钮文字/图标颜色）、
`src/theme/theme.ts`（`AVM_STATE_COLORS`）。

**护栏**：`test/attack-target.test.ts`（五态映射 / 动作词不混状态 / 色板可分 / 环透明度）、
`test/ch01-kitchen-attack-feedback.test.ts`（世界层不再有动作文案 / 底部唯一出口 / 判定同源 /
六态接线 / 目标定位 / reduced-motion 与无防抖 / 草堆可偷袭态）。

**验收契约**：`docs/CH01-ACCEPTANCE.md` §18；实机取证
`.evidence/docs/screenshots/ui-20261213/A08/`（动态 Vite + 独立 Chromium + `finally` 关闭；
before = `453ca59` 独立 worktree，after = 当前工作树；390×844 DPR2.2 / 1200×648；
`report.json` **94 / 94**，console 0 error，预览 localStorage 前后 `{}`）。

## A09 · 御膳房原地观察（2026-12-14）

仅在御膳房 `explore` 自由操作期间启用。教程沿用五行卡，触屏提示左手摇杆和右侧空白滑动，桌面提示右侧空白拖鼠标。两端保留墙体遮挡、地图和三键说明。A01 / A02 的旧首两行以此为准。

| 操作 | 反馈和控制权 |
|---|---|
| 右半屏空白处按下，向想看的方向滑动或按住鼠标左键拖动 | 从按点计算方向，距离达到 16 设计 px 后转向。扇形使用连续角度，人物用原有八向贴图。点击和轻微抖动不转向。回到中心保持上次有效方向。 |
| 同时推摇杆或按 WASD / 方向键 | 移动仍按 A06 方向和力度计算，视线独立。观察本身不改变位置、步速或脚步声。 |
| 先松观察手 | 在走就立即随行，停着就保持最后观察方向。先松移动手则停在原地，仍能环顾。 |
| 触点滑过中线、摇杆或按钮 | 以按下时的 Phaser `pointer.id` 分工。桌面鼠标是 0，两个触点按分配顺序使用 1、2，角色分工与编号无关。拖过其他区域不转交手势。 |
| 从 UI 按下再拖出 | 顶栏、整个底部操作栏（含禁用、空隙和伪装占位）、模态及摇杆均不发起观察。边界随 Compose 布局走，不叠透明按钮。 |
| 地图、菜单、任务、教程、剧情、藏身、演出或转场 | 清除观察手势，恢复后需重新按下。触摸取消按指针释放，失焦清两手，鼠标移出只放开鼠标。场景关闭注销监听。 |

`src/ui/kitchen-look.ts` 只输出朝向向量。A10 已将观察侧与摇杆、教程同步，换手时释放旧触点。视距、遮挡、迷雾和敌人判定沿用原实现。验收见 `docs/CH01-ACCEPTANCE.md` §20。

**画布触摸约定**　`index.html` 的 `#game canvas` 保持 `touch-action: none`。Phaser 的 `input.touch.capture` 设为 `false`，避免引擎对不可取消的 `touchcancel` 调用 `preventDefault()`。游戏 `postBoot` 后再通过 `src/app/canvas-touch.ts` 在画布上注册非被动监听，仅为可取消的 `touchstart`、`touchmove`、`touchend` 阻止默认滚动和合成点击。Phaser 会跳过已阻止默认行为的事件，注册顺序必须让引擎先收到事件。取消事件完整交给引擎释放指针。游戏销毁时移除监听，场景重入不重复绑定。

## A10 · 探索操作布局与浮动摇杆（2026-12-14）

进入「标题 → 设置 → 操作设置」或「游戏菜单 → 操作设置」。选择后立即更新，关窗即可操作。`buildControlSettings()` 是两处共用的操作设置页内容，后续 C07 可以沿用。`avm.settings.v1.controls` 按字段读取，缺失或无效时各自回退到默认值。预览从正式偏好复制出独立的响应式对象，同一页面内跨预览舞台共享，刷新后丢弃预览改动。

| 选项 | 默认 | 另一种选择 |
| --- | --- | --- |
| 御膳房 `layout` | `column` 纵排，自上而下为潜行、攻击、交互 | `arc` 半环，攻击在外下方，交互靠内，潜行在两者上方 |
| 动作手 `hand` | `right` 右手按键与滑动观察，左手移动 | `left` 左手按键与滑动观察，右手移动。寝室镜像交互和摇杆，顶栏与地图入口保持原位 |
| 摇杆 `stick` | `fixed` 固定中心，推离中心直接给出向量 | `floating` 按下时向量为零，后续从原始落点计算位移，松手归位 |

- 御膳房三键由 `actionLayout()` 分配矩形，按钮面积按攻击、交互、潜行递减。潜行显示贴墙要求或开关状态。攻击沿用 A08 状态色与动作名，伪装时用同一个矩形占位。整个操作区含空隙和占位都禁止起手观察。桌面为 `[K]`、`[E]` 单独留宽。
- 摇杆从移动侧下方起手。以 720 宽设计坐标计算，起点在安全区底边向上 16 到 490 之间，离移动侧安全边缘至少 16，止于中线或按钮区前 8，取较窄者。固定模式还要求距离底座中心不超过 1.55 倍半径。模态和 UI 控件优先。浮动模式在边缘只向内收绘制位置，狭窄时等比缩小图形，保留原始落点和 96 的输入半径。
- 指针由按下时的区域认领。拖过中线不转交，操作手可以同时滑动观察或点击动作。抬起、触摸取消、失焦、控制锁、偏好切换和退出场景清理旧输入。御膳房沿用 A06 力度、死区与跑步迟滞，寝室沿用原有移动计算。浏览器验证见 `docs/CH01-ACCEPTANCE.md` §21。
