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
| 摇杆 | 触屏摇杆独立按幅度判跑：严格 `> 0.88` 才算跑，与 `R` 无关；没到阈值时按 R 也不会把它变成跑 |
| 潜行优先 | `Shift` 潜行优先于跑步：潜行中按 R、摇杆推满都只按潜行速度走，不算跑步暴露 |
| 速度 | 走 250 / 跑 380 / 潜行 130（px/s）；速度映射只允许一处，场景不写第二套 if |
| 控制锁 | 任一暂停源压着时每帧 `running=false` 并清移动键；`this.keys` 只含 WASD/方向/R，E/K/Shift/回车是事件键，**不能混进每帧 reset** |
| 按键重复 | `keydown-*` 处理器先 `preventDefault()` 再 `event.repeat` 早退；开关型（Shift）与一次性动作（E/K/回车）都不接受系统重复 |
| 触屏文案 | 触屏不出现 `R` / `K` / `Shift`；移动提示只说「推方向」，动作只点名底部「偷袭」「攻击」「潜行」按钮 |

**真值文件**：`src/map/core/kitchen-movement.ts`（`kitchenMovement` + `RUN_STICK_THRESHOLD`）、
`src/scenes/ch01-kitchen-scene.ts`（`updateMovement` / `restoreControl` / 四个 keydown 处理器）。

**护栏**：`test/kitchen-movement.test.ts`（纯函数 8 例 + 源码接线 5 例）、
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
