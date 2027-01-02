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
  KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
  kunningGuidePlan,
  type KunningGuideInputState,
} from '../src/map/core/kunning-guide-plan';
import { KUNNING_POINTS } from '../src/map/rooms/ch01-kunning';
import {
  KUNNING_NOTICES,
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
    breakoutSeen: false,
    gateInterrogated: false,
    ...overrides,
  };
}

/** 与 kunningAutoObjective 内部一致的 GuideInput 组装（用于断言单一真值委托）。 */
function guideInputOf(state: KunningPuzzleState): KunningGuideInputState {
  return {
    eavesdropSeen: state.eavesdropSeen === true,
    edictClue: state.edictClue === true,
    aligned: areKunningLionsAligned(state.lions),
    bossDefeated: state.bossDefeated === true,
    jiangfeiForm: state.jiangfeiForm === true,
    completed: state.completed === true,
    breakoutSeen: state.breakoutSeen === true,
    barrierSeen: state.barrierSeen === true,
    gateInterrogated: state.gateInterrogated === true,
    gateWarned: state.gateWarned === true,
  };
}

describe('坤宁宫四狮 · 方向与正解常量', () => {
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

  it('数组顺序 northWest..southWest；初始/正解/按次与相向入池方案一致', () => {
    expect(KUNNING_LION_COUNT).toBe(4);
    expect(KUNNING_LION_ORDER).toEqual([
      'northWest',
      'northEast',
      'southEast',
      'southWest',
    ]);
    expect(KUNNING_LION_INITIAL).toEqual([1, 0, 3, 2]);
    expect(KUNNING_LION_TARGET).toEqual([2, 2, 0, 0]);
    expect(KUNNING_LION_PRESSES).toEqual([1, 2, 1, 2]);
    expect(KUNNING_LION_PRESSES.reduce((sum, n) => sum + n, 0)).toBe(6);
    // 状态模块的别名与纯逻辑同一份常量（不是第二份数值）。
    expect(SAVE_INITIAL).toBe(KUNNING_LION_INITIAL);
    expect(SAVE_SOLUTION).toBe(KUNNING_LION_TARGET);
    expect(newKunningState().lions).toEqual([1, 0, 3, 2]);
  });

  it('正解方向正前方直达两方莲池水面（左池 cols 27–30、右池 cols 34–37），初值四狮无一正解', () => {
    expect(kunningLionAlignedCount(KUNNING_LION_INITIAL)).toBe(0);
    expect(areKunningLionsAligned(KUNNING_LION_INITIAL)).toBe(false);
    expect(areKunningLionsAligned(KUNNING_LION_TARGET)).toBe(true);

    const ponds = [
      { name: '左池', minCol: 27, maxCol: 30, minRow: 39, maxRow: 49 },
      { name: '右池', minCol: 34, maxCol: 37, minRow: 39, maxRow: 49 },
    ];
    const step: Record<number, [number, number]> = {
      0: [0, -1],
      1: [1, 0],
      2: [0, 1],
      3: [-1, 0],
    };
    const expectedPond = [0, 1, 1, 0]; // NW→左池、NE→右池、SE→右池、SW→左池
    for (let i = 0; i < KUNNING_LION_COUNT; i += 1) {
      const [col, row] = KUNNING_POINTS.lions[i]!;
      const dir = KUNNING_LION_TARGET[i]!;
      const [dc, dr] = step[dir]!;
      let hitPond: number | null = null;
      for (let dist = 1; dist <= 16; dist += 1) {
        const c = col + dc * dist;
        const r = row + dr * dist;
        const p = ponds.findIndex(
          (pond) => c >= pond.minCol && c <= pond.maxCol && r >= pond.minRow && r <= pond.maxRow,
        );
        if (p !== -1) {
          hitPond = p;
          break;
        }
      }
      expect(hitPond, `lion ${KUNNING_LION_ORDER[i]} 正前方应直达莲池水面`).toBe(expectedPond[i]);
    }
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

  it('normalizeKunningLions 规整成恰好 4 个 0..3，坏项回落初始值', () => {
    expect(normalizeKunningLions([9, -3, 1.9, 'north' as unknown as number])).toEqual([
      3, 0, 1, 2,
    ]);
    expect(normalizeKunningLions(undefined)).toEqual([...KUNNING_LION_INITIAL]);
    expect(normalizeKunningLions([0, 0, 0, 0, 3, 3, 3, 3])).toEqual([0, 0, 0, 0]);
  });
});

describe('坤宁宫四狮 · 转动、正解与锁定', () => {
  it('从初始对每尊按 PRESSES[i] 次（共 6 次）得到 TARGET，且只转这一尊不会误判全解', () => {
    let totalPresses = 0;
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      const state = fresh();
      const presses = KUNNING_LION_PRESSES[index]!;
      let lastAligned = false;
      for (let i = 0; i < presses; i += 1) {
        totalPresses += 1;
        const result = rotateKunningLion(state, index);
        expect(result.ok).toBe(true);
        expect(result.reason).toBe('rotated');
        expect(result.index).toBe(index);
        expect(result.lions).toBe(state.lions);
        expect(result.from).toBe((KUNNING_LION_INITIAL[index]! + i) % 4);
        expect(result.to).toBe((KUNNING_LION_INITIAL[index]! + i + 1) % 4);
        expect(result.aligned).toBe(i === presses - 1);
        expect(result.solved).toBe(false);
        expect(result.doorOpen).toBe(false);
        expect(result.lions[index]).toBe((KUNNING_LION_INITIAL[index]! + i + 1) % 4);
        if (i < presses - 1) expect(isKunningLionAligned(state.lions, index)).toBe(false);
        lastAligned = result.aligned;
      }
      expect(lastAligned).toBe(true);
      expect(state.lions[index]).toBe(KUNNING_LION_TARGET[index]);
      expect(kunningLionAlignedCount(state.lions)).toBe(1);
      expect(kunningLionAlignedFlags(state.lions).filter(Boolean)).toHaveLength(1);
      expect(areKunningLionsAligned(state.lions)).toBe(false);
      // 其它三尊没被顺手改掉。
      for (let other = 0; other < KUNNING_LION_COUNT; other += 1) {
        if (other !== index) expect(state.lions[other]).toBe(KUNNING_LION_INITIAL[other]);
      }
    }
    expect(totalPresses).toBe(6);
  });

  it('四尊按各自次数转完：全对齐、门开、已对齐后永久定住', () => {
    const state = fresh();
    let last: ReturnType<typeof rotateKunningLion> | null = null;
    for (let index = 0; index < KUNNING_LION_COUNT; index += 1) {
      last = turnLionToTargetWithResult(state, index, KUNNING_LION_PRESSES[index]!);
    }
    expect(state.lions).toEqual([...KUNNING_LION_TARGET]);
    expect(areKunningLionsAligned(state.lions)).toBe(true);
    expect(kunningLionAlignedFlags(state.lions)).toEqual([true, true, true, true]);
    expect(kunningLionAlignedCount(state.lions)).toBe(4);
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
    // 西北已正对南（正解 NW=2），其余保持初始（NE 北 0、SE 西 3、SW 南 2 不对正解北 0）。
    const state = fresh({ lions: [2, 0, 3, 2] });
    expect(kunningLionAlignedCount(state.lions)).toBe(1);
    // 东北按一下（北 0 → 东 1）：西北仍对齐，东北不对（正解南=2）。
    const wrong = rotateKunningLion(state, 1);
    expect(wrong.ok).toBe(true);
    expect(wrong.aligned).toBe(false);
    expect(state.lions[0]).toBe(2);
    expect(state.lions[1]).toBe(1);
    expect(state.lions).toEqual([2, 1, 3, 2]);
    expect(kunningLionAlignedFlags(state.lions)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    // 东北再按 1 次就到正解南（北 0 → 东 1 → 南 2）。
    const r1 = rotateKunningLion(state, 1); // 1 → 2
    expect(r1.aligned).toBe(true);
    expect(kunningLionAlignedCount(state.lions)).toBe(2);
    expect(state.lions[0]).toBe(2);
    expect(state.lions[1]).toBe(2);
  });

  it('线索前置：未得手谕 canRotate=false，rotate 拒绝且不改朝向；eavesdropSeen 由场景取得 edictClue 前置保证', () => {
    const state = fresh({ eavesdropSeen: false, edictClue: false });
    expect(canRotateKunningLion(state)).toBe(false);
    const result = rotateKunningLion(state, 0);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-clue');
    expect(result.aligned).toBe(false);
    expect(result.solved).toBe(false);
    expect(result.from).toBe(1);
    expect(result.to).toBe(1);
    expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
    // 未偷听但脏数据已有 edictClue 时，canRotateKunningLion 规则本身只看 edictClue（规则不变）。
    expect(canRotateKunningLion({ ...state, edictClue: true })).toBe(true);
    // 正常流程：偷听后取得手谕（eavesdropSeen && edictClue），同一状态就能转。
    state.eavesdropSeen = true;
    state.edictClue = true;
    expect(canRotateKunningLion(state)).toBe(true);
    const firstTurn = rotateKunningLion(state, 0);
    expect(firstTurn.ok).toBe(true);
    expect(firstTurn.to).toBe(2); // 东 1 → 南 2，正对左池，西北这一尊对齐
    expect(firstTurn.aligned).toBe(true);
    expect(state.lions[0]).toBe(2);
  });

  it('裸数组入参：不校验线索、返回新数组且不改原数组；非法 index 拒绝', () => {
    const initial = [...KUNNING_LION_INITIAL];
    const result = rotateKunningLion(initial, 0);
    expect(result.ok).toBe(true);
    expect(result.reason).toBe('rotated');
    expect(result.from).toBe(1);
    expect(result.to).toBe(2);
    expect(result.aligned).toBe(true); // NW 东 1 → 南 2 即达正解
    expect(result.solved).toBe(false);
    // 已全对齐的数组 → 拒绝再转（锁定）。
    const wrapped = rotateKunningLion([...KUNNING_LION_TARGET], 0);
    expect(wrapped.ok).toBe(false);
    expect(wrapped.reason).toBe('lions-locked');
    expect(wrapped.lions).toEqual([...KUNNING_LION_TARGET]);
    for (const bad of [-1, 4, 6, 1.5, Number.NaN]) {
      const state = fresh();
      const rejected = rotateKunningLion(state, bad);
      expect(rejected.ok).toBe(false);
      expect(rejected.reason).toBe('invalid-lion');
      expect(rejected.from).toBeNull();
      expect(rejected.to).toBeNull();
      expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
    }
    expect(initial).toEqual([...KUNNING_LION_INITIAL]);
  });

  it('kunningLionDirection 缺项回落初始值并规范化', () => {
    expect(kunningLionDirection([], 0)).toBe(1);
    expect(kunningLionDirection([], 1)).toBe(0);
    expect(kunningLionDirection([], 2)).toBe(3);
    expect(kunningLionDirection([], 3)).toBe(2);
    expect(kunningLionDirection([9, -1], 0)).toBe(1);
    expect(kunningLionDirection([9, -1], 1)).toBe(3);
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
  it('kunningPuzzleStage 保留 8 段粗粒度兼容映射：未偷听=findClue；已偷听未得手谕=edict', () => {
    expect(kunningPuzzleStage(newKunningState())).toBe('findClue');
    expect(
      kunningPuzzleStage({ ...newKunningState(), eavesdropSeen: true }),
    ).toBe('edict');
    // 即使四狮脏数据全对齐，只要还没偷听/没得手谕，仍按先决条件指向前面的步骤。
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
    // 转错中的四狮仍回到泉池。
    expect(
      kunningPuzzleStage({ ...base, lions: [0, 0, 3, 1] }),
    ).toBe('fountain');
  });

  it('已对齐未击败 Boss：未看过 2-B=barrier（过心防），看过=boss（战蒋妃）', () => {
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
    expect(
      kunningPuzzleStage({ ...newKunningState(), jiangfeiForm: true }),
    ).toBe('gate');
    expect(kunningPuzzleStage({ ...cleared, jiangfeiForm: true, completed: true })).toBe('done');
    expect(kunningPuzzleStage({ ...newKunningState(), completed: true })).toBe('done');
    expect(kunningPuzzleStage({ lions: [...KUNNING_LION_INITIAL], completed: true })).toBe('done');
  });

  it('KUNNING_OBJECTIVES 覆盖全部 8 个阶段且文案与契约一致', () => {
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
    expect(KUNNING_OBJECTIVES).toEqual({
      findClue: '去东北边的养心殿偏门看看',
      edict: '去东边墙外翻翻那些废纸',
      fountain: '回前庭莲池，瞧瞧那四尊石狮',
      barrier: '四狮引水已成，去正殿内门',
      boss: '四狮引水已成，去正殿内门',
      form: '接过蒋妃的样貌，稳住这身化身',
      gate: '以蒋妃的模样去养心殿偏门',
      done: '穿过东北偏门，前往养心殿',
    });
  });

  it('kunningAutoObjective 委托 kunningGuidePlan（单一真值，disguised / disguiseTile 可选默认一致）', () => {
    const cases: readonly Partial<KunningPuzzleState>[] = [
      {},
      { breakoutSeen: true },
      { gateInterrogated: true },
      { barrierSeen: true },
      { eavesdropSeen: true },
      { eavesdropSeen: true, edictClue: true },
      { eavesdropSeen: true, edictClue: true, lions: [...KUNNING_LION_TARGET] },
      {
        eavesdropSeen: true,
        edictClue: true,
        lions: [...KUNNING_LION_TARGET],
        bossDefeated: true,
      },
      {
        eavesdropSeen: true,
        edictClue: true,
        lions: [...KUNNING_LION_TARGET],
        bossDefeated: true,
        jiangfeiForm: true,
      },
      { completed: true },
    ];
    for (const overrides of cases) {
      const state: KunningPuzzleState = { ...newKunningState(), ...overrides };
      for (const disguised of [false, true]) {
        const customTile: readonly [number, number] = [54, 24];
        expect(kunningAutoObjective(state, disguised, customTile)).toBe(
          kunningGuidePlan({
            state: guideInputOf(state),
            disguised,
            disguiseTile: customTile,
          }).objective,
        );
        // 默认参数：disguised=false、disguiseTile=偏门外参考格
        expect(kunningAutoObjective(state)).toBe(
          kunningGuidePlan({
            state: guideInputOf(state),
            disguised: false,
            disguiseTile: KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
          }).objective,
        );
      }
    }

    // 关键引导分支的具体句子（不走旧 KUNNING_OBJECTIVES 粗映射）。
    const initial = { ...newKunningState() };
    expect(kunningAutoObjective(initial)).toBe('去东北边的养心殿偏门看看');
    expect(kunningAutoObjective({ ...initial, gateWarned: true })).toBe(
      '弄一身太监行头，好混到偏门前',
    );
    expect(kunningAutoObjective(initial, true)).toBe(
      '趁行头未散，赶往养心殿偏门',
    );
    // 突围后即使没伪装也指去正殿内门，不再停在偏门。
    expect(kunningAutoObjective({ ...initial, breakoutSeen: true, gateInterrogated: true })).toBe(
      '去坤宁宫找蒋妃娘娘',
    );
    // 撞心防后只给文字找线索（无箭头），不再直接点西墙偷听。
    expect(kunningAutoObjective({ ...initial, gateInterrogated: true, barrierSeen: true })).toBe(
      '在坤宁宫里找找打开内门的法子',
    );
    // 老档已偷听但未突围：去废谕堆而不是被卡回 Act 1。
    expect(kunningAutoObjective({ ...initial, eavesdropSeen: true })).toBe(
      KUNNING_OBJECTIVES.edict,
    );
    // 四狮对齐后去正殿内门迎战蒋妃（即使 barrierSeen 尚未置位）。
    expect(
      kunningAutoObjective({
        ...initial,
        eavesdropSeen: true,
        edictClue: true,
        lions: [...KUNNING_LION_TARGET],
      }),
    ).toBe('四狮引水已成，去正殿内门');
  });

  it('KUNNING_NOTICES 与新水系/朱线箭头口径一致，无「圈外」「六狮」「爱心」残留', () => {
    expect(KUNNING_NOTICES.lionMisaligned).toBe('水柱洒在岸边青砖上，没能流进莲池。');
    expect(KUNNING_NOTICES.lionAligned).toBe('水柱稳稳注进莲池，这一道引对了。');
    expect(KUNNING_NOTICES.lionsSolved).toBe('四股清流齐汇莲池，水脉贯通！');
    expect(KUNNING_NOTICES.clueFound).toBe('手谕背面画着两方莲池与四枚朱圈，圈旁朱箭头各自指明朝向。');
    expect(KUNNING_NOTICES.draftEmpty).toBe('这张废稿刚才已经翻过了。');
    expect(KUNNING_NOTICES.draftRead).toBe('翻过一张写了一半的废稿。');
    expect(KUNNING_NOTICES.completedStillExplore).toBe('坤宁宫仍可自由探索；从东北偏门可前往养心殿。');
    for (const text of [
      ...Object.values(KUNNING_NOTICES),
      ...Object.values(KUNNING_OBJECTIVES),
    ]) {
      expect(text).not.toContain('圈外');
      expect(text).not.toContain('六狮');
      expect(text).not.toContain('爱心');
    }
  });

  it('completeKunningGate 只登记完成并幂等', () => {
    const state = fresh();
    expect(completeKunningGate(state)).toEqual({ ok: true, reason: 'completed' });
    expect(state.completed).toBe(true);
    expect(completeKunningGate(state)).toEqual({ ok: true, reason: 'already-complete' });
    // 不顺手替调用方改四狮或 Boss 字段（一致性由持久化层的 sanitize 保证）。
    expect(state.lions).toEqual([...KUNNING_LION_INITIAL]);
    expect(state.bossDefeated).toBe(false);
    expect(state.jiangfeiForm).toBe(false);
  });

  it('kunningRoomState：内门由四狮对齐派生，偏门由 completed 派生', () => {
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
