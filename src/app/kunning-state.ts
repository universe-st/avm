import {
  areKunningLionsAligned,
  KUNNING_LION_INITIAL,
  KUNNING_LION_TARGET,
  normalizeKunningLions,
} from '../map/core/kunning-puzzle';
import type { RunStateV1 } from '../rpg/run-state';

/**
 * 坤宁宫本区的世界状态（CONTRACT §2）。
 *
 * 设计约束（与慈宁宫 `cining-state.ts` 同口径）：
 * - 唯一真值是周目里的 `RunStateV1.kunning`；场景持有可变工作副本、改完 `FieldBag.saveKunning()`。
 * - 不占用 `run.flags` 的 64 项白名单：宝箱 / 四狮 / 已清巡逻 / 重刷时钟 / 探索记忆都放独立快照。
 * - 旧档没有 `kunning` 字段时回落成默认值，不升 `RUN_VERSION`；`sanitizeKunningSnapshot` 永远返回对象。
 * - 10 秒太监伪装、当前是否伪装、从哪只怪背刺等纯运行时状态不进快照。
 * - 预览模式下 `FieldBag` 只改内存样本，这个模块本身不碰 localStorage。
 * - 四狮初始/正解/转动/对齐的唯一真值在 `src/map/core/kunning-puzzle.ts`。
 * - 四狮规则迁移看 `puzzleRuleVersion`（`KUNNING_PUZZLE_RULE_VERSION = 2`），不升存档 schema 大版本：
 *   旧档（无 `puzzleRuleVersion` 或 ≠2）未过 Boss 一律重置为新四狮初值（不截前 4 项），已过 Boss 强制正解；
 *   v2 新档读档保留玩家拨到一半的狮朝向。
 */

/** 四狮谜题规则版本：2 = 相向入池正解 `[2,2,0,0]`、初值 `[1,0,3,2]`（1 / 缺失 = 旧四狮或更早六狮规则）。 */
export const KUNNING_PUZZLE_RULE_VERSION = 2;

/** 四狮数组顺序 = northWest, northEast, southEast, southWest（与 `KUNNING_LION_ORDER` 一致）。 */
export const KUNNING_LIONS_INITIAL = KUNNING_LION_INITIAL;
export const KUNNING_LIONS_SOLUTION = KUNNING_LION_TARGET;

/** 被清除的普通巡逻 30 秒后重刷（与掌花太监同源倒计时，只在世界推进时扣）。 */
export const KUNNING_RESPAWN_MS = 30_000;

/** 22 个宝箱的稳定 id（`PLAN-KUNNING-PALACE.md` §1）；不在表里的 id 不写进周目。 */
export const KUNNING_CHEST_ID_PATTERN = /^ch01\.kunning\.(0[1-9]|1[0-9]|2[0-2])$/;

const TILE_KEY_PATTERN = /^-?\d+,-?\d+$/;
const CLEARED_ID_PATTERN = /^[A-Za-z0-9._-]+$/;
/** 合法废稿 id：`draft.1`..`draft.5`（1-based，与 `KUNNING_PAPER_PILES` / 地图导出一致，旧档 `draft.1..3` 天然保留）。 */
const DRAFT_IDS = ['draft.1', 'draft.2', 'draft.3', 'draft.4', 'draft.5'] as const;
const MAX_EXPLORED = 4096;
const MAX_TILE_KEY = 16;
const MAX_CLEARED = 64;
const MAX_ID = 40;
const MAX_CHESTS = 32;

/** 场景/战斗共用的可变状态。 */
export interface KunningState {
  /** 1-A 初抵南夹道（首访自动播）。 */
  openingSeen: boolean;
  /** 3-A 西墙偷听。 */
  eavesdropSeen: boolean;
  /** 3-C 取得手谕引泉图样（石狮可转前置）。 */
  edictClue: boolean;
  /** 已读废稿 id（合法 `draft.1`..`draft.5`，1-based 去重，兼容旧档 `draft.1..3`）。 */
  draftsRead: string[];
  /** 4-A 带线索回泉池的说明。 */
  lionIntroSeen: boolean;
  /** 2-B 心防受阻首次演出。 */
  barrierSeen: boolean;
  /** 四狮当前朝向，顺序 northWest, northEast, southEast, southWest，值 0 北 1 东 2 南 3 西。 */
  lions: number[];
  /**
   * 4-B 水成 / 心防破演出已进入结算（已播过）。
   * 防止读档 / 回标题后在任意位置重播 4-B 并强拉 Boss；`bossDefeated || jiangfeiForm || completed`
   * 时归一强制为 true。
   */
  fountainSolvedSeen: boolean;
  /** 四狮规则版本（当前 `KUNNING_PUZZLE_RULE_VERSION = 2`），用于旧档朝向作废迁移。 */
  puzzleRuleVersion: number;
  /** 养心殿偏门突围战撤退后 2-A 已播。 */
  breakoutSeen: boolean;
  /** 1-C 首次盘问已完成（再次太监伪装靠近仍旧触发突围战）。 */
  gateInterrogated: boolean;
  /** 蒋妃 HP 0 胜利（= 已可变身）。 */
  bossDefeated: boolean;
  /** 稳态蒋妃形态；`jiangfeiForm=true` 时 `bossDefeated` 也视为 true（sanitize 保证）。 */
  jiangfeiForm: boolean;
  /** 6-A 过门禁完成。 */
  completed: boolean;
  /** 5-C 演出已播（bossDefeated 返回时若未播则播）。 */
  hasWitnessedTransformation: boolean;
  /** 已清除巡逻 id。 */
  cleared: string[];
  /** 被清除巡逻的重刷剩余毫秒（30000 起，0..30000），只在世界推进时扣。 */
  respawnMs: Record<string, number>;
  /** 已探索格键（`"列,行"`）。 */
  explored: string[];
}

/** 持久化快照：`KunningState` + 开箱记录（不进 `run.flags`）。 */
export interface KunningSnapshotV1 extends KunningState {
  /** 已领取的宝箱稳定 id（`ch01.kunning.01`…`22`）。 */
  chests: string[];
}

/** 新周目的坤宁宫初始状态（`puzzleRuleVersion: 2`、`fountainSolvedSeen: false`）。**每次调用返回新对象**。 */
export function createInitialKunningState(): KunningState {
  return {
    openingSeen: false,
    eavesdropSeen: false,
    edictClue: false,
    draftsRead: [],
    lionIntroSeen: false,
    barrierSeen: false,
    lions: [...KUNNING_LIONS_INITIAL],
    fountainSolvedSeen: false,
    puzzleRuleVersion: KUNNING_PUZZLE_RULE_VERSION,
    breakoutSeen: false,
    gateInterrogated: false,
    bossDefeated: false,
    jiangfeiForm: false,
    completed: false,
    hasWitnessedTransformation: false,
    cleared: [],
    respawnMs: {},
    explored: [],
  };
}

/** 新周目的坤宁宫状态（`createInitialKunningState()` 的既有别名，保持调用兼容）。 */
export function newKunningState(): KunningState {
  return createInitialKunningState();
}

export function newKunningSnapshot(): KunningSnapshotV1 {
  return { ...createInitialKunningState(), chests: [] };
}

// ------------------------------------------------------------------ 坐标 / 格键

/** 与雾记忆共用的格键格式：`"列,行"`（零基）。 */
export function kunningTileKey(col: number, row: number): string {
  return `${Math.floor(col)},${Math.floor(row)}`;
}

export function parseKunningTileKey(key: string): { readonly col: number; readonly row: number } | null {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_TILE_KEY) return null;
  if (!TILE_KEY_PATTERN.test(key)) return null;
  const [colText, rowText] = key.split(',');
  const col = Number(colText);
  const row = Number(rowText);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return null;
  return { col, row };
}

/** 把 Set 写回状态（场景的雾记忆是 Set，持久化要数组）。 */
export function setKunningExplored(state: KunningState, explored: Iterable<string>): KunningState {
  state.explored = sanitizeExplored([...explored]);
  return state;
}

// ------------------------------------------------------------------ 规整（白名单）

function bool(value: unknown): boolean {
  return value === true;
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

function sanitizeDrafts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const received = new Set<string>();
  for (const raw of value) {
    if (typeof raw === 'string' && (DRAFT_IDS as readonly string[]).includes(raw)) received.add(raw);
  }
  return DRAFT_IDS.filter((id) => received.has(id));
}

function sanitizeExplored(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_EXPLORED) break;
    if (typeof raw !== 'string' || raw.length > MAX_TILE_KEY) continue;
    if (!TILE_KEY_PATTERN.test(raw) || seen.has(raw)) continue;
    if (parseKunningTileKey(raw) === null) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

/**
 * 重刷时钟只保留「已清除巡逻」的条目，值夹在 0..30000。
 *
 * 旧档已清除但缺字段/非法（负数/NaN/非数字）→ 从 30 秒起算（不至于读档后永远不回来）；
 * 未清除的 id 不管脏数据写了什么，一律丢弃；>30000 夹回 30000；0 保留（下一拍重刷）。
 */
function sanitizeRespawnMs(value: unknown, cleared: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (cleared.length === 0) return out;
  const raw =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  for (const id of cleared.slice(0, MAX_CLEARED)) {
    const entry = raw[id];
    const remaining =
      typeof entry === 'number' && Number.isFinite(entry) && entry >= 0
        ? Math.min(KUNNING_RESPAWN_MS, Math.floor(entry))
        : KUNNING_RESPAWN_MS;
    out[id] = remaining;
  }
  return out;
}

/**
 * 把不可信数据（旧档 / 手工改过的 JSON）规整成完整快照。**永远返回一个对象**。
 *
 * 异常恢复与迁移不变量：
 * - `puzzleRuleVersion !== 2`（0.1.127 六狮旧档或 0.1.128–0.1.131 旧四狮档）：
 *   - 若 `bossDefeated || jiangfeiForm || completed` 为真 → `lions = [...KUNNING_LION_TARGET]`、`fountainSolvedSeen = true`；
 *   - 否则 → `lions = [...KUNNING_LION_INITIAL]`（不截旧 6 狮前 4 项！）、`fountainSolvedSeen = false`；
 *   - 归一后 `puzzleRuleVersion = KUNNING_PUZZLE_RULE_VERSION`。
 * - `puzzleRuleVersion === 2`（新格式读档）：未过 Boss 时 `lions` 按 `normalizeKunningLions` 规整到 4 个 0..3，
 *   **保留玩家拨到一半的进度、绝不重置初值**；`fountainSolvedSeen` 在 `bossDefeated || jiangfeiForm || completed`
 *   时强制 true，否则读布尔原值。已过 Boss 时 `lions` 保持正解，保证内门常开。
 * - `jiangfeiForm=true` ⇒ `bossDefeated=true`；
 * - `completed=true` ⇒ `bossDefeated=true` 且 `jiangfeiForm=true`（6-A 只能在蒋妃形态下通过）；
 * - `edictClue` 保留原值，不强制与四狮对齐绑定（`edictClue=false` 但四狮对齐也不自动补发线索）；
 * - `cleared` 白名单 ≤64、`explored` 校验 ≤4096、`chests` 白名单 ≤32、`draftsRead` 仅 `draft.1..draft.5` 去重；
 * - `respawnMs` 只留已清除 id、0..30000，缺失/非法按 30000 起算。
 */
export function sanitizeKunningSnapshot(value: unknown): KunningSnapshotV1 {
  const fresh = newKunningSnapshot();
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const raw = value as Record<string, unknown>;

  const openingSeen = bool(raw.openingSeen);
  const eavesdropSeen = bool(raw.eavesdropSeen);
  const edictClue = bool(raw.edictClue);
  const draftsRead = sanitizeDrafts(raw.draftsRead);
  const lionIntroSeen = bool(raw.lionIntroSeen);
  const barrierSeen = bool(raw.barrierSeen);
  const breakoutSeen = bool(raw.breakoutSeen);
  const gateInterrogated = bool(raw.gateInterrogated);
  let bossDefeated = bool(raw.bossDefeated);
  let jiangfeiForm = bool(raw.jiangfeiForm);
  const completed = bool(raw.completed);
  if (jiangfeiForm) bossDefeated = true;
  if (completed) {
    bossDefeated = true;
    jiangfeiForm = true;
  }
  const postBoss = bossDefeated || jiangfeiForm || completed;
  const isCurrentRule = raw.puzzleRuleVersion === KUNNING_PUZZLE_RULE_VERSION;
  let lions: number[];
  let fountainSolvedSeen: boolean;
  if (isCurrentRule) {
    lions = postBoss
      ? [...KUNNING_LION_TARGET]
      : normalizeKunningLions(Array.isArray(raw.lions) ? (raw.lions as number[]) : undefined);
    fountainSolvedSeen = postBoss ? true : bool(raw.fountainSolvedSeen);
  } else if (postBoss) {
    lions = [...KUNNING_LION_TARGET];
    fountainSolvedSeen = true;
  } else {
    lions = [...KUNNING_LION_INITIAL];
    fountainSolvedSeen = false;
  }
  const hasWitnessedTransformation = bool(raw.hasWitnessedTransformation);
  const cleared = sanitizeIds(raw.cleared, MAX_CLEARED, CLEARED_ID_PATTERN);
  const respawnMs = sanitizeRespawnMs(raw.respawnMs, cleared);
  const explored = sanitizeExplored(raw.explored);
  const chests = sanitizeIds(raw.chests, MAX_CHESTS, KUNNING_CHEST_ID_PATTERN);

  return {
    openingSeen,
    eavesdropSeen,
    edictClue,
    draftsRead,
    lionIntroSeen,
    barrierSeen,
    lions,
    fountainSolvedSeen,
    puzzleRuleVersion: KUNNING_PUZZLE_RULE_VERSION,
    breakoutSeen,
    gateInterrogated,
    bossDefeated,
    jiangfeiForm,
    completed,
    hasWitnessedTransformation,
    cleared,
    respawnMs,
    explored,
    chests,
  };
}

// ------------------------------------------------------------------ 周目读写（唯一真值）

/** 周目里的坤宁宫快照；旧档没有这个字段时返回一份默认快照（不写回）。 */
export function readKunningSnapshot(run: RunStateV1): KunningSnapshotV1 {
  return sanitizeKunningSnapshot(run.kunning);
}

/** 场景要的可变工作副本（`chests` 由 `FieldBag` 单独管，不进场景状态）。 */
export function readKunningState(run: RunStateV1): KunningState {
  const snapshot = readKunningSnapshot(run);
  return {
    openingSeen: snapshot.openingSeen,
    eavesdropSeen: snapshot.eavesdropSeen,
    edictClue: snapshot.edictClue,
    draftsRead: [...snapshot.draftsRead],
    lionIntroSeen: snapshot.lionIntroSeen,
    barrierSeen: snapshot.barrierSeen,
    lions: [...snapshot.lions],
    fountainSolvedSeen: snapshot.fountainSolvedSeen,
    puzzleRuleVersion: snapshot.puzzleRuleVersion,
    breakoutSeen: snapshot.breakoutSeen,
    gateInterrogated: snapshot.gateInterrogated,
    bossDefeated: snapshot.bossDefeated,
    jiangfeiForm: snapshot.jiangfeiForm,
    completed: snapshot.completed,
    hasWitnessedTransformation: snapshot.hasWitnessedTransformation,
    cleared: [...snapshot.cleared],
    respawnMs: { ...snapshot.respawnMs },
    explored: [...snapshot.explored],
  };
}

function snapshotOf(state: KunningState, chests: readonly string[]): KunningSnapshotV1 {
  const postBoss = state.bossDefeated === true || state.jiangfeiForm === true || state.completed === true;
  // 传入的 state 是当前工作副本：写入时强制标记为当前规则版本，绝不因缺版本号把玩家拨到一半的狮重置。
  return sanitizeKunningSnapshot({
    ...state,
    chests,
    puzzleRuleVersion: KUNNING_PUZZLE_RULE_VERSION,
    fountainSolvedSeen: postBoss ? true : state.fountainSolvedSeen === true,
  });
}

/** 写入一份完整快照（开箱记录保持不变）。 */
export function writeKunningState(run: RunStateV1, state: KunningState): RunStateV1 {
  const chests = readKunningSnapshot(run).chests;
  return { ...run, kunning: snapshotOf(state, chests) };
}

// ------------------------------------------------------------------ 宝箱

export function openedKunningChests(run: RunStateV1): ReadonlySet<string> {
  return new Set(readKunningSnapshot(run).chests);
}

export function kunningChestOpened(run: RunStateV1, id: string): boolean {
  return readKunningSnapshot(run).chests.includes(id);
}

export function withKunningChestOpened(run: RunStateV1, id: string): RunStateV1 {
  const snapshot = readKunningSnapshot(run);
  if (!KUNNING_CHEST_ID_PATTERN.test(id) || snapshot.chests.includes(id)) return run;
  return { ...run, kunning: { ...snapshot, chests: [...snapshot.chests, id] } };
}

// ------------------------------------------------------------------ 战斗往返 carry

/**
 * 进战斗时交给战斗场景、返场时原样带回的周目快照。
 * 形状 `{ kunning: KunningSnapshotV1 }`；战斗侧只透传，`FieldBag.adoptKunningCarry()` 恢复。
 */
export interface KunningCarry {
  readonly kunning: KunningSnapshotV1;
}

/** 用当前周目拼出 carry（深拷贝的白名单快照，之后改 state 不影响它）。 */
export function makeKunningCarry(run: RunStateV1): KunningCarry {
  return { kunning: readKunningSnapshot(run) };
}

/** 从 carry 里读回快照；形状不对返回 null（调用方回落到周目里的现有快照）。 */
export function readKunningCarry(value: unknown): KunningSnapshotV1 | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = (value as { kunning?: unknown }).kunning;
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return sanitizeKunningSnapshot(raw);
}

// ------------------------------------------------------------------ reducer：巡逻清除与重刷

function isValidPatrolId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= MAX_ID && CLEARED_ID_PATTERN.test(id);
}

/**
 * 清除一只巡逻：写入 `cleared`（去重）并把它的重刷剩余时间置为 30000。
 *
 * 就地更新并返回同一个 `state` 引用（也允许 `state = clearKunningPatrol(state, id)`）。
 * `now` 目前不参与计算（保留给场景的时钟注入/调试），重刷只认世界推进的 `dtMs`。
 */
export function clearKunningPatrol(state: KunningState, id: string, now?: number): KunningState {
  void now;
  if (!isValidPatrolId(id)) return state;
  if (!Array.isArray(state.cleared)) state.cleared = [];
  if (!state.cleared.includes(id)) state.cleared.push(id);
  if (state.cleared.length > MAX_CLEARED) state.cleared.length = MAX_CLEARED;
  if (state.respawnMs === null || typeof state.respawnMs !== 'object') state.respawnMs = {};
  state.respawnMs[id] = KUNNING_RESPAWN_MS;
  return state;
}

export interface KunningRespawnTick {
  /** 就地更新后的同一个 state 引用。 */
  readonly state: KunningState;
  /** 本次计时归零、已从 `cleared` 移除并应回场重建的巡逻 id（按原顺序）。 */
  readonly respawned: readonly string[];
}

/**
 * 推进所有被清除巡逻的重刷倒计时（只在世界推进段调用，对话/菜单冻结时不扣）。
 *
 * - 就地更新 `state.cleared` / `state.respawnMs` 并返回 `{ state, respawned }`；
 * - 某个 id 剩余时间归零（`<= 0`）→ 从 `cleared` 移除、删除 `respawnMs[id]`，id 进入 `respawned`；
 * - `dtMs <= 0` / 非有限数 → 不推进，原样返回；
 * - 已清除但缺时钟的 id 按 30000 起算（旧档容错）；未在 `cleared` 里的陈旧时钟会被清掉。
 */
export function tickKunningRespawns(state: KunningState, dtMs: number): KunningRespawnTick {
  const respawned: string[] = [];
  if (!Number.isFinite(dtMs) || dtMs <= 0) return { state, respawned };
  if (!Array.isArray(state.cleared)) state.cleared = [];
  if (state.respawnMs === null || typeof state.respawnMs !== 'object') state.respawnMs = {};

  const remaining: string[] = [];
  for (const id of state.cleared) {
    if (remaining.includes(id)) continue;
    const current =
      typeof state.respawnMs[id] === 'number' && Number.isFinite(state.respawnMs[id])
        ? Math.max(0, state.respawnMs[id]!)
        : KUNNING_RESPAWN_MS;
    const next = current - dtMs;
    if (next <= 0) {
      delete state.respawnMs[id];
      respawned.push(id);
    } else {
      state.respawnMs[id] = next;
      remaining.push(id);
    }
  }
  state.cleared = remaining;
  const clearedSet = new Set(state.cleared);
  for (const key of Object.keys(state.respawnMs)) {
    if (!clearedSet.has(key)) delete state.respawnMs[key];
  }
  return { state, respawned };
}

// ------------------------------------------------------------------ 房间通行派生

export interface KunningRoomState {
  /** 正殿内门：四狮全对齐后开放（永久定住）。 */
  readonly innerOpen: boolean;
  /** 养心殿偏门：6-A 过门禁完成后开放。 */
  readonly yangxinOpen: boolean;
}

/** 直接喂给 `kunningRoom({ innerOpen, yangxinOpen })` 的派生结果。 */
export function kunningRoomState(state: {
  readonly lions: number[];
  readonly completed?: boolean;
}): KunningRoomState {
  return {
    innerOpen: areKunningLionsAligned(state.lions),
    yangxinOpen: state.completed === true,
  };
}
