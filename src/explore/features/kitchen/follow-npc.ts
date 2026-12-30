/**
 * follow-npc：跟随 NPC / 带路 / 停下等应答 的通用逻辑与 ExploreFeature 声明。
 *
 * 纯 TypeScript（无 Phaser）：路径规划、队尾间距、疑心累计、停点判定都在这里；
 * 场景只负责走位、弹窗与播台词（剧情编排）。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import type { MapPoint, RoomDef } from '../../../map/types';
import { tileCenter } from '../../../map/core/room';
import {
  FOLLOW_PATH_TILES,
  FOLLOW_SUSPICION_INITIAL,
  applyFollowAnswer,
  followStopAt,
  followTurnsEarly,
  nextFollowSuspicion,
  type FollowStop,
  type FollowSuspicionState,
} from '../../../story/ch01-kitchen-follow';

export {
  FOLLOW_SUSPICION_INITIAL,
  applyFollowAnswer,
  followTurnsEarly,
  nextFollowSuspicion,
};
import {
  configObject,
  minimalRuntime,
  requiredNonNegativeNumber,
  tilePair,
} from './config';

/** 应答/门卫这些停点：玩家进 4.5 格老麦才开口。 */
export const FOLLOW_WAIT_TILES = 4.5;
/** 门前那一下要 3 格（贴着门的低语）。 */
export const FOLLOW_GATE_WAIT_TILES = 3;
/** 提前进场后老麦停在门前，玩家进 3 格再弹「看，飞机！」。 */
export const FLIGHT_PROMPT_TILES = 3;

export interface FollowPlanStep {
  readonly at: MapPoint;
  readonly stop: FollowStop;
}

export interface FollowNpcStopConfig {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly script?: string;
}

export interface FollowNpcFeatureConfig {
  readonly actor: string;
  readonly path: readonly (readonly [number, number])[];
  readonly stops: readonly FollowNpcStopConfig[];
  readonly guardTile?: readonly [number, number];
  readonly gateTile?: readonly [number, number];
  readonly lostTiles: number;
  readonly lostMs: number;
  readonly aheadTiles: number;
  readonly aheadMs: number;
  readonly armTiles: number;
  readonly disguiseMs: number;
  readonly suspicionMax: number;
}

export function parseFollowNpcConfig(raw: unknown): FollowNpcFeatureConfig {
  const input = configObject(raw, 'follow-npc');
  if (typeof input.actor !== 'string' || input.actor.trim().length === 0) {
    throw new Error('follow-npc: actor 必须是非空字符串');
  }
  if (!Array.isArray(input.path) || input.path.length === 0) {
    throw new Error('follow-npc: path 必须是非空 [列, 行] 数组');
  }
  const path = input.path.map((tile, index) => tilePair(tile, `follow-npc: path[${index}]`));
  if (!Array.isArray(input.stops)) throw new Error('follow-npc: stops 必须是数组');
  const stopIds = new Set<string>();
  const stops = input.stops.map((item, index): FollowNpcStopConfig => {
    const p = `follow-npc: stops[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`${p} 必须是对象`);
    }
    const stop = item as Record<string, unknown>;
    if (typeof stop.id !== 'string' || stop.id.trim().length === 0) {
      throw new Error(`${p}.id 必须是非空字符串`);
    }
    if (stopIds.has(stop.id)) throw new Error(`follow-npc: stops id 重复 "${stop.id}"`);
    stopIds.add(stop.id);
    const script = stop.script;
    if (script !== undefined && (typeof script !== 'string' || script.trim().length === 0)) {
      throw new Error(`${p}.script 必须是非空字符串`);
    }
    return {
      id: stop.id,
      at: tilePair(stop.at, `${p}.at`),
      ...(script === undefined ? {} : { script: script as string }),
    };
  });
  const guardTile =
    input.guardTile === undefined ? undefined : tilePair(input.guardTile, 'follow-npc: guardTile');
  const gateTile =
    input.gateTile === undefined ? undefined : tilePair(input.gateTile, 'follow-npc: gateTile');
  return {
    actor: input.actor,
    path,
    stops,
    ...(guardTile === undefined ? {} : { guardTile }),
    ...(gateTile === undefined ? {} : { gateTile }),
    lostTiles: requiredNonNegativeNumber(input, 'lostTiles', 'follow-npc'),
    lostMs: requiredNonNegativeNumber(input, 'lostMs', 'follow-npc'),
    aheadTiles: requiredNonNegativeNumber(input, 'aheadTiles', 'follow-npc'),
    aheadMs: requiredNonNegativeNumber(input, 'aheadMs', 'follow-npc'),
    armTiles: requiredNonNegativeNumber(input, 'armTiles', 'follow-npc'),
    disguiseMs: requiredNonNegativeNumber(input, 'disguiseMs', 'follow-npc'),
    suspicionMax: requiredNonNegativeNumber(input, 'suspicionMax', 'follow-npc'),
  };
}

/** 沿 `from → to` 往回退 `gapTiles` 格；段比间距还短时取起点。 */
export function trailingBehind(
  from: MapPoint,
  to: MapPoint,
  gapPx: number,
): MapPoint {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.001 || length <= gapPx) return { x: from.x, y: from.y };
  const k = (length - gapPx) / length;
  return { x: from.x + dx * k, y: from.y + dy * k };
}

/** 由路径格 + 停点判定生成逐段路点（停点只来自 `followStopAt` 唯一真值）。 */
export function buildFollowPlan(
  room: RoomDef,
  path: readonly (readonly [number, number])[] = FOLLOW_PATH_TILES,
): readonly FollowPlanStep[] {
  return path.map(([col, row]) => ({
    at: tileCenter(room, col, row),
    stop: followStopAt(col, row),
  }));
}

/** 停点等玩家要多近才触发（门前 3 格，其余 4.5 格）。 */
export function followWaitTiles(stop: FollowStop): number {
  return stop === 'gate' ? FOLLOW_GATE_WAIT_TILES : FOLLOW_WAIT_TILES;
}

/** 玩家是否已经进入停点等待半径。 */
export function withinFollowTiles(
  mai: MapPoint,
  player: MapPoint,
  tileSize: number,
  tiles: number,
): boolean {
  return Math.hypot(mai.x - player.x, mai.y - player.y) <= tileSize * tiles;
}

export interface FollowSuspicionInputs {
  readonly player: MapPoint;
  readonly mai: MapPoint;
  readonly tileSize: number;
  readonly maiWalking: boolean;
  readonly dtMs: number;
}

/** 单一入口：喂位置/阶段/帧间隔，返回新状态 + 是否触发提前进场。 */
export function stepFollowSuspicion(
  state: FollowSuspicionState,
  inputs: FollowSuspicionInputs,
): { state: FollowSuspicionState; triggered: boolean } {
  const next = nextFollowSuspicion(state, inputs);
  return {
    state: next,
    triggered: next.suspicion !== state.suspicion && followTurnsEarly(next.suspicion),
  };
}

export interface FollowNpcStateSnapshot {
  readonly step: number;
  readonly phase: 'walk' | 'wait' | 'beat' | 'arrival' | 'flight';
  readonly stop: FollowStop;
  readonly suspicion: FollowSuspicionState;
  readonly earlyTriggered: boolean;
  readonly promptPending: boolean;
}

/**
 * 跟随状态机（纯逻辑，不碰 Phaser）。
 *
 * 场景的 walk 回调只调 `advanceToNext` / `markWaiting` / `consumeStop`；
 * 疑心只走 `updateSuspicion`（内部唯一写回 `state`），超时应答走 `applyAnswer`。
 */
export class FollowNpcRuntime {
  plan: readonly FollowPlanStep[] = [];
  step = 0;
  phase: FollowNpcStateSnapshot['phase'] = 'walk';
  stop: FollowStop = 'none';
  suspicion: FollowSuspicionState = FOLLOW_SUSPICION_INITIAL;
  earlyTriggered = false;
  promptPending = false;

  reset(suspicion: FollowSuspicionState = FOLLOW_SUSPICION_INITIAL): void {
    this.plan = [];
    this.step = 0;
    this.phase = 'walk';
    this.stop = 'none';
    this.suspicion = suspicion;
    this.earlyTriggered = false;
    this.promptPending = false;
  }

  start(plan: readonly FollowPlanStep[]): void {
    this.plan = plan;
    this.step = 0;
    this.phase = 'walk';
    this.stop = 'none';
    this.suspicion = FOLLOW_SUSPICION_INITIAL;
    this.earlyTriggered = false;
    this.promptPending = false;
  }

  current(): FollowPlanStep | undefined {
    return this.plan[this.step];
  }

  beginWalk(step: FollowPlanStep): void {
    this.phase = 'walk';
    this.stop = step.stop;
  }

  markWaiting(): void {
    this.phase = 'wait';
  }

  consumeStop(): void {
    this.phase = 'beat';
  }

  advanceToNext(): void {
    this.step += 1;
    this.phase = 'walk';
    this.stop = 'none';
  }

  waitTiles(): number {
    return followWaitTiles(this.stop);
  }

  /** 疑心累计；返回 true = 刚刚触发提前进场。 */
  updateSuspicion(inputs: FollowSuspicionInputs): boolean {
    const result = stepFollowSuspicion(this.suspicion, inputs);
    this.suspicion = result.state;
    return result.triggered;
  }

  /** 应答收尾：返回新疑心状态（超时 +1，应声不加）。 */
  applyAnswer(missed: boolean): FollowSuspicionState {
    this.suspicion = applyFollowAnswer(this.suspicion, missed);
    return this.suspicion;
  }

  /** 疑心满：当场停步回头，清空走/超前计时并标记提前进场。 */
  triggerEarly(): void {
    this.earlyTriggered = true;
    this.phase = 'beat';
    this.stop = 'none';
    this.suspicion = { ...this.suspicion, lostMs: 0, aheadMs: 0 };
    this.promptPending = false;
  }

  snapshot(): FollowNpcStateSnapshot {
    return {
      step: this.step,
      phase: this.phase,
      stop: this.stop,
      suspicion: this.suspicion,
      earlyTriggered: this.earlyTriggered,
      promptPending: this.promptPending,
    };
  }
}

export const followNpcFeature: ExploreFeature<FollowNpcFeatureConfig> = {
  id: 'follow-npc',
  title: '跟随 NPC（路点 / 停下应答 / 跟丢）',
  parseConfig: parseFollowNpcConfig,
  create(ctx: FeatureContext, cfg: FollowNpcFeatureConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'follow-npc', () => ({
      actor: cfg.actor,
      path: cfg.path.length,
      stops: cfg.stops.map((s) => s.id),
      disguiseMs: cfg.disguiseMs,
      suspicionMax: cfg.suspicionMax,
    }));
  },
};
