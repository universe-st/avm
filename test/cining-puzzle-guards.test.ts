import { describe, expect, it } from 'vitest';
import { newCiningState } from '../src/app/cining-state';
import {
  ciningPuzzleStage,
  rotateCiningLion,
  type CiningPuzzleState,
} from '../src/map/core/cining-puzzle';

function missingLions(): CiningPuzzleState {
  return { ...newCiningState(), lions: undefined } as unknown as CiningPuzzleState;
}

describe('C4 石狮缺省状态的防御', () => {
  it.each([undefined, null, []])('lions=%s 时旋转不抛错并按初始朝向起转', (lions) => {
    const state = { ...newCiningState(), lions } as unknown as CiningPuzzleState;
    const result = rotateCiningLion(state, 0);
    expect(result.ok).toBe(true);
    expect(state.lions).toHaveLength(4);
    expect(state.lions[0]).toBe(1);
  });

  it('阶段判定遇到缺失/空 lions 视为未解，不能误报出口', () => {
    const solvedDoors = {
      ...missingLions(),
      westDoor: true,
      eastDoor: true,
      westBridge: true,
      eastBridge: true,
      completed: false,
    };
    expect(ciningPuzzleStage(solvedDoors)).toBe('lions');
    expect(ciningPuzzleStage({ ...solvedDoors, lions: [] })).toBe('lions');
  });
});
