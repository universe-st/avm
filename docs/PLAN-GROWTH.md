# 实现计划：碎片 / 掉落 / 技能升级 / 心图

> 状态：历史（已完成） · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

> 设计定稿：[DESIGN-GROWTH.md](DESIGN-GROWTH.md)。2026-12-16 用户要求：**落文档后排实现计划；局限于当前已完成剧情；不做学校/小卖部；每个任务交 DeepSeek 子代理执行，完成后向 kuangthree@qq.com 邮件汇报并附截图。**
> 工作方式：每个任务由独立 DeepSeek 子代理实现（主代理不抢活）；主代理复核 diff、跑 `pnpm check`、看截图，验收通过后单独 commit + push，并发邮件汇报（一项一邮件）。子代理不 commit / 不 push。
> 进度（2026-12-16）：任务 1 `530ce16` / 任务 2 `a50ad65` / 任务 3 `2ff8d16` 均已完成、验收、推送并邮件汇报；最终收尾已补 `AGENTS.md` 规则 56 与 `DESIGN-RPG.md` §10。

## 0. 共同约束（每个任务 brief 都要带上）

- 仓库：`/Users/kuangshensheng/codes/assassins-vs-miners`。先读 `AGENTS.md`、`docs/DESIGN-GROWTH.md`、`docs/DESIGN-RPG.md`、`docs/STAGE-PREVIEW.md`。
- **不要** `git commit` / `git push`；不要改 `.dsh/avm-email/state.json`；不要实现学校地图/小卖部。
- 遵守 AGENTS.md 硬规则：预览不写盘；状态唯一真值在 `src/rpg/`；场景不写死数值；UI 不写死颜色/资源 key；改 UI 必须 390×844 真机尺寸截图。
- 跑 `pnpm check`（typecheck + vitest + assets:check + assets:pass）；有视觉改动必须起 dev server（主代理已在 5173 起好；若没起，`pnpm dev -- --port 5173`）用真 Chromium 截图；截图放 `.evidence/growth/<task>/`（gitignored，不入库）。
- 截图脚本参考 `.evidence/scripts/verify-dorm-zheng-range-2026-12-16.mjs`：`playwright-core` 从 `~/.dsh/profiles/desktop/node_modules/playwright-core/index.mjs` 加载，Chromium 从 `~/Library/Caches/ms-playwright/chromium-*` 找；390×844、`isMobile:true, hasTouch:true`；收集 console error 必须为 0。
- 交付报告写清：改了什么 / 文件清单 / 跑过的命令与真实结果 / 截图绝对路径 / 判断与遗留。
- 存档兼容：`RUN_VERSION` 保持 1；旧档缺新字段补默认；预览 (`preview:true` / 舞台预览) 不写 localStorage。

## 任务 1 — 碎片数据层 + 技能升级（含菜单「技能」页）

**DeepSeek 子代理执行。**

目标：把情绪/品格碎片、技能升级作为纯逻辑与存档数据落地，并接通菜单「技能」页；普通攻击/战斗可吃到技能等级威力加成。

改动范围：
- 新建 `src/rpg/fragments.ts`：7 情绪 × 4 档、7 品格 × 4 档、中文名（`XX的XX`）、内部 id（`emo.<key>.<tier>` / `virtue.<key>.<tier>`）、折算值 1/5/25/100、3:1 合成规则（含 `mergeFragments` 纯归约）、库存增减/查询辅助。
- 新建 `src/rpg/skills-upgrade.ts`：技能情绪标签（解离突刺 = 欢欣/愤怒/宁静）、等级上限 5、升级消耗（每个情绪标签各 1 枚对应档位：残片/结晶/凝珠/瑰宝）、`skillPowerMultiplier(level)=1+0.1×(level−1)`、`canUpgradeSkill` / `upgradeSkill` 纯归约。
- 修改 `src/rpg/run-state.ts`：`RunStateV1` 加 `fragments`、`money`；`CharacterStateV1` 加 `skillLevels`；`normalizeRunState` 对旧档补默认；`starterRun` 初始化；预览数据 `previewRun()` 带演示用情绪碎片（欢欣/愤怒/宁静 各档一些，够升 Lv.2）；提供 `statsForRun`（此任务暂等于等级基础，留好心图接入口）等。
- 修改 `src/battle/data/skills.ts`：技能定义带 `emotions?: readonly string[]`（解离突刺 = joy/angry/calm）。
- 修改 `src/battle/types.ts` / `src/battle/core/battle.ts` / `src/battle/data/party.ts`：从 RunState 带出 `skillLevels` 到战斗单位；玩家技能伤害用 `skillPowerMultiplier(level)` 乘 `skill.power`；不得改敌人技能伤害；不得改现有平衡常数。
- 菜单：`src/ui/rpg-menu.ts` / `rpg-menu-model.ts` / `game-menu.ts` 顶部页签扩为 `角色 / 技能 / 物品`（任务 3 再加「心图」）；技能页列出当前角色的技能、Lv、情绪标签、升级消耗（逐情绪「持有/需要」）、升级按钮与不可升级原因；升级后写回 RunState（探索/准备阶段），预览不写盘；战斗/金殿菜单只读。
- 单测：`test/rpg-fragments.test.ts`、`test/rpg-skill-upgrade.test.ts`，更新 `test/rpg-run-state.test.ts` 等；覆盖命名/id/合成/旧档兼容/升级消耗与上限/威力倍率。
- 截图（`.evidence/growth/task1/`）：390×844 菜单技能页（升级前）、升级解离突刺到 Lv.2 后（残片被扣、显示 Lv.2）、console 0 error。

验收：
- `pnpm check` 全绿。
- 旧档读取不崩、预览不写盘。
- 技能页可见、可升；解离突刺 Lv.2 后战斗伤害乘 1.1（单测）。
- 报告 + 截图路径；主代理复核后 commit/push 并发邮件。

## 任务 2 — 掉落（战斗胜利结算 + 背刺地面主动拾取 + 结算晶片/零钱）

**DeepSeek 子代理执行（依赖任务 1）。**

目标：按 `DESIGN-GROWTH.md` §4 落地掉落与兑换。

改动范围：
- 新建 `src/rpg/drops.ts`：按敌人 codexId 的掉落表（cook→宁静残片、helper→欢欣残片、eunuch→愤怒残片、guard→忧虑残片、shade→悲伤残片、miner.clear-unit→勤奋结晶+2 晶片；所有幻影共掉结算晶片 ×1）；`dropsForEnemy(codexId)` / `dropsForEncounter(enemies)` / `applyDrops(run, drops)` 纯函数。
- 修改 `src/rpg/items.ts`：新增物品 `chip`（梦域结算晶片，可兑换）；在物品页详情加「兑换」动作，1 晶片 = 5 零钱，可一次兑换全部；RunState 的 `money` 累计并在物品/角色页显示（不实现小卖部）。
- 修改 `src/scenes/battle-ch01-scene.ts`：胜利结算 `settleBattleOnce(true)` 按场上+援军敌人汇总掉落并入包（预览不写盘但可展示演示掉落）；`settlementReport` / `battle-victory-view.ts` / `battle-ch01-modals.ts` 在胜利结算面板显示掉落清单（名称 × 数量）。战败无掉落。
- 修改 `src/scenes/ch01-kitchen-scene.ts`：背刺成功（`finish()` 的 stealth 分支）按目标 `battleKind` 生成同款掉落数据，在敌人消失处生成地面掉落物；**主动拾取**（走近出现交互提示，按交互键/交互按钮拾取，拾取后入包并移除地面物）；不给经验；不得破坏既有背刺后 10 秒伪装、`clearedEnemies`、失败重开复位等逻辑。拾取交互复用现有交互提示/金手风格，触屏可用。
- 单测：`test/rpg-drops.test.ts`（掉落表/汇总/入包/兑换/旧档）、`test/ch01-kitchen-backstab-drops.test.ts`（源码级或纯逻辑：stealth 分支生成掉落、无经验、主动拾取）、胜利结算掉落测试。
- 截图（`.evidence/growth/task2/`）：战斗胜利结算面板显示掉落；御膳房背刺后地面掉落 + 拾取前后背包/提示；物品页兑换结算晶片前后零钱显示；console 0 error。

验收：
- `pnpm check` 全绿。
- 战斗胜利掉落进背包并在结算可见；背刺掉落与胜利同表、需主动拾取、无经验；兑换正确；预览不写盘。
- 报告 + 截图路径；主代理复核后 commit/push 并发邮件。

## 任务 3 — 心图（数据层 + 菜单「心图」页 + 属性/技能接入）

**DeepSeek 子代理执行（依赖任务 1；与任务 2 串行）。**

目标：按 `DESIGN-GROWTH.md` §6 落地心图。

改动范围：
- 新建 `src/rpg/heart-map.ts`：7 分支 × 4 节点（节点 id `heart.<virtue>.<tier>`；前置=同分支前一节点；消耗=对应品格碎片该档位 ×1；加成按 §6.1 表）；`canUnlockHeartNode` / `unlockHeartNode` 纯归约；`heartStatsBonus(nodes)`；`heartGrantedSkills(nodes)`；检验全部 28 节点可点满。
- 运行 `src/rpg/run-state.ts`：`CharacterStateV1.heartNodes` 规范化；`statsForRun(run, character)` = `statsForLevel` + 心图加成；`maxHpForCharacter`；`settleBattle` 用有效最大生命；解锁生命节点时当前生命同步 +增量；技能列表含心图技能；预览 `previewRun()` 带演示用品格碎片（7 种 × 各档足够点亮若干节点）供截图/手工验收（不写盘）。
- `src/battle/data/skills.ts` + 战斗：新增 `player.pofu`「破釜突刺」（power 1.25 / willCost 2 / positional / backstabMultiplier 1.5 / backstabDefensePierce 0.5 / postHitMove near-target / hit single-front），由「勇敢·瑰宝」节点解锁；复用解离突刺帧动画；出现在战斗技能窗且可用。
- 所有玩家属性取数改走 `statsForRun`：`battle/data/party.ts`、`ui/rpg-menu-model.ts`（属性卡/摘要）、战斗结算回血/上限（`battle-ch01-scene.ts` 的 `settlementReport` 等）、`run-state.ts` 内部。不得漏改导致当前生命超过上限。
- 菜单：`rpg-menu.ts` / `rpg-menu-model.ts` / `game-menu.ts` 顶部页签扩为 `角色 / 技能 / 心图 / 物品`；心图页显示 7 条分支、4 节点状态（未解锁/可点亮/已点亮）、消耗与持有、加成说明、当前总加成；点击可点亮并即时刷新角色页属性；预览不写盘、战斗/金殿只读。技能页须显示心图解禁的「破釜突刺」。
- 单测：`test/rpg-heart-map.test.ts`（节点/前置/消耗/加成/可点满/技能解禁/生命当前值同步/存档兼容/预览）；更新受影响的 `rpg-run-state` / `rpg-menu-model` 测试。
- 截图（`.evidence/growth/task3/`）：心图页（点亮前）、点亮若干节点后（节点变已点亮、碎片扣减）、角色页属性增长；可选：战斗技能窗出现「破釜突刺」；console 0 error。

验收：
- `pnpm check` 全绿。
- 心图可点、属性进战斗、破釜突刺可解锁可用；当前剧情不掉品格碎片（符合拍板）；预览可演示；旧档不崩。
- 报告 + 截图路径；主代理复核后 commit/push 并发邮件。

## 最终收尾（主代理）

- 复核三个任务的 diff 与截图，逐项 `pnpm check`，确保没有临时调试后门进入仓库。
- 更新 `AGENTS.md` / `docs/DESIGN-RPG.md` 的硬规则与索引（碎片/心图/掉落口径）。
- 最终用户汇报：改了什么 / 文件 / 命令与真实结果 / 待拍板事项。
