import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * 页眉右上角按钮行必须**显式给宽度**（2026-12-12 QA 实测，寝室探索期对话）。
 *
 * 现象：对话一开，「跳过 / 自动 / 记录 / 菜单」整行落在设计坐标 x=632..988，只有「跳过」左半截在屏内。
 *
 * 根因在布局引擎的测量缓存：缓存键只有「约束 + 基准尺寸」，校验只看节点自己的 `revision`。
 * 按钮行是 auto 宽度、三个对话按钮靠 `visible` 翻转占位——显隐翻转既不改键也不改 revision，
 * 于是后续某一趟（目标区的 Branch 重建让页眉高度从 101 变成 63，键跟着变）命中了
 * 「按钮还藏着时」量出来的旧条目（56），整行被量成 56、按钮被推到屏幕外。
 *
 * 修法：按钮行的宽度写成 `width: actionsWidth` 槽，菜单和间距跟随触屏尺寸。
 * 槽翻转走 `setLayoutParams` → `markDirty()` → revision 变 → 旧缓存条目全部失效。
 *
 * 布局引擎跑不进 Node，这里锁源码结构与三组宽度预算（与左列同源）。
 */
const HUD_KIT = readFileSync(resolve(process.cwd(), 'src/ui/hud-kit.ts'), 'utf8');

describe('页眉右上角按钮行的显式宽度', () => {
  it('三种状态的宽度常量都由按钮宽度推出（不许写死数字）', () => {
    expect(HUD_KIT).toMatch(
      /const HEADER_ACTIONS_DIALOGUE = \(SMALL_BUTTON_WIDTH \+ HEADER_GAP\) \* 3 \+ MENU_ICON_SIZE;/,
    );
    expect(HUD_KIT).toMatch(/const HEADER_ACTIONS_MAP = SMALL_BUTTON_WIDTH \+ HEADER_GAP \+ MENU_ICON_SIZE;/);
    expect(HUD_KIT).toMatch(/const HEADER_ACTIONS_MENU = MENU_ICON_SIZE;/);
  });

  it('按钮行用 width 槽返回这三个常量，而不是 auto', () => {
    expect(HUD_KIT).toContain('width: actionsWidth,');
    const start = HUD_KIT.indexOf('const actionsWidth = () => model.dialogueVisible');
    expect(start).toBeGreaterThanOrEqual(0);
    const block = HUD_KIT.slice(start, HUD_KIT.indexOf('const header = Column', start));
    expect(block).toMatch(/HEADER_ACTIONS_DIALOGUE/);
    expect(block).toContain('model.story?.read.value ? SMALL_BUTTON_WIDTH + HEADER_GAP : 0');
    expect(block).toMatch(/HEADER_ACTIONS_MAP/);
    expect(block).toMatch(/HEADER_ACTIONS_MENU/);
  });

  it('左列只占安全框剩余宽度；隐藏地图不留额外间隔', () => {
    expect(HUD_KIT).toMatch(/Row\(\{ width: 'fill', gap: HEADER_GAP,[^]*?Column\([^]*?gap: 2,[^]*?width: 'fill',/);
    expect(HUD_KIT).toContain('visible: () => model.dialogueVisible?.value !== true');
    expect(HUD_KIT).toContain('name: TOUCH_ACTION_STRIP');
    expect(HUD_KIT).toContain('MENU_ICON_SIZE = AVM_THEME.controlHeight.sm');
    expect(HUD_KIT).toContain('HEADER_GAP = TOUCH?.gap ?? 8');
  });

  it('对话按钮仍然用 visible 槽（宽度由按钮行给，可见性由按钮自己管）', () => {
    const visibleSlots = HUD_KIT.match(/visible: \(\) => model\.dialogueVisible\?\.value === true,/g) ?? [];
    expect(visibleSlots.length).toBeGreaterThanOrEqual(3);
  });
});
