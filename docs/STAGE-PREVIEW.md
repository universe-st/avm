# 舞台预览与测试后门

> 状态：v1.12（2027-01-01 文档整理：与 0.1.152 的舞台目录对齐；金殿/御膳房/慈宁宫/坤宁宫（普通·突围·蒋妃 Boss）战斗、四张探索图、开场 CG、金手指版测试入口与构建期摇树说明）。唯一真值仍是 `src/dev/stage-catalog.ts`。
> 适用：Web、Android（Cordova）、自动化测试、人工验收
> 唯一真值：`src/dev/stage-catalog.ts`
> 相关 ADR：[0005-stage-preview.md](adr/0005-stage-preview.md)

## 0. 一句话

**每个可玩场景、CG、战斗都登记一个稳定 ID；测试时用 `?stage=<id>`、`__AVM__.stages.go('<id>')` 或舞台 HUD 目录单独打开，不必从标题一路点过去。**

正常玩家流程（Boot → 标题 → 开幕 → 后续章节）完全不受影响；这些入口只在显式调用时出现。

---

## 1. 目的与非目标

### 1.1 目的

1. **能单点**：任意场景/CG/战斗不依赖前置剧情、存档或标题流程，能独立进入。
2. **能复现**：同一 `seed + params` 得到同一开局/同一画面，便于截图对比与回归。
3. **能验收**：产品/美术/QA 不用记操作路径，改 URL 或点 HUD 目录即可。
4. **能扩展**：后续新增章节、Boss 战、CG 时，接入步骤固定，测试会强制登记。
5. **不绕过资源规则**：预览走 `loadSceneResources()`（等于 `AssetService.ensure()` + 强制加载页 + 目标 `create` 后回收），不会在场景里出现 `this.load`。

### 1.2 非目标

- 不做玩家可见的「关卡选择」「CG 鉴赏」「战斗回放」产品功能。
- 不做存档编辑器、GM 数值面板、热重载、联网控制台。
- 不替代正式章节流程；预览只是旁路。
- 不在预览模式里写存档、成就、进度或分析埋点。

---

## 2. 三类舞台

| kind | 是什么 | 宿主场景 | 当前例子 | 登记内容 |
| --- | --- | --- | --- | --- |
| `scene` | 真正的 Phaser 场景 | 场景自身 | `scene.title`、`scene.prologue`、`scene.placeholder` | `sceneKey`、`requires` |
| `cg` | 一张 CG 或一组 CG 帧 | 通用 `cg-stage` | `cg.prologue.disaster`、`cg.prologue.sequence` | `frames[]`、`requires` |
| `battle` | 战斗场景 | 战斗场景自身 | `battle.sandbox`（契约沙盒，不是玩法） | `sceneKey`、`requires`、`options` |

CG 不需要为预览单独写场景：在目录里登记 `key + caption + holdMs`，通用查看器负责全屏展示和翻页。

---

## 3. 代码结构

| 文件 | 职责 |
| --- | --- |
| `src/dev/stage-types.ts` | 舞台类型、ID 规则、`StageLaunchContext`、seed/params 辅助函数 |
| `src/dev/stage-catalog.ts` | **唯一真值**：所有舞台条目、查找、排序、结构校验 |
| `src/dev/stage-query.ts` | `?stage=` 解析与 URL 生成（纯函数） |
| `src/dev/stage-runner.ts` | 唯一启动入口 `launchStage()`、控制台 API、退出/重开 |
| `src/dev/stage-hud.ts` | 预览 HUD（DOM），目录、筛选、重开、返回标题 |
| `src/dev/random.ts` | 确定性随机 `mulberry32` / `hashSeed` / `randomInt` |
| `src/app/scene-keys.ts` | 场景 key 白名单；新增内容场景必须登记 |
| `src/scenes/cg-stage-scene.ts` | 通用 CG 查看器 |
| `src/scenes/battle-sandbox-scene.ts` | 战斗舞台契约自检页（非玩法） |
| `test/stage-catalog.test.ts` | 目录结构、模块同步、内容场景覆盖 |
| `test/stage-query.test.ts` | URL 解析/生成/回环 |
| `test/stage-context.test.ts` | 上下文、参数、确定性随机 |

依赖方向：`stage-query` / `stage-types` / `stage-catalog` 都是无 Phaser 的纯模块；`stage-runner` / `stage-hud` / 场景才碰 Phaser 和 DOM。新增逻辑优先放进纯模块并补单测。

---

## 4. ID 规则

### 4.1 语法

```text
<kind>.<segment>[.<segment>...]
kind      = scene | cg | battle
segment   = [a-z0-9][a-z0-9-]*
```

- 全小写 ASCII；用点分层；段内可用连字符。
- 禁止：空格、中文、下划线、大写、把 kind 写在中间。
- 正则见 `STAGE_ID_PATTERN`；URL 解析会先 `trim + toLowerCase`，但目录登记必须写规范形式。

### 4.2 命名建议

| 类型 | 建议 | 例 |
| --- | --- | --- |
| 场景 | `scene.<流程阶段>.<可选子场景>` | `scene.title`、`scene.prologue`、`scene.ch01.school` |
| CG | `cg.<过场/章节>.<名字>` | `cg.prologue.disaster`、`cg.ch01.crown-hall` |
| 战斗 | `battle.<章节>.<遭遇>` | `battle.ch01.tutorial`、`battle.v3.ice-prison-boss` |

- **ID 是验收契约**：截图、视频、缺陷单、自动化都在用它。上线后不要改名；必须改名时保留 `aliases: ['旧.id']`，旧 URL 继续可用。
- 一个 ID 只对应一种内容；不要复用给重制版（新建 ID）。
- 目录 `title` 给人和 HUD 看，尽量不剧透；`description` 可写技术说明。

---

## 5. 三个后门入口

### 5.1 URL：`?stage=<id>`

最常用。Boot 在字体就绪后解析；有合法 `stage` 就跳过标题，直接进舞台。

```text
http://localhost:5173/?stage=scene.prologue
http://localhost:5173/?stage=cg.prologue.disaster&hud=0
http://localhost:5173/?stage=cg.prologue.sequence&frame=3
http://localhost:5173/?stage=battle.sandbox&seed=7&enemies=miner.mask,miner.core&turns=10
```

| 参数 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `stage` | stage id | — | 必填；不合法则停在标题并提示 |
| `seed` | uint32 整数 | `1` | 确定性种子；负数按 `>>> 0` 归一 |
| `skip` | `1/true/yes/on` | `false` | 请求跳过可跳过的演出；各舞台自行决定是否支持 |
| `frame` | ≥0 整数 | `0` | CG 起始帧（0 起）；其他类型原样传入 |
| `hud` | `0/false/no/off` | `true` | 是否显示预览 HUD；截图验收传 `hud=0` |
| 其他 | 字符串 | — | 原样进入 `context.params`，战斗可用 `enemies`、`turns` 等 |

行为：

- 资源由 `loadSceneResources(entry.requires)` 加载：加载页总是显示（最短 420ms），文案为「预览 · <标题>」；目标场景 `create` 后释放不属于它的 bundle。
- 未知 ID / 非 ready / 资源失败：回到标题，并在底部显示错误提示（截图见 §10）。
- `?stage=` 不会修改存档；当前也没有存档系统，但规则从现在生效。
- Cordova 安装包没有地址栏：用 HUD 目录或 `chrome://inspect` 的控制台；见 §5.2。

### 5.2 控制台：`__AVM__.stages`

`window.__AVM__` 在 `new Phaser.Game` 后立即挂载，不等标题。

```js
__AVM__.stages.list()                     // 全部舞台摘要
__AVM__.stages.list(false)                // 只看 ready
__AVM__.stages.get('scene.prologue')      // 查一个
__AVM__.stages.current()                  // { stage, context } 或 null
await __AVM__.stages.go('cg.prologue.disaster')
await __AVM__.stages.go('battle.sandbox', { seed: 7, params: { enemies: 'miner.mask' } })
await __AVM__.stages.restart()
await __AVM__.stages.title()              // 退出预览，回正常标题流程
__AVM__.stages.url('cg.prologue.disaster', { hud: false })
__AVM__.stages.hud(false)                 // 隐藏/显示 HUD；返回实际状态
```

注意：

- `go()` 只切场景，**不会改地址栏**；要分享/复现请用 `url()` 生成链接再刷新。
- `go()` 返回 `StageSummary`，`current().context` 里有真实 seed/params/origin。
- 控制台 API 在正式包里也存在（原因见 §11）。

Android 真机：

```text
chrome://inspect → 选中 WebView → Console
__AVM__.stages.go('scene.prologue')
```

### 5.3 代码：`launchStage()`

自动化脚本、自定义调试场景、未来的 QA 工具都调用它：

```ts
import { launchStage, exitStagePreview } from './dev/stage-runner';

await launchStage(game, 'battle.ch01.tutorial', {
  seed: 42,
  skip: true,
  params: { enemies: 'miner.mask,miner.core', turns: 20 },
  origin: 'code',
});
```

- **不要**在预览路径里直接 `scene.start(key)`：会绕过资源门禁、HUD、`active` 记录和退出清理。
- 正常玩家流程仍用 `enterModule(from, id)`；两者职责不同。
- 启动器会先 `await loadSceneResources(...)`，再停掉所有内容场景（保留 loader），最后 `scene.start` 并在目标 `create` 后回收旧 bundle；这是唯一用全局场景管理做「显式跳转」的地方。
- 舞台内部推进（例如 prologue → ch01Dorm）退出预览时，HUD 会自动消失；这是预期行为。

### 5.4 预览 HUD

满足以下任一条件时出现：

- URL 带合法 `stage` 且 `hud` 未关闭；
- 控制台 `go()` / `hud(true)`；
- HUD 目录里点选。

操作：

| 控件 | 行为 |
| --- | --- |
| 顶部胶囊（`STAGE <id>`） | 打开/关闭舞台目录 |
| 目录 | 按 全部/场景/CG/战斗 筛选，可按 id/标题/tag 搜索，点条目直接启动 |
| 重开 | 用当前 seed/params 重新进入；场景内部随机重置 |
| 标题 | 结束预览，回正常标题 |
| × | 隐藏 HUD，只留右上角小圆点 |
| `Alt+Shift+D` | 隐藏/显示 HUD |
| `Esc` | 关闭目录面板（不会触发场景返回） |

HUD 是**调试 DOM**，不占设计空间、不抢游戏输入焦点；根容器 `pointer-events: none`，只有胶囊/面板接收点击。浏览器截图里会拍到它；需要干净截图时加 `&hud=0`。

![舞台目录 HUD](images/stage-preview-directory-390x844.png)

---

## 6. 预览舞台契约

### 6.1 注入的上下文

```ts
interface StageLaunchContext {
  stageId: string;
  kind: 'scene' | 'cg' | 'battle';
  preview: true;          // 恒为 true
  seed: number;           // 默认 1，uint32
  skip: boolean;
  frame: number;          // CG 已按帧数钳制
  params: Readonly<Record<string, string>>;
  origin: 'url' | 'console' | 'hud' | 'code';
  startedAt: number;
}
```

场景通过 `init(data)` 接收；正常流程不会传这个对象，所以 `init` 必须容忍 `undefined`。

```ts
init(data: unknown): void {
  const context = isStageLaunchContext(data)
    ? data
    : createStageContext({ id: 'scene.prologue', kind: 'scene' }, { origin: 'code' });
  this.preview = context.preview;
}
```

### 6.2 必须遵守

1. **预览不写存档/进度/成就**。有存档系统后，所有写入口先判断 `context.preview`。
2. **随机必须确定性**。用 `context.seed` + `mulberry32` / `hashSeed`；同一 seed + params 的开局、抽卡顺序、敌人行动顺序一致。不要在预览可达逻辑里直接 `Math.random()`。
3. **资源只在 bundle 里**。场景里出现 `this.load` 即违反 AGENTS 硬规则；预览也不破例。
4. **不依赖标题/前情**。不能要求玩家先点过「开始游戏」、先有存档、先看完过场。
5. **能退出**。`onBack()` 或界面按钮至少有一条回标题的路；战斗不需要先打赢才能退出。
6. **不自己解析 `?stage=`**。所有入口统一走 `launchStage`；场景只读注入的 context。
7. **`skip` 是可选承诺**。支持就跳过淡入/演出；不支持可以忽略，但要在 `description` 或章节里说明。
8. **`params` 是开放扩展**。用 `stageParam` / `stageIntParam` / `stageBoolParam` 读取，非法值回退默认，不要让场景崩溃。
9. **标题不剧透**。目录会随包分发；`title` 用人话，具体剧情放场景内。

### 6.3 舞台内部跳转

预览场景内部仍可以正常走 `enterModule`（例如 CG 查看器点「返回标题」、prologue 播完去 ch01Dorm）。一旦宿主场景 shutdown，HUD 会在下一 tick 自动卸载并把 `current()` 置空——预览结束，不会有「HUD 还停在上一幕」的假状态。

---

## 7. 新增一个场景

以 `scene.ch01.school` 为例：

1. `src/app/scene-keys.ts`
   ```ts
   export const SCENE_KEYS = { ..., ch01School: 'ch01-school' } as const;
   export const CONTENT_SCENE_KEYS = [..., SCENE_KEYS.ch01School];
   ```
2. `src/main.ts` 场景列表加入 `Ch01SchoolScene`。
3. `src/dev/stage-catalog.ts` 登记：
   ```ts
   {
     id: 'scene.ch01.school',
     kind: 'scene',
     sceneKey: SCENE_KEYS.ch01School,
     title: '第一章 · 群英高中',
     status: 'ready',
     requires: ['ui', 'ch.01'],
     description: '第一章现实线场景。',
   }
   ```
4. 场景里 `init(data)` 读 context；`requires` 与实际资源一致；禁止 `this.load`。
5. 跑 `pnpm check`：目录单测会检查「每个 `MODULES` 场景都有同 gate 的舞台条目」「每个内容 scene key 都至少有一个入口」。
6. 验收：
   ```text
   /?stage=scene.ch01.school
   ```

**只加场景、不登记目录 = `pnpm check` 失败**（`stage-catalog.test.ts` 的内容场景覆盖/模块同步）。

---

## 8. 新增一张 CG / 一段 CG

1. 在 `src/assets/bundles.ts` 登记 image key，跑 `pnpm assets:scan && pnpm assets:check`。
2. 在目录里登记：
   ```ts
   {
     id: 'cg.ch01.crown-hall',
     kind: 'cg',
     title: 'CG · 金殿',
     status: 'ready',
     requires: ['cutscene.ch01'],
     frames: [
       { key: 'img.cg.ch01.crown_hall', caption: '金殿', holdMs: 2400 },
     ],
   }
   ```
   一组连续 CG 用一个条目的多帧；验收可 `&frame=2` 直接看第 3 张。
3. 不需要新场景；`CgStageScene` 自动显示，素材共用封面裁切与底部说明。
4. 验收：
   ```text
   /?stage=cg.ch01.crown-hall&hud=0
   /?stage=cg.ch01.sequence&frame=2&hud=0
   ```

CG 构图要求见 `docs/ART-STYLE.md`：主体放中心 4:5 安全区；查看器会 cover 裁切，底部 20% 会压说明面板。

---

## 9. 新增一场战斗

战斗是三类里契约最重的：不仅要「打开」，还要能验收关键局面。

### 9.1 必做

1. 场景 + `scene-keys.ts` + `main.ts`。
2. 目录条目：
   ```ts
   {
     id: 'battle.ch01.tutorial',
     kind: 'battle',
     sceneKey: SCENE_KEYS.battleCh01,
     title: '战斗 · 教学',
     status: 'ready',
     requires: ['battle.common', 'battle.ch01.tutorial'],
     options: [
       { name: 'seed', description: '确定性种子', example: '42' },
       { name: 'enemies', description: '敌人 id，逗号分隔', example: 'miner.mask' },
       { name: 'phase', description: '开场/中局/胜利验收快照', example: 'victory' },
     ],
   }
   ```
3. `init(data)` 接收 `seed` / `params`；同一输入同一开局。
4. 预览不写存档；退出不需要胜利。
5. 资源只走 bundle。

### 9.2 状态快照约定（接入战斗时落地）

为了让「战斗单独显示」不仅是开场画面，战斗场景应支持以下 `params.phase`（或等价命名，写进自己的 `options`）：

| phase | 期望画面 | 验收用途 |
| --- | --- | --- |
| `opening` | 敌方登场、先手/站位 | 首帧构图、UI 层级 |
| `mid` | 若干回合后，双方有状态/伤害数字 | HUD、技能、数值可读性 |
| `victory` | 结算面板/掉落 | 结算流程、按钮焦点 |
| `defeat` | 失败面板 | 失败流程、返回 |
| `boss`（可选） | Boss 二阶段/机制 | 专项验收 |

未实现对应 phase 时，退回 `opening` 并在控制台 warning；不要白屏。

### 9.3 当前状态（战斗 v3.1）

真实战斗已接入：`battle.ch01.first`（金殿剧情战，1 怪）与 `battle.ch01.kitchen`（御膳房双怪）。两者共用场景 `battle-ch01`，但模块/资源闭包不同（`battleCh01` vs `battleKitchen`）。另有多怪沙盒 `battle.sandbox.multi`（厨房舞台、3 只厨系幻影、随机点位），只用于验收。

- phase：`opening | mid | victory | defeat`；金殿的 `victory` 会回退 `mid` 并 warning（那场不能赢）。
- `facing=up|upRight|right|downRight|down|downLeft|left|upLeft`：覆盖**第一只怪物**的初始朝向（双怪/沙盒也只改第一只），用来逐个验收八向图。**请和 `skip=1` 一起用**：`phase=mid` 会模拟回合，怪物可能已经转向，看到的就不是你指定的朝向。
- `skip=1`：跳过开场卡，直接进玩家回合（`/battle.ch01.kitchen&skip=1`）。
- `chase=1`（2026-12-12 邮件 uid=257）：把这场标成「被追击进入」——战斗曲换成《梁上君子 · 追击》，
  `__avmBattle().chase` 为 `true`、`__avmBgm.snapshot().currentId` 为 `ch01KitchenChase`。
  不传 = 普通遭遇战（《刺王杀驾》、`currentId=ch01Battle`）。判定真值仍在御膳房的
  `resolveEngagement()` / `enemy.caught`，这个旋钮只用于验收 BGM 入口 cue。
- DEV 后门：`__avmBattle()` 返回 `{phase, activeId, party, enemies, intents, pendingMove, knownEnemies, order, gauges, selectedTargetId, playerHp, enemyHp, slot, facing, intent, log}`；点一下前后各读一次，直接断言 seq/enemyActions/HP/目标/落点的变化，不靠截图猜。
- 行动表 rail 的 y **跟着页眉实测底边**（2026-12-05 邮件 uid=237）：页眉是 Compose 排的，UI 根会把设备安全区（刘海/状态栏）写成自己的 padding，页眉整块下移；rail 是原生层。场景在 HUD 挂载后量页眉底边 → `planBattleLayout({ headerBottom })`（见 `src/battle/layout.ts`），验收脚本 `.evidence/scripts/verify-mail-237-battle-hud-2026-12-05.mjs`：
  `BASE_URL=http://127.0.0.1:5173 INSET_TOP=47 node .evidence/scripts/verify-mail-237-battle-hud-2026-12-05.mjs probe`（`INSET_TOP` 模拟刘海机；断言地点行块与行动表行 bbox 不相交）。
- v3.1/v3.2 战场只画角色/行动表 chip/伤害数字/技能动画；**不画常驻名牌、HP、点位圈、朝向/背袭、目标白圈**；**当前选中敌人脚下有闪烁绿圈、头顶有名字/血条（受击下降动画）**；玩家受击临时头顶血条；十一点位四三四按等距六边形网格布置；御膳房纯地面无墙；其他地面圈只在普通移动/落点选择出现。属性/闪避只在「小白」图鉴。
- 攻击先弹技能窗（一个技能也弹）；未知怪不显示预计伤害，已知怪才显示；非背袭命中进入落点选择（移动键「留在原地」）。
- 规则真值：`docs/DESIGN-BATTLE.md`；单测 `test/battle-*.test.ts`（含 `battle-pending`、`battle-codex`）。

`battle.sandbox` 仍保留为**契约自检页**（seed/敌人列表/回合数/资源门禁/返回标题），不是战斗玩法；`battle.sandbox.multi` 才是战斗玩法沙盒。

![战斗沙盒](images/stage-preview-battle-390x844.png)

---

## 10. 验收清单与示例

### 10.1 当前目录

| id | 类型 | 说明 |
| --- | --- | --- |
| `scene.title` | 场景 | 标题界面 |
| `scene.prologue` | 场景 | 完整开幕 |
| `scene.ch01.open` | 场景 | 第一章开场动画（12.8s 竖屏 CG，播完或跳过进寝室） |
| `scene.placeholder` | 场景 | 序章占位页（仅预览；正常流程不再进入） |
| `scene.ch01.dorm` | 场景 | 第一章 · 第一节 寝室；phase=opening/explore/after/dark/naming/complete，debug=1 显示碰撞（`dark` 从战后黑场胁迫那一拍开始；`naming` 从「行吧。不过，你得答应我三个条件。」开始，含光雾运算与定名） |
| `scene.ch01.kitchen` | 场景 | 第一章 · 第二节 御膳房；phase=intro/explore/gate/hide/haystack/follow/flight/expelled/done/fail；`spot=kitchen\|backstab\|hay\|gate` 定位；`alert=0..100` 直接设警觉度（验 HUD / 驱逐）；`chasers=N` 让前 N 只怪直接进入追击（验追击 / 召唤 / 编制）；`debug=1` 显示碰撞格/巡逻/触发区。`__avmKitchen()` 读探索状态快照 |
| `scene.ch01.cining` | 场景 | 第一章 · 皇城首区 慈宁宫（2026-12-19）：48×72 露天宫苑、96 设计像素一格；南夹道落点（2026-12-20 邮件 uid=266 起为南端通御膳房门洞 `[24,70]`，站在门口可交互「返回御膳房」）、断桥池、西花院/东石院双线、四狮北庭、北出口。白雾三态（未访问乳白 / 走过浅雾 / 当前清楚）与视野同源，墙段整格补齐；地图面板只透探索过的格。**2026-12-21 邮件 uid=275**：正式流程首次从御膳房传膳门白闪进入时播放 28 句/拍慈宁宫开幕（老麦形象→太监走过→拍背→惊叹号转身→对话→变回原样刺击→变太监→最后一句；同日用户拍板润色：旁白统一第二人称「你」、修订台词并新增 1 句内心独白），播完/跳过后进入原有自由探索；已看过不重播。`phase=explore`（默认，原有自由探索）或 `phase=opening`（反复预览开幕，预览不写盘、不要求 openingSeen）；`spot=entrance\|junction\|pool\|west\|east\|court\|north\|exit\|kitchenReturn` 为验收落点；`debug=1` 画碰撞格。`__avmCining()` 读状态快照（含 `opening` 字段：active/finished/seen/stage/actor/npc/bubble/dialogueVisible/lineIndex/speaker/text/portraitKey/log/cues） |
| `battle.ch01.first` | 战斗 | 第一章剧情战 v3.3（11 点位四三四/行动表 64）；phase=opening/mid/defeat（victory 回退 mid）；进入战斗插入教程对话（机器人先攻一次），攻击按钮可点一次（一拳 0 伤害、对话后灰、无技能窗），首次移动/防御各有插入对话；第 4 次怪物行动清除协议必败；场上无圈/无名牌；`facing=` 预览第一只怪八向；BGM：开场卡关闭 / 跳过开场后从 0 起《清除协议》（`ch01Dream`，2026-12-28 重做候选 A；其它战斗仍默认《刺王杀驾》） |
| `battle.ch01.kitchen` | 战斗 | 御膳房遭遇战 v3.4（动态编制）：`enemies=4\|8` + `initiative=party\|enemy` 预览「追击数×2 / 场上 4 + 援军 / 先手回合」；`chase=1` 预览「被追击进入」（战斗曲《梁上君子 · 追击》）；**`infiltrate=1\|0`** 强制 100% / 关闭「梦域幻影 → 三种普通矿工」蚀变（不传走地图表 10%，每只独立掷骰、等概率 1/3；`seed=` 可复现）；不传 `enemies` 时仍是双怪静态配置。phase=opening/mid/victory/defeat（`defeat` 是带经验的失败结算卡：经验 +N（战败 · 仅 10%）/ 经验条 / 升级块 / 生命已恢复）；「攻击」基础只显示攻击，先弹技能窗、再点敌人选目标（顶部红字「请选择攻击目标」、可取消；可选相邻敌人脚下黄圈闪烁；非法目标红圈闪 3 次 + 「距离不够」后消失不选中），选中有效目标后变红色发光「确认攻击」，选中目标头顶名字/血条（受击有下降动画）；玩家闪避 1（约 1.5%）、御厨 2（约 2.9%）、闪到相邻空位、AoE 也可闪；敌人执行时重选目标/不空放；站桩的御厨·幻影够不着时**最多空等一拍**、之后必挪步（站到 `upperFarLeft` 一直防御可验，`test/battle-antistall.test.ts`）；11 点位四三四按等距六边形网格布置；战场纯地面无墙；未知怪不显示预计伤害、非背袭命中进入落点选择（红色「请选择移动位置」）、背袭留在原地、平减防御、只杀一只不结束、全灭胜利；「小白」图鉴在底部 HP 行右侧、显示闪避；`facing=` 预览第一只厨子八向；蚀变在开场卡关闭后播特效、换贴图；本机首次播四句小白/周全对话（设备级 `battle.minerInfiltration`，预览不落盘） |
| `battle.ch01.cining` | 战斗 | 慈宁宫遭遇战（2026-12-19）：太监·幻影 / 金吾卫两类（2026-12-28 起金吾卫不再是「矿工伪造」：codexId `guard-cining`、按正常幻影掉落），动态编制同御膳房（`enemies=4\|8`、`initiative=party\|enemy`、`chase=1`、`infiltrate=1\|0`）；`kinds=eunuch,guard` 只认这两种（逗号分隔），每个追击来源 2 只同种、按顺序循环：配 `enemies=4` 得场上 2 太监 + 2 金吾卫，配 `enemies=8` 得场上 2+2、援军 2+2；不传 `enemies` 时只有一个来源（2 只同种）。庭院战斗底图来自 `battle.cining`（缺图回退纯色）；`facing=` 预览第一只怪八向。显式 `phase=victory` 是慈宁宫预览专用：换 Lv6 演示队伍（`CINING_VICTORY_PREVIEW_LEVEL=6`）经真实 reducer 演算获胜，打不赢退回重算的 `mid`（不伪造胜利）；正常流程与其它 phase 的取值不变。背刺太监·幻影不入战（10 秒伪装）；金吾卫背刺进战（我方先手、`keyHolder` 随请求，2027-01-01 统一）。主动攻击的先手沿用现有判定。 |
| `scene.ch01.kunning` | 场景 | 第一章 · 第四节 坤宁宫（2026-12-29）：64×88 宫苑、96 设计 px 一格；偏门拦问/借太监行头/盘问突围/正殿心防/宫苑线索/手谕四狮引泉/蒋妃 Boss/蒋妃形态门禁六幕剧本；`phase=opening\|explore\|eavesdrop\|edict\|barrier\|gate\|fountain\|boss\|form\|done`，`spot=` 验收落点；`debug=1` 画碰撞格；`__avmKunning()` 读状态快照 |
| `battle.ch01.kunning` | 战斗 | 坤宁宫普通遭遇战：太监·幻影 / 金吾卫（`kinds=eunuch,guard`），动态编制 `enemies=4\|8`、`initiative=party\|enemy`、`chase=1` |
| `battle.ch01.kunning.gate` | 战斗 | 养心殿偏门突围战：增援 + 自动撤退规则；`phase=opening\|mid\|victory\|defeat`、`facing=` 预览第一只怪八向 |
| `battle.ch01.kunning.boss` | 战斗 | 蒋妃 Boss 战（帝心所钟·代承 / 爱妃懿旨 / 凤袖斥退）；`phase=opening\|mid\|victory\|defeat`、`facing=` 预览第一只怪八向；Boss 曲《小皇帝的心事》152 BPM |
| `cg.ch01.phone` | CG | 第一章 · 手机白光 |
| `cg.ch01.xiaobai` | CG | 第一章 · 小白登场 |
| `cg.ch01.wake` | CG | 第一章 · 醒来 |
| `cg.ch01.news` | CG | 第一章 · 沉睡症新闻（黑白回忆） |
| `cg.prologue.sequence` | CG | 5 张开幕配图连看 |
| `cg.prologue.sky` | CG | 深夜天幕 |
| `cg.prologue.dream` | CG | 梦的本源 |
| `cg.prologue.disaster` | CG | 梦坠 |
| `cg.prologue.war` | CG | 无声的战争 |
| `cg.prologue.school` | CG | 群英高中 |
| `battle.sandbox.multi` | 战斗 | 多怪沙盒 v3.1：厨房舞台、3 只厨系幻影、随机点位；phase=opening/mid；验追击/堵路/目标切换/落点选择/图鉴 |
| `battle.sandbox` | 战斗 | 契约沙盒（非玩法） |

> 开幕的 ▶▶ 自动播放图标在右上角，预览 HUD 展开时会盖住它：预览里想切自动，先用 `hud=0`，或点 HUD 的「×」收起。

### 10.2 手工验收

```bash
pnpm dev
# 1) 正常启动：应到标题，无 HUD
open http://localhost:5173/
# 2) 单场景
open 'http://localhost:5173/?stage=scene.prologue'
open 'http://localhost:5173/?stage=scene.ch01.dorm&phase=explore&hud=0'
open 'http://localhost:5173/?stage=scene.ch01.dorm&phase=naming&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.first&phase=defeat&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.kitchen&phase=mid&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.kitchen&phase=victory&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.kitchen&phase=defeat&hud=0'   # 失败结算（经验 +N / 10% / 已恢复）
open 'http://localhost:5173/?stage=battle.ch01.kitchen&phase=mid&chase=1&hud=0' # 被追击进入 → 追击曲
open 'http://localhost:5173/?stage=battle.sandbox.multi&phase=mid&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.first&phase=opening&facing=upRight&hud=0'
# 慈宁宫（2026-12-19）：探索三态白雾 / 地图不可透 / 庭院遭遇
open 'http://localhost:5173/?stage=scene.ch01.cining&phase=explore&hud=0'
open 'http://localhost:5173/?stage=scene.ch01.cining&phase=explore&spot=pool&hud=0'
open 'http://localhost:5173/?stage=scene.ch01.cining&phase=explore&spot=kitchenReturn&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.cining&phase=mid&hud=0'
open 'http://localhost:5173/?stage=battle.ch01.cining&phase=mid&enemies=4&kinds=eunuch,guard&hud=0' # 混合编制：场上 2 太监 + 2 金吾卫
open 'http://localhost:5173/?stage=battle.ch01.cining&phase=victory&hud=0' # 显式 victory：Lv6 演示队伍真实演算（仅预览；打不赢退回 mid）
open 'http://localhost:5173/?stage=battle.ch01.kitchen&phase=opening&infiltrate=1&seed=7&hud=0' # 强制蚀变：开场卡→蚀变特效→首次四句对话
open 'http://localhost:5173/?stage=battle.ch01.cining&phase=mid&infiltrate=1&seed=7&hud=0'  # 慈宁宫蚀变后的矿工阵容
# 3) 干净 CG 截图
open 'http://localhost:5173/?stage=cg.prologue.disaster&hud=0'
# 4) CG 连播跳到第 4 张
open 'http://localhost:5173/?stage=cg.prologue.sequence&frame=3&hud=0'
# 5) 战斗契约 + seed/params
open 'http://localhost:5173/?stage=battle.sandbox&seed=7&enemies=miner.mask,miner.core&turns=10'
# 6) 未知 id：应回标题 + 底部错误提示
open 'http://localhost:5173/?stage=scene.nope'
```

控制台：

```js
__AVM__.stages.list().map(s => s.id)
await __AVM__.stages.go('cg.prologue.disaster')
await __AVM__.stages.hud(false)
```

预期：

- 加载页出现「预览 · <标题>」，进度真实；资源来自对应 bundle。
- HUD 显示正确 kind/id；目录筛选数量与上表一致（15 项）。
- `?hud=0` 时页面没有 HUD DOM（`document.getElementById('avm-stage-hud') === null`）。
- 未知 id 不白屏；标题正常可点，底部红色提示。
- 从预览里走正常剧情跳转（如 prologue → ch01Dorm）后 HUD 自动消失。

### 10.3 截图

| 图 | 说明 |
| --- | --- |
| ![CG](images/stage-preview-cg-390x844.png) | `cg.prologue.disaster`，`hud=0` |
| ![CG 连播](images/stage-preview-cg-sequence-390x844.png) | `cg.prologue.sequence&frame=3` |
| ![开幕](images/stage-preview-prologue-390x844.png) | `scene.prologue`，HUD 与场景共存 |
| ![战斗](images/stage-preview-battle-390x844.png) | `battle.sandbox&seed=7`，HUD 可见 |
| ![目录](images/stage-preview-directory-390x844.png) | HUD 目录 + 筛选 |
| ![无效 id](images/stage-preview-invalid-390x844.png) | 未知 id 回退标题 + 提示 |
| ![返回标题](images/stage-preview-title-return-390x844.png) | 预览结束回到正常标题，HUD 自动消失 |
| ![横屏](images/stage-preview-battle-1200x648.png) | 1200×648 留边；HUD 不盖游戏主体 |
| ![第一章寝室](images/ch01-dorm-390x844.png) | `scene.ch01.dorm&phase=explore`，390×844 |
| ![第一章剧情战](images/ch01-battle-defeat-390x844.png) | `battle.ch01.first&phase=defeat`，390×844（v1 旧图；v2 截图见 `ch01-battle-v2-390x844.png`） |
| ![战斗 v2 · 玩家回合](images/ch01-battle-v2-390x844.png) | **v2 历史图**：六站位、量条、意图、攻击禁用；v3 需重拍 |
| ![战斗 v2 · 背袭](images/ch01-battle-backstab-390x844.png) | **v2 历史图**：背后站位、攻击预览 24、背袭提示 |
| ![战斗 v2 · 解离突刺](images/ch01-battle-kitchen-390x844.png) | **v2 历史图**：解离突刺命中（-16）+ 光刃 |

---

## 11. 构建、发布与安全边界

- **按构建版本区分（2026-12-20 邮件 uid=264）**：测试后门与属性修改只编进**金手指版**
  （`--edition=goldenfinger` / `AVM_EDITION=goldenfinger`）；**发布版**（`--edition=release`，`vite build`
  与 `build-android.mjs` 的默认值）在构建期用 `__AVM_GOLDENFINGER__ = false` 把标题「测试」按钮、
  `stage-list-modal`、`dev/stage-*`、`?stage=` 分支与 `__AVM__.stages` 控制台整个摇掉，产物里没有这些模块，
  也不存在「隐藏但仍可调用」的入口。`pnpm dev` 默认金手指版，作者验收不受影响。
  完整参数矩阵/产物命名/发版流程见 [BUILD-EDITIONS.md](BUILD-EDITIONS.md)。
- 普通玩家不会看到入口：只有显式 `?stage=`、控制台或 HUD 目录触发。
- 预览不写存档/进度；不会污染玩家数据（存档系统接入后必须继续遵守）。
- 目录标题随包分发，存在剧透风险；标题保持克制，具体内容放场景内。
- 发布版的分发包只给玩家，不含测试入口/属性修改；金手指版只给作者/验收（传坚果云时按
  BUILD-EDITIONS §4 两版都传并写清身份）。
- 不要把测试专用参数（如 `phase=victory`）当作正式玩法入口；玩家侧入口仍应由章节流程控制。

---

## 12. 测试与 CI

```bash
pnpm check   # typecheck + vitest + assets:check
```

覆盖：

- `validateStageCatalog()`：ID/别名唯一、kind 前缀、bundle 存在、sceneKey 白名单、CG 纹理在资源闭包里。
- 每个 `MODULES` 场景都有同 `requires` 的舞台条目。
- 每个 `CONTENT_SCENE_KEYS` 至少有一个条目（CG 条目计入 `cg-stage`）。
- `?stage=` 解析/生成回环、非法 id、seed/frame/hud 归一。
- context 默认值、CG 帧钳制、typed params、`mulberry32` 可复现。

新增内容场景时，测试会失败直到目录登记完成——这是有意的。

---

## 13. 游戏内测试入口（标题页左下角）

标题页左下角有个「测试」按钮（**只在金手指版编译**；发布版没有它，也没有下面的面板与 `?stage=`，
见 §11 与 [BUILD-EDITIONS.md](BUILD-EDITIONS.md)）。它是给作者/验收用的**游戏内跳板**，
装成金手指版 APK 也能用（Android 没有地址栏，这正是补上的那个入口）。

- 点开是一个可滚动的清单，按 **场景 → CG → 战斗** 分组，条目来自 `STAGE_CATALOG`；
- 点任意一条 = 用 `launchStage(game, id, { origin: 'hud' })` 直接跳过去，等价于 `?stage=`；
- `status: 'planned'` 的条目显示成灰色「（未接入）」，点不动——用来给还没做的后台页面占位；
- 跳过去以后顶部仍然挂着预览 HUD（重开/标题/目录），和 URL 进入完全一样。

### 规则（加新场景时必须遵守）

1. **只登记一次**：新场景/CG/战斗只要按本文 §3 的步骤写进 `src/dev/stage-catalog.ts`，
   测试入口**自动**出现这一条，**不要**在 `stage-list-modal.ts` 里手写第二份列表。
2. 列表顺序由 `listStages()` 决定（scene → cg → battle，同类按 id 排序），
   想让某条排在前面就改 id，不要在 UI 里加排序表。
3. 没做完的条目用 `status: 'planned'` 登记，入口会自己把它显示成灰色，
   不要为了「先藏起来」而不登记——不登记会被 `pnpm check` 的目录覆盖测试判失败。
4. 小组件只有 `openStageListModal()` 一个入口，改样式只改 `src/ui/stage-list-modal.ts`。

### 音乐区块（2026-12-07 邮件 248；2026-12-20 邮件 262 全量两列；2026-12-20 邮件 264 折叠成按钮）

清单下面还有一块「音乐」，列出游戏里出现过的全部 BGM，点一下就能试听。
**默认折叠成一条按钮**（「音乐 · 共 N 首 · 展开」），不再一次性把全部曲目铺开；
点开后所有曲目都渲染、可试听，再点「收起」回到只有按钮（默认 `musicOpen = ref(false)`）。

- **曲目只从 `BGM_TRACKS` 生成**（`src/audio/bgm-menu-model.ts` 的 `bgmMenuItems()`）：加一首曲子这里
  自动多一条，**不要**在 `stage-list-modal.ts` 里手写第二份曲名/清单。
- **默认折叠，展开后全量整行对齐**（2026-12-20 邮件 uid=264 接 uid=262）：按 uid=262 修过
  「固定 3/5 行内滚窗让第 9 首《梁上君子 · 变调》不可见」后 12 首全铺又把面板挤得很长；
  现在按钮文案走 `bgmSectionToggleLabel(count, expanded)`，展开状态 `musicOpen` 用
  `Branch` 重建列表；展开时按 `bgmMusicViewportRows(tracks.length, 2, 6)` 算音乐区 `Scroll` 高度——
  **12 首 × 2 列 = 6 行全部整行落在面板内**（390×844 可逐首点击，行高按 `controlHeight.md`
  整行算、视口不落在按钮中缝），以后曲子更多才在音乐区自己的 `Scroll` 里滚动；不再用
  `MUSIC_ROWS = TOUCH ? 3 : 5` 那种固定 3/5 行藏掉后面的曲子。收起/展开都调用 `mvvm.focus.refresh()`
  刷新焦点顺序；按钮动效沿用主题 Button 反馈（支持 reduced motion），无自写 tween。
- 按钮上的短标题由 `bgmItemLabel(id, view, { compact: true })` 从 `BGM_TRACKS[id].label` 的《…》
  自动截出（两首重名时退回完整曲名）；只是显示省略，不是第二份曲名清单。完整曲名仍用于状态行/无障碍文案。
  两列按钮的半宽约容纳 10 个汉字（当前最长：《梁上君子 · 变调》/《梁上君子 · 追击》）；新增曲目的
  《…》内曲名明显更长时，需要同步调布局或缩短曲名，免得文字溢出按钮。
- 标题页只加载了 title 曲。点别的曲子前先 `AssetService.ensure(bundlesForTrack(id))`（`show:'never'`，
  不弹加载页）；key → bundle 由 `BUNDLES` 反查，UI 里不写 mp3 路径、也不写音频包名。
- 交互：正在播放那条显示 `▶ 《…》` 并高亮，列表下方状态行写「正在播放：完整曲名」；加载中显示
  `… 《…》`（状态行写「正在加载：…」）；**再点同一首 = 停止**；**关闭面板 = 重新应用当前场景绑定**
  （标题页回到标题曲），不会把别的场景的曲子留在标题页。点条目跳舞台时不恢复（新场景自己 enterScene）。
- 加载失败 / 超过 15 秒没回音，在列表下方给一行可见提示，不静默。
- 这是 dev 面板：**不写存档/进度**，也不改正式流程。
- 护栏 `test/bgm-menu-model.test.ts`（条目数 === `BGM_TRACKS` 条数、短标题唯一且来自曲名真值、
  点击 play 的 id、播放标记只挂当前曲目、失败/超时/关面板后迟到完成、音乐区全量 `Grid` 且无
  `MUSIC_ROWS`、默认折叠 + 含 `musicOpen = ref(false)` / `Branch` / `bgmSectionToggleLabel` /
  `bgmMusicViewportRows` 源码护栏）；实机取证
  `.evidence/scripts/verify-mail-248-bgm-panel-2026-12-08.mjs`（旧版基线）与
  `.evidence/scripts/verify-mail-262-bgm-panel-cining-2026-12-20.mjs`（390×844 全量可见 + 点播慈宁宫）；
  折叠版取证 `.evidence/email/264/` 与 `.evidence/scripts/verify-mail-264-editions-2026-12-20.mjs`。

### 和正常流程的关系

测试入口**只走预览通道**（`createStageContext` 一定带 `preview: true`），
所以从这里跳进去玩不会写玩家进度；想让进度生效请从标题「开始游戏/继续游戏」走正常流程。

---

## 14. 常见问题

| 现象 | 原因/解决 |
| --- | --- |
| 打开 `?stage=` 还是标题 | id 拼错/未登记/非 ready；看底部提示与 console warning。 |
| Android 里没法加 query | 安装包无地址栏；用 HUD 目录或 `chrome://inspect` 控制台 `__AVM__.stages.go(...)`。 |
| HUD 不见了 | 可能走了正常剧情跳转（预览结束），或按了 `Alt+Shift+D`/×；控制台 `__AVM__.stages.hud(true)`。 |
| 截图里有 HUD | 加 `&hud=0`。 |
| 控制台 `go` 后地址栏没变 | `go` 只切场景；用 `__AVM__.stages.url(id)` 生成可分享链接。 |
| 预览加载失败 | 与正式进入同一套资源门禁；修 bundle/文件，或看加载页错误。 |
| 场景里 `init` 收到 undefined | 走了正常流程或直接 `scene.start`；用 `isStageLaunchContext` 兜底。 |
| 同一 seed 画面不同 | 检查是否用了 `Math.random()`、时间、设备随机；预览随机必须走 seed。 |

---

## 15. 变更记录

- v1.12（2027-01-01）：文档整理对齐 0.1.152——§10.1 补 `scene.ch01.kunning` 与 `battle.ch01.kunning` / `.gate` / `.boss` 四条（此前目录表只到慈宁宫）；状态头更新为四张探索图 + 多套战斗。

- v1.11（2026-12-20）：按邮件 uid=264 拆「金手指版 / 发布版」构建开关（`__AVM_GOLDENFINGER__`）：
  发布版无标题「测试」入口、无测试面板、无 `?stage=`/`__AVM__.stages`；测试入口音乐区默认折叠成
  「音乐 · 共 N 首 · 展开」按钮，展开后 12 首两列 6 行全部可见可点；金手指版设置新增「金手指」页
  可改当前周目等级/经验/HP/零钱/背包并同步当前周目与最近存档槽。详见 `docs/BUILD-EDITIONS.md`。

- v1.10（2026-12-20）：测试入口「音乐」区改为 2 列全量展示（邮件 uid=262）——不再用固定 3/5 行的
  内层滚动窗；390×844 首屏可见全部 12 首（含慈宁宫《梁上君子 · 变调》）并可直接点播；
  新增 BGM 仍只登记 `BGM_TRACKS` 即自动出现。

- v1.9（2026-12-19）：新增 `scene.ch01.cining`（慈宁宫探索：白雾三态、地图不可透、`spot` 落点）
  与 `battle.ch01.cining`（慈宁宫遭遇：太监/金吾卫两类，动态编制与御膳房同旋钮；
  新增 `kinds=eunuch,guard` 混合编制旋钮，显式 `phase=victory` 为 Lv6 预览用队伍真实演算、正常流程不变）；
  御膳房正式完成改为白闪直接进慈宁宫（`kitchen.done` 检查点保留、预览仍弹原结束卡），
  小白出门台词由「下一站：养心殿」改为「下一站：慈宁宫」。
  白雾独立渲染取证台只在 `.evidence/cining/C2-flow/cining-fog-harness.html`（取证用，不入 `src/`），不依赖地图数据。

- v1.10（2026-12-28）：`battle.ch01.kitchen` / `battle.ch01.cining` 新增 `infiltrate=1|0` 旋钮
  （强制/关闭「梦域幻影 → 普通矿工」蚀变，默认按地图表 10% × 每只独立）；开场卡关闭后播蚀变特效 +
  本机首次四句对话；阶段事件新增 `status-apply` / `guard-swap`；`__avmBattle()` 不变（`setup` 仍可由 `enemies` 读出变化后名单）。

- v1.8（2026-12-12）：`battle.ch01.kitchen` 新增 `chase=1` 旋钮（被追击进入 → 战斗曲《梁上君子 · 追击》）；
  `phase=defeat` 升级成**失败结算卡**（经验 +N（战败 · 仅 10%）/ 经验条 / 升级块 / 生命已恢复至 X/X，
  规则见 `docs/DESIGN-RPG.md` §2、`docs/DESIGN-BATTLE.md` §6.2）；
  `__avmBattle()` 增加 `chase`。

- v1.7（2026-12-07）：测试入口新增「音乐」区块（邮件 248）——曲目只从 `BGM_TRACKS` 生成、点击先 ensure
  所在 bundle 再播放、播放中/加载中/失败都有可见状态，关面板恢复当前场景绑定。

- v1.0（2026-10-24）：首个版本；10 个舞台、URL/控制台/代码三个入口、DOM HUD、CG 查看器、战斗契约沙盒、3 个专项测试文件、文档与截图。
- v1.1（2026-10-25）：新增 `scene.ch01.dorm`、`battle.ch01.first` 与 3 张第一章 CG；开幕完成/跳过改为进入第一章寝室；目录 15 项。
- v1.5（2026-11-29）：御膳房探索 v2（10 只巡逻/召唤追击/地图级警觉度/贴墙下蹲潜行/偷袭演出）；
  `scene.ch01.kitchen` 新增 `alert` / `chasers` / `phase=expelled`；`battle.ch01.kitchen` 新增 `enemies` / `initiative`；
  两个场景的 DEV 后门补 `__avmKitchen()` 与 `__avmBattle()` 的 `initiative/surprise/reserve/reserveSpawned`。
- v1.3（2026-11-21）：战斗 v2（六站位跑条制）接入 `battle.ch01.first` 与新增 `battle.ch01.kitchen`；phase 扩为 opening/mid/victory/defeat，新增 `facing` / `skip` 参数与 `__avmBattle()` 调试快照。
- v1.4（2026-11-22）：战斗 v3（七点位/无转向行动/多怪）接入；御膳房改双怪；顶部只留行动表；新增 `battle.sandbox.multi` 多怪沙盒与扩展后的 `__avmBattle()`。
- v1.5（2026-11-22）：战斗 v3.1——删除意图/常驻名牌/点位圈/朝向/目标白圈/静态地面圈；保留选中目标闪烁绿圈（v0.1.39 起再加头顶名字/血条）；rail 64；技能窗、平减防御、`pendingMove` 落点选择、小白图鉴；`__avmBattle()` 增加 `pendingMove` / `knownEnemies`。
- v1.2（2026-11-01）：标题页左下角加游戏内测试入口（清单直接由 `STAGE_CATALOG` 生成）；
  御膳房接入正式流程（寝室结束卡 →「进入第二节」，新增 `kitchen.explore` / `kitchen.done` 检查点）；
  御膳房舞台条目去掉「P1 白盒」标记。
- v1.6（2026-11-25）：战斗 v3.3——战场从 7 点位扩成 **11 点位四三四**（容量 11、20 条相邻边），判定改真实网格坐标；
  舞台目录两场战斗与沙盒标题/描述里的「七点位」改成「十一点位」。
