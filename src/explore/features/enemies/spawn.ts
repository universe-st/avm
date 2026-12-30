import type Phaser from 'phaser';
import { CiningEnemyActor } from '../../../actors/cining-enemy';
import type { CiningEnemySpec } from '../../../map/core/cining-enemy-roles';
import { PatrolUnit } from '../../../map/core/patrol';
import { CINING_ENEMY_FOOT } from '../../../map/player-foot';
import type { RoomDef } from '../../../map/types';

/** 场上单位的共享构造（`PatrolUnit` + 演员），供通用重刷/新增路径复用。 */
export interface SpawnedEnemyBody {
  readonly unit: PatrolUnit;
  readonly actor: CiningEnemyActor;
}

export function spawnEnemyBody(
  scene: Phaser.Scene,
  room: RoomDef,
  spec: CiningEnemySpec,
  reduced: boolean,
  foot = CINING_ENEMY_FOOT,
): SpawnedEnemyBody {
  const unit = new PatrolUnit(room, spec.def, foot);
  const actor = new CiningEnemyActor(scene, room, spec, unit, { reduced });
  return { unit, actor };
}
