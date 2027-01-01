import type { PatrolDef, RoomDef } from '../types';
import { areCiningLionsAligned, ciningBridgeSpan } from '../core/cining-puzzle';
import { ciningBridgeFootBlockers } from '../core/cining-bridge-geometry';
import { CINING_KITCHEN_DOOR_TILE } from '../core/cining-kitchen-door';
import type { FootBlockerRect } from '../types';

/**
 * 第一章 · 慈宁宫（C1 地图与路线，48×72 正交格，96 设计 px/格，原点 (0,0) 左上）。
 *
 * 设计依据：docs/PLAN-CINING-PALACE.md §1–§4 与 docs/CINING-IMPLEMENTATION.md「协作接口」。
 * 一切坐标零基 `[列, 行]`；**碰撞与视线唯一真值 = RoomDef.ascii**（全项目统一六字符）：
 * - `#` 墙/建筑/叠石 —— 挡路、挡视线
 * - `.` 可走石面（主路/院落/台基）
 * - `~` 可走草土/苔地（不挡视线）
 * - `o` 挡路不挡视线：池水、花坛、花圃、西院花障、狮座、石灯、树座（`sightBlockers` 只含 `#`）
 * - `=` 门洞门槛（动态：门关时 ciningRoom() 变回 `#`）
 * - `P` 出生点（全图唯一，(24,70)，朝上；即南夹道最南端通御膳房的三格门洞中央格，
 *   与 `CINING_POINTS.kitchenReturn` / `CINING_KITCHEN_DOOR_TILE` 同格，邮件 uid=266）
 *
 * ## 动态通行（ciningRoom(state)）
 * - `westDoor`：花门 cols 11–13 × row 47 三格；`eastDoor`：铃门 cols 35–37 × row 47 三格。
 * - `westBridge` / `eastBridge`：各 7 列 × 3 行（rows 42–44）半桥桥面；未升起时是水 `o`。
 *   **半桥只在各自门开后才算数**（`westBridge && westDoor` / `eastBridge && eastDoor`）。
 * - **双闩门**（`CINING_GATES.latch`，cols 23–25 × rows 36–38 九格）：`= westBridge && eastBridge`（两桥与）。
 * - **北拱门**（`CINING_GATES.northArch`，cols 23–25 × row 14 三格）：`双闩开 && 四狮全对齐`。
 *   四狮朝向读 `state.lions`（NW/NE/SE/SW，与 `areCiningLionsAligned` 同源）；**没有 `lions`
 *   （或为空/未对齐）一律按四狮未解处理，北拱门保持关闭**。
 * - `northOpen` 统一只表示**双闩门（两桥接通）**的缓存；双闩任何时候都只取两桥与（且各桥须各自门开），
 *   `ciningRoom` 不读 `northOpen` 开任何门；它也不代表四狮已解，与北拱门无关。
 *
 * ## 不能绕过的保证（test/cining-map*.test.ts）
 * - 全关：北庭（rows 4–35 的任何格）从出生点不可达；西/东桥座室不可达。
 * - 仅开一扇门并升一侧桥：北庭仍不可达（双闩未开）；到不了对侧桥座，也踩不上对侧水面。
 * - 两门两桥都开但四狮未解：双闩开、能到南露台与四狮水庭；北拱门关，北夹道/出口不可达。
 * - 四狮全对齐 + 两桥与：北拱门开，北夹道与出口可达。
 * - 追击：入口折墙（row30 开 24–26 → row29 开 21–26 → row28 墙 24–28）挡断南露台到狮庭的视线与直线追路。
 *
 * ## 给 C6 的地表（CINING_TERRAIN，与 ascii 同 48×72，一格一码）
 * `x` 实体墙 · `s` 青灰宫砖主路 · `o` 旧暖灰砖院落 · `g` 草/花圃可走土面 · `f` 花径砖 ·
 * `w` 水面 · `b` 桥面地基（全关时画水 + 断桥桩，桥板由 C4 按 state 画）· `d` 门洞/门槛 · `t` 台基露台 · `m` 廊下石板。
 * 墙/水/门/`o` 道具的逐格清单另见 `CINING_PROPS`；树见 `CINING_TREES`，定向水槽见 `CINING_WATERWORKS`。
 *
 * ## 维护方式
 * 直接编辑本文件的 `CINING_ROOM_ASCII`（全开基准网格）与 `CINING_TERRAIN`（地表），
 * 并同步 `CINING_GATES` / `CINING_POINTS` / `CINING_CHESTS` 等常量表；保持
 * `validateCiningData()` 与 test/cining-map*.test.ts 全绿即可。四狮正解方向只认
 * `../core/cining-puzzle` 的 CINING_LION_TARGET，不在本文件重复定义。详见 docs/CINING-MAP-C1.md。
 */

export type CiningTile = readonly [number, number];

/** 房间动态开关。前五个是契约布尔；`lions` 可选（完整 CiningState 自带，用来判北拱门）。 */
export interface CiningRoomState {
  readonly westDoor: boolean;
  readonly eastDoor: boolean;
  readonly westBridge: boolean;
  readonly eastBridge: boolean;
  /** 双闩门（两桥接通）的缓存状态，只代表双闩；`ciningRoom` 不读它开门，也不把它当四狮已解。 */
  readonly northOpen: boolean;
  /** 四狮朝向（NW/NE/SE/SW，0 北 1 东 2 南 3 西）；缺省/空/未对齐 = 四狮未解，北拱门关闭。 */
  readonly lions?: readonly number[];
}

/** 全开基准 ASCII（`CINING_ROOM.ascii` 与它同一份；C6 的底图脚本也读这个导出名）。 */
export const CINING_ROOM_ASCII: readonly string[] = [
  '################################################',
  '################################################',
  '################################################',
  '################################################',
  '########...################...#######...########',
  '########o............o####o............o########',
  '########..............####..............########',
  '########...########...#########...####...#######',
  '######...................................#######',
  '######..o..............................o.#######',
  '################...###########...###############',
  '##############.....o###o...........#############',
  '##############......###............#############',
  '##############.....................#############',
  '#######################===######################',
  '#######################...######################',
  '#######################...######################',
  '####..........o##...............##o.........####',
  '####..o.o.o....##...............##..o.o.o...####',
  '####...........##...o.......o...##..........####',
  '####...........##...............##..........####',
  '####.........o.##...............##.o........####',
  '####...####....##....ooooooo....##...####...####',
  '####...####....##....ooooooo....##...####...####',
  '####...####....##....ooooooo....##...####...####',
  '####...####....##....ooooooo....##...####...####',
  '####...####....##...............##...####...####',
  '####...####....##...o.......o...##...####...####',
  '####...####....##.......#####...##...####...####',
  '####o..####....######......#######...####..o####',
  '####.o.........#########...#######..........####',
  '####.....o...o.o.o..o......o..........o.o...####',
  '####........................................####',
  '####.......oo.......................oo......####',
  '####.......oo.......................oo......####',
  '####........................................####',
  '#######################===######################',
  '#######################===######################',
  '#######################===######################',
  '################ooooooo...ooooooo###############',
  '################ooooooo...ooooooo###############',
  '###########....oooooooo...ooooooo.....##########',
  '###########...........................##########',
  '###########...........................##########',
  '###########...........................##########',
  '###########.....ooooooo...ooooooo.....##########',
  '###########.....ooooooo...ooooooo.o..o##########',
  '###########===##ooooooo...ooooooo##===##########',
  '####~~~.........##.............##...........####',
  '####...o........##.............##...........####',
  '####.........o..##.............##....###....####',
  '####..oo........##.............##...o###o..o####',
  '####................oo.....oo........###....####',
  '####..#####.........oo.....oo.......o###....####',
  '####..#ooo#.................................####',
  '####..#####.....##.............##..o........####',
  '####~~..........##.............##..........o####',
  '####~~..........##.............##...........####',
  '#######################...######################',
  '#######################...######################',
  '########.o...............................#######',
  '########..o...........................o..#######',
  '########.................................#######',
  '########......oooooo.........oooooo......#######',
  '########.....oooooooo.......oooooooo.....#######',
  '########......oooooo.........oooooo......#######',
  '########.................................#######',
  '########.................................#######',
  '########..o...........................o..#######',
  '########...............................o.#######',
  '#######################.P.######################',
  '################################################',
];

export const CINING_ROOM: RoomDef = {
  id: 'ch01.cining',
  chapter: 'ch01',
  title: '慈宁宫',
  size: [48, 72],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: CINING_ROOM_ASCII,
  spawn: { at: CINING_KITCHEN_DOOR_TILE, facing: 'up' },
  sightBlockers: ['#'],
  // 机关/宝箱/拾取都走各自模块（C4/C5）与 CINING_POINTS，不混进通用交互表，避免重复金圈。
  interactables: [],
  patrols: [
    {
      // 南夹道横向巡逻（给玩家第一次观察视锥、绕背的空间；出生点在其视距之外）
      id: 'south', kind: 'phantom', label: '太监·幻影',
      path: [[12, 61], [36, 61]], speed: 100, pauseMs: 1400, scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 掌花太监：西院身份目标。四角小环，最后一段 (8,52)→(8,50) 朝北到落花砖 (8,50) 停 3 秒，
      // 背朝巷口 (8,51) —— 玩家从 (8,51) 向北偷袭后走 7 格到镜前 (12,48)。
      id: 'flower', kind: 'phantom', label: '掌花太监',
      path: [[8, 50], [5, 50], [5, 52], [8, 52]], speed: 80, pauseMs: 3000, scanDeg: 30,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 西花院普通巡逻：绕花障回廊内庭的方环（南廊/西廊/东廊，留出漏窗巷）
      id: 'west.patrol', kind: 'phantom', label: '太监·幻影',
      path: [[5, 52], [5, 57], [12, 57], [12, 52]], speed: 100, pauseMs: 1200, scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 花门门卫：站在 (14,48) 面向西（朝镜前 (12,48) 与花门）；speed 0 + 两格定向锚。
      id: 'guard.west', kind: 'guard', label: '金吾卫',
      path: [[14, 48], [13, 48]], speed: 0, pauseMs: 60000, scanDeg: 60,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 东石院普通巡逻：绕叠石假山的方环（原水榭低栏已按邮件 259 删除，南侧两行改为可走石面）
      id: 'east.patrol', kind: 'phantom', label: '太监·幻影',
      path: [[34, 49], [34, 57], [41, 57], [41, 49]], speed: 100, pauseMs: 1000, scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 持钥金吾卫：绕叠石假山的大环，在枯海棠旁 (42,56) 换向。
      id: 'key', kind: 'guard', label: '持钥金吾卫',
      path: [[33, 49], [42, 49], [42, 56], [40, 56], [40, 54], [33, 54]], speed: 110, pauseMs: 900, scanDeg: 100,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 铃门哨卫：站在 (34,48) 面向东（盯着铃门 (36,48) 与铃门锁）；speed 0 + 两格定向锚。
      id: 'guard.east', kind: 'guard', label: '金吾卫',
      path: [[34, 48], [35, 48]], speed: 0, pauseMs: 60000, scanDeg: 60,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 南露台绕池巡逻：绕前庭两座花坛的方环（不进入四狮水庭，入口折墙挡视线）
      id: 'north.patrol', kind: 'phantom', label: '太监·幻影',
      path: [[9, 32], [34, 32], [34, 35], [9, 35]], speed: 100, pauseMs: 1200, scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 北院金吾卫：东廊 (42,31) 面向北守望狮庭外围（避开狮庭内部）
      id: 'guard.north', kind: 'guard', label: '金吾卫',
      path: [[42, 31], [42, 29]], speed: 0, pauseMs: 60000, scanDeg: 60,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
  ],
};

/** 只取 C1 需要的五个契约布尔（结构兼容 CiningState / ciningRoomFlags；`northOpen` 只是双闩缓存，不参与开门，`lions` 缺省 = 未解）。 */
export type CiningRoomFlags = Pick<CiningRoomState, 'westDoor' | 'eastDoor' | 'westBridge' | 'eastBridge' | 'northOpen'>;

/** 按开关返回生效后的 RoomDef（新对象；不改 CINING_ROOM）。 */
export function ciningRoom(state: CiningRoomState): RoomDef {
  const westDoor = state.westDoor === true;
  const eastDoor = state.eastDoor === true;
  const westDeck = state.westBridge === true && westDoor;
  const eastDeck = state.eastBridge === true && eastDoor;
  // 双闩门只取两桥与（且各桥须各自门开）；northOpen 只是外部缓存，不参与判定。
  const latch = westDeck && eastDeck;
  // 北拱门必须双闩已开且四狮全对齐；没有 lions 一律按四狮未解处理，不用 northOpen 兜底。
  const arch = latch && Array.isArray(state.lions) && areCiningLionsAligned(state.lions);
  const closed = new Set<string>();
  const opened = new Set<string>();
  const mark = (cells: readonly CiningTile[], open: boolean, closedChar: string) => {
    for (const [c, r] of cells) {
      opened.add(`${c},${r}`);
      if (!open) closed.add(`${c},${r}${closedChar}`);
    }
  };
  mark(CINING_GATES.westDoor, westDoor, '#');
  mark(CINING_GATES.eastDoor, eastDoor, '#');
  mark(CINING_GATES.westBridge, westDeck, 'o');
  mark(CINING_GATES.eastBridge, eastDeck, 'o');
  mark(CINING_GATES.latch, latch, '#');
  mark(CINING_GATES.northArch, arch, '#');
  const ascii = CINING_ROOM_ASCII.map((line, r) => {
    let out = '';
    for (let c = 0; c < line.length; c += 1) {
      const key = `${c},${r}`;
      let ch = line[c] ?? '#';
      if (opened.has(key)) {
        if (closed.has(`${key}#`)) ch = '#';
        else if (closed.has(`${key}o`)) ch = 'o';
        else {
          // 打开态：门格是 `=`；桥面格是 `.`（基准行内本就如此，这里只兜底）
          ch = CINING_GATES.westBridge.concat(CINING_GATES.eastBridge).some(([gc, gr]) => gc === c && gr === r) ? '.' : '=';
        }
      }
      out += ch;
    }
    return out;
  });
  return { ...CINING_ROOM, ascii, footBlockers: ciningBridgeBlockers(westDeck, eastDeck) };
}

/**
 * 半桥两侧石栏的脚盒禁区（与 `CiningBridgeVisual` 共用 `cining-bridge-geometry.ts` 的同一份几何）。
 * 只在桥升起且各自门已开（桥格可走）时注入；未升起时桥格本身是水 `o`，仍不可走。
 */
function ciningBridgeBlockers(westDeck: boolean, eastDeck: boolean): readonly FootBlockerRect[] {
  const out: FootBlockerRect[] = [];
  const add = (active: boolean, tiles: readonly CiningTile[]) => {
    if (!active) return;
    const span = ciningBridgeSpan(tiles);
    if (!span) return;
    out.push(...ciningBridgeFootBlockers(span, CINING_ROOM.tileSize, CINING_ROOM.origin));
  };
  add(westDeck, CINING_GATES.westBridge);
  add(eastDeck, CINING_GATES.eastBridge);
  return out;
}

/** 可站交互格（世界锚点由场景/C4 用 tileCenter 换算）与四狮基座格。形状：裸 `[col,row]`。 */
export interface CiningPoints {
  readonly mirror: CiningTile;
  readonly echo: CiningTile;
  readonly lock: CiningTile;
  readonly westBridge: CiningTile;
  readonly eastBridge: CiningTile;
  readonly northGate: CiningTile;
  readonly exit: CiningTile;
  readonly keyFallback: CiningTile;
  /** 南夹道最南端通御膳房的门洞中央格（也是出生点；交互「返回御膳房」的锚点，邮件 uid=266）。 */
  readonly kitchenReturn: CiningTile;
  readonly lions: readonly [CiningTile, CiningTile, CiningTile, CiningTile];
}

export const CINING_POINTS: CiningPoints = {
  mirror: [12, 48],
  echo: [8, 49],
  lock: [36, 48],
  westBridge: [15, 43],
  eastBridge: [33, 43],
  northGate: [24, 39],
  exit: [28, 5],
  keyFallback: [36, 49],
  kitchenReturn: CINING_KITCHEN_DOOR_TILE,
  lions: [[20, 19], [28, 19], [28, 27], [20, 27]],
};

/**
 * 动态格集合（全部裸 `[col,row]` 的数组，画面/通行/屏幕地图共用）。
 * - `latch` 与 `northGate` 同格：双闩门九格（C4 的 bolts、C2 的 map markers 读 northGate）。
 * - `northArch`：北拱门三格（C4 读 northArch；C6 底图靠 terrain `d` 让它不落墙）。
 * - `reflection`：池面倒影/断桥桩的 42 格 = 西桥 ∪ 东桥（仅美术参考，不参与通行）。
 */
export interface CiningGateSets {
  readonly westDoor: readonly CiningTile[];
  readonly eastDoor: readonly CiningTile[];
  readonly westBridge: readonly CiningTile[];
  readonly eastBridge: readonly CiningTile[];
  readonly latch: readonly CiningTile[];
  readonly northGate: readonly CiningTile[];
  readonly northArch: readonly CiningTile[];
  readonly reflection: readonly CiningTile[];
}

export const CINING_GATES: CiningGateSets = {
  westDoor: [[11, 47], [12, 47], [13, 47]],
  eastDoor: [[35, 47], [36, 47], [37, 47]],
  westBridge: [[16, 42], [17, 42], [18, 42], [19, 42], [20, 42], [21, 42], [22, 42], [16, 43], [17, 43], [18, 43], [19, 43], [20, 43], [21, 43], [22, 43], [16, 44], [17, 44], [18, 44], [19, 44], [20, 44], [21, 44], [22, 44]],
  eastBridge: [[26, 42], [27, 42], [28, 42], [29, 42], [30, 42], [31, 42], [32, 42], [26, 43], [27, 43], [28, 43], [29, 43], [30, 43], [31, 43], [32, 43], [26, 44], [27, 44], [28, 44], [29, 44], [30, 44], [31, 44], [32, 44]],
  latch: [[23, 36], [24, 36], [25, 36], [23, 37], [24, 37], [25, 37], [23, 38], [24, 38], [25, 38]],
  northGate: [[23, 36], [24, 36], [25, 36], [23, 37], [24, 37], [25, 37], [23, 38], [24, 38], [25, 38]],
  northArch: [[23, 14], [24, 14], [25, 14]],
  reflection: [[16, 42], [17, 42], [18, 42], [19, 42], [20, 42], [21, 42], [22, 42], [16, 43], [17, 43], [18, 43], [19, 43], [20, 43], [21, 43], [22, 43], [16, 44], [17, 44], [18, 44], [19, 44], [20, 44], [21, 44], [22, 44], [26, 42], [27, 42], [28, 42], [29, 42], [30, 42], [31, 42], [32, 42], [26, 43], [27, 43], [28, 43], [29, 43], [30, 43], [31, 43], [32, 43], [26, 44], [27, 44], [28, 44], [29, 44], [30, 44], [31, 44], [32, 44]],
};

export type CiningTerrainChar = 'x' | 's' | 'o' | 'g' | 'f' | 'w' | 'b' | 'd' | 't' | 'm';

/** 每格地表（48×72）。墙格恒 `x`；门格 `d`；桥面地基 `b`；其余见文件头说明。 */
export const CINING_TERRAIN: readonly string[] = [
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxoooxxxxxxxxxxxxxxxxoooxxxxxxxoooxxxxxxxx',
  'xxxxxxxxooooooooooooooxxxxooooooooooooooxxxxxxxx',
  'xxxxxxxxooooooooooooooxxxxooooooooooooooxxxxxxxx',
  'xxxxxxxxoooxxxxxxxxoooxxxxxxxxxoooxxxxoooxxxxxxx',
  'xxxxxxoooooooooooooooooooooooooooooooooooxxxxxxx',
  'xxxxxxoooooooooooooooooooooooooooooooooooxxxxxxx',
  'xxxxxxxxxxxxxxxxoooxxxxxxxxxxxoooxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxooooooxxxooooooooooooxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxooooooxxxooooooooooooxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxoooooooooooooooooooooxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxtttxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxtttxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmmmmmmmmmxxtttttttttttttttxxmmmmmmmmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxttttwwwwwwwttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxtttttttttttttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxtttttttttttttttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxtttttttxxxxxtttxxmmmxxxxmmmxxxx',
  'xxxxmmmxxxxmmmmxxxxxxttttttxxxxxxxmmmxxxxmmmxxxx',
  'xxxxmmmmmmmmmmmxxxxxxxxxtttxxxxxxxmmmmmmmmmmxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxttttttttttttttttttttttttttttttttttttttttxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxdddxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxwwwwwwwssswwwwwwwxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxwwwwwwwssswwwwwwwxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxtttttwwwwwwwssswwwwwwwtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttbbbbbbbsssbbbbbbbtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttbbbbbbbsssbbbbbbbtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttbbbbbbbsssbbbbbbbtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttwwwwwwwssswwwwwwwtttttxxxxxxxxxx',
  'xxxxxxxxxxxtttttwwwwwwwssswwwwwwwtttttxxxxxxxxxx',
  'xxxxxxxxxxxdddxxwwwwwwwssswwwwwwwxxdddxxxxxxxxxx',
  'xxxxgggfffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxffffffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxffffffffffffxxsssssssssssssxxooooxxxooooxxxx',
  'xxxxffggffffffffxxsssssssssssssxxooooxxxooooxxxx',
  'xxxxffffffffffffsssssssssssssssssooooxxxooooxxxx',
  'xxxxffxxxxxfffffsssssssssssssssssooooxxxooooxxxx',
  'xxxxffxgggxfffffsssssssssssssssssoooooooooooxxxx',
  'xxxxffxxxxxfffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxggffffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxggffffffffffxxsssssssssssssxxoooooooooooxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxsssxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxsssxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxssssssggggggsssssssssggggggssssssxxxxxxx',
  'xxxxxxxxssssssggggggsssssssssggggggssssssxxxxxxx',
  'xxxxxxxxssssssggggggsssssssssggggggssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxsssssssssssssssssssssssssssssssssxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxsssxxxxxxxxxxxxxxxxxxxxxx',
  'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
];

export type CiningTreeState = 'bloom' | 'bare';
export interface CiningTree {
  readonly id: 'tree.west' | 'tree.east';
  readonly at: CiningTile;
  readonly state: CiningTreeState;
}

/** 西院盛花、东院枯枝；北庭无树。 */
export const CINING_TREES: readonly CiningTree[] = [
  { id: 'tree.west', at: [8, 54], state: 'bloom' },
  { id: 'tree.east', at: [43, 56], state: 'bare' },
];

export interface CiningWaterwork {
  /** 第几尊狮（0 NW / 1 NE / 2 SE / 3 SW）。 */
  readonly from: number;
  /** 水流到达的下一尊狮下标。 */
  readonly to: number;
  /** 定向长水槽经过的可走格（从 from 流向 to，按格列出）。 */
  readonly tiles: readonly CiningTile[];
}

/** 四狮定向水槽（正解方向：NW→E、NE→S、SE→W、SW→N；C4 只按对齐状态亮水线）。 */
export const CINING_WATERWORKS: readonly CiningWaterwork[] = [
  { from: 0, to: 1, tiles: [[21, 19], [22, 19], [23, 19], [24, 19], [25, 19], [26, 19], [27, 19]] },
  { from: 1, to: 2, tiles: [[28, 20], [28, 21], [28, 22], [28, 23], [28, 24], [28, 25], [28, 26]] },
  { from: 2, to: 3, tiles: [[21, 27], [22, 27], [23, 27], [24, 27], [25, 27], [26, 27], [27, 27]] },
  { from: 3, to: 0, tiles: [[20, 20], [20, 21], [20, 22], [20, 23], [20, 24], [20, 25], [20, 26]] },
];

export interface CiningZone {
  readonly id: string;
  readonly title: string;
  readonly rect: readonly [number, number, number, number];
}

/** 分区（标题/底图判「院内」用）。rect = [c0, r0, c1, r1] 闭区间。 */
export const CINING_ZONES: readonly CiningZone[] = [
  { id: 'southAlley', title: '南夹道', rect: [8, 60, 40, 69] },
  { id: 'southBank', title: '南岸三岔', rect: [18, 48, 30, 57] },
  { id: 'brokenPool', title: '断桥池', rect: [16, 39, 32, 47] },
  { id: 'westGarden', title: '西花院', rect: [4, 48, 15, 57] },
  { id: 'eastGarden', title: '东石院', rect: [33, 48, 43, 57] },
  { id: 'westSeat', title: '石花桥座', rect: [11, 41, 15, 46] },
  { id: 'eastSeat', title: '铜铃桥座', rect: [33, 41, 37, 46] },
  { id: 'forecourt', title: '南露台', rect: [4, 31, 43, 35] },
  // 2026-12-20 用户反馈石碑突兀，立物整体删除；廊名同步改回「西廊 / 东廊」，地图分区不再暗示有碑。
  { id: 'westStele', title: '西廊', rect: [4, 17, 14, 30] },
  { id: 'eastStele', title: '东廊', rect: [34, 17, 43, 30] },
  { id: 'lionCourt', title: '四狮水庭', rect: [17, 17, 31, 30] },
  { id: 'northLane', title: '北夹道', rect: [14, 11, 34, 13] },
  { id: 'backLane', title: '殿后夹道', rect: [6, 5, 40, 9] },
  { id: 'exit', title: '往坤宁宫', rect: [27, 4, 29, 4] },
];

export type CiningPropKind =
  | 'water' | 'lion' | 'tree' | 'rock' | 'planter' | 'lowwall' | 'lantern'
  /** 2027-01-01 两宫补景轮：通用补景立物（锚格底边中心摆放，底图只留克制接触影，显示尺寸见 compose 的 PROP_DISPLAY_SIZE）。 */
  | 'stone-bench' | 'flowerpot' | 'stone-table' | 'bronze-vat'
  | 'flower-cluster-pink' | 'flower-cluster-iris' | 'stone-spire';
export interface CiningProp {
  readonly kind: CiningPropKind;
  readonly at: CiningTile;
}

/** 逐格道具/障碍（ascii `o` 或叠石 `#` 的语义标签，供 C6 选贴片；不改通行）。 */
export const CINING_PROPS: readonly CiningProp[] = [
  { kind: 'water', at: [16, 39] },
  { kind: 'water', at: [17, 39] },
  { kind: 'water', at: [18, 39] },
  { kind: 'water', at: [19, 39] },
  { kind: 'water', at: [20, 39] },
  { kind: 'water', at: [21, 39] },
  { kind: 'water', at: [22, 39] },
  { kind: 'water', at: [16, 40] },
  { kind: 'water', at: [17, 40] },
  { kind: 'water', at: [18, 40] },
  { kind: 'water', at: [19, 40] },
  { kind: 'water', at: [20, 40] },
  { kind: 'water', at: [21, 40] },
  { kind: 'water', at: [22, 40] },
  { kind: 'water', at: [16, 41] },
  { kind: 'water', at: [17, 41] },
  { kind: 'water', at: [18, 41] },
  { kind: 'water', at: [19, 41] },
  { kind: 'water', at: [20, 41] },
  { kind: 'water', at: [21, 41] },
  { kind: 'water', at: [22, 41] },
  { kind: 'water', at: [16, 45] },
  { kind: 'water', at: [17, 45] },
  { kind: 'water', at: [18, 45] },
  { kind: 'water', at: [19, 45] },
  { kind: 'water', at: [20, 45] },
  { kind: 'water', at: [21, 45] },
  { kind: 'water', at: [22, 45] },
  { kind: 'water', at: [16, 46] },
  { kind: 'water', at: [17, 46] },
  { kind: 'water', at: [18, 46] },
  { kind: 'water', at: [19, 46] },
  { kind: 'water', at: [20, 46] },
  { kind: 'water', at: [21, 46] },
  { kind: 'water', at: [22, 46] },
  { kind: 'water', at: [16, 47] },
  { kind: 'water', at: [17, 47] },
  { kind: 'water', at: [18, 47] },
  { kind: 'water', at: [19, 47] },
  { kind: 'water', at: [20, 47] },
  { kind: 'water', at: [21, 47] },
  { kind: 'water', at: [22, 47] },
  { kind: 'water', at: [26, 39] },
  { kind: 'water', at: [27, 39] },
  { kind: 'water', at: [28, 39] },
  { kind: 'water', at: [29, 39] },
  { kind: 'water', at: [30, 39] },
  { kind: 'water', at: [31, 39] },
  { kind: 'water', at: [32, 39] },
  { kind: 'water', at: [26, 40] },
  { kind: 'water', at: [27, 40] },
  { kind: 'water', at: [28, 40] },
  { kind: 'water', at: [29, 40] },
  { kind: 'water', at: [30, 40] },
  { kind: 'water', at: [31, 40] },
  { kind: 'water', at: [32, 40] },
  { kind: 'water', at: [26, 41] },
  { kind: 'water', at: [27, 41] },
  { kind: 'water', at: [28, 41] },
  { kind: 'water', at: [29, 41] },
  { kind: 'water', at: [30, 41] },
  { kind: 'water', at: [31, 41] },
  { kind: 'water', at: [32, 41] },
  { kind: 'water', at: [26, 45] },
  { kind: 'water', at: [27, 45] },
  { kind: 'water', at: [28, 45] },
  { kind: 'water', at: [29, 45] },
  { kind: 'water', at: [30, 45] },
  { kind: 'water', at: [31, 45] },
  { kind: 'water', at: [32, 45] },
  { kind: 'water', at: [26, 46] },
  { kind: 'water', at: [27, 46] },
  { kind: 'water', at: [28, 46] },
  { kind: 'water', at: [29, 46] },
  { kind: 'water', at: [30, 46] },
  { kind: 'water', at: [31, 46] },
  { kind: 'water', at: [32, 46] },
  { kind: 'water', at: [26, 47] },
  { kind: 'water', at: [27, 47] },
  { kind: 'water', at: [28, 47] },
  { kind: 'water', at: [29, 47] },
  { kind: 'water', at: [30, 47] },
  { kind: 'water', at: [31, 47] },
  { kind: 'water', at: [32, 47] },
  { kind: 'water', at: [21, 22] },
  { kind: 'water', at: [22, 22] },
  { kind: 'water', at: [23, 22] },
  { kind: 'water', at: [24, 22] },
  { kind: 'water', at: [25, 22] },
  { kind: 'water', at: [26, 22] },
  { kind: 'water', at: [27, 22] },
  { kind: 'water', at: [21, 23] },
  { kind: 'water', at: [22, 23] },
  { kind: 'water', at: [23, 23] },
  { kind: 'water', at: [25, 23] },
  { kind: 'water', at: [26, 23] },
  { kind: 'water', at: [27, 23] },
  { kind: 'water', at: [21, 24] },
  { kind: 'water', at: [22, 24] },
  { kind: 'water', at: [23, 24] },
  { kind: 'water', at: [24, 24] },
  { kind: 'water', at: [25, 24] },
  { kind: 'water', at: [26, 24] },
  { kind: 'water', at: [27, 24] },
  { kind: 'water', at: [21, 25] },
  { kind: 'water', at: [22, 25] },
  { kind: 'water', at: [23, 25] },
  { kind: 'water', at: [24, 25] },
  { kind: 'water', at: [25, 25] },
  { kind: 'water', at: [26, 25] },
  { kind: 'water', at: [27, 25] },
  { kind: 'lion', at: [20, 19] },
  { kind: 'lion', at: [28, 19] },
  { kind: 'lion', at: [28, 27] },
  { kind: 'lion', at: [20, 27] },
  { kind: 'tree', at: [8, 54] },
  { kind: 'tree', at: [43, 56] },
  { kind: 'tree', at: [24, 23] },
  { kind: 'rock', at: [37, 50] },
  { kind: 'rock', at: [38, 50] },
  { kind: 'rock', at: [39, 50] },
  { kind: 'rock', at: [37, 51] },
  { kind: 'rock', at: [38, 51] },
  { kind: 'rock', at: [39, 51] },
  { kind: 'rock', at: [37, 52] },
  { kind: 'rock', at: [38, 52] },
  { kind: 'rock', at: [39, 52] },
  { kind: 'rock', at: [37, 53] },
  { kind: 'rock', at: [38, 53] },
  { kind: 'rock', at: [39, 53] },
  { kind: 'planter', at: [20, 52] },
  { kind: 'planter', at: [21, 52] },
  { kind: 'planter', at: [20, 53] },
  { kind: 'planter', at: [21, 53] },
  { kind: 'planter', at: [27, 52] },
  { kind: 'planter', at: [28, 52] },
  { kind: 'planter', at: [27, 53] },
  { kind: 'planter', at: [28, 53] },
  { kind: 'planter', at: [11, 33] },
  { kind: 'planter', at: [12, 33] },
  { kind: 'planter', at: [11, 34] },
  { kind: 'planter', at: [12, 34] },
  { kind: 'planter', at: [36, 33] },
  { kind: 'planter', at: [37, 33] },
  { kind: 'planter', at: [36, 34] },
  { kind: 'planter', at: [37, 34] },
  { kind: 'planter', at: [6, 51] },
  { kind: 'planter', at: [7, 51] },
  { kind: 'planter', at: [14, 63] },
  { kind: 'planter', at: [15, 63] },
  { kind: 'planter', at: [16, 63] },
  { kind: 'planter', at: [17, 63] },
  { kind: 'planter', at: [18, 63] },
  { kind: 'planter', at: [19, 63] },
  { kind: 'planter', at: [14, 64] },
  { kind: 'planter', at: [15, 64] },
  { kind: 'planter', at: [16, 64] },
  { kind: 'planter', at: [17, 64] },
  { kind: 'planter', at: [18, 64] },
  { kind: 'planter', at: [19, 64] },
  { kind: 'planter', at: [14, 65] },
  { kind: 'planter', at: [15, 65] },
  { kind: 'planter', at: [16, 65] },
  { kind: 'planter', at: [17, 65] },
  { kind: 'planter', at: [18, 65] },
  { kind: 'planter', at: [19, 65] },
  { kind: 'planter', at: [29, 63] },
  { kind: 'planter', at: [30, 63] },
  { kind: 'planter', at: [31, 63] },
  { kind: 'planter', at: [32, 63] },
  { kind: 'planter', at: [33, 63] },
  { kind: 'planter', at: [34, 63] },
  { kind: 'planter', at: [29, 64] },
  { kind: 'planter', at: [30, 64] },
  { kind: 'planter', at: [31, 64] },
  { kind: 'planter', at: [32, 64] },
  { kind: 'planter', at: [33, 64] },
  { kind: 'planter', at: [34, 64] },
  { kind: 'planter', at: [29, 65] },
  { kind: 'planter', at: [30, 65] },
  { kind: 'planter', at: [31, 65] },
  { kind: 'planter', at: [32, 65] },
  { kind: 'planter', at: [33, 65] },
  { kind: 'planter', at: [34, 65] },
  { kind: 'planter', at: [7, 54] },
  { kind: 'planter', at: [9, 54] },
  // 邮件 uid=281：西院花障的绿篱/玉簪贴图锚在下方，只覆盖 row 49（及 row 48 底部）；
  // 原 [7,48] 的 `o` 在 row 48 行走带上是看不见的空气墙——已改为可走 `.`，只在 [7,49] 保留挡路。
  { kind: 'lowwall', at: [7, 49] },
  { kind: 'lantern', at: [13, 21] },
  { kind: 'lantern', at: [5, 30] },
  { kind: 'lantern', at: [35, 21] },
  { kind: 'lantern', at: [40, 31] },
  { kind: 'lantern', at: [10, 61] },
  { kind: 'lantern', at: [38, 61] },
  { kind: 'lantern', at: [10, 68] },
  { kind: 'lantern', at: [38, 68] },
  // ---- 2027-01-01 两宫补景轮：通用补景立物（每个 `o` 格都必须有对应道具；下面这些格均已从 `.` 改为 `o`）----
  // 殿后夹道（北庭 backLane rows 5–9）：石凳贴墙、花盆压角、石灯分列中轴两侧墙垛；rows 8–9 主走廊留空。
  { kind: 'stone-bench', at: [8, 5] },
  { kind: 'stone-bench', at: [39, 5] },
  { kind: 'flowerpot', at: [8, 9] },
  { kind: 'flowerpot', at: [39, 9] },
  { kind: 'lantern', at: [21, 5] },
  { kind: 'lantern', at: [26, 5] },
  // 南露台（rows 31–35）：西侧一组石桌 + 两条石凳（沿 row 31 台基边）、两角花盆、中轴两侧铜缸；col 23–25 中轴与 row 32/35 巡逻线不占。
  { kind: 'stone-table', at: [15, 31] },
  { kind: 'stone-bench', at: [13, 31] },
  { kind: 'stone-bench', at: [17, 31] },
  { kind: 'flowerpot', at: [9, 31] },
  { kind: 'flowerpot', at: [38, 31] },
  { kind: 'bronze-vat', at: [20, 31] },
  { kind: 'bronze-vat', at: [27, 31] },
  // 南夹道（rows 60–69）：两条大花坛左右两端各一条石凳（row 64）、南墙/北墙角各一只花盆。
  { kind: 'stone-bench', at: [13, 64] },
  { kind: 'stone-bench', at: [20, 64] },
  { kind: 'stone-bench', at: [28, 64] },
  { kind: 'stone-bench', at: [35, 64] },
  { kind: 'flowerpot', at: [9, 60] },
  { kind: 'flowerpot', at: [39, 69] },
  // 北夹道（rows 11–13）：两座石灯分列北拱门墙垛两侧（row 11，不挡 col 23–25 拱门通道）。
  { kind: 'lantern', at: [19, 11] },
  { kind: 'lantern', at: [23, 11] },
  // 西廊（rows 17–30）：西侧开阔处一组石桌 + 两条石凳（row 18），花盆贴墙/贴花池角（col 5–6、col 11–13 两段通道仍 ≥2 格）。
  { kind: 'stone-bench', at: [6, 18] },
  { kind: 'stone-table', at: [8, 18] },
  { kind: 'stone-bench', at: [10, 18] },
  { kind: 'flowerpot', at: [14, 17] },
  { kind: 'flowerpot', at: [4, 29] },
  // 东廊（rows 17–30）：与西廊对称的一组石桌 + 两条石凳（row 18），花盆压角（[43,29] 不占 guard.north 的 [42,29]/[42,31]）。
  { kind: 'stone-bench', at: [36, 18] },
  { kind: 'stone-table', at: [38, 18] },
  { kind: 'stone-bench', at: [40, 18] },
  { kind: 'flowerpot', at: [34, 17] },
  { kind: 'flowerpot', at: [43, 29] },
  // 西花院：石凳一条（花池东侧铺地，避开掌花太监与西院巡逻路线、镜前 [12,48]）。
  { kind: 'stone-bench', at: [13, 50] },
  // 东石院：石凳一条（叠石南侧晒石面），花盆压墙摆叠石两侧，小石笋两件点叠石旁（不占巡逻环与叠石 12 格）。
  { kind: 'stone-bench', at: [35, 55] },
  { kind: 'flowerpot', at: [43, 51] },
  { kind: 'flowerpot', at: [36, 51] },
  { kind: 'stone-spire', at: [40, 51] },
  { kind: 'stone-spire', at: [36, 53] },
  // 西桥座室 / 东桥座室：各一只花盆 + 东桥座室小石笋一件（角落，不挡门格与可站交互点）。
  { kind: 'flowerpot', at: [15, 41] },
  { kind: 'flowerpot', at: [37, 46] },
  { kind: 'stone-spire', at: [34, 46] },
];

/** 宝箱定义（与御膳房同构；固定 ID + 固定碎屑，不因读档/顺序变动）。 */
export interface CiningChest {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

export const CINING_CHESTS: readonly CiningChest[] = [
  // 2026-12-20 按「墙角优先 + 全图分散」重排（chips 与 ID 一一对应，不变）：
  // - 全部贴墙/贴水/贴门边角落，不摆在开阔地正中；
  // - 覆盖全部 13 个可放箱分区，每区 1–3 个，任意两箱至少隔 6 格；
  // - 01–07/09–10 开局可达，08/11 需各自门开，12–16 需双闩，17–20 需北拱门。
  { id: 'ch01.cining.01', at: [8, 60], chips: 1 }, // 南夹道西北角
  { id: 'ch01.cining.02', at: [40, 69], chips: 1 }, // 南夹道东南角
  { id: 'ch01.cining.03', at: [8, 69], chips: 1 }, // 南夹道西南角
  { id: 'ch01.cining.04', at: [18, 48], chips: 1 }, // 南岸西北角（贴墙临水）
  { id: 'ch01.cining.05', at: [25, 39], chips: 2 }, // 石堤北端东角（临水靠双闩门）
  { id: 'ch01.cining.06', at: [4, 48], chips: 1 }, // 西花院西北角
  { id: 'ch01.cining.07', at: [15, 57], chips: 1 }, // 西花院东南角
  { id: 'ch01.cining.08', at: [11, 41], chips: 2 }, // 西桥座室内西北角（花门后）
  { id: 'ch01.cining.09', at: [43, 48], chips: 1 }, // 东石院东北角
  { id: 'ch01.cining.10', at: [33, 57], chips: 2 }, // 东石院西南角
  { id: 'ch01.cining.11', at: [37, 41], chips: 1 }, // 东桥座室内东北角（铃门后）
  { id: 'ch01.cining.12', at: [4, 35], chips: 1 }, // 南露台西南角
  { id: 'ch01.cining.13', at: [43, 35], chips: 2 }, // 南露台东南角
  { id: 'ch01.cining.14', at: [4, 17], chips: 1 }, // 西廊西北角
  { id: 'ch01.cining.15', at: [43, 17], chips: 2 }, // 东廊东北角
  { id: 'ch01.cining.16', at: [31, 17], chips: 1 }, // 四狮水庭东北角
  { id: 'ch01.cining.17', at: [14, 11], chips: 2 }, // 北夹道西室西北角（北拱门后）
  { id: 'ch01.cining.18', at: [34, 11], chips: 1 }, // 北夹道东室东北角（北拱门后）
  { id: 'ch01.cining.19', at: [8, 4], chips: 2 }, // 殿后夹道西端壁龛角
  { id: 'ch01.cining.20', at: [40, 9], chips: 3 }, // 殿后夹道东南角
];

/** 稳定九怪 ID：5 太监·幻影（south / flower / west.patrol / east.patrol / north.patrol）+ 4 金吾卫（guard.west / key / guard.east / guard.north）。 */
export const CINING_PATROL_IDS = ['south', 'flower', 'west.patrol', 'guard.west', 'east.patrol', 'key', 'guard.east', 'north.patrol', 'guard.north'] as const;

/** 只读：按 ID 取巡逻定义（缺省抛错，方便数据测试/调试）。 */
export function ciningPatrol(id: string): PatrolDef {
  const found = (CINING_ROOM.patrols ?? []).find((def) => def.id === id);
  if (!found) throw new Error(`unknown cining patrol: ${id}`);
  return found;
}

/** 四狮正解方向的唯一真值在 C4 的 `cining-puzzle.ts`；这里直接再导出，不重复定义。 */
export { CINING_LION_TARGET } from '../core/cining-puzzle';

/**
 * 可站交互点与门格是否全部为可走地（纯数据体检；测试用）。
 * 返回空数组表示通过；不检查可达性（那要按状态 BFS，见测试）。
 */
export function validateCiningData(): string[] {
  const errs: string[] = [];
  if (CINING_ROOM.size[0] !== 48 || CINING_ROOM.size[1] !== 72) errs.push('size != 48x72');
  if (CINING_ROOM.tileSize !== 96) errs.push('tileSize != 96');
  if (CINING_ROOM.ascii.length !== 72) errs.push('ascii rows');
  if (CINING_TERRAIN.length !== 72) errs.push('terrain rows');
  const walk = new Set(['.', '~', 'P', '=']);
  for (const key of ['mirror', 'echo', 'lock', 'westBridge', 'eastBridge', 'northGate', 'exit', 'keyFallback', 'kitchenReturn'] as const) {
    const [c, r] = CINING_POINTS[key];
    const ch = CINING_ROOM.ascii[r]?.[c];
    if (!ch || !walk.has(ch)) errs.push(`point ${key} not standable: ${c},${r} ${ch}`);
  }
  for (const key of ['westDoor', 'eastDoor', 'latch', 'northArch'] as const) {
    for (const [c, r] of CINING_GATES[key]) {
      if (CINING_ROOM.ascii[r]?.[c] !== '=') errs.push(`gate ${key} not = : ${c},${r}`);
    }
  }
  for (const key of ['westBridge', 'eastBridge'] as const) {
    for (const [c, r] of CINING_GATES[key]) {
      if (CINING_ROOM.ascii[r]?.[c] !== '.') errs.push(`bridge ${key} not walkable canonical: ${c},${r}`);
    }
  }
  if (CINING_CHESTS.length !== 20) errs.push(`chests: ${CINING_CHESTS.length}`);
  if (new Set(CINING_CHESTS.map((x) => x.id)).size !== CINING_CHESTS.length) errs.push('chest id dup');
  return errs;
}
