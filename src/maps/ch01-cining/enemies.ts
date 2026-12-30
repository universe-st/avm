/**
 * 慈宁宫地图数据包 · 敌人（EnemyFieldDef）。
 *
 * 巡逻真值来自 `CINING_ROOM.patrols`（9 条：south / flower / west.patrol / guard.west /
 * east.patrol / key / guard.east / north.patrol / guard.north）；身份层（掌花太监 / 持钥金吾卫）
 * 走 `ciningSpecFor`，能力开关与 `src/map/core/cining-enemy-rules.ts` 一致：
 * 30s 掌花太监重刷、10s 伪装、重映影子、持钥者掉落点 `keyFallback`。
 */
import type { EnemyAbilityDef, EnemyFieldDef, EnemyUnitDef } from '../../explore/types';
import {
  CINING_DISGUISE_MS,
  CINING_ECHO_COOLDOWN_MS,
  CINING_ECHO_MAX_MS,
  CINING_ECHO_SILHOUETTE_TILES,
  CINING_FLOWER_RESPAWN_MS,
} from '../../map/core/cining-enemy-rules';
import {
  CINING_ECHO_ID,
  CINING_FLOWER_ID,
  CINING_KEY_ID,
  CINING_ROLE_LABELS,
  ciningSpecFor,
} from '../../map/core/cining-enemy-roles';
import type { PatrolDef } from '../../map/types';
import { CINING_ROOM } from './room';

const CINING_ABILITIES: readonly EnemyAbilityDef[] = [
  { kind: 'disguise', config: { durationMs: CINING_DISGUISE_MS } },
  {
    kind: 'respawn',
    config: { defaultMs: CINING_FLOWER_RESPAWN_MS, flowerMs: CINING_FLOWER_RESPAWN_MS },
  },
  { kind: 'flower-identity', config: { flowerId: CINING_FLOWER_ID } },
  { kind: 'key-carrier', config: { keyId: CINING_KEY_ID, keyDropPoint: 'keyFallback' } },
  {
    kind: 'echo',
    config: {
      echoId: CINING_ECHO_ID,
      maxMs: CINING_ECHO_MAX_MS,
      cooldownMs: CINING_ECHO_COOLDOWN_MS,
      silhouetteTiles: CINING_ECHO_SILHOUETTE_TILES,
    },
  },
];

function toEnemyUnit(patrol: PatrolDef): EnemyUnitDef {
  const spec = ciningSpecFor(patrol);
  return {
    id: spec.id,
    kind: spec.kind,
    role: spec.role,
    label: spec.label,
    codex: spec.codexId,
    path: patrol.path,
    speed: patrol.speed,
    ...(patrol.chaseSpeed === undefined ? {} : { chaseSpeed: patrol.chaseSpeed }),
    pauseMs: patrol.pauseMs,
    scanDeg: patrol.scanDeg,
    vision: patrol.vision,
    ...(spec.identityTarget
      ? {
          disguise: {
            id: CINING_FLOWER_ID,
            label: CINING_ROLE_LABELS.flower,
            durationMs: CINING_DISGUISE_MS,
          },
          respawnMs: CINING_FLOWER_RESPAWN_MS,
        }
      : {}),
    abilities: CINING_ABILITIES,
  };
}

/** 9 条巡逻的 EnemyUnitDef（按 CINING_ROOM.patrols 原顺序）。 */
export const CINING_PATROL_UNITS: readonly EnemyUnitDef[] = (CINING_ROOM.patrols ?? []).map(toEnemyUnit);

export const CINING_ENEMIES: EnemyFieldDef = {
  patrols: CINING_PATROL_UNITS,
  respawn: {
    defaultMs: CINING_FLOWER_RESPAWN_MS,
    flowerMs: CINING_FLOWER_RESPAWN_MS,
  },
  identity: {
    flowerId: CINING_FLOWER_ID,
    keyId: CINING_KEY_ID,
    keyDropPoint: 'keyFallback',
  },
  disguises: [
    {
      id: CINING_FLOWER_ID,
      unitId: CINING_FLOWER_ID,
      label: CINING_ROLE_LABELS.flower,
      durationMs: CINING_DISGUISE_MS,
    },
  ],
  battleGroups: [
    {
      id: 'cining.encounter',
      battleId: 'battle.ch01.cining',
      unitIds: CINING_PATROL_UNITS.map((unit) => unit.id),
      returnPoint: 'spawn',
      retryPoint: 'spawn',
    },
  ],
  abilities: CINING_ABILITIES,
};

export const CINING_PATROL_COUNT = CINING_ENEMIES.patrols.length;
