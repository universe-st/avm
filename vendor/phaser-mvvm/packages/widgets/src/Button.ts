/**
 * `Button` — a themed, focusable, activatable control.
 *
 * Visual state comes from the `Widget` state machine (`normal`/`hover`/`pressed`/`disabled`/
 * `focused`) and is painted with a `ProceduralSkin`; the keyboard-focus ring is a `Graphics` outline
 * (PLAN §10.3), so no art asset is involved. The button never listens to Phaser input itself: the
 * input router calls `setHovered`/`setPressed` and `activate()`, which keeps pointer, keyboard and
 * gamepad handling in one place.
 */

import Phaser from 'phaser';
import type { BoxConstraints, LayoutParams, Rect, Size } from '@phaser-mvvm/layout';
import type {
  PointerChainOptionHooks,
  A11yDescriptor,
  Theme,
  WidgetState,
} from '@phaser-mvvm/phaser';
import { ProceduralSkin, Widget } from '@phaser-mvvm/phaser';
import { buttonSkinStyles, buttonTextColor, fillBox, paintFocusRing } from './appearance';
import { buttonLabel, resolveButtonActivation, resolveButtonState } from './button-state';
import { toCssColor } from './color';
import { centeredOffset, contentBox, fitIcon } from './geometry';
import { optionBag, splitWidgetOptions, baseWidgetOptions } from './options';
import { glyphPadding } from './text-padding';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonOptions extends LayoutParams, PointerChainOptionHooks {
  /** Label text. */
  text?: string;
  /** Texture key of an icon, or a ready-made Game Object (which must expose `width`/`height`). */
  icon?: string | Phaser.GameObjects.GameObject;
  /** Visual flavour. Defaults to `'secondary'`. */
  variant?: ButtonVariant;
  /** Size step, used for the default height and the horizontal padding. Defaults to `'md'`. */
  size?: ButtonSize;
  /** Starts disabled; `setDisabled` toggles the same flag. */
  disabled?: boolean;
  /** Overrides the themed label colour (0xRRGGBB); `null`/omitted = theme. */
  labelColor?: number | null;
  /** Label alignment inside its box. Defaults to `'center'`. */
  labelAlign?: 'left' | 'center' | 'right';
  /** Draws an animated glow behind the button (a red confirm highlight, etc.). */
  glow?: boolean;
  /** Glow colour; defaults to the theme's `danger`. */
  glowColor?: number;
  /** Toggle mode: activation flips `value` and emits `change` instead of running `onClick`. */
  toggle?: boolean;
  /** Initial toggle value. */
  value?: boolean;
  /** Starts in the loading state: activation is ignored and the label gains an ellipsis. */
  loading?: boolean;
  /** Runs on activation of a non-toggle button. */
  onClick?: (button: Button) => void;
  name?: string;
  /** Tab order hint for the focus manager (lower first). */
  focusOrder?: number;
  /** Accessible name for the DOM mirror (see `Widget.a11yLabel`); defaults to the visible text. */
  label?: string;
}

type ButtonWidgetOptions = Omit<ButtonOptions, keyof LayoutParams | 'name'>;

const BUTTON_KEYS = [
  'text',
  'icon',
  'variant',
  'size',
  'disabled',
  'labelColor',
  'labelAlign',
  'glow',
  'glowColor',
  'toggle',
  'value',
  'loading',
  'onClick',
] as const;

/** Events emitted by a button. */
export const BUTTON_EVENTS = {
  /** Fired by a `toggle` button with the new value. */
  CHANGE: 'change',
} as const;

/**
 * The part of a Game Object an icon must expose to be placeable.
 *
 * `Phaser.GameObjects.GameObject` itself carries no size and no transform (those come from optional
 * components), so the button asks for them structurally. A texture-key icon always satisfies it; a
 * hand-made icon should be an `Image`/`Sprite` with a top-left origin.
 *
 * `displayWidth`/`displayHeight` are the *rendered* size (the scale applied), which is what the
 * button caps: an icon the caller already shrank stays shrunk. `setDisplaySize` is how the cap is
 * applied to a textured object; `setScale` covers everything else with a transform (a `Graphics`, a
 * `Container`), so a too-large icon can always be brought inside the button instead of spilling.
 */
interface IconLike extends Phaser.GameObjects.GameObject {
  width?: number;
  height?: number;
  displayWidth?: number;
  displayHeight?: number;
  setPosition?(x: number, y: number): unknown;
  setDisplaySize?(width: number, height: number): unknown;
  setScale?(x: number, y?: number): unknown;
}

/**
 * An icon's own size, as the button reads it once.
 *
 * `displayWidth`/`displayHeight` (the *rendered* size, scale included) win over `width`/`height`, so
 * an icon the caller already sized with `setDisplaySize` keeps that size instead of being treated as
 * the full texture. Everything falls back to `0`, which means "no icon size to work with".
 */
function naturalIconSize(icon: IconLike): Size {
  return {
    width: icon.displayWidth ?? icon.width ?? 0,
    height: icon.displayHeight ?? icon.height ?? 0,
  };
}

/**
 * Breathing room between an icon and the button's own edge.
 *
 * An icon as tall as the button covers the rounded corners of the button's background, which reads as
 * "the button lost its shape". One `spacing.xs` per side is enough to keep the silhouette.
 */
function iconInset(theme: Theme): number {
  return theme.spacing.xs;
}

export class Button extends Widget {
  /** Optional application feedback. Does not own routing, hit areas or activation decisions. */
  static feedback?: {
    reduced: () => boolean;
    shakeScale: () => number;
    activate: (run: () => void) => 'accept' | 'reject';
  };
  private feedbackTween?: Phaser.Tweens.Tween;
  private feedbackBorder?: Phaser.GameObjects.Graphics;

  override setPressed(value: boolean): void {
    if (this.pressed === value) return;
    super.setPressed(value);
    if (!Button.feedback || !this.bodyGraphics?.scene) return;
    this.stopFeedback();
    if (value && this.enabled && !this.loading && !Button.feedback.reduced()) {
      this.bodyGraphics.setPosition(3, 5).setScale(1 - 6 / Math.max(8, this.rect.width), 1 - 6 / Math.max(8, this.rect.height));
    }
  }

  private stopFeedback(): void {
    this.feedbackTween?.stop();
    this.feedbackTween = undefined;
    this.feedbackBorder?.destroy();
    this.feedbackBorder = undefined;
    this.bodyGraphics.setPosition(0, 0).setScale(1);
  }

  private showFeedback(rejected: boolean): void {
    this.stopFeedback();
    const { width, height } = this.rect;
    if (width < 12 || height < 12) return;
    const reduced = Button.feedback!.reduced();
    const shake = rejected && !reduced ? Button.feedback!.shakeScale() : 0;
    const border = this.feedbackBorder = new Phaser.GameObjects.Graphics(this.scene);
    border.lineStyle(3, rejected ? this.theme.colors.danger : this.theme.colors.focusRing)
      .strokeRoundedRect(3, 3, width - 6, height - 6, this.theme.radius.md);
    this.add(border);
    const body = this.bodyGraphics;
    this.feedbackTween = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: rejected ? 250 : 180,
      onUpdate: tween => {
        const t = tween.getValue() ?? 1;
        border.setAlpha(1 - t * t);
        if (reduced) return;
        const x = rejected ? Math.sin(t * Math.PI * 4) * 6 * shake * (1 - t) : 0;
        const y = rejected ? 0 : 4 * Math.cos(t * Math.PI * 1.5) * (1 - t);
        body.setPosition(x, y);
        border.setPosition(x, y);
      },
      onComplete: () => { this.feedbackTween = undefined; this.stopFeedback(); },
    });
  }

  /** Label text as configured; the displayed text may carry a loading ellipsis. */
  readonly label: Phaser.GameObjects.Text;

  /** Visual flavour. */
  variant: ButtonVariant;
  /** Size step (drives the default height and padding). */
  size: ButtonSize;
  toggle: boolean;
  loading: boolean;
  /** Overrides the themed label colour; `null` = theme. */
  labelColor: number | null;
  labelAlign: 'left' | 'center' | 'right';
  /** Whether the animated glow is on. */
  glow: boolean;
  /** Glow colour; `null` = theme danger. */
  glowColor: number | null;
  /** Runs on activation of a non-toggle button. */
  onClick: ((button: Button) => void) | null;

  private readonly bodyGraphics: Phaser.GameObjects.Graphics;
  private readonly glowGraphics: Phaser.GameObjects.Graphics;
  private glowTween: Phaser.Tweens.Tween | null = null;
  private iconObject: IconLike | null = null;
  /**
   * The icon's size as it was handed in, kept so every fit is computed from the same starting point.
   *
   * Reading the icon's *current* size instead would compound: the button shrinks the icon to the box
   * it has at that moment, and the next pass would then treat the shrunken size as the natural one —
   * a button that briefly got small would keep a small icon forever after.
   */
  private iconNatural: Size = { width: 0, height: 0 };
  private value: boolean;
  private labelText: string;
  private explicitHeight: boolean;
  private styleKey = '';
  /** Last glyph padding applied to the label (see `text-padding.ts`). */
  private glyphPad = -1;
  private skinCache: { theme: Theme; variant: ButtonVariant; skin: ProceduralSkin } | null = null;

  constructor(scene: Phaser.Scene, options: ButtonOptions = {}) {
    const { layout, widget } = splitWidgetOptions<ButtonWidgetOptions>(
      optionBag(options),
      BUTTON_KEYS,
    );
    super(scene, { layout, ...baseWidgetOptions(options) });

    this.variant = widget.variant ?? 'secondary';
    this.size = widget.size ?? 'md';
    this.toggle = widget.toggle === true;
    this.loading = widget.loading === true;
    this.labelColor = widget.labelColor ?? null;
    this.labelAlign = widget.labelAlign ?? 'center';
    this.glow = widget.glow === true;
    this.glowColor = widget.glowColor ?? null;
    this.value = widget.value === true;
    this.labelText = widget.text ?? '';
    this.onClick = widget.onClick ?? null;
    this.explicitHeight = options.height !== undefined;

    if (!this.explicitHeight) {
      this.layoutParams.height = this.theme.controlHeight[this.size];
    }

    this.focusable = true;
    // A toggle button is a checkbox to a screen reader, an ordinary button otherwise. The label and
    // the toggle state are read live through `describeA11y()`.
    this.a11y = { role: this.toggle ? 'checkbox' : 'button' };
    this.onActivate = () => {
      this.handleActivation();
    };

    this.bodyGraphics = new Phaser.GameObjects.Graphics(scene);
    this.glowGraphics = new Phaser.GameObjects.Graphics(scene);
    this.add(this.glowGraphics);
    this.add(this.bodyGraphics);

    if (widget.icon !== undefined) {
      this.setIcon(widget.icon);
    }

    this.label = new Phaser.GameObjects.Text(scene, 0, 0, this.labelText, {});
    this.label.setOrigin(0, 0);
    this.add(this.label);

    this.applyThemeStyle();
    this.enablePointerInput();

    if (widget.disabled === true) {
      this.setEnabled(false);
    }
    this.refreshAppearance();
    if (this.glow) {
      this.startGlowTween();
    }
  }

  // ------------------------------------------------------------------ value & flags

  /**
   * A loading button ignores activation completely — and says so, so that the input router does not
   * treat the press as handled.
   */
  override activate(source: Parameters<Widget['activate']>[0] = 'pointer'): boolean {
    if (this.loading) {
      return false;
    }
    return super.activate(source);
  }

  getValue(): boolean {
    return this.value;
  }

  /**
   * Sets the toggle value, reporting a real change on `change`.
   *
   * A toggle's `value` is a data slot (`Button({ toggle: true, value: ref })`), and the binding that
   * keeps the `ref` in step listens on `change`. Writing silently therefore left the widget and the
   * model disagreeing forever — the down-binding only runs when the *source* changes (measured on
   * `#/a11y`: `setValue(false)` switched the button off while the page still published
   * `notify=true`, the slider's V69 in another widget). `change` fires for any committed change;
   * `onClick` stays the user-only callback.
   */
  setValue(value: boolean): this {
    if (this.value === value) {
      return this;
    }
    this.value = value;
    this.appearanceChanged();
    // A toggle's value is its `checked` state to a screen reader.
    this.notifyA11yChanged();
    this.emit(BUTTON_EVENTS.CHANGE, value);
    return this;
  }

  setText(value: string): this {
    if (this.labelText === value) {
      return this;
    }
    this.labelText = value;
    // The visible text is the default accessible name.
    this.notifyA11yChanged();
    this.applyThemeStyle();
    this.markDirty();
    return this;
  }

  /** Live description for the accessibility mirror (`a11y.ts`). */
  override describeA11y(): A11yDescriptor | null {
    const text = this.a11yLabel ?? this.labelText;
    const label = this.loading ? `${text} (loading)` : text;
    return {
      role: this.toggle ? 'checkbox' : 'button',
      label,
      ...(this.toggle ? { checked: this.value } : {}),
      disabled: !this.enabled,
    };
  }

  getText(): string {
    return this.labelText;
  }

  setVariant(variant: ButtonVariant): this {
    if (this.variant === variant) {
      return this;
    }
    this.variant = variant;
    this.applyThemeStyle();
    this.appearanceChanged();
    return this;
  }

  /** Overrides the themed label colour (0xRRGGBB); `null` restores the theme. */
  setLabelColor(color: number | null): this {
    if (this.labelColor === color) {
      return this;
    }
    this.labelColor = color;
    this.applyThemeStyle();
    this.markDirty();
    return this;
  }

  /** Turns the animated glow on/off. The glow is drawn behind the button body. */
  setGlow(value: boolean): this {
    if (this.glow === value) {
      return this;
    }
    this.glow = value;
    this.refreshAppearance();
    if (value) {
      this.startGlowTween();
    } else {
      this.stopGlowTween();
    }
    return this;
  }

  setLoading(value: boolean): this {
    if (this.loading === value) {
      return this;
    }
    if (value && Button.feedback) this.stopFeedback();
    this.loading = value;
    this.applyThemeStyle();
    this.appearanceChanged();
    // The loading ellipsis changes the measured width of an auto-width button.
    this.markDirty();
    return this;
  }

  override setEnabled(value: boolean): this {
    if (!value && this.enabled && Button.feedback && this.bodyGraphics?.scene) this.stopFeedback();
    return super.setEnabled(value);
  }

  /** Convenience inverse of `setEnabled`. */
  setDisabled(value: boolean): this {
    return this.setEnabled(!value);
  }

  /**
   * Swaps the icon; a string is a texture key and is turned into an `Image` with a top-left origin,
   * a Game Object is used as-is (its own origin is respected, so it should be top-left for the
   * centring maths to line up).
   *
   * Whatever the icon's own size, the button caps it to its own content box (see {@link fitIcon}):
   * an icon is never drawn outside the control that owns it.
   */
  setIcon(icon: string | Phaser.GameObjects.GameObject): this {
    let next: IconLike;
    if (typeof icon === 'string') {
      const image = new Phaser.GameObjects.Image(this.scene, 0, 0, icon);
      image.setOrigin(0, 0);
      next = image;
    } else {
      next = icon;
    }
    if (next === this.iconObject) {
      return this;
    }
    if (this.iconObject) {
      this.remove(this.iconObject, true);
    }
    this.iconObject = next;
    this.iconNatural = naturalIconSize(next);
    // Behind the label but in front of the background/glow graphics.
    this.addAt(next, Math.min(2, this.length));
    this.markDirty();
    return this;
  }

  /** Drops the icon (no-op when there is none). */
  clearIcon(): this {
    if (!this.iconObject) {
      return this;
    }
    this.remove(this.iconObject, true);
    this.iconObject = null;
    this.iconNatural = { width: 0, height: 0 };
    this.markDirty();
    return this;
  }

  /** The Game Object used as the icon, if any. */
  get icon(): Phaser.GameObjects.GameObject | null {
    return this.iconObject;
  }

  // ------------------------------------------------------------------ layout

  override measureContent(_constraint: BoxConstraints): Size {
    const theme = this.theme;
    const padding = theme.spacing[this.size];
    const iconSize = this.fittedIcon(this.measuredIconRoom());
    const gap = iconSize.width > 0 && this.label.width > 0 ? theme.spacing.xs : 0;

    return {
      width: padding * 2 + iconSize.width + gap + this.label.width,
      height: Math.max(iconSize.height, this.label.height),
    };
  }

  protected override onRectChanged(rect: Rect): void {
    const box = contentBox(rect.width, rect.height, this.layoutParams.padding);
    const theme = this.theme;
    const iconSize = this.fittedIcon(this.appliedIconRoom(box));
    const gap = iconSize.width > 0 && this.label.width > 0 ? theme.spacing.xs : 0;
    const total = iconSize.width + gap + this.label.width;

    let x = box.x + centeredOffset(total, box.width);
    if (this.iconObject && iconSize.width > 0) {
      this.applyIconSize(iconSize);
      this.iconObject.setPosition?.(x, box.y + centeredOffset(iconSize.height, box.height));
      x += iconSize.width + gap;
    } else if (this.iconObject) {
      // No room for the icon (the button is smaller than what is already in it): it is dropped rather
      // than drawn over the label. The icon stays attached, so a bigger box brings it back.
      this.applyIconSize({ width: 0, height: 0 });
    }
    this.label.setPosition(x, box.y + centeredOffset(this.label.height, box.height));

    this.refreshAppearance();
  }

  protected override refreshAppearance(): void {
    const theme = this.theme;
    if (!this.explicitHeight) {
      this.layoutParams.height = theme.controlHeight[this.size];
    }

    const width = Math.max(0, this.rect.width);
    const height = Math.max(0, this.rect.height);
    const state = resolveButtonState({
      state: this.visualState,
      loading: this.loading,
      toggle: this.toggle,
      value: this.value,
    });

    const radius = Math.max(0, Math.min(theme.radius.md, Math.min(width, height) / 2));
    this.glowGraphics.clear();
    if (this.glow && width > 0 && height > 0) {
      const color = this.glowColor ?? theme.colors.danger;
      for (let layer = 3; layer >= 1; layer -= 1) {
        const grow = layer * 5;
        this.glowGraphics.fillStyle(color, 0.09);
        fillBox(
          this.glowGraphics,
          -grow,
          -grow,
          width + grow * 2,
          height + grow * 2,
          radius + grow,
        );
      }
    }

    this.bodyGraphics.clear();
    this.skinFor(theme).paint(this.bodyGraphics, width, height, state);

    // `focusVisible`, not `focused`: a button the user clicked with the mouse is focused (so `Tab`
    // continues from it) but is not left with a frame around it (`Widget#focusRingOnPointer`).
    if (this.focusVisible) {
      paintFocusRing(this.bodyGraphics, theme, width, height, radius);
    }

    this.applyThemeStyle();
  }

  private startGlowTween(): void {
    this.stopGlowTween();
    this.glowGraphics.setAlpha(1);
    this.glowTween = this.scene.tweens.add({
      targets: this.glowGraphics,
      alpha: { from: 1, to: 0.35 },
      duration: 720,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopGlowTween(): void {
    this.glowTween?.stop();
    this.glowTween = null;
    this.glowGraphics.setAlpha(1);
  }

  override destroy(fromScene?: boolean): void {
    this.stopFeedback();
    this.stopGlowTween();
    super.destroy(fromScene);
  }

  // ------------------------------------------------------------------ internals

  private handleActivation(): void {
    const decision = resolveButtonActivation({
      enabled: this.enabled,
      loading: this.loading,
      toggle: this.toggle,
      value: this.value,
    });
    if (decision.ignored) {
      return;
    }
    const run = () => {
      if (decision.toggles) this.setValue(decision.value);
      else if (decision.invokesClick) this.onClick?.(this);
    };
    if (!Button.feedback) return run();
    const result = Button.feedback.activate(run);
    if (this.scene && this.enabled && !this.loading && this.bodyGraphics.scene) this.showFeedback(result === 'reject');
  }

  /**
   * A loading button keeps its label and gains an ellipsis; colours come from the theme.
   *
   * Both the style and the text are written only when they actually change: a hover or press repaints
   * the background but must not force a canvas text re-render.
   */
  private applyThemeStyle(): void {
    const theme = this.theme;
    const state: WidgetState = resolveButtonState({
      state: this.visualState,
      loading: this.loading,
      toggle: this.toggle,
      value: this.value,
    });
    const color = toCssColor(
      this.labelColor !== null && state !== 'disabled'
        ? this.labelColor
        : buttonTextColor(theme, this.variant, state),
    );
    // Same reasoning as `Label`: the baking ratio is part of the style key, so a display whose ratio
    // changed re-bakes the glyph texture instead of keeping the soft one.
    const resolution = this.textResolution;
    const styleKey = `${theme.fontFamily}|${theme.fontSize.md}|${color}|${resolution}`;
    if (styleKey !== this.styleKey) {
      this.styleKey = styleKey;
      this.label.setStyle({
        fontFamily: theme.fontFamily,
        fontSize: theme.fontSize.md,
        color,
        align: this.labelAlign,
        resolution,
      });
      // Same allowance as `Label`: without it a button's descender is clipped by the text canvas.
      const pad = glyphPadding(theme.fontSize.md);
      if (pad !== this.glyphPad) {
        this.glyphPad = pad;
        this.label.setPadding(pad, pad, pad, pad);
      }
    }

    const text = buttonLabel(this.labelText, this.loading);
    if (this.label.text !== text) {
      this.label.setText(text);
    }
  }

  /**
   * Room for the icon as far as the *measure* pass knows it: the box this button is being sized for.
   *
   * `layoutParams.width`/`height` are the lengths the caller asked for (the theme's control height
   * when none was given), so a `Button({ icon, height: 20 })` already measures with a 20 px icon
   * instead of reporting a 64 px one and overflowing its own box.
   */
  private measuredIconRoom(): { width: number; height: number } {
    const params = this.layoutParams;
    const inset = iconInset(this.theme);
    return {
      width: typeof params.width === 'number' ? params.width - inset * 2 : Number.POSITIVE_INFINITY,
      height:
        (typeof params.height === 'number' ? params.height : this.theme.controlHeight[this.size]) -
        inset * 2,
    };
  }

  /** Room for the icon once the layout has spoken: the button's *applied* content box. */
  private appliedIconRoom(box: Rect): { width: number; height: number } {
    const gap = this.label.width > 0 && this.iconNatural.width > 0 ? this.theme.spacing.xs : 0;
    const inset = iconInset(this.theme);
    // What is left of the content box after the label, the gap between the two, and the inset that
    // keeps the icon off the button's rounded corners.
    return {
      width: box.width - this.label.width - gap - inset * 2,
      height: box.height - inset * 2,
    };
  }

  /** The icon's display size for `room`: natural size, capped (see {@link fitIcon}). */
  private fittedIcon(room: { width: number; height: number }): Size {
    if (!this.iconObject) {
      return { width: 0, height: 0 };
    }
    return fitIcon(this.iconNatural, room);
  }

  /**
   * Writes the fitted size onto the icon object itself.
   *
   * The layout numbers say where the icon *should* be; this is what makes the renderer agree, so the
   * part of a too-large icon is not simply positioned outside the button — it is never drawn. A size
   * of `0` means "no room" and renders nothing, which is better than a glyph over the label.
   */
  private applyIconSize(size: Size): void {
    const icon = this.iconObject;
    if (!icon || this.iconNatural.width <= 0 || this.iconNatural.height <= 0) {
      return;
    }
    const width = Math.max(0, size.width);
    const height = Math.max(0, size.height);
    if (typeof icon.setDisplaySize === 'function') {
      icon.setDisplaySize(width, height);
      return;
    }
    if (typeof icon.setScale === 'function') {
      icon.setScale(width / this.iconNatural.width, height / this.iconNatural.height);
    }
  }

  private skinFor(theme: Theme): ProceduralSkin {
    const cached = this.skinCache;
    if (cached && cached.theme === theme && cached.variant === this.variant) {
      return cached.skin;
    }
    const skin = new ProceduralSkin(buttonSkinStyles(theme, this.variant));
    this.skinCache = { theme, variant: this.variant, skin };
    return skin;
  }
}
