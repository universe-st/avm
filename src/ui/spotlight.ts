import type Phaser from 'phaser';
import type { MVVMPlugin, Widget } from '@phaser-mvvm/phaser';
import { Label } from '@phaser-mvvm/widgets';
import { settings } from '../app/settings';
import { SPOTLIGHT_DEPTH } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import {
  placeSpotlightLabel,
  shadeRects,
  SpotlightInput,
  type SpotlightActions,
  type SpotlightRect,
} from './spotlight-input';

export type { SpotlightRect } from './spotlight-input';
type Anchor = string | Widget | SpotlightRect | null | undefined;
type Targets = Anchor | readonly Anchor[];
export interface SpotlightStep extends SpotlightActions {
  /** Compose 名称、真实控件，或屏幕设计坐标（左上为原点）。每帧重查，支持 Branch 重建。 */
  readonly target: Targets | (() => Targets);
  readonly text: string;
  readonly onMissing?: () => void;
}

function findWidget(root: Widget, name: string): Widget | undefined {
  if (!root.visible || root.alpha <= 0) return;
  if (root.name === name) return root;
  const children = root.getWidgetChildren();
  for (let i = children.length - 1; i >= 0; i--) {
    const found = findWidget(children[i]!, name);
    if (found) return found;
  }
}

function bounds(widget: Widget): SpotlightRect | null {
  if (!widget.scene) return null;
  for (let node: Phaser.GameObjects.Container | null = widget; node; node = node.parentContainer) {
    if (!node.visible || node.alpha <= 0) return null;
  }
  // getBounds() 会把子图标、文字的阴影也算进去。命中区取布局盒，而非内容包围盒。
  const { width, height } = widget.appliedRect;
  const matrix = widget.getWorldTransformMatrix();
  const corners = [matrix.transformPoint(0, 0), matrix.transformPoint(width, 0),
    matrix.transformPoint(width, height), matrix.transformPoint(0, height)];
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const current = new WeakMap<Phaser.Scene, Spotlight>();
const events = ['mousedown', 'mousemove', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'wheel', 'contextmenu', 'click', 'keydown', 'keyup'] as const;

/** 独立于页面栈。捕获阶段消费完整手势，只调用当前步骤指定的业务操作，不合成底层点击。 */
export class Spotlight {
  private step?: SpotlightStep;
  private input?: SpotlightInput;
  private readonly mvvm: MVVMPlugin;
  private overlay?: Phaser.GameObjects.Container;
  private shade?: Phaser.GameObjects.Graphics;
  private label?: Label;
  private largeText?: boolean;
  private missingSince?: number;
  private previous = '';
  private navigation = true;
  private destroyed = false;
  /** 提示卡落点要避让的可见控件 / 面板（按需重算，复用同一数组，不每帧分配）。 */
  private readonly obstacles: SpotlightRect[] = [];
  private readonly heldKeys = new Set<string>();
  private readonly contacts = new Set<number>();

  constructor(private readonly scene: Phaser.Scene) {
    this.mvvm = (scene as Phaser.Scene & { mvvm: MVVMPlugin }).mvvm;
    scene.events.once('shutdown', this.destroy, this);
  }

  get active(): boolean { return !!this.step; }

  show(step: SpotlightStep): void {
    if (this.destroyed) return;
    if (!this.active) {
      current.get(this.scene)?.hide();
      current.set(this.scene, this);
      this.navigation = this.mvvm.config.navigation !== false;
      this.mvvm.configure({ navigation: false });
      this.scene.input.keyboard?.resetKeys();
      for (const p of this.scene.input.manager.pointers) {
        this.mvvm.input.cancelPointer(p.id, 'spotlight');
        // 正按住屏幕时触发教学，后续 touchend 会被接管，不能占住 Phaser 的触点槽。
        if (p.isDown) p.reset();
      }
      for (const type of events) window.addEventListener(type, this.capture, { capture: true, passive: false });
      document.addEventListener('backbutton', this.capture, true);
      window.addEventListener('blur', this.blur);
      this.scene.events.on('postupdate', this.render, this);
    }
    this.release();
    this.input = new SpotlightInput(step);
    this.step = step;
    this.previous = '';
    this.missingSince = undefined;
    this.render();
  }

  private targets(): SpotlightRect[] {
    const source = this.step?.target;
    const value = typeof source === 'function' ? source() : source;
    const anchors: readonly Anchor[] = Array.isArray(value) ? value : [value];
    const { width, height } = this.scene.scale;
    const rects: SpotlightRect[] = [];
    for (const [index, item] of anchors.entries()) {
      const target: Widget | SpotlightRect | undefined | null = typeof item === 'string' ? findWidget(this.mvvm.root, item) : item;
      if (!target) continue;
      const r = 'appliedRect' in target ? bounds(target as Widget) : target;
      if (!r) continue;
      const x = Math.max(0, r.x), y = Math.max(0, r.y);
      const w = Math.min(width, r.x + r.width) - x, h = Math.min(height, r.y + r.height) - y;
      if (w > 0 && h > 0) rects.push({ x, y, width: w, height: h, index });
    }
    return rects;
  }

  private render(): void {
    const step = this.step;
    if (!step) return;
    const holes = this.targets();
    if (!holes.length) {
      this.overlay?.setVisible(false);
      this.previous = '';
      this.missingSince ??= this.scene.time.now;
      if (this.scene.time.now - this.missingSince >= 1200) {
        this.hide();
        step.onMissing?.();
      }
      return;
    }
    this.missingSince = undefined;
    const { width, height } = this.scene.scale;
    const safe = this.mvvm.root.safeAreaInsets;
    const signature = JSON.stringify([width, height, safe, holes, settings.largeText]);
    if (this.previous === signature) return;
    this.previous = signature;
    const g = this.shade ??= this.scene.add.graphics();
    this.overlay ??= this.scene.add.container(0, 0, [g]).setName('spotlight')
      .setScrollFactor(0).setDepth(SPOTLIGHT_DEPTH);
    if (!this.label || this.largeText !== settings.largeText) {
      this.label?.destroy();
      this.largeText = settings.largeText;
      this.label = new Label(this.scene, {
        name: 'spotlight-hint', align: 'center', size: this.largeText ? 'lg' : 'md',
      });
      this.overlay.add(this.label);
    }
    const label = this.label;
    this.overlay.setVisible(true);
    const { colors } = AVM_THEME;
    g.clear().fillStyle(0x000000, 0.78);
    for (const r of shadeRects(width, height, holes)) g.fillRect(r.x, r.y, r.width, r.height);
    g.lineStyle(3, colors.focusRing);
    for (const r of holes) g.strokeRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);

    const maxWidth = width - safe.left - safe.right - 96;
    label.setText(step.text);
    const size = label.measureContent({ minWidth: 0, maxWidth, minHeight: 0, maxHeight: height });
    const w = Math.min(maxWidth, size.width) + 48, h = size.height + 32;
    // 提示卡不只避开目标洞，也要避开同屏可见的控件与所在面板（任务卷宗两步曾盖住
    // 「仅追踪…/关闭」与详情正文）；几何判定是 `placeSpotlightLabel` 纯函数。
    this.collectObstacles();
    const { x, y } = placeSpotlightLabel({
      width,
      height,
      safe,
      holes,
      obstacles: this.obstacles,
      box: { width: w, height: h },
    });
    g.fillStyle(colors.surface, 0.98).fillRoundedRect(x, y, w, h, 8);
    g.lineStyle(2, colors.borderStrong).strokeRoundedRect(x, y, w, h, 8);
    label.applyRect({ x: x + 24, y: y + 16, width: w - 48, height: size.height });
  }

  /**
   * 收集同屏可见的 Compose 控件 / 面板矩形（屏幕设计坐标）到复用数组。
   *
   * 过滤三类：`Spacer`（纯占位盒，不是可见内容）、覆盖整屏（≥92%×92%）的容器/遮罩
   * （UIRoot、ModalLayer、scrim），以及尚未布局（宽高 0）的节点。Box/Panel 这类容器留下，
   * 这样整张面板本身就是障碍，提示卡会被推到卡片外面。
   */
  private collectObstacles(): void {
    const out = this.obstacles;
    out.length = 0;
    const { width, height } = this.scene.scale;
    const fullW = width * 0.92;
    const fullH = height * 0.92;
    const visit = (widget: Widget): void => {
      if (!widget.visible || widget.alpha <= 0 || !widget.scene) return;
      const children = widget.getWidgetChildren();
      const kind = (widget as { constructor?: { name?: string } }).constructor?.name ?? '';
      if (kind !== 'Spacer') {
        const { width: w, height: h } = widget.appliedRect;
        if (w > 0 && h > 0 && !(w >= fullW && h >= fullH)) {
          const rect = bounds(widget);
          if (rect && rect.width > 0 && rect.height > 0) out.push(rect);
        }
      }
      for (let i = 0; i < children.length; i += 1) visit(children[i]!);
    };
    visit(this.mvvm.root);
  }

  private readonly capture = (e: Event): void => {
    const input = this.input;
    // 最后一步可能在 keydown / drag 中关闭。只吞掉这次手势的尾巴，绝不拦截下一次独立输入。
    let tail = false;
    if (e.type === 'keydown' || e.type === 'keyup') {
      const { code, repeat } = e as KeyboardEvent;
      if (e.type === 'keyup') tail = this.heldKeys.delete(code);
      else if (repeat) tail = this.heldKeys.has(code);
      else if (input) this.heldKeys.add(code);
      else this.heldKeys.delete(code);
    } else if (e.type.startsWith('mouse') || e.type.startsWith('touch')) {
      const ids = 'changedTouches' in e ? Array.from((e as TouchEvent).changedTouches, t => t.identifier) : [-1];
      for (const id of ids) {
        if (e.type === 'touchstart' || e.type === 'mousedown') {
          if (input) this.contacts.add(id);
          else this.contacts.delete(id);
        } else {
          if (this.contacts.has(id)) tail = true;
          if (!e.type.endsWith('move')) this.contacts.delete(id);
        }
      }
    }
    if (!input) this.detachIfIdle();
    if (!input && !tail) return;
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
    if (!input) return;
    if (e.type === 'keydown' || e.type === 'keyup') {
      const key = e as KeyboardEvent;
      if (!key.repeat) input.key(key.code, e.type === 'keydown', this.targets());
      return;
    }
    if (e.type === 'wheel' || e.type === 'contextmenu' || e.type === 'click' || e.type === 'backbutton') return;
    const box = this.scene.game.canvas.getBoundingClientRect();
    const { width, height } = this.scene.scale;
    const kind = e.type === 'touchstart' || e.type === 'mousedown' ? 'down'
      : e.type === 'touchend' || e.type === 'mouseup' ? 'up' : e.type === 'touchcancel' ? 'cancel' : 'move';
    const point = (p: Touch | MouseEvent, id: number) => input.pointer(kind, id,
      (p.clientX - box.left) * width / box.width, (p.clientY - box.top) * height / box.height, this.targets());
    if ('changedTouches' in e) {
      for (const t of (e as TouchEvent).changedTouches) {
        if (input !== this.input) break;
        point(t, t.identifier);
      }
    } else {
      const mouse = e as MouseEvent;
      if (mouse.button === 0 || kind === 'move') point(mouse, -1);
    }
  };

  private readonly release = (): void => this.input?.release();

  private readonly blur = (): void => {
    this.heldKeys.clear();
    this.contacts.clear();
    this.release();
    this.detachIfIdle();
  };

  private detachIfIdle(): void {
    if (!this.destroyed && (this.active || this.heldKeys.size || this.contacts.size)) return;
    for (const type of events) window.removeEventListener(type, this.capture, true);
    window.removeEventListener('blur', this.blur);
  }

  hide(): void {
    if (!this.active) return;
    this.step = undefined;
    current.delete(this.scene);
    this.overlay?.setVisible(false);
    this.scene.events.off('postupdate', this.render, this);
    this.detachIfIdle();
    document.removeEventListener('backbutton', this.capture, true);
    if (this.navigation) this.mvvm.configure({ navigation: true });
    const input = this.input;
    this.input = undefined;
    input?.release();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off('shutdown', this.destroy, this);
    this.hide();
    this.detachIfIdle();
    this.overlay?.destroy();
  }
}
