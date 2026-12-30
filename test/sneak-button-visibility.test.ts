import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sneakActionLabel, sneakActionVisible } from '../src/ui/sneak-action';

/**
 * 「潜行不可用时，按钮应该不显示。」（2026-12-20 用户要求）
 *
 * 纯函数层验证显隐 / 文案真值；两套探索 HUD 按源码断言接线
 * （Compose 组件要拉起 Phaser，Node 里 import 不了，同 `beautify-wp2-hud.test.ts` 的做法）。
 */

const read = (file: string): string => readFileSync(file, 'utf8');
const KITCHEN_HUD = read('src/ui/ch01-kitchen-hud.ts');
const EXPLORE_HUD = read('src/ui/explore-hud.ts');

describe('潜行键显隐 / 文案唯一真值', () => {
  it('潜行关闭且不在墙边（不可开始）→ 不显示', () => {
    expect(sneakActionVisible(false, false)).toBe(false);
  });

  it('墙边可开始潜行时显示；潜行中始终显示（可按同一键起身）', () => {
    expect(sneakActionVisible(false, true)).toBe(true);
    expect(sneakActionVisible(true, false)).toBe(true);
    expect(sneakActionVisible(true, true)).toBe(true);
  });

  it('文案：潜行中「潜行·开」，可开始时只写动作名，不再有「潜行·贴墙」死键', () => {
    expect(sneakActionLabel(true)).toBe('潜行·开');
    expect(sneakActionLabel(false)).toBe('潜行');
    expect(KITCHEN_HUD).not.toContain('潜行·贴墙');
    expect(EXPLORE_HUD).not.toContain('潜行·贴墙');
  });
});

const HUDS: ReadonlyArray<{ name: string; source: string; keyName: string }> = [
  { name: '御膳房', source: KITCHEN_HUD, keyName: "name: 'kitchen-key-sneak'," },
  { name: '探索 HUD（慈宁宫/坤宁宫）', source: EXPLORE_HUD, keyName: 'name: `\\$\\{controlPrefix\\}-key-sneak`,' },
];

describe.each(HUDS)('$name HUD：潜行键按 sneakOn || sneakReady 显隐', ({ source, keyName }) => {
  it('按键挂 visible，读共用真值而不是常显', () => {
    expect(source).toMatch(
      new RegExp(
        `actionKey\\(model, slots\\.sneak, \\(\\) => sneakActionLabel\\(model\\.sneakOn\\.value\\), UI_ICON_KEYS\\.sneak, \\{[\\s\\S]*?${keyName}[\\s\\S]*?visible: \\(\\) => sneakActionVisible\\(model\\.sneakOn\\.value, model\\.sneakReady\\.value\\),[\\s\\S]*?onClick: model\\.onSneak,[\\s\\S]*?\\}\\);`,
      ),
    );
    expect(source).toContain("import { sneakActionLabel, sneakActionVisible } from './sneak-action';");
  });

  it('隐藏时在原槽位留同尺寸占位：靠近 / 离开墙时另外两键不换位', () => {
    expect(source).toMatch(
      /Spacer\(\{\s*position: 'absolute', \.\.\.slots\.sneak,\s*visible: \(\) => !sneakActionVisible\(model\.sneakOn\.value, model\.sneakReady\.value\),\s*\}\)/,
    );
  });

  it('联动场景 refs：sneakOn 写当前潜行状态，sneakReady 写墙边可开始（不可用时为 false）', () => {
    expect(source).not.toContain('sneakReady: () => true');
    expect(source).not.toContain('readonly sneakReady?:');
  });
});

describe('场景侧 ready 语义（潜行不可用时必须为 false）', () => {
  it('御膳房：非潜行、未躲藏、贴墙才 ready', () => {
    const scene = `${read('src/scenes/ch01-kitchen-scene.ts')}\n${read('src/explore/features/kitchen/kitchen-core.ts')}`;
    expect(scene).toContain('this.sneakReady.value = !this.sneak && !this.hidden && canStartSneak(this.room, this.player.position);');
  });

  it('慈宁宫：可操作（ready）、未暂停、敌人不忙、贴墙才 ready', () => {
    const scene = read('src/explore/explore-scene.ts');
    expect(scene).toMatch(
      /const ready = this\.ready && !this\.hardPaused\(\) && !this\.worldBusy\s*&& !this\.sneakSuppressed\(\) && canStartSneak\(this\.room, this\.player\.position\);\s*this\.sneakReady\.value = ready;/,
    );
  });
});
