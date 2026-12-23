import type Phaser from 'phaser';
import type { UIScene } from '@phaser-mvvm/phaser';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { getViewportPlan } from '../app/viewport';
import { isPointerOnUiControl } from './ui-pointer-guard';

export const PEEK_MS = 420;

/** 一次只认最先按下的指针。按下当帧就冻结本页，避免等到长按成立前自动翻页。 */
export class DialogueReading {
  private press: { id: number; start: number; hidden: boolean; timer: Phaser.Time.TimerEvent | null } | null = null;

  constructor(
    private readonly scene: UIScene,
    private readonly visible: () => boolean,
    private readonly advance: () => void,
    private readonly timer: () => Phaser.Time.TimerEvent | null = () => null,
  ) {}

  get pressed(): boolean { return this.press !== null; }

  readonly remaining = (): number => {
    const timer = this.timer();
    return timer ? 1 - timer.getProgress() : 0;
  };

  /** 每次 create 后绑定一次。压暗层在世界上方、黑场和 CG 下方，长按时连同页眉一起收起。 */
  bind(canShade: () => boolean = () => true): void {
    const scene = this.scene;
    const { designWidth, designHeight } = getViewportPlan();
    const shade = scene.add.rectangle(0, 0, designWidth, designHeight, AVM_THEME.colors.overlay, 0.16)
      .setOrigin(0).setScrollFactor(0).setDepth(LAYERS.input - 1).setVisible(false).setName('dialogue-shade');
    let lastShade = false;
    const sync = () => {
      const active = this.visible() && scene.mvvm.modal.top === null;
      if (!active) this.cancel();
      if (this.press && !this.press.hidden && performance.now() - this.press.start >= PEEK_MS) {
        this.press.hidden = true;
        scene.page?.setVisible(false);
      }
      const next = active && !!scene.page?.visible && canShade();
      if (next !== lastShade) {
        lastShade = next;
        shade.setVisible(next);
      }
    };
    scene.events.on('postupdate', sync);
    scene.input.on('pointerup', this.release);
    scene.input.on('pointerupoutside', this.outside);
    scene.game.events.on('blur', this.cancel);
    scene.events.once('shutdown', () => {
      this.cancel();
      scene.events.off('postupdate', sync);
      scene.input.off('pointerup', this.release);
      scene.input.off('pointerupoutside', this.outside);
      scene.game.events.off('blur', this.cancel);
    });
  }

  begin(pointer: Phaser.Input.Pointer): void {
    if (this.press || !this.visible() || (!pointer.wasTouch && pointer.button !== 0)) return;
    const timer = this.timer();
    if (timer) timer.paused = true;
    this.press = { id: pointer.id, start: performance.now(), hidden: false, timer };
  }

  readonly cancel = (): void => {
    const press = this.press;
    if (!press) return;
    this.press = null;
    if (press.timer) press.timer.paused = false;
    if (press.hidden) this.scene.page?.setVisible(true);
  };

  private readonly outside = (pointer: Phaser.Input.Pointer): void => {
    if (this.press?.id === pointer.id) this.cancel();
  };

  private readonly release = (pointer: Phaser.Input.Pointer): void => {
    const press = this.press;
    if (!press || press.id !== pointer.id) return;
    this.cancel();
    if (press.hidden || pointer.wasCanceled || performance.now() - press.start >= PEEK_MS) return;
    if (this.visible() && !isPointerOnUiControl(this.scene, pointer)) this.advance();
  };
}
