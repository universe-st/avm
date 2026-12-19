import { describe, expect, it } from 'vitest';
import {
  CINING_LION_INITIAL,
  CINING_LION_PRESSES,
  CINING_LION_TARGET,
  CINING_PUZZLE_RADII,
  areCiningLionsAligned,
  ciningDirectionName,
  ciningLionAlignedCount,
  ciningLionDirection,
  ciningLionAlignedFlags,
  ciningPuzzleStage,
  completeCiningExit,
  deriveCiningEchoAvailable,
  isCiningNorthArchOpen,
  normalizeCiningDirection,
  openCiningFlowerGate,
  pickCiningPuzzleAction,
  raiseCiningBridge,
  rotateCiningDirection,
  rotateCiningLion,
  syncCiningDoubleBolts,
  unlockCiningBellGate,
  type CiningPuzzleState,
  type CiningPuzzleWorldPoints,
} from '../src/map/core/cining-puzzle';
import {
  CINING_LIONS_INITIAL as SAVE_INITIAL,
  CINING_LIONS_SOLUTION as SAVE_SOLUTION,
  newCiningState,
  type CiningState,
} from '../src/app/cining-state';
import {
  CINING_PUZZLE_ACTION_LABELS,
  CINING_PUZZLE_NOTICES,
  CINING_PUZZLE_OBJECTIVES,
  ciningLionWaterNotice,
  ciningPuzzleActionLabel,
  ciningPuzzleObjective,
} from '../src/story/cining-puzzle';

function fresh(): CiningState {
  return newCiningState();
}

/** 把某尊转到目标（初始朝向 + 设计转动次数）。 */
function turnLionToTarget(state: CiningPuzzleState, index: number, times: number): void {
  for (let i = 0; i < times; i += 1) {
    const result = rotateCiningLion(state, index);
    expect(result.ok).toBe(true);
  }
}

const POINTS: CiningPuzzleWorldPoints = {
  mirror: { x: 1200, y: 4560 },
  echo: { x: 816, y: 4752 },
  lock: { x: 3504, y: 4560 },
  westBridge: { x: 1488, y: 4176 },
  eastBridge: { x: 3216, y: 4176 },
  northGate: { x: 2352, y: 3600 },
  exit: { x: 2736, y: 432 },
  lions: [
    { x: 1968, y: 1872 },
    { x: 2736, y: 1872 },
    { x: 2736, y: 2640 },
    { x: 1968, y: 2640 },
  ],
};

describe('慈宁宫 C4 · 朝向与四狮正解', () => {
  it('方向编号：0 北 / 1 东 / 2 南 / 3 西，顺时针 +1', () => {
    expect(ciningDirectionName(0)).toBe('north');
    expect(ciningDirectionName(1)).toBe('east');
    expect(ciningDirectionName(2)).toBe('south');
    expect(ciningDirectionName(3)).toBe('west');
    expect(rotateCiningDirection(0)).toBe(1);
    expect(rotateCiningDirection(1)).toBe(2);
    expect(rotateCiningDirection(2)).toBe(3);
    expect(rotateCiningDirection(3)).toBe(0);
    expect(normalizeCiningDirection(-1)).toBe(3);
    expect(normalizeCiningDirection(9)).toBe(1);
    expect(normalizeCiningDirection(Number.NaN)).toBe(0);
  });

  it('初始 [北,西,东,南]，正解 [东,南,西,北]，与 C5 状态模块同一份真值', () => {
    expect(CINING_LION_INITIAL).toEqual([0, 3, 1, 2]);
    expect(CINING_LION_TARGET).toEqual([1, 2, 3, 0]);
    expect(SAVE_INITIAL).toEqual(CINING_LION_INITIAL);
    expect(SAVE_SOLUTION).toEqual(CINING_LION_TARGET);
    expect(newCiningState().lions).toEqual([0, 3, 1, 2]);
  });

  it('四尊从初始各按设计次数转动后恰好对齐：1 / 3 / 2 / 2', () => {
    expect(CINING_LION_PRESSES).toEqual([1, 3, 2, 2]);
    CINING_LION_PRESSES.forEach((presses, index) => {
      const state = fresh();
      let alignedCount = 0;
      for (let i = 0; i < presses; i += 1) {
        const result = rotateCiningLion(state, index);
        expect(result.ok).toBe(true);
        if (result.ok) {
          alignedCount = ciningLionAlignedCount(state.lions);
          expect(result.rotation.aligned).toBe(i === presses - 1);
        }
      }
      expect(state.lions[index]).toBe(CINING_LION_TARGET[index]);
      expect(alignedCount).toBe(1);
      // 只对了一尊不算解开，北拱门不开。
      expect(areCiningLionsAligned(state.lions)).toBe(false);
      expect(isCiningNorthArchOpen(state.lions)).toBe(false);
    });
  });

  it('每次只动眼前这一尊：转错不清空其它已正确的狮子', () => {
    const state = fresh();
    turnLionToTarget(state, 0, 1);
    expect(ciningLionDirection(state.lions, 0)).toBe(1);
    // 东北狮转错一次（西 → 北），西北狮仍然对准。
    const wrong = rotateCiningLion(state, 1);
    expect(wrong.ok).toBe(true);
    if (!wrong.ok) return;
    expect(wrong.rotation.from).toBe(3);
    expect(wrong.rotation.to).toBe(0);
    expect(wrong.rotation.aligned).toBe(false);
    expect(ciningLionAlignedFlags(state.lions)).toEqual([true, false, false, false]);
    // 其它两尊保持初始。
    expect(state.lions).toEqual([1, 0, 1, 2]);
    // 转错后随时可再转：北 → 东 → 南，再转两次就恢复对齐（总步数 1+2=3）。
    for (let i = 0; i < 2; i += 1) expect(rotateCiningLion(state, 1).ok).toBe(true);
    expect(state.lions[1]).toBe(2);
    expect(ciningLionAlignedFlags(state.lions)).toEqual([true, true, false, false]);
  });

  it('四尊按任意顺序接通，最后一段补齐才打开北拱门', () => {
    const order: readonly (readonly [number, number])[] = [
      [2, 2],
      [0, 1],
      [3, 2],
      [1, 3],
    ];
    const state = fresh();
    let archOpenedCount = 0;
    let solvedSeen = 0;
    for (const [index, presses] of order) {
      for (let i = 0; i < presses; i += 1) {
        const result = rotateCiningLion(state, index!);
        expect(result.ok).toBe(true);
        if (result.ok) {
          if (result.rotation.solved) solvedSeen += 1;
          if (result.rotation.archOpenedNow) archOpenedCount += 1;
        }
      }
    }
    expect(solvedSeen).toBe(1);
    expect(archOpenedCount).toBe(1);
    expect(areCiningLionsAligned(state.lions)).toBe(true);
    expect(isCiningNorthArchOpen(state.lions)).toBe(true);
  });

  it('四狮定住：解完后任何再转都被拒绝，北拱门不会因误触关上', () => {
    const state = fresh();
    CINING_LION_PRESSES.forEach((presses, index) => turnLionToTarget(state, index, presses));
    expect(areCiningLionsAligned(state.lions)).toBe(true);
    const before = [...state.lions];
    for (let index = 0; index < 4; index += 1) {
      const locked = rotateCiningLion(state, index);
      expect(locked).toEqual({ ok: false, reason: 'lions-locked' });
    }
    expect(state.lions).toEqual(before);
  });

  it('非法石狮下标被拒绝且不改状态', () => {
    const state = fresh();
    for (const bad of [-1, 4, 1.5, Number.NaN]) {
      const result = rotateCiningLion(state, bad);
      expect(result).toEqual({ ok: false, reason: 'invalid-lion' });
    }
    expect(state.lions).toEqual([0, 3, 1, 2]);
  });
});

describe('慈宁宫 C4 · 身份门 / 重映 / 钥匙门', () => {
  it('花门只认掌花太监身份：错身份不开门且状态不变', () => {
    const state = fresh();
    expect(openCiningFlowerGate(state, false)).toEqual({ ok: false, reason: 'identity-mismatch' });
    expect(state.westDoor).toBe(false);
    expect(openCiningFlowerGate(state, true)).toEqual({ ok: true, reason: 'opened' });
    expect(state.westDoor).toBe(true);
    expect(ciningPuzzleStage(state)).toBe('westBridge');
  });

  it('花门一旦打开，之后身份过期也不会再关上', () => {
    const state = fresh();
    openCiningFlowerGate(state, true);
    expect(openCiningFlowerGate(state, false)).toEqual({ ok: true, reason: 'already-open' });
    expect(state.westDoor).toBe(true);
  });

  it('重映条件：已清除掌花太监、花门未开、当前不在伪装期', () => {
    const state = fresh();
    expect(deriveCiningEchoAvailable(state, null)).toBe(false);
    state.cleared = ['flower'];
    expect(deriveCiningEchoAvailable(state, null)).toBe(true);
    expect(deriveCiningEchoAvailable(state, 'flower')).toBe(false);
    expect(deriveCiningEchoAvailable(state, 'east-eunuch-1')).toBe(false);
    expect(deriveCiningEchoAvailable(state, 'gate-guard')).toBe(false);
    state.westDoor = true;
    expect(deriveCiningEchoAvailable(state, null)).toBe(false);
  });

  it('重映可用性不依赖其它守卫是否清除', () => {
    const state = fresh();
    state.cleared = ['guard.a', 'eunuch.b'];
    expect(deriveCiningEchoAvailable(state, null)).toBe(false);
    state.cleared = ['guard.a', 'flower', 'eunuch.b'];
    expect(deriveCiningEchoAvailable(state, null)).toBe(true);
  });

  it('铃门：没有铜钥不开；只有 hasKey 才算持有（地上未拾取的不算）', () => {
    const state = fresh();
    state.keyDrop = { x: 3504, y: 4752 };
    state.cleared = ['key'];
    expect(unlockCiningBellGate(state)).toEqual({ ok: false, reason: 'no-key' });
    expect(state.eastDoor).toBe(false);
    state.hasKey = true;
    expect(unlockCiningBellGate(state)).toEqual({ ok: true, reason: 'unlocked' });
    expect(state.eastDoor).toBe(true);
    expect(unlockCiningBellGate(state)).toEqual({ ok: true, reason: 'already-open' });
  });
});

describe('慈宁宫 C4 · 半桥与双闩', () => {
  it('桥座在各自门后：门未开不能升桥', () => {
    const state = fresh();
    expect(raiseCiningBridge(state, 'west')).toEqual({
      ok: false,
      reason: 'door-closed',
      bothBridges: false,
      boltsOpenedNow: false,
    });
    expect(raiseCiningBridge(state, 'east')).toMatchObject({ ok: false, reason: 'door-closed' });
    expect(state.westBridge).toBe(false);
    expect(state.eastBridge).toBe(false);
    expect(state.northOpen).toBe(false);
  });

  it('西线先通：只升西半桥，双闩与双闩门都不开', () => {
    const state = fresh();
    openCiningFlowerGate(state, true);
    const result = raiseCiningBridge(state, 'west');
    expect(result).toEqual({ ok: true, reason: 'raised', bothBridges: false, boltsOpenedNow: false });
    expect(state.westBridge).toBe(true);
    expect(state.eastBridge).toBe(false);
    expect(state.northOpen).toBe(false);
  });

  it('东线先通：只升东半桥，不能到北庭', () => {
    const state = fresh();
    state.hasKey = true;
    unlockCiningBellGate(state);
    const result = raiseCiningBridge(state, 'east');
    expect(result).toEqual({ ok: true, reason: 'raised', bothBridges: false, boltsOpenedNow: false });
    expect(state.eastBridge).toBe(true);
    expect(state.westBridge).toBe(false);
    expect(state.northOpen).toBe(false);
  });

  it('两桥都升起时双闩自动缩回，只在第二次升起那一拍报告 openedNow', () => {
    const state = fresh();
    openCiningFlowerGate(state, true);
    state.hasKey = true;
    unlockCiningBellGate(state);
    raiseCiningBridge(state, 'west');
    const second = raiseCiningBridge(state, 'east');
    expect(second).toEqual({ ok: true, reason: 'raised', bothBridges: true, boltsOpenedNow: true });
    expect(state.northOpen).toBe(true);
    // 重复按只回 already-raised，不会重复播开门。
    expect(raiseCiningBridge(state, 'west')).toEqual({
      ok: true,
      reason: 'already-raised',
      bothBridges: true,
      boltsOpenedNow: false,
    });
    expect(raiseCiningBridge(state, 'east')).toMatchObject({ reason: 'already-raised', boltsOpenedNow: false });
  });

  it('双闩状态归约：两桥与，可重复调用', () => {
    const state = fresh();
    expect(syncCiningDoubleBolts(state)).toEqual({ bothBridges: false, openedNow: false });
    state.westBridge = true;
    state.eastBridge = true;
    expect(state.northOpen).toBe(false);
    expect(syncCiningDoubleBolts(state)).toEqual({ bothBridges: true, openedNow: true });
    expect(state.northOpen).toBe(true);
    expect(syncCiningDoubleBolts(state)).toEqual({ bothBridges: true, openedNow: false });
    state.eastBridge = false;
    expect(syncCiningDoubleBolts(state)).toEqual({ bothBridges: false, openedNow: false });
    expect(state.northOpen).toBe(false);
  });
});

describe('慈宁宫 C4 · 北出口与目标阶段', () => {
  function solvedState(): CiningState {
    const state = fresh();
    state.westDoor = true;
    state.eastDoor = true;
    state.hasKey = true;
    state.westBridge = true;
    state.eastBridge = true;
    syncCiningDoubleBolts(state);
    CINING_LION_PRESSES.forEach((presses, index) => turnLionToTarget(state, index, presses));
    return state;
  }

  it('初始目标指向西门；东线先做也仍先提示西门（两线顺序自由）', () => {
    const state = fresh();
    expect(ciningPuzzleStage(state)).toBe('westDoor');
    state.hasKey = true;
    unlockCiningBellGate(state);
    raiseCiningBridge(state, 'east');
    expect(ciningPuzzleStage(state)).toBe('westDoor');
  });

  it('目标阶段按 西门→西桥→东门→东桥→四狮→出口 推进', () => {
    const state = fresh();
    expect(ciningPuzzleStage(state)).toBe('westDoor');
    openCiningFlowerGate(state, true);
    expect(ciningPuzzleStage(state)).toBe('westBridge');
    raiseCiningBridge(state, 'west');
    expect(ciningPuzzleStage(state)).toBe('eastDoor');
    state.hasKey = true;
    unlockCiningBellGate(state);
    expect(ciningPuzzleStage(state)).toBe('eastBridge');
    raiseCiningBridge(state, 'east');
    expect(ciningPuzzleStage(state)).toBe('lions');
    CINING_LION_PRESSES.forEach((presses, index) => turnLionToTarget(state, index, presses));
    expect(ciningPuzzleStage(state)).toBe('exit');
  });

  it('北出口只记完成：completed 置真，其余状态不变，可重复查看', () => {
    const state = solvedState();
    const before = {
      westDoor: state.westDoor,
      eastDoor: state.eastDoor,
      westBridge: state.westBridge,
      eastBridge: state.eastBridge,
      northOpen: state.northOpen,
      lions: [...state.lions],
    };
    expect(completeCiningExit(state)).toEqual({ ok: true, reason: 'completed' });
    expect(state.completed).toBe(true);
    expect({
      westDoor: state.westDoor,
      eastDoor: state.eastDoor,
      westBridge: state.westBridge,
      eastBridge: state.eastBridge,
      northOpen: state.northOpen,
      lions: [...state.lions],
    }).toEqual(before);
    expect(completeCiningExit(state)).toEqual({ ok: true, reason: 'already-complete' });
    // 完成后整张图仍可回走：目标只提示已完成，不改通行状态。
    expect(ciningPuzzleStage(state)).toBe('done');
  });

  it('目标文案全部来自 story 表', () => {
    for (const [stage, text] of Object.entries(CINING_PUZZLE_OBJECTIVES)) {
      expect(text.length).toBeGreaterThan(4);
      expect(ciningPuzzleObjective(stage as keyof typeof CINING_PUZZLE_OBJECTIVES)).toBe(text);
    }
    expect(CINING_PUZZLE_OBJECTIVES.westDoor).toContain('照镜');
    expect(CINING_PUZZLE_OBJECTIVES.eastDoor).toContain('铜钥');
    expect(CINING_PUZZLE_OBJECTIVES.lions).toContain('石狮');
    expect(CINING_PUZZLE_OBJECTIVES.exit).toContain('坤宁宫');
  });
});

describe('慈宁宫 C4 · 交互选择（单一判定）', () => {
  const near = (point: { x: number; y: number }) => ({ x: point.x + 8, y: point.y + 6 });

  it('花门未开时，站在镜前得到「照镜验身」', () => {
    const state = fresh();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.mirror), points: POINTS, state })).toBe('mirror');
    expect(ciningPuzzleActionLabel('mirror')).toBe('照镜验身');
  });

  it('花门打开后镜前不再有交互；西桥座可交互', () => {
    const state = fresh();
    openCiningFlowerGate(state, true);
    expect(pickCiningPuzzleAction({ feet: near(POINTS.mirror), points: POINTS, state })).toBeNull();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.westBridge), points: POINTS, state })).toBe('westBridge');
    expect(ciningPuzzleActionLabel('westBridge')).toBe('按下石花');
  });

  it('桥升完后桥座不再重复出现动作', () => {
    const state = fresh();
    openCiningFlowerGate(state, true);
    raiseCiningBridge(state, 'west');
    expect(pickCiningPuzzleAction({ feet: near(POINTS.westBridge), points: POINTS, state })).toBeNull();
  });

  it('门没开时站在桥座旁也不出现升桥动作', () => {
    const state = fresh();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.westBridge), points: POINTS, state })).toBeNull();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.eastBridge), points: POINTS, state })).toBeNull();
  });

  it('铃门：未持钥也能交互（提示没有钥匙），持钥后开锁；开完消失', () => {
    const state = fresh();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.lock), points: POINTS, state })).toBe('lock');
    expect(ciningPuzzleActionLabel('lock')).toBe('开锁');
    state.hasKey = true;
    unlockCiningBellGate(state);
    expect(pickCiningPuzzleAction({ feet: near(POINTS.lock), points: POINTS, state })).toBeNull();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.eastBridge), points: POINTS, state })).toBe('eastBridge');
    expect(ciningPuzzleActionLabel('eastBridge')).toBe('摇铃');
  });

  it('漏窗重映只在 echoAvailable 时出现，且与镜子同处一院时就近取一个', () => {
    const state = fresh();
    state.cleared = ['flower'];
    expect(
      pickCiningPuzzleAction({ feet: near(POINTS.echo), points: POINTS, state, echoAvailable: false }),
    ).toBeNull();
    expect(
      pickCiningPuzzleAction({ feet: near(POINTS.echo), points: POINTS, state, echoAvailable: true }),
    ).toBe('echo');
    // 未传 echoAvailable 时按 derive 规则（已清除、未开门、无人 disguise）→ 可用。
    expect(pickCiningPuzzleAction({ feet: near(POINTS.echo), points: POINTS, state })).toBe('echo');
    // 漏窗与镜子相距超过半径：站在镜前仍是 mirror，不会误触漏窗。
    expect(
      pickCiningPuzzleAction({ feet: near(POINTS.mirror), points: POINTS, state, echoAvailable: true }),
    ).toBe('mirror');
  });

  it('四狮：双闩门未开时狮庭没有交互；开了以后每尊只转眼前这一尊', () => {
    const state = fresh();
    state.westDoor = true;
    state.eastDoor = true;
    state.westBridge = true;
    raiseCiningBridge(state, 'east');
    expect(state.northOpen).toBe(true);
    POINTS.lions.forEach((lion, index) => {
      expect(pickCiningPuzzleAction({ feet: near(lion), points: POINTS, state })).toBe(`lion${index}`);
      expect(ciningPuzzleActionLabel(`lion${index}` as 'lion0')).toBe('转动石狮');
    });
    // 半径只够眼前这一尊：站在西北狮旁不会命中远处的东北狮。
    const nearWest = { x: POINTS.lions[0].x + 60, y: POINTS.lions[0].y };
    expect(pickCiningPuzzleAction({ feet: nearWest, points: POINTS, state })).toBe('lion0');
    const nearEast = { x: POINTS.lions[1].x - 60, y: POINTS.lions[1].y };
    expect(pickCiningPuzzleAction({ feet: nearEast, points: POINTS, state })).toBe('lion1');
  });

  it('四狮全对齐后不再有转动交互，出口才出现「查看去向」', () => {
    const state = fresh();
    state.westDoor = true;
    state.eastDoor = true;
    state.westBridge = true;
    raiseCiningBridge(state, 'east');
    CINING_LION_PRESSES.forEach((presses, index) => turnLionToTarget(state, index, presses));
    for (const lion of POINTS.lions) {
      expect(pickCiningPuzzleAction({ feet: near(lion), points: POINTS, state })).toBeNull();
    }
    expect(pickCiningPuzzleAction({ feet: near(POINTS.exit), points: POINTS, state })).toBe('exit');
    expect(ciningPuzzleActionLabel('exit')).toBe('查看去向');
  });

  it('出口在四狮未解或双闩未开时不出现；完成后仍可重复查看', () => {
    const state = fresh();
    expect(pickCiningPuzzleAction({ feet: near(POINTS.exit), points: POINTS, state })).toBeNull();
    state.westDoor = true;
    state.eastDoor = true;
    state.westBridge = true;
    raiseCiningBridge(state, 'east');
    expect(pickCiningPuzzleAction({ feet: near(POINTS.exit), points: POINTS, state })).toBeNull();
    CINING_LION_PRESSES.forEach((presses, index) => turnLionToTarget(state, index, presses));
    completeCiningExit(state);
    expect(pickCiningPuzzleAction({ feet: near(POINTS.exit), points: POINTS, state })).toBe('exit');
  });

  it('离得太远不触发；半径来自同一张表', () => {
    const state = fresh();
    const far = { x: POINTS.mirror.x, y: POINTS.mirror.y + CINING_PUZZLE_RADII.mirror + 10 };
    expect(pickCiningPuzzleAction({ feet: far, points: POINTS, state })).toBeNull();
    expect(CINING_PUZZLE_RADII.lion).toBeGreaterThan(CINING_PUZZLE_RADII.mirror - 1);
  });

  it('动作名与反馈表齐全、无空串', () => {
    for (const label of Object.values(CINING_PUZZLE_ACTION_LABELS)) {
      expect(label.length).toBeGreaterThanOrEqual(2);
    }
    for (const notice of Object.values(CINING_PUZZLE_NOTICES)) {
      expect(notice.length).toBeGreaterThan(3);
    }
    expect(ciningLionWaterNotice(0)).toContain('西北');
    expect(ciningLionWaterNotice(0)).toContain('东北');
    expect(ciningLionWaterNotice(3)).toContain('西南');
    expect(ciningLionWaterNotice(3)).toContain('西北');
  });
});
