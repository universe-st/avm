import { Absolute } from '@phaser-mvvm/widgets/compose';
import { CARD_TOKENS } from '../theme/avm-tokens';
import { TRACK_SKY, TRACK_SKY_LIGHT } from '../theme/track-colors';

export type HeaderOrnament = 'bookmark' | 'scroll' | 'scanner';

/** 只用零内边距卡片右上角的标题行留白，不进入正文流或命中树。 */
export function headerOrnament(kind: HeaderOrnament): void {
  const slot = Absolute({ position: 'absolute', right: 26, top: 6, width: 96, height: 58 });
  const ink = slot.scene.add.graphics();
  slot.add(ink);
  const { gold, inset } = CARD_TOKENS;
  if (kind === 'bookmark') {
    ink.fillStyle(gold, 0.42).fillRect(74, 0, 3, 32).fillRect(81, 0, 6, 32);
    ink.fillStyle(gold).fillRect(40, 0, 28, 40)
      .fillTriangle(40, 40, 54, 40, 40, 54).fillTriangle(54, 40, 68, 40, 68, 54);
    ink.fillStyle(inset).fillTriangle(47, 24, 54, 16, 61, 24).fillTriangle(47, 24, 54, 32, 61, 24);
  } else if (kind === 'scroll') {
    // 两端卷轴，细绳穿过中央方印。
    ink.fillStyle(gold, 0.18).fillRect(12, 16, 72, 34);
    ink.lineStyle(2, gold).strokeRect(12, 16, 72, 34);
    ink.fillStyle(gold).fillRect(6, 10, 8, 46).fillRect(82, 10, 8, 46).fillRect(14, 31, 68, 4);
    ink.fillStyle(inset).fillRect(36, 21, 24, 24);
    ink.lineStyle(3, gold).strokeRect(36, 21, 24, 24).strokeRect(44, 29, 8, 8);
  } else {
    // 小白的方眼和扫描线，静态保留数据端点。
    ink.fillStyle(TRACK_SKY, 0.15).fillRoundedRect(30, 16, 56, 36, 12);
    ink.lineStyle(2, TRACK_SKY).strokeRoundedRect(30, 16, 56, 36, 12);
    ink.fillStyle(TRACK_SKY_LIGHT).fillRect(46, 26, 5, 12).fillRect(65, 26, 5, 12);
    ink.fillStyle(TRACK_SKY).fillRect(0, 42, 96, 3).fillRect(8, 25, 14, 3).fillRect(16, 0, 3, 16);
    ink.fillStyle(TRACK_SKY, 0.22).fillRect(26, 39, 64, 9);
  }
}
