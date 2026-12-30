import { describe, expect, it } from 'vitest';
import {
  KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
  isKunningGuideDirectionConsistent,
  kunningGuidePlan,
  type KunningGuideInputState,
  type KunningGuideKey,
  type KunningGuidePlan,
} from '../src/map/core/kunning-guide-plan';
import {
  areKunningLionsAligned,
  kunningAutoObjective,
  rotateKunningLion,
} from '../src/map/core/kunning-puzzle';
import { KUNNING_LION_PRESSES } from '../src/map/core/kunning-puzzle';
import { KUNNING_POINTS } from '../src/map/rooms/ch01-kunning';
import { KUNNING_OBJECTIVES } from '../src/story/kunning-text';
import { newKunningState, type KunningState } from '../src/app/kunning-state';

const DISGUISE_TILE: readonly [number, number] = [56, 24]; // 偏门 [56,20] 外巷道，东北象限

function baseInput(overrides: Partial<KunningGuideInputState> = {}): KunningGuideInputState {
  return {
    eavesdropSeen: false,
    edictClue: false,
    aligned: false,
    bossDefeated: false,
    jiangfeiForm: false,
    completed: false,
    breakoutSeen: false,
    barrierSeen: false,
    gateInterrogated: false,
    ...overrides,
  };
}

function planFor(
  overrides: Partial<KunningGuideInputState> = {},
  extra: {
    disguised?: boolean;
    disguiseTile?: readonly [number, number];
    bossDefeatedResumeTile?: readonly [number, number];
  } = {},
): KunningGuidePlan {
  return kunningGuidePlan({
    state: baseInput(overrides),
    disguised: extra.disguised ?? false,
    disguiseTile: extra.disguiseTile ?? DISGUISE_TILE,
    bossDefeatedResumeTile: extra.bossDefeatedResumeTile,
  });
}

function guideInputFromKunningState(s: KunningState): KunningGuideInputState {
  return {
    eavesdropSeen: s.eavesdropSeen,
    edictClue: s.edictClue,
    aligned: areKunningLionsAligned(s.lions),
    bossDefeated: s.bossDefeated,
    jiangfeiForm: s.jiangfeiForm,
    completed: s.completed,
    breakoutSeen: s.breakoutSeen,
    barrierSeen: s.barrierSeen,
    gateInterrogated: s.gateInterrogated,
  };
}

const ALL_KEYS: readonly KunningGuideKey[] = [
  'borrow-disguise',
  'go-yangxin-disguised',
  'to-inner-gate',
  'to-eavesdrop',
  'to-edict-pile',
  'solve-lions',
  'face-boss',
  'transform-pending',
  'pass-yangxin-as-jiangfei',
  'completed',
];

describe('kunningGuidePlan · 10 个分支精确契约', () => {
  it('borrow-disguise：未伪装未突围未撞心防 → 指 input.disguiseTile', () => {
    const plan = planFor({}, { disguised: false });
    expect(plan).toEqual({
      key: 'borrow-disguise',
      objective: '前往东北养心殿偏门外的巷道，从背后偷袭落单太监借行头',
      questId: 'q.kunning.borrow',
      questTitle: '坤宁宫 · 借行头',
      targetPoint: DISGUISE_TILE,
      targetLabel: '偏门外太监',
    });
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('go-yangxin-disguised：已借到行头 → 趁 10 秒去东北偏门 yangxinGate', () => {
    const plan = planFor({}, { disguised: true });
    expect(plan).toEqual({
      key: 'go-yangxin-disguised',
      objective: '趁太监行头未散（10 秒），前往东北方向的养心殿偏门',
      questId: 'q.kunning.disguised-gate',
      questTitle: '坤宁宫 · 潜入偏门',
      targetPoint: KUNNING_POINTS.yangxinGate,
      targetLabel: '养心殿偏门',
    });
    expect(plan.targetPoint).toEqual([56, 20]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('to-inner-gate：盘问或突围后未撞心防 → 去正殿内门（不再停在偏门！）', () => {
    for (const flags of [{ breakoutSeen: true }, { gateInterrogated: true }]) {
      for (const disguised of [false, true]) {
        const plan = planFor(flags, { disguised });
        expect(plan).toEqual({
          key: 'to-inner-gate',
          objective: '去坤宁宫正殿内门看看（寻找蒋妃的踪迹）',
          questId: 'q.kunning.inner-gate',
          questTitle: '坤宁宫 · 正殿内门',
          targetPoint: KUNNING_POINTS.innerGate,
          targetLabel: '正殿内门',
        });
        expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
      }
    }
  });

  it('to-eavesdrop：撞过心防 barrierSeen 未偷听 → 去西墙拐角偷听（目标 x < innerGate.x）', () => {
    for (const breakoutSeen of [false, true]) {
      const plan = planFor(
        { barrierSeen: true, breakoutSeen },
        { disguised: breakoutSeen },
      );
      expect(plan).toEqual({
        key: 'to-eavesdrop',
        objective: '去西墙拐角偷听太监的动静，寻找开门的线索',
        questId: 'q.kunning.eavesdrop',
        questTitle: '坤宁宫 · 西墙偷听',
        targetPoint: KUNNING_POINTS.eavesdrop,
        targetLabel: '西墙拐角',
      });
      expect(plan.targetPoint[0]).toBeLessThan(KUNNING_POINTS.innerGate[0]);
      expect(plan.targetPoint).toEqual([12, 51]);
      expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
    }
  });

  it('to-edict-pile：已偷听未得手谕 → 去东宫墙外巷废谕堆（目标 x > innerGate.x）', () => {
    const plan = planFor({ eavesdropSeen: true });
    expect(plan).toEqual({
      key: 'to-edict-pile',
      objective: KUNNING_OBJECTIVES.edict,
      questId: 'q.kunning.edict',
      questTitle: '坤宁宫 · 翻看手谕',
      targetPoint: KUNNING_POINTS.wastePile,
      targetLabel: '废谕堆',
    });
    expect(plan.objective).toBe('前往东宫墙外巷的废谕堆翻看手谕');
    expect(plan.targetPoint).toEqual([56, 47]);
    expect(plan.targetPoint[0]).toBeGreaterThan(KUNNING_POINTS.innerGate[0]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('solve-lions：有手谕未对齐 → 回前庭莲池按朱线箭头转四狮', () => {
    const plan = planFor({ eavesdropSeen: true, edictClue: true, aligned: false });
    expect(plan).toEqual({
      key: 'solve-lions',
      objective: KUNNING_OBJECTIVES.fountain,
      questId: 'q.kunning.fountain',
      questTitle: '坤宁宫 · 四狮引水',
      targetPoint: KUNNING_POINTS.frontPoolCenter,
      targetLabel: '前庭莲池',
    });
    expect(plan.objective).toBe('回前庭莲池，按手谕上的朱线箭头转动四尊石狮引水入池');
    expect(plan.targetPoint).toEqual([32, 44]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('face-boss：edictClue && aligned（未打 Boss 未变身）→ 去正殿内门迎战蒋妃（无需先置 barrierSeen）', () => {
    const plan = planFor({
      eavesdropSeen: true,
      edictClue: true,
      aligned: true,
      barrierSeen: false,
    });
    expect(plan).toEqual({
      key: 'face-boss',
      objective: '四狮引水已成，前往正殿内门迎战蒋妃',
      questId: 'q.kunning.boss',
      questTitle: '坤宁宫 · 迎战蒋妃',
      targetPoint: KUNNING_POINTS.innerGate,
      targetLabel: '正殿内门',
    });
    expect(plan.targetPoint).toEqual([32, 22]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('transform-pending：bossDefeated 未 jiangfeiForm → 过渡句，target 默认 [32,50] 或可传续播点', () => {
    const def = planFor({ bossDefeated: true });
    expect(def.key).toBe('transform-pending');
    expect(def.objective).toBe('接过蒋妃的样貌，稳住这具化身');
    expect(def.targetPoint).toEqual([32, 50]);
    expect(def.questTitle).toBe('坤宁宫 · 蒋妃化身');
    expect(isKunningGuideDirectionConsistent(def)).toBe(true);

    const custom = planFor(
      { bossDefeated: true },
      { bossDefeatedResumeTile: [32, 48] },
    );
    expect(custom.key).toBe('transform-pending');
    expect(custom.targetPoint).toEqual([32, 48]);
    expect(custom.questId).toBe(def.questId);
  });

  it('pass-yangxin-as-jiangfei：jiangfeiForm → 以蒋妃身份前往东北方向的养心殿偏门', () => {
    const plan = planFor({ jiangfeiForm: true });
    expect(plan).toEqual({
      key: 'pass-yangxin-as-jiangfei',
      objective: KUNNING_OBJECTIVES.gate,
      questId: 'q.kunning.gate',
      questTitle: '坤宁宫 · 蒋妃通行',
      targetPoint: KUNNING_POINTS.yangxinGate,
      targetLabel: '养心殿偏门',
    });
    expect(plan.objective).toBe('以蒋妃身份前往东北方向的养心殿偏门');
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('completed：completed=true → 自由探索文案，目标指返回慈宁宫（不指 Boss、不指偏门）', () => {
    const plan = planFor(
      {
        completed: true,
        jiangfeiForm: true,
        bossDefeated: true,
        edictClue: true,
        aligned: true,
        eavesdropSeen: true,
      },
      { disguised: true },
    );
    expect(plan).toEqual({
      key: 'completed',
      objective: '坤宁宫已探索完成，仍可回走，也可返回慈宁宫。',
      questId: 'q.kunning.free-roam',
      questTitle: '坤宁宫 · 自由探索',
      targetPoint: KUNNING_POINTS.ciningReturn,
      targetLabel: '返回慈宁宫（可选）',
    });
    expect(plan.targetPoint).toEqual([32, 86]);
    expect(plan.targetPoint).not.toEqual(KUNNING_POINTS.innerGate);
    expect(plan.targetPoint).not.toEqual(KUNNING_POINTS.yangxinGate);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });
});

describe('kunningGuidePlan · 优先级与迁移边界态', () => {
  it('严格按优先级从高到低判定：completed > jiangfeiForm > bossDefeated > face-boss > solve-lions > to-edict-pile > to-eavesdrop > to-inner-gate > Act1', () => {
    const allTrue = baseInput({
      completed: true,
      jiangfeiForm: true,
      bossDefeated: true,
      edictClue: true,
      aligned: true,
      eavesdropSeen: true,
      barrierSeen: true,
      breakoutSeen: true,
      gateInterrogated: true,
    });
    expect(planFor(allTrue, { disguised: true }).key).toBe('completed');
    expect(planFor({ ...allTrue, completed: false }, { disguised: true }).key).toBe(
      'pass-yangxin-as-jiangfei',
    );
    expect(
      planFor({ ...allTrue, completed: false, jiangfeiForm: false }, { disguised: true }).key,
    ).toBe('transform-pending');
    expect(
      planFor(
        { ...allTrue, completed: false, jiangfeiForm: false, bossDefeated: false },
        { disguised: true },
      ).key,
    ).toBe('face-boss');
    expect(
      planFor(
        { ...allTrue, completed: false, jiangfeiForm: false, bossDefeated: false, aligned: false },
        { disguised: true },
      ).key,
    ).toBe('solve-lions');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          edictClue: false,
        },
        { disguised: true },
      ).key,
    ).toBe('to-edict-pile');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          edictClue: false,
          eavesdropSeen: false,
        },
        { disguised: true },
      ).key,
    ).toBe('to-eavesdrop');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          edictClue: false,
          eavesdropSeen: false,
          barrierSeen: false,
        },
        { disguised: true },
      ).key,
    ).toBe('to-inner-gate');
    const cleanAct1 = baseInput({ breakoutSeen: false, gateInterrogated: false });
    expect(planFor(cleanAct1, { disguised: true }).key).toBe('go-yangxin-disguised');
    expect(planFor(cleanAct1, { disguised: false }).key).toBe('borrow-disguise');
  });

  it('老存档已偷听但未突围未盘问（eavesdropSeen=true, breakoutSeen=false, edictClue=false）→ to-edict-pile 不卡回 Act 1', () => {
    for (const disguised of [false, true]) {
      const plan = planFor(
        { eavesdropSeen: true, breakoutSeen: false, gateInterrogated: false, edictClue: false },
        { disguised },
      );
      expect(plan.key).toBe('to-edict-pile');
      expect(plan.targetPoint).toEqual(KUNNING_POINTS.wastePile);
      expect(plan.objective).toBe(KUNNING_OBJECTIVES.edict);
    }
  });

  it('老存档已得手谕但未对齐（edictClue=true, aligned=false，旧档迁移后重置新初值）→ solve-lions', () => {
    const plan = planFor({ eavesdropSeen: true, edictClue: true, aligned: false });
    expect(plan.key).toBe('solve-lions');
    expect(plan.targetPoint).toEqual(KUNNING_POINTS.frontPoolCenter);
  });

  it('disguised true/false 切换立即切换指引，同一阶段 questId 与 objective 稳定不变', () => {
    const off1 = planFor({}, { disguised: false });
    const on1 = planFor({}, { disguised: true });
    const off2 = planFor({}, { disguised: false });
    expect(off1.key).toBe('borrow-disguise');
    expect(on1.key).toBe('go-yangxin-disguised');
    expect(off1.questId).not.toBe(on1.questId);
    expect(off2).toEqual(off1);

    // 同一阶段换不同 disguiseTile，只动 targetPoint，questId/objective 不变。
    const moved = planFor({}, { disguised: false, disguiseTile: [57, 25] });
    expect(moved.questId).toBe(off1.questId);
    expect(moved.objective).toBe(off1.objective);
    expect(moved.targetPoint).toEqual([57, 25]);
  });

  it('默认参考格 KUNNING_GUIDE_DEFAULT_DISGUISE_TILE 落在偏门外东北象限', () => {
    expect(KUNNING_GUIDE_DEFAULT_DISGUISE_TILE[0]).toBeGreaterThan(KUNNING_POINTS.innerGate[0]);
    expect(KUNNING_GUIDE_DEFAULT_DISGUISE_TILE[1]).toBeLessThan(KUNNING_POINTS.frontPoolCenter[1]);
    const plan = kunningGuidePlan({
      state: baseInput(),
      disguised: false,
      disguiseTile: KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
    });
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });
});

describe('kunningGuidePlan · 文案与箭头方向不变量', () => {
  it('10 个分支的 targetPoint 全部落在预期坐标常量/象限，isKunningGuideDirectionConsistent 全 true', () => {
    const plans = [
      planFor({}),
      planFor({}, { disguised: true }),
      planFor({ breakoutSeen: true }),
      planFor({ barrierSeen: true }),
      planFor({ eavesdropSeen: true }),
      planFor({ eavesdropSeen: true, edictClue: true }),
      planFor({ eavesdropSeen: true, edictClue: true, aligned: true }),
      planFor({ bossDefeated: true }),
      planFor({ jiangfeiForm: true }),
      planFor({ completed: true }),
    ];
    expect(plans.map((p) => p.key)).toEqual(ALL_KEYS);

    // 10 个阶段 questId 互不重复（跟踪箭头不会串阶段串台）。
    expect(new Set(plans.map((p) => p.questId)).size).toBe(10);

    for (const plan of plans) {
      expect(isKunningGuideDirectionConsistent(plan), plan.key).toBe(true);
    }
    expect(plans[0]!.targetPoint).toEqual(DISGUISE_TILE);
    expect(plans[1]!.targetPoint).toEqual(KUNNING_POINTS.yangxinGate);
    expect(plans[2]!.targetPoint).toEqual(KUNNING_POINTS.innerGate);
    expect(plans[3]!.targetPoint).toEqual(KUNNING_POINTS.eavesdrop);
    expect(plans[3]!.targetPoint[0]).toBeLessThan(KUNNING_POINTS.innerGate[0]);
    expect(plans[4]!.targetPoint).toEqual(KUNNING_POINTS.wastePile);
    expect(plans[5]!.targetPoint).toEqual(KUNNING_POINTS.frontPoolCenter);
    expect(plans[6]!.targetPoint).toEqual(KUNNING_POINTS.innerGate);
    expect(plans[7]!.targetPoint).toEqual([32, 50]);
    expect(plans[8]!.targetPoint).toEqual(KUNNING_POINTS.yangxinGate);
    expect(plans[9]!.targetPoint).toEqual(KUNNING_POINTS.ciningReturn);
  });

  it('反向护栏：文字写东北但 targetPoint 落在西墙/西南时会返回 false（杜绝文字东北箭头西复发）', () => {
    const textNEArrowWest: KunningGuidePlan = {
      key: 'go-yangxin-disguised',
      objective: '趁太监行头未散（10 秒），前往东北方向的养心殿偏门',
      questId: 'q.kunning.fake',
      questTitle: '测试',
      targetPoint: [12, 51], // 西墙拐角！
      targetLabel: '养心殿偏门',
    };
    expect(isKunningGuideDirectionConsistent(textNEArrowWest)).toBe(false);

    // borrow-disguise 若调用方误传西侧 disguiseTile，targetPoint 尊重入参，但不变量检查报警 false。
    const callerWrongTile = planFor({}, { disguiseTile: [10, 78] });
    expect(callerWrongTile.targetPoint).toEqual([10, 78]);
    expect(isKunningGuideDirectionConsistent(callerWrongTile)).toBe(false);

    // 同理 to-eavesdrop 文案写西墙但伪造 target 到东边 → false。
    const textWArrowEast: KunningGuidePlan = {
      key: 'to-eavesdrop',
      objective: '去西墙拐角偷听太监的动静，寻找开门的线索',
      questId: 'q.kunning.fake2',
      questTitle: '测试',
      targetPoint: [56, 20],
      targetLabel: '西墙拐角',
    };
    expect(isKunningGuideDirectionConsistent(textWArrowEast)).toBe(false);
  });
});

describe('kunningAutoObjective 与 kunningGuidePlan 单一真值一致性', () => {
  it('10 种分支下 kunningAutoObjective(state) 与 kunningGuidePlan({state, disguised:false, disguiseTile}) 的 objective 完全一致', () => {
    const kStates: Array<Partial<KunningState>> = [
      {},
      { gateInterrogated: true, lions: [1, 0, 3, 2] },
      { breakoutSeen: true },
      { barrierSeen: true },
      { eavesdropSeen: true, breakoutSeen: false, barrierSeen: false },
      { eavesdropSeen: true, edictClue: true },
      { eavesdropSeen: true, edictClue: true, lions: [2, 2, 0, 0] },
      { eavesdropSeen: true, edictClue: true, lions: [2, 2, 0, 0], bossDefeated: true },
      { bossDefeated: true, jiangfeiForm: true },
      { bossDefeated: true, jiangfeiForm: true, completed: true },
    ];
    const covered = new Set<string>();
    for (const overrides of kStates) {
      const s: KunningState = { ...newKunningState(), ...overrides };
      const guideState = guideInputFromKunningState(s);
      for (const [disguised, tile] of [
        [false, DISGUISE_TILE],
        [true, [55, 23] as const],
      ] as const) {
        const expected = kunningGuidePlan({
          state: guideState,
          disguised,
          disguiseTile: tile,
        });
        expect(kunningAutoObjective(s, disguised, tile)).toBe(expected.objective);
        if (isKunningGuideDirectionConsistent(expected)) covered.add(expected.key);
      }
      // 默认参数旧调用：disguised=false、默认 disguiseTile
      expect(kunningAutoObjective(s)).toBe(
        kunningGuidePlan({
          state: guideState,
          disguised: false,
          disguiseTile: KUNNING_GUIDE_DEFAULT_DISGUISE_TILE,
        }).objective,
      );
    }
    expect([...covered].sort()).toEqual([...ALL_KEYS].sort());
  });

  it('完整主线从开局走到通关，计划 key 依次走完 10 个分支且不回头卡关', () => {
    const s = newKunningState();
    const seen: KunningGuideKey[] = [];
    const push = (disguised = false) => {
      const plan = kunningGuidePlan({
        state: guideInputFromKunningState(s),
        disguised,
        disguiseTile: DISGUISE_TILE,
      });
      seen.push(plan.key);
      expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
      expect(kunningAutoObjective(s, disguised, DISGUISE_TILE)).toBe(plan.objective);
    };

    push(false); // 1 borrow-disguise
    push(true); // 2 go-yangxin-disguised
    s.gateInterrogated = true;
    push(false); // 3 to-inner-gate
    s.breakoutSeen = true;
    push(false); // 仍 to-inner-gate（不在预期 10 连序列里重复断言，单独校验）
    expect(seen.pop()).toBe('to-inner-gate');
    s.barrierSeen = true;
    push(false); // 4 to-eavesdrop
    s.eavesdropSeen = true;
    push(false); // 5 to-edict-pile
    s.edictClue = true;
    push(false); // 6 solve-lions

    // 真实按 PRESSES=[1,2,1,2] 顺时针拨狮到对齐。
    for (let i = 0; i < s.lions.length; i += 1) {
      for (let p = 0; p < (KUNNING_LION_PRESSES[i] ?? 0); p += 1) {
        expect(rotateKunningLion(s, i).ok).toBe(true);
      }
    }
    expect(areKunningLionsAligned(s.lions)).toBe(true);
    push(false); // 7 face-boss
    s.bossDefeated = true;
    push(false); // 8 transform-pending
    s.jiangfeiForm = true;
    push(false); // 9 pass-yangxin-as-jiangfei
    s.completed = true;
    push(false); // 10 completed

    expect(seen).toEqual(ALL_KEYS);
  });
});
