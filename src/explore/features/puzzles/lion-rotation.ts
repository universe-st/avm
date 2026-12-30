/**
 * 通用石狮转向机关（纯逻辑，无 Phaser、无存档、无地图数据）。
 *
 * 地图只需给 `{ count, initial, target, presses? }` 配置：
 * - 方向编号：0 北 / 1 东 / 2 南 / 3 西（顺时针递增）；
 * - `createLionRotation(config)` 返回一个 provider，提供规范化、逐狮朝向、对齐判断、
 *   全解锁定、可选的解锁前置（如「拿到手谕才能转」）与转动结果；
 * - 旧的 `kunning-puzzle.ts` / `cining-puzzle.ts` 只是用各自配置包一层并保留旧导出名。
 */

import type { MapPoint } from '../../../map/types';
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';

/* ------------------------------------------------------------------ *
 * 方向
 * ------------------------------------------------------------------ */

export const LION_DIRECTION_NAMES = ['north', 'east', 'south', 'west'] as const;
export type LionDirectionName = (typeof LION_DIRECTION_NAMES)[number];

/** 朝向编号：0 北 / 1 东 / 2 南 / 3 西（顺时针递增）。 */
export type LionDirection = 0 | 1 | 2 | 3;

/** 规范化任意整数到 0..3；非法输入按 0 处理，避免把 NaN 写进存档。 */
export function normalizeLionDirection(value: number): LionDirection {
  if (!Number.isFinite(value)) return 0;
  const wrapped = ((Math.trunc(value) % 4) + 4) % 4;
  return wrapped as LionDirection;
}

/** 朝向编号 → 英文方位名（调试/测试用）。 */
export function lionDirectionName(value: number): LionDirectionName {
  return LION_DIRECTION_NAMES[normalizeLionDirection(value)] ?? 'north';
}

/** 顺时针转 90°。 */
export function rotateLionDirection(value: number): LionDirection {
  return normalizeLionDirection(normalizeLionDirection(value) + 1);
}

/* ------------------------------------------------------------------ *
 * 配置与 provider
 * ------------------------------------------------------------------ */

export interface LionRotationConfig {
  /** 石狮数量（任意正整数）。 */
  readonly count: number;
  /** 初始朝向（长度至少 count，每项 0..3）。 */
  readonly initial: readonly number[];
  /** 正解朝向（长度至少 count，每项 0..3）。 */
  readonly target: readonly number[];
  /** 从初始起每尊顺时针按下次数；省略时由 initial/target 推导。 */
  readonly presses?: readonly number[];
  /**
   * 读档/脏数据的规整方式：
   * - `'wrap'`（默认）：按模 4 环绕，缺项用初始值补齐；
   * - `'clamp'`：向下取整并夹到 0..3，超出 count 的多余项截断、缺项/坏项回落初始值。
   */
  readonly normalizeMode?: 'wrap' | 'clamp';
}

export interface ResolvedLionRotationConfig {
  readonly count: number;
  readonly initial: readonly number[];
  readonly target: readonly number[];
  readonly presses: readonly number[];
  readonly normalizeMode: 'wrap' | 'clamp';
}

export type LionRotateReason = 'rotated' | 'invalid-lion' | 'lions-locked' | 'no-clue';

export interface LionRotateOutcome {
  readonly ok: boolean;
  readonly reason: LionRotateReason;
  readonly index: number;
  /** 转动前朝向；非法 index 时为 null。 */
  readonly from: LionDirection | null;
  /** 转动后朝向；失败（未转动）时等于 from（非法 index 为 null）。 */
  readonly to: LionDirection | null;
  /** 本次调用后全部石狮的朝向数组（对象入参时就地更新并返回同一个数组）。 */
  readonly lions: readonly number[];
  /** 这一尊转动后是否对上正解（失败/非法时为当前是否已对齐）。 */
  readonly aligned: boolean;
  /** 是否全部对齐。 */
  readonly solved: boolean;
  /** 门/心防是否开启（约定 = solved，由对齐派生）。 */
  readonly doorOpen: boolean;
  readonly wasSolved: boolean;
  /** 本次是否刚好补齐最后一尊（solved 从 false → true）。 */
  readonly justSolved: boolean;
}

export interface LionRotateOptions {
  /** 是否满足解锁前置（例如已取得线索）；默认 true。 */
  readonly unlocked?: boolean;
  /** 为 true 时 `unlocked===false` 返回 `no-clue`（默认 false）。 */
  readonly requireUnlock?: boolean;
}

export interface LionRotationSource {
  lions?: number[];
}

export interface LionRotationProvider {
  readonly config: ResolvedLionRotationConfig;
  readonly count: number;
  readonly initial: readonly number[];
  readonly target: readonly number[];
  readonly presses: readonly number[];
  /** 拷贝并规整成恰好 count 个 0..3（按 normalizeMode）。 */
  normalize(lions: readonly number[] | undefined | null): number[];
  /** 取某尊朝向；数组缺项时回落到初始值。 */
  direction(lions: readonly number[] | undefined | null, index: number): LionDirection;
  isAligned(lions: readonly number[] | undefined | null, index: number): boolean;
  alignedFlags(lions: readonly number[] | undefined | null): readonly boolean[];
  alignedCount(lions: readonly number[] | undefined | null): number;
  allAligned(lions: readonly number[] | undefined | null): boolean;
  canRotate(lions: readonly number[] | undefined | null, unlocked?: boolean): boolean;
  /**
   * 转动某一尊石狮，顺时针 90°。
   *
   * 入参两种形态都支持：
   * - `LionRotationSource`（`{ lions }`）：就地更新 `state.lions`，缺项/坏项先按配置规整；
   * - 裸 `readonly number[]`：返回新数组，不改原数组。
   *
   * 对齐后永久定住（`lions-locked`）；非法 index → `invalid-lion`；
   * `requireUnlock` 且未解锁 → `no-clue`。
   */
  rotate(
    source: LionRotationSource | readonly number[],
    index: number,
    options?: LionRotateOptions,
  ): LionRotateOutcome;
}

function resolveConfig(config: LionRotationConfig): ResolvedLionRotationConfig {
  const count = Math.floor(Number(config.count));
  if (!Number.isFinite(count) || count < 1) {
    throw new Error('lion-rotation: count 必须是正整数');
  }
  const normalizeList = (list: readonly number[] | undefined, name: string): number[] => {
    if (!Array.isArray(list) || list.length < count) {
      throw new Error(`lion-rotation: ${name} 长度必须 >= count (${count})`);
    }
    return Array.from({ length: count }, (_, index) => {
      const value = list[index];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`lion-rotation: ${name}[${index}] 必须是有限数字`);
      }
      return normalizeLionDirection(value);
    });
  };
  const initial = normalizeList(config.initial, 'initial');
  const target = normalizeList(config.target, 'target');
  const presses = Array.isArray(config.presses)
    ? Array.from({ length: count }, (_, index) => {
        const value = config.presses![index];
        if (value === undefined) return (((target[index]! - initial[index]!) % 4) + 4) % 4;
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          throw new Error(`lion-rotation: presses[${index}] 必须是有限数字`);
        }
        return Math.max(0, Math.trunc(value));
      })
    : initial.map((from, index) => (((target[index]! - from) % 4) + 4) % 4);
  return {
    count,
    initial,
    target,
    presses,
    normalizeMode: config.normalizeMode === 'clamp' ? 'clamp' : 'wrap',
  };
}

function normalizeLionsInPlace(lions: number[], config: ResolvedLionRotationConfig): void {
  for (let index = 0; index < config.count; index += 1) {
    const raw = lions[index];
    const fallback = config.initial[index] ?? 0;
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      if (config.normalizeMode === 'clamp') {
        lions[index] = Math.max(0, Math.min(3, Math.floor(raw)));
      } else {
        lions[index] = normalizeLionDirection(raw);
      }
    } else {
      lions[index] = fallback;
    }
  }
  if (config.normalizeMode === 'clamp' && lions.length > config.count) {
    lions.length = config.count;
  }
}

function padLionsInPlace(lions: number[], config: ResolvedLionRotationConfig): void {
  while (lions.length < config.count) {
    lions.push(config.initial[lions.length] ?? 0);
  }
}

/** 创建一个由配置驱动的石狮转向 provider。 */
export function createLionRotation(config: LionRotationConfig): LionRotationProvider {
  const resolved = resolveConfig(config);

  const normalize = (lions: readonly number[] | undefined | null): number[] => {
    if (resolved.normalizeMode === 'clamp') {
      const out: number[] = [];
      for (let index = 0; index < resolved.count; index += 1) {
        const raw = Array.isArray(lions) ? lions[index] : undefined;
        const fallback = resolved.initial[index] ?? 0;
        out.push(
          typeof raw === 'number' && Number.isFinite(raw)
            ? Math.max(0, Math.min(3, Math.floor(raw)))
            : fallback,
        );
      }
      return out;
    }
    const out: number[] = [];
    for (let index = 0; index < resolved.count; index += 1) {
      const raw = Array.isArray(lions) ? lions[index] : undefined;
      const fallback = resolved.initial[index] ?? 0;
      out.push(
        typeof raw === 'number' && Number.isFinite(raw)
          ? normalizeLionDirection(raw)
          : fallback,
      );
    }
    return out;
  };

  const direction = (
    lions: readonly number[] | undefined | null,
    index: number,
  ): LionDirection => {
    const list = Array.isArray(lions) ? lions : resolved.initial;
    const raw = list[index] ?? resolved.initial[index] ?? 0;
    return normalizeLionDirection(raw);
  };

  const isAligned = (lions: readonly number[] | undefined | null, index: number): boolean =>
    direction(lions, index) === resolved.target[index];

  const alignedFlags = (lions: readonly number[] | undefined | null): readonly boolean[] =>
    Array.from({ length: resolved.count }, (_, index) => isAligned(lions, index));

  const alignedCount = (lions: readonly number[] | undefined | null): number =>
    alignedFlags(lions).filter(Boolean).length;

  const allAligned = (lions: readonly number[] | undefined | null): boolean =>
    alignedCount(lions) === resolved.count;

  const canRotate = (
    lions: readonly number[] | undefined | null,
    unlocked = true,
  ): boolean => unlocked && !allAligned(lions);

  const rotate = (
    source: LionRotationSource | readonly number[],
    index: number,
    options: LionRotateOptions = {},
  ): LionRotateOutcome => {
    const isArray = Array.isArray(source);
    const state = isArray ? null : (source as LionRotationSource);
    let lions: number[];
    let invalidCheckedFirst = false;

    if (isArray) {
      lions = normalize(source as readonly number[]);
    } else if (resolved.normalizeMode === 'clamp') {
      // clamp 模式（坤宁宫）：先就地规整/截断，再校验 index。
      if (!Array.isArray(state!.lions)) state!.lions = [...resolved.initial];
      lions = state!.lions;
      normalizeLionsInPlace(lions, resolved);
    } else {
      // wrap 模式（慈宁宫）：非法 index 先返回，不触碰缺失的 state.lions。
      invalidCheckedFirst = true;
      if (!Number.isInteger(index) || index < 0 || index >= resolved.count) {
        return {
          ok: false,
          reason: 'invalid-lion',
          index,
          from: null,
          to: null,
          lions: Array.isArray(state!.lions) ? normalize(state!.lions) : [],
          aligned: false,
          solved: false,
          doorOpen: false,
          wasSolved: false,
          justSolved: false,
        };
      }
      if (!Array.isArray(state!.lions)) state!.lions = [...resolved.initial];
      lions = state!.lions;
      padLionsInPlace(lions, resolved);
    }

    const solved = allAligned(lions);
    if (!Number.isInteger(index) || index < 0 || index >= resolved.count) {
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
        wasSolved: solved,
        justSolved: false,
      };
    }
    const from = direction(lions, index);
    const alignedNow = isAligned(lions, index);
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
        wasSolved: true,
        justSolved: false,
      };
    }
    if (options.requireUnlock === true && options.unlocked === false) {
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
        wasSolved: false,
        justSolved: false,
      };
    }
    void invalidCheckedFirst;
    const to = rotateLionDirection(from);
    lions[index] = to;
    const aligned = to === resolved.target[index];
    const solvedAfter = allAligned(lions);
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
      wasSolved: false,
      justSolved: solvedAfter,
    };
  };

  return {
    config: resolved,
    count: resolved.count,
    initial: resolved.initial,
    target: resolved.target,
    presses: resolved.presses,
    normalize,
    direction,
    isAligned,
    alignedFlags,
    alignedCount,
    allAligned,
    canRotate,
    rotate,
  };
}

/* ------------------------------------------------------------------ *
 * 转向表现时钟（无 Phaser，只有步进时间）
 * ------------------------------------------------------------------ */

/** 石狮 48 帧转向图集/单步时长的默认契约（对应 176px 画布、脚底 y=166、每 90° 12 帧、420ms）。 */
export const DEFAULT_LION_TURN = {
  size: 176,
  foot: 166,
  columns: 8,
  framesPerStep: 12,
  stepMs: 420,
} as const;

export interface LionTurnClockConfig {
  readonly framesPerStep: number;
  readonly stepMs: number;
  readonly frameCount?: number;
}

/** 同一帧角给指针、出水口、基座深槽使用，北=0，东=1。 */
export function lionHeading(direction: number): MapPoint {
  const theta = (direction * Math.PI) / 2;
  return { x: Math.sin(theta), y: -Math.cos(theta) };
}

/**
 * 唯一的表现时钟，不参与判定或存档。终点用未取模的整步数，连按只向前延长；
 * 跨过西→北不会反转，途中经过正确方向也不会抢亮水槽。恢复状态时清空余程。
 */
export class LionTurnClock {
  private readonly framesPerStep: number;
  private readonly stepMs: number;
  private readonly frameCount: number;
  private goal = 0;
  private elapsed = 0;
  private aligned = false;

  constructor(config: LionTurnClockConfig = { framesPerStep: DEFAULT_LION_TURN.framesPerStep, stepMs: DEFAULT_LION_TURN.stepMs }) {
    this.framesPerStep = config.framesPerStep;
    this.stepMs = config.stepMs;
    this.frameCount = config.frameCount ?? 4 * config.framesPerStep;
  }

  get frame(): number {
    return Math.floor((this.elapsed * this.framesPerStep) / this.stepMs) % this.frameCount;
  }

  /** 转向动画是否已完全落位（最后一步 `elapsed === goal * stepMs`；不看朝向是否对齐）。 */
  get settled(): boolean {
    return this.elapsed === this.goal * this.stepMs;
  }

  get flowing(): boolean {
    return this.aligned && this.settled;
  }

  setState(direction: number, aligned: boolean): void {
    this.goal = normalizeLionDirection(direction);
    this.elapsed = this.goal * this.stepMs;
    this.aligned = aligned;
  }

  rotateTo(direction: number, aligned: boolean, instant: boolean): void {
    if (instant) {
      this.setState(direction, aligned);
      return;
    }
    this.goal += normalizeLionDirection(direction - this.goal);
    this.aligned = aligned;
  }

  update(dtMs: number, reduced: boolean): void {
    const end = this.goal * this.stepMs;
    if (reduced) {
      this.elapsed = end;
    } else if (this.elapsed < end && dtMs > 0) {
      // 只对积压的步数加速，最后 90° 始终按单步速度落位。跨界的 dt 不重复计入。
      const backlog = Math.max(0, end - this.elapsed - this.stepMs);
      this.elapsed = Math.min(end, this.elapsed + dtMs + Math.min(dtMs, backlog / 2));
    }
  }
}

/* ------------------------------------------------------------------ *
 * ExploreFeature 定义
 * ------------------------------------------------------------------ */

export interface LionRotationFeatureConfig extends LionRotationConfig {
  /** 存档/状态字段名，默认 `'lions'`。 */
  readonly stateKey?: string;
  /** 可选前置字段名；该字段为 true 才可转动。 */
  readonly unlockedField?: string;
  /** 交互动作文案（默认「转动石狮」）。 */
  readonly actionLabel?: string;
  /** 动作 id 前缀（默认 `lion`）。 */
  readonly actionIdPrefix?: string;
}

export interface ResolvedLionRotationFeatureConfig extends ResolvedLionRotationConfig {
  readonly stateKey: string;
  readonly unlockedField?: string;
  readonly actionLabel: string;
  readonly actionIdPrefix: string;
}

/** 解析并校验 `lion-rotation` feature 配置；非法配置抛错（validate-map-def 会捕获）。 */
export function parseLionRotationConfig(raw: unknown): ResolvedLionRotationFeatureConfig {
  if (!raw || typeof raw !== 'object') {
    throw new Error('lion-rotation: 配置必须是对象');
  }
  const input = raw as Partial<LionRotationFeatureConfig>;
  const provider = createLionRotation({
    count: input.count as number,
    initial: input.initial as readonly number[],
    target: input.target as readonly number[],
    ...(input.presses === undefined ? {} : { presses: input.presses }),
    ...(input.normalizeMode === undefined ? {} : { normalizeMode: input.normalizeMode }),
  });
  if (input.stateKey !== undefined && (typeof input.stateKey !== 'string' || input.stateKey.length === 0)) {
    throw new Error('lion-rotation: stateKey 必须是非空字符串');
  }
  if (input.unlockedField !== undefined && (typeof input.unlockedField !== 'string' || input.unlockedField.length === 0)) {
    throw new Error('lion-rotation: unlockedField 必须是非空字符串');
  }
  return {
    ...provider.config,
    stateKey: input.stateKey ?? 'lions',
    ...(input.unlockedField === undefined ? {} : { unlockedField: input.unlockedField }),
    actionLabel: input.actionLabel ?? '转动石狮',
    actionIdPrefix: input.actionIdPrefix ?? 'lion',
  };
}

/** 通用能力：N 狮转向机关（state 里存朝向数组；动作按每尊狮输出）。 */
export const lionRotationFeature: ExploreFeature<ResolvedLionRotationFeatureConfig> = {
  id: 'lion-rotation',
  title: '石狮转向机关',
  parseConfig: parseLionRotationConfig,
  create(ctx: FeatureContext, cfg: ResolvedLionRotationFeatureConfig): FeatureRuntime {
    const provider = createLionRotation(cfg);
    let destroyed = false;
    const readLions = (): number[] => provider.normalize(ctx.state.get(cfg.stateKey) as number[] | undefined);
    const unlocked = (): boolean =>
      cfg.unlockedField === undefined ? true : ctx.state.get(cfg.unlockedField) === true;
    const rotateAt = (index: number): void => {
      if (destroyed) return;
      const current = readLions();
      const outcome = provider.rotate(current, index, {
        unlocked: unlocked(),
        requireUnlock: cfg.unlockedField !== undefined,
      });
      if (!outcome.ok) return;
      ctx.state.set(cfg.stateKey, [...outcome.lions]);
    };
    return {
      update(): void {},
      destroy(): void {
        destroyed = true;
      },
      actions() {
        const lions = readLions();
        const can = provider.canRotate(lions, unlocked());
        return Array.from({ length: provider.count }, (_, index) => ({
          id: `${cfg.actionIdPrefix}${index}`,
          label: cfg.actionLabel,
          kind: 'interact' as const,
          available: can,
          invoke: () => rotateAt(index),
        }));
      },
      markers() {
        return [];
      },
      debug() {
        const lions = readLions();
        return {
          count: provider.count,
          lions,
          flags: provider.alignedFlags(lions),
          alignedCount: provider.alignedCount(lions),
          solved: provider.allAligned(lions),
          canRotate: provider.canRotate(lions, unlocked()),
        };
      },
    };
  },
};
