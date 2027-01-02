# 第一章第五节《养心殿》落地清单

> Status: 已落地 · 2027-01-02。设计与逐句剧本见 [PLAN-YANGXIN-PALACE.md](PLAN-YANGXIN-PALACE.md)。养心殿是第一张直接以 `DataMapScene` 运行正式流程的地图：只增加数据包、注册型能力和资源，没有复制场景类，也没有按地图名写公共分支。

## 1. 已落地范围

- **地图与通行**：40×56 格、96px/格，三路汇聚（中轴御道、东候膳茶廊、西御书海棠曲廊）；8 块 960×672 地形、7 种透明立物、独立战场底图与存档缩略图。全部可走格单连通，35 个矮阻挡逐格对应立物或案台；十箱均可到达，玉院保留 §1.3 外沿一箱。
- **入图与探索**：从坤宁宫东北偏门进入 `ch01Yangxin`，落 `[20,52]` 朝北，开场蒋妃形态稳身并让路；5 名礼遇卫兵、3 名带查验的巡逻眼线。查验正面持续 1400ms 升满，接触后回到偏门夹道安全点，只清查验状态，不清已探、已听与已开箱。中庭前可由西偏门返回坤宁宫，返回后保留形态与进度，不自动折返。
- **十箱固定奖励**：`yx.chest.1..10` 逐箱固定，不另投随机零食。奖励合计识能碎屑 ×7、馒头 ×2、6 类情绪/美德残片各 ×2；任一奖励栏溢出时整箱原子回滚，不标已开。支路旁听、催膳案、御笔海棠匣与漏窗张望均为可选伏笔，不设知识硬锁。
- **六幕演出**：1-A 至 5-B 的实际台词与镜头在 `src/story/ch01-yangxin.ts`、地图编排在 `src/maps/ch01-yangxin/story.ts`。两轮逗弄任选其一（幽怨撒娇/东墙手谕、戒炸鸡汉堡/戒秘制脆皮鸡），随后限时「唤出『解』」；跳过、超时与自然完成共用幂等收尾，过场切战中断重进直接重试交接。郑卿认出此前闯入的刺客，不提前泄露楚公公真身；已确认取消原著「梦域重置」。
- **两镜过场**：`ch01.yangxin` bundle 接入 `video.ch01.yangxin` 与定格 `img.cg.ch01.yangxin`。最终视频为第一镜楚公公变形原 6 秒＋重做后的郑卿反打闭口版 4 秒，720×1280 H.264 Main yuv420p 24fps、240 帧、10.000 秒、无音轨；降级静帧取第一镜 5.81 秒。自然播完、手动跳过、`prefers-reduced-motion` 静帧三条路径均接回郑卿台词并进入精英战，销毁/切场不残留视频或旧回调。制作与任务号见 [ASSET-CREDITS.md](ASSET-CREDITS.md)。
- **精英战与三保险**：`battle.ch01.yangxin.chu` 走既有回合制场景，精英矿工·楚公公（center，260 HP）＋金吾卫（upperRight，48 HP），固定编制、禁援军与蚀变。精英行动满 4 次、其 HP ≤65%、或周全将受致命伤锁 1 HP 极限闪避，任一触发 `extract`；过载判定先于反击，反锯走同一敌招规则但不消费进度/冷却。强制抽离不是战败结算。
- **图鉴与一次性奖励**：命中解锁精英图鉴，强制抽离结算首次赠勇敢结晶 ×1、识能碎屑 ×2；`run.maps.yangxinExtraction.rewarded` 只拦重复发奖，仍保留每场合法消耗、折算与满血；写盘失败重试不重复扣道具或发奖。预告/预览不写档。
- **暮色寝室尾声**：真实 `ch01-dorm` 的 `afterYangxin` / `yangxinDone` 阶段，20 句原稿、床边走位、盖被姿态与节末结束卡。自由活动可存档并保留暮色与已盖被；读档不重播收尾。小白冬灯位与床边/坐姿错开，不受旧黑场收尾影响。
- **检查点**：新增 `yangxin.explore`、`yangxin.after`、`yangxin.done`；旧 `kunning.done` 继续到养心殿探索，进中庭高潮前可正常返回并重进。`yangxin.after` 回寝室抽离后复盘；`yangxin.done` 回节末自由活动。

## 2. 框架与公共契约

- **数据包**：`src/maps/ch01-yangxin/{index,assets,room,garden,enemies,features,story,quests,state}.ts`，状态只在 `run.maps.yangxin`。`stageRequires` 与模块 `requires` 同源；变形前后共用精英正面图，技能条只在战斗包，探索不预载。
- **能力注册**：新增 `story-sequence`（数据驱动台词、选项、timed response、视频/静帧、前后 actor 摆位、跳过与失败恢复；演员/点位/战斗/已见字段全部通过地图显式引用校验）和 `scrutiny-patrol`（可复用巡逻查验；未接接收方时退回安全点）。两者均登记 `FEATURE_CATALOG` / `BUILTIN_FEATURES`，不按 `mapId` / `sceneKey` 分支。
- **宿主注入**：`FeatureStage` 隔离 Node 纯逻辑与 Phaser 表现；`GardenDef.field` 承载立物、天光、花瓣与环境数据，`palace-tristate` 复用坤宁三态白雾；`DataMapScene` 只做通用装配、存读档、转场与调试后门。
- **显式路由**：`ExploreMapDef.battles[]` 指定 `battleId → module`，`exit-gate.destination/payload` 携带返回参数，切场或战斗提交失败可原地重试；`story-sequence` 的 `waitForEnd` 只在收尾持久化成功后执行动作，跳过与自然完成不双触发。
- **发奖与资源**：`ChestDef.fixed` 扩展固定物品/碎片并保持整箱原子性；`tools/check-assets.mjs` 改为用 Vite SSR 读取实际 `BUNDLES`，支持展开、模板字符串和动态映射，不再误报新增资源为孤立文件。资源总表 `src/assets/catalog.gen.json` 已按最终字节更新。
- **视觉与控制**：选项标签支持多行换行且自动增高；只有剧情锁允许时隐藏摇杆，`syncControl` 在启用同步后按 `warping / expelling / extraOverlayOpen` 再次收敛显隐，避免限时选项/过场重现摇杆。新增立绘与演员含真实步帧，减动效使用静态构图。

## 3. 素材与生成记录

- **地图美术**：`assets-src/yangxin/scenery/` 共 4 张实景/底图素材，各生成 1 次成功、0 重吐：`hall`（`imye43lzd779622`）、`architecture`（`imye43lzm37ebbc`）、`props`（`imye43lzr1e30ef`）、`arena`（`imye43lzx4bd124`），模型 `doubao-seedream-5-5-261028`。正式地形与立物由 `tools/compose-yangxin-map.py` 合成，带行列、立物覆盖与原子替换断言；横线为旧脚本画的正殿台阶引导线，已移除，正殿缩到北侧 6 格内，内门收窄为 cols 19–21。
- **精英图**：独目造型 1 张，外加一套八向、头像与四条技能帧（反锯、突锯、重锯、终结技）；终结技清理灰幕后的最终版本 SHA-256 `58472db91b60bd756c3990623dd4fc28702e0618ae805cc9e8b4d672e3fd83ff`。八向与技能条来源/裁切参数见 `assets-src/character/battle/elite-chu-manifest.json`。
- **音频**：原创《精英清除协议》150 BPM、D 小调、64 小节、102.4 秒、48 kHz 立体声 192k，−16.0 LUFS / −4.0 dBTP；四条 Seed-Audio 音效各计费一次：双锯、格挡、伪装爆散、抽离。任务号与编辑器链接已登记在 [ASSET-CREDITS.md](ASSET-CREDITS.md)。
- **过场 CG**：第一镜 `smye52srqb3223f`；第二镜首版 `smye7eiytac6afb`，重做为全程闭口 `smyeh8bz0c6a0ed`（taskId `video-01a2d6ab-d4e9-76ae-bfed-b18a94221de3`，仅成功计费 1 次；第一次 fetch failed 无 taskId 未计费）。新版仅改第二镜，第一镜与降级静帧未重抽；与旧版比较前 6 秒 SSIM 0.9983、PSNR 51 dB（整片重编码造成的压缩差），48 格嘴部抽检全程闭合。成片 SHA-256 `1524b4a12bbfde44f261e8ccccf0524fbbb949125d16f3c78a9a38b00f71696f`。
- **内廷眼线立绘**：由既有太监立绘本地换色/金纹派生，720×900 RGBA，Alpha 与源图一致，不新增模型调用。暮色盖被复用睡床被沿拉伸，不新增人物动作帧。

## 4. 验证记录（2027-01-02）

- `pnpm check`：typecheck 通过；应用 **384 文件 / 4226 用例**通过；vendor 四包 281 / 314 / 429 / 404 通过；资源 566 key / 566 URL 通过（`assets:check` 仅报基线既有未引用 `assets/img/map/ch01/cining/silk-2.webp`）；pass-grid 一致。
- `pnpm build`：579 个模块构建成功。`pnpm explore:template:smoke`（A 模板全流程、B 控制台 0 error）与 `pnpm smoke:lifecycle`（A 读档 CG 续播、B 金殿清理、C 控制台 0 error）通过。
- **正式路线 `live02` / 最终 `final-v2`**：390×844、DPR 2.75、移动触屏上下文，从「5-C 已完成、6-A 待过门」的隔离测试档启动（不写运行期状态、无预览/传送/URL 捷径），点继续→坤宁南入口→偏门→养心殿→穿院避开查验→东墙手谕/戒脆皮鸡/唤出「解」→两镜真实 CG→双敌战→三次触控防御后精英第 4 动以周全 106/148 HP 触发 `pressure` 极限闪避→回到真实寝室→20 句尾声→结束卡→「留在寝室」。五场景序列、五处检查点（含 `yangxin.after` / `yangxin.done`）、0 console error。
- **分支与边界**：剧情四组选项组合、东廊/西廊全部支路、整幕跳过、开场跳过、限时自动推进、CG 自然/跳过/减动效、切入战斗与中断重试均已实机验证；查验退回保留、区域地图、真实存读档、坤宁往返重进不重播、十箱奖励与溢出原子性由运行时实机/单测覆盖；`overload`、致命锁 1 HP、结算写盘失败重试由战斗真浏览器受控状态与纯逻辑测试覆盖（完整正式路线验证的是第 4 次行动这一条保险）。
- 视口已检 360×740@3、390×844@2.75、394×874@3、430×932@3、788×1748@2、1200×648@1；竖屏画布填满，桌面按既有 FIT 居中，触控键在设计框内，0 console error。剧情演出四组、暮色寝室两轮自然/减动效共 20 句、CG 三路径、战斗各视口均另留截图与报告。
- 本轮未启动 Android 模拟器/真机，也未把 staging 中石板纹理试稿提升到正式图；正式素材保持已确认版本。

## 5. 改动文件（按职责）

**新增**

- 数据包：`src/maps/ch01-yangxin/{assets,enemies,features,garden,index,quests,room,scenery.json,state,story}.ts`。
- 通用能力：`src/explore/features/story-sequence/{index,actors,presentation}.ts`、`src/explore/features/enemies/scrutiny.ts`、`src/explore/features/garden/palace.ts`。
- 战斗与剧情：`src/battle/core/extraction.ts`、`src/battle/data/yangxin-battle.ts`、`src/story/{ch01-yangxin,ch01-yangxin-battle,ch01-dorm-yangxin,sequence}.ts`。
- 资源与脚本：`assets-src/yangxin/scenery/{manifest.json,hall,architecture,props,arena}.webp`，`public/assets/img/map/ch01/yangxin/{terrain-0..7,hall,relief,gate,menu,box,screen,window}.webp`、`public/assets/img/core/save_yangxin.webp`、`public/assets/img/battle/ch01/yangxin_court.webp`、`public/assets/img/character/ch01/portrait_scrutiny.webp`；`tools/compose-yangxin-map.py`。音频、精英图、过场视频与静帧已在前述独立提交。
- 护栏：`test/{yangxin-map,yangxin-runtime,yangxin-story,yangxin-routing,battle-yangxin,ch01-dorm-yangxin}.test.ts`。

**修改**

- 存档与流程：`src/app/{modules,progress,scene-keys,main}.ts`、`src/app/save/{schema,restore-plan,save-availability}.ts`、`src/maps/index.ts`、`src/map/core/kunning-guide-plan.ts`、`src/maps/ch01-kunning/quests.ts`、`src/world/kunning-scene-core.ts`、`src/story/kunning-text.ts`、`src/ui/kunning-ending-card.ts`。
- 探索框架：`src/explore/{types,scene-types,data-map-model,data-map-scene,explore-scene,validate-map-def}.ts`、`src/explore/features/{builtin.ts,enemies/field-enemies.ts,puzzles/exit-gate.ts}`、`src/rpg/{chest-open,chest-rewards}.ts`、`src/world/cining-fog.ts`、`src/actors/cining-enemy.ts`。
- 战斗：`src/battle/{types.ts,bgm.ts,core/ai.ts,core/battle.ts,core/preview.ts,data/ch01-kitchen.ts,data/skills.ts}`、`src/scenes/battle-ch01-scene.ts`、`src/audio/bgm-tracks.ts`。
- 寝室与 UI：`src/scenes/ch01-dorm-scene.ts`、`src/world/ch01-dorm-room-view.ts`、`src/story/{ch01-dorm,ch01-flow,ch01-performance,portraits}.ts`、`src/ui/{ch01-modals,story-choice}.ts`。
- 资源与舞台：`src/assets/{bundles,keys,types,catalog.gen.json}`、`src/dev/stage-catalog.ts`。
- 既有护栏更新：`test/{bgm,ch01-flow,dialogue-portrait-registry,explore-architecture,explore-map-packs,explore-registry,explore-ui-shared,field-chests,kunning-guide-plan,kunning-puzzle,kunning-puzzles-wiring,kunning-state,progress,review-20270102-battle}.test.ts`。
- 文档：`docs/EXPLORE-ARCHITECTURE.md`、`docs/ASSET-CREDITS.md`、`docs/PLAN-YANGXIN-PALACE.md`（本文新增，链接见计划）。`docs/ASSET-CREDITS.md` 按素材提交分批追加；`docs/DESIGN-CH01-EXPLORE.md`、`docs/STORY-BIBLE.md`、`docs/INDEX.md` 中原有的未提交改动不并入本节实现提交。
