import Phaser from 'phaser';
import { getTheme } from '@phaser-mvvm/phaser';
import { getViewportPlan } from '../app/viewport';
import { LAYERS } from '../render/layers';
import { YIELD_REACTION } from '../explore/features/enemies/yield';

/**
 * 让路敬语漫画气泡（邮件 uid=297）。
 *
 * 白底/浅底 + 深色粗描边 + 朝下小尾巴的漫画对话气泡，文字深墨色粗体（无描边），
 * 390×844 真机（720 设计宽按 0.54 缩放）下约 16px，清晰可读。
 *
 * - 容器原点 = 尾巴尖（NPC 头顶上方）；容器内气泡从尾巴向上长；
 * - depth = `LAYERS.effects + 2`（3002）：高于角色（1000–1900），低于过场（4000+）与 HUD（10000）；
 * - 每个 NPC 一个实例（由 FieldEnemies 在让路期间按需创建，离开/销毁时清理）。
 */
export class YieldBubble {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private value = '';
  private boxWidth: number = YIELD_REACTION.minWidth;
  private boxHeight = 0;
  private boxTop = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add
      .container(0, 0)
      .setDepth(LAYERS.effects + 2)
      .setVisible(false)
      .setAlpha(0);
    this.graphics = scene.add.graphics();
    this.text = scene.add
      .text(0, 0, '', {
        fontFamily: getTheme().fontFamily,
        fontSize: `${YIELD_REACTION.fontSize}px`,
        fontStyle: 'bold',
        color: cssColor(YIELD_REACTION.textColor),
        align: 'center',
        strokeThickness: 0,
      })
      .setOrigin(0.5, 0.5);
    this.text.setResolution(getViewportPlan().scale);
    this.container.add([this.graphics, this.text]);
  }

  get visibleNow(): boolean {
    return this.container.visible && this.container.alpha > 0.01;
  }

  get textValue(): string {
    return this.value;
  }

  get depthValue(): number {
    return this.container.depth;
  }

  get width(): number {
    return this.boxWidth;
  }

  /** 设台词（只有变化时才重画，平时每帧只更新位置/透明度）。 */
  setGreeting(value: string): void {
    if (value === this.value) return;
    this.value = value;
    this.text.setText(value);
    this.layout();
    this.draw();
  }

  /**
   * 每帧收敛：位置（随角色移动 / 镜头滚动）、透明度、显隐。
   * 不可见（未探索 / 离开太远 / 非蒋妃形态）时直接隐藏，但仍保留状态供下次淡入。
   */
  apply(x: number, y: number, alpha: number, visible: boolean): void {
    const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
    const show = visible && a > 0.01;
    this.container.setPosition(x, y).setAlpha(a).setVisible(show);
  }

  hide(): void {
    this.container.setVisible(false).setAlpha(0);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy(true);
  }

  private layout(): void {
    const width = Math.max(YIELD_REACTION.minWidth, Math.ceil(this.text.width) + YIELD_REACTION.paddingX * 2);
    const height = Math.ceil(this.text.height) + YIELD_REACTION.paddingY * 2;
    this.boxWidth = width;
    const top = -YIELD_REACTION.tailHeight - height;
    this.text.setPosition(0, top + height / 2);
    this.boxHeight = height;
    this.boxTop = top;
  }

  private draw(): void {
    const g = this.graphics;
    const w = this.boxWidth;
    const h = this.boxHeight;
    const top = this.boxTop;
    const left = -w / 2;
    const bottom = top + h;
    const tail = YIELD_REACTION.tailHeight;
    const halfTail = YIELD_REACTION.tailWidth / 2;
    g.clear();
    g.fillStyle(YIELD_REACTION.fill, 0.98);
    g.lineStyle(YIELD_REACTION.strokeWidth, YIELD_REACTION.stroke, 1);
    g.fillRoundedRect(left, top, w, h, YIELD_REACTION.radius);
    g.strokeRoundedRect(left, top, w, h, YIELD_REACTION.radius);
    // 朝下的小尾巴：先用浅底盖掉底边中段，再描两条斜边。
    g.fillStyle(YIELD_REACTION.fill, 1);
    g.fillTriangle(-halfTail, bottom - 1, halfTail, bottom - 1, 0, bottom + tail);
    g.lineStyle(YIELD_REACTION.strokeWidth, YIELD_REACTION.stroke, 1);
    g.lineBetween(-halfTail, bottom, 0, bottom + tail);
    g.lineBetween(0, bottom + tail, halfTail, bottom);
  }
}

function cssColor(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}
