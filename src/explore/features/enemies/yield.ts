import type { MapPoint } from '../../../map/types';
import type { FieldEnemiesState } from './types';

/**
 * 形态巡逻让路能力（坤宁宫蒋妃形态）：
 * 全部巡逻停步 / 收枪 / 垂首让路（不动、不追、不致警觉、不触发战斗），
 * 同时攻击键隐藏、曝光强制 0、警觉态不上报。
 *
 * 表现层（邮件 uid=297）：蒋妃形态下不再显示任何旧让路头顶文字；
 * 玩家接近到一定距离内时，让路 NPC 切为跪迎贴图并在头顶弹出漫画气泡敬语，
 * 走远后恢复站立、气泡淡出。距离阈值 / 滞回 / 台词分配全部在下面的纯逻辑里，便于测试。
 */
export interface YieldConfig {
  readonly isActive: (state: FieldEnemiesState) => boolean;
  readonly notice: string;
}

export type YieldNpcKind = 'guard' | 'eunuch';

/** 让路反应（跪姿 + 气泡）的纯数值真值（单位：格 / 毫秒）。 */
export const YIELD_REACTION = {
  /** 进入距离：蒋妃与 NPC 中心距离 ≤ 3.0 格 → 下跪 + 气泡淡入。 */
  nearTiles: 3.0,
  /** 退出距离：已经跪着的 NPC 要等距离 > 4.5 格才起身、气泡淡出（滞回 1.5 格）。 */
  farTiles: 4.5,
  /** 气泡淡入/淡出时长（毫秒）。 */
  fadeMs: 160,
  /** 气泡尾巴尖端距 NPC 脚底的距离（格）：跪姿头顶上方，留出头顶空间。 */
  bubbleOffsetTiles: 2.05,
  /** 漫画气泡层级：角色（1000–1900）之上，HUD / 过场（4000+）之下。 */
  depth: 3002,
  /** 气泡文字字号（设计像素，390 宽真机约 16px）。 */
  fontSize: 30,
  /** 气泡内边距 / 圆角 / 尾巴（设计像素）。 */
  paddingX: 22,
  paddingY: 12,
  radius: 14,
  tailWidth: 22,
  tailHeight: 12,
  minWidth: 132,
  /** 描边色 / 浅底 / 墨字（白底 + 深描边的漫画风）。 */
  fill: 0xfffaf0,
  stroke: 0x2b2118,
  strokeWidth: 3,
  textColor: 0x2b2118,
} as const;

/**
 * 让路敬语池：每只 NPC 按稳定 id 确定性取一句（不随帧 / 重进变化）。
 * 金吾卫优先「参见娘娘」，太监优先「娘娘万福金安」——两条都保证在场景里出现。
 */
export const YIELD_GREETINGS: Readonly<Record<YieldNpcKind, readonly string[]>> = {
  guard: ['参见娘娘', '参见娘娘金安', '参见娘娘千岁'],
  eunuch: ['娘娘万福金安', '给娘娘请安', '愿娘娘凤体安康'],
};

/** 稳定字符串哈希（FNV-1a 32 位 + 末端 avalanche）：同一个 id 永远得到同一句敬语。 */
export function yieldGreetingHash(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d) >>> 0;
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** 按 NPC 种类 + 稳定 id 确定性分配敬语。 */
export function yieldGreetingFor(id: string, kind: YieldNpcKind): string {
  const pool = YIELD_GREETINGS[kind] ?? YIELD_GREETINGS.guard;
  const index = yieldGreetingHash(id) % pool.length;
  return pool[index] ?? '参见娘娘';
}

/**
 * 跪迎朝向：从 NPC 指向蒋妃（玩家）的弧度（0=右，π/2=下，与 `directionFromRad` 同口径）。
 * 跪迎时必须面向走近的蒋妃，而不是沿用巡逻/站岗时的朝向；走远后恢复原朝向。
 */
export function yieldFaceRad(position: MapPoint, player: MapPoint): number {
  return Math.atan2(player.y - position.y, player.x - position.x);
}

/** 一只 NPC 的让路反应状态：是否跪着（窄滞回）+ 气泡透明度（平滑淡入淡出）。 */
export interface YieldReactionState {
  readonly near: boolean;
  readonly bubbleAlpha: number;
}

export const YIELD_REACTION_IDLE: YieldReactionState = Object.freeze({
  near: false,
  bubbleAlpha: 0,
});

export interface YieldReactionInput {
  /** 当前是否处于蒋妃形态（让路能力激活）。 */
  readonly active: boolean;
  /** 蒋妃与 NPC 中心距离（格）。 */
  readonly distanceTiles: number;
  readonly dtMs: number;
  readonly nearTiles?: number;
  readonly farTiles?: number;
  readonly fadeMs?: number;
}

/**
 * 纯状态推进：
 * - 未激活（非蒋妃形态）→ 立即起身（near=false），气泡目标 0 淡出；
 * - 激活：未跪时距离 ≤ nearTiles 才跪；已跪时距离 ≤ farTiles 一直保持，> farTiles 起身；
 * - bubbleAlpha 按 dtMs / fadeMs 线性淡入淡出，正好 fadeMs 毫秒到 0 / 1（reduced 传 fadeMs=0 直显）。
 */
export function stepYieldReaction(
  state: YieldReactionState,
  input: YieldReactionInput,
): YieldReactionState {
  const nearTiles = input.nearTiles ?? YIELD_REACTION.nearTiles;
  const farTiles = input.farTiles ?? YIELD_REACTION.farTiles;
  const fadeMs = input.fadeMs ?? YIELD_REACTION.fadeMs;
  const distance = Number.isFinite(input.distanceTiles) ? input.distanceTiles : Number.POSITIVE_INFINITY;
  const active = input.active === true;
  const near = active && (state.near ? distance <= farTiles : distance <= nearTiles);
  const target = near ? 1 : 0;
  const dt = Math.max(0, Math.min(200, Number.isFinite(input.dtMs) ? input.dtMs : 0));
  const delta = fadeMs <= 0 ? 1 : Math.min(1, dt / fadeMs);
  const alpha = target > state.bubbleAlpha
    ? Math.min(target, state.bubbleAlpha + delta)
    : Math.max(target, state.bubbleAlpha - delta);
  return { near, bubbleAlpha: alpha };
}
