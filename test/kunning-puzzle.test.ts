import { describe, expect, it } from 'vitest';
import {
  KUNNING_LION_COUNT,
  KUNNING_LION_INITIAL,
  KUNNING_LION_ORDER,
  KUNNING_LION_PRESSES,
  KUNNING_LION_TARGET,
  areKunningLionsAligned,
  canRotateKunningLion,
  completeKunningGate,
  isKunningLionAligned,
  kunningAutoObjective,
  kunningDirectionName,
  kunningLionAlignedCount,
  kunningLionAlignedFlags,
  kunningLionDirection,
  kunningPuzzleStage,
  normalizeKunningDirection,
  normalizeKunningLions,
  rotateKunningDirection,
  rotateKunningLion,
  type KunningPuzzleStage,
  type KunningPuzzleState,
} from '../src/map/core/kunning-puzzle';
import {
  KUNNING_OBJECTIVES,
  kunningObjectiveFor,
} from '../src/story/kunning-text';
import {
  KUNNING_LIONS_INITIAL as SAVE_INITIAL,
  KUNNING_LIONS_SOLUTION as SAVE_SOLUTION,
  kunningRoomState,
  newKunningState,
} from '../src/app/kunning-state';

/** 可转动的初始机关状态（默认已拿到手谕；单独测线索前置时再覆盖）。 */
function fresh(overrides: Partial<KunningPuzzleState> = {}): KunningPuzzleState {
  return {
    ...newKunningState(),
    edictClue: true,
    lions: [...KUNNING_LION_INITIAL],
    ...overrides,
  };
}

describe('坤宁宫六狮 · 方向与正解常量', () => {
  it('方向编号：0 北 / 1 东 / 2 南 / 3 西，顺时针 +1', () => {
    expect(kunningDirectionName(0)).toBe('north');
    expect(kunningDirectionName(1)).toBe('east');
    expect(kunningDirectionName(2)).toBe('south');
    expect(kunningDirectionName(3)).toBe('west');
    expect(rotateKunningDirection(0)).toBe(1);
    expect(rotateKunningDirection(1)).toBe(2);
    expect(rotateKunningDirection(2)).toBe(3);
    expect(rotateKunningDirection(3)).toBe(0);
    expect(normalizeKunningDirection(-1)).toBe(3);
    expect(normalizeKunningDirection(9)).toBe(1);
    expect(normalizeKunningDirection(2.9)).toBe(2);
    expect(normalizeKunningDirection(Number.NaN)).toBe(0);
  });

  it('数组顺序 upperLeft..lowerRight；初始/正解/按次与方案一致', () => {
    expect(KUNNING_LION_COUNT).toBe(6);
    expect(KUNNING_LION_ORDER).toEqual([
      'upperLeft',
      'upperRight',
      'middleLeft',
      'middleRight',
      'lowerLeft',
      'lowerRight',
    ]);
    expect(KUNNING_LION_INITIAL).toEqual([1, 2, 0, 3, 2, 0]);
    expect(KUNNING_LION_TARGET).toEqual([0, 0, 3, 1, 1, 3]);
    expect(KUNNING_LION_PRESSES).toEqual([3, 2, 3, 2, 3, 3]);
    // 状态模块的别名与纯逻辑同一份常量（不是第二份数值）。
    expect(SAVE_INITIAL).toBe(KUNNING_LION_INITIAL);
    expect(SAVE_SOLUTION).toBe(KUNNING_LION_TARGET);
    expect(newKunningState().lions).toEqual([1, 2, 0, 3, 2, 0]);
  });

  it('初始每尊都不在正解；逐项按 PRESSES[i] 次恰好 +PRESSES[i] mod 4 到 TARGET[i]', () => {
    expect(KUNNING_LION_PRESSES).toHaveLength(KUNNING_LION_COUNT);
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      expect(KUNNING_LION_INITIAL[index]).not.toBe(KUNNING_LION_TARGET[index]);
      expect(
        (KUNNING_LION_INITIAL[index]! + KUNNING_LION_PRESSES[index]!) % 4,
      ).toBe(KUNNING_LION_TARGET[index]);
      expect(KUNNING_LION_PRESSES[index]).toBeGreaterThanOrEqual(1);
      expect(KUNNING_LION_PRESSES[index]).toBeLessThanOrEqual(3);
    }
  });

  it('normalizeKunningLions 规整成恰好 6 个 0..3，坏项回落初始值', () => {
    expect(normalizeKunningLions([9, -3, 1.9, 'north' as unknown as number])).toEqual([
      3, 0, 1, 3, 2, 0,
    ]);
    expect(normalizeKunningLions(undefined)).toEqual([1, 2, 0, 3, 2, 0]);
    expect(normalizeKunningLions([0, 0, 0, 0, 0, 0, 3, 3])).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('坤宁宫六狮 · 转动、正解与锁定', () => {
  it('从初始对每尊按 PRESSES[i] 次得到 TARGET，且只转这一尊不会误判全解', () => {
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      const state = fresh();
      const presses = KUNNING_LION_PRESSES[index]!;
      let lastAligned = false;
      for (let i = 0; i < presses; i += 1) {
        const result = rotateKunningLion(state, index);
        expect(result.ok).toBe(true);
        expect(result.reason).toBe('rotated');
        expect(result.index).toBe(index);
        expect(result.lions).toBe(state.lions);
        expect(result.from).toBe(
          (KUNNING_LION_INITIAL[index]! + i) % 4,
        );
        expect(result.to).toBe((KUNNING_LION_INITIAL[index]! + i + 1) % 4);
        expect(result.aligned).toBe(i === presses - 1);
        expect(result.solved).toBe(false);
        expect(result.doorOpen).toBe(false);
        expect(result.lions[index]).toBe(
          (KUNNING_LION_INITIAL[index]! + i + 1) % 4,
        );
        if (i < presses - 1) expect(isKunningLionAligned(state.lions, index)).toBe(false);
        lastAligned = result.aligned;
      }
      expect(lastAligned).toBe(true);
      expect(state.lions[index]).toBe(KUNNING_LION_TARGET[index]);
      expect(kunningLionAlignedCount(state.lions)).toBe(1);
      expect(kunningLionAlignedFlags(state.lions).filter(Boolean)).toHaveLength(1);
      expect(areKunningLionsAligned(state.lions)).toBe(false);
      // 其它五尊没被顺手改掉。
      for (let other = 0; other < KUNNING_LION_COUNT; other += 1) {
        if (other !== index) expect(state.lions[other]).toBe(KUNNING_LION_INITIAL[other]);
      }
    }
  });

  it('六尊按各自次数转完：全对齐、门开、已对齐后永久定住', () => {
    const state = fresh();
    let last: ReturnType<typeof rotateKunningLion> | null = null;
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      last = turnLionToTargetWithResult(state, index, KUNNING_LION_PRESSES[index]!);
    }
    expect(state.lions).toEqual([...KUNNING_LION_TARGET]);
    expect(areKunningLionsAligned(state.lions)).toBe(true);
    expect(kunningLionAlignedFlags(state.lions)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(kunningLionAlignedCount(state.lions)).toBe(6);
    // 最后一尊转完的那一拍就报全解 + 开门。
    expect(last?.solved).toBe(true);
    expect(last?.doorOpen).toBe(true);

    // 已解后拒绝再转：任何一尊都不能再动，状态保持全对齐。
    expect(canRotateKunningLion(state)).toBe(false);
    const before = [...state.lions];
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      const locked = rotateKunningLion(state, index);
      expect(locked.ok).toBe(false);
      expect(locked.reason).toBe('lions-locked');
      expect(locked.solved).toBe(true);
      expect(locked.doorOpen).toBe(true);
      expect(locked.aligned).toBe(true);
    }
    expect(state.lions).toEqual(before);
    expect(state.lions).toEqual([...KUNNING_LION_TARGET]);
  });

  it('每尊单独按错（按满 4 次回到初始）不误判对齐，也不会被其它几尊带偏', () => {
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      const state = fresh();
      for (let i = 0; i < 4; i += 1) {
        const result = rotateKunningLion(state, index);
        expect(result.ok).toBe(true);
        // 按满 4 次会经过一次正解朝向（第 PRESSES[index] 次），但绝不会误判全解/开门。
        expect(result.aligned).toBe(i + 1 === KUNNING_LION_PRESSES[index]);
        expect(result.solved).toBe(false);
        expect(result.doorOpen).toBe(false);
        expect(isKunningLionAligned(state.lions, index)).toBe(
          i + 1 === KUNNING_LION_PRESSES[index],
        );
      }
      expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
      expect(kunningLionAlignedCount(state.lions)).toBe(0);
      expect(areKunningLionsAligned(state.lions)).toBe(false);
    }
  });

  it('只动点中的那一尊：已摆正的狮子不会因为转另一尊而被打乱', () => {
    // 上左已正对北，其余保持初始。
    const state = fresh({ lions: [0, 2, 0, 3, 2, 0] });
    expect(kunningLionAlignedCount(state.lions)).toBe(1);
    // 上右按错一下（南 → 西）：上左仍对齐，上右不对。
    const wrong = rotateKunningLion(state, 1);
    expect(wrong.ok).toBe(true);
    expect(wrong.aligned).toBe(false);
    expect(state.lions[0]).toBe(0);
    expect(state.lions[1]).toBe(3);
    expect(kunningLionAlignedFlags(state.lions)).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    // 上右再按 1 次就回到正解（初始 2 → 错按到 3 → 再按到 0）。
    const r1 = rotateKunningLion(state, 1); // 3 → 0
    expect(r1.aligned).toBe(true);
    expect(kunningLionAlignedCount(state.lions)).toBe(2);
    expect(state.lions[0]).toBe(0);
  });

  it('线索前置：未得手谕 canRotate=false，rotate 拒绝且不改朝向', () => {
    const state = fresh({ edictClue: false });
    expect(canRotateKunningLion(state)).toBe(false);
    const result = rotateKunningLion(state, 0);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-clue');
    expect(result.aligned).toBe(false);
    expect(result.solved).toBe(false);
    expect(result.from).toBe(1);
    expect(result.to).toBe(1);
    expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
    // 拿到手谕后同一状态就能转。
    state.edictClue = true;
    expect(canRotateKunningLion(state)).toBe(true);
    expect(rotateKunningLion(state, 0).ok).toBe(true);
    expect(state.lions[0]).toBe(2);
  });

  it('裸数组入参：不校验线索、返回新数组且不改原数组；非法 index 拒绝', () => {
    const initial = [...KUNNING_LION_INITIAL];
    const result = rotateKunningLion(initial, 0);
    expect(result.ok).toBe(true);
    expect(result.reason).toBe('rotated');
    expect(result.from).toBe(1);
    expect(result.to).toBe(2);
    expect(result.aligned).toBe(false);
    expect(result.solved).toBe(false);
    // 已全对齐的数组 → 拒绝再转（锁定）。
    const wrapped = rotateKunningLion([...KUNNING_LION_TARGET], 0);
    expect(wrapped.ok).toBe(false);
    expect(wrapped.reason).toBe('lions-locked');
    expect(wrapped.lions).toEqual([...KUNNING_LION_TARGET]);
    for (const bad of [-1, 6, 1.5, Number.NaN]) {
      const state = fresh();
      const rejected = rotateKunningLion(state, bad);
      expect(rejected.ok).toBe(false);
      expect(rejected.reason).toBe('invalid-lion');
      expect(rejected.from).toBeNull();
      expect(rejected.to).toBeNull();
      expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
    }
  });

  it('kunningLionDirection 缺项回落初始值并规范化', () => {
    expect(kunningLionDirection([], 0)).toBe(1);
    expect(kunningLionDirection([9, -1], 0)).toBe(1);
    expect(kunningLionDirection([9, -1], 1)).toBe(3);
    expect(kunningLionDirection([], 2)).toBe(0);
    expect(kunningLionDirection([], 5)).toBe(0);
  });
});

function turnLionToTargetWithResult(
  state: KunningPuzzleState,
  index: number,
  times: number,
): ReturnType<typeof rotateKunningLion> {
  let result = rotateKunningLion(state, index);
  for (let i = 1; i < times; i += 1) {
    result = rotateKunningLion(state, index);
  }
  return result;
}

describe('坤宁宫阶段映射与 HUD 目标行', () => {
  it('未偷听=findClue（找线索）；已偷听未得手谕=edict（去废谕堆）', () => {
    expect(kunningPuzzleStage(newKunningState())).toBe('findClue');
    expect(
      kunningPuzzleStage({ ...newKunningState(), eavesdropSeen: true }),
    ).toBe('edict');
    // 即使六狮脏数据全对齐，只要还没偷听/没得手谕，仍按先决条件指向前面的步骤。
    expect(
      kunningPuzzleStage({
        ...newKunningState(),
        lions: [...KUNNING_LION_TARGET],
      }),
    ).toBe('findClue');
    expect(
      kunningPuzzleStage({
        ...newKunningState(),
        lions: [...KUNNING_LION_TARGET],
        eavesdropSeen: true,
      }),
    ).toBe('edict');
  });

  it('得手谕未对齐（含未看 4-A）=fountain（回泉池）', () => {
    const base = {
      ...newKunningState(),
      eavesdropSeen: true,
      edictClue: true,
    };
    expect(kunningPuzzleStage(base)).toBe('fountain');
    expect(kunningPuzzleStage({ ...base, lionIntroSeen: true })).toBe('fountain');
    // 转错中的六狮仍回到泉池。
    expect(
      kunningPuzzleStage({ ...base, lions: [0, 0, 3, 1, 1, 0] }),
    ).toBe('fountain');
  });

  it('已对齐未击败 Boss：未看过 2-B=barrier（过心防），看过= boss（战蒋妃）', () => {
    const aligned = {
      ...newKunningState(),
      eavesdropSeen: true,
      edictClue: true,
      lionIntroSeen: true,
      lions: [...KUNNING_LION_TARGET],
    };
    expect(kunningPuzzleStage(aligned)).toBe('barrier');
    expect(kunningPuzzleStage({ ...aligned, barrierSeen: false })).toBe('barrier');
    expect(kunningPuzzleStage({ ...aligned, barrierSeen: true })).toBe('boss');
    // 已对齐但 bossDefeated 还没到 → 不会提前进 form/gate。
    expect(kunningPuzzleStage({ ...aligned, barrierSeen: true, bossDefeated: false })).toBe('boss');
  });

  it('bossDefeated 未变身=form；变身后未通关=gate；completed=done', () => {
    const cleared = {
      ...newKunningState(),
      eavesdropSeen: true,
      edictClue: true,
      barrierSeen: true,
      lions: [...KUNNING_LION_TARGET],
      bossDefeated: true,
    };
    expect(kunningPuzzleStage(cleared)).toBe('form');
    expect(kunningPuzzleStage({ ...cleared, jiangfeiForm: true })).toBe('gate');
    // 蒋妃形态（即便 bossDefeated 字段缺失）也直接进 gate。
    expect(
      kunningPuzzleStage({ ...newKunningState(), jiangfeiForm: true }),
    ).toBe('gate');
    expect(kunningPuzzleStage({ ...cleared, jiangfeiForm: true, completed: true })).toBe('done');
    // completed 优先于一切（坏档只剩 completed 也指向 done）。
    expect(kunningPuzzleStage({ ...newKunningState(), completed: true })).toBe('done');
    expect(kunningPuzzleStage({ lions: [...KUNNING_LION_INITIAL], completed: true })).toBe('done');
  });

  it('KUNNING_OBJECTIVES 覆盖全部 8 个阶段，kunningAutoObjective 与阶段一一对应', () => {
    const stages: readonly KunningPuzzleStage[] = [
      'findClue',
      'edict',
      'fountain',
      'barrier',
      'boss',
      'form',
      'gate',
      'done',
    ];
    expect(Object.keys(KUNNING_OBJECTIVES).sort()).toEqual([...stages].sort());
    for (const stage of stages) {
      const objective = kunningObjectiveFor(stage);
      expect(objective).toBe(KUNNING_OBJECTIVES[stage]);
      expect(objective.length).toBeGreaterThan(0);
    }
    expect(KUNNING_OBJECTIVES.findClue.length).toBeGreaterThan(0);
    expect(KUNNING_OBJECTIVES.edict).toBe('前往东宫墙外巷的废谕堆查看');
    expect(KUNNING_OBJECTIVES.fountain).toBe('带着手谕回坤宁宫前庭的泉池查看');
    expect(KUNNING_OBJECTIVES.gate).toBe('以蒋妃身份前往养心殿偏门');

    const cases: readonly [Partial<KunningPuzzleState>, KunningPuzzleStage][] = [
      [{}, 'findClue'],
      [{ eavesdropSeen: true }, 'edict'],
      [{ eavesdropSeen: true, edictClue: true }, 'fountain'],
      [
        { eavesdropSeen: true, edictClue: true, lions: [...KUNNING_LION_TARGET] },
        'barrier',
      ],
      [
        {
          eavesdropSeen: true,
          edictClue: true,
          lions: [...KUNNING_LION_TARGET],
          barrierSeen: true,
        },
        'boss',
      ],
      [
        {
          eavesdropSeen: true,
          edictClue: true,
          lions: [...KUNNING_LION_TARGET],
          bossDefeated: true,
        },
        'form',
      ],
      [
        {
          eavesdropSeen: true,
          edictClue: true,
          lions: [...KUNNING_LION_TARGET],
          bossDefeated: true,
          jiangfeiForm: true,
        },
        'gate',
      ],
      [{ completed: true }, 'done'],
    ];
    for (const [overrides, stage] of cases) {
      // 阶段判定用新周目默认（edictClue=false），逐条只开需要的字段。
      const state: KunningPuzzleState = { ...newKunningState(), ...overrides };
      expect(kunningPuzzleStage(state)).toBe(stage);
      expect(kunningAutoObjective(state)).toBe(KUNNING_OBJECTIVES[stage]);
    }
  });

  it('completeKunningGate 只登记完成并幂等', () => {
    const state = fresh();
    expect(completeKunningGate(state)).toEqual({ ok: true, reason: 'completed' });
    expect(state.completed).toBe(true);
    expect(completeKunningGate(state)).toEqual({ ok: true, reason: 'already-complete' });
    // 不顺手替调用方改六狮或 Boss 字段（一致性由持久化层的 sanitize 保证）。
    expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
    expect(state.bossDefeated).toBe(false);
    expect(state.jiangfeiForm).toBe(false);
  });

  it('kunningRoomState：内门由六狮对齐派生，偏门由 completed 派生', () => {
    const open = fresh({
      eavesdropSeen: true,
      edictClue: true,
      lions: [...KUNNING_LION_TARGET],
      barrierSeen: true,
      bossDefeated: true,
      jiangfeiForm: true,
      completed: true,
    });
    expect(kunningRoomState(newKunningState())).toEqual({
      innerOpen: false,
      yangxinOpen: false,
    });
    expect(kunningRoomState(fresh({ lions: [...KUNNING_LION_TARGET] }))).toEqual({
      innerOpen: true,
      yangxinOpen: false,
    });
    expect(kunningRoomState(fresh({ completed: true }))).toEqual({
      innerOpen: false,
      yangxinOpen: true,
    });
    expect(kunningRoomState(open)).toEqual({ innerOpen: true, yangxinOpen: true });
  });
});
