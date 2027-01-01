# 开发约定（给后续 AI / 协作者）

## 0. 当前阶段

**本版本 0.1.152（versionCode 153，2027-01-01 两宫补景轮）**：用户「慈宁宫和坤宁宫地图有些空旷，尤其是花坛……」→ 拍板四项并落地（逐点邮件 ①–④ + 总汇报）：①花坛加密：坤宁 10 花圃 19→56 株 + 床面碎花/落瓣/苔；慈宁 64→106 株（牡丹 63→91、玉簪 1→7、低矮花丛 8）+ 床面装饰；②空场补立物：坤宁 +35 件（花缸 +12/石凳 +9/宫灯 +6/圆石桌 3/铜缸 2/石笋 3；立物 75→147，可走 2390→2355，探针 87→159）；慈宁 +40 件（石凳 14/花缸 14/圆石桌 3/铜缸 2/石灯 +4/石笋 3；立物 84→166，可走 1565→1525）；③新立物 5 种（游戏素材大师 image，6 张计费：stone-table v2 圆石桌+单柱须弥座 144×108、bronze-vat 156×156、flower-cluster-pink 128×100、flower-cluster-iris 116×92、stone-spire 92×136，两图共用 ch01.cining bundle；`KUNNING_STANDEE_OUTLINE.skipNames` 补 peony-pink 与两种花丛）；④动态氛围：`FieldGarden.critters`（每图 6 蝴蝶+4 蜜蜂，纯 Graphics，确定性、视口裁剪、reduced 跳过、坤宁 fogReveal）、慈宁石灯复用坤宁同款呼吸光晕（`src/world/lantern-halo.ts`；8→12 座）。`pnpm check` 全绿（365 文件 / 3987 用例 + vendor 281/314/426/404 + assets 528 key + pass-grid）；实机真 Chromium 390×844 DPR2 前后对比 54 张 + 特写 19 张 + FX 20 帧，console 0、不写档（`.evidence/map-fill-20270101/`、`.evidence/standees-20270101/`）。详见 `docs/KUNNING-IMPLEMENTATION.md` §25、`docs/CINING-IMPLEMENTATION.md` 末节、`docs/ASSET-CREDITS.md` §63。

**2027-01-01 代码审查与优化轮（基于 0.1.151，未发版）**：四路审查（探索热路径/生命周期/战斗与 UI 每帧/代码质量）+ 真 Chromium A/B。落地六项：①`src/render/layers.ts` 新增 `setDepthIfChanged()`，7 个 Actor 的逐帧 `setDepth` 只在 depth 变化时写（Phaser 的 depth setter 无条件 queueDepthSort；坤宁宫 idle depthSort 入队 731→58 次/2s、耗时 25.8→2.3ms，move 19.7→2.1ms；`sortByDepth`+`StableSort` 从 0.60%+0.34% 降到 0.07%+0.06%）；②`FieldGarden` 的 overhead 1×1 裁块改用 `scene.make.image({add:false})` 创建、雾态揭示才 `addToDisplayList()`、不可见移出（坤宁宫显示列表 3206→253、慈宁宫 1911→261；行走揭示同步增长，`debug().overheadInDisplayList` 可验；冻结帧 A/B 截图逐像素 0 差异）；③`CiningFog.collectFresh` 增加 `explored.size===recorded.size` O(1) 快路径；④`attack-button-fx` 按 drawKey 跳过相同输入帧的重画（reduced/静止不再逐帧重绘）；⑤生命周期：portrait 渐隐贴图引用计数 + destroy 释放、`cutscene-video` 6s `stallTimer` 清理、`audioDirector` SHUTDOWN 置空 scene、`cining-sound` `bedStopTimers` 清理；⑥正确性：kunning/cining carry 走 `normalizeRunState`、撤退结算 HP 只按 id 匹配、`KUNNING_JIANGFEI_RUN_TIMING` + `kunningCueTiming()` 单一真值。护栏新增 `test/code-review-20270101.test.ts`（7 条）+ `test/field-garden.test.ts` 1 条；`pnpm check` 全绿（364 文件 / 3969 用例 + vendor 281/314/426/404 + assets pass）。详见 `docs/OPTIMIZATION-2027-01-01-REVIEW.md`。未发版（不改版本号、不打 APK）。

**本版本 0.1.150（versionCode 151，2027-01-01 坤宁宫台词/蒋妃出门步行/让路跪迎气泡发版）**：邮件 uid=295–297 三封。①295 台词：`src/story/ch01-kunning.ts` 偷听末句「憋什么大招」→「搞什么名堂」；第 2 份废稿彩蛋改为「草稿：昨夜梦见与你同游御花园，朕写了两句诗：风光无限好，只是近黄……不对……」+ 周全「老郑，不怕李商隐找你算账啊……而且这诗能这么用吗？」。②296 表演：删除 4-B 旧两段式出场（`advanceJiangfeiRunStageB` 瞬移 `meet.y - tile*2.2`），新增纯逻辑 `src/world/kunning-jiangfei-walk.ts`（正殿内门门口台阶 `innerGate + 52px` → 可站格 4 邻 BFS 沿御道 + 8px 全脚盒 string-pull → `pickJiangfeiMeetPoint` 落点；`KUNNING_CUE_TIMING[jiangfeiRun]={holdMs:4800,reducedHoldMs:350}` 原 1450/350）；`KunningSceneCore` 每帧推进步行动线并交给 `KunningJiangfeiBody` 八向行走/gait 驱动，镜头门口定格→跟拍→尾段同框，停稳面向玩家后才出 `fountainSolved-2`；快进/跳过/重进幂等，reduced 直接落位。护栏 `test/kunning-jiangfei-walkin.test.ts`（15 条），真机 26/26（515 帧最大帧位移 12.8px）。③297 让路：删除「躬身让路/停步让路」全部文字机制（`mark/ensureMarks/positionMark`、`markText/guardMarkText`）；新增 `yield.ts` 纯逻辑（近 3.0 格 / 远 4.5 格滞回 / 160ms 淡入淡出 / 确定性敬语池 + `yieldFaceRad`）+ `src/ui/yield-bubble.ts` 白底深描边漫画气泡 + `CiningEnemyActor.setKneeling(on, faceRad)` 八向跪迎静帧 `KUNNING_KNEEL_CAST`（16 张 224×400 PNG，游戏素材大师 image `imycg7wuh104ddc`/`imycg7wuq6cde1d` → sprite `pmycgat59be4e92`/`pmycgat5j991f28`）；覆盖 13 巡逻 + 2 偏门哨兵，跪迎时每帧面向蒋妃（`kneelFacingKey` 按朝向取 kneel 贴图），走远/退出形态清空朝向恢复站立；冻结帧 `updateYieldPresentation` 只推进表现层。护栏 `test/kunning-yield-bubble-kneel.test.ts`（15 条），真机 30/30、旧字 0 命中。**追加反馈朝向修正**：转圈视频并非匀速，默认等间隔取帧把 left/right 配反（金吾卫背对蒋妃跪、太监正面重复）；改按 `assets-src/kunning/kneel/turn-map.json` 从 32 等分帧人工核对取帧重出 16 张（零新增计费）；**再追加反馈「太监修正之后和原来不是一样吗？」**：太监 turn.mp4 只朝屏幕右侧转再转回、32 帧无朝左帧（原 left=22 与 right=12 实际都朝右），改为太监左向三向（down_left/left/up_left）由对应朝右帧（10/12/14）水平镜像（mirror:true+mirrorOf，importer `rgba[:, ::-1, :]`，manifest 记 mirrored/mirrorOf），金吾卫为完整双向转圈 8 真帧不动；测试锁（帧号+镜像）组合唯一、金吾卫 8 真帧、太监左向必须镜像自右向。同时补上跪迎面向蒋妃（`yieldFaceRad` + `setKneeling(on, faceRad)` + `kneelFacingKey`），真机复验左侧金吾卫 downRight、右侧 downLeft、太监 left（镜像后朝左）、巡逻金吾卫 down 均正对蒋妃，console 0、不写档。`pnpm check` 全绿（363 文件 / 3961 用例 + vendor 281/314/426/404 + assets 521 key）。详见 `docs/KUNNING-IMPLEMENTATION.md` §24、`docs/ASSET-CREDITS.md` §62、`docs/RESOURCE-SPEC.md` 末节、规则 41p。

**上一版本 0.1.149（versionCode 150，2027-01-01 金吾卫背刺进战统一发版）**：用户「统一吧，金吾卫背刺进战。」——坤宁宫群攻策略此前已是「金吾卫背刺进战（我方先手），仅太监·幻影背刺秒杀得伪装」，慈宁宫单挑策略则把金吾卫也按普通背刺秒杀 + 10 秒伪装。修复：`src/map/core/stealth.ts` 新增唯一真值 `backstabEntersBattle(kind)`（`kind === 'guard'`）；`FieldEnemies.attack()` 单挑分支改为 `backstab && !backstabEntersBattle(kind)` 才走 `finishBackstabLive`（软目标背刺秒杀），否则（含金吾卫背刺）构造战斗请求 `initiative: 'party'`（我方先手）、`chase` 只认原追击原因，`keyHolder`/`clearedIds` 不变（持钥金吾卫战胜直接登记双齿铜钥）；坤宁宫 `attackWithGroupPolicy` 与 `kunningBackstabGivesDisguise` 共用同一真值。护栏 `test/backstab-guard-battle.test.ts`（3 条）、`test/cining-enemies-wiring.test.ts` 同步；`pnpm check` 全绿（361 文件 / 3931 用例 + vendor 281/314/426/404 + assets 505 key）；真 Chromium 390×844 DPR2 预览复验 15/15（`.evidence/backstab-guard-battle/`）：慈宁宫跟踪金吾卫背后 1.0 格点「偷袭」→ 进战 `cining.initiative='party'`、`kinds=['guard']`、`chase=false`；持钥金吾卫 `keyHolder=true`、`clearedIds=['key']`；太监·幻影对照仍不进战、`disguise='south'`、`cleared` 含 south；坤宁宫金吾卫回归同样 `party`；console 0。详见 `docs/DESIGN-CH01-EXPLORE.md` §16.3。提交 `5c96383` 已 push origin/main；已 bump `0.1.149`（`versionCode 150`），`pnpm android:release:both` 双版签名包构建并通过 `verify-app-icon.py` 双版校验，上传坚果云 `刺客大战矿工/`（`刺客大战矿工-Android-v0.1.149-20270101-1104-金吾卫背刺进战-{发布版,金手指版}.apk`，各 112.5 MB），旧 `0.1.148` 两版已清理。

**上一版本 0.1.148（versionCode 149，2027-01-01 加载页进度条渐进动效发版）**：加载页（`LoaderScene`）进度条改为渐进动效：`LoadState` 新增 `nextProgress` / `milestoneSeq`，`AssetService` 用纯类 `MilestoneQueue` 按队列游标维护下一里程碑；新增纯数值模型 `src/resource/progress-motion.ts`（渐近函数 `age/(age+900ms)`，任意有限时间只无限接近下一里程碑、绝不提前抵达；任务完成瞬间不硬跳，180ms ease-out 快速越过旧里程碑；ready 快速涨到 100%；批内单调，reduced 直显真实进度，error 冻结真实进度，loading 百分比封顶 99%）。护栏 `test/progress-motion.test.ts`、`test/resource-plan.test.ts`（`MilestoneQueue`）、`test/loader-progress-motion.test.ts`；`pnpm check` 全绿（360 文件 / 3928 用例 + vendor 281/314/426/404 + assets 505 key）；真 Chromium 390×844 DPR2 限速取证 24/24（`.evidence/loader-progress/`，长停顿 3.9s 内 0.168→0.932 且始终 < nextProgress，完成 ≤260ms 越过旧里程碑，ready 后 143–185ms 到 100%，reduced 直显、console 0）。详见 `docs/RESOURCE-SPEC.md` §4.1。已 bump `0.1.148`（`versionCode 149`），`pnpm android:release:both` 双版签名包构建并通过 `verify-app-icon.py` 双版校验，上传坚果云 `刺客大战矿工/`（`刺客大战矿工-Android-v0.1.148-20270101-1043-加载页进度条渐进-{发布版,金手指版}.apk`，各 112.5 MB），旧 `0.1.147` 两版已清理。

**上一版本 0.1.147（versionCode 148，2027-01-01 坤宁宫全剧本台词文案润色发版）**：按用户批准方案润色坤宁宫全部玩家可见文案（`0174346`）：`src/story/ch01-kunning.ts` 16 段主剧本（修正 `opening-1` 养心殿指路与 `escapeReturn-1` 御厨逻辑两处前文穿帮、消除 3-C `clueFound` 与 4-A `fountainIntro` 说明书复读、精修周全/蒋妃/配角口吻与 4-B/5-B/6-A 戏剧节奏）、5 组废稿彩蛋、门禁前拦截句、`src/story/kunning-text.ts` 引导目标与短通知、`src/battle/data/kunning-battle.ts` 战斗短文案（消灭旧词「泉池」）；`test/dialogue-linebreak.test.ts` 将废稿彩蛋与门禁拦截句纳入普通 34px + 大字 40px 双模式无 `<5` 字短尾孤行校验；`pnpm check` 全绿（358 文件 / 3910 用例 + vendor 281/314/426/404 + assets 505 key）。详见 `docs/KUNNING-IMPLEMENTATION.md` §23。已 bump `0.1.147`（`versionCode 148`），`pnpm android:release:both` 双版签名包构建并通过签名与图标校验（`verify-app-icon.py` 双版全过），上传坚果云 `刺客大战矿工/`（`刺客大战矿工-Android-v0.1.147-20270101-1014-坤宁宫台词润色-{发布版,金手指版}.apk`，各 112.5 MB），旧 `0.1.146` 两版已清理。

**本版本 0.1.146（versionCode 147，2027-01-01 跟踪中按偷袭仍进战斗修复）**：用户「为什么跟踪状态下点偷袭还是会进入战斗？」根因：`ExploreScene.attack()` 先 `cancelTracking('attack')` 再走原 `performAttack()`；跟踪开启后自动跟随尚未走到 1.2 格背刺圈内（途中 1.2–2.2 格）时，`resolveEngagement()` 按普通「主动攻击」结算（`proactive`）直接进战；另外 `isTrackableEnemy` 把 `return` 当成可跟踪，而背刺唯一真值 `canBackstab()` 只允许 `patrol`/`suspicious`，回到岗的怪跟到背后按攻击同样进战。修复：①`src/map/core/tracking.ts` 新增 `canBackstabTracked()`（复用 `canBackstab()` 全部条件：背后 120°、≤1.2 格、`patrol`/`suspicious` 且 alert < 0.6）与 `TRACK_ATTACK_NOT_READY_NOTICE`；`isTrackableEnemy` 去掉 `return`（与 `canBackstab` 门槛同源）；②`ExploreScene.attack()`：跟踪中按攻击键**只出跟踪目标的背刺**——`canBackstabTracked` 不成立时只提示「还差半步——贴到背后再动手。」、不出手不进战斗、保持跟踪继续跟随；成立时先 `performAttack()` 再 `cancelTracking('attack')`；非跟踪路径不变；③跟踪目标同步 `ExploreScene.syncTrackFocus()` → `ExploreEnemyHudView.setTrackTarget(id|null)`：`FieldEnemies.trackFocusId`（`resolveTarget()` 优先它，须在 `ATTACK_RANGE_TILES` 内）与御膳房 `KitchenSceneCore.trackFocusId`（`findAttackTarget()` 优先它），HUD 攻击锁定/反馈与按攻击结算都落在跟踪目标上，不被旁边更近的敌人抢走。护栏 `test/tracking.test.ts`（14 条，新增 `canBackstabTracked` 与 `return` 不可跟踪）、`test/explore-tracking-wiring.test.ts`（13 条，新增攻击闸门与目标同步断言）。真 Chromium 390×844 DPR2 预览复验（`.evidence/track-attack-fix/`）：跟踪途中 1.52 格点攻击 → 不进战斗、提示、跟踪保持并走到 1.0 格后按钮变「偷袭」→ 点按背刺成功（变身 `guard.east`、`pendingBattle=false`、敌人从 live 移除）；未跟踪时 1.9 格正面侧按攻击仍正常进战（对照）。详见 `docs/DESIGN-CH01-EXPLORE.md` §16.3。已 bump 0.1.146（versionCode 147），`pnpm android:release:both` 双版签名包构建并上传坚果云 `刺客大战矿工/`（`刺客大战矿工-Android-v0.1.146-20270101-0742-跟踪偷袭修复-{发布版,金手指版}.apk`），旧 0.1.145 两版已清理。

**本版本 0.1.145（versionCode 146，2027-01-01 全面性能优化轮）**：在不改玩法/数值/剧情/存档前提下，按真 Chromium+CDP 采样定位并完成六项优化（每项独立 commit+push+邮件汇报 kuangthree@qq.com）：①`38a236b` 新增 `src/render/graphics-bake.ts`，静态机关 Graphics（四狮水槽/门框/双闩槽/坤宁宫门框+导水槽）烘焙为 CanvasTexture+Image，消除每帧重复三角化（慈宁宫 idle Phaser 占比 20.51%→16.24%）；②`806db62` 石狮喷水弧改连续 strokePath + 两端圆帽（指令 1506→741）；③`07db5a7` 白雾 4×4 分块按脏块重画上传 + 探索遮罩改离屏 canvas（上传像素 −74%，单次更新 6.3→4.8ms，增量与全量逐像素 0 差异）；④`3e703d2` `FieldEnemies.revealFor` 与 `KunningPuzzles.gateNearAndSeen` 视线缓存（revealFor −50%，drawBarrier 22→10µs）；⑤`e02f2d2` 摇杆底座/帽按模式烘焙贴图（0.45ms/帧→0）；⑥`1c60442` FieldGarden 水纹/落瓣视口裁剪 + 小椭圆细分数 32→16/12/10（水纹 −47%、落瓣 −54~63%）。最终 profile：慈宁宫 idle 20.51%→11.1%、move 21.66%→12.39%，坤宁宫 move 14.67%→10.29%。护栏新增 4 个测试文件并同步旧断言；`pnpm check` 全绿（358 文件 3908 用例 + vendor 281/314/426/404 + assets pass）；证据 `.evidence/perf-20270101/`。详见 `docs/OPTIMIZATION-2027-01-01.md`。

**本版本 0.1.144（versionCode 145，2026-12-31 蒋妃行走头顶水平裁切修复）**：用户「为啥这个蒋妃八方向行走素材里，头上都被水平切了一点？」根因：`tools/kunning-assets/build_walk_sheets.py` `compose_cells()` 的 scale-trend 临时画布把脚底基线写死 `py = 600 + shift_y - size_h`；新版源人物在 WORK 768 宽下 bbox 高 >600，`py<0` 被 `alpha_composite` 静默裁掉头顶，随后又把被裁后的高度当完整身高缩到 371，所以每帧头顶落同一水平线（旧 v1 人物略矮未触发）。修复：按最高帧动态建画布（headroom/footroom 各 128px，`baseline_y = max_h + 128`），px/py 越界直接抛 `RuntimeError` 不再静默裁切；新增 `topRowOpaque`（最顶行 alpha>60 像素数）QA 护栏 `topNotFlatCutLe32`（正常 8–27px，静态立绘 9–16px，裁切 bug 45–82px）。用现有原视频重抽 8 向（无新增 AI 计费、无新视频）；真实结果 `topRowOpaqueMax`：down 21 / down_left 18 / down_right 27 / left 16 / right 24 / up 22 / up_left 20 / up_right 21；`check_jiangfei_walk.py` 8 向 `qaPass` 全 true、`allPass` true（`up` 的 `lowerAreaRange` 因修复后人物缩放一致为 556，阈值 600→500；`lowerMotion` 0.0308–0.041 仍 ≥ 旧版 75%）；manifest walk 段与 catalog.gen.json 已同步新 sha256/bytes（8 个共 3,557,318 B）；真 Chromium 390×844 DPR2 实机 8 向行走复验与直播 GIF/对照板已重生成。证据 `.evidence/jiangfei-walk/topcut/`（`topcut-before-after-board.jpg`、`staging-report.json`、`staging-quality.json`、`topcut-v2-vs-fixed.json`）+ `.evidence/jiangfei-walk/`。详见 `docs/KUNNING-IMPLEMENTATION.md` §22、`docs/ASSET-CREDITS.md` §61。

**2026-12-31 任务（用户对话）· 蒋妃八方向行走素材重生成（端正步态 v2，0.1.143 草稿，未发版）**：用户「蒋妃现在走路摇头晃脑的不好，请重新生成八方向素材，走路姿势要端正。」用游戏素材大师 sprite 项目 `pmy8qfxxe036485`（auto 审核）逐向重生成 8 段行走视频（`runVideos({regenerate:true})`，269.8s，8/8 ready），`tools/kunning-assets/build_walk_sheets.py`（`--mirror-map "up_right=up_left"`）重抽 18 帧并覆盖 `public/assets/img/character/kunning/jiangfei/walk_*.webp`（8 个，4032×400 / 18×224×400 / q92，共 3,540,850 B；原 Q 版画风/服装/站姿/`KUNNING_WALK_FRAME` 不变）。7 向直接采用新视频，`up_right` 因整段漂成朝右正侧脸未采用，改为新 `up_left` 逐帧水平镜像（与静态 `jiangfei_up_right.png` 同源，manifest fallback 已登记）；提示词锁定「抬头挺胸、头部端正稳定、不摇头晃脑/不点头/不歪头，原地稳健行走、双腿交替迈步」。量化（`tools/kunning-assets/check_jiangfei_walk.py`，新旧对比）：8 向头部横向摆动极差 5.62–15.26px → 1.12–2.07px（降 70–92%）、std 1.84–5.44 → 0.29–0.55px（降 75–95%）、头顶起伏 5–8 → 0–2px；下肢轮廓运动量 ≥ 旧版 82%（0.0306–0.0416），循环接缝全 ≤0.41、无绿边、无贴边。护栏 `test/kunning-jiangfei-walk.test.ts`（3 条）；`pnpm check` 全绿（354 文件 / 3893 用例，vendor 281/314/426/404，assets 505 key）；真 Chromium 390×844 DPR2 坤宁宫 `?stage=scene.ch01.kunning&phase=form` [32,55] 真实方向键 8 向行走 38/38 通过、console 0、预览不写存档。证据 `.evidence/jiangfei-walk/`（`walk-old-vs-new-8dir.gif`、`live/live-walk-8dir.gif`、`board-old-vs-new-*.jpg`、`live/live-board-full-walk-390x844.jpg`、`doc-summary.md`）。raw mp4（约 180MB）留本机 `assets-src/kunning/jiangfei/raw/`（已 gitignore 不入库）。详见 `docs/ASSET-CREDITS.md` §61、`docs/KUNNING-IMPLEMENTATION.md` §22。

**2026-12-31 邮件 uid=294 · 《小皇帝的心事》战斗重制（0.1.143 草稿，未发版）**：用户「《小皇帝的心事》应该是战斗曲，但是没有战斗的节奏感，请重新生成。」蒋妃 Boss 曲 `ch01KunningBoss`（key `audio.bgm.ch01_kunning_boss`，路径/曲名不变）用 game_material 音乐模块重制：Suno `chirp-v6` custom instrumental，job `amybk5u1tded51b`、generation `gmybk5wij406239`，两首候选中选 B `song-df334cab-d474-4dd1-8737-2ca64eee4c99`；方向由旧 v1「104 BPM / 3/4 圆舞曲」改为 **152 BPM / 4/4 古风 Boss 战斗曲**（大鼓/堂鼓/战鼓+电子鼓点、低音合成器/ostinato bass、紧张弦乐/琵琶轮指/古筝扫弦 riff、唢呐/铜管/笛子号角主题；保留小皇帝主题宫廷五声骨架与俏皮机灵气质，蓄势→爆发→循环收尾；negative_tags 显式排除 vocals/choir/spoken word/slow/waltz/romantic ballad/soft/ambient drone/sad/calm/lo-fi）；`duration=115`、`style_weight=0.85`、`weirdness_constraint=0.25`、`is_max_mode=true`。母带 `tools/kunning-assets/process_audio.py bgm`（`analyze_bgm.py` 为对比分析）：成品 `public/assets/audio/bgm/ch01_kunning_boss.mp3` **113.736s / 128kbps CBR / 48kHz 立体声 / −16.3 LUFS / LRA 4.2 / TP −4.1 dBFS / 1,820,025 B**，sha256 `ff3ac43e921fa1b2…`；客观对比旧→新：BPM 104.0→152.0、节拍自相关 0.601→0.707、低频鼓 30–150Hz 包络锁相 104.5→152.0 BPM（强度 0.296→0.616）、30–120Hz 能量 9.45%→24.94%、2k–6k 高频 0.52%→9.74%、onset 密度 3.05→4.29/s；旧圆舞曲源完整保留 `assets-src/audio/ch01_kunning_boss_source_v1_waltz{,_raw}.mp3/.m4a`，现行源 `ch01_kunning_boss_source.mp3` / `_raw.m4a` 为新版（源母带体积大，只留本机、已 gitignore 不入库；成品 MP3 入库）；`src/audio/bgm-tracks.ts` 注释更新、`pnpm assets:scan` 更新 catalog（bytes 1,820,025）、`test/battle-kunning-scene-wiring.test.ts` 补 BGM_TRACKS key/label/bundle url 断言；接线护栏不变（`battleEntryBgmId('battle.ch01.kunning.boss')==='ch01KunningBoss'`，其它 kunning 战 undefined）。真 Chromium 390×844 DPR2 预览证据与老/新试听、指标、对比图在 `.evidence/email/294/`（`boss-battle-390x844.png`、`report.json`、`old_boss.mp3`、`new_boss.mp3`、`analysis_final.json/.png`）。详见 `docs/AUDIO-BGM.md` §3.0.8、`docs/ASSET-CREDITS.md` §60、`docs/KUNNING-IMPLEMENTATION.md` §6.4/§7。

**2026-12-31 邮件 uid=293 · 帝心所钟代承动画（0.1.143 草稿，未发版）**：用户「改一下动画效果，攻击蒋妃时应该是周围的怪移动到周全攻击的方向上，抵挡伤害，而不是周全打歪。」根因：`src/scenes/battle-ch01-scene.ts` 的 `animateAttack` 被代承时把 `event.targetSlot`（实际承伤友方槽位）直接当冲刺目标，周全朝挡刀怪冲、视觉上像打歪。修复：新增纯几何 `src/battle/dixin-anim.ts`（`planDixinRedirectAnimation` + `DIXIN_INTERCEPT`：`playerStrike = meleeStrikePoint(玩家槽, 蒋妃槽)`、`intercept` 在「蒋妃→玩家刀位」连线 `gapRatio 0.5` / `minOffset 18` 处、朝向按蒋妃位置）；`animateAttack` 命中且未闪避时以 `unitById(event.redirectedFrom).slot`（蒋妃）算冲刺/朝向/刀刃起点，挡刀友方与玩家同拍起跑（先创建 tween、先落位）移到拦截点，命中点改用挡刀友方此刻 `headPoint`（护盾/光链/光爆/飘字/破绽/命中特效均落在挡刀怪）；新增 `animateRedirectTargetHp` 在挡刀怪头顶画临时血条（旧→新滚血后淡出），选中目标蒋妃的名牌血条不动；收势时玩家（或解离突刺留位）与挡刀友方各自 `returnToSlot`，用 `remaining` 计数汇合后才 `next()` 一次；`animateItemAttack` 同样按同一计划移入拦截点→命中→回位；`reduced` 下双方不位移、原地受击、同步回调照常收尾。护栏 `test/battle-kunning-dixin-anim.test.ts`（8 条：纯几何 + 场景接线）；真 Chromium 390×844 DPR2 `battle.ch01.kunning.boss&phase=mid` 预览证据 `.evidence/email/293/`：玩家冲刺终点 (464,758) 与蒋妃方向夹角 0°、偏差 0px；挡刀怪拦截点 (498,758) 到玩家→蒋妃攻击线距离 0px；蒋妃 HP 120→120、挡刀怪 38→30；`lastRedirect={from:'jiangfei',to:'eunuch-phantom#1'}`；reduced 零位移；console 0、不写存档。详见 `docs/KUNNING-IMPLEMENTATION.md` §21、`docs/DESIGN-BATTLE.md` §13。

**本版本 0.1.143（草稿，发版由队长统一 bump；2026-12-31 坤宁宫南门直接返回慈宁宫）**：邮件 uid=289「返回并不需要这个弹窗提示。」——坤宁宫南门 `[32,86]` 交互后的「返回慈宁宫？」二次确认弹窗移除。`src/world/kunning-scene-core.ts` 的 `leaveToCining()` 正式流程与预览统一：保留安全前置判断（ready/warping/expelling/pendingBattle/scriptPlaying）后直接调 `leaveToCiningNow()`，不再打开 `openKunningLeaveConfirm`；删除 `src/ui/kunning-leave-modal.ts` 及 `leaveModal` 字段/import/`onBack`/`resetMapEntryState`/`resetMapTransientState` 关闭清理死代码。结局卡「返回慈宁宫」按钮本就走 `leaveToCiningNow()`，同样不弹确认。护栏 `test/explore-ui-shared.test.ts`：断言 `kunning-leave-modal.ts` 不存在、`kunning-scene-core.ts` 不得再出现 `openKunningLeaveConfirm` / `leaveModal` / 「返回慈宁宫？」/「继续留在坤宁宫」，并锁 `leaveToCining` 正文保留安全判断后直接 `this.leaveToCiningNow()`（无 `this.preview` 分支）；实机 390×844 预览证据 `.evidence/email/289/`。详见 `docs/KUNNING-IMPLEMENTATION.md` §20.10、规则 41o。

**2026-12-31 邮件 uid=290 · Q 版主角行走帧整身配色校准（0.1.143 草稿，未发版）**：用户「主角在移动时，皮肤颜色有明显的变化（颜色变深）」+ 追加「主角行走的时候衣服也有些变色。」。根因是源素材本身：Q 版行走帧（普通 8 向×20 帧 3360×400 webp；潜行 8 向×8 帧 1920×400 png）皮肤与整套服饰/头发都比站立图暗、偏黄/偏紫：修复前普通 up 皮肤 G −19.4、down 裤子 −37.1、衬衫 −34.4、蓝领条 −34.1、白鞋 −31.5；运行时 `tint` 恒白、无叠色层。工具 `tools/calibrate-zhou-walk-skin.py`（可复现幂等，每个朝向以自身站立图为基准，不统一全局色号）：①皮肤沿用 CIELAB L 分位数 + 按亮度分 8 档 a/b 曲线匹配；②其余实心前景（alpha≥200）先整体 Lab 三通道 25 点分位数粗对齐，再按「头/上身/腿/脚 × 明/蓝/深色」10 个 cell 分别匹配站立图同区域（分位数曲线不重采样、不产生色阶断层）；③各 cell 与皮肤再做 RGB 均值对齐；④清理皮肤外缘 3px 绿幕溢色；⑤最后对成品解码回读，逐帧按 skin/hair/shirt/trim/pants/shoes 六区域做编码补偿（WebP 4:2:0）。alpha、半透明阴影像素、尺寸、格式、帧数不变；PNG 无损、webp 仍 q92 method=6（约 310–385KB）；原件备份 `assets-src/character/ch01/q/skin-tone/originals/`，`--apply` 永远从 originals 生成、二次运行字节一致，manifest v2 记录 originals/outputs sha256。`--check [--json]` 输出每朝向每帧 skin/hair/shirt/trim/pants/shoes（shoeAccent 诊断）均值与最大偏差；容差 皮肤整组 ≤2.5/单帧 ≤3.5，服饰头发整组 ≤2.5/单帧 ≤5.0。实测 16 向：皮肤单帧最大 22.09→0.62；衬衫 35.5→0.79；蓝领条 36.1→3.47；裤子 38.7→2.81；白鞋 33.8→0.66；头发 3.1→1.28；整组平均差 皮肤 ≤0.35、衬衫 ≤0.39、裤子 ≤1.16、鞋 ≤0.16、领条 ≤2.09。旧非 Q 版 `zhou_down/zhou_walk_*`（64×96 / 4×128）差 ≤2.6 且探索不用，未改。护栏 `test/zhou-walk-skin-tone.test.ts`（6 条：--check 全绿 + 格式/尺寸/帧数/alpha + 皮肤与服饰各区域容差 + 修复前确实偏色 + manifest sha256）；真 Chromium 390×844 DPR2 慈宁宫证据 `.evidence/email/290/`（before/after 全页 + `skin-tone-closeup-board.jpg`，站立 vs 行走衣服不再变色；report-after 14/14、console 0、预览不写存档）。详见 `docs/ASSET-CREDITS.md` §59、`docs/ART-STYLE.md` §10。

**2026-12-31 邮件 uid=291 · 已探索视野外白色半透明遮罩恢复可感知（0.1.143 草稿，未发版）**：用户「后面两个白天地图，自从上次改造之后，已探索的视野外地区的白色半透明遮罩几乎看不到了，这不好。需要让玩家能明白，他的身后是没有视野，可能出现敌人的。」+ 同日追加「『已探索但当前不在视野内』区域的白色半透明遮罩数值调到 0.4，现在还是不太明显」。慈宁宫（`Ch01CiningScene` → `CiningGarden`，内部同为 `FieldGarden`）与坤宁宫（`Ch01KunningScene` → `KunningGarden`，`kunning-scene-core.ts`）的白雾层都用 `src/world/cining-fog.ts` 的 `CiningFog`，唯一真值 `CINING_FOG.exploredAlpha` 从 **0.039 → 0.20 → 0.40**（最终按用户指定取 0.40；`unknownAlpha` 1 / 当前视野 0 不变；派生 `1 − exploredAlpha` = 0.60 同步到探索遮罩、羽化带、立物/红绸/石狮/overhead、树冠淡出（遮挡时 0.60×0.4=0.24）；通用石狮 fallback `lion-visual.ts` 的硬编码 0.961 改为 `1 − ciningFogAlpha('explored')`；宝箱 `FIELD_CHEST_EXPLORED_ALPHA` 0.55 保持独立不随雾变）。实测（真 Chromium 390×844 DPR2，截图前冻结帧采样：`cining` spot=12,17 向下走 9 格 / `kunning` spot=32,62 向下走 16 格，预览不写档、console 0）：同屏已探索视野外−视野内 ΔL* 0.039→0.20→0.40 为 −2.25/+3.50/+8.25（慈宁宫）、−0.19/+4.30/+7.38（坤宁宫）；ΔE76 为 2.26→3.69→8.58 / 1.33→5.31→10.08；同一批已探索格（31/36 格）0.039→0.40 提亮 RGB +[28.22,24.49,21.70]（ΔL* +9.61）/+[21.42,23.84,28.27]（ΔL* +8.85），0.20→0.40 提亮 RGB +[13.75,11.76,10.13]（ΔL* +4.58）/+[11.98,13.67,16.26]（ΔL* +5.04）；fog 画布 α 已探索 10→51→102/255，视野内 0、未知 255 不变。0.40 下走过地形与地标仍可辨认（已探索区亮度标准差 stdL 为可见区 0.73–1.27）。护栏 `test/cining-fog.test.ts`（新真值 0.40 + `1 − exploredAlpha = 0.60` + 禁 0.039/0.961 + `lion-visual` 派生护栏）、`test/cining-garden-reveal.test.ts`（0.40/0.60）、`test/ch01-cining-mail277.test.ts`、`test/ch01-cining-mail283.test.ts`、`test/cining-tree-occlusion.test.ts`（0.6/0.24）同步。证据 `.evidence/email/291/`（before 0.039 / prev020 0.20 / after 0.40 两图 390×844 截图 + 三列对照板 `board-before-after-390x844.jpg` + `stats-*.json`/`compare.json`）。详见 `docs/CINING-IMPLEMENTATION.md` §291。

**2026-12-31 邮件 uid=292 · 三张梦境地图新增「跟踪」操作（0.1.143 草稿，未发版）**：用户「在梦境地图中，新增“跟踪”操作。当距离怪一定范围内且在其背面，可点击“跟踪”。“跟踪”开启时，角色走到该怪身后，并始终和该怪保持可偷袭的距离。在跟踪过程中，依然可能被别的怪发现，并且跟踪目标转身时，跟踪会丢失，需要重新按。如果其转身后角色出现在其视野中，则直接被其发现（感叹号状态）。跟踪状态下可以取消跟踪。」实现：纯逻辑 `src/map/core/tracking.ts`（`TRACK_ACTIVATE_TILES=4`、`TRACK_FOLLOW_TILES=1.0`、`TRACK_LOSE_TILES=6`、`TRACK_SPEED=WALK_SPEED 250`、`TRACK_STUCK_CANCEL_MS=800`；背后 120°/cos≤−0.5 复用 `gradeAmbush`；`isTrackableEnemy` 只认存活可背刺的 patrol/return/suspicious(<0.6)；`enemySeesPlayerAt` 用原 `isAngleInCone`+`hasLineOfSight` 口径；`followPointCandidates` 正后方 1.0 格优先，被挡时在背后 ±55°、0.65–1.1 格内退让（全部 ≤1.2 格）；`TrackingPlanner` 4 邻 BFS+可站校验+按房间/脚盒缓存路径），HUD 唯一真值 `src/ui/tracking-action.ts`（`TRACK_ACTION_KEY='T'`、`TRACK_ACTION_WIDTH=232`、`trackingActionLabel/Visible`）。公共 `ExploreScene`：`syncTrack()` 每帧在 `syncHud()` 后收敛（硬暂停/世界忙/控制器不提供→取消；目标消失/超 6 格→取消；`!isBehindTarget`→`cancelTracking('turned')`，且 `enemySeesPlayerAt` 为真时 `forceDiscoverTrackTarget`；无目标时 `findTarget` 决定 `trackAvailable`）；`toggleTracking/onTrackAction`、`moveByTracking` 走原 `applyMovementGuard`+`player.moveTo`，卡死 800ms 自动取消；手动方向键/摇杆/观察手势、攻击/交互/潜行键/对话/战斗/被逐/传送/关停均取消；键盘 T 与 HUD 共用 toggle；`trackDebug()` 给验收读数。控制器：`FieldEnemies`（慈宁宫/坤宁宫/数据地图）新增 `trackEnemies/trackPlayerHidden/forceDiscoverTrackTarget`（`patrol.ts` 新 `PatrolUnit.discoverPlayer(target)`→直接 `chase`+`alert=1`+`lastSeen`，`provoke` 委托同一入口，不直接进战）；`KitchenSceneCore` 覆写同一组三 hook，仅 `phase==='explore'` 且非 hidden/disguised/stealthDisguised/encountering/ended/cardVisible/strikePlaying 时提供（跟随/应答等剧本幕不提供）。HUD：`explore-hud.ts` 与 `ch01-kitchen-hud.ts` 在操作盒上方加跟踪 Row（不占三键槽位、不动 `control-layout`；触屏「跟踪/取消跟踪」、桌面「[T] 跟踪/[T] 取消跟踪」）；四场景接入 `trackActive/trackAvailable/onTrack` 与 `track: trackDebug()`。护栏 `test/tracking.test.ts`（13 条）+ `test/explore-tracking-wiring.test.ts`（12 条）。验证：本次 `pnpm check` 全绿（vitest 3893 passed，含新增 25 条；vendor 281/314/426/404；assets 505 key；日志 `.evidence/email/292/check.log`）；真 Chromium 390×844 DPR2 触屏 53/53 断言通过（`.evidence/email/292/`：`verify-mail-292.mjs`、`report.json`、`01..14` 截图、`cining-follow-follow.gif`、`board-key-shots-390x844.jpg`）：慈宁宫巡逻跟随 100ms 采样 1.00–1.03 格全程背后、逐帧步速 ≤250px/s 无瞬移、取消后 520ms 位移 0；目标转 90° 仅丢失（仍 patrol/alert 0/按钮隐藏，绕新背后「跟踪」重现）；转 180° 入视野→立刻 `!`（chase/alert=1）并自然进战；跟踪中另一只怪照常 `?`→`!`→进战；坤宁宫 south.2 跟随 1.00–1.13 格、拐角自然转向→`turned` 仍 patrol；御膳房 phase=explore 跟随 1.00 格、phase=follow 不提供；360×800/390×844/394×852/430×932/788×1024 跟踪键在安全区、与三键+摇杆无重叠、console error 0；桌面 1280×800 `[T] 跟踪/[T] 取消跟踪` 按 T 正常。详见 `docs/DESIGN-CH01-EXPLORE.md` §16。

**上一版本 0.1.142（versionCode 143，2026-12-31 HUD 页眉文字颤动修复）**：用户问「为什么人物移动的时候，右上角『地图』两个字会微微颤动？」。根因：页眉文字（地图 / 菜单图标 / 地点 / 目标行）直接画在页眉衬底（墨色渐变，原 alpha 0.86→0）上，而衬底深度是 `LAYERS.fog + 1`(501)，被两层全图薄雾 TileSprite（`LAYERS.fog + CINING_MIST.nearDepthOffset`=501 与 `farDepthOffset`=501.6，随相机滚动并逐帧漂移）盖在上面；角色一走动，地砖与薄雾从笔画下面滑过，字形边缘抗锯齿像素每帧混入不同亮度，看起来就是「地图」在颤。修复：新增纯数值表 `src/ui/hud-scrim-plan.ts`（`HEADER_SCRIM_BLEED=120 / HEADER_SCRIM_SOLID=200 / HEADER_SCRIM_HEIGHT=300 / HEADER_SCRIM_STOPS` 与 `headerScrimAlphaAt()`）——页眉内容带 0..200 内 alpha 恒为 1（下面不再透出滚动像素），200 以下 100px 收渐变；`LAYERS` 新增 `headerScrim: 502`（高于全部世界雾/薄雾 500/501/501.6，低于角色 1000 与 questMarker 2600），`hud-kit.ts` 的 `addHeaderScrim` 改用 `LAYERS.headerScrim` 并 import 该数值表。护栏 `test/hud-header-scrim-solid.test.ts`（5 条：内容带不透明 / 单调收尾 / 深度序 / hud-kit 不再写死 `fog + 1`）。`pnpm check` 349 文件 / 3851 用例全绿。真 Chromium 实测（390×844 DPR 2.2 与 DPR 3；坤宁宫 & 慈宁宫）：移动期间「地图」文字区逐帧时间 std 由 5.2/5.4 降到 0.0（静态帧同样 0.0），console 0；证据 `.evidence/map-label-jitter/`（`top-move-*.png` 修复前 / `after-*-move-*.png` 修复后 / `verify-after.mjs`）。详见规则 41n 与 `docs/RENDER-LAYERS.md`。

**上一版本 0.1.141（versionCode 142，2026-12-31 坤宁宫绿篱花池）**：用户真机反馈「你让这玩意儿长地砖上是什么意思」——0.1.140 换上的正俯视绿篱直接坐在地砖 / 夯土上，像从砖缝里长出来。`tools/kunning_ground.py` 新增 `_draw_planter_beds()`，在 `paint_ground` 末尾（地面层之后、墙与屋面之前）给 8 丛 `hedge` 画汉白玉围边花池：外框比贴图左右各外扩 7 源 px、上 7、下 5，6 源 px 直角白石边 + 四角柱头石，池内深褐泥土带碎石点，底下压柔影；画法与 compose 的 `draw_square_tree_pits`（树池）同一套；压到墙格上的几像素由后面的宫墙自然盖掉。只画底图装饰：贴图 / 锚格 / ASCII `o` / 底座探针 87 / 审计 75 / 可走 2390 全部不变。`pnpm check` 348 文件 / 3846 用例全绿；真机复拍 console 0，证据 `.evidence/kunning-art-fix-20261231/after-planter/` 与 `planter-before-after.jpg`。详见 `docs/KUNNING-IMPLEMENTATION.md` §20.9。

**上一版本 0.1.140（versionCode 141，2026-12-31 坤宁宫绿篱返工）**：用户真机反馈「这个灌木是不是有些出戏」「而且灌木的角度也不太对」。①角度与压墙：坤宁宫不再沿用慈宁宫平视侧立的 `hedge-h.webp`（296×144 = 3 格宽、正立面 ~62%、比 2 格底座各宽半格，月门两侧 4 丛压到宫墙上），改用新生成的坤宁宫专属**正俯视绿篱** `standees/hedge.webp`（384×192 源图 / 显示 192×96 = 2×1 格，顶面 ~70%），资源 key `img.map.ch01.kunning.standee.hedge`（慈宁宫 `hedgeH` 未动）；`KunningProp` 新增可选 `offsetX`（只挪贴图与底座盒、不改锚格与 ASCII `o`），8 丛按底座两格中线给 ±48，compose 新增 `prop_anchor_x_src()`；探针不变（87 / 75 / 可走 2390）。②描边像贴纸：批次 C 的 1 源 px 深色描边落在细碎叶尖上变硬黑锯齿，`FieldGardenStandeeOutlineDef` 新增可选 `skipNames`，`KUNNING_STANDEE_OUTLINE` 跳过 `hedge / tree-bloom / tree-bare / peony / peony-white / hosta / reeds`，硬质器物保留描边。AI 真实计费 4 张（v1 两张俯角不足未采用，v2 采用 `img-01`）。`pnpm check` 348 文件 / 3846 用例全绿（vendor 281/314/426/404，assets 505 key）；真机复拍 console 0，证据 `.evidence/kunning-art-fix-20261231/after-hedge/` 与 `hedge-before-after.jpg`。详见 `docs/KUNNING-IMPLEMENTATION.md` §20.8、`docs/ASSET-CREDITS.md` §58。

**上一版本 0.1.139（versionCode 140，2026-12-31 坤宁宫地图美术修改轮）**：按 2026-12-31 邮件评审的 17 项问题全量实施（用户授权主会话自定 6 个拍板点，全程不动玩法/数值/剧本/存档/碰撞）。①可读性：月门洞内改透景（延续地面 + 门洞厚度软影）、院墙统一「瓦帽盖满墙顶 + 朱红墙身只在朝南一面 + 自由端望柱带柱头」、东南角 cols 59–60 rows 73–86 并入东外圈屋面、配殿/值房/外圈屋面加正脊吻兽/垂脊/两坡明暗/檐口瓦当封檐板并按块取色、瓦帽错位 bug 修（`h_band` 中心改取段内各列帽区间交集）、天沟压暗 + 排水石箅；②光影与地面：新增 `tools/kunning_ground.py`（compose 三个 `[HOOK-GROUND]` 钩子）——分区地面材质（前庭青白大石板 / 御路暖金大砖 / 南横街小条青砖 / 四巷夯土碎石落叶 / 海棠院石板花径落瓣，交界加牙石）、莲池岸影 + 池心加深 + 桥影 + 静态倒影、左上光源全局建筑投影（正殿檐 44 / 配殿 36 / 宫墙 20 设计 px；**投影唯一真值**，墙与屋面函数不再烘地面柔影）；③尺度与门廊：石狮底座 150→200 设计 px（狮身 ×4/3，碰撞仍 1 格，导水槽起点 0.72→1.13 格）、香炉 288×300→160×167、瑞鹤 224×304→120×163、花缸 272×248→160×146、立物统一 1 源 px 深色描边（`src/explore/features/garden/standee-outline.ts`，`FieldGardenDef.standeeOutline` 缺省关闭、仅坤宁宫开）、外门补常开双扇门 + 门枕石 + 门楼檐、内殿红毯描金 + 进深暗部 + 门槛、回廊檐下暗带 + 汉白玉压边石；④新增 AI 立物石凳 ×2（`[21,74]`/`[44,74]`）+ 八角井栏 ×1（`[52,80]`），立物 72 件/13 种 → **75 件/15 种**、底座探针 84→87、可走 2393→2390；白雾公共层不动。护栏：新增 `test/kunning-standee-outline.test.ts`（11 条）、`kunning-water-geometry` 12→16 条、`explore-map-packs` 立物数 72→75；`pnpm check` 348 文件 / 3845 用例全绿（vendor 281/314/426/404，assets 504 key）；真机 390×844 DPR2 去雾 28 点 + 实况 9 点 console 0。证据 `.evidence/kunning-art-fix-20261231/`（`overview-before-after.jpg`、`pair-key.jpg`、`pair-sheet-1..5.jpg`、`pair-live-1.jpg`）。详见 `docs/KUNNING-IMPLEMENTATION.md` §20。

**上一版本 0.1.138（versionCode 139，2026-12-31 坤宁宫门禁先行开场锁定）**：修 0.1.137「先探完宫内再去偏门」的未学先知（5-C 小白「此形态可通行养心殿偏门」、4-B 叫「蒋妃娘娘」、任务标题「见蒋妃」）。用户拍板：门禁前周全对宫内一切不感兴趣——不看纸片、不触发推进剧情的对话、遇阻就走。实现：纯函数 `kunningInteriorUnlocked(state)`（`kunning-guide-plan.ts`）——新档只在 `gateInterrogated`（1-C 守卫说出放行规则）或 `breakoutSeen`（2-A 撤退回想）后解锁；`gateWarned` / `edictRejectedSeen` 不算；旧档有任一宫内进度位视为已解锁（零迁移）。门禁前：`edictAction`/`innerGateAction`/纸堆 `read*` 返回 null 或加锁；`eavesdrop`/`4-A`/`4-B`/`pickAction` 四狮动作加 `isInteriorUnlocked()`；2-B 不播，改单句内心 `KUNNING_PREGATE_DEFLECT_LINES`「（门关得死死的，推不开。……算了，我要进的是养心殿，先去偏门看看。）」+ 轻提示 `KUNNING_NOTICES.preGateInnerGate`（4s 冷却）；`KunningPuzzles.barrierVisible` 加解锁谓词（门禁前只是关着的普通门，不显心防光膜）；`applyMovementGuard` 锁定时不震屏不报心防；1-B 后空手回来只给 `gateWarnRevisit` 轻提示不重播。护栏 `kunning-guidance-no-spoilers.test.ts`（+3 条）、`kunning-water-geometry.test.ts`（门禁前/后 barrierVisible）；`pnpm check` 347 文件 / 3830 用例全绿；真 Chromium 9 场景 console 0（`.evidence/kunning-pregate-lock/`）；双版 APK 已传坚果云（`刺客大战矿工-Android-v0.1.138-20261231-1130-坤宁宫门禁先行-{发布版,金手指版}.apk`，旧 0.1.137 已清），已邮件汇报。详见 `docs/KUNNING-IMPLEMENTATION.md` §19。

**上一版本 0.1.137（versionCode 138，2026-12-31 坤宁宫剧情流程重设计）**：知识驱动替代线性门控——`barrierSeen`/`eavesdropSeen`/`edictClue` 互不依赖，删 `KUNNING_SEQUENCE_HINTS`、`needEavesdropFirst`、`倾听墙内` 按键；偏门 1-B/1-C/1-D 改提前去偏门才触发的可选遭遇；HUD 目标/任务/箭头统一 `KUNNING_GUIDE_OBJECTIVES` → `KUNNING_GUIDE_STAGES`（11 分支，`find-clue` 无箭头）；新增 `gateWarned`/`edictRejectedSeen` 状态位；分区改名「西宫墙外巷」「东宫墙外巷」；剧本系统黄字瘦身到 0 条、5 段台词改写。护栏 `test/kunning-guidance-no-spoilers.test.ts`、重写 `test/kunning-guide-plan.test.ts`；证据 `.evidence/kunning-redesign-verify/`（8 场景、console 0）。详见 `docs/KUNNING-IMPLEMENTATION.md` §18。

**最新版本 0.1.136（versionCode 137，2026-12-31 探索地图 UI 统一）**：用户截图指出坤宁宫与别的地图不一致（对话框不贴边、善变头顶「太监 8s」多两字、任务卷宗空、宝箱金圈大小不同）。根因：Phase 0–4 重构为保持旧行为把历史差异做成了逐图样式开关（`dialogueLayout:'stacked'` / `menuHiddenInDialogue` / `disguiseTag:'伪装'`、`KunningEnemies.badge`、金圈覆写 `setSize(180,78)` 与 `effects+2`），且坤宁宫没覆写基类 `questViewsForState()`，`openQuests()` 前被重算成空。修复：删除全部样式开关，HUD 只传数据；对话框统一 `buildDialoguePanel` 贴底贴边、菜单常显、档签「善变」；善变电子屏统一 `DISGUISE_BADGE`（112×50/柔光/两位秒数/末 3 秒 `#ffd79a`）；金圈统一 `EXPLORE_HIGHLIGHT_RING`（180×78/2px/0.75/`effects+2`）；任务只走 `ExploreScene.syncQuests()/openQuests()` + `questViewsForState()`（`canOpenQuests` 唯一）；坤宁宫删 `syncHud/syncMarkersAndBar/syncExposureBar` 覆写，改 `attackHidden` 读数 + `sneakSuppressed()/extraOverlayOpen()` 钩子；警觉条在善变/让路形态全图收起。新增护栏 `test/explore-ui-consistency.test.ts`；`pnpm check` 全绿（346 文件 / 3814 用例，vendor 281/314/426/404）；390×844 DPR2 真浏览器证据 `.evidence/explore-ui-unify-20261231/`（对话框左右边距 0、坤宁/慈宁电子屏同为 `08`、任务卷宗进行中 1、三图金圈 180×78 / depth 3002、console 0）。提交 `0a26adf` 已 push origin/main；双版签名 APK 已上传坚果云 `刺客大战矿工/`（`刺客大战矿工-Android-v0.1.136-20261231-0740-探索UI统一-发布版.apk`、`…-金手指版.apk`），旧 0.1.135 两版已清理；已邮件 kuangthree@qq.com 汇报并附 4 张截图。详见 `docs/EXPLORE-ARCHITECTURE.md` §9 与规则 69。

**上一版本 0.1.135（versionCode 136，2026-12-30 慈宁宫/坤宁宫底图尺寸回归修复）**：用户真机截图指出慈宁宫底图大片消失。根因：`FieldGarden` 抽离后直接读取地图生成数据块的 `w/h`，但 `CINING_MAP_BLOCKS` 的 `w/h`=1152×864 是源贴图像素（48px/格），不是 96px 设计显示尺寸，导致 8 块慈宁宫底图只渲染一半、大片露成米色底；坤宁宫块 `w/h` 恰为设计尺寸未受影响。修复：新增纯函数 `gardenTerrainBlocksFromGrid(blocks, tileSize)`（`src/explore/features/garden/garden-types.ts`）按 `col/row/cols/rows × tileSize` 生成 `x/y/w/h` 设计像素块，慈宁/坤宁底图统一走它；护栏 `test/cining-garden.test.ts`（8 块覆盖 4608×6912 + 源码不得直传生成块）；真机回归截图 `.evidence/cining-terrain-fix-20261230/`（开场/池心/西花院，console 0）。`pnpm check` 全绿（345 文件 / 3803 用例）；双版 APK 签名校验通过并上传坚果云 `刺客大战矿工/`（`刺客大战矿工-Android-v0.1.135-20261230-2236-慈宁宫底图修复-发布版.apk`、`…-金手指版.apk`），旧 0.1.134 两版已清理。

**上一版本 0.1.134（versionCode 135，2026-12-30 探索地图框架复用重构 Phase 0–4 + 真机回归修复）**：按 `docs/PLAN-EXPLORE-FRAMEWORK.md` 完成通用 `ExploreScene` 基类 + 参数化 cues + TriggerEngine + 能力库（17 个 builtin feature）+ 三图数据包 `src/maps/ch01-*` + 数据驱动 `DataMapScene` + 零逻辑模板 `src/maps/_template` + 架构护栏（`test/explore-architecture.test.ts`、`test/explore-data-only-map.test.ts`）+ 文档 `docs/EXPLORE-ARCHITECTURE.md` 与规则 69；状态统一 `RunStateV1.maps`（不兼容旧档）。真机验收修复 3 个 Phase 3 迁移 P0：`eae13ec` 厨房 `ExploreScene.ctx` 未初始化（玩家不能移动/视野不更新）、`a8289d9` 草堆躲藏时 `worldBusy` 拦死键盘 K 背刺、`4ca6e87` `TimedResponseRuntime` 构造期捕获未注入的 `this.mvvm`（限时应答/看飞机弹窗崩）；均加回归护栏。`pnpm check` 全绿（345 文件 / 3802 用例）。真机真实输入已走通 标题→寝室→御膳房五幕→慈宁宫全流程→正式进入坤宁宫；坤宁宫六幕各环节由运行期探针/预览验证无迁移回归（Boss 正式 Lv1 数值打不穿为已知设计，不作流程验收口径）。坚果云 `刺客大战矿工/` 已上传返回 OK：`刺客大战矿工-Android-v0.1.134-20261230-2212-探索框架重构-发布版.apk`、`…-金手指版.apk`；旧 0.1.133 两版已清理。

**上一版本 0.1.133（versionCode 134，2026-12-30 坤宁宫地图点击卡死修复）**：`openMap` 曾把 `KUNNING_ZONES` 的格坐标再乘 `room.tileSize=96` 当分区矩形传给区域地图，`areaMapZoneSeen` 对 10 个分区做约 2 亿次 `tileKey` 查找，主线程卡死约 3.5s（手机更久/ANR）。修复：①分区唯一真值收回 `src/ui/kunning-map.ts` 的 `kunningAreaMapDrawSpec`（直接取 `KUNNING_ZONES` 的 `[c0,r0,c1,r1]` 闭区间格坐标），场景不再拼 zones；②公共 `drawAreaMap` 先用 `clampAreaMapZoneRect(rect, cols, rows)` 把矩形收敛到网格并丢弃完全图外矩形，错误坐标最多扫一遍整图；③护栏 `test/area-map.test.ts`（计数 Set 限 200k 次扫描）、`test/kunning-map.test.ts`（分区格坐标与网格范围）、`test/ch01-kunning-scene-wiring.test.ts`（场景不得再乘 tileSize）。详见 `docs/KUNNING-IMPLEMENTATION.md` §16。

**2026-12-30 坤宁宫门禁对话微光闪烁修复（未发版）**：用户反馈「变成太监期间在门禁对话，整个画面会一直疯狂闪烁」。根因：`gateInterrogate` 段首的 `disguise-flicker` 拍本意是「身上微光闪烁」，场景却在 `updateCueAnimations` 里每 260ms 调一次 `cameras.main.flash(70,190,235,255)` 闪整个相机，且对话期间一直不停止（约 4 次/秒全屏刷白）。修复：①微光只落在太监替身 `CiningDisguiseBody` 胸口柔光上（`addSoftGlow` + `setFlicker/pulseFlicker`，alpha 0.12–0.42 柔和呼吸、depth 在角色本体之下），`KunningEnemies.setDisguiseFlicker(on, dtMs)` 由场景在对话帧逐帧驱动；②`reduced` 动效熄灭微光，破伪装 / 跳过 / 对话收尾 / 重开立即关闭并随替身销毁；③护栏 `test/ch01-kunning-scene-wiring.test.ts` 禁止 `updateCueAnimations` 出现 `cameras.main.flash(` 并锁定本体微光与清理；实机证据 `.evidence/kunning-disguise-flicker/`（对话期间相机 flash 0 次、柔光 0.12↔0.42 呼吸、console 0）。详见 `docs/KUNNING-IMPLEMENTATION.md` §17。

**上一版本 0.1.132（versionCode 133，2026-12-30 坤宁宫 UX 全面排查后修复轮，详见规则 41m 与 `docs/KUNNING-IMPLEMENTATION.md` §15）**：六图审查团定位问题后分 6 个并行子包（公共 / 地图美术 / 水系门扇 / 时间线与差分 / 战斗三包 / 主会话总装）+ 6 批实机验证修复落地。硬契约更新速览（**覆盖 41l 中冲突的旧数字**）：①四狮正解改「相向朝池喷水入池」`KUNNING_LION_TARGET=[2,2,0,0]`、新初值 `[1,0,3,2]`、按压 `[1,2,1,2]`（旧向外喷 `[0,1,2,3]` 废除）；四狮常态喷水、非对齐洒岸不进池，去外圈石钵与长溢流管改贴岸短接水槽，狮座中性不剧透。②六幕引导单一真值 `src/map/core/kunning-guide-plan.ts` 的 `kunningGuidePlan`（HUD 目标/任务/追踪同源），软顺序门控沿用慈宁宫「先到前面看看」；`yangxin.eunuch` 偏门外借行头点（`KUNNING_PATROLS` 13 条）到偏门触发圈步行仅 2.3s（<10s 善变）。③手谕按地图比例重绘（两方莲池夹御桥+4 朱圈箭头指池），`clueFound` 第 1–4 句全程挂图（`pool-reveal` 池景拍暂收回补），拿到手谕后主堆按钮「查看手谕」随时开 `openKunningEdictReviewModal`；6 纸堆真值 `KUNNING_PAPER_PILES`（1 主堆 + 5 废稿 `draft.1..5`）按本体距离+LOS 判定，5 废稿 2 句彩蛋在 `KUNNING_DRAFT_DIALOGUES`。④演出改纯逻辑 `src/world/kunning-beat-timeline.ts` 的 `KunningBeatTimeline`（cue 拍独立停留、只留 3 对同构图并行白名单、`runCue` 零状态写入、收尾幂等）；4-B 分四镜内门可见、蒋妃落点同框、`guards-rush` 3 个真精灵入画；5-C 池畔五阶段变身重做、跳过幂等落盘。⑤存档：`spawn=[32,84]`、非对话 Enter 不触发交互、南门离开二次确认（0.1.143 已移除，改直返，见规则 41o）、`saveProgress` 防低覆盖高、通关可手动存档（`ended:false`）、旧六狮/旧四狮档 `puzzleRuleVersion` 重置初值、`fountainSolvedSeen` 持久化、Boss 胜利即落盘 `run.kunning.bossDefeated=true` 防重领奖励、`bossDefeated && !jiangfeiForm` 进图补播 5-C。⑥战斗：动态召唤/增援技能走 `enemy-skills.ts`（修复召唤物永远 0 攻击）并将召唤冷却 1→2 防滚雪球；帝心所钟图鉴/代承者提示/落点/面粉包/底栏摘要全修；撤退结算走 `settleBattleRetreat`（扣 `itemsUsed`、扣 buff 场次、HP 写结算值不回满）；5-A 首次真实攻击触发、5-B 至少隔一次玩家行动，插话带「跳过」并真实播 `resolve-grip`/`guards-surge`。⑦公共：警觉条深度 `plate<eye<warning` 不再黑空壳；同 key 不同人立绘 `reducePortraitForLine` 返回 `soft` 切侧；坤宁宫接入 `test/dialogue-linebreak.test.ts` 孤行清零（`DIALOGUE_CONTENT_WIDTH=628`）。⑧地图：碰撞 `o` 由立物接地底座算（523→283，`m`/`s` 上 `o=0`，树冠探针与碰撞解耦），6 纸堆 144×94、立物归位；宫门改单扇门叶画布（门环贴近中缝、两环对称，不再像双宝箱）；月门改汉白玉圆洞门、金瓦竖瓦垄、殿内不压匾与瓦。

**2026-12-30 坤宁宫全面优化（首轮 0.1.130 / versionCode 131；二次审图修订 0.1.131 / versionCode 132；蒋妃最终回退原 Q 版）**：按用户四点要求（修改一切视觉异常、石狮沿用慈宁宫素材并重写解谜、地图重绘与素材大师生成立物替换、其它美化，追加「闪回插图整个重新生成」）完成全面返工：①**「四狮引泉」取代六狮爱心泉**：复用慈宁宫 `CiningLionVisual`（48 帧青石狮图集+八角莲瓣石座）与 `CiningWaterways`（新增可选 `links` 一一对应），4 狮在御桥两侧 `[[29,37],[35,37],[35,51],[29,51]]`，正解 `KUNNING_LION_TARGET=[0,1,2,3]`（初值 `[1,3,0,2]`，按压 `[3,2,2,1]`），石狮水注入石渠→石莲盂→短导水沟溢入东西莲池，旧 `kunning-heart.ts` 与爱心水痕/六狮爱心手谕彻底删除；手谕背面朱笔图样（方池+四圈+圈外方向短线，`edict_clue.png`）只暗示读图规则；②**地图与立物重绘**：内墙改连续朱红墙身+深黛青琉璃墙帽（消灭金黄竹签/梯子纹），正殿金琉璃重檐歇山顶+朱红柱廊格扇+白石台基，屋顶两侧改有瓦垄的深黛筒瓦屋面群（无死蓝平板），1 厚墙/树池花圃带白石牙石边且每圃有花；立物 72 件（13 种，去掉 `flowerbed`/`stall`/`stele`/`draft-box`；0.1.131 起 5 处废稿堆改用 `edict-pile` 纸堆 144×94），其中 9 类直接复用慈宁宫 `standee` 键（模块与舞台 `requires` 加 `'ch01.cining'`），新增 AI 青花瓷海棠花缸 `flowerpot`、青铜香炉 `censer`、瑞鹤 `crane` 与重绘的纸堆感 `edict-pile`，莲池加正俯视荷叶莲花簇 `lotusCluster` 与 8 条游动锦鲤（复用慈宁宫 koi 帧），补树冠遮挡半透明（`ciningTreeOccludesActor` 淡到 0.4）并删掉未探索金框剪影；③**门与心防**：0.1.131 起正殿内门/偏门改用专用 2× 竖向朱漆金钉双扇宫门 `KUNNING_GATE_LEAF_TEXTURE`（两扇填满 5×2 / 3×1 门洞，开启 scaleX 收拢到门梃；不再把慈宁宫 320×96 横置 `gateWoodLeaf` 木板当正殿门），depth 走 `characterDepth`+`gateAlpha` 雾态收敛；底图画横向白石底槛+朱红门梃+门内前室柔暗，心防光膜改为居中覆盖门洞（depth 在门扇之上、门前角色之下）；④**闪回 CG 整张重生成**（Seedream 5.5 全屏食堂 1080×1920 CG-A 看入神被周全肘碰 / CG-B 脸红摆手同一构图差分，远景现实蒋玉低头安静看书零交流、零爱心/宇航员元素），经 `line.cg` + `CgOverlay` 播放（组件源头补 `setScrollFactor(0)`），跳过/自然收尾统一收 CG 且跳过自动落到 `clueFound` 线索卡不漏线索；手谕特写卡标题/图/底注三段零重叠；偷听改真实太监精灵淡影+单气泡；新增带废谕去门岗被拒段 `gateEdictRejected` 堵「为何不直接交手谕」漏洞；剧本 16 段 77 行（5-B「幻影不是真实的人」心理弧光与郑卿只暗恋、零交流红线完整保留）；⑤**蒋妃美术最终回退原 Q 版（2026-12-30 两次真机截图反馈后的定稿）**：上午曾把蒋妃重生成写实 5.08 头身（原 Q 版 3.12 头身，修 `FIGURE_CX` 偏右等）并一度把 `displayScale` 从 0.458 调到 0.549 以求与金吾卫/太监同高；但用户两张真机截图先后指出显小、放大后写实头身比与 Q 版周全/太监/金吾卫放一起违和，明确「之前这个挺好的改它干什么」。最终 `public/assets/img/character/kunning/jiangfei/` 18 文件 + `head_jiangfei.png` + `assets-src/kunning/jiangfei-manifest.json` 整套回退到 0.1.127 原 Q 版（19 文件 SHA-256 对旧备份逐一核对），`BATTLE_JIANGFEI_ART` 回到 `displayScale 0.458 / figureHeight 371`、`BATTLE_JIANGFEI_ATTACKS` 回到 `originX 0.71 / 0.5`（hitFrame 3/4）；护栏 `test/battle-kunning-boss.test.ts` 锁住原 Q 版档，不得再改回写实新美术或 0.549。首轮 `pnpm check` 321 文件 / 3463 用例全绿（vendor 281/314/426/404，499 key）；二次审图后 `pnpm check` 321 文件 / 3464 用例全绿（vendor 281/314/426/404，498 key）。**2026-12-30 二次审图（0.1.131）**：用户「地图其他地方违和的还是太多了。石碑容易让人联想到死人，不要设了。而且大宝箱是个什么鬼。再多查查。」→ ①删 `stele` 立物与运行时 webp/key；②5 处放大宝箱改 `edict-pile` 纸堆（144×94，与 288×188 源图等比），开放 15 个旧占位格；③西南花圃补角成 4×4 整圃；④`draw_slate_roof_block` 重画为悬山青瓦大瓦垄（去放射扇面/浅灰垫边）；⑤院墙自由端补汉白玉端柱+黛瓦帽；⑥匾额换宝相花+祥云卷纹（去「金眼睛」）；⑦正殿内门/偏门改竖向双扇宫门 `KUNNING_GATE_LEAF_TEXTURE`（scaleX 绕门轴收拢，心防光膜居中覆盖门洞），禁回退横置 `gateWoodLeaf` 木板。规则见 §2 规则 41l、`docs/KUNNING-IMPLEMENTATION.md` §13–§14、`docs/ASSET-CREDITS.md` §53–§55、`docs/RESOURCE-SPEC.md` 末节；历史首版说明保留 `docs/KUNNING-IMPLEMENTATION.md` §1–§12。

**2026-12-28 邮件 uid=288 · 状态叠加分类 + AI 不重复施放（未发版）**：`src/battle/data/statuses.ts` 为 buff/debuff 增加 `stackable: boolean` + 派生 `stackableText`（「可叠加」/「不可叠加」），巡逻单元「精准」「露馅」均标为不可叠加（数值 +8/+8、−6/−6 与持续回合不变）；`BattleStatus.stackable` 由 `makeStatus` 写入（未具名兜底默认不可叠加），`applyStatus` 对不可叠加同 id 刷新剩余行动数（取较大值、不累计数值），对可叠加新增独立层（各自 remainingTurns/appliedSeq/来源，`statusTotals`/`effectiveCrit`/`effectiveDodge` 自然累加、到期各自清理）；AI `planEnemyIntent` 统一走 `skillAppliedStatusId`/`unitHasStatusFromSkill`：辅助技能过滤已带该状态的友方（其他友方均不合法才考虑自己、自己也有则不放），带 debuff 的攻击技能若原目标已带该状态则本轮不施放（回落辅助/走位/等待）；`desc`、`statusSkillSentence`、施加日志、`statusLines`、图鉴状态表定义（`stackable`/`stackableText` + 模态展示）均从同一真值派生。护栏 `test/battle-miner-units.test.ts`、`test/battle-codex-detail.test.ts`；实机 `.evidence/email/288/`。

**2026-12-28 邮件 uid=286 · 两地图警觉条统一 + 满格回本次进入点（未发版）**：公共组件 `src/ui/explore-alert-bar.ts` + 纯几何 `explore-alert-bar-plan.ts`（御膳房/慈宁宫共用，顶部居中、安全区+196、40 高胶囊、26 眼睛、232×10 条、四档色/刻度/危急呼吸/辅助色纹理/危急文案+光带）；满格两图都不再对话，御膳房短黑幕后自动 `reenter()`、慈宁宫白闪+短提示，落点改为 `src/world/explore-entry-anchor.ts` 记录的本次进入落点（内存不写档；从慈宁宫返御膳房=[15,6]，首次御膳房=柴房入口，慈宁宫=[24,70] 或返场/读档/spot 实际落点）；护栏 `test/explore-alert-bar-unified.test.ts`、`test/explore-entry-anchor.test.ts`，实机 `.evidence/email/286/`（390×844 DPR2 Chromium，37/37 通过、console error 0）。详见规则 41j。

**2026-12-28 邮件 uid=287 · 巡逻矿工具名状态 + 小白图鉴双方资料/状态表（未发版）**：新真值 `src/battle/data/statuses.ts` 把巡逻矿工「信息优势」的状态具名为「精准」（buff，暴击点 +8、闪避点 +8）与「露馅」（debuff，暴击点 −6、闪避点 −6），均持续到目标下一回合结束（数值不变）；`SkillDef.statusId` / `makeStatus` / `BattleStatus{kind,desc}` / `status-apply` 事件 / `statusLines` 都从同一状态表取，技能描述也由它拼。小白图鉴（285 列表↔详情基础上）同时展示我方（`state.party` + `setup.party` 技能）与敌方（按 `codexId` 去重、未知隐私不变），详情增加当前状态、列表底部新增「状态表」（双方当前生效 + 从状态真值生成的说明表，按实例 `#n`、空态明确提示）；`buildBattleCodexView(setup, state, known, { activeBuffs })` 在打开时出快照。护栏 `test/battle-miner-units.test.ts` + `test/battle-codex-detail.test.ts`，实机 `.evidence/email/287/`。详见规则 41k。

**2026-12-28 普通矿工三单位 / 临时状态 / 防御协议 / 遭遇战蚀变（0.1.123 已发版，versionCode 124）**：用户拍板新增「矿工·巡逻单元」「矿工·守卫单元」，与遭遇战版「矿工·清除单元」（削弱为 72 HP/攻 12，与巡逻 60 HP、守卫 78 HP 同档；金殿第一场剧情战 120 HP 不动）并列为三种普通矿工；御膳房与慈宁宫遭遇战每只梦域幻影（含援军）开战时独立 10% 等概率蚀变成三种矿工之一（`applyMinerInfiltration`，变化有特效；首次触发四句对话设备级只播一次）；新增「信息优势」「侦查攻击」「铁拳进攻」「防御协议（被动 30% 换位）」，战斗核心新增 `BattleUnit.statuses`/`effectiveCrit`/`effectiveDodge`；取消「金吾卫＝矿工伪造」（显示名「金吾卫」、codexId `guard-cining`、旧档映射；掉落按正常幻影忧虑残片×1+碎屑×1）；矿工三单位统一 勤奋残片×1+碎屑×2。**同日追加**：①用户「普通矿工不要这么大，缩小到和周全差不多」→ 三种矿工 `displayScale` 0.7 → 0.458（371×0.458≈170 屏显高，与周全同档），`shadowWidth` 收到 76/104/80，实机 A11 验证全部 actor 包围盒在设计区 720×1558 内；②用户「你还是重新生成素材吧。这头身比例不太符合一贯画风。」→ 三种矿工按 Q 版三头身全部重生成（Seedream 5.5 源图 + MiniMax turn 32 帧 + 人工选帧，守卫白底洞补抠），清除帧宽 320×400、巡逻 272×400、守卫 448×400（图高 371/底 394），6 条技能帧条 2026-12-28 晚最终改为 MiniMax-H3 AI 动作序列（sweep/thrust/quake/scout/info/fist 均 340×400×12；AI 动作并集压小首帧站立时由 keys.ts `scale` 出招期补到 371 基准、收势回 baseScale）+ 命中/施法叠加特效；幻影蚀变新增专属 SFX `battle_infiltration.mp3` 与蓄力/显形两段特效，见 `docs/ASSET-CREDITS.md` §50、`docs/CH01-ACCEPTANCE.md` §69.3 与 `assets-src/character/battle/miner-chibi-manifest.json`。规则见 §2 规则 41i、`docs/DESIGN-BATTLE.md` §0.3/§5.7/§5.8/§7.5；护栏 `test/battle-miner-units.test.ts`、`test/ch01-miner-infiltration-wiring.test.ts`；实机证据 `.evidence/miner-infiltration/`。

**当前版本 0.1.118（versionCode 119，2026-12-26 发版）· 邮件 276–278 已交付**：①寝室交互按流程状态选行 `dormNodeLines()`（未与郑卿交互看窗只播 3 句、不含「救护车」；交互后保留原 4 句；护栏 `test/ch01-dorm-interaction-lines.test.ts`，见 docs/CH01-ACCEPTANCE.md §66）；②慈宁宫六项（规则 41d：G2 改到沉桥入画位置约 [24,45] 触发；开局刺杀后 10 秒 `story:eunuch` 太监善变；金吾卫善变中照镜被拒照常播 G3-W 且倒计时冻结；G7 等四狮转向动画落位后触发（实测 416.7ms）；屋檐/墙体入 overhead 纵深带 `ciningOverheadDepth`/`CINING_MAP_OVERHEAD`；已探索雾 `exploredAlpha` 0.13→0.039）；③御膳房 answer1 删除内心旁白（`closer: []`，台词装配 `followAnswerOutcomeLines()`；稿本 v1.11 / 规则 39）。`pnpm check` 295 文件 / 3074 用例全绿（vendor 281/314/426/404；assets 421 key）；真机尺寸证据 `.evidence/email/276`、`/277`、`/278`。

**2026-12-26 邮件 uid=280 修订（未发版）· 善变状态不再阻塞引导对话/剧情触发**：用户原话「善变状态一般情况下不应该影响对话、剧情的触发。这里开局要等从太监变回来才触发这个对话，这是不好的。」——`canPlayGuide()` 移除 `disguiseId !== null` 一律拦截并删掉 `allowDisguise` 参数区分（只保留出招/被盯、`hardPaused()`、`dialogue !== null`、`openingActive` 等安全态拦截）；`flushGuideTriggers()` 瞬时应答与常驻位置/状态触发、`playObservation()` 统一同一口径；`nextCiningGuide()` 的 G3-W-R 移除「任意善变都算未赶上」门控，只保留 `disguiseId !== CINING_FLOWER_ID`（正顶着掌花太监身份还能过铜镜，不应播补救段），开局 `story:eunuch` / 金吾卫善变不再阻塞。开局 10 秒 `story:eunuch` 太监善变中走到 `row <= 66` G1 立即弹出；对话打开期间世界冻结、变身倒计时不扣，播完从剩余时间继续倒数到点变回本体（规则 41d；护栏 `test/ch01-cining-guide.test.ts`、`test/ch01-cining-mail277.test.ts`；实机证据 `.evidence/email/280/`）。

**2026-12-26 邮件 uid=281 修订（未发版）· 慈宁宫西花院空气墙 + 海棠树冠遮挡半透明**：①用户原话「这里有个空气墙，删掉。」——实机复现于西花院北侧 [6,48] 朝右被 lowwall 顶格 `o` [7,48] 挡住（绿篱/玉簪贴图锚在下方、只盖住 row 49 行走带），ASCII [7,48] 改 `.`、`CINING_PROPS` 只保留 `[7,49]`（贴图/探针不变，重跑 compose 后 `cining-map.gen.ts` 字节一致）；②用户原话「在角色被树遮挡时，树应该变成半透明，以便让玩家观察。」——新增纯模块 `src/world/cining-tree-occlusion.ts`（树在角色前面按 `ciningPropDepth` 同表比较 + 树冠探针格覆盖角色可见身体 ≥25%；淡入 160ms/淡出 280ms；`reveal.alpha ×(1−k×0.6)` → 被遮挡 0.4），`CiningGarden.syncTreeOcclusion()` 每帧收敛（不走静止闸门）、两株海棠与树上红绸一起淡出、unknown 仍隐藏；护栏 `test/cining-tree-occlusion.test.ts`、`test/cining-map.test.ts`、`test/cining-visual-coherence.test.ts`、`test/cining-garden-layers.test.ts`；实机证据 `.evidence/email/281/`（规则 41e）。

**2026-12-26 邮件 uid=282 修订（未发版）· 慈宁宫开局顺序：先到前面看看 → G2 → 才许去左右院**：用户原话「这里这段剧情不应该在完成左边解谜之后触发。」并提「开局新增一个引导，让玩家到前面看看，此时玩家如果试图往左边或者右边去，周全会对话阻止（“先到前面看看吧。”）在桥附近增加触发点，到达时触发这个剧情。然后才可以到左右解谜。」——①新增持久引导段 `g2go`（G1 之后走出南夹道 `row <= 57` 触发；周全「可算走出夹道了。前面一片水光……先到前面看看。」/小白指路），G2 前 HUD 目标行 `ciningGuideObjective()` 固定「到前面看看」、机关任务列表暂不列出；②G2 触发区从 cols16–32×rows42–46 改为池心石堤入口 `cols 23–25 × rows 45–47`（`atCiningBridgeApproach`，旧名 `atCiningSunkenBridgeView` 保留为别名），真实按住 ↑ 走到 `[24,47]` 触发、G2 九句原文不动；③G2 播完（`guidesSeen` 含 g2）之前，`ciningForwardGuidePending()` 为真时玩家从中央通道跨进西/东分支（西 `cols≤15` 或 `rows52–54 cols16–17`；东 `cols≥33` 或 `rows52–54 cols31–32`）被 `updateMovement()` 里 `ciningForwardEntryBlocked()` 拦回中央一侧（单轴滑动、不穿墙，不改 `RoomDef` 碰撞），并弹周全逐字「先到前面看看吧。」（专用 `startForwardBlockDialogue()`，运行时段落 `forwardBlock`、marks 为空、不写 `guidesSeen`、可重复；`forwardBlockArmed` 松开方向才重新武装，按住不连弹）；④旧档兼容：`guidesSeen` 已含 g2 或已有任一左右线进度（`westDoor/eastDoor/westBridge/eastBridge/hasKey/northOpen/completed`）视为已过开局引导，不拦人、不补播 G2/g2go；`legacyCiningGuideIds()` 同步推断 `g2go`；已在分支内的旧档/异常摆位不强行传回；⑤稿本、`docs/CH01-CINING-PUZZLE-SCRIPT.md`、`docs/CINING-IMPLEMENTATION.md`、`test/ch01-cining-guide.test.ts` 同步。`pnpm check` 297 文件 / 3119 用例全绿；实机证据 `.evidence/email/282/`（规则 41f）。

**2026-12-26 邮件 uid=283 修订（未发版）· 慈宁宫 SE 石狮底座压住屋檐（底图烘焙顺序）**：用户原话「这里石狮子的底座还是把下面屋檐盖住了，应该修复。」——真机复现于 SE 石狮 [28,27] / 玩家 [29,28] 朝上（任务「转动四尊石狮，让水绕庭一周」）：石狮容器 depth=1345、覆盖它的 overhead 格 [27,28]/[28,28] depth=1363（visible=true、alpha 0.961/1、displayList 912/913 在石狮 866 之后）——纵深顺序没错，**根因是 `tools/compose-cining-map.py` 把 5a 四狮基座（圆形石台 + 回纹圈）烘在 `draw_walls` 之后**：SE 石台（源 px cx±42 / cy-30..cy+34）下缘溢进 row 28 墙格 [27,28]/[28,28]，把金瓦屋檐顶缘画成石台像素，overhead 从同一底图裁帧重绘只是把错像素又画一遍。修法：把四狮石台烘焙挪到 `A.draw_walls` 之前（4a），墙格内是干净屋檐，overhead 格才真盖住石狮底座下缘（屋檐像素数 77→281、石台浅色像素 208→2）；重跑 compose 仅 `terrain-3.webp` 变化（其它 7 块/水饰/`cining-map.gen.ts`/缩略图零 diff）。北侧两尊与 SW 石狮底座不与墙格相交，无同类冲突；墙在石狮北侧时 depth 仍小于石狮（狮子在前）。护栏 `test/ch01-cining-mail283.test.ts`（PIL 底图像素 + compose 顺序 + 真 `CiningGarden`/真 `CiningLionVisual` 的 depth、雾态显隐、按 depth 排序在石狮之后）；实机证据 `.evidence/email/283/`（规则 41g）。

**2026-12-26 邮件 uid=284 修订（未发版）· 背刺掉落改为得手即直接获得（不再落地拾取）**：用户原话「偷袭后不再掉落物品让玩家拾取，掉落物在偷袭后直接获得。」——**公共口径唯一真值 `grantDirectDrops()`（`src/rpg/drops.ts`，纯函数）**：空掉落不发、`duplicate` 不发、`collect` 入包成功 → `showCard(drops, at)` + `notify('已获得 ' + summary)`、写盘失败 → `fallback(drops, summary)` 落地面兜底 + 统一失败提示（不静默丢奖励）；两场景只各留薄接线（`bag.collect` / `showCard` / `notify` / `fallback` 钩子），不另写判定或文案。①御膳房 `onAttack` 的 stealth 分支不再 `spawnGroundDrop`，改调 `grantBackstabDrops(kind, at, sourceId)`（`dropsForKitchenKind` 真值 → `grantDirectDrops`：`this.bag.collect`、`getExplorePickup(this, reduced).showDrops`、`this.flashKitchenNote`；失败兜底 `this.spawnGroundDrop(drops, at, sourceId)`）；幂等三层：`clearedEnemies`（`firstClear`）+ `grantedBackstabDrops`（`init()` 清）+ 兜底 `groundDrops` 的 `sourceId`。②慈宁宫 `finishBackstabLive()` 不再 `spawnLoot`，改调 `grantBackstabDrops(live.spec, position)`（`dropsForCiningKind` 真值 → `grantDirectDrops`：`ctx.bag.collect`、`getExplorePickup(scene, reduced).showDrops`、`ctx.notify`；失败兜底 `this.spawnLoot(spec, at, drops)`；在 `addCleared` 之前调用、以 `isCiningCleared(state.cleared, spec.id)` 作 `duplicate` 幂等）；`collectLoot` 采用同一 `grantedDropNote` / `DROP_RETRY_FAILED_NOTE`，`spawnLoot`/`collectLoot`/`buildMarkerContainer` 的 loot 分支仅服务失败兜底；**双齿铜钥保持地面主动拾取**（`placeKeyDrop`/`ensureKeyMarker`/`collectKey`/G3-E 台词/存档不变）；③`__avmKitchen()` 新增 `grantedDrops` / `note`、保留 `groundDropCount/groundDrops/nearestGroundDropId`（仅兜底快照）；④文档 `docs/DESIGN-GROWTH.md` §4.2/§8/§9、`docs/CH01-ACCEPTANCE.md` §68 同步；单测 `test/ch01-kitchen-backstab-drops.test.ts`（19 条，含 `grantDirectDrops` 5 条纯逻辑护栏）、`test/cining-enemies-wiring.test.ts`、`test/explore-attack-shared.test.ts` 更新；`pnpm check` 298 文件 / 3132 用例；实机证据 `.evidence/email/284/`（规则 41h）。

**上一版本 0.1.117（versionCode 118，2026-12-25 发版）· 慈宁宫后续解谜引导剧本已落地**：真值 `src/story/ch01-cining-guide.ts`（G1–G8 + 西线补救 + G4-V 桥上观景共 76 句；稿本 [CH01-CINING-PUZZLE-SCRIPT.md](docs/CH01-CINING-PUZZLE-SCRIPT.md)），落地记录 [CINING-IMPLEMENTATION.md](docs/CINING-IMPLEMENTATION.md) 末节。口径：①视野/白雾只是表现，不写进旁白或角色台词——规则说明一律走 `systemNote: true` 黄色系统行（G1 全段 / G8 末句）；②`CiningState.guidesSeen` 白名单持久化已看段，旧档按进度推断，预览不落盘；③G1 在开幕后 `row <= 66` 触发，G3-W/G3-E 仅在主动交互被拒（`ctx.guideEvent`）时触发，`canPlayGuide()` 只在起疑/追击/出招/伪装时让位；④引导对话走 `this.dialogue` + `hardPaused()` 冻结世界，「跳过」共用 `skipOpening()` 入口但非开幕走 `finishDialogue()`；⑤桥上观景在 `pickAction()` 排返程门之后，可重复、不写进度。护栏 `test/ch01-cining-guide.test.ts`；`pnpm check` 293 文件 / 3051 用例全绿。

**上一版本 0.1.116（versionCode 117）· 第五轮「美术·动效·音效精修轮」已发版（2026-12-25）**：见 [VISUAL-POLISH-2026-12-24.md](docs/VISUAL-POLISH-2026-12-24.md)（6 个子代理模块：标题/开幕、御膳房与慈宁宫氛围、HUD/暂停菜单、寝室/金殿演出、战斗反馈闭环、音效/BGM 专项；逐项合入 main 并逐封邮件汇报 kuangthree@qq.com；最终主测 292 文件 / 3023 用例）。上一轮：第四轮全量代码审查与优化（2026-12-24）见 [OPTIMIZATION-2026-12-24.md](docs/OPTIMIZATION-2026-12-24.md)（正确性/性能/构建工具加固；发布版主包去掉 dev/stage-* 减少约 31 kB）。基线 0.1.114（文档/记忆整理基线，2026-12-22）：文档地图见 **[docs/INDEX.md](docs/INDEX.md)**（按「入口 / 契约 / 有效设计 / 记录 / 历史计划 / ADR」分类，新增或移动文档必须同步）。最近交付：0.1.110–0.1.112 邮件 266–275（慈宁宫回程御膳房与多轮美术/白雾/水面修正、慈宁宫 28 句开幕、闪避专属反馈与 65% 时机）；0.1.113（太监专属立绘改用 Seedream 5.5 原生 Alpha 重新生成、战斗暴击强化 56px 标语/64px 伤害/红金爆裂）；0.1.114（慈宁宫开幕润色稿：旁白统一第二人称、补变身内心独白）。发版提交 `d7f3c00` 之后的 `5ba7c1d`（太监台词改「得了新主子的宠」）及本轮 6 项美术/音效精修已随 0.1.116 打包进 APK。实体手机全流程、两版 APK 同装冒烟仍是发布前人工项。完整文档索引与每篇状态以 [docs/INDEX.md](docs/INDEX.md) 为准。

**2026-12-20 0.1.109（versionCode 110）：金手指版与发布版独立安装身份**：金手指版改为独立包名 `com.universest.avm.goldenfinger`、显示名 `刺客vs矿工·金手指版`、独立签名 `cordova/keys/avm-goldenfinger.keystore`（gitignored，新证书 SHA-256 `C3:96:31:…:EA:50`）与左下角带金手指角标的图标目录 `cordova/res/icon/android-goldenfinger/`（生成器 `tools/make-goldenfinger-icon.py`，预览 `docs/images/build-editions/goldenfinger-icon.png`）；发布版保持原包名 `com.universest.avm`、原图标、原签名，可覆盖升级。真值 `tools/build-edition.mjs` 的 `ANDROID_EDITIONS` / `renderCordovaConfig()`；`cordova/config.xml` 仍是发布版基准（构建时临时渲染、`finally` 恢复）；切换包名前须把 `MainActivity.java` 迁到目标包名目录（Cordova prepare 不会去旧目录找，见 `tools/build-android.mjs` 的 `relocateCordovaActivity`）；`make-build-json.mjs --edition=` 选择对应签名配置；`verify-app-icon.py <apk> --edition=` 可按版本身份逐像素校验图标。详见 [构建版本](docs/BUILD-EDITIONS.md)、[Android 构建](docs/ANDROID.md)、[App 图标](docs/APP-ICON.md)。

**2026-12-20 邮件 264/265 发版 0.1.108（versionCode 109）**：①打包新增金手指版/发布版：`--edition=goldenfinger|release`、`--both-editions`（`pnpm android:release:both` 一条命令两版签名包）；金手指版带标题左下角「测试」入口和设置「金手指」可改当前周目等级/经验/HP/零钱/背包，发布版构建期摇掉测试与修改入口；测试面板音乐区折叠成「音乐 · 共 N 首」按钮，展开两列六行全部可点。详见 [构建版本](docs/BUILD-EDITIONS.md)。②两场景背刺 10 秒变身时，底部攻击槽变「恢复」（桌面 `[K] 恢复` / 触屏「恢复」），点击或按 K 立刻变回周全本体、清替身与倒计时、恢复攻击；映射/文案/图标唯一真值 `src/ui/attack-slot.ts`，第四幕 60 秒剧本善变仍隐藏不接恢复。护栏 `test/attack-slot.test.ts`。两版签名 APK 已上传坚果云；以后打包传坚果云默认传两版，上传返回 OK 即完成，不再默认下载回读（用户 2026-12-20 指示）。

**2026-12-19 慈宁宫（第一章第三节）已交付并通过验收**：验收记录见 [慈宁宫验收](docs/CINING-ACCEPTANCE.md)，落地清单见 [CINING-IMPLEMENTATION.md](docs/CINING-IMPLEMENTATION.md)，关卡计划见 [PLAN-CINING-PALACE.md](docs/PLAN-CINING-PALACE.md)。C1–C6 六项全部通过；真机 / 788 宽全路线 / 正式零箱全流程等未覆盖范围见验收记录。当日晚间另做视觉复审（见 [CINING-VISUAL-REVIEW.md](docs/CINING-VISUAL-REVIEW.md)）：去掉台基逐砖回纹与大片青斑，机关改暖石方墩/莲瓣狮座/分节石槽；芦苇只留水内根格；4 座半截檐先挪到墙脚仍被用户实机图指出不自然，最终连同贴图/资源键/切片整体删除；立物 70→57 处、13 类，护栏 `test/cining-visual-coherence.test.ts` 禁止 `eave` 回归。随后发版 **0.1.100**（versionCode 101，版本提交 `5660968`）：`pnpm check` 239 文件 / 2538 用例与 408 资源键通过，`pnpm android:release` 成功；签名包已上传坚果云并回读比对一致，旧 0.1.99 已清理，Android 36 模拟器完成安装、v0.1.100 标题页与慈宁宫载入冒烟（记录见 `docs/CINING-ACCEPTANCE.md`「0.1.100 发版」）。随后 2026-12-19 深夜发版 **0.1.101**（versionCode 102）：按用户选定接入宫苑探索曲《梁上君子 · 变调》（候选 B，Suno job `amxul0hk93b9677`，`audio.bgm.ch01_outdoor` / `ch01.outdoor` 单曲包 / `ch01Outdoor`），慈宁宫与后续室外地图改绑新曲、御膳房仍用原曲；`pnpm check` 239 文件 / 2542 用例 / 409 资源键，签名 APK 97,845,145 字节已上传坚果云并回读一致（记录见 `docs/CINING-ACCEPTANCE.md`「0.1.101 发版」）。

**2026-12-20 全量审查优化 0.1.102**：11 个独立提交修掉战斗预计伤害漏乘技能等级、视野几何忽略 `room.origin`、损坏 `run` 静默丢档三个正确性问题，并优化视野查询/视线格栅、铜钥落点 BFS 缓存、演员贴图幂等、宝箱/宫苑/电子屏逐帧空转、任务视图去重与重型素材测试缓存。详见 [OPTIMIZATION-2026-12-20.md](docs/OPTIMIZATION-2026-12-20.md)；本轮不改玩法数值、剧情、地图与美术，新的性能/正确性护栏随各提交入库。

**2026-12-20 掌花太监记号与 30 秒重刷**：用户原话「慈宁宫的掌花太监身上有特殊的方便辨认的标记。并且，消失30秒后会重新刷出来。」记号改为**帽檐右侧一枚缺右上角一瓣的亮金花**（旧版腰侧小圆点既没真缺瓣、又被落花砖南侧海棠树冠挡住；几何/缺口角度唯一真值 `src/map/core/cining-role-marker.ts`，花门铜镜与敌人/伪装替身共用，画法 `src/actors/cining-role-marker.ts`）。被清除后 `CiningState.flowerRespawnMs`（-1 在场，0..30000 剩余毫秒）只在世界推进段倒数，到 0 且不在冒充掌花太监时 `CiningEnemies.respawnFlower()` 清掉 `cleared` 里的 flower、按原巡逻重建并回场；读档/战斗返场保留剩余时间，等待期间漏窗重映仍可选、本体回来时收掉映影。护栏 `test/cining-role-marker.test.ts` + rules/save/wiring 新用例；`pnpm check` 250 文件 / 2654 用例通过；实机报告 `.evidence/cining-flower-respawn/report.json`，说明与图见 `docs/CINING-IMPLEMENTATION.md` 末节、`docs/images/cining-flower-marker/evidence-board.png`。

**2026-12-20 慈宁宫两桥与桥座机关美化**：按用户原话「把慈宁宫两座桥还有按铃的机关美化一下，可以生成素材」，两座半桥改用 Seedream 5.5 原生 Alpha 的 7×3 格俯视汉白玉石桥贴图（`img.map.ch01.cining.puzzle.bridge`，两桥共用），东桥座改为须弥座钟架 + 青铜古钟（`map.puzzle.bellSeat`），西桥座对仗改为须弥座石雕莲花（`map.puzzle.stoneSeat`）；上浮/下沉/泡沫/水光/减弱动效与桥判定、交互半径不变，铜钟摇铃新增摆铃 + 暖金声纹（`LAYERS.effects`）。素材生成 `tools/build-cining-puzzle-assets.py`，护栏 `test/cining-puzzle-art-assets.test.ts`；说明、前后对照板与动态 GIF 见 [CINING-VISUAL-REVIEW.md](docs/CINING-VISUAL-REVIEW.md) §11、来源见 [ASSET-CREDITS.md](docs/ASSET-CREDITS.md) §42。随后同日：①桥端用 `straighten_ends()` 逐行拉直成垂直边（1344×576，桥边与池塘格线完美贴合，删掉 0.23 格搭接）；②南池 `reflection.webp` 整套删除，断桥池换成 8 条 24 帧游动的锦鲤（4 张 3072×176 sprite strip，Seedream 静图 + 4 段 MiniMax-H3 游动序列；`src/world/cining-koi.ts`、`tools/build-cining-koi-anim.py`、护栏 `test/cining-koi.test.ts`）。

M1a。已交付：M0.9 的全部内容 + 第一章第一节《寝室》（单房间探索、小白登场、第一场剧情战、战后征召与命名、准备阶段；**正式流程没有结束卡**，收尾直接进第二节，结束卡只在预览里出现）
+ 第一章第二节《御膳房》（五幕探索：落点/门开躲屏风/草堆背刺变老肯/跟随应答/看飞机变老麦、约一屏半的有限射程扇形视野与三层暗幕、遭遇战）
+ 第一章第三节《慈宁宫》（48×72 露天宫苑：首次正式进入播放可跳过的 28 句开幕（`src/story/ch01-cining-opening.ts`，`openingSeen`，预览 `phase=opening`）、白雾三态、西花院/东石院双线潜入、背刺善变与 10 秒伪装、身份门/铃门/双闩/四狮/北出口、20 个可选宝箱、慈宁宫遭遇战与胜败返场；北出口 G8 后直接进入坤宁宫）。

**正式流程已串起来**：标题 → 开幕 → 开场 CG → 寝室 → 金殿剧情战 → 准备阶段 → 御膳房 → 传膳门白闪直接进入慈宁宫（首进 28 句开幕，可跳过）→ 慈宁宫 G8 后北出口 / 北宫门直接进入坤宁宫（`ch01Kunning`）→ 坤宁宫六幕流程 → 以蒋妃身份通过养心殿偏门 → 结束卡「第一章 · 第四节 完」（下一节养心殿尚未实现）。
（2026-12-05 邮件 uid=238：第一节「第一节 · 完」结束卡已从正式流程移除，预览 `preview === true` 仍弹原卡。）
（2026-12-19：御膳房正式完成不再弹「养心殿待续」结束卡，`kitchen.done` 直接进慈宁宫；预览仍保留原结束卡。）
检查点 `dorm.*` / `ch01.complete` / `kitchen.explore` / `kitchen.done` / `cining.explore` / `cining.done` / `kunning.explore` / `kunning.done`，标题「继续游戏」可直达御膳房、慈宁宫或坤宁宫。
标题左下角有**游戏内测试入口**（见 `docs/STAGE-PREVIEW.md` §13），APK 里也能跳任意场景。

**战斗系统 v3.3（十一点位四三四 / 真实网格坐标判定 / 无转向行动 / 多怪 / 技能窗 / 小白图鉴 + 等距布局/闪避/敌人不空放/血条动画）已接入第一章三场**：金殿剧情战（`battle.ch01.first`，没有「解」、只能移动/防御、第 4 次怪物行动清除协议必败）、御膳房双怪遭遇战（`battle.ch01.kitchen`，解离突刺 / 背袭 / 平减防御 / 非背袭落点选择 / 追击 AI / 小白图鉴）与慈宁宫遭遇战（`battle.ch01.cining`，太监·幻影 / 金吾卫两类，动态编制与先手沿用；2026-12-28 起金吾卫按正常幻影掉落，见规则 41i）。战场不画常驻名牌/点位圈/朝向；选目标阶段有**可选黄圈（闪烁）/选中绿圈/非法红圈（闪一下）**，选中目标头顶显示**名字/血条**（受击血条有下降动画），玩家受击临时显示头顶血条；十一点位按**四三四等距六边形网格**布置（上 4 / 中 3 / 下 4）；参战者有**闪避**（1−200/(3x+200)，成功闪到相邻空位），御膳房战场为**纯地面无墙**。属性只在图鉴。规则见 `docs/DESIGN-BATTLE.md`，入口/验收见 `docs/STAGE-PREVIEW.md`。

**角色 / 物品菜单美化（2026-12-01）已接入**：角色页头像/队伍 rail/七属性点击浮层，物品页左列表右详情/筛选/使用按钮，头像与 6 个 UI 图标走 core bundle。**属性说明窗 2026-12-05 起没有「关闭说明」按钮，点说明窗以外任意处收起**（点说明窗本体不关）。见 `docs/DESIGN-RPG.md` §7。

**等级 / 属性 / 物品 v1（2026-11-30）已接入**：`RunState`（等级/经验/当前 HP/背包/持续 buff）→ 战斗队伍；经验曲线与反刷、暴击、意志、普通攻击/待机、战斗物品/攻击道具、床/桌一次性战利品、菜单角色/物品页。HP 战斗之间延续（战败回满），存档 v1 可选 `run` 字段。见 `docs/DESIGN-RPG.md`。

**养成系统（2026-12-16）已接入**：碎片（情绪/品格各 7 种 × 4 档）、掉落（战斗胜利与背刺同表）、技能升级（情绪碎片，多情绪标签）、心图（品格碎片，7 分支 × 4 节点）、识能碎屑兑零钱；菜单新增「技能 / 心图」页签。见 `docs/DESIGN-GROWTH.md`。**当前可掉：御膳房幻影（情绪）、慈宁宫金吾卫（忧虑残片）、矿工三单位（勤奋残片）**；幸福/尴尬及其余品格仍无剧情来源，心图靠预览演示补足。学校地图与小卖部未做。

尚未接入：多个可操控角色（队伍 UI/换人）、EP/核心暴露/Boss（坤宁宫蒋妃 Boss 已接入）、下一节《养心殿》（坤宁宫结束卡后待续）。没有计划不要继续扩章节。

正式存档（3 槽 localStorage）已接入：自由活动判定、字段清单、损坏兜底与 BGM 恢复见
`docs/SAVE-SYSTEM.md`；右上角「菜单」图标在 `src/ui/hud-kit.ts`，存读档 UI 在 `src/ui/game-menu.ts`。

**探索 HUD 不显示 HP（2026-12-03 用户要求）**：寝室 / 御膳房顶部信息条只有地点 + 目标；
`hud-kit` 的 `hpLabel` 已删除，HP 只在战斗玩家标签与菜单角色页出现。别再把探索 HP 加回左上角。

**2026-12-12「全面美化」已完成**：美化基座（`002a496`：卡片件 / 页眉衬底与自适应对话框 / 像素字体 /
图标·logo·卡片插画 / 氛围件）+ 五个画面包（`4d3cd18`：标题·加载·开幕·开场 / 寝室与立绘 / 战斗与金殿 /
御膳房 / 菜单面板），`pnpm check` 全绿（153 文件 / 1563 用例）。验收截图与实测数据在
`.evidence/beautify/`（`base/` + `wp1`–`wp5`）；守则见 §2 规则 55，规范见 `docs/ART-STYLE.md` §9。
**这一轮仍然没做**：①标题主视觉重做（仍是首版 AI 图 + 像素化后处理，见 §5）；②御膳房地图重绘
（只重拼了战斗舞台 `kitchen_hall.webp`，探索层地图没动）；③行走 sheet 修复（§46 的遗留项，本轮没碰素材）；
④寝室结束卡与标题读档窗的插画（卡片插画只有御膳房失败 / 结束两张，`UI_CARD_KEYS`）；
⑤角色线性图标（`UI_ICON_KEYS` 只有 15 枚通用图标，角色页仍是头像图）。

## 1. 命令

```bash
pnpm dev            # 5173
pnpm build          # dist/
pnpm check          # typecheck + vitest + vendor 四包测试 + assets:check + assets:pass
pnpm test
pnpm assets:scan    # 资源字节 → catalog.gen.json
pnpm assets:check   # key 唯一 / 文件存在
pnpm android:debug  # 发布版 debug APK
pnpm android:release:both   # 发布版 + 金手指版签名 APK（默认交付两版）
pnpm smoke:lifecycle        # 真浏览器生命周期冒烟（需本机 playwright-core + Chromium）
```

## 2. 硬规则

1. **场景里禁止 `this.load.*`**。资源先进 `src/assets/bundles.ts`，再走 `enterModule(this, id)`。
2. 新增 bundle/资源必须跑 `assets:scan` + `assets:check`，并在 `docs/RESOURCE-SPEC.md` 登记。
3. 切换场景用 `from.scene.start()`（`enterModule` 已封装）；不要用全局 `game.scene.start()`，会留旧场景。唯一例外是 `src/dev/stage-runner.ts` 的显式预览跳转：它会先停掉所有内容场景再启动，别在别处模仿。
4. 设计坐标按 **720 宽**写；不要读 `window.innerWidth` 做布局（视口在 `app/viewport.ts` 统一算）。
5. 相机统一走 `applyCamera(scene)`：`setZoom(plan.scale)` **且** `centerOn(360, designH/2)`。`plan.scale` 现在固定为 1（见 §5 的倍率坑），不要自己算设备倍率。
6. 像素素材纹理 NEAREST，UI 文本 LINEAR；不要非整数倍缩放像素 sprite。
7. 不提交 `cordova/keys/`、`cordova/build.json`、`cordova/www/`、`cordova/platforms/`。
8. vendor 的 phaser-mvvm 可以改，但每次改动写进 `vendor/phaser-mvvm/PATCHES.md`，并跑框架单测。
9. 字体/文案不要写死到 canvas 纹理；中文长句用 Label 的换行能力。
10. 新依赖先确认许可证；AI 素材必须登记 `docs/ASSET-CREDITS.md`。
11. 剧情长文文案以 `src/story/` 为唯一真值；场景里不硬编码台词。过场时间线写成无 Phaser 的纯逻辑并补单测（参考 `prologue-player.ts`）。
12. **所有可玩场景/CG/战斗都必须登记舞台目录**：`src/dev/stage-catalog.ts`；场景 key 还要进 `src/app/scene-keys.ts`。`pnpm check` 会检查模块/内容场景覆盖，不登记就失败。
13. 预览/验收只走 `launchStage()`、`?stage=<id>` 或 `__AVM__.stages`；场景不要自己解析 query，也不要直接 `scene.start()` 做预览跳转。新增场景/CG/战斗照 `docs/STAGE-PREVIEW.md` 的接入步骤做。**游戏内测试入口在标题页左下角「测试」**，清单由 `STAGE_CATALOG` 自动生成——新增场景只登记目录，禁止在 UI 里手写第二份列表（见 STAGE-PREVIEW §13）。
14. 预览模式（`StageLaunchContext.preview === true`）**不得写存档/进度/成就**；随机必须用 `seed`（`src/dev/random.ts`），禁止直接 `Math.random()`。同一 seed + params 必须能复现同一画面/开局。
15. 原生渲染分层只能取 `src/render/layers.ts` 的 `LAYERS` / `SCREEN_LAYERS` / `characterDepth()`；资源 key 只能取 `src/assets/keys.ts` 的分组。**过场里推拉镜头只能缩放世界层容器（`worldRoot`），禁止改 `cameras.main.zoom`（会把 Compose 对话框一起放大、挤出屏幕）；屏幕层特效（立绘/遮幅/字卡/速度线）只能用 `SCREEN_LAYERS`。**地图、角色、UI、CG 的归属见 `docs/RENDER-LAYERS.md`，不要在场景里写魔法 depth 或手写资源 key。
16. **资源随场景走**：内容场景只通过 `GameModule.requires` 声明资源，切场景必须走 `enterModule` / `launchStage`；`AssetService` 会在目标场景 `create` 后释放旧 bundle（`core`/`ui` 常驻）。禁止跨场景 `prefetch`，禁止场景里手工 `textures.remove` / `cache.*.remove`；验收看 `__AVM__.assets.bundles()`。
17. **状态型 cue 不得挂在单行台词显示上**：行 cue 的现状是**只有 `bgm` 属于状态型**，`cg` / `fx` / `emotion` 属于表现型（分类真值：`src/story/dialogue.ts` 的 `DIALOGUE_CUE_KINDS`）。状态型 cue 只能由节点/阶段收尾的幂等归约（`reduceStateCues` → 场景 `flushStateCues()`）给出，**「跳过」与自然过完必须走同一条收尾并补状态型 cue**；表现型跳过时**不得**补播。以后加目标/检查点这类世界状态（往 `DialogueStateCues` 加字段）同样走归约，不许挂在行显示上；新增 cue 先在分类表里表态（漏分类 `pnpm typecheck` 直接失败），并补「每个 lineIndex 都当跳过点」的单测；禁止在 `skipDialogue()` 里硬写某首曲子。契约见 `docs/CUE-CONTRACT.md`，护栏 `test/dorm-stateful-cues.test.ts`。

18. **立绘必须与说话人对位（金殿）**：谁开口，屏幕上就只能是那个人的立绘。对位表 `PALACE_SPEAKER_PORTRAIT`（`src/story/ch01-palace.ts`）+ 归约 `reducePortraitForSay()` 是唯一判定，场景在 `say` 分支调用 `alignPortraitForLine()`；**不要靠手写 `portrait` act 记住换脸**（2026-11-18 的「周全的台词配郑卿的脸」就是这么来的）。旁白不换脸；没立绘的角色（矿工）开口时收脸，不许顶上一张。新增说话人必须在表里表态，护栏 `test/palace-portrait-speaker.test.ts` 会逐句走时间线。

19. **台词换行遵守行首禁则（2026-11-21）**：一句台词太长要翻页时，**页与页之间优先在句末标点断开**；**任何换行（翻页、页内折行、渲染层按宽度折行）后，新行第一个字符不能是标点**——只有前引号 `「『“` 与前书名号 `《〈` 例外。判定唯一源 `isForbiddenLineStart()`（`src/story/dialogue.ts`，按 Unicode `\p{P}` 分类，不手写标点表）；翻页在 `paginateText()`（`src/story/dialogue-player.ts`），页内只做孤行控制 `balanceDialogueLine()`，真正按字宽折行在框架 `rewrapOverflowingLines()`（vendor 补丁，两边判定要对拍）。**数字/英文词（`32.47%`、`TEAR-27`）是不可拆 token**（`isTokenChar()`）：翻页时整词留在上一页，渲染折行时整词换行。**金殿过场也走同一套分页**（`PalacePlayer` 的 `say` 交给 `paginateText`/`balanceDialogueLine`，点击顺序=补全本页→翻页→推进时间线）。新增/改写台词不用手数行，护栏 `test/dialogue-linebreak.test.ts` 会把**全部剧本**逐页折一遍。规则与取舍见 [台词排版](docs/DIALOGUE-TYPOGRAPHY.md)。

19a. **人名不要带方框（示亡号，2026-12-15）**。对话、改名、记录、金殿定格、战斗与伪装等界面都不许单独给人名加封闭框或矩形底。用文字颜色、字形描边、开放短线和独立菱形区分。多信息面板与操作按钮保留整体边框。公共对话栏沿用同一个姓名 `Label` 供小白改名使用。见 [台词排版](docs/DIALOGUE-TYPOGRAPHY.md) 和 `test/name-open.test.ts`。

20. **暗场/黑场演出不要用黑色画「压边、暗角、遮挡」**：世界层已经是黑的，黑色压在黑色上等于没画
    （2026-11-21 黑场胁迫 v1 实测：黑边与分带暗角完全看不见）。要表达「画面被夹住」，用**亮的冷光软边**
    ——canvas 线性/径向渐变贴图，不要用 Graphics 同心圆或一叠矩形条（会露出色带/像相框）。
    同一段的音效也有坑：心跳素材 `ch01_dark_heartbeat.mp3` 是**一组两记**，按 `120000/bpm` 排组、
    用 `rate` 对齐组内间距；按 `60000/bpm` 逐记排会叠三层、听起来像心律不齐（实测）。
    六拍数值表在 `src/story/ch01-dark-scene.ts`，表现层 `src/ui/dark-pressure.ts`，契约见 `docs/CUE-CONTRACT.md` §4.7。
    收尾的「压趴下 → 喘气 → 撑起身」：趴姿是**临时贴图层**（`zhou_prone`），起身走
    `CH01_GETUP_PERFORMANCE`；任何跳过/收尾/重开都必须取消压趴延时器并 `clearPronePose()`。

21. **对话必须有人物立绘，且对位只有一张表（2026-11-24）**：寝室 / 御膳房 / 金殿 / 战斗的每一句台词，
    谁开口屏幕上就是谁的半身贴图；战斗里的插入对话（`src/story/ch01-first-battle.ts`）**不再用居中模态卡**，
    改用与剧情同一个底部 `buildDialoguePanel`（672×300、打字机、分页、点任意位置补全/继续）。
    - 对位唯一真值是 `src/story/portraits.ts` 的 `SPEAKER_PORTRAITS` + `reducePortraitForLine()`；
      场景只调 `DialoguePortrait.alignForLine(line)`，**不许在场景里写「谁说话挂哪张脸」的 if**。
    - **旁白不挂立绘**（2026-11-25 用户要求）：有脸就收；下一位说话人重新上脸，同一个人紧接着再开口时走 soft 原地淡回来（不滑入）。明确没立绘的人（新闻主持人＝CG 里的人）给 `null` 收脸；**未登记的说话人一律收脸**，
      并由 `test/dialogue-portrait-registry.test.ts` 报错——加角色必须先在表里表态。
    - 带 `cg` / `blackout` / `dark` 的行不叠立绘（画面已经由 CG / 暗场承载）。
    - 立绘是**屏幕层**：`PortraitLayer` 必须 `setScrollFactor(0)`。御膳房相机跟着玩家滚动，
      漏了这行立绘会被滚出画面（2026-11-24 实测：寝室/金殿正常、御膳房只剩黑边）。
    - 立绘 PNG 720×900 RGBA、透明底、左右留边。**2026-11-25 起透明图一律用 Seedream 5.5 原生 Alpha**
      （游戏素材大师 `keyBackdrop=transparent` + `arkModel=doubao-seedream-5-5-*`），**不再生成绿幕再抠像**
      （视频仍绿幕）；老素材的绿边兜底工具 `tools/despill-portrait.py` 保留。按角色共用程度分三个 bundle：
      `ch01.portraits`（周全/小白/矿工，四个场景共用）、`ch01.kitchen`（老麦/老肯）、
      `cutscene.ch01palace`（郑卿/楚公公/侍卫/周全慌张）。key 统一 `img.char.portrait.*`。
    - 对话结束/跳过/进菜单必须 `portrait.hide()`，SHUTDOWN 必须 `destroy()`（场景实例会复用）。
    - **情绪差分**（2026-11-25）：周全有平常/皱眉/震惊/快乐/尴尬五张，郑卿有平常/震惊/得意/尴尬四张，
      小白有平常/思索（`thinking`，命名段运算时）两档；
      台词用 `DialogueLine.portraitEmotion`（行 cue，表现型）指定，缺省 = 角色默认脸。
      表在 `SPEAKER_PORTRAIT_EMOTIONS`，切换由 `reducePortraitForLine` 统一给出；**换表情是同一个人
      原地换图（`soft: true`，不播入场滑入），换人才播入场**。金殿周全用的是被按跪慌张特写，不套差分。

22. **追击速度必须有下限，站桩怪也要能追（2026-11-29）**：`PatrolUnit` 的追击速度 =
    `max(def.speed × 1.7, CHASE_MIN_SPEED=265)`（`src/map/core/patrol.ts` 导出唯一真值）。
    **不要退回 `def.speed * 1.7`**：站桩怪 `speed: 0` 会变成「视锥扫到你却原地不动」，
    巡逻 100×1.7=170 又比玩家走路 250 慢（走路就能甩掉，惩罚为零）。
    追击位移走 `advanceChase()`（先直奔、再按主轴绕，不能穿墙）；`provoke()` 是「被同伴喊到」的唯一入口。
23. **场景实例是复用的：遭遇战的一次性闩必须在每次进入时复位（2026-11-29 实测）**。
    御膳房 `init()` / `resetState()` 必须 `this.encountering = false` 且 `this.clearedEnemies.clear()`，
    否则打完一场回来再遇怪**永远不触发战斗**（旧 bug），或者下次从标题重进时那只怪终身不刷。
    战斗结束回御膳房要落**遇敌点**（`retry.point`），不许再回 `room.spawn`；
    回来给 2.5s「目光不涨警觉」的宽限。护栏 `test/kitchen-encounter-lifecycle.test.ts`（源码级）。
24. **多怪编制 / 先手 / 援军只在 `src/battle/` 算（2026-11-29）**：怪数 = 同时追击数 × 2（场上上限 4，
    其余进 `BattleSetup.reserve`，死一只从舞台边缘补一只）；`initiative:'party'` = 我方每个单位先动一次，
    `'enemy'` = 敌方先动一次，先手回合**不推跑条**；援军没清空不算胜利。
    场景只消费 `BattleEvent`（含新的 `reinforce`），不得自己数怪/排序。图鉴按 `codexId`（类型）记，
    `id` 里的 `#n` 只是第几只。护栏 `test/battle-initiative.test.ts`。
25. **地图级「警觉度」与每只怪的 `alert` 是两套东西（2026-11-29）**：前者是 `src/map/core/exposure.ts`
    的 0..100 共用槽（被任何目光扫到就涨，满格＝被梦域吐回本次进入点，不触发对话，见规则 41j），
    后者是 `PatrolUnit.alert`（决定 `?`/`!` 和要不要追）。只在 `explore` 阶段累积；
    速度常数（10..24/s、上限 42/s、衰减 12/s）是实测调出来的——**不要调回 22..46/70**，
    那样两只怪 1.4 秒就把人吐出去，「被抓进战斗」这条主路径几乎走不到。
26. **潜行只能贴墙、下蹲贴图、更慢（2026-11-29）**：判定唯一真值 `src/map/core/cover.ts`
    （离挡视线的 `#` ≤0.9 格才能进、≤1.25 格才保持；`o` 不算掩体）。场景只调
    `player.setCrouch()` + `canStartSneak/canKeepSneak`，不要在场景里另算距离；
    缺下蹲素材时 `PlayerActor` 静默退回站立（只保留降速），不阻断玩法。
    **底部「潜行」键不可用时不显示（2026-12-20 用户原话：「潜行不可用时，按钮应该不显示。」）**：
    显隐 / 文案唯一真值 `src/ui/sneak-action.ts`（`sneakActionVisible(on, ready)` = 潜行中或墙边可开始；
    `sneakActionLabel`：潜行中「潜行·开」、可开始时「潜行」）。御膳房 / 慈宁宫两套探索 HUD 都只在
    `visible` 为真时显示按键，并在原槽位留同尺寸 `Spacer` 占位（另外两键不跳到拇指底下）；
    不再出现「潜行·贴墙」死键。护栏 `test/sneak-button-visibility.test.ts`。

27. **`init()` 与 `resetState()` 的分工（2026-11-29 实机 bug）**：`create()` 里会先 `resetState()`，
    所以**任何从 `init(data)` 读进来的 retry payload（遇敌点 `point`、已清怪 `cleared`）都不能在
    `resetState()` 里清**——一清就等于没读，玩家打完一场被扔回出生点、打死的怪复活。
    规则：retry 相关状态只在 `init()` 清；`resetState()` 只管「一次运行内、与本次进入无关」的字段。
    护栏 `test/kitchen-encounter-lifecycle.test.ts`（源码级）。
28. **偷袭 / 被追上的转场（2026-11-29）**：两段都要走 `src/ui/dream-warp.ts`（旋涡 + `camera.rotateTo` + 白闪）。
    转场期间必须**冻结世界**（`warping` 早退）、**隐藏 Compose 页面与原生屏幕层**（警觉条/追兵箭头/红边/提示）——
    相机会旋转，不隐藏的话 HUD 与原生标记会跟着歪。收尾 `onShutdown` 必须 `warp.destroy()`。
    同一次遭遇里 `expel()` 与进战斗不能同时触发（两者都切场景），`expel()` 要检查
    `encountering / warping / strikePlaying`。
    **2026-12-12 补（御膳房实测）**：只隐藏 Compose 页面与屏幕层**不够**——警觉条（`drawAlertMeter()`）和
    追兵箭头（`drawChaseHints()`）**每帧被重画**，只在 `enterBattleWithWarp()` 里 `setVisible(false)` 一次，
    下一帧就又被打开、跟着相机歪。所以这两处改成**按 `warping` 每帧收敛**（`!this.warping` 才 visible）；
    场景在转场里还会一并收掉**摇杆**（`setJoystickVisible(false)`：`VirtualJoystick` 只有
    「禁用 = 变暗」没有显隐，只能直接动它的 `base` / `knob` 两块 Graphics）、提示字与金圈。
    （收层是**场景**的事，`dream-warp.ts` 自己只画旋涡 / 扩散环 / 压边光并拧相机。）
    旋涡的压边也从纯黑矩形换成 `addEdgeLight` 的**冷光软边**（`0xdff2ff`、带宽 260、峰值 alpha 0.6、ADD；
    黑压黑等于没画，见规则 20）；`reduced` 下整段只留白闪。护栏 `test/beautify-wp4-kitchen.test.ts`。
29. **每帧写坐标的系统不能用 tween 直接改这个坐标（2026-11-29）**：`updateXiaobai()` 每帧
    `setPosition(player ± offset)`，所以小白的漂浮只能 tween 一个**偏移量**（`xiaobaiBob`）再由 update 合成；
    直接 tween `image.y` 会被下一帧覆盖（和 §5 的 PairActor 抢贴图是同一类坑）。

30. **角色进度只有一份真值：`RunState`（2026-11-30）**。等级 / 经验 / 当前 HP / 背包 / 持续 buff 存在 `RunStateV1`（`src/rpg/run-state.ts`），
    战斗队伍只能由 `buildPartyFromRun()` 生成；**禁止在 `src/battle/data/` 再手写玩家 hp/atk/crit**。
    属性全部由 `statsForLevel()` 算，存档不存派生值。
    经验 / 暴击 / 意志 / 道具公式的唯一真值在 `src/rpg/`；`src/battle/core/` 只消费。
31. **HP 战斗之间延续，不每场满血（2026-11-30 用户拍板）**：战斗开始用 RunState 当前 HP，胜利后写回；
    战败回满血（否则回遇敌点会 0 HP 重开）；升级时最大生命增加多少，当前生命加多少。
    **战败也发经验**（2026-12-12 邮件 uid=257）：只发「本场本该获得的经验 ×10% 向下取整」，
    且回满血按**结算后等级**的上限（升级→加满）。规则真值 `defeatExperience()`（`src/rpg/exp.ts`）+
    `settleBattle()`（`src/rpg/run-state.ts`），口径与失败结算卡见 §54。
    **存档版本仍是 v1**，角色进度是 `SaveDataV1.run` 可选字段，不做 v1→v2 迁移；旧档没有 run 就按 Lv.1 新周目。
32. **暴击必须走确定性随机**：`rollCrit()` 用 `battleRandom(seed, seq, attacker:target:skill:crit)`，
    禁止 `Math.random()`；闪避优先于暴击；AoE 每目标单独掷；`crit` 字段默认 0，旧数据/测试行为不变。
    暴击率 `9x²/(9x²+160x+6500)`、暴伤 `(8x+100)/9%` 的锚点（10→10%/20%，100→80%/100%）有单测，别手改常数。
33. **意志 / 技能 / 待机**：意志上限 = 意识强度（`2 + floor(level/10)`），战斗开始满格；
    技能消耗 `SkillDef.willCost`（解离突刺 1，普通攻击 0）；移动/防御/待机/战斗物品 +1；防御中受击每次 +1；
    攻击（含攻击道具）不回复。技能不足时 UI 置灰，**普通攻击/待机是保底动作，不能出现无牌可打**。
34. **道具三个入口互斥**：`field` 探索背包 / `battle` 战斗物品按钮 / `attack` 攻击技能窗道具页；
    攻击道具绝不能出现在战斗物品按钮里。持续型探索 buff 最多同时 3 个、同名未消失不能再用；
    每场战斗结束（胜或败）剩余场次 −1。床/桌一次性战利品必须走 `grantPrepLoot()` 幂等归约，跳过对话也要发。
35. **新增/改这些系统后至少跑**：`pnpm check`；战斗舞台 `?stage=battle.ch01.kitchen&phase=mid&hud=0`
    看五键、意志、物品、技能窗；角色面板看当前 HP/暴击；旧档（无 run）读档不崩；预览模式不写 `avm.run.v1`。
    细节与验收清单见 `docs/DESIGN-RPG.md`。
36. **醒来 CG 停在「点击才继续」（2026-12-03 用户要求）**：战后 `CH01_AFTER_INTRO` 首行的
    `cg: wake` 是**停帧门**——首句打完只武装（`src/story/ch01-wake-cg.ts` 的 `reduceWakeCgHold`），
    CG 留在屏幕上、不推进台词、不排自动播放；玩家下一次点击（点屏 / 交互键 / 回车）才消费标记、
    收起 CG 并演坐起。**不许**在「打字完成」分支里直接 `startWakePerformance()`——它第一件事就是
    `cg.hide()`，CG 会退回到「只停留打字那一下」（用户报的「很短暂」）。打字没打完的点击仍然只是补全本页；
    `prefers-reduced-motion` 与自动播放都不能绕过；「跳过」必须走 `release`（清标记、收 CG、坐姿回站立）；
    `resetState()` / SHUTDOWN 要复位标记（场景实例复用）。护栏 `test/dorm-wake-cg-hold.test.ts`，
    契约见 `docs/CUE-CONTRACT.md` §4.9。醒来 CG 本身已按用户要求**水平镜像**（郑卿的床对齐寝室地图右侧），
    见 `docs/ASSET-CREDITS.md` §11.6。

37. **准备阶段（prep）跟小白开口是「出发前枢纽」，不是直接出发（2026-12-03 邮件 uid=233）**：
    先播小白开场句 → 四选项菜单（`openStoryChoice`，按钮**不写编号**）→ 选项 1/2 播完**回到同一菜单**，
    选项**始终都在**（这不是 after 段那张「问过就消失」的提问清单，别复用 `inquiryMenuItems()` 的消失语义）；
    只有最后一项「准备好了。」播完才走白闪 + `finishPrep()`。
    **2026-12-05 新增第 3 项「我再去准备一下。」**：`pickPrepChoice()` 返回 `resumesRoam: true` + 空台词 + `stage:'roam'`，
    场景只关窗、`syncControls()` 还控制权，**不许调 `startDialogue()`（没有台词）、不许碰 `flow`**；「准备好了。」必须留在最后。
    台词真值 `src/story/ch01-prep.ts`，状态机 `src/story/prep-hub.ts`；
    选项 1 的零食台词（「还好留了点零食……」/「我记得宿舍里有些零食……」）按背包三样（`itemCount()` 的
    `spicy` / `bun` / `flour`）二选一，判定是纯函数，场景里不许写 if；选项状态**不进存档**
    （读档回来从四选项重来，对话中不得写进度）。黄色系统行是表现型行 cue `systemNote`
    （在 `DIALOGUE_CUE_KINDS` 里表态）：`speakerLabel()` 收掉「系统」二字、`TONE_TEXT_COLOR.system`/
    `SYSTEM_NOTICE_COLOR` 给主题金色系黄（`colors.focusRing` #f0d79a），**不要在场景里手写颜色**。
    `prep` 仍然不是合法预览 phase（别为验收扩 `CH01_PREVIEW_PHASES`），验收从 `phase=naming` 一路点进 prep。
    护栏 `test/ch01-prep-hub.test.ts`。

38. **「对话一结束就弹选项」必须延后一拍（2026-12-05 实测）**：对话框 `onDone` 里**同步** `openStoryChoice()`，
    玩家按 Enter/Space 推进最后一句时，同一次 keydown 会被 Compose 的键盘源交给刚聚焦的按钮——
    选项瞬间被选走，超时窗口形同不存在（御膳房第五幕第一版就是这样：还没看见「看，飞机！」就直接刺杀成功）。
    现在 `openAnswerChoices()` / `openFlightPrompt()` 都先置 `promptPending` + `delayedCall(120)` 再弹窗，
    `promptPending` 同时算进 `restoreControl()` 的 blocked。**以后任何「对话/演出结束立刻弹选项」都照这个模式做**，
    或在选项层提供 autoFocus:false（见 `MODAL_NO_AUTOFOCUS`，结束卡用的是那条路）。
    护栏：`test/ch01-kitchen-follow.test.ts` 的源码级用例（窗口常量/重开点/复位/延时弹窗）。
    **2026-12-12 按调用点分流（回归实测）**：`openStoryChoice` 新增 `autoFocus?`——**寝室 prep 四选项 / 提问菜单传
    `autoFocus: false`**（推进对话的那一下 Enter 不选走第一项）；**御膳房的限时应答 / 看飞机走缺省 `true`**
    （第一项自动聚焦，Enter 一键应声）。一度给所有选项层都套了「不自动聚焦」，实测御膳房应答变成
    「按 Enter 没反应、2.5 秒后超时白涨疑心」（`.evidence/beautify/regress/kitchen-acts.log`），所以**限时应答
    绝不能关自动聚焦**。护栏 `test/beautify-wp5-menus.test.ts`（「选项层」一节）。

39. **御膳房第四、五幕的时限/疑心/应答只有一份真值（2026-12-05 v1.5 落地）**：
    `src/story/ch01-kitchen-follow.ts` 的 `FOLLOW_DISGUISE_MS`（60s）/`nextSuspicion`/`followTurnsEarly`/
    `flightArrivalLines`/`FLIGHT_KILL_TRANSFORM_INDEX` 是唯一判定；场景只做走位、弹窗与播台词。
    倒计时**只在 `update()` 的世界推进段扣**——对话/选项/菜单/地图/演出分支都提前 return，天然暂停；
    不要再写第二条 `time.delayedCall(60_000)` 计时线。**任一应声都行，只有超时 +1**；不要退回「三题各一个正解」。
    详情与验收 URL 见 `docs/CH01-KITCHEN-SCRIPT.md` §4。

40. **躲藏点的 `at` 必须是可站立地板，提示/金圈位置用可选 `marker`（2026-12-05 邮件 235）**：
    `enterHide()` 会把玩家挪到 `at`，`at` 落在墙里 = 出藏时卡在墙里；想让金圈贴着柜门，就给
    `HideDef.marker`（可以落在物件格），`updateNear()` 的提示/金圈与房间视图调试圈都读 `marker ?? at`。
    别为了移动金圈把 `at` 改到墙上。

41. **网页端滚轮默认行为关闭、键位唯一（2026-12-05 邮件 236）**：`main.ts` 的 `input.mouse.preventDefaultWheel`
   必须为 `true`（否则滚轮会滚动/缩放页面）；偷袭键 `BACKSTAB_KEY='K'`、潜行 `Shift`，提示文案必须走
   `interactHint(attackVerbFor(...), BACKSTAB_KEY)`，不要在场景里手写 `[J]`/`[K]`。护栏 `test/kitchen-input-bindings.test.ts`。
   **2026-12-12 交互提示去重（只做了寝室）**：寝室世界里那条同名提示文字整条删掉（`ch01-dorm-scene.ts` 不再有
   `promptText`——它和右下按钮重复，又必然压住 228 设计 px 高的主角），世界里只剩**金圈**（`highlightRing`）
   + §53 的追踪星标；键位提示全部放进**右下交互按钮**，文案走 `interactHint()`（`src/ui/interaction-hint.ts`：
   桌面 `[E] 翻看小说`、触屏只动作名）。按钮宽 `INTERACT_BUTTON_WIDTH=258`（`src/ui/ch01-hud.ts`；
   最长文案「[E] 翻找自己的床」实测 203px + 36px 图标 + 间距与两侧 6px 内缩 = 257，250 时图标被挤到 29px）。
   **2026-12-14 A07 起御膳房也跟进了通用交互提示**：世界里的 `promptText`（`showPrompt()`）已删，
   靠近交互物/躲藏点只留金圈；底部三键的 `interactLabel` 改由 `interactHint()` 写
   （桌面 `[E] 查看传膳门`、触屏只动作名）。
   **2026-12-14 A08「偷袭与攻击状态强化」**：攻击目标头顶不再写 `[K] 偷袭` / `[K] 攻击`
   （`backstabText` 已改名 `attackBadgeText`），只写 `◆ 目标名 · 背袭/交战/先手/遭遇`
   + 脚底高亮环——它回答「锁定了谁、现在什么状态」；动作名与键位只在底部攻击键
   （桌面 `[K] 偷袭` / `[K] 攻击`、触屏只动作名）。反馈与结算同源：`updateNear()` 与 `onAttack()`
   都读 `engagementFor()`（内部唯一调用 `resolveEngagement()`），**不许**在 UI 侧另写背后/警觉判定；
   颜色由 `attackToneColor()` 取主题令牌（灰/暗红/金/琥珀/朱红），伪装期仍是隐藏攻击键 + 同尺寸占位。
   护栏 `test/beautify-wp2-hud.test.ts` + `test/ch01-kitchen-interact-dedup.test.ts`；
   A08 另加 `test/attack-target.test.ts` + `test/ch01-kitchen-attack-feedback.test.ts`；
   契约见 `docs/CH01-ACCEPTANCE.md` §17（A07）/ §18（A08）。

41a. **探索目标交互点优先不能吃掉风味交互（2026-12-16）**：寝室交互点选择唯一真值是
    `pickInteractableNear(room, feet, targetId)`（`src/map/core/room.ts`，场景 `pickNear` 只转调）。
    「当前目标在半径内优先」要求目标半径不得覆盖其它交互点的有效站位：`zheng` 半径 75（150 会盖住书桌/窗前，
    开局站在上面全部变成「叫醒郑卿」，用户实机反馈）。改半径先跑 `test/map-room.test.ts` 的目标优先护栏。

41b. **攻击键从「攻击」变「偷袭」的提示只走公共件（2026-12-20）**：用户原话「当按钮从攻击变成偷袭时，
    增加音效提示，并且按钮出现阴影，以及边缘有类似霓虹彩灯的光照流转。」
    - **视觉**：两套探索 HUD 的 `actionKey()` 在 `tintSource` 分支统一调
      `decorateAttackButton(button, state)`（`src/ui/attack-button-fx.ts`）：阴影 Graphics 插在 Button 子节点最底、
      灯晕（ADD）与彩灯灯芯（普通混合）叠在最上；沿圆角矩形周长等弧长排一圈彩灯，相位推进时颜色与亮度波峰
      一起绕边。几何/时长纯函数在 `src/ui/attack-button-plan.ts`，彩灯色带只在
      `src/theme/attack-neon-colors.ts`（十六进制只允许出现在该主题文件）。每帧读 `button.appliedRect`，
      换手 / 换布局 / 旋转自动贴合；`prefers-reduced-motion` 下相位冻结为静态彩灯 + 静态阴影；
      **禁止**在 HUD / 场景里再写私有阴影 / 流光 Graphics。离开背袭态立即收掉，不占位、不改命中区。
    - **音效**：两场景统一 `this.backstabCue = new AttackOpportunityCue()`，在可操作帧
      `sync(ready, attackState.value)`（`src/ui/attack-opportunity.ts`，内部仍是 `OpportunityCue` 的边沿判定）。
      只在「可操作且进入背袭」的那一帧响一次；菜单 / 对话 / 教学 / 演出期间 `ready=false` 不消耗不重置，
      返回后不重播；真正离开背袭条件再回来才再次提示。`audioDirector.playOpportunity()` 播专属
      `UI_OPPORTUNITY_KEY = 'audio.sfx.opportunity'`（`core` bundle 的 `ui_opportunity.mp3`，合成脚本
      `tools/make-opportunity-sfx.py`），**不再复用点击音变调**；静音 / 音量设置照旧生效。
    - 护栏 `test/attack-button-fx.test.ts`（纯函数 + 两 HUD/两场景公共接线 + 资源 key）；实机数据、截图与 GIF
      见 `docs/CH01-ACCEPTANCE.md` §64；证据 `.evidence/attack-fx/`。

41c. **背刺 10 秒变身时攻击槽变「恢复」（2026-12-20 邮件 uid=265）**：用户原话「当周全处于变身状态下时，
    攻击按钮变成恢复按钮，点击后变回原本样子并恢复攻击能力。」
    - **唯一映射** `src/ui/attack-slot.ts` 的 `attackSlotMode({ backstabDisguise, scriptDisguise })`：
      剧本善变（御膳房第四幕 `disguised`，60 秒）优先 → `hidden`；否则背刺 10 秒变身
      （御膳房 `stealthDisguised` / 慈宁宫 `disguiseActive(disguise)`）→ `restore`；否则 `attack`。
      两套 HUD 都只调 `attackSlotPresentation()` 取文案 / 图标 / enabled / tint：
      恢复态同一槽位、同尺寸、可点，桌面 `[K] 恢复`（`formatKeyHint('恢复','K',touch)`）、触屏 `恢复`，
      图标用常驻 `UI_ICON_KEYS.back`，不挂偷袭霓虹流光 / 机会音效（`AttackOpportunityCue` 只看 `attackState`，
      变身中仍为 `none`）。**禁止**在 HUD 里再写一套变身判断或写死 `'恢复'`。
    - **恢复入口**：御膳房 `onAttack()` 在守卫之后先走 `restoreStealthDisguise()`，与 `tickStealthDisguise()` 到点
      共用 `endStealthDisguise()`（幂等：先判状态，清 `stealthDisguised` / `stealthRemainingMs=0` / `stealthCastKind=null`、
      收电子屏、销毁 `disguiseBody`、放出本体贴图、白闪 + 变形音效）；`this.disguised` 为真时只清 10 秒状态、
      不拆第四幕剧本替身（理论重叠分支）。慈宁宫 `CiningEnemies.restoreDisguise()` 与到点共用
      `endDisguise(true)`（`wasActive` 在清状态前抓；幂等）；场景 `attack()` 先调 `restoreDisguise()`
      再走 `attackLabel` / `attack()`。**不要**把恢复键接进第四幕剧本善变（会破坏跟随 / 应答 / 疑心 / 过场节拍）。
    - 护栏 `test/attack-slot.test.ts`（纯逻辑 + 两 HUD 公共接线 + 两场景恢复入口 / 幂等 / 理论重叠分支）；
      实机证据与说明见 `docs/CH01-ACCEPTANCE.md` §65、`.evidence/email/265/`。
41d. **慈宁宫六项修改（2026-12-25 邮件 uid=277）**：
    - **G2 触发点**：`src/story/ch01-cining-guide.ts` 的 `atCiningSunkenBridgeView()` / `CINING_G2_VIEW`
      （cols 16–32 × rows 42–46）——刚进南岸三岔（rows 48–57）不再播，走上池心石堤、水下沉桥进入画面才播
      （用户截图站位约 `[24,45]`）；仍是每帧收敛、只播一次写 `guidesSeen`。别再改回 `inCiningZone('southBank')`。
    - **开幕刺杀后的 10 秒善变**：`finishOpening()`（自然播完 / 跳过同一收尾）调
      `CiningEnemies.beginStoryEunuchDisguise()`：身份 `CINING_STORY_EUNUCH_ID='story:eunuch'`、无掌花标记、
      `flowerIdentity=false`（铜镜验身不通过）、HUD 名牌由 `ciningDisguiseDisplayLabel` 的剧情身份表给「太监」、
      10 秒走现有 `tickDisguise`/`endDisguise(true)`（倒计时只在世界推进段扣，对话/菜单冻结）；纯运行时状态，
      不进 `CiningState`/存档；读档 / 战斗返场 / 再次进入（`openingEntry !== 'play'`）不经过 `finishOpening` 不会重复。
    - **善变不阻塞引导（2026-12-26 邮件 uid=280 修订）**：用户原话「善变状态一般情况下不应该影响对话、剧情的触发」。
      `canPlayGuide()` 不再看 `disguiseId`、没有 `allowDisguise` 之分，只保留 `enemies.busy || enemies.underWatch`
      （出招/被盯/追击）、`hardPaused()`、`dialogue !== null`、`openingActive` 拦截；瞬时被拒事件
      （`mirror-rejected → G3-W`、`lock-rejected → G3-E`）、常驻位置/状态引导（G1/G2/G3-W-R/G4/G6/G7 等）与
      `playObservation()` 同口径放行。开局 10 秒 `story:eunuch` 太监善变中走到 `row <= 66` G1 立即触发
      （不再等变回本体）；`nextCiningGuide()` 的 G3-W-R 只排除 `disguiseId === CINING_FLOWER_ID`
      （正顶着掌花太监身份还能过铜镜，不算「没赶上」），其它善变（太监 / 金吾卫）不阻塞。对话打开期间世界冻结，
      `enemies.update()` 不推进 → 变身倒计时冻结；播完从剩余时间继续倒数到点变回本体。护栏
      `test/ch01-cining-guide.test.ts`、`test/ch01-cining-mail277.test.ts`；实机证据 `.evidence/email/280/`。
    - **G7 等石狮落位**：`CiningLionTurn.settled`（`elapsed === goal*stepMs`）→ `CiningLionVisual.settled` →
      `CiningPuzzles.lionsSettled`；场景传 `nextCiningGuide(..., { lionsSettled })`，动画未落位时 G7 不播
      （读档 / reduced 瞬时落位时 `settled=true` 可立即触发）。`flowing` 仍要求 `aligned && settled`。
    - **屋檐/墙体 overhead 纵深机制（物品 5 通用防复发）**：`tools/compose-cining-map.py` 把 `draw_walls` 实际画到的
      墙格按行合并、跨底图块切开输出 `CINING_MAP_OVERHEAD`（55 段，源矩形 + 世界矩形 + `bottomY`，不新增图片资源）。
      `src/world/cining-overhead.ts` 是唯一契约：`ciningOverheadDepth(bottomY)` 直接走 `characterDepth`（与
      `ciningPropDepth` 同表）、`ciningOverheadReveal(keys, visible, explored)` 与立物/石狮雾三态同源（不写死雾值）；
      `ciningOverheadCells()` 把 55 段展开成**逐墙格**（1652 格、48×48 源像素 → 96×96 设计 px）裁帧：
      `CiningGarden.buildOverhead()` 从同一张底图纹理按格裁帧、按 `ciningOverheadDepth((row+1)*96)` 重绘到角色带，
      `syncOverhead()` 按格收敛雾态（整段共用一张图会因一格可见点亮整段 → 穿雾漏光，必须按格）。
      新增任何高出地面的墙檐/屋顶/立物都必须走这张 y 表比较，不要写魔法 depth；底图合成改了墙就重跑 `compose-cining-map.py`。
      护栏 `test/ch01-cining-mail277.test.ts`（55 段元数据覆盖/不重叠/块内、逐墙格裁帧 1652、SE/SW 石狮问题位置纵深回归、
      按格雾三态不穿雾、garden 裁帧/静止不重算/销毁）。
    - **已探索雾**：`CINING_FOG.exploredAlpha` 0.13 → **0.039**（×0.30）；`unknownAlpha=1`、visible=0 与全部派生路径不变。
    - 护栏 `test/cining-fog.test.ts`、`test/cining-garden-reveal.test.ts`、`test/ch01-cining-guide.test.ts`、
      `test/ch01-cining-opening.test.ts`、`test/ch01-cining-mail277.test.ts`；实机证据 `.evidence/email/277/`。
41e. **慈宁宫空气墙修复与海棠树冠遮挡半透明（2026-12-26 邮件 uid=281）**：
    - **空气墙**：用户原话「这里有个空气墙，删掉。」截图站位 = 西花院北侧靠墙走廊（[6,48]，相机死区 180×270 导致镜头略偏右下）。
      实机按住 → 从 [6,48] 只挪 9px 就被 `o` 挡在 [7,48]；按住 ← 从 [8,48] 只挪 7.5px。根因：`lowwall` 的碰撞格 [7,48]/[7,49]
      是 1×2，而绿篱 `hedge-h` / 玉簪 `hosta` 贴图锚在 (712,4808) 一带、只覆盖 row 49（及 row 48 底部）——
      [7,48] 上半截在视觉上是空砖地，是看不见的空气墙。修法：`CINING_ROOM_ASCII[48][7]` `o` → `.`，`CINING_PROPS` 的 `lowwall`
      只保留 `[7,49]`。**不要**动 [7,49]（绿篱本体仍挡路，`test/cining-map.test.ts` 有 [7,50] 向上被挡的护栏）；**不要**把碰撞扩成贴图宽度
      （贴图横跨 cols 6–8，花妖巡逻 `flower` 沿 row 50 走 [8,50]→[5,50]，扩宽会堵死巡逻）。改 CINING_PROPS 后重跑 `tools/compose-cining-map.py`：
      新的 lowwall 连通块 bbox 仍是同一底边中心 → `hedge-h@7,50` / `hosta@7,49` 锚点与探针不变、`cining-map.gen.ts` 与其它图片零 diff
      （compose 会顺带重写 0ebea99 误删的 `public/assets/img/map/ch01/cining/silk-2.webp`，随后 `pnpm assets:scan` 把它的 catalog 条目补回，
      否则 `assets:check` 会报「catalog 缺少 silk-2.webp」）。
      护栏 `test/cining-map.test.ts`（row 48 cols 4–15 全可走、可达性、[7,49] 仍 `o`、无 `lowwall@7,48`）、`test/cining-visual-coherence.test.ts`（lowwall 只剩 `7,49`）。
    - **树冠遮挡 → 半透明**：用户原话「在角色被树遮挡时，树应该变成半透明，以便让玩家观察。」唯一真值 `src/world/cining-tree-occlusion.ts`：
      `ciningActorBodyRect(feet, metrics)`（角色可见身体 bbox：贴图显示尺寸左右各收 14%、顶收 2%、底收 1%，不含脚下光圈）、
      `ciningTreeInFrontOfActor(treeBaseY, actorFeetY)`（`ciningPropDepth`/`characterDepth` 同表严格大于；平手不算）、
      `ciningTreeCanopyCoverage(body, probes, 96)`（立物元数据预计算探针格 × 权重求交集面积 / 身体面积）、
      `ciningTreeOccludesActor()`（纵深在前 且 覆盖 ≥ `CINING_TREE_OCCLUSION_COVERAGE` 0.25）、
      `ciningOcclusionFade(level, target, dtMs)`（淡入 160ms / 淡出 280ms、dt 夹 120ms）、
      `ciningTreeAlphaWithOcclusion(revealAlpha, occlusion)` = `revealAlpha × (1 − k × (1 − 0.4))`。遮挡时树不透明度 0.4。
      只用真实 `CINING_MAP_STANDEES[].probes`（盛花 36 格 / 枯枝 28 格），不读像素、不新增资源；盛花树遮挡格 = 树冠核心 16 格
      （[8,49]、[7..10,50]、[8..11,51]、[6..11,52]、[11,53]），北侧 row 48 走廊（树梢只擦到 ≤5%）与树南侧（树在角色后面）不触发。
      `CiningGarden` 接线：`buildStandees` 按 `CINING_MAP_TREES` 的 x/y 只给两株树建 `TreeCanopy`；`buildSilk` 把红绸挂到同一棵树冠
      （`canopy.silk = silk`，树半透明时红绸同步淡出，不悬空）；`update()` 在 `isWorldPaused` 早退**之前**每帧调 `syncTreeOcclusion(dt)`
      ——**不得**把它塞进 `syncStandees()` 的静止闸门（visionRevision/explored/actorCol/actorRow 不变时人在同一格内微移，遮挡仍要逐帧更新）；
      `syncStandees`/`ciningRevealForPreparedCanopy` 的白雾三态 **不变**：`reveal.visible=false`（unknown）→ 不判遮挡、alpha 恒 0；
      explored/visible 的 `reveal.alpha` 是上限（explored 淡出档 0.961 → 被遮挡 0.3844）；`reduced` 下照常生效（可读性不是动效）；
      `debug().trees` 暴露 `{id, alpha, baseAlpha, state, visible, occluded, occlusion, silkAlpha}` 与 `treeOcclusionPasses` 供验收。
      只覆盖玩家（含善变替身：身体位置仍是 `ctx.player.position`）；敌人/其它角色暂不参与（树冠仍会盖住敌人，未在本次范围）。
      护栏 `test/cining-tree-occlusion.test.ts`（纯逻辑 + 真探针格 + 假场景驱动真 `CiningGarden`：淡入淡出、静止闸门内同格移动、unknown 不显形、
      explored 上限、枯树同规则、reduced、源码接线）；`test/cining-garden-layers.test.ts` 的「人站树冠下整棵 alpha 1」旧断言改为 uid=281 口径
      （reveal 仍 visible/baseAlpha 1，遮挡淡到 0.4）。实机证据 `.evidence/email/281/`（脚本 `verify-mail-281.mjs`，`MODE=before|after`）。
41f. **慈宁宫开局顺序：先到前面看看 → G2 → 才许去左右院（2026-12-26 邮件 uid=282）**：
    - **顺序**：用户原话「这里这段剧情不应该在完成左边解谜之后触发。」——旧版玩家可以先绕到西/东院解谜，回池心才补播 G2。
      新流程：G1（`row <= 66`）→ `g2go`（G1 之后走出南夹道 `row <= 57`：周全「可算走出夹道了。前面一片水光……先到前面看看。」/小白「建议：先沿中央青砖路直行，确认前方的情况。左右两侧的岔路，等看清前面再作打算。」）→
      到达池心石堤入口触发 G2（九句原文不动）→ 之后才允许左右解谜。`CINING_GUIDE_IDS` 含 `g2go`（在 `g1` 与 `g2` 之间），`CINING_GUIDE_SCRIPTS.g2go` 2 句、`forwardBlock` 1 句（`CINING_FORWARD_LINE = '先到前面看看吧。'`、`CINING_FORWARD_OBJECTIVE = '到前面看看'`）。
    - **HUD 目标行**：`ciningGuideObjective(state, stageObjective)` 在 `ciningForwardGuidePending(state)`（`!guidesSeen.includes('g2') && !ciningSideProgressStarted(state)`）时返回「到前面看看」，否则返回机关阶段目标；场景 `update()` 用它，`syncQuests()` 在 pending 时把 `questViews` 置空（不提前显示「照镜开西侧花门」也不画西侧星标）；G2 后恢复现有 `ciningPuzzleObjective` 阶段目标（如「到西花院，照镜验身开西侧花门」）。
    - **G2 新触发区**：`CINING_G2_VIEW = { colMin: 23, colMax: 25, rowMin: 45, rowMax: 47 }`、`atCiningBridgeApproach(tile)`（旧名 `atCiningSunkenBridgeView` 为别名）。旧 `cols16–32 × rows42–46` 作废；`nextCiningGuide` 的 G2 条件为 `ciningForwardGuidePending(state) && atCiningBridgeApproach(tile)`，有左右线进度或 g2 已看不补播。
    - **左右分支软屏障（只在 `updateMovement` 结算，不改 `RoomDef` 碰撞/寻路/巡逻）**：纯判定 `ciningForwardBranchSide(tile)` 按真实 48×72 ASCII 划出西支路（`rows 41–57 cols ≤15` ∪ `rows 52–54 cols 16–17`）与东支路（`rows 41–57 cols ≥33` ∪ `rows 52–54 cols 31–32`）；中央通道（`rows 48–51 cols 18–30`、`rows 52–53 cols 18–19/22–26/29–30`、`row 54 cols 18–30`、`rows 55–57 cols 18–30`、石堤 `row 47 cols 23–25`）不在拦截区。
      `ciningForwardEntryBlocked(state, from, to)` 只拦「非分支 → 分支」的入口（pending 且 from 侧为 null、to 侧非 null）；已在分支内的旧档/异常摆位不传回、放行。
      场景 `updateMovement()` 先 `moveWithCollision` 得候选位置，`forwardGuardBlocks(from, next)` 为真时再试 X-only / Y-only 单轴滑动（`moveWithCollision` 结果，必可站、不穿墙），两轴都被拦就原地不动；随后 `if (this.forwardBlockArmed && this.startForwardBlockDialogue()) this.forwardBlockArmed = false;`。斜向不能溜进分支。
    - **阻止对话**：`startForwardBlockDialogue()` 复用 `startDialogue()`（`this.dialogue` → `hardPaused()` 冻结世界/输入），`activeGuideId='forwardBlock'`、`guideLog` 逐句记录、**marks 为空、不写 `guidesSeen`**，逐字台词 `CINING_GUIDE_SCRIPTS.forwardBlock = [周全「先到前面看看吧。」]`（只有这一句）。可重复触发；`forwardBlockArmed` 在松手（`!moving`）或未被拦的移动帧重新武装，按住不放时只拦不连弹，松开再按才再弹；被出招/被盯/追击（`canPlayGuide()` 为假）时静默拦回、下次尝试仍会拦。`debugSnapshot().guides` 暴露 `forwardPending / forwardBlockCount / forwardBlockArmed` 供验收。
    - **旧档兼容**：`ciningSideProgressStarted` 看 `westDoor/eastDoor/westBridge/eastBridge/hasKey/northOpen/completed` 任一为真；`ciningForwardGuidePending` 为假 → 不拦、`ciningGuideObjective` 返回阶段目标、`nextCiningGuide` 不播 g2go/g2。`legacyCiningGuideIds()` 在 `explored || progressed` 时补 `g2go`（与既有 `g1/g2` 一起）。`guidesSeen` 已有数组但缺 g2 且已有左右线进度的中途存档同样按已过开局引导放行。
    - 护栏 `test/ch01-cining-guide.test.ts`（剧本 id/句数 79、g2go/forwardBlock 逐字、G2 新触发区与旧区不触发、G1→g2go→G2 顺序、HUD 目标、左右分支几何逐格、入口拦截/放行、旧档兼容、白名单 `g2go`、场景接线：`ciningGuideObjective`、`syncQuests`、`updateMovement` 在 `player.moveTo` 前调 `forwardGuardBlocks`、单轴滑动、`startForwardBlockDialogue` 不写 `guidesSeen` 且可重复）；实机证据 `.evidence/email/282/`（`verify-mail-282.mjs` 52 项断言全过 + `baseline-before-282.mjs` 修复前 HEAD 对照）。

41g. **慈宁宫 SE 石狮底座压住屋檐：底图烘焙顺序修复（2026-12-26 邮件 uid=283）**：
    - 用户原话「这里石狮子的底座还是把下面屋檐盖住了，应该修复。」实机站位：慈宁宫四狮水庭、任务「转动四尊石狮，让水绕庭一周」、玩家 [29,28] 朝上、SE 石狮 [28,27] 在左。
    - **根因（不是纵深顺序）**：运行时石狮容器 depth=1345（`ciningPropDepth(base.y+12)`），覆盖底座的 overhead 格 [27,28]/[28,28] depth=1363（`ciningOverheadDepth(2784)`）、`visible=true`、alpha 0.961/1、displayList/renderList 都在石狮之后——但 `tools/compose-cining-map.py` 的 5a 四狮基座（圆形石台 + 回纹圈）原本在 `A.draw_walls` **之后**才烘进底图：SE 石台（源 px `cx±42, cy-30..cy+34`）下缘溢进 row 28 墙格 [27,28]/[28,28]，把屋檐顶缘画成石台像素（`terrain-3.webp` 的 [28,28] 格顶部 14 源行 208 个石台浅色 px）。uid=277 的 overhead 从同一张底图裁帧重绘，只是把「石台压檐」的错像素又画一遍（setTint 实测该格确实盖在石狮容器之上，只是内容错）。
    - **修法**：`compose-cining-map.py` 把四狮石台烘焙挪到 `A.draw_walls` 之前（4a，注释写明原因）；墙格内成为干净金瓦屋檐（[28,28] 顶部 14 源行：gold 77→281、pale 208→2），运行时 overhead 格（同一张 `ciningOverheadDepth(bottomY)` 纵深表 + 按格雾态，机制不变）即可盖住石狮底座下缘。重跑 compose 仅 `public/assets/img/map/ch01/cining/terrain-3.webp` 变化（其它 7 块、水饰、`cining-map.gen.ts`、save 缩略图零 diff）；`silk-2.webp` 仍保留。
    - **范围**：四尊中仅 SE 石狮 [28,27] 的底座矩形与墙格相交（[27,28]/[28,28]）；NW [20,19]、NE [28,19]、SW [20,27] 底座与任何墙格都不相交，无同类问题（实机四尊各截一张确认）。合法前后关系不变：墙在石狮北侧（row 26 底缘 2592 → depth 1338 < 1345）时石狮仍画在屋檐前。
    - **护栏** `test/ch01-cining-mail283.test.ts`：PIL 读 `terrain-3.webp` 断言 row 28 墙格顶部无石台浅色像素且金瓦仍在；compose 源顺序（石台循环在 `A.draw_walls` 之前、墙后不再画石台）；用真 `CiningGarden` + 真 `CiningLionVisual` + 真视野函数（[29,28] 朝上，`[28,28]` visible / `[27,28]` explored）断言两格 `visible=true`、alpha 0.961/1、`depth(1363) > 石狮容器(1345)`、按 depth 排序在石狮容器之后；另外三尊无墙格相交。实机证据 `.evidence/email/283/`（`verify-mail-283.mjs` MODE=before/after、`board-mail-283.jpg`、`zoom-before-after-283.png`、`report-before/after.json`）。

41h. **背刺掉落改为得手即直接获得（2026-12-26 邮件 uid=284）**：
    - 用户原话「偷袭后不再掉落物品让玩家拾取，掉落物在偷袭后直接获得。」
    - **唯一公共策略**：`src/rpg/drops.ts` 的 `grantDirectDrops(drops, at, duplicate, hooks)`（纯函数、不依赖 Phaser）：空掉落 → `'empty'`；`duplicate` → `'duplicate'`；`hooks.collect(drops)` 成功 → `hooks.showCard(drops, at)` + `hooks.notify(grantedDropNote(summary))` 返回 `'granted'`；写盘失败 → `hooks.fallback(drops, summary)` + `hooks.notify(DIRECT_DROP_FALLBACK_NOTE)` 返回 `'fallback'`（不静默丢奖励）。文案唯一真值 `grantedDropNote(summary)` = `已获得 ${summary}`、`DIRECT_DROP_FALLBACK_NOTE` = 「背刺奖励入包失败：存档写入失败，掉落已留在地上」、`DROP_RETRY_FAILED_NOTE` = 「拾取失败：存档写入失败」。两场景只提供 `collect` / `showCard` / `notify` / `fallback` 钩子，禁止再在场景里另写一份直接入包或提示文案。
    - **御膳房**：`onAttack` 的 stealth 分支 `removeClearedEnemy(target)` → `recap.ambushes++` → `grantBackstabDrops(target.battleKind, targetPos, target.def.id)`（仅 `firstClear` 时）→ `beginStealthDisguise(...)`。`grantBackstabDrops` 走 `dropsForKitchenKind` 真值（不改数量/档位）→ `grantDirectDrops`：`collect: (drops) => this.bag.collect(drops)`、`showCard: (drops, position) => getExplorePickup(this, this.reduced).showDrops(drops, position)`、`notify: (text) => this.flashKitchenNote(text)`、`fallback: (drops) => { this.spawnGroundDrop(drops, at, sourceId); audioDirector.action('reject'); }`；**不再生成可见地面掉落物/星晶/名称提示/「拾取掉落」交互**（正常路径 `groundDrops` 恒为空）。仅 `bag.collect()` 写盘失败才落一条可拾取地面掉落兜底，玩家按 E 重试 `pickUpGroundDrop`（成功 `grantedDropNote(summary)`）。幂等：`clearedEnemies`（`firstClear`）+ `grantedBackstabDrops`（`init()` 清，与 `clearedEnemies` 同生命周期；只有 `outcome === 'granted'` 才 add）+ 兜底 `groundDrops` 的 `sourceId`。`GroundDrop`/`spawnGroundDrop`/`findNearGroundDrop`/`pickUpGroundDrop`/`removeGroundDrop` 及 `updateNear`/`interact`/`debugSnapshot` 的地面掉落分支**仅服务失败兜底**（最小必要代码，不删）；`__avmKitchen()` 新增 `grantedDrops` / `note`。
    - **慈宁宫**：`finishBackstabLive()`：摘怪 → 持钥者 `placeKeyDrop` → `grantBackstabDrops(live.spec, position)` → `addCleared` → `beginDisguise` → `updateAttackLabel`（**`grantBackstabDrops` 在 `addCleared` 之前**，以 `isCiningCleared(state.cleared, spec.id)` 作为 `duplicate`——重进/重播/重复调用不重复发）；`grantBackstabDrops` 走 `dropsForCiningKind` 真值 → `grantDirectDrops`：`collect: (drops) => this.ctx.bag.collect(drops)`、`showCard: (drops, position) => getExplorePickup(this.ctx.scene, this.ctx.reduced).showDrops(drops, position)`、`notify: (text) => this.ctx.notify(text)`、`fallback: (drops) => this.spawnLoot(spec, at, drops)`；正常背刺**不再 `spawnLoot`/生成 loot 地面标记/出现「拾取掉落」**；写盘失败才 `spawnLoot` 落一条 `loot` 兜底标记并在 `pickup()`/`collectLoot()` 重试入包（成功 `grantedDropNote(summary)`，失败不销毁标记）。`buildMarkerContainer` 的 loot 分支仅服务失败兜底、key 分支原样保留。
    - **双齿铜钥不变**：它是机关关键物、不属于「掉落物」——`placeKeyDrop` / `ensureKeyMarker` / `collectKey` /「拾取双齿铜钥」/ `state.keyDrop` 存档 / `restoreKeyDrop` 补偿 / G3-E 台词（「若从背后解离他，铜钥会落在地上，别忘了拾取」）全部保持原地面主动拾取。
    - **护栏**：`test/ch01-kitchen-backstab-drops.test.ts`（重写 19 条：`grantDirectDrops` 5 条纯逻辑行为护栏——成功 `collect→showCard→notify 已获得`、失败 `collect→fallback→notify 失败提示`、duplicate/空掉落零调用、慈宁宫 `guard-cining` 真值；源码级：直接入包接线、不再 `spawnGroundDrop`、幂等三层、失败兜底与重试、`grantedDrops`/`note` 快照、清除与重置）、`test/cining-enemies-wiring.test.ts`（`grantBackstabDrops` 经 `grantDirectDrops` 直接入包、`finishBackstabLive` 不再 `spawnLoot`、loot 仅失败兜底、钥匙路径不变）、`test/explore-attack-shared.test.ts`（背刺分支断言改 `grantBackstabDrops`）；实机证据 `.evidence/email/284/`（`verify-mail-284.mjs` 56 项断言全过，4 张 390×844 截图）。

41i. **普通矿工三单位 / 临时状态 / 防御协议 / 遭遇战蚀变（2026-12-28 用户拍板）**：
    - 三种普通矿工模板唯一真值 `src/battle/data/miner-units.ts`：遭遇战版 `clear`（72 HP / Lv4 / 攻 12 / 速 14 / 防 4 / 追击，技能 铁臂横扫 / 钻头突进 / 核心脉冲）、`patrol`（60 HP / 攻 11 / 速 16 / 防 3 / 闪 3 / 暴 8 / 追击；信息优势 / 侦查攻击）、`guard`（78 HP / 攻 12 / 速 11 / 防 5 / 追击；铁拳进攻 + 被动防御协议）；金殿第一场剧情战 `battle.ch01.first` 的 120 HP / 攻 16 / 速 20 不动。
    - 临时属性修正：`BattleUnit.statuses`；`effectiveCrit` / `effectiveDodge`（`src/battle/core/status-effects.ts`）是唯一口径，`rollCrit` / `tryDodge` / 状态面板共用；同 id 刷新不叠加；目标完成一次自己的行动后 `remainingTurns − 1`，`appliedSeq` 防同回合自增益立即到期。信息优势 +8/+8、侦查攻击 −6/−6（被闪避/打空/目标死亡不施加）；AI 辅助分支：相邻没有伤害招可用才放、不相邻有 AOE 先 AOE 再辅助；`buff` 目标为除自己外有效暴击最高的存活友方（平局 id 字典序），无其他友方时给自己。
    - 防御协议纯函数 `src/battle/core/guard-protocol.ts`：玩家单体 `attack` 命中判定前，目标同阵营、相邻 1 距离、带 `miner.guard.protocol` 的存活守卫按 id 升序各掷 30%（`battleRandom` key `guard-protocol:<guard>:<ally>:<attacker>:<skill>`），首个成功者与目标换位，攻击改按守卫结算；全站位 AOE / 粉包 `attack-item` / 守卫自己被打不触发；事件 `guard-swap` →（`dodge`）→ `attack` / `enemy-skill`。不要绕开 `planGuardProtocolSwap` 在场景里另算概率。
    - 遭遇战蚀变：`applyMinerInfiltration(setup, seed, {rate?})`（`src/battle/data/miner-infiltration.ts`）只认 `arena: kitchen|cining`，每只幻影（含 `reserve`）独立按 `MINER_INFILTRATION_RATES`（当前两图 0.10）掷骰，命中后等概率 1/3 取 `clear|patrol|guard`，`id` 不变、其余换矿工模板；`setup.infiltrations` 记变化前名字/art；`intro.target` 保持原幻影名。场景开场卡关闭后播蚀变特效再换贴图，首次（设备级 `battle.minerInfiltration`，跨周目不再播，预览不落盘）播四句对话（`src/story/ch01-miner-infiltration.ts`），之后才 `beginTurn`。预览 `infiltrate=1|0` 可强制/关闭，`skip=1` 直接以变化后形态开打。
    - 金吾卫不再叫「矿工伪造」：显示名「金吾卫」、codexId `guard-cining`（旧档 `guard-forged` 在 `parseCodex` 里迁移）、按正常幻影掉忧虑残片 ×1 + 碎屑 ×1；`miner.clear-unit` 遭遇战掉落改勤奋残片 ×1 + 碎屑 ×2，新增 `miner.patrol-unit` / `miner.guard-unit` 同表。矿工 art `miner` 八向/头像/帧条 2026-12-28 移入 `battle.common`（三场共用），`miner-patrol` / `miner-guard` 在 `battle.kitchen`（慈宁宫 dependsOn 复用）。
    - 素材口径（2026-12-28 Q 版三头身重生成）：三种矿工静态图 **320/272/448×400**（图高 371 / 底 394）+ `displayScale: 0.458`（与周全同档）+ `shadowWidth` 80/76/104；清除帧宽 320 是 Q 版大头盔 bbox 276 宽所必需，勿退回 272（会把首帧压矮到 365）。**2026-12-28 晚攻击全面美化（当前最终）**：6 条技能帧条全部是 MiniMax-H3 AI 动作序列，均 **12×340×400（4080×400<4096）**：sweep `smy77s6cec9af1a`(hit5,originX .69565,scale 1.0306)、thrust `smy77nakw2b689d`(5,.69339,1.0848)、quake `smy77nal372a6ac`(5,.66828,1.2408)、scout `smy77nalb4e71d0`(5,.62609,1.0192)、info `smy77nali196ff4`(4,.6064,1.1968)、fist `smy77s6c422f6e4`(4,.56618,1.3156)；`BATTLE_MINER_ATTACKS` / `BATTLE_MINER_PATROL_ATTACKS` / `BATTLE_MINER_GUARD_ATTACKS` 是唯一真值。**`BattleStrikeStrip.scale` 只在 `BattleActor.playStrike` 出招期间乘到 baseScale，`finishAttack()` 必须恢复 baseScale**，不得写进站姿/朝向。
    - **命中/施法叠加特效** `src/ui/miner-strike-fx.ts`：命中回调且 `!event.dodged` 时 `playMinerSkillImpactFx`（清除/巡逻/守卫五招各有独立分支），info 施法前 `playMinerInfoCastFx`（雷达环+信标连线）；`seed=this.seed+this.state.seq`、透传 `actionSpeed`/`reduced`；**禁止 `cameras.main.flash` 与 `Math.random()`**，一次性图形全部自毁。护栏 `test/miner-strike-fx.test.ts`。
    - **幻影→矿工蚀变特效/音效**：`src/ui/miner-infil-fx.ts` 两段式（蓄力 360ms：暗红地环/胸口红环/红青故障条/红火星；`replaceEnemyActor` 后显形：白/金/红三环+竖向光柱+故障条+金白红火星+钢灰碎片，新矿工从 1.16×站姿 alpha 0.28→1 280ms `Cubic.easeOut` 落位）；`animateInfiltration` 播 `audio.sfx.battle_infiltration`（`battle_infiltration.mp3`，1.595s 24kHz mono，`battle.common`；Seed-Audio job `fmy78iyjcb6d244`/take `kmy78jelv842f30`，ffmpeg 裁头尾+3.2dB+限幅），**不再用 `sfx.blink`**；首只音量 0.64/后续 0.5、rate 1.15，`reduced` 下仍播且只留静态图形；不用全屏闪白。护栏 `test/miner-infiltration-fx.test.ts`。
    - 护栏 `test/battle-miner-units.test.ts`、`test/ch01-miner-infiltration-wiring.test.ts`、`test/battle-codex.test.ts`、`test/rpg-drops.test.ts`；验收截图/证据 `.evidence/miner-infiltration/`。

41j. **两探索地图警觉条统一 + 满格回「本次进入落点」（2026-12-28 邮件 uid=286）**：
    - **公共警觉条唯一实现**：纯几何/配色/分档/呼吸在 `src/ui/explore-alert-bar-plan.ts`，Phaser 绘制在 `src/ui/explore-alert-bar.ts`。御膳房与慈宁宫都只 `new ExploreAlertBar(this, { reduced: () => this.reduced })` + `sync({ value, stage, safeTop, visible, warning, border })`，**禁止在场景里再抄一套胶囊/眼睛/刻度/颜色**；以后新探索地图直接复用同一组件。统一标准 = 御膳房美化版胶囊：屏幕层 `SCREEN_LAYERS.stamp`（光带 `LAYERS.cinematic - 10`）、顶部居中、`safeTop + 196`（实测页眉 161 + notice/状态行 161–189，留 7px 呼吸；184 会压住提示行）、40 高胶囊（surface/border）、26×26 `CH01_KITCHEN_ASSET_KEYS.ui.eye`（慈宁宫资源闭包已含 `ch01.kitchen`，不新增资源）、232×10 轨道、55%/80% 刻度、四档 calm 0x9be7c8/nervous 0xffd166/alert 0xff9d4d/critical 0xff5a4a、critical 呼吸（reduced/辅助色冻结）、colorAssist 斜纹/网纹+20 高、critical 文案「即将被梦域驱逐」+两侧光带。显隐由场景按各自口径算 `visible`（御膳房：卡面/对话/菜单/地图/教学/转场/战斗/结束等；慈宁宫：`hardPaused()`/`enemies.busy`），组件不 import 场景。
    - **徽标避让**：`EXPLORE_ALERT_ATTACK_TOP_RESERVE = 196 + 40 + 22 = 258`（不含安全区），kitchen 的 `topReserve` 与 cining-enemies 的 `ATTACK_BADGE_TOP_RESERVE` 都引用它。
    - **满格不再触发对话**：御膳房删掉 `startExpelDialogue` / `KITCHEN_NODES.expelled` 链与 HUD「跟小白说话」按钮；`expel()` 只做黑幕 +「梦境排斥」短提示，`EXPEL_RETURN_MS=900`（reduced 160ms）后自动 `reenter()`，期间 `phase='expelled'` 冻结世界/输入（`restoreControl`/存读档/任务面板沿用拦截），不等待点击。慈宁宫 `handleExpel()` 沿用白闪 180ms + 短提示「被梦域吐了出去，回到进入此地时的位置。」，`CiningEnemies.expel()` 不再另发旧落点文案。两图退回后清警觉、怪复位、给重入宽限（`REENTRY_GRACE_MS` / `resumeAfterExpel`）并恢复控制。
    - **落点 = 本次进入落点**：纯模块 `src/world/explore-entry-anchor.ts`（`captureExploreEntryAnchor`/`exploreEntryAnchorAtTile`/`exploreEntryAnchorTarget`），场景只存内存字段 `entryAnchor`，不写存档。御膳房在 `enterFromResolvedPhase()`（`startFromPhase` 收敛后）记录一次：首次 [6,55]；从慈宁宫返回 postgame [15,6] 朝下；战斗返场 retryPoint；读档落点；预览 spot。慈宁宫在 `applyEntryPosition()` 末尾按实际落点记录：[24,70] 朝上 / 战斗返场 `ret.point` / 读档落点 / 预览 spot。走动/传送不覆盖；下次重新进入重新记录。满格 `reenter()`/`handleExpel()` 用 `exploreEntryAnchorTarget(anchor)` 移动玩家、设置朝向并居中相机（缺失才回退 `room.spawn`）。
    - **DEV 预览验收后门**：御膳房 `?stage=scene.ch01.kitchen&phase=explore&fromCining=1` 走正式 postgame 分支（只改内存不写盘）；慈宁宫 `__avmCining.setExposure(0–100)`（`CiningEnemies.setExposureForPreview`）；两场景调试快照新增 `entryAnchor` / `alertBar`。不做面向玩家的后门。
    - 护栏：`test/explore-alert-bar-unified.test.ts`、`test/explore-entry-anchor.test.ts` + 更新 kitchen/cining 既有源码断言；实机证据 `.evidence/email/286/`（390×844 DPR2 Chromium：60/85 两图几何逐项一致、页眉/notice 不重叠、`fromCining=1` 满格无对话自动回 [15,6]、初始 [6,55]、慈宁宫 [24,70] 与 spot [24,68]、console error 0）。

41k. **巡逻矿工具名状态 & 小白图鉴双方/状态表（2026-12-28 邮件 uid=287）**：
    - **状态真值只有一份**：`src/battle/data/statuses.ts` 的 `BATTLE_STATUS_DEFS`（`precision` 精准 buff 暴击点 +8、闪避点 +8；`exposed` 露馅 debuff 暴击点 −6、闪避点 −6；均 `turns:1` 持续到目标下一回合结束）是名称/类型/数值/回合/说明的唯一来源。`skills.ts` 用 `statusId` + `statusModifierFor()` + `statusSkillSentence()` 派生，禁止在技能描述/`makeStatus`/UI 再抄一份数值或文案；`BattleStatus` 带 `kind` 与 `desc`，`id` 用状态 id（`precision`/`exposed`），`skillId` 保留施加技能 id；`status-apply` 事件带 `statusId/statusName/statusKind/statusDesc`，战斗记录/浮字/`statusLines`/图鉴状态表都显示状态名 + 增益/减益 + 效果 + 剩余行动。巡逻矿工数值/HP/攻/速/防/威力/冷却/AI 选招不动（「精准」保持 +8/+8、「露馅」保持 −6/−6，不收窄；若要按语义只改暴击/闪避须让用户拍板）。
    - **图鉴双阵营**：`buildBattleCodexEntries(setup, state, known)` 先 `state.party` 我方（实时 `hp/maxHp/level/atk/defense/spd`，`crit`/`dodge` 走 `effectiveCrit`/`effectiveDodge`，技能来自 `setup.party[].skills` + `resolveSkill()`；无技能显示「无」），再敌方按 `codexId` 去重；我方条目 id 前缀 `party:`、`side:'party'`，敌方 `side:'enemy'`。列表按我方/敌方分组、一屏最多 4 整行且视口按整项边界对齐（不切半行）；未知怪 `instances` 置空、`codexAttributes`/`codexVisibleSkills`/`codexVisibleInstances`/`codexRowSummary` 仍只给 `？？？`，详情显示「状态 ？？？」。
    - **状态表**：`buildBattleCodexStatusTable(state, activeBuffs)` 按当前 `BattleState` 生成我方每个单位 + 敌方每个存活实例（同 `codexId` 多只标 `名称#n`）的当前 buff/debuff、状态定义说明表与 `run.activeBuffs` 持续效果；`buildBattleCodexView(setup, state, known, { activeBuffs })` 给弹窗一次性快照。列表底部 `codex-status-open` → `view:'status'`（`battle-codex-status` Scroll 0 位移 Column；空态明确显示「当前没有生效中的 buff / debuff」），来源只给单位名不泄露未知怪技能；`BattleCodexHandle` 保留 285 接口并扩展 `view:'status'`、`openStatusTable`、`selectedSide`。调用点 `battle-ch01-scene.ts` 的 `openCodex()` 必须传 `this.run.activeBuffs` 给 `buildBattleCodexView`。
    - **护栏**：`test/battle-miner-units.test.ts`（状态真值/`makeStatus`/施加/刷新/到期/生效 +8/+8、−6/−6/事件字段/日志/`statusLines`）、`test/battle-codex-detail.test.ts`（我方条目/无技能空态/双方实时状态/状态表当前+定义+空态+快照刷新/`#n`/未知隐私/源码接线）；实机 `.evidence/email/287/`（390×844 DPR2 Chromium 85/85 通过、console error 0、localStorage 不变）。

41l. **坤宁宫（第一章第四节；2026-12-30 全面优化后口径，详见 §0 2026-12-30 段）**：
     - **真值与入口**：地图 `src/map/rooms/ch01-kunning.ts`（64×88，`KUNNING_POINTS`（`lions` 4 座 `[[29,37],[35,37],[35,51],[29,51]]` 为 `o` 且各 4 邻格可站）/`KUNNING_GATES`（门格坐标不变）/`KUNNING_ZONES`（`poolCore` 为四狮莲池区）/`KUNNING_CHESTS` 22/`KUNNING_PATROLS` 13 条（含 `yangxin.eunuch`）/72 立物（13 种，无 `flowerbed`/`stall`/`stele`/`draft-box`；5 处废稿堆复用 `edict-pile` 纸堆 144×94，石碑运行时资源已撤）；`kunningRoom(state)` 只切内门与养心殿门格）+ `tools/compose-kunning-map.py` 与 `src/world/kunning-map.gen.ts`；谜题 `src/map/core/kunning-puzzle.ts`（**四狮**：`KUNNING_LION_ORDER=['northWest','northEast','southEast','southWest']`，初值 `[1,0,3,2]` → 目标 `[2,2,0,0]`，按压 `[1,2,1,2]`，必须先 `edictClue`（0.1.132 起，见 41m））；水系表现 `src/world/kunning-waterworks.ts` / `kunning-puzzles.ts`（0.1.132 起移除石钵与长溢流管，改狮座贴岸短接水槽直接注池，见 41m）；表现 `src/world/kunning-puzzles.ts`（复用慈宁宫 `CiningLionVisual`（传本图 `mapHeight`）与 `CiningWaterways`（传 `links`），删 `kunning-heart.ts`，保留 `playHeartForm` 兼容别名指向 `playWaterConverge`）；状态 `src/app/kunning-state.ts`（`KunningState` 白名单 sanitize；`lions` 规整恰好 4 个 0..3，旧 6 项截前 4 并规整，`bossDefeated||jiangfeiForm||completed` 为真强制 `TARGET` 保持内门开启；其余 clear/tick/kunningRoomState 契约不变）；剧本 `src/story/ch01-kunning.ts`（16 段 77 行：`KUNNING_SCRIPT_IDS` 原 15 段保留 + `gateEdictRejected`；`KUNNING_CUES.waterConverge='water-converge'` 取代 `waterHeart`）；探索场景 `src/scenes/ch01-kunning-scene.ts`（`scene.ch01.kunning`；`__avmKunning` 快照含 `cgKey` 与 `puzzle.waterConverged`）；模块 `ch01Kunning.requires` 与舞台 `scene.ch01.kunning.requires` **含 `ch01.cining`**（复用慈宁宫狮/鱼/立物素材的前提）。慈宁宫北出口 G8 后直接进坤宁宫；坤宁宫南门洞返回慈宁宫 `{fromKunning:true}` 落北出口旁朝南，不重播 G8/开幕。检查点 `kunning.explore` / `kunning.done`，存档可用性/恢复计划不变。
    - **三场战斗（`src/battle/data/kunning-{battle,encounter,gate-battle,boss-battle}.ts`，核心 `battle/ai/slots/skills/drops/bgm`）**：普通遭遇 `buildKunningEncounter`（2×追击数、上限 4、仅 eunuch/guard、10% 矿工蚀变、BGM `ch01Battle`）；突围战静态 `CH01_KUNNING_GATE_BATTLE`（2 金吾卫+`guardReinforce{cap:4,everyActions:2,retreatAfterActions:4,retreatWhenFull:true}`：每 2 次金吾卫行动/每死 1 补 1 到上限 4；`guardActions>=4` 或满 4 且有增援 → `phase='retreat'` 并只发一次 `retreat` 事件）；Boss `CH01_KUNNING_BOSS_BATTLE`（蒋妃 120HP/攻10/防4/速7/闪0/暴5/Lv6 stationary，金吾卫 center、太监 upperRight+lowerRight；`noInfiltration:true`、`bossRules`、`fixedDrops` 幸福凝珠×1+识能碎屑×3、BGM `ch01KunningBoss`）。帝心所钟＝单体普攻/技能/攻击道具若目标为蒋妃且相邻存活友方 → 按 `KUNNING_REDIRECT_PRIORITY=[...MIDDLE_SEVEN_SLOTS,...CORNER_SLOTS]` 取首个代承（蒋妃 right 时 upperRight→center→lowerRight→upperFarRight→lowerFarRight），按承伤者重算防/闪/背袭，事件带 `redirectedFrom:'jiangfei'/redirectedTo`，AoE(all-slots) 不转；爱妃懿旨＝存活敌方<3 且冷却就绪且中七点/相邻有空位时按 `bossSummons%2` 交替召唤太监/金吾卫（满血 gauge0 朝左，入 `state.enemies`，`summon` 事件），`cooldowns[yizhi]=base+1=2` 抵消 `beginTurn` 预减，不能连发；凤袖斥退＝存活≥3 且与蒋妃相邻时 power .65 单点正面；蒋妃 HP≤0 立即 `phase='victory'`（随从不必清）。`SkillKind`/`EnemyIntent` 加 `summon`、`BattleArena` 加 `'kunning'`、`EnemyArtId` 加 `'jiangfei'`、`BattlePhase` 加 `'retreat'`。
    - **场景接线（`src/scenes/battle-ch01-scene.ts` + `src/battle/kunning-scene-plan.ts`）**：Kunning 舞台 `kunningCourt`、蒋妃美术 `BATTLE_JIANGFEI_ART`（0.458/371/shadow104，原 Q 版与周全同档；2026-12-30 用户二次真机反馈后已整套回退原 Q 版，不得改回写实 5.08 头身或 0.549 档）与帧条 `BATTLE_JIANGFEI_ATTACKS`（fengxiu hitFrame3 originX 0.71；yizhi hitFrame4 originX 0.5，均为原 Q 版帧条；manifest 为准）；`summon`/`reinforce`/`redirected` 事件；Boss 5-A 在首次真实攻击（`playerAttackActions>=1`）后播 4 行、5-B 在 Boss HP≤70%（84）后播 6 行，两者间隔至少一次玩家后续行动且均带跳过（0.1.132 起，见 41m），播话冻结输入、归零不补播；gate `retreat` 事件 → `handleKunningRetreat()` 播 `gateRetreat` 3 行 → 隐藏 HUD → 白闪 → `enterModule('ch01Kunning', {retry:'explore',victory:false,retreat:true,outcome:'retreat',battleId:gateId,cleared:[],point,carry:{...carry,run:this.run},preview})`，**绝不调 `settleBattleOnce`**（不判败/不发经验掉落/不出结算面板）。返场 payload 统一 `{retry:'explore',victory,outcome,battleId,cleared,point,carry,preview}`：普通遭遇 victory/defeat；gate defeat 落 `southWestSafe`；Boss victory `outcome:'boss-victory'`（探索场景播 5-C `bossFinish` 得蒋妃形态）或 defeat 落 `bossDefeatRespawn`。结算用 `dropsForSetup(this.setup)`；`phase=victory` 预览用 Lv10 `kunningBossVictoryPreviewRun()` 真打（打不赢退回 mid），`phase=mid` 用 `buildKunningBossMidPreview` 不挪 player 位置；三战返回/唤醒文案「回坤宁宫」。
     - **素材与美术复用（2026-12-30 返工定稿 + 0.1.131 二次审图）**：禁止 Pillow 画立物与徒手画狮（`tools/compose-kunning-map.py` 只读源 webp 烘 preview 与算 alpha 探针，`tools/kunning_art.py` 只留配色）；立物 9 类复用慈宁宫 `img.map.ch01.cining.standee.*` 键（`rockery/hedge/lantern/treeBloom/treeBare/reeds/peonyMain/peonyWhite/hosta`，源 webp 不复制，运行由 `ch01.cining` 提供），坤宁宫专属保留 `edictPile` 并新增 `flowerpot/censer/crane`（`KUNNING_ASSET_KEYS.map.standees` 同步映射；`stele/draftBox` 于 0.1.131 删除），旧 6 张坤宁宫立物 webp 与 `flowerbed` key 删除；水面装饰 `KUNNING_ASSET_KEYS.map.lotusCluster` 只摆水面不入碰撞；闪回 CG `KUNNING_ASSET_KEYS.cg.flashbackA/B` 进 `ch01.kunning` bundle（登记 `docs/ASSET-CREDITS.md` §53，蒋妃重生成 §54，二次返修 §55，`docs/RESOURCE-SPEC.md` 末节）。22 宝箱共用 `ChestView` + `chest-field.ts` + `chest_closed.png` 不变；`draft-box` 不再存在（5 处废稿堆改用 `edict-pile` 144×94，不放大宝箱）；`stall`/`flowerbed`/`stele`/`draft-box` 不得复活。正殿内门/偏门门扇为 `KUNNING_GATE_LEAF_TEXTURE` 竖向双扇（禁回退 `gateWoodLeaf` 横木板）；深黛配殿屋面为悬山青瓦大瓦垄（禁恢复放射扇面/浅灰垫边），院墙自由端有汉白玉端柱+黛瓦帽，匾额为宝相花+祥云卷纹（不是眼睛弧线）。
     - **表现硬约束（本轮踩坑固化）**：①`CgOverlay` 图片与分级层容器在组件内已设 `setScrollFactor(0)`，任何跟随相机的卷动地图复用它都必须如此（否则 CG 画到世界原点 `(w/2,h/2)` 镜头外）；`line.cg` 行显示统一在 `syncLineCg` 与 `alignForLine` 同步调用，自然完与跳过共用 `finishDialogue()` 必 `cg.hide()`，进战斗 warp/离图/shutdown 必 hide，`flashback-warm`/`flashback-shatter` 只允许外圈轻暖边光、绝不盖全屏卡片。②冻结帧提前 return 时 `update()` 公共段每帧收敛 `highlightRing`/`questMarkers`/`alertBar` 隐藏与 `objective` 清空（`canOpenQuests` 排除 dialogue 与 `cg.currentKey`），防探索蓝箭头/警觉条/黄字叠在 CG 上。③门扇/门框 depth 必须走 `characterDepth(hingeY+…, mapHeight)` 并按 `gateAlpha` 雾态收敛（放在 `LAYERS.props` 下会被雾/墙皮盖掉），`kunningOverhead` 帧名必须唯一（`koh-sx-sy` 1×1 格切块，旧 `run.index` 重名会错帧拉伸）且 `kunningOverheadDepth` 传 `mapHeight=88*96`。④树冠遮挡每帧 `syncTreeOcclusion` 推进（不走静止缓存闸门），alpha = `reveal.alpha × (1 − k×0.6)`，unknown 恒隐藏。
     - **护栏/取舍**：`test/kunning-{map,garden-occlusion,puzzle,state,waterworks,puzzles-wiring,enemies-rules}.test.ts`、`test/kunning-dialogue-cg.test.ts`、`test/ch01-kunning-{script,scene-wiring}.test.ts`、`test/battle-kunning-{boss,gate,encounter,scene-wiring}.test.ts` 等；`pnpm check` 321 文件 / 3462 用例全绿。保留既定规格：普通遭遇 `chase=true` 仍走 `ch01Battle`（`battleEntryBgmId` 未改）、`ExploreAlertBar` 组件外观与禁用态摇杆变暗（0.4）不动、`summarizeBattleText` 省略不动、敌人隔墙感知 `?` 淡剪影（`kunningReveal`）属玩法反馈保留。详见 `docs/KUNNING-IMPLEMENTATION.md` §13。

41m. **坤宁宫 UX 全面修复轮硬契约（2026-12-30，版本 0.1.132 / versionCode 133；覆盖 41l 旧值）**：
    - **四狮引泉正解与喷水**：正解 `KUNNING_LION_TARGET=[2,2,0,0]`（北二朝南、南二朝北，相向注池），初值 `KUNNING_LION_INITIAL=[1,0,3,2]`，按压 `[1,2,1,2]`。四狮常态喷水：未对齐狮水弧跟当前朝向洒在岸边青砖不进池，对齐且落位才进对应莲池（与 4-A「水全滋在渠外头」一致）。禁止恢复外圈井盖石钵、长溢流管「回」字框，以及狮座唯一朝向金色深槽（`CiningLionVisual` 传中性狮座参数，默认参数保证慈宁宫不变）。石狮视觉在无 dtMs 的对话/过场帧走 `puzzles.updateVisual(dtMs)` 推进，收尾用 `lionsSettled` 判定，`water-converge` 用 `forceSettleLionsToState()`，不得再让石狮定格错向或水花悬空。
    - **六幕引导单一真值与软顺序门控**：`src/map/core/kunning-guide-plan.ts` 的 `kunningGuidePlan` 是唯一派生器，HUD 目标行、任务列表 active 行 `target/detail/targetLabel`、自动追踪星标/箭头全部从同一个 plan 派生，禁止场景或 `kunningPuzzleStage` 另写一套目标推导。顺序：东北偏门外借行头（`yangxin.eunuch`，借行头推荐点 `[56,26]` 到偏门触发圈步行 ≤3s）→ 偏门突围 → 正殿内门撞心防 → 西墙偷听 → 东巷主手谕纸堆 → 莲池四狮 → 正殿内门主动交互「挑战蒋妃」→ 以蒋妃形态去偏门。顺序软门控 `trySequenceBlock`（未到阶段给台词/黄字提示、离开触发圈重新武装，沿用慈宁宫「先到前面看看」原则，不硬写死传送），`canTriggerStory()` 必须含 `!this.scriptPlaying && this.enemies?.underWatch !== true`（追击/搜捕中不自动弹剧情）。已对齐 Boss 未打时在内门改主动交互 `challengeBoss` 不自动拉进 Boss。
    - **手谕与 6 纸堆交互**：`clueFound` 整段（第 1–4 句，含小白第 2 句）保留手谕图卡 `clueOverlay`；中间 `pool-reveal` 远景池景拍暂收、下一句回补，整段结束/跳过统一收干净（推镜往返用 `panCameraRoundTrip`，中途截图阻塞测试不算 bug）。拿到 `edictClue` 后主手谕纸堆按钮必须接 `KUNNING_ACTIONS.viewEdict` 打开 `src/ui/kunning-edict-modal.ts`（不再零引用）。6 纸堆交互唯一真值 `KUNNING_PAPER_PILES`（`id: 'waste'|'draft.1'..'draft.5'`）：距离按纸堆本体 `pileAt` 中心算（≤1.85 格）并过 `hasLineOfSight`（禁隔墙翻纸），金圈画在纸堆上；按钮文案区分「翻找手谕 / 查看手谕 / 翻看废稿 / 重看废稿」。5 份废稿彩蛋文案真值在 `src/story/ch01-kunning.ts` 的 `KUNNING_DRAFT_DIALOGUES`（2 句，只单向暗恋零交流、不提前泄蒋字），读写入 `draftsRead`。情书特写卡按**全局行号** `globalIndex = currentLineOffset + event.index` 切 `ink`（gi=1）/`strike`（gi=2）/`null`（gi≥3），禁止读跨 cue 拆组后的局部 `event.index`。情书 CG 后第 7 句必须回周全立绘、不立裸 CG。
    - **演出时间线与规则 17**：探索侧多拍演出走 `src/world/kunning-beat-timeline.ts` 的 `KunningBeatTimeline`：相邻台词合组用 `DialoguePlayer`（`firstScriptLineIndex` 映射全局行号），纯 cue 拍独立步按 `KUNNING_CUE_TIMING` 停留，并行合并只准用 `KUNNING_PARALLEL_CUE_PAIRS` 白名单（禁止把 `jiangfei-run` 与 `jiangfei-freeze` 之类有因果先后的拍塞同拍）。cue 拍隐藏底部对话框、保留跳过与「点击画面继续演出」，点屏/按键只快进当前拍，`skipDialogue` 才整段跳过。**`runCue` 函数体禁止写 `this.state.*`**（源码护栏测试锁死），一切剧情状态（`barrierSeen`/`lionsSolvedSeen`/`jiangfeiForm`/`disguise` 解除等）在跳过与自然播完共用的 `finishDialogue`/`onDone` 幂等写；5-C 演出中只用 `visualFormOverride` 临时换装预览、收尾落 `jiangfeiForm=true`（表演中途点屏快进单拍走 `settleActiveShotVisuals` 收束到蒋妃形态）。
    - **心防与地图碰撞**：内门心防拦截走纯函数 `resolveKunningBarrierStep`（`src/map/core/kunning-barrier.ts`，只钳 `y` 在 `membraneY+36` 不改 `x`、停点 `canStandAt` 为 true、波纹与震动受 550ms 冷却限制），禁止用径向圆推回+每帧重开 shake。碰撞 `o` 只按立物**接地底座矩形**计算；树冠探针只供 `ciningTreeOccludesActor` 遮挡半透明，绝不进碰撞；`m`/`s` 可走格上禁止出现 `o`。宫门门叶纹理是「单扇竖高门」画布（门轴在外侧、铜环铺首靠中缝侧），左叶正常右叶镜像贴中缝，禁止把带居中铜环的整扇门贴到每片上（会变双宝箱）；新门洞净宽与落地门垛画在原碰撞格内。`edict-pile` 6 堆统一 144×94 不放大。
    - **存档、旧档与幂等防刷**：`KUNNING_POINTS.spawn=[32,84]`（离南门返回交互 `[32,86]` 2.0 格防开局误触）、`ciningReturn` 同守；非对话态 `onAdvanceKey` 不调 `interact()`；主动回慈宁宫直接 `leaveToCining()` → `leaveToCiningNow()`（0.1.143 起不再二次确认，`kunning-leave-modal.ts` 已删除；保留 ready/warping/expelling/pendingBattle/scriptPlaying 安全前置判断）。`saveProgress` 默认防低检查点覆盖高（仅 `startNewGame` 清档/寝室明确重看传 `force:true`），坤宁宫返回慈宁宫不覆写 `kunning.explore`，`completed` 用 `kunning.done` 且 `saveAvailability` 传 `ended:false`（通关可手动存档），`cutscene` 只在 `openingActive` 时置 true（普通对话不误报过场禁存）。`KunningState.puzzleRuleVersion`（当前 2）与 `fountainSolvedSeen` 持久化：`puzzleRuleVersion!==2` 且未过 Boss 的旧档重置 `lions=[1,0,3,2]`（兼容 0.1.127 六狮与 0.1.128–131 旧四狮，禁止直接 slice(0,4)）；4-B 需在莲池/内门附近且 `lionsSettled` 才播，触发即落 `fountainSolvedSeen=true`（不在南门重播强拉 Boss）。Boss 胜利结算立即落盘 `run.kunning.bossDefeated=true` 防重领固定奖励；探索进入时 `bossDefeated && !jiangfeiForm` 自动补播 5-C（幂等收尾写 `jiangfeiForm=true`、`hasWitnessedTransformation=true`）。
    - **战斗三包与公共组件**：敌方 AI 取技能必须走 `src/battle/core/enemy-skills.ts`（覆盖运行时 push 进 `state.enemies` 的召唤/增援，禁止只查 `setup.enemies` 静态表导致 0 技能不打人）；爱妃懿旨召唤冷却 `summonCooldown=2`（冷却 1 模拟 Lv4 胜率崩至 0.7%–24.7%）。帝心所钟：代承命中 `markEnemyKnown(redirectedFrom)`、提示/落点/面粉包全按承伤者属性与 `preview.targetSlot` 算、代承浮标+底栏摘要「帝心所钟·X代承」。突围撤退必须走 `settleBattleRetreat`（`src/battle/core/retreat-settlement.ts`，按 `itemsUsed` 扣背包、`tickActiveBuffs` 扣场次、HP 写结算值且下限 1 绝不回满；不调 `settleBattleOnce` 不发经验掉落），撤退落 `[32,68]` 播 `escapeReturn`。5-A 仅在 `playerAttackActions>=1` 触发、5-B 需 HP≤84 且距 5-A 至少一次玩家后续行动，插话必须有「跳过」并执行 `resolve-grip`/`guards-surge` 拍 cue。主动迎击 `kunning-enemies.ts` 把当前同批 `chase` 追击者（上限 4）一起带入 `clearedIds` 防回探索被余部围堵。
    - **公共 UI/立绘/排版**：`ExploreAlertBar` depth 遵守 `EXPLORE_ALERT_DEPTHS`（plate 7040 < eye 7041 < warning 7042），禁止同 depth 后建底板盖眼睛。`reducePortraitForLine` 同 key 但 `speaker` 不同（太监甲/乙、金吾卫甲/乙）返回 `soft:true` 原地切 `side`；蒋妃 4 张原生 Alpha 差分只登记 `SPEAKER_PORTRAIT_EMOTIONS['蒋妃']`（`frown/shocked/awkward/happy`），不给 `'周全（蒋妃形态）'` 登记以免同 key 串表情。坤宁宫剧本已接入 `test/dialogue-linebreak.test.ts`（行宽真值 `DIALOGUE_CONTENT_WIDTH=628`，禁止退回 676 注释值），不得出现 <5 字短尾孤行与行首禁则。
    - 护栏：新增 `test/kunning-guide-plan.test.ts`、`test/kunning-barrier-bounce.test.ts`、`test/kunning-airwall-regression.test.ts`、`test/kunning-beat-timeline.test.ts`、`test/kunning-story-trigger-guard.test.ts` 与更新后的地图/时间线/立绘/战斗测试套件；来源登记 `docs/ASSET-CREDITS.md` §56、`docs/RESOURCE-SPEC.md` 末节、`docs/KUNNING-IMPLEMENTATION.md` §15。

41n. **HUD 文字不压在最上层世界像素上（2026-12-31「地图」二字颤动）**：页眉（`buildStageHeader`）的衬底 `addHeaderScrim` 必须在页眉内容带内**完全不透明**（`HEADER_SCRIM_STOPS` 在 0..`HEADER_SCRIM_SOLID`=200 全是 1，数值表 `src/ui/hud-scrim-plan.ts`），且深度取 `LAYERS.headerScrim`(502)——高于全部世界雾层（`fog` 500、薄雾 501/501.6），低于角色与任务标记；**不得改回 `LAYERS.fog + 1` 或半透明渐变**。世界薄雾（`cining-fog.ts` 两层 TileSprite，tilePosition 逐帧漂移且随相机滚动）若从文字笔画下透出，字形边缘抗锯齿每帧混入不同底色，「地图」等 HUD 文字会看起来发颤。护栏 `test/hud-header-scrim-solid.test.ts`；验证法：真 Chromium 里对 HUD 文字区连续截帧求时间 std（移动中应为 0），或隐去世界层后逐帧比较像素。以后新增 HUD 文字/按钮放在页眉或任何世界层之上时，同样先确认底下没有逐帧变化的像素。

41o. **坤宁宫南门直接返回慈宁宫，不再二次确认（2026-12-31 邮件 uid=289，0.1.143 草稿）**：`src/world/kunning-scene-core.ts` 的 `leaveToCining()` 正式流程与预览统一——保留 `ready / warping / expelling / pendingBattle / scriptPlaying` 安全前置判断后直接调用 `leaveToCiningNow()`；禁止再出现 `openKunningLeaveConfirm`、`leaveModal`、`src/ui/kunning-leave-modal.ts` 或「返回慈宁宫？」「继续留在坤宁宫」确认文案。结局卡「返回慈宁宫」按钮同一入口 `leaveToCiningNow()`。护栏 `test/explore-ui-shared.test.ts`。

41p. **坤宁宫 4-B 蒋妃连续步行 & 蒋妃形态让路漫画气泡+跪迎（2027-01-01 邮件 uid=296/297，0.1.150）**：①4-B 蒋妃出场不得再瞬移/两段跳：动线唯一真值 `src/world/kunning-jiangfei-walk.ts`（起点 `innerGate` 格中心南移 `JIANGFEI_DOOR_STEP_OFFSET=52px` 门口台阶，终点 `pickJiangfeiMeetPoint`，可站格 BFS + 8px 全脚盒 string-pull），`Sample` 300ms 停顿 → 4380ms 匀速走完 → 停稳；`KUNNING_CUE_TIMING[jiangfeiRun]={holdMs:4800,reducedHoldMs:350}`，`fountainSolved-2` 停稳面向玩家后才出现；`finishJiangfeiRunLanding` 幂等清动线/无残留 tween；reduced 直接落位。护栏 `test/kunning-jiangfei-walkin.test.ts`。②蒋妃形态让路不得再出现「躬身让路/停步让路」等头顶文字：`yield.ts` 纯逻辑（近 3.0 格跪+气泡淡入 160ms、已跪 ≤4.5 格保持、>4.5 格起身淡出；`yieldGreetingFor(id,kind)` 确定性敬语：金吾卫「参见娘娘/参见娘娘金安/参见娘娘千岁」、太监「娘娘万福金安/给娘娘请安/愿娘娘凤体安康」；`yieldFaceRad(pos,player)` 指向蒋妃）+ `src/ui/yield-bubble.ts` 白底深描边漫画气泡（depth 3002，仅 `reveal==='full'` 显示）+ 跪迎贴图 `KUNNING_KNEEL_CAST` 16 key（`public/assets/img/character/kunning/kneel/{guard,eunuch}_<dir>.png`，224×400，游戏素材大师 image `imycg7wuh104ddc`/`imycg7wuq6cde1d` → sprite `pmycgat59be4e92`/`pmycgat5j991f28`；按 `assets-src/kunning/kneel/turn-map.json` 从 32 等分帧人工核对取帧；太监 turn.mp4 无朝左帧，`down_left`/`left`/`up_left` 必须镜像自 `down_right`/`right`/`up_right` 同帧（`mirror:true`+`mirrorOf`，manifest 记 `mirrored`），金吾卫 8 向为真实帧）；跪迎每帧面向蒋妃（`CiningEnemyActor.setKneeling(on, faceRad)` 记 `kneelFacingKey`，`updateAnimation` 按 `kneelFacingKey ?? facingKey` 取贴图），走远/退出形态清空并恢复原朝向站/走。覆盖 13 巡逻 + 2 偏门哨兵；冻结帧由 `updateYieldPresentation(dt)` 只推进表现层。护栏 `test/kunning-yield-bubble-kneel.test.ts`（15 条）、`test/field-enemies.test.ts`。

42. **切换场景期间加载页必须撑到新场景画完第一帧（2026-12-05 用户实机「跳过之后黑屏很久」）**：
    资源 `ready` 只代表**下载**完；新场景 `create()` 还要上传纹理、建房间/迷雾，桌面实测约 0.5s、
    手机上更长。加载页按 `ready + 120ms` 撤掉，这段就是纯黑；CG → 场景的静默门禁
    （`skipGateWhenReady` 命中缓存时 `ensure({show:'never'})`）更是**一页都不亮**。
    现在 `AssetService.beginHandoff(label?)` / `endHandoff()` 压住遮罩，`enterModule()` 在
    `scene.start()` 之后等两帧再解压（异常也要解压）；静默切换时主动亮一页「正在进入…」。
    `LoaderScene.endStandby()` 必须**无条件**撤页——静默路径没有 `ready → scheduleHide`。
    护栏 `test/loader-handoff-hold.test.ts`，细节与逐帧数据见 `docs/CG-VIDEO-PERFORMANCE.md` §11。
    以后凡是「点一下就切场景」的入口，都不要自己写计时器撤罩。

43. **御膳房第二幕是「先躲、两人再进门」（2026-12-06 邮件 242）**：
    旧写法门一开就把老麦老肯摆到门口，玩家得当着两个活人的面横穿走廊去屏风后——用户原话
    「如果指的是屏风，那在两个大活人面前过去也太离谱了」。现在的顺序是
    **门闩响 → 躲藏窗口（两人还在门外，画面上没有他们）→ 玩家躲进屏风 → `openDoorForPair()`
    演门开+两人进场（约 1 秒）→ `pair-enter` 台词 → 自动出藏跟上**。
    三个配套点不许退化：①躲藏指引必须点名**屏风**（目标 / 小白台词 / `KITCHEN_HIDE_SCREEN_MARKER`
    金标 / `KITCHEN_HIDE_PROMPTS`），旧文案「躲起来」等于没说；②「已躲藏」不能与「人站在空地上」
    同时成立——进藏要**下蹲 + 屏风前的半透明绢面**（`showScreenVeil`，尺寸跟着精灵走，头不许露在
    屏风上面）；③传膳门**只由玩家按 [E] 触发**（交互点 `gate` 在 (15,5)、半径 195，提示「查看传膳门」）：
    **没有**「走进门前那一格就自动开演」的路径（2026-12-06 邮件 243 已把 `updateTriggers()` 整段删掉，
    用户原话「无论从哪个方向靠近门都会自动闪过去……应该玩家主动操控和门交互才触发」）；按下之后才把玩家
    落到门前 (15,4)、把门从暗幕里照亮，第四幕门前停步同样改成 (15,4) 且「走到了才开口」（不再半路瞬移 + 开念）。
    护栏 `test/ch01-kitchen-hide-flow.test.ts`，剧本见 `docs/CH01-KITCHEN-SCRIPT.md` §2-1；
    实机取证 `.evidence/scripts/verify-mail-243-gate-interact-2026-12-06.mjs`（390×844，三方向不触发/按 E/gate-repeat）。

44. **第三幕跟随的判定对象是队尾、不是队首；「善变」要真的换皮（2026-12-06 用户拍板）**：
    用户原话「玩家本能是跟随最后离得近的那个人，结果跟随目标定为了走在前面的老麦。周全走的
    时候还大摇大摆地在老肯前头」。
    - `pairShouldAdvance` 必须读**老肯**（`pairKen ?? pairMai`，4 格内），「跟上来」标记也挂老肯；
      两人间距固定 `PAIR_GAP_TILES=2`（`trailingBehind()`），**不要退回「落后一个路点」**——那会
      让玩家为了贴到队首而绕过老肯。
    - 正面视锥只有 2.5 格，横切判不到，所以另有 `pairOvertookPlayer()`：领先队尾 0.75 格、横向
      3 格内、持续 0.8 秒 → 「你走到了他们前头。」；第三幕失败回 `pair` 重开点（屏风后），
      草堆幕失败回 `stove`（灶台前），不再重演门闩 + 9 秒躲藏窗口。
    - **草堆是「先躲、后起疑」**：`stove-arrive` 先让两人忙自己的、小白点明「西南角那堆干草」，
      玩家躲进草堆（`enterHide` 钩子）之后才进 `stove` 起疑段；16 秒不躲有兜底（照样来搜、没藏好判负）。
      删掉过时的「我要等的恰恰是被发现」。
    - **得手后老麦要真的走过来**（`walkMaiToHay` → `takedown-talk`），再走回灶台端菜（`return`），
      「端上你的鸡」与 60 秒都从回灶台之后起算。没有台词的过场用 `beatLock` 只锁玩家输入、不冻世界
      （`dialogue` 会连 PairActor 一起冻住；`hidden` 会把人藏起来）。
    - **善变换皮**走 `ensureDisguiseBody('ken'|'mai')`：`PairActor` 木偶模式（`setPuppetMode`/`poseAt`）
      顶在玩家脚底，本体 `display.setVisible(false)`；**不要再退回 `setTint(0x9be7c8)`**——HUD/立绘
      是老肯、屏幕上还是周全，第四幕整段就立不住。
    护栏 `test/ch01-kitchen-pair-follow.test.ts`；剧本见 `docs/CH01-KITCHEN-SCRIPT.md` §3-1~§4-1。

45. **传膳门门卫不出场；行走素材的白屁股脸用 `tools/repair-kitchen-walk-assets.py` 修（2026-12-06 邮件 244/245）**：
    - 邮件 244 用户原话「老麦和老肯出现之后，禁军突然在这个点出现了，不需要，删除」→ `guard.miner`
      不再生成（`spawnGateGuard` 已删、房间里的巡逻项也删了）；门卫只以**门外的声音 + 门底缝的红光**
      存在（§4-5 核验、§5-3 开门）。别把那个人形禁军放回走廊里。护栏 `test/ch01-kitchen-hide-flow.test.ts`
      断言场景里没有 `spawnGateGuard`；`test/kitchen-room.test.ts` 的巡逻密度改成 7 巡逻 + 2 站桩。
    - 邮件 245 两处素材：①`old_mai_walk_*` 的白色脸谱在抠图时被整块抠掉（alpha 透明、RGB 还在）；
      ②`eunuch_walk_*` 比静态图瘦一圈（torso 窄 25–35%）。修法都在 `tools/repair-kitchen-walk-assets.py`
      （`--check` / `--apply`）：脸谱用「从边框泛洪、只穿 alpha==0 → 走不到的内部洞 → 补 alpha、
      灰白底色补成脸谱白、有彩度的五官保留原色」；太监用**整张 sheet 统一**按头宽比例横向放大
      （逐帧缩放会忽胖忽瘦）。改完 webp 用 `quality=92` 存，别用无损（体积 ×3）。
      `pnpm assets:check` 与 `test/kitchen-sheet-size.test.ts` 必须仍然绿；实机看 `?stage=scene.ch01.kitchen&phase=hide&hud=0`
      躲好之后两人走进来的那一段（老麦是走帧）。

46. **行走 sheet 三条铁律：整张一个缩放 / 必须 despill / q92 重存（2026-12-07 邮件 246）**。
    用户原话「修复了之后，又变成边上没抠干净……并且老麦又出现了向东北方向走的时候变瘦的问题」。
    完整说明、阈值表和两次事故的根因见 [`docs/ASSET-PIPELINE.md`](docs/ASSET-PIPELINE.md)「行走 sheet」。
    - **一条缩放**：全部帧用同一个比例、按并集 bbox 等比缩放、脚底对齐 394；**默认不许逐帧**按各自 bbox
      （含「逐帧等高」）缩放——那会把姿势差当尺寸差补偿掉，播起来忽胖忽瘦。
      **唯一例外是「宽度归一化」（2026-12-09 邮件 254 立的规矩）**，它必须同时满足五条，缺一条就是返祖：
      ① 目标 = 该方向**静态图的 bbox 宽**（sheet 帧宽中位数落在静态 ×0.95–1.0）；
      ② 每帧系数 **clamp 在 0.85–1.20**，被 clamp 的帧数写进报告；
      ③ 锚点 = 脚底中心（`x = 帧宽/2`、`y = 394`），**只改宽度，高度与脚底一个像素都不动**；
      ④ **肩线以上不碰**（内容高的 30% 是头+帽，30%→36% 斜坡）：整帧缩放会把头一起拉宽，
         实测头带摆动 ±13%，播起来是「脑袋一胀一缩」——所以只压肩线以下；
      ⑤ 有护栏：帧宽摆动 ≤10%、头部带摆动 ≤6%、内容留白 ≥1px。
      工具 `tools/fix-oldmai-proportions.py`（`--check` / `--apply` / `--self-test`），
      护栏 `test/kitchen-oldmai-proportions.test.ts`。
      **它治的是「同一张 sheet 内部忽胖忽瘦」**；跨方向的「瘦」是另一回事：那是静态图的宽高比
      （前斜向被换成侧面图 → 0.294，比纯侧面还窄），只能换回正确的素材（见本条最后一段）。
    - **必须 despill**：半透明边缘的 RGB 换成最近实心像素的颜色，否则白底/绿幕在轮廓上留白边/绿边。
    - **webp `quality=92`**，别用无损（体积 ×3）。
    - **帧宽要装得下「371 高的那个方向」，且按角色声明**（2026-12-08 邮件 251）：老麦东北向并集
      184 宽，放大到静态图的 371 高要 193px，192 装不下 → 只能停在 354（静态图的 95.4%）。
      现在 `KITCHEN_CAST.oldMai.walkFrameWidth = 200`（20×200=4000 仍 < 4096），八个方向全部落回
      **371**；其它角色仍是 192。切帧读 `cast.walkFrameWidth`，**不要用全局 `CH01_KITCHEN_FRAME.width`**，
      也不要为了老麦把这个全局常量改掉。工具侧同一份声明在 `SHEET_FRAME_W` / `SHEET_MARGIN`
      （老麦留白 1px，`left` 放到 371 高要 197px）。
    - 判定唯一真值 `tools/repair-kitchen-walk-assets.py --check`（`--json` 给测试读，`--self-test` 证明会红），
      护栏 `test/kitchen-walk-assets.test.ts`：白边 ≤8%、绿边 ≤3%、头部空洞 ≤400px、
      脸谱白 ≥ 静态图 55%、帧间宽度/身高波动 ≤12%、**行走帧身高 vs 静态图 ≤2%**、内容留白 ≥1px。
      `--apply` 会重生 sheet；**改了行走帧身高要同步 `src/assets/keys.ts` 的 `walkHeightByDir`**。
    - **帧间宽度 ±15% 的成因是摆臂**（254 又量了一遍：`up` 的 0.45–0.65 行宽 128→103、168→108，
      与 bbox 同相；0.75–0.85 行反过来 87→138）：单位缩放的等比特性决定改不了宽高比，
      这是源美术的摆臂/偏航，**归一化只能把「剪影」压平**（成本是袖子被横向压 10–15%），
      消是消不干净的 —— 别指望归一化能变成「零摆动」。
      重抽窗口、换 baseline、重跑该方向视频都试过（视频层面 50%→33%，单周期抽样仍 ~33%），
      后处理消不掉；要消只能连循环一起重画。数值与结论见 `docs/ASSET-PIPELINE.md`「行走 sheet」§3。
      素材已被写坏（整块白）时用 `--apply --source-git 2a89c0a` 从 245 之前的干净 alpha 重新加工。
    - **八方向素材会错位，必须用脸量/镜像关系核对（2026-12-08 邮件 252/253）**。
      用户原话（252）「你这里明显人物的姿态是往左上走而不是右上走的」—— `old_mai_walk_up_right` 的内容
      其实是「往左上的背」，因为转圈抽帧的相位歪了：`right` 文件里装的是朝左侧面、
      `up_left` 装的是朝右的正面 3/4、`up_right` 装的是朝左的背 3/4，四个斜向没有一张是真的斜向。
      **御膳房五个角色现在全部校准过（253）**，而且**五个人错在不同地方，没有一张能套五遍的表**：
      老麦是整批错位一格；老肯/御厨/禁军朝向本来是对的，坏在「一对里两张的偏航角差得远」和
      「前斜向几乎没转过去」（禁军 `down_left` ≈ `down`）；**太监是唯一缺素材的**——
      转圈视频没转过左半圈，`left` 抽到背面、`up_left`/`up_right` 是同一张，所以 **重出了 `left`**
      （静图 `runImage` + 行走 `runVideos`，job 见 `docs/ASSET-CREDITS.md`），`right` 由它镜像得到。
      **校准入口 = `tools/calibrate-kitchen-dirs.py`**（`--check` 体检全角色 / `--apply --slug <角色>` /
      `--all` / `--self-test` 反向证明会红 / `--audit` 只量不改），护栏 `test/kitchen-dir-facing.test.ts`，
      判定与「角色 × 方向」实测表见 `docs/ASSET-PIPELINE.md`「方向校准」。四条要点：
      ① 判据是 `face_px`（越背越少；**掩码按角色声明**：白脸谱/肤色/白面/红缨）+ `face_dx`
      （朝左为负、朝右为正；禁军用红缨，符号相反）+ 逐像素镜像 + 剪影 frontness，**别只凭眼睛**；
      ② `dirAlias` 只在「纯换图」时用；需要**镜像**的方向必须落到文件上（alias 表达不了翻转），
      所以是改素材而不是加 alias 表 —— 这样 PairActor / KitchenEnemy / 战斗贴图全都自动正确；
      ③ **每对只留一张当基准、另一张取它的镜像**（不是每张都留着）：同一对的偏航差会被抹平，
      行走 sheet **逐帧**镜像（整张翻转会把 20 帧顺序也翻过来）；`--apply` **不是幂等的**
      （已经自洽会拒绝执行，要重跑加 `--force`）。
      ④ 最宽方向会随校准变动（老麦现在是 `down`，并集 174；254 之前是 `up` 184），
      `repair-kitchen-walk-assets.py` 的 `widest_direction()` 读现场，**不许写死方向名**，
      `--self-test` 也不许写死「192 装不下」——它现在装得下了，自检改成按现场并集 −20px 反推；
      校准只动朝向，**不许**为了凑方向去改 `walkHeightByDir` / `walkFrameWidth` 或任何身高结论。
    - **「瘦/变形」也可能是静态图宽高比对不上，不是渲染拉伸（2026-12-09 邮件 254）**。
      用户原话「这两个场景里明显老麦还是瘦的变形了，图片素材拉伸有问题」。运行时 `castScale()` 是等比的，
      观感却不对，因为 252 把 `down_left/down_right` 换成了侧面图：静态 **109/371 = 0.294**，
      比纯侧面（0.307）还窄 —— 45° 正面不可能比侧面窄，这几何上就是错的（截图里「背对/斜向时又细又长」
      就是这么来的）。旧素材里还留着真正的「正面 3/4」（git `6d26aa1` 的 `old_mai_down_right`，142 宽/0.383），
      换回来 + 逐帧镜像给另一向即可，**不需要重生成**；后斜向 `up_left/up_right` 也从 0.332 整向加到 0.380
      （45° 背面应 ≈ 正背的 0.9）。护栏：8 方向静态宽高比在带内（down 0.44–0.48 / 前斜 0.36–0.42 /
      侧 0.30–0.34 / 后斜 0.36–0.40 / up 0.41–0.45）、**前斜向不得比侧面窄**，工具
      `tools/fix-oldmai-proportions.py --check`，数值见 `docs/ASSET-PIPELINE.md`「老麦比例」。
      （2026-12-09 邮件 255 起前斜向的**下限改成 0.31**：旧 0.36 是按「只转了 30° 的正面 3/4」定的，
      拿它当 45° 会把「没转过去」当标准；另加 `DIAGONAL_SHARE_MAX`（斜向 ÷ 正面 ≤0.84、÷ 背面 ≤0.87）拦「没转过去」。）
    - **角度不够（前斜向只有 ~20°）就回 sprite 项目用转圈视频重截，不要用镜像/换槽位/横向拉伸去凑
      （2026-12-09 邮件 255 用户原话「你用转圈截帧法」）**。转圈视频的候选帧是**按时间等分**的，
      而这圈转身**不是匀速**，所以 N/8 等分点普遍落不到 45°（老麦 32 张等分落在 0/20/90/180/215/235/320/360）。
      正确做法：`runTurnFrames({count:64})`（免费）→ 用**腰带投影宽**量出每张的实际偏航
      （真 45° = √((W_front²+W_side²)/2)，老麦 63.4，实测四个斜向 61–62）→ `setTurnPicks` 写回
      → `tools/import-oldmai-turn-stills.py --apply` 落静图 → 静图对了才重跑行走视频
      （视频以静图为**首帧**，静图错则白跑）→ `tools/make-kitchen-walk20.py --apply`
      → `--normalize` → `--mirror-only`。改 picks 会清空该方向的 videos/frames 记录（文件还在），先备份 `videos/*.mp4`。
      **镜像只能用在同一对方向内部**（基准 + 逐像素镜像），不能用来补缺失的角度。
      完整数据与两个新坑（行走比静图宽 15–25%、缩放基准要用帧高中位数）见
      [`docs/ASSET-PIPELINE.md`](docs/ASSET-PIPELINE.md)「转圈截帧重切」。
    - **侧向/斜向走帧不得按 bbox 宽归一（2026-12-19 金吾卫右走变瘦）**：截图里的金吾卫是慈宁宫善变替身
      （与巡逻/敌人/战斗静态共用 `KITCHEN_CAST.guard`）。旧 `normalize-walk-sheet.py` 把含跨步腿的
      行走 bbox 宽中位数拉成静态 bbox 宽，侧向 `left/right` 头肩带被压成 67 vs 静态 86（`down_left/down_right`
      73 vs 93）。修法用 `tools/rebuild-guard-walk.py` 从既有 v2 `pmvx6m43lfd5e4a` 的 `right`/`downRight`
      视频按周期重抽 20 帧（解码须保留比例 `scale=768:-2`，别用旧 `768:768`）；纵向统一缩到静态 371、
      脚底 394，横向用**整向一个系数**对齐刚性头肩带 `body_width`（内容上 5%–30% 行宽中位数，alpha>128），
      192 帧宽不够时整向微钳、不逐帧；另一侧 20 帧逐帧镜像。现状 `right/left` 86=86（widthRatio 1.000）、
      `down_right/down_left` 92 vs 93（0.989），四向脚底全 394、留白 2–3px。护栏唯一源
      `tools/walk_sheet_common.py`：`rebuild-guard-walk.py --check`（只读入库素材）与
      `repair-kitchen-walk-assets.py --check`（五角色全量；widthRatio 0.88–1.25、torsoRatio 0.76–1.45、
      逐帧 0.86–1.25、脚底 394±2 均为 violation），护栏 `test/kitchen-guard-proportions.test.ts`；
      `make-kitchen-walk20.py` 的 bbox 系数与方形解码只保老麦历史成品，不要套到侧向/斜向新角色。

47. **视野渲染的多边形必须盖住「被命中的第一层墙格」（2026-12-08 邮件 249）**。
    用户原话「目光投向墙的时候，虽然不能看到墙壁后面，但是墙至少得显示出来。不能靠近了才发现是墙。」
    暗幕是擦除式的（`paintVision()` 只把多边形覆盖的像素从暗幕里 `destination-out`），
    所以**多边形以外 = 永远黑**：`castRay()` 命中墙时只返回墙内缘，墙格本体的像素就全在暗幕下；
    而 `tilesInPolygon()` 又用 `touchesPolygon(half=48)` 把墙格算进「看见」——格子说看见了、渲染没跟上。
    现在 `castRay()` 命中后**推进到该墙格的出口格线（外沿）**，只推这一层（厚度 >1 的墙照到第一层就停）；
    贴边一圈收紧到 0.45 格并要过 `hasLineOfSight()`（否则墙后第一格的中心正好离边界半格，会「墙后透光」）；
    墙角处用 `refineShadowEdge()` 二分补顶点，避免「近点→远点拉弦」照亮墙后三角。
    `hasLineOfSight()` / `visibleTiles()` 的口径**不许改**（敌人视锥按格子判定，不能因此看穿墙）。
    **不要**用「给墙单独加自发光 / 把暗幕整体调亮」绕过渲染几何——几何和格子判定必须同源。
    **命中格的「整格四角」也要全亮（2026-12-08 邮件 250）**：用户原话「我当然希望「墙砖四角也全亮」，
    不要那种锯齿样子。」多边形是折线 —— 射线斜着从墙格**侧面**出射时停点落在格子**边上**而不是角上，
    相邻两条射线一拉弦就把这格的远角切掉，一串墙砖看过去是一排 V 形黑口。所以
    `castRayHit()` 撞墙时连「停在哪一格」一起报出来，`castVisionPolygon()` 汇总成
    `VisionPolygon.wallTiles`（只收**格心能直视**的第一层墙格），场景 `paintVision()`
    画完扇形后再把这些格子的**整格矩形**补擦 / 补绘一遍（暗幕与探索遮罩同源，战斗回来 / 重进也是亮的），
    `tilesInPolygon(..., polygon.wallTiles)` 同源并进「看见」的集合。
    补的矩形 == 该墙格占地（fog 空间 12 的整数方框，不加 epsilon），命中的是视线终点的第一层，
    所以**墙后照旧全黑**；`hasLineOfSight()` / `visibleTiles()` 的口径一个字没改。
    **还要把「同一条墙面」当成整体（2026-12-09 邮件 253）**：用户原话「现在斜着看墙还是有黑色锯齿
    （左边的墙）。视野判断上应该把墙视为一个整体而不是单独的一块块。」——250 只解决了「一格内部的四角」，
    没解决**格与格之间**：`wallTiles` 只收射线正好撞到的格子，同一条墙线上更远/更近的格子没被撞到就不补；
    而地面扇形是按「墙格外沿」填色的，斜着看墙时扇形边缘会把墙格切掉一个角，那一格又不在 `wallTiles` 里，
    屏幕上就剩一块三角亮斑，一串砖看过去就是阶梯。现在的两条口径（都在 `vision.ts`，别在场景里重算）：
    ① `castVisionPolygon()` 把命中的第一层墙格沿墙面**轴向**归一成 `wallRuns`（相邻、仍是 `#`、
       格心能直视、方向还在视锥/射程内才并进来；扩展格用 `firstWallTowards()` 按 DDA 复核「是第一面墙」，
       隔着另一面墙的格子永远进不来）→ `wallTiles` 就是这些段的并集，**一格不漏**；
    ② 新增 `VisionPolygon.floorPoints`：撞墙的射线在这里退回到**墙的迎光面**，`paintVision()` 只用它填地面扇形，
       墙面像素全部交给 `wallTiles` 的整格矩形 —— 扇形再也不会把墙格切成半个。
    `points`（停在墙格外沿）与 `hasLineOfSight()` / `visibleTiles()` / `castRay()` 的口径一个字没改，
    `tilesInPolygon()` 照旧吃 `points + wallTiles`。**不要**把扇形填色换回 `points`、也不要为了「看起来不锯齿」
    去调亮暗幕或给墙加自发光。
    细节与数值见 `docs/DESIGN-KITCHEN-MAP.md` §8.6，护栏 `test/kitchen-vision-wall-lit.test.ts`、
    `test/kitchen-vision-wall-corners.test.ts`、`test/kitchen-vision-wall-runs.test.ts`。
    **暗幕扇形的两条直边做了羽化（2026-12-12 美化 WP4）**：`FOG_RT_SCALE` **仍是 8**——实测改成 4 倍时
    两次纹理上传（探索遮罩 + 暗幕，768×1536）把 `carveVision()` 从 **2.5ms 抬到 10.5ms（p95 20ms）**，
    每 100ms 掉一帧，超预算，所以退回 8（实测 `.evidence/beautify/wp4/fog-measure-scale{8,4}.json`）。
    台阶改用**直边羽化**解决：`featherVisionEdges()` 沿扇形两条直边往**扇形内部**铺一条
    `FOG_EDGE_FEATHER_PX=30`（≈3.75 个暗幕像素）的线性渐变带（alpha 曲线 1 → 0.84 → 0.5 → 0.16 → 0），
    把 8px 一级的台阶糊成软边。**几何一个字没动**
    （`points` / `floorPoints` / `wallTiles` 照旧），羽化带只往扇形里收，外侧永远比扇形内暗，
    裁剪在「扇形 ∪ 命中的墙格」里，所以只会比判定少亮一点、墙后永远碰不到。
    **2026-12-12 同日实机修了两个口子（用户报「御膳房环顾四周出现黑色辐射状阴影」）**：
    ① **探索遮罩绝不羽化**。旧实现让暗幕和探索遮罩共用同一支笔，在遮罩上做 `destination-out` 擦白；
    遮罩是「只增不减」的累积层，这一擦等于把去过的地方永久挖掉一条 30px 楔形缝 —— 玩家每转一个方向
    留一条，最后就是一地从脚下放射出去的黑纹。现在 `paintVision()` 只在 `surface === 'fog'` 时调
    `featherVisionEdges()`，遮罩那一笔只写白。
    ② **补的墨不能比「视野外」更黑**。已探索区域只是压暗 `EXPLORED_DIM`（黑度 0.28），旧羽化却把带子
    补成全黑 1.0，于是已探索地面上出现「比周围还黑」的长条。现在补完墨后用同一张探索遮罩
    `destination-out`、`globalAlpha = EXPLORED_DIM` 把这条带提回来：直边终值恰好等于背景暗度，
    过渡带从背景暗度平滑升到全亮；未探索区遮罩为 0，这一步不生效，直边外侧仍是全黑。
    **不要**为了消台阶去把 `FOG_RT_SCALE` 调成 4，也不要调亮暗幕。
    护栏 `test/beautify-wp4-kitchen.test.ts`（新增「遮罩绝不羽化」「补墨不比背景更黑」两条），
    实机取证 `.evidence/scripts/verify-kitchen-fog-streaks-2026-12-12.mjs`（`before`/`after` 两套截图）。
    **敌人视锥加了描边**：以前只有一层很淡的平涂（alpha 0.09/0.14/0.2），暖色锥落在暖色地砖上几乎读不出边界；
    现在 `updateCones()` 用同色相 2px 描边，越紧张越实（巡逻 0.32 / 起疑 0.46 / 追兵 0.6）。

48. **追踪段的三件新东西：两人的视野锥 / 脚下指引盘 / 「屏幕内就显示」（2026-12-09 邮件 254）**。
    用户原话：「在跟踪老麦和老肯的时候，和怪一样显示老麦和老肯的视野」「追踪时，角色脚下出现带指引标的
    圆盘，指向被追踪者。中途因为剧情目标改变到草堆时，指引标方向改变」「剧情中，老麦、老肯只要活动在
    屏幕内，就显示，不因为不在视野内而不显示。避免出现在草堆中干等而不知道老麦和老肯的情况，导致误以为卡死」。
    三件事都在第三幕（`pair`）/ 草堆（`haystack`）/ 回灶台（`return`）/ 第四幕（`follow`）里：
    - **锥与判定同源**：`pairSpotsPlayer()`（判定）与 `drawPairCones()`（渲染）读**同一组常量**
      `PAIR_VISION_FOV_DEG=100` / `PAIR_VISION_RANGE_TILES=2.5`，渲染只走 `castVisionPolygon`。
      **不许**在渲染侧另写 fov/range（旧注释写的「5 格」是错的，判定一直是 2.5 格，已改正）。
      颜色用淡青 `PAIR_CONE_COLOR`（0.13 / 描边 0.28）：暖金/琥珀是巡逻的锥，画面上必须分得开。
      2026-12-12 起**巡逻/追兵的暖色锥也加了 2px 同色相描边**（见 §47 末段：巡逻 0.32 / 起疑 0.46 / 追兵 0.6），
      淡青锥本来就是「淡青 + 描边」——**两套色相靠颜色分，不靠「有没有描边」分**，别把淡青改成暖色。
      只画 `pair.shown`（脚本可见且已淡入）的人——第四幕老肯已经 `hideNow()`，不能留幽灵锥。
      暂停语义跟敌人锥一致：都在 `updateCones()` 里画，对话/菜单/冻结时整块 Graphics 不重画。
    - **指引盘**（`ui/kitchen-guide-disc.ts`；**2026-12-12 邮件 256 已整个删除，见 §53**）：天蓝发光圈 + 圈边缘的小三角形（2026-12-10 用户原话
      「把脚底下这个箭头美化一下，改成圈边缘的小三角形就可以，圈要变成天蓝色并且带发光效果且闪烁」）。
      一圈 12 枚小三角**按弧长等分**沿环边排开（按参数角 t 等分会左右两端挤成一堆、上下反而稀疏）；
      指向目标的是**更大的那枚三角**，落在真实朝向上，底边压在环线上、尖端沿**椭圆法线**朝外
      （沿 bearing 拉直线在斜向上会贴歪）。天蓝主环 + ADD 外发光 + 两个错开周期的 alpha 呼吸
      （780ms / 1240ms），`prefers-reduced-motion` 下全静态。
      目标选择是纯函数
      `src/story/ch01-kitchen-guide.ts` 的 `kitchenGuideTarget()` —— `pair` → **老肯**（队尾，§44），
      `haystack` 未躲且未起疑 → **干草堆**，其余 → `null`。**不要**在场景里写 if，也不要复用交互金圈。
      depth 取新加的 `LAYERS.guide`（520）：**迷雾之上、角色之下**——指针经常指向还没探索的黑处，
      放进 `markers`（200）会被暗幕吃掉箭尖；压在角色之下才像「踩在脚下」。箭头按 `atan2` 的**真实朝向**
      取标量半径画（用椭圆半径算斜向会歪十几度）。对话/卡面/菜单/选项/演出/转场/结束一律收掉
      （`syncGuideDisc()` 在 `update()` 最前面收敛，后面的暂停分支都提前 return）。
    - **屏幕内就显示**：`setVisionVisible(pairForced || npcSeen(pos) || inCameraView(pos))`，
      `inCameraView()` 用相机 `worldView` + 120px 边距（不读 `window.innerWidth`，390×844 与 1200×648 同一套）。
      原来的条件只有「视锥命中/近身」，玩家一转头两人就淡成透明 → 走廊跟丢、草堆干等像卡死。
      **只给老麦老肯**：巡逻/门卫的 `npcSeen()` 一个字不动。
    - **门卫仍然不出场**（承接 §45）：邮件 254 第 2 条加的旁白「门口，一个身披铠甲的守卫站在那里」只写门口，
      场景不生成人形；门轴响的同一拍放 `showDoorLight()`（门缝漏进走廊的一束暖光，900ms 淡出，
      reduced-motion 亮 320ms 直接撤），把上一句「一线光扫过走廊」画出来。
    护栏 `test/ch01-kitchen-guide.test.ts`（目标选择 + 接线）、`test/ch01-kitchen-pair-follow.test.ts`
    （锥的常量同源 / 屏幕内可见），实机 `.evidence/scripts/verify-mail-254-follow-cones-guide-2026-12-09.mjs`。

49. **走位疑心只认「持续跟丢 / 持续领先」；端菜是交互不是旁白（2026-12-11 邮件 255 第 1、2 条）**。
    用户原话（第 1 条）「现在变成老肯之后，跟随老麦离开时，只触发了『穿一条开裆裤的时候』那句和
    『看，飞机』那两段台词，别的台词都没触发。」；第 2 条「在被老麦要求端上鸡时，应该先有一个去灶台那边
    交互的步骤。不能只靠旁白描述。」
    - **病根是判定散在场景里，而且两条规则都没有持续时间/复位**：旧 `updateFollowSuspicion()` 里
      「老麦 2 格内跑 +1（2.5 秒冷却）」把 `running`（摇杆幅度 > 0.88）当露馅——**正常跟随就是 running**；
      「走到老麦前头 0.75 格 +1」只判瞬时位置。两者叠加：正常跟随 7.5 秒疑心满 3 → 老麦还没走到
      第一个应答点 (15,20) 就 `triggerFollowEarly()`，三处应答 + 门卫核验整段被跳过。
    - **判定唯一真值 = `nextFollowSuspicion(state, inputs)`**（`src/story/ch01-kitchen-follow.ts`，纯函数）。
      常量：`FOLLOW_LOST_TILES=4.5` / `FOLLOW_LOST_MS=2000` / `FOLLOW_AHEAD_TILES=1.5` /
      `FOLLOW_AHEAD_MS=1200` / `FOLLOW_AHEAD_LATERAL_TILES=3` / `FOLLOW_ARM_TILES=4`。
      规则只有两条：**跟丢**（他在走、>4.5 格持续 2 秒）+1；**明确领先**（领先 >1.5 格、横向 ≤3 格、
      持续 1.2 秒）+1。**他站住等人（`followPhase==='wait'`）一律不涨**，回到队尾立刻清零计时；
      贴身走/满摇杆跑/被卡一下绕路都不涨。场景只喂 `player`/`mai`/`tileSize`/`maiWalking`/`dtMs`，
      写回 `followSuspicionState` —— **不要在场景里再加第二条规则**。
    - 「领先」还要**先跟到位过**（`behindSeen`，领先量回到 0.5 格以内）：`phase=follow` 预览起点
      （玩家 15,36、老麦 15,40）天生领先 4 格，不设这一条一开局就白涨 1 点。
    - **路点与停点合成一份数据**：`FOLLOW_PATH_TILES` + `followStopAt(col,row)`（三个应答点/门卫 `(15,8)`/
      门前 `(15,4)` 全从数据里认）。场景 `buildFollowPlan()` 只做 `tileCenter` 映射，别再手写第二份路径
      ——「走位一份、停点一份」正是三处应答能被静默跳过的结构原因。
    - **端菜走真交互**：地图 `interactables` 新增 `stove.tray`（灶房西侧案台 `(11,40)`，半径 170），
      复用 `handleInteractable` 的 `stove.` 分支 + `findNearInteractable` + `interactHint`，
      但只在 `phase === 'return'` 活着（`interactableActive()`；别的幕走到同一处仍是「掀锅盖」`stove-loot`）。
      按下 [E] → `FETCH_FOOD_LINES`（老麦催「愣着干嘛？端上你的鸡」+ 端盘旁白）→ 跟到老麦 4 格内才
      `startFollow()` → `FOLLOW_START_LINES` → **60 秒从 `startFollow()` 起算**。
      **不许**再「玩家走近就自动开端盘旁白/自动进第四幕」：`updateReturnToStove()` 在 `!foodTaken` 时直接 return。
      文案真值在 `src/story/`：`KITCHEN_OBJECTIVES.fetchFood`（「去灶台端起黄金脆皮鸡」）、
      `KITCHEN_FETCH_FOOD_ID` / `KITCHEN_FETCH_FOOD_MARKER`（`◆ 端起黄金脆皮鸡`，走近后由 [E] 提示接手）、
      `FETCH_FOOD_LINES`。**催促句必须在端盘之前说**：端起来之后再说就成了催一个已经做完的动作，
      所以它从 `FOLLOW_START_LINES` 挪进了交互台词。
    - `__avmKitchen()` 补了验收字段：`objective` / `foodTaken` / `ended` / `followPhase` /
      `followEarlyTriggered` / `followLostMs` / `followAheadMs` / `disguiseRemainingMs` / `dialogueSpeaker` /
      `interactLabel` / `fetchMarkerVisible`；`updateNear()` 在不活跃的幕里把 `interactLabel` 复位成「交互」
      （否则第四幕底部会挂着上一幕的「端起黄金脆皮鸡」）。
    护栏 `test/ch01-kitchen-follow.test.ts`（疑心纯函数五条 + 停点顺序）、
    `test/ch01-kitchen-fetch-food.test.ts`（`return` 不自动 `startFollow` / 只在交互后进 follow / 文案来自 story），
    实机 `.evidence/scripts/verify-mail-255-follow-suspicion-fetch-food-2026-12-11.mjs`
    （草堆→偷袭→端菜→三处应答→门卫→看飞机→刺杀→结束卡，390×844，疑心峰值 0）。

50. **背刺 = 变身不进战斗；攻击按 `?`/`!` 决定先手；追踪幕被发现 = 判负（2026-12-11 邮件 255 第 5、6 条）**。
    用户原文（第 5 条）「在背后偷袭敌方，视为偷袭成功，不进入战斗，如使用周全，角色变成被偷袭者的样子，
    持续10秒（头上显示电子屏风格倒计时数字），期间在敌人视野中不会被发现。偷袭敌人不获得战斗胜利经验。」
    「在被敌人发现时露出「？」时进行攻击，进入战斗，为正常遭遇战，己方全体角色行动提前。」
    「在被敌人发现到露出「！」后追击时，主动对敌人进行攻击，进入战斗，按速度决定先行动角色。」
    「在被敌人发现且追击到时，被动进入战斗，敌方全体角色行动提前。」
    「未被追到但一直暴露在敌方视野，导致警觉条拉满：探索失败，回到地图入口重新开始。」
    第 6 条：「处于特定追踪剧情状态时……被任何地图上的敌人发现则任务失败，且触发不同剧情对话
    （老肯/老麦：你是什么人？ 太监：大胆贼子，给咱家拿下！ 御厨：呔，哪里来的小偷！）任务失败后回到原来的点重新开始。」
    - **判定唯一真值 = `resolveEngagement()`**（`src/map/core/stealth.ts`，纯函数，无 Phaser）：
      背后 + 未警觉（`canBackstab`，1.2 格 / 警觉 < 0.6）→ `{mode:'stealth', initiative:null}`；
      `phase==='chase'` → `{mode:'battle', initiative:null}`（按速度跑条）；
      `phase==='suspicious'` 与其余主动攻击 → `{mode:'battle', initiative:'party'}`。
      **不要在场景里再写一条「背后/正面」的 if**，`onAttack()` 只消费它。
    - **背刺成功不进战斗**：沿用冲刺/串帧 → 敌人在命中帧崩解 → 从 `enemies` 移除 +
      写进 `clearedEnemies` → `beginStealthDisguise(target.battleKind)`（**不调 `beginEncounter`、没有 `gainExp`**）。
      `STEALTH_DISGUISE_MS=10_000`；伪装期 `visible=false`、`posture=0`、exposure 不涨、攻击/背刺不可用，
      但仍可移动；换皮复用 `ensureDisguiseBody()`（cook/eunuch/guard；**helper 没有独立 cast，回落 cook**，
      由 `stealthCastFor()` 判定）。第四幕的 `disguised` 是另一套剧本状态，**不要**复用它的 60 秒/疑心/「善变」徽章。
    - **头顶电子屏**：`stealthBadge`（Graphics 暗底 + 双层发光描边）+ `stealthClockText`
      （等宽字体、青色，最后 3 秒转琥珀）都是**世界坐标**、每帧跟玩家（`LAYERS.effects + 8/9`）；
      `formatStealthCountdown()` 用 `ceil`，10→0 两位数字。倒计时只随世界推进扣（对话/选项/演出冻结），
      归零恢复原样（短白闪 + `transform` 音效）。`prefers-reduced-motion` 只影响抖动/闪烁——本实现不做抖动。
      开局第一次背刺会 `dismissTutorial()`：新手指引面板挂在屏幕中段，正好盖住头顶电子屏。
    - **攻击距离 2.2 格**（`ATTACK_RANGE_TILES`）：不再要求贴身；键位仍是 K，提示统一
      `interactHint(attackVerbFor(attackState), BACKSTAB_KEY)`（A08 见规则 41：六态色 + 头顶徽标）。
      底栏 `attackLabel` 在可偷袭时写「偷袭」、其余写「攻击」；
      `backstabAvailable` 保留旧名但语义是「2.2 格内有目标」（注释里写明）。
    - **被追到一律 `initiative:'enemy'`**（`updatePatrols` 的 `enemy.caught` 分支），
      不再按「贴你的那只在不在玩家视野里」分支；`ambush.ts` 的 `contactInitiative()` 已不被御膳房调用。
    - **警觉满 → 回本次进入点**（2026-12-28 邮件 uid=286 起）：`reenter()` 落 `entryAnchor`（首次柴房 (6,55)，从慈宁宫返回则 [15,6]）；
      exposure 清零、怪复位、2.5s 宽限照旧；不触发对话，短黑幕后自动送回（规则 41j）。
    - **追踪剧情 = `pair` / `haystack` / `return` / `follow`**（`KITCHEN_TRACKING_PHASES`，
      `src/story/ch01-kitchen-detection.ts`）：
      ① 巡逻**看见你且已经到 `?`/`!`** → `failSpotted()`（先播发现者台词，台词收完再 `fail()`），
      **绝不进战斗**；② 老麦/老肯本人看见你 → 同样走 `failSpotted()`（`PAIR_SELF_SPOT_PHASES` 只含
      `pair/haystack/return`；`follow` 里玩家顶着老肯的脸，老麦回头看见「老肯」是正常对白）；
      **伪装态（`disguised`）一律跳过这条判定**（2026-12-11 修：`doTakedown()` 之后 haystack/return
      整段都顶着老肯的脸，老麦走过来时把自己人判成贼会直接卡死端菜→跟随主线；
      `test/ch01-kitchen-detection.test.ts` 有护栏，偷袭之前（`disguised=false`）照旧判）；
      ③ 台词表 `TRACKING_SPOT_LINES`：老肯/老麦「你是什么人？」、太监「大胆贼子，给咱家拿下！」、
      御厨「呔，哪里来的小偷！」；**禁军归到太监那句、帮厨归到御厨那句**（没有专属句，按身份最接近的执法/灶房口吻归类，
      说话人仍显示禁军/帮厨）；④ 重开点 `TRACKING_CHECKPOINTS`：pair→`pair`、haystack/return→`stove`、follow→`follow`。
    - **说话人表态**：御厨/帮厨/禁军没有半身立绘 → `SPEAKER_PORTRAITS` 里显式 `null`（收脸）；
      太监在御膳房也收脸（金殿的蓝袍脸是 `PALACE_SPEAKER_PORTRAIT` 的独立登记，bundle 在 `cutscene.ch01palace`，
      别为了一句巡逻台词把 6MB 金殿包塞进 `ch01Kitchen`）。
    - **已清怪要扛过重生/读档**：失败重开的 `scene.restart` 带 `cleared: [...clearedEnemies].join(',')`，
      `init()` 按逗号拆开；存档写 `flags['kitchen.cleared']`，读档再补回 `clearedEnemies`。
      `clearedEnemies` 仍然只在 `init()` 清（`resetState()` 不许清，承接 §27）。
    - `__avmKitchen()` 新增：`stealthDisguised` / `stealthRemainingMs` / `stealthClock` / `stealthCast` /
      `attackLabel` / `attackTarget` / `backstabAvailable` / `disguiseVisible` / `tracking`。
    护栏 `test/stealth.test.ts`（四类结算 + 距离/倒计时/cast 回落）、`test/ch01-kitchen-detection.test.ts`
    （幕→重开点、发现者→台词、禁军/帮厨归类、场景接线）、`test/kitchen-encounter-lifecycle.test.ts`
    （背刺不进战斗 / 被追到敌方先手 / 警觉满回入口 / 追踪幕不战斗）；实机
    `.evidence/scripts/verify-mail-255b-stealth-engagement-detection-2026-12-11.mjs`（390×844，
    存 `/255b-*.png` 与 `report-b.json`）。

51. **任务追踪只有一份真值：`src/story/quests.ts`；标记只画「追踪中的任务」的目标（2026-12-11 邮件 255 第 3、7 条；表现层 2026-12-12 已换成 §53 的两态）**。
    用户原话（第 3 条）「新增“任务追踪”功能。左上角任务点击后，弹出任务列表窗口，显示任务详情。
    任务详情界面有追踪按钮，追踪按钮点击后亮起，再点熄灭。亮起时表示此时处于该任务的追踪状态。
    此时角色脚下蓝圈箭头出现，指向目标位置。同一时刻只能追踪一个任务。如果当前地图里没有该任务目标点，
    或者任务没有明确的目标点（如寻找出口、收集物资等），则无法进入追踪。之前的蓝圈箭头逻辑并入此逻辑。
    之前宿舍地图的剧情也如此处理。任务列表界面适当美化。」（第 7 条）「新增场景界面都要注意美化和动态效果。」
    - **规则全在 `src/story/quests.ts`**（纯函数、无 Phaser）：`canTrackQuest()` / `toggleTracked()` /
      `primaryQuestId()` / `reconcileTracking()` / `nextTrackableQuest()` / `withManualToggle()`。
      场景不许再写「同一时刻只能追一条」「换幕追哪条」这类 if——`syncQuestTracking()` 每帧只喂
      `phaseKey` + 解析好的目标点。
    - **两种「不可追踪」要分清**：`targetLabel === null` = 这条任务本来就没有位置（战斗/收尾/被吐出梦域），
      按钮置灰并在详情里写原因；`target === null` = **这一刻**解析不到（老肯还没出场、小白收起来了），
      **追踪状态保留、标记先收起来**，目标回来标记就重新出现（面板显示「暂时不在场上」）。
      **已完成的任务可以手动追**（回看「当时在哪」），但**自动追踪只挑 `active` 且可追踪**的第一条。
    - **自动追踪与手动停止的优先级**：换幕 → `trackedId = 自动目标`（`manual` 清零）；
      同一幕里玩家点过追踪按钮 → 完全听玩家的，包括「停止追踪」（不会再被下一帧的自动追踪点亮）。
      追踪剧情幕（`pair`/`haystack`）的自动目标沿用 §44 的 `kitchenGuideTarget()`（跟队尾老肯 / 灶台幕指草堆），
      其余幕取任务表；两条口径由 `test/quests.test.ts` **逐幕对拍**，不许只改一边。
    - **文案与状态表在 `src/story/`**：`ch01-dorm.ts` 的 `DORM_QUESTS` + `dormQuestRows(phase, flags)`、
      `ch01-kitchen.ts` 的 `KITCHEN_QUESTS` + `kitchenQuestRows(phase, state)`；`KitchenPhase` 的类型真值
      也搬到了 `KITCHEN_RUNTIME_PHASES`（场景只做别名）。任务表里目标点三种写法：`targetTile`（格坐标）、
      `targetRef`（地图物 id，坐标归 `src/map/rooms/`）、`targetActor`（会走的角色，每帧取）。
      **目标点坐标不要抄进剧情**——屏风/草堆/案台的位置只有房间数据一份。
    - **表现层**：2026-12-12 邮件 256 起换成 §53 的「屏内黄色五角星 / 屏外边界蓝箭头」
      （`src/ui/quest-marker.ts` + `quest-marker-geometry.ts`）；原来的脚下天蓝指引盘
      （`guide-disc.ts`、`LAYERS.guide`、`questBearing()`）已整个删除，别按旧文档再建回来。
    - **面板 `src/ui/quest-panel.ts`**：Compose 模态，列表（进行中金点 / 已完成灰点 / 追踪中天蓝标记 +
      底衬）↔ 详情（标题、金色分隔线、详情、目标状态、追踪按钮）。入场 fade+scale **交给框架的
      `mvvm.modal.open()` 转场**（`prefers-reduced-motion` 自动压成 0ms），**不许手写 tween**；
      金色只取主题 `colors.primary`，「追踪中」的天蓝只取 `src/theme/track-colors.ts`（与出屏箭头同一份，
      `test/quests.test.ts` 守住）。`dismissible: true`（点遮罩/Esc 关），`MODAL_NO_AUTOFOCUS`。
      **2026-12-12 美化（WP5）**：遮罩 `scrim` **0.5 → 0.82**（场景的原生提示字正好被面板底边切一半，
      淡遮罩下那半行字仍读得出来、像渲染坏了；压暗之后它和世界一起退到背景里）；卡头换成 `card-kit` 的
      `cardHeader()`（6px 压边 + 像素 36 标题 + 副标题 + 2px 金线，原来那条 2px 金线并进卡头），
      卡面 `padding: 0`、正文块自己带 22 内边距；转场套 `modalTransition()`（把游戏内「动效：减弱」也接进来）；
      列表 / 详情两个分支各包一个 `Column({ width: 'fill', gap: 12, alignItems: 'stretch' })` 根
      （`Branch` 会把多个根包成零间距的盒子，间距必须自己给）。护栏 `test/beautify-wp5-menus.test.ts`。
    - **打开期间世界暂停**：两个场景都在 `update()` 最前面 `if (this.questPanel?.open === true) return;`，
      `restoreControl()`/`syncControls()` 关摇杆，`syncQuestMarkers()` 顺手收标记；E/K/Shift/空格 在键位处理器里
      各自早退（模态只挡指针，**键位要自己挡**）。对话/卡面/选项/演出/转场期间 `canOpenQuests()` 为假，
      左上角目标区那时退回普通文字（`objectiveClickable` 是 **`Ref<boolean>`**：可变区必须在 ref 里，
      用 getter 传给 `Branch` 不会随帧翻转——2026-12-11 实测踩过）。
    - **左上角入口**：`buildStageHeader({ onObjective })` 把目标区包成 `Panel({ interactive: true, label: '任务' })`
      + 金色小标签「任务 ›」；**只有寝室/御膳房传**，金殿过场与战斗不传（行为不变）。
      点击区按设计坐标 608×72（390 宽下约 330×39 CSS），并靠 `isPointerOnUiControl()` 与「点屏幕推进」分开。
    - **任务状态不写存档**：不写 `flags`、不进 `SaveDataV1`，预览模式也不写盘；读档/重开从当前幕重算。
      `__avmCh01()`（寝室，新增）/ `__avmCh01Interact(id)`（DEV 交互入口）/ `__avmKitchen()` 都有
      `quests` / `trackedId` / `trackedManual` / `questPanelOpen|View|Selected` 读数。
    - 护栏 `test/quests.test.ts`（规则 + 两张任务表 + 源码接线 + 存档不写）；实机
      `.evidence/scripts/verify-mail-255c-quest-tracking-2026-12-11.mjs`（390×844 + 1200×648，
      存 `/255c-*.png` 与 `report-c.json`）。

52. **新手指引只有一套组件与一份文案：一次只显示一条，见过就不再弹（2026-12-11 邮件 255 第 4、7 条）**。
    用户原文（第 4 条）「游戏开始时新手教程增加任务列表指引。进入御膳房前的宿舍自由活动期间增加物品栏、
    角色栏打开指引。御膳房探索新手教程增加地图指引、偷袭指引、潜伏指引。御膳房第一场战斗增加战斗新手指引。」
    （第 7 条）「新增场景界面都要注意美化和动态效果。」
    - **文案真值 = `src/story/tutorials.ts`**（`TutorialId` / `TUTORIAL_TIPS` / `TutorialQueueState`）。
      场景只调 `queueTutorial('<id>')`：不写文字、不自己判断"看过没有"、不手写第二份已读表。
    - **组件 = `src/ui/tutorial-tip.ts`**（`TutorialPresenter` + `openTutorialTip`）：620 宽 Compose 模态，
      `MODAL_NO_AUTOFOCUS`、`dismissible: false`（只有「知道了」能关）；入场 fade+scale **交给
      `mvvm.modal.open()` 的转场**（`prefers-reduced-motion` 自动 0ms），**不写 tween**；金色只取主题
      `AVM_THEME.colors.primary`/`primaryHover`；弹窗 `setScrollFactor(0)`（御膳房相机会滚动）。
    - **触发点各一处**：寝室探索第一次推动方向（移动指引 `dismissTutorial()` 之后）→ `dorm.quests`；
      进入 prep（`layoutPrep()`）→ `dorm.menu`；御膳房 `beginExplore()`（只 `!retried && !restore`）→
      `kitchen.controls`；御膳房遭遇战开场卡关闭后、`beginTurn()` 之前（只有
      `setup.id === CH01_KITCHEN_BATTLE_ID`；金殿剧情战与沙盒不弹）→ `battle.kitchen`。
    - **已读状态存 `settings.seenTutorials`**（`hasSeenTutorial()` / `markTutorialSeen()`）：与设备绑定、与存档
      无关，全局「见过就不再弹」，新周目也不重复（教程属于上手引导，不是剧情状态）。`parseSettings()` 清洗
      未知 id 并去重。**卡片打开的同一拍就记已读**（玩家立刻关掉/切场景也算看过，不会下次再挡一次）。
      **预览模式只写模块内内存集合**（`markTutorialSeen(id, { preview: true })`），不碰 `settings`/localStorage
      （硬规则 14：预览不写盘）；`resetSettings()` **不清**它（重置音效不该让教程重新弹一遍）。
    - **一次只显示一条**：两个条件同帧命中时排队串行（`enqueueTutorial()` / `closeShowingTutorial()`，
      纯状态机、有单测），不要再写"现在能不能弹"的场景 if。
    - **打开期间世界暂停**：寝室/御膳房 `update()` 早退、`syncControls()`/`restoreControl()` 关摇杆、
      键位处理器 E/K/Shift/空格/回车各自早退、`canOpenQuests()` 为假；**但左上角「任务 ›」标签仍然显示**
      （卡片正文就指着它，`questsAvailable = canOpenQuests() || tutorial.open`，真正的入口仍被 `openQuests()`
      挡着）。其它模态（任务面板/菜单/选项）也不允许与它叠在一起。
    - **文案排版硬限制：最多 5 条、每条一行装得下（≤19.5 em）**。`Label` 的 `maxLines: 2` 超了是**截断**
      （不加省略号）：一段 20+ 字、没有空格的长句会被硬拆成「20 字 + 剩 N 字」，后面的内容被挤到第三行直接
      切掉（2026-12-11 实测：「…等级、属性、当前 HP 都能查」被切成「…属性、当前」）。
      `test/tutorials.test.ts` 按 em 宽度（CJK 1 / ASCII 0.55 / 空格 0.3）逐条守住。
    - **御膳房原来的原生 HUD 教学面板已删**（`ch01-kitchen-hud.ts` 的 `tutorialVisible` 与场景里的
      `tutorialDismissed`）：同一件事不能两个入口；那个面板不暂停世界，玩家能一边读一边被怪看见。
      它里面「推方向看视锥、墙会挡住视线」这一条已并入 `kitchen.controls` 的第一行。
    - 护栏 `test/tutorials.test.ts`（文案 em 宽度 / 偷袭文案与 §50 的现行规则一致 / 队列语义 / 四场景源码接线）、
      `test/settings.test.ts`（已读表归一化 + 预览不写盘）；实机
      `.evidence/scripts/verify-mail-255d-tutorials-2026-12-11.mjs`（390×844 四张卡 + 关闭后能走/能打 +
      同一次会话不重复弹 + 预览模式 localStorage 不被写，console 0 error，产物 `/255d-*.png` 与 `report-d.json`）。

53. **追踪表现换成两态：屏内黄星 / 屏外蓝箭头；脚下盘整个退场；完成自动续追（2026-12-12 邮件 256）**。
    用户原文（三条）：「1. 游戏开始时，追踪默认启动。2. 现在的蓝色圈加箭头在日常里出现画风太突兀，不要了。
    追踪改成以下形式：如果追踪目标在屏幕显示范围，则追踪目标上黄色五角星闪烁。如果追踪目标不在屏幕显示范围内，
    主角与追踪目标的连线和屏幕边界的交点上出现醒目的指向目标的蓝色三角荧光箭头并且闪烁。
    3. 一个任务完成后，如果追踪处于启用状态，自动追踪下一个任务。」
    - **脚下圆盘不是隐藏，是删除**：`src/ui/guide-disc.ts`、两个场景的 `guideDisc` 字段/创建/销毁、
      `syncQuestGuide()` / `syncGuideDisc()` 的盘分支、`LAYERS.guide`、`questBearing()` /
      `kitchenGuideBearing()` 全部删掉（`test/quests.test.ts` 有源码级护栏：文件不存在、场景里没有
      `guideDisc`、`layers.ts` 里没有 `guide:`）。`kitchenGuideTarget()` 保留——它现在只回答
      「这一幕自动追踪追哪一条」（`autoTrackQuestId()`），不再驱动渲染。
    - **一个组件、两种形态**：`src/ui/quest-marker.ts`（`QuestMarkers` = 世界层 `QuestStar` + 屏幕层
      `QuestEdgeArrow`）。判定拆到无 Phaser 的 `src/ui/quest-marker-geometry.ts`（`placeQuestMarker()`）：
      星标锚点在 `camera.worldView` 内（留 `QUEST_MARKER_MARGIN=20`，否则星会被上边缘切半颗）→ 星标；
      否则把「主角屏幕坐标 → 目标屏幕坐标」的连线与安全边界（`QUEST_EDGE_INSET=68`）求交，交点画箭头，
      朝向是真 `atan2`。**判定只按 `worldView`**：被 HUD 挡住不算屏幕外；不读 `window.innerWidth`。
      **内缩 2026-12-12 由 28 改成 68**：箭头锚点是交点，尖端还要沿朝向再伸出
      `ARROW_TIP=36` × 最外圈荧光 `ARROW_GLOW_MAX_SCALE=1.85` ≈ 66.6 设计 px，28 是按「箭头很小」估的，
      目标在正上方 / 正下方时尖端被屏幕上沿裁掉一截（实机截图）；68 让整支箭头（含荧光）都落在屏内。
      护栏 `test/beautify-wp4-quest-arrow.test.ts`。
      主角与目标屏幕距离 < `QUEST_MIN_PLAYER_DISTANCE=72` 时不出箭头（目标刚出屏、玩家贴着边时方向会乱抖）。
    - **深度只取常量**：星标 `LAYERS.questMarker = 2600`（**压过迷雾** `fog=500`、又高于角色动画带顶端 1900，
      低于 `effects=3000` 与所有屏幕层）；箭头 `SCREEN_LAYERS.questArrow = 6900`（屏幕层最低一档，
      `setScrollFactor(0)`，低于立绘/遮幅）。**不要**再新建叫 `guide` 的层。
    - **星标位置**：动态目标抬到头顶（`PairActor.topY` 取贴图与名字牌里更高的那个、`xiaobai.getBounds().top`，
      再减 `QUEST_STAR_HEAD_PAD=24`），静态点（床/书桌/门/屏风/案台/草堆）浮在目标点上方
      `QUEST_STAR_POINT_LIFT=42`。目标点本身（脚底/物件中心）仍然只用于判定与箭头方向。
    - **闪烁**：两层错开的 alpha 呼吸（星 960/1180ms、箭头 900/1140ms），`prefers-reduced-motion` 下
      不建 tween（静态、高对比）。对话/卡面/选项/菜单/任务面板/教程卡/演出/转场/`!isFreeRoam()`/
      `expelled|failed|done` 时两种标记都收掉（语义与旧盘完全一致，收敛点仍在 `update()` 最前面）。
    - **默认启动**：`NO_TRACKING` 的 `phaseKey=''`，第一帧必与当前幕不同 → `trackedId = autoId`。
      三个入口都验过：寝室预览 explore、`标题 → 继续游戏`（检查点 `kitchen.explore`，`resume: 'explore'`）、
      `标题 → 开始游戏`（寝室 intro 第一帧就是 `q.dorm.wake`）。
    - **完成自动续追**：`src/story/quests.ts` 的 `TrackingState` 新增 `trackedActive`（开始追它时它还是进行中）；
      `reconcileTracking()` 发现「追踪中的那条变 done 且 `trackedActive`」→ 用 `nextTrackableQuest()`
      改追它**后面**第一条 active 且可追踪的任务（手动追踪也算），没有就 `trackedId = null`。
      玩家手动点开一条**已完成**的任务回看（`trackedActive=false`）不会被顶走；手动停止追踪
      （`trackedId=null`）之后不会被自动追踪点亮。跨幕仍以换幕规则优先。
    - 护栏 `test/quests.test.ts`（规则 + 自动续追五条 + 两张任务表 + 源码接线 + 存档不写）、
      `test/quest-marker.test.ts`（两态判定 / 边界内缩 / 抖动保护 / 层级排序 / reduced-motion 与
      「不新增图片素材」源码契约）、`test/ch01-kitchen-guide.test.ts`（自动追踪目标 + 收敛点）、
      `test/ch01-kitchen-pair-follow.test.ts`（锥与标记的接线没打架）；实机
      `.evidence/scripts/verify-mail-256-quest-markers-2026-12-12.mjs`（390×844、`hud=0`、真 Chromium，
      产物 `/256-*.png`、`256-star-blink.gif`、`256-arrow-blink.gif`、`report.json`，15 条断言 0 失败）。

54. **战败 = 10% 经验 + 失败结算卡 + 失败曲《驱逐》；被追击进战斗换《梁上君子 · 追击》（2026-12-12 邮件 uid=257）**。
    用户原话：「战斗中被怪物击败，触发失败结算，弹出失败结算窗口，只有10%的经验。失败结算也生成一个失败音乐，
    名为《驱逐》，电子乐风格，绝境中带着希望。」「被敌人追击进入战斗时，战斗音乐改为《梁上君子·追击》。」
    - **10% 的口径是「本场本该获得的经验 ×10% 向下取整」**（不是另按等级折算一套）：
      `defeatExperience(base) = floor(base × 10 / 100)`，`59 → 5`、`9 → 0`（0 就是 0，不白送 1 点）。
      战败**照常走 `grantExperience` / `levelUps`**（10% 也可能升级），回满血按结算后等级上限；
      已用道具扣除、buff 场次 −1 等行为不变。护栏 `test/rpg-run-state.test.ts`（10% / 取整 / 升级回满 / 0 经验）。
    - **失败卡也是结算卡**：`openBattleDefeat` 保留原标题/剧情文案/hint/按钮，另加
      `经验 +N（战败 · 仅 10%）`、经验条从战前滚到战后、升级块、`生命 已恢复至 X/X`。数值与节拍只有一份
      （`buildSettlementView(report, kind)` / `expSnapshotAt` / `victoryTimeline(reduced)`），
      **不许复制第二套经验条公式**；`reduced` 下全部时长 0，入场交给 modal 转场，不手写 tween。
      场景侧一份 `settlementReport()` 同时喂胜利/失败卡；预览 `phase=defeat` 也看得到这份演示结算，
      **仍然不写 run/存档**。
    - **失败曲《驱逐》是场景内 cue，不是绑定**：`BGM_TRACKS.ch01Defeat`（`audio.bgm.ch01_defeat`，
      fadeIn 320 / fadeOut 500），资源在 **`battle.common`**（`required:false`）。战败判定那一刻
      `bgmManager.play('ch01Defeat')`，只起一次（`defeatBgmStarted` 闩；`animateDefeat` 与
      `showDefeatOverlay` 两条路径 + 预览 `defeat` 都覆盖）。回御膳房/重开/回标题由下一个场景的
      `enterScene` 收掉。**不要写进 `SCENE_BGM`**。见 `docs/AUDIO-BGM.md` §3.0.3。
    - **chase → 战斗曲**：「被追击进入战斗」= 发起时 `phase === 'chase'`——被追上（`enemy.caught`）
      或主动打「!」的怪；「?」态（我方先手）与正面主动攻击**不算**。判定只在御膳房
      `resolveEngagement()` / `enemy.caught` 一处，写成 `encounter.chase` → `BattleSetup.chase`；
      战斗场景 `startBattleBgm()` 只读这个布尔：`chase` → `enterScene(this, sceneTrack('ch01KitchenChase'))`
      （**入口 cue**，只覆盖这一次进入），否则 `enterScene(this)`。**不要改 `SCENE_BGM`、不要 `bindScene`**
      （会把跨场景解析污染成「战斗一律追击曲」）。
    - **追击曲的 bundle 归属**：单拎成 **`ch01.chase`**（只装这一首，budget 1 MB），
      `ch01Kitchen` 与 `battleKitchen` 的 `requires` 都依赖它；从 `ch01.stealth` 移出（同一 key 不能重复登记，
      战斗模块也不该为了追击曲背上整套下蹲/偷袭素材），`ch01.stealth` budget 6144→5376。
      舞台目录的 `requires` 必须与模块一致（`test/stage-catalog.test.ts` 集合相等）。预览旋钮
      `?stage=battle.ch01.kitchen&chase=1` 只用于验收 BGM。
    - 护栏 `test/battle-defeat-wiring.test.ts`（面板接线 / 失败曲 / chase 三条）+ `test/bgm.test.ts`
      （追击曲在 `battleKitchen` 闭包、只登记在 `ch01.chase`；失败曲不是绑定）
      + `test/battle-victory-view.test.ts`（defeat 视图文案 / 共用公式）。

55. **美化守则（2026-12-12「全面美化」基座）**：五个画面包共用同一套令牌与卡片件，别各写各的。
    - **新动效必须 reduced 降级**：系统 `prefers-reduced-motion` 或游戏内「动效：减弱」
      （`resolveReducedMotion()`）下退化成静态构图——保留信息层，去掉位移 / 抖动 / 闪烁 / 呼吸。
      模态的入场 / 退场只交给 `mvvm.modal.open()`（套 `modalTransition()`，见 `src/ui/modal-guard.ts`），
      **不手写 tween**：手写一份就绕过了 reduced 闸，还会和框架的关闭动画抢同一批属性。
      时长只取 `src/theme/avm-tokens.ts` 的 `MOTION_TOKENS`（enter 220 / exit 160；
      呼吸 960 与 1180 两个**错开**周期——同屏两个会呼吸的元素不许同周期，否则同步成「一起亮一起灭」）。
    - **UI 颜色只取主题令牌**：鎏金 = `AVM_THEME.colors.primary`、危险 = `AVM_THEME.colors.danger`，
      经 `CARD_TOKENS` / `cssColor()` 用；UI 里不写十六进制。
    - **新 UI 素材进 `core` bundle**（常驻，不随场景释放）：登记 `src/assets/keys.ts` + `docs/RESOURCE-SPEC.md`，
      跑 `assets:scan` + `assets:check`。
    - **标记类（星标 / 箭头 / 气泡 / 旋涡）不引图片**：程序化绘制，depth 只取 `LAYERS` / `SCREEN_LAYERS` 常量加减。
    - **暗角 / 颗粒 / 衬底不压 Compose UI**：氛围层永远在 Compose UI 之下。页眉衬底夹在 `LAYERS.fog + 1`
      （只压地图 / 家具 / 地面标记，不压角色、任务星标、出屏箭头、立绘和 Compose UI），
      屏幕层一律 `setScrollFactor(0)`。
    - **像素字体只用 24 / 36 / 48 三档**（`displayFontStyle()` 编译期挡住其它字号），正文一律用主题字体。
      **新增标题 / 标签文案后跑一次 `python3 tools/check-display-font-coverage.py`**：
      方舟像素 12px 缺字时**整串回落系统字体**（`displayFontFamily(text)` 读 `DISPLAY_FONT_MISSING`），
      不要让像素字里夹黑体字。
    - 卡片件：`src/ui/card-kit.ts`（`cardHeader` / `goldRule` / `progressBar` / `iconButton`），
      参考实现 `src/ui/history-modal.ts`；规范见 `docs/ART-STYLE.md` §9。护栏 `test/avm-tokens.test.ts`、
      `test/card-kit.test.ts`。
    - **教程 / 提示文案里的追踪标记描述要与 §53 的两态一致**：`src/story/tutorials.ts` 的 `dorm.quests`
      第 3 条已从「脚下出现蓝色指引圈，指向目标。」改成「目标头上有黄色五角星；出屏看蓝色箭头。」
      （脚下指引盘已整个删除）。新写的提示文案一律照 §53 的两态写，别再提「指引圈 / 脚下箭头」；
      护栏 `test/beautify-wp2-hud.test.ts`（文案要含「五角星」「箭头」「蓝」，不许出现「指引圈」）。
    - **像素字体缺字表 `DISPLAY_FONT_MISSING` 在文案变更后要重算**：跑
      `python3 tools/check-display-font-coverage.py`（只读，打印缺字表 + 可直接粘贴的常量），本轮重算后是
      **62 字**。改标题 / 卡头 / 按钮文案之后都要重跑——新文案里夹一个缺字会**整串**回落系统黑体。

56. **养成系统真值（2026-12-16 拍板）**：
    - 碎片唯一表在 `src/rpg/fragments.ts`：情绪 7 种（happy/sad/angry/awkward/worry/joy/calm）× 品格 7 种（loyal/humble/kind/brave/temper/reason/diligent）× 4 档（shard 残片 / crystal 结晶 / bead 凝珠 / treasure 瑰宝）；id `emo.<key>.<tier>` / `virtue.<key>.<tier>`；命名 `XX的XX`；折算值 1/5/25/100；3 下位→1 上位合成。场景/UI 不得另写一份表。
    - 技能升级在 `src/rpg/skills-upgrade.ts`：`SKILL_EMOTION_TAGS` 是技能情绪标签唯一真值（解离突刺 = 欢欣 / 愤怒 / 宁静）；每升一级对**每个情绪标签各交 1 枚**同档碎片（1→2 残片 … 4→5 瑰宝）；上限 Lv.5；威力 `power × (1 + 0.1 × (level − 1))`，**只作用于玩家技能**。普通攻击与无情绪标签技能不可升级。
    - 心图在 `src/rpg/heart-map.ts`：7 分支 × 4 节点（`heart.<virtue>.<tier>`），前置=同分支前一节点，消耗 1 枚同档品格碎片；**分支不互斥、28 节点可全部点满**；节点给属性（仁义→生命、勇敢→攻击、忠诚→防御、谦逊→闪避、理性→暴击、勤奋→速度、节制→意识强度），`heart.brave.treasure` 另解锁主动技能 `player.pofu`「破釜突刺」；生命节点点亮时当前生命同步 +同值。
    - **`statsForRun(run, character)` 是玩家有效属性唯一入口**（等级基础 + 心图加成）：战斗队伍、菜单属性卡/摘要、`totalCrit`、战斗结算回血上限、读档 hp 夹取全部走它；`statsForLevel` 只算等级基础/升级成长。别漏一处导致「面板有加成、战斗没有」或读档 HP 被基础值压低。
    - 掉落在 `src/rpg/drops.ts`：按敌人 `codexId ?? id` 查表；胜利与背刺**同一张表**。战斗胜利自动入包并在胜利结算列出掉落；战败无掉落；**背刺成功直接入包、不再落地拾取、不给经验**（2026-12-26 邮件 uid=284：`bag.collect()` 成功 → 获得物品卡片 + `已获得 …`；仅写盘失败才落一条可拾取地面掉落兜底；双齿铜钥仍为地面主动拾取）。识能碎屑 `chip` 幻影也少量掉、矿工主掉；1 枚 = 5 零钱，物品页兑换；学校小卖部未做。
    - 当前可稳定获取的掉落：御膳房幻影（情绪碎片）与慈宁宫金吾卫（`guard-cining`，按正常幻影掉忧虑残片；战斗胜利与背刺同一张表）；**幸福/尴尬及其余品格仍无剧情来源**（心图只做界面/逻辑，来源后续补）；不要擅自给幻影加品格掉落。预览 `previewRun()` 带演示碎片，只用于验收，不写盘。
    - 存档仍是 v1：`RunStateV1` 扩展 `fragments` / `money`，`CharacterStateV1` 扩展 `skillLevels` / `heartNodes`；旧档缺字段补默认。护栏：`test/rpg-fragments.test.ts`、`test/rpg-skill-upgrade.test.ts`、`test/rpg-drops.test.ts`、`test/rpg-heart-map.test.ts`、`test/ch01-kitchen-backstab-drops.test.ts`、`test/battle-victory-drops.test.ts`。
    - **心图 UI 是星盘（2026-12-16 用户要求：天赋分支图 / 原神命之座风格）**：几何/状态样式的真值在 `src/ui/heart-map-view.ts`（`heartMapLayout` / `heartNodeVisualState` / `heartLinkStyle`，单测 `test/heart-map-view.test.ts` 锁 28 节点不出界不重叠与标签不压节点）；`rpg-menu.ts` 只消费它，不要退回 7 行节点按钮。美化素材在 `GROWTH_UI_ASSET_KEYS`（core bundle），情绪/品格色表在 `src/theme/fragment-colors.ts`，技能/碎片图标映射在 `src/ui/growth-icons.ts`；模态内不写 tween（`test/beautify-wp5-menus.test.ts` 护栏），静态高亮即 reduced-motion 降级。

57. **慈宁宫立物删改必须同时管「画面 / 资源 / 碰撞」三件事（2026-12-20 邮件 258）**：
    - 删一种立物（如 `stele`）要一起改生成脚本（`tools/compose-cining-map.py` 的 `STANDEE_KEY` + 5x 段）、
      切片脚本、`CINING_PROPS`、`keys.ts` / `bundles.ts` / `RESOURCE-SPEC` / `ASSET-CREDITS`，并重跑合成；
      运行期贴图与 `page` 里不再有它，`assets-src` 的源切片可留作历史但不得再被切/发布。
    - **`o` 挡路格必须有可见道具**：只删立物不改 ASCII 会留下「有碰撞、没画面」的隐形障碍。删完把对应格改回 `.`，
      `test/cining-visual-coherence.test.ts` 现在会遍历全部 `o` 格断言「每格都有 prop」。
    - **花坛立物要按主角尺寸验收**：主角站立帧头宽 125 源px × `PLAYER_SCALE 0.6138` ≈ 77 设计 px、肩线 ≈143。
      牡丹切片按 0.55 等比缩小（不许横向/纵向压扁），单朵花头 ≤ 头宽、整丛 ≤ 肩线+8，护栏同一文件。
    - **`5c` / `5d` 两条摆花路径都要看**：`5d` 曾误用 `5c` 残留的 `by1`，把其余花坛的花全堆到北墙最后一块花池；
      改摆花密度/锚点后必须分别截北墙花池与南夹道/前庭花坛的实机图确认。
    - **栏杆/望柱同例（2026-12-20 邮件 259）**：东院白石栏 `rail` + 望柱 `post` 因透视/比例与周围场景不协调，
      同样按「画面 / 资源 / 碰撞」三件事整体删除：`CINING_PROPS` 8 条东院 `lowwall`、`rail`/`post` 立物、
      生成脚本段、切片配置、发布贴图、资源键与 catalog 一并清理；原 8 个 `o` 挡路格改回 `.` 可走。
      西院 `lowwall` 2 格（花障 `hedge-h` + `hosta`）保留不动。

58. **探索攻击反馈 / 演出只有一份真值（2026-12-20 邮件 260-A）**：
    - 唯一实现在 `src/world/explore-attack-controller.ts`（`ExploreAttackController`），纯参数/几何在
      `src/world/explore-attack-plan.ts`（无 Phaser，可单测）。它同时拥有：锁定反馈（脚底椭圆环 156×64、环下沿锁定角标、
      头顶 `◆ 目标名 · 状态` 徽标、相机 `worldView` 边缘收拢 + `topReserve` 顶部避让、可偷袭呼吸、切换放大；
      `reduced` 下不放大不呼吸不建 tween）与出招时间线（冲刺 140ms / reduced 0ms、`setStrikeOverride` + 逐帧
      `showStrikeFrame(CH01_Q_BACKSTAB)` 8×55ms、命中帧 3 红闪/相机白闪/斜斩/`impactRing`/`sparkBurst`、收势复位 +
      `onComplete`、缺帧条降级、背刺音效一处）。状态词/颜色只来自 `ui/attack-target.ts`（由 `resolveEngagement()`
      的 reason 驱动），控制器不重新判定。
    - 御膳房 `ch01-kitchen-scene.ts` 与慈宁宫 `world/cining-enemies.ts` 只保留各自「目标选择 + 结算分支」
      （草堆/飞行剧本、背袭变身、进战斗、映影散场、掉钥匙/战利品）；不许再自建脚环/角标/徽标/斩击/帧条时间线，
      `src/` 里除控制器外不得调用 `.showStrikeFrame(` / `.setStrikeOverride(` / `attackTargetHint(`。
      新增探索场景必须复用本控制器。
    - 进战/结算参数要在冲刺前抓取（慈宁宫 `CiningBattleRequest.point = battlePoint()` 曾会被冲刺位移带偏）；
      场景/模块在 `resumeAfterReturn` / `destroy` 要 `attackFx.cancel()/destroy()`。
    - 护栏 `test/explore-attack-shared.test.ts`；同类表现审计（交互金圈、10 秒伪装替身/倒计时、地面拾取等
      已共用/规则不同/后续项）见 `docs/EXPLORE-ATTACK-REUSE.md`。改慈宁宫/御膳房攻击表现先读该文，别再把公共逻辑抄回场景。

59. **敌人技能攻击条按 art + skillId 走公共查表（2026-12-20 邮件 260-B）**：
    - 唯一查表入口 `enemyAttackStripFor(art, skillId)`（`src/assets/keys.ts`）：`miner`、`cook/helper`、`eunuch`、`guard`
      分别映射到自己的 `BATTLE_*_ATTACKS`；战斗场景 `enemyArt()` 同时挂对应的 `attacks` 表，`enemyStrikeStrip()` 只转调它。
      未知技能 / 未配条的新 art 返回 `undefined`，走程序化 `nudge + slashArc` 兜底、不阻断回合；**新增敌人 art 无条 = 缺陷**，要补表、补护栏。
    - 太监（拂尘横扫 `eunuch.sweep` / 袖里阴风 `eunuch.oil`）与金吾卫/禁军（铁臂横扫 `guard.sweep` / 禁军冲撞 `guard.oil`）
      四条左向 10×400×400 帧条随 `battle.kitchen` 发布（金殿 `battle.ch01` 不加载）；御膳房与慈宁宫同 art 共用这一份。
      制作/复验工具 `tools/make-eunuch-guard-attack.py`（first-frame / sheet / manifest / verify），数据见
      `assets-src/character/battle/eunuch-guard-attack-manifest.json`，护栏 `test/battle-cining-attacks.test.ts`。

60. **慈宁宫北庭无树、不得再有树倒影（2026-12-20 邮件 260 第 2 条）**：
    - 实体海棠只有西院盛花 `tree.west(bloom)` 与东院枯枝 `tree.east(bare)`，`CINING_TREES` / `CINING_MAP_TREES` /
      `CINING_MAP_SILK_ANCHORS` 只保留这两处；北池 `tree.north`、`reflection` 状态/锚点、`CINING_MAP_NORTH_REFLECTION`
      及 `reflection-north-{half,whole}.webp` 全部已删。`CiningGarden` 不得再读 `state.lions` 画两态倒影。
    - 南池 `reflection.webp` 是断桥池两岸实体海棠的倒影，**保留不动**。狮谜解开仍有通知 `lionsSolved`、石转/通水/门闩音效、
      开北拱门与 `northArchOpened` 通知；不要误以为倒影是唯一反馈。护栏 `test/cining-garden*.test.ts`、`test/cining-map.test.ts`，
      变更说明见 `docs/CINING-VISUAL-REVIEW.md` §9 / `docs/CINING-IMPLEMENTATION.md`。

61. **慈宁宫两座半桥与桥座机关用入库贴图，不在运行期烘焙/拉伸（2026-12-20）**：
    - 桥：`CiningBridgeVisual` 直接显示 `CINING_ASSET_KEYS.map.puzzle.bridge`（`puzzle/bridge.webp`，**1344×576 = 7×3 格设计 672×288 的 2×**；两座半桥共用，显示 `setDisplaySize(length, deckH)` 整格铺满）。桥图由 `tools/build-cining-puzzle-assets.py` 的 `straighten_ends()` 把左右端逐行拉直成垂直边（≥72% 画宽的行整行重采样，两端 alpha=255；554 行），桥端正好落在池塘/中轴边线；**不得退回 0.23 格搭接或留透明边**（用户 2026-12-20「可以用一下变形拉伸工具，把桥的左右两边拉竖直，让桥边和池塘边完美贴合起来」）；不要退回运行期 `ensureCanvas` 拉伸石板/栏板，也不要改 `ciningBridgeVisualState` 的沉 34px / alpha 0.22 / 760ms 等行为常数。
    - 桥座：`CiningBridgeSeatVisual` 的参数唯一真值 `CINING_BRIDGE_SEAT_ART`（东 `bellSeat` 400×512，高 1.72 格；西 `stoneSeat` 504×448，高 1.06 格）；旧的 60px 小铃/小石花图标、椭圆石台与 `bakeStoneFlower`/`stoneFlower` 已删（`CiningLockVisual` 门锁上的小铜铃 `bakeBell` 保留）。立物/光晕/接地影在 `LAYERS.props+2..4`（低于白雾与角色，探索遮罩照旧），只有摇铃的瞬时声纹在 `LAYERS.effects`（否则站在铃正南按 E 会被自己的角色贴图挡住）。`reduced` 下只落静态终值。
    - 素材：Seedream 5.5 原生 Alpha 2K 源图 3 张（job 见 `docs/ASSET-CREDITS.md` §42），只经 `tools/build-cining-puzzle-assets.py` 裁边/缩放（桥铺满 1344×576 + `straighten_ends()` 端头拉直）/**确定性调色 `grade_image()`（桥降饱和 0.58、压高光、略偏冷白；桥座轻调）**/q92 WebP（`--check` 可复核：桥验左右列不透明 554/554）；登记 `CINING_ASSET_KEYS.map.puzzle.*` → `ch01.cining` → `pnpm assets:scan`。**`ch01.cining` 依赖的 `ch01.kitchen` 等包里的资产不能挪进别的包**；桥/桥座不新增玩法判定，不改交互格点 `[15,43]`/`[33,43]` 与 160px 半径。护栏 `test/cining-puzzle-art-assets.test.ts`、`test/cining-puzzle-bridge-visual.test.ts`、`test/cining-puzzle-layout.test.ts`；实机对照/动态 GIF 见 `docs/CINING-VISUAL-REVIEW.md` §11。

62. **慈宁宫断桥池已无树倒影，改放 24 帧游动的锦鲤（2026-12-20）**：用户原话「这个池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」「你这鱼要是不会动可以生成序列帧，我不缺视频生成额度，不用给我省。」
    - 北池两态倒影（邮件 260）与南池 `reflection.webp` 均已整套删除：不得再生成/发布 `reflection*.webp`，`CINING_MAP_REFLECTION`、`CINING_ASSET_KEYS.map.reflection`、`compose-cining-map.py` 的 `make_reflection`/`draw_reflection`、`CiningGarden.buildReflection`/`reflection` 字段都不得回归（`CINING_GATES.reflection` 只是桥格集合，保留）。
    - 断桥池池中生气由 8 条锦鲤承担：`CINING_ASSET_KEYS.map.koi[0..3]` → `koi/koi-swim-{0..3}.webp`（每张 3072×176 = 24 帧 ×128×176，单帧 90ms 循环；红白/橙金/三色/墨鲤）。素材链：Seedream 5.5 静图（`tools/build-cining-koi-assets.py`，存 `assets-src/cining-polish/koi/`）→ 4 个 MiniMax-H3 5s 1080P 纯绿幕俯视游动 sequence job（`smxvkqehy7e68a6` / `smxvkqei56646fc` / `smxvkqeicffdb3f` / `smxvkqeii490073`）→ `runSequenceFrames({count:24})` 抠像帧 → `tools/build-cining-koi-anim.py`（整条统一缩放、按包围盒中心对齐去漂移、轻调色、拼 24 帧横条 q92）。**用户明确说「不缺视频生成额度，不用给我省」——鱼要会自己摆动，不许只靠静态图平移/转向冒充。**
    - 运行期：`src/world/cining-koi.ts` 纯逻辑（`CINING_KOI_BANDS` 四条永久水带，不含 rows42–44 桥面；`CINING_KOI_PLAN` 8 条每带 2 条；`ciningKoiPose(spec,tMs)` 利萨如轨迹+朝向+±0.05rad 摆尾；`CINING_KOI_ANIM={frameW:128,frameH:176,frames:24,frameMs:90}`）；`CiningGarden.prepareKoiFrames/buildKoi/update` 注册 24 个帧切片、深度 `LAYERS.props+2`（水纹之上、桥面/白雾/角色之下）、按 `this.time` 同时更新轨迹与帧号（错开相位、帧号不变不重复 setFrame）、`reduced` 停 t=0+第 0 帧。护栏 `test/cining-koi.test.ts`、`test/cining-garden*.test.ts`；对照/GIF 见 `docs/CINING-VISUAL-REVIEW.md` §12、来源 `docs/ASSET-CREDITS.md` §43。

63. **金手指版 vs 发布版是独立的构建版本开关（2026-12-20 邮件 uid=264）**：用户原话「打包相关流程新增参数，可以决定打包是否包含左下角测试入口。含有测试入口的版本叫金手指版，反之叫发布版。」「以后说打包传坚果云默认是传两个版本，除非特别提。」
    - 两个维度别混：`build-android.mjs --release` 一直是「Cordova 签名发布构建」；edition 才决定带不带标题左下角「测试」入口（舞台清单 + 音乐试听）与设置里的「金手指」属性修改。两种 edition 都能走 debug / 签名 release。
    - 真值 `tools/build-edition.mjs` + `vite.config.ts` 的构建期常量 `__AVM_GOLDENFINGER__` / `__AVM_EDITION__`：`resolveEdition()` 顺序为 `--edition` > `AVM_EDITION` > 默认（`pnpm dev`/serve = 金手指版；`pnpm build` 与 `build-android.mjs` = **发布版，默认安全**）。脚本：`build:goldenfinger`、`build:releaseedition`、`android:debug:goldenfinger`、`android:release:goldenfinger`、`android:debug:both`、`android:release:both`；原 `android:debug` / `android:release` 保留（默认发布版 edition）。
    - 发布版必须**构建期摇掉**：标题「测试」按钮、`stage-list-modal`、`boot-scene` 的 `?stage=`、`main.ts` 的 `installStageConsole`、设置「金手指」页与 `goldenfinger-panel` 全在 `if (__AVM_GOLDENFINGER__)` 里并用动态 `import()`，不得在标题/设置顶部静态 import。发布产物里没有这些模块，`__AVM__.stages` 恒 `null`，不存在「隐藏但可调用」的入口。
    - APK 产物名由 `androidApkFileName()` 生成：`assassins-vs-miners-<ver>-goldenfinger[-debug].apk` / `assassins-vs-miners-<ver>-releaseedition[-debug].apk`。**「打包传坚果云」默认传两版**（`pnpm android:release:both` → 两 APK 都上传并写清身份），除非用户明确只要一版；规则与矩阵见 `docs/BUILD-EDITIONS.md`、`docs/ANDROID.md`。
    - 金手指版「设置 → 金手指」改当前周目：等级/当前等级内经验/当前 HP/零钱/全部背包道具（`src/rpg/goldenfinger.ts` 不可变规约；派生值只由 `statsForRun()` / `maxHpForCharacter()` 现算，不写死；升级按新、旧有效最大生命差值加当前 HP 再夹 `1..新上限`；背包走 `addItem/removeItem`）。每次修改 `persistGoldenFingerRun()` 写 `avm.run.v1` 并同步「最近使用槽位」（`avm.activeSlot.v1`：`writeSlot` 成功/非预览读档成功时记录、`resetRunState()` 清掉；只替换该槽 `run` 快照，不改存档版本/其它字段；无/空/坏槽给提示不伪造）。**预览模式不写任何存储**（控件禁用 + store 直接拒绝）。
    - 测试入口音乐区（uid=264 接 262）：默认折叠成「音乐 · 共 N 首 · 展开」按钮（`musicOpen = ref(false)` + `Branch`），展开后两列 `Grid` 放进按 `bgmMusicViewportRows(12, 2, 6) = 6` 行整行对齐的 `Scroll`，12 首全部可见可点、更多曲子区内滚动；不得退回固定 3/5 行藏曲子的 `MUSIC_ROWS`，也不得再默认全铺。护栏 `test/build-edition.test.ts`、`test/goldenfinger.test.ts`、`test/bgm-menu-model.test.ts`；细节 `docs/BUILD-EDITIONS.md`、`docs/SAVE-SYSTEM.md` §13、`docs/STAGE-PREVIEW.md` §11/§13；证据 `.evidence/email/264/`。

64. **三态白雾铁律：雾面上擦开的每一笔，探索遮罩上都要有对应的一笔，explored 集合也要同源收录（2026-12-21 邮件 uid=273）**：用户原话「这里白雾区域在主角离开之后又会变回去。请修复这个问题。」
    - 慈宁宫白雾每帧整张重画：`renderFog()` = 全白底 → 按 `exploredCanvas` 擦出已探索浅雾（`1 - CINING_FOG.exploredAlpha`）→ 再按「当前视野」擦清楚。因此**离开后能保留什么，只由探索遮罩和 `explored` 集合决定**；任何只在 `surface === 'fog'` 擦、不写遮罩的笔触都会在离开后整块退回浓白。
    - 慈宁宫 `CiningFog.paintVision()` 的 `polygon.ambient`（脚底 2.5 格全向环境光）曾整个关在 `surface === 'fog'` 分支里，只在雾面 destination-out、遮罩不写；场景 `updateVision()` 的 `explored` 又只收 `tilesInPolygon()` 的 120° 视锥格，于是「身后/侧面被环境光擦亮」的格 `explored=false、mask=0`，玩家一移动/转向即变回 α=255。修法：① `paintVision()` 的 ambient 对两种表面都画——雾面径向渐隐 destination-out，遮罩 `source-over` 实心白圆（只增不减、不羽化，数值仍只读 `CINING_FOG`）；② `src/map/core/vision.ts` 新增 `tilesInAmbient(room, origin, radius)`（按格心、与雾面整圆同源），场景 `updateVision()` 把它并入 `explored`（只并入 explored，**不并入 `visible`**，敌人/宝箱视锥判定口径不动）；③ 不要靠「雾面多擦一次」或调亮 `CINING_FOG.exploredAlpha` 掩盖，那会让旧格离开后仍是浓白。
    - 护栏 `test/cining-fog.test.ts`（ambient 写遮罩的源码护栏 + 真实地图 [12,48]→[15,48] 复现：离开后旧格 `ciningFogState='explored'`、`ciningFogAlpha=0.13` 而非 unknown 1）与 `test/cining-scene.test.ts`（`updateVision` 调 `tilesInAmbient` 并入 explored、不进 visible）。以后给三态雾新增任何擦除笔触（环境光/剧情揭示/新锥形），先同时补上它的遮罩笔触与 `explored` 收录，再谈表现；御膳房黑幕的 `paintVision()` 一直是两表面都画 ambient，不要把它退化成慈宁宫旧写法。

65. **战斗「闪避」的完整反馈只有一套口径（2026-12-21 邮件 uid=274）**：用户原话「当触发闪避时，应该有明显的闪避字样跳出，并且有闪避音效（可用游戏素材大师生成），另外加一个炫酷的特效。」
    - **演出入口唯一**：`battle-ch01-scene.ts` 的 `triggerDodge()` 只调 `playDodgeLabel()` + `playDodgeBurst()`（`src/ui/battle-dodge-fx.ts`）；`animateDodge()` 只作为未配对 `dodge` 的兜底（立即 `triggerDodge()` + 140ms 步进）。纯参数/落点/时间表/触发比例在无 Phaser 的 `src/ui/battle-dodge-plan.ts`（`DODGE_LABEL_TEXT='闪避'`、`planDodgeLabel()`、`DODGE_FX_TIMING`、`DODGE_TRIGGER_FRACTION=0.65`、`dodgeTriggerMs()`、`dodgePairsWithAttack()`）。**禁止**退回 `showImpactBadge('闪避', …)` 的 32px 侧边提示，也不要在别的场景/模块另写第二套闪避大字。
    - **触发时机 65%（2026-12-21 用户追加反馈「闪避动作的触发时机在对方已经完成65%动作的时候」）**：**不改 core 事件顺序/判定/状态/日志**（`battle.ts` 仍 `[dodge, attack(dodged:true)]` / `[enemy-face, dodge, enemy-skill(dodged:true)]`）。场景 `playSteps()` 用 `dodgePairsWithAttack()` 配对相邻 `dodge` 与随后的 `attack`/`enemy-skill`（`dodged:true` 且 actor/attacker/skill 对得上），跳过独立 `dodge` 步骤并把 `pairedDodge` 传给攻击方：`animateAttack()` 的 `actor.playTrack()` 与 `animateEnemySkill()` 的 `actor.playStrike()` 传 `atFraction: { fraction: DODGE_TRIGGER_FRACTION, fire }`。`BattleActor.playStrike()` 正常帧条按 `attackElapsed >= (frameCount×frameMs)×0.65` 首次触发一次（命中卡肉 `attackFrozenUntil` 期间 `attackElapsed` 不走，按动作进度算）；reduced/缺帧兜底总时长 `80/speed`（非 reduced 缺帧 `160/speed`）按 `Math.round(total×fraction)` 触发一次，`destroyed` 后不触发。场景 `animateEnemySkill()` 无 strip 震地兜底总时长 `(reduced?180:780)/actionSpeed`、缺帧 `swingFallback` 总时长 `(reduced?180:580)/actionSpeed` 与玩家攻击缺 actor 兜底都用 `dodgeTriggerMs(total)` 触发；近身 `lungeToStrike` 冲刺算在动作开始前（65% 以攻击帧条/动作本体时长为准）。65% 前闪避者留在原格、攻击方朝旧 slot 出招；65% 才位移/翻转+大字+音效+特效；`next()` 只在攻击方动作（含回位）结束后继续，`onceDodgeTrigger()` 保证只触发一次，`lifecycle.isLive(runId)` 防悬挂。
    - **大字**：鎏金外圈（52px）+ 宣纸白主字（46px）+ 墨色描边，弹入 0.28→1.16（Back.easeOut）→ 回弹 1.0 → 停留 → 斜向飞出淡出；非 reduced 带两层文字拖尾。**2026-12-21 用户反馈「闪避两个字也不用那么大，小一些，原本一半的宽高就好」：字号与包围盒严格为原宽高的一半（原 92/104、228×124 → 46/52、114×62 设计 px），不要再调大**。落点由 `planDodgeLabel()` 夹在 720 设计框内并保证「头顶上方模式」下沿至少让出头顶名字/血条 64px（`aboveHead` 96）；安全区压低导致上方塞不下时切到闪避者侧旁模式（与血条横向让开）。玩家闪避与敌人闪避共用同一套。
    - **专属音效**：`BATTLE_ASSET_KEYS.sfx.dodge = 'audio.sfx.battle_dodge'`（`battle.common` bundle，`assets/audio/sfx/battle_dodge.mp3`，合成脚本 `tools/make-dodge-sfx.py`，非 AI）；`triggerDodge()` 用 `this.playSfx(BATTLE_ASSET_KEYS.sfx.dodge, 0.86)`，静音/音量走原通道。**不要删除或改回 `sfx.blink`**——blink 仍是移动/闪现等动作的音效。
    - **层次特效（仅非 reduced）**：起点三层斜向拖影 + 落点余像、路径速度线 + 亮流线、双色弧形刀光、落点双冲击环、金/白微粒与十字星芒、落点短高光、`screenRumble` 轻震。全部一次性 tween 自毁、不挂 update、不改任何判定/数值/事件顺序。
    - **reduced 退化**：`this.reduced` 时**仍先播专属闪避音效与静态大字**（停留 420ms 后淡出，不缩放/不飞出），角色直接落位；不调用 `playDodgeBurst()`，`screenRumble` 传 `reduced:true` 内部直接跳过。仍按攻击动作 65% 触发（帧条 80ms 兜底 → `52ms`；震地/缺帧兜底总时长 180ms → `dodgeTriggerMs(180)=117`）；未配对 `animateDodge()` 兜底才用 140ms 步进，回调前用 `this.lifecycle.isLive(runId)` 防场景销毁/runId 切换后悬挂。
    - 护栏 `test/battle-dodge-fx.test.ts`（纯布局/源码接线/reduced/资源/文档）；说明与验收见 `docs/DESIGN-BATTLE.md` §8.3、`docs/RESOURCE-SPEC.md` §2、`docs/ASSET-CREDITS.md` §45；实机证据 `.evidence/email/274/`。

66. **慈宁宫开幕唯一真值 / 一次性 / 跳过同收尾（2026-12-21 邮件 uid=275）**：用户原话「现在要按上面剧本实现完整开幕」「只在首次从御膳房正式进入慈宁宫时播一次」「跳过必须幂等走同一收尾」。
    - **文案唯一真值** `src/story/ch01-cining-opening.ts` 的 `CINING_OPENING_BEATS`（27 句逐字原文 + 6 个演出节拍 token：`eunuch-cross`/`approach-pat`/`eunuch-turn`/`eunuch-sneer`/`revert-stab`/`transform-eunuch`）；场景不硬编码任何台词/舞台指示，舞台指示不混进台词正文。旁白/动作行 `speaker: '旁白'`（面板不显名、收立绘，不挂角色脸）。开场第一句世界外观必须是老麦（`openingActorAt(0)='oldMai'`），`oldMai→zhou→eunuch` 三阶段由纯函数给出，收尾恢复 `zhou` 本体。太监台词固定 `role: 'cining-eunuch'` → `img.char.portrait.eunuch`（复用金殿蓝袍半身图登记进 `ch01.portraits`；御膳房全局「太监」仍显式 `null` 收脸）；`周全（太监形态）` 必须走 `SPEAKER_PORTRAITS` 精确表项（太监脸），不得落进 `includes('周全')` 兜底。
    - **替身/演出**：主角替身只用 `CiningDisguiseBody`（支持 `oldMai`/`eunuch`/`guard`，八方向站走 + 脚底阴影 + `setFacing`/`playBump`/`playHit`/`flash`；等比 `castScale`，禁止拉伸或给周全贴图染色）；刺击复用公共 `ExploreAttackController`（`showStrikeFrame`/`setStrikeOverride` 仍只允许控制器调用），受击真太监退场、善变音效复用 `CH01_KITCHEN_ASSET_KEYS.audio.transform`。reduced 下跳过强白闪/震屏/位移 tween，但台词、气泡/外观阶段与状态变化不丢。相机只在开幕临时放宽下边界并居中玩家上方（**不改 `cameras.main.zoom`**，收尾恢复原边界），避免南端出生点被对话框盖住。
    - **一次性/存档**：`run.cining.openingSeen` 布尔白名单字段（`newCiningState()=false`；`sanitizeCiningSnapshot` 旧档缺字段时，已有 `explored`/`chests`/`cleared`/`keyDrop`/门桥/`completed`/`hasKey` 任一进度即视作已看，空档 `false` 保留补播）。`decideCiningOpeningEntry()` 是唯一进入判定：仅正式首次进入（`preview=false` 且非读档非返场）`openingSeen=false` 才播；读档/战斗返场一律不播（未记则跳过并置真）；预览只有 `?stage=scene.ch01.cining&phase=opening` 才播、可反复看且**绝不写 localStorage**（默认 `phase=explore` 不播）。播完/跳过→`finishOpening()` 置 `openingSeen=true` 并 `commitStateNow()`。开幕进行中 `saveAvailability` 用 `cutscene: this.openingActive` 禁手动存档；中途退出/刷新按检查点 `cining.explore` + `openingSeen=false` 下次重进从开头重播。
    - **跳过同收尾**：自然播完、跳过（`story.request`→`skipOpening()`）、重复调用全部走幂等 `finishOpening()`→`disposeOpeningObjects()`：清替身/太监 NPC/惊叹号与嘲讽气泡/`openingStabTimer`/`openingAttackFx`/立绘/对话面板引用，恢复玩家本体贴图并 `sync()`，还控制权、给返场宽限；`onShutdown()` 必须 `lifecycle.close()` + `disposeOpeningObjects()` + `portrait.destroy()` + `story.reset()`，迟到的 stab 回调先验 `lifecycle.isLive(runId)`。对话用公共 `DialoguePlayer` + `DialoguePortrait.alignForLine` + `buildDialoguePanel`（慈宁宫 HUD 的对话分支），不许在场景写「谁说话挂哪张脸」。
    - 护栏 `test/ch01-cining-opening.test.ts`（逐字快照/节拍/外观/立绘映射/资源/进入与旧档/跳过清理/源码接线）+ 立绘注册表/换行护栏纳入本剧本；说明与实机证据 `docs/CINING-IMPLEMENTATION.md`「275 慈宁宫开幕剧本」、`.evidence/email/275/`。

67. **慈宁宫太监专属半身立绘（2026-12-21 追加：「太监立绘请重新生成。」）**：
    - 新文件 `public/assets/img/character/ch01/portrait_eunuch.png`（720×900 8bit RGBA 透明底，616,363 B），后处理脚本 `tools/make-eunuch-portrait.py`（alpha≥8 裁边 → 等比 LANCZOS → 清重采样振铃 → 居中顶部对齐 720×900，不改色不重绘）；内容包围盒 `(52,1,667,888)`，左右透明边 52/53px、四角 alpha=0、边缘绿色残留 0。
    - 来源：游戏素材大师 Seedream 5.5 原生 Alpha（`doubao-seedream-5-5-261028`、`keyBackdrop=transparent`、`keying.enabled=false`、`1024x1280`、count 2 取 `out/img-01.png`，job `imxxc738v0f749d`），参考 `eunuch_down.png`/`eunuch_left.png` 身份 + `portrait_laoken.png`/`portrait_laomai.png` 画风；造型＝瘦削青白脸、微驼垂眼似笑非笑、黑色圆顶内侍帽（银顶珠+双垂带）、深蓝圆领袍白领边暗纹补子、袖手不露指。完整 prompt/参数见 `docs/ASSET-CREDITS.md` §46。
    - 资源 key 保持 `PORTRAIT_ASSET_KEYS.eunuch = 'img.char.portrait.eunuch'`，在 `src/assets/bundles.ts` 的 `ch01.portraits` 中指向新文件；**不得覆盖或改动金殿侍卫原图 `palace/portrait_shiwei.png`**，金殿资源/立绘继续用它。`src/story/portraits.ts` 的 `EUNUCH_PORTRAIT`/`role: 'cining-eunuch'`/`周全（太监形态）` 映射不变；御膳房全局「太监」仍为 `null` 收脸。
    - 护栏 `test/ch01-cining-opening.test.ts`（URL 指新文件且不含 `portrait_shiwei`，现场解码断言 720×900 RGBA/四角 alpha=0/内容高 800–890/左右留边≥24px）；实机证据 `.evidence/eunuch-portrait/`（含对照板与 390×844 四屏）。以后替换/重出立绘沿用任何新文件，别改回首图或覆盖侍卫图。

68. **战斗暴击强化表现只有一套口径（2026-12-21 追加：「另外，战斗时的暴击最好也明显一些。」）**：
    - 纯参数/布局唯一真值 `src/ui/battle-crit-plan.ts`（`CRIT_LABEL_TEXT='暴击！'`、主字 56 / 金层 62 / 红金外圈 68、动画 `peakScale 1.22`、布局保险 `peakBoundsScale 1.34`、暴击伤害数字 64px、`CRIT_FX_TIMING`、`CRIT_FLASH_RGB`；`planCritDamage()` 夹在 720 设计宽与战场上下界，`planCritLayout()` 多候选避让名字血条/放大过冲伤害数字；背袭+暴击导出二级小标签 `背袭 ×1.5`）。表现模块 `src/ui/battle-crit-fx.ts`（`playCritBanner`/`playCritDamageNumber`/`playCritImpact`）。
    - 场景 `battle-ch01-scene.ts` 的公共 `showCritFeedback()` 被玩家 `animateAttack`（`event.crit===true`）与敌人 `resolveEnemyHit`（`event.crit===true`）共用；**只在 crit 时触发**，普通命中/普通背袭保持原逻辑，`strikeBadge()` 语义不改。暴击时伤害数字 64px 红金白芯强化（普通仍 44px 红字），三层红金描边「暴击！」弹入回弹飞出，背袭+暴击显示「暴击！」+二级「背袭 ×1.5」（不再叠旧「背袭 · 暴击」badge）；红金双冲击波、X 斩痕、放射爆闪、十字星芒、三簇火花；目标受击闪金 170ms；玩家暴击暖金白 `(236,196,120)` 闪 110ms + 240ms/0.015 强震，敌人暴击暖红 `(214,84,70)` 闪 120ms + 250ms/0.015 强震；复用现有 `BATTLE_ASSET_KEYS.sfx.hit` 以 `volume 0.6 / rate 0.72` 叠低音强调，不新增资源 key。
    - reduced：`screenRumble` 自动跳过、`cameras.main.flash`/`playCritImpact` 去掉强动效，仍保留静态「暴击！」大字与 64px 强化数字。纯表现，不改任何暴击概率/倍率/伤害/事件顺序/core 逻辑。护栏 `test/battle-crit-fx.test.ts`（10 条：布局 11 点位多视口、玩家/敌人 crit 分支与 else、公共件、reduced、资源零新增、文档）；说明与验收数据见 `docs/DESIGN-BATTLE.md` §8.4，实机证据 `.evidence/battle-crit/`。

69. **探索地图框架硬规则（2026-12-30 Phase 0–4 已落地，详见 `docs/EXPLORE-ARCHITECTURE.md` 与计划 `docs/PLAN-EXPLORE-FRAMEWORK.md`）**：
    - **新地图只加地图数据包**：`src/maps/ch01-<id>/` 导出 `ExploreMapDef`（room/garden/enemies/features/story/quests/state/assets/index），标准地图直接用 `src/explore/data-map-scene.ts` 的 `DataMapScene`（由 `ExploreMapDef` + `FEATURE_CATALOG` 装配）；草稿最小样板是 `src/maps/_template/`（零逻辑文件）。数据包只允许 import 公共类型/纯数据/已注册 feature，禁止 import `src/scenes/*`、`*-scene-core`、运行期地图控制器。
    - **新逻辑/新界面必须是可复用 feature**：实现在 `src/explore/features/<id>/`，导出 `ExploreFeature`（`id/parseConfig/create`），在 `src/explore/features/builtin.ts`（或 `registerFeature`）注册并补 parseConfig/create 单测；地图数据里写 `{ feature: '<id>', config: {...} }` 即可用。feature 禁止按 `mapId`/`sceneKey` 分支，禁止 import 场景/maps；历史资源 key（如 `__avm.cining.*`）可保留。新 UI 走 feature actions/slots 或 `src/ui/explore-modals.ts` 通用模态，不许给地图另写 HUD/modal。
    - **公共层地图无关**：`src/explore/*.ts`、`src/explore/cues/**`、`src/ui/explore-hud.ts`、`src/ui/explore-modals.ts` 禁止出现 `kunning|cining|kitchen` 字面量（含注释）；三张地图旧类/module 只做薄包装。场景用 `ExploreScene` 基类（`src/explore/explore-scene.ts`，行数预算 ≤2200；kunning 薄壳 ≤150、cining ≤2200、kitchen ≤4500），公共生命周期/输入/移动/视野/对话/HUD/任务/地图/存读档/战斗转场/被逐等不得在场景再写第二份。地图呈现差异用 `FieldGarden/FieldEnemies/FieldChests` 与 `src/explore/features/puzzles/*` 的能力配置；参数化 cue 用 `src/explore/cues/`；剧本触发走 `src/explore/triggers.ts`。
    - **状态只走 `run.maps`（不兼容旧档）**：`RunStateV1.maps[mapId]` 为唯一地图快照，旧 `cining/kunning` 字段已删除且 `normalizeRunState` 忽略旧字段（2026-12-30 用户拍板）；通用读写 `src/explore/state.ts`（`readMapSnapshot/writeMapSnapshot/MapCarry/createMapStateAccessors` + 公共 sanitize），宝箱开箱走 `openFieldChest`（`src/rpg/chest-open.ts`）。新增地图按 `ExploreMapDef.state` schema 声明字段与边界。
    - **契约与护栏**：`ExploreMapDef/ConditionExpr/StageDef/GuideStageDef/ExploreFeature` 在 `src/explore/types.ts` 与 `guide-plan.ts`（`GuideStageDef` 为运行时阶段类型，勿与数据包 `StageDef` 混名）；所有地图包必须通过 `validateExploreMapDef`（`test/explore-map-packs.test.ts`、`test/explore-registry.test.ts`）。结构护栏 `test/explore-architecture.test.ts`（共享层字面量清零、features 禁地图分支、数据包 import 白名单、17 个内置 feature 实例化、maps 重复块阈值、场景行数/基类去重、index 导出）与 `test/explore-data-only-map.test.ts`（零逻辑模板数据包 + DataMapScene；真浏览器冒烟 `pnpm explore:template:smoke`，需 `PLAYWRIGHT_CORE`）必须保持全绿。正式纳入新图仍要手填的边界项（`SCENE_KEYS`/`SaveModule`/`Checkpoint`/`BGM`/bundle/`stage-catalog.ts`/`main.ts`）与 DataMapScene 暂未映射的高级能力见 `docs/EXPLORE-ARCHITECTURE.md` §4。
    - **UI 样式不得逐图开开关（2026-12-31，用户原话：「地图只是动数据别的都复用，我要让后续地图这种地方 UI 统一的」）**：`ExploreHudModel` 只接收数据/状态字段（地点、控件 name 前缀、读数），禁止再出现 `disguiseTag` / `dialogueLayout` / `menuHiddenInDialogue` 这类样式配置。对话框统一走 `buildDialoguePanel`（贴底贴边、无居中变体），对话中菜单图标不隐藏，善变档签统一写「善变」；善变头顶电子屏统一 `DISGUISE_BADGE`（112×50、柔光描边、两位秒数、末 3 秒琥珀），地图 `disguise` 只配 `labelFor` / `backstabGivesDisguise`；交互金圈统一 `EXPLORE_HIGHLIGHT_RING`（180×78、2px 金线 0.75、`LAYERS.effects+2`），场景只定位/显隐；任务面板只走 `ExploreScene.syncQuests()` / `openQuests()` + 地图覆写 `questViewsForState()`（`canOpenQuests` 闸门也唯一），禁止另写同步/闸门/面板或覆写 `syncHud/syncMarkersAndBar/syncExposureBar`（形态差异走 `attackHidden` 读数与 `sneakSuppressed()` / `extraOverlayOpen()` 钩子）。护栏 `test/explore-ui-consistency.test.ts`。

## 3. 代码风格

- TypeScript strict；`verbatimModuleSyntax`；类型导入用 `import type`。
- 文件位置：`app/` 决策与胶水、`resource/` 资源、`audio/` 音频、`scenes/` 场景编排、`world/` 地图/房间视图、`actors/` 角色表现、`ui/` HUD/CG/视觉辅助、`render/` 深度契约、`story/` 剧情数据与纯时间线、`map/` 地图数据与碰撞、`battle/` 战斗数据与纯逻辑、`dev/` 舞台目录与测试后门、`theme/` 令牌。
- UI 优先 Compose DSL（`Panel/Column/Row/Text/Button/Slider`），少用 `this.add.*` 工厂。过场/电影化画面可以用原生层，但控制层（跳过/继续）仍放 Compose，保证焦点与安全区。
- 纯逻辑抽到无 Phaser 依赖的模块（如 `resource/plan.ts`）并写单测。

## 4. 验证

- **默认不启动 Android 模拟器**：除非用户主动要求，否则测试验收无需启动模拟器调试 Android 端。
- 改 UI：`pnpm dev`，用浏览器在 **390×844** 与 **1200×648** 两个视口各看一眼；检查控制台 0 error。
- 改对话/立绘：`pnpm check` 会跑 `test/dialogue-portrait-registry.test.ts`（说话人表态 + bundle 闭包 + 归约语义 + 战斗面板同款）；实机取证 `.evidence/scripts/capture-portraits-2026-11-24.mjs` 逐场景推进到指定说话人，断言 `portrait.currentKey` 与屏幕上 image 的 texture/alpha，并截图 390×844。
- 改开幕/过场：完整走一遍「开始 → 全部 cue → 点击继续 → 第一章寝室」，再测「跳过」「返回键」和 `prefers-reduced-motion`；`?stage=scene.prologue` 直接进开幕。
- 改第一章/地图：`?stage=scene.ch01.dorm&phase=explore&hud=0`；验移动/碰撞/交互/目标/对话/返回标题；`debug=1` 看碰撞格。
- 改命名段（2026-11-26 新稿）：`?stage=scene.ch01.dorm&phase=naming&hud=0` 从「行吧。不过，你得答应我三个条件。」开始；
  运算那几句（「小白……」/「相似度低于7%」/「但……」）换 `portraitEmotion: 'thinking'` 差分（`img.char.portrait.xiaobai_thinking`）；
  验光雾三拍（翻涌 → 坍塌 → 平息）、冷风（冷蓝闪 + 冷色暗角脉冲）、「好耶」星火、显示名在「代号更新确认」处切成「小白」、
  演完回到自由活动（`phase=prep`，目标「准备好后，跟小白对话」）、走到小白身边按交互 → 白闪 →（正式流程）直接进御膳房；
  再验「跳过」（第一句就点跳过 → 仍到 prep、光雾不残留）与 `prefers-reduced-motion`（静态光雾、能走到 prep）。
  prep 里床/桌必须显示常驻金色「◆ 翻找」标记；靠近后由交互提示/金圈接管，领取后对应标记消失。手机端不显示 `[E]` 之类键位，只显示动作名（`src/ui/interaction-hint.ts`）。
  准备阶段站在郑卿床边也有可重复短句（提示「看看郑卿」，`CH01_PREP_ZHENG_LINES`）：优先级固定为「翻找 > 小白 > 郑卿」，
  它不是流程节点、不推进目标，看完必须把控制权还回来；探索阶段的「叫醒郑卿」节点不受影响。护栏 `test/ch01-prep-zheng.test.ts`。
  准备阶段跟小白开口（2026-12-03 邮件 uid=233）是「出场句 → 四选项 → 分支回菜单 → 选出发才白闪」：
  验四选项按钮无编号、选项 1/2 播完回到**同一**四选项菜单（问过不消失）、选项 4 才白闪 +
  **正式流程直接进御膳房（不弹结束卡，`saveProgress('ch01.complete')` 在切场前写）**；预览流程仍弹原结束卡；
  **选项 3「我再去准备一下。」**（2026-12-05）点完菜单关掉、`dialogueOpen=false`、摇杆回来、`phase` 仍是 `prep`、
  目标不变、能真的走动；再走回小白身边按交互仍能重新开菜单；
  选项 1 的零食台词按背包二选一（预览流程 = 三样都有；正式流程空背包 = 「去找找吧」）；
  黄色系统行不显示「名字」、正文金色黄；选项 2 的郑卿梦话挂「睡着的郑卿」立绘（`portraitEmotion: 'sleeping'`）。
  取证 `.evidence/scripts/verify-prep-hub-2026-12-03.mjs`（390×844 + 1200×648，截图在 `.evidence/email/233/`），
  护栏 `test/ch01-prep-hub.test.ts`。
  取证：`.evidence/scripts/verify-naming-2026-11-26.mjs`（逐拍截图 + 交互 + 结束卡）、
  `.evidence/scripts/verify-naming-flow-2026-11-26.mjs`（正式 after 流程 / 跳过 / reduced 三段）。
- 改准备阶段（`prep`）构图 / 读档落点：`pnpm smoke:prep-layout`（自起 vite + 真 Chromium，缺依赖会明确报错）。
  它跑三条路并比较小白的**绝对世界坐标**：A 正式流程（标题「继续游戏」→ 检查点 `dorm.after` → 战后段 → prep）、
  B 在 A 的位置存档再读档、C 先**走到下方**再存档读档（玩家回到下方，小白必须还留在原处，且交互提示不出现）。
  A/B 里她应在玩家头顶旁（玩家就在锚点上），C 里**绝不能**出现在玩家头顶旁（那是「锚点被算成玩家位置」的 bug）。
  A/B/C 横向坐标完全一致、纵向一致到浮动幅度（±8px）。
  只改落点常量时也要跑：把旧的距离启发式或「按玩家位置算锚点」临时塞回去，都会红（2026-11-28 / 11-29 各验过一次）。
- 改战斗（v3.3）：
  - 金殿剧情战：`?stage=battle.ch01.first&phase=opening|mid|defeat&hud=0`（`victory` 会回退 mid）；验攻击可点一次（触发教程对话后灰掉）、机器人先攻、第 4 次怪物行动后清除协议必败、战败回寝室、预览可重开/返回。
  - 御膳房双怪：`?stage=battle.ch01.kitchen&phase=opening|mid|victory|defeat&hud=0`；验「攻击」按钮基础只显示“攻击”（不带目标名/伤害）→ 先弹技能窗 → 选好技能后点敌人选目标（可取消，取消键是移动键）→ **选中有效目标后按钮变红色发光的「确认攻击」** → 点确认发动；选目标阶段顶部红字「请选择攻击目标」，与落点红字「请选择移动位置」同款同位置；**可选的相邻目标脚下黄圈闪烁**（选中后变绿圈，其他可选仍黄圈）；**选中目标头顶显示名字 + 红色血条，取消/死亡/胜负后隐藏**；点非法目标（距离不够）时脚下红圈闪 3 次 + 顶部红字闪「距离不够」，随后红圈消失、保持未选中；场上除选目标黄/绿/红圈和选中目标头顶名字/血条外无圈、无常规名牌、无 HP、未知怪不显示预计伤害、命中后非背袭进入落点选择、背袭留在原地、平减防御、只杀一只不结束、全灭胜利、回御膳房（不写 `dorm.after`）。正常进战斗时开场卡期间战斗曲不提前起，`intro` 关闭后 `ch01Battle` 从 0 起播。
  - 小白图鉴：底部 HP 行右侧「小白」按钮；未攻击过的怪显示 `？？？`，攻击命中一次后显示 HP/攻击/防御/速度/技能；预览命中只更新内存不写盘；跨战斗/跨会话持久。
  - 多怪沙盒：`?stage=battle.sandbox.multi&phase=opening|mid&hud=0`；验随机点位/追击/堵路/落点选择。
  - **未写 `slot` 的敌人只在「中间七个点位」内随机（2026-12-05 邮件 240）**：池子唯一真值是
    `slots.ts` 的 `MIDDLE_SEVEN_SLOTS`（四三四去掉四角），由 `BattleSetup.enemySpawn` 选（默认
    `'middle-seven'`，`'any'` 才回到全 11 点）；显式 `slot`（金殿 `center`）不受影响。放不下直接抛数据错误，
    不许静默撒回四角。`?stage=battle.ch01.kitchen&phase=mid&hud=0&seed=N` 换 seed 应看到不同站位；
    护栏 `test/battle-placement-middle-seven.test.ts`；几何类用例用 `test/helpers/battle-fixtures.ts` 的
    `pinnedKitchenBattle()` 钉旧站位。
  - 8 向美术：`&facing=up|upRight|right|downRight|down|downLeft|left|upLeft`。
  - DEV 后门：`__avmBattle()` 读 `{phase, activeId, party, enemies, intents, pendingMove, knownEnemies, order, gauges, selectedTargetId, targetingSkillId, playerHp, enemyHp, slot, facing, intent, log}`；别靠截图猜回合数。
  - `?stage=...&skip=1` 跳过开场卡直接玩家回合；`hud=0` 关预览 HUD。
  - 改战斗数据/判定必须同时跑 `test/battle-*.test.ts`；AI 按当前目标重选/不空放、十一点位四三四（20 条边）/命中集合、等距布局、容量 11、闪避、跑条序列、防御平减、pending 落点、图鉴、双怪平衡都有纯逻辑护栏。
- 改御膳房探索（2026-11-29 起追击/警觉/潜行/偷袭）：
  `?stage=scene.ch01.kitchen&phase=explore&hud=0`；`__avmKitchen()` 读
  `{phase, exposure, exposureStage, grace, sneaking, crouching, nearCover, enemies[{id,phase,alert}], chasers, cleared, encountering}`。
  - **改地图/碰撞**：`&debug=1` 会把**碰撞格**铺在画面上（红 = `#`、琥珀 = `o`、空格可走）；
    改完 ASCII 必须跑 `python3 tools/compose-kitchen-map.py` 重出「视觉格」快照，
    否则 `test/kitchen-airwall.test.ts` 变红（它保证「挡路格都有可见遮挡、可走格没画成墙」）。
    逐行对拍用 `python3 tools/report-kitchen-airwalls.py`（A 空气墙 / B 穿模 / C 画着道具却可走）。
    完整根因与验收见 `docs/DESIGN-KITCHEN-MAP.md` §8.5。
  - 站桩追击：`&spot=kitchen` 站着等 → 御厨进入 `chase` 并真的贴上来；附近怪被召唤（`chasers` 变多）。
  - 警觉：`&alert=95` 直接设条；满格 → `phase='expelled'` 黑幕 +「梦境排斥」短提示 → 约 900ms 自动 `reenter()`（无对话/无按钮）→ 回本次进入点、`exposure=0`；`fromCining=1` 验证从慈宁宫返回落 [15,6]。
  - 潜行：空地按不出来（提示「贴着墙才能潜行」）；`spot=` 贴墙位置按 SHIFT → `crouching=true`；走离墙 1.25 格自动起身。
  - 偷袭键是 **K**（不是 J）；桌面提示由 `interactHint('偷袭', BACKSTAB_KEY)` 统一给出；网页端 `preventDefaultWheel:true` 关闭滚轮默认行为（`test/kitchen-input-bindings.test.ts`）。
  - 偷袭：`&spot=backstab` 按 K → 冲刺/串帧/崩解 → 进战斗且 `__avmBattle().initiative==='party'`、`surprise==='party'`。
  - 被贴上：被从背后贴住 → `initiative==='enemy'`（敌方先各动一次）。
  - 战斗回程：胜利落遇敌点（不是 6,55），`encountering=false`，再贴一只怪能再进战斗。
  - 多怪/援军：`?stage=battle.ch01.kitchen&enemies=8&initiative=enemy` → 场上 4 只 + `reserve` 4 只，
    杀一只看到边缘入场，全清才胜利。`__avmBattle()` 读 `{initiative, surprise, surpriseActed, reserve, reserveSpawned}`。
- 改御膳房第四、五幕（2026-12-05 接入）：
  `?stage=scene.ch01.kitchen&phase=follow&hud=0`（第四幕起点）、`phase=flight&hud=0`（第五幕「你变了」）。
  `__avmKitchen()` 读 `{phase, disguised, followStep, followStop, followSuspicion, flightAttempt, answerOpen, flightOpen, pairMai, player}`。
  - 跟随：老麦沿 (15,36)→(15,4) 逐段走（路点真值 `FOLLOW_PATH_TILES`），到应答点/门卫/门前站住等玩家（>4.5 格挂「跟上来」）。
  - 应答：问题播完 **120ms 后**弹三选一（`嗯/不错/对头`；2.5s 超时算没接）；**任一应声都行，只有超时 +1**；
    收尾句（answer2 的内心句、answer3 的小白提醒；answer1 的收尾句已按 2026-12-25 邮件 uid=278 删除）在应答与超时两条分支都播。疑心满 3 点 → `triggerFollowEarly()`：
    老麦当场停步回头、跳过剩余路点与门卫核验，从「你以前从来不这么敷衍我」接。
  - 疑心：只有两条持续型规则——跟丢（老麦在走、>4.5 格**持续 2 秒**）+1、明确走到前头（领先 >1.5 格
    **持续 1.2 秒**、横向 ≤3 格）+1；他站住等人时不涨；**贴身跑不再 +1**（§49 的 bug 就是它）。不显示数字。
    验收看 `__avmKitchen().followLostMs / followAheadMs / followSuspicion`：正常跟完一整段应为 0。
  - 伪装 HUD：顶部「善变 · 老肯 0:47」+ 倒计时（<10 秒转红），「偷袭」按钮隐藏；
    时限 `FOLLOW_DISGUISE_MS=60s`，只在 `update()` 世界推进段扣（对话/选项/冻结自动暂停），
    得手变老麦时重计 60 秒；超时 `fail('善变时间耗尽——…','follow')`。
  - 立绘：老肯 → 老麦是**同一侧原地 soft 换图**（`alignForLine(line,{soft:true,side})`），不播入场滑入；
    跳过「全身开始变化」那一句时，身份/名牌/时限仍必须生效（`applyMaiTransform()`）。
  - 门卫：`身份核验。御厨·老肯。→ 通过。`；剧本段里 `enemy.caught` 不得触发战斗。
  - 第五幕：5s「看，飞机！」→ 错过一次「你手抖什么？」+ 3s 补问 → 再错过 `fail('老麦起了疑心。','follow')`；
    停步句随疑心变体（0 =「怎么这么顺着我」／≥1 =「怎么魂不守舍的」）；
    失败卡「再进去」落传膳门前（不重打草堆）。成功 → 刺杀/变身/门卫放行/白闪 → 结束卡「现在，他是老麦了」。
  - 台词真值 `src/story/ch01-kitchen-follow.ts`；护栏 `test/ch01-kitchen-follow.test.ts`、
    `test/kitchen-input-bindings.test.ts`；实机 `verify-kitchen-script-v15-2026-12-05.mjs`。
- 改御膳房第三幕跟随 / 草堆伏击（2026-12-06 v1.7）：
  `?stage=scene.ch01.kitchen&phase=haystack&hud=0` = **灶台幕**（先躲：目标「趁他们看火，躲进干草堆」+ 草堆金标，
  走过去按 E → 老肯才起疑走过来 → 按 K 偷袭）；`phase=hide&hud=0` 走完躲屏风后进第三幕跟随。
  `__avmKitchen()` 读 `{phase, hidden, disguised, disguiseBody:{cast,x,y}, beatLock, player, pairMai, pairKen}`。
  验点：①玩家贴到**老肯**背后就能推进（「跟上来」挂老肯头上，不再挂老麦）；②从侧面绕到两人前头 → 失败卡
  「你走到了他们前头。」→「再进去」落到屏风后（`pair`），不是从门闩重演；③偷袭后老麦**走到草堆边**才说「找啥呢」，
  然后两人走回灶台，玩家跟上才起「端上你的鸡」；④得手瞬间世界里的精灵换成老肯（不是绿光），第五幕再换老麦。
  护栏 `test/ch01-kitchen-pair-follow.test.ts`。
- 改御膳房演出/转场/敌方种类（2026-11-29 二轮）：
  - 偷袭链：`?stage=scene.ch01.kitchen&phase=explore&hud=0&spot=backstab` 按 K →
    冻结 → 冲刺/8 帧突刺 → **怪红闪** → 旋涡 + 相机旋转 + 白闪 → 战斗且 `initiative='party'`。
  - 被追上：走进巡逻视线，被抓时同样走旋涡转场（红闪 → 扭曲）。
  - 敌方种类：`&spot=larder` 偷袭库房太监 → 战斗第一只必须是 `太监·幻影`（贴图/名字/图鉴一致）；
    `&spot=backstab` 偷袭御厨 → 御厨。禁军/帮厨同理（见 `buildKitchenEncounter({kinds})`）。
  - 脚下/潜行比例：贴墙按 SHIFT 看下蹲，人物应与站立**同头宽**（画布 240），走两步轮廓不「呼吸」
    （`test/kitchen-crouch-scale.test.ts` 已把宽度波动卡在 ≤12%）。
  - BGM：`__avmBgm.snapshot().currentId` 进场景是 `ch01Kitchen`；被追变 `ch01KitchenChase`；甩掉 1.2s 后切回。
  - 小白漂浮：`__avmKitchen().xiaobaiBob` 应在 0–8 之间周期变化。
  - 迷雾跨战斗：走一段 → `__avmKitchen().simulateBattleReturn()` → 回来后 `exploredCount` 不变、
    走过的路仍然亮着（DEV 后门走的就是 true 的 retry 路径）。
  - 对话借还控制权：`__avmKitchen.interact('stove.west.1')`（或走到锅边按 E）→ 对话中 `controlEnabled=false`，
    最后一句后变 `true` 且能立刻走动；`backdoor` 同理（2026-11-29 锅盖卡人）。
  - 区域地图：右上角「地图」→ 已探索正常色、未探索黑+网格、区域名、金点玩家；打开时怪不动；
    **点任意处 / 返回键 / 再点一次「地图」** 三条路都能关；对话中不显示这个按钮。
    `__avmKitchen().mapOpen` 可读开关状态。
- 改战后黑场胁迫（小白压制周全）：`?stage=scene.ch01.dorm&phase=dark&hud=0` 从「呃……」那一拍直接开始；
  验六拍顺序、黑屏收尾、跳过（结尾卡背后不留黑屏/心跳/小白放大）、`prefers-reduced-motion`。
- 改醒来 CG / 停帧门（2026-12-03）：`?stage=scene.ch01.dorm&phase=after&hud=0`；
  验①CG 显示且首句打完后**等 5 秒不点击**，CG 与那句旁白都还在（不是自动继续）；
  ②点一次 → 收起 CG 并演坐起（不是直接跳下一句）；③首句处点「跳过」→ 不残留 CG、不卡坐姿、能进提问菜单；
  ④`prefers-reduced-motion` 与「自动」都不能绕过点击；⑤郑卿的床在**右侧**（与寝室地图一致，镜像后的构图）。
  取证脚本 `.evidence/scripts/verify-wake-cg-hold-2026-12-03.mjs`，截图放 `.evidence/email/231/`。
- 改舞台目录/预览：`pnpm check`；按 `docs/STAGE-PREVIEW.md` §10 验「URL / 控制台 / HUD 目录 / 未知 id 回退 / hud=0」；新增场景/CG/战斗必须能单点打开、带 seed 重开、返回标题。
- 改资源：`pnpm assets:check`；确认 `public/assets` 下没有未引用文件。
- **改御膳房八方向素材 / 觉得某个方向「走反了」**：先跑 `python3 tools/calibrate-kitchen-dirs.py --check`
  （**五个角色一起查**：脸面积档位 + 偏置符号 + 逐像素镜像 + 近重复），`--audit` 只量不改出对照表；
  确认错位后 `--apply --slug <角色>` 校准（**不是幂等的**，已经自洽会拒绝，要重跑加 `--force`）；
  `--self-test` 会按四类故障（左右对调/后斜向重复/前斜向退回正面/侧面装成背面）证明判定会红。
  实机验收：`?stage=scene.ch01.kitchen&phase=haystack&hud=0` 打到老麦走回灶台那段看东北向，
  或跑 `.evidence/scripts/verify-mail-253-all-dirs-2026-12-08.mjs`（五个角色的 8 方向走/站拼图 +
  战斗舞台敌人朝向，真 Chromium 390×844，产物在 `.evidence/email/253/`）；
  老麦那份是 `.evidence/scripts/verify-mail-252-dir-facing-2026-12-08.mjs`。
  规则与实测表见 `docs/ASSET-PIPELINE.md`「方向校准」。
- 改 Android：`pnpm android:debug` 出调试包即可；只有用户主动要求时才装模拟器/真机，验「启动到标题、点击开始、返回键」。
- 改 vendor：`pnpm --filter @phaser-mvvm/phaser test`（在 vendor 包内）或至少 `pnpm typecheck`。
- 改场景生命周期 / 读档 / 过场回调：`pnpm smoke:lifecycle`（自起临时 vite + 真 Chromium）。
  A 段验「读档 `restart` 后手机 CG 必须接小白台词」，B 段验「金殿切场清理真的执行、重进复位」，
  C 段验控制台 0 error。**静态护栏 `test/scene-lifecycle.test.ts` 只能证明接线，不能证明回调真的跑**
  （金殿的 `shutdown()` 死代码就是这么骗过静态测试的），两者都要跑；需要本机 playwright-core/Chromium，
  缺依赖时脚本会明确报错而不是静默跳过。

## 5. 已知坑

- **御膳房的「空气墙」＝ ASCII 写了 `o`、合成脚本却没在那儿摆道具（2026-12-06 邮件 uid=241）**：
  整图 `kitchen.webp` 由 `tools/compose-kitchen-map.py` 生成，它只画两样东西——ASCII 的 `#`（墙砖）
  和 `placements` 里的道具，**`o` 本身不产生任何像素**。所以「ASCII 是 `o`」必须同时意味着
  「`placements` 里有个道具压在那几格上」。本次清掉 37 格（备膳间行 17–18 的"东西长案"、
  库房行 8–9 的 `oo..oo`、柴房列 21 的筐）——它们从 2026-10-31 起就只在 ASCII 里存在。
  以后再往 ASCII 写 `#`/`o`：要么同时改 `placements` 补道具，要么别挡路；
  `test/kitchen-airwall.test.ts` 会拿合成脚本产出的视觉格逐格对拍。
  **别用「悄悄加一堵看不见的碰撞」修玩法**——挡路的格子必须在画面上看得见。

- **场景实例在 `scene.restart()`（菜单读档）与「离开后再次进入」时是同一个对象，类字段不会重置。**
  `SHUTDOWN` 里置位的生命周期闩（旧写法 `private shuttingDown`）必须在新一轮 `create()` 复位；否则这个实例
  之后的所有异步回调都会被永久判成「场景已关闭」。2026-11-18 的「寝室读档后手机 CG 播完不接小白台词、
  直接变自由行动」就是它，同一个闩还吞掉了战后「坐 → 站」起身表演（去金殿时寝室已 SHUTDOWN）。
  现在统一用 `src/app/scene-lifecycle.ts` 的 `SceneLifecycle`：`create()`（寝室是 `resetState()`）里
  `beginRun()`、SHUTDOWN 里 `close()`、异步回调先 `isLive(runId)`；`test/scene-lifecycle.test.ts`
  会拦住返祖成裸 `shuttingDown` 布尔，以及忘记接线。
  另外 **Phaser 的 `Systems.shutdown()` 只派发 SHUTDOWN 事件，不会调用场景子类的 `shutdown()` 方法**——
  金殿的清理以前写在那里等于没写（切进战斗时立绘/世界层不销毁）。收尾一律
  `this.events.once(Phaser.Scenes.Events.SHUTDOWN, ...)` 注册。
- `cordova/config.xml` 的 `BackgroundColor` 必须 `#RRGGBB`，写 `0xff...` 会让 AAPT 报 `raw string`。
- Android 首次启动 WebView 可能超过默认 20s 加载超时；已把 `LoadUrlTimeoutValue` 设 120000。
- 系统「Viewing full screen」提示会盖住应用，点 Got it 后才是游戏。
- 4:3 平板会留边；20:9 手机无黑边。
- **设计高度下限由「固定镜头房间」反推（2026-11-29）**：寝室房间图 33×54、tile 720/33，底边在
  1274 设计 px；旧下限 1100 只按窗口比例算，横屏/平板窗口会把南墙和门切掉（用户报「网页端地图显示不全」，
  1349×732 实测：人站在门口、门在屏幕外）。现在 `MIN_DESIGN_HEIGHT = max(1100, 固定镜头房间底边 + 34)` = **1309**，
  房间清单 `src/map/rooms/fixed-camera.ts`，护栏 `test/viewport-content-fit.test.ts`。
  **新增固定镜头房间必须登记**；装不下就会被切（相机跟随的御膳房不受影响）。
  代价：比 720:1309（≈0.55）更宽扁的窗口左右留边（1349×732 各 473、788×1288 各 39、1200×648 各 421），
  16:9 竖屏 360×640 被抬到 1309 后各留 3–5px。**不要再降回 1100**，也别为了消黑边把下限改小。
- **渲染倍率固定 1**（`planViewport` 里 `scale = 1`）。别改回「物理像素/720」：UIRoot 不会跟着放大，
  而相机会 `setZoom(scale)`，结果是手机上 HUD 整体偏移、摇杆飞出去（2026-11-02 实机复现）。
- 真机 WebView 的 `innerHeight` 常在启动后变一次；`watchViewport` 会在显著变化时按新尺寸重载一次。
- 标题主视觉是首版 AI 图 + 像素化后处理；M1 可重做。
- 第一章素材由游戏素材大师生成；人物先出设定图，再以图为参考生成精灵/八方向/场景。寝室是零部件拼图，不画整张细图，也不铺地毯。
- 角色精灵工具（sprite）的转圈视频一旦源图里混入第二个人物/剪影，截帧会带残影；源图必须是单人、全身、纯色背景。
- 行走帧不能逐帧按各自 bbox 缩放，否则人物会「越走越瘦」；必须用整段 8 帧的并集 bbox 统一缩放，脚底对齐。
- 八方向行走视频里，`up`（背对镜头）那组常被模型画成「往远处走」：同一段动画里人物先小后大（实测 ±24%），
  播出来就是"往上走一会儿大一会儿小"。`normalize-walk-sheet.py` 现在**逐帧等比校正**到同一高度，
  别再退回"一组 sx/sy 打天下"。
- **行走 sheet 整张宽度必须 < 4096**（手机 GPU 常见上限，桌面 16384 测不出来）。20 帧 × 帧宽，
  帧宽 224 就是 4480 → 真机上纹理创建失败、角色渲染成纯黑块。现在**按角色**取帧宽：
  御膳房其余角色 192（3840），老麦 200（4000，为了装下 371 高的东北向，见 §2 规则 46）。
  由 `test/kitchen-sheet-size.test.ts` 守「每张 sheet 宽 = 该角色帧宽 × 20 且 < 4096」，别再加宽。
- sprite 转圈的斜向 pick 要按实际帧校准：西北/东北容易取到正侧或正背；抽不准就直接用 `direct` 逐张生成，验收时看 8 方向图而不是只看四向。
- 坐姿图如果自带椅子，必须用 `sittingOffsetY` 把椅子脚对齐地面，并在坐着时隐藏独立椅子；表情气泡用 `headPoint` 定位，别用脚底坐标。
- 角色贴图的**不透明底边不一定等于 origin 的脚底线**：`setOrigin(0.5, 400/420)` 把落点钉在画布第 400 行，但跪姿 `zhou_kneel_up` 只画到第 383 行（比落点高 8.5 设计 px），站姿都画到 399。所以脚底阴影不能给所有角色共用一条 `ellipse(x, y+3, 118, 24)`——跪着的周全就是这么悬起来的。金殿现在按贴图 alpha 轮廓查表（`src/scenes/ch01-palace-shadow.ts` + `tools/measure-actor-footprint.py`），换贴图重跑工具、把数抄回表，`test/palace-shadow.test.ts` 会现场解码 PNG 对表。

- **立绘是屏幕层，不是世界层**：`PortraitLayer` 的 image 必须 `setScrollFactor(0)`。金殿/寝室相机固定时
  看不出来，御膳房相机跟随玩家滚动，漏掉就会被滚出画面。截图里「有文字没脸」先查这一行。
- **战斗对话不再是模态卡**：`openBattleTalk` 已删除。第一场教程对话走 `DialoguePlayer` + `buildDialoguePanel`
  + `DialoguePortrait`；只保留「点击继续」，不接跳过/自动/记录（后面还接着真实攻击/出拳，跳过会断节拍）。
  对话期间 `talkVisible` 同时挡住选目标/落点 Zone 的点击。
- **战斗 v3.1 的判定只在 `src/battle/`**：场景 `battle-ch01-scene.ts` 只消费 `BattleEvent`（动画队列），不得自己算伤害/顺序/命中。新增技能/敌人只加 `data/` 数据；新增行为先加 `core/` 纯函数与单测。
- **第一场教程对话（2026-11-24）**：文案/节拍在 `src/story/ch01-first-battle.ts`（进入战斗、首次攻击、首次移动、首次防御四段），场景只消费 beat，不硬编码台词；`enemy-attack`/`punch` 是真动作，其余用底部对话面板（`DialoguePlayer` + `buildDialoguePanel` + `DialoguePortrait`）逐句插入。攻击按钮第一场初始可点一次，教程对话后 `firstBattleAttackLocked` 才灰；脚本攻击临时把周全 dodge 置 0 强制命中，避免「闪避了却喊痛」。**首次移动/首次防御的矿工回手是指定全站位招式**（`miner.quake` 核心脉冲）：11 点位之后玩家一步就能走出近战范围，普通招式会打空、剧本却照旧播「痛」（用户 2026-11-25 实测报的 bug）；现在走 `BattleAction.forceSkillId` + `planScriptedSkillIntent`（不看距离/冷却，招式必须在该敌人 `skills` 里，否则回落正常 AI），别改回让它走 AI 选招。前/后置台词仍按「敌人真出手后」播；进入战斗那一下后**直接切玩家回合**，不要 `startNextTurn` 让 SPD20 矿工连动。护栏 `test/ch01-first-battle-talk.test.ts`。
- **第一场不能赢**：`player.skills=[]` + `script.protocolAfterEnemyActions=4`。改第一场数值时保留「攻击只可点一次（教程对话后灰） / 必然战败 / 战败回寝室」三条，否则剧情断。
- **`battleCh01` 与 `battleKitchen` 两个模块共用同一个场景 key**（`battle-ch01`），资源闭包不同：前者 `battle.ch01`（矿工 8 向 + 金殿舞台），后者 `battle.kitchen`（御膳房舞台 + 依赖 `ch01.kitchen` 取厨子八向）。别把两个包合并，否则第一场会被迫加载 14 MB 御膳房素材。
- **战斗形态（空手 / 匕首）只看玩家技能表，别看场景名（2026-12-07 邮件 247）**：御膳房拿到「解」之后周全要手持匕首待机/格挡，
  而金殿第一场**绝对不能**出现匕首。判定唯一真值 `src/battle/core/player-form.ts` 的 `playerBattleForm(unit)` / `playerStrikeTrack(form, skillId)`
  ——读 `buildPartyFromRun()` 产出的玩家单位有没有 `player.jielitusi`；场景只消费（`playerForm()` → `BATTLE_PLAYER_FORMS` / `BATTLE_PLAYER_STRIKES`），
  **不要**在场景里写 `setup.id === CH01_FIRST_BATTLE_ID` / `isKitchen` 这类二次判断。匕首四张（待机 160×400、格挡 320×400、普通攻击 8×320、
  解离突刺 12×320）只登记在 `battle.kitchen`，金殿闭包里没有 → `test/battle-assets.test.ts` 守着。普通攻击与解离突刺必须是两条不同的帧条，
  未知技能走基础攻击。素材缺失时自动退回空手。护栏 `test/battle-player-form.test.ts`。
- **战斗条带靠右对齐 + originX**：`tools/make-battle-player-art.py --allow-overflow` 现在把并集**靠右**贴（右向条带里伸出画布的是手和匕首，
  左边超出的只是挥砍残光）；靠左会把整把刀切掉（本轮实测）。负 `drawX` 要先裁源图再贴——`alpha_composite` 的负 dest 是从源内部裁，
  会把人物裁成一条竖切片。条带的脚底中心不在帧中心时必须写 `originX`（`union_placement` 的 `frame_w` 也要显式传，默认参数在定义时就求值成 160）。
- **战斗贴图宽度**：解离突刺 12 帧 × 320 = 3840，已接近手机 GPU 4096 上限；矿工八向是 272×400 单张。加帧/加宽前先跑 `test/battle-assets.test.ts`（宽度 <4096）。
- **1200×648 / 360×640 短屏**：`planBattleLayout` 的点位间距会被压到约 114（下限 96 / 上限 172；上下排垂直偏移 = spacing×√3/2，上排给 200 高的御厨留头）；行动表只留一行（rail 64 / fieldTop 192），战场无常规名牌/意图/点位圈，所以短屏只剩角色、行动表 chip、底部 HUD。**常驻无名牌，属性只在小白图鉴；选中目标头顶名字/血条是唯一例外**；不要再加回 `point.y-300` 名牌、全怪 HP 条、方位文字、背袭楔形/朝向三角或静态点位环。
- **点位点击区是圆形，且必须盖住脚下的黄圈（2026-11-25 用户拍板 + 实测返修）**：`slotHitCircle(spacing)`（`src/battle/layout.ts`）给出 `{radius, offsetY}`——半径 `min(84, spacing×0.49)`（直径 ≤ 间距，相邻点位不重叠），圆心**下移**到「整个移动/落点黄圈都在圆内」的位置（黄圈是 `drawSlotRing` 默认椭圆：中心 脚底+4、46×15；用 24 点采样倒推 offset，手机 172→r84/offset40、短屏 114→r55/24、96→r47/22）。**不要把圆心放回脚底正上方、圆底贴脚底**：那样黄圈下半圈点不动，用户实测「点黄圈没反应、要往上点」。圈尺寸跟点击区同源：`slotRingSize(spacing)` 短屏等比收圈（46×15 上限），`drawMoveMarker` 与 `slotHitCircle` 必须用同一套。场景用 `zone.setInteractive(new Phaser.Geom.Circle(r, r, r), Phaser.Geom.Circle.Contains)`；护栏 `test/battle-layout.test.ts` 的 `slotHitCircle` / 黄圈整圈覆盖用例。
- **玩家/怪物一次只能走到相邻点位**：`adjacentSlots()`（`src/battle/core/slots.ts`）是唯一判定；**11 点位四三四**（上 4 / 中 3 / 下 4，共 20 条边）= 邻接由**网格距离 1** 生成，四角只有 2 个邻点（死胡同）、上下排内侧 4 邻、中排两侧 5 邻、中心 6 邻；中心被占时不能进，空出后可以站。除**选目标阶段的黄圈/绿圈/红圈**外，普通移动/落点选择以外不画任何地面圈；解离突刺的非背袭命中进入 `pendingMove`，落点选择画当前点 + 目标相邻空位。
- **行动表必须真的画出来，SPD 量条/意图行不画**：顶部原生 rail 只有「行动表」标题 + **头像 chip**（周/矿/厨，按 actor 对位，直径 44、中心距 52，当前行动者 2px 白描边，双厨用 1/2 徽标）+ 清除协议倒计时；不再画「行动条」、SPD 量条、SPD 文案或每只怪的意图行。顺序刷新仍走 `src/battle/core/rail-transition.ts` 的 `railTransition(prev, next)`（最左滑出渐隐 → 其余整体左移一格 → 末位从右侧 +1 格渐现，190ms；位移 ease-out、alpha 线性铺满全程），同一组 order 不重播、一次跨多格只播一轮，`prefers-reduced-motion` 直接落终态；`railHeight=64`、`fieldTop=192`，由 `BATTLE_RAIL_HEIGHT` 与 `battle-hud.ts` 的 Spacer 同源。**rail 的 y 不许再写死**：页眉（地点 / 「第 N 动 · 敌方 M」/ 副标题）是 Compose 排的，UI 根会把设备安全区写成自己的 padding（刘海/状态栏 ≈ 50 CSS px ≈ 70–90 设计 px），页眉整块下移；行动表是原生层。现在场景在 HUD 挂载后量页眉底边 → `planBattleLayout({ headerBottom })`，`railTop = headerBottom − BATTLE_RAIL_TUCK`、`fieldTop = railTop + 64 + 10`，chip 顶边正好贴页眉底边（顶边公式见 `src/battle/layout.ts`）。2026-12-05 邮件 237 的「手机版左上角行动列表和字重叠」就是死数 118 撞上被安全区推下来的页眉。不要退化成「接下来：你→它」一行文字，也不要加回意图行。
- **怪物技能攻击动画按技能分条**：每个技能一条**左向** 12 帧 strip（`BATTLE_MINER_ATTACKS` / `BATTLE_COOK_ATTACKS`），右侧三方位由 `playStrike` 的 `flip` 镜像；宽帧（如突刺）在 meta 里写 `originX`，播放时临时改原点，播完恢复 0.5。缺图自动退回程序化 nudge/斩击弧，不能阻断回合。
- **近身攻击冲刺（2026-11-25）**：玩家攻击 / 怪物近身技能（`!event.aoe`）/ 教程出拳，都先沿「攻击者→目标」连线冲到目标身旁（`meleeStrikePoint(from, target, spacing)`：停在目标脚底前 `spacing×40%`，夹 42..68px），再播攻击帧，播完 125ms 回原点位。冲刺**只动 `BattleActor.setPosition`（脚底/影子/深度一起走），不改 `state` 点位、不改朝向判定**；`event.aoe`（核心脉冲/灶台震地）原地砸地不冲；`reduced` 整段取消。
  **周全的解离突刺是唯一例外**：`state.pendingMove` 非空时攻击后**停在目标身旁**（`playerStrikeHold`），等 `post-move` 从冲刺位弧线落到选中点位；选「留在原地」才退回原点位。三个必须保住的接点：①`syncActorPositions()` 在 hold 期间跳过玩家（否则拉回原点）；②`playerAction` 里只有 `action.kind === 'post-move'` 才消费 hold，攻击行动自己的 `playSteps` 回调不许退（2026-11-25 实测踩过：攻击一结束就被自己的回调送回原点）；③`animateMove` 在有 hold 时从 `actor.position` 起步，不要先 `setPosition(from)`。护栏 `test/battle-layout.test.ts` 的 `meleeStrikePoint` 用例；实机取证 `.evidence/scripts/capture-strike-dash-2026-11-25.mjs`（冲刺/停身/落地/敌人回位四段断言 + 截帧 GIF）与 `capture-strike-reduced-2026-11-25.mjs`（reduced 不位移）。
- **敌人不空放/不锁死旧意图（2026-11-24 用户要求）**：意图不上屏；每只怪在自己行动开始时按当前站位重新选目标（`planEnemyIntent`）——目标相邻才出技能，冷却好的 AOE 才能远打；没有可命中目标、没有 AOE、也没有可走一步 → **本动等待**（日志「靠不近你，按住阵脚」），绝不瞄无人点位。**但站桩怪最多只空等一拍**（见下一条「站桩怪不能无限僵局」）。`state.intents` 只是计划/调试，不是锁定；旧「玩家移动不改意图、可以看它打空」的规则已废弃。落点选择、AOE、清除协议计数不受影响。
- **站桩怪不能无限僵局（2026-11-29 用户实测）**：`behavior:'stationary'` 只表示「够得着就守点」，不是「永远不动」。它够不着目标时允许空等**一拍**，之后必须 `move` 朝目标走——判定用 `BattleUnit.turnsSinceAttack`（移动/空等都 +1，**只有真正出手才清零**，所以会连着走；挪步清零会退化成「走一步、等一拍」，玩家一直跑就永远追不上）。被占位堵死才继续等待。背景：v3 删掉旧 `maxRounds` 后，御厨·幻影（站桩 + 没有 AOE）能被玩家站在 `upperFarLeft` 一直防御拖成永远打不完；护栏 `test/battle-antistall.test.ts`（规划规则 + 三种战斗「只防御必须能分出胜负」）。第一场教程战靠核心脉冲 + 清除协议不受影响。
- **怪物没有单独的转向行动**：一次行动只有 `skill`（自由瞄准，执行时免费转身）或 `move`（相邻空位，移动后面朝移动方向；被占则失败、空耗行动）；受击后免费转向攻击来向（`from`）。不要加回 `intent.kind='turn'`。
- **清除协议计数按所有怪物行动数**（技能/移动都算），不是玩家回合数；别改成按玩家回合数，否则玩家可以靠绕背无限拖。
- **全站位技能是内部判定，不再上屏**：核心脉冲/灶台震地命中全部 11 点（不靠朝向/距离）。v3.1 起 HUD **不再**写「全站位」/红环/意图文案；保留怪物砸地、冲击波、伤害数字等技能动画。纯逻辑里它是 `SkillHit: 'all-slots'`，`EnemyIntent.aoe=true`；`test/battle-ai.test.ts` 仍断言内部意图的 `aoe` 标记，但场景不渲染意图。
- **攻击射程 = 相邻点位**：玩家解离突刺是单一目标（目标相邻即命中，不要用 `hitPointsFor` 当锥形 AOE）；怪物技能用 `hitPointsFor(origin, aim, hit)`。伤害是**平减防御**：`max(1, round(atk×power×背袭 − 防御×(背袭?1−穿防:1)))`，防御动作最后 ×0.5；`SkillDef.backstabDefensePierce` 当前解离突刺 0.5。非背袭命中进入 `pendingMove` 落点选择，背袭不进入；不再有自动镜像闪现。
- **多怪是数组**：`state.party[]` / `state.enemies[]`，按 `activeId` 找行动者；行动表/目标/图鉴全部按 id 处理。御膳房双怪、`battle.sandbox.multi` 三怪都走同一套；只杀一只不结束，所有怪 HP 0 才胜利。不画常驻敌人名字/HP；点击敌人 sprite 选目标，选中目标脚下有**闪烁绿圈** + 头顶**名字/血条**，属性只在「小白」图鉴里（未知 `？？？`，命中一次解锁）。
- **选中目标绿圈 + 头顶信息**：独立 `targetRingGraphics` + alpha 脉冲（650ms yoyo；reduced-motion 静态），不要跟移动/落点高亮共用 `highlightGraphics`（后者每次 sync 会 `clear()`，绿圈会被一起清掉）。绿圈画在选中敌人脚下，目标死亡/胜负后隐藏；深度 `LAYERS.markers + 5`。**头顶名字/血条用独立 `targetNameText` + `targetHpBar`，位置取 `BattleActor.headPoint`（名字 `head.y-38`、血条 `head.y-20`，深 `effects+19/20`），只跟随当前选中目标，取消/死亡/胜负隐藏；不要用 `point.y-300` 的旧名牌。** 选目标阶段的黄圈（可选）和红圈（非法闪烁）是临时层，黄圈 `validTargetsGraphics`、红圈 `invalidRingGraphics`，不要与绿圈混用。
- **技能弹窗/图鉴/落点选择**：点攻击先弹 `openBattleSkill`（一个技能也弹；第一场无技能不弹技能窗，点攻击走一次性教程对话、不结算伤害）；选好技能后进入选目标阶段（技能窗不显示目标），**未选到有效目标时顶部红字「请选择攻击目标」；所有可选的相邻存活目标脚下黄圈闪烁，已选中的绿圈不再重复黄圈，选中目标头顶显示名字/血条**；点敌人选中，选目标阶段移动键变「取消」，攻击/防御禁用（未选到相邻目标时攻击禁用），可取消；**点距离不够的非法目标时，不写入 `selectedTargetId`，脚下红圈闪 3 次 + 顶部红字闪不可选理由「距离不够」，随后红圈消失、仍保持未选中**。**选中有效目标后攻击键变暗底红字「确认攻击」，带红色发光脉冲（`reduced` 下只保留静态红色）**，点它发动。目标不再自动预选。未知怪提示不显示预计伤害，已知怪可以显示。落点选择时 `pendingMove` 保持 `activeId=玩家`、gauge 不归零，攻击/防御/换目标禁用，移动键变「留在原地」，只点亮当前点 + 目标相邻空位；与「你的回合」同位置显示红色常驻「请选择移动位置」；`post-move` 后才归零并进入下一动。图鉴走 `src/battle/codex.ts` 的 localStorage `avm.battle.codex.v1`，预览只更新内存不写盘。
- **BGM 进场景必须从头**：每个内容场景 `create()` 的 `bgmManager.enterScene(this)` 会重建该场景 `track` 实例（同曲也从 0），整首 `loop:true` 循环到尾；只有场景内 `play`/`bindScene`/`applySceneBinding` 同曲才 `continue/resume`，`hold` 场景（CG 预览/沙盒）沿用前曲。**战斗场景是开场卡特例：开场卡期间不提前起战斗曲（沿用上一场景 BGM），`intro` 关闭/`skip=1` 后才 `enterScene` 从 0 起战斗曲**。不要退回「同曲跨场景续播」（用户 2026-11-22 明确要求每场景从头到尾循环）；细节见 `docs/AUDIO-BGM.md` §4。
- **十一点位视觉等距**：四三四按**正六边形网格**布置，`planBattleLayout` 的 20 条相邻边共用同一个 `spacing`（96..172，172 由「1.5s ≤ 258」横向预算卡死）；判定直接用 `SLOT_COORDS` 的真实网格坐标算角度（邻点方向相差 60°），**不要再加回「视觉半径 / 逻辑 45° 环」两套角度**：`POINT_VECTORS`/`RING_ANGLES` 已删除，正面 ≤60°、背面 ≥120°、`single-front` ±30°（只命中瞄准点）、`front-arc` <120°。改布局只动 `spacing`，不要手写边表或改阈值去迁就视觉。护栏 `test/battle-layout.test.ts` 逐边比距离 + 容量 11。
- **闪避（2026-11-24）**：`BattleUnit.dodge` 整数，闪避率 `1 - 200/(3x+200)`（100→60%，永不 100%）；成功且目标有相邻空位时移动到空位并免伤，没有空位不掷骰、直接命中；AoE 也可闪。玩家周全 1（约 1.5%），御厨 2（约 2.9%），帮厨/矿工/杂役 0；图鉴/HUD 显示闪避点。纯逻辑 `core/dodge.ts` + `test/battle-dodge.test.ts`。
- **受击血条**：选中目标血条用 `targetHpFill` Rectangle 从旧值 tween 到新值；玩家受击用临时 `playerHpBar/playerHpFill`（950ms 后隐藏）；不要只改文字/瞬时跳变。伤害数字、闪避浮字、目标绿圈/名字/血条同一套事件队列。
- **御膳房战斗背景（2026-12-12 重拼，「镜像铺满」已作废）**：`kitchen_hall.webp` 仍是**纯地面**
  （不画墙 / 门 / 货架 / 砧板，角色不会站在墙上），但**不再是从厨房地图裁一块左右镜像铺满**——
  旧做法正中会留一条镜像竖缝、石板又大又平、整体灰黑，读起来像一面墙。现在
  `tools/compose-kitchen-battle-plate.py` 用**探索层同一张地砖**
  `assets-src/map/ch01/kitchen-map/raw/floor-stone.png` 裁一块（起点 (110,48)、360×640 原图像素）
  **不镜像**、按 `SCALE=2` LANCZOS 放大到 720×1280（外加轻度 UnsharpMask 把砖缝找回来），
  再加暖色灶房地面光（中央炉火暖光池 + 左上角斜进来的火光、竖向曝光、暗部偏冷 / 亮部偏暖、四角压成冷墨）。
  **它必须与探索层同一套地砖**——换地砖就两边一起换，别再 AI 重新生成一张战斗地面。
  舞台黑罩 0.18（0.32 会把暖色地面光洗成灰）。护栏 `test/beautify-wp3-battle.test.ts`。
- **`fx-kit.addLightShaft` 在 Phaser 4 下每片被填成三角形（2026-12-12 截图实测）**：它用 12 片
  Graphics 四边形 × 3 层叠出光柱，WebGL 下每片被填成**三角形**，alpha 压到 0.1 才看不出来、一提亮就是一排锯齿。
  **战斗舞台的光柱改用 `src/ui/battle-fx.ts` 的 `lightBeam`**（逐行画横向 cos² 软边的 96×256 canvas 贴图，
  纵向从顶到底平滑衰减，同色全场景只生成一张；`alpha: 0.34` 才读得出「一束光斜下来」）。
  `addLightShaft` **不要再用在战斗舞台**（寝室窗光仍在用，alpha 0.18）。
- **解离突刺的 320 宽已经是上限**：12 帧 × 320 = 3840 < 4096；改 400 宽会到 4800，真机纹理创建失败变黑块。源视频在突刺峰值把光刃推到自己画幅外，成品第 3–10 帧刃尖被右缘裁掉；**不要靠加宽帧解决**，表现层用 `ui/battle-fx.ts` 的 `bladeTrail()` 从手部向目标补光刃（命中帧起 320ms）。矿工八向是 272×400，别为了「凑整 240」把钻井臂压矮——八向会一缩一胀。

- **`GameObjects.Rectangle` 的可见 alpha = `object.alpha × fillAlpha`（2026-11-29 实测）**：
  `add.rectangle(x, y, w, h, color, 0)` 把 fillAlpha 设成 0 之后，再怎么 tween `alpha: 0.9` 都还是全透明。
  驱逐黑幕就是这么「写了但看不见」的——要先用 fillAlpha 1 建，再 `setAlpha(0)` 做淡入。
  同类：屏幕层黑幕/遮幅的 depth 必须压在 `SCREEN_LAYERS.letterbox` 上下算清楚（警觉条要压过黑幕 → `SCREEN_LAYERS.stamp`）。
  **Compose 的 `Rect({ alpha: 0 })` 是同一个坑（2026-12-12）**：`Rect` 的 `alpha` 选项写进的是 `Rectangle` 的
  `fillAlpha`，之后再怎么 `setAlpha()` 都是白写（结算卡的流光块 `refs.glint` 就是这么写的）——
  **先建再 `node.setAlpha(0)`**。护栏 `test/beautify-wp3-battle.test.ts`。
- **Compose 流内的 `height/width: 'fill'` 会回退到祖先内容盒（2026-12-12 实测，两种表现）**：
  ① `grow` 列（自动宽）下面的 `width: 'fill'` 回退到**祖父**的内容盒——物品页详情里的居中元素整体右移、
  按钮压到卡片右沿（`src/ui/rpg-menu.ts`：右列必须给定宽 `ITEM_DETAIL_WIDTH`）；
  ② 流内的 `height: 'fill'` 会把那一行**撑到祖先的高度**（`src/ui/save-slots.ts`：改用
  `position: 'absolute'` + `height: 'fill'`，跟这一行等高又不参与行高）。
  流内要「填满」就改用**绝对定位**，或给父级**定高 / 定宽**。护栏 `test/beautify-wp5-menus.test.ts`。
- **取证时别的进程存盘会让 Vite 给所有页面发 full-reload（2026-12-12 五个画面包并行改同一工作区）**：
  表现为截图脚本跑到一半页面被刷掉、控件点不到。验收脚本要**关 HMR**并用独立端口：
  `server: { port, strictPort: true, hmr: false }`；样板 `.evidence/beautify/wp5/vite.config.ts`
  （`mergeConfig(base, { server: { port: 5196, strictPort: true, hmr: false } })`），
  WP1 那份是 `.evidence/beautify/wp1/vite.wp1.config.mjs`（端口 5192）。
- **追击不能穿墙**：`PatrolUnit.advanceChase()` 会先试直奔、再试主轴绕行，三向都被挡就原地顶住。
  直接 `moveToward` 平移会让怪从灶台/墙里穿过去（视觉穿帮，2026-11-29 白盒发现）。
- **已探索迷雾是「房间级记忆」，不是场景字段（2026-11-29 用户实测）**：御膳房战斗会换场景，
  场景重建会把 `explored` 和遮罩一起丢掉 → 走回来的路又黑回去。现在 `src/world/kitchen-fog-memory.ts`
  按房间 id 存 `{tiles, mask}`：`resetState()` 直接拿那份 `tiles` 引用（**禁止 `this.explored = new Set()`**），
  `SHUTDOWN` 存遮罩像素、`createFogLayer()` 贴回；只有「从头进本节」（`!retried && !restore`）才 `clearFogMemory()`。
  验收：`__avmKitchen().simulateBattleReturn()`（DEV 后门，走 `scene.restart({retry,point})` 的同一路径）
  前后 `exploredCount` 必须一致。
- **地图面板不是雷达（2026-11-29）**：右上角「地图」只画**已探索**地形 + 区域名 + 玩家金点，
  未探索整格涂黑（`#05060a` + 淡网格）；**不要画敌人/视锥/巡逻**。打开时暂停世界（和菜单同一套早退），
  对话中不显示这个按钮（右上角放不下）。头部新增按钮必须同时给左侧文字列减宽，否则 390 宽会被顶出屏幕。
- **全屏面板别用「Compose 模态 + 运行时 canvas 纹理」画（2026-11-29 真机返修）**：地图第一版是
  `mvvm.modal.open` + `Image({texture: 运行时 createCanvas 的 key})`，**真机上只剩一个空框**——
  标题、说明、关闭按钮全没渲染，用户点不掉（浏览器 dev/release 都正常，只在 WebView 复现）。
  现在改成**原生屏幕层**（`mapOverlay` 容器：遮罩 + `add.image(预览纹理)` + 三个 `makeSceneText`，
  depth `SCREEN_LAYERS.stamp + 2`），并且**至少三条关闭路径**：点任意处（`pointerdown`，
  开的那一下要 160ms 忽略窗）、返回键、右上角「地图」再点一次。
  以后要做「覆盖全屏、必须能退」的面板，直接用屏幕层 + 多点关闭，别赌 Compose 模态在真机的表现。
- **控制权「借还」只有一套判定（2026-11-29 真机「跟锅盖对话之后人被卡住了」）**：御膳房 `startDialogue()`
  会关掉摇杆，但 `stove-loot` / `backdoor` / `gate-repeat` 这类**没有 onDone 的对话**收尾时没人开回来，
  玩家永远动不了。现在：
  ① `restoreControl()` 是唯一的「能不能动」判定（对话/结束卡/演出/转场/遭遇战/躲藏/地图/菜单/驱逐/结局都算压着）；
  ② `finishDialogue()` 在 `done?.()` 之后必调它；`update()` 开头每帧再收敛一次（任何分支提前 return 也不会卡住）；
  ③ `VirtualJoystick.syncEnabled()` 幂等，场景不再自己缓存「该不该开」——缓存一旦和直接 `setEnabled(false)` 失同步就会复发；
  ④ **不要在对话分支里直接 `joystick.setEnabled(false)`**，改状态标记 + `restoreControl()`。
  验收：`__avmKitchen().controlEnabled` / `dialogueOpen`；对话中 false、最后一句之后 true 且能立刻走动；
  DEV 还能 `__avmKitchen.interact('stove.west.1'|'backdoor')` 直接走交互入口，不必站到物件边。
- **过场 `<video>` 在首帧就绪前必须被一块不透明层压住（2026-12-03 实测）**：Chromium 对还没有首帧的
  `<video>` 会画**自带的占位图（灰底 + 大播放按钮）**，而且它**不是完全不透明**——底下 canvas 里的房间和
  左上角 HUD 会隐隐透出来，「查看手机」CG 播放前那个「播放器界面闪一下」就是它（不是播放键、不是加载圈、
  也不是黑帧；加 `poster` 没用）。现在 `src/ui/video-surface.ts` 先挂一块墨黑盾牌（`VIDEO_SHIELD_COLOR`
  = `config.xml` 的 `BackgroundColor`），两层视频 `opacity: 0`，只在 `readyState >= HAVE_CURRENT_DATA`
  之后用 `requestVideoFrameCallback` / 两次 rAF 显形；`REVEAL_FALLBACK_MS`（1.5s）这个兜底**必须挂在
  「首帧已就绪」之后**——放在挂载时计时（早期版本 250ms）会在低端机首帧更慢时把占位图又放出来。
  跳过按钮在盾牌与视频之上，黑屏期间也要能点。细节与逐帧证据见 `docs/CG-VIDEO-PERFORMANCE.md` §10。
  **过场 DOM 覆盖层必须隔离按到 Phaser 的指针事件（2026-12-19 用户实机反馈）**：Phaser 的
  MouseManager / TouchManager 在 window 上监听 `mousedown` / `mouseup` / `touchstart` / `touchend`
  （`inputWindowEvents` 默认开），对非 canvas 目标也会投进输入流程。手机 CG 的「跳过视频」是 DOM 按钮，
  390×844 下跳过按钮 x≈265–376 正好压住右上角菜单图标 x≈333–377；只在 `click` 上 stopPropagation
  太晚——松手那一刻按钮已销毁、HUD 已恢复，同一坐标的抬起就把菜单点开（暂停界面）。
  现在 `video-surface.ts` 的跳过按钮在 pointer/mouse/touch 的按下、抬起、移动阶段 stopPropagation
  （**不 preventDefault**，否则移动端不合成 click），视频上另挂透明输入隔离层（`video-input-guard`，
  `z-index = zIndex + 1`、跳过按钮 `+2`）消费非跳过手势；打开场动画时 canvas 的 z-index 2 高于隔离层，
  不受影响。护栏 `test/video-surface-pointer-isolation.test.ts`。细节见 `docs/CG-VIDEO-PERFORMANCE.md` §12。

- **音效必须按「手机外放可闻」验收峰值（2026-11-29 实测）**：厨房那套 SFX 从没归一 ——
  背刺 −17.9 dBFS、脚步声 −43 dBFS（等于静音），用户只会得到「偷袭没有音效」。
  规则：SFX 峰值统一 **−4..−6 dBFS**（BGM 仍是 −16 LUFS），后期必须**在最终 MP3 上复测**
  （编码本身会掉 0.4–0.5 dB）；`highpass 55–80Hz` 去掉手机放不出的次低频；`alimiter` 防削波。
  验收：`__avmSfx`（最近一条 `{last, volume, at, count}`）+ `ffmpeg volumedetect` 实测峰值，两条都要看。
  新增/替换音效时一并扫一遍同目录的其它文件——同批素材很可能一起偏轻。
- **命名段（2026-11-26）不要用整屏 CG**：这一段的主角是寝室里一只 43px 的小精灵，
  第一版做了整屏命名 CG（换掉了房间/光照/角色比例），用户当场回滚。现在全部是 in-scene 原生层
  （`src/ui/naming-fx.ts`：canvas 径向渐变雾团 + Georgia 数学符号环 + 光晕，27 个对象），镜头一格不动。
  三拍 `fx: 'naming' | 'naming-collapse' | 'naming-settle'` 都是**表现型**：跳过不补播，但
  `finishDialogue()` / `clearDialoguePanel()` / SHUTDOWN 必须 `namingFx?.destroy()`。
  **名字从「白色小精灵」变成「小白」那一拍另有特效**（2026-11-27 用户要求）：`fx: 'rename'`，
  白光划过说话人标签 + 名字按块降采样成马赛克、逐列覆写成新名字再收敛回文字
  （`src/ui/name-rename-fx.ts`，挂在 `buildDialoguePanel` 交出来的 `Label` 上，所以坐标跟面板走、任何视口自动对齐）。
  两个坑：① 缩放比例要用**临摹字自己的宽度**算，演出一开始 Compose 还没把新名字写进标签，`labelText.width` 是 0；
  ② 噪点块只能画在字形上（先采 alpha），撒到透明区会变成名字右边一串漂着的白点。
  表现型，跳过/收尾必须 `destroy()`（`clearDialoguePanel()` / `finishDialogue()` / `finishPrep()` / SHUTDOWN 四处）。
  取证 `.evidence/scripts/capture-name-rename-2026-11-27.mjs`（screencast 抓帧 + 390/360/1200 三视口 + reduced + 演到一半跳过）。
  `phase=prep` 是命名完的自由活动，**可存档**（2026-11-27 用户拍板；`FREE_ROAM_PHASES` 认 explore+prep）：
  存档用 `flags.prep` 标记、检查点写 `dorm.after`，读回来直接落回 prep（`layoutPrep()` 把小白放回身边），
  玩家走到小白身边开口（`flow.finishPrep()`）才出结束卡。

- **准备阶段的角色构图必须由纯函数推导，不能用距离启发式（2026-11-28）**：用户报「正常流程走到进入御膳房前
  的自由活动」与「读档到这里」小白站的位置不一样。三个坑叠在一起：
  ① `layoutPrep()` 原来只在「离锚点 >180px」时才挪人 —— 黑场收尾（`DarkPressureRig.restoreActors`）和起身
  漂浮的 tween 会在进入 `prep` 之后才跑完，于是正常流程停在主角 +100px（趴地收尾点），读档停在 +62px；
  ② 玩家恰好在书桌旁存档时，读档后的锚点离手机位置「不够远」，她根本不会被挪走（留在书桌上）；
  ③ 锚点像素在场景里写了两份（layoutPrep 的 +62、dark/naming 预览的 `xiaobai.x + 65`，后者还是相对她自己的 x）。
  现在落点唯一真值 `prepXiaobaiSpot(剧情锚点, tileSize)`（`src/story/ch01-performance.ts`，横向沿用
  `CH01_XIAOBAI_OFFSET` 的「右 3 格」、纵向 `xiaobaiHeadAnchorY()` 的头部中线），场景只留一个
  `placeXiaobaiForPrep()`：**先 `killTweensOf(xiaobai)` 再落位**（不杀 = 补间把构图拉回去），已经在画面里时
  260ms 滑行（`prepSettle` 在跑时 `startXiaobaiBob()` 主动让位，两条 tween 不能抢同一个 y），不可见/减弱动效
  直接落位。`resetState()` / `onShutdown()` 都要 `prepSettle?.remove()`。
  **锚点必须是剧情点、不能是玩家当前位置（2026-11-29 用户实测）**：场景用
  `prepXiaobaiAnchor()`＝`tileCenter(this.room, CH01_SIT_TILE[0], CH01_SIT_TILE[1])`（命名段结束时主角站的位置）。
  改成按玩家位置算之后，读档会把玩家放回存档点，小白就跟着玩家走（用户在下方存档，读档后她出现在下方）；
  她是「留在原地等玩家回来对话」的，`player.position` 绝不能喂给 `prepXiaobaiSpot()`，
  `test/ch01-prep-layout.test.ts` 的源码护栏会拦。
  **推广**：任何「读档回来要摆在哪」的世界状态都只能由（剧情锚点 + 阶段）算出来——不能用「现在离得远不远」兜底，
  也不能搭在玩家存档位置上；自由漂浮/补间中的对象，摆位前必须先收掉在跑的 tween。
- **面朝墙时墙必须看得见（2026-12-08 邮件 249）**：御膳房是「多边形擦除式暗幕」，
  多边形没盖到的像素永远黑。改视野几何时先问「墙格在多边形里吗」——`castRay()` 要停在墙的**外沿**，
  只盖第一层；墙后仍要全黑。见 §2 规则 47 与 `docs/DESIGN-KITCHEN-MAP.md` §8.6；
  取证 `.evidence/email/249/`（`compare-*.png`、`approach-compare.gif`）。
- **auto 尺寸的容器里靠子节点 `visible` 切换占位，会量到旧尺寸（2026-12-12 QA 实测）**：
  寝室探索期一开对话，页眉右上角「跳过 / 自动 / 记录 / 菜单」整行被推到设计坐标 x=632..988
  （只有「跳过」左半截在屏内）。根因在 vendor 布局引擎的**测量缓存**：键只有「约束 + 基准尺寸」，
  校验只看节点自己的 `revision`；子节点显隐翻转既不改键也不改 revision，于是后续某一趟
  （目标区 Branch 重建让页眉高度从 101 变 63，键跟着变）命中了「按钮还藏着时」量出的旧条目（56）。
  **修法是给这类容器显式宽度**：页眉按钮行现在写 `width: () => …`（对话 356 / 有地图 156 / 只有菜单 56，
  `HEADER_ACTIONS_*`），槽翻转走 `setLayoutParams` → `markDirty()` → revision 变 → 旧条目全部失效。
  护栏 `test/hud-header-actions-width.test.ts`（源码级）。**以后凡是「子节点显隐会改变父容器占位」的地方，
  父容器要么显式给尺寸，要么用 `Branch` 重建子节点（御膳房的「地图」按钮就是走 Branch），别让 auto 容器自己量。**
  （vendor 侧的真修法是让 `invalidate()` 顺带作废祖先的缓存条目，本轮没动 vendor。）

## 6. 提交

- 提交信息用 `feat/fix/docs/chore(scope): ...`。
- 一次提交只做一件事；不要混入素材重生成与代码重构。
- 涉及视觉的改动附截图：**文档实际引用的成品图**放 `docs/images/`（跟 md 一起入库）；
  调试/取证截图一律放 `.evidence/docs/screenshots/`（`.evidence/` 已 gitignore，不入库，也不要在文档里当链接提交）。
  仓库里只留游戏素材与文档，验证截图不是素材。
