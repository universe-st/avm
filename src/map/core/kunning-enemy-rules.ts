import type { MapPoint, PatrolDef, RoomDef } from '../types';
import { tileCenter } from './room';
import {
  CINING_DISGUISE_MS,
  CINING_SILHOUETTE_TILES,
  ciningReveal,
  noDisguise,
  startDisguise,
  tickDisguise,
  disguiseActive,
  type CiningDisguiseState,
  type CiningReveal,
  type CiningRevealInput,
} from './cining-enemy-rules';
import { clearKunningPatrol, tickKunningRespawns } from '../../app/kunning-state';
import { backstabEntersBattle } from './stealth';

/**
 * 坤宁宫敌人纯规则（无 Phaser）。
 *
 * - 10 秒太监伪装：背刺太监·幻影直接得到（复用公共 `stealth.ts` 计时）；
 * - 清除后 30 秒重刷：唯一真值仍为 `kunning-state.ts` 的 `clearKunningPatrol` /
 *   `tickKunningRespawns`，这里只补坤宁宫向的薄封装与常量；
 * - 巡逻「让路」与攻击禁用判定集中在这里，场景/敌人模块只消费结果。
 */
export const KUNNING_DISGUISE_MS = CINING_DISGUISE_MS;
export const KUNNING_EXPOSURE_GRACE_MS = 2_500;
export const KUNNING_SILHOUETTE_TILES = CINING_SILHOUETTE_TILES;
/** 伪装 HUD 名牌（不把内部 id 显示给玩家）。 */
export const KUNNING_DISGUISE_LABEL = '太监';
/** 巡逻清掉 30 秒后重刷的短提示。 */
export const KUNNING_RESPAWN_NOTICE = '巡逻的幻影又出现了。';
export const KUNNING_ATTACK_KEY = 'K';

export type KunningEnemyKind = 'eunuch' | 'guard';
export type KunningReveal = CiningReveal;
export type KunningDisguiseState = CiningDisguiseState;

export interface KunningRevealInput extends CiningRevealInput {}

export function kunningRevealFromState(input: KunningRevealInput): KunningReveal {
  return ciningReveal(input);
}

export const kunningReveal = ciningReveal;

/** 巡逻定义 → 坤宁宫两类敌人（label 用 PatrolDef.label；没有时回退）。 */
export function kunningPatrolKind(def: PatrolDef): KunningEnemyKind {
  return String(def.kind) === 'guard' ? 'guard' : 'eunuch';
}

export function kunningPatrolLabel(def: PatrolDef): string {
  const label = typeof def.label === 'string' ? def.label.trim() : '';
  if (label.length > 0) return label;
  return kunningPatrolKind(def) === 'guard' ? '金吾卫' : '太监·幻影';
}

/** 背刺判定：只有太监·幻影会直接变伪装；金吾卫背刺进战（与慈宁宫共用 `backstabEntersBattle`）。 */
export function kunningBackstabGivesDisguise(kind: KunningEnemyKind): boolean {
  return kind === 'eunuch' && !backstabEntersBattle(kind);
}

// ------------------------------------------------------------------ 10 秒伪装

export function noKunningDisguise(): KunningDisguiseState {
  return noDisguise();
}

export function startKunningDisguise(enemyId: string, kind: KunningEnemyKind): KunningDisguiseState {
  return startDisguise(enemyId, kind);
}

export function tickKunningDisguise(state: KunningDisguiseState, dtMs: number): KunningDisguiseState {
  return tickDisguise(state, dtMs);
}

export function kunningDisguiseActive(state: KunningDisguiseState): boolean {
  return disguiseActive(state);
}

export function kunningDisguiseKind(state: KunningDisguiseState): KunningEnemyKind | null {
  if (!disguiseActive(state)) return null;
  return state.kind === 'eunuch' ? 'eunuch' : 'guard';
}

export function kunningDisguiseRemainingMs(state: KunningDisguiseState): number {
  return disguiseActive(state) ? state.remainingMs : 0;
}

// ------------------------------------------------------------------ 蒋妃形态「让路」

export interface KunningYieldInput {
  readonly jiangfeiForm: boolean;
  readonly disguised: boolean;
  readonly busy: boolean;
  readonly paused: boolean;
}

/**
 * 蒋妃形态下巡逻/哨兵停步、收枪、垂首躬身让路：不巡逻、不追、不致警觉。
 * 伪装（太监）期间普通巡逻不认破；只有养心殿偏门的剧情哨兵按门禁分支触发。
 */
export function kunningPatrolIgnoresPlayer(input: KunningYieldInput): boolean {
  return input.jiangfeiForm === true || input.disguised === true;
}

/** 蒋妃形态下不显示攻击键（不占位）、背刺/攻击失效。 */
export function kunningAttackHidden(input: { readonly jiangfeiForm: boolean }): boolean {
  return input.jiangfeiForm === true;
}

/** 玩家能否发起攻击：被盯/出招/对话暂停/蒋妃形态都拒绝；伪装期由「恢复」键先解除。 */
export function kunningCanAct(input: KunningYieldInput): boolean {
  if (input.jiangfeiForm) return false;
  if (input.busy || input.paused) return false;
  return true;
}

// ------------------------------------------------------------------ 重刷（30 秒）

export function kunningPatrolCleared(cleared: readonly string[], id: string): boolean {
  return cleared.includes(id);
}

export function markKunningPatrolCleared(
  state: Parameters<typeof clearKunningPatrol>[0],
  id: string,
): ReturnType<typeof clearKunningPatrol> {
  return clearKunningPatrol(state, id);
}

export function tickKunningPatrolRespawns(
  state: Parameters<typeof tickKunningRespawns>[0],
  dtMs: number,
): string[] {
  return [...tickKunningRespawns(state, dtMs).respawned];
}

/** 重刷回到原巡逻起点（与 `PatrolDef.path[0]` 一致；越界回退到房间出生点）。 */
export function kunningRespawnPoint(room: RoomDef, def: PatrolDef): MapPoint {
  const start = def.path?.[0];
  if (!start) return tileCenter(room, room.spawn.at[0], room.spawn.at[1]);
  return tileCenter(room, start[0], start[1]);
}

/** 巡逻定义的在场景中的初始/重刷位置（世界设计 px 中心）。 */
export function kunningPatrolStartPoint(room: RoomDef, def: PatrolDef): MapPoint {
  return kunningRespawnPoint(room, def);
}
