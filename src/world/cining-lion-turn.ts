/**
 * 慈宁宫石狮转向时钟（薄包装）：通用实现在
 * `src/explore/features/puzzles/lion-rotation.ts`（LionTurnClock）与
 * `waterway-geometry.ts`（lionChannelEnds）；保留全部旧导出名与数值契约。
 */
import type { MapPoint } from '../map/types';
import {
  DEFAULT_LION_TURN,
  LionTurnClock,
  lionHeading,
} from '../explore/features/puzzles/lion-rotation';

export { lionHeading };
export { lionChannelEnds } from '../explore/features/puzzles/waterway-geometry';

/** 对应 make-cining-lion-turn.py：北起，顺时针 0/12/24/36，脚底在帧内 y=166。 */
export const LION_TURN = DEFAULT_LION_TURN;
export const LION_FRAME_COUNT = 4 * LION_TURN.framesPerStep;

/** 唯一的表现时钟（慈宁宫图集规格：48 帧 / 单步 420ms）。 */
export class CiningLionTurn extends LionTurnClock {
  constructor() {
    super({
      framesPerStep: LION_TURN.framesPerStep,
      stepMs: LION_TURN.stepMs,
      frameCount: LION_FRAME_COUNT,
    });
  }
}

export type { MapPoint };
