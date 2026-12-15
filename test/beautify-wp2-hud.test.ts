import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TUTORIAL_IDS, TUTORIAL_TIPS } from '../src/story/tutorials';

/**
 * WP2「全面美化」护栏（源码级）：摇杆 / 右下交互按钮 / 交互提示去重 / 教程卡。
 *
 * 这些文件都会拉起 Phaser（Compose 组件 / Graphics），Node 里 import 不了，所以按源码断言——
 * 和 `test/card-kit.test.ts` / `test/hud-pointer-guard.test.ts` 同一套做法。
 * 观感本身靠 `.evidence/beautify/wp2/` 的实机截图。
 */

function read(file: string): string {
  return readFileSync(file, 'utf8');
}

/** 去掉注释后的源码：断言「代码里没有 X」不能被注释里提到的 X 骗过。 */
function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** 取出方法体（签名后第一个位于行尾的 `{` 到配对的 `}`）。 */
function bodyOf(text: string, signature: string): string {
  const start = text.indexOf(signature);
  expect(start, `没找到 ${signature}`).toBeGreaterThanOrEqual(0);
  let open = -1;
  for (let cursor = text.indexOf('{', start); cursor >= 0; cursor = text.indexOf('{', cursor + 1)) {
    if (text[cursor + 1] === '\n' || text[cursor + 1] === '\r') {
      open = cursor;
      break;
    }
  }
  expect(open, `${signature} 没有方法体`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let cursor = open; cursor < text.length; cursor += 1) {
    const char = text[cursor];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, cursor + 1);
    }
  }
  throw new Error(`${signature} 的花括号没有闭合`);
}

const JOYSTICK = code('src/ui/joystick.ts');
const HUD = code('src/ui/ch01-hud.ts');
const DORM = code('src/scenes/ch01-dorm-scene.ts');
const TIP = code('src/ui/tutorial-tip.ts');

describe('摇杆：提对比 + 四向刻度，禁用只变暗', () => {
  it('激活半径 1.55× 与 containsPointer 签名不变（hud-pointer-guard 依赖它）', () => {
    expect(JOYSTICK).toContain('const JOYSTICK_ACTIVATION_FACTOR = 1.55;');
    expect(JOYSTICK).toContain('containsPointer(pointer: Phaser.Input.Pointer): boolean');
    expect(bodyOf(JOYSTICK, 'containsPointer(pointer: Phaser.Input.Pointer): boolean')).toContain(
      'this.radius * JOYSTICK_ACTIVATION_FACTOR',
    );
    expect(bodyOf(JOYSTICK, 'private onPointerDown(pointer: Phaser.Input.Pointer): void')).toContain(
      'this.containsPointer(pointer)',
    );
  });

  it('禁用只调 alpha、从不 setVisible(false)（玩家要一直看得见移动控制在哪）', () => {
    const setEnabled = bodyOf(JOYSTICK, 'setEnabled(enabled: boolean): void {');
    expect(setEnabled).toContain('this.base.setVisible(true).setAlpha(enabled ? 1 :');
    expect(setEnabled).toContain('this.knob.setVisible(true).setAlpha(enabled ? 1 :');
    expect(JOYSTICK).not.toContain('setVisible(false)');
  });

  it('四向刻度：恰好上 / 右 / 下 / 左四道，颜色只取主题令牌', () => {
    expect(JOYSTICK).toMatch(
      /const CARDINALS[\s\S]*?\[\s*0, -1\s*\],\s*\[1, 0\],\s*\[0, 1\],\s*\[-1, 0\],/,
    );
    expect(JOYSTICK).toContain('for (const [dx, dy] of CARDINALS)');
    expect(JOYSTICK).toContain('CARD_TOKENS.gold');
    expect(JOYSTICK).toContain('AVM_THEME.colors.background');
    expect(JOYSTICK).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(JOYSTICK).not.toMatch(/\b0x[0-9a-fA-F]{3,8}\b/);
  });

  it('不读 window.innerWidth，不在 update 里建对象（没有 update）', () => {
    expect(JOYSTICK).not.toContain('innerWidth');
    expect(JOYSTICK).not.toContain('update(');
  });
});

describe('右下交互按钮：描边金 + 图标', () => {
  it('ghost 透明底 + 鎏金文字 + 描边金 + 交互图标，不再是实心金块', () => {
    expect(HUD).toContain("import { iconButton } from './card-kit'");
    expect(HUD).toContain('UI_ICON_KEYS.interact');
    expect(HUD).toContain("variant: 'ghost' as const");
    expect(HUD).toContain('labelColor: AVM_THEME.colors.primary');
    expect(HUD).toContain('color: CARD_TOKENS.gold');
    // 实心金块（primary）不许回到探索分支。
    expect(HUD).not.toContain("variant: 'primary'");
  });

  it('描边与图标跟着 interactAvailable 变暗（绑定挂在按钮上）', () => {
    const button = bodyOf(HUD, 'function buildInteractButton(model: Ch01HudModel, slot?: ActionSlot): void {');
    expect(button).toContain('bindValue(button, () => model.interactAvailable.value');
    expect(button).toContain('INTERACT_DIM_ALPHA');
  });

  it('宽度按最长文案放宽（≥ 200，168 装不下「图标 + 六字提示」）', () => {
    const width = Number(/const INTERACT_BUTTON_WIDTH = (\d+);/.exec(HUD)?.[1] ?? 0);
    expect(width).toBeGreaterThanOrEqual(200);
    expect(width).toBeLessThanOrEqual(320);
  });

  it('不读 window.innerWidth；UI 颜色不写十六进制', () => {
    expect(HUD).not.toContain('innerWidth');
    expect(HUD).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(HUD).not.toMatch(/\b0x[0-9a-fA-F]{3,8}\b/);
  });
});

describe('交互提示去重：世界只留金圈，文案走 interactHint', () => {
  it('世界里不再有提示文字对象（它和按钮同名、还会压住 228px 高的主角）', () => {
    expect(DORM).not.toContain('promptText');
  });

  it('右下按钮文案走 interactHint()，场景里不手写 [E]', () => {
    expect(DORM).toContain('this.interactLabel.value = interactHint(prompt);');
    expect(DORM).toContain("this.interactLabel.value = interactHint('交互');");
    expect(DORM).not.toContain("'[E]");
    expect(DORM).not.toContain('[E] ');
  });

  it('金圈还在：靠近目标时显示，离开 / 演出 / 对话时收掉', () => {
    expect(DORM).toContain('this.highlightRing');
    expect(bodyOf(DORM, 'private updateNear(): void {')).toContain(
      'this.highlightRing\n        ?.setPosition(at.x, at.y + 18)',
    );
    expect(bodyOf(DORM, 'private updateNearPrep(): void {')).toContain('this.highlightRing');
  });
});

describe('教程卡：cardHeader + 图标', () => {
  it('卡头走 card-kit，卡面零内边距', () => {
    expect(TIP).toContain("import { cardHeader } from './card-kit'");
    expect(TIP).toContain("cardHeader('新手指引', { subtitle: tip.title })");
    expect(TIP).toContain('padding: 0,');
    expect(TIP).toContain("variant: 'surface'");
    expect(TIP).toContain('radius: 10,');
    expect(TIP).toContain('elevation: 10,');
  });

  it('每张教程都有主题图标（key 的唯一真值是 UI_ICON_KEYS），按主题主色染色', () => {
    for (const id of TUTORIAL_IDS) {
      expect(TIP, `${id} 没有图标`).toContain(`'${id}': UI_ICON_KEYS.`);
    }
    expect(TIP).toContain('icon.image.setTint(GOLD_LINE)');
    expect(TIP).toContain('const GOLD_LINE = AVM_THEME.colors.primary;');
  });

  it('入场 / 退场交给框架：套 modalTransition()，不手写 tween', () => {
    expect(TIP).toContain("import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard'");
    expect(TIP).toContain('transition: modalTransition(),');
    expect(TIP).toContain('...MODAL_NO_AUTOFOCUS,');
    expect(TIP).toContain('dismissible: false,');
    expect(TIP).not.toContain('tweens.add');
    expect(TIP).not.toContain('this.tweens');
    expect(TIP).not.toContain('scene.tweens');
  });

  it('文案不在卡片里（只在 src/story/tutorials.ts）', () => {
    expect(TIP).not.toContain('点左上角');
    expect(TIP).not.toContain('五角星');
    expect(TIP).not.toContain('蓝色箭头');
  });

  it('任务追踪文案说的是星标 / 出屏箭头（§53 已把脚下指引盘整个删掉）', () => {
    const lines = TUTORIAL_TIPS['dorm.quests'].lines.join('\n');
    expect(lines).toContain('五角星');
    expect(lines).toContain('箭头');
    expect(lines).toContain('蓝');
    // 旧文案「脚下出现蓝色指引圈」是错的，不许回来。
    expect(lines).not.toContain('指引圈');
  });
});
