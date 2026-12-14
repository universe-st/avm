import type { Widget } from '@phaser-mvvm/phaser';
import type { Label } from '@phaser-mvvm/widgets';
import { resolveReducedMotion } from '../app/settings';
import { AVM_THEME } from '../theme/theme';
import { CARD_TOKENS, cssColor } from '../theme/avm-tokens';
import type { DialoguePanelModel } from './hud-kit';

const colors = AVM_THEME.colors;
const accents = {
  zhou: colors.primaryHover, xiaobai: 0x78d6ff, zheng: 0xdcc4ff, miner: 0xff7687,
  narration: 0x87ceeb, system: colors.focusRing, default: CARD_TOKENS.gold,
};
const court = new Set(['楚公公', '侍卫', '太监', '禁军', '御厨', '帮厨', '老肯', '老麦']);

/** 装饰只附着在原控件上，不占排版空间，不重建命名演出使用的 Label。 */
export function decorateDialogue(panel: Widget, label: Label, model: DialoguePanelModel): void {
  const scene = panel.scene;
  const ink = scene.add.graphics();
  const seal = scene.add.graphics();
  const wait = scene.add.rectangle(22, 0, 1, 3, colors.focusRing).setOrigin(0).setVisible(false)
    .setName('dialogue-wait');
  panel.add([ink, wait]);
  label.add(seal);
  let last = '';
  const sync = () => {
    if (!model.visible.value) return;
    const { width: w, height: h } = panel.appliedRect;
    const ratio = model.autoRemaining?.() ?? 0;
    wait.setVisible(ratio > 0).setY(h - 7).setScale((w - 44) * ratio, 1);
    const tone = model.tone.value;
    const speaker = model.speaker.value;
    const color = accents[tone];
    const electronic = tone === 'xiaobai';
    const frame = electronic && !resolveReducedMotion() ? Math.floor(scene.time.now / 70) % 36 : 0;
    const { width, height } = label.appliedRect;
    const key = `${tone}/${speaker}/${w}/${h}/${width}/${height}/${frame}`;
    if (last === key) return;
    last = key;
    ink.clear();
    seal.clear();
    if (w < 80 || h < 80) return;
    const textColor = cssColor(color);
    if (label.textObject.style.color !== textColor) label.textObject.setColor(textColor);
    if (tone === 'narration') return;
    if (tone === 'system') {
      ink.fillStyle(color).fillRect(7, 18, 4, h - 36);
      ink.lineStyle(2, color).beginPath().moveTo(24, 45).lineTo(34, 35).lineTo(44, 45).lineTo(34, 55).closePath().strokePath();
      ink.fillRect(32, 43, 4, 4).fillRect(54, 44, 88, 2);
      return;
    }
    const edge = court.has(speaker) ? colors.primaryPressed : color;
    seal.lineStyle(2, edge).strokeRoundedRect(-10, -2, width + 20, height + 4, electronic ? 1 : 4);
    ink.fillStyle(edge, 0.58).fillRect(22, 72, w - 44, CARD_TOKENS.ruleThickness);
    if (electronic) {
      ink.fillStyle(color).fillRect(22, 68, 34, 3).fillRect(w - 75, 68, 53, 3);
      for (let i = 0; i < 4; i++) {
        ink.fillStyle(color, 1 - i * 0.19).fillRect(25 + ((frame + 36 - i) % 36) * (w - 65) / 36, 71, 9, 4);
      }
    } else if (tone === 'miner') {
      for (let i = 0; i < 6; i++) {
        ink.fillStyle(color, 1 - i * 0.12).fillRect(22 + i * 13, 68 + i % 3, 8, 6);
        ink.fillRect(w - 12 - i % 2 * 5, 24 + 7 * i, 10, 3);
      }
    } else if (court.has(speaker)) {
      for (const x of [22, w - 40]) {
        ink.lineStyle(2, edge).strokeRect(x, 64, 18, 12).strokeRect(x + 5, 68, 8, 4);
      }
      seal.lineStyle(1, edge).strokeRect(-7, 1, width + 14, height - 2);
    } else {
      ink.fillStyle(color).fillRect(22, 71, width + 22, 4);
    }
  };
  scene.events.on('postupdate', sync);
  panel.once('destroy', () => scene.events.off('postupdate', sync));
}
