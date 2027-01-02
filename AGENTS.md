# 开发约定（给后续 AI / 协作者）

> 2027-01-01 文档整理：本文件保留「当前基线 + 硬规则速查 + 验证与提交入口」，以适配 65536 字节注入预算。
> 历史版本记录见 [docs/RELEASE-HISTORY.md](docs/RELEASE-HISTORY.md)；硬规则与已知坑全文（编号不变）见 [docs/RULES-DETAIL.md](docs/RULES-DETAIL.md)；文档总目录见 [docs/INDEX.md](docs/INDEX.md)。
> **新地图开工必读**：设计或开发新梦境地图前，必须先读[《新梦境地图设计与开发规范》](docs/DREAM-MAP-GUIDE.md)，再按规则 69 核对[探索框架与能力边界](docs/EXPLORE-ARCHITECTURE.md)。

## 0. 当前阶段

**本版本 0.1.154（versionCode 155，2027-01-02 邮件 uid=298–301 修复轮）**：①**298** 跳过小白黑场胁迫剧情后小白保持放大：`DarkPressureRig.release()/destroy()` 改为同步幂等还原（禁止恢复 tween，会被 `placeXiaobaiForPrep()` 的 `killTweensOf` 杀掉），每次 `start()` 重捕 base、清理 fx/浮动恢复定时器、`resetState` 先 destroy 再置空角色；新增 `test/dark-pressure-restore.test.ts` 20 条，真 Chromium 14/14。②**299** 顶部黑色页眉带露出宝箱：新增 `LAYERS.headerMask`(2400) 不透明遮罩只盖内容带内世界物件（角色/宝箱/立物 1000–1900 带），`headerScrim`(502) 仍只负责内容带以下渐隐；星标 2600 / 屏外箭头 6900 / Compose UI 10000 不受影响；390×844 宝箱区红金像素 1562→0。③**300** 核对遭遇战蚀变=每只幻影独立 10%、三矿工等概率 1/3、首次四句对话为设备级只播一次（新档不重置）；查出并修复慈宁宫/坤宁宫普通遭遇固定 seed=1 导致常见编制恒定不触发（新增 `src/battle/core/encounter-seed.ts`，持久化 `run.maps.ciningEncounter/kunningEncounter` serial/pending，同 source 重试/读档不重掷、胜利后换 seed；旧档安全默认）；真 Chromium 20/20。④**301** 防御协议：慈宁宫整场不触发源于上述固定 seed；另修 `previewPlayerAttack` 未计换位、换位后 `state.intents` 未按新站位重排、选中名牌未跟到实际承伤守卫（预览提示「防御协议：由 X（slot）代承」）；新增 6 条真实链路护栏，大样本触发率厨房 32.5% / 慈宁 31.2%。`pnpm check` 全绿（378 文件 / 4163 用例 + vendor 281/314/429/404 + assets 528 key + pass-grid 509/1782）。详见规则 41i/41n/75–77、`docs/DESIGN-BATTLE.md` §5.8/§7.5、`docs/RENDER-LAYERS.md`、`docs/RELEASE-HISTORY.md`。

历史版本与历轮记录（0.1.152 及更早、各审查/优化轮）见 [docs/RELEASE-HISTORY.md](docs/RELEASE-HISTORY.md)。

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

## 2. 硬规则（速查，全文见 docs/RULES-DETAIL.md §2）

以下每条只保留标题与首句，**完整条文、验收口径与唯一真值以 [RULES-DETAIL.md](docs/RULES-DETAIL.md) 同编号条目为准**。

| 编号 | 规则（速查） | 摘要 |
| --- | --- | --- |
| 1 | **场景里禁止 `this.load.*`** | 资源先进 src/assets/bundles.ts，再走 enterModule(this, id) |
| 12 | **所有可玩场景/CG/战斗都必须登记舞台目录** | src/dev/stage-catalog.ts |
| 16 | **资源随场景走** | 内容场景只通过 GameModule.requires 声明资源，切场景必须走 enterModule / launchStage |
| 17 | **状态型 cue 不得挂在单行台词显示上** | 行 cue 的现状是只有 bgm 属于状态型，cg / fx / emotion 属于表现型（分类真值：src/story/dialogue.t… |
| 18 | **立绘必须与说话人对位（金殿）** | 谁开口，屏幕上就只能是那个人的立绘 |
| 19 | **台词换行遵守行首禁则（2026-11-21）** | 一句台词太长要翻页时，页与页之间优先在句末标点断开 |
| 19a | **人名不要带方框（示亡号，2026-12-15）** | 对话、改名、记录、金殿定格、战斗与伪装等界面都不许单独给人名加封闭框或矩形底 |
| 20 | **暗场/黑场演出不要用黑色画「压边、暗角、遮挡」** | 世界层已经是黑的，黑色压在黑色上等于没画 |
| 21 | **对话必须有人物立绘，且对位只有一张表（2026-11-24）** | 寝室 / 御膳房 / 金殿 / 战斗的每一句台词， |
| 22 | **追击速度必须有下限，站桩怪也要能追（2026-11-29）** | PatrolUnit 的追击速度 = |
| 23 | **场景实例是复用的：遭遇战的一次性闩必须在每次进入时复位（2026-11-29 实测）** |  |
| 24 | **多怪编制 / 先手 / 援军只在 `src/battle/` 算（2026-11-29）** | 怪数 = 同时追击数 × 2（场上上限 4， |
| 25 | **地图级「警觉度」与每只怪的 `alert` 是两套东西（2026-11-29）** | 前者是 src/map/core/exposure.ts |
| 26 | **潜行只能贴墙、下蹲贴图、更慢（2026-11-29）** | 判定唯一真值 src/map/core/cover.ts |
| 27 | **`init()` 与 `resetState()` 的分工（2026-11-29 实机 bug）** | create() 里会先 resetState()， |
| 28 | **偷袭 / 被追上的转场（2026-11-29）** | 两段都要走 src/ui/dream-warp.ts（旋涡 + camera.rotateTo + 白闪） |
| 29 | **每帧写坐标的系统不能用 tween 直接改这个坐标（2026-11-29）** | updateXiaobai() 每帧 |
| 30 | **角色进度只有一份真值：`RunState`（2026-11-30）** | 等级 / 经验 / 当前 HP / 背包 / 持续 buff 存在 RunStateV1（src/rpg/run-state.ts）， |
| 31 | **HP 战斗之间延续，不每场满血（2026-11-30 用户拍板）** | 战斗开始用 RunState 当前 HP，胜利后写回 |
| 32 | **暴击必须走确定性随机** | rollCrit() 用 battleRandom(seed, seq, attacker:target:skill:crit)， |
| 33 | **意志 / 技能 / 待机** | 意志上限 = 意识强度（2 + floor(level/10)），战斗开始满格 |
| 34 | **道具三个入口互斥** | field 探索背包 / battle 战斗物品按钮 / attack 攻击技能窗道具页 |
| 35 | **新增/改这些系统后至少跑** | pnpm check |
| 36 | **醒来 CG 停在「点击才继续」（2026-12-03 用户要求）** | 战后 CH01_AFTER_INTRO 首行的 |
| 37 | **准备阶段（prep）跟小白开口是「出发前枢纽」，不是直接出发（2026-12-03 邮件 uid=233）** |  |
| 38 | **「对话一结束就弹选项」必须延后一拍（2026-12-05 实测）** | 对话框 onDone 里同步 openStoryChoice()， |
| 39 | **御膳房第四、五幕的时限/疑心/应答只有一份真值（2026-12-05 v1.5 落地）** |  |
| 40 | **躲藏点的 `at` 必须是可站立地板，提示/金圈位置用可选 `marker`（2026-12-05 邮件 235）** |  |
| 41 | **网页端滚轮默认行为关闭、键位唯一（2026-12-05 邮件 236）** | main.ts 的 input.mouse.preventDefaultWheel |
| 41a | **探索目标交互点优先不能吃掉风味交互（2026-12-16）** | 寝室交互点选择唯一真值是 |
| 41b | **攻击键从「攻击」变「偷袭」的提示只走公共件（2026-12-20）** | 用户原话「当按钮从攻击变成偷袭时， |
| 41c | **背刺 10 秒变身时攻击槽变「恢复」（2026-12-20 邮件 uid=265）** | 用户原话「当周全处于变身状态下时， |
| 41d | **慈宁宫六项修改（2026-12-25 邮件 uid=277）** |  |
| 41e | **慈宁宫空气墙修复与海棠树冠遮挡半透明（2026-12-26 邮件 uid=281）** |  |
| 41f | **慈宁宫开局顺序：先到前面看看 → G2 → 才许去左右院（2026-12-26 邮件 uid=282）** |  |
| 41g | **慈宁宫 SE 石狮底座压住屋檐：底图烘焙顺序修复（2026-12-26 邮件 uid=283）** |  |
| 41h | **背刺掉落改为得手即直接获得（2026-12-26 邮件 uid=284）** |  |
| 41i | **普通矿工三单位 / 临时状态 / 防御协议 / 遭遇战蚀变（2026-12-28 用户拍板；2027-01-02 补）** | 蚀变=御膳房/慈宁宫/坤宁宫普通遭遇每只幻影（含援军）独立 10%、三矿工 1/3；突围/Boss/金殿第一场不参与；首次四句对话设备级只播一次（新档不重置）。防御协议预览/换位后意图/名牌与实际承伤守卫同源（规则 77）。 |
| 41j | **两探索地图警觉条统一 + 满格回「本次进入落点」（2026-12-28 邮件 uid=286）** |  |
| 41k | **巡逻矿工具名状态 & 小白图鉴双方/状态表（2026-12-28 邮件 uid=287）** |  |
| 41l | **坤宁宫（第一章第四节；2026-12-30 全面优化后口径，详见 §0 2026-12-30 段）** |  |
| 41m | **坤宁宫 UX 全面修复轮硬契约（2026-12-30，版本 0.1.132 / versionCode 133；覆盖 41l 旧值）** |  |
| 41n | **HUD 文字不压在最上层世界像素上 + 页眉黑带不露世界物件（2026-12-31；2027-01-02 邮件 uid=299）** | 页眉双层：headerScrim(502) 高于全部雾/薄雾、低于角色，只负责内容带以下渐隐；headerMask(2400) 只盖内容带内全部世界物件（角色/宝箱/立物 1000–1900 带），仍低于 questMarker 2600 / 屏外箭头 6900 / Compose UI 10000；内容带 STOP 0..200 全程 alpha=1，两层同步显隐、不吃点击。 |
| 41o | **坤宁宫南门直接返回慈宁宫，不再二次确认（2026-12-31 邮件 uid=289，0.1.143 草稿）** | src/world/kunning-scene-core.ts 的 leaveToCining() 正式流程与预览统一——保留 ready / … |
| 41p | **坤宁宫 4-B 蒋妃连续步行 & 蒋妃形态让路漫画气泡+跪迎（2027-01-01 邮件 uid=296/297，0.1.150）** | ①4-B 蒋妃出场不得再瞬移/两段跳：动线唯一真值 src/world/kunning-jiangfei-walk.ts（起点 innerGat… |
| 42 | **切换场景期间加载页必须撑到新场景画完第一帧（2026-12-05 用户实机「跳过之后黑屏很久」）** |  |
| 43 | **御膳房第二幕是「先躲、两人再进门」（2026-12-06 邮件 242）** |  |
| 44 | **第三幕跟随的判定对象是队尾、不是队首；「善变」要真的换皮（2026-12-06 用户拍板）** |  |
| 45 | **传膳门门卫不出场；行走素材的白屁股脸用 `tools/repair-kitchen-walk-assets.py` 修（2026-12-06 邮件 244/245）** |  |
| 46 | **行走 sheet 三条铁律：整张一个缩放 / 必须 despill / q92 重存（2026-12-07 邮件 246）** |  |
| 47 | **视野渲染的多边形必须盖住「被命中的第一层墙格」（2026-12-08 邮件 249）** |  |
| 48 | **追踪段的三件新东西：两人的视野锥 / 脚下指引盘 / 「屏幕内就显示」（2026-12-09 邮件 254）** |  |
| 49 | **走位疑心只认「持续跟丢 / 持续领先」；端菜是交互不是旁白（2026-12-11 邮件 255 第 1、2 条）** |  |
| 50 | **背刺 = 变身不进战斗；攻击按 `?`/`!` 决定先手；追踪幕被发现 = 判负（2026-12-11 邮件 255 第 5、6 条）** |  |
| 51 | **任务追踪只有一份真值：`src/story/quests.ts`；标记只画「追踪中的任务」的目标（2026-12-11 邮件 255 第 3、7 条；表现层 2026-12-12 已换成 §53 的两态）** |  |
| 52 | **新手指引只有一套组件与一份文案：一次只显示一条，见过就不再弹（2026-12-11 邮件 255 第 4、7 条）** |  |
| 53 | **追踪表现换成两态：屏内黄星 / 屏外蓝箭头；脚下盘整个退场；完成自动续追（2026-12-12 邮件 256）** |  |
| 54 | **战败 = 10% 经验 + 失败结算卡 + 失败曲《驱逐》；被追击进战斗换《梁上君子 · 追击》（2026-12-12 邮件 uid=257）** |  |
| 55 | **美化守则（2026-12-12「全面美化」基座）** | 五个画面包共用同一套令牌与卡片件，别各写各的 |
| 56 | **养成系统真值（2026-12-16 拍板）** |  |
| 57 | **慈宁宫立物删改必须同时管「画面 / 资源 / 碰撞」三件事（2026-12-20 邮件 258）** |  |
| 58 | **探索攻击反馈 / 演出只有一份真值（2026-12-20 邮件 260-A）** |  |
| 59 | **敌人技能攻击条按 art + skillId 走公共查表（2026-12-20 邮件 260-B）** |  |
| 60 | **慈宁宫北庭无树、不得再有树倒影（2026-12-20 邮件 260 第 2 条）** |  |
| 61 | **慈宁宫两座半桥与桥座机关用入库贴图，不在运行期烘焙/拉伸（2026-12-20）** |  |
| 62 | **慈宁宫断桥池已无树倒影，改放 24 帧游动的锦鲤（2026-12-20）** | 用户原话「这个池子里有树的倒影却没有树，很突兀 |
| 63 | **金手指版 vs 发布版是独立的构建版本开关（2026-12-20 邮件 uid=264）** | 用户原话「打包相关流程新增参数，可以决定打包是否包含左下角测试入口 |
| 64 | **三态白雾铁律：雾面上擦开的每一笔，探索遮罩上都要有对应的一笔，explored 集合也要同源收录（2026-12-21 邮件 uid=273）** | 用户原话「这里白雾区域在主角离开之后又会变回去 |
| 65 | **战斗「闪避」的完整反馈只有一套口径（2026-12-21 邮件 uid=274）** | 用户原话「当触发闪避时，应该有明显的闪避字样跳出，并且有闪避音效（可用游戏素材大师生成），另外加一个炫酷的特效 |
| 66 | **慈宁宫开幕唯一真值 / 一次性 / 跳过同收尾（2026-12-21 邮件 uid=275）** | 用户原话「现在要按上面剧本实现完整开幕」「只在首次从御膳房正式进入慈宁宫时播一次」「跳过必须幂等走同一收尾」 |
| 67 | **慈宁宫太监专属半身立绘（2026-12-21 追加：「太监立绘请重新生成。」）** |  |
| 68 | **战斗暴击强化表现只有一套口径（2026-12-21 追加：「另外，战斗时的暴击最好也明显一些。」）** |  |
| 69 | **探索地图框架硬规则（2026-12-30 Phase 0–4 已落地，详见 `docs/EXPLORE-ARCHITECTURE.md` 与计划 `docs/PLAN-EXPLORE-FRAMEWORK.md`）** |  |
| 70 | **切场与读档事务（2027-01-02 审查整改）** | `enterModule` 返回显式 `EnterModuleResult`（busy 不得 fulfilled-no-op），令牌覆盖资源门禁与目标首帧；`restoreSaveFromScene` 串行锁、失败回滚 run 与雾代次，仅成功后写 activeSlot/playClock；`commitStateNow` 返回 boolean 且写成功才清 dirty；保存槽先确认 commit 再写。护栏 `test/review-20270102-transition.test.ts`、`test/review-20270102-persistence.test.ts`。 |
| 71 | **持久化提交结果与失败态（2027-01-02）** | `run-store` 用 `RunCommitResult`（`tryAdoptRunState`/`commitRunState`/`tryResetRunState`）；新游戏先写 run 再清 progress/activeSlot/fog，失败全回滚；战斗胜负/突围撤退结算与探索提交失败均不得更新 `this.run`/显示正常结算卡/假报保存成功，提供失败提示与重试。 |
| 72 | **蒋妃 Boss 原子提交与返场（2027-01-02）** | `withKunningBossVictory` + `applyDrops` 合成同一 nextRun 一次 `saveRunState`；返场 carry 用战后 `this.run`，`initMapState` 有 `carry.run` 时不再用旧 `maps.kunning` 覆盖；已击败不再重复发固定掉落。 |
| 73 | **雾代次 / 资源批次 / 地形帧（2027-01-02）** | 新游戏/成功读档换雾代次，读档失败回滚旧代次；AssetService 必填失败回滚本批新增 cache/anim；FieldGarden 地形默认显式 `__BASE`，可覆盖。 |
| 74 | **键盘/媒体/DataMap/构建护栏（2027-01-02）** | 序章/寝室/金殿/开场 Space/Enter 走 `routeUiAdvanceKey`（`ui-key-guard.ts`）与 vendor 消费标志；video backdrop 错误只降级不调 `onError`；BgmManager fade 按代次清理；DataMap 只允许 `cue*→line*` 且每 trigger 至多一个 play-script，宝箱单一类型化定义+装配断言；Android 缺 APK 必须 finally 回滚；vendor 测试禁 `--passWithNoTests`。 |
| 75 | **黑场胁迫收尾同步幂等还原（2027-01-02 邮件 uid=298）** | `DarkPressureRig.release()/destroy()` 必须同步直接还原小白 x/y/scale/alpha 与周全构图，禁止恢复 tween（会被 prep 的 `killTweensOf(xiaobai)` 杀掉）；每次 `start()` 重捕 base；收尾取消 fx/浮动恢复定时器；`resetState` 先 destroy 再置空角色。护栏 `test/dark-pressure-restore.test.ts`。 |
| 76 | **普通遭遇逐场确定性 seed（2027-01-02 邮件 uid=300/301）** | 慈宁宫/坤宁宫普通遭遇 seed 存 `run.maps.ciningEncounter/kunningEncounter`（`src/battle/core/encounter-seed.ts`）：同 source 战败重打/读档不重掷，胜利清 pending 后下一场换新（含重刷同组巡逻）；坤宁先算 seed 再 `battleCarry()`；预览透传 `this.seed` 不写档。护栏 `test/map-encounter-seed.test.ts`。 |
| 77 | **防御协议预览/意图/名牌同源（2027-01-02 邮件 uid=301）** | `previewPlayerAttack` 与 `applyPartyAction` 共用 `planGuardProtocolSwap`，按换位后守卫算背袭/预计伤害并写 `guardSwappedFrom`（提示「防御协议：由 X 代承」）；换位后按新站位 `planEnemyIntents` 重排；选中名牌/血条切到守卫。护栏 `test/battle-guard-protocol-real.test.ts`。 |

### 关键唯一真值（高频，直接记）

- 设计宽 **720**，相机走 `applyCamera(scene)`；预览不得写档，随机走 `seed`。
- 闪避反馈唯一入口 `src/ui/battle-dodge-fx.ts` + `battle-dodge-plan.ts`：`DODGE_TRIGGER_FRACTION=0.65`、`audio.sfx.battle_dodge`，禁止第二套闪避大字。
- 白雾公共真值 `CINING_FOG.exploredAlpha = 0.40`（规则 41 系 / `docs/CINING-IMPLEMENTATION.md`）。
- 资源先登记 `src/assets/bundles.ts`，只经 `enterModule` / `launchStage` 切换；场景禁 `this.load.*`。
- 剧情台词唯一真值 `src/story/`；任务 `src/story/quests.ts`；角色进度 `RunState`。
- 探索框架：`ExploreScene` + `DataMapScene` + feature 库 + `src/maps/ch01-*` 数据包，契约见 `docs/EXPLORE-ARCHITECTURE.md`。
- 构建两版：发布版 / 金手指版（`pnpm android:release:both`），规则见 `docs/BUILD-EDITIONS.md`。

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

## 5. 已知坑（速查，全文见 docs/RULES-DETAIL.md §5）

- **资源/场景**：设计高度下限 `MIN_DESIGN_HEIGHT=1309`（固定镜头房间登记在 `src/map/rooms/fixed-camera.ts`），不要降回 1100；渲染倍率固定 1；行走 sheet 整张宽度必须 < 4096。
- **场景实例复用**：`scene.restart()` / 再进入是同一对象，生命周期闩用 `src/app/scene-lifecycle.ts` 的 `SceneLifecycle`；Phaser 的 `shutdown()` 不自动调用，收尾用 `events.once(SHUTDOWN)`。
- **地图**：ASCII `o` 必须在 `placements` 有对应道具（否则是空气墙）；已探索迷雾是房间级记忆；地图面板不是雷达。
- **战斗**：判定只在 `src/battle/`；技能/攻击条、闪避、暴击、多怪编制都有唯一真值与护栏。
- **过场 `<video>`** 首帧就绪前必须被不透明层压住；音效按手机外放峰值验收。
- **排版**：台词行首禁则 `isForbiddenLineStart()`；UI 文字用 Label 换行；立绘是屏幕层（`setScrollFactor(0)`）。
- **证据**：取证放 `.evidence/`（gitignored）；文档不把 `.evidence/` 写成链接；仓库只留游戏素材与文档。

完整 39KB 已知坑条文（含实测数字与反例）见 [docs/RULES-DETAIL.md](docs/RULES-DETAIL.md) §5。

## 6. 提交

- 提交信息用 `feat/fix/docs/chore(scope): ...`。
- 一次提交只做一件事；不要混入素材重生成与代码重构。
- 涉及视觉的改动附截图：**文档实际引用的成品图**放 `docs/images/`（跟 md 一起入库）；
  调试/取证截图一律放 `.evidence/docs/screenshots/`（`.evidence/` 已 gitignore，不入库，也不要在文档里当链接提交）。
  仓库里只留游戏素材与文档，验证截图不是素材。
