import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BATTLE_LAYOUT, BATTLE_RAIL_HEIGHT, BATTLE_RAIL_TUCK, planBattleLayout } from '../src/battle/layout';

/**
 * 「行动表钉在死坐标上」的结构护栏（2026-12-05 邮件 uid=237）。
 *
 * 用户截图：手机版战斗（金殿剧情战）左上角「梦域 / 金殿」+「剧情战」和行动表那一行
 * 「第 1 动 · 敌方 1」+ 头像 chip 完全叠在一起，字压字。
 *
 * 根因不是字号，是**两套 y 来源**：
 * - 页眉（地点 / 目标行 / 副标题）由 Compose 排，y 起点 = UI 根的安全区 padding。
 *   安卓全屏（`viewport-fit=cover` + `StatusBarOverlaysWebView=true`）会把刘海/状态栏的
 *   高度写成根 padding，三行文案整体下移 ~70–90 设计 px；
 * - 行动表是原生层，旧版把 rail 顶钉在常量 118 上。
 *
 * 于是页眉一下移就钻进 rail band。现在：场景在 HUD 挂载后量页眉底边 →
 * `planBattleLayout({ headerBottom })` → rail 与战场整段跟着页眉走。
 *
 * 纯几何由 `battle-layout.test.ts` 守着；这里只锁「接线还在 + 没有回退成死数」。
 */
const SCENE = readFileSync(resolve(process.cwd(), 'src/scenes/battle-ch01-scene.ts'), 'utf8');
const HUD_KIT = readFileSync(resolve(process.cwd(), 'src/ui/hud-kit.ts'), 'utf8');
const BATTLE_HUD = readFileSync(resolve(process.cwd(), 'src/ui/battle-hud.ts'), 'utf8');

function indexOfOrFail(source: string, needle: string): number {
  const index = source.indexOf(needle);
  expect(index, `找不到：${needle}`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('战斗行动表跟着页眉实测底边（uid=237）', () => {
  it('页眉 widget 有三行，并且从 buildStageHeader 交出来', () => {
    // 页眉必须有「地点 / 目标 / 副标题」三行：叠字的前提就是三行都被安全区推下来。
    expect(HUD_KIT).toMatch(/Text\(\(\) => model\.story\?\.read\.value \? '已读剧情' : model\.location/);
    expect(HUD_KIT).toMatch(/model\.objective\?\.value/);
    expect(HUD_KIT).toMatch(/Text\(model\.subtitle/);
    // 交出整块页眉（含上下内边距）：只有它自带的高度能算出 rail 该从哪一行开始。
    expect(HUD_KIT).toMatch(/export function buildStageHeader\(model: StageHeaderModel\)/);
    expect(HUD_KIT).toMatch(/return \{ header \}/);
    expect(BATTLE_HUD).toMatch(/return \{ header \};/);
  });

  it('场景把页眉底边量出来再排盘，而不是用常量', () => {
    // 量法：页眉自身 y+height，再沿 parentContainer 累加（根的安全区 padding 在这条链上）。
    expect(SCENE).toMatch(/private measureHudHeaderBottom/);
    expect(SCENE).toMatch(/header\.y \+ header\.height/);
    expect(SCENE).toMatch(/header\.parentContainer/);
    expect(SCENE).toMatch(/planBattleLayout\(width, height, \{ headerBottom: this\.measureHudHeaderBottom\(\) \}\)/);
    // 不许再有人拿常量当 rail 顶：`planBattleLayout` 的第三个参数是唯一入口。
    expect(SCENE).not.toMatch(/railTop = BATTLE_LAYOUT\.headerHeight/);
  });

  it('先挂载 HUD、再重排、最后才建原生战场与行动表', () => {
    const createStart = indexOfOrFail(SCENE, '  override create(): void {');
    const createEnd = SCENE.indexOf('\n  }\n', createStart);
    const create = SCENE.slice(createStart, createEnd);

    const mount = create.indexOf('super.create();');
    const replan = create.indexOf('this.planLayoutForHudHeader(');
    const actors = create.indexOf('this.createActors();');
    const rail = create.indexOf('this.createBarsAndRail();');

    expect(mount).toBeGreaterThan(-1);
    expect(replan).toBeGreaterThan(mount);
    expect(actors).toBeGreaterThan(replan);
    expect(rail).toBeGreaterThan(replan);
    // 挂载前那一次排盘只服务 Compose（它只读 railHeight 常量），不能当成终值。
    const provisional = create.indexOf('this.layout = planBattleLayout(');
    expect(provisional).toBeGreaterThan(-1);
    expect(provisional).toBeLessThan(mount);
  });

  it('场景复用（读档/重进）时清掉上一轮的页眉引用', () => {
    const resetStart = indexOfOrFail(SCENE, '  private resetRun(): void {');
    const reset = SCENE.slice(resetStart, SCENE.indexOf('  }\n', resetStart));
    expect(reset).toMatch(/this\.hudHeader = null/);
  });

  it('rail 高度 / chip 尺寸 / 下沉量只有一份真值', () => {
    // 场景的 RAIL_CHIP 从 layout 的常量取，别再各写一份 44/32。
    expect(SCENE).toMatch(/diameter: BATTLE_RAIL_CHIP_DIAMETER/);
    expect(SCENE).toMatch(/yOffset: BATTLE_RAIL_HEIGHT \/ 2/);
    expect(SCENE).not.toMatch(/diameter: 44,/);

    expect(BATTLE_RAIL_HEIGHT).toBe(64);
    expect(BATTLE_RAIL_TUCK).toBe(10);
  });

  it('页眉底边一旦变化，行动表与战场同量下移（不是只挪 rail 造成错位）', () => {
    const base = planBattleLayout(720, 1558);
    const shifted = planBattleLayout(720, 1558, { headerBottom: base.headerBottom + 71 });
    expect(shifted.railTop - base.railTop).toBe(71);
    expect(shifted.fieldTop - base.fieldTop).toBe(71);
    // rail band 仍然只有 64 高，且 chip 顶边正好贴页眉底边。
    expect(shifted.fieldTop - shifted.railTop).toBe(BATTLE_RAIL_HEIGHT + BATTLE_LAYOUT.fieldGap);
    expect(shifted.railTop + BATTLE_RAIL_TUCK).toBe(shifted.headerBottom);
  });
});