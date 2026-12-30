import type Phaser from 'phaser';
import { CH01_KITCHEN_ASSET_KEYS } from '../assets/keys';
import { resolveReducedMotion, settings } from '../app/settings';
import { getViewportPlan } from '../app/viewport';
import type { ExposureStage } from '../map/core/exposure';
import { AVM_THEME } from '../theme/theme';
import { makeSceneText } from './cinematic';
import {
  EXPLORE_ALERT_DEPTHS,
  EXPLORE_ALERT_BAR,
  EXPLORE_ALERT_WARNING_TEXT,
  exploreAlertBarAlpha,
  exploreAlertBarColor,
  exploreAlertBarLayout,
  exploreAlertBarPulse,
  type ExploreAlertBarLayout,
} from './explore-alert-bar-plan';

export {
  EXPLORE_ALERT_ATTACK_TOP_RESERVE,
  EXPLORE_ALERT_BAR,
  EXPLORE_ALERT_DEPTHS,
  EXPLORE_ALERT_STAGE_COLORS,
  EXPLORE_ALERT_WARNING_TEXT,
  exploreAlertBarAlpha,
  exploreAlertBarColor,
  exploreAlertBarExtraWidth,
  exploreAlertBarHeight,
  exploreAlertBarLayout,
  exploreAlertBarPulse,
  type ExploreAlertBarLayout,
  type ExploreAlertBarLayoutInput,
} from './explore-alert-bar-plan';

/**
 * 探索地图共用的顶部警觉条（2026-12-28 邮件 uid=286）。
 *
 * 几何/分档/配色/呼吸的纯函数在 `explore-alert-bar-plan.ts`（无 Phaser 依赖，单测直接 import）；
 * 本文件只做 Phaser 对象创建与绘制。御膳房此前的美化版胶囊样式是唯一标准，慈宁宫同一组件：
 * 屏幕层、顶部居中、安全区 + 196、40 高胶囊（surface + border）、26×26 眼睛
 * （`CH01_KITCHEN_ASSET_KEYS.ui.eye`，慈宁宫资源闭包已含 `ch01.kitchen`）、232×10 轨道、
 * 55%/80% 刻度、四档颜色、危急呼吸、colorAssist 斜纹/网纹 + 20 高、危急「即将被梦域驱逐」+ 光带。
 *
 * 以后新增探索地图只 `new ExploreAlertBar(this)` + 每帧 `sync({ value, stage, safeTop, visible,
 * warning, border })`，不要在场景里另写一套几何/颜色/显隐。场景负责算 `visible`；组件不 import 场景。
 */
export interface ExploreAlertBarState {
  /** 地图警觉度 0..100。 */
  readonly value: number;
  readonly stage: ExposureStage;
  /** 顶部安全区（设计 px，来自场景的 `mvvm.root.safeAreaInsets.top`）。 */
  readonly safeTop: number;
  /** 场景口径的显隐（对话/菜单/地图/教学/转场/战斗/驱逐演出等由场景算好）。 */
  readonly visible: boolean;
  /** 危急档：显示「即将被梦域驱逐」并启用危急呼吸/光带。 */
  readonly warning: boolean;
  /** 高档/危急档两侧光带（探索幕才开）。 */
  readonly border: boolean;
}

export interface ExploreAlertBarDebug {
  readonly visible: boolean;
  readonly stage: ExposureStage;
  readonly value: number;
  readonly warning: boolean;
  readonly border: boolean;
  readonly plate: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null;
  readonly bar: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } | null;
  readonly eye: { readonly x: number; readonly y: number; readonly size: number } | null;
}

/** Phaser 侧实现：创建并持有胶囊底衬 Graphics、眼睛 Image、危急文案、两侧光带。 */
export class ExploreAlertBar {
  private readonly borderGfx: Phaser.GameObjects.Graphics;
  private readonly eye: Phaser.GameObjects.Image;
  private readonly warningText: Phaser.GameObjects.Text;
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly reducedOverride?: () => boolean;
  private key = '';
  private lastVisible = false;
  private lastStage: ExposureStage = 'calm';
  private lastValue = 0;
  private lastWarning = false;
  private lastBorder = false;
  private lastLayout: ExploreAlertBarLayout | null = null;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    options?: { readonly reduced?: () => boolean },
  ) {
    this.reducedOverride = options?.reduced;
    // 显式分层：border（`LAYERS.cinematic - 10`）→ 胶囊底 plate（`SCREEN_LAYERS.stamp`）
    // → 眼睛 eye（`SCREEN_LAYERS.stamp + 1`）→ 警示文案（`SCREEN_LAYERS.stamp + 2`）。
    // 之前 eye 与 graphics 同为 stamp 且 graphics 后创建，0.88 不透明胶囊底把眼睛盖住成黑空壳。
    // 屏幕层：压在驱逐黑幕（letterbox - 10）之上，否则「满格」那一拍看不见。相机转场时必须由场景拉起。
    this.borderGfx = scene.add
      .graphics()
      .setDepth(EXPLORE_ALERT_DEPTHS.border)
      .setScrollFactor(0)
      .setVisible(false);
    this.eye = scene.add
      .image(0, 0, CH01_KITCHEN_ASSET_KEYS.ui.eye)
      .setDisplaySize(EXPLORE_ALERT_BAR.eyeSize, EXPLORE_ALERT_BAR.eyeSize)
      .setScrollFactor(0)
      .setDepth(EXPLORE_ALERT_DEPTHS.eye)
      .setVisible(false);
    this.warningText = makeSceneText(scene, 0, 0, EXPLORE_ALERT_WARNING_TEXT, {
      size: 22,
      color: AVM_THEME.colors.text,
      depth: EXPLORE_ALERT_DEPTHS.warning,
    })
      .setScrollFactor(0)
      .setVisible(false);
    this.graphics = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(EXPLORE_ALERT_DEPTHS.plate)
      .setVisible(false);
  }

  private get reduced(): boolean {
    return this.reducedOverride?.() ?? resolveReducedMotion();
  }

  /** 当前是否真的画在屏幕上（追兵提示等复用同一判定）。 */
  get visible(): boolean {
    return !this.destroyed && this.lastVisible;
  }

  /** 场景转场（相机旋转）时立刻收掉全部屏幕层；下一帧 sync 会按 visible 重新收敛。 */
  hide(): void {
    if (this.destroyed) return;
    this.lastVisible = false;
    this.lastWarning = false;
    this.lastBorder = false;
    this.key = 'hidden';
    this.borderGfx.clear();
    this.borderGfx.setVisible(false);
    this.warningText.setVisible(false);
    this.graphics.setVisible(false);
    this.eye.setVisible(false);
  }

  /** 每帧/状态变化时调用；几何、分档、颜色、呼吸、辅助色与危急文案都在这里统一。 */
  sync(state: ExploreAlertBarState): void {
    if (this.destroyed) return;
    const graphics = this.graphics;
    this.lastStage = state.stage;
    this.lastValue = state.value;
    const time = this.scene.time.now;
    if (!state.visible) {
      this.lastVisible = false;
      this.lastWarning = false;
      this.lastBorder = false;
      if (this.key !== 'hidden') {
        this.key = 'hidden';
        this.borderGfx.clear();
        this.warningText.setVisible(false);
        graphics.setVisible(false);
        this.eye.setVisible(false);
      }
      return;
    }

    const plan = getViewportPlan();
    const assist = settings.colorAssist;
    const reduced = this.reduced;
    const stage = state.stage;
    const warn = state.warning;
    const borderOn = state.border;
    const layout = exploreAlertBarLayout({
      designWidth: plan.designWidth,
      safeTop: state.safeTop,
      stage,
      colorAssist: assist,
      showWarning: warn,
      warningWidth: this.warningText.width,
    });
    const ratio = Math.max(0, Math.min(1, state.value / 100));
    const pulseOn = !assist && stage === 'critical' && !reduced;
    const key = `${layout.plateTop}|${assist ? 1 : 0}|${stage}|${layout.barHeight}|${warn ? 1 : 0}|${layout.extra}|${ratio}|${borderOn ? 1 : 0}`;
    if (!pulseOn && !borderOn && graphics.visible && key === this.key) {
      this.lastVisible = true;
      this.lastWarning = warn;
      this.lastBorder = borderOn;
      this.lastLayout = layout;
      return;
    }
    this.key = key;
    this.lastVisible = true;
    this.lastWarning = warn;
    this.lastBorder = borderOn;
    this.lastLayout = layout;

    this.borderGfx.clear();
    this.warningText.setVisible(false);
    graphics.setVisible(true);
    this.eye.setVisible(true);
    const color = exploreAlertBarColor(stage, assist);
    const pulse = exploreAlertBarPulse(time, stage, assist, reduced);
    const { plateX, plateTop, plateWidth, plateHeight, barX: x, barY: y, barWidth: width, barHeight: height } = layout;

    graphics.clear();
    if (warn) this.warningText.setPosition(layout.warningX, layout.warningY).setVisible(true);
    if (borderOn) this.drawBorder(time, color, warn, assist, reduced);
    // 胶囊底衬：把警觉条和页眉隔开（颜色只取主题令牌）。
    graphics.fillStyle(AVM_THEME.colors.surface, 0.88);
    graphics.fillRoundedRect(plateX, plateTop, plateWidth, plateHeight, plateHeight / 2);
    graphics.lineStyle(1, AVM_THEME.colors.border, 0.9);
    graphics.strokeRoundedRect(
      plateX + 0.5,
      plateTop + 0.5,
      plateWidth - 1,
      plateHeight - 1,
      plateHeight / 2,
    );
    // 轨道 + 填充 + 两道档位刻度（55% / 80%）。
    graphics.fillStyle(AVM_THEME.colors.surfaceHover, 1);
    graphics.fillRoundedRect(x, y, width, height, 5);
    if (ratio > 0) {
      graphics.fillStyle(color, 0.92 * pulse);
      graphics.fillRoundedRect(x, y, Math.max(6, width * ratio), height, 5);
    }
    if (!assist) {
      // 普通模式轨道细描边：surfaceHover 轨道画在深色胶囊底上对比极低，0 警觉时像一条黑空壳。
      graphics.lineStyle(1.5, AVM_THEME.colors.border, 1);
      graphics.strokeRoundedRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5, 5);
    }
    if (assist) {
      // 警觉升高时斜纹加密，危急阶段改为交叉网纹，关闭亮度脉冲。
      const pitch = stage === 'nervous' ? 30 : 16;
      graphics.lineStyle(4, AVM_THEME.colors.background, 1);
      if (stage !== 'calm') {
        for (let dx = 6; dx + 12 < width * ratio; dx += pitch) {
          graphics.lineBetween(x + dx, y + height - 2, x + dx + 10, y + 2);
          if (stage === 'critical') graphics.lineBetween(x + dx, y + 2, x + dx + 10, y + height - 2);
        }
      }
      graphics.lineStyle(2, AVM_THEME.colors.text, 1);
      graphics.strokeRoundedRect(x, y, width, height, 5);
    }
    for (const mark of [0.55, 0.8]) {
      graphics.lineStyle(1.5, AVM_THEME.colors.textMuted, assist ? 0.7 : 0.85);
      graphics.lineBetween(x + width * mark, y - 2, x + width * mark, y + height + 2);
    }
    this.eye
      .setPosition(layout.eyeX, layout.eyeY)
      .setAlpha(exploreAlertBarAlpha(ratio, pulse))
      .setTint(stage === 'calm' ? 0xffffff : color);
  }

  private drawBorder(time: number, color: number, critical: boolean, assist: boolean, reduced: boolean): void {
    const g = this.borderGfx;
    const plan = getViewportPlan();
    g.setVisible(true);
    const pulse = reduced || assist ? 1 : 0.65 + 0.35 * Math.sin(time / (critical ? 155 : 255));
    for (const x of [6, plan.designWidth - 6]) {
      const center = plan.designHeight / 2;
      for (const side of [-1, 1]) {
        const y = center + side * 12;
        const end = y + side * (critical ? 112 : 72);
        g.lineStyle(18, color, 0.16 * pulse).lineBetween(x, y, x, end);
        g.lineStyle(5, color, 0.9 * pulse).lineBetween(x, y, x, end);
      }
    }
  }

  /** 验收只读快照（设计 px 坐标；两地图用同一函数即可逐项比对）。 */
  debug(): ExploreAlertBarDebug {
    const layout = this.lastLayout;
    return {
      visible: this.visible,
      stage: this.lastStage,
      value: this.lastValue,
      warning: this.lastWarning,
      border: this.lastBorder,
      plate: layout
        ? { x: layout.plateX, y: layout.plateTop, width: layout.plateWidth, height: layout.plateHeight }
        : null,
      bar: layout
        ? { x: layout.barX, y: layout.barY, width: layout.barWidth, height: layout.barHeight }
        : null,
      eye: layout
        ? { x: layout.eyeX, y: layout.eyeY, size: layout.eyeSize }
        : null,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.borderGfx.destroy();
    this.eye.destroy();
    this.warningText.destroy();
    this.graphics.destroy();
  }
}
