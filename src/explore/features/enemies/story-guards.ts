import type { Facing, PatrolDef } from '../../../map/types';

/** 剧情哨兵定义（不参与巡逻，不进 PatrolDefs；站桩 + 面向）。 */
export interface StoryGuardDef {
  readonly id: string;
  readonly kind: 'guard';
  readonly label: string;
  readonly at: readonly [number, number];
  readonly facing: Facing;
}

export interface StoryGuardsConfig {
  readonly guards: readonly StoryGuardDef[];
  /** 蒋妃形态让路时头顶标记文案（如「躬身让路」）。 */
  readonly markText: string;
}

/** 剧情哨兵 → 站桩巡逻定义（与 `ciningSpecFor` 对齐：金吾卫 / 金吾卫）。 */
export function storyGuardPatrolDef(def: StoryGuardDef): PatrolDef {
  return {
    id: def.id,
    kind: 'guard',
    label: def.label,
    path: [def.at],
    speed: 0,
    pauseMs: 0,
    scanDeg: 0,
    vision: { fovDeg: 80, rangeTiles: 4.5 },
  };
}
