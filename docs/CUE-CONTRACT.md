# 对话 cue 契约：状态型 / 表现型，以及「跳过」契约

> 状态：v1.0（2026-11-15，修完「叫醒郑卿」跳过丢 BGM 后落笔）
> 唯一分类真值：`src/story/dialogue.ts` 的 `DIALOGUE_CUE_KINDS`
> 回归护栏：`test/dorm-stateful-cues.test.ts`
> 对应硬规则：`AGENTS.md` §2 第 17 条

## 0. 一句话

**「跳过」只跳过玩家没看见的东西，不跳过世界该发生的变化。**
判断标准只有一句：**这行没被看见，世界还该不该变？** 该变 → **状态型**，由节点/阶段收尾的幂等归约给出；
只有看见才有意义 → **表现型**，跳过时**不得**补播。

---

## 1. 事故复盘：跳过「叫醒郑卿」后 BGM 不切

**现象**：寝室探索走到床边按 `E` 打开「叫醒郑卿」，立刻点右上角「跳过」，BGM 仍是日常曲 `ch01Dorm`；
一句句点完则切到《危机来临》`ch01Crisis`（DEV 构建里 `window.__avmBgm.snapshot().currentId` 可直接看）。

**根因**：`bgm: 'ch01Crisis'` 写在新闻回忆那一行台词上（`src/story/ch01-dorm.ts`），
而切曲只发生在 `Ch01DormScene.applyLineCue()` 里——**它是「这一行被显示出来」的回调**。
`skipDialogue()` 的路径是：

```
skipDialogue() → finishDialogue() → flow.nodeCompleted() → handleEvents()
```

`DialoguePlayer` 的 line 事件根本没派发到那一行，`applyLineCue()` 自然没执行，于是「这行改的状态」跟着一起丢了。

**为什么不能「在 `skipDialogue()` 里补一首曲子」**：跳过点是任意的（第 0 行、第 3 行、倒数第二行），
写死某首曲子等于给每个节点复制一份剧本；同一段对话里若有多行改状态，还会跟自然过完的结果不一致。
状态型 cue 必须是**数据归约**出来的，不是手写的。

**修复后的对照**（同一条收尾路径）：

| 操作 | BGM 结果 |
| --- | --- |
| 打开对话立刻「跳过」 | `ch01Crisis`（新起实例） |
| 自然一句句过完 | `ch01Crisis`（与改动前一致） |
| 危机曲已经起来后再「跳过」 | 同一实例续播，不重播 |
| 「战后醒来」跳过 | 仍回到校园日常（该段首行有状态型 `bgm: 'ch01Dorm'`） |
| 黑屏胁迫段跳过 | BGM 仍落在校园日常（归约取靠后的「闪开」那一行），黑屏被收尾清掉 |

---

## 2. 分类表：谁是状态型，谁是表现型

`src/story/dialogue.ts` 的分类表（**唯一真值**，文档不另维护第二份）：

```ts
export const DIALOGUE_CUE_KINDS = {
  bgm: 'stateful',
  cg: 'expressive',
  fx: 'expressive',
  emotion: 'expressive',
  sfx: 'expressive',
  blackout: 'expressive',
  dark: 'expressive',
  systemNote: 'expressive',
} as const satisfies Readonly<Record<DialogueCueKey, 'stateful' | 'expressive'>>;
```

| cue 字段 | 类别 | 生效时机 | 跳过时 | 典型用法 |
| --- | --- | --- | --- | --- |
| `bgm` | **状态型** | 行显示时立即生效；**收尾时补算被跨过的行** | **补**（必须生效） | 新闻回忆开场切《危机来临》 |
| 未来的目标/检查点（`objective` / `checkpoint`） | **状态型** | 同上，进 `DialogueStateCues` 字段 | **补** | 对话结束时目标从「叫醒郑卿」变「找到手机」 |
| `cg` | 表现型 | 行显示时切全屏 CG | **不补**（否则跳过会闪一张图） | `cg.ch01.news` 黑白新闻画面 |
| `fx` | 表现型 | 行显示时镜头闪白/抖动/故障 | 不补 | 摇醒时的镜头震动 |
| `emotion` / `emotionBy` | 表现型 | 行显示时冒表情气泡 | 不补 | 郑卿「笑」的头顶气泡 |
| `sfx` | 表现型 | 行显示时播一次性音效（`audioDirector.playSfxAt`） | 不补 | 2026-11-20 分支 2「带鼾声配音」的呼噜一声 |
| `blackout` | 表现型 | `true` 压黑世界层（只留角色与特效）、`false` 恢复 | 不补演；**但收尾必须 `setBlackout(false)`** | 黑屏胁迫段「只有周全和小白存在」 |
| `systemNote` | 表现型 | 行显示时把这一行按**系统提示**渲染：不画说话人名字、正文用系统黄（`SpeakerTone: 'system'`） | 不补（跳过就不该凭空冒一行黄字） | 2026-12-03 准备阶段「现实中获取的食物，可以带进梦域空间里使用。只要你能回忆起它们的味道。」 |
| 镜头推拉（不是行字段，属过场表演） | 表现型 | 表演时间线自己驱动 | 不补 | `worldRoot` 缩放（见 `AGENTS.md` §2 第 15 条） |

**怎么自检**：把该 cue 删掉后问「玩家跳过这段，游戏状态会不会卡住/错乱？」会 → 状态型；只是少看一眼 → 表现型。
落地到代码：新增字段后在 `DIALOGUE_CUE_KINDS` 里表态，`satisfies` 会逼你二选一。

**边界例子**：新闻回忆那一行**同时**带 `cg: 'cg.ch01.news'` 和 `bgm: 'ch01Crisis'`。
归约只取 `bgm`，`stateCuesOfLine()` 返回 `{ bgm: 'ch01Crisis' }`——所以跳过时会切曲，但不会补播那张新闻 CG
（这正是 `test/dorm-stateful-cues.test.ts` 里「新闻回忆那一行同时带 cg 和 bgm」那条反向断言守的东西）。
2026-11-20 的黑屏胁迫段同理：`呃……` 那行同时带 `bgm: 'ch01Crisis'` 与 `blackout: true`，
归约只认 `bgm`；黑屏与黑场胁迫演出（`dark`）不被补演，但收尾会无条件恢复/收干净（见 §4.6、§4.7）。

---

## 3. 机制：分类是编译期约束，不是注释

| 符号 | 作用 |
| --- | --- |
| `DialogueCueKey` | 行 cue key 的联合类型：`cg` / `fx` / `bgm` / `emotion` / `portraitEmotion` / `sfx` / `blackout` / `dark` / `getUp` / `systemNote` |
| `DIALOGUE_CUE_KINDS` | 分类表；`satisfies` 强制每个 key 都表态，**漏分类编译失败** |
| `DialogueCueKind` / `StatefulCueKey` / `ExpressiveCueKey` | 从分类表推出来的类型，不手写第二份 |
| `cueKeysOfKind(kind)` | 按类别取 key 列表，供测试/工具使用 |
| `DialogueStateCues` | 状态型 cue 的归约结果；以后加 `objective`/`checkpoint` 往这里加字段 |
| `EMPTY_STATE_CUES` | 空状态常量（冻结对象，避免每行新建） |
| `stateCuesOfLine(line)` | 单行的状态型 cue；只有 `bgm` 时返回 `{ bgm }`，否则 `EMPTY_STATE_CUES` |
| `mergeStateCues(base, next)` | 后者覆盖前者（同一状态多行设置，以更靠后的为准） |
| `reduceStateCues(lines, fromIndex = 0)` | 从 `fromIndex`（含）归约到末尾；越界/`NaN` 安全，纯函数、**幂等** |

**怎么自检**：`grep -n "DIALOGUE_CUE_KINDS" src/story/dialogue.ts` 看新字段是否在表里；
`pnpm typecheck` 不报错就说明分类表是完整的（漏一个 key 会直接编译失败）。

---

## 4. 跳过契约：场景该怎么接线

任何「带台词的节点」都按下面四步接线，`src/scenes/ch01-dorm-scene.ts` 是参考实现：

### 4.1 记下完整台词 + 游标

```ts
private dialogueLines: readonly DialogueLine[] = [];
private stateCueCursor = 0;   // 第一条「状态型 cue 还没生效」的行索引
```

`startDialogue()` 里 `this.dialogueLines = lines; this.stateCueCursor = 0;`。
理由：跳过时玩家从没看过后面的行，但必须知道它们改了什么，所以要留着数据，而不是只留当前行。

### 4.2 显示一行：先状态型，后表现型

`handleDialogueEvents()` 的 line 分支：

```ts
this.applyStateCueAt(event.index, event.line);  // 状态型：应用本行 cue 并推进游标
this.applyLineCue(event.line);                  // 表现型：cg / fx / emotion
```

`applyStateCueAt(index, line)` = `applyStateCues(stateCuesOfLine(line))` + `stateCueCursor = max(cursor, index + 1)`。

### 4.3 收尾：`finishDialogue()` 首行补状态型 cue

```ts
private finishDialogue(): void {
  this.cancelAutoAdvance();
  this.flushStateCues();          // ① 先补状态型 cue
  ...
  const next = this.flow.nodeCompleted();  // ② 再推进节点
  this.handleEvents(next);                 // ③ 节点完成事件可以再切曲，以后者为准
}
```

`flushStateCues()` = `reduceStateCues(this.dialogueLines, this.stateCueCursor)` → 应用 → 游标推到末尾、清空 `dialogueLines`。
所以：

- **跳过与自然过完走同一条收尾**（`skipDialogue()` 只做 `cancelAutoAdvance()` + `finishDialogue()`，别的什么都不做）；
- **幂等**：自然过完时游标已在末尾，归约结果为空，`flushStateCues()` 是空操作；重复调用 `finishDialogue()` 也不会补第二遍；
- **不重复播**：`applyStateCues()` 遇到 `bgmManager.currentBgmId === cues.bgm && bgmManager.currentSound?.isPlaying` 直接返回。

### 4.4 表现型 cue 留在 `applyLineCue()`

`applyLineCue()` 现在只处理 `cg` / `fx` / `emotion` / `sfx` / `blackout` / `dark`，**不含 `bgm`、不含 `bgmManager.play()`**。
`systemNote` 更轻：它不改世界、也不新建图层，只在 `handleDialogueEvents()` 的 line 分支影响**这一句的渲染**
（`speakerToneForLine()` → `system`、`speakerLabelForLine()` → 空名字），所以不经过 `applyLineCue()`；
跳过时自然不会补一行黄字。
跳过时它根本不会被调用，于是 CG/气泡/镜头/音效/黑屏不会补播——这正是想要的。

**怎么自检**：
`test/dorm-stateful-cues.test.ts` 里「寝室场景接线护栏（源码）」那组用例会读 `src/scenes/ch01-dorm-scene.ts` 原文断言：
`applyLineCue()` 不含 `bgmManager.play(` / `line.bgm`；`flushStateCues()` 用的是 `reduceStateCues(...)` 而不是写死曲目；
`finishDialogue()` 里 `flushStateCues()` 出现在 `flow.nodeCompleted()` **之前**；`skipDialogue()` 只调 `finishDialogue()`。
换场景/重构方法名时，这组护栏会第一时间失败——**别删护栏，改断言**。

### 4.5 金殿舞台时间线（`PalacePlayer`）的跳过契约

金殿不是「台词节点」，主干是 `src/story/ch01-palace.ts` 的 `PALACE_BEATS`（`act` 舞台调度 + `say` 台词）。
它按同一套语义分类，但物理位置不同：

| 动作 | 类别 | 跳过时 |
| --- | --- | --- |
| `portrait` / `portraitHide` / `emotion`（表情气泡）/ `texture` / `move` / `camera` / `fx` / `sfx` | 表现型 | 不补播、不补演 |
| `bgm` | 状态型 | 在 **act 拍进入时**立即执行（不挂在某句台词上）；跳过 = `complete` → `finish()` → 进战斗 |

跳过金殿时（`skip()` → `complete` → `finish()`）会 `audioDirector.stopAllLoops()` 再进战斗，
战斗在 `create()` 里 `bgmManager.enterScene()` 重新绑定自己的曲目，所以「跳过」不会把 BGM 留在金殿那一首。

**新增世界状态不要做成 act 里的一次性动作**——act 会被跳过。要么像 `bgm` 一样有归约入口，
要么放在 `finish()` 里（`emotion` 是 2026-11-18 加的表现型动作，正因为它只是「看一眼」，才允许放在 act 里）。

### 4.6 多段剧情 + 选项（战后「从宫殿逃出之后」）

这一段不是「一个节点一段台词」，而是 `intro → 提问分支 ×3 → 收尾段` 的多段结构
（`src/story/ch01-after.ts` + `src/story/inquiry.ts` + `src/ui/story-choice.ts`）。
跳过契约按「段」执行，同一套收尾函数：

| 段 | 结束（自然 / 跳过） | 跳过时补什么 |
| --- | --- | --- |
| `intro` | 回到提问菜单，**不推进节点** | 补该段状态型 cue：`ch01Dorm` |
| `branch` | 回到提问菜单，**不推进节点** | 该段没有状态型 cue；已问记录在**点选项时**就写下了，跳过不会让问题“复活” |
| `closing` | `flushStateCues()` → `setBlackout(false)` → `flow.beginPrep()` → 自由活动（`phase=prep`） | 补 `ch01Dorm`（归约取「闪开」那一行覆盖《危机降临》）；黑屏被清掉；命名段的光雾图层被拆 |

两条机制上的硬约束（`test/dorm-stateful-cues.test.ts` + `test/ch01-after-script.test.ts` 有源码护栏）：

1. **只有 `closing` 能推进节点**：`finishDialogue()` 里先判
   `currentNode === 'after' && afterStage !== 'closing'` → `openInquiryMenu()` 后 return；
   `closing` 播完**不再直接 `nodeCompleted()` 进结束卡**（2026-11-26 新稿停在
   「准备完成之后，在这里跟我对话」；2026-12-03 加稿后本段最后一句是周全的
   「老郑，你等着，我马上就来救你。」，仍属 `closing` 段），而是 `flow.beginPrep()` 交回自由活动。
   2026-12-03（邮件 uid=233）起，玩家走到小白身边按交互也不再直接结束：先播「出发前枢纽」
   （开场句 → 四选项 → 选项 1/2 播完回同一菜单，见 §4.10），只有选最后一项「准备好了。」播完出发句
   才走白闪 → `flow.finishPrep()` → 结束卡。
2. **黑屏是无条件收尾**：`blackout` 是表现型（跳过不补演），但 `finishDialogue()` 无论走哪条路
   都会 `setBlackout(false)`，否则结束卡/下一节会压在黑屏上。黑屏块本身夹在
   `LAYERS.fog`(500) 与 `characters`(1000) 之间——这是「只留角色」的实现，不是隐藏整个场景。

选项 UI 不复用系统菜单：`openStoryChoice()` 是**不可关闭**的模态（分支必须选一个），
选项文案全部来自 `CH01_AFTER_INQUIRY`；场景里不许出现第二份文案。

### 4.7 黑场胁迫演出（`dark`，2026-11-21）

小白压制周全那一段（`CH01_AFTER_CLOSING` 的 `呃……` → `另外，如果拖延太久……`）不是「一句话一个特效」，
而是一套**六拍**的舞台演出：

| 拍 | 台词 | 画面/声音 |
| --- | --- | --- |
| `onset` | 「呃……」+ `blackout: true` | 黑场成立、冷光池、小白逼近到原大 2 倍、低频底噪与心跳起 |
| `grip` | 旁白「无形的大手……」 | 灵能缚索出现、攥紧音、一记震屏、心跳加快 |
| `squeeze` | 「什么……情况……好难受……」 | 光池收暗、周全下沉压扁、血色脉冲 |
| `verdict` | 小白念《灵能族战时管理条例》 | 小白放大到 3 倍、符环扫开、压边收紧、通电音 |
| `crush` | 「哇啊啊啊……停……停下！」 | 冷白闪 + 三下短震 + 周全泛红 + 光晕过载抖动 |
| `release` | 旁白「那无处不在的压迫感骤然消失……」+ `blackout: false` | 白闪、压力解除音、吐气；光池/缚索/压边全部淡出，人**已经趴在地上**喘 |

压迫解除后还有两拍收尾（2026-11-21 用户要求）：

1. 旁白「那无处不在的压迫感骤然消失，你大口喘着粗气，头上冒出细汗。」→ 一行「呼哧……」，
   这一行带 `getUp: true`；
2. `getUp` 行**打完字**自动播 `CH01_GETUP_PERFORMANCE`：趴 → 坐（170ms 交叉淡入）→
   起身 8 帧（小白同步飘回头部中线），然后才轮到小白继续说话。

「压趴下」是 `crush` 拍过 480ms 的延时：`collapseToProne()` 会在玩家脚底原位叠一张
`zhou_prone` 贴图并藏起站立 sprite。三个必须处理的边界：

- **快点到黑暗结束**（480ms 还没到）：`settlePronePose()` 先补建趴姿再开始喘；
- **跳过 / 收尾**：`finishDialogue()` → `clearPronePose()` 取消延时器、销毁贴图、恢复站立；
- **场景 shutdown / 重开**：`resetState()` / `onShutdown()` 同样清延时器与贴图。
- **小白落点**：压迫解除时人已经趴下，小白不能回「站立头高」悬在半空——`DarkPressureRig`
  的 `releaseSpot` 把她落到「趴着的头」右侧（脚底 +100 / 抬高 78），起身时再由
  `float-actor` 随他飘回站立头高。收尾顺序必须是 `clearPronePose()` → `setBlackout(false)`，
  否则收尾时趴姿已清、落点判断却还看得见 prone，她会被留在低位。
- **预览对齐**：`phase=dark` 要把小白摆到正式流程此刻的位置（站立头高、主角右侧约 3 格），
  否则她停在手机/书桌处，收尾会从画面顶部飞下来压过周全的头（用户实测反馈）。
  坐标只从 `prepXiaobaiSpot()`（`src/story/ch01-performance.ts`）取，与 `prep` 的构图同一个真值，
  入参用 `prepXiaobaiAnchor()`（`CH01_SIT_TILE` 中心），**不要用玩家当前位置**（2026-11-29：那样读档会让小白
  跟着玩家走）。预览与正式流程/读档各写一份像素（旧代码是 `xiaobai.x + 65`）就是 2026-11-28 那次不一致的来源。

分工（改数值只动前两个文件）：

- **剧本**：`src/story/ch01-after.ts` 只写 `dark: '<拍>'`；
- **数值表**：`src/story/ch01-dark-scene.ts` 的 `DARK_BEATS`（暗角、夹紧、小白倍数、缚索、bpm、底噪、下沉）；
- **表现层**：`src/ui/dark-pressure.ts` 的 `DarkPressureRig`（冷光池/光晕/缚索/压边/心跳/音效）。

契约：

1. **表现型**：跳过不补演。但「已经起来的压迫演出」必须收干净——
   `finishDialogue()` → `setBlackout(false)` → `releaseDarkPressure()`；
   `resetState()` / `onShutdown()` 还要 `dark.destroy()`（循环音、心跳定时器、tween、角色构图）。
2. **黑场里不要用黑色做「压边/暗角」**：世界层已经是黑的，黑色压在黑色上等于没画。
   这一段用**亮的冷光软边**（线性渐变贴图）+ 光池收暗来表达「画面被夹住」（v1 黑边实测完全看不见）。
3. **小白放大只取整数倍**（基准 0.45 → 2×/3×），像素图非整数倍会抖。
4. **不碰 `cameras.main.zoom`**；震屏只走 `cameras.main.shake`，否则 Compose 对话框会被一起放大。
5. **心跳不要按单记排**：`ch01_dark_heartbeat.mp3` 是「一组两记」，按 `120000/bpm` 排组、
   用 `rate` 把组内间距拉到位；按 `60000/bpm` 排会叠三层、听起来像心律不齐。
6. **reduced**：光池/缚索/压边/放大照做但瞬间到位，震屏、心跳脉冲、粒子、符环扫开全部跳过。
7. **趴姿是临时层，不是 PlayerActor 的姿态**：`zhou_prone` 单独一张图叠在脚底，
   起身时由 `setSitting(true)` 接管；任何收尾路径都必须 `clearPronePose()`，
   并且要**取消压趴的延时器**——否则快进到黑暗结束后，它会在结束卡背后补建一个趴着的人。

舞台预览：`?stage=scene.ch01.dorm&phase=dark`（从 `呃……` 那一拍直接开始）。
护栏：`test/ch01-dark-scene.test.ts`（强度单调、release 归零、六拍顺序、起点行）、
`test/dorm-stateful-cues.test.ts`（分类表）、`.evidence/tools/after-2026-11-21/verify-dark-scene.mjs`（实机 A–E）。

### 4.8 命名段「光雾运算」（`naming*`，2026-11-26）

`CH01_AFTER_HANDOFF`（三个条件 → 定名）里小白给自己算名字那一段，三拍全是**表现型**行 cue：

| 行 | cue | 画面 |
| --- | --- | --- |
| 小白：「小白……」 | `fx: 'naming'` | 头顶光雾起、符号环由淡到亮 |
| 旁白：「银白色的光雾瞬间……」 | `sfx: xiaobaiCompute` | 光雾数据流音 |
| 小白：「……处于可容忍阈值内。」 | `fx: 'naming-collapse'` | 符号被吸向中心、扭曲坍塌 |
| 旁白：「光雾平息。」 | `fx: 'naming-settle'` | 雾散、光晕收回 |
| 小白：「代号更新确认。」 | `fx: 'rename'` | 说话人名字白光划过 + 马赛克渐变（白色小精灵 → 小白） |

- 表现层 `src/ui/naming-fx.ts`：canvas 径向渐变雾团（ADD）+ Georgia 数学符号环 + 光晕，
  27 个 GameObject（`FX_MAX_OBJECTS` 40 以内）；`reduced` 下只留静态构图。
- **不要用整屏 CG**：2026-11-26 第一版给这段做了整屏命名 CG，把房间/光照/角色比例全换掉，
  用户当场回滚；这一段的主角只是寝室里一只 43px 的小精灵，特效必须围着她头顶做。
- 清理契约：`finishDialogue()` / `skipDialogue()`（走同一个收尾）/ `clearDialoguePanel()` / SHUTDOWN
  都 `namingFx?.destroy()`；跳过时三拍都不补播（表现型），但**已经建出来的图层必须拆干净**。
- 冷风那一拍（「一阵冷风从脖颈吹过」）是 `fx: 'chill'` + `coldWind`：冷蓝闪 + 轻震 +
  冷色暗角脉冲（只闪 320ms 的白光在实机上几乎看不出来）。
- 舞台预览：`?stage=scene.ch01.dorm&phase=naming`（从「行吧。不过，你得答应我三个条件。」开始）。
- 护栏：`test/ch01-after-script.test.ts`（三拍顺序 / 音效挂点 / 显示名切换）、
  `.evidence/scripts/verify-naming-2026-11-26.mjs`（逐拍截图 + prep 交互 + 结束卡）、
  `.evidence/scripts/verify-naming-flow-2026-11-26.mjs`（正式 after 流程 / 跳过 / reduced）。

### 4.9 醒来 CG 的停帧门（`cg: wake`，2026-12-03）

战后 `CH01_AFTER_INTRO` 首行是「你从地板上坐起来，身上全是冷汗。」+ `cg: wake`。
用户 2026-12-03 的要求：「这句台词前面还有个CG画面，停留很短暂。把那张画面镜像。并且直到用户点击才继续。」

它**不是一个 cue**，而是「什么时候允许演坐起」的一道门。判定唯一真值在
`src/story/ch01-wake-cg.ts` 的 `reduceWakeCgHold(phase, event)`：

| 当前状态 | 事件 | 效果 | 场景做什么 |
| --- | --- | --- | --- |
| `pending`（战后进场，首句还在打字） | `first-line-typed` | `arm` | 只武装：`cancelAutoAdvance()` + `return`，**CG 保持显示、不推进台词** |
| `pending` | `advance` | `none` | 这一下点击只是「补全本页」 |
| `holding`（首句已打完，CG 停着） | `advance` | `perform` | 消费标记 → `startWakePerformance()`（收 CG + 坐起），**不**先 `requestAdvance()` |
| `pending` / `holding` | `skip` | `release` | 清标记、`cg.hide()`、`player.setSitting(false)`，再走 `finishDialogue()` 后续 |
| `idle` | 任意 | `none` | 普通对话行为 |

四条硬约束：

1. **「打字完成」分支里不许直接 `startWakePerformance()`**：表演第一件事就是 `suppressWakeCg = true; cg.hide()`，
   CG 会退回到「只停留打字那一下」——那正是用户报的「很短暂」。
2. **自动播放 / `prefers-reduced-motion` 都不能绕过**：`scheduleAutoAdvance()` 在 `holding` 时早退
   （放在 `settings.autoAdvance` 判定之前，所以中途点「自动」也顶不掉停帧）；reduced 只影响表演时长。
3. **跳过必须 `release`**：不能留一张 CG 挂在提问菜单/结束卡背后，也不能让已经「站起来」的人继续坐着。
4. **场景实例复用**：`resetState()` 用 `initialWakeCgHold(this.isWakeStart())` 重置，SHUTDOWN 回到 `idle`；
   旧的一次性布尔 `wakePerformancePending`（把「停帧」和「演过没」混在一起）已删除，不要再复活。

停帧门只看「首行 + 最后一页」：`event.index === 0 && event.pageIndex === event.pageCount - 1`，
所以首句若被分页，也要等最后一页打完才武装。预览 `phase=dark` / `phase=naming` 从切片中间进，
`isWakeStart()` 为 false，天然是 `idle`。

护栏 `test/dorm-wake-cg-hold.test.ts`（判定表逐条 + 源码接线：打字分支只 arm、点击分支先消费标记、
自动播放早退、跳过 release、reset/SHUTDOWN 复位）；取证
`.evidence/scripts/verify-wake-cg-hold-2026-12-03.mjs`（1s / 5s 不点击对照 + 点击后坐起 + 跳过）。

醒来 CG 本身按同一封邮件**水平镜像**过（原图郑卿睡在画面左侧上铺，寝室地图里他的床在右侧）：
`public/assets/img/cg/ch01/wake.webp`（1080×1920，WebP q88）与 `assets-src/cg/ch01/wake-source.jpg`
（无损 PNG）都原地翻转，登记见 `docs/ASSET-CREDITS.md` §11.6。

### 4.10 准备阶段「出发前枢纽」（多段剧本，2026-12-03 邮件 uid=233）

prep 里跟小白开口不是「一句台词 → 结束卡」，而是
`opening → 四选项菜单 → 分支 → 回菜单 → 出发句` 的多段结构
（剧本 `src/story/ch01-prep.ts`、状态机 `src/story/prep-hub.ts`、UI `openStoryChoice`）。
跳过契约按「段」执行，收尾只有一个入口 `finishPrepScript(stage)`：

| 段 | 结束（自然 / 跳过） | 跳过时补什么 |
| --- | --- | --- |
| `opening`（`prepScript='opening'`） | 回四选项菜单，**不推进流程** | 该段没有状态型 cue |
| `branch`（选项 1/2） | 回**同一个**菜单（`prepHubAfterBranch`），**不推进流程** | 没有状态型 cue；零食变体在**播之前**就按背包定好，跳过不会换成另一句 |
| `roam`（选项 3「我再去准备一下。」） | **没有台词段**：`picker` 返回 `resumesRoam: true` + 空台词 + `stage:'roam'`，场景只关窗、`syncControls()` 还控制权 | 无段可跳过；不碰 `flow`，不调 `startDialogue()` |
| `ready`（选项 4） | `flushStateCues()` → 白闪 → `flow.finishPrep()` → 正式流程直接进御膳房（预览才结束卡） | 没有状态型 cue |

四条硬约束：

1. **只有「准备好了。」能推进**：`finishDialogue()` 里先判 `prepScript !== null` → `finishPrepScript(stage)` 后 `return`，
   不能掉进 `flow.nodeCompleted()`；菜单内容永远是四项（`prepHubMenuItems()` 不接收 state，问过不消失——
   **别复用 `inquiryMenuItems()` 的「问过就删」语义**；「准备好了。」必须留在最后）。
2. **每次只推进一次**：`pickPrepChoice()` 只在 `menu` 阶段返回下一步，其余阶段返回 `null`，
   连点/重复回调不会推进第二次；不认识的 id 只在仍处于 `menu` 时重开菜单。
3. **选项状态不进存档**：prep 可存档（写 `flags.prep` / 检查点 `dorm.after`），但读档时
   `resetState()` 会复位 `prepHub` / `prepScript`，菜单从四选项重来；菜单开着时不算「对话中」，但也不会写选项。
4. **系统提示行是表现型**：`systemNote` 只影响这一句的渲染（不画名字、正文 `TONE_TEXT_COLOR.system` 金色黄），
   不经过 `applyLineCue()`、不建图层；跳过时不会补一行黄字。

UI 是 `openStoryChoice()`（不可关闭、按钮不编号、0.22 遮罩），与 after 段的提问菜单**同一套控件、不同语义**；
选项菜单也是模态：开着时 `update()` 早退、`interact()` 被挡，prep 是自由活动阶段，这条必须成立。

护栏 `test/ch01-prep-hub.test.ts`；取证 `.evidence/scripts/verify-prep-hub-2026-12-03.mjs`。

---

## 5. 新 cue 接入检查清单

新增一个行 cue 字段（或给状态型加一类），按顺序过这四项：

1. **它是哪一类？** 在 `src/story/dialogue.ts` 的 `DialogueCueKey` 加 key，并在 `DIALOGUE_CUE_KINDS` 里表态。
   *自检*：`pnpm typecheck`——漏表态编译失败。
2. **状态型的话，进 `DialogueStateCues` 了吗？** `stateCuesOfLine()` 要能取出来，`mergeStateCues()` 里写明覆盖语义；
   场景 `applyStateCues()` 要真的执行它。
   *自检*：`reduceStateCues([{...新字段}], 0)` 单测返回期望对象。
3. **跳过路径生效吗？** 该 cue 的生效**不能**依赖行显示回调。
   *自检*：写「每个 lineIndex 都当跳过点」的一致性测试（见 §6 模板），断言与自然过完一致。
4. **表现型的话，反向断言它不会补播**。
   *自检*：`reduceStateCues()` 对只有该 cue 的台词必须返回 `EMPTY_STATE_CUES`。

再补一条**源码护栏**（属于第 4 节接线的一部分）：状态型 cue 的执行只能在归约入口，
表现型方法里不许出现它——护栏示例见 `test/dorm-stateful-cues.test.ts` 的 `bodyOf()` + `expect(...).not.toContain(...)`。

---

## 6. 「每个跳过点」测试模板

不要只测「跳过第 0 行」一个点。跳过可能发生在任意位置——从第 0 行到「最后一行之后」都算，
正确写法是**遍历所有 `lineIndex`**，与自然过完的结果比对：

```ts
/** 模拟「演到第 skipAt 行之前就点跳过」时，最终生效的状态。 */
function stateAfterSkipping(lines: readonly DialogueLine[], skipAt: number): DialogueStateCues {
  let state = EMPTY_STATE_CUES;
  for (let index = 0; index < Math.min(skipAt, lines.length); index += 1) {
    state = mergeStateCues(state, stateCuesOfLine(lines[index] as DialogueLine));
  }
  return mergeStateCues(state, reduceStateCues(lines, skipAt));
}

for (let skipAt = 0; skipAt <= lines.length; skipAt += 1) {
  expect(stateAfterSkipping(lines, skipAt), `第 ${skipAt} 行跳过`).toEqual(reduceStateCues(lines, 0));
}
```

寝室现在这段测试的真实断言（`CH01_NODES` 里所有带台词的节点都过一遍）：

- 逐行跳过 → 最终状态恒等于自然过完；
- 「叫醒郑卿」`skipAt = 0`（刚打开就跳过）→ 必得 `ch01Crisis`；
- 战后多段剧本：`intro` / 三个分支 / `finale` 每段都单独做「任意跳过点」一致性；
  `finale` 自然过完与任意跳过点都落在 `ch01Dorm`（「闪开」那行覆盖《危机降临》）；
- 只有 `cg`/`emotion`/`fx`/`sfx`/`blackout` 的台词 → 归约为空（鼾声行、纯黑屏行都断言过）。

---

## 7. 反例警示

| 反例 | 为什么错 | 改法 |
| --- | --- | --- |
| 在 `skipDialogue()` 里 `bgmManager.play('ch01Crisis')` | 跳过点任意，硬写只覆盖一种情况；换节点复用就错；还会绕开节点完成事件的覆盖顺序 | 归约（`reduceStateCues` + `flushStateCues`），场景不出现曲目字面量 |
| 把 `bgm` 写回 `applyLineCue()` | 这就是本次 bug：只在「行被看见」时生效 | 状态型走 `applyStateCueAt()` / `flushStateCues()` |
| 「反正节点完成事件会切曲，对话里不用管」 | 自然过完时 BGM 必须在**行显示时**就切（玩家要听见气氛变化），只有跳过才靠收尾补 | 行显示时生效 + 收尾补算，两条路都要有 |
| 跳过时把 CG/气泡也补一遍 | 跳过会闪一张 CG、冒一个没人说话的表情气泡 | 表现型只挂在行显示上，跳过不补 |
| 给 `flushStateCues()` 里加 `this.stateCueCursor = 0` 重置 | 会让「收尾补算」变成死循环式重播 | 归约后把游标推到 `lines.length`，再清空 `dialogueLines` |

**未接线的场景**：目前只有 `Ch01DormScene` 接了这套机制（也只有它的台词带 `bgm`，
且 `bgm` 现在分布在 `src/story/ch01-dorm.ts` 的新闻回忆与 `src/story/ch01-after.ts` 的三处切换）。
`src/scenes/ch01-kitchen-scene.ts` 用 `DialoguePlayer` 但没有任何行 cue；**哪天要给御膳房加 `line.bgm` / `line.cg`，
必须照第 4 节把 `dialogueLines` / `stateCueCursor` / `applyStateCueAt()` / `flushStateCues()` 一起接上**，
否则同一个 bug 会在御膳房重演（`AGENTS.md` §2 第 17 条）。

---

## 8. 相关文件与命令

| 文件 | 内容 |
| --- | --- |
| `src/story/dialogue.ts` | `DIALOGUE_CUE_KINDS` 分类表、`DialogueStateCues`、`reduceStateCues` / `stateCuesOfLine` / `mergeStateCues` / `cueKeysOfKind` |
| `src/scenes/ch01-dorm-scene.ts` | `dialogueLines` / `stateCueCursor`、`applyStateCueAt()`、`flushStateCues()`、`applyStateCues()`、`finishDialogue()`、`skipDialogue()` |
| `src/story/ch01-dorm.ts` | 寝室台词与 cue 的数据真值（`bgm`：新闻回忆那一行）；`after` 节点只放战后第一段 |
| `test/dorm-stateful-cues.test.ts` | 归约单测 + 每个跳过点一致性 + 表现型反向断言 + 场景源码护栏 |
| `src/story/ch01-after.ts` | 战后多段剧本（intro / 三分支 / 收尾 / 衔接）与全部行 cue |
| `src/story/inquiry.ts` | 「可反复提问 → 问完收尾」的纯状态机（问过的从菜单移除） |
| `src/ui/story-choice.ts` | 可复用的剧情选项模态（不可关闭，只回调 `onPick`） |
| `test/ch01-after-script.test.ts` | 剧本逐字镜像 + BGM/气泡/鼾声/黑屏 cue + 场景接线护栏 |
| `docs/AUDIO-BGM.md` §5 | BGM cue 与场景绑定/改绑的分工 |
| `AGENTS.md` §2 第 17 条 | 硬规则：状态型 cue 不得挂在单行台词显示上 |

```bash
pnpm test dorm-stateful-cues.test.ts   # 只跑这组护栏
pnpm check                             # typecheck + vitest + assets:check + assets:pass
```
