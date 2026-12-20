import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CH01_PREP_CHOICES } from '../src/story/ch01-prep';

const script = readFileSync('tools/prep-layout-smoke.mjs', 'utf8');

describe('prep-layout-smoke 与现行准备阶段契约对齐', () => {
  it('不再读取已删除的世界 promptText，交互判定读右下按钮/小白邻近状态', () => {
    expect(script).not.toContain('s.promptText');
    expect(script).toContain('s.nearXiaobai === true');
    expect(script).toContain('s.interactAvailable?.value === true');
  });

  it('选项文案与 CH01_PREP_CHOICES 同序，最终等待进入御膳房而非结束卡', () => {
    const labels = [...script.matchAll(/JSON\.stringify\(menuLabels\) === JSON\.stringify\(\[([\s\S]*?)\]\)/g)]
      .map((match) => [...match[1]!.matchAll(/'([^']+)'/g)].map((item) => item[1]))
      .find((items) => items.length === CH01_PREP_CHOICES.length);
    expect(labels).toEqual(CH01_PREP_CHOICES.map((choice) => choice.label));
    expect(script).toContain("isActive('ch01-kitchen') === true");
    expect(script).toContain("await clickTitleButton(page, '继续游戏')");
    expect(script).not.toContain("await page.mouse.click(195, 570)");
  });
});
