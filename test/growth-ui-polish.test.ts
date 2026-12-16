import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 成长界面美化的源码级护栏（2026-12-16）。
 *
 * 纯函数在 `growth-icons.test.ts` 里测；这里只钉「接线」：
 * 技能卡真的用上了图标 / 刻痕 / 碎片 chip，物品页真的走钱袋条与兑换预览，
 * 结算掉落块与地面掉落物真的复用同一枚碎片宝石，根菜单心图入口用的是本心徽记。
 * 这些文件会拉起 Phaser / Compose，Node 里 import 不了，所以按源码断言
 * （与 `test/beautify-wp5-menus.test.ts` 同一套做法）。
 */

const read = (path: string): string => readFileSync(path, 'utf8');
const RPG_MENU = read('src/ui/rpg-menu.ts');
const GAME_MENU = read('src/ui/game-menu.ts');
const BATTLE_MODALS = read('src/ui/battle-ch01-modals.ts');
const KITCHEN = read('src/scenes/ch01-kitchen-scene.ts');

function sliceBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`找不到切片：${start} … ${end}`);
  return source.slice(from, to);
}

describe('技能页美化接线', () => {
  const card = sliceBetween(RPG_MENU, 'function skillCard(', 'export function buildSkillPage(');

  it('技能卡有纹章图标、5 颗等级刻痕、描述与情绪碎片 chip', () => {
    expect(card).toContain('row().iconKey');
    expect(card).toContain('row().levelPips');
    expect(card).toContain('row().desc');
    expect(card).toContain('GROWTH_UI_ASSET_KEYS.fragmentGem');
    expect(card).toContain('paint?.color');
    // 不可升级不写「/ 5」，破釜突刺标心图出处。
    expect(card).toContain('row().upgradable ? `/ ${row().maxLevel}`');
    expect(card).toContain('row().unlockNote');
  });

  it('升级消耗仍是一整句「碎片名 持有/需要」（任务 1 的验收锚点）', () => {
    expect(card).toContain('`${cost.name} ${cost.have}/${cost.need}`');
    expect(card).toContain("cost.met ? 'primary' : 'danger'");
  });
});

describe('物品页钱袋条与兑换预览', () => {
  const page = sliceBetween(RPG_MENU, 'export function buildItemPage(', '/* ----');

  it('顶部是带底衬的钱袋条：零钱大字 + 结算晶片金标', () => {
    expect(page).toContain("variant: 'surfaceAlt'");
    expect(page).toContain('moneyAmountText(model.run.value)');
    expect(page).toContain('CHIP_GEM_COLOR');
    expect(page).toContain('chipCount(model.run.value)');
  });

  it('结算晶片详情有兑换预览，按钮/原因仍是 chipExchangeState', () => {
    expect(RPG_MENU).toContain('chipExchangePreview(model.run.value)');
    expect(RPG_MENU).toContain('chipExchangeState(model.run.value, model.allowExchange)');
    expect(RPG_MENU).toContain('1 枚 = ¥${CHIP_EXCHANGE_VALUE}');
  });
});

describe('结算掉落块 / 地面掉落物', () => {
  it('结算掉落行有碎片宝石图标（颜色走 dropIconFor）', () => {
    const block = sliceBetween(BATTLE_MODALS, 'function composeDropsBlock(', 'function flashedLevel(');
    expect(block).toContain('dropIconFor(line)');
    expect(block).toContain('icon.image.setTint(paint.tint)');
    expect(block).toContain('Spacer({ grow: 1 })');
    expect(block).toContain("Text('掉落'");
  });

  it('地面掉落物换成碎片宝石 + 柔光 + 名称底衬，深度仍用 LAYERS', () => {
    const spawn = sliceBetween(KITCHEN, 'private spawnGroundDrop(', 'private findNearGroundDrop(');
    expect(spawn).toContain('dropBundleTint(drops)');
    expect(spawn).toContain('GROWTH_UI_ASSET_KEYS.fragmentGem');
    expect(spawn).toContain('fillRoundedRect');
    expect(spawn).toContain('strokeRoundedRect');
    expect(spawn).toContain('Phaser.BlendModes.ADD');
    expect(spawn).toContain('LAYERS.markers');
    expect(spawn).toContain('LAYERS.questMarker');
    // 减弱动效不建 tween（与任务 2 的口径一致）。
    expect(spawn).toContain('this.reduced');

    const remove = sliceBetween(KITCHEN, 'private removeGroundDrop(', 'private flashKitchenNote(');
    expect(remove).toContain('drop.labelPlate.destroy()');
    expect(remove).toContain('drop.glow');
  });
});

describe('根菜单心图入口', () => {
  it('图标换成「本心」徽记（不是 UI_ICON_KEYS.will）', () => {
    const body = sliceBetween(GAME_MENU, "iconButton('心图'", "iconButton('物品'");
    expect(body).toContain('GROWTH_UI_ASSET_KEYS.heartCore');
    expect(body).not.toContain('UI_ICON_KEYS.will');
  });
});
