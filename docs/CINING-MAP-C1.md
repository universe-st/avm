# 慈宁宫 C1 地图数据 · 维护说明

> 状态：有效 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

真值文件：[`src/map/rooms/ch01-cining.ts`](../src/map/rooms/ch01-cining.ts)。它只导出纯数据与纯函数（无 Phaser），契约见 [`CINING-IMPLEMENTATION.md`](CINING-IMPLEMENTATION.md) 与 [`PLAN-CINING-PALACE.md`](PLAN-CINING-PALACE.md) §1–§4。

## 1. 数据是什么、谁在读

| 导出 | 含义 | 主要读者 |
| --- | --- | --- |
| `CINING_ROOM: RoomDef` | **全开基准**房间（48×72、96px/格、`spawn [24,70]` 朝上、9 条 `patrols`） | 数据校验、`validateRoom`、巡逻初始构建 |
| `CINING_ROOM_ASCII` | 与 `CINING_ROOM.ascii` 同一份全开基准 ASCII | C6 `tools/compose-cining-map.py`、测试 |
| `ciningRoom(state)` | 开关生效后的 `RoomDef`（新对象，不改基准） | C2 场景每帧碰撞/视线、C3 敌人、屏幕地图 |
| `CINING_POINTS` | 可站交互格（裸 `[col,row]`）：`mirror/echo/lock/westBridge/eastBridge/northGate/exit/keyFallback/kitchenReturn` + `lions` 四基座 | C4 机关、C2 预览点/返程门、C5 `keyFallback` |
| `CINING_GATES` | 动态格集合：`westDoor/eastDoor/westBridge/eastBridge/latch/northGate/northArch/reflection` | C4 门桥/狮/水槽、C2 屏幕地图、C6 底图 |
| `CINING_CHESTS` | 20 箱 `{ id:'ch01.cining.01'…'20', at, chips }` | C5 宝箱/存档 |
| `CINING_TERRAIN` | 48×72 地表码（与 ascii 同格） | C6 底图 |
| `CINING_TREES` / `CINING_WATERWORKS` / `CINING_ZONES` / `CINING_PROPS` | 海棠三态 / 四狮定向水槽 / 分区 / 逐格道具标签 | C6 表现、C4 水线 |
| `CINING_PATROL_IDS` / `ciningPatrol(id)` | 9 怪稳定 ID（5 幻影 + 4 金吾卫） | C3 敌人/重映、测试 |
| `validateCiningData()` | 纯数据体检（可站点/门桥格/20 箱/ID 唯一） | 测试 |

## 2. 坐标与字符

- 数组坐标零基 `[列, 行]`，原点左上 `(0,0)`；世界设计像素 = `格 × 96`（`tileCenter(room, c, r)`）。
- ASCII 六字符与全项目一致：`#` 墙/建筑/叠石（挡路+挡视线）；`.` 石面；`~` 草/苔地（可走）；`o` 挡路不挡视线（池水/花坛/花圃/西院花障/狮座/石灯/树座；残碑已删、东院白石栏/望柱已删并改回 `.`）；`=` 门格；`P` 出生点（唯一）。`sightBlockers: ['#']`。
- `CINING_TERRAIN` 码：`x` 墙 · `s` 青灰宫砖 · `o` 旧暖灰砖院落 · `g` 草/花圃土面 · `f` 花径砖 · `w` 水面 · `b` 桥面地基（全关时是水+断桥桩，C4 画桥板）· `d` 门洞/槛石 · `t` 台基露台 · `m` 廊下石板。**墙格恒 `x`，门格恒 `d`，桥格恒 `b`。**

## 3. 动态通行语义（`ciningRoom(state)`）

`state` 至少含 `{ westDoor, eastDoor, westBridge, eastBridge, northOpen }`，并带 `lions: number[]`（完整 `CiningState` 自带；场景传整个 state）。`northOpen` **统一只表示双闩门（两桥接通）**的缓存状态，不参与任何开门判定；`ciningRoom` 的双闩始终现场按两桥与（且各自门开）推出，不读 `northOpen`。

- `westDeck = state.westBridge && state.westDoor`；`eastDeck = state.eastBridge && state.eastDoor`（半桥只在各自门开后才算数；各桥只能从各自门后升起）。
- **半桥可行走带**：桥格仍是 rows 42–44 的 21 格 `.`，但两侧石栏烘焙在贴图内——`ciningRoom(state)` 在桥升起且各自门开时附带 `footBlockers`（按 `src/map/core/cining-bridge-geometry.ts` 同一份几何，贴图 1344×576 = 7×3 格 2×，源图上栏底沿 y=138、下栏顶沿 y=444 → 设计桥面 y 69–222px）；`canStandAt()` 用玩家脚盒 `KITCHEN_PLAYER_FOOT`（66×24 + padding 6）拒压两条石栏矩形，敌人（`PatrolUnit` / `CiningEchoWalker`）经 `enemy-motion.ts` 用统一敌人脚盒 `CINING_ENEMY_FOOT`（同尺寸）做同一 `blockerAtPoint()` AABB 判定；二者脚底 y 都限制在 `[4131, 4248]`（两桥一致，row 43 中心 y=4176 在带内；row 42/44 格心在带外）。未升起/门未开时桥格仍是水 `o`、`footBlockers=[]`，照旧不可走；`CiningBridgeVisual` 摆放读同一几何。敌人全部移动入口（巡逻/追击/`provoke`/搜寻/回岗 BFS/重映影）都走同一几何：巡逻/回声路点经 `enemyWaypoint()` 清洗，被挡时 `slideAroundFootBlockers()` 滑向安全带，回岗/回声 BFS 经 `nextEnemyWalkTile()` 只把放得下脚盒的格当节点。
- **双闩门**（`latch` / `northGate`，cols 23–25 × rows 36–38 九格）开 = `westDeck && eastDeck`（两桥与）。
- **北拱门**（`northArch`，cols 23–25 × row 14 三格）开 = `双闩开 && areCiningLionsAligned(state.lions)`。四狮正解为 NW/NE/SE/SW = 东/南/西/北；**没有 `lions`（或为空、长度不足、未对齐）一律按四狮未解处理，北拱门保持关闭**，不再用 `northOpen` 当「四狮已解」兜底。
- 四狮正解方向的唯一真值是 [`src/map/core/cining-puzzle.ts`](../src/map/core/cining-puzzle.ts) 的 `CINING_LION_TARGET`；本文件只 `export { CINING_LION_TARGET } from '../core/cining-puzzle'`，**不重复定义**（无循环依赖：`cining-puzzle.ts` 只 import 类型）。
- `CINING_ROOM.ascii` 是全开基准；`CINING_ROOM` 对象本身永远不被修改，`ciningRoom()` 每次返回新对象。

## 4. 布局速查（48 列 × 72 行）

- 南夹道 rows 60–70（**进入落点 / 唯一 `P` = `[24,70]`**：南墙 row 70 的三格门洞 cols 23–25 中央格；同格是 `CINING_POINTS.kitchenReturn`，也是「返回御膳房」交互锚点，半径 1.5 格。北侧 rows 58–59 的三格残洞门是去南岸的通路）；残半月洞门 cols 23–25 × rows 58–59 → 南岸（rows 48–57，三岔 24,53）→ 石堤 cols 23–25 rows 39–47 → 池心台 B (24,43) → 双闩门 rows 36–38 → 南露台/前庭 rows 31–35 → 折墙入口（row30 开 24–26 → row29 开 21–26 → row28 挡墙 24–28，只能从西侧绕入）→ 四狮水庭 rows 17–28（狮座 20,19 / 28,19 / 28,27 / 20,27；庭心池 21–27 × 22–25）→ 北拱门 row14 → 北夹道 rows 11–13 → 两处洞门（row10 cols 16–18 / 30–32）→ 殿后夹道回纹双环路 rows 4–9（两处死巷观察位）→ 出口壁龛 (28,4)，可站 (28,5)。
- 西花院（cols 4–15 rows 48–57）：西月门 cols 16–17 rows 52–54 ↔ 南岸；花门 cols 11–13 row 47 ↔ 西桥座室 cols 11–15 rows 41–46（石花桥座 15,43）；漏窗花墙 (7,48)/(7,49)，漏窗观察/重映位 (8,49)，掌花太监落花砖停步点 (8,50)，偷袭脚位 (8,51)；镜前 (12,48)。花障回廊内庭墙块 cols 6–10 rows 53–55（内部花圃植盛花海棠 (8,54)）。
- 东石院（cols 33–43 rows 48–57）：东月门 cols 31–32 rows 52–54 ↔ 南岸；铃门 cols 35–37 row 47 ↔ 东桥座室 cols 33–37 rows 41–46（铜铃桥座 33,43）；铃门锁位 (36,48)、keyFallback (36,49)；叠石假山 cols 37–39 rows 50–53；原低石栏 cols 36–39 rows 55–56 已按 2026-12-20 邮件 259 删除，8 格改回可走石面 `.`；枯海棠 (43,56)。
- 半桥桥面：西桥 cols 16–22 × rows 42–44（21 格）；东桥 cols 26–32 × rows 42–44（21 格）。两桥贴图/桥面世界 y 均为 4032–4320，内侧可踩石面 y∈[4101,4254]，玩家脚底安全带 y∈[4131,4248]（脚盒 66×24 + padding 6；row 42/44 格心不可站，栏杆由 `footBlockers` 挡住）。水槽四段（NW→E row19 cols21–27；NE→S col28 rows20–26；SE→W row27 cols21–27；SW→N col20 rows20–26）。
- 9 怪：`south`、`flower`、`west.patrol`、`east.patrol`、`north.patrol`（phantom 太监·幻影 5）；`guard.west`、`key`、`guard.east`、`guard.north`（guard 金吾卫 4）。`flower` 的四角环 `[[8,50],[5,50],[5,52],[8,52]]` 最后一段朝北到 (8,50) 停 3 秒（scanDeg 30），(8,51) 是其背后；`key` 在枯海棠旁 (42,56) 换向。站桩守卫用「speed 0 + 两格定向锚」：`guard.west` [[14,48],[13,48]] 面西、`guard.east` [[34,48],[35,48]] 面东、`guard.north` [[42,31],[42,29]] 面北。
- 20 箱（2026-12-20 按用户要求「尽量在墙角等地方」「散开一些，别有的地方三四个，有的地方一个没有」重排；固定 ID `ch01.cining.01`–`20`、固定 `chips` 不变，坐标见 `CINING_CHESTS`）。分布：南夹道 01–03（3）/ 南岸 04 / 石堤 05 / 西花院 06–07 / 西桥座 08 / 东石院 09–10 / 东桥座 11 / 南露台 12–13 / 西廊 14 / 东廊 15 / 四狮水庭 16 / 北夹道 17–18 / 殿后夹道 19–20（`19` 在 row4 西端死巷壁龛，属殿后夹道的通行区）。除 `exit` 外 13 个分区全覆盖、每区 1–3 箱、任意两箱 ≥6 格、每箱至少两面正交邻格为 `#`/`o`/`=`（墙角/水边/门边）。全部在普通地面，不占门/桥/水/墙格，任何机关状态下都可站；分阶段可达：开局 9 箱（01–07、09–10）→ 两门开 +08/11（11 箱）→ 双闩开 +12–16（16 箱）→ 北拱门开 +17–20（20 箱）。

## 5. 怎么改（直接编辑网格）

本文件是 C1 的唯一真值数据，**直接改 `src/map/rooms/ch01-cining.ts`**：

1. 改 `CINING_ROOM_ASCII`（48×72，全开基准：门格 `=`、桥面 `.`、墙/水/道具按六字符）与 `CINING_TERRAIN`（同尺寸地表码：墙 `x`、门 `d`、桥面地基 `b`，其余见 §2）。
2. 同步常量表：`CINING_GATES`（各动态格集合；`latch` 与 `northGate` 同为双闩门九格、`northArch` 为北拱门三格、`reflection` 仅美术参考）、`CINING_POINTS`（裸 `[col,row]` 可站交互格 + `lions` 四基座）、`CINING_CHESTS`（固定 ID/坐标/chips）、`CINING_ZONES`、`CINING_TREES`、`CINING_WATERWORKS`、`CINING_PROPS`、`CINING_ROOM.patrols`（9 条巡逻，路径轴对齐可走；站桩守卫用 `speed: 0` + 两格定向锚给出朝向）。
3. 保持 `CINING_ROOM.ascii` 与 `CINING_ROOM_ASCII` 是同一数组（`ascii: CINING_ROOM_ASCII`）；`CINING_ROOM` 是全开基准，不要把它改成全关。
4. 四狮正解方向只认 [`src/map/core/cining-puzzle.ts`](../src/map/core/cining-puzzle.ts) 的 `CINING_LION_TARGET`（本文件仅 `export { CINING_LION_TARGET } from '../core/cining-puzzle'`，不要重复定义）。
5. 改完跑：`npx vitest run test/cining-map*.test.ts`、`npx tsc -p tsconfig.json --noEmit`；若改了 `CINING_TERRAIN` 或门/桥/拱门格，另请 C6 重跑 `tools/compose-cining-map.py` 生成底图与 `src/world/cining-map.gen.ts`。

## 6. 自动护栏（test/cining-map*.test.ts）

- 结构/字符/边界/`validateRoom(CINING_ROOM)`/`validateCiningData()`。
- `ciningRoom(state)` 32 布尔组合 × 四狮未解/已解：门格、桥格、双闩九格、北拱门三格逐格对拍，其余格与基准一致；BFS 验证常可达点、两桥座各自门控、前庭/狮庭=两桥与、北夹道/出口=两桥与且四狮对齐；未开双闩时北庭（rows 4–35）零可达；四狮未解时 rows 4–13 零可达；伪造状态（桥开而门关 / northOpen 单独为真）不泄漏；无 `lions` 或 `lions` 为空/未对齐时 `northOpen=true` 也不开北拱门；`northOpen=false` 但四狮全对齐且两桥与 → 北拱门仍开。
- 西院 7 格验身路径（(8,51)→(8,50)→(8,49)→(9..12,49)→(12,48)）逐格可站；掌花太监在 (8,50) 停步朝北且 (8,51) 可背刺（`canBackstab`）；花门门卫面西盯住 (12,48)，漏窗 (8,49)/(8,51) 不在其视锥内；铃门哨卫面东盯住 (36,48) 与 keyFallback (36,49)。
- 9 怪编制与分区、稳定 ID；巡逻以真实 `PatrolUnit` 采样：不进入狮庭、看不到任何狮座/狮位；南露台任何可站格在射程内都无视线直达狮座（入口折墙）；被激怒的追兵进不了狮庭。
- 20 箱：固定 ID/坐标/`chips`；摆放护栏（除 `exit` 外 13 区全覆盖、每区 1–3 箱、任意两箱 ≥6 格、每箱 ≥2 面贴 `#`/`o`/`=`）；所有状态下可站、按门/双闩/北拱门分阶段可达、全开可达、从开局按真实巡逻时序存在一条避开全部视锥的可达路线（时空 BFS）、点位互不踩格。
- 复跑：`npx vitest run test/cining-map*.test.ts`（当前 28 用例全绿）。
- 半桥栏杆碰撞：`test/cining-bridge-walkband.test.ts`（12 条，纯几何/脚盒安全带/上下栏杆钳位/两桥/降桥仍水/其它地面/过桥路线/`tools/check-cining-bridge-band.py` 像素护栏/美术与碰撞同源），跑 `npx vitest run test/cining-bridge-walkband.test.ts` 全绿。
- 敌人桥栏约束：`test/cining-bridge-walkband-enemies.test.ts`（16 条：巡逻/追击/`provoke`/搜寻/回岗 BFS/echo 栏杆阻挡与安全带过桥、现有 9 巡逻路点与整段不在栏杆带、非桥面与其它地图逐帧不变、主角不回归、源码级同一约束真值），跑 `npx vitest run test/cining-bridge-walkband-enemies.test.ts` 全绿。

## 7. 屏幕地图（邮件 uid=271 起，与御膳房共用）

- 慈宁宫屏幕「地图」面板不再画米黄示意格：`src/ui/cining-map.ts` 只做数据适配——`CINING_MAP_TERRAIN_BLOCKS` 把 `CINING_MAP_BLOCKS` 8 块 24×18 贴图按 `block.col/row/cols/rows` 映射到 `CINING_ASSET_KEYS.map.terrain[block.index]`（不手写资源 key）；`ciningAreaMapDrawSpec(view)` 把 `room / tile=CINING_MAP_TILE(12) / explored / terrain.blocks / zones / ciningMapMarkers(view) / player / ciningMapFacingWedge(facing)` 交给公共件。
- 公共件：`src/ui/area-map-model.ts`（布局/配色/文案/160ms 真值）、`src/ui/area-map-draw.ts`（`drawAreaMap` 唯一画布：贴图/未探索 `#05060a` 涂黑/网格/已去分区名/门桥狮出口 marker/金点金环+朝向扇形/外框）、`src/ui/area-map.ts`（`AreaMapOverlay` 屏幕层 `SCREEN_LAYERS.stamp+2` + `AreaMapController` 打开/关闭/缓存/防误触）。御膳房 `openMap()` 与慈宁宫 `openMap()` 都调同一 `AreaMapController.open()`；禁止在场景或适配器里再写 canvas/覆盖层/pointer 关闭代码。
- `src/ui/cining-map-model.ts` 仍是纯模型：`CINING_MAP_TILE=12`（48×72 → 576×864）、`ciningMapMarkers`（未探索整组不画）、`ciningMapSignature`（探索/视野/玩家/朝向/marker 任一变化失效缓存）、`ciningMapFacingWedge`；旧米黄三态 `CINING_MAP_COLORS/ciningMapTileStyle` 已随旧画法删除。`CINING_MAP_BLOCKS` 贴图 key 与 `CINING_ASSET_KEYS.map.terrain` 一一对应由 `test/area-map.test.ts` 逐项断言。
- 改 C1 分区/闸格/贴图后：照旧先改 `src/map/rooms/ch01-cining.ts` → 需要时重跑 `python3 tools/compose-cining-map.py` 生成 `src/world/cining-map.gen.ts` 与 8 块地形 → 复跑 `npx vitest run test/cining-map*.test.ts test/area-map.test.ts test/cining-scene.test.ts`。
- 相关护栏：`test/area-map.test.ts`（14 条）、`test/cining-map-cache.test.ts`（共享控制器签名复用 + 关地图保留纹理到场景销毁）、`test/cining-scene.test.ts`（适配器数据/源码级共享接线）、`test/kitchen-encounter-lifecycle.test.ts`（御膳房不回归）。实机证据见 `.evidence/email/271/report.json` 与 `docs/CINING-IMPLEMENTATION.md`「271」节。
