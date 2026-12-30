/**
 * 御膳房地图数据包 · 敌人（EnemyFieldDef）。
 *
 * 巡逻真值来自 `CH01_KITCHEN_ROOM.patrols`（7 条：柴房 / 灶房 / 备膳间 / 库房）。
 * 御膳房没有敌人重刷（清掉即清，遇敌进 `battle.ch01.kitchen`，动态编制在战斗侧）。
 */
import type { EnemyAbilityDef, EnemyFieldDef, EnemyUnitDef } from '../../explore/types';
import { STEALTH_DISGUISE_MS } from '../../map/core/stealth';
import type { PatrolDef } from '../../map/types';
import { KITCHEN_ROOM } from './room';

const KITCHEN_ABILITIES: readonly EnemyAbilityDef[] = [
  { kind: 'disguise', config: { durationMs: STEALTH_DISGUISE_MS } },
];

function toEnemyUnit(patrol: PatrolDef): EnemyUnitDef {
  return {
    id: patrol.id,
    kind: patrol.kind,
    path: patrol.path,
    speed: patrol.speed,
    ...(patrol.chaseSpeed === undefined ? {} : { chaseSpeed: patrol.chaseSpeed }),
    pauseMs: patrol.pauseMs,
    scanDeg: patrol.scanDeg,
    vision: patrol.vision,
    ...(patrol.label === undefined ? {} : { label: patrol.label }),
    abilities: KITCHEN_ABILITIES,
  };
}

export const KITCHEN_ENEMIES: EnemyFieldDef = {
  patrols: (KITCHEN_ROOM.patrols ?? []).map(toEnemyUnit),
  respawn: { defaultMs: 0 },
  abilities: KITCHEN_ABILITIES,
};

export const KITCHEN_PATROL_COUNT = KITCHEN_ENEMIES.patrols.length;
