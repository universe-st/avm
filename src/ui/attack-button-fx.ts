import Phaser from 'phaser';
import type { Button as ButtonWidget } from '@phaser-mvvm/widgets';
import type { Ref } from '@phaser-mvvm/core';
import { bindValue } from '@phaser-mvvm/phaser';
import { resolveReducedMotion } from '../app/settings';
import { AVM_THEME } from '../theme/theme';
import type { AttackFeedbackState } from './attack-target';
import {
  attackButtonBorderGeometry,
  attackButtonFlowPhase,
  attackButtonIntroOpacity,
  attackButtonNeonFrame,
  attackButtonShadowLayers,
} from './attack-button-plan';

/** 叠加层的调试名（验收脚本按名字在按钮子节点里找它们，不依赖私有字段）。 */
export const ATTACK_FX_SHADOW_NAME = 'attack-fx-shadow';
/** 外发光 / 灯晕层（ADD 混合，压在浅色背景上也不会吃掉灯芯颜色）。 */
export const ATTACK_FX_GLOW_NAME = 'attack-fx-glow';
/** 亮边 + 灯芯层（普通混合，彩灯颜色在浅色宫苑地面上仍然饱和）。 */
export const ATTACK_FX_NEON_NAME = 'attack-fx-neon';

/** 每帧重画后写到按钮 `data.attackFx` 的快照（只读，验收/单测用，不参与判定）。 */
export interface AttackButtonFxSnapshot {
  readonly active: boolean;
  readonly reduced: boolean;
  readonly phase: number;
  readonly lampCount: number;
  readonly shadowVisible: boolean;
  readonly glowVisible: boolean;
  readonly neonVisible: boolean;
}

/**
 * 「可偷袭」攻击键的阴影 + 边缘霓虹流光（2026-12-20）。
 *
 * 御膳房与慈宁宫两套 HUD 都从 `actionKey()` 调这一个函数，视觉口径只有这一份：
 * - 按钮下面垫一层 `Graphics`（插到 Button 子节点最底，位于 body / glow / label 之下）画柔和阴影；
 * - 按钮上面叠一层 `Graphics`（最后加，压在最上）画沿圆角矩形周长流转的彩灯与描边，ADD 混合；
 * - 只在 `attackState === 'backstab'` 时出现；离开偷袭态立即收掉（不占位、不改按钮命中区）；
 * - 动效由场景 UPDATE 事件驱动、按 `button.appliedRect` 每帧重算，所以换手 / 换布局 / 旋转后
 *   灯带与阴影自动贴合新尺寸；`prefers-reduced-motion` / 设置里的减弱动效下是静态彩灯 + 静态阴影；
 * - 按钮销毁时自动解绑（Compose `Branch` 重建 explore 区 / 场景 shutdown 都不会泄漏监听）。
 */
export function decorateAttackButton(
  button: ButtonWidget,
  state: Ref<AttackFeedbackState>,
): void {
  const scene = button.scene;
  const shadow = new Phaser.GameObjects.Graphics(scene);
  shadow.setName(ATTACK_FX_SHADOW_NAME);
  const glow = new Phaser.GameObjects.Graphics(scene);
  glow.setName(ATTACK_FX_GLOW_NAME);
  glow.setBlendMode(Phaser.BlendModes.ADD);
  const neon = new Phaser.GameObjects.Graphics(scene);
  neon.setName(ATTACK_FX_NEON_NAME);
  // 阴影在最底（body 之下）；灯晕与灯芯在最上（只压边，不会盖住文字）。
  button.addAt(shadow, 0);
  button.add(glow);
  button.add(neon);
  shadow.setVisible(false);
  glow.setVisible(false);
  neon.setVisible(false);

  let active = false;
  let enteredAt = 0;
  let phase = 0;
  let lampCount = 0;
  /** 上次实际绘制时的输入签名：尺寸/相位/透明度/减动效全同就跳过重画与快照重建。 */
  let lastDrawKey = '';

  const publish = (activeNow: boolean, reduced: boolean): void => {
    const snapshot: AttackButtonFxSnapshot = {
      active: activeNow,
      reduced,
      phase,
      lampCount,
      shadowVisible: shadow.visible,
      glowVisible: glow.visible,
      neonVisible: neon.visible,
    };
    button.setData('attackFx', snapshot);
  };

  const draw = (now: number): void => {
    if (!active) return;
    const rect = button.appliedRect;
    const width = rect.width;
    const height = rect.height;
    if (!(width > 0 && height > 0)) {
      lastDrawKey = '';
      publish(false, resolveReducedMotion());
      return;
    }
    const reduced = resolveReducedMotion();
    const radius = Math.min(AVM_THEME.radius.md, Math.min(width, height) / 2);
    const elapsed = Math.max(0, now - enteredAt);
    const opacity = attackButtonIntroOpacity(elapsed, reduced);
    const drawKey = `${width}x${height}|${radius}|${opacity}|${phase}|${reduced ? 1 : 0}`;
    if (drawKey === lastDrawKey) return;
    lastDrawKey = drawKey;

    // 阴影：多层低透明度圆角矩形叠出柔和的下落阴影（Graphics 没有模糊）。
    shadow.clear();
    const layers = attackButtonShadowLayers(width, height, radius, opacity);
    const overlay = AVM_THEME.colors.overlay;
    for (const layer of layers) {
      shadow.fillStyle(overlay, layer.alpha);
      shadow.fillRoundedRect(layer.x, layer.y, layer.width, layer.height, layer.radius);
    }
    shadow.setVisible(layers.length > 0);

    // 霓虹边缘：灯晕层（ADD：宽柔光 + 主发光 + 每颗灯的光晕）+ 灯芯层（普通混合：金色亮边 + 彩灯芯）。
    const geometry = attackButtonBorderGeometry(width, height, radius);
    const frame = attackButtonNeonFrame(geometry, phase, reduced);
    glow.clear();
    neon.clear();
    glow.lineStyle(frame.glowWidth * 2, frame.glowColor, frame.glowAlpha * 0.45 * opacity);
    glow.strokeRoundedRect(geometry.x, geometry.y, geometry.width, geometry.height, geometry.radius);
    glow.lineStyle(frame.glowWidth, frame.glowColor, frame.glowAlpha * opacity);
    glow.strokeRoundedRect(geometry.x, geometry.y, geometry.width, geometry.height, geometry.radius);
    for (const lamp of frame.lamps) {
      glow.fillStyle(lamp.color, lamp.glowAlpha * opacity);
      glow.fillCircle(lamp.x, lamp.y, lamp.glowRadius);
    }
    neon.lineStyle(frame.rimWidth, frame.rimColor, frame.rimAlpha * opacity);
    neon.strokeRoundedRect(geometry.x, geometry.y, geometry.width, geometry.height, geometry.radius);
    for (const lamp of frame.lamps) {
      neon.fillStyle(lamp.color, lamp.alpha * opacity);
      neon.fillCircle(lamp.x, lamp.y, lamp.radius);
    }
    glow.setVisible(true);
    neon.setVisible(true);
    lampCount = frame.lamps.length;
    publish(true, reduced);
  };

  const onUpdate = (): void => {
    if (!active) return;
    const now = scene.time.now;
    const reduced = resolveReducedMotion();
    phase = attackButtonFlowPhase(now - enteredAt, reduced);
    draw(now);
  };

  const apply = (next: AttackFeedbackState): void => {
    const want = next === 'backstab';
    if (want === active) {
      if (active) draw(scene.time.now);
      else publish(false, resolveReducedMotion());
      return;
    }
    active = want;
    if (active) {
      enteredAt = scene.time.now;
      phase = 0;
      lastDrawKey = '';
      draw(enteredAt);
    } else {
      lastDrawKey = '';
      shadow.clear();
      glow.clear();
      neon.clear();
      shadow.setVisible(false);
      glow.setVisible(false);
      neon.setVisible(false);
      lampCount = 0;
      phase = 0;
      publish(false, resolveReducedMotion());
    }
  };

  // ref 变化时切换；初始值也会立即 apply 一次（按钮从对话/菜单分支重建回来时恢复当前态）。
  bindValue(button, () => state.value, (value) => apply(value));

  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  button.once(Phaser.GameObjects.Events.DESTROY, () => {
    active = false;
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  });
}
