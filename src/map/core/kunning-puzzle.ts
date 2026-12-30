import {
  KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
  kunningGuidePlan,
} from './kunning-guide-plan';

/**
 * 坤宁宫机关纯逻辑（无 Phaser、无存档、无场景）。
 *
 * 口径（「四狮相向引水入池」版，取代旧「四狮全朝外背离莲池喷水」）：
 * - 方向编号：0 北 / 1 东 / 2 南 / 3 西；每次交互顺时针 +1（90°）。
 * - 四狮数组顺序固定：`northWest, northEast, southEast, southWest`（御桥四角石狮）：
 *   NW `[29,37]`、NE `[35,37]`、SE `[35,51]`、SW `[29,51]`。
 * - 正解为四狮相向朝两方竖莲池喷水入池：`KUNNING_LION_TARGET = [2, 2, 0, 0]`
 *   （NW 朝南 2、NE 朝南 2、SE 朝北 0、SW 朝北 0；col 29 落左池 cols 27–30、col 35 落右池 cols 34–37）。
 * - 初始朝向 `KUNNING_LION_INITIAL = [1, 0, 3, 2]`（东、北、西、南，初值四狮无一正解），
 *   从初值到正解的顺时针按压次数 `KUNNING_LION_PRESSES = [1, 2, 1, 2]`（共 6 次）。
 * - 线索图为手谕背面「两方竖莲池夹一座御桥 + 四个朱圈在池正上/正下方 + 圈旁朱线箭头指向四方」，
 *   文案统一说「朱线箭头」（北圈箭头向下位于靠池一侧，与南圈箭头向上相对）。
 * - 必须先拿到手谕引泉图样（`edictClue=true`）才能转动石狮；全部对齐后立即永久定住
 *   （`rotateKunningLion` 已解后拒绝），`doorOpen` 由 `areKunningLionsAligned(lions)` 派生。
 *
 * 阶段映射（`kunningPuzzleStage` 为兼容保留的 8 段粗粒度枚举，按先决条件顺序判定）：
 * 1. `completed` → `done`
 * 2. `jiangfeiForm`（无论 `bossDefeated` 是否显式给出）→ `gate`
 * 3. `bossDefeated`（已战胜、尚未完成变身）→ `form`
 * 4. 未偷听 → `findClue`
 * 5. 已偷听未得手谕 → `edict`
 * 6. 得手谕未对齐（含未看 4-A）→ `fountain`
 * 7. 四狮全对齐 → `barrierSeen ? 'boss' : 'barrier'`
 *
 * 正式 HUD 目标、任务列表与追踪箭头请统一使用 `./kunning-guide-plan.ts` 的 `kunningGuidePlan()`；
 * `kunningAutoObjective()` 直接委托 `kunningGuidePlan().objective`，保证单一真值。
 */

/* ------------------------------------------------------------------ *
 * 方向与四狮正解
 * ------------------------------------------------------------------ */

export const KUNNING_DIRECTION_NAMES = ['north', 'east', 'south', 'west'] as const;
export type KunningDirectionName = (typeof KUNNING_DIRECTION_NAMES)[number];

/** 朝向编号：0 北 / 1 东 / 2 南 / 3 西（顺时针递增）。 */
export type KunningDirection = 0 | 1 | 2 | 3;

/** 四狮数组顺序：西北（桥头北西）→ 东北（桥头北东）→ 东南（桥头南东）→ 西南（桥头南西）。 */
export const KUNNING_LION_ORDER = [
  'northWest',
  'northEast',
  'southEast',
  'southWest',
] as const;
export type KunningLionName = (typeof KUNNING_LION_ORDER)[number];

export const KUNNING_LION_COUNT = 4;

/** 初始朝向（东、北、西、南，错乱且 0 尊已对齐）：[1, 0, 3, 2]。 */
export const KUNNING_LION_INITIAL: readonly number[] = [1, 0, 3, 2];

/** 正解朝向：四狮相向朝两方莲池喷水入池——NW 南(2)、NE 南(2)、SE 北(0)、SW 北(0)。 */
export const KUNNING_LION_TARGET: readonly number[] = [2, 2, 0, 0];

/** 从初始起各尊顺时针按下次数：1 / 2 / 1 / 2（共 6 次）。 */
export const KUNNING_LION_PRESSES: readonly number[] = [1, 2, 1, 2];

/** 规范化任意整数到 0..3；非法输入按 0 处理，避免把 NaN 写进存档。 */
export function normalizeKunningDirection(value: number): KunningDirection {
  if (!Number.isFinite(value)) return 0;
  const wrapped = ((Math.trunc(value) % 4) + 4) % 4;
  return wrapped as KunningDirection;
}

/** 朝向编号 → 英文方位名（调试/测试用）。 */
export function kunningDirectionName(value: number): KunningDirectionName {
  return KUNNING_DIRECTION_NAMES[normalizeKunningDirection(value)] ?? 'north';
}

/** 顺时针转 90°。 */
export function rotateKunningDirection(value: number): KunningDirection {
  return normalizeKunningDirection(normalizeKunningDirection(value) + 1);
}

/** 取某尊石狮的朝向；数组缺项时回落到初始值。 */
export function kunningLionDirection(lions: readonly number[], index: number): KunningDirection {
  const list = Array.isArray(lions) ? lions : KUNNING_LION_INITIAL;
  const raw = list[index] ?? KUNNING_LION_INITIAL[index] ?? 0;
  return normalizeKunningDirection(raw);
}

/** 某一尊是否已经对准正解。 */
export function isKunningLionAligned(lions: readonly number[], index: number): boolean {
  return kunningLionDirection(lions, index) === KUNNING_LION_TARGET[index];
}

/** 四尊各自是否对上正解。 */
export function kunningLionAlignedFlags(lions: readonly number[]): readonly boolean[] {
  return KUNNING_LION_ORDER.map((_, index) => isKunningLionAligned(lions, index));
}

/** 已对上的尊数（0..4），给 HUD/调试读数与逐尊反馈用。 */
export function kunningLionAlignedCount(lions: readonly number[]): number {
  return kunningLionAlignedFlags(lions).filter(Boolean).length;
}

/** 四尊全部对上 = 四狮相向喷水入两方莲池、水脉贯通、心防破（派生，不写存档字段）。 */
export function areKunningLionsAligned(lions: readonly number[]): boolean {
  return kunningLionAlignedCount(lions) === KUNNING_LION_COUNT;
}

/* ------------------------------------------------------------------ *
 * 状态子集与 reducer
 * ------------------------------------------------------------------ */

/**
 * 机关逻辑关心的 `KunningState` 子集（结构类型，`KunningState` 可直接传入）。
 * 字段都可选：纯单测只写关心的几个字段也能构造。
 */
export interface KunningPuzzleState {
  eavesdropSeen?: boolean;
  edictClue?: boolean;
  /** 仅作只读信息（阶段判定不区分是否看过 4-A，得手谕未对齐统一回泉池）。 */
  lionIntroSeen?: boolean;
  barrierSeen?: boolean;
  /** 养心殿偏门突围战撤退后 2-A 已播（引导阶段用；可选避免破坏手搓字面量）。 */
  breakoutSeen?: boolean;
  /** 1-C 偏门首次盘问已完成（引导阶段用；可选避免破坏手搓字面量）。 */
  gateInterrogated?: boolean;
  bossDefeated?: boolean;
  jiangfeiForm?: boolean;
  completed?: boolean;
  lions: number[];
}

export type KunningLionRotateReason =
  | 'rotated'
  | 'invalid-lion'
  | 'no-clue'
  | 'lions-locked';

export interface KunningLionRotateResult {
  readonly ok: boolean;
  readonly reason: KunningLionRotateReason;
  readonly index: number;
  /** 转动前朝向；非法 index 时为 null。 */
  readonly from: KunningDirection | null;
  /** 转动后朝向；失败（未转动）时等于 from（非法 index 为 null）。 */
  readonly to: KunningDirection | null;
  /** 本次调用后四尊的朝向数组（对象入参时为 state.lions 本身，已就地更新）。 */
  readonly lions: readonly number[];
  /** **这一尊**转动后是否对上正解（失败/非法时为当前是否已对齐）。 */
  readonly aligned: boolean;
  /** 四尊是否全部对齐。 */
  readonly solved: boolean;
  /** 朱门/心防是否开启（= solved，由对齐派生，不单独存档）。 */
  readonly doorOpen: boolean;
}

function normalizeLionsInPlace(lions: number[]): void {
  for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
    const raw = lions[index];
    const fallback = KUNNING_LION_INITIAL[index] ?? 0;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      lions[index] = Math.max(0, Math.min(3, Math.floor(raw)));
    } else {
      lions[index] = fallback;
    }
  }
  if (lions.length > KUNNING_LION_COUNT) lions.length = KUNNING_LION_COUNT;
}

/** 拷贝并规整成恰好 4 个 0..3（多余项截断，缺项/非数/非有限数回落初始朝向，过小夹 0、过大夹 3）。 */
export function normalizeKunningLions(lions: readonly number[] | undefined | null): number[] {
  const out: number[] = [];
  for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
    const raw = Array.isArray(lions) ? lions[index] : undefined;
    const fallback = KUNNING_LION_INITIAL[index] ?? 0;
    out.push(
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.max(0, Math.min(3, Math.floor(raw)))
        : fallback,
    );
  }
  return out;
}

/**
 * 未拿到手谕引泉图样（`edictClue !== true`）或四狮已全部对齐时，不能转动任何一尊。
 *
 * 单独导出给交互提示/场景判定用；`rotateKunningLion(state, index)` 也走同一口径。
 */
export function canRotateKunningLion(state: KunningPuzzleState): boolean {
  return state.edictClue === true && !areKunningLionsAligned(state.lions);
}

/**
 * 转动某一尊石狮，顺时针 90°。
 *
 * 入参两种形态都支持：
 * - `KunningPuzzleState`（含 `edictClue` 等）：校验线索前置与锁定，**就地更新** `state.lions`；
 * - 裸 `readonly number[]`：不做线索前置（纯谜题计算），返回新数组，不改原数组。
 *
 * - 非法 index → `ok:false, reason:'invalid-lion'`；
 * - 四狮已全对齐 → `ok:false, reason:'lions-locked'`（对齐后永久定住，门不会误触关上）；
 * - 对象入参但 `edictClue !== true` → `ok:false, reason:'no-clue'`（未得线索转不动）；
 * - 成功时只动 `index` 这一尊，其它已对齐的狮子不会被清空。
 */
export function rotateKunningLion(
  source: KunningPuzzleState | readonly number[],
  index: number,
): KunningLionRotateResult {
  if (!Array.isArray(source)) {
    const state = source as KunningPuzzleState;
    if (!Array.isArray(state.lions)) state.lions = [...KUNNING_LION_INITIAL];
    normalizeLionsInPlace(state.lions);
    const lions = state.lions;
    const solved = areKunningLionsAligned(lions);
    if (!Number.isInteger(index) || index < 0 || index >= KUNNING_LION_COUNT) {
      return {
        ok: false,
        reason: 'invalid-lion',
        index,
        from: null,
        to: null,
        lions,
        aligned: false,
        solved,
        doorOpen: solved,
      };
    }
    const from = kunningLionDirection(lions, index);
    const alignedNow = isKunningLionAligned(lions, index);
    if (solved) {
      return {
        ok: false,
        reason: 'lions-locked',
        index,
        from,
        to: from,
        lions,
        aligned: alignedNow,
        solved: true,
        doorOpen: true,
      };
    }
    if (state.edictClue !== true) {
      return {
        ok: false,
        reason: 'no-clue',
        index,
        from,
        to: from,
        lions,
        aligned: alignedNow,
        solved: false,
        doorOpen: false,
      };
    }
    const to = rotateKunningDirection(from);
    lions[index] = to;
    const aligned = to === KUNNING_LION_TARGET[index];
    const solvedAfter = areKunningLionsAligned(lions);
    return {
      ok: true,
      reason: 'rotated',
      index,
      from,
      to,
      lions,
      aligned,
      solved: solvedAfter,
      doorOpen: solvedAfter,
    };
  }

  const lions = normalizeKunningLions(source);
  const solved = areKunningLionsAligned(lions);
  if (!Number.isInteger(index) || index < 0 || index >= KUNNING_LION_COUNT) {
    return {
      ok: false,
      reason: 'invalid-lion',
      index,
      from: null,
      to: null,
      lions,
      aligned: false,
      solved,
      doorOpen: solved,
    };
  }
  const from = kunningLionDirection(lions, index);
  const alignedNow = isKunningLionAligned(lions, index);
  if (solved) {
    return {
      ok: false,
      reason: 'lions-locked',
      index,
      from,
      to: from,
      lions,
      aligned: alignedNow,
      solved: true,
      doorOpen: true,
    };
  }
  const to = rotateKunningDirection(from);
  lions[index] = to;
  const aligned = to === KUNNING_LION_TARGET[index];
  const solvedAfter = areKunningLionsAligned(lions);
  return {
    ok: true,
    reason: 'rotated',
    index,
    from,
    to,
    lions,
    aligned,
    solved: solvedAfter,
    doorOpen: solvedAfter,
  };
}

export type KunningGateResult =
  | { readonly ok: true; readonly reason: 'completed' | 'already-complete' };

/**
 * 6-A 过门禁完成：只登记 `completed=true`，不切场景、不传送。
 * 重复调用返回 `already-complete`；`completed ⇒ bossDefeated/jiangfeiForm` 的归一在
 * `sanitizeKunningSnapshot()` 里统一保证。
 */
export function completeKunningGate(state: KunningPuzzleState): KunningGateResult {
  if (state.completed === true) return { ok: true, reason: 'already-complete' };
  state.completed = true;
  return { ok: true, reason: 'completed' };
}

/* ------------------------------------------------------------------ *
 * 阶段与 HUD 目标行
 * ------------------------------------------------------------------ */

export type KunningPuzzleStage =
  | 'findClue'
  | 'edict'
  | 'fountain'
  | 'barrier'
  | 'boss'
  | 'form'
  | 'gate'
  | 'done';

/**
 * 旧版 8 段粗粒度阶段枚举（保留导出兼容；映射见文件头注释）。
 * 正式 HUD / 任务列表 / 追踪箭头请使用 `kunningGuidePlan()`（10 分支精确引导），
 * `kunningAutoObjective()` 已改为直接委托 `kunningGuidePlan`。
 */
export function kunningPuzzleStage(state: KunningPuzzleState): KunningPuzzleStage {
  if (state.completed === true) return 'done';
  if (state.jiangfeiForm === true) return 'gate';
  if (state.bossDefeated === true) return 'form';
  if (state.eavesdropSeen !== true) return 'findClue';
  if (state.edictClue !== true) return 'edict';
  if (!areKunningLionsAligned(state.lions)) return 'fountain';
  return state.barrierSeen === true ? 'boss' : 'barrier';
}

/**
 * 当前 HUD 目标行文案：直接委托 `kunningGuidePlan(...).objective`（单一真值）。
 *
 * - `disguised` 可选，默认 `false`（旧调用 `kunningAutoObjective(state)` 与
 *   `kunningGuidePlan({ state, disguised: false, disguiseTile })` 结论一致）；
 * - `disguiseTile` 可选，默认 `KUNNING_GUIDE_DEFAULT_DISGUISE_TILE`（偏门外 `[56,26]` 参考格）。
 */
export function kunningAutoObjective(
  state: KunningPuzzleState,
  disguised = false,
  disguiseTile: readonly [number, number] = KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
): string {
  return kunningGuidePlan({
    state: {
      eavesdropSeen: state.eavesdropSeen === true,
      edictClue: state.edictClue === true,
      aligned: areKunningLionsAligned(state.lions),
      bossDefeated: state.bossDefeated === true,
      jiangfeiForm: state.jiangfeiForm === true,
      completed: state.completed === true,
      breakoutSeen: state.breakoutSeen === true,
      barrierSeen: state.barrierSeen === true,
      gateInterrogated: state.gateInterrogated === true,
    },
    disguised,
    disguiseTile,
  }).objective;
}
