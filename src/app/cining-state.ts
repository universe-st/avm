import {
  areCiningLionsAligned,
  CINING_LION_INITIAL,
  CINING_LION_TARGET,
  CINING_LION_COUNT,
} from '../map/core/cining-puzzle';
import { CINING_FLOWER_ID, CINING_KEY_ID } from '../map/core/cining-enemy-roles';
import {
  CINING_FLOWER_PRESENT_MS,
  CINING_FLOWER_RESPAWN_MS,
  ensureFlowerRespawnClock,
} from '../map/core/cining-enemy-rules';
import { CINING_POINTS, CINING_ROOM } from '../map/rooms/ch01-cining';
import type { MapPoint } from '../map/types';
import type { RunStateV1 } from '../rpg/run-state';
import {
  CINING_GUIDE_IDS,
  legacyCiningGuideIds,
  type CiningGuideId,
} from '../story/ch01-cining-guide';

/**
 * 慈宁宫本区的世界状态（C5 · `docs/CINING-IMPLEMENTATION.md`）。
 *
 * 设计约束（与 C1/C2/C3/C4 的协作口径）：
 * - **唯一真值**是周目里的 `RunStateV1.cining`，场景只持有它的一个可变工作副本，
 *   改完调 `ctx.changed()`；`FieldBag.saveCining()` 把整个快照白名单写进周目。
 * - 不使用 `run.flags`：`sanitizeFlags()` 有 **64 项上限**，它与御膳房的 15 个箱子标记、
 *   `new.*` 物品亮标以及其它系统共用同一个桶（15 + 20 本身不到 64，但继续叠加就可能触顶）。
 *   慈宁宫的门桥/四狮/已清/铜钥/探索/20 箱全部放独立的 `run.cining` 白名单快照，不抢 flag 名额。
 * - 所有字段都可以从「旧档没有这个字段」开始恢复成默认值，不升 `RUN_VERSION`。
 * - 预览模式由 `FieldBag` 挡在内存里，这个模块本身不碰 localStorage。
 * - 四狮的初始朝向、正解、转动与「是否全对齐」**唯一真值**在 `src/map/core/cining-puzzle.ts`
 *   （C4 的 `CINING_LION_INITIAL / CINING_LION_TARGET / rotateCiningLion / areCiningLionsAligned`），
 *   这里只做白名单持久化，不再写第二份常数或规则。
 */

/**
 * 四狮数组顺序 = NW / NE / SE / SW（与 `PLAN-CINING-PALACE.md` §3 的表一致）。
 * 初始面向 北/西/东/南、正解 东/南/西/北 —— 都从 C4 的纯逻辑模块取，这里只是**导出别名**。
 */
export const CINING_LIONS_INITIAL = CINING_LION_INITIAL;
export const CINING_LIONS_SOLUTION = CINING_LION_TARGET;

/** 场景/战斗共用的可变状态。 */
export interface CiningState {
  /**
   * 是否已经看过（或跳过）慈宁宫开幕剧本（邮件 uid=275）。
   *
   * 只在「首次从御膳房正式进入慈宁宫」时检查：false → 播开场；播完或跳过 → true 并落盘。
   * 战斗返场 / 读档 / 从御膳房回程 / 已看过时重进一律不重播。
   */
  openingSeen: boolean;
  westDoor: boolean;
  eastDoor: boolean;
  westBridge: boolean;
  eastBridge: boolean;
  northOpen: boolean;
  completed: boolean;
  hasKey: boolean;
  /** 四尊石狮当前朝向，顺序 NW/NE/SE/SW，值 0 北 1 东 2 南 3 西。 */
  lions: number[];
  /** 已确认清除的敌人稳定 id（巡逻/门卫/持钥者）。 */
  cleared: string[];
  /**
   * 掌花太监重刷时钟（毫秒）：`-1` = 本人在场（无需重刷），`0..30000` = 已消失、距重新刷出的剩余时间。
   * 只在世界推进段扣；随快照持久化，读档/战斗返场不丢倒计时。由 `ensureFlowerRespawnClock` 规整。
   */
  flowerRespawnMs: number;
  /** 背刺后留在地上、尚未拾取的铜钥世界像素坐标；已拾取或未掉落为 null。 */
  keyDrop: MapPoint | null;
  /** 已探索格键（`"列,行"`，与 C2 的雾记忆共用同一套键）。 */
  explored: string[];
  /**
   * 已播完（或跳过）的慈宁宫后续解谜引导段落 id（`src/story/ch01-cining-guide.ts`）。
   * 每段只播一次；旧档没有这个字段时按已有进度推断，不回头补播已走过的段。
   */
  guidesSeen: CiningGuideId[];
}

/** 持久化快照：`CiningState` + 开箱记录（C5 专属，不进 `run.flags`）。 */
export interface CiningSnapshotV1 extends CiningState {
  /** 已领取的宝箱稳定 id（`ch01.cining.01`…）。 */
  chests: string[];
}

/** 20 个箱子的稳定 id（`PLAN-CINING-PALACE.md` §4.2）。不在表里的 id 不写进周目。 */
export const CINING_CHEST_ID_PATTERN = /^ch01\.cining\.(0[1-9]|1[0-9]|20)$/;
const TILE_KEY_PATTERN = /^-?\d+,-?\d+$/;
const MAX_EXPLORED = 4096;
const MAX_TILE_KEY = 16;
const MAX_CLEARED = 64;
const MAX_ID = 40;
const MAX_CHESTS = 32;

/**
 * 东院固定可达点（C1 的 `CINING_POINTS.keyFallback` → 格中心世界像素）。
 *
 * 持钥者已被清除（`cleared` 含 `'key'`）但 `hasKey=false` 且 `keyDrop` 丢失/非法时，
 * 由 `sanitizeCiningSnapshot()` 把地面铜钥恢复到这一点，保证钥匙永远可再获取；
 * 与 C3 `CiningEnemies` 的 `options.keyFallback`（scene 传同一点）完全一致。
 */
export const CINING_KEY_FALLBACK_POINT: MapPoint = {
  x: CINING_ROOM.origin.x + (CINING_POINTS.keyFallback[0] + 0.5) * CINING_ROOM.tileSize,
  y: CINING_ROOM.origin.y + (CINING_POINTS.keyFallback[1] + 0.5) * CINING_ROOM.tileSize,
};

/**
 * 新周目的慈宁宫状态。**每次读档/重进都返回一个新对象**，调用方不要缓存旧引用。
 */
export function newCiningState(): CiningState {
  return {
    openingSeen: false,
    westDoor: false,
    eastDoor: false,
    westBridge: false,
    eastBridge: false,
    northOpen: false,
    completed: false,
    hasKey: false,
    lions: [...CINING_LIONS_INITIAL],
    cleared: [],
    flowerRespawnMs: CINING_FLOWER_PRESENT_MS,
    keyDrop: null,
    explored: [],
    guidesSeen: [],
  };
}

export function newCiningSnapshot(): CiningSnapshotV1 {
  return { ...newCiningState(), chests: [] };
}

// ------------------------------------------------------------------ 坐标 / 格键

/** 与 C2 共用的格键格式：`"列,行"`（零基，和 `reachableTiles()` 同口径）。 */
export function ciningTileKey(col: number, row: number): string {
  return `${Math.floor(col)},${Math.floor(row)}`;
}

export function parseCiningTileKey(key: string): { readonly col: number; readonly row: number } | null {
  if (key.length === 0 || key.length > MAX_TILE_KEY || !TILE_KEY_PATTERN.test(key)) return null;
  const [colText, rowText] = key.split(',');
  const col = Number(colText);
  const row = Number(rowText);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  return { col, row };
}

/** 把 Set 写回状态（场景的雾记忆是 Set，持久化要数组）。 */
export function setCiningExplored(state: CiningState, explored: Iterable<string>): CiningState {
  state.explored = sanitizeExplored([...explored]);
  return state;
}

// ------------------------------------------------------------------ 规整（白名单）

function bool(value: unknown): boolean {
  return value === true;
}

function clampLion(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(3, Math.floor(value)))
    : fallback;
}

function sanitizeLions(value: unknown): number[] {
  if (!Array.isArray(value)) return [...CINING_LIONS_INITIAL];
  const lions: number[] = [];
  for (let index = 0; index < CINING_LION_COUNT; index += 1) {
    lions.push(clampLion(value[index], CINING_LIONS_INITIAL[index]!));
  }
  return lions;
}

function sanitizeIds(value: unknown, limit: number, pattern: RegExp): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= limit) break;
    if (typeof raw !== 'string') continue;
    if (raw.length === 0 || raw.length > MAX_ID || !pattern.test(raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

function sanitizeExplored(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_EXPLORED) break;
    if (typeof raw !== 'string' || raw.length > MAX_TILE_KEY) continue;
    if (!TILE_KEY_PATTERN.test(raw) || seen.has(raw)) continue;
    if (parseCiningTileKey(raw) === null) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

function sanitizeKeyDrop(value: unknown): MapPoint | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const point = value as { x?: unknown; y?: unknown };
  if (typeof point.x !== 'number' || typeof point.y !== 'number') return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  // 越出慈宁宫世界矩形的落点视为损坏（不再夹到 ±1e6 —— 那会把钥匙放到场外永远捡不到）。
  if (!inCiningWorld(point.x, point.y)) return null;
  return { x: point.x, y: point.y };
}

/** 引导段 id 白名单：只收已知 id、去重、按 `CINING_GUIDE_IDS` 固定顺序排。 */
function sanitizeGuideIds(value: unknown): CiningGuideId[] {
  if (!Array.isArray(value)) return [];
  const received = new Set<string>();
  for (const raw of value) {
    if (typeof raw === 'string') received.add(raw);
  }
  return CINING_GUIDE_IDS.filter((id) => received.has(id));
}

function inCiningWorld(x: number, y: number): boolean {
  return (
    x >= CINING_ROOM.origin.x &&
    y >= CINING_ROOM.origin.y &&
    x <= CINING_ROOM.origin.x + CINING_ROOM.size[0] * CINING_ROOM.tileSize &&
    y <= CINING_ROOM.origin.y + CINING_ROOM.size[1] * CINING_ROOM.tileSize
  );
}

/**
 * 把不可信数据（旧档 / 手工改过的 JSON）规整成完整快照。
 *
 * **永远返回一个对象**：慈宁宫进度读不懂时退化成「没打过」，绝不因此让整份周目/存档不可读
 * ——角色等级和背包比本区进度重要得多。字段级白名单见 `docs/SAVE-SYSTEM.md`。
 *
 * 异常恢复与「坏档不跳门」的不变量（与 C1 `ciningRoom()` / C4 reducer 同口径）：
 * - 铃门（`eastDoor`）只有 `hasKey=true` 时才算已开（C4 `unlockCiningBellGate()` 要求持钥）；
 * - 两座半桥只有各自的门已开时才生效（C4 `raiseCiningBridge()` 只允许门后升桥）；
 * - `northOpen` 恒等于 `westBridge && eastBridge`（双闩 = 两桥与，与 `syncCiningDoubleBolts()` 一致）；
 * - `hasKey=true` 时地面铜钥清空（`keyDrop=null`）；持钥者已清除、`hasKey=false` 且
 *   `keyDrop` 丢失/损坏（非有限数/越出世界界）时，恢复到东院固定可达点 `CINING_KEY_FALLBACK_POINT`；
 * - 持钥者未清除且 `hasKey=false`、`keyDrop` 为空：钥匙仍在持钥者身上，不凭空补发。
 */
export function sanitizeCiningSnapshot(value: unknown): CiningSnapshotV1 {
  const fresh = newCiningSnapshot();
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const raw = value as Record<string, unknown>;
  const cleared = sanitizeIds(raw.cleared, MAX_CLEARED, /^[A-Za-z0-9._-]+$/);
  const explored = sanitizeExplored(raw.explored);
  const chests = sanitizeIds(raw.chests, MAX_CHESTS, CINING_CHEST_ID_PATTERN);
  const hasKey = bool(raw.hasKey);
  const westDoor = bool(raw.westDoor);
  const eastDoor = bool(raw.eastDoor) && hasKey;
  const westBridge = bool(raw.westBridge) && westDoor;
  const eastBridge = bool(raw.eastBridge) && eastDoor;
  const northOpen = westBridge && eastBridge;
  const completed = bool(raw.completed);
  const lions = sanitizeLions(raw.lions);
  let keyDrop = sanitizeKeyDrop(raw.keyDrop);
  if (hasKey) keyDrop = null;
  else if (keyDrop === null && cleared.includes(CINING_KEY_ID)) {
    // 持钥者已清除但钥匙在地面丢失/损坏：放回东院固定可达点，玩家仍可拾取后开铃门。
    keyDrop = { ...CINING_KEY_FALLBACK_POINT };
  }
  // 掌花太监重刷时钟：写档/读档都走同一支规整（旧档没有这个字段 → 若已清除则从 30 秒起算；
  // 未清除的档一律回到 -1，修过的/invalid 值与花门状态无关）。
  const flowerRespawnMs = ensureFlowerRespawnClock(
    cleared.includes(CINING_FLOWER_ID),
    typeof raw.flowerRespawnMs === 'number' && raw.flowerRespawnMs >= 0
      ? Math.min(raw.flowerRespawnMs, CINING_FLOWER_RESPAWN_MS)
      : CINING_FLOWER_PRESENT_MS,
  );
  /**
   * 旧档（邮件 uid=275 之前）没有 `openingSeen` 字段：
   * - 已有任何本区进度（探索过格、开过门/桥、转过狮、清过目标、开过箱、拿过钥、有地面铜钥）
   *   → 视为已经进过慈宁宫、看过开幕，不补播；
   * - 完全没有进度（例如旧档停在 `kitchen.done` 尚未踏入慈宁宫）→ false，首次进入仍播一次；
   * - 字段存在且是布尔 → 以它为准（中途退出未看完的档下次重进从开头重播）。
   */
  const legacyProgress =
    explored.length > 0 ||
    chests.length > 0 ||
    cleared.length > 0 ||
    keyDrop !== null ||
    westDoor ||
    eastDoor ||
    westBridge ||
    eastBridge ||
    bool(raw.northOpen) ||
    bool(raw.completed) ||
    hasKey;
  const openingSeen = typeof raw.openingSeen === 'boolean' ? raw.openingSeen : legacyProgress;
  /**
   * 解谜引导（2026-12-25）：已有 `guidesSeen` 字段按白名单规整；旧档（没有该字段）
   * 按已有进度推断已走过的段，避免读旧档时把已完成的步骤再播一遍。
   */
  const guidesSeen: CiningGuideId[] = Array.isArray(raw.guidesSeen)
    ? sanitizeGuideIds(raw.guidesSeen)
    : legacyCiningGuideIds({
        explored: explored.length > 0,
        westDoor,
        eastDoor,
        westBridge,
        eastBridge,
        northOpen,
        completed,
        hasKey,
        aligned: areCiningLionsAligned(lions),
      });
  return {
    openingSeen,
    westDoor,
    eastDoor,
    westBridge,
    eastBridge,
    northOpen,
    completed,
    hasKey,
    lions,
    cleared,
    flowerRespawnMs,
    keyDrop,
    explored,
    guidesSeen,
    chests,
  };
}

// ------------------------------------------------------------------ 周目读写（唯一真值）

/** 周目里的慈宁宫快照；旧档没有这个字段时返回一份默认快照（不写回）。 */
export function readCiningSnapshot(run: RunStateV1): CiningSnapshotV1 {
  return sanitizeCiningSnapshot(run.cining);
}

/** 场景要的可变工作副本（`chests` 由 `FieldBag` 单独管，不进场景状态）。 */
export function readCiningState(run: RunStateV1): CiningState {
  const snapshot = readCiningSnapshot(run);
  return {
    openingSeen: snapshot.openingSeen,
    westDoor: snapshot.westDoor,
    eastDoor: snapshot.eastDoor,
    westBridge: snapshot.westBridge,
    eastBridge: snapshot.eastBridge,
    northOpen: snapshot.northOpen,
    completed: snapshot.completed,
    hasKey: snapshot.hasKey,
    lions: [...snapshot.lions],
    cleared: [...snapshot.cleared],
    flowerRespawnMs: snapshot.flowerRespawnMs,
    keyDrop: snapshot.keyDrop === null ? null : { ...snapshot.keyDrop },
    explored: [...snapshot.explored],
    guidesSeen: [...snapshot.guidesSeen],
  };
}

function snapshotOf(state: CiningState, chests: readonly string[]): CiningSnapshotV1 {
  return sanitizeCiningSnapshot({
    openingSeen: state.openingSeen,
    westDoor: state.westDoor,
    eastDoor: state.eastDoor,
    westBridge: state.westBridge,
    eastBridge: state.eastBridge,
    northOpen: state.northOpen,
    completed: state.completed,
    hasKey: state.hasKey,
    lions: state.lions,
    cleared: state.cleared,
    flowerRespawnMs: state.flowerRespawnMs,
    keyDrop: state.keyDrop,
    explored: state.explored,
    guidesSeen: state.guidesSeen,
    chests,
  });
}

/** 写入一份完整快照（开箱记录保持不变）。 */
export function writeCiningState(run: RunStateV1, state: CiningState): RunStateV1 {
  const chests = readCiningSnapshot(run).chests;
  return { ...run, cining: snapshotOf(state, chests) };
}

// ------------------------------------------------------------------ 宝箱（C5）

export function openedCiningChests(run: RunStateV1): ReadonlySet<string> {
  return new Set(readCiningSnapshot(run).chests);
}

export function ciningChestOpened(run: RunStateV1, id: string): boolean {
  return readCiningSnapshot(run).chests.includes(id);
}

export function withCiningChestOpened(run: RunStateV1, id: string): RunStateV1 {
  const snapshot = readCiningSnapshot(run);
  if (!CINING_CHEST_ID_PATTERN.test(id) || snapshot.chests.includes(id)) return run;
  return { ...run, cining: { ...snapshot, chests: [...snapshot.chests, id] } };
}

// ------------------------------------------------------------------ 战斗往返 carry（C2/C3）

/**
 * 进战斗时交给战斗场景、返场时**原样带回**的周目快照。
 *
 * 战斗不解读它（`CiningCarry` 在战斗侧是 `Record<string, unknown>`），只负责透传；
 * C2 返场后 `FieldBag.adoptCiningCarry()` 用它整体恢复本区状态（含已开箱集合）。
 * 正式流程里 `avm.run.v1` 本来就有这份快照（进战前 `commitStateNow()` 已写盘），
 * carry 兜底「存储偶发写失败 / 预览只存在于内存样本」两条路，保证打一场回来门不会又关上。
 */
export interface CiningCarry {
  readonly cining: CiningSnapshotV1;
}

/** 用当前周目拼出 carry（深拷贝的白名单快照，之后改 state 不影响它）。 */
export function makeCiningCarry(run: RunStateV1): CiningCarry {
  return { cining: readCiningSnapshot(run) };
}

/** 从 carry 里读回快照；形状不对返回 null（调用方回落到周目里的现有快照）。 */
export function readCiningCarry(value: unknown): CiningSnapshotV1 | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = (value as { cining?: unknown }).cining;
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return sanitizeCiningSnapshot(raw);
}
