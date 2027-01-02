import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EXPLORE_ALERT_ATTACK_TOP_RESERVE,
  EXPLORE_ALERT_BAR,
  EXPLORE_ALERT_DEPTHS,
  EXPLORE_ALERT_STAGE_COLORS,
  EXPLORE_ALERT_WARNING_TEXT,
  exploreAlertBarAlpha,
  exploreAlertBarColor,
  exploreAlertBarHeight,
  exploreAlertBarLayout,
  exploreAlertBarPulse,
} from '../src/ui/explore-alert-bar-plan';
import { ASSIST_COLORS } from '../src/theme/assist-colors';
import { exposureStage } from '../src/map/core/exposure';
import { LAYERS, SCREEN_LAYERS } from '../src/render/layers';

const read = (path: string): string => readFileSync(path, 'utf8');
const kitchen = `${read('src/scenes/ch01-kitchen-scene.ts')}\n${read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ')}\n${read('src/explore/explore-scene.ts')}`;
const cining = `${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`;
const bar = read('src/ui/explore-alert-bar.ts');
const plan = read('src/ui/explore-alert-bar-plan.ts');

describe('探索警觉条公共组件 · 几何/分档/配色/呼吸（纯函数）', () => {
  it('统一几何：顶部居中、196 起、40 高胶囊、眼睛 26、条 232×10', () => {
    expect(EXPLORE_ALERT_BAR).toEqual({
      plateTop: 196, plateHeight: 40, padLeft: 14, padRight: 16,
      eyeSize: 26, eyeGap: 10, barWidth: 232, barHeight: 10,
    });
    expect(EXPLORE_ALERT_ATTACK_TOP_RESERVE).toBe(196 + 40 + 22);
    const calm = exploreAlertBarLayout({
      designWidth: 720, safeTop: 0, stage: 'calm', colorAssist: false,
      showWarning: false, warningWidth: 0,
    });
    expect(calm.plateWidth).toBe(14 + 26 + 10 + 232 + 16);
    expect(calm.plateX).toBe(720 / 2 - 298 / 2);
    expect(calm.plateTop).toBe(196);
    expect(calm.plateHeight).toBe(40);
    expect(calm.barX).toBe(calm.plateX + 14 + 26 + 10);
    expect(calm.barY).toBe(196 + (40 - 10) / 2);
    expect(calm.eyeX).toBe(calm.plateX + 14 + 13);
    expect(calm.eyeY).toBe(196 + 20);
  });

  it('安全区只整体下移；分档条高 calm 10 / 中高档 16 / 辅助色恒 20', () => {
    const shifted = exploreAlertBarLayout({
      designWidth: 720, safeTop: 48, stage: 'calm', colorAssist: false,
      showWarning: false, warningWidth: 0,
    });
    expect(shifted.plateTop).toBe(196 + 48);
    expect(shifted.barY).toBe(shifted.plateTop + 15);
    expect(exploreAlertBarHeight('calm', false)).toBe(10);
    expect(exploreAlertBarHeight('nervous', false)).toBe(16);
    expect(exploreAlertBarHeight('alert', false)).toBe(16);
    expect(exploreAlertBarHeight('critical', false)).toBe(16);
    for (const stage of ['calm', 'nervous', 'alert', 'critical'] as const) {
      expect(exploreAlertBarHeight(stage, true)).toBe(20);
    }
  });

  it('四档颜色与辅助色：青 / 黄 / 橙 / 红，辅助色换 ASSIST_COLORS', () => {
    expect(EXPLORE_ALERT_STAGE_COLORS).toEqual({
      calm: 0x9be7c8, nervous: 0xffd166, alert: 0xff9d4d, critical: 0xff5a4a,
    });
    expect(exploreAlertBarColor('calm', false)).toBe(0x9be7c8);
    expect(exploreAlertBarColor('nervous', false)).toBe(0xffd166);
    expect(exploreAlertBarColor('alert', false)).toBe(0xff9d4d);
    expect(exploreAlertBarColor('critical', false)).toBe(0xff5a4a);
    for (const stage of ['calm', 'nervous', 'alert', 'critical'] as const) {
      expect(exploreAlertBarColor(stage, true)).toBe(ASSIST_COLORS[stage]);
    }
    // 分档只由 exposure.ts 的四档真值给出。
    expect([24, 25, 55, 80].map(value => exposureStage({ value, unseenMs: 0 })))
      .toEqual(['calm', 'nervous', 'alert', 'critical']);
  });

  it('危急呼吸：仅在普通模式 critical 且非 reduced 时变化；辅助色/减弱冻结为 1', () => {
    expect(exploreAlertBarPulse(100, 'critical', false, false))
      .not.toBe(exploreAlertBarPulse(520, 'critical', false, false));
    for (const time of [0, 100, 520, 999]) {
      expect(exploreAlertBarPulse(time, 'calm', false, false)).toBe(1);
      expect(exploreAlertBarPulse(time, 'nervous', false, false)).toBe(1);
      expect(exploreAlertBarPulse(time, 'alert', false, false)).toBe(1);
      expect(exploreAlertBarPulse(time, 'critical', true, false)).toBe(1);
      expect(exploreAlertBarPulse(time, 'critical', false, true)).toBe(1);
      const pulse = exploreAlertBarPulse(time, 'critical', false, false);
      expect(pulse).toBeGreaterThanOrEqual(0.55);
      expect(pulse).toBeLessThanOrEqual(1);
    }
    expect(exploreAlertBarAlpha(0, 1)).toBe(0.78);
    expect(exploreAlertBarAlpha(0, 0.55)).toBe(0.78);
    expect(exploreAlertBarAlpha(0.6, 1)).toBeCloseTo(1, 8);
    expect(exploreAlertBarAlpha(0.6, 0.55)).toBeCloseTo(0.65 + 0.35 * 0.55, 8);
  });

  it('危急文案「即将被梦域驱逐」加宽胶囊（文案宽 + 18），两地图文案唯一', () => {
    expect(EXPLORE_ALERT_WARNING_TEXT).toBe('即将被梦域驱逐');
    const layout = exploreAlertBarLayout({
      designWidth: 720, safeTop: 0, stage: 'critical', colorAssist: false,
      showWarning: true, warningWidth: 154,
    });
    expect(layout.extra).toBe(172);
    expect(layout.plateWidth).toBe(298 + 172);
    expect(layout.plateX).toBe(720 / 2 - (298 + 172) / 2);
    expect(layout.warningX).toBe(layout.barX + 232 + 172 / 2);
    expect(layout.warningY).toBe(196 + 20);
    expect(plan).toContain("export const EXPLORE_ALERT_WARNING_TEXT = '即将被梦域驱逐';");
  });
});

describe('探索警觉条公共组件 · 两地图共用同一组件（源码级）', () => {
  it('御膳房与慈宁宫都 new ExploreAlertBar 并每帧传同一套状态', () => {
    for (const scene of [kitchen, cining]) {
      expect(scene).toContain("import { ExploreAlertBar");
      expect(scene).toContain('new ExploreAlertBar(this, { reduced: () => this.reduced })');
      expect(scene).toMatch(/(this\.)?bar\.sync\(\{/);
      expect(scene).toContain('safeTop: this.mvvm.root.safeAreaInsets.top');
      expect(scene).toContain('stage,');
      expect(scene).toContain("(stage === 'alert' || stage === 'critical')");
    }
    expect(kitchen).toContain("warning: explore && stage === 'critical'");
    expect(cining).toContain("warning: visible && stage === 'critical'");
    // 旧的两套自绘实现/常量不再残留。
    for (const scene of [kitchen, cining]) {
      expect(scene).not.toContain('ALERT_PLATE_TOP');
      expect(scene).not.toContain('ALERT_BAR_WIDTH');
      expect(scene).not.toContain('exposureBarKey');
    }
    expect(cining).not.toContain('syncExposureBar(): void {\n    const g = this.exposureBar');
  });

  it('公共组件统一眼睛/屏幕层/底衬令牌/辅助色纹理/危急提示，不 import 场景', () => {
    expect(bar).toContain('CH01_KITCHEN_ASSET_KEYS.ui.eye');
    expect(bar).toContain('setDisplaySize(EXPLORE_ALERT_BAR.eyeSize, EXPLORE_ALERT_BAR.eyeSize)');
    expect(bar).toContain('EXPLORE_ALERT_DEPTHS');
    expect(plan).toContain('SCREEN_LAYERS.stamp');
    expect(plan).toContain('LAYERS.cinematic - 10');
    expect(bar).toContain('.setScrollFactor(0)');
    expect(bar).toContain('AVM_THEME.colors.surface');
    expect(bar).toContain('AVM_THEME.colors.border');
    expect(bar).toContain('AVM_THEME.colors.surfaceHover');
    expect(bar).toContain('AVM_THEME.colors.textMuted');
    expect(bar).not.toContain("from '../scenes/");
    // 辅助色斜纹/交叉网纹 + 亮白描边。
    expect(bar).toContain('const pitch = stage === \'nervous\' ? 30 : 16;');
    expect(bar).toContain("if (stage === 'critical') graphics.lineBetween(x + dx, y + 2, x + dx + 10, y + height - 2);");
    expect(bar).toContain('for (const mark of [0.55, 0.8])');
    expect(bar).toContain('EXPLORE_ALERT_WARNING_TEXT');
    expect(bar).toContain('resolveReducedMotion');
    expect(bar).toContain('settings.colorAssist');
  });

  it('分层 depth 护栏：胶囊底 plate 在眼睛 eye 之下、警示文案最上，轨道有清晰细描边', () => {
    expect(EXPLORE_ALERT_DEPTHS.border).toBe(LAYERS.cinematic - 10);
    expect(EXPLORE_ALERT_DEPTHS.plate).toBe(SCREEN_LAYERS.stamp);
    expect(EXPLORE_ALERT_DEPTHS.plate).toBeLessThan(EXPLORE_ALERT_DEPTHS.eye);
    expect(EXPLORE_ALERT_DEPTHS.eye).toBeLessThan(EXPLORE_ALERT_DEPTHS.warning);
    // 不撞相邻屏幕层 cut（相邻间隔 ≥10）。
    expect(SCREEN_LAYERS.cut - SCREEN_LAYERS.stamp).toBeGreaterThanOrEqual(10);
    expect(EXPLORE_ALERT_DEPTHS.warning).toBeLessThan(SCREEN_LAYERS.cut);
    expect(EXPLORE_ALERT_DEPTHS.border).toBeLessThan(EXPLORE_ALERT_DEPTHS.plate);

    expect(bar).toContain('.setDepth(EXPLORE_ALERT_DEPTHS.border)');
    expect(bar).toContain('.setDepth(EXPLORE_ALERT_DEPTHS.plate)');
    expect(bar).toContain('.setDepth(EXPLORE_ALERT_DEPTHS.eye)');
    expect(bar).toContain('depth: EXPLORE_ALERT_DEPTHS.warning');
    // 非辅助色模式也给轨道画外框描边，避免 0 警觉只剩深色胶囊与低对比填充。
    expect(bar).toContain('graphics.strokeRoundedRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5, 5)');
    expect(bar).toContain('exploreAlertBarAlpha(ratio, pulse)');
    expect(plan).toContain('return ratio > 0.01 ? 0.65 + 0.35 * pulse : 0.78;');
  });

  it('隐藏规则由场景按各自口径传入：御膳房覆盖对话/卡面/地图/菜单/教学/转场/战斗；慈宁宫 hardPaused/busy', () => {
    const draw = kitchen.slice(kitchen.indexOf('private drawAlertMeter(): void {'), kitchen.indexOf('private updateHeartbeat('));
    for (const gate of [
      '!this.ended', "this.phase !== 'failed'", '!this.cardVisible', '!this.dialogue',
      '!this.warping', '!this.encountering', '!this.strikePlaying', '!this.mapOpen',
      '!this.menuModal?.open', '!this.questPanel?.open', '!this.tutorial?.active',
      '!this.timedResponse.isOpen()',
    ]) {
      expect(draw).toContain(gate);
    }
    const sync = cining.slice(cining.indexOf('  protected syncExposureBar(): void {'), cining.indexOf('  // ------------------------------------------------------------------ 任务追踪'));
    expect(sync).toContain('this.hardPaused()');
    // 2027-01-03 养心殿审查 F2：收起判定必须走 worldBusy（DataMapScene 里含 stageLocked /
    // departing / retryBattle），不能只认 enemies.busy，否则过场锁台/对白期间警觉条会亮在屏幕上。
    expect(sync).toContain('this.hardPaused() || this.worldBusy');
    expect(sync).not.toContain('enemies?.busy === true');
    expect(sync).toContain('const unrecognized = enemies?.disguiseId != null || enemies?.attackHidden === true;');
    expect(sync).toContain('const visible = this.ready && !!enemies && !blocked && !unrecognized;');
    expect(cining).toContain('this.alertBar?.hide();');
    expect(kitchen).toContain('this.alertBar?.hide();');
    // 对话分支提前 return（不走末尾 syncMarkersAndBar），必须自己收敛一次警觉条显隐。
    const update = read('src/explore/explore-scene.ts').slice(
      read('src/explore/explore-scene.ts').indexOf('if (this.dialogue) {\n      this.updateGuideDialogue('),
      read('src/explore/explore-scene.ts').indexOf('// pendingBattle 必须在 hardPaused() 早退**之前**消费'),
    );
    expect(update).toContain('this.syncExposureBar();');
  });

  it('慈宁宫资源闭包包含眼睛图标（ch01.kitchen），无需新增资源', () => {
    const modules = read('src/app/modules.ts');
    const ciningModule = modules.slice(modules.indexOf('  ch01Cining: {'), modules.indexOf('  battleCh01: {'));
    expect(ciningModule).toContain("'ch01.kitchen'");
    const bundles = read('src/assets/bundles.ts');
    expect(bundles).toContain("key: 'img.ui.ch01.kitchen.eye'");
    const keys = read('src/assets/keys.ts');
    expect(keys).toContain("eye: 'img.ui.ch01.kitchen.eye'");
  });

  it('徽标顶部避让两地图同一常量（258 口径: 196+40+22=258）', () => {
    expect(EXPLORE_ALERT_ATTACK_TOP_RESERVE).toBe(258);
    expect(kitchen).toContain('topReserve: () => this.mvvm.root.safeAreaInsets.top + EXPLORE_ALERT_ATTACK_TOP_RESERVE,');
    const enemies = read('src/explore/features/enemies/field-enemies.ts');
    expect(enemies).toContain('const ATTACK_BADGE_TOP_RESERVE = EXPLORE_ALERT_ATTACK_TOP_RESERVE;');
    expect(enemies).toContain('topReserve: () => (this.ctx.safeAreaTop?.() ?? 0) + ATTACK_BADGE_TOP_RESERVE,');
  });
});
