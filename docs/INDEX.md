# 文档总索引

> 最后整理：2027-01-02 · 基线 **0.1.154（versionCode 155）**。
> 本文件是仓库文档的唯一目录：新增、改名或废弃文档时同步更新这里；`README.md` 与 `AGENTS.md` 只保留入口链接。
> 2027-01-01 起 `AGENTS.md` 瘦身到 65536 字节注入预算内：全文历史版本记录迁到 [RELEASE-HISTORY.md](RELEASE-HISTORY.md)，硬规则与已知坑全文迁到 [RULES-DETAIL.md](RULES-DETAIL.md)（编号不变）。
> 冲突处理：设计文档与源码不一致时，以文中标出的「唯一真值」源码/测试为准，并回头修正文档。

## 状态图例

- **有效**：当前实现/规则说明，改代码时同步维护。
- **契约**：跨模块硬约定，有自动护栏；违反会红。
- **记录**：某时点的验收、评审、优化证据，只追加不回改；结论可能已被后续版本更新。
- **历史**：已完成或已被取代的计划/设计稿，保留用于追溯，不再作为实现依据。

## 1. 先读这些（入口）

| 文档 | 状态 | 说明 |
| --- | --- | --- |
| [AGENTS.md](../AGENTS.md) | 有效 | 当前基线、硬规则速查、验证与提交约定；开工必读（全文见 RULES-DETAIL） |
| [DREAM-MAP-GUIDE.md](DREAM-MAP-GUIDE.md) | 有效 | 新梦境地图设计与开发前必读：一页设计卡、三图实景与可选手法、灰盒和接入步骤、验收清单；可随迭代修订 |
| [README.md](../README.md) | 有效 | 项目概览、当前可玩范围（第一至四节）、命令、已知限制 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 有效 | 分层、场景流、探索框架、资源/音频/舞台预览架构 |
| [RULES-DETAIL.md](RULES-DETAIL.md) | 契约 | 硬规则与已知坑全文（原 `AGENTS.md` §2/§5，编号不变） |
| [RELEASE-HISTORY.md](RELEASE-HISTORY.md) | 记录 | 历史版本与历轮改动记录（原 `AGENTS.md` §0，按时间倒序） |
| [ONBOARDING.md](ONBOARDING.md) | 契约 | 新手引导接入规则与发布前回归清单 |
| [STAGE-PREVIEW.md](STAGE-PREVIEW.md) | 有效 | 舞台目录、URL/控制台后门、预览 HUD、新增场景接入 |
| [RESOURCE-SPEC.md](RESOURCE-SPEC.md) | 有效 | 资源 key / bundle / 预加载规则与资源登记 |
| [RENDER-LAYERS.md](RENDER-LAYERS.md) | 契约 | 原生层与屏幕层 depth、模块归属 |
| [SAVE-SYSTEM.md](SAVE-SYSTEM.md) | 有效 | 存档格式、3 槽 UI、检查点、损坏兜底 |
| [BUILD-EDITIONS.md](BUILD-EDITIONS.md) | 有效 | 金手指版 / 发布版构建、包名、签名、图标与测试入口 |
| [ANDROID.md](ANDROID.md) | 有效 | Android/Cordova 构建、签名、模拟器与真机步骤 |

## 2. 玩法与系统设计（有效 / 契约）

| 文档 | 状态 | 范围 |
| --- | --- | --- |
| [DESIGN-BATTLE.md](DESIGN-BATTLE.md) | 有效 | 战斗规则唯一真值：十一点位四三四、跑条、技能、闪避、暴击、敌方 AI；金殿 / 御膳房 / 慈宁宫 / 坤宁宫（普通 / 突围 / 蒋妃 Boss） |
| [DESIGN-RPG.md](DESIGN-RPG.md) | 有效 | 等级 / 属性 / 物品 / 菜单角色与物品页 |
| [DESIGN-GROWTH.md](DESIGN-GROWTH.md) | 有效 | 碎片 / 掉落 / 技能升级 / 心图 / 识能碎屑 |
| [DESIGN-CH01-EXPLORE.md](DESIGN-CH01-EXPLORE.md) | 有效 | 第一章探索玩法规则（视野、潜行、背刺、跟踪、警觉条与五幕流程） |
| [DESIGN-KITCHEN-MAP.md](DESIGN-KITCHEN-MAP.md) | 有效 | 御膳房 32×64 地图数据、碰撞、躲藏、箱位、视野几何备注；真值 `src/map/rooms/ch01-kitchen.ts` |
| [CINING-MAP-C1.md](CINING-MAP-C1.md) | 有效 | 慈宁宫地图数据（48×72）维护说明；真值 `src/map/rooms/ch01-cining.ts` |
| [DESIGN-DORM-MAP.md](DESIGN-DORM-MAP.md) | 有效 | 寝室 33×54 整图地图比例与零件 |
| [DESIGN-MAP.md](DESIGN-MAP.md) | 历史 | 早期地图系统总设计；房间制/锚点等章节已作废，当前以探索/御膳房/慈宁宫文档为准 |
| [CUE-CONTRACT.md](CUE-CONTRACT.md) | 契约 | 对话 cue 状态型 vs 表现型、跳过契约、暗场与 wake CG 停帧 |
| [DIALOGUE-TYPOGRAPHY.md](DIALOGUE-TYPOGRAPHY.md) | 契约 | 台词分页、行首禁则、孤行控制、数字/英文不可拆、人名不加框 |
| [EXPLORE-ATTACK-REUSE.md](EXPLORE-ATTACK-REUSE.md) | 有效 | 探索攻击锁定/偷袭演出的公共控制器、偷袭按钮特效与机会音效 |
| [EXPLORE-ARCHITECTURE.md](EXPLORE-ARCHITECTURE.md) | 有效 | 探索地图框架现行架构：ExploreScene 基类 + DataMapScene、feature 能力库、地图数据包、run.maps 状态、新增地图/能力流程与架构护栏 |
| [ART-STYLE.md](ART-STYLE.md) | 有效 | 美术风格、UI 主题令牌、美化规范 |
| [AUDIO-BGM.md](AUDIO-BGM.md) | 有效 | BGM 曲目表、场景绑定三态、同曲续播、运行时改绑 |
| [CG-VIDEO-PERFORMANCE.md](CG-VIDEO-PERFORMANCE.md) | 有效 | DOM `<video>` 直显、开场 CG 门禁与性能数据 |
| [APP-ICON.md](APP-ICON.md) | 有效 | 显示名、启动图标、自适应图标与金手指版图标校验 |

## 3. 内容、剧情与素材

| 文档 | 状态 | 说明 |
| --- | --- | --- |
| [STORY-BIBLE.md](STORY-BIBLE.md) | 有效 | 剧情圣经（简版）：世界观、角色、章节梗概 |
| [CH01-KITCHEN-SCRIPT.md](CH01-KITCHEN-SCRIPT.md) | 有效 | 第一章第二节御膳房探索全剧情剧本（五幕台词/演出/边界规则）；真值 `src/story/ch01-kitchen*.ts` |
| [CH01-CINING-PUZZLE-SCRIPT.md](CH01-CINING-PUZZLE-SCRIPT.md) | 有效 | 第一章第三节慈宁宫后续解谜引导台词剧本（G1–G8、西线补救、G4-V，共 76 句；真值 `src/story/ch01-cining-guide.ts`） |
| [PLAN-KUNNING-PALACE.md](PLAN-KUNNING-PALACE.md) | 历史 | 第一章第四节坤宁宫探索与剧本设计方案（已落地；落地清单见 KUNNING-IMPLEMENTATION.md） |
| [ASSET-CREDITS.md](ASSET-CREDITS.md) | 记录 | 所有 AI 素材来源、job、提示词、后期与授权记录（只追加）；新素材必须登记 |
| [ASSET-PIPELINE.md](ASSET-PIPELINE.md) | 有效 | 素材加工流水线与自检（行走 sheet、方向校准、比例、转圈截帧、桥端拉直、配色校准等） |
| [P2-KITCHEN-ASSETS.md](P2-KITCHEN-ASSETS.md) | 历史 | 早期御膳房素材清单 |
| [PLAYTEST-CH01-KITCHEN.md](PLAYTEST-CH01-KITCHEN.md) | 记录 | 御膳房试玩与问题清单（历史时点） |
| [UI-REVIEW-0.1.93.md](UI-REVIEW-0.1.93.md) | 记录 | 0.1.93 界面/操作体验评审（后续 A 系列任务据此立项） |

## 4. 验证记录与专项报告（只读记录）

| 文档 | 说明 |
| --- | --- |
| [M0-ACCEPTANCE.md](M0-ACCEPTANCE.md) | M0 验收记录 |
| [PROLOGUE-ACCEPTANCE.md](PROLOGUE-ACCEPTANCE.md) | 开幕剧情验收 |
| [CH01-ACCEPTANCE.md](CH01-ACCEPTANCE.md) | 第一章验收总记录（寝室 / 御膳房 / 战斗 / UI / 教学 / 邮箱反馈逐条记录） |
| [CINING-ACCEPTANCE.md](CINING-ACCEPTANCE.md) | 慈宁宫验收（C1–C6、0.1.100/101 发版记录） |
| [CINING-IMPLEMENTATION.md](CINING-IMPLEMENTATION.md) | 慈宁宫落地清单、C1–C6 实现说明与邮件 260–291、两宫补景追加记录（只追加） |
| [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) | 慈宁宫视觉复审、桥/机关/锦鲤等美术修正 |
| [KUNNING-IMPLEMENTATION.md](KUNNING-IMPLEMENTATION.md) | 第一章第四节坤宁宫落地清单：地图/状态/谜题/剧本/三场战斗/素材/测试与收尾验收记录 |
| [MAP-ART-REVIEW-2027-01-01.md](MAP-ART-REVIEW-2027-01-01.md) | 2027-01-01 慈宁宫与坤宁宫地图美术审查结论与优化建议（P0/P1/P2） |
| [OPTIMIZATION-2026-12-20.md](OPTIMIZATION-2026-12-20.md) | 2026-12-20 全量代码审查与优化记录（0.1.102） |
| [OPTIMIZATION-2026-12-24.md](OPTIMIZATION-2026-12-24.md) | 2026-12-24 第四轮全量审查与优化记录（0.1.115） |
| [OPTIMIZATION-2027-01-01.md](OPTIMIZATION-2027-01-01.md) | 2027-01-01 全面性能优化轮（六项：静态 Graphics 烘焙/喷水弧/分块白雾/可见性缓存/摇杆贴图/水纹裁剪，0.1.145） |
| [OPTIMIZATION-2027-01-01-REVIEW.md](OPTIMIZATION-2027-01-01-REVIEW.md) | 2027-01-01 代码审查与优化轮（基于 0.1.151：depth 守卫/overhead 显示列表裁剪/雾快路径/攻击键跳帧/生命周期释放/carry 规整等） |
| [OPTIMIZATION-2027-01-02-REVIEW.md](OPTIMIZATION-2027-01-02-REVIEW.md) | 2027-01-02 基于 0.1.152 的全面代码审查与 0.1.153 整改结果：7 项 P1、8 项 P2、假绿整改、谜题门静态/动态拆分与验证边界 |
| [VISUAL-POLISH-2026-12-24.md](VISUAL-POLISH-2026-12-24.md) | 2026-12-24~25 美术·动效·音效精修轮：标题/场景氛围/HUD/演出/战斗反馈/音效 6 个模块的改动、提交与验证记录 |

## 5. 已完成计划（历史归档）

保留原路径供源码/文档引用；不再作为待办清单。

| 文档 | 主题 |
| --- | --- |
| [PLAN-M0.md](PLAN-M0.md) | M0 里程碑计划 |
| [PALACE-SCENE-PLAN.md](PALACE-SCENE-PLAN.md) | 金殿过场计划 |
| [PLAN-BATTLE-11.md](PLAN-BATTLE-11.md) / [PLAN-BATTLE-V3.md](PLAN-BATTLE-V3.md) | 战斗十一点位与 v3 计划 |
| [PLAN-LEVEL-ATTRIBUTE-ITEM.md](PLAN-LEVEL-ATTRIBUTE-ITEM.md) | 等级/属性/物品计划 |
| [PLAN-UI-RPG-MENU.md](PLAN-UI-RPG-MENU.md) | 角色/物品菜单美化计划 |
| [PLAN-UI-0.1.93.md](PLAN-UI-0.1.93.md) | 0.1.93 UI 优化任务拆解 |
| [PLAN-GROWTH.md](PLAN-GROWTH.md) | 养成系统实现计划（已完成验收） |
| [PLAN-CINING-PALACE.md](PLAN-CINING-PALACE.md) | 慈宁宫关卡计划（已交付） |
| [PLAN-EXPLORE-FRAMEWORK.md](PLAN-EXPLORE-FRAMEWORK.md) | 探索地图框架复用重构计划（Phase 0–4 已实施，记录） |

## 6. ADR

| 文档 | 决策 |
| --- | --- |
| [0001-vendor-phaser-mvvm.md](adr/0001-vendor-phaser-mvvm.md) | vendor phaser-mvvm 作为第一方代码 |
| [0002-portrait-device-resolution.md](adr/0002-portrait-device-resolution.md) | 竖屏 720 设计宽与设备渲染倍率 |
| [0003-resource-manager.md](adr/0003-resource-manager.md) | 资源管理器与加载页 |
| [0004-cordova-signing-minsdk.md](adr/0004-cordova-signing-minsdk.md) | Cordova 15 / minSdk 21 / 签名配置 |
| [0005-stage-preview.md](adr/0005-stage-preview.md) | 舞台预览与测试后门 |

## 7. docs/ 之外

| 位置 | 说明 |
| --- | --- |
| [design/ux/interaction-patterns.md](../design/ux/interaction-patterns.md) | 已落地的 UI 交互规则（A01 起按项追加） |
| [design/quick-specs/one-hand-fan-2026-12-15.md](../design/quick-specs/one-hand-fan-2026-12-15.md) | 探索单手扇形操作 quick-spec |
| [drama/交付/已落地剧本-对白与场景.md](../drama/交付/已落地剧本-对白与场景.md) | 历史快照：仅覆盖开幕→寝室→金殿（第一章第一节时点）；御膳房/慈宁宫/坤宁宫以各自剧本文档与 `src/story/` 为准 |
| `drama/剧集/` | 短剧改编分镜/剧本，不参与游戏构建 |
| `docs/audio/` | 音乐候选与音效试听源文件（不直接作为运行时资源） |
| `docs/images/` | 文档引用的成品图（入库）；按主题分目录 |
| `.evidence/` | 调试/取证产物（gitignored，不入库，文档不链接为交付物） |

## 8. 维护约定

1. **唯一真值在源码**：设计规则先改 `src/` 对应纯逻辑与测试，再同步文档；文档中写明真值文件与护栏测试名。
2. **剧本改动**：台词唯一真值在 `src/story/`；同步改 `docs/CH01-KITCHEN-SCRIPT.md`、相关验收记录与测试快照，并全仓 grep 旧句。
3. **素材改动**：登记 [ASSET-CREDITS.md](ASSET-CREDITS.md)，按 [ASSET-PIPELINE.md](ASSET-PIPELINE.md) 自检；运行 `pnpm assets:scan && pnpm check`。
4. **记录类文档只追加**：不重写旧数据；如结论被后续版本推翻，在文首加「已被 … 更新」说明。
5. **状态标注**：文档标题下第一行标注状态与日期；过时计划标「已完成/历史」，不删路径。
6. **链接自检**：提交前检查 `docs/**/*.md`、`README.md`、`AGENTS.md` 的相对链接均指向仓库内实际文件（`.evidence/` 路径不得写成链接）。
7. **AGENTS.md 注入预算 65536 字节**：当前基线只留最新一条；旧版本记录追加到 [RELEASE-HISTORY.md](RELEASE-HISTORY.md)，规则全文追加到 [RULES-DETAIL.md](RULES-DETAIL.md)，速查表只增一行。新增文档必须在本索引登记。
