# 慈宁宫视觉复审与修正

> 状态：记录 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

2026-12-19 晚 · 第一章第三节「慈宁宫」· 工作区复审（非 APK 发版）

本轮重新查看了 48×72 的关卡数据、地图界面和 390×844 实机画面，重点找“看起来不自然、不合适”的视觉点。路线、机关判定、敌人编制、宝箱、存档和白雾规则保持不变；没有新增剧情，也没有调用计费素材生成。

## 结论

关卡骨架是成立的：南夹道 → 断桥池 → 西花院 / 东石院两条支线 → 南露台 → 四狮水庭 → 北夹道。地图界面能把这条路线、分区和玩家金点读清楚；屏内 7.5 格宽的主路也能看清下一处地标。问题不在路线，而在**贴图语汇和立物占格**上，集中在四类：

| 问题 | 为什么看起来不自然 | 本轮修改 |
| --- | --- | --- |
| 台基地砖刻花 | 小尺寸的“回纹”实机里读成反复出现的 `T / 门 / 弓` 状符号，配大直径青灰斑，像霉渍和符文贴满地面 | `tools/cining_art.py` 删掉大石板上的逐砖回纹，把所有地面的大水渍改成小块、低对比磨痕；重新生成 8 张底图 |
| 宫门、狮座、水槽 | 冷灰石材配同心圆墩、细金属杆和圆盘接头，像阀门、管线与机械底座，与朱墙金瓦、暖石花坛不在一个世界 | 机关石材换成暖汉白玉 / 青石；门框改方墩石柱 + 菱钉 + 石门槛；狮座改莲瓣八角须弥座；水槽改分节暖石槽、石钵与细金线 |
| 芦苇和花草占路 | 8 丛芦苇全落在石堤、池岸或可走地面，5 处草格高花可穿行；200px 级立物挡视线却没有脚下实体 | 芦苇只从水内根格长出；删掉草格高花和 4 株无花坛支撑的大花；高花立物根格统一要求在 `#/o` |
| 半截檐立物 | 4 座大屋檐原落在可走石径，像整座屋顶从地上“长出来”；上一轮仅把根脚移到宫墙下沿，用户随后贴出实机图追问「这玩意儿它自然么？」——屋顶仍像从别处剪来摆在院里的模型，透视、比例、落脚都对不上 | **按反馈彻底删除** 4 座半截檐立物、运行时贴图 `eave.webp`、资源 key/bundle 与源切片 `eave.png`；不再保留这种屋顶拼贴，宫墙本身的琉璃檐仍由底图绘制 |

立物总数由 70 调整为 **57**（详见 [地图生成脚本](../tools/compose-cining-map.py) 与 [运行元数据](../src/world/cining-map.gen.ts)）：删除可走草格上的 5 处高花、4 株无花坛支撑的大花与 4 座半截檐；运行时立物类型由 14 类变为 13 类。删的是无碰撞支撑或不合画风的装饰，不是缩减关卡内容。

## 1. 地面与台基

- 旧版 `_terrace_tile()` 在每块石板的一侧刻三连“回”形折线，另在 24% 石板加刻花；实机 48px/格的尺度下折线断成 `T / 门 / 弓` 状。露台与西花门前正是这一类 `t` 地砖最密集的位置。
- 现在 `_terrace_tile()` 只保留大石板错缝、受光倒角、短石纹和极少量风化小斑；`_paving_tile()`、`_old_tile()`、`_corridor_tile()` 的大直径青斑也同步缩成低透明度小块，避免整屏“发霉”。
- 这是可重复生成改动：`python3 tools/compose-cining-map.py` 一次重写 8 张 `terrain-*.webp`、存档缩略图和 `src/world/cining-map.gen.ts`；随后已运行 `pnpm assets:scan` / `pnpm assets:check`。

## 2. 宫门、石狮莲座与水槽

改动集中在 [机关美术](../src/world/cining-puzzles-art.ts)：

- `CINING_PUZZLE_COLORS` 的石材从冷蓝灰改为暖汉白玉 / 青石（`stoneDeep 0x4b4337` → `stoneHigh 0xdfd1b2`，苔色也调回暖绿）。
- `bakeLionBase()` 重画：暗影、八角石盘、反向八角压叠星纹、十六瓣莲纹、中央石鼓，再叠莲瓣水槽与金线金粟。正解深槽方向仍是北，运行时依旧整图随目标方向旋转，朝向逻辑没有改动。
- `CiningGateVisual.drawFrame()` 不再用 `fillCircle` 画圆盘门钮，也不再画一根贯穿门洞的细杆；改为方墩石柱、柱头菱形铜钉和一条白石门槛。门扇绕铰点旋转的开合逻辑、尺寸和深度不变。
- `CiningWaterways.drawChannels()` 不再画“深色圆管 + 白铆钉”。现在是暖石厚边 + 受光边 + 凹槽，沿槽有短石缝、金粟嵌子和八瓣口沿的石钵；通水时仍在同一位置叠亮青水线和流动亮段。`reduced` 下的静态水线保留。
- 没有改 `CINING_LION_TARGET`、门/桥格集合、交互距离与动作文案。

## 3. 立物与可通行格

- **芦苇**：旧 `5j` 从池岸邻格随机放置，导致 8 丛全部落在石堤、池岸或可走石面上；现改为 8 个明确的水内根格，生成时检查 `cell in water` 且不在桥面 / 门槛上。中央石道和池岸不再有高草挡路。
- **草格高花**：旧 `5i` 在每个 `~` 草格上再插 2.5 格高的牡丹 / 玉簪 / 芦苇，玩家可穿过；整段删除，草格只保留底图里的低草、野花和落瓣。正式花坛（`#`/`o` 的 planter）仍保留牡丹。
- **无花坛支撑的 4 株大花**：生成后过滤，高花立物根格必须落在 `#` 或 `o` 上，避免玩家从花丛中穿过。
- **半截檐（追加删除）**：第一轮把 4 个根脚从 `(14,56)/(41,49)/(6,35)/(33,13)` 移到各自南侧宫墙下沿 `(14,58)/(41,47)/(6,36)/(33,14)`，以为“骑墙”就自然了；用户贴出东石院实机图后复核确认这仍是无效修补——屋顶和宫墙两套金瓦/梁柱叠在一起，比例和透视仍像剪贴模型。最终整体删除：生成器的 `5h` 段、`STANDEE_KEY.eave`、切片配置、`CINING_ASSET_KEYS.map.standees.eave`、bundle 资源、`standees/eave.webp` 与 `assets-src/cining-polish/slices/eave.png` 全部移除。`CINING_MAP_STANDEES` 现在为 57 处 / 13 类，不再含 `eave`。
- 新增护栏 [cining-visual-coherence.test.ts](../test/cining-visual-coherence.test.ts)：锁住芦苇根格为水（非桥/非门槛）、高花根格只允许 `#/o`、校验机关石材仍为暖色，并断言 `eave` 立物与 `standees/eave.webp` 已不存在（防止再被加回来）。

## 4. 实机对照

同机位对照板（左修改前、右修改后；390×844 CSS，DPR 2，`hud=0`）：

![西花门与四狮莲座修改前后](images/cining-visual-review/board-a-ground-gate-lion.jpg)

![北拱门与断桥池修改前后](images/cining-visual-review/board-b-arch-pond.jpg)

修改后实机联络板：

![修改后实机六景](images/cining-visual-review/after-contact.jpg)

关键单图：[西花门](images/cining-visual-review/west-door.jpg) · [北拱门开启](images/cining-visual-review/axis-terrace-open.jpg) · [四狮通水](images/cining-visual-review/north-lion-solved.jpg) · [断桥石堤](images/cining-visual-review/south-pond.jpg) · [东石院原半截檐机位（已清空）](images/cining-visual-review/east-wall.jpg) · [南露台地面](images/cining-visual-review/axis-forecourt.jpg) · [地图界面](images/cining-visual-review/map-overlay.jpg)。

原图与逐机位 JSON 在 `.evidence/cining-visual-review/{before,after}/`，脚本是 `.evidence/cining-visual-review/capture-review.mjs`；拼板脚本为 `.evidence/cining-visual-review/build-boards.py`。前后两轮均 0 console error。

## 5. 验证结果

- `pnpm exec vitest run test/cining-visual-coherence.test.ts test/cining-*.test.ts`：28 文件 / 466 用例全绿（含新增 4 条视觉护栏）。
- `pnpm check`：类型检查、239 个测试文件 / 2538 条用例、资源键与 URL 校验全部通过（`408 key(s), 408 url(s)`；仅有既有未引用图片和 `.DS_Store` 警告）。
- `pnpm build`：成功，376 个模块，主脚本 2,845.63 kB（gzip 810.19 kB）；既有像素字体运行时与 chunk 体积提示仍在。
- 浏览器集成回归（summary.md（取证：`.evidence/cining-visual-review/integration/summary.md`））：360×800、390×844@2.75、394×852、430×932、788×1700 五视口摇杆和按钮全部落框、无重叠、0 报错，黑边最大 0.328 px；390×844 与 788×1700 各连续重进 3 轮，贴图 281 / 子对象 193 / 包装 282 不增减；预览流程 21 步（开箱去重 → 两院 → 两条半桥与双闩 → 四狮 → 北出口 → 折返保留）全过；`failures: 0, warnings: 0`。
- 复验范围为桌面浏览器与预览流程（沿用既有集成脚本的 teleport 定位）；不代表实体手机或新 APK。白雾几何、角色贴图、石狮转圈图集、战斗系统本轮未改。

## 6. 本轮未动

- 48×72 路线、9 个巡逻点、20 个宝箱、门/桥/四狮判定与数值；
- 乳白雾三态、探索遮罩、`CINING_FOG` 透明度、屏幕地图算法；
- 其余 13 类立物 PNG 切片、海棠三态、石狮 48 帧转向图集与角色行走表；
- 机关音效、BGM、存档结构、剧情文本。

若后续继续打磨，优先看“立物与底图光源是否完全一致”和“实体手机上的画面观感”；这两项本轮没有改动也没有真机结论。

## 7. 2026-12-20 用户反馈：石碑与花头过大（邮件 258）

用户邮件原文：「这个石碑的素材不要放了，这个场景里很突兀。」「还有，花丛里的花大的过头了，都有人脑袋大了，这正常吗？要么调整一下，要么重新生成素材吧。」截图是 530×1188 真机图（玩家站在一块约一人半高的石碑旁，两侧花坛的白/粉牡丹花头比玩家头还大）。本轮**未调用任何 AI 生成、无计费**。

### 7.1 石碑：4 处立物整体删除

- `CINING_PROPS` 删除全部 `kind: 'stele'`（[9,4] / [38,4] / [15,11] / [33,12]），`CiningPropKind` 不再含 `stele`。
- 生成链：`tools/compose-cining-map.py` 删 `STANDEE_KEY.stele` 与 `5f` 残碑段；`tools/slice-cining-materials.py` 不再切/发布 stele；重跑后 `CINING_MAP_STANDEES` 不再有 stele。
- 运行期：`CINING_ASSET_KEYS.map.standees.stele`、`ch01.cining` bundle 项、`public/.../standees/stele.webp` 一并删除；`assets-src/cining-polish/slices/stele.png` 只留作历史源文件。
- **隐形障碍**：原石碑 4 格在 ASCII 里是 `o`（挡路不挡视线）。只删立物会留下「有碰撞、没画面」的格子，所以 4 格同时改回可走 `.`（可走格 509 → 513）。地图分区标题「西碑廊 / 东碑廊」同步改为「西廊 / 东廊」（id 不变，不涉及存档）。
- 新护栏 `test/cining-visual-coherence.test.ts`：`CINING_PROPS`/`CINING_MAP_STANDEES` 不得再有 stele、运行期不再发布 stele 贴图与资源键，并新增**通用**断言「每个 `o` 挡路格都必须有对应道具」，防止以后再出现隐形障碍。

AGENTS.md 新增硬规则 57（立物删改要同时管画面/资源/碰撞、`o` 格必须有可见道具、牡丹按主角头宽验收、5c/5d 两条摆花路径都要看）。

### 7.2 花坛牡丹：整体缩到 0.55，两条摆花路径都修

先实测比例（`zhou_q_down.png`，160×400 画布、人物高 371、底边 394）：头部剪影最宽 **125 源 px**，乘场景 `PLAYER_SCALE 0.6138` ≈ **77 设计 px**；肩线约在人物高 35% 处，离脚底 ≈ **143 设计 px**。

| 切片 | 改前画布 / 最大单朵花头 | 改后画布 / 最大花头 | 2× 显示花头 | 与主角头宽 |
| --- | --- | --- | --- | --- |
| peony-main | 140×120 / 39 源px | 77×66 / 21 | 42 设计px | 0.55 |
| peony-pink | 113×96 / 56 | 62×53 / 29 | 58 | 0.76 |
| peony-white | 111×98 / 48 | 61×54 / 26 | 52 | 0.68 |

- 三张切片在 `tools/slice-cining-materials.py` 里按 **0.55 整体等比**重切（只改目标高度，长宽比不变，不做横/纵向压扁），运行时仍 2× NEAREST。整丛显示高 132 / 106 / 108 设计 px，均低于主角肩线（≈143）。
- 摆花密度由 62/58 源 px 统一加密到 36 源 px（`compose-cining-map.py` 的 `5c` 树池分支与 `5d` 其余 planter 分支都改），花坛保持饱满；`o` 碰撞与石沿未动。
- **顺带修掉一个既有 bug**：`5d` 的横向分支误用了 `5c` 循环残留的 `by1`，把南岸/前庭/西院花坛的花全部堆到北墙最后一块花池（row 7）上，自己的花坛反而空着——这也是用户截图里北墙花特别密的成因之一。补 `by1 = by0 + bh` 后各花坛各归其位。

### 7.3 复验

- `python3 tools/slice-cining-materials.py` → `python3 tools/compose-cining-map.py`：只改 terrain-0/1（石碑投影）与 `cining-map.gen.ts`，其余 6 块底图、南/北池倒影、红绸 4 帧逐字节不变；立物 57→86 处（牡丹 30→63 处，4 处 stele 已删；5d 锚点修复后南岸/前庭/西院花坛补齐）。
- `pnpm check`：244 文件 / 2575 用例 / 408 资源键全绿。
- 390×844、`hud=0` 真机截图（`.evidence/email/258/after/`，9 张，0 console error）：原石碑 4 机位均无石碑；5c 北墙花池与 5d 南夹道/南露台花坛都有花且花头小于主角头；信箱图 `.evidence/email/258/img0.jpg` 为改前对照。
- 花头尺寸护栏：`PEONY_HEAD_RATIO`（实测最大花头 ÷ 切片宽）× 生成物 `w` ≤ 主角头宽 76.7 设计 px；整丛高 ≤ 肩线 + 8。

## 8. 2026-12-20 用户反馈：东院白石栏板与望柱（邮件 259）

用户邮件 259（2026-12-20 08:42，「avm-慈宁宫修改2」）原文：「这种透视明显有问题，和周围场景格格不入的物件（那个莫名其妙的白扶手），还是去掉吧。」截图 `.evidence/email/259/img0.jpg`（530×1188）显示东石院叠石下方、宝箱旁边有一段白石栏板 + 望柱，横向摆在青砖上，与周围透视/比例不协调；玩家站在它左侧。本轮**未调用任何 AI 生成、无计费**，也没有保留替代物件——按用户原话直接去掉、恢复可走石面。

### 8.1 彻底移除与 8 个挡路格改可走

- 立物：`CINING_PROPS` 删除东院 8 条 `kind: 'lowwall'`（`[36,55]`–`[39,55]`、`[36,56]`–`[39,56]`）；**西院 2 条 `lowwall`（`[7,48]`、`[7,49]`）与其 `hedge-h` + `hosta` 立物保留不动**。
- 碰撞：`CINING_ROOM_ASCII` 两行 `cols 36–39` 的 8 个 `o` 全部改为 `.`（`o` 192→184，`.` 1530→1538），不再留下隐形障碍；20 个宝箱、9 条巡逻路径坐标、门/桥/四狮/双闩判定均未改，既有全状态 BFS 与宝箱/巡逻可达性测试全绿。
- 生成链：`tools/compose-cining-map.py` 删 `STANDEE_KEY.rail/post`，`5e` 段只保留「分区标题含西」的绿篱 + 玉簪分支（东院石栏分支删除），并更新注释与生成物注释；`tools/slice-cining-materials.py` 的 `RUNTIME_SPRITES` 12→10、`C_ITEM_BOXES`/`target_h`/`target_w` 移除 `rail`/`post`，`assets-src/cining-polish/slices/{rail,post}.png` 仅留作历史源文件，不再切、不再发布。
- 运行期资源：`src/assets/keys.ts` 的 `CINING_ASSET_KEYS.map.standees` 与 `src/assets/bundles.ts` 的 `ch01.cining` 删除 `rail`（白石栏板）/`post`（白石望柱）；删除 `public/assets/img/map/ch01/cining/standees/{rail,post}.webp`；`pnpm assets:scan` 重算 `src/assets/catalog.gen.json`，资源键 408→406。

### 8.2 重生成与差异核对

- `python3 tools/slice-cining-materials.py`：`sprites=12`（10 类运行时立物 + 只烘底图的 lotus/petals），10 张运行时 webp 与既有切片文件均无内容变化。
- `python3 tools/compose-cining-map.py`：立物 86→84 处（唯一类型 12→10 类）；产物中只有 `public/assets/img/map/ch01/cining/terrain-7.webp`（271172→271302 B）与 `src/world/cining-map.gen.ts`（删除 `rail`/`post` 两条 + 注释）变化。其余 7 块底图、3 张倒影、4 帧红绸与存档缩略图逐字节不变（sha256 对拍一致），合成确定性正常，258 的牡丹缩尺/5d 修复/石碑删除全部保留。
- `terrain-7.webp` 像素差（阈值 >24）集中在块内 `x 577–771, y 118–171`，换算为图块 `cols ≈36–40, rows ≈56–57`，即原白石栏的地面投影区域；没有别处的立物残影。

### 8.3 护栏与实机复验

- `test/cining-visual-coherence.test.ts` 新增 describe「东院白石栏/望柱不得回归（2026-12-20 邮件 259）」3 条：① 东院 8 格为 `.`、`lowwall` 只剩 `[7,48]`/`[7,49]` 且西院 2 格仍为 `o`；② `CINING_PROPS`/`CINING_MAP_STANDEES` 不再有 `rail`/`post`、`hedge-h` 仍保留；③ 运行期无 `rail`/`post` 贴图、资源键、`keys.ts`/`bundles.ts` 引用与 catalog 条目。原有 stele、花头尺寸、`o` 格必须有道具等断言全部保留。
- `pnpm check`：**244 文件 / 2578 用例 / 406 资源键全绿**（原 2575 用例 + 新增 3 条；资源键 408→406）。
- 390×844 CSS、DPR 2、`hud=0` 真 Chromium 实机取证（`.evidence/email/259/after/` 6 张，0 console error；报告 `report-after.json`）：`east-original-view` 为原白栏信箱同机位（玩家在左侧，石栏/望柱消失）；`east-walk-through` 用真实键盘从 `(35,55)` 按住 D 走到 `(37,55)`、再按住 S 到 `(37,56)`，证明原两行栏格都能实际走入；`east-stand-upper`/`east-stand-lower` 分别站到原上/下排栏格；`west-hedge-retained`/`west-hedge-front` 为西院绿篱 + 玉簪保留对照。每张快照均记录 `standeeCount=84`、`railPostStandees=0`、`eastRows` 两行 `....`、`spotRowsWalkable=true`。
- 对照板：`.evidence/email/259/board-before-after.jpg`（左信箱原图、中改后同机位、右真键盘穿行）与 `.evidence/email/259/board-east-west.jpg`（6 张实机联络板）；脚本 `capture-259.mjs` / `build-boards.py`，dev server 为临时 5173 端口，取证后已停止。

遗留：本轮只做代码/素材/测试/文档与浏览器实机；未重打 APK、未提交/推送、未发邮件；`rail.png`/`post.png` 源切片按 258 对 stele 的口径保留为历史文件（不参与切图与发布）。

## 9. 2026-12-20 用户反馈：北池无实体树却画树倒影（邮件 260 第 2 条）

- 用户邮件 uid=260 第 2 条原话「这里就没有这个树，水上显示倒影干什么？」；邮件截图 `.evidence/email/260/img0.jpg` 中北池水面有一棵很大的倒立海棠树影和红绸倒影，池边没有实体树。核实：北庭设计本来就没有树，只有四狮与水池。**本轮无新增 AI 生成/计费**，直接把错误倒影整套删除、不加替代。
- 删除范围：
  - 数据：`CINING_TREES` 从三株变两株——只留 `tree.west(bloom,[8,54])`、`tree.east(bare,[43,56])`，`CiningTreeState` 收紧为 `'bloom'|'bare'`；`CINING_MAP_TREES`、`CINING_MAP_SILK_ANCHORS` 同步只剩两棵/两处（西花树、东枯枝）。
  - 生成：`tools/compose-cining-map.py` 的 `draw_reflection(water, seed)` 只生成南池 `reflection.webp`；删掉 `half_parts`/`whole_parts`/`north_pond`/`north_silk`、`CINING_MAP_NORTH_REFLECTION`、两张 `reflection-north-*.webp` 保存与预览日志。南池解析/参数/seed 未改。
  - 运行期：`CiningGarden` 删 `northHalf/northWhole/northBaseY/northWholeShown/northBlend`、`buildNorthReflection/applyNorthReflection`、update 的两态淡合与轻摆分支、debug 的 `northReflectionWhole/Blend`、`lionsAligned` 与 `CINING_LION_TARGET` import；`buildSilk` 不再分倒影红绸，所有红绸都挂实体树并跟随树的雾态。南池倒影轻摆保留。
  - 资源：`CINING_ASSET_KEYS.map.reflectionNorthHalf/Whole`、`ch01.cining` bundle 两条、public 两张 webp（当前 31,188 / 45,218 B）删除；`pnpm assets:scan` 后 catalog 不再登记。`ch01.cining` 现 24 个文件 3,131,992 B。
- **南池不受影响**：重跑 `python3 tools/compose-cining-map.py` 未改写任何既有地图/缩略图输出——重生成后、删除前对拍地图目录 26 个文件（8 地形、3 张旧倒影含南池 `reflection.webp` 58b5369f…、4 红绸、10 立物、lion-turn）与 `core/save_cining.webp` 的 sha256 全部一致；只 `src/world/cining-map.gen.ts` 变化（少 `CINING_MAP_NORTH_REFLECTION`、tree.north/红绸锚点）。随后删 north 两张，现存 24 个地图资产字节不变。258 的牡丹缩尺、5d 修复、石碑删除与 259 的东栏删除逻辑全部保留（立物仍 84 处/10 类）。
- **狮谜反馈仍有其它来源（不是删掉唯一反馈）**：`CiningPuzzles.onLion()` 在 `rotation.solved` 时仍 `ctx.notify(CINING_PUZZLE_NOTICES.lionsSolved)`；`rotation.archOpenedNow` 时仍 `archGate?.setOpen(true, reduced)`、排 `latch`/`door` 音效并通知 `northArchOpened`；另有 `stoneTurn`、对齐时 `water`、错位时 `stoneWrong`。纯逻辑 `rotateCiningLion` 从 `[1,2,3,3]` 转最后一尊返回 `solved:true, archOpenedNow:true`。不影响解谜判定、存档、出口。
- 护栏：`test/cining-garden.test.ts`（两株/两锚点；keys/bundles/catalog/gen/脚本/garden 不引用北池符号；public 两文件不存在；南池 912×528 保留）、`test/cining-garden-north.test.ts`（四狮全对/已解/未解都不生成北池对象；纯逻辑+源码锁狮谜通知/开门/音效）、`test/cining-map.test.ts`（两株，无 tree.north/reflection）。同时新增 4 条攻击帧护栏见 `test/battle-cining-attacks.test.ts`。
- 实机复验：390×844 DPR2 `hud=0` 真 Chromium，`scene.ch01.cining&spot=24,26` 朝上看、`spot=22,26 upRight`、`spot=26,26 upLeft`：三张都清楚显示北池水面（荷叶/芦苇/水纹/落瓣，无树影，无红绸倒影残留），`northImages=0`、`reflectionImageCount=1`（仅南池）、`silkCount=2`、`gardenDebug.standees=84`；后两个机位北池 28/28 格已探索，非白雾遮挡。console 0 error。证据 `.evidence/email/260-b/after/*.png`、`board-north-before-after.jpg`（左邮件原图/右实机 after）、`board-north-after.jpg`、`report-cining-after.json`、`capture-cining-map.mjs`。
- 本轮未提交/推送/发邮件/改 APK。

## 10. 2026-12-20 用户反馈：花坛泥土平涂单调（邮件 261）

用户邮件 uid=261（2026-12-20 11:41，「avm-场景修改」）原文：「花坛的泥土太单调了，想办法用生成素材或者别的方法让它更真实一点。」截图 `.evidence/email/261/img0.jpg`（530×1188）显示南岸三岔的方形花坛与左侧竖长花池：石框里是平坦灰褐色土面。**本轮未调用任何 AI 生成、无计费**，用纯 Pillow + numpy 程序纹理完成，不新增运行时资源 key、不改碰撞/地图数据/遮挡/摆位。

### 10.1 改了什么

- 新增 `tools/cining_soil.py`（固定种子 `20261220`，确定性）：
  - `soil_tile()`：256×256 可无缝平铺土纹。频域整形高斯噪声（天然周期边界）叠出暗湿腐殖土 → 褐土 → 干土 → 暖赭的大色块，再叠中频团粒、细砂颗粒、暗土隙 / 干土碎块、卵石（受光 + 落影）、半埋石屑、碎落叶、细枝与极稀疏苔点；所有元素用环绕坐标绘制，四边无接缝。
  - `paint_soil_bed()`：按原石沿内侧圆角矩形把纹理裁进土面；按花坛坐标给每块土面独立相位 + 独有的大卵石 / 碎叶 / 细枝（不参与平铺，避免重复）；沿边做石沿环境遮蔽（上 / 左重、右 / 下轻）、底缘暖反光、沿边湿痕与零星苔点（随土纹明暗变化，不是规则描边）；植被暗影改为高斯模糊软椭圆（两团错位），裁进土面。
  - `paint_soil_ellipse()`：5g 树池小椭圆土面同源铺纹，同样带沿边遮蔽与湿痕。
  - `--check` 读取已生成 8 块底图，实测 14 块花坛内圈（距土面边 7px）亮度标准差 / 相邻像素梯度 / 颜色数，并验证 256 纹理四边环绕差；`--selftest` 用「平涂土色 + 不透明深绿椭圆」对照证明会判负。
- `tools/compose-cining-map.py`：
  - 5c 花池 / 树池：`rounded_rectangle(..., fill=rgba(P["soil"]))` → `SO.paint_soil_bed(...)`；旧的不透明深绿椭圆 `fill=rgba((36,52,40), 78)`（直接画在 RGBA 画布上，最终 `convert("RGB")` 丢 alpha 后就是一块实心深绿，把土面盖成纯色）→ 同一位置的模糊软植被暗影。
  - 5d 其余 planter（南岸 / 露台 / 南夹道 / 西花院）：同样替换平涂 `P["soil"]` 与 `fill=rgba((34,50,38), 80)` 椭圆。
  - 5g 树池椭圆：`fill=rgba(P["soil"])` → `SO.paint_soil_ellipse(...)`。
  - 土面圆角矩形范围、半径、石沿、牡丹立物摆位 / 数量全部未动（5c `(bx0+8, by0+9, bx1-8, by1-8, r=7)`；5d `(bx0+7, by0+7, bx0+bw-8, by0+bh-8, r=6)`）。

### 10.2 实测（before vs after）

| 指标（14 块花坛内圈） | 改前（平涂 + 深绿椭圆） | 改后（程序土纹） |
| --- | --- | --- |
| 亮度 std | 2.78–6.92（多数 3–6） | 11.8–21.8（均值 ≈15.8） |
| 相邻像素梯度（横向 / 纵向均值） | 0.08–0.37 | 4.24–6.18 |
| 内圈颜色数 | 96–314 | 420–2331 |
| 内圈平均色 | 约 (80–88, 79–85, 66–71) 灰绿褐 | 约 (69–106, 60–92, 46–70) 暖褐，逐块不同 |
| 256 纹理环绕接缝 / 内部相邻列中位 | — | 5.39 / 5.30（行 6.04 / 5.56）同量级 |

- 重生成：`python3 tools/compose-cining-map.py` 4.5s；产物仅 8 张 `terrain-*.webp`、`core/save_cining.webp`（3926→3974 B）变化；`reflection.webp`、4 帧 `silk-*.webp`、10 张立物、石狮图集、`src/world/cining-map.gen.ts` 内容逐字节不变（立物仍 84 处 / 10 类，`pnpm assets:scan` 后 catalog 仅字节 / 修改时间变化）。
- 底图像素差（8 块拼接后 2304×3456，对改前快照）：花坛土面 mask 内平均差 20.55 / max 135（>8 的像素 165,982）；mask 外平均 1.75 / max 21（>8 占 0.18%），仅 WebP 有损重编码的整体细噪（改前 / 改后都经同一 q92 编码），无新增物件、无立物残影。三处旧土面代码（5c/5d/5g）全部替换，不存在漏网平涂。
- 资源：`ch01.cining` 24 张 3,131,992 → 3,185,634 B（+53,642 B，约 3.04 MiB，预算 12 MiB）；8 块底图 346,496 / 343,950 / 244,808 / 250,320 / 325,752 / 275,778 / 312,500 / 292,892 B；资源 key 仍 408 条（未增删任何 key / URL）。

### 10.3 护栏与实机

- 新增 `test/cining-soil-texture.test.ts`（4 条）：合成脚本不再填 `P["soil"]` / 不透明深绿椭圆、5c/5d/5g 三处走纹理且土面范围不变、纹理生成确定性且不联网；`--check` 14 块花坛（5c×7 + 5d×7）内圈 std≥9、梯度≥1.2、颜色数≥按面积下限且明显高于改前上限；纹理环绕接缝不高于内部相邻行列同量级；`--selftest` 反向识别旧平涂并验证同尺寸铺纹通过。
- 实机：390×844 CSS / DPR2 / `hud=0` 真 Chromium，`?stage=scene.ch01.cining&spot=<col,row>&hud=0`，14 个机位覆盖全部 14 块花坛；改前（临时换回旧 8 张 terrain）与改后各 14 张，全部 standees=84、立物 / 花位一致、console 0 error；截图后已换回改后底图并核对 sha256（`RESTORED_OK`）。
- 证据：`.evidence/email/261/after/` 14 张（780×1688）、`before/` 14 张同机位；`board-before-after-email.jpg`（左邮件截图 / 中改前 / 右改后）；`board-bed-closeups.jpg`（4 块代表花坛改前 / 改后特写）；`board-after-beds.jpg`（改后 6 机位联络板）；`after/zoom-email-view-bed.png`（改后实机原像素特写）；脚本 `capture-261.mjs`、`build-boards.py`；`report-before.json` / `report-after.json`、`capture-before.log` / `capture-after.log`；改前底图快照 `before-assets/`。
- 未动：`src/map/rooms/ch01-cining.ts`（ASCII / 地形 / 道具 / 宝箱 / 巡逻）、`src/world/cining-*.ts`、`src/assets/keys.ts`、`bundles.ts`、白雾 / 遮挡 / 碰撞 / 存档、牡丹立物切片。

## 11. 2026-12-20 用户反馈：两座桥与按铃机关美化

用户原话：「把慈宁宫两座桥还有按铃的机关美化一下，可以生成素材。」

### 11.1 改前实机判断

390×844 CSS / DPR 2 / `hud=0` 实机（`.evidence/cining-bridge-bell/before/`）确认三处明显偏平：

- 两座半桥由 `CiningBridgeVisual` 在运行期把 512×160 石板纹理与 320×48 栏板纹理直接拉伸到 672×288 / 672×46，只有平涂渐变、直线分缝与两根横条栏杆，放在细腻的池水/宫墙/砖地之间像矢量色块；
- 东桥座铜铃只有 `scale*0.62 ≈ 60` 设计 px，压在一块椭圆程序石台上；
- 西桥座的石花也是同尺寸的 60px 小图标，与铜铃是一对，单改东边会一头新一头旧。

判定、碰撞、交互半径（西 `[15,43]` / 东 `[33,43]` 格点 160px）、音效、存档、白雾均属既有契约，**本轮一律不改**。

### 11.2 素材（Seedream 5.5 原生 Alpha，3 任务 3 张）

| 用途 | job | 有效区 | 入库文件（WebP q92） |
| --- | --- | --- | --- |
| 两座半桥共用 | `imxvj6d2if3fc0c` 汉白玉石桥（正交俯视） | 1901×711 | `puzzle/bridge.webp` 1432×576（设计 716×288 的 2×：7×3 格 + 每端 0.23 格搭接；见 §11.6；已调色，见 §11.7），191,480 B |
| 东桥座（按铃） | `imxvj6d2o70233c` 须弥座钟架 + 青铜古钟 | 1438×1842 | `puzzle/bell-seat.webp` 400×512（已调色），70,044 B |
| 西桥座（对仗） | `imxvj6d2u7c5978` 须弥座 + 石雕莲花按压机关 | 1666×1480 | `puzzle/stone-seat.webp` 504×448（已调色），71,946 B |

- 来源与完整提示词见 `docs/ASSET-CREDITS.md` §42；本地后处理脚本 `tools/build-cining-puzzle-assets.py`（清 1px alpha 噪 → 裁边 → LANCZOS 等比缩放 → 透明画布 → q92 WebP；`--check` 校验），不联网、不重绘内容。
- 资源：`CINING_ASSET_KEYS.map.puzzle.{bridge,bellSeat,stoneSeat}` → `ch01.cining` 三条（`img.map.ch01.cining.puzzle.*`，tags `map/cining/puzzle`），`pnpm assets:scan` 后 catalog 418→421 文件；资源键 409→412，`ch01.cining` 24→27 张（3,185,634→3,519,104 B，约 3.36 MiB / 预算 12 MiB；调色后字节）。

### 11.3 运行期改动

- **两座半桥**：`CiningBridgeVisual` 不再运行期烘焙石板/栏板纹理，直接显示 `map.puzzle.bridge`（`setDisplaySize(length + 2×0.23×tile, deckH)`，见 §11.6），东西两半桥共用同一张（同一光源）；`ciningBridgeVisualState` 决定的沉 34px / alpha 0.22 / 升起原位 alpha 1、760ms `Cubic.Out` 上浮、泡沫环、水光与 `reduced` 直接落位全部保持原实现。旧 `__avm.cining.c4.bridge.deck/edge` 纹理不再生成。
- **铜钟桥座**：`CINING_BRIDGE_SEAT_ART.east` 高 1.72 格（≈165 设计 px）、宽高比 400/512≈0.781（≈129 设计 px）、底座下沿在 `at.y+0.36` 格；`CINING_BRIDGE_SEAT_ART.west` 石莲高 1.06 格（≈102 设计 px）、宽高比 504/448=1.125（≈115 设计 px）、底座下沿 `at.y+0.30` 格。两者都在 `LAYERS.props+2..4`（接地软影 / 呼吸光晕 / 立物），低于白雾与角色层；旧椭圆石台、`bakeStoneFlower`、`stoneFlower` 纹理删除。
- **反馈**：未触发时暖金光晕呼吸；真实按 E 摇铃 → 铜钟整座横摆 2.5px（Elastic.Out 720ms）+ 两圈 820ms 暖金椭圆声纹自钟身外扩（画在 `LAYERS.effects`，站在铃正南被角色挡住时也不会丢反馈）+ 光晕 0.85→0.16；按石莲 → 立物下沉 5px 后 `Back.Out` 弹回。`reduced` 不摆不动、只留静态光。门锁上的小铜铃（`CiningLockVisual`，`bakeBell`）保留未动。

### 11.4 实机对照与动态证据

![两桥与桥座前后对照（左改前 / 右改后）](images/cining-bridge-bell/board-bridge-before-after.jpg)

![东桥与铜铃桥座前后对照（左改前 / 右改后）](images/cining-bridge-bell/board-bell-before-after.jpg)

![改后实机六景](images/cining-bridge-bell/after-contact.jpg)

- 动态 GIF（240 宽、96 色）：[铜铃摇响（真实 E 键，约每 130ms 一帧）](images/cining-bridge-bell/bell-ring.gif) · [石莲按下后西桥从水下升起（为 GIF 取证把 tween 放慢到 0.3×；游戏内仍是 760ms）](images/cining-bridge-bell/bridge-raise.gif)；逐帧条：[铃](images/cining-bridge-bell/frames-bell-ring.png) / [桥](images/cining-bridge-bell/frames-bridge-raise.png)。深色底素材原件：[assets-preview.jpg](images/cining-bridge-bell/assets-preview.jpg)。
- 真实交互复验（`.evidence/cining-bridge-bell/verify-ring.mjs`，390×844 DPR 2 `hud=0` 真 Chromium，真实 `KeyE` 按下/抬起）：东侧 `eastDoor=true` → 站 `(34,43)` 朝左按 E → `eastBridge=true`，出现摆铃/声纹；西侧 `westDoor=true` → 站 `(14,43)` 朝右按 E → `westBridge=true`；`checks.pass=true`、console `errors=[]`。位置选取原因：交互判定仍用格点 `[33,43]`/`[15,43]` 中心 160px，`(34,43)`/`(14,43)` 在半径内且角色不遮住大半座桥座，便于同图看到铃/石莲本体。
- 实机截图（`.evidence/cining-bridge-bell/after/`，10 张，0 console error）：两桥未升/已升、西桥近景+石莲、东桥近景+铜铃、铃门关闭/开启、铃座升起后；改前同机位在 `before/`（10 张）。动态帧在 `.evidence/cining-bridge-bell/frames/`（`ring/` 12 帧、`raise/` 18 帧，`timing.json`）。

### 11.5 护栏与复验

- `test/cining-puzzle-art-assets.test.ts`（10 条）：三个 key 进 `ch01.cining` 且 URL/文件存在；WebP 带透明通道、尺寸 1432×576 / 400×512 / 504×448、体积上限、单边 < 2048；桥 = 716×288 设计的 2×（7 格 + 每端 0.23 格搭接，`CINING_BRIDGE_OVERLAP_RATIO=0.23`）；两桥座显示尺寸 1–2 格高 / 0.9–1.5 格宽；源码断言 `CiningBridgeVisual` 用 `map.puzzle.bridge` 且不再 `ensureCanvas` 烘焙桥面、`CiningBridgeSeatVisual` 用 `CINING_BRIDGE_SEAT_ART`、无旧 60px 图标与 `fillEllipse`、声纹 `setDepth(LAYERS.effects)`；旧 `bakeStoneFlower`/`stoneFlower` 已删但门锁用的小铃保留；脚本登记 3 个 job、q92 与 `GRADE`/`grade_image` 调色。
- `test/cining-puzzle-layout.test.ts` 的「机关美术」清单同步：不再要求 `bakeStoneFlower`，改断言 `CINING_ASSET_KEYS.map.puzzle.bridge` / `CINING_BRIDGE_SEAT_ART` 已接入。
- `test/cining-puzzle-bridge-visual.test.ts` 原 15 条行为护栏不改仍全绿（沉 34px / alpha 0.22 / 760ms / reduced / 同步）。
- `pnpm check`：类型检查通过；251 个测试文件 / 2664 条用例全绿；`assets:check` 412 key / 412 url 通过。`pnpm build` 成功（Vite 产物，既有 chunk 体积提示仍在）。
- 本轮未动：48×72 路线、九巡逻点、20 箱、门/桥/铃/四狮判定与音效、白雾三态、碰撞与角色素材、存档结构。未重打 APK。

### 11.6 追加修复：桥边缘与池塘边上的缝隙（2026-12-20 实机反馈）

用户原话：「这个桥边缘和池塘边上有缝隙」。

- **根因（量过贴图 alpha）**：初版 `bridge.webp` 是把裁边后的 1901×711 桥图等比塞进 1344×576 画布后显示的（设计 672×288 的 2×）。艺术区只占中间 1344×503——上下各留 18 / 18.5 设计 px 透明边；左右两端又各有约 18 设计 px 的斜切圆角（alpha 覆盖从端点的几十 px 渐增到整列）。结果：桥格高 288px 里只有 251px 有画，北/南两侧各露一条水；两端实体桥面比格线缩进约 18px，桥端与岸沿（col 15/33 边框石）及中轴石沿（cols 23/25）之间各露出一条水缝。
- **修法**：`tools/build-cining-puzzle-assets.py` 的桥规格改为把裁边后的艺术区直接铺满 **1432×576**（相对等比横向收窄约 7%，可接受）；运行期 `CiningBridgeVisual` 新增 `CINING_BRIDGE_OVERLAP_RATIO = 0.23`，以 `setDisplaySize(length + 2 × 0.23 × tile, deckH)` 显示——即 672×288 的 7×3 格带每端再向外铺 22px。竖直方向艺术区正好铺满 3 格高；水平方向实体桥面抵到格线（每端还压过约 3px），斜切端叠在岸沿 / 中轴石沿上，透明角露出的是岸石而不是水。
- **产物更新**：`public/assets/img/map/ch01/cining/puzzle/bridge.webp` → 1432×576（尺寸沿用至今；色调与最终字节/哈希见 §11.7）；资源键仍 412。
- **护栏**：`test/cining-puzzle-art-assets.test.ts` 更新为 1432×576、`CINING_BRIDGE_OVERLAP_RATIO === 0.23`、源码必须 `setDisplaySize(artLength, deckH)`（`test/cining-puzzle-bridge-visual.test.ts` 原 15 条行为测试不改仍全绿）。
- **实机复验**（390×844 DPR 2、`hud=0`，`.evidence/cining-bridge-bell/after/` 已替换为修后 10 张）：`pond-bridges-up` 两桥从北岸铺到南岸、两端搭在中轴/岸沿石上；`west-bridge-seat`/`east-bridge-close` 同机位放大后岸沿、中轴、桥端之间不再见水缝；`east-bridge-close` 放大图 `.evidence/cining-bridge-bell/zoom-after2-join-east-bank.png`、中轴放大 `zoom-after2-join-causeway.png` 可直接对照。真实 E 键验证东侧摇铃/西侧石莲升起仍 `pass=true`、console 0 error；动态 GIF 与对照板已同步重生成（`docs/images/cining-bridge-bell/`）。
- 未改判定、碰撞、交互半径、上浮/下沉/泡沫/减弱动效与两桥座素材。

### 11.7 调色：让桥与桥座融入场景（2026-12-20 实机反馈）

用户原话：「你调一下色调，感觉在场景里有点突兀。」

- **量化偏差**（390×844 实机截图采样）：调色前桥面受光区约 RGB(219,202,182) / 饱和度 0.24 / 亮度 0.80，东桥 deck 约 (245,220,191) / 0.22 / 0.88；而周边青灰宫砖约 (108,122,122) / 0.12 / 0.47、岸沿石约 (176,156,143) / 0.19 / 0.63、石莲座约 (148,140,126) / 0.17 / 0.55。桥是画面里最大块的亮暖色，确实比宫苑石材亮 1.3–1.7 倍、也更黄。
- **修法**：`tools/build-cining-puzzle-assets.py` 新增确定性 `grade_image()`（只动 RGB，alpha 不动；sRGB 空间：保亮度去饱和 → 冷白平衡乘子 → gamma/gain 压高光）与 `GRADE` 表；在裁切/缩放之后、存 WebP 之前执行，不调用生成、不重绘内容。
  - 桥 `desat 0.58, cool (0.985, 1.0, 1.03), gamma 1.2, gain 0.86` → 调色后实机桥面约 RGB(180,173,167) / sat 0.16 / lum 0.68，东桥 deck 约 (199,188,177) / 0.12 / 0.74，回到「略亮于周边、但同属一套石材」的范围。
  - 铜铃桥座 `desat 0.8, cool (0.99, 1.0, 1.025), gamma 1.05, gain 0.96`，石莲桥座 `desat 0.82, cool (0.99, 1.0, 1.025), gamma 1.03, gain 0.97`：轻压艳度、统一略冷的白平衡，保留朱漆钟架、鎏金古钟与石莲的材质辨识度。
- **产物**（同 job、同尺寸、已入库）：`bridge.webp` 191,480 B（sha256 `e6fe3d68a5309855a51aae0b2a0ec3e7bc822086cd38f1580a65c4cb3d33e6d2`）；`bell-seat.webp` 70,044 B（`da71418330a48d9b28d4a4e1b24aa4730f4a77cd6cf9444e602b8419120609f9`）；`stone-seat.webp` 71,946 B（`abbd3ce90f8185d4eebdbae566a4ae4f26a87ab93bff0b6b23d7c8cc634cd436`）；`ch01.cining` 27 张共 3,519,104 B（约 3.36 MiB）。`--check` 校验产物 sha256。
- **复验**：390×844 DPR 2 `hud=0` 实机同机位（`after/` 替换为调色后 10 张，`after-pregrade/` 保留调色前 10 张）：`west-bridge-seat`、`east-bridge-bell`、`pond-bridges-up` 的桥面/栏杆/桥座与周边砖地、池沿、铜钟的冷暖关系明显靠拢，桥不再是最亮最黄的一块；`east-bridge-bell` 里铜钟仍是最醒目的可交互物件。真实 E 键摇铃/按石莲升起仍 `pass=true`、console 0 error；动态 GIF 与两张 before/after 对照板已同步重生成。护栏：`test/cining-puzzle-art-assets.test.ts` 追加「脚本登记 GRADE/grade_image 调色」1 条（共 10 条），`pnpm check` 全绿。
- 未动：桥/桥座的几何/尺寸/搭接、判定、碰撞、交互半径、动画与音效。

### 11.8 追加：桥两端拉直，桥边与池塘边完美贴合（2026-12-20 实机反馈）

用户原话：「还有，可以用一下变形拉伸工具，把桥的左右两边拉竖直，让桥边和池塘边完美贴合起来。」

- **背景**：§11.6 的做法是「桥图铺满 3 格高 + 每端向外多铺 0.23 格（22px）」，把斜切端搭在岸沿/中轴石沿上——缝没了，但桥边仍是斜切端压在石沿上，不是垂直直边。用户要求把左右端拉直、正好贴合池岸边线。
- **做法**（`tools/build-cining-puzzle-assets.py` 新增 `straighten_ends()`，2026-12-20）：逐行取 alpha>16 的横向范围 [l, r]；若该行横向覆盖 ≥72% 画宽（桥面/栏杆的主体行；顶部望柱尖与底部零碎装饰行保持原样），把该行内容沿 x 线性重采样铺满 [0, W-1]，两端 alpha 置 255。共 554 行被拉直（左/右两列各 554 行不透明）。桥图改为 **1344×576**（= 7×3 格 672×288 的 2×，铺满整格、不再搭接、无上下透明边）；`CiningBridgeVisual` 恢复 `setDisplaySize(length, deckH)`，删除 `CINING_BRIDGE_OVERLAP_RATIO`。
- **产物**：`puzzle/bridge.webp` 1344×576，168,744 B，sha256 `6ac1391fce373f685092bf1df9003a8547900f70d2b78d004f25c171a8437d09`（`bell-seat`/`stone-seat` 未动）；`--check` 对桥改验左右列不透明（左/右各 554 行）。护栏 `test/cining-puzzle-art-assets.test.ts` 同步。
- **实机**：390×844 DPR 2、`hud=0` 同机位（`.evidence/cining-bridge-bell/after/` 已替换）：`pond-bridges-up`、`west-bridge-close`、`east-bridge-close` 放大后岸沿、中轴石沿与桥端之间无可见水缝；桥端为垂直直边正好落在格线。放大对照见下图。真实 E 键摇铃/按石莲仍 `pass=true`、console 0 error。

![拉直后桥端与岸沿/中轴衔接放大](images/cining-bridge-bell/join-after.jpg)

## 12. 2026-12-20 用户反馈：断桥池树倒影删掉，换会游动的锦鲤

用户原话一：「这个池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」（南池/断桥池 `reflection.webp` 是两张海棠倒影合成的大贴片，位置在池心桥两侧，而两株实体海棠远在西南院角 (8,54) 与东南院角 (43,56)，池边看不到树。）
用户原话二：「你这鱼要是不会动可以生成序列帧，我不缺视频生成额度，不用给我省。」（第一版锦鲤只有静态图沿轨迹平移/转向，鱼身不会摆。）

### 12.1 删掉的东西

- 南池 `reflection.webp`（912×528，73,702 B）整套删除：`CINING_ASSET_KEYS.map.reflection`、`ch01.cining` bundle 条、`public/.../reflection.webp`、`CINING_MAP_REFLECTION`（`cining-map.gen.ts`）、`tools/compose-cining-map.py` 的 `make_reflection`/`draw_reflection`/生成/导出/打印、`CiningGarden` 的 `reflection` 字段/`buildReflection()`/倒影轻摆/`destroy` 复位全部移除；`debug()` 改为 `koi: 8`。`CINING_GATES.reflection`（桥格集合，与贴图无关）保留。北池两态倒影早于邮件 260 已删——**现在南北池都没有树倒影**。`compose-cining-map.py` 重跑只改 `cining-map.gen.ts`（少 3 行），8 块底图/红绸/立物/缩略图字节不变。
- 复原口径（护栏已改）：`test/cining-garden.test.ts` 断言 keys/bundle/catalog/gen/脚本/运行期/public 均无 `reflection` 残留；`test/cining-garden-north.test.ts` 构造图像清单 = 8 底图 + 8 锦鲤 + 2 红绸 + 立物。

### 12.2 换上的东西：8 条锦鲤 + 4 段真实游动序列

- **静图源**：Seedream 5.5 原生 Alpha 2×2 四色（`imxvkhayp55e7b6`，1 张 / 1 次计费）→ `tools/build-cining-koi-assets.py` 切成 4 张（`assets-src/cining-polish/koi/koi-{0..3}.png`，高 200px），作序列首帧的源素材。
- **游动序列**：用户点名「不用给我省」视频额度 → 红白/橙金/三色/墨鲤**各 1 个 MiniMax-H3 序列 job**（5s、1080P、纯绿幕首帧 1080²、俯视原地游动：尾柄左右摆带动尾鳍扇动、胸鳍划水、鱼身轻微 S 形扭动、头始终朝上、镜头固定）：`smxvkqehy7e68a6` / `smxvkqei56646fc` / `smxvkqeicffdb3f` / `smxvkqeii490073`（4 段视频均 succeeded，5.17s）→ `runSequenceFrames({count:24})` 抽 24 帧 + 抠像（1080×1080，`keyed/f00..f23.png`）。提示词、keying 参数与帧数据见 `docs/ASSET-CREDITS.md` §43。
- **sprite strip**：`tools/build-cining-koi-anim.py` 逐帧取 alpha 包围盒 → **整条统一缩放**（s=0.2538/0.2370/0.2515/0.2500，不逐帧改大小）→ 按包围盒中心对齐（去掉视频平移漂移、保留摆尾扭身）→ 轻微调色 → 24 帧拼成 **单帧 128×176、整张 3072×176** 的 4 张 WebP（`koi/koi-swim-0..3.webp`，162,680 / 152,512 / 167,796 / 138,266 B，合计 621,254 B）。`CINING_ASSET_KEYS.map.koi` 4 个 key 不变、URL 指向 swim strip。
- **运行期**：`src/world/cining-koi.ts` 纯逻辑（`CINING_KOI_BANDS` 4 条永久水带不含桥面 rows42–44；`CINING_KOI_PLAN` 8 条：每条水带 2 条、4 花色交错、72–92 设计 px；`ciningKoiPose(spec,tMs)` 利萨如轨迹+朝向+±0.05rad 摆尾；`CINING_KOI_ANIM = {frameW:128, frameH:176, frames:24, frameMs:90}`）。`CiningGarden.prepareKoiFrames()` 给 4 张 strip 登记 24 个帧切片（`texture.add` 只做一次）；`buildKoi()` 按 plan 摆 8 条（深度 `LAYERS.props+2`，水纹之上、桥面/白雾/角色之下）；`update()` 在非 reduced 时按 `this.time` 同时更新轨迹位置、朝向和帧号（`Math.floor(this.time/90 + 各鱼错开相位) % 24`，帧号不变不重复 setFrame）；`reduced` 停在 t=0 姿态 + 第 0 帧；世界暂停不推进。
- **资源/包**：`ch01.cining` 24→30 张（−reflection、+4 锦鲤 strips、桥/铜铃/石莲三张换新）；最终 4,043,920 B（约 3.86 MiB / 预算 12 MiB）；资源键 412→415，catalog 421→424 文件。

### 12.3 实机对照与动态

![断桥池：删掉树倒影，换成会游动的锦鲤（左改前 / 右改后）](images/cining-koi/board-pond-before-after.jpg)

![两桥未升水位同机位（左改前有树倒影 / 右改后干净水面 + 锦鲤）](images/cining-koi/board-pond-down-before-after.jpg)

![改后四机位实拍：北池视角 / 南池视角 / 西岸 / 东岸](images/cining-koi/koi-contact.jpg)

- 动态 GIF：[锦鲤在池中游动（游戏实机 12 帧，约 8s）](images/cining-koi/koi-swim.gif) · [单条锦鲤 24 帧游动循环（2× 放大，条图直出）](images/cining-koi/koi-cycle.gif)。sprite strip 预览（4 条鱼 × 6 个关键帧）：[koi-assets.jpg](images/cining-koi/koi-assets.jpg)。
- 取证（`.evidence/cining-koi/`，390×844 CSS / DPR 2 / `hud=0` 真 Chromium）：`capture.mjs --tag=after` 六机位（pond-bridges-down / pond-center-up / pond-center-down / pond-bridges-up / west-bank-look-pond / east-bank-look-pond，全部 `koi=8`、`koiImages=8`、`reflectionImages=0`、console 0 error）；`capture-frames.mjs` 12 帧游动 GIF；`seq-contact.jpg` 4 条鱼各 5 个关键帧的抠像序列对照；`anim-preview.png` / `koi-cycle.gif` 单条 24 帧；改前同机位在 `.evidence/cining-bridge-bell/after-pregrade/`（有树倒影）。
- 未动：水带以外的通行/碰撞（锦鲤只是表现层，不参与判定）、桥/门/铃/四狮判定、交互半径、音效与存档。`reduced` 下锦鲤静止、红绸停第 0 帧。

### 12.4 复验

- `test/cining-koi.test.ts` + `test/cining-garden.test.ts` / `-north` / `-layers` 更新全绿；`pnpm check`：**252 个测试文件 / 2672 条用例全绿，`assets:check` 415 key / 415 url 通过**；`pnpm build` 成功。
- 实机：见 §12.3；真实 E 键摇铃/按石莲仍 `pass=true`。

## 13. 2026-12-20 用户反馈：游鱼被半透明水面遮挡、被荷叶/水草/芦苇遮挡（邮件 268）

用户原话：「游鱼在水中时应该被半透明的水遮挡。并且和荷叶、水草等装饰物重叠时，应该被装饰物遮挡，而不是游到荷叶上面。」截图 `.evidence/email/268/img0.jpg`：南池西半北带的红白锦鲤整条叠在荷叶丛上，看起来浮在叶面。

### 13.1 改前定位（哪些是烘焙、哪些是独立 standee）

- **锦鲤**：`CiningGarden.buildKoi()` 8 条全在 `LAYERS.props+2=102`，在底图（`LAYERS.background=0`）之上；自身无任何 alpha 衰减。
- **水面**：`tools/cining_art.py` 的 `draw_water_region()` 把水色渐变/波纹/浮瓣直接画进 8 块地形底图（0），运行期只有 `props+1=101` 的静态微光水纹 Graphics 在鱼下——鱼与「水色」之间没有半透明层，鱼直接浮在水面之上。
- **荷叶（烘焙）**：`tools/compose-cining-map.py` 用 `bake_sprite("lotus", ...)` 把 6 簇荷叶烘进 `terrain-2/3/4/5`（南池西/东各 2、北池 2），永远在鱼下面 → 鱼游过就盖住荷叶，即用户截图现象。
- **芦苇（独立 standee）**：8 丛 `reeds` 是 `CINING_MAP_STANDEES` 独立精灵，根格全在水内（西 3、东 3、北 2），深度 `ciningPropDepth(y)=1289–1577`（角色/立物同表），本来就高于锦鲤(102)且在白雾(500)之上按三态 reveal；本次不改其逻辑，只用护栏确认新增层级仍在其下。
- **其它**：北池没有鱼（`CINING_KOI_PLAN` 8 条都在南池四条水带），但有 2 簇荷叶 + 2 丛芦苇；`petals` 落瓣堆仍烘在陆上底图，不在水面遮挡范围。

### 13.2 改法（唯一深度真值 + 两个真实图层）

- **唯一真值** `src/world/cining-water.ts`：`CINING_WATER_LAYERS = { ripples: props+1(101), koi: props+2(102), surface: props+2.2(102.2), decor: props+2.4(102.4) }`，`CINING_BRIDGE_DECK_DEPTH = props+3(103)`，`CINING_WATER_SURFACE = { color: 0x4c7b74, alpha: 0.30 }`（冻结常量），并提供 `ciningWaterDepthOrder()` / `ciningWaterLayersOrdered()` 纯函数供单测与诊断。大顺序：`background(0) < ripples(101) < koi(102) < surface(102.2) < decor(102.4) < bridgeDeck(103) < fog(500) < characters(1000–1900，reeds 1289–1577)`。
- **半透明水面罩层**：`CiningGarden.buildWaterSurface()` 新增一块静态 Graphics，`fillStyle(0x4c7b74, 0.30)` 后按 `CINING_MAP_WATER_RECTS` 给 3 处水池整矩形 `fillRect`——南池西半 `[16,39,23,48]`、北池 `[21,22,28,26]`、南池东半 `[26,39,33,48]`。颜色是池塘水面底图实测中位色调（青绿 #4c7b74，与 `cining_art.P` 的 `water_deep (19,62,72)` / `water_shallow (88,152,138)` 同色系），3 池完全一致；**不改鱼本体 alpha/tint**，鱼仍能看清红白/橙金/三色/墨鲤花色与游动。
- **荷叶拆层**：`compose-cining-map.py` 新增 `deco_img` 透明层，6 簇 `bake_sprite("lotus",...,target=deco_img)` 从底图拆出，同上 `draw_light_wash(preserve_alpha=True)`；导出 4 块非空 `water-deco-{2,3,4,5}.webp`（1152×864 RGBA，共 56,870 B）→ `CINING_ASSET_KEYS.map.waterDecor` + bundle `ch01.cining` + `CINING_MAP_WATER_DECORS`；`CiningGarden.buildWaterDecor()` 按底图同坐标/同 `setDisplaySize(2304,1728)`/`setDepth(CINING_WATER_LAYERS.decor)` 铺放。合图与改前旧底图逐像素对拍：全图平均绝对差 0.485/255（仅 WebP 二次有损误差）；改前荷叶位置 `terrain-2..5` 已还原为水色（如 (1728,4003) 改前旧底图 (39,63,41) 绿 → 新底图 (65,116,112) 水色，deco 层同点 (35,64,36) 绿）。
- **芦苇/桥/雾/角色**：芦苇 standee 未改（始终 ≥1289）；C4 桥面容器仍 `LAYERS.props+3=103`（未升起沉水 alpha 0.22），水槽/门扇 `props+4..+7` 不变；白雾仍在 500/501 三态遮罩整池、荷叶层在雾下随底图显隐；未探索剪影、其它立物 84 处/10 类与角色遮挡均未动。`debug()` 新增 `waterSurfaceRects: 3`、`waterDecorBlocks: 4`。

### 13.3 实机对照、动态与像素证据

![西桥 t≈8.0s：左改前红白锦鲤压在荷叶上 / 右改后被荷叶盖住并沉在水色下](images/cining-water/board-koi-under-lotus-west.jpg)

![东桥 t≈28.6s：左改前三色/墨鲤压在荷叶上 / 右改后被荷叶盖住，空水域鱼仍可辨](images/cining-water/board-koi-under-lotus-east.jpg)

![西桥池面动态关键帧：鱼游近荷叶→被叶遮住→从叶下游出](images/cining-water/koi-under-lotus-west.gif)

- 真 Chromium headless 390×844 CSS / DPR 2 / `hud=0`，预览内存升桥+标已探索（不写存档/进度，`saveGuard` 三槽与 `avm.progress.v1` 改前=改后）；新端口 5202；`after/`、`after-reduced/`、`frames/`、`report.json` 全部位于 `.evidence/email/268/`。
- **运行期深度快照**（`report.json.layers`，真实 children 对象）：koi 8 张全 `102`（`koi0..3` 各 2）；`waterSurface` Graphics `102.2`；`waterDeco2..5` 4 张全 `102.4`（世界 x/y/显示 2304×1728 与底图分块一致）；桥面 Container 2 个 `103`（西 x1872、东 x2832，y4210）；白雾 Image `cining-fog` `500`；芦苇 8 丛深度 `1289–1577`；玩家 depth 1881。断言链 `102<102.2<102.4<103<500<min(reeds)` 通过。
- **像素级遮挡证据**（`pixel-evidence.json`；以各快门内实时鱼中心取 ±9px 方框，世界→屏 `×780/720`）：
  - 西桥 t≈8.0s 红白鱼 (1731,3898)：改前 patch 暖色鱼像素占比 **74.5%**、荷叶绿 5.0%、均值 RGB (145.1,96.5,88.6)；改后暖色鱼 **0%**、荷叶绿 **100%**、均值 (76.4,128.3,77.6)；该点 `water-deco` alpha=255（不透明荷叶覆盖）。
  - 东桥 t≈28.6s：三色鱼暖色占比 12%→0%、绿叶占比 46%→100%；墨鲤黑色占比 81%→0%、绿叶 12%→100%；南带墨鲤混合色→绿叶 98%。
  - 开阔水域橙金鱼 (1720.8,4442.4)：改前均值 (162.8,140.1,119.9) → 改后 (153.4,145.4,127.4)；按 `after = before×0.70 + 局部水色×0.30` 预测 (150.1,144.6,128.5)，各通道误差 **3.3 / 0.8 / 1.1**；鱼与周围水面色差 54.2→40.2（保留 **74.2%**，仍能看清花色/轮廓/游动）。
  - 芦苇：东桥 t≈5.3s 三色鱼中心落在东北芦苇 (2957,3917) 的不透明像素（alpha=255）后，西桥 t≈48.4s 红白鱼落在西北芦苇 (1651,3917) 后；两张改前（HEAD 临时 worktree 同机位）与改后均显示被芦苇遮挡（改前已经是正确遮挡，本次证明新增荷叶层 102.4 没有反过来盖住芦苇 1289+）。
  - 北池（无鱼）：3 处水面矩形统一罩层；2 簇荷叶仍在 decor 层，改后截图 `after/north-pool.png` 与对照板 `board-north-pool.jpg` 确认荷叶完整、水色略深一档；`reduced` 三张截图确认静态姿态下鱼仍被荷叶/水面遮挡。
- 减弱动效：`prefers-reduced-motion: reduce` 实机 `reduced-west/east/north-*.png`；`report.reducedStatic` 证明 900ms 内 8 条鱼位置/朝向/帧完全不变（第 0 帧），水面/荷叶/芦苇深度不变；`board-reduced.jpg` 为常态 vs reduced 同机位对照。

### 13.4 护栏与复验

- 新增 `test/cining-water-occlusion.test.ts`（10 条）：深度契约顺序/负例/冻结参数；三池水面罩层 tiles/fillStyle/alpha；8 鱼全在 koi 层且仅在四条水带；4 块荷叶层坐标/尺寸/深度/白雾角色顺序；素材 key/bundle/文件 1152×864 RGBA/体积、合成脚本 `target=deco_img`/`preserve_alpha=True`；6 簇分布（西2/北2/东2）；8 丛芦苇根格全水内且深度 >荷叶>白雾；真实轨迹与 4 个南池荷叶簇 + 南池 6 丛芦苇必有重叠（含 t=0 fish0/fish6 锚点）；reduced 层级/静态帧。
- 更新 `test/cining-koi.test.ts`（koi 深度改契约层）、`test/cining-garden.test.ts`（源码 Guard 加 CINING_WATER_LAYERS/水面/荷叶 + keys 含 waterDecor）、`test/cining-garden-north.test.ts`（图像清单 8+8+2+84+4=106，鱼深契约层）。
- 复验命令：`pnpm assets:scan`（427 文件）→ `pnpm assets:check`（419 key / 419 URL）→ `pnpm typecheck` → `pnpm vitest run …`（8 文件 98 条）→ `pnpm check`。完整结果见 `docs/CINING-IMPLEMENTATION.md` §268 与 `.evidence/email/268/`。`node .evidence/email/268/verify-mail-268.mjs` PASS（checks: layers/previewNoSave/reducedStatic，console 0 error，29 张截图/关键帧）→ `python3 .evidence/email/268/make-evidence.py` 生成对照板/GIF/像素报告。
- 遗留/边界：仅表现层，不改通行/碰撞/交互/存档；北池本来无鱼；荷叶在南池西/东各 2 簇中，鱼中心只在其中 3 簇会完全穿过不透明叶片（南带西侧簇仅鱼身包络与叶缘相交），但所有重叠时遮挡顺序统一由图层保证；C4 门扇（props+2=102）位于陆地不在池面，桥面容器 103 高于荷叶 102.4，C4 水槽 104/105 高于桥面，无冲突。

## 14. 2026-12-20 用户反馈：石灯宽高减半（邮件 270）

用户邮件 uid=270（主题「avm-慈宁宫修改5」）原话：「这个灯以及所有一样的灯，宽高都调整到原本的一半。」
截图 `.evidence/email/270/img0.jpg`：南露台东侧 col38 两座同款石灯（道具格 `[38,61]` / `[38,68]`）列在主角右侧，灯体明显比主角大一圈；下方第二座同款灯同列，用于确认「所有一样的灯」都要改。

### 14.1 改前定位与唯一真值

- **生成链路**：`tools/compose-cining-map.py` 读 C1 `src/map/rooms/ch01-cining.ts` 的 `CINING_PROPS`（8 个 `kind: 'lantern'`），从既有切片 `assets-src/cining-polish/slices/lantern.png` 取自然尺寸 82×140；旧版 `add_standee()` 固定按源图 2× 写 `w/h`（164×280 设计 px）并用源 alpha 直接算白雾探针，底图里另用 `A.draw_contact_shadow(img, cx+4, cy+34, 26, 10, alpha=88)` 烘出根脚接触影。生成器最后重写 `src/world/cining-map.gen.ts`（`CINING_MAP_STANDEES`）。
- **唯一真值**：`tools/compose-cining-map.py` 新增 `STANDEE_DISPLAY_FACTOR = { "lantern": 0.5 }`（相对默认 2× 显示的倍率）。`add_standee()` 按倍率把 alpha 占位从 82×140 等比缩到 41×70 再算探针，`w/h = aw*2/ah*2`（82×140 设计 px）；根底锚点 `x/y`（`cx, cy+34`）与锚定格 `col/row` 保持不动。底图接触影同比减半：`cx+2, cy+34, rx=13, ry=5`（`alpha=88` 不变）——只影响含石灯投影的 `terrain-2/3/6/7.webp`。**不重切、不重生成石灯素材**：`public/assets/img/map/ch01/cining/standees/lantern.webp` 仍为 82×140，运行时按 1× 源图显示（不再 2× NEAREST）。
- **生成物**：`python3 tools/compose-cining-map.py` 重跑后 8 座石灯在 `CINING_MAP_STANDEES` 全部 `w: 82, h: 140`，x/y/col/row 与 `flip:false` 逐项不变；探针从旧 9 格（跨 col±1、含 row-3）收敛为锚定格 3 行 3 格（权重 `0.533 / 0.12 / 0.053`，合计 0.706）。8 座坐标、深度与探针清单：

| # | 根底锚点 x,y（设计 px） | 道具格（ASCII `o`） | 锚定格 col,row | 深度 `ciningPropDepth(y)` | 探针（col, row, weight） |
|---:|---:|---:|---:|---:|---|
| 1 | 528, 2996 | 5, 30 | 5, 31 | 1390 | (5,30,0.533) (5,31,0.12) (5,29,0.053) |
| 2 | 1008, 5972 | 10, 61 | 10, 62 | 1778 | (10,61,0.533) (10,62,0.12) (10,60,0.053) |
| 3 | 1008, 6644 | 10, 68 | 10, 69 | 1865 | (10,68,0.533) (10,69,0.12) (10,67,0.053) |
| 4 | 1296, 2132 | 13, 21 | 13, 22 | 1278 | (13,21,0.533) (13,22,0.12) (13,20,0.053) |
| 5 | 3408, 2132 | 35, 21 | 35, 22 | 1278 | (35,21,0.533) (35,22,0.12) (35,20,0.053) |
| 6 | 3696, 5972 | 38, 61 | 38, 62 | 1778 | (38,61,0.533) (38,62,0.12) (38,60,0.053) |
| 7 | 3696, 6644 | 38, 68 | 38, 69 | 1865 | (38,68,0.533) (38,69,0.12) (38,67,0.053) |
| 8 | 3888, 3092 | 40, 31 | 40, 32 | 1403 | (40,31,0.533) (40,32,0.12) (40,30,0.053) |

- **不变项**：石灯不是碰撞体，挡路仍只由 `CINING_ROOM_ASCII` 的 8 个 `o` 格 + `CINING_PROPS` 决定（`CiningGarden` 不读立物尺寸做通行判定）；深度仍由 `ciningPropDepth(y)` 按根脚 y 与角色同表排序；白雾三态仍由 `prepareCanopyReveal` / `ciningRevealForPreparedCanopy` 的根脚/邻域/探针规则给出（unknown 隐藏 alpha 0、explored 淡出 0.87、visible alpha 1），探针按半尺寸重算后仍覆盖灯体所在 `o` 格与锚定格。

### 14.2 实机对照与状态证据

石灯尺寸减半：改前（左 164×280） / 改后（右 82×140），390×844 真 Chromium 同机位同状态（取证：`.evidence/email/270/board-before-after.jpg`）

- 真 Chromium headless，390×844 CSS / DPR 2 / 触屏，预览 `?stage=scene.ch01.cining&phase=explore&seed=270`，独立 dev server 新端口 **5205**；脚本 `.evidence/email/270/verify-mail-270.mjs before|after`，证据全部在 `.evidence/email/270/`。
- **同机位对照**：`east-pair-north`（用户截图位置：南露台东侧 col38 两座灯 `[38,61]` / `[38,68]`，玩家 `[36,64]` 朝北，带 HUD；上方灯当前可见 alpha 1、下方灯已探索 0.87）；`east-pair-east`（玩家 `[35,64]` 朝东，两座灯同框当前可见 alpha 1）；`west-pair-north`（另一组同款西侧 col10 两座灯，玩家 `[11,64]` 朝北）。
- **全图 8 座总览**：`overview-all-8`（整图已探索 + 相机 0.20×，390×844 单帧覆盖全图；编号 1–8 对应上表）见 `.evidence/email/270/board-overview-all-8.jpg` 与 `after/overview-all-8-390x844.png`。
- **运行期调试快照**（`report.json` / `after.json` 的 `states[*].images/standees`，逐座读 Phaser Image 与 Garden standee）：8 张 lantern Image 改前全部 `displayWidth=164, displayHeight=280` → 改后全部 `displayWidth=82, displayHeight=140`（宽高比 0.5/0.5），x/y 8 处一致（528,2996 / 1008,5972 / 1008,6644 / 1296,2132 / 3408,2132 / 3696,5972 / 3696,6644 / 3888,3092），origin `(0.5,1)`，深度 1390/1778/1865/1278/1278/1778/1865/1403 不变；`prepared.probeKeys` 每座 3 个且全在锚定格，`reveal` 三态正常。
- **白雾三态 / 减弱动效**（改后，见 `.evidence/email/270/board-fog-reduced.jpg`）：`fog-visible` 两座灯 `state:'visible', alpha:1`；`fog-explored` 玩家在石灯北侧 6 格朝北（超出 nearActor 4 格），两座石灯 `state:'explored', visible:true, alpha:0.87`；`fog-unknown` 预览落点 `24,14` 朝北时 8 座石灯全部 `state:'unknown', visible:false, alpha:0`，把相机移到东侧两座灯未知区（`fog-unknown-east-area-390x844.png`）只见乳白雾与建筑轮廓，无异常石灯剪影；`reduced`（`prefers-reduced-motion: reduce`）`h.reduced=true`、`garden.debug().reduced=true`，900ms 内 8 条锦鲤位置/朝向/帧不变、红绸停第 0 帧，石灯仍按 82×140 显示且白雾揭示正常。预览全程不改 `avm.progress.v1 / avm.run.v1 / avm.save.v1.slot*`，console 0 error。

### 14.3 护栏与复验

- `test/cining-visual-coherence.test.ts` 新增 4 条（邮件 270）：① 8 座石灯 `w=82 h=140`、key 一致不翻转、锚点/锚定格/深度逐处等于上表，深度集合 `[1278,1390,1403,1778,1865]`；② 探针按半尺寸重算，每座仅锚定格 3 行 3 格（0.533/0.12/0.053），无旧左右列/更远行残留；③ 8 个 `o` 格与 `CINING_PROPS` 一一对应、立物数量 8，`CiningGarden` 只调用 `setDisplaySize(meta.w, meta.h)` 不用立物尺寸做碰撞；④ 生成器含 `STANDEE_DISPLAY_FACTOR = { "lantern": 0.5 }`、alpha 缩放、接触影同比缩小，素材 webp 保持 82×140，生成物注释同步。
- `test/cining-garden-layers.test.ts` 新增 1 条：假场景实例化 `CiningGarden` 后逐座断言 8 张石灯 Image `displayW=82, displayH=140`、`depth=ciningPropDepth(meta.y)`、origin `(0.5,1)`；初始 unknown 全隐 alpha 0；只探索 `38,61` 时上方石灯可见且 alpha=0.87、未探索的相邻同款石灯仍隐藏 alpha 0；加入 `visible` 锚定格后 alpha=1。
- 相关 vitest 8 文件 / 109 用例全绿；`pnpm typecheck` exit 0；完整 `pnpm check` 退出码 0，主 vitest **278 文件 / 2845 用例**全绿，vendor 四包 281 / 314 / 426 / 404 用例全过，`assets:check` 419 key / 419 URL 通过，`assets:pass` 可走格 509 / 1782 通过；日志 `.evidence/email/270/check.log`。
- 证据路径（全部在 `.evidence/email/270/`）：对照板 `board-before-after.jpg`、`board-overview-all-8.jpg`、`board-fog-reduced.jpg`、`board-user-ref-vs-after.jpg`；390×844 改后截图 `after/*-390x844.png`（8 张）与改前 `before/*-390x844.png`；`report.json` / `before.json` / `after.json` / `evidence.json`；脚本 `verify-mail-270.mjs`、`make-evidence.py`。


## 15. 2026-12-20 用户反馈：海棠树右侧树冠被切片裁掉（邮件 272）

用户邮件 uid=272（主题「avm-慈宁宫修改7」）原话：「这颗桃花树，素材右边被裁剪了一点，显得很不自然。请想办法解决。」截图 `.evidence/email/272/img0.jpg`：西院盛开的桃花/海棠树立在院中，树冠右侧边缘呈突然切断的直线。

### 15.1 根因（源图完整，问题在切片窗口）

- 源图 `sheet-B-standees.png`（2048×2048 RGBA，Seedream 2×2 主景，本地 job `imxublcu3c851eb`，sha256 `2d01203a…`）两格树冠本来完整：左上格盛花树 alpha>16 bbox `x 56..967 / y 99..950`（x=962 有 27 个、x=965 有 16 个、x=967 有 9 个不透明像素）；右上格枯枝树（格内局部坐标）`x 60..959 / y 110..945`。**不存在素材缺失，无需 AI 重新生成**。
- 旧 `tools/slice-cining-materials.py`：`crop_centered_x(tl, 466, 82, 938, 940)` → 右界 `min(1024, 936)=936`，把 x 936..967 的 31 列右侧花枝裁掉（alpha>16 共 1736 个像素）；`crop_centered_x(tr, 424, 92, 938, 940)` → 右界 894，裁掉 x 894..959 的 66 列（803 个 alpha>16 像素）。旧切片输出 334×304 / 338×304，最右列分别仍有 33 / 17 个 alpha>16 像素、完全透明列数 0，实机即一条竖直切边。
- 另：旧枯枝树 cx=424 偏左（实测近地树干中心 452），翻转显示后根脚偏离锚点约 20 设计 px。

### 15.2 修法（纯重新切片，零 AI 计费）

- **真实根脚中心**：`tree_root_cx()` 取近地树干 y 800..850 每行最长实心横段（>60px）中点的中位数 → 盛花 460、枯枝 452（`round(459.5)=460`、`round(452.5)=452`）。
- **宽窗 + 透明余量**：`TREE_CROP_WIDTH=1080`（两株同宽，根脚居中，越出源格一侧由 `crop_centered_x` 补透明）；纵向沿用原基线 `y 82..938`（盛花）/`y 92..938`（枯枝），只裁掉 y≥938 的泥地/落瓣/地影。窗口内源 bbox 左右余量：盛花 136 / 32 源px、枯枝 148 / 32 源px。
- **断言**：`build_tree_slice()` 断言源 bbox 距窗口左右 ≥24 源px、顶部 ≥8、底边仍切在基线上；输出切片左右各 ≥8 整列 `alpha==0`（否则 AssertionError，不许静默生成切边素材）。
- 产物：`assets-src/cining-polish/slices/tree-bloom.png` 384×304（旧 334×304）、`tree-bare.png` 388×304（旧 338×304）；运行时 `public/assets/img/map/ch01/cining/standees/tree-bloom.webp`（56,204 B）/ `tree-bare.webp`（54,306 B），仍 `quality=92, method=6`。最右 alpha>16 内容列距右边界 11 / 12 px，右侧完全透明列 9 / 9。
- 逐像素核对：用源图按新窗口重跑 `alpha_cleanup → fit_height(304)`（`sharpen` 不改 alpha），与入库切片 alpha 数组**逐像素完全相等**（`sourceAlphaMatch=true`），即原图两格树冠（含右侧花枝）一像素未丢；旧窗口之外收回 alpha>16 像素 1736 / 803 个。
- **重跑 `tools/compose-cining-map.py`**：两株树 `CINING_MAP_STANDEES` 由 `w 668,h 608` / `w 676,h 608` → `w 768,h 608` / `w 776,h 608`；根底锚点 `(816,5253)` / `(4176,5445)`、`col/row`（8,54 / 43,56）、`flip`（false / true）、显示高 608（=fit_height 304 源px ×2）与深度（1684 / 1709）不变；锚点与设计定位仍为西院 [8,54]、东院 [43,56]。底图树影/树池/落瓣/红绸锚点（968,4941 / 4020,5153）未动——8 块 `terrain-*.webp`、4 块 `water-deco-*.webp`、4 张 `silk-*.webp`、`core/save_cining.webp` 重生成后 sha256 全部与改前一致；`cining-map.gen.ts` 仅两行立物 w/h 与探针变化（`gen.diff`）。
- **探针**（同一 `add_standee()` 自动重算）：盛花 36 格（旧 35）最大列 11→12，新增/加强右侧树冠探针 `(12,51,0.123)`、`(11,51,0.831)`、`(11,50,0.57)`、`(11,52,0.495)`、`(11,49,0.152)`；枯枝 28 格最大列 45→46，新增 `(46,53,0.096)`、`(45,53,0.273)`、`(45,52,0.201)`、`(45,54,0.155)`。探针格覆盖 alpha>24 实心像素：盛花 48,860/49,029（99.66%，右 1/4 树冠 100%）、枯枝 22,399/23,023（97.29%，右 1/4 97.44%）。`slice-cining-materials.py --check` 用同一口径从入库切片重算探针，与 gen 逐格相等。
- 显示范围：盛花 w=768 → x 432..1200、y 4645..5253；枯枝 w=776 → x 3788..4564、y 4837..5445，均在 48×72 地图（4608×6912）内；390×844 视口 720×1558 设计 px 可完整容纳盛花树冠（实际内容宽约 648 设计 px），枯枝树贴东墙（自然跟随镜头在 [42,56] 右缘接近屏幕边，居中机位可完整看到）。

### 15.3 实机对照与护栏

海棠树右缘：改前（左，竖直切边）/ 改后（右，完整花枝与自然轮廓），390×844 真 Chromium 同机位，含右缘局部放大（取证：`.evidence/email/272/board-before-after.jpg`）

切片右缘对照：旧切片内容顶到最后一列（竖直切边）/ 新切片右侧留透明余量（最右 64 列 ×4 放大）（取证：`.evidence/email/272/board-slice-right-edge.jpg`）

- 真 Chromium headless 390×844 CSS / DPR 2 / 触屏，`?stage=scene.ch01.cining&phase=explore&seed=272`，独立 dev server 新端口 5208（旧进程未复用，采完已停）；脚本 `.evidence/email/272/verify-mail-272.mjs before|after`。改前基线由改前旧素材直接采集（未回滚工作树）。机位：`west-bloom-follow`（玩家 [8,56] 朝北自然镜头）、`west-bloom-hud`、`west-bloom-centered`（相机居中 x=828,y=4955 zoom 1）、`east-bare-follow`（[42,56] 朝右）、`east-bare-centered`（x=4136,y=5145）；白雾三态状态 `fog-west-visible / fog-west-explored / fog-east-visible / fog-east-explored / fog-unknown`：两株树 visible alpha=1、explored alpha=0.87（`1-ciningFogAlpha('explored')`）、unknown 隐藏 alpha=0；10 个状态 `ok=true`，console 0 error，预览不改存档三槽/进度键。
- 运行期快照：改前 `tree-bloom 668×608 tex 334×304 probes=35 maxCol=11`、`tree-bare 676×608 tex 338×304 probes=28 maxCol=45`；改后 `768×608 tex 384×304 probes=36 maxCol=12`、`776×608 tex 388×304 probes=28 maxCol=46`；两株 origin `(0.5,1)`、depth 按根脚 y（1684 / 1709）不变。
- 护栏：`test/cining-visual-coherence.test.ts` 新增 3 条（邮件 272）：① `python3 tools/slice-cining-materials.py --check [--selftest] --json`：两株切片/运行时 webp 右缘 ≥8 整列透明、alpha>16 余量 11/12px、高 304、底部仍切在基线；源图可用时断言两格 bbox（`56..967/99..950`、`60..959/110..945`）、根脚中心（460/452）、窗口 `[-80..1000,82..938]` / `[-88..992,92..938]`、收回像素 1736/803、`sourceAlphaMatch=true`，并用旧窗口（cx 466/424、宽 940）反向自检必须判红（右缘透明列 0）；② gen 两株 w/h、锚点、翻转、深度、探针与切片重算逐格相等 + 右侧新增树冠探针存在 + 探针权重降序；③ `CINING_TREES`/`CINING_MAP_TREES`/`CINING_MAP_SILK_ANCHORS` 设计定位不变，脚本保留 `TREE_CROP_WIDTH=1080`/不触边断言、不得退回旧窄窗。
- 复验：`pnpm typecheck` exit 0；相关 vitest 11 文件 / 157 用例全绿；完整 `pnpm check` exit 0（主 vitest 279 文件 / 2861 用例；vendor 13/281、11/314、28/426、18/404；`assets:check` 419 key / 419 URL；`assets:pass` 509 / 1782），日志 `.evidence/email/272/check.log`。
- 证据（全部 `.evidence/email/272/`）：`board-before-after.jpg`、`board-slice-right-edge.jpg`、`before/*-390x844.png`、`after/*-390x844.png`、`report.json`/`before.json`/`after.json`、`slice-check.json`/`slice-check-old.json`、`pixel-evidence.json`、`gen.diff`、`verify-mail-272.mjs`、`make-evidence.py`、`verify-before.log`/`verify-after.log`/`regenerate-slice.log`/`regenerate-compose.log`/`check.log`。
- 遗留/边界：仅重新切片与元数据/探针更新，未改通行/碰撞/白雾算法/剧情/存档/红绸落点；未新增 AI 生成，未提交/推送、未发邮件、未打 APK、未做真机验收。

## 16. 2026-12-26 用户反馈：西花院空气墙 + 海棠树冠遮挡半透明（邮件 281）

用户原话：「这里有个空气墙，删掉。」「在角色被树遮挡时，树应该变成半透明，以便让玩家观察。」（390×844 实机截图 `.evidence/email/281/img0.jpg`：玩家在西花院北侧靠墙砖地 [6,48]，右侧/右下是盛花海棠 `tree.west`。）

### 16.1 空气墙：`lowwall` 顶格 [7,48] 与绿篱贴图错位

- **视觉事实**：西院花障的绿篱 `hedge-h@(712,4808,296×144)` + 玉簪 `hosta@(752,4796,248×174)` 锚在 row 49（底缘 4808=row 50 底），不透明像素只盖住 row 49 行走带及 row 48 底部；而碰撞 `o` 是 [7,48]（y 4608..4704）+ [7,49]（y 4704..4800）1×2 格。玩家沿宫墙屋檐前沿的 row 48 砖地（脚底 y≈4640~4660）横走时，[7,48] 上半截视觉上空无一物却被挡——即「空气墙」。
- **修法**：`[7,48]` 改可走 `.`，`lowwall` 只留 `[7,49]`（绿篱本体仍挡）。重跑 `tools/compose-cining-map.py` 后 `hedge-h` / `hosta` 锚点、探针、`cining-map.gen.ts` 与其它图片字节零变化（只顺带恢复 0ebea99 误删的 `silk-2.webp`，并 `assets:scan` 补 catalog）。
- **实机对照（390×844，同一输入）**：`before-airwall-right-from-6-48.png`（从 [6,48] 按住 → 800ms 停在 631，[6,48] 未动，正前方是空砖地与屋檐）vs `after-airwall-right-from-6-48.png`（同输入走到 [8,48] x=805）；`after-airwall-left-from-8-48.png`（从 [8,48] 按住 ← 700ms 到 [6,48] x=656）。[7,50] 向上仍被 [7,49] 花障挡住（停 y=4832）。

### 16.2 树冠遮挡 → 树与红绸半透明

- **改前**（`before-tree-west-occluded-8-50.png`）：玩家站 [8,50]（花树正后方），整棵树 alpha=1 不透明，只剩头顶黑发露在花冠上方，身体与善变替身全被盖住。
- **改后**（`after-tree-west-occluded-8-50.png`）：同一机位 160ms 淡入后 tree.west `alpha=0.4`（reveal.alpha 1 × 0.4），红绸同步 `0.4`，玩家（与身后的掌花太监）清晰可辨；走到 [11,50] / [12,57] 后 280ms 淡出回 `alpha=1`（`after-tree-west-restored-11-50.png`、`after-tree-west-restored-12-57.png`）；东院枯树 [42,54] `alpha=0.4`（`after-tree-east-occluded-42-54.png`），[43,52] 恢复 `alpha=1`（`after-tree-east-restored-43-52.png`）。
- **口径**：只让「树在角色前面（同一张 `characterDepth` 表）+ 树冠探针格覆盖角色可见身体 ≥25%」的两株海棠与树上红绸淡到 0.4；未知白雾树仍隐藏（alpha 0）；北侧 row 48 走廊（仅树梢擦到 ≤5%）不误触发；其它立物/场景不变。纯逻辑与护栏见 `src/world/cining-tree-occlusion.ts`、`test/cining-tree-occlusion.test.ts`、`docs/CINING-IMPLEMENTATION.md`「2026-12-26 邮件 uid=281」节。

## 17. 2026-12-26 用户反馈：石狮底座压住屋檐（邮件 283）

用户原话：「这里石狮子的底座还是把下面屋檐盖住了，应该修复。」（截图 `.evidence/email/283/img0.jpg`：四狮水庭，任务「转动四尊石狮，让水绕庭一周」，玩家站 SE 石狮 `[28,27]` 右边 `[29,28]`）。这是邮件 uid=277 第 5 条「屋檐/墙体 overhead 纵深」后仍复现的问题。

### 17.1 根因（纵深顺序正确，底图像素错）

- 运行时：石狮容器 `depth=1345`、bounds `{x:2648,y:2486,w:176,h:229}`；覆盖其底座的 overhead 格 `[27,28]`/`[28,28]` `depth=1363`、`visible=true`、alpha 0.961/1、displayList 912/913 在石狮 866 之后、`camera.renderList` 也在其后——按 depth 屋檐**确实画在石狮上面**。
- 但 `setTint(0xff0000)` 实测证明该格只是把底图 `terrain-3.webp` 的 `[28,28]` 像素原样重画：`tools/compose-cining-map.py` 的 5a 四狮基座（圆形石台 + 回纹圈）在 `draw_walls` 之后才烘焙，SE 石台（源 px `cx±42, cy-30..cy+34`）下缘溢入 row 28 墙格 `[27,28]`/`[28,28]`，把屋檐顶缘画成石台浅色石料（旧格顶部 14 源行：208 个石台浅色 px / 77 个金瓦 px）。overhead 的「按格裁帧」忠实地把错误复现了一遍。

### 17.2 修法与视觉结果

- `compose-cining-map.py`：四狮石台烘焙挪到 `A.draw_walls` 之前（4a）；重跑仅 `terrain-3.webp` 变化，`[28,28]` 顶部 14 源行金瓦 77→281、石台浅色 208→2。overhead 机制（`CINING_MAP_OVERHEAD` / `ciningOverheadDepth` / 按格雾三态）不变。
- 修复后同机位（390×844 CSS / DPR2，`verify-mail-283.mjs` MODE=before/after）底座×屋檐重叠区（截图物理 px 234..338 × 792..821）：修复前浅色石台 966 px / 金瓦 279 px、中心 `(189,188,170)`；修复后浅色石台 4 px / 金瓦 1333 px、中心 `(88,61,29)`。屋檐正脊（深棕 + 金瓦当）完整压在须弥座下缘前面，底座右下角落在 col 29 空地的一段仍正常露出。
- 对照图：`.evidence/email/283/board-mail-283.jpg`（全屏 before/after + 2× 放大）、`zoom-before-after-283.png`、`after-four-lions-390x844-sheet.jpg`（四狮拼板）。仅 SE 石狮底座与墙格相交；NW/NE/SW `overlapCells=0`，无同类问题，截图确认正常。
- 护栏：`test/ch01-cining-mail283.test.ts`（PIL 底图像素 + compose 顺序 + 真 `CiningGarden`/真 `CiningLionVisual` 的 depth/雾态显隐/按 depth 排序）；规则见 AGENTS.md 41g / §0，落地记录见 `docs/CINING-IMPLEMENTATION.md` 末节。预览顶部调试条只存在于 dev 预览，正式包没有。
