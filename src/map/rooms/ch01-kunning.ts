/**
 * 第一章 · 坤宁宫（64 列 × 88 行正交格，96 设计 px/格，原点 (0,0) 左上）。
 *
 * 设计依据：docs/PLAN-KUNNING-PALACE.md §1–§2 与 .evidence/kunning/CONTRACT.md §1（地图部分）。
 * 坐标一律零基 `[列, 行]`；**碰撞与视线唯一真值 = RoomDef.ascii**（全项目统一六字符）：
 * - `#` 墙 / 建筑 / 宫墙折墙 —— 挡路、挡视线
 * - `.` 可走石面（宫砖主路 / 院落 / 台基 / 廊下）
 * - `~` 可走地毯 / 软质地面（正殿内殿红毯，不挡视线）
 * - `o` 挡路不挡视线：池水、太湖石、花缸、残碑、绿篱、石宫灯、废谕堆 / 废匣、树冠根区、石狮座、香炉瑞鹤（sightBlockers 只含 `#`）
 * - `=` 门洞门槛（常开：ciningDoor / 西门月门 / 东门月门 / 外门；动态：inner 与 yangxin）
 * - `P` 标记（全图唯一，(32,86)，为返回慈宁宫交互格；出生点 room.spawn.at 已北移至 (32,84)，ASCII 留 P 可站格）
 *
 * ## 基准与动态通行（kunningRoom(state)）
 * - `KUNNING_ROOM_ASCII`：**全开基准**（inner / yangxin 都是 `=`），供底图、探针与数据体检使用。
 * - `KUNNING_ROOM`：**全关基准** = `kunningRoom({ innerOpen: false, yangxinOpen: false })`，
 *   inner 与 yangxin 门格为 `#`，其余字符照搬 `KUNNING_ROOM_ASCII`；南端 ciningDoor 永远 `=`。
 * - `innerOpen: true` 时 `KUNNING_GATES.inner`（cols 30–34 × rows 21–22 共 10 格）由 `#` 变 `=`，
 *   方可从 [32,23] 穿过 [32,22] 进入正殿内门与殿内（rows 16–20，cols 29–35）。
 * - `yangxinOpen: true` 时 `KUNNING_GATES.yangxin`（row 18 cols 55–57 共 3 格）由 `#` 变 `=`；
 *   未开时养心殿偏门不可跨越（门格本身是 `#`）。
 * - 其余字符（含月门 / 外门 / 内殿地毯）逐格照抄，不做任何其它改写。
 *
 * ## 分区（KUNNING_ZONES，rect = [c0,r0,c1,r1] 闭区间）
 * 1) southEntrance 南入口·承露夹道 [28,84]-[36,87]
 * 2) southStreet 外廓南横街 [7,74]-[57,83]
 * 3) hydrangeaCourt 西南海棠影壁院 [7,57]-[18,73]
 * 4) westAlley 西宫墙外巷 [7,34]-[18,55]
 * 5) backlane 东南值房后巷 [46,60]-[60,72]
 * 6) edictCourt 东宫墙外巷 [46,36]-[60,58]
 * 7) yangxinAlley 养心殿偏门·长夹道 [50,18]-[60,34]
 * 8) forecourt 坤宁宫前庭·外院 / 东西回廊 [21,23]-[43,60]
 * 9) poolCore 前庭核心·四狮莲池 [25,34]-[39,54]
 * 10) innerGate 正殿内门 [28,16]-[36,22]
 * 另有中央轴夹道（rows 62–73 cols 29–35，外门 cols 31–33 row 61）与东侧外巷（cols 58–60 rows 34–72）。
 *
 * ## 关键路线（全部从 spawn [32,86] 起连通；门全关时仅正殿内殿 35 格不可达）
 * - 南入口 → 南横街：row 83 cols 29–35 → 南横街 rows 74–83 cols 7–57（中轴御路 `s` 纵向贯通，两侧暖灰 `o` 砖）。
 * - 南横街三个北向岔口（row 73 墙门洞）：西 cols 11–14 → 海棠影壁院南口；中 cols 29–35 → 中轴夹道与外门；
 *   东 cols 49–52 → 值房后巷。
 * - 海棠影壁院：L 形影壁折墙（col 8 rows 64–67 与 row 67 cols 8–11，朱墙黛帽），中轴步廊 cols 12–13 贯通南北；
 *   北口 row 56 cols 12–15 → 西巷 rows 34–55 → 西月门 cols 19–20 rows 39–41 → 前庭西回廊。
 * - 偷听角：墙内房 cols 15–18 × rows 49–53 全为可走 `.`；西墙 col 14（[14,51] `#` 贴墙偷听位），南口 row 54 cols 16–18。
 * - 值房后巷北向门 row 59 cols 50–53（及东外巷 cols 58–60 row 59）→ 废谕偏院；废谕偏院东外巷 cols 58–60 向北
 *   直通长夹道南口 row 35（cols 52–55 与 cols 58–60 两口）；东西月门 cols 44–45 rows 39–41 → 前庭东回廊。
 * - 前庭环状院落：北院 rows 27–34、南院 rows 55–60、西回廊 cols 21–23 与东回廊 cols 41–43（`m` 廊板）；
 *   东西莲池 cols 27–30 / 34–37 × rows 39–49（水面 `w`），中央御桥 cols 31–33 rows 37–51（`b`），四狮在
 *   [29,37]/[35,37]/[35,51]/[29,51]，四渠与四碗均在干砖 `.`（`s/o/t`）上。
 * - 正殿内门：先到 [32,23] 台基，innerOpen=true 后穿过 cols 30–34 rows 21–22 进入 rows 16–20 殿内。
 * - 养心殿偏门：长夹道 rows 19–34 cols 51–60，之字折墙 row 25 cols 51–56（东口 57–60）与 row 30 cols 55–60
 *   （西口 51–54）形成之字路；北端 row 18 cols 55–57 为 yangxin 门格，交互点 [56,20]，哨兵 [54,20]/[58,20]。
 *
 * ## 地表（KUNNING_TERRAIN，与 ascii 同 64×88，一格一码）
 * `x` 实体墙/屋面 · `s` 宫砖主路 · `o` 暖灰砖院落 · `g` 草土 · `f` 花径 · `w` 水面 ·
 * `b` 中央御桥 · `d` 门槛门洞 · `t` 汉白玉台基/干岸 · `m` 回廊石板。
 * 墙格恒 `x`；水格恒 `w`（东西莲池共 88 格）；门格恒 `d`；`g` 只用于贴墙花圃/树池（白石牙石围边，不用 `f`）。
 *
 * ## 维护方式
 * 直接编辑本文件的 `KUNNING_ROOM_ASCII` / `KUNNING_TERRAIN` 与下面的常量表；
 * 非水、非花圃 `g`、非狮座的 `o` 格由 `KUNNING_PROPS` 立物接地底座探针生成，旧的树冠/花枝尖探针假 `o` 全部恢复为 `.`
 * （test/kunning-map.test.ts 与 compose 脚本共同硬校验底座实心度与探针一致性）。
 */

import type { Facing, PatrolDef, RoomDef } from '../types';

export type KunningTile = readonly [number, number];

/** 房间动态开关：`innerOpen` 开正殿内门（cols 30–34 × rows 21–22）；`yangxinOpen` 可选，开养心殿偏门（row 18 cols 55–57）。 */
export interface KunningRoomState {
  readonly innerOpen: boolean;
  readonly yangxinOpen?: boolean;
}

export const KUNNING_COLS = 64;
export const KUNNING_ROWS = 88;

/** 全开基准 ASCII（64×88；inner / yangxin 均为 `=`；底图 compose 与数据体检读这一份）。 */
export const KUNNING_ROOM_ASCII: readonly string[] = [
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '################################################################',
  '#############################.~~~~~.############################',
  '#############################.~~~~~.############################',
  '#############################.~~~~~.###################===######',
  '#############################.~~~~~.###############o........o###',
  '#############################.~~~~~.###############..........###',
  '##############################=====################..........###',
  '##############################=====################.o.......o###',
  '#####################.......................#######..........###',
  '#####################...o...............o...#######oo........###',
  '#####################....o.o.o.....o.o.o....#############....###',
  '#####################.......................#######..........###',
  '#####################...o...............o...#######..........###',
  '#####################.......................#######..........###',
  '#####################.......................#######.......oo.###',
  '#####################.......................#######....#########',
  '#####################...o...............o...#######..........###',
  '#####################...oooo.........oooo...#######..........###',
  '#####################...oooo.........oooo...#######..........###',
  '#######............##...oooo.........oooo...#######o........o###',
  '#######oooo........##.......................########....##...###',
  '#######ooo.......oo##...o...............o...##oo.............###',
  '#######ooo........o##........o.....o........##...............###',
  '#######ooo.........##.......................##...............###',
  '#######ooo.........==......oooo...oooo......==...............###',
  '#######............==......oooo...oooo......==...###...###...###',
  '#######............==......oooo...oooo......==..o#.......#...###',
  '#######......o.....##......oooo...oooo......##...#.......#...###',
  '#######............##......oooo...oooo......##...#.......#...###',
  '#######.o.........o##...o..oooo...oooo..o...##...#.o.....#...###',
  '#######ooo.......oo##......oooo...oooo......##oo.............###',
  '#######ooo.........##......oooo...oooo......##.........o.....###',
  '#######ooo.........##......oooo...oooo......##...............###',
  '#######ooo....#######......oooo...oooo......##...#.......#.o.###',
  '#######.......#....##......oooo...oooo......##...#o..o..o#...###',
  '#######.......#....##.......................##...#.......#...###',
  '#######.......#....##........o.....o........##...#.......#...###',
  '#######oooo...#....##.......................##o..#.......#...###',
  '#######ooo....#....##.......................##...###...###...###',
  '#######ooo....##...##.......................##...............###',
  '#######............##.......................##....o....o....o###',
  '############....#####.......................##o..............###',
  '#######..........o.##...oo.............oo...##..............o###',
  '#######............##.......................##...............###',
  '#######.........oo.##...o...o.......o...o...######....####...###',
  '#######.........oo.##....o..................##..o............###',
  '#######.........oo.############===############...............###',
  '#######.o..........##########.......##########...............###',
  '#######...o........##########.......##########..ooo.....oo...###',
  '#######.#..........##########o.....o##########..ooo..........###',
  '#######.#..........##########.......##########..ooo..........###',
  '#######o#......oo..##########.......##########..ooo..........###',
  '#######.####.......##########.......##########o..............###',
  '#######........oooo##########.......##########...............###',
  '#######oooo....oooo##########.......##########..........o....###',
  '#######oooo....oooo##########o.....o##########...............###',
  '#######oooo....oooo##########.......##########............o..###',
  '#######oooo....oooo##########.......##########..........o....###',
  '###########....##############.......#############....###########',
  '#######...........o..o......................o..o..........######',
  '#######.o.......oo......................................o.######',
  '#######.oooo...............o.........o..........oo........######',
  '#######.oooo..............................................######',
  '#######.oooo..............................................######',
  '#######.oooo...o.o.o......................................######',
  '#######.............................................o.....######',
  '#######...................................................######',
  '#######....................o.........o....................######',
  '#######...................................................######',
  '#############################.......############################',
  '#############################o.....o############################',
  '#############################...P...############################',
  '###############################===##############################',
];

/** 每格地表（64×88）：x 墙 · s 宫砖主路 · o 暖灰院落 · g 草土 · f 花径 · w 水面 · b 石台/石桥 · d 门槛 · t 台基 · m 廊下石板。 */
export const KUNNING_TERRAIN: readonly string[] = [
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxtttttttxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxtttttttxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxtttttttxxxxxxxxxxxxxxxxxxxdddxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxtttttttxxxxxxxxxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxtttttttxxxxxxxxxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxdddddxxxxxxxxxxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxdddddxxxxxxxxxxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmtttttttttttttttttmmmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmtttttttttttttttttmmmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmtttttttttttttttttmmmxxxxxxxxxxxxxooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmtttttttttttttttttmmmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmoooooosssssoooooommmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmoooooosssssoooooommmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmoooooosssssoooooommmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmoooooosssssoooooommmxxxxxxxooooxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmoooooosssssoooooommmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmggggoosssssooggggmmmxxxxxxxooooooooooxxx',
  'xxxxxxxxxxxxxxxxxxxxxmmmggggoosssssooggggmmmxxxxxxxooooooooooxxx',
  'xxxxxxxooooooooooooxxmmmggggoosssssooggggmmmxxxxxxxooooooooooxxx',
  'xxxxxxxgggoooooooooxxmmmoootttssssstttooommmxxxxxxxxooooxxoooxxx',
  'xxxxxxxgggoooooooooxxmmmoootttssssstttooommmxxoooooooooooooooxxx',
  'xxxxxxxgggoooooooooxxmmmooottttbbbttttooommmxxoooooooooooooooxxx',
  'xxxxxxxgggoooooooooxxmmmooottttbbbttttooommmxxoooooooooooooooxxx',
  'xxxxxxxgggoooooooooddmmmooowwwwbbbwwwwooommmddoooooooooooooooxxx',
  'xxxxxxxooooooooooooddmmmooowwwwbbbwwwwooommmddoooxxxoooxxxoooxxx',
  'xxxxxxxooooooooooooddmmmooowwwwbbbwwwwooommmddoooxoooooooxoooxxx',
  'xxxxxxxooooooooooooxxmmmooowwwwbbbwwwwooommmxxoooxoooooooxoooxxx',
  'xxxxxxxooooooooooooxxmmmooowwwwbbbwwwwooommmxxoooxoooooooxoooxxx',
  'xxxxxxxooooooooooooxxmmmooowwwwbbbwwwwooommmxxoooxoooooooxoooxxx',
  'xxxxxxxgggoooooooooxxmmmooowwwwbbbwwwwooommmxxoooooooooooooooxxx',
  'xxxxxxxgggoooooooooxxmmmooowwwwbbbwwwwooommmxxoooooooooooooooxxx',
  'xxxxxxxgggoooooooooxxmmmooowwwwbbbwwwwooommmxxoooooooooooooooxxx',
  'xxxxxxxgggooooxxxxxxxmmmooowwwwbbbwwwwooommmxxoooxoooooooxoooxxx',
  'xxxxxxxoooooooxooooxxmmmooowwwwbbbwwwwooommmxxoooxoooooooxoooxxx',
  'xxxxxxxoooooooxooooxxmmmooottttbbbttttooommmxxoooxoooooooxoooxxx',
  'xxxxxxxoooooooxooooxxmmmooottttbbbttttooommmxxoooxoooooooxoooxxx',
  'xxxxxxxgggooooxooooxxmmmttttttsssssttttttmmmxxoooxoooooooxoooxxx',
  'xxxxxxxgggooooxooooxxmmmttttttsssssttttttmmmxxoooxxxoooxxxoooxxx',
  'xxxxxxxgggooooxxoooxxmmmttttttsssssttttttmmmxxoooooooooooooooxxx',
  'xxxxxxxooooooooooooxxmmmoooooosssssoooooommmxxoooooooooooooooxxx',
  'xxxxxxxxxxxxssssxxxxxmmmoooooosssssoooooommmxxoooooooooooooooxxx',
  'xxxxxxxooooooooooooxxmmmoooooosssssoooooommmxxoooooooooooooooxxx',
  'xxxxxxxooooooooooooxxmmmoooooosssssoooooommmxxoooooooooooooooxxx',
  'xxxxxxxoooooooooggoxxmmmoooooosssssoooooommmxxxxxxooooxxxxoooxxx',
  'xxxxxxxoooooooooggoxxmmmoooooosssssoooooommmxxoooooooooooooooxxx',
  'xxxxxxxoooooooooggoxxxxxxxxxxxxdddxxxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxooooooooooooxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxooooooooooooxxxxxxxxxxosssssoxxxxxxxxxxoogggooooooooooxxx',
  'xxxxxxxoxooooooooooxxxxxxxxxxosssssoxxxxxxxxxxoogggooooooooooxxx',
  'xxxxxxxoxooooooooooxxxxxxxxxxosssssoxxxxxxxxxxoogggooooooooooxxx',
  'xxxxxxxoxooooooooooxxxxxxxxxxosssssoxxxxxxxxxxoogggooooooooooxxx',
  'xxxxxxxoxxxxoooooooxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxooooooooggggxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxggggooooggggxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxggggooooggggxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxggggooooggggxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxggggooooggggxxxxxxxxxxosssssoxxxxxxxxxxoooooooooooooooxxx',
  'xxxxxxxxxxxooooxxxxxxxxxxxxxxsssssssxxxxxxxxxxxxxooooxxxxxxxxxxx',
  'xxxxxxxooooooooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxooooooooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxoggggoooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxoggggoooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxoggggoooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxoggggoooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxooooooooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxooooooooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxooooooooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxooooooooooooooooooooooosssssoooooooooooooooooooooooxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxosssssoxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxosssssoxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxosssssoxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
];

export interface KunningGateSets {
  /** 正殿内门：cols 30–34 × rows 21–22，共 10 格（`innerOpen` 决定 `=` / `#`）。 */
  readonly inner: readonly KunningTile[];
  /** 养心殿偏门：row 18 cols 55–57，共 3 格（`yangxinOpen` 决定 `=` / `#`）。 */
  readonly yangxin: readonly KunningTile[];
  /** 南端返回慈宁宫的门洞：row 87 cols 31–33，共 3 格，恒开。 */
  readonly ciningDoor: readonly KunningTile[];
  /** 前庭西月门：cols 19–20 × rows 39–41，共 6 格，常开（仅供路由/画面参考）。 */
  readonly moonWest: readonly KunningTile[];
  /** 前庭东月门：cols 44–45 × rows 39–41，共 6 格，常开。 */
  readonly moonEast: readonly KunningTile[];
  /** 前庭正南外门：row 61 cols 31–33，共 3 格，常开。 */
  readonly outerGate: readonly KunningTile[];
}

export const KUNNING_GATES: KunningGateSets = {
  inner: [[30, 21], [31, 21], [32, 21], [33, 21], [34, 21], [30, 22], [31, 22], [32, 22], [33, 22], [34, 22]],
  yangxin: [[55, 18], [56, 18], [57, 18]],
  ciningDoor: [[31, 87], [32, 87], [33, 87]],
  moonWest: [[19, 39], [19, 40], [19, 41], [20, 39], [20, 40], [20, 41]],
  moonEast: [[44, 39], [44, 40], [44, 41], [45, 39], [45, 40], [45, 41]],
  outerGate: [[31, 61], [32, 61], [33, 61]],
};

/** 可站交互点 / 触发点 / 危险落点（全部裸 `[col,row]`；lions 为石狮座 `o` 格本身，不是可站格）。 */
export interface KunningPoints {
  /** 出生点 [32,84]（承露夹道中央，朝上；距 ciningReturn [32,86] 中心 2 格，超出 1.5 格返程半径，避免出生即弹返程）。 */
  readonly spawn: KunningTile;
  /** 返回慈宁宫的交互点 [32,86]（门洞在 row 87 cols 31–33，交互半径 1.5 格；出生点已北移至 [32,84]）。 */
  readonly ciningReturn: KunningTile;
  /** 前庭四狮莲池中心 [32,44]（中央御桥上，可站）。 */
  readonly frontPoolCenter: KunningTile;
  /** 正殿内门交互 / 触发点 [32,22]（门格中心；全开基准为 `=`，内门关时是 `#`，玩家站 [32,23] 交互）。 */
  readonly innerGate: KunningTile;
  /** 正殿内门门格（= KUNNING_GATES.inner 的 10 格）。 */
  readonly innerGateDoor: readonly KunningTile[];
  /** 养心殿偏门交互点 [56,20]（门前，可站；门格在 row 18 cols 55–57，见 KUNNING_GATES.yangxin）。 */
  readonly yangxinGate: KunningTile;
  /** 养心殿偏门门格（= KUNNING_GATES.yangxin 的 3 格）。 */
  readonly yangxinDoor: readonly KunningTile[];
  /** 西宫墙外巷绿篱拐角偷听站位 [12,51]（可站，安全死角）。 */
  readonly eavesdrop: KunningTile;
  /** 偷听墙内角落 NPC 剪影提示格 [14,51]（折墙 `#` 格，仅作提示/镜头锚点）。 */
  readonly eavesdropWall: KunningTile;
  /** 废谕堆交互站位 [56,47]（御笔废谕偏院回字内院，堆在 [55,46] 的 edict-pile 上）。 */
  readonly wastePile: KunningTile;
  /** 5 处废稿纸堆对应的可站参考站位（顺序与 KUNNING_PAPER_PILES 中 draftIndex 0..4 一致；运行时纸堆交互优先读 KUNNING_PAPER_PILES）。 */
  readonly drafts: readonly KunningTile[];
  /** 4 尊石狮座 `o` 格，顺序 northWest, northEast, southEast, southWest（与 KUNNING_LION_ORDER 一致）。 */
  readonly lions: readonly [KunningTile, KunningTile, KunningTile, KunningTile];
  /** 南横街西侧安全角落 [10,80]（贴西南花圃外沿硬地，突围战撤退落点；原 [10,79] 在 0.1.131 补角后落入花圃 g）。 */
  readonly southWestSafe: KunningTile;
  /** Boss 战败重来落点 [32,50]（前庭中央御桥南段，可站）。 */
  readonly bossDefeatRespawn: KunningTile;
}

export const KUNNING_POINTS: KunningPoints = {
  spawn: [32, 84],
  ciningReturn: [32, 86],
  frontPoolCenter: [32, 44],
  innerGate: [32, 22],
  innerGateDoor: [[30, 21], [31, 21], [32, 21], [33, 21], [34, 21], [30, 22], [31, 22], [32, 22], [33, 22], [34, 22]],
  yangxinGate: [56, 20],
  yangxinDoor: [[55, 18], [56, 18], [57, 18]],
  eavesdrop: [12, 51],
  eavesdropWall: [14, 51],
  wastePile: [56, 47],
  drafts: [[47, 41], [51, 45], [59, 49], [50, 56], [55, 56]],
  lions: [[29, 37], [35, 37], [35, 51], [29, 51]],
  southWestSafe: [10, 80],
  bossDefeatRespawn: [32, 50],
};

/**
 * 纸堆交互定义（1 处主手谕废谕堆 + 5 处废稿纸堆 = 6 个 edict-pile 立物一一对应）。
 * - id：主堆 'waste'；5 处废稿用 1-based `'draft.1'..'draft.5'`（与场景 draftsRead 存档键一致，draftIndex 为 0..4）；
 * - propIndex：在 KUNNING_PROPS 中的下标；
 * - pileAt：纸堆立物所在格（金圈画在纸堆本体 pileAt，距离/LOS 参考 pileAt）；
 * - standAt：紧贴纸堆的可站立参考格（walkAt=true、不穿墙；所有草稿 standAt 最近邻纸堆均为自身 pileAt）。
 */
export interface KunningPaperPileDef {
  readonly id: string;
  readonly kind: 'edict' | 'draft';
  readonly propIndex: number;
  readonly pileAt: KunningTile;
  readonly standAt: KunningTile;
  readonly draftIndex: number | null;
}

export const KUNNING_PAPER_PILES: readonly KunningPaperPileDef[] = [
  { id: 'waste', kind: 'edict', propIndex: 4, pileAt: [55, 46], standAt: [55, 47], draftIndex: null },
  { id: 'draft.1', kind: 'draft', propIndex: 19, pileAt: [48, 41], standAt: [47, 41], draftIndex: 0 },
  { id: 'draft.2', kind: 'draft', propIndex: 18, pileAt: [51, 44], standAt: [51, 45], draftIndex: 1 },
  { id: 'draft.3', kind: 'draft', propIndex: 22, pileAt: [59, 48], standAt: [59, 49], draftIndex: 2 },
  { id: 'draft.4', kind: 'draft', propIndex: 20, pileAt: [50, 55], standAt: [50, 56], draftIndex: 3 },
  { id: 'draft.5', kind: 'draft', propIndex: 21, pileAt: [55, 55], standAt: [55, 56], draftIndex: 4 },
];

export interface KunningZone {
  readonly id: string;
  readonly title: string;
  /** [c0,r0,c1,r1] 闭区间。 */
  readonly rect: readonly [number, number, number, number];
}

/** 10 个分区（rect = [c0,r0,c1,r1] 闭区间，覆盖方案 §1 的 1–10 区）。 */
export const KUNNING_ZONES: readonly KunningZone[] = [
  { id: 'southEntrance', title: '南入口 · 承露夹道', rect: [28, 84, 36, 87] },
  { id: 'southStreet', title: '外廓南横街', rect: [7, 74, 57, 83] },
  { id: 'hydrangeaCourt', title: '西南海棠影壁院', rect: [7, 57, 18, 73] },
  { id: 'westAlley', title: '西宫墙外巷', rect: [7, 34, 18, 55] },
  { id: 'backlane', title: '东南值房后巷', rect: [46, 60, 60, 72] },
  { id: 'edictCourt', title: '东宫墙外巷', rect: [46, 36, 60, 58] },
  { id: 'yangxinAlley', title: '养心殿偏门 · 长夹道', rect: [50, 18, 60, 34] },
  { id: 'forecourt', title: '坤宁宫前庭 · 外院 / 东西回廊', rect: [21, 23, 43, 60] },
  { id: 'poolCore', title: '前庭核心 · 四狮莲池', rect: [25, 34, 39, 54] },
  { id: 'innerGate', title: '正殿内门', rect: [28, 16, 36, 22] },
];

export type KunningPropName =
  | 'rockery' | 'flowerpot' | 'hedge' | 'lantern' | 'edict-pile'
  | 'tree-bloom' | 'tree-bare' | 'censer' | 'crane' | 'reeds' | 'peony' | 'peony-white' | 'peony-pink' | 'hosta'
  | 'stone-bench' | 'well'
  | 'flower-cluster-pink' | 'flower-cluster-iris' | 'stone-table' | 'bronze-vat' | 'stone-spire';

export interface KunningProp {
  readonly name: KunningPropName;
  /** 立物根底锚定格（立物底边中心 = ((c+0.5)*96, (r+1)*96)）；接地底座探针格在 ASCII 恒为 `o`（树冠/花枝高枝不参与碰撞）。 */
  readonly at: KunningTile;
  /** 设计显示像素 w/h（与源图宽高比一致；运行时 setDisplaySize 与 compose 探针都读它）。 */
  readonly w: number;
  readonly h: number;
  readonly flip?: boolean;
  /**
   * 贴图相对锚格中心的水平偏移（设计 px，缺省 0；负数向左）。
   * 只挪贴图与底座盒，不改锚格、不改 ASCII `o`：用于让 2 格底座的立物（绿篱）贴图正好盖住它的两个底座格，
   * 而不是以锚格为中心向两侧各溢出半格（2026-12-31 用户反馈「灌木出戏」：贴图压到旁边宫墙上）。
   */
  readonly offsetX?: number;
}

/**
 * 地图立物（147 件，21 种：慈宁宫复用立物 + 坤宁宫专属立物；5 处废稿堆复用 edict-pile 纸堆贴图，不再放大宝箱）：
 * 根底锚定格 [c,r]（底边中心在该格中心下沿 ((c+0.5)*96, (r+1)*96)）+ 设计显示像素 w/h（与源图宽高比一致）。
 * 2026-12-31 批次 C：香炉 288×300→160×167、瑞鹤 224×304→120×163、花缸 272×248→160×146（装饰立物一律不超过主角约 170 设计 px）；
 * 新增 `stone-bench`（160×73，源图 320×146）与 `well`（128×100，源图 256×200）各按 2× 显示尺寸存源图，补南横街空旷；
 * 首版 192×88 / 144×112 经主会话拍板再收一档（160×73 / 128×100），让实体少探进邻格。
 * 2026-12-31 绿篱返工（用户「灌木有些出戏、角度也不太对」）：`hedge` 改用坤宁宫专属正俯视贴图，
 * 296×144 → 192×96（正好 2×1 格），并按底座两格的中线给 `offsetX`（±48），贴图不再压到宫墙上。
 */
export const KUNNING_PROPS: readonly KunningProp[] = [
  { name: 'censer', at: [29, 25], w: 160, h: 167 },
  { name: 'censer', at: [35, 25], w: 160, h: 167, flip: true },
  { name: 'crane', at: [25, 25], w: 120, h: 163 },
  { name: 'crane', at: [39, 25], w: 120, h: 163, flip: true },
  { name: 'edict-pile', at: [55, 46], w: 144, h: 94 },
  { name: 'reeds', at: [28, 41], w: 240, h: 240 },
  { name: 'reeds', at: [28, 47], w: 240, h: 240 },
  { name: 'reeds', at: [36, 41], w: 240, h: 240 },
  { name: 'reeds', at: [36, 47], w: 240, h: 240 },
  { name: 'tree-bloom', at: [8, 62], w: 672, h: 532 },
  { name: 'tree-bloom', at: [8, 44], w: 576, h: 456, flip: true },
  { name: 'tree-bloom', at: [24, 31], w: 672, h: 532 },
  { name: 'tree-bloom', at: [40, 31], w: 672, h: 532, flip: true },
  { name: 'tree-bare', at: [56, 69], w: 582, h: 456 },
  { name: 'rockery', at: [15, 66], w: 448, h: 432 },
  { name: 'rockery', at: [24, 57], w: 448, h: 432 },
  { name: 'rockery', at: [40, 57], w: 448, h: 432, flip: true },
  { name: 'rockery', at: [57, 63], w: 448, h: 432, flip: true },
  { name: 'edict-pile', at: [51, 44], w: 144, h: 94 },
  { name: 'edict-pile', at: [48, 41], w: 144, h: 94 },
  { name: 'edict-pile', at: [50, 55], w: 144, h: 94 },
  { name: 'edict-pile', at: [55, 55], w: 144, h: 94, flip: true },
  { name: 'edict-pile', at: [59, 48], w: 144, h: 94, flip: true },
  { name: 'flowerpot', at: [24, 27], w: 160, h: 146 },
  { name: 'flowerpot', at: [40, 27], w: 160, h: 146, flip: true },
  { name: 'flowerpot', at: [24, 36], w: 160, h: 146 },
  { name: 'flowerpot', at: [40, 36], w: 160, h: 146, flip: true },
  { name: 'flowerpot', at: [24, 44], w: 160, h: 146 },
  { name: 'flowerpot', at: [40, 44], w: 160, h: 146, flip: true },
  { name: 'flowerpot', at: [28, 59], w: 160, h: 146 },
  { name: 'flowerpot', at: [36, 59], w: 160, h: 146, flip: true },
  { name: 'flowerpot', at: [29, 85], w: 160, h: 146 },
  { name: 'flowerpot', at: [35, 85], w: 160, h: 146, flip: true },
  // 绿篱：底座恒为「锚格 + 1 个邻格」两格，贴图 192×96 居中在两格中线（offsetX = ±48 设计 px）。
  { name: 'hedge', at: [16, 75], w: 192, h: 96, offsetX: 48 },
  { name: 'hedge', at: [49, 76], w: 192, h: 96, offsetX: -48, flip: true },
  { name: 'hedge', at: [18, 36], w: 192, h: 96, offsetX: -48 },
  { name: 'hedge', at: [46, 36], w: 192, h: 96, offsetX: 48, flip: true },
  { name: 'hedge', at: [18, 45], w: 192, h: 96, offsetX: -48 },
  { name: 'hedge', at: [46, 45], w: 192, h: 96, offsetX: 48, flip: true },
  { name: 'hedge', at: [51, 24], w: 192, h: 96, offsetX: 48 },
  { name: 'hedge', at: [59, 29], w: 192, h: 96, offsetX: -48, flip: true },
  { name: 'lantern', at: [27, 82], w: 82, h: 140 },
  { name: 'lantern', at: [37, 82], w: 82, h: 140, flip: true },
  { name: 'lantern', at: [29, 70], w: 82, h: 140 },
  { name: 'lantern', at: [35, 70], w: 82, h: 140, flip: true },
  { name: 'lantern', at: [29, 64], w: 82, h: 140 },
  { name: 'lantern', at: [35, 64], w: 82, h: 140, flip: true },
  { name: 'lantern', at: [10, 35], w: 82, h: 140 },
  { name: 'lantern', at: [10, 52], w: 82, h: 140, flip: true },
  { name: 'lantern', at: [52, 22], w: 82, h: 140 },
  { name: 'lantern', at: [60, 22], w: 82, h: 140, flip: true },
  { name: 'lantern', at: [46, 56], w: 82, h: 140 },
  { name: 'lantern', at: [60, 57], w: 82, h: 140, flip: true },
  { name: 'peony', at: [26, 33], w: 154, h: 132 },
  { name: 'peony-white', at: [25, 33], w: 122, h: 108 },
  { name: 'peony', at: [38, 33], w: 154, h: 132 },
  { name: 'peony-white', at: [39, 33], w: 122, h: 108 },
  { name: 'peony', at: [8, 38], w: 154, h: 132 },
  { name: 'peony', at: [8, 47], w: 154, h: 132 },
  { name: 'peony', at: [8, 53], w: 154, h: 132 },
  { name: 'peony-white', at: [8, 54], w: 122, h: 108 },
  { name: 'peony-white', at: [16, 60], w: 122, h: 108 },
  { name: 'peony', at: [49, 64], w: 154, h: 132 },
  { name: 'hosta', at: [49, 65], w: 248, h: 174 },
  { name: 'peony', at: [17, 71], w: 154, h: 132 },
  { name: 'peony-white', at: [16, 69], w: 122, h: 108 },
  { name: 'peony', at: [8, 70], w: 154, h: 132 },
  { name: 'hosta', at: [9, 70], w: 248, h: 174 },
  { name: 'peony-white', at: [9, 72], w: 122, h: 108 },
  { name: 'peony', at: [10, 77], w: 154, h: 132 },
  { name: 'peony-white', at: [9, 79], w: 122, h: 108 },
  { name: 'peony-white', at: [9, 77], w: 122, h: 108 },
  // 2026-12-31 批次 C：南横街补空——石凳 2 处（北墙根 row 74，御路东西两侧对称）+ 八角井栏 1 处（东段开阔处 row 80）。
  { name: 'stone-bench', at: [21, 74], w: 160, h: 73 },
  { name: 'stone-bench', at: [44, 74], w: 160, h: 73, flip: true },
  { name: 'well', at: [52, 80], w: 128, h: 100 },
  // 2027-01-01 两宫补景轮 · 坤宁宫第一阶段 A：花坛加密 19 → 46 株（粉牡丹 124×106 = 源图 2×，白牡丹/牡丹/hosta 沿用原尺寸）。
  // 每床按多行多列错落铺满，原 19 株全部保留；第二阶段再每床补 1 丛低矮花丛。
  // bed1 [24-27,32-34]（+3 → 5）
  { name: 'peony-pink', at: [24, 34], w: 124, h: 106 },
  { name: 'peony', at: [27, 34], w: 154, h: 132 },
  { name: 'peony-white', at: [24, 32], w: 122, h: 108 },
  // bed2 [37-40,32-34]（+3 → 5）
  { name: 'peony-pink', at: [37, 34], w: 124, h: 106 },
  { name: 'peony-white', at: [40, 34], w: 122, h: 108, flip: true },
  { name: 'peony', at: [40, 32], w: 154, h: 132, flip: true },
  // bed3 [7-9,35-39]（+4 → 5，含顶角 hosta 叶团打底）
  { name: 'hosta', at: [8, 35], w: 248, h: 174 },
  { name: 'peony-white', at: [7, 36], w: 122, h: 108 },
  { name: 'peony-pink', at: [9, 37], w: 124, h: 106, flip: true },
  { name: 'peony', at: [7, 39], w: 154, h: 132 },
  // bed4 [7-9,45-48]（+3 → 4，含底角 hosta）
  { name: 'peony-pink', at: [7, 45], w: 124, h: 106 },
  { name: 'peony-white', at: [9, 46], w: 122, h: 108, flip: true },
  { name: 'hosta', at: [9, 48], w: 248, h: 174, flip: true },
  // bed5 [7-9,52-54]（+2 → 4）
  { name: 'peony-pink', at: [7, 52], w: 124, h: 106 },
  { name: 'peony-white', at: [9, 53], w: 122, h: 108, flip: true },
  // bed6 [16-17,59-61]（+2 → 3）
  { name: 'peony-pink', at: [17, 59], w: 124, h: 106, flip: true },
  { name: 'peony', at: [17, 61], w: 154, h: 132, flip: true },
  // bed7 [48-50,63-66]（+2 → 4）
  { name: 'peony-pink', at: [48, 63], w: 124, h: 106 },
  { name: 'peony-white', at: [50, 66], w: 122, h: 108, flip: true },
  // bed8 [15-18,68-72]（+4 → 6，含底角 hosta）
  { name: 'peony-pink', at: [15, 68], w: 124, h: 106 },
  { name: 'peony-white', at: [18, 68], w: 122, h: 108, flip: true },
  { name: 'peony', at: [15, 72], w: 154, h: 132 },
  { name: 'hosta', at: [18, 72], w: 248, h: 174, flip: true },
  // bed9 [7-10,69-72]（+2 → 5）
  { name: 'peony-pink', at: [7, 71], w: 124, h: 106 },
  { name: 'peony-white', at: [10, 72], w: 122, h: 108, flip: true },
  // bed10 [8-11,76-79]（+2 → 5）
  { name: 'peony-pink', at: [8, 76], w: 124, h: 106 },
  { name: 'peony', at: [11, 78], w: 154, h: 132, flip: true },
  // 2027-01-01 两宫补景轮 · 坤宁宫第一阶段 B：用现有立物补空（25 件，各 1 格接地底座；ASCII 对应底座格改 o）。
  // 南横街：石凳 2（与已有 [21,74]/[44,74] 成组）+ 宫灯 2（御路两侧 row 76）+ 花缸 2（东西端墙角）。
  { name: 'stone-bench', at: [18, 74], w: 160, h: 73 },
  { name: 'stone-bench', at: [47, 74], w: 160, h: 73, flip: true },
  { name: 'lantern', at: [27, 76], w: 82, h: 140 },
  { name: 'lantern', at: [37, 76], w: 82, h: 140, flip: true },
  { name: 'flowerpot', at: [8, 75], w: 160, h: 146 },
  { name: 'flowerpot', at: [56, 75], w: 160, h: 146, flip: true },
  // 东宫墙外巷（废谕偏院）：石凳 2（院内东西墙根对设）+ 花缸 2（巷内东西墙根）。
  { name: 'stone-bench', at: [50, 49], w: 160, h: 73 },
  { name: 'stone-bench', at: [56, 49], w: 160, h: 73, flip: true },
  { name: 'flowerpot', at: [46, 52], w: 160, h: 146 },
  { name: 'flowerpot', at: [60, 55], w: 160, h: 146, flip: true },
  // 西宫墙外巷：花缸 2（东侧宫墙、月门上下对称）。
  { name: 'flowerpot', at: [18, 37], w: 160, h: 146 },
  { name: 'flowerpot', at: [18, 44], w: 160, h: 146, flip: true },
  // 东南值房后巷：石凳 2（北墙根 1 + 南墙根 1；原 [57,60] 被假山贴图遮挡，改 [56,72]）+ 花缸 2（西墙 / 东南角）。
  { name: 'stone-bench', at: [48, 60], w: 160, h: 73 },
  { name: 'stone-bench', at: [56, 72], w: 160, h: 73, flip: true },
  { name: 'flowerpot', at: [46, 67], w: 160, h: 146 },
  { name: 'flowerpot', at: [58, 71], w: 160, h: 146, flip: true },
  // 海棠影壁院：石凳 1（海棠树下）+ 花缸 2（西南墙脚 / 东北墙角）。
  { name: 'stone-bench', at: [10, 63], w: 160, h: 73 },
  { name: 'flowerpot', at: [7, 66], w: 160, h: 146 },
  { name: 'flowerpot', at: [17, 57], w: 160, h: 146, flip: true },
  // 养心殿偏门长夹道：花缸 2（北墙根两角）+ 宫灯 2（南端折墙转角）。
  { name: 'flowerpot', at: [51, 19], w: 160, h: 146 },
  { name: 'flowerpot', at: [60, 19], w: 160, h: 146, flip: true },
  { name: 'lantern', at: [51, 34], w: 82, h: 140 },
  { name: 'lantern', at: [60, 34], w: 82, h: 140, flip: true },
  // 前庭北露台：宫灯 2（台基两端/回廊边对称；原拟 [24,29]/[40,29] 落在海棠树冠下会被遮挡，改到 [24,24]/[40,24]，不压中轴与心防横移带）。
  { name: 'lantern', at: [24, 24], w: 82, h: 140 },
  { name: 'lantern', at: [40, 24], w: 82, h: 140, flip: true },
  // 2027-01-01 两宫补景轮 · 坤宁宫第二阶段 A：10 块花坛每床补 1 丛低矮花丛（粉/鸢尾按床交替；花圃株数 46 → 56，含 19 株原有）。
  { name: 'flower-cluster-pink', at: [27, 32], w: 128, h: 100 },      // bed1
  { name: 'flower-cluster-iris', at: [37, 32], w: 116, h: 92 },       // bed2
  { name: 'flower-cluster-pink', at: [9, 39], w: 128, h: 100 },       // bed3
  { name: 'flower-cluster-iris', at: [8, 45], w: 116, h: 92 },        // bed4
  { name: 'flower-cluster-pink', at: [7, 54], w: 128, h: 100 },       // bed5
  { name: 'flower-cluster-iris', at: [16, 59], w: 116, h: 92 },       // bed6
  { name: 'flower-cluster-pink', at: [50, 63], w: 128, h: 100 },      // bed7
  { name: 'flower-cluster-iris', at: [16, 70], w: 116, h: 92 },       // bed8
  { name: 'flower-cluster-pink', at: [7, 69], w: 128, h: 100 },       // bed9
  { name: 'flower-cluster-iris', at: [8, 79], w: 116, h: 92 },        // bed10
  // 第二阶段 B：石桌 ×3（南横街 south.0 巡逻矩形圈内空场 [17,79]，两侧配石凳成组；东宫墙外巷废谕偏院空地 [53,49]；西宫墙外巷巡逻圈内 [13,42]）。
  { name: 'stone-table', at: [17, 79], w: 144, h: 108 },
  { name: 'stone-bench', at: [15, 79], w: 160, h: 73 },
  { name: 'stone-bench', at: [19, 79], w: 160, h: 73, flip: true },
  { name: 'stone-table', at: [53, 49], w: 144, h: 108 },
  { name: 'stone-table', at: [13, 42], w: 144, h: 108 },
  // 铜缸 ×2：前庭北露台对称位（鹤—缸—香炉 | 香炉—缸—鹤）。
  { name: 'bronze-vat', at: [27, 25], w: 156, h: 156 },
  { name: 'bronze-vat', at: [37, 25], w: 156, h: 156, flip: true },
  // 小石笋 ×3：前庭叠石 [24,57]/[40,57] 脚前点缀（原拟 [28,58]/[36,58] 预览里与既有花缸 [28,59]/[36,59] 重叠，改到叠石脚下）。
  { name: 'stone-spire', at: [24, 59], w: 92, h: 136 },
  { name: 'stone-spire', at: [40, 59], w: 92, h: 136, flip: true },
  { name: 'stone-spire', at: [25, 60], w: 92, h: 136 },
];

/** 宝箱（22 个；固定 ID 01–22，不挡主路、不含关键道具；全部贴墙角/立物边）。 */
export interface KunningChest {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

export const KUNNING_CHESTS: readonly KunningChest[] = [
  { id: 'ch01.kunning.01', at: [37, 83], chips: 1 },
  { id: 'ch01.kunning.02', at: [27, 83], chips: 1 },
  { id: 'ch01.kunning.03', at: [57, 83], chips: 1 },
  { id: 'ch01.kunning.04', at: [57, 74], chips: 2 },
  { id: 'ch01.kunning.05', at: [14, 71], chips: 1 },
  { id: 'ch01.kunning.06', at: [18, 67], chips: 2 },
  { id: 'ch01.kunning.07', at: [11, 57], chips: 1 },
  { id: 'ch01.kunning.08', at: [18, 34], chips: 2 },
  { id: 'ch01.kunning.09', at: [7, 34], chips: 1 },
  { id: 'ch01.kunning.10', at: [7, 51], chips: 2 },
  { id: 'ch01.kunning.11', at: [55, 60], chips: 1 },
  { id: 'ch01.kunning.12', at: [46, 72], chips: 2 },
  { id: 'ch01.kunning.13', at: [56, 44], chips: 1 },
  { id: 'ch01.kunning.14', at: [56, 52], chips: 2 },
  { id: 'ch01.kunning.15', at: [50, 52], chips: 2 },
  { id: 'ch01.kunning.16', at: [50, 41], chips: 1 },
  { id: 'ch01.kunning.17', at: [43, 54], chips: 2 },
  { id: 'ch01.kunning.18', at: [37, 23], chips: 1 },
  { id: 'ch01.kunning.19', at: [27, 23], chips: 1 },
  { id: 'ch01.kunning.20', at: [43, 60], chips: 2 },
  { id: 'ch01.kunning.21', at: [43, 23], chips: 2 },
  { id: 'ch01.kunning.22', at: [29, 62], chips: 3 },
];

/** 13 名普通巡逻（稳定 id）：太监·幻影 8（kind phantom）+ 金吾卫 5（kind guard）。路径逐格可走、轴对齐、不跨墙、不进泉池安全区。
 *  yangxin.eunuch 为养心殿偏门长夹道落单太监（row 25 东口南侧口袋 [58,26]–[59,26]），供 10 秒善变背刺引导可达。 */
export const KUNNING_PATROLS: readonly PatrolDef[] = [
  {
    id: 'south.0', kind: 'phantom', label: '太监·幻影',
    path: [[14, 76], [21, 76], [21, 82], [14, 82], [14, 76]], speed: 95, pauseMs: 1400, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'south.1', kind: 'phantom', label: '太监·幻影',
    path: [[24, 77], [30, 77], [30, 80], [24, 80], [24, 77]], speed: 95, pauseMs: 1300, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'south.2', kind: 'phantom', label: '太监·幻影',
    path: [[42, 77], [55, 77], [55, 82], [42, 82], [42, 77]], speed: 100, pauseMs: 1200, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'hydrangea', kind: 'phantom', label: '太监·幻影',
    path: [[12, 58], [18, 58], [18, 65], [12, 65], [12, 58]], speed: 90, pauseMs: 1500, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'west.alley', kind: 'phantom', label: '太监·幻影',
    path: [[11, 35], [16, 35], [16, 46], [11, 46], [11, 35]], speed: 95, pauseMs: 1300, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'backlane.guard', kind: 'guard', label: '金吾卫',
    path: [[47, 61], [53, 61], [53, 71], [47, 71], [47, 61]], speed: 105, pauseMs: 1000, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'edict.eunuch', kind: 'phantom', label: '太监·幻影',
    path: [[48, 36], [60, 36]], speed: 95, pauseMs: 1200, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'edict.guard.0', kind: 'guard', label: '金吾卫',
    path: [[48, 42], [48, 57]], speed: 100, pauseMs: 1100, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'edict.guard.1', kind: 'guard', label: '金吾卫',
    path: [[58, 40], [58, 57]], speed: 100, pauseMs: 1000, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'court.eunuch', kind: 'phantom', label: '太监·幻影',
    path: [[28, 27], [36, 27], [36, 33], [28, 33], [28, 27]], speed: 95, pauseMs: 1300, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'court.guard.0', kind: 'guard', label: '金吾卫',
    path: [[26, 55], [38, 55], [38, 60], [26, 60], [26, 55]], speed: 105, pauseMs: 1000, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'court.guard.1', kind: 'guard', label: '金吾卫',
    path: [[21, 44], [21, 54]], speed: 100, pauseMs: 1200, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'yangxin.eunuch', kind: 'phantom', label: '太监·幻影',
    path: [[58, 26], [59, 26]], speed: 85, pauseMs: 1500, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
];

/** 养心殿偏门 2 名剧情哨兵（不参与巡逻，不进 KUNNING_PATROLS；位置在门内两侧 [54,20] / [58,20]）。 */
export interface KunningStoryGuard {
  readonly id: string;
  readonly kind: 'guard';
  readonly label: string;
  readonly at: KunningTile;
  readonly facing: Facing;
}

export const KUNNING_STORY_GUARDS: readonly KunningStoryGuard[] = [
  { id: 'yangxin.guard.0', kind: 'guard', label: '金吾卫', at: [54, 20], facing: 'right' },
  { id: 'yangxin.guard.1', kind: 'guard', label: '金吾卫', at: [58, 20], facing: 'left' },
];

/**
 * 按动态门状态返回生效后的 RoomDef（新对象；不改 KUNNING_ROOM / KUNNING_ROOM_ASCII）。
 * 只切换 inner 与 yangxin 门格（`=` ↔ `#`），其它字符与 KUNNING_ROOM_ASCII 逐格相同。
 * `KUNNING_ROOM` = 全关基准 = kunningRoom({ innerOpen: false, yangxinOpen: false })。
 */
export function kunningRoom(state: KunningRoomState): RoomDef {
  const innerOpen = state.innerOpen === true;
  const yangxinOpen = state.yangxinOpen === true;
  const innerSet = new Set(KUNNING_GATES.inner.map(([c, r]) => `${c},${r}`));
  const yangxinSet = new Set(KUNNING_GATES.yangxin.map(([c, r]) => `${c},${r}`));
  const ascii = KUNNING_ROOM_ASCII.map((line, r) => {
    let out = '';
    for (let c = 0; c < line.length; c += 1) {
      const key = `${c},${r}`;
      const ch = line[c] ?? '#';
      if (innerSet.has(key)) out += innerOpen ? '=' : '#';
      else if (yangxinSet.has(key)) out += yangxinOpen ? '=' : '#';
      else out += ch;
    }
    return out;
  });
  return { ...KUNNING_ROOM_BASE, ascii };
}

const KUNNING_ROOM_BASE: RoomDef = {
  id: 'ch01.kunning',
  chapter: 'ch01',
  title: '坤宁宫',
  size: [KUNNING_COLS, KUNNING_ROWS],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: KUNNING_ROOM_ASCII,
  spawn: { at: KUNNING_POINTS.spawn, facing: 'up' },
  sightBlockers: ['#'],
  interactables: [],
  patrols: KUNNING_PATROLS,
};

/** 全关基准 RoomDef（inner / yangxin 门格为 `#`，其余照抄全开基准）。 */
export const KUNNING_ROOM: RoomDef = kunningRoom({ innerOpen: false, yangxinOpen: false });

/** 纯数据体检（不检查可达性；BFS 与门状态矩阵见 test/kunning-map.test.ts）。返回空数组表示通过。 */
export function validateKunningData(): string[] {
  const errs: string[] = [];
  const tileSet = new Set(['#', '.', '~', 'o', '=', 'P']);
  const terrainSet = new Set(['x', 's', 'o', 'g', 'f', 'w', 'b', 'd', 't', 'm']);
  if (KUNNING_COLS !== 64 || KUNNING_ROWS !== 88) errs.push('size != 64x88');
  if (KUNNING_ROOM.size[0] !== 64 || KUNNING_ROOM.size[1] !== 88) errs.push('room.size != 64x88');
  if (KUNNING_ROOM.tileSize !== 96) errs.push('tileSize != 96');
  if (KUNNING_ROOM_ASCII.length !== KUNNING_ROWS) errs.push('ascii rows');
  if (KUNNING_TERRAIN.length !== KUNNING_ROWS) errs.push('terrain rows');
  for (let r = 0; r < KUNNING_ROOM_ASCII.length; r += 1) {
    const line = KUNNING_ROOM_ASCII[r] ?? '';
    if (line.length !== KUNNING_COLS) errs.push(`ascii row ${r} len ${line.length}`);
    for (const ch of line) if (!tileSet.has(ch)) errs.push(`ascii row ${r} bad char ${ch}`);
    const tline = KUNNING_TERRAIN[r] ?? '';
    if (tline.length !== KUNNING_COLS) errs.push(`terrain row ${r} len ${tline.length}`);
    for (const ch of tline) if (!terrainSet.has(ch)) errs.push(`terrain row ${r} bad char ${ch}`);
  }
  const walk = new Set(['.', '~', 'P', '=']);
  const walkAt = (c: number, r: number) => walk.has(KUNNING_ROOM_ASCII[r]?.[c] ?? '#');
  const walkBaseAt = (c: number, r: number) => walk.has(KUNNING_ROOM.ascii[r]?.[c] ?? '#');
  for (const key of ['spawn', 'ciningReturn', 'frontPoolCenter', 'yangxinGate', 'eavesdrop', 'wastePile', 'southWestSafe', 'bossDefeatRespawn'] as const) {
    const [c, r] = KUNNING_POINTS[key];
    if (!walkBaseAt(c, r)) errs.push(`point ${key} not standable in closed baseline: ${c},${r}`);
    if (!walkAt(c, r)) errs.push(`point ${key} not standable in canonical: ${c},${r}`);
  }
  if (!walkAt(KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1])) errs.push('innerGate not standable in open canonical');
  for (const [c, r] of KUNNING_POINTS.drafts) if (!walkBaseAt(c, r)) errs.push(`draft not standable: ${c},${r}`);
  const lions = KUNNING_POINTS.lions;
  if (lions.length !== 4) errs.push(`lions: ${lions.length}`);
  for (let i = 0; i < lions.length; i += 1) {
    const [c, r] = lions[i]!;
    if (KUNNING_ROOM_ASCII[r]?.[c] !== 'o') errs.push(`lion ${i} not o: ${c},${r}`);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (!walkAt(c + dc, r + dr)) errs.push(`lion ${i} neighbor not walkable: ${c + dc},${r + dr}`);
    }
    for (let j = i + 1; j < lions.length; j += 1) {
      const [c2, r2] = lions[j]!;
      if (Math.abs(c - c2) + Math.abs(r - r2) < 2) errs.push(`lions too close: ${i},${j}`);
    }
  }
  for (const key of ['inner', 'yangxin', 'ciningDoor', 'moonWest', 'moonEast', 'outerGate'] as const) {
    for (const [c, r] of KUNNING_GATES[key]) {
      if (KUNNING_ROOM_ASCII[r]?.[c] !== '=') errs.push(`gate ${key} not = in canonical: ${c},${r}`);
    }
  }
  for (const [c, r] of [...KUNNING_GATES.inner, ...KUNNING_GATES.yangxin]) {
    if (KUNNING_ROOM.ascii[r]?.[c] !== '#') errs.push(`closed gate not # in KUNNING_ROOM: ${c},${r}`);
  }
  for (const [c, r] of KUNNING_GATES.ciningDoor) {
    if (KUNNING_ROOM.ascii[r]?.[c] !== '=') errs.push(`ciningDoor not = in KUNNING_ROOM: ${c},${r}`);
  }
  if (KUNNING_CHESTS.length !== 22) errs.push(`chests: ${KUNNING_CHESTS.length}`);
  if (new Set(KUNNING_CHESTS.map((x) => x.id)).size !== KUNNING_CHESTS.length) errs.push('chest id dup');
  const wantIds = Array.from({ length: 22 }, (_, i) => `ch01.kunning.${String(i + 1).padStart(2, '0')}`);
  for (const id of wantIds) if (!KUNNING_CHESTS.some((x) => x.id === id)) errs.push(`chest id missing: ${id}`);
  for (const chest of KUNNING_CHESTS) {
    const [c, r] = chest.at;
    if (!walkBaseAt(c, r)) errs.push(`chest not standable: ${chest.id} ${c},${r}`);
    if (!(chest.chips >= 1 && chest.chips <= 3 && Number.isInteger(chest.chips))) errs.push(`chest chips: ${chest.id} ${chest.chips}`);
  }
  for (let i = 0; i < KUNNING_CHESTS.length; i += 1) {
    for (let j = i + 1; j < KUNNING_CHESTS.length; j += 1) {
      const [c1, r1] = KUNNING_CHESTS[i]!.at;
      const [c2, r2] = KUNNING_CHESTS[j]!.at;
      if (Math.hypot(c1 - c2, r1 - r2) < 5) errs.push(`chests too close: ${KUNNING_CHESTS[i]!.id},${KUNNING_CHESTS[j]!.id}`);
    }
  }
  const zoneIds = new Set(KUNNING_ZONES.map((z) => z.id));
  if (KUNNING_ZONES.length !== 10 || zoneIds.size !== 10) errs.push(`zones: ${KUNNING_ZONES.length}`);
  for (const z of KUNNING_ZONES) {
    const [c0, r0, c1, r1] = z.rect;
    if (!(c0 >= 0 && r0 >= 0 && c1 < KUNNING_COLS && r1 < KUNNING_ROWS && c0 <= c1 && r0 <= r1)) errs.push(`zone rect: ${z.id}`);
  }
  if (KUNNING_PATROLS.length !== 13) errs.push(`patrols: ${KUNNING_PATROLS.length}`);
  if (new Set(KUNNING_PATROLS.map((p) => p.id)).size !== KUNNING_PATROLS.length) errs.push('patrol id dup');
  for (const p of KUNNING_PATROLS) {
    if (!p.label || (p.kind === 'phantom' && p.label !== '太监·幻影') || (p.kind === 'guard' && p.label !== '金吾卫')) errs.push(`patrol label/kind: ${p.id}`);
    if (p.path.length < 2) errs.push(`patrol path short: ${p.id}`);
    for (let i = 0; i < p.path.length; i += 1) {
      const [c, r] = p.path[i]!;
      if (!walkBaseAt(c, r)) errs.push(`patrol ${p.id} blocked: ${c},${r}`);
      if (i > 0) {
        const [pc, pr] = p.path[i - 1]!;
        if (pc !== c && pr !== r) errs.push(`patrol ${p.id} diagonal: ${pc},${pr}->${c},${r}`);
        const dc = Math.sign(c - pc);
        const dr = Math.sign(r - pr);
        let cc = pc;
        let rr = pr;
        while (cc !== c || rr !== r) {
          cc += dc;
          rr += dr;
          if (!walkBaseAt(cc, rr)) errs.push(`patrol ${p.id} segment blocked: ${cc},${rr}`);
        }
      }
    }
  }
  if (KUNNING_STORY_GUARDS.length !== 2) errs.push(`story guards: ${KUNNING_STORY_GUARDS.length}`);
  for (const g of KUNNING_STORY_GUARDS) {
    const [c, r] = g.at;
    if (!walkBaseAt(c, r)) errs.push(`story guard not standable: ${g.id}`);
    if (KUNNING_PATROLS.some((pt) => pt.id === g.id)) errs.push(`story guard dup patrol id: ${g.id}`);
  }
  const propNames = new Set([
    'rockery', 'flowerpot', 'hedge', 'lantern', 'edict-pile',
    'tree-bloom', 'tree-bare', 'censer', 'crane', 'reeds', 'peony', 'peony-white', 'peony-pink', 'hosta',
    'stone-bench', 'well',
    'flower-cluster-pink', 'flower-cluster-iris', 'stone-table', 'bronze-vat', 'stone-spire',
  ]);
  for (const p of KUNNING_PROPS) {
    const [c, r] = p.at;
    if (!propNames.has(p.name)) errs.push(`prop name: ${p.name}`);
    if (!(c >= 0 && r >= 0 && c < KUNNING_COLS && r < KUNNING_ROWS)) errs.push(`prop at: ${p.name} ${c},${r}`);
    if (!(p.w > 0 && p.h > 0)) errs.push(`prop size: ${p.name}`);
  }
  // 花圃 g 统一整圃不可踩（ASCII 全为 o）
  for (let r = 0; r < KUNNING_ROWS; r += 1) {
    for (let c = 0; c < KUNNING_COLS; c += 1) {
      if (KUNNING_TERRAIN[r]?.[c] === 'g') {
        if (KUNNING_ROOM_ASCII[r]?.[c] !== 'o') errs.push(`grass g not o in canonical: ${c},${r}`);
        if (KUNNING_ROOM.ascii[r]?.[c] !== 'o') errs.push(`grass g not o in closed room: ${c},${r}`);
      }
    }
  }
  // 出生点与返程点分离：出生点距 ciningReturn 中心 > 1.5 格，避免出生在返程触发圈内
  if (Math.hypot(KUNNING_POINTS.spawn[0] - KUNNING_POINTS.ciningReturn[0], KUNNING_POINTS.spawn[1] - KUNNING_POINTS.ciningReturn[1]) <= 1.5) {
    errs.push('spawn too close to ciningReturn');
  }
  // 纸堆 1+5 契约：propIndex 指向对应 edict-pile、pileAt 为立物锚格 o、standAt 可站且离 pileAt ≤1.5 格
  const pileIds = new Set<string>();
  const draftIndices = new Set<number>();
  for (const pp of KUNNING_PAPER_PILES) {
    if (pileIds.has(pp.id)) errs.push(`paper pile dup id: ${pp.id}`);
    pileIds.add(pp.id);
    const prop = KUNNING_PROPS[pp.propIndex];
    if (!prop || prop.name !== 'edict-pile') errs.push(`paper pile propIndex invalid: ${pp.id}`);
    else if (prop.at[0] !== pp.pileAt[0] || prop.at[1] !== pp.pileAt[1]) errs.push(`paper pile pileAt mismatch: ${pp.id}`);
    if (pp.pileAt[1] === undefined || KUNNING_ROOM.ascii[pp.pileAt[1]]?.[pp.pileAt[0]] !== 'o') errs.push(`paper pileAt not o: ${pp.id}`);
    if (!walkBaseAt(pp.standAt[0], pp.standAt[1]) || !walkAt(pp.standAt[0], pp.standAt[1])) errs.push(`paper standAt not standable: ${pp.id}`);
    if (Math.hypot(pp.standAt[0] - pp.pileAt[0], pp.standAt[1] - pp.pileAt[1]) > 1.5) errs.push(`paper standAt too far: ${pp.id}`);
    if (pp.kind === 'edict') {
      if (pp.draftIndex !== null) errs.push(`edict pile draftIndex must be null: ${pp.id}`);
    } else {
      if (pp.draftIndex === null || pp.draftIndex < 0 || pp.draftIndex > 4 || draftIndices.has(pp.draftIndex)) errs.push(`draftIndex invalid: ${pp.id}`);
      else draftIndices.add(pp.draftIndex);
      const di = KUNNING_POINTS.drafts[pp.draftIndex!];
      if (!di || di[0] !== pp.standAt[0] || di[1] !== pp.standAt[1]) errs.push(`drafts[${pp.draftIndex}] mismatch with standAt: ${pp.id}`);
    }
  }
  if (KUNNING_PAPER_PILES.length !== 6 || pileIds.size !== 6 || draftIndices.size !== 5) errs.push('paper pile count/draftIndex incomplete');
  for (const chest of KUNNING_CHESTS) {
    if (KUNNING_TERRAIN[chest.at[1]]?.[chest.at[0]] === 'g') errs.push(`chest on grass g: ${chest.id}`);
  }
  return errs;
}
