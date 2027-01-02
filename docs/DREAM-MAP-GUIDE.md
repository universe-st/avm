---
status: reverse-documented
source: [src/maps/, src/map/, src/explore/, src/story/, src/scenes/, src/world/]
date: 2027-01-02
verified-by: 用户（确认规范范围与草稿）
---

# 新梦境地图设计与开发规范

> **有效 · 2027-01-02 · 可随迭代随时修改。** 本文是新梦境探索地图的开工指南。玩法、框架能力或验收方法变化时，可直接增删、调整条款、案例、配图和检查项；同步更新核对日期、依据与对应测试，不必等下一章或发版。
> **Reverse-documented from implementation** — `/reverse-document` · `src/maps/`、`src/map/`、`src/explore/` 及三图正式场景 · 2027-01-02 · `331995d`（0.1.154）。本文区分实际行为与设计建议；若有 `INTENT UNKNOWN` 标记，表示意图未经确认。与实装不符时先核对源码、测试及最新决策，不把旧稿或本文的推断当作需求。

**每张图都要满足三点：不提前泄露主角未知的信息；失败后有路可走；画面、通行和操作反馈一致。** 工程上遵守[开发约定](../AGENTS.md)、[规则 69](RULES-DETAIL.md)和[探索框架](EXPLORE-ARCHITECTURE.md)。下文的地图尺寸、路线、谜题、时限、战斗和奖励均为案例，不是每图配额。

## 1. 开工先填这一页

**先写一句话**：周全带着「____」进入梦境；梦主的「____」在这里变成了看得见的「____」；玩家通过「____」改变局面，离开时「____」已不同。写不出玩家具体做了什么，先别扩地图。

| 要交代的事 | 设计卡怎么填 |
| --- | --- |
| 入场与收尾 | 上一图留下的问题、身份与道具；首次和回程的落点、朝向、首屏地标；胜利条件、出口去向、回访还能做什么。 |
| 玩家循环 | **看见异常 → 选择时机或路线 → 亲手操作 → 世界给出反馈 → 获得新线索、身份或通路**。写出这张图最想让人记住的一次选择。 |
| 空间与信息 | 先画**通行图**：主路、绕路、回路、门桥和安全区。再画**信息图**：何处获得证据、解锁什么、哪些线索可跳过、在哪里汇合。两图叠起来，专查提前到达和反向进入。 |
| 体验与表现 | 写出紧张段和喘息点，选一组地标、主色和环境声。梦主的宫廷可以错接，但玩家要能凭地貌认出回程；气氛不能盖住脚步、视锥或机关反馈。 |
| 失败与补救 | 逐项列失败原因、落点、保留与重置项、再次尝试的动作。需要限时身份或唯一物品，就写清超时、误杀、先拿物品时如何继续。 |
| 范围与顺序 | 列出本图**不做**什么、哪些能力能直接用、哪些缺接线。先用灰盒跑通「入口 → 核心选择 → 反馈 → 失败再试 → 出口」，再扩支路、巡逻和奖励，最后做美术与演出。 |

**每个关键节点复制一行**。除正常路线外，至少再写一行“玩家先来过这里”。剧情方案写出实际台词和动作，不只写“触发提示”。

| 地点／前置知识 | 看得见／走得通 | 玩家动作与台词 | 变化与下个目标 | 跳过、重试或再访 |
| --- | --- | --- | --- | --- |
| 御膳房传膳门／还不知有闩 | 门和屏风可辨，能走到门前 | 按「查看传膳门」，肩顶门板，听见「咔」。周全：「推不开……外头闩上了？」 | 听到脚步才让玩家躲屏风，藏好后两人才进门 | 路过不自动演；跳过仍要能躲；尾随时被发现从屏风后重试 |
| 坤宁宫纸堆／尚未听过放行规则 | 能看见、能走近 | 不亮金圈、不出翻纸键、不自言自语找手谕 | 保留偏门目标；普通探索与开箱照常 | 听过规则再来，允许直接翻找，不强迫先去偷听 |

## 2. 三种可选手法，按本图的问题选

| 实例 | 玩家经历与设计手法 | 专门试一次反着走 |
| --- | --- | --- |
| [御膳房](DESIGN-KITCHEN-MAP.md) · 32×64 | **同路换任务**。柴房北上穿过灶房，推门后先躲屏风；跟队尾老肯南下，趁看火藏草堆、偷袭换身份。回案台亲手端菜，再随老麦北返应答。方向、身份和风险都变了，同一条走廊能玩三遍。 | 不推门先路过；绕到队首；不端菜就走。应分别得到自由探索、追踪失败、明确的端菜目标，而不是被镜头强行推进。 |
| [慈宁宫](CINING-MAP-C1.md) · 48×72 | **先看问题，再分路**。开局「到前面看看」，桥前 G2 看清断桥和双闩后，西花院照镜验身、东石院取钥开锁可任意先后。首桥是回池心的捷径，次桥才解双闩；穿折墙进安静的四狮水庭。 | 东先、西先各走一遍。先拿钥匙换提示；错过掌花身份能靠漏窗重映或等重刷补救。有分支进度的存档不补拦 G2。 |
| [坤宁宫](KUNNING-IMPLEMENTATION.md) · 64×88 | **限制调查，不封整张图**。南横街三路入前庭；新档只被喝退还不够，听到偏门放行规则才开宫内调查。纸背画着两池、一桥、四圈和朱线箭头，到现场才认出四狮。战后化身蒋妃走回原门，由守卫让路证明身份生效。 | 先去内门只见普通门；解锁后才显心防。只见心防时不画答案箭头。先拿手谕就不补播闲话；到池边仍能解谜。落地记录 §13、§19 已取代旧稿的六狮与门岗可选方案。 |

![御膳房案台旁端菜、慈宁宫水中石堤，以及坤宁宫同一石狮在取得线索前后的金圈和操作键](images/dream-map/interaction.jpg)

*图 1 · 三图游戏内截图局部与同帧操作键。读图时先遮住按钮，指出通路、站位和操作对象，再揭开确认动作。右两帧中水弧一直存在；取得线索后改变的是金圈和操作权限。不能把“有动画”当成“能操作”。*

| 查证入口 | 设计与实际执行 | 可复用的测试思路 |
| --- | --- | --- |
| 御膳房 | [五幕剧本](CH01-KITCHEN-SCRIPT.md) · [房间](../src/map/rooms/ch01-kitchen.ts) · [场景](../src/scenes/ch01-kitchen-scene.ts) · [失败点表](../src/story/ch01-kitchen-detection.ts) | [追踪跟队尾](../test/ch01-kitchen-pair-follow.test.ts) · [画面与碰撞逐格对照](../test/kitchen-airwall.test.ts) |
| 慈宁宫 | [引导剧本](CH01-CINING-PUZZLE-SCRIPT.md) · [房间与门桥](../src/map/rooms/ch01-cining.ts) · [引导判定](../src/story/ch01-cining-guide.ts) · [场景](../src/scenes/ch01-cining-scene.ts) | [开关矩阵、巡逻时序与可达性](../test/cining-map.test.ts) · [敌人桥栏](../test/cining-bridge-walkband-enemies.test.ts) |
| 坤宁宫 | [房间与纸堆](../src/map/rooms/ch01-kunning.ts) · [门禁与任务](../src/map/core/kunning-guide-plan.ts) · [四狮](../src/map/core/kunning-puzzle.ts) · [场景执行](../src/world/kunning-scene-core.ts) | [提前到场不剧透](../test/kunning-guidance-no-spoilers.test.ts) · [连通、立物和巡逻](../test/kunning-map.test.ts) |

## 3. 把设计变成能玩的地图

### 3.1 先走灰盒，再画细节

1. **按一屏排路，不按全景缩略图排路。** 三图是正交方格、连续滚动；[设计宽 720](../src/app/viewport.ts)，每格 96 设计像素，一屏横向约 7.5 格。先摆真实比例的周全与 HUD，在出生点、转角和岔口各看一眼。主路靠铺装延续，转折靠门洞、光色或地标；支路给观察位、捷径、情报或奖励。不要把对称两院画得无法分辨。
2. **分清格、世界坐标和贴图像素。** 零基 `[列, 行]`，左上为原点，格心 `origin + (格坐标 + 0.5) × tileSize`；用 [tileCenter / worldToTile](../src/map/core/room.ts)。`room.spawn.at`、巡逻路径、宝箱 `at` 用格；`def.points` 是世界设计像素。地形分块按 `col/row/cols/rows × tileSize` 定位和定宽高，不拿源图宽高直接显示，见 [gardenTerrainBlocksFromGrid](../src/explore/features/garden/garden-types.ts)。
3. **画面、资源、碰撞一起改。** `#` 挡路且默认挡视线，`o` 挡路但默认透视，`.`、`~`、`P`、`=` 可走。水、低案、花池等阻挡必须在画面上有依据；装饰删掉也要清残留阻挡。门关闭、桥未升时由状态生成对应的阻挡格。窄桥栏杆等格内禁区要让玩家和追兵共用 `footBlockers`。
4. **验脚底，不验人物外框。** 出生、回程、躲藏、读档和战后落点用 `canStandAt` 验含余量的脚盒，再从该点实际走出去。[现有脚盒](../src/map/player-foot.ts)并不相同：三张正式图用 `KITCHEN_PLAYER_FOOT`（66×24，外扩 6），`DataMapScene` 用 `PLAYER_FOOT`（56×18，外扩 8）。躲藏点 `at` 必须可站，`marker` 可在柜上；纸堆 `pileAt` 是判距、视线和画圈的本体，`standAt` 才是邻近站位。隔墙不能拿，两个相邻物件都要能选到。
5. **逐状态验路。** 一份状态推导门、桥、地图标记和视线，别再存一个能强行开门的布尔值。例如慈宁宫 `有效半桥 = 本侧门开 && 本侧桥升`，`双闩 = 西侧有效 && 东侧有效`，`北拱门 = 双闩 && 四狮对齐`。以各入口做广度优先搜索，同时断言必达点与禁达点；再测单侧通、脏档和狭窄转角。慈宁宫全开、坤宁宫全关是两份静态底稿的不同约定，不能拿底稿当运行中的房间。

### 3.2 把风险、提示和恢复一起设计

- **巡逻先留解法。** 在每个危险口标出观察墙角、背身窗口、藏身位和退路；模拟真实巡逻速度、停顿、转头、追击与回岗。若承诺可潜入，用「位置＋时间」搜索，允许原地等候，验证至少有一条不进视锥的路。需要安静读图就把巡逻和视线隔在外面；箱子分散到可以绕进去再出来的角落，不挤占门口和关键站位。
- **时限从路线算。** 用「实际绕行长度 ÷ 对应移动速度＋转向、交互、避让耗时」估算，再在触屏上走，给失误留余量。例：慈宁宫验身从背刺位到镜前 7 格；[普通善变](../src/map/core/stealth.ts)的 10 秒与[御膳房剧情跟随](../src/story/ch01-kitchen-follow.ts)的 60 秒不是同一时钟。明确何时开始、哪些暂停、失败回哪；限时问答单独验超时与连点。
- **接敌判定复用。** 单敌 `alert`、地图 `exposure`、剧情疑心分开。贴墙潜行走 [cover](../src/map/core/cover.ts)，攻击走 `resolveEngagement`；两宫 `guard` 背刺仍我方先手进战，不能照软目标直接得手，见 [backstabEntersBattle](../src/map/core/stealth.ts)。编制、先手、结算归[战斗系统](DESIGN-BATTLE.md)。普通遭遇参考[逐场 seed](../src/battle/core/encounter-seed.ts)：同来源重试沿用，胜利后推进，不能把正式场次都钉成同一个数。
- **让角色根据证据说话。** 对白放在 `src/story/`。先演动作和结果，再说推断；周全观察，小白补规则，不代解题。线索可回看，先解后到就省掉过时提示；任务标题、分区名、箭头、金圈也不能偷报答案。用[手谕 3-C 和莲池 4-A](../src/story/ch01-kunning.ts)对照，别让两个场景复述同一份解法。演出先写自然结束与跳过共用的收尾，按[对话约定](CUE-CONTRACT.md)恢复身份、镜头、输入与目标。

| 中断 | 恢复检查 |
| --- | --- |
| 警觉满／跟踪失败 | 警觉满回**本次进入落点**，不是固定出生点；保留已探、已解和已领。御膳房第三幕尾随时，落后队伍会停等，持续超到队尾前方或被发现才回屏风后；草堆段失败回灶台，第五幕失败回门前。 |
| 战败／胜后中断 | 普通遭遇、剧情撤退、Boss 各列落点与再战条件。例如坤宁宫突围撤离用 `[32,68]`；Boss 败回御桥，主动再战，不自动循环拉战。胜后若中断，只补变身，不重发奖励。 |
| 跳过／切图再回／读档 | 比较一次性标志、门桥、任务、位置朝向、雾、背包和可操作性。御膳房正式白闪进慈宁宫，预览才留结束卡；慈宁宫初入开幕只播一次，回走不重播。 |

### 3.3 在雾和界面都打开时验画面

- **地形指路，景物帮助定位。** 御膳房暗幕里案台轮廓要清楚；慈宁宫青灰石堤要和水边分开；坤宁宫暖金御路要能和两侧灰砖区分。统一光向、接触影和底座尺度，植物根部落在花池或水内，树冠遮人时让出关键轮廓。检查门洞别像封路白条、墙檐别切脚、桥头别悬空。参考[两宫美术复审](MAP-ART-REVIEW-2027-01-01.md)和[掌花身份特征对照](images/cining-flower-marker/evidence-board.png)。
- **当前看见与曾经探索分开。** 视野画到第一层墙，不穿墙。采用[宫苑三态白雾](../src/world/cining-fog.ts)时，未知全雾、已探浅雾 `exploredAlpha = 0.40`、当前清楚；视锥、首墙、脚下环境光擦开的范围同步写探索遮罩和 `explored`。环境光不额外扩大敌人判定用的 `visible`。回头、战后与读档不返白。区域地图只透露已探索信息，不做敌人雷达。
- **复用[层级](RENDER-LAYERS.md)和[探索 UI](EXPLORE-ARCHITECTURE.md)。** 角色与立物按脚底排序，雾上物件另验显隐；`headerScrim` 负责渐隐，`headerMask` 盖住内容带内的角色、宝箱和立物，不遮星标、箭头和按钮。屏内黄星／屏外蓝箭头只追当前任务，交互金圈指可操作物。对话、善变、卷宗和模态走公共组件，不逐图加样式开关。

## 4. 开发接入：先证明最难的一步能运行

**三张正式图有数据包，也仍由专用场景运行。** 参考它们的设计和测试，不复制场景。标准新图读[最小模板](../src/maps/_template/index.ts)、[类型](../src/explore/types.ts)、[装配模型](../src/explore/data-map-model.ts)和[通用场景](../src/explore/data-map-scene.ts)。先在模板规模跑通本图最难的交互，再批量填内容。

1. **地图包。** 在 `src/maps/ch01-<id>/` 用 `index` 导出 `ExploreMapDef`。`room` 管格网与点位；`garden` 管景物；`enemies` 管巡逻；`features` 选择能力；`story` 组剧本和触发器；`quests` 组目标阶段；`state` 声明字段、默认值、上限和合法 ID；`assets` 声明资源。只引用公共类型、纯数据与已注册能力，不导入场景或运行期控制器。
2. **校验与装配。** 加入 [BUILTIN_MAPS](../src/maps/index.ts)，由[注册表](../src/explore/registry.ts)收录。以 `new DataMapScene(def.sceneKey, def)` 装配。为新包显式断言 `validateExploreMapDef(def, { dataMapRuntime: true }).ok` 并输出 `errors`；[默认严格模式](../src/explore/validate-map-def.ts)只认模板场景键。同步扩充内置图名单测试，不删旧断言。校验通过仍要实测运行时。
3. **新能力。** 先查 [builtin](../src/explore/features/builtin.ts) 和宿主实际调用。缺能力时在 `src/explore/features/<id>/` 实现 `ExploreFeature` 的 `id / parseConfig / create`，注册入 `FEATURE_CATALOG`，补合法、非法配置及运行、销毁测试。公共层不出现具体地图名；能力不按 `mapId`、`sceneKey` 分支，不反向导入场景或地图包。需扩宿主接口时先明确复用方案。

| 容易误判的配置 | 当前 `DataMapScene` 如何执行 |
| --- | --- |
| 任务与追踪 | `guide.stages` 按数组首个命中，卷宗把前序项视为已完成；并行支线须核对两种顺序下的卷宗，不能当作线性步骤。优先用已声明的命名点，未解析的演员目标会退回出生格。复用[任务追踪](../src/story/quests.ts)，不要另算一套箭头。 |
| 交互与触发 | `pickAction` 先看可用、可见和距离，`priority` **小者优先**，同值取近；[TriggerEngine](../src/explore/triggers.ts) 相反，**大者优先**，同值按表序。交互必须能解析到 `at`、`point` 或 `tile`，否则不出按钮。例如现有 [lion-rotation](../src/explore/features/puzzles/lion-rotation.ts) 提供旋转逻辑，但动作还需绑定位置。 |
| 剧本与时机 | 只用 `cue* → line*`，不得插 `waitMs` 或在台词后放 cue。当前接线为 `flash-cut`、`world-burst`、`world-ring`。每个触发器至多一项 `play-script`；后续动作**不等对白结束**。如需等到演完，须补通用完成回调和跳过测试。 |
| 一次性标记 | 触发器启动剧本失败不记 `once`，但 `story-interact` 的 `once` 是先记 `done` 再尝试播放。`playScript` 不根据 `ScriptDef.once` 自动防重。必经剧情要专测启动失败后能否再试，不能把这三处当成同一种保证。 |
| 宝箱与出口 | `chests` 能力只配一次，提供实体 `ChestDef { id, at, chips, label? }`；可省 `chestIds`，若填必须逐项同序。开箱走 [openFieldChest](../src/rpg/chest-open.ts)。[exit-gate](../src/explore/features/puzzles/exit-gate.ts) 只记完成，`teleport` 只在本图移位，都不等于跨图。 |
| 房间与画面 | `buildDataMapRoom` 只在基础房间上装配巡逻；机关改了状态不代表碰撞格也会变。基类计算 `visible/explored`，通用场景尚未装配宫苑白雾。地形块可用，动态门桥、高级立物和水景要核对实际绘制、碰撞刷新与存档还原。 |
| 敌人与战斗 | 基础巡逻可用，伪装、重刷、让路尚需适配。`battle` 请求缺战斗模块解析，`enterBattleScene` 会拒绝；`ending-card` 只告警。先补通用接线并走真实链路，不能拿注册成功当完工。 |

**正式发布前还要接通以下入口。** 模板借用御膳房的检查点和存档模块，不能照抄。

- **场景与资源**：[场景键及内容列表](../src/app/scene-keys.ts) → [主入口](../src/main.ts) → [模块与 requires](../src/app/modules.ts) → [舞台目录](../src/dev/stage-catalog.ts)。同步[资源键](../src/assets/keys.ts)、[资源包](../src/assets/bundles.ts)、[场景音乐](../src/audio/bgm-tracks.ts)和预览依赖。场景禁 `this.load.*`；新素材按[流水线](ASSET-PIPELINE.md)自检并登[来源](ASSET-CREDITS.md)。
- **进度与切场**：[检查点与继续游戏](../src/app/progress.ts)、[存档模块](../src/app/save/schema.ts)、[允许保存的阶段](../src/app/save/save-availability.ts)、[读档路由](../src/app/save/restore-plan.ts)成组登记。前后图分别接进入和返回，正式切场走 [enterModule](../src/app/director.ts)，预览走 [launchStage](STAGE-PREVIEW.md)。处理 `busy` 和加载异常，恢复可重试状态；加载遮罩留到新场景首帧。
- **状态与生命周期**：[地图快照](../src/explore/state.ts)只写 `run.maps[mapId]`，进度、掉落和战后返场使用同一份最新 `RunState`，不让旧快照盖回战果。`commitStateNow()` 失败不清脏标、不报成功，保存槽先确认提交。预览不写正式档。[ExploreScene](../src/explore/explore-scene.ts) 实例会复用，重进复位临时锁；`SHUTDOWN` 清定时器、监听、镜头、特效与能力实例。

## 5. 验收清单

**先跑自动护栏。** 下列命令在仓库根目录执行；新增地图还要运行自己的测试。改素材先 `pnpm assets:scan`，改生命周期或读档另跑 `pnpm smoke:lifecycle`。

```bash
pnpm test test/explore- test/review-20270102-datamap.test.ts
pnpm test test/kitchen-airwall.test.ts test/cining-map.test.ts test/kunning-map.test.ts test/kunning-guidance-no-spoilers.test.ts
pnpm explore:template:smoke
pnpm check
```

浏览器冒烟需要 `playwright-core` 和 Chromium，必要时指定 `PLAYWRIGHT_CORE`、`CHROME_PATH`。[模板冒烟](../tools/explore-template-smoke.mjs)会动态注册、定位和重启，只能证明通用装配，不证明新图的正式入口、读档路由或通关。

- [ ] **预览定位**：`pnpm dev` 后用 `?stage=scene.ch01.<id>&phase=explore&hud=0`，替换为实际登记的舞台和阶段。`hud=0` 只关调试层。参考 `kitchen`、`cining`、`kunning`；御膳房可加 `debug=1` 对拍碰撞，其他图按实际调试能力叠格或查坐标与脚盒。关掉调试，检验正常雾下能否认路。预览前后对比正式存档与进度。
- [ ] **分段复验**：入口、岔路、关键门、线索点、机关、回程各固定机位。对拍未见／已探／当前、门关／门开、未知／已知；同步记玩家格、朝向、当前目标、交互对象和状态位。实走绕路、逆序、错过窗口、贴墙潜行、被逐、战败、再遇敌、跳过、减动效和读档；重复领取、越门、重播均应被拦住。
- [ ] **设备与画面**：主看 390×844，再验竖屏宽 360／394／430／788 和横屏 1200×648，覆盖触屏、高 DPR 和视口变化。量 canvas 边界，对照 `planViewport` 排除异常黑边，摇杆、按钮和文字不越界；检查低端纹理上限、地形接缝和控制台 0 error。动态反馈留连续帧，不用静帧证明时序。
- [ ] **无辅助正式通关**：从上一图正常进，不传送、不改状态，走到出口并验证实际去向；另走折返、标题继续、保存后重载。核对扣血、奖励、身份、门态、任务与雾；确认有路可退、有操作权、不会重复发奖。和预览、分段结果分开报告。
- [ ] **交付与迭代**：记录版本、路线、命令、结果与未覆盖项。原始证据留在 `.evidence/docs/screenshots/<主题>/`，只将正文引用的成品图放进 `docs/images/`。若新图推翻了旧方法，随本轮修改本文并补能拦住回归的测试；文档增改同步[总索引](INDEX.md)。
