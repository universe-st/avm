/**
 * 坤宁宫地图数据包 · 敌人（EnemyFieldDef）。
 *
 * 真值来自 `KUNNING_ROOM.patrols`（13 条普通巡逻：太监·幻影 8 + 金吾卫 5）与
 * `KUNNING_STORY_GUARDS`（养心殿偏门 2 名站桩哨兵，不参与巡逻）。
 * 能力：10s 伪装、30s 重刷（`KUNNING_RESPAWN_MS`）、蒋妃形态让路（`jiangfeiForm`）、
 * 剧情哨兵（`storyGuardPatrolDef`：站桩 + 80°/4.5 格）。遭遇战 `battle.ch01.kunning`，
 * 偏门突围 `battle.ch01.kunning.gate`，Boss `battle.ch01.kunning.boss`。
 */
import type { EnemyAbilityDef, EnemyFieldDef, EnemyUnitDef } from '../../explore/types';
import { storyGuardPatrolDef } from '../../explore/features/enemies/story-guards';
import { STEALTH_DISGUISE_MS } from '../../map/core/stealth';
import {
  kunningPatrolKind,
  kunningPatrolLabel,
} from '../../map/core/kunning-enemy-rules';
import { KUNNING_RESPAWN_MS } from '../../app/kunning-state';
import { KUNNING_NOTICES } from '../../story/kunning-text';
import type { PatrolDef } from '../../map/types';
import { KUNNING_ROOM, KUNNING_STORY_GUARDS } from './room';

const KUNNING_ABILITIES: readonly EnemyAbilityDef[] = [
  { kind: 'disguise', config: { durationMs: STEALTH_DISGUISE_MS } },
  { kind: 'respawn', config: { defaultMs: KUNNING_RESPAWN_MS } },
  {
    kind: 'yield',
    config: { when: 'jiangfeiForm', markText: '停步让路', guardMarkText: '躬身让路' },
  },
  { kind: 'story-guards', config: { guards: 'KUNNING_STORY_GUARDS', markText: '躬身让路' } },
];

function toPatrolUnit(patrol: PatrolDef): EnemyUnitDef {
  const kind = kunningPatrolKind(patrol);
  return {
    id: patrol.id,
    kind,
    role: kind === 'guard' ? 'guard' : 'patrol',
    label: kunningPatrolLabel(patrol),
    path: patrol.path,
    speed: patrol.speed,
    ...(patrol.chaseSpeed === undefined ? {} : { chaseSpeed: patrol.chaseSpeed }),
    pauseMs: patrol.pauseMs,
    scanDeg: patrol.scanDeg,
    vision: patrol.vision,
    yieldTo: ['jiangfei'],
    abilities: KUNNING_ABILITIES,
  };
}

const KUNNING_STORY_GUARD_UNITS: readonly EnemyUnitDef[] = KUNNING_STORY_GUARDS.map((guard) => {
  const def = storyGuardPatrolDef(guard);
  return {
    id: def.id,
    kind: 'guard',
    role: 'story',
    label: def.label,
    at: def.path[0] ?? guard.at,
    speed: def.speed,
    pauseMs: def.pauseMs,
    scanDeg: def.scanDeg,
    vision: def.vision,
    facing: guard.facing,
    yieldTo: ['jiangfei'],
    abilities: KUNNING_ABILITIES,
  };
});

/** 13 条普通巡逻 EnemyUnitDef（按 KUNNING_PATROLS 原顺序）。 */
export const KUNNING_PATROL_UNITS: readonly EnemyUnitDef[] = (KUNNING_ROOM.patrols ?? []).map(toPatrolUnit);

/** 2 名剧情哨兵 EnemyUnitDef。 */
export const KUNNING_STORY_GUARD_UNITS_LIST = KUNNING_STORY_GUARD_UNITS;

/** 全部 15 个敌人单位（13 巡逻 + 2 剧情哨兵）。 */
export const KUNNING_ALL_UNITS: readonly EnemyUnitDef[] = [
  ...KUNNING_PATROL_UNITS,
  ...KUNNING_STORY_GUARD_UNITS,
];

export const KUNNING_ENEMIES: EnemyFieldDef = {
  patrols: KUNNING_ALL_UNITS,
  respawn: { defaultMs: KUNNING_RESPAWN_MS },
  disguises: [
    {
      id: 'eunuch',
      label: '太监',
      durationMs: STEALTH_DISGUISE_MS,
    },
  ],
  battleGroups: [
    {
      id: 'kunning.encounter',
      battleId: 'battle.ch01.kunning',
      unitIds: KUNNING_PATROL_UNITS.map((unit) => unit.id),
      returnPoint: 'spawn',
      retryPoint: 'spawn',
    },
    {
      id: 'kunning.gate-breakout',
      battleId: 'battle.ch01.kunning.gate',
      unitIds: KUNNING_STORY_GUARDS.map((guard) => guard.id),
      returnPoint: 'southWestSafe',
      retryPoint: 'southWestSafe',
    },
  ],
  abilities: KUNNING_ABILITIES,
};

export const KUNNING_PATROL_COUNT = KUNNING_PATROL_UNITS.length;
export const KUNNING_STORY_GUARD_COUNT = KUNNING_STORY_GUARD_UNITS.length;

/** 让路提示文案（真值 `KUNNING_NOTICES.jiangfeiYield`；供后续 enemies feature 消费）。 */
export const KUNNING_YIELD_NOTICE = KUNNING_NOTICES.jiangfeiYield;
