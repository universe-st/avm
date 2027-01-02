import { describe, expect, it, vi } from 'vitest';
import { YANGXIN_MAP as map } from '../src/maps/ch01-yangxin';
import { validateExploreMapDef } from '../src/explore/validate-map-def';
import { parseChestsConfig } from '../src/explore/features/builtin';
import { parseScrutiny, scrutinyPatrolFeature, stepScrutiny } from '../src/explore/features/enemies/scrutiny';
import { exitGateFeature } from '../src/explore/features/puzzles/exit-gate';
import { TriggerEngine } from '../src/explore/triggers';
import { buildDataMapRoom, buildDataMapFieldGardenDef, createDataMapStateModel, dataMapChestConfig,
  dataMapQuestViews, dataMapConditionContext, dispatchDataMapTrigger } from '../src/explore/data-map-model';
import { starterRun, addItem } from '../src/rpg/run-state';
import { addFragments } from '../src/rpg/fragments';
import type { FeatureContext, FeatureStage } from '../src/explore/types';

const model = createDataMapStateModel(map);
const room = buildDataMapRoom(map);
const feature = (id: string) => map.features.find(f => f.feature === id)!.config;
const scrutiny = parseScrutiny(feature('scrutiny-patrol'));
const { chests } = dataMapChestConfig(map);
const sample = {
  room: { ...room, size: [6, 1] as const, ascii: ['......'], origin: { x: 0, y: 0 } },
  origin: { x: 48, y: 48 }, facing: 0, target: { x: 240, y: 48 },
  vision: { fovDeg: 70, rangeTiles: 4 }, deltaMs: 100,
};

describe('养心殿：正式地图包由通用运行时装配', () => {
  it('严格校验及宿主入口、三态雾、景物、战斗路由', () => {
    const result = validateExploreMapDef(map, { dataMapRuntime: true });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(room.size).toEqual([40, 56]);
    expect(room.spawn).toMatchObject({ at: [20, 52], facing: 'up' });
    expect(map.garden.fogMode).toBe('palace-tristate');
    const garden = buildDataMapFieldGardenDef(map, room);
    expect(garden.runtime.prePauseSync).toContain('standees');
    expect(garden.standees?.items.length).toBeGreaterThan(0);
    expect(garden.petals).toBeDefined();
    expect(map.battles).toContainEqual(expect.objectContaining({ id: 'chu', battleId: 'battle.ch01.yangxin.chu', module: 'battleYangxin' }));
  });
  it('礼遇五人，三名查验者沿多点路线巡逻且每次停顿 ≥2.5 秒', () => {
    const checks = map.enemies.patrols.filter(unit => unit.role === scrutiny.role);
    expect(checks).toHaveLength(3);
    expect(room.patrols).toHaveLength(8);
    for (const unit of checks) {
      const patrol = room.patrols!.find(p => p.id === unit.id)!;
      expect(patrol.path.length).toBeGreaterThan(1);
      expect(patrol.pauseMs).toBeGreaterThanOrEqual(2500);
      expect(patrol.speed).toBeGreaterThan(0);
    }
  });
  it('点位、演员、战斗和已见字段都必须是显式地图引用', () => {
    const config = feature('story-sequence') as { sequences: unknown[]; actors: unknown[] };
    const broken = { ...map, features: [{ feature: 'story-sequence', config: { ...config,
      actors: [{ id: 'npc', point: 'missing', still: { down: 'img.bad' }, scale: 1, foot: 1 }],
      sequences: [{ id: 'bad', seen: 'missing', start: { point: 'missing', radius: 10 },
        finish: { battle: 'missing', teleport: 'missing' }, steps: [{ lines: [{ text: '测试' }], cues: { 0: {
          camera: { point: 'missing' }, move: [{ actor: 'missing', point: 'missing' }],
        } } }] }],
    } }] };
    const result = validateExploreMapDef(broken);
    expect(result.ok).toBe(false);
    for (const label of ['.seen', '.finish.battle', '.finish.teleport', '.actors[0].point', '.start.point', '.camera.point', '.move[0].point', '.move[0].actor']) {
      expect(result.errors.some(e => e.includes(label)), label).toBe(true);
    }
  });
  it('正面连续 1400ms 触发；间断、背面、遮墙、超距立即清零', () => {
    let ms = 0;
    for (let i = 0; i < 13; i++) ms = stepScrutiny(ms, sample, scrutiny);
    expect(ms).toBe(1300);
    expect(stepScrutiny(ms, sample, scrutiny)).toBe(1400);
    expect(stepScrutiny(ms, { ...sample, facing: Math.PI }, scrutiny)).toBe(0);
    expect(stepScrutiny(ms, { ...sample, room: { ...sample.room, ascii: ['.#....'] } }, scrutiny)).toBe(0);
    expect(stepScrutiny(ms, { ...sample, target: { x: 528, y: 48 } }, scrutiny)).toBe(0);
  });
  it('只有正面贴身立即触发，侧后方贴身不误判', () => {
    const close = { ...sample, target: { x: 96, y: 48 } };
    expect(stepScrutiny(0, close, scrutiny)).toBe(1400);
    expect(stepScrutiny(0, { ...close, facing: Math.PI }, scrutiny)).toBe(0);
  });
  it('查验能力：分发信号、无接收方退回安全点、关停后旧回调作废', () => {
    let caught = () => {};
    const signal = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    const teleport = vi.fn();
    const stage = { busy: () => false, isAlive: () => true, signal,
      bindScrutiny: (_cfg: unknown, cb: typeof caught) => { caught = cb; } } as unknown as FeatureStage;
    const ctx = { stage, world: { teleport } } as unknown as FeatureContext;
    const runtime = scrutinyPatrolFeature.create(ctx, scrutiny);
    caught();
    expect(signal).toHaveBeenCalledWith('scrutiny');
    expect(teleport).not.toHaveBeenCalled();
    caught();
    expect(teleport).toHaveBeenCalledWith('safe');
    runtime.destroy?.();
    caught();
    expect(signal).toHaveBeenCalledTimes(2);
  });
  it('异常查验配置、空箱、未知碎片、负数奖励被拒绝', () => {
    for (const bad of [null, {}, { ...scrutiny, thresholdMs: 0 }, { ...scrutiny, greetings: {} }]) {
      expect(() => parseScrutiny(bad)).toThrow();
    }
    for (const fixed of [{ count: 1 }, { count: 1, fragment: 'bad' }, { item: 'bun', count: -1 }]) {
      expect(() => parseChestsConfig({ chests: [{ id: 'bad', chips: 0, at: [1, 1], fixed }] })).toThrow();
    }
  });
  it('10 箱精确发奖，不另抽随机零食，重复打开失败，回访保留已探与已听', () => {
    const state = model.readState(starterRun());
    state.openingSeen = state.eavesdropSeen = true;
    state.explored = ['20,52', '20,50'];
    let run = model.writeState(starterRun(), state);
    expect(chests).toHaveLength(10);
    for (const chest of chests) {
      const result = model.openChest(run, chest.id, chests);
      if (!result.ok) throw new Error(result.message);
      run = result.run;
      expect(model.openChest(run, chest.id, chests).ok).toBe(false);
    }
    expect(run.inventory).toEqual({ phone: 1, chip: 7, bun: 2 });
    expect(run.fragments).toEqual({ 'emo.joy.shard': 2, 'emo.angry.shard': 2, 'emo.happy.shard': 2,
      'emo.calm.shard': 2, 'emo.awkward.shard': 2, 'virtue.brave.shard': 2 });
    run = model.writeState(run, model.readState(run));
    expect(model.openedChestIds(run)).toHaveLength(10);
    expect(model.readState(run)).toMatchObject({ openingSeen: true, eavesdropSeen: true, explored: ['20,52', '20,50'] });
  });
  it('混合宝箱任一栏溢出时，无半份奖励且不标记已开', () => {
    const base = starterRun();
    for (const run of [addItem(base, 'chip', 98), { ...base, fragments: addFragments({}, 'virtue.brave.shard', 98) }]) {
      const before = JSON.stringify(run);
      expect(model.openChest(run, 'yx.chest.10', chests).ok).toBe(false);
      expect(model.openedChestIds(run)).toHaveLength(0);
      expect(JSON.stringify(run)).toBe(before);
    }
  });
  it('支路见闻不锁主线，目标不剧透，高潮后任务完成', () => {
    const state = model.readState(starterRun());
    const views = () => dataMapQuestViews(map, room, dataMapConditionContext(state, {}));
    expect(views()).toHaveLength(0);
    state.openingSeen = true;
    const baseline = views();
    expect(baseline[0]?.target).toEqual(map.points?.courtyard);
    expect(JSON.stringify(baseline)).not.toMatch(/精英|矿工|电锯/);
    for (const key of ['boxSeen', 'peekSeen', 'menuSeen', 'eavesdropSeen']) {
      state[key] = true;
      expect(views()).toEqual(baseline);
    }
    state.courtyardDone = true;
    expect(views()[0]?.status).toBe('done');
  });
  it('出口只交给宿主，不能提前写完成，切场失败还能再走', () => {
    const leave = vi.fn();
    const runtime = exitGateFeature.create({ world: { leave } } as unknown as FeatureContext,
      exitGateFeature.parseConfig(feature('exit-gate')));
    const action = runtime.actions?.()[0]!;
    action.invoke(); action.invoke(); runtime.destroy?.(); action.invoke();
    expect(leave).toHaveBeenCalledTimes(2);
    expect(leave).toHaveBeenCalledWith('ch01Kunning', { fromYangxin: true });
  });
  it('waitForEnd 先播台词，完成后才调动作和持久化，双回调只执行一次', () => {
    const state = model.readState(starterRun());
    let finish: (() => void) | undefined;
    const executeAction = vi.fn(), commitOnce = vi.fn();
    const result = dispatchDataMapTrigger({ id: 'gate', once: true, when: { field: 'ready', eq: true },
      do: [{ type: 'play-script', script: 'opening', waitForEnd: true }, { type: 'battle', battleId: 'chu' }] },
      map, new TriggerEngine(), state, 10, { playScript: (_, done) => { finish = done; return true; }, executeAction, commitOnce });
    expect(result.fired).toBe(true);
    expect(state.flags['trigger.gate']).toBeUndefined();
    expect(executeAction).not.toHaveBeenCalled();
    finish?.(); finish?.();
    expect(state.flags['trigger.gate']).toBe(true);
    expect(commitOnce).toHaveBeenCalledTimes(1);
    expect(executeAction).toHaveBeenCalledTimes(1);
  });
});
