/**
 * 慈宁宫 C4 机关纯逻辑（无 Phaser、无存档、无场景）。
 *
 * 这里只回答四件事，场景与表现层都只消费这一份判定：
 * 1. 两道身份门怎么开（花门照镜、铃门开锁）；
 * 2. 桥座按下后半桥怎么升、双闩门什么时候自动缩回；
 * 3. 四狮顺时针 90° 怎么转、哪一段水路接通、北拱门什么时候开；
 * 4. 玩家身边当前该出现哪一个机关交互、顶部目标该指哪一步。
 *
 * 约定（与 `docs/CINING-IMPLEMENTATION.md`、`PLAN-CINING-PALACE.md` §3 对齐）：
 * - 方向编号：0 北 / 1 东 / 2 南 / 3 西；每次「转动石狮」顺时针 +1。
 * - 四狮数组顺序固定为 西北、东北、东南、西南；初始 [0,3,1,2]，正解 [1,2,3,0]。
 * - `northOpen` 只表示**双闩门**（= 西桥 && 东桥），不承担北拱门；北拱门由四狮
 *   全对齐派生（`isCiningNorthArchOpen()`），所以四狮不额外占存档字段。
 * - 改动只发生在这里导出的 reducer 里；场景拿到返回值后统一 `ctx.changed()`。
 */
import type { MapPoint } from '../types';

/* ------------------------------------------------------------------ *
 * 方向与四狮正解
 * ------------------------------------------------------------------ */

export const CINING_DIRECTION_NAMES = ['north', 'east', 'south', 'west'] as const;
export type CiningDirectionName = (typeof CINING_DIRECTION_NAMES)[number];

/** 朝向编号：0 北 / 1 东 / 2 南 / 3 西（顺时针递增）。 */
export type CiningDirection = 0 | 1 | 2 | 3;

/** 四狮数组顺序：西北 → 东北 → 东南 → 西南（顺时针绕庭一周）。 */
export const CINING_LION_ORDER = ['northWest', 'northEast', 'southEast', 'southWest'] as const;
export type CiningLionName = (typeof CINING_LION_ORDER)[number];

export const CINING_LION_COUNT = 4;

/** 初始朝向：西北北、东北西、东南东、西南南。 */
export const CINING_LION_INITIAL: readonly number[] = [0, 3, 1, 2];

/** 正解朝向：西北东、东北南、东南西、西南北。 */
export const CINING_LION_TARGET: readonly number[] = [1, 2, 3, 0];

/** 从初始起各尊需要按下的次数：1 / 3 / 2 / 2（设计核对表）。 */
export const CINING_LION_PRESSES: readonly number[] = [1, 3, 2, 2];

/** 规范化任意整数到 0..3；非法输入按 0 处理，避免把 NaN 写进存档。 */
export function normalizeCiningDirection(value: number): CiningDirection {
  if (!Number.isFinite(value)) return 0;
  const wrapped = ((Math.trunc(value) % 4) + 4) % 4;
  return wrapped as CiningDirection;
}

/** 朝向编号 → 英文方位名（BGM/调试/测试用）。 */
export function ciningDirectionName(value: number): CiningDirectionName {
  return CINING_DIRECTION_NAMES[normalizeCiningDirection(value)] ?? 'north';
}

/** 顺时针转 90°。 */
export function rotateCiningDirection(value: number): CiningDirection {
  return normalizeCiningDirection(normalizeCiningDirection(value) + 1);
}

/** 取某尊狮子的朝向；数组缺项时回落到初始值。 */
export function ciningLionDirection(lions: readonly number[], index: number): CiningDirection {
  const list = Array.isArray(lions) ? lions : CINING_LION_INITIAL;
  const raw = list[index] ?? CINING_LION_INITIAL[index] ?? 0;
  return normalizeCiningDirection(raw);
}

/** 某一尊是否已经对准下一尊脚下的石钵。 */
export function isCiningLionAligned(lions: readonly number[], index: number): boolean {
  return ciningLionDirection(lions, index) === CINING_LION_TARGET[index];
}

/** 四尊各自是否对上正解。 */
export function ciningLionAlignedFlags(lions: readonly number[]): readonly boolean[] {
  return CINING_LION_ORDER.map((_, index) => isCiningLionAligned(lions, index));
}

/** 已对上的尊数（0..4），给 HUD/调试读数与「逐尊重转」反馈用。 */
export function ciningLionAlignedCount(lions: readonly number[]): number {
  return ciningLionAlignedFlags(lions).filter(Boolean).length;
}

/** 四尊全部对上 = 四段水路首尾相接。 */
export function areCiningLionsAligned(lions: readonly number[]): boolean {
  return ciningLionAlignedCount(lions) === CINING_LION_COUNT;
}

/**
 * 北拱门是否开启。
 *
 * 它由四狮全对齐**派生**，不写存档：四狮一旦全对就「定住」（`rotateCiningLion`
 * 在已解状态下拒绝再转），所以派生值天然永久；读档恢复 `lions` 也不会丢。
 */
export function isCiningNorthArchOpen(lions: readonly number[]): boolean {
  return areCiningLionsAligned(lions);
}

/* ------------------------------------------------------------------ *
 * 状态与 reducer
 * ------------------------------------------------------------------ */

/**
 * C4 关心的 `CiningState` 子集（结构类型）。
 *
 * 只声明会读写的字段，C5 的完整 `CiningState` 可以直接传进来；`cleared/keyDrop`
 * 是可选的只读信息，用于重映可用性与「钥匙还在地上」的提示，不在这里改写。
 */
export interface CiningPuzzleState {
  westDoor: boolean;
  eastDoor: boolean;
  westBridge: boolean;
  eastBridge: boolean;
  northOpen: boolean;
  completed: boolean;
  hasKey: boolean;
  lions: number[];
  readonly cleared?: readonly string[];
  readonly keyDrop?: MapPoint | null;
}

export type CiningBridgeSide = 'west' | 'east';

/**
 * 半桥的两种静态视觉档（构造默认、读档落位、减弱动效终态都只认这一份）。
 *
 * - 未升起（lowered）：沉在水面下 34px、alpha 0.22、不发光、不冒泡 —— 只是水里的倒影；
 * - 已升起（raised）：回到水面原位、alpha 1、亮起（金色水光/浮出泡沫），且通行格由 C1
 *   `ciningRoom(state)` 打开（`westBridge && westDoor` / `eastBridge && eastDoor`）。
 */
export const CINING_BRIDGE_LOWERED_ALPHA = 0.22;
export const CINING_BRIDGE_LOWERED_SINK = 34;
export const CINING_BRIDGE_RAISED_ALPHA = 1;
export const CINING_BRIDGE_RAISED_SINK = 0;

export interface CiningBridgeVisualState {
  readonly raised: boolean;
  /** 桥面容器 alpha（未升起 0.22 / 升起 1）。 */
  readonly alpha: number;
  /** 相对水面原位向下沉的像素（未升起 34 / 升起 0）。 */
  readonly sinkPx: number;
  /** 是否发亮（升起才亮；未升起不画金环/水光）。 */
  readonly bright: boolean;
}

export function ciningBridgeVisualState(raised: boolean): CiningBridgeVisualState {
  return raised
    ? {
        raised: true,
        alpha: CINING_BRIDGE_RAISED_ALPHA,
        sinkPx: CINING_BRIDGE_RAISED_SINK,
        bright: true,
      }
    : {
        raised: false,
        alpha: CINING_BRIDGE_LOWERED_ALPHA,
        sinkPx: CINING_BRIDGE_LOWERED_SINK,
        bright: false,
      };
}

export type CiningFlowerGateResult =
  | { readonly ok: true; readonly reason: 'opened' | 'already-open' }
  | { readonly ok: false; readonly reason: 'identity-mismatch' };

export type CiningBellGateResult =
  | { readonly ok: true; readonly reason: 'unlocked' | 'already-open' }
  | { readonly ok: false; readonly reason: 'no-key' };

export interface CiningBridgeRaiseResult {
  readonly ok: boolean;
  readonly reason: 'raised' | 'already-raised' | 'door-closed';
  /** 两侧桥面是否都已浮出（双闩条件）。 */
  readonly bothBridges: boolean;
  /** 本次是否刚好触发双闩缩回（只在 false→true 的那一次为 true）。 */
  readonly boltsOpenedNow: boolean;
}

export interface CiningLionRotation {
  readonly index: number;
  readonly from: CiningDirection;
  readonly to: CiningDirection;
  /** 转动后这一尊是否对准下一尊的石钵。 */
  readonly aligned: boolean;
  /** 转动后四尊是否全部对齐（北拱门因此开启）。 */
  readonly solved: boolean;
  /** 本次转动是否刚好补齐最后一段水路。 */
  readonly archOpenedNow: boolean;
}

export type CiningLionRotateResult =
  | { readonly ok: true; readonly rotation: CiningLionRotation }
  | { readonly ok: false; readonly reason: 'invalid-lion' | 'lions-locked' };

export type CiningExitResult =
  | { readonly ok: true; readonly reason: 'completed' | 'already-complete' };

/**
 * 照镜验身后开西侧花门。
 *
 * `identityOk` 由 C3 的单一判定给出（当前伪装是本巡逻者 `flower`），这里不再看
 * `disguiseId` 字符串，避免第二套身份判断。
 */
export function openCiningFlowerGate(
  state: CiningPuzzleState,
  identityOk: boolean,
): CiningFlowerGateResult {
  if (state.westDoor) return { ok: true, reason: 'already-open' };
  if (!identityOk) return { ok: false, reason: 'identity-mismatch' };
  state.westDoor = true;
  return { ok: true, reason: 'opened' };
}

/**
 * 东侧铃门开锁。
 *
 * 只认 `state.hasKey`——背刺后主动拾取、正面战胜登记都由 C3/C5 写这一个字段；
 * 地上未拾取的 `keyDrop` 不会被这里当成已持钥。
 */
export function unlockCiningBellGate(state: CiningPuzzleState): CiningBellGateResult {
  if (state.eastDoor) return { ok: true, reason: 'already-open' };
  if (!state.hasKey) return { ok: false, reason: 'no-key' };
  state.eastDoor = true;
  return { ok: true, reason: 'unlocked' };
}

/**
 * 双闩门状态归约：两桥与。
 *
 * 可重复调用（开门/读档/重进），只在 false→true 时报告 `openedNow`。
 */
export function syncCiningDoubleBolts(state: CiningPuzzleState): {
  readonly bothBridges: boolean;
  readonly openedNow: boolean;
} {
  const bothBridges = state.westBridge && state.eastBridge;
  const openedNow = bothBridges && !state.northOpen;
  state.northOpen = bothBridges;
  return { bothBridges, openedNow };
}

/**
 * 按下某一侧的桥座，让半桥浮出。
 *
 * **各自门后**：门没开就不能升桥（防止空气交互）；已升过重复按只回 `already-raised`。
 * 两侧都升起时顺手把双闩缩回，不需要第三件物品。
 */
export function raiseCiningBridge(
  state: CiningPuzzleState,
  side: CiningBridgeSide,
): CiningBridgeRaiseResult {
  const doorOpen = side === 'west' ? state.westDoor : state.eastDoor;
  const already = side === 'west' ? state.westBridge : state.eastBridge;
  if (already) {
    return {
      ok: true,
      reason: 'already-raised',
      bothBridges: state.westBridge && state.eastBridge,
      boltsOpenedNow: false,
    };
  }
  if (!doorOpen) {
    return {
      ok: false,
      reason: 'door-closed',
      bothBridges: state.westBridge && state.eastBridge,
      boltsOpenedNow: false,
    };
  }
  if (side === 'west') state.westBridge = true;
  else state.eastBridge = true;
  const bolts = syncCiningDoubleBolts(state);
  return {
    ok: true,
    reason: 'raised',
    bothBridges: bolts.bothBridges,
    boltsOpenedNow: bolts.openedNow,
  };
}

/**
 * 转动眼前这一尊石狮，顺时针 90°。
 *
 * - 只动 `index` 这一尊，错误旋转不会清空其它已正确的狮子；
 * - 四尊全对齐后**定住**（返回 `lions-locked`），保证北拱门不会因为误触重新关上；
 * - 每次转动都返回朝向与对齐状态，表现层据此决定「这一段通水」。
 */
export function rotateCiningLion(
  state: CiningPuzzleState,
  index: number,
): CiningLionRotateResult {
  if (!Number.isInteger(index) || index < 0 || index >= CINING_LION_COUNT) {
    return { ok: false, reason: 'invalid-lion' };
  }
  if (!Array.isArray(state.lions)) state.lions = [...CINING_LION_INITIAL];
  while (state.lions.length < CINING_LION_COUNT) {
    state.lions.push(CINING_LION_INITIAL[state.lions.length] ?? 0);
  }
  const wasSolved = areCiningLionsAligned(state.lions);
  if (wasSolved) return { ok: false, reason: 'lions-locked' };

  const from = ciningLionDirection(state.lions, index);
  const to = rotateCiningDirection(from);
  state.lions[index] = to;

  const aligned = isCiningLionAligned(state.lions, index);
  const solved = areCiningLionsAligned(state.lions);
  return {
    ok: true,
    rotation: {
      index,
      from,
      to,
      aligned,
      solved,
      archOpenedNow: solved && !wasSolved,
    },
  };
}

/**
 * 北出口只登记完成，不切场景、不传送。
 *
 * 调用前由表现层确认玩家确实在坤宁宫门前；重复查看只回到 `already-complete`。
 */
export function completeCiningExit(state: CiningPuzzleState): CiningExitResult {
  if (state.completed) return { ok: true, reason: 'already-complete' };
  state.completed = true;
  return { ok: true, reason: 'completed' };
}

/* ------------------------------------------------------------------ *
 * 目标阶段与交互选择
 * ------------------------------------------------------------------ */

export type CiningPuzzleStage =
  | 'westDoor'
  | 'westBridge'
  | 'eastDoor'
  | 'eastBridge'
  | 'lions'
  | 'exit'
  | 'done';

/**
 * 顶部目标该指哪一步（纯函数，文案在 `src/story/cining-puzzle.ts`）。
 *
 * 两院顺序自由，规则只有三条：
 * 1. 西线已全线完成 → 按东门 → 东桥 → 四狮 → 出口推进；
 * 2. 东院先开（`eastDoor` 已开、东桥未升）→ 先指东桥，不把玩家从刚开的铃门拽回西院；
 *    东桥升起后西线还没做，再引回西门 → 西桥；
 * 3. 其余按 西门 → 西桥 → 东门 → 东桥 → 四狮 → 出口。
 *
 * 双闩用「两桥与」而不是 `northOpen`，读档字段短暂不同步也不会指错。
 */
export function ciningPuzzleStage(state: CiningPuzzleState): CiningPuzzleStage {
  if (state.completed) return 'done';
  const westDone = state.westDoor && state.westBridge;
  if (!westDone && state.eastDoor && !state.eastBridge) return 'eastBridge';
  if (!state.westDoor) return 'westDoor';
  if (!state.westBridge) return 'westBridge';
  if (!state.eastDoor) return 'eastDoor';
  if (!state.eastBridge) return 'eastBridge';
  if (!areCiningLionsAligned(state.lions)) return 'lions';
  return 'exit';
}

/** 机关交互 id；石狮用 `lion0..lion3`。 */
export type CiningPuzzleActionId =
  | 'mirror'
  | 'echo'
  | 'lock'
  | 'westBridge'
  | 'eastBridge'
  | 'exit'
  | `lion${0 | 1 | 2 | 3}`;

/** 世界坐标下的机关锚点；由 `src/world/cining-puzzles.ts` 从房格换算后传入。 */
export interface CiningPuzzleWorldPoints {
  readonly mirror: MapPoint;
  readonly echo: MapPoint;
  readonly lock: MapPoint;
  readonly westBridge: MapPoint;
  readonly eastBridge: MapPoint;
  /** 双闩门（只做目标/表现锚点，不产生交互）。 */
  readonly northGate: MapPoint;
  readonly exit: MapPoint;
  readonly lions: readonly [MapPoint, MapPoint, MapPoint, MapPoint];
}

export interface CiningPuzzleActionQuery {
  readonly feet: MapPoint;
  readonly points: CiningPuzzleWorldPoints;
  readonly state: CiningPuzzleState;
  /** C3 的重映可用性；缺省按「已清除 flower / 花门未开 / 不在伪装」派生。 */
  readonly echoAvailable?: boolean;
  readonly radii?: Partial<Record<'mirror' | 'echo' | 'lock' | 'bridge' | 'lion' | 'exit', number>>;
}

/** 交互半径（设计 px）；96 px 一格时约 1.4–1.8 格。 */
export const CINING_PUZZLE_RADII = {
  mirror: 150,
  echo: 140,
  lock: 150,
  bridge: 160,
  lion: 172,
  exit: 160,
} as const;

/** 同距离时的稳定先后（越小越先）。 */
const ACTION_PRIORITY: readonly CiningPuzzleActionId[] = [
  'echo',
  'mirror',
  'lock',
  'westBridge',
  'eastBridge',
  'lion0',
  'lion1',
  'lion2',
  'lion3',
  'exit',
];

/**
 * 重映是否可触发（C3 没给现成布尔时的等价派生）。
 *
 * 与 C3 的定义保持一致：已清除掌花太监、花门未开、当前不在伪装期。
 */
export function deriveCiningEchoAvailable(
  state: CiningPuzzleState,
  disguiseId: string | null,
): boolean {
  return (
    !state.westDoor &&
    disguiseId === null &&
    (state.cleared ?? []).includes('flower')
  );
}

function actionRadius(
  id: CiningPuzzleActionId,
  radii: CiningPuzzleActionQuery['radii'],
): number {
  if (id === 'lion0' || id === 'lion1' || id === 'lion2' || id === 'lion3') {
    return radii?.lion ?? CINING_PUZZLE_RADII.lion;
  }
  if (id === 'westBridge' || id === 'eastBridge') {
    return radii?.bridge ?? CINING_PUZZLE_RADII.bridge;
  }
  return radii?.[id] ?? CINING_PUZZLE_RADII[id];
}

function actionPoint(
  id: CiningPuzzleActionId,
  points: CiningPuzzleWorldPoints,
): MapPoint {
  switch (id) {
    case 'mirror':
      return points.mirror;
    case 'echo':
      return points.echo;
    case 'lock':
      return points.lock;
    case 'westBridge':
      return points.westBridge;
    case 'eastBridge':
      return points.eastBridge;
    case 'exit':
      return points.exit;
    default: {
      const index = Number(id.slice(4)) as 0 | 1 | 2 | 3;
      return points.lions[index] ?? points.lions[0];
    }
  }
}

function actionAvailable(
  id: CiningPuzzleActionId,
  state: CiningPuzzleState,
  echoAvailable: boolean,
): boolean {
  switch (id) {
    case 'mirror':
      return !state.westDoor;
    case 'echo':
      return !state.westDoor && echoAvailable;
    case 'lock':
      return !state.eastDoor;
    case 'westBridge':
      return state.westDoor && !state.westBridge;
    case 'eastBridge':
      return state.eastDoor && !state.eastBridge;
    case 'exit':
      return state.northOpen && isCiningNorthArchOpen(state.lions);
    default:
      // 四狮全对齐后定住；`northOpen`（双闩）没开之前也够不到狮庭。
      return state.northOpen && !areCiningLionsAligned(state.lions);
  }
}

function distanceTo(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * 玩家脚边当前该出现哪个机关交互。
 *
 * - 只返回**已满足前置状态且进入半径**的最近一个；同距离按优先级表稳定取一个；
 * - 石狮按基座锚点算距离，玩家站在基座外侧一格也能转；
 * - 双闩门没有交互（两桥自动开），所以不参与选择；
 * - `echoAvailable` 由调用方传入 C3 的判定；不传则用 `deriveCiningEchoAvailable`。
 */
export function pickCiningPuzzleAction(
  query: CiningPuzzleActionQuery,
): CiningPuzzleActionId | null {
  const echoAvailable =
    query.echoAvailable ??
    deriveCiningEchoAvailable(query.state, null);

  let best: CiningPuzzleActionId | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const id of ACTION_PRIORITY) {
    if (!actionAvailable(id, query.state, echoAvailable)) continue;
    const radius = actionRadius(id, query.radii);
    const dist = distanceTo(query.feet, actionPoint(id, query.points));
    if (dist > radius) continue;
    if (dist < bestDistance) {
      best = id;
      bestDistance = dist;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ *
 * 布局（全部由 C1 的地图数据派生，C4 不保留第二份坐标）
 * ------------------------------------------------------------------ */

export type CiningTilePoint = readonly [number, number];

/** C1 点位可以是裸 `[col,row]`，也可以是 `{ at:[col,row] }`。 */
export type CiningPointLike =
  | CiningTilePoint
  | { readonly at: CiningTilePoint };

/** C1 `CINING_POINTS` 的结构子集（名称与实现清单一致）。 */
export interface CiningPointSource {
  readonly mirror?: CiningPointLike;
  readonly echo?: CiningPointLike;
  readonly lock?: CiningPointLike;
  readonly westBridge?: CiningPointLike;
  readonly eastBridge?: CiningPointLike;
  readonly northGate?: CiningPointLike;
  readonly exit?: CiningPointLike;
  readonly lions?: readonly CiningPointLike[];
}

/**
 * C1 `CINING_GATES` 的结构子集：每个开关对应的**动态格集合**（通行与画面共用）。
 *
 * - `westDoor/eastDoor`：花门与铃门打开时新增的可走格；
 * - `westBridge/eastBridge`：两半桥浮出后新增的可走格（桥板逐格）；
 * - `northGate`：双闩门两桥与之后打开的可走格；
 * - `northArch`：四狮全对齐后北拱门打开的可走格（C1 若把拱门并入门集合，
 *   可用 `northArch`/`arch` 任一键名给出）。
 */
export interface CiningGateTileSource {
  readonly westDoor?: readonly CiningTilePoint[];
  readonly eastDoor?: readonly CiningTilePoint[];
  readonly westBridge?: readonly CiningTilePoint[];
  readonly eastBridge?: readonly CiningTilePoint[];
  readonly northGate?: readonly CiningTilePoint[];
  readonly northArch?: readonly CiningTilePoint[];
  readonly arch?: readonly CiningTilePoint[];
}

/**
 * C4 的布局：所有交互点与动态格都直接来自 C1，自身不存坐标常量。
 *
 * `gates.*` 是 C1 给出的格集合（未给时为空数组，表现层据此不画/不参与判定）；
 * `mirror/echo/lock/exit` 等是可站交互格，门扇中心由 `gates.flower/bell/...`
 * 的包围盒现场算出（`ciningGateOpening()` / `ciningBridgeSpan()`）。
 */
/** C1 `CINING_WATERWORKS` 的结构子集：四段定向长水槽（从 from 通到 to，按格列出）。 */
export interface CiningWaterworkSource {
  readonly from: number;
  readonly to: number;
  readonly tiles: readonly CiningTilePoint[];
}

export interface CiningPuzzleLayout {
  readonly mirror: CiningTilePoint;
  readonly echo: CiningTilePoint;
  readonly lock: CiningTilePoint;
  readonly westBridge: CiningTilePoint;
  readonly eastBridge: CiningTilePoint;
  readonly northGate: CiningTilePoint;
  readonly exit: CiningTilePoint;
  readonly lions: readonly [
    CiningTilePoint,
    CiningTilePoint,
    CiningTilePoint,
    CiningTilePoint,
  ];
  readonly gates: {
    readonly flower: readonly CiningTilePoint[];
    readonly bell: readonly CiningTilePoint[];
    readonly westBridge: readonly CiningTilePoint[];
    readonly eastBridge: readonly CiningTilePoint[];
    readonly bolts: readonly CiningTilePoint[];
    readonly arch: readonly CiningTilePoint[];
  };
  readonly waterworks: readonly CiningWaterworkSource[];
}

function readTilePoint(value: CiningPointLike | undefined, name: string): CiningTilePoint {
  if (!value) throw new Error(`慈宁宫 C1 缺失点位：${name}`);
  const raw: readonly number[] | undefined = Array.isArray(value)
    ? (value as CiningTilePoint)
    : (value as { readonly at: CiningTilePoint }).at;
  if (!raw || raw.length < 2) throw new Error(`慈宁宫 C1 点位格式错误：${name}`);
  const col = raw[0];
  const row = raw[1];
  if (typeof col !== 'number' || typeof row !== 'number' || !Number.isFinite(col) || !Number.isFinite(row)) {
    throw new Error(`慈宁宫 C1 点位不是数字：${name}`);
  }
  return [Math.trunc(col), Math.trunc(row)] as const;
}

function readTileList(
  list: readonly CiningTilePoint[] | undefined,
  name: string,
): readonly CiningTilePoint[] {
  if (!list) return [];
  if (!Array.isArray(list)) throw new Error(`慈宁宫 C1 开关格集合格式错误：${name}`);
  return list.map((entry, index) => readTilePoint(entry, `${name}[${index}]`));
}

/**
 * 由 C1 的 `CINING_POINTS` + `CINING_GATES` 生成 C4 布局。
 *
 * 这里**不提供默认坐标**：缺点位直接抛错（并行开发时把问题暴露在启动处），
 * 缺某组开关格则该组为空（例如北拱门键名暂未定）。
 */
export function ciningPuzzleLayoutFromPoints(
  points: CiningPointSource | null | undefined,
  gates: CiningGateTileSource | null | undefined,
  waterworks?: readonly CiningWaterworkSource[] | null,
): CiningPuzzleLayout {
  if (!points) throw new Error('慈宁宫 C1 缺失 CINING_POINTS');
  const mirror = readTilePoint(points.mirror, 'mirror');
  const echo = readTilePoint(points.echo, 'echo');
  const lock = readTilePoint(points.lock, 'lock');
  const westBridge = readTilePoint(points.westBridge, 'westBridge');
  const eastBridge = readTilePoint(points.eastBridge, 'eastBridge');
  const northGate = readTilePoint(points.northGate, 'northGate');
  const exit = readTilePoint(points.exit, 'exit');
  const lionsRaw = points.lions;
  if (!Array.isArray(lionsRaw) || lionsRaw.length < CINING_LION_COUNT) {
    throw new Error('慈宁宫 C1 缺失四狮基座 CINING_POINTS.lions');
  }
  const lions = [0, 1, 2, 3].map((index) =>
    readTilePoint(lionsRaw[index], `lions[${index}]`),
  ) as unknown as CiningPuzzleLayout['lions'];
  const g = gates ?? {};
  return {
    mirror,
    echo,
    lock,
    westBridge,
    eastBridge,
    northGate,
    exit,
    lions,
    gates: {
      flower: readTileList(g.westDoor, 'gates.westDoor'),
      bell: readTileList(g.eastDoor, 'gates.eastDoor'),
      westBridge: readTileList(g.westBridge, 'gates.westBridge'),
      eastBridge: readTileList(g.eastBridge, 'gates.eastBridge'),
      bolts: readTileList(g.northGate, 'gates.northGate'),
      arch: readTileList(g.northArch ?? g.arch, 'gates.northArch'),
    },
    waterworks: Array.isArray(waterworks)
      ? waterworks.map((entry, index) => ({
          from: Number(entry.from),
          to: Number(entry.to),
          tiles: readTileList(entry.tiles, `waterworks[${index}].tiles`),
        }))
      : [],
  };
}

/** 格集合的轴对齐包围盒（空集合返回 null）。 */
export interface CiningTileBox {
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
  readonly cols: number;
  readonly rows: number;
}

export function ciningTileBox(tiles: readonly CiningTilePoint[]): CiningTileBox | null {
  if (tiles.length === 0) return null;
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  for (const [col, row] of tiles) {
    if (col < minCol) minCol = col;
    if (col > maxCol) maxCol = col;
    if (row < minRow) minRow = row;
    if (row > maxRow) maxRow = row;
  }
  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    cols: maxCol - minCol + 1,
    rows: maxRow - minRow + 1,
  };
}

/**
 * 门的开向与尺度：直接由 C1 的门格集合包围盒得出。
 *
 * - 横向门（`axis: 'horizontal'`）：门洞沿列展开，双扇并排；
 * - 纵向门（`axis: 'vertical'`）：门洞沿行展开，双扇上下排；
 * - `cols >= rows` 判横向；格集合为空返回 null（表现层不画门扇）。
 */
export interface CiningGateOpening {
  readonly axis: 'horizontal' | 'vertical';
  readonly cols: number;
  readonly rows: number;
  readonly widthCells: number;
  readonly center: CiningTilePoint;
}

export function ciningGateOpening(tiles: readonly CiningTilePoint[]): CiningGateOpening | null {
  const box = ciningTileBox(tiles);
  if (!box) return null;
  const horizontal = box.cols >= box.rows;
  return {
    axis: horizontal ? 'horizontal' : 'vertical',
    cols: box.cols,
    rows: box.rows,
    widthCells: horizontal ? box.cols : box.rows,
    center: [
      (box.minCol + box.maxCol) / 2,
      (box.minRow + box.maxRow) / 2,
    ],
  };
}

/**
 * 半桥的跨度：由 C1 的桥格集合包围盒得出（桥板从 `from` 铺到 `to`）。
 *
 * 若桥格为空返回 null；沿较长的一边取方向。
 */
export interface CiningBridgeSpan {
  readonly from: CiningTilePoint;
  readonly to: CiningTilePoint;
  readonly widthCells: number;
  readonly center: CiningTilePoint;
}

export function ciningBridgeSpan(
  tiles: readonly CiningTilePoint[],
  head?: CiningTilePoint,
): CiningBridgeSpan | null {
  const box = ciningTileBox(tiles);
  if (!box) return null;
  const horizontal = box.cols >= box.rows;
  // 桥面宽 3 格时，桥面中线在包围盒中间那一行/列（不是 minRow）。
  const centerCol = (box.minCol + box.maxCol) / 2;
  const centerRow = (box.minRow + box.maxRow) / 2;
  const from: CiningTilePoint = horizontal ? [box.minCol, centerRow] : [centerCol, box.minRow];
  const to: CiningTilePoint = horizontal ? [box.maxCol, centerRow] : [centerCol, box.maxRow];
  // `head` 只用于确定哪一端靠岸（不参与坐标）：桥格集合不含桥座格。
  let start = from;
  let end = to;
  if (head) {
    const distFrom = Math.abs(from[0] - head[0]) + Math.abs(from[1] - head[1]);
    const distTo = Math.abs(to[0] - head[0]) + Math.abs(to[1] - head[1]);
    if (distTo < distFrom) {
      start = to;
      end = from;
    }
  }
  return {
    from: start,
    to: end,
    widthCells: horizontal ? box.rows : box.cols,
    center: [centerCol, centerRow],
  };
}
