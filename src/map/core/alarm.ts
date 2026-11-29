import type { MapPoint } from '../types';

/**
 * 「喊人」与「战斗编制」的纯逻辑（无 Phaser 依赖）。
 *
 * 两条规则来自 2026-11-29 需求：
 * 1. 一只怪发现玩家进入追击后，**会呼唤周围的怪一起追**（不要求视线，当作听见喊声）；
 * 2. 被怪袭击进战斗时，战斗里的怪数量 = **同时追你的怪 × 2**；
 *    数量超过场上上限的部分进「援军队列」，场上的死了就从舞台边缘补进来。
 */

/** 喊人半径（设计 px）：7.5 格 × 96 = 720。 */
export const ALARM_CALL_RADIUS_PX = 720;
/** 场上同时最多几只怪（再多就进援军队列）。 */
export const BATTLE_FIELD_CAP = 4;
/** 参与编制的追击者上限：再多人追也只按这个数翻倍，避免一场打二十只。 */
export const BATTLE_MAX_COUNTED_CHASERS = 4;
/** 每个追击者在战斗里对应几只幻影。 */
export const BATTLE_PHANTOMS_PER_CHASER = 2;

export interface AlarmMember {
  readonly id: string;
  readonly position: MapPoint;
}

/**
 * 谁是这次追击的「响应者」：在 `radiusPx` 内、且不是喊话人自己。
 *
 * 不判视线：喊声穿墙很正常，也免得「隔着一堵墙的怪不知道你在这儿」这种反直觉行为。
 * 结果按 id 排序，保证确定性（同输入同输出）。
 */
export function findAlarmTargets(
  members: readonly AlarmMember[],
  callerId: string,
  callerPosition: MapPoint,
  radiusPx = ALARM_CALL_RADIUS_PX,
): string[] {
  const radius = Math.max(0, radiusPx);
  const ids: string[] = [];
  for (const member of members) {
    if (member.id === callerId) continue;
    const distance = Math.hypot(member.position.x - callerPosition.x, member.position.y - callerPosition.y);
    if (distance <= radius) ids.push(member.id);
  }
  ids.sort();
  return ids;
}

export interface BattleGroup {
  /** 参与编制的追击者数量（已夹到上限）。 */
  readonly counted: number;
  /** 战斗里一共多少只（含援军）。 */
  readonly total: number;
  /** 开场就站在场上的数量（≤ `fieldCap`）。 */
  readonly field: number;
  /** 援军队列长度：场上死一只补一只。 */
  readonly reserve: number;
}

/**
 * 追击数 → 战斗编制。
 *
 * 例：1 追 → 2 只（场上 2）；2 追 → 4 只（场上 4）；3 追 → 6 只（场上 4 + 援军 2）；
 * 4 追及以上 → 8 只（场上 4 + 援军 4）；0 追 → 按 1 追算（至少打一场）。
 */
export function battleGroupFromChasers(
  chaserCount: number,
  fieldCap = BATTLE_FIELD_CAP,
  maxCounted = BATTLE_MAX_COUNTED_CHASERS,
): BattleGroup {
  const cap = Math.max(1, Math.floor(fieldCap));
  const counted = Math.max(1, Math.min(Math.max(1, Math.floor(maxCounted)), Math.floor(chaserCount)));
  const total = Math.max(1, counted * BATTLE_PHANTOMS_PER_CHASER);
  const field = Math.min(cap, total);
  return { counted, total, field, reserve: total - field };
}