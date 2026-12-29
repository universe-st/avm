/**
 * 第一章 · 坤宁宫（64 列 × 88 行正交格，96 设计 px/格，原点 (0,0) 左上）。
 *
 * 设计依据：docs/PLAN-KUNNING-PALACE.md §1–§2 与 .evidence/kunning/CONTRACT.md §1（地图部分）。
 * 坐标一律零基 `[列, 行]`；**碰撞与视线唯一真值 = RoomDef.ascii**（全项目统一六字符）：
 * - `#` 墙 / 建筑 / 宫墙折墙 —— 挡路、挡视线
 * - `.` 可走石面（宫砖主路 / 院落 / 台基 / 廊下）
 * - `~` 可走地毯 / 软质地面（正殿内殿红毯，不挡视线）
 * - `o` 挡路不挡视线：池水、假山、花坛、摊棚、残碑、绿篱、宫灯、废谕堆 / 废匣、树座、石狮座（sightBlockers 只含 `#`）
 * - `=` 门洞门槛（常开：ciningDoor / 西门月门 / 东门月门 / 外门；动态：inner 与 yangxin）
 * - `P` 出生点（全图唯一，(32,86)，朝上；即南入口·承露夹道中央、返回慈宁宫的交互点同格）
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
 * 2) southStreet 外廓南横街 [6,74]-[58,83]
 * 3) hydrangeaCourt 西南海棠影壁院 [6,56]-[20,72]
 * 4) westAlley 西宫墙外巷·偷听角 [10,34]-[19,56]
 * 5) backlane 东南值房后巷 [44,60]-[58,73]
 * 6) edictCourt 东宫墙外巷·御笔废谕偏院 [44,36]-[62,58]
 * 7) yangxinAlley 养心殿偏门·长夹道 [50,18]-[63,34]
 * 8) forecourt 坤宁宫前庭·外院/东西回廊 [20,22]-[44,61]
 * 9) poolCore 前庭核心·六狮泉池 [24,36]-[40,52]
 * 10) innerGate 正殿内门 [28,16]-[36,22]
 * 另有未单列分区的中央轴夹道（rows 62–74 cols 29–35，外门宽 3 格 cols 31–33 row 61）
 * 与东侧折巷（cols 60–62 rows 35–62，连接长夹道南口、废谕偏院东口与值房后巷）。
 *
 * ## 关键路线（全部从 spawn [32,86] 起连通；门全关时除正殿内门后之外全可达）
 * - 南入口 → 南横街：row 83 cols 29–35 → 街面 rows 75–82 cols 7–57。
 * - 南横街三个岔口：西 cols 10–14 row 74 → 海棠影壁院南口 row 73 cols 10–14；
 *   中 cols 29–35 row 74 → 中轴夹道 rows 62–74 → 外门 cols 31–33 row 61 → 前庭；
 *   东 cols 48–52 row 74 → 值房后巷 rows 60–73。
 * - 海棠影壁院北口 row 56 cols 12–15 → 西宫墙外巷 rows 35–55 → 西门月门 cols 19–20 rows 39–41 → 前庭西回廊。
 * - 值房后巷 north 门洞 row 59 cols 50–52 → 废谕偏院；值房后巷东口 rows 60–62 cols 58–62 → 东侧折巷；
 *   折巷向北 rows 35–59 cols 60–62 → 长夹道南口 row 34 cols 60–62；折巷中段 row 47–49 cols 59 → 废谕偏院东口。
 * - 废谕偏院北口 row 36 cols 53–55 → 长夹道南口西支 row 34 cols 53–55；西门月门 cols 44–45 rows 39–41 → 前庭东回廊。
 * - 前庭外院环状：rows 23–35 北院、rows 53–60 南院、cols 21–23 西回廊、cols 41–43 东回廊；
 *   泉池内圈 rows 36–52 cols 24–40 的石台 / 池心石桥不设巡逻。
 * - 正殿内门：先走到 [32,23]，innerOpen=true 后穿过 cols 30–34 rows 21–22 进入 rows 16–20 殿内。
 * - 养心殿偏门：长夹道 rows 19–33 cols 51–62，两段折墙（row 23 cols 51–55 与 row 27 cols 58–62）
 *   形成之字路；北端 row 18 cols 55–57 为 yangxin 门格，交互点 [56,20]，两名剧情哨兵在 [54,20]/[58,20]。
 *
 * ## 地表（KUNNING_TERRAIN，与 ascii 同 64×88，一格一码）
 * `x` 实体墙/屋面 · `s` 宫砖主路 · `o` 暖灰砖院落 · `g` 草土 · `f` 花径 · `w` 水面 ·
 * `b` 池心石台/石桥 · `d` 门槛门洞 · `t` 台基/回廊 · `m` 廊下石板。
 * 墙格恒 `x`；水格恒 `w`（泉池 54 格）；门格恒 `d`。
 *
 * ## 维护方式
 * 直接编辑本文件的 `KUNNING_ROOM_ASCII` / `KUNNING_TERRAIN` 与下面的常量表；
 * 所有 `o` 格必须由 `KUNNING_PROPS` 立物、泉池水面或石狮座覆盖（test/kunning-map.test.ts 护栏，
 * compose 脚本也会校验立物探针不落在可走格）。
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
  '#############################.......############################',
  '#############################..~~~..############################',
  '#############################..~~~..###################===######',
  '#############################..~~~..###############o...........#',
  '#############################..~~~..###############o.........o.#',
  '##############################=====################.........ooo#',
  '##############################=====################.........ooo#',
  '######################o...................o#############.......#',
  '#####################ooo.................ooo#######............#',
  '#####################ooo.................ooo#######.......ooo..#',
  '#####################.o..ooo.........ooo....#######............#',
  '#####################....ooo.........ooo....#######.......######',
  '#####################oo...................oo#######............#',
  '#####################oo...................oo#######..o.........#',
  '#####################oo...................oo#######.ooo.o......#',
  '#####################.......................#######.ooo.o.....o#',
  '#####################.......................#######...........o#',
  '#####################oo...ooo.............oo#######............#',
  '#####################oo...ooo.............oo#########...####...#',
  '##########.........##oo....o..............oo#########...####...#',
  '##########o........##.......................#########...####...#',
  '##########o........##.......................##.............#...#',
  '##########...ooo...##.....oo...o.o...oo.....##.............#...#',
  '##########.........==.....oo.o.o.o.o.oo.....==.............#...#',
  '##########.........==.....oo...o.o...oo.....==oo...........#...#',
  '##########.........==.......................==oo...........#...#',
  '##########........o##.......................##...###..####.#...#',
  '##########........o##.....oo...o.o...oo.....##...#oo.....#.#...#',
  '##########.........##.....oo.o.o.o.o.oo.....##...#oo.....#.#...#',
  '##########....ooo..##.....oo...o.o...oo.....##...#....ooo#.#...#',
  '##########.........##.......................##........ooo#.#...#',
  '##########.........##.......................##...........#.#...#',
  '##########.........##.....oo...o.o...oo.....##...#.......#.#...#',
  '##########.........##.....oo.o.o.o.o.oo.....##...#.......#.#...#',
  '##########ooo.#....##.....oo...o.o...oo.....##...#.........#...#',
  '##########....#....##.......................##...#....o....#...#',
  '##########....#....##.......................##...#....o..#.#...#',
  '##########.........##.......................##...#.......#.#...#',
  '##########.........##.......................##.o.###..####.#...#',
  '##########.........##....ooo.........ooo....##.o.oo........#...#',
  '############o...#####....ooo.........ooo....##...oo.ooo....#...#',
  '#######....#o..#....#.o...................o.##.............#...#',
  '#######....#...#....#ooo.................ooo##.............#...#',
  '#######....#...#....#ooo.................ooo######...######....#',
  '#######....#..o#....#.......................#...........o......#',
  '#######.......o.....###########===###########...........o......#',
  '###########.....#############.......#########..................#',
  '#######.............#########.......#########.............######',
  '#######.............#########.......#########..oo.........######',
  '#######...#.....#...#########.......#########..oo.........######',
  '#######...#.....#...#########o.....o#########.............######',
  '#######...#..o..#...#########o.....o#########.............######',
  '###########.ooo.#############.......#########...ooo..oo...######',
  '#######...#.ooo.#...#########.......#########........oo...######',
  '#######...#..o..#...#########.......#########.............######',
  '#######...#.....#...#########o.....o#########.............######',
  '#######.............#########o.....o#########.............######',
  '##########.....##############.......#########.............######',
  '##########.....##############.......############.....###########',
  '#######.o.............o.............o.....................######',
  '#######.o........ooo..o.............o.....................######',
  '#######.ooo...................................ooo.......o.######',
  '#######..........................oo.....................o.######',
  '#######...........oo.............oo.......................######',
  '#######..ooo......oo..........ooooo........oo.............######',
  '#######...........oo.......................oo.............######',
  '#######....................................oo.............######',
  '#############################.......############################',
  '#############################o.....o############################',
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
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxttmmmttxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxttmmmttxxxxxxxxxxxxxxxxxxxdddxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxttmmmttxxxxxxxxxxxxxxxoosssssssooox',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxttmmmttxxxxxxxxxxxxxxxoosssssssooox',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxdddddxxxxxxxxxxxxxxxxoosssssssooox',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxdddddxxxxxxxxxxxxxxxxoooooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxxooooooooosssoooooooooxxxxxxxxxxxxxooooooox',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxoooooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxoooooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxooofffffffsssfffffffoooxxxxxxxoooooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxooofffffffsssfffffffoooxxxxxxxoooooooxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxggoooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxggoooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxggoooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxggoooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxooofffffffsssfffffffoooxxxxxxxggoooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxooofffffffsssfffffffoooxxxxxxxggoooooooooox',
  'xxxxxxxxxxxxxxxxxxxxxoooooooooosssooooooooooxxxxxxxxxsssxxxxsssx',
  'xxxxxxxxxxggoooooooxxoooooooooosssooooooooooxxxxxxxxxsssxxxxsssx',
  'xxxxxxxxxxggoooooooxxmmmtttttttttttttttttmmmxxxxxxxxxsssxxxxsssx',
  'xxxxxxxxxxggoooooooxxmmmtttttttttttttttttmmmxxggggggggggggoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttwwbbbwbwbbbwwttmmmxxggggggggggggoxsssx',
  'xxxxxxxxxxggoooooooddmmmttwwbbbwbwbbbwwttmmmddfffgggggggggoxsssx',
  'xxxxxxxxxxggoooooooddmmmttwwbbbwbwbbbwwttmmmddfffgggggggggoxsssx',
  'xxxxxxxxxxggoooooooddmmmttbbbbbbbbbbbbbttmmmddfffgggggggggoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttbbbbbbbbbbbbbttmmmxxgggxxxffxxxxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttwwbbbwbwbbbwwttmmmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttwwbbbwbwbbbwwttmmmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttwwbbbwbwbbbwwttmmmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttbbbbbbbbbbbbbttmmmxxgggfoooooooxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttbbbbbbbbbbbbbttmmmxxgggfoooooooxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttwwbbbwbwbbbwwttmmmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggoooooooxxmmmttwwbbbwbwbbbwwttmmmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggooxooooxxmmmttwwbbbwbwbbbwwttmmmxxgggxooooooofoxsssx',
  'xxxxxxxxxxggooxooooxxmmmtttttttttttttttttmmmxxgggxooooooofoxsssx',
  'xxxxxxxxxxggooxooooxxmmmtttttttttttttttttmmmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggoooffooxxmmmooooooosssooooooommmxxgggxoooooooxoxsssx',
  'xxxxxxxxxxggoooffooxxmmmooooooosssooooooommmxxgggxxxffxxxxoxsssx',
  'xxxxxxxxxxggoooffooxxmmmfffffffsssfffffffmmmxxggggggggggggoxsssx',
  'xxxxxxxxxxxxssssxxxxxmmmfffffffsssfffffffmmmxxgggggffgggggoxsssx',
  'xxxxxxxggggxoooxggggxmmmooooooosssooooooommmxxgggggffgggggoxsssx',
  'xxxxxxxggggxoooxggggxmmmooooooosssooooooommmxxggggggggggggoxooox',
  'xxxxxxxggggxoooxggggxmmmooooooosssooooooommmxxxxxxsssxxxxxxsooox',
  'xxxxxxxggggxoooxggggxmmmooooooosssooooooommmxooooooooooooossooox',
  'xxxxxxxggggoooooggggxxxxxxxxxxxdddxxxxxxxxxxxooooooooooooossooox',
  'xxxxxxxxxxxfffffxxxxxxxxxxxxxsssssssxxxxxxxxxosssssssssssossooox',
  'xxxxxxxoooooooooooooxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxoooooooooooooxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxgggxfffffxgggxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxgggxfffffxgggxxxxxxxxxsssssssxxxxxxxxxoooooossssssoxxxxxx',
  'xxxxxxxgggxfffffxgggxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxxxxxfffffxxxxxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxoooxfffffxoooxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxoooxfffffxoooxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxoooxfffffxoooxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxoooofffffooooxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxxxxsssssxxxxxxxxxxxxxxsssssssxxxxxxxxxoooooooooooooxxxxxx',
  'xxxxxxxxxxsssssxxxxxxxxxxxxxxsssssssxxxxxxxxxxxxsssssxxxxxxxxxxx',
  'xxxxxxxoooooooofffffffooooooooooooooooooooooooooooooooooooxxxxxx',
  'xxxxxxxoooooooooooooooooooooooooooooooooooooooooooooooooooxxxxxx',
  'xxxxxxxoooooooooooooooooooooooooooooooooooooooooooooooooooxxxxxx',
  'xxxxxxxsssssssssssssssssssssssssssssssssssssssssssssssssssxxxxxx',
  'xxxxxxxsssssssssssssssssssssssssssssssssssssssssssssssssssxxxxxx',
  'xxxxxxxoooooooooooooooooooooooooooooooooofffffooooooooooooxxxxxx',
  'xxxxxxxoooooooooooooooooooooooooooooooooooooooooooooooooooxxxxxx',
  'xxxxxxxoooooooooooooooooooooooooooooooooooooooooooooooooooxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxsssssssxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxsssssssxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxsssssssxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxsssssssxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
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
  /** 出生点 [32,86]（承露夹道中央，朝上）。 */
  readonly spawn: KunningTile;
  /** 返回慈宁宫的交互点 [32,86]（与 spawn 同格；门洞在 row 87 cols 31–33，交互半径 1.5 格）。 */
  readonly ciningReturn: KunningTile;
  /** 六狮泉池中心 [32,44]（池心石桥上，可站）。 */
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
  /** 3 份可翻看废稿的站位/交互点（依次：回字内院 NW、西外廊、南外廊，均贴 draft-box）。 */
  readonly drafts: readonly [KunningTile, KunningTile, KunningTile];
  /** 6 尊石狮座 `o` 格，顺序 upperLeft, upperRight, middleLeft, middleRight, lowerLeft, lowerRight。 */
  readonly lions: readonly [KunningTile, KunningTile, KunningTile, KunningTile, KunningTile, KunningTile];
  /** 南横街西侧安全角落 [10,79]（绿篱后的死角，突围战撤退落点）。 */
  readonly southWestSafe: KunningTile;
  /** Boss 战败重来落点 [32,50]（泉池池心石桥南段，可站）。 */
  readonly bossDefeatRespawn: KunningTile;
}

export const KUNNING_POINTS: KunningPoints = {
  spawn: [32, 86],
  ciningReturn: [32, 86],
  frontPoolCenter: [32, 44],
  innerGate: [32, 22],
  innerGateDoor: [[30, 21], [31, 21], [32, 21], [33, 21], [34, 21], [30, 22], [31, 22], [32, 22], [33, 22], [34, 22]],
  yangxinGate: [56, 20],
  yangxinDoor: [[55, 18], [56, 18], [57, 18]],
  eavesdrop: [12, 51],
  eavesdropWall: [14, 51],
  wastePile: [56, 47],
  drafts: [[52, 44], [46, 39], [51, 56]],
  lions: [[29, 39], [35, 39], [29, 44], [35, 44], [29, 49], [35, 49]],
  southWestSafe: [10, 79],
  bossDefeatRespawn: [32, 50],
};

export interface KunningZone {
  readonly id: string;
  readonly title: string;
  /** [c0,r0,c1,r1] 闭区间。 */
  readonly rect: readonly [number, number, number, number];
}

/** 10 个分区（rect = [c0,r0,c1,r1] 闭区间，覆盖方案 §1 的 1–10 区）。 */
export const KUNNING_ZONES: readonly KunningZone[] = [
  { id: 'southEntrance', title: '南入口 · 承露夹道', rect: [28, 84, 36, 87] },
  { id: 'southStreet', title: '外廓南横街', rect: [6, 74, 58, 83] },
  { id: 'hydrangeaCourt', title: '西南海棠影壁院', rect: [6, 56, 20, 72] },
  { id: 'westAlley', title: '西宫墙外巷 · 偷听角', rect: [10, 34, 19, 56] },
  { id: 'backlane', title: '东南值房后巷', rect: [44, 60, 58, 73] },
  { id: 'edictCourt', title: '东宫墙外巷 · 御笔废谕偏院', rect: [44, 36, 62, 58] },
  { id: 'yangxinAlley', title: '养心殿偏门 · 长夹道', rect: [50, 18, 63, 34] },
  { id: 'forecourt', title: '坤宁宫前庭 · 外院 / 东西回廊', rect: [20, 22, 44, 61] },
  { id: 'poolCore', title: '前庭核心 · 六狮泉池', rect: [24, 36, 40, 52] },
  { id: 'innerGate', title: '正殿内门', rect: [28, 16, 36, 22] },
];

export type KunningPropName = 'rockery' | 'flowerbed' | 'stele' | 'hedge' | 'lantern' | 'edict-pile' | 'draft-box' | 'tree-bloom' | 'tree-bare';

export interface KunningProp {
  readonly name: KunningPropName;
  /** 立物根底锚定格（底边中心所在格）：立物覆盖 `[c-(w>1?1:0) .. ]` × 上方 `h` 格，覆盖格在 ASCII 里恒为 `o`。 */
  readonly at: KunningTile;
  /** 说明用源像素尺寸 ×2 = 设计 px（与 kunning-map.gen.ts 的 w/h 一致）。 */
  readonly w: number;
  readonly h: number;
  readonly flip?: boolean;
}

/** 地图立物（56 件，9 种：8 种游戏素材大师生成的立物 + draft-box 复用旧地图宝箱；摊棚 2026-12-29 移除）：根底锚定格 + 设计 px 尺寸；compose 按此计算探针并烘焙。 */
export const KUNNING_PROPS: readonly KunningProp[] = [
  { name: 'lantern', at: [29, 85], w: 88, h: 184 },
  { name: 'lantern', at: [35, 85], w: 88, h: 184 },
  { name: 'stele', at: [19, 81], w: 192, h: 280 },
  { name: 'stele', at: [34, 80], w: 192, h: 280 },
  { name: 'stele', at: [44, 82], w: 192, h: 280 },
  { name: 'hedge', at: [9, 77], w: 288, h: 92 },
  { name: 'hedge', at: [10, 80], w: 288, h: 92 },
  { name: 'hedge', at: [18, 76], w: 288, h: 92 },
  { name: 'hedge', at: [31, 80], w: 288, h: 92 },
  { name: 'hedge', at: [47, 77], w: 288, h: 92 },
  { name: 'lantern', at: [8, 76], w: 88, h: 184 },
  { name: 'lantern', at: [22, 76], w: 88, h: 184 },
  { name: 'lantern', at: [36, 76], w: 88, h: 184 },
  { name: 'lantern', at: [56, 78], w: 88, h: 184 },
  { name: 'tree-bloom', at: [13, 70], w: 288, h: 376 },
  { name: 'lantern', at: [12, 57], w: 88, h: 184 },
  { name: 'lantern', at: [14, 61], w: 88, h: 184 },
  { name: 'hedge', at: [14, 38], w: 288, h: 92 },
  { name: 'hedge', at: [11, 50], w: 288, h: 92 },
  { name: 'hedge', at: [15, 45], w: 288, h: 92 },
  { name: 'lantern', at: [10, 37], w: 88, h: 184 },
  { name: 'lantern', at: [18, 43], w: 88, h: 184 },
  { name: 'draft-box', at: [48, 65], w: 188, h: 184 },
  { name: 'draft-box', at: [54, 69], w: 188, h: 184 },
  { name: 'hedge', at: [49, 68], w: 288, h: 92 },
  { name: 'lantern', at: [56, 61], w: 88, h: 184 },
  { name: 'draft-box', at: [51, 44], w: 188, h: 184 },
  { name: 'draft-box', at: [47, 41], w: 188, h: 184 },
  { name: 'draft-box', at: [50, 56], w: 188, h: 184 },
  { name: 'edict-pile', at: [55, 46], w: 288, h: 188 },
  { name: 'hedge', at: [53, 56], w: 288, h: 92 },
  { name: 'lantern', at: [54, 52], w: 88, h: 184 },
  { name: 'lantern', at: [47, 55], w: 88, h: 184 },
  { name: 'rockery', at: [61, 22], w: 288, h: 280 },
  { name: 'rockery', at: [53, 31], w: 288, h: 280 },
  { name: 'hedge', at: [59, 25], w: 288, h: 92 },
  { name: 'lantern', at: [51, 20], w: 88, h: 184 },
  { name: 'lantern', at: [62, 32], w: 88, h: 184 },
  { name: 'lantern', at: [56, 31], w: 88, h: 184 },
  { name: 'tree-bloom', at: [22, 26], w: 288, h: 376 },
  { name: 'rockery', at: [42, 25], w: 288, h: 280 },
  { name: 'flowerbed', at: [26, 27], w: 288, h: 184 },
  { name: 'flowerbed', at: [38, 27], w: 288, h: 184 },
  { name: 'stele', at: [22, 30], w: 192, h: 280 },
  { name: 'stele', at: [22, 35], w: 192, h: 280 },
  { name: 'stele', at: [43, 30], w: 192, h: 280 },
  { name: 'stele', at: [43, 35], w: 192, h: 280 },
  { name: 'tree-bare', at: [27, 35], w: 288, h: 376 },
  { name: 'flowerbed', at: [26, 56], w: 288, h: 184 },
  { name: 'flowerbed', at: [38, 56], w: 288, h: 184 },
  { name: 'rockery', at: [22, 59], w: 288, h: 280 },
  { name: 'rockery', at: [42, 59], w: 288, h: 280 },
  { name: 'lantern', at: [29, 67], w: 88, h: 184 },
  { name: 'lantern', at: [35, 67], w: 88, h: 184 },
  { name: 'lantern', at: [29, 72], w: 88, h: 184 },
  { name: 'lantern', at: [35, 72], w: 88, h: 184 },
];

/** 宝箱（22 个；固定 ID 01–22，不挡主路、不含关键道具；全部贴墙角/立物边）。 */
export interface KunningChest {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

export const KUNNING_CHESTS: readonly KunningChest[] = [
  { id: 'ch01.kunning.01', at: [7, 75], chips: 1 }, // 南横街（south）
  { id: 'ch01.kunning.02', at: [57, 82], chips: 1 }, // 南横街（south）
  { id: 'ch01.kunning.03', at: [23, 75], chips: 1 }, // 南横街（south；2026-12-29 移离原 stall 移除后的单面开阔位）
  { id: 'ch01.kunning.04', at: [42, 82], chips: 2 }, // 南横街（south）
  { id: 'ch01.kunning.05', at: [7, 57], chips: 1 }, // 海棠影壁院（hydrangea）
  { id: 'ch01.kunning.06', at: [7, 67], chips: 2 }, // 海棠影壁院（hydrangea）
  { id: 'ch01.kunning.07', at: [19, 67], chips: 1 }, // 海棠影壁院（hydrangea）
  { id: 'ch01.kunning.08', at: [10, 35], chips: 2 }, // 西宫墙外巷（westAlley）
  { id: 'ch01.kunning.09', at: [18, 35], chips: 1 }, // 西宫墙外巷（westAlley）
  { id: 'ch01.kunning.10', at: [18, 55], chips: 2 }, // 西宫墙外巷（westAlley）
  { id: 'ch01.kunning.11', at: [45, 73], chips: 1 }, // 值房后巷（backlane）
  { id: 'ch01.kunning.12', at: [57, 73], chips: 2 }, // 值房后巷（backlane）
  { id: 'ch01.kunning.13', at: [46, 37], chips: 1 }, // 御笔废谕偏院（edict）
  { id: 'ch01.kunning.14', at: [58, 37], chips: 2 }, // 御笔废谕偏院（edict）
  { id: 'ch01.kunning.15', at: [46, 58], chips: 2 }, // 御笔废谕偏院（edict）
  { id: 'ch01.kunning.16', at: [58, 58], chips: 1 }, // 御笔废谕偏院（edict）
  { id: 'ch01.kunning.17', at: [21, 60], chips: 2 }, // 前庭外院（forecourt）
  { id: 'ch01.kunning.18', at: [43, 31], chips: 1 }, // 前庭外院（forecourt）
  { id: 'ch01.kunning.19', at: [41, 23], chips: 1 }, // 2026-12-29 移一格避开新立物探针缩小造成的单面位, // 前庭外院（forecourt）
  { id: 'ch01.kunning.20', at: [23, 23], chips: 2 }, // 前庭外院（forecourt）
  { id: 'ch01.kunning.21', at: [21, 31], chips: 2 }, // 回廊与支巷（branch）
  { id: 'ch01.kunning.22', at: [29, 68], chips: 3 }, // 回廊与支巷（branch）
];

/** 12 名普通巡逻（稳定 id）：太监·幻影 7（kind phantom）+ 金吾卫 5（kind guard）。路径逐格可走、轴对齐、不跨墙、不进泉池安全区。 */
export const KUNNING_PATROLS: readonly PatrolDef[] = [
  {
    id: 'south.0', kind: 'phantom', label: '太监·幻影',
    path: [[13, 79], [17, 79], [17, 81], [13, 81], [13, 79]], speed: 95, pauseMs: 1400, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'south.1', kind: 'phantom', label: '太监·幻影',
    path: [[27, 77], [35, 77], [35, 82], [29, 82], [29, 77], [27, 77]], speed: 95, pauseMs: 1300, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'south.2', kind: 'phantom', label: '太监·幻影',
    path: [[41, 76], [57, 76], [57, 79], [49, 79], [49, 76], [41, 76]], speed: 100, pauseMs: 1200, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'hydrangea', kind: 'phantom', label: '太监·幻影',
    path: [[11, 65], [15, 65], [15, 71], [11, 71], [11, 65]], speed: 90, pauseMs: 1500, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'west.alley', kind: 'phantom', label: '太监·幻影',
    path: [[11, 36], [17, 36], [17, 47], [11, 47], [11, 36]], speed: 95, pauseMs: 1300, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'backlane.guard', kind: 'guard', label: '金吾卫',
    path: [[46, 62], [56, 62], [56, 72], [46, 72], [46, 62]], speed: 105, pauseMs: 1000, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'edict.eunuch', kind: 'phantom', label: '太监·幻影',
    path: [[48, 39], [58, 39], [58, 57], [48, 57], [48, 39]], speed: 95, pauseMs: 1200, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'edict.guard.0', kind: 'guard', label: '金吾卫',
    path: [[46, 38], [58, 38]], speed: 100, pauseMs: 1100, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'edict.guard.1', kind: 'guard', label: '金吾卫',
    path: [[46, 42], [48, 42], [48, 53], [46, 53], [46, 42]], speed: 100, pauseMs: 1000, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'court.eunuch', kind: 'phantom', label: '太监·幻影',
    path: [[23, 29], [41, 29], [41, 31], [23, 31], [23, 29]], speed: 95, pauseMs: 1300, scanDeg: 120,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'court.guard.0', kind: 'guard', label: '金吾卫',
    path: [[24, 54], [40, 54], [40, 60], [30, 60], [30, 54], [24, 54]], speed: 105, pauseMs: 1000, scanDeg: 100,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
  },
  {
    id: 'court.guard.1', kind: 'guard', label: '金吾卫',
    path: [[23, 27], [23, 56]], speed: 100, pauseMs: 1200, scanDeg: 100,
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
  if (lions.length !== 6) errs.push(`lions: ${lions.length}`);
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
  if (KUNNING_PATROLS.length !== 12) errs.push(`patrols: ${KUNNING_PATROLS.length}`);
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
  const propNames = new Set(['rockery', 'flowerbed', 'stall', 'stele', 'hedge', 'lantern', 'edict-pile', 'draft-box', 'tree-bloom', 'tree-bare']);
  for (const p of KUNNING_PROPS) {
    const [c, r] = p.at;
    if (!propNames.has(p.name)) errs.push(`prop name: ${p.name}`);
    if (!(c >= 0 && r >= 0 && c < KUNNING_COLS && r < KUNNING_ROWS)) errs.push(`prop at: ${p.name} ${c},${r}`);
    if (!(p.w > 0 && p.h > 0)) errs.push(`prop size: ${p.name}`);
  }
  return errs;
}
