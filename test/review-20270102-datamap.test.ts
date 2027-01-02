/**
 * 2027-01-02 审查 P2-6 / P2-7 行为测试。
 *
 * P2-6：DataMap 执行器只支持「cue* → line*」且同一触发器只启动一段剧本；
 *       validator 拒绝超能力序列 / 双 play-script；DataMapScene 的触发分发在剧本启动失败时
 *       不得标 fired / once，后续动作也不得执行，留待下一帧重试。
 * P2-7：宝箱单一类型化定义（`chests` 条目）与严格校验；DataMap 装配
 *       （`dataMapChestConfig` / `DataMapScene`）fail-fast 断言声明与实体一一对应，
 *       同时保留仅 `chestIds` 的旧专用场景配置兼容。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCENE_KEYS } from '../src/app/scene-keys';
import {
  assertDataMapChestBinding,
  buildDataMapTriggerContext,
  createDataMapStateModel,
  dataMapChestConfig,
  dataMapScriptProblem,
  dataMapTriggerFlagKey,
  dispatchDataMapTrigger,
  isDataMapExecutableScript,
  writeDataMapField,
  type DataMapState,
} from '../src/explore/data-map-model';
import { parseChestsConfig } from '../src/explore/features/builtin';
import { getMap } from '../src/explore/registry';
import { TriggerEngine } from '../src/explore/triggers';
import type {
  ExploreMapDef,
  MapStoryDef,
  ScriptDef,
  TriggerRuleDef,
} from '../src/explore/types';
import { validateExploreMapDef } from '../src/explore/validate-map-def';
import { TEMPLATE_CHEST_ID, TEMPLATE_MAP_DEF } from '../src/maps/_template';
import { previewRun } from '../src/rpg/run-state';

function withStory(story: MapStoryDef): ExploreMapDef {
  return { ...TEMPLATE_MAP_DEF, story };
}

function withChestsConfig(config: Record<string, unknown>): ExploreMapDef {
  return {
    ...TEMPLATE_MAP_DEF,
    features: TEMPLATE_MAP_DEF.features.map((entry) =>
      entry.feature === 'chests' ? { ...entry, config } : entry,
    ),
  };
}

function freshStateAndEngine(): { state: DataMapState; engine: TriggerEngine } {
  const model = createDataMapStateModel(TEMPLATE_MAP_DEF);
  const state = model.readState(previewRun());
  return { state, engine: new TriggerEngine() };
}

function triggerContext(state: DataMapState, nowMs: number) {
  return buildDataMapTriggerContext({
    state,
    worldFree: true,
    dialogue: false,
    modalOpen: false,
    nowMs,
    computed: {},
  });
}

const mixedBeats = [
  { id: 'b1', line: { text: '第一句' } },
  { id: 'b2', waitMs: 200 },
  { id: 'b3', cue: 'flash-cut' },
  { id: 'b4', line: { text: '第二句' } },
] as const;

// ---------------------------------------------------------------------------
// P2-6：DataMap 剧本 / 触发器契约
// ---------------------------------------------------------------------------

describe('P2-6 validator：DataMap 剧本拍契约与单 play-script', () => {
  it('拒绝 line → wait → cue → line（waitMs 被禁止）', () => {
    const def = withStory({
      scripts: { mixed: { id: 'mixed', beats: [...mixedBeats] } },
      triggers: [],
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.includes('beats[1]') && e.includes('waitMs')),
    ).toBe(true);
  });

  it('拒绝 line 之后出现 cue（只允许 cue* → line*）', () => {
    const def = withStory({
      scripts: {
        'late-cue': {
          id: 'late-cue',
          beats: [
            { id: 'c1', cue: 'flash-cut' },
            { id: 'l1', line: { text: '甲' } },
            { id: 'c2', cue: 'world-burst' },
            { id: 'l2', line: { text: '乙' } },
          ],
        },
      },
      triggers: [],
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.includes('beats[2]') && e.includes('cue 拍只能出现在')),
    ).toBe(true);
  });

  it('纯 waitMs 剧本同样被拒绝（任何位置都不支持等待拍）', () => {
    const def = withStory({
      scripts: { waiting: { id: 'waiting', beats: [{ id: 'w1', waitMs: 50 }] } },
      triggers: [],
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('waitMs'))).toBe(true);
  });

  it('拒绝同一触发器里的两段 play-script', () => {
    const def = withStory({
      scripts: {
        a: { id: 'a', beats: [{ id: 'a1', line: { text: '甲' } }] },
        b: { id: 'b', beats: [{ id: 'b1', line: { text: '乙' } }] },
      },
      triggers: [
        {
          id: 'double-script',
          when: { field: 'openingSeen', eq: false },
          do: [
            { type: 'play-script', script: 'a' },
            { type: 'play-script', script: 'b' },
          ],
          once: true,
        },
      ],
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('至多允许一个 play-script'))).toBe(true);
  });

  it('接受合法 cue* → line*（含纯 cue / 纯 line）与单 play-script', () => {
    const legal = withStory({
      scripts: {
        legal: {
          id: 'legal',
          beats: [
            { id: 'c1', cue: 'flash-cut' },
            { id: 'c2', cue: 'world-burst', params: { radius: 64 } },
            { id: 'l1', line: { text: '一' } },
            { id: 'l2', line: { text: '二' } },
          ],
        },
        'cue-only': { id: 'cue-only', beats: [{ id: 'c', cue: 'world-ring' }] },
        'line-only': { id: 'line-only', beats: [{ id: 'l', line: { text: '三' } }] },
      },
      triggers: [
        {
          id: 'single-script',
          when: { field: 'openingSeen', eq: false },
          do: { type: 'play-script', script: 'legal' },
          once: true,
        },
      ],
    });
    const result = validateExploreMapDef(legal);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);

    // 模板地图本身也满足严格契约
    const template = validateExploreMapDef(TEMPLATE_MAP_DEF);
    expect(template.errors).toEqual([]);
    expect(template.ok).toBe(true);
  });

  it('严格契约默认为 DataMap 宿主开启，也可用 dataMapRuntime 显式开启；专用场景数据默认仍走 schema', () => {
    const badStory: MapStoryDef = {
      scripts: { mixed: { id: 'mixed', beats: [...mixedBeats] } },
      triggers: [],
    };
    const legacyShaped = {
      ...withStory(badStory),
      sceneKey: SCENE_KEYS.ch01Kitchen,
    } as ExploreMapDef;
    expect(validateExploreMapDef(legacyShaped).ok).toBe(true);
    const strict = validateExploreMapDef(legacyShaped, { dataMapRuntime: true });
    expect(strict.ok).toBe(false);
    expect(strict.errors.some((e) => e.includes('waitMs'))).toBe(true);
  });

  it('三张正式地图（专用场景）仍通过默认 validateExploreMapDef', () => {
    for (const id of ['kitchen', 'cining', 'kunning'] as const) {
      const def = getMap(id);
      expect(def, id).toBeDefined();
      const result = validateExploreMapDef(def);
      expect(result.errors, id).toEqual([]);
      expect(result.ok, id).toBe(true);
    }
  });
});

describe('P2-6 运行时分发：启动失败不标 fired / once', () => {
  it('对话占用或 play-script 回调失败时整条规则不生效、不持久化，条件满足时可重试', () => {
    const { state, engine } = freshStateAndEngine();
    const rule = TEMPLATE_MAP_DEF.story.triggers.find((item) => item.id === 'template-opening');
    expect(rule).toBeDefined();
    if (!rule) return;
    const executed: string[] = [];
    let playCalls = 0;

    // 1) 对话占用：不启动、不执行后续 set-state、不标 fired / once
    const busy = dispatchDataMapTrigger(rule, TEMPLATE_MAP_DEF, engine, state, 1000, {
      dialogueBusy: true,
      playScript: () => {
        playCalls += 1;
        return true;
      },
      executeAction: (action) => executed.push(action.type),
    });
    expect(busy.fired).toBe(false);
    expect(busy.persistedOnce).toBe(false);
    expect(busy.error).toContain('对话占用');
    expect(playCalls).toBe(0);
    expect(executed).toEqual([]);
    expect(engine.state.fired['template-opening']).toBeUndefined();
    expect(state.flags[dataMapTriggerFlagKey('template-opening')]).toBeUndefined();
    expect(state.openingSeen).toBe(false);
    expect(engine.next(TEMPLATE_MAP_DEF.story.triggers, triggerContext(state, 1100), 1100)?.id).toBe(
      'template-opening',
    );

    // 2) 对话已释放但剧本启动失败（回调返回 false）：后续动作不执行、不标 once
    const failedStart = dispatchDataMapTrigger(rule, TEMPLATE_MAP_DEF, engine, state, 1200, {
      dialogueBusy: false,
      playScript: () => {
        playCalls += 1;
        return false;
      },
      executeAction: (action) => executed.push(action.type),
    });
    expect(failedStart.fired).toBe(false);
    expect(failedStart.persistedOnce).toBe(false);
    expect(failedStart.error).toContain('启动失败');
    expect(playCalls).toBe(1);
    expect(executed).toEqual([]);
    expect(engine.state.fired['template-opening']).toBeUndefined();
    expect(state.flags[dataMapTriggerFlagKey('template-opening')]).toBeUndefined();
    expect(state.openingSeen).toBe(false);
    expect(engine.next(TEMPLATE_MAP_DEF.story.triggers, triggerContext(state, 1250), 1250)?.id).toBe(
      'template-opening',
    );

    // 3) 成功后才写 fired / once，且后续动作按顺序执行
    const ok = dispatchDataMapTrigger(rule, TEMPLATE_MAP_DEF, engine, state, 1300, {
      dialogueBusy: false,
      playScript: () => {
        playCalls += 1;
        return true;
      },
      executeAction: (action) => {
        executed.push(action.type);
        if (action.type === 'set-state') writeDataMapField(state, action.key, action.value);
      },
    });
    expect(ok.fired).toBe(true);
    expect(ok.playedScript).toBe(true);
    expect(ok.persistedOnce).toBe(true);
    expect(playCalls).toBe(2);
    expect(executed).toEqual(['set-state']);
    expect(engine.state.fired['template-opening']).toBe(1300);
    expect(state.flags[dataMapTriggerFlagKey('template-opening')]).toBe(true);
    expect(state.openingSeen).toBe(true);
    expect(engine.next(TEMPLATE_MAP_DEF.story.triggers, triggerContext(state, 1400), 1400)).toBeNull();
  });

  it('剧本缺失或不符合执行契约时在预检阶段被拒绝，不调用 playScript、不标 once', () => {
    const { state, engine } = freshStateAndEngine();
    const badDef = withStory({
      scripts: { mixed: { id: 'mixed', beats: [...mixedBeats] } },
      triggers: [],
    });
    const invalidRule: TriggerRuleDef = {
      id: 'invalid-script',
      when: { field: 'openingSeen', eq: false },
      do: { type: 'play-script', script: 'mixed' },
      once: true,
    };
    let playCalls = 0;
    let actionCalls = 0;
    const invalid = dispatchDataMapTrigger(invalidRule, badDef, engine, state, 1000, {
      playScript: () => {
        playCalls += 1;
        return true;
      },
      executeAction: () => {
        actionCalls += 1;
      },
    });
    expect(invalid.fired).toBe(false);
    expect(invalid.error).toContain('执行契约');
    expect(playCalls).toBe(0);
    expect(actionCalls).toBe(0);
    expect(engine.state.fired['invalid-script']).toBeUndefined();
    expect(state.flags[dataMapTriggerFlagKey('invalid-script')]).toBeUndefined();

    const missingRule: TriggerRuleDef = {
      id: 'missing-script',
      when: { field: 'openingSeen', eq: false },
      do: { type: 'play-script', script: 'no-such-script' },
      once: true,
    };
    const missing = dispatchDataMapTrigger(missingRule, badDef, engine, state, 1100, {
      playScript: () => {
        playCalls += 1;
        return true;
      },
      executeAction: () => {
        actionCalls += 1;
      },
    });
    expect(missing.fired).toBe(false);
    expect(missing.error).toContain('未知剧本');
    expect(playCalls).toBe(0);
    expect(actionCalls).toBe(0);
    expect(engine.state.fired['missing-script']).toBeUndefined();
    expect(state.flags[dataMapTriggerFlagKey('missing-script')]).toBeUndefined();
  });

  it('运行时二次保护：同一触发器的两段 play-script 被整条拒绝，不执行任何动作、不标 once', () => {
    const { state, engine } = freshStateAndEngine();
    const doubleRule: TriggerRuleDef = {
      id: 'double-script',
      when: { field: 'openingSeen', eq: false },
      do: [
        { type: 'play-script', script: 'intro' },
        { type: 'play-script', script: 'exit' },
      ],
      once: true,
    };
    let playCalls = 0;
    let actionCalls = 0;
    const result = dispatchDataMapTrigger(doubleRule, TEMPLATE_MAP_DEF, engine, state, 1000, {
      playScript: () => {
        playCalls += 1;
        return true;
      },
      executeAction: () => {
        actionCalls += 1;
      },
    });
    expect(result.fired).toBe(false);
    expect(result.error).toContain('至多允许一个 play-script');
    expect(playCalls).toBe(0);
    expect(actionCalls).toBe(0);
    expect(engine.state.fired['double-script']).toBeUndefined();
    expect(state.flags[dataMapTriggerFlagKey('double-script')]).toBeUndefined();
  });

  it('脚本契约辅助函数：合法 cue* → line* 返回 null / true，违规返回带拍下标的描述', () => {
    const legal: ScriptDef = {
      id: 'legal',
      beats: [
        { id: 'c1', cue: 'flash-cut' },
        { id: 'l1', line: { text: '甲' } },
        { id: 'l2', line: { text: '乙' } },
      ],
    };
    expect(dataMapScriptProblem(legal)).toBeNull();
    expect(isDataMapExecutableScript(legal)).toBe(true);

    const waitFirst: ScriptDef = {
      id: 'wait-first',
      beats: [
        { id: 'w1', waitMs: 10 },
        { id: 'l1', line: { text: '甲' } },
      ],
    };
    expect(dataMapScriptProblem(waitFirst)).toContain('beats[0]');
    expect(isDataMapExecutableScript(waitFirst)).toBe(false);

    const cueAfterLine: ScriptDef = {
      id: 'cue-after-line',
      beats: [
        { id: 'l1', line: { text: '甲' } },
        { id: 'c1', cue: 'flash-cut' },
      ],
    };
    expect(dataMapScriptProblem(cueAfterLine)).toContain('cue 拍只能出现在');
    expect(isDataMapExecutableScript(cueAfterLine)).toBe(false);

    const mixed: ScriptDef = { id: 'mixed', beats: [...mixedBeats] };
    expect(dataMapScriptProblem(mixed)).toContain('waitMs');
    expect(isDataMapExecutableScript(mixed)).toBe(false);
  });
});

describe('DataMapScene 接线护栏', () => {
  it('触发分发走 dispatchDataMapTrigger（不再用提前标 fired 的 fire），宝箱装配前断言绑定', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/explore/data-map-scene.ts'), 'utf8');
    expect(source).toContain('dispatchDataMapTrigger(');
    expect(source).toContain('dataMapScriptProblem(script)');
    expect(source).toContain('assertDataMapChestBinding(');
    expect(source).not.toContain('this.triggerEngine.fire(');
  });
});

// ---------------------------------------------------------------------------
// P2-7：宝箱单一类型化定义与装配 fail-fast
// ---------------------------------------------------------------------------

describe('P2-7 parseChestsConfig：chests 条目严格校验', () => {
  it('接受合法 chests 条目并归一；可与 chestIds 同时出现；兼容仅 chestIds 的旧配置', () => {
    const parsed = parseChestsConfig({
      openRadius: 150,
      chestIds: ['chest.a', 'chest.b'],
      chests: [
        { id: 'chest.a', at: [1, 2], chips: 3, label: '甲箱' },
        { id: 'chest.b', at: [4, 5], chips: 0 },
      ],
    });
    expect(parsed).toEqual({
      handler: 'field-chests',
      openRadius: 150,
      store: 'map-state',
      chestIds: ['chest.a', 'chest.b'],
      chests: [
        { id: 'chest.a', at: [1, 2], chips: 3, label: '甲箱' },
        { id: 'chest.b', at: [4, 5], chips: 0 },
      ],
    });

    // 只给 chests：声明 id 即实体 id
    const chestsOnly = parseChestsConfig({
      chests: [{ id: 'chest.a', at: [1, 2], chips: 3 }],
    });
    expect(chestsOnly.chests).toEqual([{ id: 'chest.a', at: [1, 2], chips: 3 }]);
    expect(chestsOnly.chestIds).toBeUndefined();

    // 旧专用场景：只给 chestIds（无 chests）仍然合法
    const legacy = parseChestsConfig({ store: 'flags', chestIds: ['old.a'] });
    expect(legacy.chestIds).toEqual(['old.a']);
    expect(legacy.chests).toBeUndefined();
  });

  it('严格拒绝非法 chests 条目（id / at / chips / label / 重复）', () => {
    const badConfigs: Array<[string, unknown]> = [
      ['chests 非数组', { chests: 'x' }],
      ['chests 空数组', { chests: [] }],
      ['条目非对象', { chests: ['x'] }],
      ['缺少 id', { chests: [{ at: [1, 2], chips: 1 }] }],
      ['空白 id', { chests: [{ id: '  ', at: [1, 2], chips: 1 }] }],
      ['id 非字符串', { chests: [{ id: 7, at: [1, 2], chips: 1 }] }],
      ['at 长度不对', { chests: [{ id: 'a', at: [1], chips: 1 }] }],
      ['at 不是数字', { chests: [{ id: 'a', at: [1, '2'], chips: 1 }] }],
      ['at 含 Infinity', { chests: [{ id: 'a', at: [1, Infinity], chips: 1 }] }],
      ['at 含 NaN', { chests: [{ id: 'a', at: [NaN, 2], chips: 1 }] }],
      ['at 缺失', { chests: [{ id: 'a', chips: 1 }] }],
      ['chips 负数', { chests: [{ id: 'a', at: [1, 2], chips: -1 }] }],
      ['chips 非数字', { chests: [{ id: 'a', at: [1, 2], chips: '3' }] }],
      ['chips 含 NaN', { chests: [{ id: 'a', at: [1, 2], chips: NaN }] }],
      ['chips 缺失', { chests: [{ id: 'a', at: [1, 2] }] }],
      ['label 非字符串', { chests: [{ id: 'a', at: [1, 2], chips: 1, label: 3 }] }],
      ['label 空白', { chests: [{ id: 'a', at: [1, 2], chips: 1, label: ' ' }] }],
    ];
    for (const [label, config] of badConfigs) {
      expect(() => parseChestsConfig(config), label).toThrow();
    }
    expect(() =>
      parseChestsConfig({
        chests: [
          { id: 'a', at: [1, 2], chips: 1 },
          { id: 'a', at: [2, 3], chips: 1 },
        ],
      }),
    ).toThrow(/重复/);
  });

  it('同时给出 chestIds 与 chests 时必须逐项完全一致（数量 / id / 顺序）', () => {
    const chests = [
      { id: 'a', at: [1, 2], chips: 1 },
      { id: 'b', at: [2, 3], chips: 2 },
    ];
    expect(() => parseChestsConfig({ chestIds: ['a'], chests })).toThrow(/数量不一致/);
    expect(() => parseChestsConfig({ chestIds: ['a', 'c'], chests })).toThrow(/不一致/);
    expect(() => parseChestsConfig({ chestIds: ['b', 'a'], chests })).toThrow(/不一致/);
  });
});

describe('P2-7 DataMap 宝箱装配：声明与实体一一对应 / fail-fast', () => {
  it('dataMapChestConfig 读出模板宝箱的声明 id、实体与交互半径', () => {
    const config = dataMapChestConfig(TEMPLATE_MAP_DEF);
    expect(config.declaredIds).toEqual([TEMPLATE_CHEST_ID]);
    expect(config.chests).toEqual([
      { id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7, label: '模板宝箱' },
    ]);
    expect(config.openRadius).toBe(120);

    // 只给 chests（不写 chestIds）时声明 id 即实体 id
    const chestsOnly = dataMapChestConfig(
      withChestsConfig({
        openRadius: 150,
        chests: [{ id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7 }],
      }),
    );
    expect(chestsOnly.declaredIds).toEqual([TEMPLATE_CHEST_ID]);
    expect(chestsOnly.chests).toEqual([{ id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7 }]);
    expect(chestsOnly.openRadius).toBe(150);
  });

  it('缺失实体（仅 chestIds）/ 数量不匹配 / id 不匹配 / 重复 id / 非法条目全部 fail-fast', () => {
    // 旧专用场景只写 chestIds 的配置在 DataMap 装配时不能「只注册不落地」
    expect(() =>
      dataMapChestConfig(
        withChestsConfig({
          store: 'map-state',
          chestIds: [TEMPLATE_CHEST_ID],
        }),
      ),
    ).toThrow(/声明 1 个宝箱，但实体定义为 0 个/);

    expect(() =>
      dataMapChestConfig(
        withChestsConfig({
          store: 'map-state',
          chestIds: [TEMPLATE_CHEST_ID],
          chests: [
            { id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7 },
            { id: 'template.other', at: [4, 2], chips: 1 },
          ],
        }),
      ),
    ).toThrow(/数量不一致/);

    expect(() =>
      dataMapChestConfig(
        withChestsConfig({
          store: 'map-state',
          chestIds: [TEMPLATE_CHEST_ID],
          chests: [{ id: 'template.other', at: [3, 2], chips: 7 }],
        }),
      ),
    ).toThrow(/不一致/);

    expect(() =>
      dataMapChestConfig(
        withChestsConfig({
          store: 'map-state',
          chests: [
            { id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7 },
            { id: TEMPLATE_CHEST_ID, at: [4, 2], chips: 1 },
          ],
        }),
      ),
    ).toThrow(/重复/);

    expect(() =>
      dataMapChestConfig(
        withChestsConfig({
          store: 'map-state',
          chests: [{ id: TEMPLATE_CHEST_ID, at: [3, 2], chips: -1 }],
        }),
      ),
    ).toThrow(/chips/);

    // 坏条目不再被静默丢弃（缺 chips 直接抛错）
    expect(() =>
      dataMapChestConfig(
        withChestsConfig({
          store: 'map-state',
          chests: [{ id: TEMPLATE_CHEST_ID, at: [3, 2] }],
        }),
      ),
    ).toThrow();

    // 多个 chests feature 声明存在歧义，同样 fail-fast
    const duplicateFeature: ExploreMapDef = {
      ...TEMPLATE_MAP_DEF,
      features: [
        ...TEMPLATE_MAP_DEF.features,
        {
          id: 'chests-2',
          feature: 'chests',
          config: {
            store: 'map-state',
            chests: [{ id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7 }],
          },
        },
      ],
    };
    expect(() => dataMapChestConfig(duplicateFeature)).toThrow(/chests feature 只能声明一次/);
  });

  it('assertDataMapChestBinding 断言声明与实体数量、id 一一对应', () => {
    const chest = { id: 'a', at: [1, 2] as const, chips: 1 };
    expect(() => assertDataMapChestBinding(['a'], [chest])).not.toThrow();
    expect(() => assertDataMapChestBinding([], [])).not.toThrow();
    expect(() => assertDataMapChestBinding(['a'], [])).toThrow(/声明 1 个宝箱，但实体定义为 0 个/);
    expect(() => assertDataMapChestBinding(['a', 'b'], [chest])).toThrow(
      /声明 2 个宝箱，但实体定义为 1 个/,
    );
    expect(() => assertDataMapChestBinding(['a'], [{ ...chest, id: 'b' }])).toThrow(/不一致/);
    expect(() => assertDataMapChestBinding(['a'], [chest, chest])).toThrow(/重复/);
    expect(() => assertDataMapChestBinding(['a', 'a'], [chest])).toThrow(/重复/);
  });

  it('validateExploreMapDef 在 DataMap 宿主下也拦截仅 chestIds 缺实体与非法 chests', () => {
    const missingEntities = validateExploreMapDef(
      withChestsConfig({
        store: 'map-state',
        chestIds: [TEMPLATE_CHEST_ID],
      }),
    );
    expect(missingEntities.ok).toBe(false);
    expect(missingEntities.errors.some((e) => e.includes('chests 实体定义'))).toBe(true);

    const duplicateIds = validateExploreMapDef(
      withChestsConfig({
        store: 'map-state',
        chests: [
          { id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7 },
          { id: TEMPLATE_CHEST_ID, at: [4, 2], chips: 1 },
        ],
      }),
    );
    expect(duplicateIds.ok).toBe(false);
    expect(duplicateIds.errors.some((e) => e.includes('重复'))).toBe(true);

    const mismatched = validateExploreMapDef(
      withChestsConfig({
        store: 'map-state',
        chestIds: [TEMPLATE_CHEST_ID],
        chests: [{ id: 'template.other', at: [3, 2], chips: 7 }],
      }),
    );
    expect(mismatched.ok).toBe(false);
    expect(mismatched.errors.some((e) => e.includes('不一致'))).toBe(true);
  });
});
