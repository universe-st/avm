import { afterEach, describe, expect, it } from 'vitest';
import { SCENE_KEYS } from '../src/app/scene-keys';
import {
  FEATURE_CATALOG,
  MAP_REGISTRY,
  UI_REGISTRY,
  getFeature,
  getMap,
  getUi,
  listFeatures,
  listMaps,
  listUi,
  registerFeature,
  registerMap,
  registerUi,
  resetExploreRegistry,
  unregisterFeature,
  unregisterMap,
  unregisterUi,
  validateExploreMapDef,
  type ConditionExpr,
  type ExploreFeature,
  type ExploreMapDef,
  type MapFeatureEntry,
} from '../src/explore';
import { BUILTIN_FEATURE_IDS } from '../src/explore/features/builtin';

// ---------------------------------------------------------------------------
// 测试夹具
// ---------------------------------------------------------------------------

interface MiniFeatureConfig {
  readonly enabled: boolean;
  readonly count?: number;
}

/** 取出内置 kitchen 定义做底板，再按用例覆盖。 */
function baseMapDef(overrides: Partial<ExploreMapDef> = {}): ExploreMapDef {
  const base = getMap('kitchen');
  if (!base) throw new Error('内置 kitchen 未登记');
  return {
    ...base,
    id: 'test-map',
    title: '测试地图',
    tags: ['test'],
    description: '单测用地图',
    ...overrides,
  };
}

function withFeatures(features: readonly MapFeatureEntry[]): ExploreMapDef {
  return baseMapDef({ features });
}

function withStages(stages: ExploreMapDef['guide']['stages']): ExploreMapDef {
  return baseMapDef({ guide: { stages } });
}

/** 一个用于测试的能力：config 必须是 `{ enabled: boolean }`。 */
function makeTestFeature(id = 'test-feature'): ExploreFeature<MiniFeatureConfig> {
  return {
    id,
    title: '测试能力',
    parseConfig(raw: unknown): MiniFeatureConfig {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        throw new Error('config 必须是对象');
      }
      const config = raw as Record<string, unknown>;
      if (typeof config.enabled !== 'boolean') {
        throw new Error('enabled 必须是布尔值');
      }
      if (config.count !== undefined && (typeof config.count !== 'number' || config.count < 0)) {
        throw new Error('count 必须是非负数字');
      }
      return { enabled: config.enabled, count: config.count as number | undefined };
    },
    create() {
      return {};
    },
  };
}

afterEach(() => {
  resetExploreRegistry();
});

// ---------------------------------------------------------------------------
// 内置地图元数据
// ---------------------------------------------------------------------------

describe('MAP_REGISTRY 内置三图元数据', () => {
  it('三条地图已登记且顺序为 kitchen → cining → kunning', () => {
    expect(listMaps().map((def) => def.id)).toEqual(['kitchen', 'cining', 'kunning']);
    expect([...MAP_REGISTRY.keys()]).toEqual(['kitchen', 'cining', 'kunning']);
    expect(MAP_REGISTRY.size).toBe(3);
  });

  it('kitchen 元数据正确', () => {
    const def = getMap('kitchen');
    expect(def).toBeDefined();
    expect(def?.sceneKey).toBe(SCENE_KEYS.ch01Kitchen);
    expect(def?.title).toBe('第一章 · 第二节 御膳房');
    expect(def?.checkpoint).toBe('kitchen.explore');
    expect(def?.saveModule).toBe('ch01Kitchen');
    expect(def?.bgm).toBe('ch01Kitchen');
    expect(def?.assets.bundle).toBe('ch01.kitchen');
    expect(def?.tags).toContain('kitchen');
    expect(def?.status).toBe('ready');
  });

  it('cining 元数据正确', () => {
    const def = getMap('cining');
    expect(def).toBeDefined();
    expect(def?.sceneKey).toBe(SCENE_KEYS.ch01Cining);
    expect(def?.title).toBe('第一章 · 皇城首区 慈宁宫');
    expect(def?.checkpoint).toBe('cining.explore');
    expect(def?.saveModule).toBe('ch01Cining');
    expect(def?.bgm).toBe('ch01Outdoor');
    expect(def?.assets.bundle).toBe('ch01.cining');
    expect(def?.tags).toContain('cining');
    expect(def?.status).toBe('ready');
  });

  it('kunning 元数据正确', () => {
    const def = getMap('kunning');
    expect(def).toBeDefined();
    expect(def?.sceneKey).toBe(SCENE_KEYS.ch01Kunning);
    expect(def?.title).toBe('第一章 · 第四节 坤宁宫');
    expect(def?.checkpoint).toBe('kunning.explore');
    expect(def?.saveModule).toBe('ch01Kunning');
    expect(def?.bgm).toBe('ch01Outdoor');
    expect(def?.assets.bundle).toBe('ch01.kunning');
    expect(def?.tags).toContain('kunning');
    expect(def?.status).toBe('ready');
  });

  it('三张地图的 stageRequires 都是非空字符串数组', () => {
    for (const def of listMaps()) {
      expect(def.assets.stageRequires.length).toBeGreaterThan(0);
      expect(def.assets.stageRequires.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// validateExploreMapDef：内置三图通过
// ---------------------------------------------------------------------------

describe('validateExploreMapDef 正例', () => {
  it('三张内置地图全部通过校验', () => {
    for (const def of listMaps()) {
      const result = validateExploreMapDef(def);
      expect(result.errors).toEqual([]);
      expect(result.ok).toBe(true);
    }
  });

  it('带合法 feature、剧本、触发器、阶段表的地图通过校验', () => {
    registerFeature(makeTestFeature());
    const def = baseMapDef({
      points: {
        pool: { x: 100, y: 200 },
      },
      features: [{ feature: 'test-feature', config: { enabled: true, count: 2 } }],
      story: {
        scripts: {
          intro: {
            id: 'intro',
            beats: [
              { id: 'b1', line: { speaker: '周全', text: '先看看。' } },
              { id: 'b2', cue: 'camera-pan', params: { to: 'pool' } },
              { id: 'b3', waitMs: 300 },
            ],
          },
        },
        triggers: [
          {
            id: 't1',
            when: { all: [{ field: 'edictClue', eq: true }, { computed: 'lionsAligned', truthy: true }] },
            do: [
              { type: 'play-script', script: 'intro' },
              { type: 'set-state', key: 'fountainSolved', value: true },
              { type: 'teleport', point: 'pool' },
            ],
            once: true,
            priority: 1,
          },
        ],
      },
      guide: {
        stages: [
          {
            id: 'stage-1',
            when: { not: { field: 'openingSeen', eq: true } },
            objective: '先到前面看看',
            questId: 'q-main',
            questTitle: '坤宁宫',
            target: { point: 'pool' },
            targetLabel: '前面',
            tasks: [{ id: 'task-1', label: '走到前面', when: { field: 'edictClue', eq: true } }],
          },
          {
            id: 'stage-2',
            when: { any: [{ field: 'edictClue', in: [true, false] }, { field: 'progress', truthy: false }] },
            objective: '取得手谕',
            questId: 'q-edict',
            questTitle: '手谕',
            target: { actor: 'witness' },
            targetLabel: '西墙',
          },
        ],
      },
      state: {
        fields: {
          openingSeen: { type: 'boolean', default: false },
          edictClue: { type: 'boolean', default: false },
          lions: { type: 'number[]', default: [1, 0, 3, 2], maxLength: 4 },
          cleared: { type: 'string[]', maxLength: 64, itemType: 'string' },
        },
        maxExplored: 4096,
      },
      ui: {
        location: '坤宁宫 / 宫苑',
        chapter: '第一章 · 权力之梦',
        slots: [
          { id: 'action-1', kind: 'button', order: 1 },
          { id: 'divination', kind: 'button', visible: { computed: 'hasEdict', truthy: true } },
        ],
        extraActions: [
          {
            id: 'view-edict',
            slot: 'action-1',
            label: '查看手谕',
            icon: 'ui.icon.edict',
            visibleWhen: { field: 'edictClue', eq: true },
            actionId: 'open-edict',
          },
        ],
        modals: [{ id: 'leave-confirm', kind: 'confirm', title: '离开？', body: '（正文）' }],
      },
    });
    const result = validateExploreMapDef(def);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 注册表：重复注册 / 清理隔离
// ---------------------------------------------------------------------------

describe('注册表重复注册与隔离', () => {
  it('重复 registerMap 抛错（含内置 id 与自定义 id）', () => {
    expect(() => registerMap(baseMapDef({ id: 'kitchen' }))).toThrow(/重复注册地图/);
    const custom = baseMapDef({ id: 'dup-map' });
    registerMap(custom);
    expect(() => registerMap(baseMapDef({ id: 'dup-map' }))).toThrow(/重复注册地图/);
    expect(getMap('dup-map')).toBe(custom);
  });

  it('重复 registerFeature 抛错', () => {
    registerFeature(makeTestFeature('dup-feature'));
    expect(() => registerFeature(makeTestFeature('dup-feature'))).toThrow(/重复注册 feature/);
    expect(FEATURE_CATALOG.get('dup-feature')?.id).toBe('dup-feature');
    expect(listFeatures().map((f) => f.id)).toContain('dup-feature');
  });

  it('重复 registerUi 抛错，并支持 getUi / listUi / unregisterUi', () => {
    const ui = {
      id: 'test-ui',
      slots: [{ id: 'slot-1', kind: 'button' as const }],
      extraActions: [{ id: 'act-1', slot: 'slot-1', label: '动作' }],
    };
    registerUi(ui);
    expect(() => registerUi({ ...ui })).toThrow(/重复注册 ui/);
    expect(getUi('test-ui')).toBe(ui);
    expect(listUi().map((item) => item.id)).toContain('test-ui');
    expect(UI_REGISTRY.get('test-ui')).toBe(ui);
    expect(unregisterUi('test-ui')).toBe(true);
    expect(getUi('test-ui')).toBeUndefined();
  });

  it('unregisterMap / unregisterFeature 可清理，reset 还原内置状态', () => {
    registerMap(baseMapDef({ id: 'temp-map' }));
    registerFeature(makeTestFeature('temp-feature'));
    expect(unregisterMap('temp-map')).toBe(true);
    expect(unregisterFeature('temp-feature')).toBe(true);
    expect(getMap('temp-map')).toBeUndefined();
    expect(getFeature('temp-feature')).toBeUndefined();

    registerMap(baseMapDef({ id: 'temp-map-2' }));
    registerFeature(makeTestFeature('temp-feature-2'));
    resetExploreRegistry();
    expect(listMaps().map((def) => def.id)).toEqual(['kitchen', 'cining', 'kunning']);
    expect(listFeatures().map((feature) => feature.id)).toEqual([...BUILTIN_FEATURE_IDS]);
    expect(listUi()).toEqual([]);
    expect(getFeature('temp-feature-2')).toBeUndefined();
    expect(getMap('temp-map-2')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 负例：未知 feature / 坏 config / 重复 questId / 坏 condition / 坏 trigger
// ---------------------------------------------------------------------------

describe('validateExploreMapDef 负例', () => {
  it('未知 feature 被拦截', () => {
    const result = validateExploreMapDef(withFeatures([{ feature: 'no-such-feature', config: {} }]));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('未注册的 feature') && e.includes('no-such-feature'))).toBe(true);
  });

  it('已知 feature 但 config 非法被拦截', () => {
    registerFeature(makeTestFeature());
    const result = validateExploreMapDef(
      withFeatures([{ feature: 'test-feature', config: { enabled: 'yes' } }]),
    );
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('配置非法') && e.includes('enabled 必须是布尔值'))).toBe(true);
  });

  it('feature 缺少 config 字段被拦截', () => {
    registerFeature(makeTestFeature());
    const def = withFeatures([{ feature: 'test-feature' } as unknown as MapFeatureEntry]);
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('缺少 config 字段'))).toBe(true);
  });

  it('重复 questId 被拦截', () => {
    const stage = (id: string): ExploreMapDef['guide']['stages'][number] => ({
      id,
      when: { field: 'openingSeen', eq: true },
      objective: '目标',
      questId: 'q-same',
      questTitle: '同名任务',
      target: { point: 'spot' },
      targetLabel: '地点',
    });
    const result = validateExploreMapDef(withStages([stage('s1'), stage('s2')]));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('questId 重复') && e.includes('q-same'))).toBe(true);
  });

  it('坏 condition：不支持的操作符被拦截', () => {
    const bad = { field: 'edictClue', greaterThan: 5 } as unknown as ConditionExpr;
    const result = validateExploreMapDef(
      withStages([
        {
          id: 's1',
          when: bad,
          objective: '目标',
          questId: 'q1',
          questTitle: '任务',
          target: { point: 'spot' },
          targetLabel: '地点',
        },
      ]),
    );
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('不支持的比较运算符') && e.includes('greaterThan'))).toBe(true);
  });

  it('坏 condition：空 all / 空 any / not null / 缺少运算符 / 非法字段路径都被拦截', () => {
    const badConditions: ConditionExpr[] = [
      { all: [] },
      { any: [] },
      { not: null } as unknown as ConditionExpr,
      { field: 'edictClue' },
      { field: 'bad path!' },
      { computed: '' },
      { field: 'x', truthy: 'yes' } as unknown as ConditionExpr,
      { field: 'x', in: [] },
      { field: 'x', eq: { nested: true } } as unknown as ConditionExpr,
      { field: 'x', eq: true, computed: 'y', truthy: true } as unknown as ConditionExpr,
    ];
    for (const [index, when] of badConditions.entries()) {
      const result = validateExploreMapDef(
        withStages([
          {
            id: `s${index}`,
            when,
            objective: '目标',
            questId: `q${index}`,
            questTitle: '任务',
            target: { point: 'spot' },
            targetLabel: '地点',
          },
        ]),
      );
      expect(result.ok, `坏条件 #${index} 应该被拦截`).toBe(false);
      expect(result.errors.length, `坏条件 #${index} 应有错误信息`).toBeGreaterThan(0);
    }
  });

  it('stage target 必须且只能有 point / actor 之一', () => {
    const result = validateExploreMapDef(
      withStages([
        {
          id: 's1',
          when: { field: 'a', truthy: true },
          objective: '目标',
          questId: 'q1',
          questTitle: '任务',
          target: { point: 'spot', actor: 'npc' } as unknown as { point: string },
          targetLabel: '地点',
        },
      ]),
    );
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('target'))).toBe(true);
  });

  it('trigger 引用的 script 不存在被拦截', () => {
    const def = baseMapDef({
      story: {
        scripts: {},
        triggers: [
          {
            id: 't1',
            when: { field: 'openingSeen', eq: true },
            do: { type: 'play-script', script: 'missing-script' },
          },
        ],
      },
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('引用的剧本') && e.includes('missing-script'))).toBe(true);
  });

  it('trigger 动作类型未知 / 缺少必要字段被拦截', () => {
    const def = baseMapDef({
      story: {
        scripts: {
          s: { id: 's', beats: [{ id: 'b', waitMs: 10 }] },
        },
        triggers: [
          {
            id: 't1',
            when: { field: 'a', truthy: true },
            do: [
              { type: 'unknown-action' },
              { type: 'play-script' },
            ] as unknown as ExploreMapDef['story']['triggers'][number]['do'],
          },
        ],
      },
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('不支持的动作类型'))).toBe(true);
    expect(result.errors.some((e) => e.includes('.script: 必须是非空字符串'))).toBe(true);
  });

  it('beat 形状非法 / 剧本 key 与 id 不一致 / 空 beats 被拦截', () => {
    const def = baseMapDef({
      story: {
        scripts: {
          empty: { id: 'empty', beats: [] },
          mismatch: { id: 'other', beats: [{ id: 'b', line: { text: 'hi' } }] },
          badBeat: {
            id: 'badBeat',
            beats: [{ id: 'b1', line: { text: 'a' }, waitMs: 10 } as unknown as { id: string; line: { text: string } }],
          },
          badWait: { id: 'badWait', beats: [{ id: 'b1', waitMs: -5 }] },
        },
        triggers: [],
      },
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('至少需要一拍'))).toBe(true);
    expect(result.errors.some((e) => e.includes('必须与 scripts 的 key'))).toBe(true);
    expect(result.errors.some((e) => e.includes('beat 必须且只能包含'))).toBe(true);
    expect(result.errors.some((e) => e.includes('waitMs'))).toBe(true);
  });

  it('缺少必需字段 / 非法 id / 未知 sceneKey 被拦截', () => {
    const result = validateExploreMapDef({});
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('id:'))).toBe(true);
    expect(result.errors.some((e) => e.includes('sceneKey:'))).toBe(true);
    expect(result.errors.some((e) => e.includes('room:'))).toBe(true);

    const badId = validateExploreMapDef(baseMapDef({ id: 'Bad Id' }));
    expect(badId.ok).toBe(false);
    expect(badId.errors.some((e) => e.includes('非法 id'))).toBe(true);

    const badSceneKey = validateExploreMapDef(
      baseMapDef({ sceneKey: 'not-a-scene' as unknown as ExploreMapDef['sceneKey'] }),
    );
    expect(badSceneKey.ok).toBe(false);
    expect(badSceneKey.errors.some((e) => e.includes('未知场景 key'))).toBe(true);

    const badBgm = validateExploreMapDef(
      baseMapDef({ bgm: 'no-such-bgm' as unknown as ExploreMapDef['bgm'] }),
    );
    expect(badBgm.ok).toBe(false);
    expect(badBgm.errors.some((e) => e.includes('未知 BGM'))).toBe(true);
  });

  it('房间非法（ascii 行数不符）由 validateRoom 拦截', () => {
    const base = baseMapDef();
    const def = baseMapDef({
      room: { ...base.room, ascii: ['###'] },
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.startsWith('room:') && e.includes('ascii 行数'))).toBe(true);
  });

  it('garden / enemies / state / ui 基本形状错误被拦截', () => {
    const def = baseMapDef({
      garden: { tiles: [{ key: '', cols: 0, rows: 1, tileSize: 96 }], overhead: [], props: [] },
      enemies: { patrols: [{ id: 'e1', kind: 'phantom' }] },
      state: { fields: { bad: { type: 'nope' as unknown as 'boolean' } } },
      ui: {
        slots: [{ id: 's', kind: 'weird' as unknown as 'button' }],
        extraActions: [{ id: 'a', slot: '', label: '' }],
      },
    });
    const result = validateExploreMapDef(def);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('garden.tiles[0].key'))).toBe(true);
    expect(result.errors.some((e) => e.includes('enemies.patrols[0]') && e.includes('path 或 at'))).toBe(true);
    expect(result.errors.some((e) => e.includes('state.fields.bad.type'))).toBe(true);
    expect(result.errors.some((e) => e.includes('ui.slots[0].kind'))).toBe(true);
    expect(result.errors.some((e) => e.includes('ui.extraActions[0].slot'))).toBe(true);
  });

  it('校验器永不抛异常（含畸形输入）', () => {
    const weirdInputs: unknown[] = [
      null,
      undefined,
      42,
      'text',
      [],
      { id: 1, sceneKey: {}, title: [], room: 'x', garden: [], enemies: null, features: 'x', story: 1, guide: [] },
    ];
    for (const input of weirdInputs) {
      expect(() => validateExploreMapDef(input)).not.toThrow();
      expect(validateExploreMapDef(input).ok).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// 类型契约（编译期 + 运行时字段）
// ---------------------------------------------------------------------------

describe('类型契约导出', () => {
  it('ExploreMapDef / ExploreFeature / ConditionExpr 可被外部引用', () => {
    const expr: ConditionExpr = { all: [{ field: 'edictClue', eq: true }, { computed: 'lionsAligned', eq: true }] };
    expect(Array.isArray((expr as { all: unknown[] }).all)).toBe(true);

    const feature: ExploreFeature<MiniFeatureConfig> = makeTestFeature();
    expect(feature.id).toBe('test-feature');
    expect(typeof feature.parseConfig).toBe('function');
    expect(typeof feature.create).toBe('function');

    const def: ExploreMapDef = baseMapDef();
    expect(def.story.scripts).toBeDefined();
    expect(def.guide.stages.length).toBeGreaterThan(0);
  });
});
