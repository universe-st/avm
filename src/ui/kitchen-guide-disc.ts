import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { LAYERS } from '../render/layers';
import { GOLD } from './cinematic';

/**
 * 追踪段脚下的「指引盘」（2026-12-09 邮件 254 第 4 条）。
 *
 * 用户原话：「追踪时，角色脚下出现带指引标的圆盘，指向被追踪者。中途因为剧情目标
 * 改变到草堆时，指引标方向改变。」
 *
 * 三条设计约束（来自邮件与 AGENTS §15）：
 * - 是**地面**上的盘：depth 取 `LAYERS.guide`（迷雾之上、角色之下）。压在迷雾之上是
 *   必须的——指针经常指向还没探索的黑处，放 `markers` 里箭尖会被暗幕吃掉；
 *   压在角色之下则是为了「踩在脚下」，不挡人物。
 * - 「指向」必须是**真方向**：指针按 `atan2(target - feet)` 画，不是八方向之一。
 *   盘面故意画成扁椭圆（和交互金圈同一套地面透视），指针按屏幕方向画，
 *   所以斜向的箭尖仍然对着目标，不会被压扁带歪。
 * - `prefers-reduced-motion` 下不呼吸（静态 alpha 1）。
 */
const DISC_RADIUS_X = 76;
const DISC_RADIUS_Y = 38;
/** 箭尖伸出盘外的距离（世界像素）：手机 390 宽上仍能读出方向。 */
const NEEDLE_REACH = 40;
/** 箭尖长度：沿**真实朝向**取标量半径，斜向的箭尖才真的对着目标（不用椭圆半径）。 */
const NEEDLE_LENGTH = DISC_RADIUS_X + NEEDLE_REACH + 24;
const DARK = 0x120d06;

export class KitchenGuideDisc {
  private readonly container: Phaser.GameObjects.Container;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.Tweens.Tween | null;
  private bearing = Number.NaN;
  private visible = false;

  constructor(scene: Phaser.Scene, reduced = false) {
    this.graphics = scene.add.graphics();
    this.container = scene.add
      .container(0, 0, [this.graphics])
      .setDepth(LAYERS.guide)
      .setVisible(false);
    this.pulse = reduced
      ? null
      : scene.tweens.add({
          targets: this.container,
          alpha: { from: 1, to: 0.58 },
          duration: 820,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
    // 还没显示过之前别让它在后台空转。
    this.pulse?.pause();
  }

  /** 只读状态：DEV 后门用它断言「盘在不在、箭尖朝哪」，不靠截图猜。 */
  get state(): { visible: boolean; bearing: number } {
    return { visible: this.visible, bearing: this.bearing };
  }

  /**
   * 把盘钉在脚下、箭尖指向目标。
   *
   * `bearing` 与目标同一个坐标系（世界像素），由 `kitchenGuideBearing()` 算好传进来；
   * 朝向变化很小时不重画（玩家绕着目标走会每帧抖一点，重画是白费）。
   */
  showAt(feet: MapPoint, bearing: number, force = false): void {
    this.container.setPosition(feet.x, feet.y + 10);
    if (!this.visible) {
      this.visible = true;
      this.container.setVisible(true);
      this.pulse?.resume();
      force = true;
    }
    if (force || Number.isNaN(this.bearing) || Math.abs(Phaser.Math.Angle.Wrap(bearing - this.bearing)) > 0.02) {
      this.bearing = bearing;
      this.render(bearing);
    }
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.bearing = Number.NaN;
    this.container.setVisible(false);
    this.pulse?.pause();
  }

  destroy(): void {
    this.pulse?.remove();
    this.container.destroy(true);
  }

  private render(bearing: number): void {
    const g = this.graphics;
    g.clear();
    // 盘面：深色描边垫一层，浅色地面（干草/砖地）上也不会糊掉。
    g.lineStyle(8, DARK, 0.3);
    g.strokeEllipse(0, 0, DISC_RADIUS_X * 2, DISC_RADIUS_Y * 2);
    g.fillStyle(GOLD, 0.1);
    g.fillEllipse(0, 0, DISC_RADIUS_X * 2, DISC_RADIUS_Y * 2);
    g.fillStyle(GOLD, 0.05);
    g.fillEllipse(0, 0, DISC_RADIUS_X * 1.1, DISC_RADIUS_Y * 1.1);
    g.lineStyle(3, GOLD, 0.7);
    g.strokeEllipse(0, 0, DISC_RADIUS_X * 2, DISC_RADIUS_Y * 2);
    // 盘心一个小点：让「从这里出发」有一眼可辨的原点。
    g.fillStyle(GOLD, 0.85);
    g.fillCircle(0, 0, 4.5);
    // 指针：一段短杆 + 一个「箭头」chevron，沿真实朝向取标量半径画。
    // （用椭圆半径去算斜向的箭尖会被压歪，方向看着会差十几度。）
    const dx = Math.cos(bearing);
    const dy = Math.sin(bearing);
    const px = -dy;
    const py = dx;
    const stemFrom = 58;
    const stemTo = 100;
    const wingBack = 96;
    const wing = 24;
    const tip = NEEDLE_LENGTH;
    const path = (): void => {
      g.beginPath();
      g.moveTo(dx * stemFrom, dy * stemFrom);
      g.lineTo(dx * stemTo, dy * stemTo);
      g.moveTo(dx * wingBack + px * wing, dy * wingBack + py * wing);
      g.lineTo(dx * tip, dy * tip);
      g.lineTo(dx * wingBack - px * wing, dy * wingBack - py * wing);
      g.strokePath();
    };
    // 深色垫底 + 金色前景：浅色地面（干草/砖地）上也读得清。
    g.lineStyle(13, DARK, 0.45);
    path();
    g.lineStyle(7, GOLD, 0.95);
    path();
  }
}