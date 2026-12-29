# 第一章验收总记录（第一节《寝室》起，含御膳房 / 战斗 / 探索攻击 / 教学与邮箱反馈）

> 说明（2026-12-22 文档整理）：本文档最初是 2026-10-25 的第一章第一节验收记录，后续各节（§7.1 御膳房、战斗系统、A/B/C 系列 UI 任务、邮件反馈、§64/§65 探索攻击与恢复键等）都追加在这里，是**只追加的验收档案**；最新状态请配合 `docs/INDEX.md` 与 `src/` 阅读。

- 日期：2026-10-25
- 范围：开幕之后的第一章第一节——寝室单房间探索、小白登场、首次梦域、1v1 剧情战（必败）、战后「从宫殿逃出之后」（三分支提问 + 黑屏胁迫）、结束卡。
- 文案真值：`src/story/ch01-dorm.ts`（御膳房见 `ch01-kitchen*.ts`，金殿见 `ch01-palace.ts`）
- 流程真值：`src/story/ch01-flow.ts`
- 地图：`src/map/rooms/ch01-dorm.ts`（11×15，单房间，无地毯）
- 战斗：`src/battle/data/ch01-first.ts`、`src/battle/data/ch01-kitchen.ts`、`src/battle/core/battle.ts`、`src/battle/codex.ts`（v3.3 十一点位四三四/真实网格坐标判定/无转向行动/多怪/技能窗/图鉴/闪避/血条动画/纯地面；规则见 `docs/DESIGN-BATTLE.md`）

## 1. 构建与自动检查

| 项 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm test` | 通过，115 tests / 13 files |
| `pnpm assets:check` | 通过，41 key / 41 url，无重复、无缺失、无未引用警告 |
| `pnpm build` | 通过；JS 1,767.33 kB / gzip 486.71 kB |
| `pnpm android:debug` | 本次未跑（按 AGENTS 默认不启动 Android 模拟器） |

新增单测：

- `dialogue-player`：逐字、补全、推进、最后确认、空行、Unicode。
- `ch01-flow`：手机在郑卿之前只提示、郑卿→手机→梦→战斗、战败返回、预览 phase、可选交互。
- `map-room`：11×15 行宽、唯一出生点、家具碰撞、交互点可达、BFS。
- `map-collision`：撞墙、滑墙、拐角不切、中央地板可走。
- `battle-*`：11 点位四三四/20 条相邻边/命中集合、等距网格布局、容量 11、背袭全表、跑条序列、平减防御/背袭穿防、AI 执行时重选/不空放/追击、**站桩怪防僵局（空等一拍后必须挪步，三种战斗「只防御必须能分出胜负」）**、闪避公式/位移/无空位/AoE、`pendingMove`/落点、第一场教程对话/首次攻击灰/首移首防、第一场协议必败、第二场双怪可胜、布局安全区、多怪随机点位、双怪平衡、**敌人初始站位只在中间七点**（`test/battle-placement-middle-seven.test.ts`）、战斗素材尺寸、小白图鉴（`test/ch01-first-battle-talk.test.ts`、`test/battle-antistall.test.ts`、`test/battle-pending/codex.test.ts` 等）。
- `render-layers`：原生层顺序、角色脚底排序、UI_ROOT_DEPTH 高于所有原生层、chapter key 分组与 bundle 登记一致。

## 2. 正常流程验收（Web，390×844）

1. 标题 → 开始游戏 → 开幕第一句；点右上角「跳过」。
2. 进入第一章第一节：章节卡 → 寝室 → 目标「叫醒郑卿」。
3. 移动：WASD/摇杆；撞床/柜/墙被挡；在床、柜、桌、窗、风扇、门附近出现 `[E]` 提示。
4. 郑卿：12 句对话；逐字，**点屏幕任意位置**补全/推进（面板上没有按钮；右上角「跳过」按钮区除外，点它不会误推进）；右上角「跳过」直接结束整段对话；结束后目标变「找到手机」。
   - 面板固定 300 高、字号 34；**一句放得下 5 行 × 约 14 字 ≈ 68 字**，超出由 `DialoguePlayer` 按标点分页，点一下翻下一页（页内先补全再翻页）。
5. 手机：小白登场（白色兜帽精灵），说明沉睡症/意识能量/因泰里；目标变「听听这个外星小东西怎么说」。
6. 问清因泰里：周全「意识能量？萃取？什么玩意儿？」→ 小白解释人类意识具备能量、这个沉睡个体的意识能量正被窃取 →「是谁干的？」→「因泰里文明。」→「因……泰里？什么意思。」→「……难以解释。我带你看看，就理解了。」→ 旁白「它伸手一指，你的眼前闪过一道白光。你试图尖叫出声，却感到一阵头晕目眩。」→ 周全「什么……情况……」。随后白闪 → 梦域金殿战斗。
7. 战斗（v3.1）：
   - 11 个点位合法（四三四：上 4 / 中 3 / 下 4），但场上不常显点位圈；矿工居中、周全默认在左；双方跑条（矿工 SPD 20 > 周全 14），怪物先手。
   - 没有「解」：攻击按钮禁用（文字仍是「攻击」），不弹技能窗，只能移动/防御。
   - 怪物没有单独的转向行动；场上不画意图/常驻名牌/朝向/受击格；攻击命中后才出伤害数字；当前选中敌人脚下有闪烁绿圈、头顶有名字/血条。
   - 第 4 次怪物行动后「清除协议」强制战败，出现「剧情战 · 战败」；HP 0 也战败。
   - 「醒来」→ 寝室，目标「听小白说完」。进场景时周全坐在地上、小白浮在他右膝旁；
     第一句旁白打完 → **CG 停住，等玩家点击**（2026-12-03 用户要求；`src/story/ch01-wake-cg.ts` 的停帧门，
     等价于 `phase=after` 直接进场景先看到那张醒来 CG，5 秒不点也还在）→ 玩家点一下才 **起身**：
     `zhou_stand_up` 8 帧（520ms），**同一刻**小白同步飘到
     与周全头部齐平（头部可见轮廓的中线，约脚底上方 190px），起身站直的同时它正好停住；
     reduced-motion 下两者一起减半到 260ms（位置变化不是装饰，不省略），但**仍然要点击才起身**。
   - 战后这一段按 2026-11-20 新稿重写（`src/story/ch01-after.ts`）：醒来与编号之争 → 提问菜单
     （「1. 郑卿怎么了？」「2. 刚才是怎么回事？」「3. 你是谁？」，任意顺序、问过移除）→ 三个问完后只剩
     「你想让我做什么。」→ 收尾段（BGM 校园日常 → 黑屏《危机降临》→ 闪开回到校园日常）→ 衔接段（三个条件与定名，2026-11-26 新稿）。
   - 衔接段：周全提三个条件（名字 / 别再整我 / 叫小白）→ 冷风一拍（冷蓝闪 + 冷色暗角脉冲 + 风声）→
     小白头顶起**光雾运算**（雾团翻涌 + 数学符号环凝聚 → 扭曲坍塌 → 平息）→ 显示名在「代号更新确认」处
     从「白色小精灵」切成「小白」→「好耶！」星火 + 开心气泡。
   - 命名演完**不进结束卡**：回到自由活动，目标「准备好后，跟小白对话」；走到小白身边按交互 → 白闪 → 结束卡。
     这一段（`phase=prep`）**可以存档**：写 `flags.prep`、检查点 `dorm.after`，读档直接回到准备阶段。
   - 准备阶段站在**郑卿床边**也有一处可重复交互（2026-12-03 邮件 uid=232）：提示「看看郑卿」，
     3 句短句（旁白描述他睡得很沉 + 周全「睡得可真香啊。」「老郑，再睡一会儿吧。我很快就回来。」）；
     看完控制权还回来、站原地再按一次能再看。它**不是流程节点**，不推进目标、不动存档，
     也不能抢床/桌「翻找」与小白「跟小白对话」的提示；探索阶段的「叫醒郑卿」节点保持不变。
   - 准备阶段跟小白开口是多段剧本（2026-12-03 邮件 uid=233，`src/story/ch01-prep.ts` + `prep-hub.ts`）：
     小白先问「你可以先准备一下，准备好了就开始任务。」→ 四个选项（按钮**不写编号**）：
     「我可以做什么准备？」「郑卿现在怎么样了？」「我再去准备一下。」「准备好了。」。
     选项 1/2 播完**回到同一个四选项菜单**（选项**始终都在**，不是 after 段那张「问过就消失」的提问清单）；
     选项 3（2026-12-05 用户要求）**不播任何台词**：点完菜单关掉、控制权还回来，继续自由活动（目标不变），
     想出发就再走回小白身边开口；只有选项 4 播完才白闪 →
     **正式流程直接进第二节《御膳房》（不弹结束卡，2026-12-05 邮件 uid=238）；预览流程仍弹原结束卡**。
     选项 1 的「还好留了点零食…… / 我记得宿舍里有些零食……去找找吧……」
     按背包里辣条 / 小馒头 / 方便面粉包三样**二选一**（同一条台词的两个变体，不会两段都播）；
     末尾黄色系统行「现实中获取的食物，可以带进梦域空间里使用。只要你能回忆起它们的味道。」
     不显示「系统」二字、正文金色黄（`systemNote` 表现型行 cue）。选项 2 的郑卿梦话
     「……呼噜噜……朕……好香……呼噜噜……」挂**睡着的郑卿**立绘（`portraitEmotion: 'sleeping'`），
     旁白收脸、「……」那句小白照常上脸。选项状态**不写存档**（读档回来从四选项重来）。
   - 「小白……」到「但……」三句用「思索/运算中」差分立绘（眉心轻蹙、眼神偏上、脸侧两道数据光纹）。
   - 三处愤怒气泡（「他有名字！他叫郑卿！」「你让我杀人？！那不可能！」「警告不听还是要整我是吧？！」）；
     分支 2 的鼾声旁白真出呼噜声。
8. 收尾：正式流程白闪后直接进第二节《御膳房》，**不弹「第一节完成」结束卡**；
   预览（`preview === true`）仍弹原卡（第一节 · 寝室 / 「进入第二节 · 御膳房」「重看本节」「返回标题」）。
   检查点 `ch01.complete` 在切场前写，标题「继续游戏」直达御膳房。
9. 返回键：弹「返回标题？」确认；取消可继续。

## 3. 舞台预览

```text
/?stage=scene.ch01.dorm&phase=opening|explore|after|dark|naming|complete&hud=0
/?stage=scene.ch01.dorm&phase=explore&debug=1&hud=0
/?stage=battle.ch01.first&phase=opening|mid|defeat&hud=0
/?stage=battle.ch01.kitchen&phase=opening|mid|victory|defeat&hud=0
```

- `phase=explore` 跳过章节卡与开场对话，直接自由探索。
- `phase=after` 从战后「从宫殿逃出之后」第一段（醒来与编号之争）开始；`phase=dark` 从黑场胁迫那一拍开始；
  `phase=naming` 从「行吧。不过，你得答应我三个条件。」开始（光雾运算 + 定名）；`phase=complete` 直接结束卡。
- `battle.ch01.first&phase=defeat` 直接显示剧情战败覆盖层；预览显示「重开战斗 / 返回标题」。
- `battle.ch01.first` 的 `victory` 会回退 `mid`（那场不能赢）；`battle.ch01.kitchen` 的 `victory` 是真胜利卡。
- 八向：`&skip=1&facing=up|upRight|right|downRight|down|downLeft|left|upLeft`（`phase=mid` 会模拟回合、怪物可能转向）。
- DEV：`__avmBattle()` 读当前战斗状态（party/enemies/intents/pendingMove/knownEnemies/order/seq/enemyActions/HP/slot/facing/selectedTargetId）。
- 未知 phase 回退 opening 并 `console.warn`，不白屏。
- 预览模式不写存档/进度；同 seed 同画面（seed 只影响金殿尘埃/光点）。

### 3.5 战斗 v3.1 补充验收（2026-11-22）

- 十一点位四三四：上排 4（`upperFarLeft`/`upperLeft`/`upperRight`/`upperFarRight`）、中排 3（`left`/`center`/`right`）、下排 4；按等距六边形网格布置，判定用**真实网格坐标**（正面 ≤60°、背面 ≥120°）；四角只有 2 个邻点；中心空出后玩家可一步走进去；一个点位同时只站一个单位。容量 11。
- 闪避：玩家 1（约 1.5%）、御厨 2（约 2.9%）；有相邻空位并判定成功时闪到空位免伤，AoE 也能闪；无空位直接命中；图鉴/HUD 显示闪避点。
- 受击血条：选中敌人血条从旧值动画下降；玩家受击头顶临时血条下降后隐藏；御膳房战场为纯地面无墙。
- 战场不常显地面圈/文字：意图行、常驻敌人名字/HP/血条、点位方位、背袭楔形、朝向三角、AOE 红圈/文字、目标白圈、静态点位环/中心红环/敌人红环全部删除；地面圈只在普通移动/落点选择出现，选目标阶段另有可选黄圈/选中绿圈/非法红圈；选中目标头顶名字/血条是唯一例外。
- 顶部 rail 恒 64：只有「行动表」+ 头像 chip + 当前行动者白描边 + 清除协议倒计时；不再有 SPD 量条/意图行/名牌。
- 目标选择：先点「攻击」选技能，再点敌人身体选目标（未选中时不画圈/名字/HP、不自动预选），顶部红字「请选择攻击目标」；可选相邻目标脚下黄圈闪烁，选中有效目标后攻击键变红色发光「确认攻击」，点它发动，移动键「取消」退出；**选中目标脚下绿圈 + 头顶名字/血条**；点距离不够的非法目标，红圈闪 3 次 + 顶部闪「距离不够」后消失、不选中；未知怪提示不显示预计伤害，已知怪才显示；落点选择红字「请选择移动位置」。
- 非背袭命中进入 `pendingMove`：保持玩家 active、gauge 不归零；攻击/防御/换目标禁用，移动键变「留在原地」，点亮当前点 + 目标相邻空位；选点后 `post-move` 才归零/进入下一动；背袭不进入。
- 防御是平减：`max(1, round(atk×power×背袭 − 防御×(背袭?1−穿防:1)))`，防御动作最后 ×0.5；解离突刺背袭穿防 0.5。
- 御膳房双怪：御厨·幻影（中心、stationary、HP40/ATK10/DEF3/SPD12）+ 帮厨·幻影（右上、chaser、HP24/ATK7/DEF2/SPD10）；只杀一只不结束，全灭才胜利。
- **站桩怪不能无限僵局**：玩家站在御厨·幻影够不着的点位一直防御时，它最多空等一拍（日志「靠不近你，按住阵脚」），之后每一动都会朝玩家挪步，直到能出手；不会出现「每一动都按住阵脚、战斗永远不推进」。实机取证 `.evidence/scripts/verify-antistall-2026-11-29.mjs`，纯逻辑护栏 `test/battle-antistall.test.ts`。
- 图鉴：底部 HP 行右侧「小白」按钮；未命中 `？？？`，命中一次解锁 HP/攻击/防御/速度/技能；预览命中只更新内存不写盘；跨战斗/会话持久。
- 平衡目标：4–6 次玩家行动胜利，胜利 HP ≥20（`test/battle-balance.test.ts`）。
- 多怪沙盒：`?stage=battle.sandbox.multi&phase=opening|mid&hud=0`；3 只厨怪**只在中间七个点位内**随机（`enemySpawn: 'middle-seven'`，同 seed 可复现）、追击/堵路/目标切换/落点选择。
- 遭遇战敌人初始站位（2026-12-05 邮件 240）：`?stage=battle.ch01.kitchen&phase=mid&hud=0&seed=N` 换 seed 站位不同、四角永不出现；`__avmBattle().enemies[].slot` 必须全在中间七点。
- `__avmBattle()` 断言 `party/enemies/intents/pendingMove/knownEnemies/order/gauges/selectedTargetId`；不要靠截图猜回合/目标。
- 旧的「六站位/量条/意图/名牌」截图是 v2/v3.0 历史图；v3.1 实机截图需按 `battle.ch01.kitchen&phase=mid`、`skip=1` 与图鉴重拍（放 `.evidence/`，文档成品图才进 `docs/images/`）。

## 4. 视口与截图

| 图 | 说明 |
| --- | --- |
| [寝室 390×844](images/ch01-dorm-390x844.png) | 探索、目标条、摇杆、交互按钮 |
| [对话 390×844](images/ch01-dialogue-390x844.png) | 逐字对话、说话人、继续 |
| [CG 390×844](images/ch01-cg-phone-390x844.png) | 手机白光 CG；UI 在 CG 之上 |
| [行走 390×844](images/ch01-walk-390x844.png) | 行走中段；上身与静态图同宽 |
| [八方向](images/ch01-directions-8.png) | 四个斜向改为 direct 逐张生成 |
| [正北返工前后](images/ch01-q-up-orientation-fix.png) | `back` 截帧 16→18、行走视频按「正背面锁定」重出；见 `ASSET-CREDITS.md` 11.3.3 |
| [朝上站立 390×844](images/ch01-q-up-ingame-390x844.png) | 实机正背面：两肩对称、头部左右露耳一致 |
| [角色 90% 缩放](images/ch01-q-player-scale-90.png) | `spriteScale 0.682 → 0.6138`、`headOffset 258 → 232`；对比图左 0.682 / 右 0.6138 |
| [开局坐姿](images/ch01-sitting-390x844.png) | 周全坐在书桌前；先放呼噜声、不播 BGM |
| [心情气泡](images/ch01-emotion-390x844.png) | 表情气泡在头顶，然后才开始打字 |
| [战斗 v2 390×844](images/ch01-battle-v2-390x844.png) | **v2 历史图**：六站位、跑条、意图、攻击禁用；v3.1 需重拍 |
| [背袭 390×844](images/ch01-battle-backstab-390x844.png) | **v2 历史图**：御膳房背后站位、攻击预览 24 |
| [解离突刺 390×844](images/ch01-battle-kitchen-390x844.png) | **v2 历史图**：御膳房舞台、命中（-16）、光刃补全 |
| [命名段光雾 390×844](images/ch01-naming-fog-390x844.png) | 小白头顶光雾运算（数学符号环），2026-11-26 |
| [准备阶段 390×844](images/ch01-naming-prep-390x844.png) | 命名完的自由活动：「准备好后，跟小白对话」+ 交互提示 |
| [结束卡 390×844](images/ch01-end-390x844.png) | **历史图 / 仅预览**：正式流程已不弹结束卡 |
| [寝室 1200×648](images/ch01-dorm-1200x648.png) | 横屏居留边 |
| [战斗 1200×648](images/ch01-battle-1200x648.png) | 横屏战败覆盖层 |

- 390×844 与 1200×648 均检查：目标/按钮不重叠、对话不溢出、房间完整可见。
- 控制台 0 error / 0 warning。
- `prefers-reduced-motion`：关闭白闪/震屏/漂浮；流程仍完整（首版通过代码路径检查，未做逐帧截图）。

## 5. 素材与版权

工作流：**先人物设定图，再以图为参考生成**。

| 用途 | 来源/job |
| --- | --- |
| 人物设定图（参考母图） | 游戏素材大师 image `imvn2twfx8d7622` |
| 角色精灵图（小白/矿工/郑卿） | image `imvn30dkgd7657a`，`tools/process-ch01-generated-sprites.py` |
| 周全八方向 + 行走帧 | sprite 项目 `pmvn34v6h8e2773`（四向转圈 + 四向行走视频；四个斜向 direct 逐张生成），`tools/process-ch01-walk.py` |
| 寝室零部件 | image `imvn3eto3c810f8` |
| 郑卿睡床 | image `imvn5fa2s10b830` |
| 书桌椅 | image `imvn72wgy6c2e22` |
| 周全坐椅 | image `imvn78fup9f20e6` |
| 呼噜声 | sfx `fmvn72wj9687b04` |
| 寝室地图 | `assets-src/map/ch01/dorm-map/map-final.png` → `img.map.ch01.dorm_q` |
| 手机白光 CG | image `imvn5folx3e4307` |
| 醒来 CG | image `imvn5gis58f0193` |
| 小白登场 CG（预览） | image `imvn5g41n4c67a2` |
| 梦域金殿背景 | image `imvn39ore9b726f` |
| 寝室日常 BGM | music `amvn5h2bh14c4b7`（《午后小憩》） |
| 梦域/音效 | `tools/make-ch01-audio.py` 程序化占位 |

- 寝室 2026-10-25 重做：50×54 俯视整图（`img.map.ch01.dorm_q`），四张单人床、中央书桌、北窗、南门；郑卿睡在左上床（4 帧呼吸动画）。
- 资源按 `map / character / cg / battle / ui` 分层，深度契约见 [RENDER-LAYERS.md](RENDER-LAYERS.md)。
- 设定图与全部生成记录见 [ASSET-CREDITS.md](ASSET-CREDITS.md) §11。
- 整张寝室绘制方向（`imvn3apqi71ea70` / `imvn3c1487e6cbd`）已废弃。

## 6. 已知限制

1. 本节无存档；刷新页面或返回标题后从头开始，「继续游戏」仍置灰。
2. 第一场战斗是 1v1 剧情战，不是完整回合制；无技能/EP/背刺/核心/队伍；进入/首击/首移/首防有四段插入对话，攻击只可点一次。
3. 寝室是单房间；门、巡逻、视线、潜行、善变、小地图未接入。2026-10-31 起第二节《御膳房》P1 白盒已实现，预览地址 `?stage=scene.ch01.kitchen&phase=explore`；正式流程/存档/美术仍待接入，并**删除「锚点」说法**，见 [`DESIGN-CH01-EXPLORE.md`](DESIGN-CH01-EXPLORE.md)。
4. 对话正文是 Phaser/Compose 文本，暂未接 DOM a11y 镜像。
5. 寝室日常 BGM 已换成校园日常《午后小憩》；梦域/音效仍是程序化占位，后续用 music/sfx 模块重做。
6. 周全行走使用四向行走 sheet（front/back/left/right，各 8 帧）；上半身取静态图、下半身取行走帧，并用并集 bbox 归一化，避免变瘦。四个斜向行走尚未接入地图。
7. 坐姿是单张图，不是可动画的坐姿骨骼；站起来时切回站立图。
8. 像素素材在非整数 DPR 下可能被画布缩放；已用 NEAREST + 2× 资源，首版接受。
9. Android 真机/模拟器未跑（按默认约定）。

## 7. 2026-10-29 修订（出生点 / 新手引导 / 郑卿段落）

本节记录对第一节的增量修改；上面的 2026-10-25 流程记录仍是当时验收状态。

| 项 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm test` | 通过，137 tests / 16 files |
| `pnpm assets:check` | 通过，66 key / 66 url，无重复、无缺失 |
| 浏览器 | 390×844 与 1200×648 各走一遍，控制台 0 error |

改动：

1. **出生点**：`[14,12]`、朝下，位于书桌下方靠左侧床的一侧；`ascii` 的 `P` 同步移动，地图单测改为断言新坐标。
2. **新手引导**：首次进入探索（`phase=explore` 或开场对白结束）在画面中部弹出「新手指引」，说明摇杆/方向键与 `E`/「交互」；玩家第一次推动方向即收起，不再弹出。不会挡住主角与郑卿。
3. **郑卿交互点**：判定点从床尾 `[25,26]` 移到枕头左侧床沿 `[21,13]`（2026-11-06 再下移一格到 `[21,14]`，对齐脸侧；气泡偏移同步改 `at.y - 84`），半径 75（2026-12-16 从 150 收缩：原半径配合「目标优先」把书桌/窗前沿整片抢走）；玩家沿左侧过道走到头边即可触发，`[E] 叫醒郑卿` 提示与表情气泡都跟着落到头侧。
4. **摇醒剧情**：补 4 句（抓肩猛摇 → 软面条 → 呼噜不乱 → 嘴角带笑），带一次镜头震动与郑卿「笑」表情气泡。
5. **沉睡症新闻回忆**：删掉「校门口小报标题」旁白，改为 `周全：怎么回事？难道说……` → 黑白新闻 CG（家里的电视 + 男女主持）→ 4 句新闻播报 → 画面暗下、回到寝室。旁白明确写成「脑海里闪出画面 / 几天前」，这是周全的**回忆**，不是寝室里正在播放；回忆结束后 BGM 不切回日常，**维持《危机来临》** 直到进入梦域。新增 `img.cg.ch01.news`、`audio.bgm.ch01_crisis`，并登记 `cg.ch01.news` 舞台。
6. **跳过时的 BGM**：回忆段点「跳过」也保持《危机来临》，不切回日常；金殿过场开场换成《小皇帝的早朝》（见 §8），太监裂皮那一刻硬切《清除协议》，随后进战斗续播同一实例。（这里 `bgm` 是**状态型 cue**：跳过不显示那一行也必须生效，由 `reduceStateCues` / `flushStateCues()` 在节点收尾补算——契约见 [对话 cue 契约](CUE-CONTRACT.md)。）
7. **分页修正**：`paginateText` 不再把句尾标点单独剩成一页（例如 69 字 / 上限 68 时不再出现只有「。」的第二页）。
8. **旁白表现**：说话人不再显示「旁白」二字；正文用天蓝色 `#87ceeb`；整段旁白统一用第二人称「你」指代周全（不再出现「周全扑到床边」这种第三人称写法）。
9. **逐字声线**：旁白 / 周全 / 郑卿 / 小白各一条专属 blip（音高、波形、衰减不同），其他角色用 `type_blip_1/2` 两条轮换；映射在 `src/audio/type-voice.ts`，有单测。

截图：

- `docs/images/ch01-tutorial-spawn-390x844.png`（出生点 + 新手指引）
- `docs/images/ch01-tutorial-dismissed.png`（首次移动后指引收起）
- `docs/images/ch01-tutorial-1200x648.png`（1200×648 视口）
- `docs/images/zheng-approach.png`（郑卿头侧的 `[E]` 提示）
- `docs/images/zheng-shake.png`、`zheng-smile.png`（摇醒 + 笑气泡）
- `docs/images/ch01-news-cg.png`、`ch01-news-male.png`、`ch01-news-female2.png`、`ch01-news-back.png`（黑白新闻回忆、回到寝室）
- `docs/images/ch01-crisis-explore.png`（回忆结束后自由探索，BGM 仍是《危机来临》）
- `docs/images/ch01-narration-skyblue.png`（旁白：无说话人、天蓝色、第二人称）
- `docs/images/ch01-speech-normal.png`、`ch01-xiaobai-voice.png`、`ch01-anchor-generic-voice.png`（周全 / 小白 / 配角普通文字与声线）
- `docs/images/ch01-narration-1200x648.png`（1200×648 下的旁白排版）
- `docs/images/cg-ch01-news-stage.png`（`?stage=cg.ch01.news`）

## 8. 2026-10-31 全面优化（界面 / 美术 / 特效 / 剧情）

本节记录「不新增章节、不改战斗数值」的一次横向打磨。前面的流程记录仍是当时的验收状态。

### 8.1 自动化

| 项 | 结果 |
| --- | --- |
| `pnpm typecheck` | 通过 |
| `pnpm test` | 通过，171 tests / 20 files |
| `pnpm assets:check` | 通过，118 key / 118 url；`assets:pass` 通过（可走格 509 / 1782） |
| `pnpm build` | 通过；JS 1,862.18 kB / gzip 513.81 kB（优化前 1,767.33 kB / 486.71 kB） |

新增单测：`progress`（解析/写入/预览不写/继续映射）、`settings`（旧存档兼容、速度倍率、自动播放停留）、`speaker-tone`（旁白/小白/矿工/默认）、`dialogue-history`（环形缓冲）、`ch01-flow`（恢复探索/结束卡、dream 空节点直达战斗）、`dialogue-player`（`typeMs=0` 立即显示）。

### 8.2 界面与系统

1. **HUD 统一**：新增 `src/ui/hud-kit.ts`，寝室/金殿/战斗共用顶部信息条与 672×300 对话面板；旁白按语义色显示（天蓝），说话人按角色分色（周全纸白、郑卿鎏金、小白淡青、矿工朱红），多页显示 `1/2`，右下提示「继续 / 补全 / 点击继续」；长句在标点处折行，避免第二行只剩句号。
2. **对话记录**：最近 80 句，顶栏「记录」打开分页弹窗（每页 8 句），打开时暂停自动播放。
3. **自动播放 / 文字速度 / 减弱动效**：设置面板新增三项；`instant` 整句立即显示但仍分页；自动播放按字数计算停留；减动效强制关闭位移/抖动/速度线，保留信息层。金殿过场走同一套语义：`src/story/typewriter.ts` 按速度档逐字、每个新字播一次声线 blip，打字期间提示「点击补全」，点击先补全再推进，自动播放从打完开始计时。
4. **单章节检查点**：`avm.progress.v1`，检查点为 `dorm.explore / dorm.palace / dorm.after / ch01.complete`；标题「继续游戏」亮起并显示「上次：…」；预览模式一律不写盘；「重看本节」把检查点退回寝室探索。
5. **结束卡 / 战斗开场**：结束卡改成章节卡（金线 + 第一章 / 第一节 / 第二节待续）；战斗开场改成「矿场清除协议」终端卡；「返回标题」文案改为「进度已记在继续游戏」。

### 8.3 剧情与节奏

1. **删除重复演出**：`CH01_NODES.dream` 的 8 句金殿台词清空，只负责把流程推到战斗；金殿细节由 `PALACE_BEATS` 独占。小白那句「建议：躲避攻击，保留体力。」挪进金殿收尾。
2. 白光只闪一次（寝室末句不再 `fx:flash`，金殿首拍负责白场）。
3. 金殿旁白改用统一语义色；`dream` 空节点不再闪一帧空白对话面板。

### 8.4 画面与特效

1. **寝室图重组**：`tools/compose-dorm-map.py` 按 `map-manifest.json` 重组，叠加北窗光楔/光池、床桌接触阴影、墙裙与砖缝脏迹、暖冷色温、泛光/暗角/颗粒；新增地毯（可走）与两处行李箱（`map-manifest.blockers` 同步封掉 10 格碰撞）。
2. **金殿图增强**：`tools/enhance-palace-map.py` 叠加窗棂斜光柱、香炉烟/浮尘、地面反光、金红色温与暗角。
3. **战斗舞台**：`tools/compose-battle-plate.py` 产出 720×1280 专用图（聚光锥、前景台阶虚化、暗角），战斗不再直接截宫殿地图；矿工/周全按 2× 整数倍放大，血条贴角色头顶，敌方加核心脉动与待机呼吸。
4. **舞台框**：`src/ui/stage-frame.ts` 把寝室/金殿上下留白做成墨色底板 + 鎏金细线 + 颗粒 + 暗角。
5. **视频填充与转场**：`src/ui/video-surface.ts` 用「前景 contain + 背景同源模糊 cover」填掉开场/手机 CG 的上下黑边，保留跳过按钮与声音开关；开场结束抓当前帧缩到 48×104 再 pixelated 放大，做成像素化定格溶解，解释「写实视频 → 像素游戏内」的画风切换。
6. **特效**：`src/ui/fx-kit.ts`（暗角/光柱/浮尘/余烬/接触阴影/冲击环/火星/碎片/LED/抖屏）接入寝室、金殿与战斗；全部遵守 reduced 与单特效 ≤40 对象。
7. **接触阴影**：玩家、金殿五名角色、战斗双方都有脚底阴影。

### 8.5 音频

- 寝室探索循环《蝉鸣/操场/吊扇》环境音（`audio.sfx.ch01_ambience_day`，音量 0.22），离开寝室/结束卡/场景关闭时停掉。
- 木地板脚步 A/B 交替（每约 34 设计像素一步），带轻微音高差。
- 章节卡/结束卡钟声（G5/C6/G6 程序化钟音，`tools/make-ch01-chime.py`，零计费）。
- 音效由「游戏素材大师」生成：`fmvvqbjri7f80b1`（环境音 30s）、`fmvvqbjrr997b54`（脚步 2.5s，ffmpeg 裁到 0.5s 并做 A/B 变调）。

### 8.6 截图与已知限制

| 图 | 说明 |
| --- | --- |
| [标题 390](images/opt-title-390.png) | 继续游戏可用 + 上次检查点 |
| [寝室 390](images/opt-dorm-390.png) | 重组后的窗光/地毯/行李箱/接触阴影 |
| [对话 390](images/opt-dialogue-390.png) | 统一 HUD、天蓝旁白、记录/自动 |
| [金殿 390](images/opt-palace-390.png) | 窗棂光柱、角色接触阴影 |
| [战斗 390](images/opt-battle-390.png) | 战斗舞台图、贴头血条、核心脉动 |
| [战败 390](images/opt-defeat-390.png) | 清除协议 · 战败 |
| [结束卡 390](images/opt-endcard-390.png) | 章节卡式结束页 |
| [标题 1200](images/opt-title-1200.png) / [寝室 1200](images/opt-dorm-1200.png) / [战斗 1200](images/opt-battle-1200.png) | 横屏居留边 |

已知限制：

1. 寝室图为静态烘焙光照；以后上昼夜/动态光需要重新拆层。
2. 下排两张床的床图素材比上排小约 6%，本次未统一（统一会改动现图床体尺寸）。
3. 战斗舞台图为 9:16（720×1280），20:9 手机上会由 `addCoverImage` 裁两侧。
4. 视频填充需要两层同源解码，低端 Android 若掉帧，手机 CG 可改回 `layout:'contain'`。
5. 对话记录用分页而非滚动（避免 ScrollView 在短生命周期弹窗里的焦点风险）。
6. 仍无多槽存档；检查点只记「第一章走到哪一段」，不含战斗内状态。

### 8.7 HUD 按钮不再顺带推进对话（2026-11-15，t70）

- 场景的全局 `pointerdown` 与 Compose 按钮是两条通路，旧版点「记录 / 跳过 / 自动 / 菜单」会顺带补全或推进当前台词。现在统一在推进处理器开头问 `isPointerOnUiControl(this, pointer)`（`src/ui/ui-pointer-guard.ts`），按布局树命中，覆盖顶栏 4 键、Compose 控件与任意模态遮罩；对话面板正文/装饰文字不算控件，点面板空白仍推进。
- 原生摇杆不在 Compose 树里，由 `VirtualJoystick#containsPointer()` 单独判断；旧的「右上角矩形估算」补丁已删除。
- 已接：金殿、寝室、御膳房、开幕、开场动画；标题页没有推进处理器，无需接。
- 取证：`.evidence/docs/screenshots/hud-button-pointer/`（5 张关键帧 + 6.6s 带真实音轨的流程 mp4 + 3.8s 聚焦 mp4）。

## 7. P1 白盒：第一章第二节《御膳房》

- 预览：`?stage=scene.ch01.kitchen&phase=explore`（`phase=intro|explore|gate|hide|haystack|follow|flight|done|fail`；`debug=1` 画巡逻/躲藏/触发区；`spot=kitchen|backstab|hay|gate` 为验收定位）
- 自动检查：`pnpm check` 通过，24 files / 192 tests；`assets:check` 509 / 1782 可走格一致。
- 已验：32×64 连续灰盒地图、玩家 120°/7.5 格视锥 + 1.5 格环境光、三层 tile 迷雾、3 条巡逻 + 教学御厨 + 门卫、警戒 `?/!`、背后偷袭、屏风躲藏、双人进门、失败卡/重开、草堆偷袭老肯、善变染色、P1 结束卡。
- 2026-12-05：第四、五幕已接入（见 §7.1）；未验：真机、正式进度/「继续游戏」、美术/音频、Android 包。

| 图 | 说明 |
| --- | --- |
| [视锥/迷雾 390](images/ch01-kitchen-fov-390.png) | 玩家面朝方向的扇形可见区，未探索区全黑、记忆区压暗 |
| [背后偷袭 390](images/ch01-kitchen-backstab-390.png) | 教学御厨背后的 `[J] 偷袭` 与右下高亮按钮 |
| [草堆偷袭 390](images/ch01-kitchen-haystack-390.png) | 善变前：藏在干草堆，老肯贴脸搜索，`[J] 偷袭` 就绪 |
| [结束卡 390](images/ch01-kitchen-end-390.png) | 历史图：P1 第三幕收束时代的结束卡（现已改成「养心殿待续 / 现在，他是老麦了」） |
| [失败重开 390](images/ch01-kitchen-fail-390.png) | 被巡逻抓住 → 「再进去」回检查点 |
| [门口躲藏 390](images/ch01-kitchen-hide-390.png) | 第二幕门开，老麦/老肯/门卫进门，玩家躲屏风 |
| [横屏 1200](images/ch01-kitchen-fov-1200.png) | 1200×648 竖屏居留边（HUD 压在中部，横屏不是目标形态） |

## 7.1 第四、五幕：跟随 / 看，飞机！（2026-12-05 接入）

- 预览：`?stage=scene.ch01.kitchen&phase=follow&hud=0`（第四幕起点，玩家在 (15,36)、老麦在灶台）；`phase=flight&hud=0`（第五幕「你变了」）。
- 自动检查：`pnpm check` 通过（112 files / 1036 tests），新增 `test/ch01-kitchen-follow.test.ts`（14 条）。
- 已验（390×844、真 Chromium、控制台 0 error）：
  1. 第四幕：老麦沿 `(15,36)→(15,5)` 逐段走，到应答点/门卫/门前站住等玩家（>4.5 格挂「跟上来」）；
  2. 应答窗：问题播完 120ms 后弹三选一（防同一 keydown 点掉），2.5s 超时算没接；答错 `followSuspicion+1`；
  3. 门卫：`矿工：身份核验。御厨·老肯。→ 通过。`，伪装期巡逻不追、`enemy.caught` 不触发战斗；
  4. 第五幕：`你变了` → 5s「看，飞机！」→ 错过一次播「你手抖什么？」→ 3s 补问 → 再错过 `fail('老麦起了疑心。','follow')`；
  5. 失败卡「再进去」落传膳门前重演（`retry:'follow'`，不重打草堆）；
  6. 成功：刺杀 → 变身 → 门卫「御厨·老麦。传膳放行。」→ 白闪 → 结束卡「第三节 · 养心殿 待续 / 现在，他是老麦了。」。
- 已知未做：伪装 HUD 的「老肯」名牌与 10:00 徽章；变身后玩家仍是周全的行走贴图（结束卡前不再走位，靠台词+白闪交代）。

## 8. 金殿过场 BGM 与心跳（2026-11-15 实机反馈修复）

实机反馈：「这个场景没有背景音乐，还播放了御膳房的背景音」+「背景里每隔差不多一秒一次的『蹬』」。

排查结论（`__avmBgm.snapshot()` + 逐帧采样 `game.sound.sounds`）：

1. 不是资源错挂：金殿从未加载 `audio.sfx.kitchen.ambience`（不同 bundle / key），实测「先从御膳房再进金殿」时厨房环境音在 SHUTDOWN 已停。听到的大厅底噪就是 `palace_hall_ambience`（8s 循环）。
2. 「没有 BGM」是真的听不见：原绑定《清除协议》能量 99% 在 120 Hz 以下，手机扬声器放不出来。
3. 「一秒一蹬」是心跳：`palace_heartbeat`（3s 内含三记闷响）从第四拍起 `loop: true`，一直响到进战斗。

修复：

| 项 | 改动 | 证据 |
| --- | --- | --- |
| 金殿 BGM | 新增《小皇帝的早朝》（诙谐宫廷古风、118 BPM、-16.4 LUFS），`SCENE_BGM[ch01-palace] = ch01Palace` | `?stage=scene.ch01.palace` 进场景即 `currentId=ch01Palace`、`isPlaying=true` |
| 裂皮翻脸 | 新增剧本动作 `{ kind:'bgm', id:'ch01Dream', hard:true }`，旧曲不淡出、当场掐掉 | 点过第 40 次时 `currentId` 从 `ch01Palace` 变 `ch01Dream`，`volume` 由 0 升到 0.6 |
| 进战斗 | 同一曲同一实例续播 | 金殿 `instanceId=3` → 战斗 `instanceId=3`，`positionMs` 连续 |
| 心跳 | 去掉全程循环，只留「看见郑卿」与「裂皮」各一记（不 loop） | `__AVM__.audio.loops()` 全程只有 `palace.ambience` |
| 护栏 | `test/ch01-palace-audio.test.ts`（心跳不循环、切曲 cue 唯一且与裂皮同拍、场景绑定与战斗绑定） | `pnpm check` 41 files / 373 tests |

截图：`docs/images/bgm-palace/01-opening-realflow.png`（开场，BGM=`ch01Palace`）、`03-crack-realflow.png`（裂皮，BGM 已切 `ch01Dream`）。

## 9. 全场景对话立绘 + 战斗对话同款（2026-11-24）

用户要求：「战斗中对话应该和剧情对话样式一致，并且有贴图。给所有对话都加上人物贴图。如果缺图就用游戏素材大师生成。」

| 项 | 结果 |
| --- | --- |
| 对话立绘 | 寝室 / 御膳房 / 金殿 / 战斗的每句台词都挂说话人半身贴图；对位唯一真值 `src/story/portraits.ts` |
| 缺图补齐 | 周全常态、老麦、老肯三张（`docs/ASSET-CREDITS.md` §11.18）；新闻主持人只在 CG 里出现，明确收脸 |
| 战斗对话 | 删掉居中模态卡 `openBattleTalk`；第一场教程对话改用剧情同款底部面板（打字机/分页/点任意处继续）+ `DialoguePortrait`，对话时整块替换底部指令区 |
| 立绘资源 | 新共享 bundle `ch01.portraits`（周全/小白/矿工）；老麦/老肯进 `ch01.kitchen`；金殿包只留 4 张 |
| 屏幕层 | `PortraitLayer` 加 `setScrollFactor(0)`——御膳房相机跟随玩家滚动，漏掉会把立绘滚出画面（实测修复） |
| 静态护栏 | `test/dialogue-portrait-registry.test.ts`（说话人表态/bundle 闭包/归约语义/战斗面板同款）+ `test/palace-five-items.test.ts`（9 张立绘规格） |
| 实机取证 | `.evidence/scripts/capture-portraits-2026-11-24.mjs`：390×844、dpr3，逐场景断言 `portrait.currentKey` 与屏幕 image 的 texture/alpha，canvas 390×844 填满、console 0 error |
| `pnpm check` | 通过（780 tests / 79 files，assets 264 key） |

## 10. 情绪差分立绘（2026-11-25）

用户要求：「为周全、郑卿（皇帝版）增加情绪差分立绘……按对话内容切换。」

| 项 | 结果 |
| --- | --- |
| 周全 | 平常（默认）/ 皱眉 / 震惊 / 快乐 / 尴尬 五张；旧皱眉图降级为 `frown`，新平常图接管 `img.char.portrait.zhou` |
| 郑卿 | 平常（现有）/ 震惊 / 得意 / 尴尬 四张，只在金殿过场使用 |
| 切换机制 | `DialogueLine.portraitEmotion`（expressive 行 cue）+ `SPEAKER_PORTRAIT_EMOTIONS` + `reducePortraitForLine`；缺省回落默认脸，同角色换表情 `soft` 原地换图（不滑入） |
| 标注 | 按台词内容标注：dorm/after/kitchen/palace 的周全与郑卿，以及第一场教程对话（`ch01-first-battle.ts` 的 `zhou(text, emotion)`） |
| 特殊规则 | **旁白不挂立绘**（收脸，下一位说话人再上脸；同人 soft 淡回来）；黑场/压迫/趴地起身（`getUp`）/ CG 行不挂立绘；金殿周全用被按跪慌张特写，不套差分 |
| 绿边修复 | 全部 16 张立绘跑 `tools/despill-portrait.py`（深色头发绿幕残留，2026-11-25 实机指出） |
| 护栏 | `test/dialogue-portrait-registry.test.ts`（21 条）+ `test/palace-five-items.test.ts`（17 张立绘规格）+ `test/palace-portrait-speaker.test.ts`（逐句带情绪对位） |
| `pnpm check` | 通过（787 tests / 79 files，assets 271 key） |

## 11. 御膳房空气墙排查（2026-12-06 邮件 uid=241）

用户原话：「这里有奇怪的空气墙。请排查，不要任何空气墙。」附 530×1188 实机截图（备膳间 (7,21) 面朝上）。

| 项 | 结果 |
| --- | --- |
| 根因 | 碰撞只认 ASCII（`o`），而地图整图由 `tools/compose-kitchen-map.py` 按 `placements` 摆道具——脚本里没有的那几格 `o` 就成了看不见的墙 |
| 命中 | 全图 **37 格**：备膳间行 17–18 列 4–10 / 21–27（28）、库房行 8–9 列 4,5,8,9（8）、柴房行 55 列 21（1） |
| 修法 | 三处都不承载剧情/结构（巡逻路径、跟随段走位、躲藏点、触发区都不经过），按「视觉是地面的格子必须可走」让碰撞跟画面走，改 `.`；没有给它们补不可见碰撞 |
| 全图对拍 | 空气墙 0 格、穿模（可走却画成墙砖）0 格；另有 32 格「画着道具但脚下能走」（灶台探出的一列 / 长案 / 挂肉架 / 干草堆 / 木箱），已钉成测试白名单，见 `docs/DESIGN-KITCHEN-MAP.md` §8.5 |
| 顺手补的工具 | `?debug=1` 现在铺**碰撞格**（红 `#` / 琥珀 `o`）；合成脚本产出视觉格快照 `src/map/rooms/ch01-kitchen-visual.gen.ts` 并打印 air walls / see-through 计数 |
| 护栏 | `test/kitchen-airwall.test.ts`（7 条：尺寸、无空气墙、无穿墙、白名单不许变多、三个修复点防返祖） |
| 实机取证 | `.evidence/email/241/`：`before.png` / `before-debug.png` / `after.png` / `after-debug.png` / `walk-clip.gif`（左：按住上停在行 19；右：同位置走进库房行 13），console 0 error |
| `pnpm check` | 通过（121 files / 1120 tests；`assets:check` 通过；`assets:pass` 可走格 509/1782 与寝室 ASCII 一致） |

## 12. 新手教程分场景指引（2026-12-11 邮件 uid=255 第 4、7 条）

用户原话（第 4 条）「游戏开始时新手教程增加任务列表指引。进入御膳房前的宿舍自由活动期间增加物品栏、
角色栏打开指引。御膳房探索新手教程增加地图指引、偷袭指引、潜伏指引。御膳房第一场战斗增加战斗新手指引。」
（第 7 条）「新增场景界面都要注意美化和动态效果。」

| 项 | 结果 |
| --- | --- |
| 组件 | `src/ui/tutorial-tip.ts`（`openTutorialTip` + `TutorialPresenter`）：620 宽 Compose 模态、`MODAL_NO_AUTOFOCUS`、`dismissible: false`（只有「知道了」能关）；入场 fade+scale 交给 `mvvm.modal.open()` 的转场（`prefers-reduced-motion` 自动 0ms），**没有手写 tween**；金色标题/分隔线只取 `AVM_THEME` |
| 文案真值 | `src/story/tutorials.ts` 的 `TUTORIAL_IDS` / `TUTORIAL_TIPS`；场景只引用 id（`dorm.quests` / `dorm.menu` / `kitchen.controls` / `battle.kitchen`）；取文案走纯解析函数 `tutorialTip(id, touch)` |
| 设备化文案 | 只有 `kitchen.controls` 做设备化：桌面原文（第 3–5 条含 `K` / `Shift`）；触屏用「偷袭」「攻击」「潜行」点名底部按钮，**第 1–2 条复用桌面文案**，不进战斗 / 变身 10 秒 / `?` 先手 / `!` 按速度 / 贴墙等信息全保留，不出现 `K` / `Shift`。其他三条教程两端完全一致 |
| 设备判定 | `src/ui/tutorial-tip.ts` 在**开卡那一拍**调 `isTouchUi()`（`src/app/input-mode.ts`，唯一设备真值）并把结果显式传给 `tutorialTip`；文案层不读设备，场景 / 设置 / 剧情 / 玩法都没改 |
| 触发点 | 寝室：移动指引被第一次推动方向收起之后（`dorm.quests`）；进入 prep 自由活动（`dorm.menu`）；御膳房：正式流程第一次 `beginExplore()`（`kitchen.controls`，`retried`/`restore` 不弹）；御膳房遭遇战开场卡关闭后、`beginTurn()` 之前（`battle.kitchen`，金殿剧情战与沙盒不弹） |
| 一次只显示一条 | `TutorialQueueState`（`enqueueTutorial` / `closeShowingTutorial`）纯状态机；两个条件同帧命中时排队串行，UI 只负责开/关模态 |
| 已读存储 | `settings.seenTutorials`（`avm.settings.v1`，`parseSettings()` 清洗未知 id + 去重）；`hasSeenTutorial()` / `markTutorialSeen()`；**打开即记已读**。取舍：与设备绑定、与存档无关，全局「见过就不再弹」，新周目也不重复——教程属于上手引导，不是剧情状态 |
| 预览模式 | `markTutorialSeen(id, { preview: true })` 只写模块内内存集合，不碰 `settings`/localStorage（硬规则 14）；本次预览里仍然"同一次会话不重复弹" |
| 世界暂停 | 寝室/御膳房 `update()` 早退、摇杆关闭、E/K/Shift/空格/回车早退、`canOpenQuests()` 为假；**左上角「任务 ›」标签保留**（卡片正文指着它，真正入口仍被 `openQuests()` 挡着） |
| 旧面板 | 御膳房 HUD 里那张原生「新手指引」面板已删（`ch01-kitchen-hud.ts` 的 `tutorialVisible` / 场景 `tutorialDismissed`）：同一件事两个入口会同时挡屏，而且它不暂停世界。它的「推方向看视锥、墙会挡住视线」并入 `kitchen.controls` 第一行 |
| 排版 | 最多 5 条、每条一行装得下（≤19.5 em）；`Label` 的 `maxLines: 2` 超了会**截断**（不加省略号），实测「…等级、属性、当前 HP 都能查」被切成「…属性、当前」，所以文案按"单行"设计；**桌面与触屏两套文案都受同一上限约束**，`test/tutorials.test.ts` 按 em 宽度逐条守住 |
| 护栏 | `test/tutorials.test.ts`（两端文案宽度 / 触屏不出现 K·Shift / 其他教程不变 / 与 §50 现行偷袭规则一致 / 队列语义 / 四场景源码接线）、`test/interaction-hint.test.ts`、`test/settings.test.ts`（已读表归一化 + 预览不写盘） |
| 实机取证 | 2026-12-11：`.evidence/scripts/verify-mail-255d-tutorials-2026-12-11.mjs`（390×844 四张卡 + 关闭后能走/能打 + 预览不写盘）；A01 设备化：`.evidence/docs/screenshots/ui-20261213/A01/`（`report.json` + `mobile.png` / `desktop.png` + 360/394/430/788 竖屏，独立 Chromium） |
| `pnpm check` | 通过（A02 后：155 files / 1585 tests；`assets:check` 314 key；`assets:pass` 可走格 509/1782） |

### 12.1 A01 设备化操作提示（2026-12-13）

验收 URL：`/?stage=scene.ch01.kitchen&phase=explore&hud=0`。契约：

| 项 | 桌面（1200×648，非触屏） | 手机（390×844，DPR 2.2，`isMobile`/`hasTouch`） |
| --- | --- | --- |
| 第 1–2 条 | 原样 | **复用** |
| 第 3 条 | `背后按 K 偷袭：不进战斗，变身 10 秒。` | `背后点「偷袭」：不进战斗，变身 10 秒。` |
| 第 4 条 | `被发现时按 K 攻击；? 先手，! 按速度。` | `被发现时点「攻击」；? 先手，! 按速度。` |
| 第 5 条 | `贴墙按 Shift 潜行：更慢更隐蔽。` | `贴墙点「潜行」：更慢更隐蔽。` |
| 硬性检查 | 三行保持原文、5 条一行装下 | 不出现 `K` / `Shift`；五条完整不截断；卡片与按钮在画布内；开着时输入不穿透；关闭后恢复移动；预览不写存档；console 0 error |

**A01 首条分流（2026-12-13 A02）**：上表「第 1–2 条原样」只对 A01 当时成立。
A02 把桌面第 1 条改成「移动时按住 R 跑步；视锥会被墙挡住。」，手机仍保持 A01 原文
「推方向看视锥；墙会挡住视线。」；第 2 条（地图）仍两端复用。A01 的第 3–5 条设备化契约不变，
新增的跑步 / 控制锁契约见 §12.2。

排版上限与验收尺寸同样适用于 360 / 394 / 430 / 788 宽竖屏。交互规则沉淀在
`design/ux/interaction-patterns.md`（A01 起逐项追加）。

### 12.2 A02 走 / 跑 / 潜行与控制锁（2026-12-13）

验收 URL：`/?stage=scene.ch01.kitchen&phase=explore&hud=0`。目标：WASD/方向移动，
**按住 R 跑步、松开走**；`Shift` 潜行优先；R 单按、方向对消都不产生跑步暴露；
地图 / 弹窗暂停与失焦后没有粘键；速度保持走 250 / 跑 380 / 潜行 130；触屏不出现 R/K/Shift。

| 项 | 结果 |
| --- | --- |
| 输入合成纯函数 | `src/map/core/kitchen-movement.ts` 的 `kitchenMovement(keyX, keyY, runHeld, sneak, stick, stickRunning)`：返回 `direction / moving / running / speedScale / zone / stickRunning`。R 只修饰**有效键盘方向**；A02 基线摇杆幅度 `> RUN_STICK_THRESHOLD(0.88)` 独立判跑，**A06 已改为 12% 死区 + 四段力度分区 + 90% 入跑 / 84% 出跑迟滞（见 §12.3）**；`sneak` 优先；方向对消 `moving=false` 时不跑 |
| 场景接线 | `ch01-kitchen-scene.ts` 的 `updateMovement()` 只消费纯函数结果；A02 基线速度映射 `this.sneak ? SNEAK_SPEED : this.running ? RUN_SPEED : WALK_SPEED` = 130 / 380 / 250；**A06 起走路乘摇杆倍率 `WALK_SPEED * speedScale`，三档基速常量统一放在 `kitchen-movement.ts`**。`R` 与 WASD/方向一起 `addKeys`，只做轮询修饰键 |
| 控制锁 | `restoreControl()` 每帧收敛：对话 / 卡面 / 地图 / 菜单 / 教程 / 应答 / 飞行选项 / 任务面板 / 演出 / 转场 / 躲藏 / 失焦等压着时 `running=false`，并 `key.reset()` 移动键。`this.keys` 只有 WASD/方向/R，E/K/Shift/回车走 `keydown-*` 事件，不会被每帧 reset 吞掉 |
| 按键重复 | 四个 `keydown` 处理器（E / K / Shift / 回车·空格）先 `preventDefault()`，再 `event.repeat` 早退：按住 Shift 不会反复开关潜行，按住 E 不会一过 450ms 保护期就出藏，按住 K 不会连击，按住回车不会一路跳台词 |
| 触屏文案 | 保持 A01 设备化：桌面第 1 条提示按住 R，手机第 1 条仍是「推方向看视锥；墙会挡住视线。」；手机只出现「偷袭」「攻击」「潜行」，**不出现 R/K/Shift** |
| 护栏 | `test/kitchen-movement.test.ts`（A02 时纯函数 8 例 + 源码接线 5 例：速度映射 / addKeys / reset / repeat / running 快照；A06 扩到 18 例）、`test/tutorials.test.ts`（两端文案）、`test/kitchen-input-bindings.test.ts` |
| 实机取证 | `.evidence/docs/screenshots/ui-20261213/A02/`：`report.json` + 桌面教程 R 提示、同起点同游戏时长走/跑对照、斜向、潜行、地图/失焦无粘键、390×844 DPR2.2 触屏教程；`verify-a02-movement-2026-12-13.mjs` |

### 12.3 A06 摇杆中心死区 / 力度分区 / 精细移动（2026-12-14）

验收 URL：`/?stage=scene.ch01.kitchen&phase=explore&hud=0`。目标：按用户最初 UI 优化计划
（2026-12-13《游戏界面与操作优化分析》A06）给摇杆加**中心死区与力度分区**，
让墙角探头、调整偷袭位、跟在老肯后面时能「小步挪」，同时不改敌人追击速度与平衡参数。

| 推动幅度 | 行为 | 速度倍率（相对走 250） |
| --- | --- | --- |
| `0–12%` | 死区：不产生位移 | 0 |
| `12–35%` | 小步挪动 | 0.2 → 1.0 连续 |
| `35–75%` | 正常行走 | 1.0 |
| `75–90%` | 逐渐加速 | 1.0 → 1.52 |
| `90–100%` | 跑步 | 1.52（场景用 `RUN_SPEED=380`） |

| 项 | 结果 |
| --- | --- |
| 纯函数真值 | `src/map/core/kitchen-movement.ts` 新增 `STICK_DEADZONE=0.12` / `STICK_FINE_MAX=0.35` / `STICK_WALK_MAX=0.75` / `RUN_STICK_THRESHOLD=0.90` / `RUN_STICK_EXIT_THRESHOLD=0.84`；`kitchenMovement` 返回 `speedScale / zone / stickRunning`。死区内的偏移不参与方向合成；键盘是数字输入，不吃摇杆模拟量 |
| 迟滞 | 入跑 `>=0.90`、出跑 `>=0.84`（回差 6 个百分点）；`stickRunning` 锁存由场景逐帧回写，松手 / 回到死区自动清空。避免临界值「跑→走→跑」每帧抖 |
| 速度 | 走 250 / 跑 380 / 潜行 130 **保持不变**；只有走路乘摇杆倍率，跑步仍走 `RUN_SPEED`，潜行固定 130（满摇杆也不跑）。三档常量从场景挪进 `kitchen-movement.ts`，场景只保留一处映射 |
| 摇杆反馈 | `VirtualJoystick.setMode('walk'\|'run'\|'sneak')` 幂等收敛：跑步外圈 4px 焦点金 + 外扩细光圈、帽加一圈；潜行内外圈 / 刻度 / 帽芯切苔绿。正在推时按帽子原位重画，不弹回中心 |
| 键盘 / 潜行契约 | 保留 A02：R 只修饰有效键盘方向，单按 R 与方向对消不跑；Shift 潜行优先；控制锁、失焦无粘键、四个 keydown 的 `repeat` 闸门不变 |
| 调试快照 | `__avmKitchen()` 新增 `stick {x,y,magnitude}` / `stickZone` / `stickRunning` / `moveSpeed`，实机测速不靠截图猜 |
| 护栏 | `test/kitchen-movement.test.ts` 18 例：死区 3 档、四段分区、倍率连续、90/84 迟滞、松手清锁存、键盘两档、斜向归一化、NaN、速度常量唯一、`setMode` 接线 |
| 实机取证 | `.evidence/docs/screenshots/ui-20261213/A06/`：动态 Vite + 独立 Chromium（`finally` 关闭），390×844 DPR2.2 与 788×1288 DPR2 各一遍，CDP 真实触摸拖动；跑前 / 死区内 / 斜向微调 / 明显移动 / 跑步阈值 / 迟滞 / 释放停止 / 潜行配色；`report.json` **58 / 58** 断言通过、console 0 error、预览 localStorage 前后一致 |
| 实测速度 | 手机：小步 154.5 / 走 250.0 / 跑 380.0 px/s；平板：154.2 / 250.0 / 380.0 px/s；死区 650ms 位移 < 0.5px；松手 420ms 位移 < 0.5px |
| 自动检查 | `pnpm typecheck` 通过；vitest **158 files / 1625 tests**；`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782**（`pnpm check` 全绿） |

**边界（本轮未做）**：原计划「同时增加」里的**浮动摇杆中心**（在左下区域按下时以手指落点为临时中心）
没有纳入 A06——它会改变底座位置与 `containsPointer` 命中语义，留到 A09「原地观察」/ A10
「右下操作区布局」原型一起做真机对比。寝室场景仍直接读 `joystick.vector`，**本轮不改寝室移动曲线**；
速度曲线是首版（0.2→1.0→1.52 线性），按原计划「具体速度曲线需要真机调整」保留调参空间。

## 13. 任务追踪两态标记（2026-12-12 邮件 uid=256）

用户原文：「1. 游戏开始时，追踪默认启动。2. 现在的蓝色圈加箭头在日常里出现画风太突兀，不要了。
追踪改成以下形式：如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在屏幕显示范围内，
主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角荧光箭头并且闪烁。
3. 一个任务完成后，如果追踪处于启用状态，自动追踪下一个任务。」

| 项 | 结果 |
| --- | --- |
| 删掉的东西 | `src/ui/guide-disc.ts` 整文件、两个场景的 `guideDisc` 字段/创建/销毁/收敛分支、`LAYERS.guide`、`questBearing()` / `kitchenGuideBearing()`。用户原话「画风太突兀，不要了」→ **退场，不是隐藏** |
| 屏内 | `src/ui/quest-marker.ts` 的 `QuestStar`：Graphics 画五角星（金色描边 + 亮金填充 + ADD 外发光 + 深色投影），钉在 `target` 上方（动态目标抬到头顶：`PairActor.topY` / `xiaobai.getBounds().top`；静态点 +42px）；两层 alpha 呼吸 960/1180ms，`prefers-reduced-motion` 静态 |
| 屏外 | `QuestEdgeArrow`：屏幕层 `SCREEN_LAYERS.questArrow=6900`、`setScrollFactor(0)`；「主角屏幕坐标 → 目标屏幕坐标」与安全边界（内缩 28px）求交，ADD 三层荧光 + 亮边；900/1140ms 呼吸；主角↔目标 <72px 不出箭头（防方向抖） |
| 判定 | `src/ui/quest-marker-geometry.ts`（纯函数）：只按 `camera.worldView`；星标锚点留 20px 余量（星被上边缘切半颗时改画箭头）；不读 `window.innerWidth` |
| 深度 | 星标 `LAYERS.questMarker=2600`（压过 `fog=500`、高于角色动画带 1900、低于 `effects`）；箭头在屏幕层最低一档。Compose UI 仍在其上 |
| 收起语义 | 对话/卡面/选项/菜单/任务面板/教程卡/演出/转场/`!isFreeRoam()`/`expelled|failed|done` —— 与旧盘完全一致，收敛点仍在 `update()` 最前面 |
| 默认启动 | `NO_TRACKING.phaseKey=''` → 第一帧即 `trackedId=autoId`；三个入口实测：寝室预览 explore、标题「继续游戏」（`kitchen.explore`，`resume:'explore'`）、标题「开始游戏」（寝室 intro 首帧 `q.dorm.wake`） |
| 完成续追 | `TrackingState.trackedActive` + `reconcileTracking()` + `nextTrackableQuest()`：追踪中的任务变 done 就改追它后面第一条 active 可追踪任务（手动追踪也算），没有就 null；点开已完成任务回看不会被顶走；手动停止后不自动点亮 |
| 面板文案 | `src/ui/quest-panel.ts` 列表底部改成「追踪中的目标会闪黄色星标；目标在屏幕外时，屏幕边缘会出现指向它的蓝色箭头。同一时刻只能追踪一个。」 |
| 护栏 | `test/quests.test.ts`（自动续追五条 + 源码接线 + 旧盘彻底删除）、`test/quest-marker.test.ts`（两态判定 / 内缩 / 抖动保护 / 层级 / reduced-motion / 无新增图片）、`test/ch01-kitchen-guide.test.ts`、`test/ch01-kitchen-pair-follow.test.ts` |
| 实机取证 | `.evidence/scripts/verify-mail-256-quest-markers-2026-12-12.mjs`：390×844、真 Chromium、`hud=0`；15 条断言 0 失败、console 0 error；产物 `.evidence/email/256/`（9 张截图 + 两段 240 宽闪烁 GIF + `report.json` + `auto-advance.json`） |
| `pnpm check` | 通过（见本轮报告：typecheck + vitest + assets:check + assets:pass） |

## 14. A03 标题页「继续游戏 / 新的游戏」（2026-12-13）

用户目标：标题页有正式进度时默认主按钮变为「继续游戏」，「开始游戏」降为「新的游戏」；
点「新的游戏」先确认（当前周目重置、手动存档槽保留）；首次无进度仍可直接「开始游戏」；
「读取存档」不受影响；预览不写盘；不改剧情玩法与存档格式。

| 项 | 结果 |
| --- | --- |
| 布局真值 | `src/app/title-menu.ts` 的 `titleMenuLayout(progress)`：无进度 → `start` / 「开始游戏」primary / 「继续游戏」禁用；有进度 → `continue` / 「继续游戏」primary / 「开始游戏」变「新的游戏」secondary。场景只按返回值建按钮，不另写 if |
| 检查点文案 | 有进度时在「继续游戏」下方显示 `CHECKPOINT_LABELS[checkpoint]`（唯一真值，不新写一套文案） |
| 确认闸 | `newGameNeedsConfirm(progress)`：有进度才弹卡；首次无进度直接开始，不弹确认 |
| 确认文案 | `newGameConfirmBody(hasManualSave)`：有手动存档才说「手动存档槽不会被清除…之前保存的进度」；没有手动存档时明确「当前没有手动存档，之前周目的进度无法找回」，不暗示能读档找回 |
| 取消 | 「取消」、点空白、Esc / 返回键只关卡片；不 reset、不清检查点、不写 localStorage |
| 确认落盘 | `startNewGame()` = `resetRunState()` + `clearProgress()`：`avm.run.v1` 回 Lv.1，旧自动检查点 `avm.progress.v1` 清除（避免序章退出后「继续游戏」指向旧进度），3 个手动槽 `avm.save.v1.slot*` 原样保留；随后 `enterModule(this, 'prologue')` |
| 读取存档 | 入口与槽位列表完全复用原 `openLoadSlotsModal` / `saveLoadRoute`，不经过确认卡 |
| 预览 | `preview === true` 时 `startNewGame()` 不写周目、不清检查点；确认后仍进 prologue，localStorage 的 progress / run / slot 三项不变 |
| 弹窗实现 | 复用 `cardHeader`、`Panel({ padding: 0, variant: 'surface' })`、`MODAL_NO_AUTOFOCUS`、`modalTransition()`、`dismissible: true`，未另造弹窗 / 手写 tween |
| 护栏 | `test/title-new-game.test.ts`：无进度布局、有进度主次文案、确认闸、取消不 reset（源码级）、确认后 reset+clearProgress+进 prologue、手动槽未清、预览不写盘、无手动存档文案；`test/beautify-wp1-title.test.ts` 同步旧按钮契约，不掩盖 A03 行为 |
| 实机取证 | `.evidence/docs/screenshots/ui-20261213/A03/`：独立 Chromium + 脚本内动态 Vite；390×844 DPR2.2 触屏与 1200×648 桌面各 5 张（无进度 / 有进度 / 确认 / 取消 / 确认后开幕），另有无手动存档确认卡与预览确认后开幕；`report.json` 85 / 85 断言通过，console 0 error，确认前后 localStorage 对比见报告；另以新 Chromium 上下文恢复持久存储并重新打开标题，确认旧「继续游戏」禁用、手动槽仍可读（未做原生应用强杀） |
| `pnpm check` | 通过：`pnpm typecheck`；vitest **156 files / 1597 tests**；`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782** |

验收 URL：`/`（正式标题）、`/?stage=scene.title&hud=0`（预览标题）。验收最低项：
无进度点「开始游戏」直接进开幕；有进度时「继续游戏」在「新的游戏」上方且显示检查点；
「新的游戏」→ 确认卡 → 取消后仍有检查点且 localStorage 不变 → 再确认 → prologue 启动、
run 回 Lv.1、检查点被清除、手动槽字节不变；390 / 1200 宽度下按钮不越界；console 0 error。

## 15. A04 限时选项窗倒计时（2026-12-14）

用户目标：御膳房的限时应答（搭话 2.5 秒）与「看，飞机！」（5 秒，错过一次后补问 3 秒）
要显示清晰的剩余时间 / 进度条；剩余时间必须与真正的超时同源；窗口关闭后不留旧计时；
普通无时限选项保持不显示计时；不改现有时限、剧情、疑心、超时判定与存档格式。

| 项 | 结果 |
| --- | --- |
| 选项层唯一入口 | `src/ui/story-choice.ts` 新增可选 `StoryChoiceOptions.timeLimit`（`totalMs` / `remainingMs()` / 可选 `label`、`warnAtMs`）。传了才在标题下建「限时应答 / 限时接话 + 剩余 X.X 秒 + 进度条」；不传时**一个计时节点都不建** |
| 显示真值 | `syncChoiceCountdown()` 每帧把 `answerTimer` / `flightTimer` 的 `getRemaining()` 写进 `choiceRemainingMs`，选项层只读这个 ref。**唯一写入点**；进度条分母与 `delayedCall` 的时限是同一个常量 / 入参（2.5 / 5 / 3 秒），没有第二条 `windowMs - elapsed` 计时线 |
| 读数格式 | `src/ui/choice-countdown.ts`（纯函数）：钳进 `0..总时长`（负数 / NaN→0，超界→满格，总时长非法→按 1ms 防除零）；文案 `ceil` 到 0.1 秒（还剩 40ms 显示 0.1，不提前显示 0.0）；≤ 总时长 30% 转 `danger` 色 |
| 布局 | 复用 `card-kit` 的 `progressBar`（轨道 `surfaceHover`、填充主题金、高 10）与 `AVM_THEME` 令牌；读数节点命名 `choice-countdown-value`、填充块 `choice-countdown-fill`，验收脚本读名字与 `scaleX` 断言「显示值 = 比例 × 总时长」 |
| 交互不变 | 未动 `autoFocus`（应答 / 飞机仍走缺省 `true`，一键应声；prep / 提问仍 `false`）、`dismissible: false`、`scrim: 0.22`、`modal.widget.setScrollFactor(0)`；按钮仍然不编号 |
| 不穿透 | 模态开着时按方向键、点画面都不移动玩家、不点掉选项（取证断言）；选完 / 超时后窗口关闭，计时节点随退场从树上消失 |
| 清理 | `resetState()` 与 SHUTDOWN 把读数归零并收掉两个模态 + 计时器；场景实例复用不会先闪一帧旧读数 |
| 普通选项 | 寝室 prep 四选项实机走到（`?stage=scene.ch01.dorm&phase=naming` → prep → 小白交互）：计时节点数 = 0，菜单里没有「X.X 秒」 |
| reduced motion | 倒计时只做数值更新 + 静态变色，**没有 tween / 闪烁 / 缩放**，所以 reduced 下不需要额外分支；另以 `prefers-reduced-motion: reduce` 单独跑了一遍（读数照常递减、触屏仍可选） |
| 不改的东西 | 时限常量、剧情台词、疑心与超时判定、存档格式（无新增字段 / 未改版本） |
| 护栏 | `test/ch01-choice-countdown.test.ts`（16 例：比例 / 边界 / 文案 / 警示色 / 普通选项无计时 / 同源 / 清理）；`test/beautify-wp5-menus.test.ts` 继续守「选项层不自己起计时器 / 不写 tween / 不写十六进制色」 |
| 实机取证 | `.evidence/docs/screenshots/ui-20261213/A04/`：独立 Chromium + 脚本内动态 Vite；390×844 DPR2.2 触屏与 1200×648 桌面；23 张图 + `report.json` **77 / 77** 断言通过、console 0 error、预览 localStorage 前后一致。覆盖 2.5 / 5 / 3 秒的开始 / 中段 / 即将超时、正常选择（桌面 Enter、触屏真实点按）、超时结果、普通四选项、reduced-motion |
| `pnpm check` | 通过：`pnpm typecheck`；vitest **157 files / 1613 tests**；`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782** |

验收 URL：`/?stage=scene.ch01.kitchen&phase=follow&hud=0`（2.5 秒应答）、
`/?stage=scene.ch01.kitchen&phase=flight&hud=0`（5 秒 → 超时 → 3 秒）、
`/?stage=scene.ch01.dorm&phase=naming&hud=0`（走到 prep 四选项，验普通选项无计时）。
验收最低项：两处限时窗都显示读数 + 进度条且读数与比例一致；2.5 秒窗超时只 +1 疑心、
5 秒窗超时后 `flightAttempt === 1` 并补开 3 秒窗；超时 / 选择后没有计时节点残留；
prep 四选项没有计时；console 0 error；预览不写盘。

**未验证 / 边界**：①没有单独取证空格键（Compose 的 Space 与 Enter 走同一个
`Widget.activate()`，本次未改焦点 / 按键路径，只实测了 Enter 与触屏）；②只在桌面 Chromium
的设备模拟（390×844 DPR2.2 / 1200×648）上跑，未上真机 APK / 原生 WebView；
③倒计时读数在打开后的首帧可能读到 2.4（`getRemaining()` 已走掉 0.1 秒），断言按 2.3–2.5 取。

**既有观察（A04 当时未修改，已由 §15-1 修复）**：`resolveAnswer()` 只写 `this.followSuspicion`，
而每帧的 `updateFollowSuspicion()` 用 `followSuspicionState.suspicion` 回写——超时 +1
在超时对话期间可读（取证断言到 1），世界恢复的下一帧会被盖回 0。取证报告里
`windows['*:answer:suspicion']` 记录了 `afterTimeout: 1 → afterPickResume: 0`。
A04 按授权范围只如实记录，修它在下一小节的补修里完成。

### 15-1 A04 补修：疑心收敛为一个权威状态（2026-12-14）

A04 验收发现的独立缺陷：`resolveAnswer` 超时 +1 后，恢复移动时被另一个旧状态回写归零。

| 项 | 结果 |
| --- | --- |
| 根因 | 场景里有两份疑心：可写字段 `followSuspicion` 与 `FollowSuspicionState.suspicion`。应答只写字段；每帧 `nextFollowSuspicion(followSuspicionState)` 用**旧的** `suspicion`（0）算出 0 再写回字段——恢复世界的第一帧就把超时的 +1 冲掉 |
| 修法 | 删除可写字段，改为只读 getter（`get followSuspicion() { return this.followSuspicionState.suspicion }`）。**应答**走新纯函数 `applyFollowAnswer(state, missed)`（内部仍用原 `nextSuspicion`，返回整份状态：计时器清零、`armed`/`behindSeen` 走位历史保留）；**走位**仍走原 `nextFollowSuspicion`。两处都只写同一个 `followSuspicionState`，没有第二份可写计数 |
| 保持原语义 | 三次应答任一应声都行、只有超时 +1；满 3 提前进场且只触发一次（`followEarlyTriggered` 一次性闩不变）；跟丢 4.5 格/2 秒、领先 1.5 格/1.2 秒阈值不动；2.5/5/3 秒时限、台词、剧情、存档格式一个字没改；**不加调试 UI，也不向玩家显示疑心数值** |
| 复位 | `resetState()` / `startFollow()` / `beginFollowRetry()` 都只做 `followSuspicionState = FOLLOW_SUSPICION_INITIAL`（原来那行 `this.followSuspicion = 0` 已删，避免「清零只清了一份」）|
| 单测 | `test/ch01-kitchen-follow.test.ts` 新增 6 例（文件内「A04 补修 · 疑心只有一个权威状态」）：①超时 +1 后 3000ms×16ms 逐帧走位仍为 1（缺陷本体）②超时/应声/走位多轮交叉只按规则累加 ③应答保持 `armed`/`behindSeen`、只清计时器 ④满 3 封顶、提前分支一次性闩 ⑤起手/失败重开/`resetState` 都归零且场景无第二份可写计数 ⑥走位与应答同源接线。另把两条源码级断言更新到新写法（`applyFollowAnswer(this.followSuspicionState, missed)`、`not.toMatch(/this\.followSuspicion\s*=/`)）|
| 实机取证 | `.evidence/docs/screenshots/ui-20261213/A04-suspicion/`（脚本 `verify-a04b-suspicion-2026-12-14.mjs` + `report.json`）：手机 390×844 DPR2.2 触屏与桌面 1200×648 各跑三条路径，**85 / 85** 断言通过、console **0** error、预览 localStorage 前后一致。28 张图。对话推进由脚本发回车（游戏自己的「补全 / 继续」键），选项仍是真实点按（触屏）/ 回车（桌面）；另用触屏点按面板复核过「补全 → 继续」正常推进 |
| 恢复移动后跨帧采样 | 首次超时后跟到第二处应答点，手机采样 38 次、桌面 39 次，跨度 3.1–3.2 秒，疑心均为 1（`report.frames['*:resume-after-timeout']`）。正常应声后再走位，两端各采样 39 次仍全为 1（`*:resume-after-answer`）。脚本轮询间隔约 80ms，未采集每个渲染帧。 |
| 三次超时提前分支 | 三次刷满 2.5 秒窗 → 疑心 1 → 2 → 3，`followEarlyTriggered === true`、`phase === 'flight'`、从「你以前从来不这么敷衍我」接（截图 `*-early-branch.png`）；满 3 后再跑 1.2 秒仍为 3 且只有这一条分支；整段没有出现过门卫核验台词（提前分支真的跳过了它）|
| 重试 | 提前分支里两次错过「看，飞机！」（5 秒 → `flightAttempt === 1` → 3 秒）→ 失败卡「老麦起了疑心」→ 点「再进去」重开：`phase === 'flight'`、疑心 **0**、`followEarlyTriggered === false`、门前停步播的是 0 疑心版「怎么这么顺着我」（没有「魂不守舍」，截图 `*-retry-reset-0.png`）|
| 正常三答走门卫 | 三处都不超时 → 疑心全程 0 → 老麦走到 (15,8) 播门卫核验（截图 `*-normal-guard.png` 停在「身份核验。御厨·老肯。」，说话人是门外「矿工」——门卫不出场），提前分支没被误触发 |
| 不改的东西 | 时限常量 / 剧情台词 / 跟丢与领先阈值 / 应答窗口 / 存档格式（无新增字段）；疑心仍不显示数字，场景里也没有新增调试 UI |
| `pnpm check` | 通过：`pnpm typecheck`；vitest **165 files / 1668 tests**；`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782** |

验收 URL：`/?stage=scene.ch01.kitchen&phase=follow&hud=0`（三处应答 → 门卫 → 门前）。
验收最低项：超时 +1 在恢复移动的**实际游戏帧**里保持；正常应声不再把它归零或再加一；
三次超时进入提前分支且只触发一次；失败重开清零；正常三答走门卫；console 0 error；预览不写盘。

**未验证 / 边界**：①只在桌面 Chromium 的设备模拟（390×844 DPR2.2 / 1200×648）上跑，
未上真机 APK / 原生 WebView；②走位采样只覆盖「跟丢 / 紧跟」两条常规路径，
没有在真实对局里复现「跟丢 2 秒 + 领先 1.2 秒」同时满溢的极端帧（纯函数单测覆盖了交叉）；
③门卫之后到「看，飞机！」成功刺杀这一段沿用 A04/邮件 255 的既有取证，本次没重跑完整收尾。

## 16. A05 标题 / 剧情选择 / 探索 HUD：触控热区、字号、安全区与平板留白（2026-12-14）

> 以下是 `c15631d` 的历史记录，当时只修了箭头，未完成按钮热区调整。按钮尺寸与验收结论由 §19 取代。

用户目标：检查按钮/交互点击热区、字体最小字号、安全区适配，以及 788×1288 平板竖屏的
两侧留白；优先第一章标题、剧情选择、菜单/探索 HUD；不改玩法、存档格式与设计风格。

验收 URL：`/?stage=scene.title&hud=0`、`/?stage=scene.ch01.kitchen&phase=explore&hud=0`、
`/?stage=scene.ch01.dorm&phase=naming&hud=0`（走到 prep 四选项）、
`/?stage=scene.ch01.kitchen&phase=follow&hud=0`（跟到 2.5 秒应答）。

| 视口 | canvas（CSS） | 设计高 | 左右留白 | md 按钮高 | 菜单图标 | 最小可见字号（xs） | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 390×844 DPR2.2 | 390×843.9 | 1558 | 0 | 36.8（68 设计） | 30.3（56 设计） | 9.75（18 设计） | 铺满、热区边缘可用 |
| 788×1288 DPR2 | 708.4×1288 | 1309 | 39.8×2 | 66.9 | 55.1 | 17.7 | 内容居中，侧留白为已知取舍 |
| 1200×648 DPR1 | 356.4×648 | 1309 | 421.8×2 | 33.7 | 27.7 | 8.9 | 竖屏设计横屏居留边 |

| 项 | 结果 |
| --- | --- |
| 热区 | Compose `Button` / `Panel` 的命中区 = 布局矩形（`enablePointerInput()` 用 `appliedRect` 建矩形）。实机：标题主按钮左上/右下内缩 4px 可点、外侧 6px 不触发；探索菜单图标左上/右下内缩 3px 都能开菜单。**不为了让 CSS 尺寸到 44/48 而放大既有按钮**：720 设计宽缩到 390 时 md=68 设计 px 就是 36.8 CSS px，这是整套 UI 的共同比例 |
| 字号 | 标题、四选项、菜单、探索 HUD 的可见 Label 全部 ≥ 主题 `xs=18` 设计 px；按钮文字 24/26 设计 px；验收遍历 `Label.truncated` 与 Button label 宽度，0 截断、0 溢出。18 设计 px 只用于版权、版本、检查点与提示等次要信息 |
| 安全区 | `MVVMPlugin.configure({ safeArea: true })` + `UIRoot` 把 `env(safe-area-inset-*)` 换成设计 px padding。Chromium 不支持 `Emulation.setSafeAreaInsets`，按同一路径给根节点写 47/34 CSS（手机，≈87/63 设计）与 24/20（平板）并 `flushLayout()`：标题/HUD 都在安全框内，底部操作键在底部安全边之上；原生摇杆底边余量 76 设计 px > 63 |
| 平板 788×1288 | 理想设计高只有 1177，但固定镜头寝室要 1309（`MIN_DESIGN_HEIGHT` = 房间底边 1274.18 + 34）；FIT 后画布 708.4×1288、左右各 39.8px。**这是已知取舍，不把下限改回 1100**（会切南墙/门）。点击坐标按 `canvas.left` 映射，实测标题与菜单图标边缘点击都正确；所有命名控件与选项按钮都在画布内 |
| 生产改动 | 只有一处：任务追踪的**边界箭头**是屏幕层、不经过 Compose padding，过去固定内缩 68 设计 px；顶部朝上的箭头尖端会落在刘海/状态栏里（模拟 47 CSS 安全区时箭头仍停在 y=68 设计）。现在 `placeQuestMarker()` 逐边加 `UIRoot.safeAreaInsets`（`QuestMarkerFrame.safeInsets`，寝室/御膳房每帧传入），模拟手机顶部箭头从 y=68 移到 y=155，整支箭头（含 66.6 设计 px 荧光）落在安全边内 |
| 不改的东西 | 字号令牌、按钮尺寸、间距、选项层自动聚焦/时限、存档格式、任务目标选择与箭头样式；热区/字号检查没有发现其他需要改代码的真实问题 |
| 护栏 | `test/quest-marker.test.ts`（安全区逐边推进 / 安全矩形反转不画 / 箭头本体内）；`test/ui-a05-viewport-letterbox.test.ts`（390/788/1200 的 FIT 几何、平板侧留白、安全区不重复内缩） |
| 实机取证 | `.evidence/docs/screenshots/ui-20261213/A05/`：`verify-a05-ui-contract-2026-12-14.mjs`（动态 Vite + 独立 Chromium + `finally` 关闭），`report.json` **215 / 215** 断言通过、console 0 error、预览 localStorage 前后一致，24 张图（标题/有进度标题/确认卡/探索/菜单/四选项/限时应答/安全区模拟 × 三视口） |
| `pnpm check` | 通过：`pnpm typecheck`；vitest **158 files / 1620 tests**；`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782** |

**未验证 / 边界**：

1. Chromium 无法真正产生 `env(safe-area-inset-*)`（CDP `Emulation.setSafeAreaInsets` 不存在），
   安全区只验证了「设计 px padding + insets 写进根节点后的布局/箭头位置」，没有上真机刘海屏；
   原生 Android WebView / iPhone 仍未跑。
2. 788×1288 的 39.8px 侧留白是 `MIN_DESIGN_HEIGHT=1309` 的既定代价，本轮只验证内容与点击不丢，
   **没有**为了铺满而改设计高/相机（那会切寝室或改动整套 720 宽 UI）。
3. 任务星标（目标在屏内）仍是世界坐标，可能落在刘海下；本轮只修了屏幕层边界箭头的安全区。
4. 战斗 HUD 的 `行动表` 等原生文字是 14–16 设计 px，低于主题 xs；不在 A05 的
   标题/选项/菜单/探索 HUD 范围，未改。
5. 触屏热区用 Playwright `touchscreen.tap`（真实触摸事件，但不是真手指）；未做多点/滑动误触测试。

## 17. A07 御膳房交互提示去重（2026-12-14）

用户目标（2026-12-13《游戏界面与操作优化分析》A07「御膳房交互提示去重」）：
寝室已经完成交互提示去重，御膳房仍然同时有「场景交互文字 / 交互金圈 / 右下操作按钮 /
任务星标 / 顶部任务目标」在表达同一个动作。职责应分成：顶部任务=要做什么、场景星标=目标
在哪里、物体金圈=正在和哪个对象交互、右下按钮=按下之后会发生什么、临时提示=为什么现在
不能操作。原始例子：靠近传膳门时门口金圈亮起、右下按钮显示「查看传膳门」，场景里不再额外
重复一行「查看传膳门」；但远距离指引（未靠近屏风时提示屏风、端菜前指出案台）必须保留。

验收 URL：`/?stage=scene.ch01.kitchen&phase=explore&spot=gate&hud=0`（传膳门）、
`/?stage=scene.ch01.kitchen&phase=explore&spot=hay&hud=0`（干草堆双击）、
`/?stage=scene.ch01.kitchen&phase=hide&spot=gate&hud=0`（屏风远距离标记）。

| 项 | 行为契约 |
| --- | --- |
| 世界层 | 御膳房世界里那条同名交互提示文字（`promptText`）整条删除；靠近交互物/躲藏点时只显示金圈（`highlightRing`），不再在 `at + (69, -108)` 画一行文字。金圈位置与打开时机不变 |
| 右下按钮 | **动作名 + 键位的唯一出口**。场景在 `updateNear()` 里统一写 `interactLabel.value = interactHint(label)`：桌面 `[E] 查看传膳门`，手机/平板只显示「查看传膳门」；HUD 原样渲染，不自己判设备。`interactHint()` 仍是唯一键位文案入口，场景不手写 `[E]` |
| 职责分层 | 顶部任务目标（`objective`）保留且不动；任务星标 / 屏风「◆ 躲到屏风后」/ 案台「◆ 端起黄金脆皮鸡」/ 交互金圈全部保留。被删的只有「和右下按钮同名的世界文字」 |
| 躲藏态 | 进藏后按钮文案切到 `离开`（桌面 `[E] 离开`）；出藏后回到「躲进干草堆」等动作名。世界里不再出现第二行「离开」 |
| 连续触发 | 键盘 `keydown-E` 先 `preventDefault()` 再 `event.repeat` 早退；`interact()` 对 `dialogue / cardVisible / ended / warping / strikePlaying / encountering / doorOpening / beatLock` 早退；进藏设 450ms `hideCooldownUntil`，双击交互不会「进藏→立刻出藏」。不新增全局防抖 |
| 合法后续 | 单次 E / 触屏点按仍能推门、进藏；对话中 Enter 仍推进台词；双击保护期过后单点「离开」仍能出藏 |
| 明确保留 | 攻击目标头顶的 `[K] 偷袭` / `[K] 攻击` 世界文字**本轮不删**：它同时承担「选中了哪一只」的目标定位，属于 A08「偷袭与攻击状态强化」的范围。A07 只去重通用交互提示，不宣称「御膳房世界层已无任何文字」 |
| 不改的东西 | 剧情判定、怪物数值、存档格式、A01–A06 的教程/移动/控制锁/限时窗/热区字号契约均未动 |

**真值文件**：`src/scenes/ch01-kitchen-scene.ts`（`updateNear()` 的按钮文案分流、
`showInteractRing()` 只定位金圈、`onInteractKey()` 的 repeat 闸门、`interact()` 的
`hideCooldownUntil`）、`src/ui/interaction-hint.ts`、`src/ui/ch01-kitchen-hud.ts`
（`kitchen-key-interact` 只渲染 `model.interactLabel.value`）。

**护栏**：`test/ch01-kitchen-interact-dedup.test.ts`（6 例：世界无提示文字 / 金圈只定位 /
按钮唯一出口 / 远距离指引保留 / 连续触发三道闸门 / 不活跃幕复位）；既有
`test/ch01-kitchen-fetch-food.test.ts`、`test/ch01-kitchen-hide-flow.test.ts`、
`test/beautify-wp4-kitchen.test.ts`、`test/interaction-hint.test.ts` 同步更新并通过。

**实机取证**：`.evidence/docs/screenshots/ui-20261213/A07/`
（`verify-a07-interact-dedup-2026-12-14.mjs`：动态 Vite + 独立 Chromium + `finally` 关闭）。
390×844 DPR2.2 触屏、788×1288 DPR2 平板、1200×648 桌面各跑一遍；真实键盘 E / Enter、
真实 CDP 触摸点按与双击。`report.json` **55 / 55** 断言通过、console 0 error、
预览 localStorage 前后均为 `{}`。截图 13 张（修复后）+ 2 张修复前对照：
修复前手机世界文字「查看传膳门」与右下按钮同名、桌面世界文字为 `[E] 查看传膳门`；
修复后世界层无同名文字，手机按钮「查看传膳门」、桌面按钮 `[E] 查看传膳门`。

**`pnpm check`**：通过（`pnpm typecheck`；vitest **159 files / 1631 tests**；
`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782**）。

**未验证 / 边界**：

1. `phase=return` 的「◆ 端起黄金脆皮鸡」远距离标记没有在预览里单独直拍——`return` 不是
   合法预览 phase（项目刻意不为验收扩 phase）；它由 `test/ch01-kitchen-interact-dedup.test.ts`
   的源码断言守 `KITCHEN_FETCH_FOOD_MARKER` / `syncHideMarker`，但本轮没有跑完整端菜流程。
2. 攻击目标头顶 `[K] 偷袭` / `[K] 攻击` 文字保留（理由见上）；它仍与右下攻击按钮的动作名
   有语义重叠，留给 A08 统一（**已由 §18 落地**：头顶改为 `◆ 目标名 · 状态`，动作与键位只在底栏）。
3. 只在桌面 Chromium 的设备模拟上跑（390×844 DPR2.2 / 788×1288 DPR2 / 1200×648），
   未上真机 APK / Android WebView / iPhone；触摸是 CDP `Input.dispatchTouchEvent`，
   不是真手指，未覆盖多点触控与滑动误触。
4. 连续触发只用 Playwright 的快速重按与 CDP `autoRepeat` 模拟，未覆盖不同系统/键盘的
   长按重复节奏差异；`interactHint()` 的 `isTouchUi()` 有进程级缓存，未测同页切换设备形态。
5. 没有做完整的「标题→开幕→寝室→金殿→御膳房→跟踪→躲藏→端菜→应答→结束卡」全流程；
   本轮只从御膳房三个预览点进入，确认交互去重与单点/重复触发边界。

## 18. A08 偷袭与攻击状态强化（2026-12-14）

用户目标（2026-12-13《游戏界面与操作优化分析》A08，原文 530–556 行）：
保留攻击目标定位，优化「可偷袭 / 普通攻击 / 目标选择」状态反馈，去掉头顶与底部动作文案重复；
六态必须一眼可分：没有目标、可以攻击、可以偷袭、敌人起疑、正在追击、伪装期间；
**不改变任何战斗判定规则**。

验收 URL：`/?stage=scene.ch01.kitchen&phase=explore&spot=kitchen&hud=0`（无目标）、
`...&spot=backstab`（背后）、`...&spot=larder`（库房侧面）、`...&spot=gate`（交互 E）。

| 项 | 行为契约 |
| --- | --- |
| 头顶 | 只写 `◆ 目标名 · 背袭/交战/先手/遭遇`，挂在目标名字左/右侧（避开 `?`/`!` 气泡）；不再写 `[K] 偷袭` / `[K] 攻击`。名字保留，确保多怪贴身时仍能看出「选中了哪一只」 |
| 目标高亮 | 目标脚底一圈高亮环：可偷袭金色最亮并呼吸，普通攻击暗红最克制，起疑琥珀、追击朱红；失去目标/伪装时与徽标一起收掉 |
| 底部 | 动作名 + 键位的唯一出口：`interactHint(attackVerbFor(state), BACKSTAB_KEY)`，桌面 `[K] 偷袭` / `[K] 攻击`，触屏只动作名；按钮与图标颜色由 `attackState` 驱动（灰 / 暗红 / 金 / 琥珀 / 朱红） |
| 判定同源 | `updateNear()` 与 `onAttack()` 都读 `engagementFor()`，内部唯一调 `resolveEngagement()`；`attackStateFromReason()` 只映射 `reason`（backstab/suspicious/chase/proactive），UI 不另写背后/警觉/先手判定。`resolveEngagement()`、`canBackstab()`、`ATTACK_RANGE_TILES` 一个字没改 |
| 起疑 / 追击 | `?` → 琥珀 + `先手`；`!` → 朱红 + `遭遇`；动作名仍「攻击」，与实际结算（我方先手 / 按速度）一致 |
| 伪装 | 背刺成功后的 10 秒 `stealthDisguised` 隐藏攻击键并保留同尺寸占位（潜行/交互不跳位），头顶电子屏倒计时照旧；第四幕「善变」60 秒是另一套，不混用 |
| 草堆 | 已躲藏但老肯走到草堆（`haystackReady`）也给出可偷袭状态：底部「偷袭」、头顶 `◆ 老肯 · 背袭`（旧实现这条路径会挂着「攻击」） |
| 目标切换 / 失范围 | 换到 2.2 格内另一只时徽标名字与状态立即更新；离开范围时徽标、高亮环、按钮可用态一起复位 |
| 颜色 / 动效 | 颜色只取 `AVM_THEME` / `AVM_STATE_COLORS`；切换目标短促放大、可偷袭脚底环呼吸；`prefers-reduced-motion` 下只换字/换色（徽标 scale=1、环 alpha=1），不放大不呼吸 |
| 不新增防抖 | 只沿用 `event.repeat` 早退与 `onAttack()` 既有闸门；本轮没有新增 debounce / throttle |
| 音效 | 原文「可偷袭短促提示音」**本轮未做**，留给后续音频项；其余五态反馈已落地 |

**真值文件**：`src/ui/attack-target.ts`（`AttackFeedbackState` / `attackStateFromReason()` /
`attackTargetHint()` / `attackVerbFor()` / `attackToneColor()` / `attackToneAlpha()`）、
`src/scenes/ch01-kitchen-scene.ts`（`engagementFor()` / `syncAttackFeedback()` /
`playAttackFeedbackSwitch()` / `hideAttackFeedback()` / `updateNear()`）、
`src/ui/ch01-kitchen-hud.ts`（`attackState` → `labelColor` / icon tint）、
`src/theme/theme.ts`（`AVM_STATE_COLORS.attack/chase`）。

**护栏**：`test/attack-target.test.ts`（5 例：reason 映射 / 动作词不混状态 / 徽标不含动作与键位 /
五态颜色全不同且取主题令牌 / 环透明度）、`test/ch01-kitchen-attack-feedback.test.ts`
（7 例：世界层无动作文案 / 底部唯一出口 / 判定同源且 `resolveEngagement` 只有一处调用 /
六态接入 HUD / 目标定位与高亮环 / reduced-motion 与无防抖 / 草堆可偷袭态）。
既有 `test/kitchen-input-bindings.test.ts`、`test/beautify-wp4-kitchen.test.ts`、
`test/ch01-kitchen-interact-dedup.test.ts` 同步更新并通过。

**实机取证**：`.evidence/docs/screenshots/ui-20261213/A08/`
（`verify-a08-attack-feedback-2026-12-14.mjs`：动态 Vite + 独立 Chromium + `finally` 关闭；
before 用 `453ca59` 独立 worktree，after 用当前工作树）。
390×844 DPR2.2 触屏与 1200×648 桌面各跑一遍；真实传送只用于摆位（DEV `__avmKitchen().teleport`），
攻击/交互仍走真实键位/按钮。覆盖无目标、可偷袭、普通攻击、起疑、追击、伪装、目标切换、失去范围；
桌面 K / 手机点按攻击键背袭后进入 10 秒伪装（不进战斗），正面攻击仍进 `battle-ch01`，
E / 手机点交互键仍能打开传膳门对话。另有 reduced-motion 393 宽一次。
`report.json` **94 / 94** 断言通过、console 0 error、预览 localStorage 前后均为 `{}`；
截图 21 张 after（含 gate/battle/reduced-motion）+ 6 张 before（手机/桌面 × 无目标/背袭/正面），共 27 张。

修复前（`453ca59`）对照：手机头顶 `偷袭` 与右下按钮 `偷袭` 同名；桌面头顶 `[K] 偷袭` /
`[K] 攻击` 与底部动作名重复，且没有任何「先手/遭遇」提示；攻击键固定鎏金底，三态无法一眼分开。

**`pnpm check`**：通过（`pnpm typecheck`；vitest **161 files / 1643 tests**；
`assets:check` **332 key / 332 url**；`assets:pass` 可走格 **509 / 1782**）。

**未验证 / 边界**：

1. 原文「可以偷袭：短促提示音」未做（lead 已明确音效可留后续）；目标「边缘微亮」以**脚底高亮环 +
   头顶徽标**实现，没有给敌人 sprite 做描边/自发光（避免与受击红闪、溶解淡出抢 tint）。
2. 只在桌面 Chromium 的设备模拟上跑（390×844 DPR2.2 / 1200×648），未上真机 APK / Android WebView /
   iPhone；触摸是 CDP 触摸点按，不是真手指。
3. 起疑 / 追击是让静止御厨真实看见玩家后等到 `?` / `!` 抓拍；窗口较短，取证脚本在抓拍瞬间暂停
   Phaser loop，再恢复并传送离开，**没有**为了截图改 `PatrolUnit` 的 alert/phase。
4. 目标切换用「御厨 → 库房站桩太监」两次传送验证（目标 id / 名字 / 颜色都换），没有覆盖
   「两只怪同时在 2.2 格内反复抢最近目标」的极端站位。
5. 没有做完整「标题→开幕→寝室→金殿→御膳房→跟踪→躲藏→端菜→应答→结束卡」全流程；
   本轮从御膳房预览点进入，重点验证攻击状态与实际 K/E 行为。
6. 背袭伪装只验了「攻击键隐藏 + 10 秒倒计时 + 不进战斗」，没有在伪装期继续走位/被视锥扫到的长流程。

## 19. A05 补做：手机按钮热区（2026-12-14，基线 `2123252`）

按 `UI-REVIEW-0.1.93.md` 84–121 校准**按钮**。`src/theme/touch-layout.ts` 取触屏模式和 FIT 后的
`min(cssWidth / 720, cssHeight / designHeight)`，不乘 DPR。通用按钮至少 44 CSS px，探索与战斗动作键
目标 46、相邻键间目标 7。直接排大 Compose 矩形：`Widget.enablePointerInput`、InputRouter 和
`isPointerOnUiControl` 仍共用布局边界，不叠第二套透明按钮，不改 vendor、存档、战斗和探索判定。

- 汉堡三条线保持原尺寸，透明 Panel 扩大。页眉按钮行保留显式宽度，左列只取安全框剩余宽度，
  对话时隐藏地图不再多出零宽占位的 gap。触屏页眉按钮之间的空隙不激活控件、也不推进对白。
- 御膳房隐藏攻击键仍留等大占位。战斗五键在 A05 时平分可用宽度，B01 起按 §22 分配主键宽度，保留本节热区和战场底部预算。
  背包三筛选、物品列表、属性、任务行、寝室交互、开幕图标、标题与选项复用同一触屏尺寸。
- 390×844 上的旧边界外实操（以下坐标为**设计 px**）：菜单 `x=618`（旧左边 640）打开菜单；
  传膳门 `y=1455`（旧顶 1470）只进首句；背袭 `y=1356`（旧顶 1398）进入伪装，点空位无动作，
  10 秒后原位恢复。后两项在 `extra.json`；背袭用 DEV `teleport(10,10)` 摆位，不改敌人状态，实际触摸触发。

**Chromium 测量（CSS px）**：菜单为方形边长，md 取标题主键，三键/五键列为高度，间距取相邻命中矩形净距。

| 视口 / DPR | 画布宽 | 菜单 | md | 御膳房三键 | 战斗五键 | 三键 / 五键间距 |
|---|---:|---:|---:|---:|---:|---:|
| 修改前 390×844 / 2.2 | 390 | 30.33 | 36.83 | 34.67 | 36.83 | 4.33 / 3.25 |
| 360×800 / 3 | 360 | 44.50 | 44.50 | 46.00 | 46.00 | 7.00 / 7.00 |
| 390×844 / 2.2 | 390 | 44.42 | 44.42 | 46.04 | 46.04 | 7.04 / 7.04 |
| 394×852 / 2.75 | 393.98 | 44.32 | 44.32 | 46.51 | 46.51 | 7.11 / 7.11 |
| 430×932 / 3 | 429.88 | 44.18 | 44.18 | 46.57 | 46.57 | 7.16 / 7.16 |
| 788×1288 / 2 | 708.44 | 55.10 | 66.91 | 46.25 | 46.25 | 7.87 / 7.87 |
| 桌面 1200×648 / 1 | 356.42 | 27.72 | 33.66 | 31.68 | 33.66 | 3.96 / 2.97 |

**结果**：两组脚本共 389 项断言通过，页面与 console 错误 0；修改前 6 张、修改后 83 + 6 张。
六视口从 `scene.title`、`scene.ch01.kitchen`（explore / follow）、`battle.ch01.kitchen`（mid）进入，
检查标题设置、菜单角色/物品/筛选、探索与战斗键间空隙、移动与取消、技能窗打开与取消、记录与跳过不推进对话、
伪装隐藏键不串位、根安全区（上 47 / 下 34 / 左右各 8 CSS）的探索与战斗布局。五档触屏另用 CDP 同时按两点，
第一指推摇杆、第二指点潜行，第二指抬起后摇杆仍活动，第一指抬起后复位。`pnpm check` 通过：162 文件、
1650 用例；资源 332 key / 332 url，可走格 509 / 1782。

取证目录 `.evidence/docs/screenshots/ui-20261213/A05-hit/`（本地，不提交），保留 §16 的旧目录。
从项目根运行（需要 Playwright Chromium，`PLAYWRIGHT_CORE` 可指定本机 `index.mjs`）：

```sh
E=.evidence/docs/screenshots/ui-20261213/A05-hit
node "$E/check.mjs"                    # after.json、after-宽度-场景.png
ONLY=390 node "$E/check.mjs" --extra   # extra.json、extra-390-*.png
node "$E/report.mjs"                  # report.json，合并统计和 CSS 尺寸
# before.json 与 before-390-*.png 在修改前用 ONLY=390 node "$E/check.mjs" --before 采集，仅在旧基线复现
```

**范围限制**：舞台预览与 Chromium 设备模拟，不是 APK、WebView、真机手势或正式全流程。安全区用
UIRoot padding/insets 模拟，不等同系统刘海。按钮检查不含音量滑杆、原生战场目标、字号或所有剧情分支；
极小横屏窗口为避免挤坏同排控件，换算比例下限 0.48，不承诺这些窗口仍满足 44 CSS px。技能窗的攻击道具
说明原本限制两行，六视口均测得三行描述末行被截断（非按钮标签，见 `report.json`），留给 B03。

## 20. A09 御膳房原地观察原型（2026-12-14，基线 `80c5b8e`）

仅在 `explore` 可自由移动时从右侧空白处滑动，桌面用鼠标左键拖动。移动与观察按不同指针分工，16 设计 px 内轻触不转向。触屏教程前两行现为「左手推摇杆移动，墙会挡住视线。」「右侧空白滑动转向，右上看地图。」桌面保留 R 跑步和墙体说明，第二行提示拖鼠标。此前 A01、A02 的首两行记录为历史版本。换手预留在手势层，未加设置。具体操作见 `design/ux/interaction-patterns.md` A09。

**复跑**　在项目根目录执行 `node .evidence/docs/screenshots/ui-20261213/A09/check.mjs`。依赖本机 Playwright Chromium 与 Python Pillow，可用 `PLAYWRIGHT_CORE` 指定 `index.mjs` 路径。脚本启动本地 Vite 并读取实际端口，`finally` 中关闭 Chromium 与 Vite。入口 `?stage=scene.ch01.kitchen&phase=explore&hud=0&seed=7`，减弱动效开启。结果同目录 `report.json`，截图按 CSS 像素保存。

Chromium 153.0.8010.12 共 131/131 项通过。触屏 390×844 DPR 2.2 主验 40 项，360×800 DPR 3、394×852 DPR 2.75、430×932 DPR 3、788×1288 DPR 2 各 17 项，桌面 1200×648 DPR 1 验 23 项。六组预览的 localStorage 均为空，未观察到 `setItem` 调用。

| 390 宽实操 | 记录 |
|---|---|
| 原地环顾 | `390-00-start.png` 至 `390-07-hold.png`，上 → 右上 → 右 → 右下 → 下 → 左下 → 左，松手保持左。坐标始终 (624, 5328)，速度 0。上、右、下、左的当前可见格数分别为 52、254、95、29。 |
| 双指并发 | 摇杆 id 1 向右，观察 id 2 向下，采样 (749.00, 5328.05)，速度 250。松开观察，采样 (899.00, 5328.11)，朝右，速度仍为 250。移动采样点随帧时变化。见 `390-08-dual.png`、`390-09-follow.png` 及上述十帧合成的 `look.gif`。反向按下且先松摇杆也通过。 |
| 近墙 | 用 DEV `teleport(6,54)` 定位，实际滑动，坐标保持 (624, 5232)。背墙朝下可见 114 格，朝上可见 24 格，首层墙 (6,53) 可见，后排 (6,52) 不可见。见 `390-wall-away.png`、`390-wall-facing.png`。未改视距、墙面、迷雾、攻击、追击、剧情或存档格式。 |
| 隔离和恢复 | 禁用攻击、底栏缝隙、顶栏缝隙、左侧空白拖入、滑入菜单、地图关闭手势均未抢输入。按住观察再用第二指开地图或菜单，关闭后旧指不能续拖。触屏加键盘、双指取消、派发窗口 blur、重入 follow 剧情通过。重入前后 blur 监听数 5、pointermove 监听数 2。桌面另测鼠标移出画布与 D 键并行。 |

`pnpm check` 通过（164 文件、1656 用例及资源检查）。新增 `test/kitchen-look.test.ts`、`test/canvas-touch.test.ts`，调整 `test/tutorials.test.ts`。

**触摸取消复测**　修复前 `report-before-touchcancel.json` 留有 1 条 Chromium error。Phaser `TouchManager.js:315` 对不可取消的 `touchcancel` 调用了 `preventDefault()`。现在配置 `input.touch.capture=false`，沿用画布 `touch-action: none`，在 Phaser 监听安装之后仅阻止可取消的开始、移动和结束事件的默认行为。引擎、依赖和浏览器控制台均未修改。复跑脚本已取消错误例外，任何 console error 都会令脚本失败。新 `report.json` 中 console error 和 pageerror 均为 0，保留 4 条 WebGL ReadPixels 性能警告。

五个触屏视口各补 6 项检查。教程点击只有一次 Phaser 按下与释放，全程未收到合成 `mousedown`、`mouseup` 或 `click`。临时开放页面滚动并加一屏高度（390 宽可滚动 844 CSS px），在画布向上滑动没有滚动事件，`scrollY` 保持 0。CDP 真实双指取消时 `cancelable=false`，`defaultPrevented=false`，指针 1 和 2 均为 `wasCanceled=true`、`active=false`、`isDown=false`，摇杆与观察已释放，速度归零，等待后坐标不变。重新按下可正常转向、松开。

**覆盖边界**　此次为浏览器模拟，未验 APK / WebView、真机手感、系统切后台、完整正式流程、伪装占位实按或换手设置。剧情跟踪等非 `explore` 阶段不开放观察。

## 21. A10 · 纵排与半环、动作手和浮动中心（2026-12-14）

入口为标题「设置 → 操作设置」与游戏菜单「操作设置」。默认纵排、右手操作、固定摇杆。操作手控制按钮和观察，另一只手移动。切换立即生效。寝室同步摇杆和交互侧，三键布局只作用于御膳房。正式设置沿用 `avm.settings.v1`，旧版本缺字段、损坏数据和预览隔离由 `test/control-layout.test.ts`、`test/settings.test.ts` 覆盖。

证据根目录为 `.evidence/docs/screenshots/ui-20261213/A10/`。从仓库根目录执行 `node .evidence/docs/screenshots/ui-20261213/A10/check.mjs` 和同目录的 `held.mjs`。脚本使用独立 Chromium、动态 Vite、CDP 触摸或桌面鼠标，结束时关闭浏览器与服务。可用 `PLAYWRIGHT_CORE` 指定本机模块路径。主验 390×844 DPR 2.2，另测 360×800 DPR 3、394×852 DPR 2.75、430×932 DPR 3、788×1288 DPR 2、桌面 1200×648 DPR 1，均使用减弱动效。截图取 CSS 尺寸。

| 操作 | 复核内容 |
| --- | --- |
| 同一侧布局对照 | `390-column.png`、`390-arc.png`，再与 `390-left.png` 对照。390 宽最小键高 85 设计像素，约 46.04 CSS px，键距至少 13 设计像素，约 7.04 CSS px。攻击面积最大，交互居次，潜行提示贴墙或开关。 |
| 双指与取消 | `floating.gif` 由 `390-00-home.png` 到 `390-05-release.png` 六张游戏帧合成。离开原位按下时角色不移动，5 设计像素微推仍在死区。移动中另指下划朝下，释放观察后仍移动，再点潜行并取消双指。边缘落点只内收图形，系统边缘不认领，失焦归位。 |
| 持指切手 | `held.mjs` 从固定模式开始，第一指移动，第二指开菜单切左手与浮动，关窗继续拖旧指不移动。禁用键和伪装空位滑动不发起观察。`held.json` 7 项通过。 |
| 攻击显隐 | 使用 DEV `teleport` 定位传膳门与御厨背后，按钮走实际输入。`390-column-before.png`、`390-column-hidden.png`、`390-column-restored.png` 三态下潜行和交互矩形未动，攻击恢复到 (24,1319) 的 258×109 矩形。半环见 `390-backstab.png`、`390-hidden.png`。 |
| 跨场与设置 | 按住摇杆切寝室，旧指无效，新按下再拖动可移动，交互键在左，回御膳房无残余触点。标题设置、操作子页和教程见 `390-title-settings.png`、`390-title-controls.png`、`390-tutorial.png`。从正式标题改三项，重载后验证镜像教程，再从预览菜单切回右手，核对写入次数及原设置。 |

`pnpm check` 通过 165 个测试文件、1662 个用例及资源检查。覆盖范围为浏览器模拟，安全区非零边距另有纯几何测试。未验 APK、真实系统手势、真机握持体验或正式章节全流程。布局优劣仍需真机比较。未改寝室速度、御膳房运动曲线与战斗判定。

**实测记录**　`report.json` 六视口 142 项通过，`held.json` 另 7 项通过，均无 console error 或 pageerror。两个报告分别有 12 和 4 条 WebGL ReadPixels 性能警告。390 双指帧中摇杆 id 1，观察 id 2，角色朝下、速度 250，取消后两指均释放、速度 0。390 / 桌面半环的攻击图标均为 48，交互图标均为 36，桌面 `[E] 查看传膳门` 实测文字宽 177，按钮宽 232。寝室首次移动触发原有教程并释放摇杆，验证了落点静止、移动起步及控制锁，未做持续速度计时。

**帧同步复测**　`before-frame-sync.json` 保留首轮结果。360 与 430 在 `touchcancel` 后 85 ms 已释放两指，仍读到上帧的移动速度。改在 Phaser `poststep` 后检查速度与连续两帧坐标，两个视口完整重跑，各 21 项通过。360 复测中取消时读到 130，随后两帧均为 0，三次坐标均为 (328.5,5328)。`summarize.py` 将 `360-retest.json`、`430-retest.json` 整个视口的结果替换进汇总报告。`check.mjs` 已采用帧同步，单次跑全量时不需要汇总脚本。

## 22. B01 战斗底栏主次（2026-12-15，基线 `021149c`）

**选择单排加宽攻击键**。在金殿和御膳房用同一套预览比较。双排原型把小白移到下排，与物品、待机并列，上排为攻击、移动、防御。390×844 下，御膳房初始面板单排 / 双排高 271 / 319，金殿为 295 / 343，双行提示加三行日志的落点画面为 319 / 367（均为设计 px）。双排超过触屏上限 336，桌面落点也要 350，超过 300。两档各七个状态的 11 点坐标逐一相同。最终保留状态行小白和单排五键，桌面面板上下内边距各 12，落点时恰好容纳全部内容。

**Chromium 实测**。画布为 FIT 后 CSS 宽，高度与视口差小于 1 CSS px。键宽、键高与间距取御膳房起始动作行 CSS px，最后两列为设计 px，包含模拟安全区的最小图标边长和所有指令画面中的最大面板高度。

| 视口 / DPR | 画布宽 | 攻击宽 | 其余最窄 | 键高 | 净距 | 图标最小 | 面板最高 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 360×800 / 3 | 360 | 83 | 54 | 46 | 7 | 26 | 333 |
| 390×844 / 2.2 | 390 | 89.92 | 59.04 | 46.04 | 7.04 | 28 | 319 |
| 394×852 / 2.75 | 393.98 | 90.84 | 59.64 | 46.51 | 7.11 | 28 | 318 |
| 430×932 / 3 | 429.88 | 99.11 | 65.68 | 46.57 | 7.16 | 30 | 304 |
| 788×1288 / 2 | 708.44 | 163.33 | 112.17 | 46.25 | 7.87 | 30 | 255 |
| 1200×648 / 1 桌面 | 356.42 | 82.18 | 54.45 | 33.66 | 2.97 | 30 | 300 |

- `battle.ch01.kitchen&phase=mid&facing=right&seed=42` 正面命中。六档均点按攻击与移动间空隙、移动下缘、取消移动，打开并取消技能窗，选择方便面粉包并手选目标、看到「确认投掷」后取消，选择解离突刺、手选目标、确认攻击、留在原地。技能选好时未预选敌人。桌面用 Tab 聚焦攻击、Enter 打开技能窗，鼠标选敌与确认。各状态五键图文均在按钮内，Phaser 命中尺寸与布局一致、无重叠，触屏最小热区达到 44 CSS px。
- `battle.ch01.first&phase=mid` 六档另测根安全区上 47、下 34、左右各 8 CSS px。390 主验补测正常动效下的满血物品提示、小白开关、防御、待机，以及金殿首击插话和一拳。等演出结束、恢复操控再检查，矿工仍为 120 HP，攻击锁定。六档主流程开启减弱动效，预览快照无存档、图鉴或进度写入，页面和 console 错误均为 0。
- 本地证据目录 `.evidence/docs/screenshots/ui-20261213/B01/`。仓库根设置 `D=.evidence/docs/screenshots/ui-20261213/B01`，依次运行 `ONLY=390,1200 node $D/check.mjs two`、`node $D/check.mjs final`、`ONLY=390 node $D/check.mjs extra`、`node $D/report.mjs`。动态 Vite 只在 `two` 注入同目录原型。三组分别通过 124、420、32 项检查，共 79 张截图。见 `report.json`、`two-390-landing.png` 和 `final-390-{kitchen,palace,move,throw,target,confirm,landing}.png`。`pnpm check` 通过（165 文件 / 1675 项，332 个资源键，通行格一致）。
- 边界为浏览器模拟，未跑 APK 或正式全流程。技能弹窗的攻击道具说明第三行「目标暴击点 −3」六档仍被截断，按 A05 记录留给 B03。B01 未修改技能窗、战斗规则、战场位置或执行清单。

## 23. B02 战斗玩家状态（2026-12-15，基线 `7b262fa`）

**布局**。复用周全头像、盾牌图标与小白键。状态区和小白等高，整块可点。点击查看实时属性、闪避率、暴击率、增伤和当前效果。金殿不显示意志格或对应说明，保留首次出拳插话。六档 Chromium 预览各比对御膳房起始、移动、投掷、选敌、确认、落点和金殿普通、安全区八幅画面。与 B01 同状态的 11 个战场点位坐标及五键横坐标、宽高逐项相同。

| 视口 / DPR | 属性热区高（CSS px） | 八幅面板最高（设计 px） | 满级双行提示 + 三行日志 + 确认投掷（设计 px） |
|---|---:|---:|---:|
| 360×800 / 3 | 44.50 | 309 | 333 |
| 390×844 / 2.2 | 44.42 | 295 | 319 |
| 394×852 / 2.75 | 44.32 | 294 | 318 |
| 430×932 / 3 | 44.18 | 280 | 304 |
| 788×1288 / 2 | 55.10 | 231 | 255 |
| 1200×648 / 1 桌面 | 27.72 | 276 | 300 |

- `battle.ch01.kitchen&phase=mid&facing=right&seed=42`。390 主验正常动效下，解离突刺消耗 1 格（2→1），留在原地后受击（100→91），使用小馒头（91→100、意志 1→2）。逐帧取样确认实血缩短，淡金残影逐渐收回，治疗绿色段向右延伸，意志只改变对应格。防御显示盾牌和「防御中」。另投掷面粉包，重新选中御厨后名牌显示「▼暴击−3」，属性卡点名受影响的敌人。
- 六档减弱动效下，从正常、移动、选敌、落点和金殿分别打开说明，点返回或遮罩、点原敌人位置、按 Escape，开关前后战斗快照一致。桌面复现过取消移动后 Tab 跳过攻击，因关窗时框架只收集当时可用的键。现在 HUD 更新后刷新焦点，实测 Tab 可到达攻击、Enter 打开技能窗。另在说明打开时用 `__AVM__.stages.go()` 从御膳房切金殿再切回，复用同一场景实例，说明关闭，意志格随战斗重新挂载。
- `max` 和 `budget` 只在独立 Vite 预览里注入 Lv.50 周目，通过 `useFieldItem` 使用乃龙辣条。实测 HP 688/688、7 格意志、▲ 暴击 +3 和防御徽标，模拟上 47、下 34、左右各 8 CSS px 安全区。满级可能立刻再次轮到玩家，`max` 放慢场景计时器以拍下防御。`budget` 通过待机、选择方便面粉包和点敌人拍下最满指令面板。
- 证据在 `.evidence/docs/screenshots/ui-20261213/B02/`。仓库根设置 `D=.evidence/docs/screenshots/ui-20261213/B02`，执行 `for mode in final max budget; do node $D/check.mjs $mode; done`、`for mode in motion frames reuse; do ONLY=390 node $D/check.mjs $mode; done`、`python3 $D/report.py`。`frames` 放慢状态条补间和场景计时器，按进度采集实际画布，`B02.gif` 为 12 帧底栏裁切慢放，非原速。见 `report.json`、`final-390-{kitchen,palace,help-landing}.png`、`motion-390-{guard,debuff-selected}.png`、`max-360-max-guard.png` 和 `budget-1200-full.png`。
- 六组浏览器检查合计 1165 项通过，报告收录 159 张画面，另有补间逐帧 PNG。`pnpm check` 通过 166 文件 / 1682 项，332 资源键、通行格一致。浏览器模拟范围内无预览进度、图鉴或存档写入，页面和 console 报错均为 0。未跑 APK、真机与正式全流程。探索 HUD 不增加 HP。技能窗攻击道具第三行问题沿用 §22，留给 B03。

## 24. B03 攻击技能卡（2026-12-15，基线 `93b65b8`）

- `battle.ch01.kitchen&phase=mid&facing=right&seed=42`，视口与 DPR 同 §22。交叉双剑的普通攻击标明意志 0，匕首的解离突刺标明意志 1。下方攻击道具分区用物品分类图和背包粉包图。说明随内容增高，完整显示「攻击时使用」「攻击力 50% 伤害（平减防御）」「目标暴击点 −3」。三段说明合计高 76 设计 px，末行下方剩 18 设计 px。
- 移动下缘进入选择并取消。点攻击，分别点一次取消和按一次 Escape，战斗快照不变。选普通攻击后可取消选敌。连续两次解离突刺，每次手选御厨、确认攻击、选择留在原地。第一次未收录的御厨隐藏预计伤害，第二次已在内存图鉴中，显示预计伤害。意志 2→1→0，灰卡写「还缺 1 点」，点后无动作。零意志下仍可选普通攻击及粉包。触屏点粉包说明末行、手选御厨并确认投掷，库存 3→2，目标暴击点 10→7，意志仍为 0。
- 390 宽按住突刺图标出现边框，松开进入选敌。桌面 Tab 聚焦攻击、Enter 打开卡窗，Tab 聚焦突刺、Enter 进入选敌。意志不足时 Tab 从普通攻击直接到粉包，Enter 进入投掷选敌。所有选敌入口都检查没有自动选中目标。六档另测金殿正常和模拟安全区，390 补测首击插话未弹技能窗。
- 与 §23 比对六档起始、移动、首次选敌、确认、落点和金殿普通、安全区共 42 组。11 个点位坐标及底栏五键横坐标、宽高一致。触屏卡窗最小热区高度达 44 CSS px，最小间距 7 CSS px。逐张检查 27 张截图，另按卡片位置采样三行说明、图标和聚焦边框。六档减弱动效 793 项、390 正常动效 139 项均通过，未发现页面或控制台错误、预览存档或图鉴落盘。`pnpm check` 通过 167 文件 / 1686 项，332 资源键与通行格一致。仅 Chromium 模拟，未跑 APK、真机或正式全流程。
- 仓库根设置 `D=.evidence/docs/screenshots/ui-20261213/B03`，依次执行 `node $D/check.mjs final`、`ONLY=390 node $D/check.mjs motion`、`python3 $D/report.py`（读取相邻 B02 的 `final.json`）。见 `report.json`、`final-390-{skill,pressed,empty,throw}.png` 与 `final-1200-focus.png`。`exploratory/` 为调试试跑，未计入上述统计。

## 25. B04 战斗目标与落点（2026-12-15，基线 `0b049ae`）

六档视口和 DPR 同 §22。`battle.ch01.kitchen&phase=mid&seed=42&hud=0` 分别使用 `facing=right` 和 `facing=left`。390×844、DPR 2.2 保留正常动效，其余启用减弱动效。标记与提示以本节及 [战斗设计 §4](DESIGN-BATTLE.md) 为准。

- **手选与退出**。普通攻击、解离突刺和方便面粉包都没有预选。可选目标脚下显示黄色虚线环。实际点御厨脚下 +22 设计 px 选中，改为绿色实线环和四角，显示名牌、血条和确认键。点身体也可选中。实际点帮厨脚下 +21 出现红叉与「距离不够」，未写入选择，结束后恢复选敌提示。另在红叉期间取消选择。退出后检查标记、原因、目标热区和移动热区均已收回。
- **按技能核对**。普通攻击正面和背袭均留在原地。背袭可用时环左侧有双折箭，选中仍保留。解离突刺背袭提示穿半防并留在原地。投掷没有背袭标记，未知御厨隐藏预计伤害。正面突刺后选「留在原地」，再选粉包，已收录御厨预计与实扣均为 5，库存 3→2，暴击点 10→7。普通攻击与突刺四种方位组合、粉包防御与暴击点下限另用 `test/battle-target.test.ts` 和真实结算对照。
- **移动与落点**。普通移动只标四个可走蓝色空心环，取消可退出。正面突刺命中后四枚天蓝箭头由御厨朝空位，白环表示原位。分别点击右下外侧普通移动环和右下落点环的脚下 +17，实际进入 `lowerFarRight` 与 `lowerRight`。六档 11 点坐标逐项与 B03 相同。新增测试还检查 96、114、140、172 点距下的选敌框边界、移动环整周描边及箭头底圆。
- **实拍与边界**。六档 120 个状态快照，合计 609 项浏览器检查通过，控制台与页面错误 0，未发现预览写入运行、存档、图鉴或进度键。桌面 Tab 聚焦突刺、Enter 进入选敌，鼠标点选与确认。主验另在红叉触发后用舞台接口重启，未残留选择标记。测试限 Chromium 预览，未测 APK、真机或整章流程。

证据在 `.evidence/docs/screenshots/ui-20261213/B04/`。`check.mjs` 首轮五档触屏完成，桌面最后一次重载后打开技能窗超时。延长开场等待后独立重跑桌面全程通过，`report.py` 用 `desktop.json` 替换该档首轮样本，汇总到 `report.json`。整页截图有延迟，红叉看 `invalid.mjs` 的 `live-<宽>-invalid.png`，六档均于 `postrender` 取到 alpha 1 与「距离不够」。同步截帧与 `motion.mjs` 使用 Chromium Canvas 2D 渲染，`gif.py` 生成 `B04-390.gif`（58 帧，11 帧红叉）。`visual.py` 对关键帧做局部色域复核。`pnpm check` 通过 168 文件、1698 项用例及 332 个资源键。

## 26. B05 快捷攻击与取消（2026-12-15，基线 `07ae40e`）

主会话补验最终版 `ONLY=360 node check.mjs lead360`（从仓库根指定脚本路径）。默认渲染单独运行 88 项通过，`lead360.json`、`lead360.log` 另存，不计入六档统计。

- 视口和 DPR 同 §22。`battle.ch01.kitchen&phase=mid&facing=right&hud=0`，六档均先读只含半环、左手、浮动摇杆的旧操作配置。两个新开关均关，种子 42 的唯一合法敌人仍需手选，连续点击敌人也不消耗意志。点击「取消」上的突刺图标清空标记和热区，重开卡窗高亮「上次」。开启预选和双击后，突刺选中御厨并显示确认键，未知敌人没有预计值。双击后意志 2→1，仍需选落点。点留在原地后双击投掷，库存 3→2、御厨暴击点 10→7、意志仍为 1。
- 种子 5 的两个合法敌人都不预选。首次连点两下只选中，跨目标快速换人也不施放。普攻进入选敌后双剑只留在取消键，确认键改用手指图标。390 宽与桌面另测种子 4，点攻击直接提示先移动。两端各验单击、长按、拖出再拖回，触屏补测双指与 touchcancel，桌面 Tab 和 Enter 选技能、取消及确认。单独关闭预选后仍可手选再双击。开启两个开关走完金殿首拳，矿工仍 120 HP，攻击锁定，技能窗未打开。
- 预览阶段监测到的 localStorage 写入为 0。正式标题分别在 390 宽和桌面进入设置，开启两项并重载，选项保留，旧惯用手和音量不变。`test/battle-shortcuts.test.ts` 另测时间和位移边界、换回合复位、三连击及原有战斗结算。`pnpm check` 通过 169 文件 / 1712 项，332 个资源键和地图通行格一致。
- 最终 Chromium Canvas 2D 共 611 项检查通过，控制台和页面错误均为 0。78 幅御膳房画面的 11 点坐标与 B04 一致，非落点画面五键横坐标、宽高与 B04 起始画面相同。触屏指令键高至少 46、净距至少 7、操作设置键高至少 44.18 CSS px。底栏最高为触屏 309、桌面 276 设计 px。390 宽正常动效，其余档减弱动效。此前 360 宽默认渲染并跑时一次未等到落点，未记录当时的输入间隔，原因未确定。单独重跑默认渲染通过，两组双击松开间距各约 241 ms。
- 本地 `.evidence/docs/screenshots/ui-20261213/B05/` 的 `README.md` 含复跑命令。`report.json` 索引 86 张截图。`B05-390.gif` 和缩小版 `B05-mail.gif` 实拍重开技能窗至落点。模拟范围不含 APK、真机或整章正式流程。

## 27. B06 战斗记录与命中反馈（2026-12-15，基线 `54171b2`）

- Chromium 视口与 DPR 同 §22。390×844、DPR 2.2 正常动效，其他五档减弱动效。御膳房 `phase=mid&facing=right&seed=42&hud=0`。六档依次为 360、390、394、430、788、1200 宽，面板高 310、291、290、274、217、250 设计 px。提示与摘要合用整块热区，触屏至少 44.5 CSS px，与五键间距至少 7 CSS px。390 宽固定高 291，较 B05 开局 271 高 20、落点 295 低 4，避免提示和记录变化挪动按钮。41 幅御膳房画面的 11 点坐标、指令键横坐标和宽高与 B05 对应状态一致。
- 六档均在手选、选中、落点和移动时开关日志。在记录上点原目标位置没有选敌，关闭恢复战斗快照、指令和标记。突刺命中后摘要仍是命中，转身只在展开页出现。留在原地后检查属性卡仍能打开返回。390 和桌面连续防御打出 32 条，实点首页、下页遍历四页，逐条与核心记录比对，再验上页、末页与返回。记录打开时切金殿再切回御膳房，旧日志和窗口未残留，首拳插话隐藏底栏，矿工 120 HP。
- 两端补验预选后开窗、点指令位置遮罩关闭、双击突刺只扣一次意志。桌面实测 Tab 和 Enter 打开、跳到首页、下一页和返回，另验 Esc。开发中发现翻页后 Tab 仍到已禁用的上页，改为绑定生效后刷新焦点，复跑通过。
- 正常和减弱动效均以真实选敌和确认触发，种子 67 朝左为背袭暴击、105 朝左闪避、1 朝左背袭、67 朝右暴击、42 朝右普通命中。独立文字位于上排头顶以上，背袭暴击只出一条。实拍后将原计算式提取为 `backstabFactor`，普通攻击默认和突刺配置均为扣防前 ×1.5，另以单测对照自定义值、下限和真实伤害。未改判定或结算数值。
- 本地 `.evidence/docs/screenshots/ui-20261213/B06/README.md` 记录复跑步骤。`report.json` 汇总 Canvas 2D 388 项检查、57 张截图，`B06-log-390.gif` 和 `B06-390.gif` 分别采样 69、30 帧。另在 360 宽默认渲染通过 46 项。页面与 console 错误 0，六档主流程预览无 localStorage 写入。`pnpm check` 通过 170 文件 / 1719 用例、332 个资源键及地图通行格。限 Chromium 模拟，未测 APK、真机和整章正式流程。

## 28. B07 战斗速度及已看演出快进（2026-12-15，基线 `8296ce2`）

- Chromium Canvas 2D，视口与 DPR 同 §22。六档由战斗菜单进入操作设置，旧配置选中 ×1，实点 ×1.5 与 ×2。触屏档按钮高度最小 44.18 CSS px，净距最小 7 CSS px，桌面分别为 33.66 和 4.95。设置与战场面板未越界，未发现文字截断。390×844 DPR 2.2 与桌面使用正常动效，另四档减弱动效，经验直接终值且不记滚动已看。
- 390 与桌面均在 ×2 下实测首次迎战、已看直入、金殿保留迎战及原速、首次突刺原速和重开后 ×2。已看胜利点经验块、已看失败点「重开战斗」均只显示终值，仍在原卡，结算快照不变，再点才重开。另实测双击间隔超过 350 ms 不出招，175–350 ms 内可确认且只扣 1 意志。首次迎战卡未确认即切场曾误开教程，现过滤 `scene` 关闭原因。开场、技能和经验中途切场均未误记，重开无残留。
- 预览监测 localStorage 写入为 0。正式标题点选 ×2 后刷新，倍率、旧惯用手及音量保留。另在正式标题调用设备历史 API 写入后重载验证，预览历史仍为空。口径见 [战斗设计 §8.1](DESIGN-BATTLE.md#81-普通遭遇节奏b07)。

390 正常动效，`battle.ch01.kitchen&phase=mid&facing=right&seed=42&hud=0`，预览预置技能已看，再经操作设置切档。实点待机 11 次，敌方行动 18 次，战败经验 +5、生命恢复至 100。逐次回到可操作状态及终局时记录完整战斗状态。三档行动、状态和结算联合 SHA-256 相同（`c39dda0b…cdb85c55`）。累计为 29 次 `playSteps` 实测之和，总耗时还含敌方等待与点击间隙。

| 档位 | 行动演出累计（ms） | 首次待机至终局演出结束（ms） |
|---|---:|---:|
| ×1 | 18993.0 | 26174.2 |
| ×1.5 | 12916.8 | 18089.9 |
| ×2 | 9621.9 | 13841.0 |

本地 `.evidence/docs/screenshots/ui-20261213/B07/README.md` 含复跑步骤。`report.json` 汇总 183 项浏览器检查、55 张截图，成功轮次 console 和页面错误均为 0。`B07-speed.gif` 与 `B07-skip.gif` 来自 390 游戏实拍。`pnpm check` 通过 171 文件 / 1725 项，332 资源键、通行格一致。浏览器模拟未覆盖 APK、真机和正式全流程，计时对照覆盖战败路径，胜利动画通过胜利预览另验。

## 29. B08 战斗结算与探索失败（2026-12-15，基线 `26f4d25`）

六档 Chromium Canvas 2D 模拟，规格同 §28。每档通过舞台入口核验五类反馈、重开、驱逐后对话重进与行踪暴露后重试。390 和桌面正常动效，其余四档减弱。卡片在屏内，未发现文本截断。390×844 DPR 2.2 另以 `phase=mid&seed=42&hud=0` 实点战斗输入，未注入终局或修改战斗属性。

| 390 实战 | 结算与去向 |
|---|---|
| 金殿防御推进，敌方第 4 动 | 「清除协议启动」，金色剧情题签，经验 +13，恢复 100/100，无失败评价。重开恢复可操作页面 |
| 御膳房突刺、普攻和选落点，17 动 | 「战斗胜利」，+59 升到 Lv.2，战末生命 60 加上限增量 12，卡上 72/112。重开回到玩家行动 |
| 御膳房待机 11 次，敌方 18 动 | 「遭遇战败」，+5，战斗快照生命 0，卡上恢复 100/100。返回标题无旧 HUD 闪回 |

- 终局预览与实战共采样 5647 个终局 `postrender` 帧，页面、头顶血条、行动表及协议倒计时可见次数为 0。390 已看胜负各实点一次「重开战斗」，只完成动画，仍在同一张卡上，报告未变。第二次才重开。
- 「梦境排斥」沿用黑幕与「跟小白说话」，对话结束回探索。「行踪暴露」保留原失败卡与原因。390 另从 `phase=follow` 走完开场对话，把剩余伪装时间缩至 700 ms，等原计时判负。重试携带 `preview` 和 `follow`，原 `beginFollowRetry()` 落门前 `flight` (15,7)。重开首帧为 59983 ms，已扣首帧世界时间。
- `.evidence/docs/screenshots/ui-20261213/B08/` 的 `report.json` 汇总 179 项检查和 40 张截图，预览写入、console 与页面错误均为 0。`B08-story.gif`、`B08-loss.gif` 取自实战。重试倒计时初验错误地假定 1.4 秒后仍为整 60 秒，已按首帧世界更新上限 50 ms 独立复测。`pnpm check` 通过 171 文件 / 1729 项，332 资源键和通行格一致。
- 未覆盖 APK、真机及正式存档长流程。金殿在协议前耗尽生命的备用标题由逻辑测试覆盖。规则见[战斗设计 §8.2](DESIGN-BATTLE.md#82-结算事件与探索反馈b08)。

## 30. C01 角色档案

- 对照 `87a51b5`。Chromium 模拟 360×800 DPR 3、390×844 DPR 2.2、394×852 DPR 2.75、430×932 DPR 3、788×1288 DPR 2 及桌面 1200×648 DPR 1。减弱动效下验证静态信息完整，未新增动画。
- 御膳房 `phase=explore` 收起教程后打开菜单，切角色页。初始 Lv.1 无成长、无效果。点暴击按钮边缘打开属性窗，点窗内保持，点窗外的物品页签只收起，再点切页。使用乃龙辣条，回角色页暴击 13、剩余 5 场。返回根菜单再关闭，探索 HUD 无生命条。
- 升级样本在验收进程调用 `useFieldItem` 与 `settleBattle`，胜利、战末生命 69、经验 +59。寝室走 `phase=naming` 跳过至准备阶段，测试用 Vite 插件只在预览入口提供样本。390 与桌面显示 Lv.2、81/112、19/95、剩余 4 场。暴击总值 14，本级增长 +1，辣条 +3 单列。闪避、意识强度不标增长。另测 Lv.50 经验距离阈值 1 点、意识强度 +1。桌面 Tab 聚焦攻击并按 Enter 打开说明。
- 御膳房战斗 `phase=mid` 将相同结算样本给预览场景的周目数据，保留战斗单位原始生命，验证菜单读取场上 HP、升级后的上限和效果。场景和菜单均走游戏入口，未在产品代码添加夹具。单测另覆盖无 run 旧档与全部 49 次逐级成长。
- `pnpm check` 通过 171 文件、1731 项测试、332 资源键和通行格检查。未覆盖 APK、真机、正式存档长流程或金殿战斗实操。数据及显示语义见 [角色档案设计](DESIGN-RPG.md#7-菜单界面)。
- 证据目录 `.evidence/docs/screenshots/ui-20261213/C01/`。`check.mjs` 的 `before` 基线、`base`（360/390/1200）、`final`（394/430/788）及 `extra`（寝室）经 `report.py` 汇总为 `report.json`，34 张截图、231 项通过，console/pageerror 为 0，预览未写入周目或存档。早期 `after` 采样在 Vite 转译后注入样本未命中，394 战斗首次点击也早于加载完成，正式取证改到转译前注入并延长等待，以上汇总不使用 `after`。
- 移动端最小热区 44.18 CSS px，390 宽为 44.42，双列属性横向命中间距保持 18 设计像素（390 宽 9.75 CSS px）。按钮命中矩形与布局一致，无交叠。立绘纹理显示 224×280，取截图立绘上半区与原图不透明像素比较，灰度相关系数最低 0.968。标签未报告截断，按钮文字宽高不超出按钮。

## 31. C02 属性说明（2026-12-15，基线 `2d2b7f4`）

- 对照 `2d2b7f4`，Chromium 模拟 360×800 DPR 3、390×844 DPR 2.2、394×852 DPR 2.75、430×932 DPR 3、788×1288 DPR 2 及桌面 1200×648 DPR 1，全部开减弱动效。
- 390 主验：御膳房 `phase=explore` 收起教程后打开菜单，逐一点开七属性。默认两行只讲实际影响与真实当前值：暴击「当前 10 点：暴击率 10%，暴击伤害 ×1.20」、闪避「1.5%…需要相邻空位」、速度「行动间隔约 72 刻」、意识强度「意志上限 2 点：解离突刺消耗 1 点，非攻击行动各回复 1 点」、防御「通常先按点数抵消伤害；背袭穿防时只折算一部分」（不承诺最终差额）。默认文案不出现 `tick`、`0..1000`、公式或 `÷`/`²`/`ceil`。
- 点「展开详细规则」显示准确公式与机制：暴击率 `9×点数²÷(9×点数²+160×点数+6500)`、暴伤加成 `(8×点数+100)÷900` 再加 1 得倍率、闪避 `1−200÷(3×点数+200)` 且需相邻空位（不承诺「远离攻击者」）、行动条 `0..1000` 且间隔 `1000÷速度` 向上取整、意志上限每 10 级 +1 与防御受击 +1、伤害先乘技能/背袭倍率再减有效防御（仅背袭且技能带穿防时按 `防御×(1−穿防比例)`，穿防比例由技能给出，解离突刺 0.5）再防御减半、乘暴击、四舍五入至少 1 点。再点收起。开关点击不关窗、不穿透；点窗内正文保持；点窗外（角色页签）只收起且页面不切走。
- 六档每档都走完七项默认/展开、展开后文字不截断不越界、开关命中矩形与布局一致、点内不穿透、预览不写盘。390 宽开关 240×82 设计 px（44.42 CSS px），360 宽 240×89 设计 px（44.5 CSS px），均 ≥44 CSS px。展开后说明窗从底部向上长，不越过屏幕顶部，也不压住底部「返回 / 关闭」。
- 关闭后重新打开为收起态；`onShowTooltip` 统一复位，切换属性/角色/页签同样回到收起。桌面键盘：Tab 到攻击卡 → Enter 开说明 → Tab 到「展开详细规则」→ Enter 展开；关闭后继续 Tab 不会再停在隐藏开关。说明窗是绝对定位浮层，初次收集焦点时它仍隐藏，所以打开/收起后等一帧 `RENDER` 再 `mvvm.focus.refresh()`；直接刷新会赶在可见性绑定之前，实测开关命中 0 次。
- 带增益：使用乃龙辣条后暴击 13，说明窗同步「当前 13 点：暴击率 15.1%，暴击伤害 ×1.23」，持续效果剩余 5 场。升级样本（`useFieldItem` + `settleBattle`，胜利、战末生命 69、+59）在 390 与桌面显示 Lv.2、81/112、19/95、暴击 14 +1，说明窗为 16.8% / ×1.24；立绘仍 224×280。御膳房战斗 `phase=mid` 菜单同样可开说明并展开，场上生命与战斗状态不变。
- 预览周目样本在 Vite 转译前注入 `previewRun()`，产品代码无夹具；所有快照 `avm.run.v1` 为空、无存档键写入，console/pageerror 为 0。
- 证据目录 `.evidence/docs/screenshots/ui-20261213/C02/`：`check.mjs` 输出 44 张截图（390 另含防御默认与攻击详情）与 `C02-report.json`，786 项检查全部通过。`pnpm check` 通过 172 个测试文件、1742 条测试、332 个资源键与通行格检查。
- 未覆盖：APK 与真机、读屏软件、多角色队伍（当前队伍只有周全，切换清理由代码与单测覆盖）、正式存档长流程。

## 32. C03 背包与使用反馈（2026-12-15，基线 `650349a`）

- 在仓库根运行 `node .evidence/docs/screenshots/ui-20261213/C03/check.mjs`。动态 Vite 服务和 Chromium，主验 390×844 DPR 2.2，另测 360×800 DPR 3、394×852 DPR 2.75、430×932 DPR 3、788×1288 DPR 2，以及 1200×648 DPR 1 桌面。手机模拟触摸，桌面鼠标和 Tab，均开启减弱动效。`PLAYWRIGHT_CORE` 可指定本机模块入口。
- 寝室 `phase=naming` 跳过进入准备阶段，解析无 `run` 的 v1 档并通过 `adoptRunState` 在预览恢复，切到消耗筛选为空。通过既有 `__avmCh01Interact` 触发床、桌，跳过对话仍实发辣条 3、小馒头 10、面粉包 10。三项有「新」，手机无标记且「查看」显示剧情。点辣条只撤该行标记，使用后剩 2、暴击点数 +3、持续 5 场，同名效果阻止重复使用。关闭菜单再翻床，数量与已读不变。
- 御膳房 `phase=explore` 解析带库存且没有新标的旧档，消耗筛选使用最后一份辣条，原位接替为小馒头，筛选不变。桌面循环 Tab 不进入已消耗行。仅有手机和最后一份辣条的独立样本用完后显示空分类，没有旧详情和按钮，反馈仍可见，切回全部可查看手机。原末行用尽退到前一项由 `test/ui-c03-items.test.ts` 覆盖。
- 御膳房战斗 `phase=mid` 使用生命 70/100 的预览样本，菜单只读。检查技能窗「攻击道具」区列面粉包，底部「物品」列小馒头。战斗预览默认满血，满血时按物品会直接提示，不会打开此窗口。
- 样本仅注入预览，浏览器用预置 `avm.run.v1` 哨兵核验无覆盖。旧档验证覆盖解析、周目接管和菜单展示。正式周目写入、重置和恢复快照另由内存存储单测覆盖。未跑正式标题读档全流程、APK 或真机。
- `C03-report.json` 共 193 项通过，38 张游戏截图，console error 与 pageerror 均为 0。`metrics.py` 从六档菜单快照复算控件尺寸和间距，五档触屏最小边至少 44.18 CSS px，最小间距 7 CSS px，主验 44.42 / 7.04。窄屏面粉包效果允许排至四行，「目标暴击点 −3」完整保留。`regression/` 另存 C02 原脚本 390 宽回归，134 项通过，覆盖角色、属性说明与辣条加成。
- `pnpm check` 通过 173 个测试文件、1748 条测试、332 个资源键和通行格检查。未新增资源。

## 33. C04 · 任务卷宗、星标快切与进展提示

证据目录 `.evidence/docs/screenshots/ui-20261213/C04/`。`node check.mjs`、`node extra.mjs` 分别启动独立临时端口 Vite 与真实 Chromium，`python3 film.py` 用实录游戏画布和原采样间隔生成动图，复算触控尺寸。这里的文件名相对证据目录，运行时工作目录为仓库根。主验 390×844 DPR 2.2，另验 360×800、394×852、430×932、788×1288 和 1200×648。主验正常动效，其余减弱动效。

- 御膳房 `phase=explore&spot=gate` 关闭教程，点标题展开和收起说明，点「任务 ›」打开列表。实星点灭后停留列表，点正文进详情，再用详情按钮点亮。桌面另以 Tab、Enter 切换星标。探索时没有屏风和老肯，查看传膳门用 E 触发，剧情中没有进展卡。点「跳过」恢复移动后，完成和新目标合并出现。390、394 宽主动停追跨幕仍关闭，其余视口自动续追屏风。查看已完成记录，切换历史星标和当前星标，任一时刻只有一颗实星。Esc 关闭卷宗。
- `phase=expelled` 无目标星标和详情按钮禁用，详情给出原因。`phase=follow` 直达预览跳过开场对话后检查六条已完成和一条当前，未出现「飞机」。早期实测发现 `startFromPhase` 前约 180 ms 的 `intro` 占位误作基线，已排除该阶段。`C04-390-steps.png` 展示长卷宗，`C04-390-record.png` 展示回看与当前步骤并存。
- 寝室 `phase=explore` 用既有 DEV 入口 `__avmCh01Interact('zheng')` 省去走位，实际点按跳过对话，检查由叫醒郑卿续追至找手机。提示还在时通过 `__AVM__.stages.go` 切回御膳房，检查无旧提示和旧目标。预览用 `avm.run.v1` 哨兵和存储键列表检查隔离。
- 390 宽专项在御膳房出生点检查屏边蓝箭头，左右手分别用 CDP 触摸滑动观察，任务标题与模态操作不接管观察方向。直达 `phase=flight` 跳过对话进入限时窗，检查无任务卡和任务入口，再用 Enter 应答。寝室使用真实 `createSaveData`、`parseSave` 和 `restoreSaveFromScene` 以 `preview: true` 重进已叫醒郑卿的 v1 样本，确认两条记录且不重播。未实测正式标题读档、APK 或真机。

## 34. C05 · 三槽存档摘要（2026-12-15，基线 `8a979c0`）

本地证据在 `.evidence/docs/screenshots/ui-20261213/C05/`，复现见其中 `README.md`。`check.mjs` 启动独立 Vite 和 Chromium，测 390×844、360×800、394×852、430×932、788×1288 触屏与 1200×648 桌面。使用独立 localStorage，按正式 `createSaveData` / `serializeSave` 准备寝室无 `run` 旧档、御膳房 Lv.12 档，第三槽留空。

- 标题读档的 Tab 首焦在第 1 槽，Enter 读取旧档。等待寝室剧情进入 `explore`，从右上菜单存入空槽，检查新存档为 Lv.1、旧槽原文不变。取消覆盖第 2 槽后比对三槽，确认覆盖第 3 槽后检查毫秒时间更新。最近标记随新档移动，三槽不重排。
- 读取第 2 槽先取消、返回、再进，确认后实际进入御膳房。向第 3 槽写入坏 JSON 验证覆盖取消仍保留坏档。预览 `scene.ch01.dorm&phase=explore` 中保存禁用，读档列表坏槽禁用，切页和关闭不改三槽。
- 全流程 `C05-report.json` 168 项通过。初版标题窗的御膳房任务换行贴近槽底，窗口改成与菜单同宽 660 后，`title-report.json` 六视口复测 30 项通过，目标整行落在 312×22 内。`metrics.mjs` 以标题专项替换初版标题，复核 66 个画面，未见文字截断。三槽按钮宽 160，五档触屏最小高度 44.18 CSS px，390 主验 44.42 CSS px。console error、pageerror 均为零。
- `pnpm check` 通过 174 个测试文件、1756 条用例、334 个资源键和通行格校验。新增两张地图局部共 8616 字节。未做实时截图、累计时长计算、存档格式或恢复路由修改。仅浏览器验证，未测 APK 真机。
- 最终版 390×844 另跑 `extra-report.json`，30 项通过，含菜单读第 3 槽重启同一寝室、随后跨场景读取、预览前后 `avm.run.v1` 和三槽原文一致，console error、pageerror 均为零。

## 35. C06 暂停菜单与统一设置（2026-12-15）

复现脚本与留图在 `.evidence/docs/screenshots/ui-20261213/C06/`，见其中 `README.md`。主线脚本 `check.mjs` 以触屏 360×800、390×844、394×852、430×932、788×1288 和桌面 1200×648 启动真实 Chromium。

- 用旧设置 `bgm=0.23`、`sfx=0.46`、`muted=false` 启动标题，检查百分比和默认右手。Tab、Enter 进入显示页，切换剧情、操作、战斗和辅助，回看教程不改已读记录。重进预览可读到标题设定的半环、左手、浮动及战斗偏好。
- 御膳房探索暂停后核对地点、头像、姓名和等级，进角色、物品、读档并返回，预览存档禁用。分别用操作设置和音量设置直达对应分类，实点两个滑块、静音、文字速度和战速，回看教程、确认重置。任务打开原卷宗，关闭后重新暂停，取消返回标题，再确认返回。比对预览前后全部 localStorage，核对设备音量和手别。寝室自由活动检查继续游戏能收起暂停卡。
- 正式档专项 `formal.mjs` 从标题读取御膳房 Lv.12，键盘进入操作设置，切到剧情并选择慢速，返回后进入保存页，再返回并继续，核对三槽原文。
- `pnpm check` 通过 175 个测试文件、1760 条用例、334 个资源键和通行格校验。未新增字体缩放、独立震屏、灵敏度或色彩模式。自动翻页停留时间沿用文字速度联动。浏览器触屏模拟未覆盖 APK 真机手感。
- `C06-report.json` 六视口 330 项、`formal-report.json` 正式档键盘 17 项全部通过，console error 和 pageerror 均为 0。`metrics.json` 合计 135 张截图，暂停根页及设置页 1090 个控件样本，未发现文字截断、越界或热区重叠。五档触屏最小高度 44.18 CSS px，最小间距 7 CSS px。390 宽分别为 44.42 和 7.04 CSS px。

## 36. C05 补充 · 累计游玩时间（2026-12-15，基线 `26f9bde`）

证据与复现步骤在 `.evidence/docs/screenshots/ui-20261213/C05-time/README.md`。正式流程使用隔离的 Chromium 临时上下文。六档同 §35，`time-report.json` 共 96 项通过，`flow-report.json` 另 5 项通过，两个报告合计 36 张截图，console error、pageerror 均为 0。

- 各档均验证标题三槽、暂停保存与读取列表、覆盖和读取确认卡。旧槽显示「游玩时长未记录」，另两槽输入 01:02:03 与 100:00:01。读取旧档后实际覆盖第三槽，新快照显示「计时以来」，其余槽原文不变。`metrics.json` 复核 30 张主画面，未见文字截断或越界，五档触屏槽位按钮最小高度 44.18 CSS px。
- 390×844 实测暂停快照 1319 ms，继续后增长。切到另一标签约 1853 ms，隐藏与恢复读数均为 2882 ms。模拟配额不足后显示保存失败，三槽原文及时钟不变。读取第三槽重开寝室，跨场景读取第二槽进入御膳房并实存第一槽。返回标题停在 3725935 ms，刷新后「继续游戏」承接到 3727602 ms。取消新游戏保持原值，确认清零并保留三槽。
- 同页 `stages.go` 与 URL 预览（含跨场景读档）均拦截统计 `localStorage` 写操作，结果各 0 次，正式时长未变。另从新游戏经开幕、开场到寝室，时长依次为 957、2593、3887 ms，三次遮罩期间 26 个样本分别稳定在 0、1599、2933 ms。Phaser 场景时钟四倍速下实际 1001.9 ms，累计增量 1002 ms。
- `pnpm check` 通过 176 文件、1764 用例、334 资源键与通行格校验。未测 APK 真机。异常强杀且没有收到后台事件时，低频备份后的未保存区间可能丢失。存储不可用时仅保留会话内累计。

## 37. C07 设置效果（2026-12-15，基线 `2515d0a`）

复现脚本、截图和报告在 `.evidence/docs/screenshots/ui-20261213/C07/`，见 `README.md`。Chromium 六视口同 §35，390×844 DPR 2.2 使用正常系统动效，其余五档开启系统减弱动效。浏览器触屏模拟，未测 APK、实体摇杆手感或完整第一章。

- `C07-report.json` 从仅含旧音量及已读记录的设备偏好打开标题，逐项实点并刷新核对。预览内用暂停卡反向设置五项，回看教程后确认重置，保留已读状态，比较前后完整 localStorage。198 项检查、84 张截图。`metrics.json` 统计 792 个设置控件样本，未见热区重叠、越界或截字。触屏最小高度 44.18、最小间隙 7 CSS px，390 宽分别为 44.42、7.04。
- `font.png` 同段战后长文放入寝室对话播放器，34 → 40 设计像素，2 → 3 页，实按 Enter，逐页拼回原文。四张教程卡均核对较大正文，另有标准档对照。`freeze-report.json` 实测第二页暂停改大字，恢复后页号、正文和原字号均保持，新段为 40。`test/dialogue-linebreak.test.ts` 用框架折行核验大字五行、整词和行首禁则。
- `auto.gif` 固定即显、同一 19 字页，慢、中、快排程分别 2224、1390、765ms。按 50ms 步进时分别在 2250、1400、800ms 进入下一句，动图根据实测时刻拼接。`phase=after` 即显并开最快自动，醒来仍停帧，未挂翻页计时器。首轮并发启动有四档触及 12 秒加载等待上限，延长到 60 秒另跑 `wake-report.json` 通过。
- `shake.gif` 以 17ms 步进、慢放寝室原震屏事件。正常与减弱强度 0.004 和 0.0014，关闭后相机无偏移。系统减弱时三档均不震。`stick.png` 触屏固定右手 27% 推幅实测低、中、高分别 110、180.3、250 px/s，浮动左手 110.1、180.4、250 px/s；6% 静止，满杆 380。桌面首次并发测试的第一下未采到向量，等渲染帧后用 `desktop-report.json` 整轮复验为 111.3、182.5、250 px/s。
- `alert.png` 用 DEV 设置警觉 92 对照交叉纹与亮边。`target.png` 用种子 42 进入御膳房遭遇战，实点普通攻击和目标，对照空心圈及亮青对勾。辅助只改绘制。`pnpm check` 通过 177 文件、1771 用例、334 资源键与通行格校验。
- 最终 `play-report.json` 整轮六档 84 项通过。`summary.json` 按 README 的整轮复测规则合计 334 项通过、176 张浏览器截图，console error 和 pageerror 均为 0。动画取帧与重复诊断截图不重复计数。

## 38. C08a 对话阅读（2026-12-15，基线 `d2ab5fa`）

证据见 `.evidence/docs/screenshots/ui-20261213/C08a/README.md`，设计说明见 `DIALOGUE-TYPOGRAPHY.md`。`read.mjs` 用 Chromium 跑真实游戏，触屏五档加桌面鼠标。390×844 DPR 2.2 正常动效，360、394、430、788、1200 宽用系统减弱动效。

- `full-report.json` 六档 Canvas 共 156 项通过、132 张截图。寝室把战后最长原文送入真实播放器，短点补全、翻页并用 Enter 补全下一页，34 和 40 字号均无截断。用测试行核对小白、旁白、系统提示与菜单。金殿实际推进到楚公公、郑卿，御膳房从开场旁白点到小白。页眉左列降为 0.35，标记收起，立绘保留原表情。
- `390-wait.png` → `390-peek.png` → `390-resume.png` 按住时等待超过原剩余时长，前后读数均为 3356 ms，松开后降到 3139 ms，同页恢复。细线宽度取实测内容宽乘剩余比例。`phase=after` 开最快自动仍无计时器，长按松开不消费醒来 CG，再点才放行。战斗点「迎战」进入教学，实按至机器人、敌方动作、白色小精灵提醒和玩家回合，插话始终未排自动翻页。
- `extra-report.json` 主验 WebGL 另 8 项通过。`reading.gif` 采样 34 帧，附 `frame-times.json`。记录页暂停并恢复，按住时重入寝室黑场无额外压暗。命名段跳过后 DEV 定位小白，实际交互并长按，松开仍为原句，短点才出现四选项。准备标记收起，预览前后 localStorage 一致。
- `pnpm check` 通过 178 个测试文件、1776 个用例、334 资源键及通行格。新增 `test/dialogue-reading.test.ts` 覆盖同指松手、多指、取消、画布外松手、模态、失焦、销毁与系统提示收脸。未测 APK、实体设备及正式全章通关。跳过确认、已读快进和记录头像留给 C08b。
- `webgl/main-report.json` 默认 WebGL 另跑 390 主流程 26 项通过。三份报告共 190 项、159 张截图。`summary.json` 复核 114 个可见非模态对话面板，未发现越界、截断、姓名色或等待条偏差。console error、pageerror 均为 0。初次固定等待未覆盖渲染延迟、战斗未等开场卡与小白显示名误判的诊断记录放在 `diagnostics/`，不计入整轮结果。

## 39. C08b 剧情跳过、已读快进与记录头像（2026-12-15，基线 `b2415ab`）

证据与复现脚本见 `.evidence/docs/screenshots/ui-20261213/C08b/README.md`。复用 Compose 页眉、卡片、记录窗与现有立绘，未改剧本、战斗插话或存档槽格式。

- 开幕、金殿、寝室主线与御膳房带后续事件的剧情段首次跳过要确认。普通可重复交互、手机未解锁提示、准备阶段郑卿短句和已翻空的床桌直接结束。视频按钮明示「跳过视频」。按住对话跳过键暂停推进，松开才执行，取消确认恢复当前页。开幕预览经开场视频进入寝室仍保留预览标记。
- 完整读完一个独立段落才登记已读，确认跳过不会替玩家标记没看的内容。设备设置 `readStory` 最多 512 个指纹，按场景和脚本内容区分，改稿后重新认读。预览只改 C07 的内存副本。已读段可直跳或点「快进」，每积满 160 ms 至多走一次补全或推进，保留演出等待和 C07 速度设置。选项前结束本段，不把快进带入下一段。醒来停帧仍需手动放行。对话记录从当前场景的角色立绘取头肩帧，旁白、系统或没有对应贴图的发言仅显示文字，长句按可用高度提前分页。
- 自然与跳过均走原 `finishDialogue()`、金殿 `complete` 或开幕 `finish()`。状态型 cue、拾取和变身仍由原收尾负责，跳过不遍历表现型 cue。寝室选项不自动聚焦，厨房沿用 120 ms 保护及限时首项自动聚焦。
- `full-report.json` 六宽 Canvas 159 项、`extra-report.json` 390 宽 WebGL 20 项、`press-report.json` 触屏及桌面 21 项通过。合计 200 项、55 张截图，三轮均无页面或控制台错误。触屏页眉、确认和记录按钮最小边 44.18 CSS px，最小间距 7 CSS px。`fast.gif` 实录已读快进停在提问菜单，`fast-mail.gif` 为小图。
- `pnpm check` 通过 179 个文件、1781 个用例、334 个资源键和通行格校验。浏览器从舞台预览进入，书桌交互及厨房提问由 DEV 直接调现有流程，重读醒来段预置预览已读。未测 APK、实体设备、全章自然通关、全部剧情分支及全部角色头像裁切。

## 40. C09 寝室场景化教学（2026-12-15，基线 `6e717c2`）

证据在 `.evidence/docs/screenshots/ui-20261213/C09/`。沿用摇杆、交互按钮、页眉、菜单和物品页的通知栏。未增素材、交互目标、剧情分支或存档槽字段。

- 寝室自由探索先在触屏摇杆画出拖动手势，减弱动效时保留静态方向，键鼠显示方向键和 WASD。实际位移后提示左上任务入口，首次靠近郑卿强调原交互按钮，走开即收。交互仍需玩家点按或按 E。首进准备阶段提示继续探索或找小白出发。短提示不拦截指针，不暂停角色，不弹说明卡。
- 只有床或桌战利品写入成功、数量增加才触发拾取提示。手机属于初始库存。菜单图标标「新」，根菜单强调「物品」。玩家主动打开后，通知栏点名刚获得的道具，原有选中项不变。桌上同时取得两件时提示列表靠前的喵仔小馒头。玩家自己选中才消掉该行的新标记，未代用。读档后若没有本次增量，沿用库存尚未查看的「新」标记及列表顺序。
- 设备 `seenTutorials` 分步去重，保留原任务和菜单卡已学记录。设置 → 辅助 → 寝室提示可关闭和重开，恢复默认会重新开启，保留已学项。关闭后仍能回看两张完整说明。预览开关和已学记录均不写设备。御膳房和战斗的教学卡保持原交互。
- `full-report.json` 六宽 Canvas 158 项、58 张截图。触屏宽 360、390、394、430、788 和桌面 1200。390×844 DPR 2.2 验双指推杆加交互，430 验左手浮动与较大字号，390 以外均启用减弱动效。360 和桌面实际关闭、回看、重开，已学移动提示不再出现，仍可触发下一步。390 和桌面长按隐藏对话框、松开停在原句。`summary.json` 记录实测触屏点击目标最小边 44.18 CSS px，抽查相邻控件间距最小 7 CSS px，可见组件未检出越界或截断。
- `webgl/webgl-report.json` 390 宽 WebGL 24 项、`desk/desk-report.json` 390 宽桌子双拾取 20 项通过。三轮合计 202 项，控制台和页面错误均为零。`guide.gif` 和 `guide-mail.gif` 为手势实录帧与操作节点截图合成。`pnpm check` 通过 180 文件、1786 用例、334 个资源键和通行格校验。
- 通过 `phase=explore` 及 `phase=naming` 舞台预览进入，按原剧情跳过确认进入准备，实际走位拾取。未测 APK、实体机、正式全章自然通关、正式存读档跨设备流程。物品飞入和交互物状态留给 C10。

## 41. C10 寝室调查与拾取（2026-12-15，基线 `dc4bc6d`）

证据在 `.evidence/docs/screenshots/ui-20261213/C10/`。验收脚本和 `summary.json` 同目录。未新增素材、按钮、存档字段或剧情节点。

- 寝室探索用静态菱形标出未查对象，靠近时亮起局部金圈，原追踪星优先。调查后可重看的对象改为小型交互图标。郑卿沿用 `talkedZheng`，普通风味调查只记本次场景。准备阶段床、桌重新按 `loot.bed`、`loot.desk` 显示，领完撤掉菱形，仍可重看空床和空桌对话。对话、菜单、任务、演出期间收起标记。
- 床桌对话自然读完和跳过都走 `completePrepLoot()`。只有 `FieldBag.write()` 成功才取背包前后数量增量，按 `ITEM_ORDER` 自动逐件展示。图标从交互点浮出，卡片停读 1.65 秒，显示物品页同款图标、名称、实际增量、使用时机，再缩到已布局的 `stage-header-menu` 中心。390 宽实测终点为设计坐标 (655, 65)。减弱动效仅保留静态卡。无新增点击区，保留 C09 物品教学，卡片遇模态隐藏停表，离场销毁。
- `c10-report.json` 六宽 Canvas 共 169 项通过。360×800、390×844、394×852、430×932、788×1288 触屏与桌面 1200×648 键鼠。390 DPR 2.2 双指推杆加交互，390 和桌面长按隐藏台词、松开恢复原句，430 左手浮动与大字，390 以外均开减弱动效。触屏抽查跳过、确认、交互、菜单、物品和物品页控件最小边 44.18 CSS px，页眉、筛选、物品行间距最小 7 CSS px。
- 390 DPR 2.2 专项中，`webgl/webgl-report.json` 21 项验证 WebGL 双拾取及菜单终点，`bed/bed-report.json` 19 项验证正常读完台词、模拟写入失败后重试，`lifecycle/lifecycle-report.json` 25 项验证菜单暂停恢复和队列未空时重启，`animation-report.json` 30 项同时采集 `pickup.gif`（72 帧、4.8 秒）。五轮合计 264 项，页面和控制台错误为零。轨迹按 Phaser 每帧记录，避免仅凭截图间隔漏掉最后一帧。
- `pnpm check` 通过 181 文件、1790 用例、334 个资源键和通行格校验。舞台预览从 `phase=explore`、`phase=naming` 进入，实际走位拾取。存档覆盖限于现有存读测试和归一化后重复领取单测，写入失败用预览背包模拟。未测正式整章自然通关、正式存档槽往返、APK 和实体机手感。

## 42. C11 御膳房个人警戒与全图危险（2026-12-15）

证据位于 `.evidence/docs/screenshots/ui-20261213/C11/`。基线 `e377602`，复用原视锥、`EmotionBubble`、警觉条、追兵箭头与 `audioDirector`。未改 `PatrolUnit`、暴露计算、发现与先手判定、追踪剧情失败、A04 疑心与限时应答。未新增素材或存档字段。

- 巡逻沿用普通锥。起疑沿用原问号口径（含巡逻中个人警觉大于 0.1 的预警），改为深底黄问号，正式起疑继续用加强描边。进入追击显示红叹号，脚下双尖角避开 A08 攻击环。视野外或脚底靠近控制区时改用玩家指向追兵的边缘箭头，近邻箭头合并。搜索期可见敌人显示青色三点，回程撤掉。残留警觉不再把搜索误画成问号，整队脱追后沿用 1.4 秒「甩掉了」。
- 地图沿用 25、55、80 分界。默认进度条由低档 10 增至中档 16 设计 px，高档起两侧短光带呼吸，危急档同一底衬内显示「即将被梦域驱逐」。辅助模式保留 20 px 纹理、亮白危险符号，辅助或减弱动效下警觉条与光带不脉冲。满格仍走原驱逐流程。页眉、警觉条、攻击牌纵向错开，教程、菜单、地图、对话、选项、演出和扭曲时统一收起提示。
- 整队开始追击只播放一次已有短警报（1.25 倍速），同伴响应、被抓和气泡不叠声。取消被抓的全屏红闪，保留原反应时间、扭曲与剧情转场。警报句柄在驱逐和离场时释放。
- `verify.mjs`、`final-report.json` 共 67 项通过，42 张截图。Chromium WebGL 触屏 360×800、390×844（DPR 2.2）、394×852、430×932、788×1288 与桌面 1200×648 键鼠，后者验证方向键。除 390 和桌面外均减弱动效，430 和 788 同开大字、色彩辅助、静音，实录警报与心跳音量为 0。菜单实点，重入走 DEV 模拟战斗返回。六宽对照固定巡逻样本和地图值，警示文字实测设计坐标 x 415–571、y 191–217，位于胶囊内。首轮模拟同伴退追时仅重置阶段，残留高警觉触发预警，修正样本后全量复跑。
- `live.mjs`、`live-report.json` 的 390 专项通过 8 项。DEV 传送至 (15,36) 后由真实巡逻自然发现，实录两只追击、一次警报、被抓扭曲和进入战斗。84 个 WebGL 采样帧，`chase.gif` 截取后 72 帧按 15 fps 播放，仅作过程示意。
- `loss.mjs`、`loss-report.json` 的 390 专项通过 6 项。自然发现后用 DEV 传送拉开距离，实测离屏箭头、自然转入搜索和回程。随后 DEV 设置警觉 90、100，验证没有追兵时仍有地图警示，驱逐后撤掉警示、光带、箭头与心跳。三轮合计 81 项通过、46 张截图，页面与控制台错误均为零，汇总见 `summary.json`。
- `pnpm check` 通过 182 文件、1795 用例、334 个资源键和通行格校验。未测正式整章、全部追踪剧情分支、APK、实体机触感与听感。

## 43. C12 御膳房失败原因与渐进帮助（2026-12-15）

基线 `1549deb`。证据目录 `.evidence/docs/screenshots/ui-20261213/C12/`，汇总见 `summary.json`。沿用原危险卡头、插画和模态转场。D08 另处理插画。未改警觉驱逐、战斗、剧情台词、判定、时限、重试去向和清怪记录。

- 失败事件交给 `src/story/ch01-kitchen-failure.ts` 生成卡片文案。跟踪被发现时先播原台词，卡片取真实说话人。越过老肯、没及时藏好、藏错橱柜、老肯搜查时没在草堆、善变耗尽、两次接话超时分别说明。位置按实际 `checkpoint` 显示，入口、传膳门前重新查看、屏风后跟踪、灶台前、传膳门前接话分别对应 `explore/gate/pair/stove/follow`。
- 按失败时的剧情阶段识别同一挑战。同幕换原因仍累加，提示针对本次原因。草堆与端菜、跟随老麦与门前接话即使共用重试点也分开算。首败只解释，二败加一句提示，第三次起「操作教学」可在原插画位置展开和收起。只展示键鼠或触屏说明，按钮位置固定。成功清零，场景重入仅接收重试载荷的次数，保留预览标记，不写存档或教学已读表。
- 失败卡无自动聚焦，前 220 ms 忽略激活，关闭前锁定出口。`verify.mjs` 在 Chromium WebGL 触屏 360×800、390×844（DPR 2.2）、394×852、430×932、788×1288 和桌面 1200×648 做 108 项检查。除 390、桌面外减弱动效，430、788 同开大字。草堆样本直接触发老肯抵达回调，第二轮设置橱柜状态，每轮重复触发并按 Enter、Space、Escape，实点重试到 (13,40)，键盘 Tab / Enter、鼠标和触摸开合教学，核对文字、按钮位置、预览存储。最小目标边 46.53 CSS px，最小间隔 7.92 CSS px。
- `live.mjs` 在 390 宽跳过对白，连续三轮自然等完每轮的两个接话窗口，实点重试回 (15,7)，查看教学，第四轮回车接话后清零，7 项通过。`help.gif` 由这四张失败与教学截图缩放串联，展示状态变化，非实时录像。
- `pair.mjs` 桌面专项 8 项通过。提前到达躲藏截止点，重试回 (15,6)，按 E 查看门，DEV 传送到屏风按 E 躲好，验证成功清零。注入老肯、太监发现事件和超前失败，核对对白后卡片、双击重试回 (18,6)、同幕切换原因、教学和返回标题。
- 三轮共 123 项通过，42 张 PNG，控制台和页面错误均为零。`pnpm check` 通过 183 文件、1799 用例、334 个资源键与通行格检查。未实走全部巡逻发现路径、整章正式流程、APK 和实体触屏设备。

## 44. D01 标题主视觉（2026-12-15）

基线 `5a45e86`。原文 `UI-REVIEW-0.1.93.md` 153–165。证据在 `.evidence/docs/screenshots/ui-20261213/D01/`。`summary.json` 汇总 `final-report.json` 和 `keyboard.json`。`*-first.png`、`*-progress.png`、`*-guard.png` 分别记录首次、已有进度和重开保护，另有重载复验及桌面无手动档样本。

- 参考矿工、小白立绘及周全设定，游戏素材大师任务 `imxnvj6qc8865b1` 生成一张原稿。先在证据目录隔离试排，按短屏、长屏核对矿灯和背影，再等比缩放并柔化边缘、增强小白天蓝光。运行图 1080×1920，236864 B，沿用 `title` 包 `img.title.bg` 和独立 Logo、三行像素字。原始提示词、来源与费用范围见 `ASSET-CREDITS.md` §1，后续分层锚点见 `ART-STYLE.md` §4。保留原有推近、余烬和减弱动效路径，D02 分层动画另做。
- 原单列会挡住周全。改为主键独占首行，次行三键等宽，保留检查点和禁用说明。`verify.mjs` 在 Chromium WebGL 触屏 360×800、390×844（DPR 2.2）、394×852、430×932、788×1288 及桌面鼠标 1200×648 跑正式标题。除 390 和桌面外开启减弱动效，430 和 788 带大字设置。首次点开始进入序章，注入已有进度、周目与手动档后实点继续进入御膳房。新游戏取消和 Escape 保持三项数据不变，确认进入序章时检查点清空、周目重置、手动槽内容不变。
- `keyboard.mjs` 在桌面有进度但无手动存档时检查警告、Enter 不误确认、Escape 返回、Tab 聚焦后回车进入御膳房。两轮共 122 项通过，32 张浏览器截图，页面与控制台错误为零。最小命中边 44.18 CSS px，最小间隔 7 CSS px，按脚底锚点估算与主键上缘最小净距 20.10 CSS px。
- `pnpm assets:scan`、`pnpm check` 通过，184 文件、1800 用例、334 个资源键，通行格比对通过。`test/title-art.test.ts` 检查运行图尺寸、角色与宫殿取色、底部菜单暗区。未测试 APK、实体设备、整章通关或全部手动槽读写。

## 45. D02 标题分层动态背景与首次原图（2026-12-15）

基线 `50f835e`，原文 `UI-REVIEW-0.1.93.md` 153–178。用户追加「如果是初次打开游戏的话，最好用原来那张图。」证据目录 `.evidence/docs/screenshots/ui-20261213/D02/`。

- 标题每次 `create` 读取一次 `loadProgress()`，与菜单共用结果。无正式检查点（含首次、仅有设置、无效数据、重开后仍有手动档）使用 `img.title.bg`，恢复原版渐变、缓慢推近和余烬。`cmp` 与 `5a45e86:public/assets/img/title/title_bg.webp` 一致。正式第一章检查点对应 `img.title.dream`，与 `50f835e` 的 D01 文件逐字节相同。两份哈希见 `assets.sha256`。不改写存档、菜单和重开保护逻辑。
- `tools/compose-title-layers.py` 本地处理 D01 图，未重新生图。480×432 透明图集 34064 B，近景先补掉小白，再叠独立裁片。近景相对远景横移 ±3 原图像素，小白上下浮动 ±4 像素。共同等比推近至 1.025 倍。裂缝、眼灯用局部加色，浮尘复用 `addDustMotes`。减弱时保留静态构图，监听系统及游戏内偏好并随 SHUTDOWN 解绑。两张底图和图集均由 `title` 包管理，合计新增 154724 B，整个标题包含音频 2059234 B，预算 6 MiB。首次也会加载两图，未测设备显存峰值。
- `verify.mjs` 走 Chromium WebGL，触屏 360×800、390×844（DPR 2.2）、394×852、430×932、788×1288 和桌面鼠标 1200×648。除 390 和桌面外开启减弱动效，430、788 同开大字。`*-first` 实点开始进序章，`*-progress` 注入御膳房进度和手动档，`*-guard` 取消及 Escape 保留数据，实点继续到御膳房检查标题包释放，`*-return` 同页返回，重载后确认重开进序章，`*-cleared` 同页返回核对首版图与开始主键。首次批测至 788 启动时固定等待不足，改等标题容器挂载后单独复跑 788，`final-report.json` 合并前五宽与 `788.json`。`keyboard.mjs` 在无手动档时核对警告、Enter 不误确认、Escape 返回和 Tab / Enter 继续。两轮 202 项通过，44 张截图，最小命中边 44.18 CSS px，最小间距 7 CSS px，梦境图脚底至主键上沿估算最小 20.17 CSS px。
- `motion.mjs` 在 390 宽 DPR 2.2 验首次空存储、坏进度、寝室检查点、系统动态切换、游戏设置覆盖与连续三次重入。`motion.json` 14 项通过。`motion.gif` 按 WebGL postrender 采样间隔合成 79 帧，`preview.gif` 为邮件缩小版。眼灯 alpha 实测 0–0.93，裂缝 0.08–0.86，12 粒轻尘。重入稳定为单个背景容器、17 个 tween、图集 5 帧（含基础帧）。减弱后 0 个 tween，间隔 2.1 秒 `still-a.png` 与 `still-b.png` 字节相同。`summary.json` 合计 216 项，页面及控制台错误为零。
- `pnpm assets:scan`、`pnpm check` 通过，184 文件、1803 用例、336 个资源键及通行格比对。未测 APK、实体机、整章通关与全部手动档读写。动图为浏览器采样，不能代表实体设备帧率。

## 46. D03 御膳房探索地图精修（2026-12-15）

基线 `8e6d485`，原文 `UI-REVIEW-0.1.93.md` 第 1229 行。证据在 `.evidence/docs/screenshots/ui-20261213/D03/`。

- 390×844 基线中，灶台、长案、挂肉架和木箱占了 23 格可走地板。沿用 28 个仓内贴片实例，将这批硬物收回相邻墙带。五个灶口保留在面向通道的第一层墙上，端菜点仍在西案。柴房加格窗冷光和散草，灶侧补暖光，备膳间用八瓣铜花，传膳廊铺朱色回纹。墙脚和道具增加接触阴影。全部离线合成，沿用 1536×3072 WebP、2× 显示和原资源键，增加 201088 B。详见 `DESIGN-KITCHEN-MAP.md` §8。
- `compare.py` 与 `grid.json` 核对基线房间源码逐字节相同，附完整 64 行、可走坐标和视觉格差异。御膳房 **1188/2048** 格可走，776 格墙、84 格矮障碍。可走格上覆盖 ≥60% 的道具从 32 格降到 9 格，全部是可躲的干草。`test/kitchen-airwall.test.ts` 另对贴片实际矩形作检查，保留后门原有 17 px 门槛。未改角色、交互、剧情、碰撞、视野或遮罩实现。
- `verify.mjs` 在真实 Chromium WebGL 中运行探索预览。360×800、390×844（DPR 2.2）、394×852、430×932、788×1288 用触屏摇杆，1200×648 用方向键。除 390 和桌面外开启减弱动效。复用 DEV 定位，冻结巡逻更新并设目光宽限来隔离地图，实走西灶贴墙、横穿原长案位置、进入草堆。查验两侧掀锅盖、门前交互、区域地图暂停与 Escape 返回。初跑教程未稳定关闭，改等教程出现、关闭且恢复控制后复测。`compare-*.png` 左旧右新，390 宽同机位。`before-report.json` 和 `after-report.json` 保留坐标和可见格。
- 遮挡在 `(9,9)` 朝东取样，避开近身光圈。`(12,9)`、`(13,9)`、`(14,9)` 依次是第一层墙、第二层墙、墙后地板。实读暗幕 Alpha 为 `[0,255,255]`，探索遮罩为 `[255,0,0]`。未用增加透光补道具。`screen.mjs` 预览到屏风旁按 E，绢面可见、角色 Alpha 0.22，随后进入两人进门台词。`story.mjs` 从草堆预览直接调用入藏，等老肯到达后按 K，回灶台检查远处任务金标、近处「端起脆皮鸡」及按 E 后 `foodTaken=true`。
- `pnpm assets:scan`、`pnpm check` 通过，184 个文件、1806 个用例、336 key / 336 URL。`assets:pass` 的 509/1782 对应寝室。未测 APK、实体机、全章通关、自然巡逻全路径、显存及帧率。未重制战斗背景和存档缩略图。
- `summary.json` 汇总 6 宽 66 项通过，页面与控制台错误为零。16 张旧图、96 张新版截图中配对 13 组，逐组比较相机坐标、玩家位置和朝向、交互文字以及完整可见格集合均一致。

## 47. D04 角色行走动画（2026-12-15）

基线 `0ac866a`，原文 `UI-REVIEW-0.1.93.md` 第 1230 行。证据在 `.evidence/docs/screenshots/ui-20261213/D04/`，入口 `REPORT.md`、`mail.gif`、`compare.png`、`six-widths.jpg`、`summary.json`。

- `audit.json` 逐帧解码周全、下蹲和五套御膳房角色共 56 个方向。周全旧左侧一轮只有一次明显跨步，右向和左前斜有边缘触框，鞋底最低可见行的下沿在 387–394 之间。用已有 sprite 视频和已校正北向重排双步，横排 20×168×400，站立仍 160×400。全 160 帧按 alpha > 60 量到鞋底 394、身高 365–371、留边 ≥2px，首尾差 / 相邻平均差 0.422–0.907。没有新生成、非等比拉伸或逐帧缩放。详见 `ASSET-PIPELINE.md` 与 `zhou-final.json`。
- 寝室触控顶墙的横轴舍入残量约 0.00000017px/帧，旧逻辑仍踏步。新表现层≤0.001px 视为静止，沿墙照常动。两场景周全、替身、巡逻和剧情双人按移动距离取帧，常规 180px/轮、潜行 100px/轮，探索脚步声半轮一次。保留碰撞、速度、观察朝向、任务判定、存档与脚底锚点。老肯老麦先走位再更新帧，伪装同帧跟脚，转向保留进度。
- `run.mjs` 真实 Chromium WebGL、DPR 2.2，360×800、390×844、394×852、430×932、788×1288 触控摇杆、1200×648 键盘。除 390 和桌面外启用减弱动效。两场景 12 页 30 段走停，顶墙、斜滑、离墙、常速、变身、触屏小步和跑步，页面与控制台错误零，未写 `avm.run.v1`。御膳房用 DEV 定位和目光宽限，直接装配不同替身以隔离测试。首轮寝室过早操作，终版改等摇杆可用。
- `fixed.mjs` 在两版游戏内以 40ms 固定增量注入相同输入，七组共 480 帧，世界坐标逐帧相同。老肯跑步和老麦转向替身最大滞后分别从 15.2 和 10px 降到 0。六种身份共 48 个方向都从走帧回到静态，九名巡逻单位 2151 对相邻帧的走停与实际位移一致。双人短路径检查到点当帧站立。`wall/side/south/ken/mai/pair.gif` 取自 WebGL 游戏画面，邮件版 1,966,348 字节。
- `screen.mjs` 屏风按 E 入藏、两人进门。`story.mjs` 从草堆预览调用入藏，老肯到达后按 K、变身、老麦过来、回灶台按 E 端鸡。`extra.mjs` 验西灶顶墙、Shift 蹲行再停、调用临时伪装入口变太监、巡逻御厨和倒计时归零复原。`pnpm assets:scan`、`pnpm check` 通过，185 文件 / 1810 用例、336 key / URL，寝室 509/1782 可走格匹配。未测真机、APK、全章通关、所有巡逻追击路径或音画逐采样同步。旧蹲姿静走的屈身幅度差、部分太监原帧宽袖触边仍在，未重画这些角色。

## 48. D05a 专属图标（2026-12-15）

基线 `bed0d43`，原文 `UI-REVIEW-0.1.93.md` 第 44–83、530–556、734–777、1152–1174 行。本地证据 `.evidence/docs/screenshots/ui-20261213/D05a/`，先看 `overview.png`、`REPORT.md` 与 `summary.json`。

- A08 的六态、按键和判定照旧。可偷袭键用金色短刃，其余攻击用交叉双剑，随原状态染色。脚环下沿增加暗底四角锁定标，目标切换跟随，脱离范围或伪装收起。保留头顶目标名和状态词。B04 的选中角标、虚线环、背袭双折线与落点箭头照旧。
- B03 普攻沿用双剑，解离突刺由偷袭短刃改为横向穿透菱形。攻击物品保留原物品图、三行说明。B02 保留盾、意志格和数值，补意志晶体和持续增益双箭头。满级防御、增益和七格意志并存时，短栏图标按行高收至 28，解决 788 与桌面第二行越界。C02 七卡按属性键取图，成长卡减小内边距，满级「意识强度 7 +1」图标由初测的 33 恢复至 40 设计 px。未改玩法、费用、命中框或存档。
- §25 线性图标脚本新增 7 枚、强化 2 枚，常驻净增 28,465 字节，来源见 `ASSET-CREDITS.md`。16×16 缩图按 alpha ≥96 计，旧双剑仅 24 个可见像素，强化后 96。十图最少 51 个可见像素，任意两个二值掩模至少相差 43 像素。此项是轮廓回归检查，未做玩家盲辨测试。
- Chromium WebGL 六档 360×800、390×844、394×852、430×932、788×1288 触摸与 1200×648 桌面键鼠，减弱动效、色彩辅助和大字开启。探索和战斗触摸 DPR 2.2，桌面 1，满级属性六档 DPR 2.2。五份报告 1,046 项通过、102 张游戏截图，页面及控制台错误零。所测触屏热区 ≥44 CSS px，间距 ≥7 CSS px，桌面沿用键鼠布局（五键间距约 2.97 CSS px）。DEV 定位和预览满级样本只用于取证，未测 APK、真机、全章、全部自定义按键布局及真人辨认速度。
- `pnpm assets:scan`、`pnpm check` 通过，186 文件 / 1813 用例、343 key / URL，寝室 509/1782 可走格匹配。既有未引用资源警告保留。D05b 界面装饰和层次、D06 声音另做。

## 49. D05b 周全档案、任务卷宗、小白图鉴与界面层次（2026-12-15）

基线 `ea402a7`，原文 `UI-REVIEW-0.1.93.md` 第 44–83、868–910、1152–1174 行。本地证据 `.evidence/docs/screenshots/ui-20261213/D05b/`，见 `REPORT.md`、`summary.json` 和 `final-390-{profile,scroll,mixed,battle}.png`。

- C01 原用周全平常对话立绘。档案现用游戏素材大师 `imxnybvpn99b67d` 单张原生透明半身图，常驻增量 57,974 字节，沿用 224×280 设计框。保留原头像、剧情表情映射、身份、等级、本级成长、效果与 D05a 七属性图标。资源规范及来源见 `RESOURCE-SPEC.md`、`ASSET-CREDITS.md` D05b。
- 系统菜单加黑金书签，C04 卷宗列表与详情共用轴头、细绳和方印。小白图鉴加天蓝扫描线、电子眼与头像角框，保留未知剪影和问号。梦域御膳房页眉用天蓝微光环，战斗指令区加朱红折角与金线。均为静态程序绘制，沿用现有布局、命中与模态动效。剧情保留原轻边、名印、纸白正文和小白电子线，另测了周全、小白和旁白。
- Chromium WebGL，360×800、390×844、394×852、430×932、788×1288 触屏与 1200×648 桌面键鼠，均为 DPR 2.2、减弱动效、色彩辅助和大字。任务星标取消、详情恢复追踪、E 触发剧情、战斗五键与小白图鉴实测，混合图鉴用预置一条已知记录验证读后不改写。390 和桌面补测正常动效下对话。共 58 张截图、浏览器断言 363 项、截图检查 84 项全过，页面和控制台错误为零，所测触屏热区最短边 44.18 CSS px、最小间距 7 CSS px。未测 APK、真机、全章正式通关、所有怪物组合及全部自定义布局。
- `pnpm assets:scan` 和 `pnpm check` 通过，187 文件 / 1816 用例，344 key / URL，寝室可走格 509/1782 一致。既有未引用资源提示保留。

## 50. D06 按钮、操作音与触觉（2026-12-15）

基线 `415adea`，原文 `UI-REVIEW-0.1.93.md` 123–145、530–556、1092、1170。证据在 `.evidence/docs/screenshots/ui-20261213/D06/`，见 `REPORT.md`、`summary.json`、`accept.gif`、`fail.gif`、`pickup.gif` 和 `task.gif`。

- 共用 Button 在按下时底板下沉、内收，合法激活后短促回弹、描边。移出取消、禁用和加载不激活。同步业务反馈替换默认点击，同一次操作只发一次，物品专用音保留。离墙潜行、非法目标、拾取保存失败等显示原因并局部横震。相机与局部横震共用正常、减弱、关闭强度。减弱动效保留静态状态、原因与数值。
- C10 图标落卡后按成功入包量递增，实测辣条 ×0 → ×1 → ×2 → ×3。C04 完成卡点亮五角星，随卡片收束，更新任务不会误播完成音。受击沿用命中震屏，增加从敌人原格朝玩家的来向三角，闪避和未命中没有来向提示。意志不足的技能保持禁用，打开技能窗时意志晶体闪动，仍写明差额。
- A08 复用攻击状态，只在可操作帧进入可偷袭时提示，菜单返回不会重播。按钮、交互、失败和偷袭使用原点击音的不同速率；任务完成复用原命名确认音，移入 core 供两场探索共用。没有生成新素材。音效受静音和音量控制，独立的「声音 → 触觉反馈」默认关、设备保存、预览隔离。`cordova prepare android` 确认生成的清单有 `android.permission.VIBRATE`，无 API 或拒绝时静默降级。
- Chromium WebGL、DPR 2.2、大字。设置页 360×800、390×844、394×852、430×932、788×1288 触屏与 1200×648 桌面，正常和减弱动效。桌面新开关最初高度及间距不足，已改按 CSS 缩放计算。六份报告共 155 项断言通过，记录的页面及控制台错误为零。新开关最小高度 44.18 CSS px，最小间距 7 CSS px。另测 390 双指摇杆加交互、键鼠、预览、失败重试、战斗选取与取消、新游戏确认保护。意志不足采用预览内置零，背包失败采用测试注入。声音记录为 Phaser 请求，振动记录为浏览器替身调用。未测 Android APK 实机、实际马达与外放、iOS 或全章串跑。
- `pnpm assets:scan`、`pnpm check` 通过，188 文件 / 1822 用例、344 key / URL，寝室 509/1782 可走格匹配，既有未引用资源提示保留。另跑 widgets 框架单测 18 文件 / 404 用例通过。

## 51. D07 御膳房章节回顾（2026-12-15）

基线 `48a0212`，原文 `UI-REVIEW-0.1.93.md` 1136–1151。复用 `kitchenEnd` 宫门插画、卡头、金线与原有按钮，保留「现在，他是老麦了。」和「第三节 · 养心殿 待续」，不评级。统计口径、重试与旧档见 `SAVE-SYSTEM.md` §11。

- Chromium WebGL，DPR 2.2，触屏 360×800、390×844、394×852、430×932、788×1288，桌面 1200×648。390 正常字号和动效，其余大字及系统减弱动效，另测 390 大字正式流程。两个按钮最小高度 46.53 CSS px，最小间距 7.92 CSS px，触摸重开、返回、桌面 Tab + Enter、预览重开不写盘。六宽 35 项、事件 16 项均通过，无页面及控制台错误。
- 正式流程测试经标题继续、背后 K 偷袭、菜单暂停、槽 1 保存和恢复、巡逻发现、遭遇战往返。仅出现 `?` 后脱离回到巡逻，发现数 0 → 0，亲眼发现进入 `!` 后变为 1，呼援不另计。战败 +16、胜利 +84，各二次调用结算闩未重复发放。沿用原返场逻辑，败场未带回清怪，胜场只带本次目标。失败重试、躲进草堆、偷袭老肯、端盘、门前重试、Enter 应声、跳过身份替换对白后，结束卡为 00:21、经验 +100、战斗 2、成功偷袭 3、被发现 2、黄金脆皮鸡（剧情）。标题继续复现同一快照，重开清空，旧完成档说明未记录。
- 测试用独立浏览器存储，预置探索检查点，用开发定位省略步行，直调场景存读和跳过方法，注入战斗胜败入口及两次剧情失败原因。未完整打完战斗、逐幕步行通关、逐槽点选存读界面或测试原生设备。`pnpm check` 通过 189 文件、1829 用例，344 资源及地图 509/1782 可走格检查通过。
- 证据 `.evidence/docs/screenshots/ui-20261213/D07/`，主图 `events-390-final.png`，复播 `events-390-continue.png`，旧档 `events-390-old.png`，六宽 `card-*-done.png`，复现与原始数值见 `REPORT.md`、`card.json`、`events.json`。

## 52. D08 御膳房分原因失败插画（2026-12-15）

`kitchenFailure` 原样携带 `cause`。卡片按直接原因或 `spotter` 索引 `KITCHEN_FAILURE_KEYS`，不从共用的教学、重试点或台词推断。`fail()` 的判负、D07 发现计数、重试载荷和剧情不变。静态图沿用 520×260 设计位和红色「行踪暴露」，不新增闪动。首次只讲原因，第二次加提示，第三次起教学替换图，收起恢复同图。

| 触发 | 画面线索 |
| --- | --- |
| gate / ahead | 传膳门缝红光与周全，队尾老肯与走到前方的周全 |
| cabinet / hay | 橱柜与搜查者，干草堆旁的老肯与暴露在外的周全 |
| disguise / missed | 老肯外貌崩裂露出周全，接话超时仍是老肯面对老麦 |
| oldKen / oldMai / cook / helper / eunuch / guard | 每种发现者各一幅，帮厨沿用御厨造型，改为斜向与菜篮，御厨配灶台 |
| preview 或缺专图 | 旧 `UI_CARD_KEYS.kitchenFail`，双缺只保留文字、教学与操作 |

生成服务两次 HTTP 429，无成图。改用原立绘、方向图、地图与道具离线合成 12 张带裂纹与折射碎片的无血腥分镜，见 `tools/compose-kitchen-failures.py`、`ASSET-CREDITS.md` D08 与 `RESOURCE-SPEC.md` D08。`test/kitchen-failure-art.test.ts` 检查三档原因、独立 WebP、尺寸、Alpha 与可选注册。`pnpm check` 通过 190 文件 1831 例、356 个资源键与地图通行校验。已有未引用资源警告仍在。

实测目录 `.evidence/docs/screenshots/ui-20261213/D08/`。`contact.png` 是 390 宽实拍卡面裁切合集，各原图独立保留。

- `verify.mjs` / `final-report.json` 以 Chromium WebGL 在 360×800、390×844（DPR 2.2）、394×852、430×932、788×1288 和桌面 1200×648 验证。手机触屏、桌面 Tab / Enter，430 和 788 大字，除 390 和桌面外减弱动效。检查三档帮助、关闭复原、触摸连点重试、位置与计数、预览存储、标题释放。390 额外遍历所有图和旧图回退，读取可见纹理及 D07 发现计数。
- `pair-report.json` 桌面推进门前超时、躲屏风、老肯发现台词、鼠标双击重试、太监和越位教学、回标题。`live-report.json` 在 390 自然等过两次接话窗口，三轮失败后再应答成功。`missing-report.json` 在 360 专图尚未落盘时实测 12 条预期加载错误，旧图、教学、重试和返回仍可用。
- 使用预览、跳对白、调位置与计时、调用场景的搜查、发现、失败入口覆盖分支。未逐种巡逻自然触发，未测实体手机、APK 或 GPU 内存峰值。
- `bothmissing-report.json` 同时拦截通用图与专图。初测暴露空分支导致 Compose 抛错，改为固定高度 `Spacer` 后 360 宽 23 项通过。`summary.json` 汇总主场景 150 项、门前与追踪 8 项、接话 7 项、两组缺图各 23 项。正常加载无页面或控制台错误，故障注入保留预期资源错误。六宽最小热区短边 46.53 CSS px，最小相邻间距 7.92 CSS px。


## 53. 第一章正式连续通关与 0.1.94 发布（2026-12-15）

38 项逐项验收见执行清单。实操基线 `83118b4`，版本递增前 0.1.93。证据根 `.evidence/docs/screenshots/ui-20261213/`，`FINAL/REPORT.md`、`events.jsonl`、`audit.json`、`check.mjs` 与 61 张截图保存在本地。独立 Chromium 153，390×844，DPR 2.2，空站点存储。脚本只读快照导航，用键鼠操作正式游戏，单次导航，无舞台预览、传送、注档或修改计时。`node check.mjs` 复核 PASS 61，无页面和控制台错误。

- 标题、开幕、寝室探索、金殿防御与剧情败北、醒来、征召和准备后进入御膳房。两场遭遇战胜利，包含技能取消、重选、确认和落点。自由偷袭四次。门前超时和跟踪被发现各重试一次，走完屏风、跟踪、草堆、老肯、端菜、三次限时应答和门前接话。疑心 0，持久进度 `kitchen.done`。
- 回顾显示探索 04:21、经验 +126、战斗 2、成功偷袭 6、被发现 3 和黄金脆皮鸡（剧情）。`23-result` 至 `25-gate` 可见次战胜利返场只保留当前目标，先前清除的五名巡逻重现。旧版 `f929726` 同样只传当前目标。本轮未改此返场规则。未安装安卓实体机，未实测马达、扬声器与显存峰值。D08 的生成请求限流，实际分镜用项目已有美术合成。
- 版本递增前后两次 `pnpm check` 均通过，190 文件、1831 用例、356 资源键。`pnpm android:release` 成功。包名 `com.universest.avm`，0.1.94，versionCode 95。`apksigner` 验证 v1/v2 通过，单一签名 CN=Universest。已核验 VIBRATE 权限、APK 压缩完整性、两版标题与分层图、档案图、地图和超时插画。
- 坚果云 `刺客大战矿工/刺客大战矿工-Android-v0.1.94-20261215-0942-第一章界面与操作优化.apk`，90,398,657 字节，回下载 `cmp` 一致，SHA-256 `231f2e9a7eb7bb12569c262b0fd95cd81d064e35f540d1fa44706ed2b7d576f0`。核验后按约定移除旧 APK，保留视频和素材。`RELEASE/` 留存检查、构建和签名日志。通关汇报含三张拼图与结尾截图，SMTP 250 `29d98110-dfdc-e9c0-0fd9-02555cfc8bf3@qq.com`，勿重复发送。

## 54. 姓名去框（2026-12-15）

用户纠正「人名不要带方框，那个叫示亡号……」。公共对话栏取消姓名专属背景、单框与宫廷双框，沿用姓名颜色、分隔线、内边距与改名 `Label`。金殿「楚公公」定格改为开放短线、菱形、圆点和墨色字形描边，共用该样式的「护驾！」同步更新。多信息面板与操作按钮保留。

- `pnpm check` 通过，191 个文件、1834 个用例，含 `test/name-open.test.ts` 3 项。资源及地图检查通过。
- Chromium WebGL 390×844 触屏和 1200×648 鼠标共 26 项通过。寝室预览调用原剧本 `CH01_PREP_STATUS_LINES`，检查周全、小白、郑卿切换及记录。金殿按剧情推进至楚公公发言和定格，战斗点击迎战、长按隐藏及恢复、推进至侍卫机器人并交回控制。12 张对话图的姓名两侧原框位置与同排底色 RGB 最大差值均为 0。
- 证据在 `.evidence/docs/screenshots/ui-20261213/name-open/`，定格看 `390-stamp-frame.png` 和 `1200-stamp-frame.png`。改名动画、战斗目标头顶字及伪装栏另做源码检查，本次未在 Android 设备实测。

## 55. 单手扇形操作布局（2026-12-15）

设置 → 操作设置新增第三种布局「单手扇形」（`controls.layout = 'fan'`），纵排 / 半环、默认值（纵排、右手、固定）与既有偏好全部保留。沿用「动作手」`hand`：右手把轮盘与三键一起放在右下，左手镜像到左下；动作手同时操作轮盘和按键，另一侧空白留给观察手势。`__avmKitchen()` 补 `layout`、`hand`、`stickMode`（生效值）与 `lookSide` 供验收。

| 项 | 规则 |
| --- | --- |
| 设置与偏好 | 布局行 `control-column` / `control-arc` / `control-fan` 三个等宽选项。扇形下摇杆显示固定且「浮动」禁用，但不改写已保存的 `stick`；切回纵排或半环恢复原浮动偏好。预览副本与正式设置隔离，重置回纵排。 |
| 扇形几何 | 共用 `fanLayout()`：圆心是摇杆视觉中心，右手三键极角（+x 向右、逆时针向上）为潜行 77°、交互 140°、攻击 177°，左手镜像。半径取按钮矩形距圆心 ≥124 设计 px（摇杆外半径 114 + 10 间隙）的最小值，三键真弧形且互不重叠（任意两键净距 ≥14 设计 px，覆盖触屏 92/14 档）。 |
| 尺寸 | `h = max(minHeight, 80)`：潜行 176×h、交互 200/228（触屏/桌面宽）×h+8、攻击 150/168×h+48，攻击面积最大、交互次之、潜行最小。长标签（潜行·贴墙、[E] 查看传膳门、翻找自己的床）不裁。 |
| 共用锚点 | 动作区盒仍距安全区 24；扇形下摇杆盒内锚点为操作侧 128、盒底 166，与 `stickArea()` 的 `edge+152 / bottom-190` 重合；`actionBoxOrigin()` 与 HUD 共用同一原点规则。非零安全区只按安全边平移，不缩图形。摇杆每帧 `syncLayout()` 只比较安全区四边与设计宽高 6 个数字（变化时复位归位，不逐帧重算按钮弧；初始化先记录基线不误清持指；布局切换由 controls watch 负责），实测底部安全区 62.77 设计 px 时圆心 1305.23 = 盒底−166。 |
| 寝室 / 御膳房 | 御膳房三键 `kitchen-key-*` 沿用原名，Branch 键 `right-fan` / `left-fan`；寝室只保留 `explore-interact`，放在同一 140° 弧位。隐藏攻击键保留同尺寸 `Spacer`，其他键不跳位。 |
| 观察与教学 | 扇形下 `lookSide = 'both'`：两侧空白都能滑动/拖鼠标转向（同侧按键组上方留空可观察），轮盘按压、按钮、隐藏占位与 `kitchen-controls` 包围盒先行隔离不带动观察。教程改为「两侧空白滑动转向 / 两侧空白拖鼠标转向」，右手扇形移动提示镜像为「右手推摇杆」；设置页同步提示「同操轮盘与按键，两侧空白观察」。 |
| 摇杆与指令 | 扇形下 `effectiveStick()` 恒为 `fixed`；持指切换布局时摇杆与观察手势按既有 `reset()` / `side` 规则复位。`kitchen-controls` 包围盒仍整块隔离，禁用键 / 隐藏占位 / 缝隙不发起观察；拖过按钮不触发（按下点激活），松手同一指再点有效。按钮（含禁用 / 隐藏占位）屏幕矩形经 `blockedRects()` 优先于摇杆命中：按在交互键靠轮盘一侧（最近距离 124.4 < 激活半径 148.8）不抢摇杆、角色不动。 |
| 战斗 | 未改任何战斗布局、判定或输入。 |

实现文件：`src/ui/control-layout.ts`、`src/ui/joystick.ts`、`src/ui/control-settings.ts`、`src/ui/ch01-kitchen-hud.ts`、`src/ui/ch01-hud.ts`、`src/story/tutorials.ts`、`src/ui/tutorial-tip.ts`、`src/scenes/ch01-kitchen-scene.ts`、`src/scenes/ch01-dorm-scene.ts`、`src/app/settings.ts`。新增 / 更新单测在 `test/control-layout.test.ts`（解析、偏好保留、固定摇杆、六档尺寸与左右镜像、间隙与不压轮盘、安全区锚点、教程镜像、源码接线）和 `test/tutorials.test.ts`、`test/beautify-wp2-hud.test.ts`。摇杆 `radius=96`、`BASE_RIM=18`，视觉外半径 114；固定模式激活半径为 `96×1.55=148.8`，落在按钮矩形内的按下归按钮（禁用/隐藏占位也不归摇杆）。浏览器验收（touch，360/390/394/430/788 五档触屏、DPR 2–3、含底部/顶部安全区模拟）共 350 项全部通过、0 console error，26 张截图在 `.evidence/docs/screenshots/one-hand-fan/`（`report.json`）；覆盖左右手与镜像、三键/轮盘/文字热区、按钮边缘不抢杆、持指切换、两侧观察、拖过按钮与同指点按、安全区同心、设置与寝室。五视口安全区模拟（底 34/34/34/34/20 CSS）下摇杆圆心 = 盒底−166 逐档成立（1342 / 1305.23 / 1304.87 / 1314.05 / 1098.67），外圈底均在安全边之上；交互键靠轮盘最近点按下均 `joystick.pointerId=null`、`lookOwner=null`、角色零位移；极角实测 77.0–77.1 / 139.9–140.0 / 177.0–177.1，最近距离 124.0–124.6，左右手镜像 dx=0；另留 `summary.json`、`mail-5-views.png`、`mail-390.png`。

## 56. 0.1.95 打包发布（2026-12-16）

版本递增至 `0.1.95` / `versionCode 96`（`f15ab89`，已推送 `origin/main`）。`pnpm check` 通过（typecheck、vitest、assets:check、assets:pass）。`pnpm android:release` 成功，`apksigner` 验证单一签名 CN=Universest，`aapt dump badging` 确认包名 `com.universest.avm`、versionCode 96、versionName 0.1.95。

- 产物：`dist/android/assassins-vs-miners-0.1.95.apk`，90,400,046 字节，SHA-256 `e5a3af60cff60f950ebe38c3e9ca9df1291fe96df69535ad1142bc3057498837`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.95-20261216-0706-单手扇形布局与交互优化.apk`，上传后大小 90,400,046 字节一致；按约定移除旧 0.1.94 APK，保留视频与素材压缩包。

## 57. 0.1.96 打包发布（2026-12-16）

版本递增至 `0.1.96` / `versionCode 97`（`e982463`，已推送 `origin/main`）。本版内容：`232181d` 修复寝室探索期「叫醒郑卿」交互半径过大——`zheng` 半径 `150 → 75`，交互选择抽成 `pickInteractableNear()` 纯函数并补 `test/map-room.test.ts` 目标优先护栏，书桌/窗前沿恢复 `desk` / `window` 提示。`pnpm check` 通过（typecheck、vitest、assets:check、assets:pass）。`pnpm android:release` 成功，`apksigner` 验证单一签名 CN=Universest，`aapt dump badging` 确认包名 `com.universest.avm`、versionCode 97、versionName 0.1.96。

- 产物：`dist/android/assassins-vs-miners-0.1.96.apk`，90,400,038 字节，SHA-256 `af6e38b573caaf263acb3f1e19ec689d0f8787d565576542aa0cf0794741972f`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.96-20261216-0810-寝室交互点修复.apk`，上传后大小 90,400,038 字节一致；按约定移除旧 0.1.95 APK，保留视频与素材压缩包。

## 58. 0.1.97 打包发布（2026-12-19）

版本递增至 `0.1.97` / `versionCode 98`（`8c733f9`，已推送 `origin/main`）。本版内容：`e982463..bfdb108` 共 18 个提交——养成系统（情绪/品格碎片、战斗与背刺掉落、技能升级、心图 7 分支×4 节点、结算晶片、菜单技能/心图页签）、成长界面与心图星盘美化、新手引导（寝室/御膳房/战斗分步教学、聚光输入隔离、完成动作持久化）、视线采样合并性能优化。`pnpm check` 通过（typecheck、vitest、assets:check、assets:pass）。`pnpm android:release` 成功，`apksigner` 验证单一签名 CN=Universest，`aapt dump badging` 确认包名 `com.universest.avm`、versionCode 98、versionName 0.1.97。

- 产物：`dist/android/assassins-vs-miners-0.1.97.apk`，91,022,120 字节，SHA-256 `d4eae13f0e9953c8ff474cc7d2cbd484cf2ff570fb6f21e8281272c97cc1b7d5`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.97-20261219-0938-养成系统与新手引导.apk`，上传后大小 91,022,120 字节一致；按约定移除旧 0.1.96 APK，保留视频与素材压缩包。

## 59. 0.1.98 打包发布（2026-12-19）

版本递增至 `0.1.98` / `versionCode 99`（`4ae94e4`，已推送 `origin/main`）。本版修复：手机 CG 点「跳过视频」后弹出暂停菜单（指针穿透）。根因是 Phaser Mouse/TouchManager 在 window 上监听 `mousedown/mouseup/touchstart/touchend` 且对非 canvas 目标同样进入输入流程，而跳过按钮只在 `click` 上 stopPropagation 太晚；390×844 下跳过按钮右半正好压住右上角菜单图标。`src/ui/video-surface.ts` 现在在跳过按钮的按下/抬起/移动阶段拦截冒泡（不 preventDefault），并加全屏透明输入隔离层消费非跳过手势；修复提交 `483209d` 已推送。`pnpm check` 通过（207 文件 / 2028 用例），`pnpm build` 成功；Chromium 390×844 真鼠标与真触摸复验修复前 `menuOpen=true`、修复后 `menuOpen=false` 且正常进对话、0 console error。`pnpm android:release` 成功，`apksigner` 验证单一签名 CN=Universest，`aapt dump badging` 确认包名 `com.universest.avm`、versionCode 99、versionName 0.1.98。

- 产物：`dist/android/assassins-vs-miners-0.1.98.apk`，91,022,339 字节，SHA-256 `8aa9382f317f989bbf01347fb75504bf1552c79f5dbac02a5e8fb58db0ac7d87`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.98-20261219-1011-手机CG跳过修复.apk`，上传后大小 91,022,339 字节一致；按约定移除旧 0.1.97 APK，保留视频与素材压缩包。

## 60. 慈宁宫与 0.1.99 发布（2026-12-19）

第一章第三节从御膳房传膳门直接进入慈宁宫，含双路潜入、两道门禁、两座半桥、四狮水路、遭遇战和 20 个可选宝箱。北出口暂止于坤宁宫门前。[慈宁宫验收记录](CINING-ACCEPTANCE.md)说明正式流程、预览定位、测试存档和模拟器的各自覆盖范围。

发布提交 `794e8c8` 已推送 `origin/main`。`pnpm assets:scan`、`pnpm check`（233 文件、2488 用例）、`pnpm build` 和 `pnpm android:release` 均通过。签名为 `CN=Universest`，包名 `com.universest.avm`，版本 `0.1.99`，版本代码 `100`。Android 36 模拟器已完成安装、启动、从测试入口进入慈宁宫和摇杆移动检查。

- `dist/android/assassins-vs-miners-0.1.99.apk` 共 92,807,955 字节，SHA-256 为 `7ec08e134a120bce6ae0f408b8344a78c1b55ab1e3a757841e4b13f71d6f2d0a`。
- 坚果云 `刺客大战矿工/刺客大战矿工-Android-v0.1.99-20261219-1804-慈宁宫.apk` 已回读并逐字节比对。核实新旧文件摘要后按约定移除云端 0.1.98，保留原视频和素材压缩包。

## 61. 慈宁宫视觉复审与 0.1.100 发布（2026-12-19）

发布前完成慈宁宫视觉复审并推送 `fa4e42d`、`87a2502`；用户贴实机图指出东石院半截檐仍不自然，随后 `aaac414`、`6de7409` 删除全部 4 座半截檐立物、运行时 `eave.webp`、资源键/bundle 与源切片，立物最终 57 处 / 13 类、资源键 408。完整记录见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) 与 [CINING-ACCEPTANCE.md](CINING-ACCEPTANCE.md) 的视觉复审及 0.1.100 发版节。

版本递增提交 `5660968` 已推送 `origin/main`：`versionName 0.1.100 / versionCode 101`。`pnpm check` 通过（239 文件、2538 用例、408 资源键），`pnpm android:release` 成功（376 模块，主脚本 2,845.63 kB，gzip 810.19 kB）。`aapt` 确认包名 `com.universest.avm`、versionCode 101、versionName 0.1.100、minSdk 21 / target 36；`apksigner` 验证单一签名 `CN=Universest`，证书 SHA-256 与 `docs/ANDROID.md` 一致。APK 内 `assets/www/` 除构建期注入的 `cordova.js` 外与本地构建逐文件一致，`eave.webp` 不存在，私密文件扫描 0 命中。

Android 36 模拟器上卸载旧签名测试包后安装成功，标题页显示 `v0.1.100`，从「测试」进入「第一章·皇城首区 慈宁宫」载入成功，重启段 logcat 无致命错误；仅做载入冒烟，未重走完整路线。

- 产物：`dist/android/assassins-vs-miners-0.1.100.apk`，95,059,608 字节，SHA-256 `20529eaded847c5c2ffd5ed39b6c74adc7e675aca1e71bfd3463900a087d0bac`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.100-20261219-2302-慈宁宫视觉复审.apk`，上传后回读 95,059,608 字节、SHA-256 与 `cmp` 均逐字节一致；核实后删除云端旧 0.1.99 APK，保留御膳房流程 MP4 与老麦八方向 ZIP。

## 62. 慈宁宫/室外探索 BGM《梁上君子 · 变调》与 0.1.101 发布（2026-12-19 深夜）

用户选定候选 B（Suno job `amxul0hk93b9677`）后接入。慈宁宫 `SCENE_BGM` 改为 `ch01Outdoor`（`audio.bgm.ch01_outdoor`，资源在新增的 `ch01.outdoor` 单曲包；`MODULES.ch01Cining` 与舞台 `scene.ch01.cining` 的 requires 已补）；御膳房仍用原《梁上君子》，追击仍走 `ch01KitchenChase`。后续权力之梦室外地图沿用 `ch01Outdoor`。完整来源、prompt、母带与实测见 `docs/ASSET-CREDITS.md` §36 与 `docs/AUDIO-BGM.md` §3.0.4。

`pnpm check` 通过（239 文件、2542 用例、409 资源键）；`pnpm android:release` 成功。`aapt`：`com.universest.avm`，versionCode 102，versionName 0.1.101，minSdk 21 / target 36；`apksigner` 签名证书同 `docs/ANDROID.md`。390×844 浏览器 DEV 实测慈宁宫 currentId=`ch01Outdoor`、时长 174013ms 且在播，切御膳房回 `ch01Kitchen`，0 console error。Android 36 模拟器从测试入口载入慈宁宫成功、标题显示 v0.1.101、无致命日志。

- APK：`dist/android/assassins-vs-miners-0.1.101.apk`，97,845,145 字节，SHA-256 `db39066f720657a18080024b7ad8639a4cc0fb7a23854a4f2dbb924bfe046e61`。
- 坚果云：`刺客大战矿工/刺客大战矿工-Android-v0.1.101-20261219-2347-梁上君子变调.apk`，回读 97,845,145 字节、SHA-256 一致、`cmp` 通过；旧 0.1.100 已删。取证 `.evidence/release-0.1.101/`。

## 63. 探索攻击反馈公共控制器（2026-12-20 邮件 260-A）

针对邮件 260 第 1 条「御膳房偷袭有动画、慈宁宫偷袭无动画、慈宁宫靠近怪时脚下没提示」：规则层早已共用
（`resolveEngagement()` / `attack-target.ts` / `meleeStrikePoint()` / `facingFromVector()` / `interactHint()`），
但表现层是两套私有实现。现抽出唯一真值 `src/world/explore-attack-controller.ts`
（`ExploreAttackController`，纯参数/几何在 `explore-attack-plan.ts`）：

- **锁定反馈**：脚底环（156×64，`attackToneColor/attackToneAlpha`）、环下沿锁定角标、头顶 `◆ 目标名 · 状态`
  徽标、相机 `worldView` 边缘收拢 + 顶部避让、可偷袭呼吸/切换放大、`reduced` 静态——两场景同一份；
- **出招时间线**：冲刺（140ms，reduced 0ms）、镜像、`CH01_Q_BACKSTAB` 8 帧逐帧（`showStrikeFrame`，帧 3 命中）、
  目标红闪/相机白闪/斜斩/`impactRing`/`sparkBurst`、收势 `setStrikeOverride(false)`、背刺音效、缺帧条降级、
  异常/销毁复位。

御膳房 `onAttack()` 只保留目标选择 + 结算分支（草堆特判、`beginEncounter` 参数逐字不动），旧
`attackTargetRing` / `syncAttackFeedback` / `playAttackFeedbackSwitch` / `hideAttackFeedback` / `flashStrikeHit` 已删；
慈宁宫 `world/cining-enemies.ts` 的旧 `beginStrike/updateStrike/finishStrike/playStrikeFlash` 已删，四个 `attack()`
分支统一经 `playStrike` → 控制器：活怪非 stealth 先播冲刺+帧条（命中帧红闪/火花），收势后再 `requestBattle`
（`CiningBattleRequest` 在冲刺前按原位置算好，字段逐字保留）；映影正面/侧面也走同一时间线，收势后再
`endEcho('spotted')`（提示文案不变）；背刺映影/活怪的结果分支（10 秒变身、`CINING_FLOWER_ID`、掉钥/战利品、清怪）逐字保留。
`ch01-cining-scene.ts` 的私有 `attackRing` 已删，场景冻结分支改 `player.sync()` 以免抹掉冲刺行走帧。

同类表现审计（锁定反馈、命中反馈、交互金圈、10 秒伪装、宝箱、地面拾取、出口/门、视野雾等）见
[EXPLORE-ATTACK-REUSE.md](EXPLORE-ATTACK-REUSE.md)，含「已处理 / 报告后续 / 规则不同不硬合」。
护栏 `test/explore-attack-shared.test.ts`（21 条）+ 更新后的 `ch01-kitchen-attack-feedback.test.ts` 等。
`pnpm check`：通过（245 文件 / 2599 用例 / 406 资源键 / 可走格 509/1782）。实机 390×844 DPR2 `hud=0` 真 Chromium：
锁定反馈同屏截图、御膳房偷袭 14 帧 GIF/帧条、慈宁宫背刺（变「金吾卫」10 秒伪装）与普通攻击（进 `battle-ch01`）
各 14 帧 GIF/帧条；三段出招 `playing` 实测 570–586ms、帧 0..7 全部出现、命中帧 3 首次出现在 +316~334ms（≈ 冲刺 140ms + 3×55ms + 采样粒度）；
console 0 error、预览 localStorage `{}` 前后一致。证据 `.evidence/email/260-a/`（`report.json` / `screens/` /
`gifs/` / `boards/`）。260-A 本轮不改战斗敌人攻击帧素材与北池倒影（**后续 260-B 已完成：四条太监/金吾卫攻击帧接入 + 北池倒影整套删除，见 `CINING-IMPLEMENTATION.md`「260-B」**），无 APK、无 commit。

## 64. 攻击键变「偷袭」的提示音、阴影与霓虹流光（2026-12-20）

用户原话：「当按钮从攻击变成偷袭时，增加音效提示，并且按钮出现阴影，以及边缘有类似霓虹彩灯的光照流转。」

### 实现（两场景共用一份）

- **公共装饰层** `src/ui/attack-button-fx.ts` 的 `decorateAttackButton(button, state)`：御膳房与慈宁宫
  `actionKey()` 的 `tintSource` 分支各只调一次（两套 HUD 不再各写一套）。按钮子节点最底插入阴影 `Graphics`，
  最上叠灯晕（ADD）与彩灯灯芯（普通混合）；只按 `attackState === 'backstab'` 显隐，离开立即收掉，不占位、不改命中区。
- **纯参数** `src/ui/attack-button-plan.ts`：内缩 2.5px 的圆角矩形周界按弧长取点（角点也用圆弧）、
  彩灯按周长 /15px 等弧长排布（258×109 键 48 颗、258×104 键 47 颗；随键尺寸变）、每帧相位
  `elapsed/1800ms` 推进颜色与双亮头波峰、`reduced` 冻结相位为静态彩灯、7 层柔边阴影 + 下沿深影、
  入场 240ms smoothstep。色带只在 `src/theme/attack-neon-colors.ts`（鎏金/琥珀/霓虹粉/紫/天蓝/青绿 6 色）。
- **布局自适应**：每帧读 `button.appliedRect` 重算，换手 / 换布局（column / arc / fan）/ 换尺寸 / 旋转都贴合；
  `button` 销毁时摘掉场景 UPDATE 监听（Compose `Branch` 重建 explore 区、场景 shutdown 不泄漏）。
- **提示音**：`src/ui/attack-opportunity.ts` 的 `AttackOpportunityCue` 包住原 `OpportunityCue` 边沿判定：
  两场景都只在「可操作帧 + 状态进入 backstab」时调用 `audioDirector.playOpportunity()` 一次；
  菜单/地图/对话/教学/演出/出招中 `ready=false` 不消耗不重置，关闭后不重播；离开再进才再次提示。
  `audioDirector.playOpportunity()` 改为播专属 `UI_OPPORTUNITY_KEY = 'audio.sfx.opportunity'`
  （core bundle `assets/audio/sfx/ui_opportunity.mp3`，0.55s，`volume 0.82 × settings.sfx`），不再复用点击音变调。

### 改动文件

新增 `src/ui/attack-button-plan.ts`、`src/ui/attack-button-fx.ts`、`src/ui/attack-opportunity.ts`、
`src/theme/attack-neon-colors.ts`、`public/assets/audio/sfx/ui_opportunity.mp3`、`tools/make-opportunity-sfx.py`、
`test/attack-button-fx.test.ts`；修改 `src/ui/ch01-kitchen-hud.ts`、`src/ui/cining-hud.ts`、
`src/scenes/ch01-kitchen-scene.ts`、`src/scenes/ch01-cining-scene.ts`、`src/audio/audio-director.ts`、
`src/assets/keys.ts`、`src/assets/bundles.ts`、`src/assets/catalog.gen.json`、`test/ui-d06-feedback.test.ts`、
`AGENTS.md`、`docs/RESOURCE-SPEC.md`、`docs/ASSET-CREDITS.md`、`docs/EXPLORE-ATTACK-REUSE.md`。

### 验证

- `pnpm check` exit 0：typecheck；vitest **249 文件 / 2635 用例**（新增 `test/attack-button-fx.test.ts` 9 条 +
  更新 `test/ui-d06-feedback.test.ts`）；`assets:check` **409 key / 409 url**；可走格 509 / 1782。
- 真 Chromium（脚本 `.evidence/scripts/verify-attack-fx-2026-12-20.mjs`，数据 `.evidence/attack-fx/report.json`）：
  **78 / 78** 项断言通过、所有场景 console 0 error、预览 localStorage 前后均 `{}`。
  - 390×844 DPR2 触屏：御膳房 攻击 → 偷袭 → 正面对照 → 再偷袭；慈宁宫 正面攻击 → 背后偷袭 → 离开 → 再进入；
    两场景按钮 `label` 同步 `攻击`→`偷袭`（桌面 `[K] 攻击`→`[K] 偷袭`），三层叠加（shadow / glow / neon）
    只在本帧进入可偷袭后 `visible=true` 且有命令，离开/正面攻击态 `visible=false`、`commands=0`。
  - 音效：每次进入可操作背袭态 `__avmSfx.last === 'audio.sfx.opportunity'`、`count` 恰好 +1、
    `volume=0.656`（0.8×0.82）、`cache.audio.exists('audio.sfx.opportunity') === true`；教学/遮挡期间不提前响，
    教学结束回到可操作帧才响；离开再进再响；普通攻击态不响。御膳房点击偷袭键仍触发 10 秒变身而不进战斗。
  - 多视口：360×800、390×844、394×852、430×932、788×1288 触屏与 1200×648 桌面 ——
    按钮 + 阴影扩散（左右 16、下沿 25 设计 px）都在设计画布内；按钮 258×104/109 两种视觉高度、
    桌面键位文案、居中画布（788 宽左右留边、1200 宽居中）全部贴合。
  - 减弱动效：`fx.reduced=true`、两次采样（间隔 460ms）`phase` 恒 0、`lampCount` 相同，阴影/彩灯仍显示，
    提示音照常触发（`audio.sfx.opportunity`）。
  - 流转证据：连拍 16 帧（80ms 间隔）按钮区域相邻帧平均像素差 **4–28 / 255**（御膳房、慈宁宫各一组）；
    攻击态 3 帧差≈0（御膳房 0.0，慈宁宫 1.07 为宫苑环境自身细微动画）。
- 成品图（入库 `docs/images/attack-fx/`）：
  `kitchen-backstab-390.png`、`cining-backstab-390.png`、`kitchen-attack-to-backstab.gif`（17 帧 188KB）、
  `cining-attack-to-backstab.gif`（19 帧 205KB）；完整取证在 `.evidence/attack-fx/`（截图 18 张、连拍帧、`report.json`、`check.log`）。

![御膳房偷袭键：阴影 + 霓虹边](images/attack-fx/kitchen-backstab-390.png)
![慈宁宫偷袭键：浅色地面上可见阴影 + 彩灯](images/attack-fx/cining-backstab-390.png)
![御膳房 攻击→偷袭 连拍](images/attack-fx/kitchen-attack-to-backstab.gif)
![慈宁宫 攻击→偷袭 连拍](images/attack-fx/cining-attack-to-backstab.gif)

### 未覆盖 / 边界

- 未打 APK、未做实体手机外放听感与触感验收；音效为本地程序合成（峰值 −3.5 dBFS、编码后 volumedetect max −4.0 dB / mean −16.8 dB），
  Chromium 验证的是触发次数、缓存加载与音量链路，不是人耳听感。
- 复核用 DEV `teleport` 摆位（御膳房 `spot=backstab` 进场景并点一次教学按钮），状态仍由真实 `updateNear()` /
  `syncHud()` 产生；未在正式整章流程里从标题一路走到偷袭，也未在正式流程中反复开关菜单验证提示音不重播
  （该行为仍由 `OpportunityCue` / `ui-d06-feedback.test.ts` 单测和公共件的 ready 口径保证）。

## 65. 背刺 10 秒变身时底部攻击键变「恢复」（2026-12-20 邮件 uid=265）

用户原话：

> 当周全处于变身状态下时，攻击按钮变成恢复按钮，点击后变回原本样子并恢复攻击能力。

### 范围判断

- **覆盖**：两处探索场景的**背刺 10 秒变身**——御膳房 `stealthDisguised`（`beginStealthDisguise` / `tickStealthDisguise` /
  `endStealthDisguise`）与慈宁宫 `disguiseActive(disguise)`（`beginDisguise` / `tickDisguiseState` / `endDisguise`）。
- **不覆盖**：御膳房第四幕 60 秒剧本善变（`disguised`，老麦 / 老肯在场、跟住 / 应答 / 疑心与过场节拍）。它不是玩家可
  随时中断的普通战斗变身：中途「恢复原样」会拆掉跟随、应答、疑心与过场节拍，除非同时重新设计暴露 / 判负 /
  重试点 / 计时 / 重进状态；本轮**不把恢复键接进第四幕**，它仍整键隐藏并留同尺寸占位。
- **理论重叠分支**：若 `disguised` 与 `stealthDisguised` 同时为真，`attackSlotMode()` 以剧本善变为先判为 `hidden`；
  御膳房 `endStealthDisguise()` 保留 `if (this.disguised) return;`——到点只清 10 秒状态与头顶电子屏，不销毁剧本替身、
  不放出本体贴图。

### 公共机制与改动

- 新增 `src/ui/attack-slot.ts`（无 Phaser 的纯逻辑）：
  - `attackSlotMode({ backstabDisguise, scriptDisguise })`：`scriptDisguise → hidden`，否则 `backstabDisguise → restore`，
    否则 `attack`。
  - `attackSlotPresentation()`：统一给出可见 / 可点 / 文案 / 图标 / 主题色 / 是否接入机会音效与霓虹装饰。
    恢复态同一槽位（不挪位、同宽高、不叠第二键），可点；文案 `formatKeyHint('恢复','K',touch)`（桌面 `[K] 恢复`、
    触屏 `恢复`）；图标用常驻 `UI_ICON_KEYS.back`（`img.ui.icon.back`）；主题色 `AVM_THEME.colors.focusRing`；
    `opportunity=false`（`AttackOpportunityCue` 与 `decorateAttackButton` 仍只看 `attackState`，变身中保持 `none`）。
- 两套 HUD（`src/ui/ch01-kitchen-hud.ts`、`src/ui/cining-hud.ts`）的 `actionKey()` 新增 `presentation` 选项：
  普通攻击态的文案 / 图标 / 颜色 / enabled 仍走原 `attackState` 口径；恢复态由公共呈现驱动；隐藏态保留同尺寸 `Spacer`。
  HUD 里不写变身判断，也不写死 `'恢复'`。
- 御膳房 `src/scenes/ch01-kitchen-scene.ts`：新增 `restoreStealthDisguise()`（幂等：非 `restore` 模式返回 `false`）；
  `onAttack()` 在守卫之后、草堆 / 目标分支之前先调用它（底部按钮与 K 键同一入口）。它与 `tickStealthDisguise()` 到点
  共用 `endStealthDisguise()`：清 `stealthDisguised` / `stealthRemainingMs=0` / `stealthCastKind=null`、收电子屏、
  销毁 `disguiseBody`、恢复 `player.display` 可见、白闪 + 变形音效；随后 `updateNear()` 立刻重算目标与攻击态。
- 慈宁宫 `src/world/cining-enemies.ts`：新增 `restoreDisguise()`（只在 `disguiseActive` 时为真）与只读 `attackSlot`；
  `restoreDisguise()` 与到点共用 `endDisguise(true)`（`wasActive` 在清状态前抓、白闪 / 音效 / `updateAttackLabel()`
  同一收尾）；`src/scenes/ch01-cining-scene.ts` 的 `attack()` 先调 `enemies.restoreDisguise()`，再走
  `attackLabel` / `attack()`；`syncHud()` 把 `backstabDisguised` 喂给 HUD。
- 调试快照：御膳房 / 慈宁宫都新增 `attackSlot`（`attack` / `restore` / `hidden`），仅供验收读，不参与判定。

### 护栏与测试

- 新增 `test/attack-slot.test.ts`（8 条）：纯逻辑映射（普通 / 背刺 / 剧本 / 两者同时为真）、恢复文案与桌面 / 触屏格式、
  图标 / 主题色 / 不触发机会音、攻击态口径不变；两套 HUD 公共接线；两场景恢复入口 / 幂等 / 同槽位 / 理论重叠分支。
- 更新源码级旧断言（原「伪装期隐藏攻击键」改为「背刺恢复、剧本隐藏」）：
  `test/ch01-kitchen-attack-feedback.test.ts`、`test/beautify-wp4-kitchen.test.ts`、`test/ch01-kitchen-follow.test.ts`。
- 回归：`test/attack-slot.test.ts`、`test/attack-button-fx.test.ts`、`test/explore-attack-shared.test.ts`、
  `test/cining-enemies-wiring.test.ts`、`test/beautify-wp2-hud.test.ts` 等全部通过。
- `pnpm check` exit 0：typecheck；主 vitest **275 文件 / 2791 用例**（含新增 8 条），vendor 4 包 281 / 314 / 426 / 404 用例全过；
  `assets:check` 通过；可走格 509 / 1782 与 `RoomDef.ascii`、`pass-grid.json` 一致。日志 `.evidence/email/265/check.log`。

### 真 Chromium 实机验收（390×844 触屏 + 1200×648 桌面）

脚本：`.evidence/scripts/verify-mail-265-disguise-restore-2026-12-20.mjs`；数据：`.evidence/email/265/report.json`。
**58 / 58** 项断言通过、8 个场景全部 `console 0 error`、预览态 localStorage 前后逐字节一致、28 张截图。两场景都是
用真实 `K` 键打出背刺（公共出招时间线 + 结算 → 变身），只有「传送到另一只怪附近」用 DEV 摆位省走位。

- **① 变身前**：御膳房 / 慈宁宫底部攻击槽分别是 `偷袭`（触屏）与 `[K] 偷袭`（桌面），`enabled=true`、
  `attackSlot='attack'`。
- **② 变身中**（真正背刺后）：同一槽位 rect 逐字节相同（390×844 御膳房 `x=438 y=1319 w=258 h=109`；
  桌面前后 `x=438 y=1085 w=258 h=104`），label 变 `恢复` / `[K] 恢复`、`enabled=true`、图标换 `img.ui.icon.back`、
  霓虹叠加层 `active=false`；`attackSlot='restore'`、无攻击目标；替身存在（御膳房 `cook` / 慈宁宫金吾卫替身可见）、
  本体 `display.visible=false`、头顶电子屏与倒计时可见（剩余 ~9.5s）；慈宁宫顶部「善变 金吾卫 10」仍在。
- **③ 点击「恢复」/ 再按 K**：`stealthDisguised=false`、剩余 0、cast=null、替身已销毁、电子屏隐藏、本体显示、
  `attackSlot='attack'`；慈宁宫 `disguiseId=null`、`disguiseRemainingMs=0`、替身 / 电子屏消失。之后世界继续走 1.2s
  状态不回跳。底部按钮回到 `攻击/偷袭`（无目标时按原规则禁用）；传送到另一只活怪附近后重新锁定
  （`attackTarget` / `attackLabel` 非 null、`enabled=true`、label `攻击/偷袭`），按 K 真正出手：公共出招时间线
  `strikePlaying` 被观察到，随后结算进战斗（两场景移动端 / 桌面端均 `settlement='battle'`）。
- **④ 不点恢复（自动到期）**：御膳房 **10056 ms**、慈宁宫 **10035 ms** 到点自动恢复（`stealthDisguised=false` /
  `disguiseId=null`、剩余 0、替身与电子屏消失、本体显示、按钮回攻击/偷袭）；再等 1.2s 状态不回跳。
- **⑤ 键位文案**：桌面流程中变身中按钮 label 为 `[K] 恢复`；触屏流程为 `恢复`；桌面「变身中再按一次 K」独立场景
  验证 K 与点击走同一条恢复收尾（两场景都过）。
- 截图（绝对路径，均为 390×844 或 1200×648 实拍）：

  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-kitchen-01-before.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-kitchen-02-disguise.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-kitchen-03-restored.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-kitchen-04-relocked.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-kitchen-07-auto-expired.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-cining-01-before.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-cining-02-disguise.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-cining-03-restored.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-cining-04-relocked.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-cining-05-attack-settlement.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/mobile-cining-07-auto-expired.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/desktop-kitchen-02-disguise.png`
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/265/desktop-cining-02-disguise.png`
  - 其余桌面 / 再次变身 / K 键恢复截图共 28 张，完整清单见 `report.json` 的 `screenshots`。

### 未覆盖 / 边界

- 未接第四幕剧本善变的恢复（理由见上），未改任何玩法数值 / 剧情文案。
- 390×844 两种变身的实机截图里，御膳房变身后场景原本就允许拾取掉落（交互键显示「拾取掉落」），与本机制无关；
  慈宁宫变身后潜行键与交互键按原规则显示。
- 仅在真实 Chromium（Playwright Chromium，390×844 DPR2 触屏 + 1200×648 桌面）验证，未打 APK、未做实体触控设备验收。

## 66. 寝室交互点台词按流程状态分流（2026-12-25 邮件 uid=276）

用户原话：

> 开局还没有和郑卿交互过时，和窗户交互不需要这句。因为周全还不知道要叫救护车。
>
> 修复一下寝室剧情里有类似情况的交互点。

截图：`.evidence/email/276/img0.jpg`（开局探索、`talkedZheng === false`，窗边对话出现周全「……不对，我这是在干什么？赶紧叫救护车啊。」）。

### 根因与实现

- 根因：`window` 是 `repeatable` 节点，`CH01_NODES.window.lines` 固定 4 句、最后一句「……不对，我这是在干什么？赶紧叫救护车啊。」依赖「已从郑卿处得知沉睡症/要叫救护车」；但场景在 `explore` 任意状态都会直接播这个节点，开局未与郑卿交互（`talkedZheng === false`）也照播。
- 新增纯选行真值 `dormNodeLines(nodeId, state)`（`src/story/ch01-dorm.ts`）+ `CH01_WINDOW_LINES_BEFORE_ZHENG` / `CH01_WINDOW_LINES_AFTER_ZHENG`：
  - `phase === 'explore' && talkedZheng && !phoneFound` → 原稿 4 句（逐字、原 `emotion: 'surprised'` / `portraitEmotion: 'shocked'` 不改）；
  - 其余状态（开局 `talkedZheng === false`、`after`/`prep`/`complete` 等非探索阶段、防御性异常组合）→ 只播前 3 句，不含「救护车/沉睡症」；
  - 其余节点原样返回 `CH01_NODES[nodeId].lines`。
- `Ch01Flow.enterNode()`（`src/story/ch01-flow.ts`）改为 `lines: dormNodeLines(nodeId, this.state)`，在进入节点那一刻取状态；场景 `src/scenes/ch01-dorm-scene.ts` 不新增任何分支/硬编码台词，仍只消费事件里的 `event.lines`。
- 说明：`after` 阶段不是自由活动（只播战后征召脚本），`prep` 的 `updateNearPrep()` 只接床/桌（战利品）、郑卿床边、小白，`window` 在这两个阶段本就不可交互；`Ch01Flow.interact('window')` 在 `after`/`prep` 返回 `[]`，选行纯函数仍给出贴切的无救护车版本，避免以后误开入口时回归。

### 寝室可交互点逐条审计

| 交互点 | 可达阶段/条件 | 台词（现状） | 判断与处置 |
| --- | --- | --- | --- |
| `zheng` | explore，`talkedZheng === false` 首次 | 摇醒郑卿 → 额头温度 → 新闻回忆（沉睡症/120）→「靠。不会真中招了吧？」「赶紧叫救护车！」 | 揭示段本身，信息按顺序出现；不动 |
| `zheng-repeat` | explore，`talkedZheng === true` 再次 | 「呼噜噜——咯。」「万一真是沉睡症可就不妙了，赶紧叫救护车吧。」 | 只在叫醒过之后可达，信息已获得；不动 |
| `phone-locked` | explore，`talkedZheng === false` 点手机 | 「手机压在桌上那摞书下面。先看看老郑怎么了。」 | 只是阻止提前拿手机、催先看郑卿；未提沉睡症/救护车，不越界；不动 |
| `desk` | explore，两种状态都可重复 | 「桌上摊着一本旧平装武侠小说，翻到折角那页。」「老郑呼噜打的震天响，搞得我一个字也看不进去。」 | 开局就知道郑卿睡了一整天且呼噜不断（开场即有鼾声），两种状态都通顺；不动 |
| `bed` | explore，两种状态都可重复 | 「我昨天买的辣条哪儿去了？」→ 枕头底下摸索 →「还在呢。算了，现在不急着吃。」 | 未涉及后续剧情知识；prep 战利品「三包乃龙辣条」也在枕头下，前后一致；不动 |
| `window` | explore，两种状态都可重复 | 前 3 句（空操场/周六/奶奶出远门）+ 第 4 句「……不对，我这是在干什么？赶紧叫救护车啊。」 | **本次修复**：`talkedZheng === false` 只播前 3 句；叫醒后恢复原 4 句；非探索阶段也只给前 3 句 |
| `door` | explore，两种状态都可重复 | 「门没锁。可走廊里安静得让你不想出去。」「……算了。先管老郑。」 | 开场独白已说「不行，我得叫醒他」，开局/叫醒后「先管老郑」都成立，不涉及沉睡症；不动 |
| prep 床边（郑卿） | prep | 「郑卿睡得很沉，呼噜声一起一伏，被子跟着胸口慢慢上下。」「睡得可真香啊。」「老郑，再睡一会儿吧。我很快就回来。」 | 战后已知老郑陷入沉睡，这三句是克制的告别，无越界知识；不动 |
| prep 战利品：床 | prep 首次翻床 | 「你摸了摸自己的床铺。枕头底下硌着什么东西。」「……我什么时候藏的？」「三包『乃龙辣条』。包装上印着一条张牙舞爪的龙。」 | 有「梦里」认知前提？不涉及；「什么时候藏的」与 explore 床铺可选交互（若玩家点过）略有「先发现后惊讶」的轻口味重复，但无信息越界、属可选风味，保留并记录 |
| prep 战利品：桌 | prep 首次翻桌 | 「桌上除了那本小说，还堆着没吃完的零食。」「喵仔小馒头……方便面粉包……正好，梦里说不定用得上。」 | 此时已从战后知道梦域与任务；「说不定」是猜测（食物助力是之后问小白选项 1 才明说），不算知道未告知的事；不动 |
| prep 空箱：床/桌 | prep 已翻过后 | 「枕头底下已经空了。」「（都装进包里了。）」/「桌肚已经翻干净了。」「（就剩那本小说。）」 | 仅描述已领取状态，无时空错位；不动 |

结论：与用户反馈同类的实际越界只有 `window` 最后一句；其余候选（`desk`/`door`/`bed`/`phone-locked`/prep 台词）经逐条核对均可成立，按「不过度修改」原则不动并在此留档。

### 护栏与自动检查

- 新增 `test/ch01-dorm-interaction-lines.test.ts`（9 条）：纯选行（`talkedZheng` false/true、`phoneFound` 与 `after`/`prep`/`complete` 等分支逐句断言，窗口两种变体逐句/逐 cue 断言）、`Ch01Flow` 集成（开局看窗 3 句 → 叫醒郑卿 → 看窗 4 句；其它节点不变）、`after`/`prep` 状态机拒绝窗户交互、场景/流程源码护栏（不硬编码、只消费 `event.lines`）。
- `pnpm typecheck` 通过；相关 10 个测试文件 153 用例通过；全量 `pnpm check` exit 0：主 vitest **294 文件 / 3060 用例**（含新增 9 条）、vendor 四包 281 / 314 / 426 / 404 用例、`assets:check` 与 `assets:pass` 全过，日志 `.evidence/email/276/check.log`。
- 既有护栏同步通过：`test/ch01-script.test.ts`、`test/dialogue-linebreak.test.ts`、`test/dorm-stateful-cues.test.ts`、`test/palace-script-order.test.ts`（desk 原句未改）等。

### 真 Chromium 实机验收（390×844 视口，DPR 2）

脚本：`.evidence/email/276/verify-mail-276-dorm-lines.mjs`（原生 CDP，无外部依赖）；输出：`.evidence/email/276/verify.log`、`.evidence/email/276/report.json`。
**78 条断言全过、0 console error、0 exception，两张截图；预览全程 localStorage 前后逐字节一致。**

- **场景 A（开局未与郑卿交互）**：`?stage=scene.ch01.dorm&phase=explore&hud=0&seed=1` → 真实方向键/Enter 完成新手聚光 → 按住 → 松开走到窗边（`near=window`、提示「看向窗外」、`talkedZheng=false`）→ 真实按 `E`。
  - 实际打开台词 3 句：`窗外是空荡荡的操场。` / `明明是周六，连个打球的人都没有。` / `（奶奶也出远门了，家里没人。回去也是一个人，还不如在学校待着。）`；整段与对话记录均不含「救护车/沉睡症」。
  - 停在最后一句完全打完（`dialogue.state.phase='waiting'`、`lineIndex=2`、说话人周全）的截图：`/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/276/after-01-window-before-zheng.png`。
  - 推完对话后 `currentNode=null`、`talkedZheng=false`、目标仍「叫醒郑卿」。
  - 同一 `interact()` 入口的 DEV 后门核对 `phone → phone-locked` / `desk` / `bed` / `door` 及重复看窗：实际台词逐句等于上表原稿、均无「救护车/沉睡症」、`talkedZheng` 保持 false。
- **场景 B（已与郑卿交互后再看窗）**：重新载入预览 → 真实走位到郑卿床边（`near=zheng`）→ 真实按 `E` → 真实 Enter 推完整个 `zheng` 节点（16 句，含沉睡症新闻回忆与「赶紧叫救护车！」），结束后 `talkedZheng=true`、目标「找到手机，叫救护车」、`phoneFound=false` → 真实走回窗边（`near=window`）→ 真实按 `E`。
  - 实际打开台词恢复原 4 句，第 4 句仍是「……不对，我这是在干什么？赶紧叫救护车啊。」且 `emotion='surprised'`、`portraitEmotion='shocked'` 原样保留。
  - 停在最后一句完全打完（`lineIndex=3`、说话人周全、屏幕折行「……不对，我这是在干什么？/赶紧叫救护车啊。」）的截图：`/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/276/after-02-window-after-zheng.png`。
  - 推完后对话记录含「赶紧叫救护车！」与沉睡症新闻回忆；`talkedZheng=true` 保持、目标仍「找到手机，叫救护车」。
  - 同入口核对 `zheng → zheng-repeat` / `desk` / `bed` / `door`：台词逐句等于原稿不变。
- 两张截图为 390×844 CSS 视口、DPR 2 输出 780×1688 PNG；均为真实键盘流程（ArrowRight/Enter/E/方向键走位），仅补充核对其它节点用与场景 `E` 键相同的 `interact()` DEV 入口。

### 未覆盖 / 边界

- 未改任何玩法数值/交互范围，`window` 在 `after`/`prep` 仍不可交互；`after`（战后自动脚本）与 `prep` 自由活动整段未在本轮重拍，已用 `Ch01Flow` 单测与状态机拒绝断言覆盖。
- 未打 APK，未做实体手机触控验收；Chromium 为 headless 真浏览器（390×844 视口、DPR 2、触屏模拟）。

## 67. 慈宁宫开局顺序「先到前面看看 → G2 → 才许去左右院」（2026-12-26 邮件 uid=282）

- **验收范围**：G1 之后新增 `g2go` 指路（HUD「到前面看看」）；G2 前左右分支软屏障 + 周全逐字「先到前面看看吧。」（可重复、不写 `guidesSeen`）；G2 触发区改为池心石堤入口 `cols 23–25 × rows 45–47`（真实按 ↑ 在 `[24,47]` 触发）；G2 播完恢复阶段目标并放行左右院；旧档有左右线进度/已含 g2 不拦不补播。
- **实现/口径/逐条读数**：见 `docs/CINING-IMPLEMENTATION.md` 末节「2026-12-26 邮件 uid=282」与 `docs/CH01-CINING-PUZZLE-SCRIPT.md` 文末同名修订；规则 `AGENTS.md` 41f。
- **自动检查**：`pnpm check` exit 0：主 vitest **297 文件 / 3119 用例**（`test/ch01-cining-guide.test.ts` 37 条），vendor 13/281、11/314、28/426、18/404，`assets:check` 421 key/url，`assets:pass` 509/1782。
- **真 Chromium 390×844 / DPR2 验收**（脚本 `.evidence/email/282/verify-mail-282.mjs`，报告 `report.json`，**52 项断言全过**，console 0 error / exception 0，预览未写 localStorage）：从 `phase=opening` 自然收尾起全程真实方向键：收尾 objective「到前面看看」→ G1 `[25,66]` → `g2go` `[25,57]`（周全「可算走出夹道了。前面一片水光……先到前面看看。」/小白指路）→ 左拦 `[25,54]→[18,54]` Δ716.23px「先到前面看看吧。」→ 松手再按 ← 仍拦（count 2）→ 右拦 `[18,54]→[30,54]` Δ1241.62px（count 3）→ 中央 ↑ 在 `[24,47]` 触发 G2，截图到旁白「青砖路笔直延伸到池心石台，到头却撞上两扇紧闭的朱门，门上横着两道沉甸甸的门闩。」→ G2 播完 `guidesSeen=[g1,g2go,g2]`、HUD 恢复「到西花院，照镜验身开西侧花门」→ 再走 `[24,45]` 不重播 → row54 按住 ← 到 `[14,54]`、按住 → 到 `[36,54]`（跨过原拦截线，无阻止对话）。
- **修复前对照**（临时 HEAD `5c0cf36` worktree，`.evidence/email/282/baseline-before-282.mjs` / `baseline-report.json`，7 项全过）：开局 HUD 直接「到西花院…」；`[24,54]` 按住 ← 一路到 `[11,54]`（Δ−1200.78px）、按住 → 贯穿到 `[36,54]`；旧 G2 到 `[24,46]` 才触发。
- **截图**（`.evidence/email/282/`，390×844 CSS / DPR2，像素 780×1688）：`01-g2go-guide-forward-objective-390x844.png`、`02-g2go-guide-line2-xiaobai-390x844.png`、`03-forward-block-left-west-390x844.png`、`04-forward-block-left-repeat-390x844.png`、`05-forward-block-right-east-390x844.png`、`06-g2-bridge-narration-390x844.png`、`07-after-g2-hud-stage-objective-390x844.png`、`08-after-g2-west-branch-crossed-390x844.png`、`09-after-g2-east-branch-crossed-390x844.png`、`00-baseline-before-fix-arrowleft-reaches-west-390x844.png`、`00-baseline-before-fix-arrowright-reaches-east-390x844.png`。预览截图前用 `__AVM__.stages.hud(false)` 隐藏了预览调试条（正式包没有）。
- **未覆盖 / 边界**：仅预览舞台真机（全新状态）；未打 APK、未做实体手机触控；触摸摇杆走同一 `updateMovement` 分支（斜向单轴滑动由纯函数 + 源码护栏覆盖）；未改 279/280/281 改动与地图碰撞/存档 schema。

## 68. 背刺掉落改为得手即直接获得（2026-12-26 邮件 uid=284）

- **验收范围**：御膳房 / 慈宁宫背刺成功不再生成地面掉落物、星晶、名称提示与「拾取掉落」交互；掉落在得手那一刻走 `bag.collect()` 直接入包，成功后在敌人消失位置播「获得物品」卡片并给一行 `已获得 …`；写盘失败保留一条可拾取地面掉落兜底（不静默丢奖励）；同一只怪只发一次；10 秒善变与 `cleared` 照常；慈宁宫持钥金吾卫的**双齿铜钥仍为地面主动拾取**（机关关键物，不属于「掉落物」）。
- **实现 / 口径**：唯一公共策略 `grantDirectDrops()`（`src/rpg/drops.ts` 纯函数，两场景共用）：空掉落 / 重复 / 成功 / 写盘失败兜底四结局；提示文案唯一真值 `grantedDropNote` / `DIRECT_DROP_FALLBACK_NOTE` / `DROP_RETRY_FAILED_NOTE`。御膳房 `onAttack` stealth 分支改调 `grantBackstabDrops(kind, at, sourceId)`（`clearedEnemies` `firstClear` + `grantedBackstabDrops` + 兜底 `sourceId` 三层幂等；失败兜底 `spawnGroundDrop`）；慈宁宫 `finishBackstabLive()` 不再 `spawnLoot`，改调 `grantBackstabDrops(spec, at)`（在 `addCleared` 之前调用、以 `state.cleared` 幂等；失败兜底 `spawnLoot` + `collectLoot` 重试）；`collectLoot` / `pickUpGroundDrop` / `buildMarkerContainer` 的 loot 分支仅服务写盘失败兜底，key 分支与 `placeKeyDrop` / `ensureKeyMarker` / `collectKey` / `restoreKeyDrop` 原样保留。规则 `AGENTS.md` §0 / 41h，设计口径 `docs/DESIGN-GROWTH.md` §4.2 / §8 / §9。
- **自动检查**：`pnpm check` exit 0：主 vitest **298 文件 / 3132 用例**（`test/ch01-kitchen-backstab-drops.test.ts` 19 条，含 `grantDirectDrops` 5 条纯逻辑行为护栏；`test/cining-enemies-wiring.test.ts` 48 条；`test/explore-attack-shared.test.ts` 21 条），vendor 13/281、11/314、28/426、18/404，`assets:check` 421 key/url，`assets:pass` 509/1782。日志 `.evidence/email/284/check.log`。
- **真 Chromium 390×844 / DPR2 验收**（脚本 `.evidence/email/284/verify-mail-284.mjs`，报告 `report.json`，**56 / 56** 项断言全过，console 0 error / exception 0，4 张截图；预览全程 localStorage 前后逐字节一致）：
  - **御膳房**（`?stage=scene.ch01.kitchen&phase=explore&hud=0&spot=backstab&seed=1`）：真实按 K 关掉首次教学 `kitchen.backstab` 后再按 K（`attackTarget=cook.tutorial` / `attackState=backstab` / `attackLabel=偷袭`）→ 背刺成功 `stealthDisguised=true`、`attackSlot=restore`、剩余 9967ms、`encountering=false`、`cleared=['cook.tutorial']`、`grantedDrops=['cook.tutorial']`；`run.fragments['emo.calm.shard']` **2→3（+1）**、`run.inventory.chip` **2→3（+1）**，零钱 0 不变，其它碎片不变（= `dropsForKitchenKind('cook')` 真值）；`groundDropCount=0`、`groundDrops=[]`、`nearestGroundDropId=null`、`interactLabel=交互` / `interactAvailable=false`；世界层 probe `gemCount=0`（`screenGemCount=1` 是「获得物品」卡片图标，scrollFactor 0）、`dropTexts=[]`、`pickupHints=[]`；note =「已获得 宁静的残片 ×1 · 识能碎屑 ×1」，`explorePickup.activeId=chip`（卡片在播）；按住 → 真实走位 170px + 按 E：`groundDropCount` 仍 0、数量仍 3/3；重复调用 `grantBackstabDrops('cook', …, 'cook.tutorial')` 两次增量为 `{}` / `{}`、`grantedDrops` 仍 1 条；**10.0 秒（10012ms）后**善变自动到期 `stealthDisguised=false` / `stealthRemainingMs=0` / `attackSlot=attack`，`cleared` 与 `grantedDrops` 仍含 `cook.tutorial`。
  - **慈宁宫**（`?stage=scene.ch01.cining&phase=explore&seed=1&hud=0`，`guidesSeen` 置全段避免引导弹窗）：站到 `guard.west`（[14,48] 朝左）正背后 [15,48]，`attackState=backstab` / `attackLabel=偷袭` → 按 K：`disguiseId=guard.west`、`disguiseLabel=金吾卫`、剩余 9983ms、`cleared=['guard.west']`；`run.fragments['virtue.diligent.shard']` **2→3（+1）**、`run.inventory.chip` **2→4（+2）**，零钱 0 不变（= `dropsForCiningKind('guard')` 真值 `guard-cining`）；`enemies.debug().markers=[]`（无 loot 地面标记）、`interactLabel=交互`；通知 `已获得 勤奋的残片 ×1 · 识能碎屑 ×2`，`explorePickup.activeId=chip`；世界层 `gemCount=0` / `dropTexts=[]` / `pickupHints=[]`；按住 ↓ 走位 129px + 按 E 数量仍 3/4、`markers=[]`；重复调用 `enemies.grantBackstabDrops(spec, …)` 两次增量 `{}` / `{}`、`markers=[]`；10.4 秒（10402ms）后 `disguiseId=null` / `disguiseRemainingMs=0` / `backstabDisguised=false`，`cleared` 仍含 `guard.west`。
  - **持钥金吾卫保留项**（独立新场景）：站到移动中的 `key`（朝右）背后 [33,49] 按 K：`disguiseId=key`、`cleared=['key']`、普通战利品仍直接入包（勤奋残片 +1 / 碎屑 +2，2→3 / 2→4）、通知「已获得 勤奋的残片 ×1 · 识能碎屑 ×2」；`markers=[{id:'key',kind:'key',at:{x:3313.07,y:4752}}]`（只有 1 枚 key、无 loot），`state.keyDrop` 非空、`hasKey=false`、`interactLabel=拾取双齿铜钥`；传送到落点 [34,49] 后 `interactLabel=拾取双齿铜钥` / `interactAvailable=true`，真实按 E → `hasKey=true`、`keyDrop=null`、`markers=[]`、通知「已取得双齿铜钥。」。
- **截图**（`.evidence/email/284/`，390×844 CSS / DPR2，像素 780×1688）：
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/284/kitchen-after-backstab-390x844.png`（伪装 10 秒 + 卡片「识能碎屑 ×1」+「已获得 宁静的残片 ×1 · 识能碎屑 ×1」，地面无星晶 / 无「拾取掉落」）
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/284/cining-after-backstab-390x844.png`（善变 金吾卫 10 + 卡片「识能碎屑 ×2」+「已获得 勤奋的残片 ×1 · 识能碎屑 ×2」，地面无 loot）
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/284/cining-key-carrier-after-backstab-390x844.png`（持钥金吾卫背刺后卡片「识能碎屑 ×2」+ 铜钥落点 +「拾取双齿铜钥」交互）
  - `/Users/kuangshensheng/codes/assassins-vs-miners/.evidence/email/284/cining-key-picked-390x844.png`（按 E 拾取双齿铜钥后）
- **未覆盖 / 边界**：`bag.collect()` 写盘失败兜底（地面掉落 / 星晶或 loot 标记重新出现 + 按 E 重试）由纯逻辑单测（fallback 分支）与源码级护栏覆盖，未在真机注入 localStorage 写失败；仅在真实 Chromium 预览舞台验证，未打 APK、未做实体手机触控；未改掉落的数量/档位与 279–283 的改动。

## 69. 普通矿工三单位 / 临时状态 / 防御协议 / 遭遇战蚀变（2026-12-28）

- **验收范围**：①新增「矿工·巡逻单元」（信息优势 / 侦查攻击）、「矿工·守卫单元」（铁拳进攻 / 被动防御协议），与遭遇战版「矿工·清除单元」（72 HP / 攻 12 / 速 14 / 防 4，金殿第一场剧情战 120 HP 不动）并列为三种普通矿工；②`BattleUnit.statuses` 临时暴击点/闪避点增减（`effectiveCrit`/`effectiveDodge` 唯一口径；同 id 刷新不叠加；目标完成自己的行动后到期；`appliedSeq` 防同回合自增益立即过期）；③防御协议：相邻 1 距离友方被单体攻击前，守卫 30% 换位、攻击改按守卫结算（全站位 AOE / 粉包 `attack-item` / 守卫自己被打不触发）；④御膳房 / 慈宁宫遭遇战每只梦域幻影（含援军）独立 10% 等概率蚀变成三种矿工之一（金殿第一场不蚀变；初始 10% 表可随地图调整）；开战特效 + 开场卡/行动表/开场日志先显示原幻影、开场后变化；本机首次四句对话（设备级 `battle.minerInfiltration`，跨周目不再播，预览不落盘）；⑤取消金吾卫矿工伪造：显示名「金吾卫」、codexId `guard-cining`（旧档 `guard-forged` 迁移）、按正常幻影掉忧虑残片 ×1 + 识能碎屑 ×1；矿工三单位统一掉勤奋残片 ×1 + 识能碎屑 ×2。
- **实现 / 口径**：规则 `AGENTS.md` 规则 41i，设计 `docs/DESIGN-BATTLE.md` §0.3 / §5.2 / §5.3 / §5.4 / §5.7 / §5.8 / §7.5 / §9.1 / 版本 v3.6；文件：`src/battle/core/status-effects.ts`、`src/battle/core/guard-protocol.ts`、`src/battle/data/miner-units.ts`、`src/battle/data/miner-infiltration.ts`、`src/story/ch01-miner-infiltration.ts`；gate 接线 `src/battle/core/{battle,ai,crit}.ts`、`src/battle/data/{skills,drops,codex}.ts`、`src/scenes/battle-ch01-scene.ts`、`src/app/settings.ts`、`src/ui/{battle-status,battle-log}.ts`；素材见 `docs/ASSET-CREDITS.md` §48、`docs/RESOURCE-SPEC.md` 2026-12-28 条。
- **自动检查**：`pnpm check` exit 0（`.evidence/miner-infiltration/check.log`）：主 vitest **301 文件 / 3166 用例全过**（新增 `test/battle-miner-units.test.ts` 21 条、`test/ch01-miner-infiltration-wiring.test.ts` 6 条，`test/settings.test.ts` +1、`test/rpg-drops.test.ts` / `test/battle-codex.test.ts` / `test/cining-battle-encounter.test.ts` / `test/ch01-kitchen-backstab-drops.test.ts` 等由同批更新），vendor 13/281、11/314、28/426、18/404，`assets:check` **442 key / 442 URL**，`assets:pass` 通过（遗留在案的 `silk-2.webp` unreferenced 提示为上一轮遗留，不是本次引入）。
- **真 Chromium 实机验收**（`BASE_URL=http://localhost:5173 node .evidence/miner-infiltration/verify.mjs`；headless Playwright-core + 真点击；报告 `.evidence/miner-infiltration/report.json`、`verify.log`）：**29 / 29 项通过，console error 0、exception 0，18 张截图**。要点：
  - **A. 御膳房 `?stage=battle.ch01.kitchen&phase=opening&infiltrate=1&seed=1&enemies=8&hud=0`（390×844）**：8 条蚀变记录（4 场上 + 4 援军）；开场卡目标「御厨·幻影 / 帮厨·幻影 / 幻影·残影」无「矿工」；逻辑阵容已换成 矿工·清除/巡逻/守卫（场上 4 只含三类），但关开场卡前 actor 贴图仍是 `img.char.ch01.kitchen.cook_*`（原幻影），行动表头像/开场日志同为原幻影（见 `01-opening-original.png`、`02-infiltration-effect.png`「矿工侵蚀……」浮字 + 红环）。点「迎战」后蚀变特效依次换贴图（`miner_left` / `miner_patrol_*` / `miner_guard_*`），随后四句对话逐字逐顺序：白色小精灵「小心，矿工会侵蚀并伪装成梦域幻影的相貌。」→ 周全「这就有些棘手了……这些矿工伪造的幻影难道你认不出来？」→ 白色小精灵「否认。但是非必要我并不会提醒你。你早晚要面对矿工，和他们的战斗能令你积累更多经验。」→ 周全「好吧……」（`03-talk-line1.png`、`04-talk-line3.png`）；对话完 `talk.visible=false`、`actionsDisabled=false`、`minerInfiltrationSeen=true`；预览 localStorage 全程无 `battle.minerInfiltration`。
  - **B. 防御协议（`?stage=battle.ch01.kitchen&phase=mid&initiative=party&infiltrate=1&seed=1&enemies=8&hud=0`，真实点击 攻击→普通攻击→中心清除单元→确认）**：触发前 玩家@right、矿工·清除单元 `cook-phantom#1`@center HP 72、矿工·守卫单元 `shade-phantom#2`@lowerRight HP 78 → 首次普通攻击即触发：日志「防御协议发动——矿工·守卫单元挡在矿工·清除单元身前！」；守卫换到 center、HP 78→72（受伤 6），原目标退到 lowerRight 仍 72 未掉血，攻击事件目标为守卫（`06-guard-protocol.png` 可见「防御协议」浮字与换位）。同回合敌方行动抓到「信息优势」status-apply：友方状态 `{name:'信息优势', critDelta:8, dodgeDelta:8, remainingTurns:1}`（`07-patrol-info.png`、`07-patrol-info-effect.png`）。
  - **C. 巡逻单元「侦查攻击」**（`...&seed=2&enemies=8`，玩家防御让过）：相邻巡逻单位出招日志含「侦查攻击」（`09-patrol-scout.png` 抓出招瞬间）；目标头顶浮字「侦查攻击 · 暴击 −6、闪避 −6」可见于 `11-cining-forced-infiltration.png`（慈宁宫 seed=7 同技能同演出），状态由 `test/battle-miner-units.test.ts` 断言。
  - **G. 守卫单元「铁拳进攻」**（`...&seed=1`，玩家连续防御让过 2 个玩家回合后）：日志「铁拳进攻命中右（-5 · 防御减半）。」，截图 `08-guard-fist.png`、`08b-guard-fist-effect.png`。
  - **D. 慈宁宫**（`?stage=battle.ch01.cining&phase=mid&infiltrate=1&seed=7&enemies=8&kinds=eunuch,guard&hud=0`）：8 条记录、4 只场上全为矿工模板且 actor 贴图全是 miner*；变化前名字为「太监·幻影」/「金吾卫」（无「矿工伪造」），原 art 含 `eunuch` 与 `guard`（`11-cining-forced-infiltration.png` 可见巡逻/守卫混编与状态浮字）。
  - **E. `infiltrate=0`**（`...&phase=mid&enemies=4&seed=1`）：0 条 `infiltrations`、全员仍是原幻影名。
  - **F. 多视口**：390×844 / 1200×648 / 360×780 / 430×932 / 788×1024 五档：canvas 居中满高、无滚动、全部 Compose 控件在设计边界内、蚀变阵容正常加载、无 console error（`view-*.png`）。1200×648 为桌面宽屏，按既有竖屏设计左右留深色底。
  - **素材**：`miner_patrol_attack_scout.webp` / `miner_guard_attack_fist.webp` / `miner_patrol_attack_info.webp` 三帧条在浏览器全部加载成功（console 无 `Failed to process file`）；`.evidence/character/battle/verify.json` ok=true（3/3）。
- **截图（`.evidence/miner-infiltration/`，390×844 CSS / DPR2 输出 780×1688 除非另注）**：`01-opening-original.png`、`02-infiltration-effect.png`、`03-talk-line1.png`、`04-talk-line3.png`、`05-after-reveal.png`、`06-guard-protocol.png`、`07-patrol-info-effect.png`、`08-guard-fist.png`、`08b-guard-fist-effect.png`、`09-patrol-scout.png`、`10-after-enemy-turn.png`、`11-cining-forced-infiltration.png`、`view-390x844.png`、`view-1200x648.png`、`view-360x780.png`、`view-430x932.png`、`view-788x1024.png`。
- **未覆盖 / 边界**：未在实体手机触控验收（Chromium 触屏模拟）；未对 10% 概率做线上抽样统计（等概率/独立/确定性由 `test/battle-miner-units.test.ts` 多 seed 断言：80 个 seed 中同时出现「只变 1 只」「变 ≥2 只」「三种矿工全出现」）；真实正式流程里「跨周目不再播」未走完整一局，由 settings 设备级已读表单测 + 同一会话预览二次进入逻辑覆盖；守卫铁拳帧条为程序化兜底（见 ASSET-CREDITS §48）；金吾卫背刺掉落由上一轮 §68 的勤奋残片改为忧虑残片（规则 41i；旧历史记录不改）。

### 69.1 验收后修订：普通矿工缩到与周全同档（2026-12-28 用户追加）

- **用户原话**：「普通矿工不要这么大，缩小到和周全差不多不就不会贴边了吗。改一下重新汇报吧。必要时素材可重新生成。」
- **改法**：三种普通矿工（`BATTLE_MINER_ART` 清除 / `BATTLE_MINER_PATROL_ART` 巡逻 / `BATTLE_MINER_GUARD_ART` 守卫）`displayScale` 0.7 → **0.458**（人物高 371 × 0.458 ≈ 170 设计 px，与周全的 371×0.458 同档；原 0.7 ≈ 260 过大）；`enemyArtFor` 的 `shadowWidth` 收到：清除 80、巡逻 76、守卫 104（原 156/168），脚下阴影/柔光池同步收；技能帧条随 `BattleActor.baseScale` 同比例缩小。素材本身无需重生成（显示倍率即可解决，避免重新生成引入新偏差）。
- **护栏**：`test/ch01-miner-infiltration-wiring.test.ts` 新增 1 条：三种矿工 `displayScale` 均为 0.458、`round(371×0.458)=170`、场景 `shadowWidth` 新值且无旧 156/168。`pnpm check` exit 0（`.evidence/miner-infiltration/check.log`）：主 vitest **301 文件 / 3167 用例**（+1），vendor 281/314/426/404，assets 442 key/URL。
- **真 Chromium 复验**（`BASE_URL=http://localhost:5173 node .evidence/miner-infiltration/verify.mjs`，报告 `report.json`）：**30 / 30 项通过，console error 0，18 张截图重拍**（新增 A11）。A11 实测（设计坐标 720×1558）：周全 73×183；矿工·清除 125×186、矿工·巡逻 125×183、矿工·守卫 205×183（屏显高与周全同档，呼吸动画 ±1.5%），全部 actor 包围盒在设计区内（最右守卫 x 343..548 < 720、最左矿工 212 > 0），不贴边；截图 `05-after-reveal.png`、`11-cining-forced-infiltration.png` 等 18 张已按新尺寸覆盖重拍。

### 69.2 验收后修订：普通矿工 Q 版三头身重生成（2026-12-28 用户追加）

- **用户原话**：「你还是重新生成素材吧。这头身比例不太符合一贯画风。」（0.1.122 只缩旧写实矿工到与周全同高后，用户指出写实 5–6 头身本身不符合 Q 版画风 → 三单位素材重新生成，不走「缩旧图」）。
- **产出（0.1.123 发版，详单 `assets-src/character/battle/miner-chibi-manifest.json`、来源 `docs/ASSET-CREDITS.md` §49）**：
  - 身份源图 Seedream 5.5（清除 `imy745c079c89f5` / 巡逻 `imy745c0g684f7d` / 守卫 `imy745c0o8f5f4c`，各 2 选 1，Q 版三头身、大头约 38–42% 全高）；MiniMax sprite turn 32 帧（清除 `pmy74ao95832034`、巡逻 `pmy74ao9k8a7ae5`、守卫 `pmy74ao9t694adc`）人工选帧，清除左侧三向由右侧镜像；守卫 turn 掉白底，抽静态前把边界连通浅灰白 + 面积≥400 封闭背景洞替换回纯绿（原件备份 `.evidence/character/battle/q_work/guard-turn-originals/`）。
  - 静态 8 向全部 **图高 371 / 底边 394**：清除 **320×400×8**（Q 版头盔正面 bbox 276 宽，原 272 宽会压矮到 365，帧宽放宽到 320；中心 160）；巡逻 **272×400×8**（中心 136）；守卫 **448×400×8**（中心 224）。`displayScale` 保持 0.458（与周全同档，不再靠缩小撑尺寸）；头像重新裁 128×128（巡逻恢复默认 40%/22% 头带）。
  - 6 条技能帧条按新静态图程序化重出（非 AI 重绘）：sweep / thrust / quake / scout / fist 各 12 帧 × **340×400**（4080×400），info 12 帧 × **272×400**（3264×400）；hitFrame sweep5 / thrust5 / quake6 / scout5 / fist5 / info4；originX 0.52647 / 0.57941 / 0.4978 / 0.60588 / 0.6 / 0.47243。新工具 `tools/make-q-miner-attacks.py`（清除三条 + 巡逻侦查）、守卫铁拳/巡逻信息优势复用 `tools/make-miner-patrol-guard.py fallback-*` 对新图重跑。所有帧条首帧站高 371（quake 因空中+落地并集 351）、底边 ≤394、touchEdges=[]。
- **验证**：`pnpm check` exit 0（`.evidence/character/battle/q_work/check.log`）：主 vitest **301 文件 / 3168 用例**（新增清单↔keys 对拍 1 条），vendor 281/314/426/404，assets 442 key/URL；`assets-scan` 449 文件更新 catalog。真 Chromium 复验（`BASE_URL=http://127.0.0.1:5290 node .evidence/miner-infiltration/verify.mjs`）**30/30 通过、console error 0、18 张截图重拍**；A11 读数：周全 73×183，矿工清除 147×186、巡逻 125×183、守卫 205×184（屏显高同档），全部 actor 包围盒在设计区 720×1558 内。截图取证改为轮询 `actor.attackFrame` 命中帧（信息优势 f4、侦查/铁拳 f5）后拍摄，不再固定 sleep 错过光效；素材 8 向板、头像板、6 条帧条联络表在 `.evidence/character/battle/q_work/static8-board.png`、`heads.png`、`attack-contact.png`。

### 69.3 验收后修订：三矿工六招全面美化 + 幻影蚀变特效与专属音效（2026-12-28 晚）

- **用户追加**：「全面美化三个矿工的攻击动作和特效，可生成素材。」→「幻影变成矿工时候也要有特效和音效」。
- **六招 AI 动作帧条（`docs/ASSET-CREDITS.md` §50、`assets-src/character/battle/miner-chibi-manifest.json`）**：清除 sweep/thrust/quake、巡逻 scout/info、守卫 fist 全部换成 MiniMax-H3（4s/1080P/promptOptimizer=false，Q 版左向绿幕首帧）12 帧横排 **340×400（4080×400<4096）**；最终 job：sweep `smy77s6cec9af1a`（v3）、thrust `smy77nakw2b689d`、quake `smy77nal372a6ac`、scout `smy77nalb4e71d0`、info `smy77nali196ff4`、fist `smy77s6c422f6e4`（v3）。命中帧 sweep5 / thrust5 / quake5 / scout5 / info4 / fist4；originX 0.69565 / 0.69339 / 0.66828 / 0.62609 / 0.6064 / 0.56618；因为 AI 动作/特效并集把首帧站立压到 282–364，`BattleStrikeStrip.scale` 在 `playStrike` 仅出招期间补到 371 站立基准（sweep 1.0306 / thrust 1.0848 / quake 1.2408 / scout 1.0192 / info 1.1968 / fist 1.3156），收势 `finishAttack()` 恢复 `baseScale`；站姿/数值/判定/阴影不变。
- **命中与施法叠加特效（`src/ui/miner-strike-fx.ts`）**：`animateEnemySkill` 命中回调且 `!event.dodged` 时叠加 `playMinerSkillImpactFx`（sweep 双金橙弧+环+火星/金属碎片；thrust 冷白钻痕+速度线+金橙/奶白火星；quake 220/320/425 三层地环+7 枝裂纹+余烬/尘/碎屑；scout 黄/红双弧+速度线；fist 拳风冲击锥+金/红双环+22 火星/12 碎片）；info 施法前 `playMinerInfoCastFx`（施法者头部黄/绿雷达环+到受益者的信标连线+目标环/星火）；`seed = this.seed + this.state.seq`，透传 `actionSpeed` / `reduced`；**不用 `cameras.main.flash`**（避免命中瞬间整屏泛黄），全部自毁。
- **幻影→矿工蚀变特效与专属音效**：`game_material sfx` Seed-Audio 作业 **`fmy78iyjcb6d244`**（take `kmy78jelv842f30`，1.79s raw），ffmpeg 裁 0.105–1.70s、+3.2dB、首尾淡入淡出、限幅 → `public/assets/audio/sfx/battle_infiltration.mp3`（1.595s / 23,565 B / 24kHz mono 112k / mean −19.0dB / max −4.2dB），key `audio.sfx.battle_infiltration` 登记 `battle.common`。`animateInfiltration` 不再用 `sfx.blink`：每只台上幻影逐只播专属音（首只音量 0.64、后续 0.5，rate 1.15；`reduced` 仍播）；蓄力 360ms（`reduced` 100ms）叠暗红地环/胸口红环/红青故障条/红火星/轻震，`replaceEnemyActor` 后叠白/金/暗红三色环+红色白芯光柱+故障条+金白红火星+钢灰碎片+震动（230ms/0.009），新矿工 `flash(0xffffff)` 从 1.16×站姿 `scale` 与 alpha 0.28→1 用 280ms `Cubic.easeOut` 显形；全部自毁、无全屏闪白；`reduced` 只留静态图形并立即交回回合循环。
- **验证**：`pnpm check` **exit 0**（`.evidence/miner-attack-fx/check.log`）：主 vitest **303 文件 / 3177 用例**（新增 `miner-strike-fx` 4 条、`miner-infiltration-fx` 4 条；`battle-assets` / actor / wiring 更新）、vendor 281/314/426/404、assets **443 key / 443 url**。真 Chromium（390×844 DPR2 默认，`BASE_URL=http://127.0.0.1:5301 node .evidence/character/battle/q_attack2/verify.mjs`）**20/20 通过、console error 0**（`report.json` / `verify.log` 在 `.evidence/miner-attack-fx/`）：
  - A 多视口 390×844 / 394×852 / 360×780 / 430×932 / 788×1024 / 1200×648：canvas 居中满高、无滚动、控件无越界、四矿工站姿 `displayScale 0.458`；
  - B 六招均抓到真实命中帧（同 seed1 补齐 info/thrust/quake/fist/sweep；scout 在 seed2），命中帧 `scaleX`=0.4720/0.4968/0.5683/0.4668/0.5481/0.6025（均=0.458×倍率），`flipX=true`，期间 error 0；证据 `shots/hit-*.png`；
  - C reduced-motion：战斗可推进、回合不卡死、error 0；
  - D 强制 8 只蚀变（4 只台上）：专属音效加载时长 1.595s、`playSfx` 记录专属 key ≥4 次且音量/rate 正确、`replaceEnemyActor` 4 次、4 只全部换成矿工贴图、error 0；证据 `board-infiltration.jpg`、`shots/infil-*.png`。
- **涉及代码/资源**：`src/assets/keys.ts`、`src/assets/bundles.ts`、`src/assets/catalog.gen.json`、`src/actors/battle-actor.ts`、`src/scenes/battle-ch01-scene.ts`、`src/ui/miner-strike-fx.ts`（新）、`src/ui/miner-infil-fx.ts`（新）、6 条 WebP 替换、`public/assets/audio/sfx/battle_infiltration.mp3`（新）、`tools/build-miner-chibi-manifest.py`、`tools/make-miner-patrol-guard.py`、`test/miner-strike-fx.test.ts`（新）、`test/miner-infiltration-fx.test.ts`（新）、`test/battle-assets.test.ts`、`test/battle-actor-idle.test.ts`、`test/ch01-miner-infiltration-wiring.test.ts`、`docs/ASSET-CREDITS.md` §50、`docs/RESOURCE-SPEC.md`、本文件。
- **未做**：实体手机安装/触控验收；本轮为真 Chromium 慢放命中帧 + 剧情起手强制蚀变实测。

## 70. 小白图鉴改为可点开详情 + 技能描述（2026-12-28 邮件 uid=285）

- **用户原话**：「优化小白图鉴，点击可查看怪的详细信息，技能描述。」
- **改法**：战斗内 `openBattleCodex` 从「所有条目竖排平铺、只显示技能名」改为**列表 ↔ 详情**主从（`Branch` + `view/selectedId` 两个 ref）。
  - 新纯模块 `src/battle/codex-entries.ts`：`buildBattleCodexEntries(setup, state, known)` 按 `codexId` 去重（含援军、保序），
    每条带完整 7 项属性 + `skills: { id, name, desc, kind }[]`；技能描述/类型一律来自 `resolveSkill()`（`SKILLS` 真值），
    UI 零硬编码。`codexAttributes()` / `codexVisibleSkills()` / `codexRowSummary()` 对 `known === false` 只给 `？？？`/空表——
    未知怪的隐私口径收在纯函数里。被动 `miner.guard.protocol` 显示「防御协议 · 被动」与完整「被动：…30% 概率与其交换位置。」。
  - `battle-ch01-scene.ts` 的 `openCodex()` 改调 `buildBattleCodexEntries(this.setup, this.state, this.knownEnemies)`；
    跨战斗/跨会话记录语义（`src/battle/codex.ts`、`avm.battle.codex.v1`）未动；预览只改内存 `knownEnemies`，localStorage 不写。
  - UI：列表每行 592×136（整行 `Panel interactive` 可点/可聚焦，72 头像/剪影 + 名字 + 关键数值 + 招式名 + ›），
    一屏最多 4 整行，超过由 `battle-codex-list` Scroll 滚动（视口按整行对齐）；点行 → 详情（头像/剪影、名字、2 列 7 项属性、
    「技能 · N 项」每招一块名称 + 类型标签 + 完整描述），底部「返回列表」+「关闭」；未知详情只有 `？？？` / `技能 ？？？` / 解锁提示与剪影。
    弹窗仍为 `ch01-battle-codex`、`MODAL_NO_AUTOFOCUS`、`transition: modalTransition()`、`dismissible: true`、原 `onClose`，遮罩/Esc 关闭不变。
  - 实测踩坑：`Scroll` 的 WebGL 裁切相机按它在父容器里的局部 `x/y` 取景，直接放在前置文字/金线的 Column 里时内容整体下移 34 设计 px、
    视口底边把末行切半 → `codexScroll()` 把 Scroll 包在只装它的 0 位移 Column 里修正；Scroll 本身 `focusable = false`，
    Tab 直接落首行、方向键逐行、离屏行经 `ScrollView.revealDescendant()` 自动滚入；列表↔详情切换后下一帧 `mvvm.focus.refresh()`。
- **护栏**：新增 `test/battle-codex-detail.test.ts`（13 条：全敌方技能 id 装配出名称+描述+类型、防御协议被动描述、未知 id 回落、
  去重/援军/实时 hp、未知属性 7 项全问号/可见技能为空/摘要不泄露、弹窗源码级分支/滚动/按钮/MODAL_NO_AUTOFOCUS/不硬编码技能文案）。
- **验证**：`pnpm check` exit 0（`.evidence/email/285/check.log`）：主 vitest **304 文件 / 3190 用例**全绿；vendor 13/281、11/314、28/426、18/404；
  assets **443 key / 443 url**。真 Chromium（390×844 DPR2 真触屏点按；临时端口 5285；`.evidence/email/285/verify-mail-285.mjs`）
  **130 / 130 项通过、console error 0、pageerror 0**，报告 `.evidence/email/285/report.json`，截图 10 张：
  `01-codex-list-390x844.png`（御膳房 3 类：矿工·清除单元/帮厨·幻影已知 + 幻影·残影未知）、
  `02-codex-detail-miner-clear-390x844.png`（3 技能 + 完整属性）、`03-codex-detail-unknown-390x844.png`（未知详情全问号+剪影）、
  `04-codex-list-cining-390x844.png`、`05-codex-detail-guard-cining-390x844.png`（金吾卫 2 技能）、
  `06-codex-list-4-kinds-390x844.png`（慈宁宫 seed=1 真实 4 类）、`07-codex-detail-guard-passive-390x844.png`（矿工·守卫单元 78/78 + 防御协议被动）、
  `08/09/10`（预览内存注入 2 条共 6 类的滚动压力：4 整行视口、滚轮滚到底后真实点按第 6 条、键盘 ArrowDown×5 自动 reveal 后 Enter）。
  还实测：点 HUD「小白」真实打开、条目/返回/关闭真实点按、未知行无数字/无真实技能名/剪影纹理、遮罩点击关闭、Esc 关闭、
  MODAL_NO_AUTOFOCUS（开窗后 focus=null）、Tab 首行 → ArrowDown 下一行 → Enter 进详情 → Tab 返回列表 → Enter 回列表、预览前后 localStorage 逐键一致。


## 71. 两探索地图警觉条统一 + 满格回本次进入点（2026-12-28 邮件 uid=286）

- **用户口径**（原文）：「现在两个地图警觉条不统一，位置和样式都不一样，请统一起来。后续地图不要变。并且，警觉条满后不再触发对话，传送到上次进入该地图时所在的地方。（比如从慈宁宫返回御膳房的情况下警觉条满，传送到上方御膳房出口）」
- **公共组件**：`src/ui/explore-alert-bar-plan.ts`（纯几何/四档色/呼吸/文案/避让，单测直读）+ `src/ui/explore-alert-bar.ts`（`ExploreAlertBar` Phaser 绘制）。两场景 `new ExploreAlertBar` + `sync({ value, stage, safeTop, visible, warning, border })`；统一位置/样式 = 御膳房美化版顶部居中胶囊：屏幕层 stamp、`safeTop+196`、40 高、26 眼（`img.ui.ch01.kitchen.eye`，慈宁宫闭包已含 ch01.kitchen，无新增资源）、232×10 条、55/80 刻度、calm/nervous/alert/critical 四色 `0x9be7c8/0xffd166/0xff9d4d/0xff5a4a`、危急呼吸、colorAssist 斜纹/网纹+20 高、危急「即将被梦域驱逐」+光带；显隐由场景按各自口径传 `visible`（对话/菜单/地图/教学/转场/战斗/驱逐演出等），组件不 import 场景。
- **196 的由来**：真机 HUD 实测页眉高 161、notice Label y=161 h=28（底 189）、菜单/地图按钮 y=24 h=82；原 184 会压住 notice 5px，故两图统一下移到 196（留 7px 呼吸），`scenarios.topHud` 记录各 rect，交集断言 0。徽标避让统一 `EXPLORE_ALERT_ATTACK_TOP_RESERVE=196+40+22=258`（kitchen `topReserve` / cining `ATTACK_BADGE_TOP_RESERVE` 同源）。
- **不再对话**：御膳房删除 `startExpelDialogue` / `KITCHEN_NODES.expelled` 调用链、`expelledFlag` 与 HUD「跟小白说话」`expelled` 分支；`expel()` 仅黑幕+「梦境排斥」，`EXPEL_RETURN_MS=900`（reduced 160ms）后自动 `reenter()`，期间 `phase='expelled'` 冻结世界/输入（回车/交互直接忽略）。慈宁宫 `handleExpel()` 仍白闪 180ms+短提示，文案改为不误导的「被梦域吐了出去，回到进入此地时的位置。」，`CiningEnemies.expel()` 移除旧「送回了入口」通知。
- **本次进入落点**：`src/world/explore-entry-anchor.ts`（纯函数，内存不写档）。御膳房 `enterFromResolvedPhase()` 在 `startFromPhase` 后记录（首次 [6,55]；`fromCining` postgame [15,6] 朝下；返场 retryPoint；读档；预览 spot）；慈宁宫 `applyEntryPosition()` 末尾记录（[24,70] 朝上 / 返场 `ret.point` / 读档 / 预览 spot）。走动/传送不覆盖，下次进入重记；满格 `reenter()`/`handleExpel()` 落 `entryAnchor`、朝原朝向、居中相机、清警觉、怪复位、给重入宽限并恢复控制。
- **DEV 预览后门**：御膳房 `?stage=scene.ch01.kitchen&phase=explore&fromCining=1` 走正式 postgame 分支（只改内存、不写盘）；慈宁宫 `__avmCining.setExposure(0–100)`；两场景快照新增 `entryAnchor`/`alertBar`。
- **护栏**：新增 `test/explore-alert-bar-unified.test.ts`（10 条：纯几何/分档/配色/呼吸/文案 + 两场景共用/隐藏/眼睛资源/避让）+ `test/explore-entry-anchor.test.ts`（11 条：落点纯函数 + 两场景记录/满格无对话/`fromCining` [15,6]/慈宁宫 [24,70]/spot）；更新 `test/beautify-wp4-kitchen.test.ts`、`test/ui-c11-kitchen-alert.test.ts`、`test/ch01-kitchen-attack-feedback.test.ts`、`test/ch01-kitchen-guide.test.ts`、`test/kitchen-encounter-lifecycle.test.ts`、`test/cining-kitchen-return.test.ts`、`test/frame-idle-cache.test.ts`、`test/optimization-round3.test.ts`。
- **验收**：`.evidence/email/286/verify-mail-286.mjs`（真 Chromium 390×844 DPR2 触屏，端口 5286 独立缓存 `/tmp/avm-286-vite-cache`，预览全程 localStorage 存档键全 null，console error/pageerror 0）——report.json **37/37 项通过**。实测：两图 alert=60（alert 橙+光带）与 alert=85（critical 红+「即将被梦域驱逐」+光带）的 `plate/bar/eye` 几何逐项 JSON 完全相等；慈宁宫页眉/菜单/地图/notice Label 与胶囊交集 0；`fromCining=1` anchor [15,6] 朝下，传送 [13,40] 后 anchor 不变，满格进入 expelled（dialogueOpen=false、cardVisible=false、controlEnabled=false）→ 不点击自动回 explore，玩家落 tileCenter([15,6])=(1488,624)、警觉 0、grace>0、postgame/目标保持，按 ↓ 可移动；初始进入落 [6,55]（624,5328）；慈宁宫初始 [24,70] 朝上、传送到 [25,69] 后满格回 [24,70]、expelling 期间无对白/警觉条隐藏、短提示新文案、按 ↑ 可移动；`spot=24,68` 满格回 [24,68] 而非 room.spawn。截图 10 张（含 `01/02-kitchen/cining-alert-60|85-390x844.png`、`03-cining-notice-and-alert-bar-390x844.png`、`04-kitchen-postgame-expelled-transition-390x844.png`、`05-kitchen-postgame-returned-15-6-390x844.png`、`06-kitchen-initial-returned-6-55-390x844.png`、`07-cining-returned-24-70-390x844.png`、`08-cining-spot-returned-24-68-390x844.png`）。

## 72. 巡逻矿工具名状态（精准/露馅）+ 小白图鉴双方资料/状态表（2026-12-28 邮件 uid=287）

- **用户口径**（原文两行）：「矿工·巡逻单位的的技能，修改成添加“精准”buff和“露馅”debuff。小白图鉴里同时能看到我方和敌方的资料，并且能查看双方在战斗时被赋予的buff/debuff表。」
- **状态真值**：新增 `src/battle/data/statuses.ts` 的 `BATTLE_STATUS_DEFS`：精准 `precision` buff 暴击点 +8、闪避点 +8；露馅 `exposed` debuff 暴击点 −6、闪避点 −6；均 `turns: 1`（持续到目标下一回合结束）。数值保持原状未收窄（用户未指定新数值，未改 HP/攻/速/防/威力/冷却/AI）。`skills.ts` 用 `statusId` + `statusModifierFor()` + `statusSkillSentence()` 派生 `statModifier` 与技能 `desc`（信息优势 / 侦查攻击技能名保留，描述写明施加「精准」/「露馅」与数值、持续时长）；`BattleStatus` 新增 `kind`/`desc`，`id` = `precision`/`exposed`、`skillId` 保留技能 id；`makeStatus(skill, sourceId, appliedSeq)` 从状态真值生成；`status-apply` 事件新增 `statusId/statusName/statusKind/statusDesc`；战斗记录/浮字/`statusLines()` 全部显示具名状态 + 增益/减益 + 效果 + 剩余行动。同 id 刷新/同行动不误扣/`effectiveCrit`/`effectiveDodge` 口径不变。
- **图鉴双方 + 状态表**：`src/battle/codex-entries.ts` 扩展 `side: 'party' | 'enemy'`、`instances`（当前状态）；我方来自 `state.party` + `setup.party[].skills`（7 项实时属性，crit/dodge 用 `effectiveCrit/effectiveDodge`，无技能优雅显示「无 / 当前没有可用技能」）；敌方仍按 `codexId` 去重（未知怪 `instances` 置空、属性/技能/摘要全 `？？？`、详情多「状态 ？？？」）；新增 `buildBattleCodexStatusTable(state, activeBuffs)`（当前生效：我方每个单位 + 敌方每个存活实例 `#n`；状态说明表从 `BATTLE_STATUS_DEFS` 生成；`run.activeBuffs` 持续效果；`activeCount=0` 明确提示）、`buildBattleCodexView(setup, state, known, { activeBuffs })` 一次性快照。`src/ui/battle-ch01-modals.ts` 列表按我方/敌方分组 + 底部「状态表 · 双方 buff / debuff」入口，详情加「当前状态」，新增 `view: 'status'` 状态表页（`battle-codex-status` Scroll + 0 位移 Column）；`BattleCodexHandle` 保留 285 接口并扩展 `openStatusTable`/`selectedSide`。`src/scenes/battle-ch01-scene.ts` 的 `openCodex()` 改调 `buildBattleCodexView(this.setup, this.state, this.knownEnemies, { activeBuffs: this.run.activeBuffs })`。285 未知怪隐私与交互、286 警觉条代码均未动。
- **护栏**：`test/battle-miner-units.test.ts`（23 条；新增状态真值/命名/类型/描述/数值同源、`makeStatus` 字段、事件字段、日志/`statusLines`、刷新/到期/生效链路）；`test/battle-codex-detail.test.ts`（21 条；新增我方条目装配、第一场无技能空态、我方/敌方实时状态、状态表（#n/空态/状态说明/持久效果/快照刷新）、未知状态隐私、源码接线与不硬编码状态文案）。
- **验证**：`pnpm check` exit 0（`.evidence/email/287/check.log`）：主 vitest **306 文件 / 3221 用例**全绿；vendor 13/281、11/314、28/426、18/404；assets **443 key / 443 url**；pass-grid 通过。真 Chromium 390×844 DPR2 触屏（临时端口 5287 / 独立缓存 `/tmp/avm-287-vite-cache`；`.evidence/email/287/verify-mail-287.mjs`）**85 / 85 项通过、console error 0、localStorage 逐键不变**，报告 `.evidence/email/287/report.json`，截图 6 张：`01-codex-list-390x844.png`（我方周全 + 敌方巡逻/清除/守卫分组 4 整行）、`02-codex-detail-party-zhouquan-390x844.png`（7 项实时属性：闪避 0 暴击 4 + 普通攻击/解离突刺 + 当前 露馅）、`03-codex-detail-enemy-patrol-390x844.png`（矿工·巡逻单元 7 项实时属性：闪避 11 暴击 16 + 信息优势/侦查攻击完整描述 + #1/#2 精准）、`04-codex-status-table-390x844.png`（双方当前生效 + 持续效果 + 状态说明表）、`05-codex-detail-unknown-390x844.png`（未知详情全问号/剪影/状态 ？？？）、`06-codex-status-empty-390x844.png`（空态提示 + 状态说明表仍全）。实测触屏点按行/详情/返回/状态表/关闭、Tab 首行 → ArrowDown → Enter 进详情 → Tab 返回 → Enter 回列表、Tab 到状态表按钮 Enter 进入、Esc/遮罩关闭、MODAL_NO_AUTOFOCUS、预览 localStorage 前后一致；状态与数值来自预览内存构造（精准/露馅、+8/+8、−6/−6、剩余 1 次行动、来源）。
- **判断/遗留**：按任务默认保持现有数值与时长（精准 +8/+8、露馅 −6/−6，turns 1），没有按「精准只影响暴击、露馅只影响闪避」收窄；若产品希望语义收窄需用户另行拍板。未新增图片/音频资源，未改数值/AI。

## 73. 坤宁宫（第一章第四节，2026-12-29，0.1.127 / versionCode 128）

- **用户需求**（原文）：「按照“坤宁宫地图探索与剧本设计方案-20261229.md”落地实现。你可以调用游戏素材大师生成所需素材。可规划分解任务并创建多个子代理，完成每个子任务，发邮件携带截图到kuangthree@qq.com汇报。完成所有任务后统一截图汇报，提交推送。打apk发坚果云。并且录制坤宁宫全流程视频，也发坚果云。视频本地不用留存。」
- **同日用户反馈返工**（原文）：「你的邮件附件02-standees.png里有些素材是直接画的？有些不好看，改成游戏素材大师生成吧。还有这图上面那个stall太莫名其妙了，不要这个物件。还有宝箱之类的不应该和之前的地图用一个素材吗？新地图应该尽量复用以前地图的代码、架构和逻辑。」→ 见下「三、用户反馈返工」及 [KUNNING-IMPLEMENTATION.md](KUNNING-IMPLEMENTATION.md) §11、[ASSET-CREDITS.md](ASSET-CREDITS.md) §52。
- **方案与口径**：[PLAN-KUNNING-PALACE.md](PLAN-KUNNING-PALACE.md) 第二版（已拍板 7 项）；落地清单与真值入口见 [KUNNING-IMPLEMENTATION.md](KUNNING-IMPLEMENTATION.md)。

### 一、交付范围

- **地图**：64×88 格 / 96 设计 px / 原点 (0,0)，10 个命名分区，3 条前庭路线、2 条养心殿偏门路线；全关基准 2258 可走格 / 从 spawn 可达 2223（殿内 35 格需开内门），全开 2271；22 个可开宝箱（两两 ≥5 格、每箱 ≥2 面靠墙/水/立物），12 名巡逻（7 太监·幻影 + 5 金吾卫）+ 2 名剧情哨兵。
- **谜题与流程**：偷听→翻废谕/三份废稿/线索手谕/废稿匣→心防→六狮泉池心形谜题（初值 `[1,2,0,3,2,0]` → 目标 `[0,0,3,1,1,3]`，顺时针按压 `[3,2,3,2,3,3]`）→ Boss→变蒋妃→门禁→结束卡「第一章 · 第四节 完」；检查点 `kunning.explore` / `kunning.done`，慈宁宫北出口 G8 直达、南门洞返慈宁宫北出口旁。
- **剧本与场景**：`src/story/ch01-kunning.ts` 15 段 73 行逐字剧本（探索 `src/scenes/ch01-kunning-scene.ts`，阶段 `opening→explore→gate→eavesdrop→edict→fountain→barrier→boss→form→done`）；3-B 闪回改为暖色像素风「旧日·学堂」纸相片（`PORTRAIT_ASSET_KEYS.zhengSleeping` + `zhouHappy`；`郑卿（回忆）` 立绘显式 `null`，不出现皇帝龙袍）。
- **三场战斗**（`battle.ch01.kunning` / `.gate` / `.boss`，场景 `battleKunning`）：普通遭遇 2×追击数/上限 4/10% 矿工蚀变；突围战每 2 次行动或每死 1 名补员（上限 4，`guardActions>=4` 或满 4 自动撤退，不判败/不结算/不发经验，返场落 `[10,79]`）；Boss 蒋妃 120HP「帝心所钟」相邻存活友方按优先级代承（AoE 不转移）、「爱妃懿旨」敌方存活<3 且冷却就绪时太监/金吾卫交替召唤、「凤袖斥退」；Boss 归零即胜，固定掉落 **幸福的凝珠 ×1 + 识能碎屑 ×3**（界面名称），BGM `ch01KunningBoss`。
- **素材**（`docs/ASSET-CREDITS.md` §51–§52）：地图 20 块（768×864）+ 8 张 AI 立物 + 复用旧宝箱图；蒋妃半身立绘 720×900、八向战斗静态 320×400、18 帧行走 224×400、两技能帧条 12 帧×340×400（`attack_fengxiu`/`cast_yizhi`，hitFrame 3/4）、128 头像、坤宁宫战斗舞台 720×1280、爱心手谕 640×800、BGM《小皇帝的心事》113.95s、4 条探索 SFX（`kunning_water_chime` / `heart_form` / `barrier_shatter` / `gate_open`）。

### 二、用户反馈返工（2026-12-29 晚）

- **立物全部改 AI**：旧 10 张 Pillow 程序绘立物作废；8 种（假山/花坛/残碑/绿篱/宫灯/废谕堆/海棠盛/枯枝）改由游戏素材大师 image 模块 Seedream 5.5 原生透明生成（`keyBackdrop=transparent`、2K、auto 审核；11 次生成/11 次计费，jobId 见 §52；源 PNG `assets-src/kunning/standees/`、成品 `public/assets/img/map/ch01/kunning/standees/*.webp`）。`tools/kunning_art.py` 裁剪为只保留 `K` 配色表；`tools/compose-kunning-map.py` 用 `standee_image(name)` 只读校验并烘预览/探针，不再生成或覆写立物。
- **stall 移除**：`stall.webp`、key、bundle、`KunningPropName 'stall'` 与 5 处物件全部删除；原位置开放为可走（释放 60+23 格），两处新死角封 `#`；`KUNNING_PROPS` 61→**56 件 / 9 种**（8 种 AI webp + 复用宝箱的 `draft-box`）。
- **宝箱复用旧地图**：5 处 `draft-box`（废稿匣）立物改读旧地图同一张 `public/assets/img/ui/ch01/kitchen/chest_closed.png`（key `img.ui.ch01.kitchen.chest.closed`，无独立 webp/key）；22 个可开宝箱本就共用 `ChestView` + 同一套 `chest_closed/open/sheet` 动画。新增 `src/world/chest-field.ts`（`FIELD_CHEST_RADIUS=120`、已探索 alpha 0.55、`chestFeetY`/`fieldChestVisible`/`canReachFieldChest`），`CiningChests` 与 `KunningChests` 共同调用，导出名兼容保留；并确认复用 `CiningFog`、`ChestView`、`CiningEnemies` 演员/伪装、`ciningPropDepth`、`PlayerActor` 等架构。
- **位置微调**：宝箱 03 `[23,82]→[23,75]`、19 `[40,23]→[41,23]`、20 `[24,23]→[23,23]`，其余 19 箱不变；22 箱仍全可达、分区数量与间距护栏通过。
- **前后对照**：`.evidence/kunning-props/board-before-after.jpg`、`docs/images/kunning/standees-ai-before-after.jpg`、`docs/images/kunning/standees-ai-2x.jpg`、`docs/images/kunning/map-64x88.jpg`（均随文档提交）。

### 三、自动验证（真实结果）

- **`pnpm check` exit 0**（`.evidence/kunning-qa/check.log`，gitignored 证据）：主 vitest **319 文件 / 3443 用例全通过**；vendor 四包 13/281、11/314、28/426、18/404；`assets:check` **499 key / 499 URL**（仅历史 unreferenced `cining/silk-2.webp`）；`gen-pass-grid --check` 通过。
- `python3 tools/compose-kunning-map.py` exit 0：20 底图 + 56 立物（223 探针全在 `#/o`）+ 94 overhead 段；`test/kunning-map.test.ts` 19 条通过（9 种/56 件/8 张 AI webp + draft-box 复用/连通 2258·2223/无空气墙/无 `stall` 与 `draft-box.webp`）。
- 类型检查 `pnpm typecheck` 通过；`pnpm assets:scan` 506 文件。

### 四、真 Chromium 实机验收（`.evidence/kunning-qa/final-report.json`，`pass=true`、`issues=0`）

- **环境**：真 Chromium 390×844 DPR2 触屏；console error / pageerror 合计 **0**；仅预览内存，不写存档（localStorage 仅 `avm.settings.v1`）。
- **任务 A 主流程 20/20 PASS**：
  - flow1 15/15：opening 4 行→eavesdrop 5 行→edictPile 7 行+clueFound 4 行→三废稿 `draft.1/2/3`→barrier 6 行→六狮（半解 `[0,0,3,3,2,0]` 3金3青→全解 `[0,0,3,1,1,3]` 自动 4-B 7 行）→自动入 Boss（arena `kunning`、BGM `ch01KunningBoss`）→真实 UI 23 次行动打至 `phase=victory,bossHp=0`→结算幸福的凝珠×1+识能碎屑×3→5-A 4 行/5-B 6 行→3 次召唤交替（`eunuch-phantom#3 → guard-cining#2 → eunuch-phantom#4`）→帝心所钟代承 `jiangfei→eunuch-phantom#3`→返场 `outcome=boss-victory` BGM 回 `ch01Outdoor`→`bossFinish` 实测 **4 行**→变身蒋妃、方向键移动 [32,50]→[32,52] 保持→巡逻让路 `yielding=true`→gatePass 8 行、`completed=true`、`endingOpen=true`。
  - flow2 2/2：gateInterrogate 6 行→`battle.ch01.kunning.gate`（2 金吾卫、cap 4）→真实防御推进 `guardActions=4`、增援 2→gateRetreat 3 行、期间无结算→返场 `retreat=true`、`breakoutSeen=true`、落点 [10,79]、Lv1/exp0/hp100 未变、无败北曲。
  - flow3 1/1：普通遭遇默认 4 太监；`&kinds=eunuch,guard` 得 2 太监+2 金吾卫。
  - flow4 2/2：南门洞→慈宁宫（`fromKunning=true`、玩家 [28,5] 朝下、不重播 G8/开幕）；慈宁宫 G8 北出口→坤宁宫（不重播开幕）。
  - 3-B 闪回重拍 PASS：`03-flashback.png` 暖色旧日学堂纸相片；`03b-flashback-zheng-memory.png` 中「郑卿（回忆）」`portrait.currentKey=null`，周全回忆 `img.char.portrait.zhou`。
- **多视口布局 15/15 PASS**：360×800、390×844、394×852、430×932 全铺满；788×1024 为既定 FIT 满高居中（canvas x=112、563.23×1024，两侧主题底色），HUD 越界 0、scroll 溢出 0、console error 0。
- **reduced-motion PASS**：`reduced-heart.png` 与 `reduced-heart-2.png` 间隔 650ms 逐像素零差异（mean 0.0 / changed 0.0%）。
- **新地图/立物/宝箱专项 7/7 PASS**：已加载 8 种 AI 立物纹理 + `img.ui.ch01.kitchen.chest.closed`；`hasStall=false`、`hasDraftWebp=false`；废稿匣 `[52,44]` 交互「翻看废谕」可用且可见旧宝箱图；03 `[23,75]`（邻格 [23,76]）、19 `[41,23]`（邻格 [42,23]）、20 `[23,23]`（邻格 [22,23]）均可邻格发现并显示「打开宝箱」。
- 截图证据：`.evidence/kunning-qa/screens/`（含 `newmap-*.png`、`01–23b-*.png`、`layout-*.png`、`final-contact.jpg`）；报告 `.evidence/kunning-qa/report.md`、`final-report.json`。

### 五、全流程竖屏视频（已上传坚果云，本地不留存）

- 规格：**247.967s（4:08）**、40,884,107 字节（≈38.99 MB）、**390×844**、H.264 High / `yuv420p` / **30fps**（7439 帧，+faststart）、AAC-LC 48kHz 立体声 129kbps；音画时长差 0.000s；响度 **−15.8 LUFS**、真峰值 **−1.5 dBFS**；非静音（mean −18.1 / max −1.6 dB）。
- 真实游戏音轨（无 TTS/外部音乐）：`ch01_outdoor.mp3`（探索 0–102.069s + 返场 208.252–247.967s）、`ch01_kunning_boss.mp3`（102.069–199.002s）、`ch01_victory.mp3`（199.002–208.252s）；SFX：`kunning_water_chime`×16、`kunning_heart_form`×1、`kunning_barrier_shatter`×1、`kunning_gate_open`×1、`ui_click`×19；逐条见 `.evidence/kunning-qa/audio-timeline.json`/`video-report.json`。
- 内容：同一新地图连续单次录制 opening→偷听→废谕堆/新闪回→三废稿→心防→心形六狮→4-B→Boss 真实 UI（23 行动/3 召唤/帝心所钟/HP=0）→变身蒋妃→行走→巡逻让路→门禁→结束卡；非关键赶路用白闪遮罩，对话用真实 advance，未用 skipScript。**Boss 仅预览内存 Lv10 提速**（未写 localStorage，不改正式平衡）。
- **坚果云**（`我的坚果云/刺客大战矿工/`）：`刺客大战矿工-坤宁宫全流程-20261229-2323.mp4`（39.0 MB）——`jgy.py put` 返回 OK；上传成功后本地 `kunning-walkthrough.mp4` 与 raw 视频中间件均已删除（仅保留报告/时间线/封面/抽帧图）。

### 六、APK 与坚果云

- `pnpm android:release:both` exit 0，2026-12-29 23:06 产物：
  - 发布版 `dist/android/assassins-vs-miners-0.1.127-releaseedition.apk`（116,777,073 B / 111.4 MB）：包名 `com.universest.avm`、显示名「刺客vs矿工」、versionName 0.1.127 / versionCode 128；签名 v2 证书 SHA-256 `8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5`（`apksigner verify` exit 0）。
  - 金手指版 `dist/android/assassins-vs-miners-0.1.127-goldenfinger.apk`（116,798,229 B / 111.4 MB）：包名 `com.universest.avm.goldenfinger`、显示名「刺客vs矿工·金手指版」、同版本；签名 v2 证书 SHA-256 `c39631aacab91b1a18175905bc547da7825fce1385c28417938fafc80dcdea50`（`apksigner verify` exit 0）。
- 已上传坚果云 `我的坚果云/刺客大战矿工/`，均返回 OK：
  - `刺客大战矿工-Android-v0.1.127-20261229-2308-发布版.apk`（111.4 MB）
  - `刺客大战矿工-Android-v0.1.127-20261229-2308-金手指版.apk`（111.4 MB）
  - `刺客大战矿工-坤宁宫全流程-20261229-2323.mp4`（39.0 MB）
- **统一汇报邮件**：发往 `kuangthree@qq.com`（Message-ID `<ba316b3c-a492-fb3a-5ce6-c6b493ac4b87@qq.com>`，服务器 250 OK queued；2026-12-29 23:32），附件 10 张 JPG（立物前后对照、新地图实机立物与废稿匣宝箱复用、闪回、六狮心形、Boss 召唤、掉落结算、突围撤退、蒋妃门禁、结束卡），文件与元数据 `.evidence/kunning-mail/final/`。
- **git 提交与推送**：`127e208`（origin/main 已核对为同一提交；本次交付共 13 个提交：方案二版 `37591b8` + 实现/文档/图片/地图素材/蒋妃素材/音频/立物源图分片，逐提交推送，无 force push；`assets-src/kunning/jiangfei/raw/` 中间件按仓库惯例不入库）。

### 七、遗留 / 口径说明（无阻塞）

- Boss 演示使用预览内存 Lv10 队（正式流程按玩家周目成长；Lv1 演示队打不穿，非平衡改动）。
- BGM/SFX 只做了程序响度/事件时间线核验，未做人耳试听；实体手机全流程与两版 APK 同机安装冒烟仍是发布前人工项。
- 坤宁宫普通遭遇战 BGM 仍沿用既有 `ch01Battle`（突围战同）；Boss 用 `ch01KunningBoss`，胜利用 `ch01Victory`。
- 任务书文案与实测口径差异（无 bug）：`bossFinish` 实测 4 行（任务书 7 句）；掉落界面名「幸福的凝珠 ×1」；普通遭遇默认 4 太监、需 `&kinds=eunuch,guard` 才 2 太监+2 金吾卫；A12a 预览 fresh sample 返回慈宁宫会自动先播 G1（真实周目不会，已记录并清理后截图）。
- 失败/超时记录：flow1 曾在 23:05 因 APK 构建写 `cordova/**` 触发 5291 Vite 整页 reload 而 `waitReadyBattle` 超时（非产品 bug），停止写盘后重跑 15/15 PASS；早期旧地图视频草稿已作废（raw 中间件已删），交付视频为新地图返工后重录。
