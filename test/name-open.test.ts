import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (file: string) => readFileSync(`src/${file}.ts`, 'utf8');

describe('姓名不单独加框或矩形底', () => {
  it('姓名只占无背景布局，改名沿用同一个 Label', () => {
    const hud = source('ui/hud-kit');
    const row = hud.slice(hud.indexOf('Row({ gap: 8', hud.indexOf('height: DIALOGUE_HEAD_HEIGHT')), hud.indexOf('Text(() => (model.pageCount'));
    expect(row).toContain('visible: () => model.speaker.value.trim()');
    expect(row).not.toMatch(/Panel\(|background|variant:|Branch\(/);
    expect(row).toContain('speakerLabel = Text(() => model.speaker.value');
    expect(row).toContain('model.onSpeakerLabel?.(speakerLabel)');
  });

  it('只在面板上画分隔线和装饰，不往姓名上叠画或设底色', () => {
    const ornament = source('ui/dialogue-ornament');
    expect(ornament).not.toMatch(/label\.add\(|setBackgroundColor|strokeRoundedRect|\bseal\b/);
    expect(ornament).toContain('label.textObject.setColor(textColor)');
    expect(ornament).toContain('fillRect(22, 72, w - 44, CARD_TOKENS.ruleThickness)');
  });

  it('金殿定格保留开放短线与字形描边', () => {
    const palace = source('scenes/ch01-palace-scene');
    const stamp = palace.slice(palace.indexOf('private showNameCard('), palace.indexOf('private showEmotionBubble('));
    expect(stamp).not.toMatch(/(?:fill|stroke)(?:Rounded)?Rect|\.rectangle\(|backgroundColor/i);
    expect(stamp).toContain('plate.lineBetween(');
    expect(stamp).toMatch(/strokeThickness: [1-9]/);
  });
});
