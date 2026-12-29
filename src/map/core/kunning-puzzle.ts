import { kunningObjectiveFor } from '../../story/kunning-text';

/**
 * 坤宁宫机关纯逻辑（无 Phaser、无存档、无场景）。
 *
 * 口径（`PLAN-KUNNING-PALACE.md` §2、CONTRACT §0/§2）：
 * - 方向编号：0 北 / 1 东 / 2 南 / 3 西；每次交互顺时针 +1（90°）。
 * - 六狮数组顺序固定：upperLeft, upperRight, middleLeft, middleRight, lowerLeft, lowerRight。
 * - 初始朝向 `[1,2,0,3,2,0]`，正解 `[0,0,3,1,1,3]`，每尊按 `[3,2,3,2,3,3]` 次必对。
 * - 必须先拿到爱心手谕（`edictClue=true`）才能转动石狮；全部对齐后立即永久定住
 *   （`rotateKunningLion` 已解后拒绝），`doorOpen` 由 `areKunningLionsAligned(lions)` 派生。
 *
 * 阶段映射（`kunningPuzzleStage`，按先决条件顺序判定，测试逐条钉死）：
 * 1. `completed` → `done`
 * 2. `jiangfeiForm`（无论 `bossDefeated` 是否显式给出）→ `gate`
 * 3. `bossDefeated`（已战胜、尚未完成变身）→ `form`
 * 4. 未偷听 → `findClue`
 * 5. 已偷听未得手谕 → `edict`
 * 6. 得手谕未对齐（含未看 4-A）→ `fountain`
 * 7. 六狮全对齐 → `barrierSeen ? 'boss' : 'barrier'`
 *    （看过 2-B 心防受阻 → 去正殿迎战蒋妃 `boss`；还没看过 → 先到正殿内门破心防 `barrier`）
 */

/* ------------------------------------------------------------------ *
 * 方向与六狮正解
 * ------------------------------------------------------------------ */

export const KUNNING_DIRECTION_NAMES = ['north', 'east', 'south', 'west'] as const;
export type KunningDirectionName = (typeof KUNNING_DIRECTION_NAMES)[number];

/** 朝向编号：0 北 / 1 东 / 2 南 / 3 西（顺时针递增）。 */
export type KunningDirection = 0 | 1 | 2 | 3;

/** 六狮数组顺序：上左 → 上右 → 中左 → 中右 → 下左 → 下右。 */
export const KUNNING_LION_ORDER = [
  'upperLeft',
  'upperRight',
  'middleLeft',
  'middleRight',
  'lowerLeft',
  'lowerRight',
] as const;
export type KunningLionName = (typeof KUNNING_LION_ORDER)[number];

export const KUNNING_LION_COUNT = 6;

/** 初始朝向（错乱）：[东,南,北,西,南,北]。 */
export const KUNNING_LION_INITIAL: readonly number[] = [1, 2, 0, 3, 2, 0];

/** 正解朝向：上排北、中排西/东、下排东/西（对喷成心）。 */
export const KUNNING_LION_TARGET: readonly number[] = [0, 0, 3, 1, 1, 3];

/** 从初始起各尊需要按下的次数：3 / 2 / 3 / 2 / 3 / 3。 */
export const KUNNING_LION_PRESSES: readonly number[] = [3, 2, 3, 2, 3, 3];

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

/** 六尊各自是否对上正解。 */
export function kunningLionAlignedFlags(lions: readonly number[]): readonly boolean[] {
  return KUNNING_LION_ORDER.map((_, index) => isKunningLionAligned(lions, index));
}

/** 已对上的尊数（0..6），给 HUD/调试读数与逐尊反馈用。 */
export function kunningLionAlignedCount(lions: readonly number[]): number {
  return kunningLionAlignedFlags(lions).filter(Boolean).length;
}

/** 六尊全部对上 = 水心成形、心防破、朱门开（派生，不写存档字段）。 */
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
  /** 本次调用后六尊的朝向数组（对象入参时为 state.lions 本身，已就地更新）。 */
  readonly lions: readonly number[];
  /** **这一尊**转动后是否对上正解（失败/非法时为当前是否已对齐）。 */
  readonly aligned: boolean;
  /** 六尊是否全部对齐。 */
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

/** 拷贝并规整成恰好 6 个 0..3。 */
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
 * 未拿到爱心手谕（`edictClue !== true`）或六狮已全部对齐时，不能转动任何一尊。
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
 * - 六狮已全对齐 → `ok:false, reason:'lions-locked'`（对齐后永久定住，门不会误触关上）；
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
 * 顶部目标该指哪一步（纯函数，文案在 `src/story/kunning-text.ts`；映射见文件头注释）。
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

/** 当前阶段的 HUD 目标行文案（唯一真值在 `KUNNING_OBJECTIVES`）。 */
export function kunningAutoObjective(state: KunningPuzzleState): string {
  return kunningObjectiveFor(kunningPuzzleStage(state));
}
