import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));

import { characterDepth } from '../src/render/layers';
import { CINING_FOG, ciningFogAlpha } from '../src/world/cining-fog';
import {
  ciningPropDepth,
  ciningRevealForCanopy,
  ciningRevealForCell,
  ciningRevealForPreparedCanopy,
  ciningRevealFromState,
  prepareCanopyReveal,
  type CiningCanopyProbe,
} from '../src/world/cining-garden-reveal';

const set = (...keys: string[]) => new Set(keys);
/** 模拟西院海棠（根脚 (8,54)）的不透明覆盖格：底部树干/树冠。 */
const TREE_PROBES: readonly CiningCanopyProbe[] = [
  { col: 8, row: 54, weight: 0.72 }, { col: 8, row: 53, weight: 0.86 },
  { col: 8, row: 51, weight: 0.99 }, { col: 7, row: 50, weight: 1 },
  { col: 8, row: 50, weight: 1 }, { col: 9, row: 50, weight: 1 },
  { col: 8, row: 48, weight: 0.26 }, { col: 7, row: 48, weight: 0.09 },
];

describe('cining-garden-reveal：纵深与白雾同源', () => {
  it('立物深度与角色/敌人/宝箱同一 characterDepth 表，脚底更靠南者在前', () => {
    expect(ciningPropDepth(5253)).toBe(characterDepth(5253, 72 * 96));
    const treeDepth = ciningPropDepth(5253);
    const northPlayer = ciningPropDepth(5040);
    const southPlayer = ciningPropDepth(5424);
    expect(northPlayer).toBeLessThan(treeDepth);
    expect(southPlayer).toBeGreaterThan(treeDepth);
    expect(treeDepth).toBeGreaterThanOrEqual(1000);
    expect(treeDepth).toBeLessThan(1900);
  });

  it('单格三态：unknown 隐藏、explored 透明度=1−ciningFogAlpha、visible 为 1', () => {
    const unknown = ciningRevealForCell(8, 54, set(), set());
    expect(unknown).toMatchObject({ state: 'unknown', alpha: 0, visible: false });
    const explored = ciningRevealForCell(8, 54, set(), set('8,54'));
    expect(explored.state).toBe('explored');
    expect(explored.alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 6);
    expect(explored.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 6);
    expect(explored.visible).toBe(true);
    const visible = ciningRevealForCell(8, 54, set('8,54'), set('8,54'));
    expect(visible).toMatchObject({ state: 'visible', alpha: 1, visible: true });
    // 三态透明度全部由 ciningFogAlpha 推出，不写死 0.13 / 0.87 等数值。
    expect(ciningRevealFromState('unknown').alpha).toBeCloseTo(1 - ciningFogAlpha('unknown'), 6);
    expect(ciningRevealFromState('explored').alpha).toBeCloseTo(1 - ciningFogAlpha('explored'), 6);
    expect(ciningRevealFromState('visible').alpha).toBeCloseTo(1 - ciningFogAlpha('visible'), 6);
  });

  it('邮件 277 第 6 条：立物/石狮三态淡出由 0.039 派生为未知 0、已探索 0.961、当前 1', () => {
    expect(CINING_FOG.exploredAlpha).toBe(0.039);
    expect(ciningRevealFromState('unknown').alpha).toBe(0);
    expect(ciningRevealFromState('explored').alpha).toBeCloseTo(0.961, 12);
    expect(ciningRevealFromState('visible').alpha).toBe(1);
    expect(ciningRevealForCell(8, 54, set(), set('8,54')).alpha).toBeCloseTo(0.961, 12);
    expect(ciningRevealForCell(8, 54, set('8,54'), set('8,54')).alpha).toBe(1);
  });

  it('预计算探针/邻域：热路径每次返回同一冻结结果，无新对象', () => {
    const prepared = prepareCanopyReveal(8, 54, TREE_PROBES);
    expect(prepared.anchorKey).toBe('8,54');
    expect(prepared.probeKeys.length).toBe(TREE_PROBES.length);
    expect(prepared.vicinity.length).toBe(9);
    const actor = { col: 8, row: 56, key: '8,56' };
    const a = ciningRevealForPreparedCanopy(prepared, set('8,55'), set('8,55'), actor);
    const b = ciningRevealForPreparedCanopy(prepared, set('8,55'), set('8,55'), actor);
    expect(a).toBe(b);
    expect(a).toBe(ciningRevealFromState('visible'));
    const u = ciningRevealForPreparedCanopy(prepared, set(), set());
    expect(u).toBe(ciningRevealFromState('unknown'));
  });

  it('树根/树池格未探索但人站在树冠下：不透明显形，不漏出身后角色', () => {
    // 根脚 (8,54) 完全不在 explored/visible；玩家格 (8,51) 是可见的不透明覆盖格。
    const reveal = ciningRevealForCanopy(8, 54, TREE_PROBES, set('8,51'), set('8,51'), { occupied: ['8,51'] });
    expect(reveal).toMatchObject({ state: 'visible', alpha: 1, visible: true });
  });

  it('回归：角色压在树冠不透明覆盖内但脚底格不在 visible（背向/环境光不写入 visible）仍整树遮挡', () => {
    // visible/explored 都不含角色脚底格 (8,51)，也不含树根；角色实际位于树冠覆盖格内 → 必须 visible alpha 1。
    const reveal = ciningRevealForCanopy(8, 54, TREE_PROBES, set('24,66'), set(), { occupied: ['8,51'] });
    expect(reveal).toMatchObject({ state: 'visible', alpha: 1, visible: true });
  });

  it('站在树南侧、根脚格不可站故从未进入 explored：根脚邻近地面可见即显形', () => {
    const reveal = ciningRevealForCanopy(8, 54, TREE_PROBES, set('8,55', '8,56'), set('8,55', '8,56'), { occupied: ['8,56'] });
    expect(reveal).toMatchObject({ state: 'visible', alpha: 1, visible: true });
  });

  it('完全陌生的立物隐藏：远处仅一片树冠叶子进入可见格，不会点亮整棵树', () => {
    // 只看到树顶 (8,48) 那片叶子（权重 0.26），根脚周围 1 格（53..55 行）都未知。
    const reveal = ciningRevealForCanopy(8, 54, TREE_PROBES, set('8,48'), set('8,48'), { occupied: ['24,12'] });
    expect(reveal).toMatchObject({ state: 'unknown', alpha: 0, visible: false });
    // 覆盖格有 2 格已探索但只占总权重 <25% 也不亮。
    const tiny = ciningRevealForCanopy(8, 54, TREE_PROBES, set(), set('8,48', '7,48'), { occupied: ['24,12'] });
    expect(tiny.state).toBe('unknown');
  });

  it('已探索但不在视野：按 1−fog 淡出；角色贴近（<=3 格）时提亮为整件 alpha 1', () => {
    const far = ciningRevealForCanopy(8, 54, TREE_PROBES, set(), set('8,54'), { occupied: ['24,66'] });
    expect(far.state).toBe('explored');
    expect(far.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 6);
    const near = ciningRevealForCanopy(8, 54, TREE_PROBES, set(), set('8,54'), { occupied: ['8,56'] });
    expect(near).toMatchObject({ state: 'visible', alpha: 1, visible: true });
    const unknown = ciningRevealFromState('unknown');
    expect(unknown.visible).toBe(false);
  });
});
