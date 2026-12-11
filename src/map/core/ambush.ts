import type { MapPoint } from '../types';
import { angleOf, normalizeAngle } from './vision';

/** 接敌/偷袭角度。背后 120°（cos ≤ -0.5）才算背刺。 */
export type AmbushGrade = 'back' | 'side' | 'front';

export type PatrolPhaseName = 'patrol' | 'suspicious' | 'chase' | 'search' | 'return';

export interface AmbushInput {
  readonly enemy: MapPoint;
  readonly enemyFacingRad: number;
  readonly player: MapPoint;
  readonly alert: number;
  readonly phase: PatrolPhaseName;
  readonly tileSize: number;
}

export const BACKSTAB_RANGE_TILES = 1.2;
export const BACKSTAB_ALERT_MAX = 0.6;

export function gradeAmbush(input: AmbushInput): AmbushGrade {
  const dx = input.player.x - input.enemy.x;
  const dy = input.player.y - input.enemy.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= 0.0001) return 'front';
  const toPlayer = angleOf(dx, dy);
  const facing = normalizeAngle(input.enemyFacingRad);
  const cos = Math.cos(normalizeAngle(toPlayer - facing));
  if (cos <= -0.5) return 'back';
  if (cos >= 0.5) return 'front';
  return 'side';
}

export function canBackstab(input: AmbushInput): boolean {
  if (input.phase !== 'patrol' && input.phase !== 'suspicious') return false;
  if (input.alert >= BACKSTAB_ALERT_MAX) return false;
  const distance = Math.hypot(
    input.player.x - input.enemy.x,
    input.player.y - input.enemy.y,
  );
  if (distance > BACKSTAB_RANGE_TILES * input.tileSize) return false;
  return gradeAmbush(input) === 'back';
}

/* ------------------------------------------------------------------ *
 * 谁先出手：玩家偷袭 vs 被怪偷袭
 * ------------------------------------------------------------------ */

/**
 * 敌人是否在玩家的视野锥之外（＝玩家「没看见它」）。
 *
 * 用于决定被怪贴上时战斗的先手：**从视野外贴上来的那只算偷袭你**，敌方先动；
 * 你正眼看它冲过来的，就是正常跑条。
 *
 * 这里只管角度；视线遮挡由调用方传 `blocked`（场景里有 `hasLineOfSight`）。
 */
export interface PlayerViewInput {
  readonly player: MapPoint;
  readonly playerHeadingRad: number;
  readonly enemy: MapPoint;
  /** 玩家视野锥总角度（度）；御膳房是 120。 */
  readonly fovDeg: number;
  /** 视线是否被墙挡住；挡住也算「没看见」。 */
  readonly blocked?: boolean;
}

export function isOutsidePlayerView(input: PlayerViewInput): boolean {
  if (input.blocked === true) return true;
  const dx = input.enemy.x - input.player.x;
  const dy = input.enemy.y - input.player.y;
  if (Math.hypot(dx, dy) <= 0.0001) return false;
  const toEnemy = angleOf(dx, dy);
  const half = (Math.max(0, Math.min(360, input.fovDeg)) * Math.PI) / 360;
  return Math.abs(normalizeAngle(toEnemy - normalizeAngle(input.playerHeadingRad))) > half;
}

/** 战斗先手：玩家偷袭 = 我方先动；被怪偷袭 = 敌方先动；其他 = 正常跑条。 */
export type BattleInitiative = 'party' | 'enemy';

/**
 * 被怪贴上的那一瞬间，谁先动。
 *
 * **御膳房自 2026-12-11 邮件 255 第 5 条第 4 款起不再调用它**：用户拍板「被追到 = 敌方全体先手」，
 * 场景固定传 `initiative:'enemy'`，不再按「它在你视野里吗」分支。函数保留是因为它把
 * 「视野外才算偷袭」这条旧规则写清楚了，其它模式（如果有）仍可直接复用。
 */
export function contactInitiative(input: PlayerViewInput): BattleInitiative | null {
  return isOutsidePlayerView(input) ? 'enemy' : null;
}
