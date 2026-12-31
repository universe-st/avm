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
import { KUNNING_GUIDE_OBJECTIVES } from '../src/story/kunning-text';
import { newKunningState, type KunningState } from '../src/app/kunning-state';

const DISGUISE_TILE: readonly [number, number] = KUNNING_GUIDE_DEFAULT_DISGUISE_TILE;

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
    gateWarned: false,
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
    disguiseTile: extra.disguiseTile,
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
    gateWarned: s.gateWarned,
  };
}

/** 按优先级从高到低（第一名最高）列出全部 11 个阶段 key。 */
const ALL_KEYS: readonly KunningGuideKey[] = [
  'completed',
  'pass-yangxin-as-jiangfei',
  'transform-pending',
  'face-boss',
  'solve-lions',
  'to-edict-pile',
  'find-clue',
  'to-inner-gate',
  'go-yangxin-disguised',
  'borrow-disguise',
  'go-yangxin',
];

describe('kunningGuidePlan · 知识驱动 11 分支精确契约', () => {
  it('go-yangxin：初入坤宁宫 → 去东北边的养心殿偏门看看（指偏门）', () => {
    const plan = planFor({});
    expect(plan).toEqual({
      key: 'go-yangxin',
      objective: KUNNING_GUIDE_OBJECTIVES.goYangxin,
      questId: 'q.kunning.yangxin',
      questTitle: '坤宁宫 · 养心殿偏门',
      targetPoint: KUNNING_POINTS.yangxinGate,
      targetLabel: '养心殿偏门',
    });
    expect(plan.objective).toBe('去东北边的养心殿偏门看看');
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('borrow-disguise：1-B 门岗拦下之后 → 弄一身太监行头；箭头只指巷口参考格，不点具体太监', () => {
    const plan = planFor({ gateWarned: true });
    expect(plan).toEqual({
      key: 'borrow-disguise',
      objective: KUNNING_GUIDE_OBJECTIVES.borrowDisguise,
      questId: 'q.kunning.borrow',
      questTitle: '坤宁宫 · 混入偏门',
      targetPoint: DISGUISE_TILE,
      targetLabel: '偏门外巷',
    });
    expect(plan.targetPoint).toEqual([56, 26]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('go-yangxin-disguised：已借到行头 → 趁行头未散前往养心殿偏门', () => {
    const plan = planFor({ gateWarned: true }, { disguised: true });
    expect(plan).toEqual({
      key: 'go-yangxin-disguised',
      objective: KUNNING_GUIDE_OBJECTIVES.goYangxinDisguised,
      questId: 'q.kunning.disguised-gate',
      questTitle: '坤宁宫 · 混入偏门',
      targetPoint: KUNNING_POINTS.yangxinGate,
      targetLabel: '养心殿偏门',
    });
    expect(plan.objective).toBe('趁行头未散，前往养心殿偏门');
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('to-inner-gate：盘问或突围后未撞心防 → 去找坤宁宫的蒋妃娘娘（去正殿内门）', () => {
    for (const flags of [{ breakoutSeen: true }, { gateInterrogated: true }]) {
      for (const disguised of [false, true]) {
        const plan = planFor(flags, { disguised });
        expect(plan).toEqual({
          key: 'to-inner-gate',
          objective: KUNNING_GUIDE_OBJECTIVES.toInnerGate,
          questId: 'q.kunning.inner-gate',
          questTitle: '坤宁宫 · 见蒋妃',
          targetPoint: KUNNING_POINTS.innerGate,
          targetLabel: '正殿内门',
        });
        expect(plan.objective).toBe('去找坤宁宫的蒋妃娘娘');
        expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
      }
    }
  });

  it('find-clue：看过心防、未得手谕且没听过闲话 → 只给文字，不画追踪箭头（noArrow）', () => {
    const plan = planFor({ barrierSeen: true });
    expect(plan).toEqual({
      key: 'find-clue',
      objective: KUNNING_GUIDE_OBJECTIVES.findClue,
      questId: 'q.kunning.clue',
      questTitle: '坤宁宫 · 找线索',
      targetPoint: KUNNING_POINTS.frontPoolCenter,
      targetLabel: '宫苑',
      noArrow: true,
    });
    expect(plan.objective).toBe('在坤宁宫里找找打开内门的线索');
    expect(plan.noArrow).toBe(true);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('to-edict-pile：听过墙外闲话未得手谕 → 去东边墙外看看那些废纸（指东墙废纸堆）', () => {
    const plan = planFor({ eavesdropSeen: true });
    expect(plan).toEqual({
      key: 'to-edict-pile',
      objective: KUNNING_GUIDE_OBJECTIVES.toEdictPile,
      questId: 'q.kunning.edict',
      questTitle: '坤宁宫 · 找线索',
      targetPoint: KUNNING_POINTS.wastePile,
      targetLabel: '东墙外废纸堆',
    });
    expect(plan.objective).toBe('去东边墙外看看那些废纸');
    expect(plan.targetPoint).toEqual([56, 47]);
    expect(plan.targetPoint[0]).toBeGreaterThan(KUNNING_POINTS.innerGate[0]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('solve-lions：有手谕未对齐 → 回前庭莲池，看看那四尊石狮', () => {
    const plan = planFor({ eavesdropSeen: true, edictClue: true, aligned: false });
    expect(plan).toEqual({
      key: 'solve-lions',
      objective: KUNNING_GUIDE_OBJECTIVES.solveLions,
      questId: 'q.kunning.fountain',
      questTitle: '坤宁宫 · 引泉',
      targetPoint: KUNNING_POINTS.frontPoolCenter,
      targetLabel: '前庭莲池',
    });
    expect(plan.objective).toBe('回前庭莲池，看看那四尊石狮');
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });

  it('face-boss：edictClue && aligned（未打 Boss 未变身）→ 四狮引水已成，去正殿内门（无需先看过心防）', () => {
    const plan = planFor({
      edictClue: true,
      aligned: true,
      barrierSeen: false,
      gateInterrogated: false,
      breakoutSeen: false,
    });
    expect(plan).toEqual({
      key: 'face-boss',
      objective: KUNNING_GUIDE_OBJECTIVES.faceBoss,
      questId: 'q.kunning.boss',
      questTitle: '坤宁宫 · 见蒋妃',
      targetPoint: KUNNING_POINTS.innerGate,
      targetLabel: '正殿内门',
    });
    expect(plan.objective).toBe('四狮引水已成，去正殿内门');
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

  it('pass-yangxin-as-jiangfei：jiangfeiForm → 以蒋妃的样子去养心殿偏门', () => {
    const plan = planFor({ jiangfeiForm: true });
    expect(plan).toEqual({
      key: 'pass-yangxin-as-jiangfei',
      objective: KUNNING_GUIDE_OBJECTIVES.passYangxin,
      questId: 'q.kunning.gate',
      questTitle: '坤宁宫 · 出宫',
      targetPoint: KUNNING_POINTS.yangxinGate,
      targetLabel: '养心殿偏门',
    });
    expect(plan.objective).toBe('以蒋妃的样子去养心殿偏门');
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
      objective: KUNNING_GUIDE_OBJECTIVES.completed,
      questId: 'q.kunning.free-roam',
      questTitle: '坤宁宫 · 自由探索',
      targetPoint: KUNNING_POINTS.ciningReturn,
      targetLabel: '返回慈宁宫（可选）',
    });
    expect(plan.objective).toBe('养心殿待续，可继续探索坤宁宫');
    expect(plan.targetPoint).toEqual([32, 86]);
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });
});

describe('kunningGuidePlan · 优先级与知识驱动乱序', () => {
  it('严格按优先级从高到低判定', () => {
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
      gateWarned: true,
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
          aligned: false,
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
          aligned: false,
          edictClue: false,
          eavesdropSeen: false,
        },
        { disguised: true },
      ).key,
    ).toBe('find-clue');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          aligned: false,
          edictClue: false,
          eavesdropSeen: false,
          barrierSeen: false,
        },
        { disguised: true },
      ).key,
    ).toBe('to-inner-gate');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          aligned: false,
          edictClue: false,
          eavesdropSeen: false,
          barrierSeen: false,
          breakoutSeen: false,
          gateInterrogated: false,
        },
        { disguised: true },
      ).key,
    ).toBe('go-yangxin-disguised');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          aligned: false,
          edictClue: false,
          eavesdropSeen: false,
          barrierSeen: false,
          breakoutSeen: false,
          gateInterrogated: false,
        },
        { disguised: false },
      ).key,
    ).toBe('borrow-disguise');
    expect(
      planFor(
        {
          ...allTrue,
          completed: false,
          jiangfeiForm: false,
          bossDefeated: false,
          aligned: false,
          edictClue: false,
          eavesdropSeen: false,
          barrierSeen: false,
          breakoutSeen: false,
          gateInterrogated: false,
          gateWarned: false,
        },
        { disguised: false },
      ).key,
    ).toBe('go-yangxin');
  });

  it('先撞正殿心防（没去偏门、没偷听）→ find-clue 无箭头；不会卡回 Act 1，也不会指西墙', () => {
    for (const disguised of [false, true]) {
      const plan = planFor({ barrierSeen: true }, { disguised });
      expect(plan.key).toBe('find-clue');
      expect(plan.noArrow).toBe(true);
      expect(plan.questTitle).not.toContain('偷听');
      expect(plan.objective).not.toContain('偷听');
    }
  });

  it('老存档已偷听但未突围未盘问 → to-edict-pile 不卡回 Act 1', () => {
    for (const disguised of [false, true]) {
      const plan = planFor(
        { eavesdropSeen: true, breakoutSeen: false, gateInterrogated: false, edictClue: false },
        { disguised },
      );
      expect(plan.key).toBe('to-edict-pile');
      expect(plan.targetPoint).toEqual(KUNNING_POINTS.wastePile);
      expect(plan.objective).toBe(KUNNING_GUIDE_OBJECTIVES.toEdictPile);
    }
  });

  it('老存档已得手谕但未对齐（旧档迁移后重置新初值）→ solve-lions', () => {
    const plan = planFor({ edictClue: true, aligned: false });
    expect(plan.key).toBe('solve-lions');
    expect(plan.targetPoint).toEqual(KUNNING_POINTS.frontPoolCenter);
  });

  it('disguised true/false 切换立即切换指引；同一阶段换 disguiseTile 只动 targetPoint', () => {
    const off1 = planFor({ gateWarned: true }, { disguised: false });
    const on1 = planFor({ gateWarned: true }, { disguised: true });
    const off2 = planFor({ gateWarned: true }, { disguised: false });
    expect(off1.key).toBe('borrow-disguise');
    expect(on1.key).toBe('go-yangxin-disguised');
    expect(off2).toEqual(off1);

    const moved = planFor({ gateWarned: true }, { disguised: false, disguiseTile: [57, 25] });
    expect(moved.questId).toBe(off1.questId);
    expect(moved.objective).toBe(off1.objective);
    expect(moved.targetPoint).toEqual([57, 25]);
  });

  it('默认参考格 KUNNING_GUIDE_DEFAULT_DISGUISE_TILE 落在偏门外东北象限', () => {
    expect(KUNNING_GUIDE_DEFAULT_DISGUISE_TILE[0]).toBeGreaterThan(KUNNING_POINTS.innerGate[0]);
    expect(KUNNING_GUIDE_DEFAULT_DISGUISE_TILE[1]).toBeLessThan(KUNNING_POINTS.frontPoolCenter[1]);
    expect(KUNNING_GUIDE_DEFAULT_DISGUISE_TILE).toEqual([56, 26]);
    const plan = kunningGuidePlan({
      state: baseInput({ gateWarned: true }),
      disguised: false,
    });
    expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
  });
});

describe('kunningGuidePlan · 文案与箭头方向不变量', () => {
  it('11 个分支的 targetPoint 全部落在预期坐标常量/象限，isKunningGuideDirectionConsistent 全 true', () => {
    const plans = [
      planFor({}),
      planFor({ gateWarned: true }),
      planFor({ gateWarned: true }, { disguised: true }),
      planFor({ breakoutSeen: true }),
      planFor({ barrierSeen: true }),
      planFor({ eavesdropSeen: true }),
      planFor({ edictClue: true }),
      planFor({ edictClue: true, aligned: true }),
      planFor({ bossDefeated: true }),
      planFor({ jiangfeiForm: true }),
      planFor({ completed: true }),
    ];
    expect(plans.map((p) => p.key).sort()).toEqual([...ALL_KEYS].sort());

    // 11 个阶段 questId 互不重复（跟踪箭头不会串阶段串台）。
    expect(new Set(plans.map((p) => p.questId)).size).toBe(11);

    for (const plan of plans) {
      expect(isKunningGuideDirectionConsistent(plan), plan.key).toBe(true);
    }
  });

  it('反向护栏：文字写东北但 targetPoint 落在西墙/西南时会返回 false；find-clue 必须 noArrow', () => {
    const textNEArrowWest: KunningGuidePlan = {
      key: 'go-yangxin',
      objective: KUNNING_GUIDE_OBJECTIVES.goYangxin,
      questId: 'q.kunning.fake',
      questTitle: '测试',
      targetPoint: [12, 51], // 西墙！
      targetLabel: '养心殿偏门',
    };
    expect(isKunningGuideDirectionConsistent(textNEArrowWest)).toBe(false);

    const findClueWithArrow: KunningGuidePlan = {
      key: 'find-clue',
      objective: KUNNING_GUIDE_OBJECTIVES.findClue,
      questId: 'q.kunning.fake2',
      questTitle: '测试',
      targetPoint: KUNNING_POINTS.eavesdrop,
      targetLabel: '西墙',
    };
    expect(isKunningGuideDirectionConsistent(findClueWithArrow)).toBe(false);

    const textWArrowEast: KunningGuidePlan = {
      key: 'to-edict-pile',
      objective: KUNNING_GUIDE_OBJECTIVES.toEdictPile,
      questId: 'q.kunning.fake3',
      questTitle: '测试',
      targetPoint: [12, 51],
      targetLabel: '西墙',
    };
    expect(isKunningGuideDirectionConsistent(textWArrowEast)).toBe(false);
  });
});

describe('kunningAutoObjective 与 kunningGuidePlan 单一真值一致性', () => {
  it('11 种分支下 kunningAutoObjective(state) 与 kunningGuidePlan 的 objective 完全一致', () => {
    const kStates: Array<Partial<KunningState>> = [
      {},
      { gateWarned: true },
      { gateInterrogated: true, lions: [1, 0, 3, 2] },
      { barrierSeen: true },
      { eavesdropSeen: true, breakoutSeen: false, barrierSeen: false },
      { edictClue: true },
      { edictClue: true, lions: [2, 2, 0, 0] },
      { edictClue: true, lions: [2, 2, 0, 0], bossDefeated: true },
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
    for (const key of ALL_KEYS) {
      expect(covered.has(key), `缺失分支覆盖：${key}`).toBe(true);
    }
  });

  it('完整主线从开局走到通关，plan key 走完 11 个分支且不回头卡关', () => {
    const s = newKunningState();
    const seen: KunningGuideKey[] = [];
    const push = (disguised = false) => {
      const plan = kunningGuidePlan({
        state: guideInputFromKunningState(s),
        disguised,
      });
      seen.push(plan.key);
      expect(isKunningGuideDirectionConsistent(plan)).toBe(true);
      expect(kunningAutoObjective(s, disguised)).toBe(plan.objective);
    };

    push(false); // go-yangxin
    s.gateWarned = true; // 1-B 门岗拦下之后
    push(false); // borrow-disguise
    push(true); // go-yangxin-disguised
    s.gateInterrogated = true;
    push(false); // to-inner-gate
    s.barrierSeen = true;
    push(false); // find-clue（无箭头）
    s.eavesdropSeen = true;
    push(false); // to-edict-pile
    s.edictClue = true;
    push(false); // solve-lions

    // 真实按 PRESSES=[1,2,1,2] 顺时针拨狮到对齐。
    for (let i = 0; i < s.lions.length; i += 1) {
      for (let p = 0; p < (KUNNING_LION_PRESSES[i] ?? 0); p += 1) {
        expect(rotateKunningLion(s, i).ok).toBe(true);
      }
    }
    expect(areKunningLionsAligned(s.lions)).toBe(true);
    push(false); // face-boss
    s.bossDefeated = true;
    push(false); // transform-pending
    s.jiangfeiForm = true;
    push(false); // pass-yangxin-as-jiangfei
    s.completed = true;
    push(false); // completed

    expect(seen).toEqual([...ALL_KEYS].reverse());
  });

  it('知识驱动乱序：先翻纸堆拿手谕 → 直接 solve-lions；此后墙上闲话不再播', () => {
    const s = newKunningState();
    s.edictClue = true; // 没偷听、没撞心防、没去偏门
    const plan = kunningGuidePlan({ state: guideInputFromKunningState(s), disguised: false });
    expect(plan.key).toBe('solve-lions');
  });
});
