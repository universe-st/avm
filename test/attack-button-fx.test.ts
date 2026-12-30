import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ATTACK_NEON_COLORS } from '../src/theme/attack-neon-colors';
import {
  ATTACK_BUTTON_INTRO_MS,
  ATTACK_BUTTON_NEON_FLOW_MS,
  ATTACK_BUTTON_SHADOW_LAYERS,
  attackButtonBorderGeometry,
  attackButtonBorderPointAt,
  attackButtonFlowPhase,
  attackButtonIntroOpacity,
  attackButtonNeonFrame,
  attackButtonNeonLampCount,
  attackButtonNeonLamps,
  attackButtonShadowLayers,
} from '../src/ui/attack-button-plan';

/**
 * 2026-12-20「攻击键变偷袭」提示护栏：
 * 1. 纯函数：圆角矩形周界取点 / 等弧长彩灯 / 相位流转 / reduced 静态 / 阴影多层 / 入场淡入；
 * 2. 源码护栏：两套 HUD 共用同一个装饰层，两场景共用同一个提示音入口（不允许再出现第三套私有实现）。
 */

const read = (path: string): string => readFileSync(path, 'utf8');
const code = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const KITCHEN_HUD = code(read('src/ui/ch01-kitchen-hud.ts'));
const EXPLORE_HUD = code(read('src/ui/explore-hud.ts'));
const KITCHEN_SCENE = code(
  `${read('src/scenes/ch01-kitchen-scene.ts')}\n${read('src/explore/features/kitchen/kitchen-core.ts')}\n${read('src/explore/explore-scene.ts')}`,
).replace(/\bprotected /g, 'private ');
const CINING_SCENE = code(`${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`);
const FX = code(read('src/ui/attack-button-fx.ts'));
const PLAN = code(read('src/ui/attack-button-plan.ts'));
const OPPORTUNITY = code(read('src/ui/attack-opportunity.ts'));
const AUDIO_DIRECTOR = code(read('src/audio/audio-director.ts'));

describe('攻击键 · 可偷袭视觉纯参数', () => {
  const W = 258;
  const H = 104;
  const R = 3;
  const geometry = attackButtonBorderGeometry(W, H, R);

  it('灯带内缩后按圆角矩形周长排布，尺寸变化跟着算', () => {
    expect(geometry.x).toBe(2.5);
    expect(geometry.y).toBe(2.5);
    expect(geometry.width).toBe(253);
    expect(geometry.height).toBe(99);
    expect(geometry.radius).toBeCloseTo(0.5, 6);
    expect(geometry.perimeter).toBeCloseTo(2 * (252 + 98) + 2 * Math.PI * 0.5, 6);
    // 换视觉尺寸（扇形 / 弧形 / 半环键是 150×128、168×168）也能自洽。
    for (const [w, h] of [[258, 104], [150, 128], [168, 168], [232, 88]] as const) {
      const g = attackButtonBorderGeometry(w, h, 3);
      const count = attackButtonNeonLampCount(g.perimeter);
      expect(count).toBeGreaterThanOrEqual(8);
      const lamps = attackButtonNeonLamps(g);
      expect(lamps).toHaveLength(count);
      // 所有灯点都落在按钮内部（含 2.5px 内缩边），不会跑出按钮画到邻键上。
      for (const lamp of lamps) {
        expect(lamp.x).toBeGreaterThanOrEqual(2.5 - 1e-6);
        expect(lamp.x).toBeLessThanOrEqual(w - 2.5 + 1e-6);
        expect(lamp.y).toBeGreaterThanOrEqual(2.5 - 1e-6);
        expect(lamp.y).toBeLessThanOrEqual(h - 2.5 + 1e-6);
      }
    }
    // 非法/零尺寸不崩、无彩灯。
    expect(attackButtonNeonLampCount(0)).toBe(0);
    expect(attackButtonNeonLamps(attackButtonBorderGeometry(0, 0, 0))).toEqual([]);
    expect(attackButtonBorderPointAt(attackButtonBorderGeometry(0, 0, 0), 10)).toEqual({ x: 2.5, y: 2.5 });
  });

  it('彩灯等弧长排布：t 均匀、同 t 取点与周界取点一致，角点落在圆角上', () => {
    const lamps = attackButtonNeonLamps(geometry);
    expect(lamps.length).toBeGreaterThan(30);
    lamps.forEach((lamp, i) => {
      expect(lamp.t).toBeCloseTo((i + 0.5) / lamps.length, 12);
      const back = attackButtonBorderPointAt(geometry, lamp.t * geometry.perimeter);
      expect(back.x).toBeCloseTo(lamp.x, 9);
      expect(back.y).toBeCloseTo(lamp.y, 9);
    });
    // 右上角的 45° 点：圆心 (x+w-r, y+r)，半径 r。
    const cornerS = (geometry.width - 2 * geometry.radius) + (Math.PI * geometry.radius) / 4;
    const corner = attackButtonBorderPointAt(geometry, cornerS);
    const cx = geometry.x + geometry.width - geometry.radius;
    const cy = geometry.y + geometry.radius;
    expect(Math.hypot(corner.x - cx, corner.y - cy)).toBeCloseTo(geometry.radius, 6);
    // 周长回绕：s=perimeter 与 s=0 同一点。
    expect(attackButtonBorderPointAt(geometry, geometry.perimeter)).toEqual(
      attackButtonBorderPointAt(geometry, 0),
    );
  });

  it('流光相位推进：颜色与最亮灯位沿边走，一圈后回到原样', () => {
    const a = attackButtonNeonFrame(geometry, 0, false);
    const b = attackButtonNeonFrame(geometry, 0.25, false);
    const again = attackButtonNeonFrame(geometry, 1, false);
    expect(a.lamps.length).toBeGreaterThanOrEqual(8);
    expect(b.lamps).toHaveLength(a.lamps.length);
    expect(again).toEqual(a);
    // 颜色会随相位轮流（彩灯在流）。
    expect(a.glowColor).not.toBe(b.glowColor);
    expect(a.lamps.some((lamp, i) => lamp.color !== b.lamps[i]!.color)).toBe(true);
    // 亮度波峰从一处移到另一处（最亮灯位沿周向移动约四分之一圈）。
    const brightest = (frame: typeof a): number => {
      let best = 0;
      frame.lamps.forEach((lamp, i) => {
        if (lamp.alpha > frame.lamps[best]!.alpha + 1e-12) best = i;
      });
      return best;
    };
    const N = a.lamps.length;
    const d = Math.abs(brightest(a) - brightest(b));
    const circular = Math.min(d, N - d);
    expect(circular).toBeGreaterThanOrEqual(Math.floor(N / 8));
    // alpha / 颜色都合法（取色只来自主题色带）。
    for (const frame of [a, b]) {
      for (const lamp of frame.lamps) {
        expect(lamp.alpha).toBeGreaterThan(0);
        expect(lamp.alpha).toBeLessThanOrEqual(1);
        expect(ATTACK_NEON_COLORS).toContain(lamp.color);
        expect(lamp.glowAlpha).toBeLessThanOrEqual(1);
      }
    }
    expect(ATTACK_NEON_COLORS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ATTACK_NEON_COLORS).size).toBe(ATTACK_NEON_COLORS.length);
  });

  it('减弱动效：相位冻结为静态多色彩灯，所有灯亮度一致、不随 phase 变', () => {
    const r1 = attackButtonNeonFrame(geometry, 0.1, true);
    const r2 = attackButtonNeonFrame(geometry, 0.85, true);
    expect(r1).toEqual(r2);
    expect(new Set(r1.lamps.map((lamp) => lamp.alpha)).size).toBe(1);
    expect(new Set(r1.lamps.map((lamp) => lamp.glowAlpha)).size).toBe(1);
    expect(new Set(r1.lamps.map((lamp) => lamp.color)).size).toBeGreaterThanOrEqual(4);
    expect(attackButtonFlowPhase(1234, true)).toBe(0);
    expect(attackButtonIntroOpacity(0, true)).toBe(1);
  });

  it('阴影：多层柔边 + 紧贴下沿深影；随 opacity 淡入，reduced 立即到位', () => {
    const layers = attackButtonShadowLayers(W, H, R, 1);
    expect(layers).toHaveLength(ATTACK_BUTTON_SHADOW_LAYERS + 1);
    expect(layers.every((l) => l.alpha > 0 && l.width >= W && l.height >= H)).toBe(true);
    // 每条阴影都盖住按钮下沿之外的一圈（y > 0 且底边低于按钮底边 9px 以上），不会越过按钮上方。
    expect(layers.every((l) => l.y > 0 && l.y + l.height >= H + 9)).toBe(true);
    expect(layers.filter((l) => l.x < 0).length).toBe(ATTACK_BUTTON_SHADOW_LAYERS);
    expect(Math.max(...layers.map((l) => l.width))).toBeGreaterThan(W + 30);
    expect(attackButtonShadowLayers(W, H, R, 0)).toEqual([]);
    const half = attackButtonShadowLayers(W, H, R, 0.5);
    expect(half[0]!.alpha).toBeCloseTo(layers[0]!.alpha / 2, 9);
    expect(attackButtonShadowLayers(0, H, R, 1)).toEqual([]);
    // 入场淡入：0 → 1（smoothstep），到时长后保持 1。
    expect(attackButtonIntroOpacity(0, false)).toBe(0);
    expect(attackButtonIntroOpacity(ATTACK_BUTTON_INTRO_MS / 2, false)).toBeCloseTo(0.5, 6);
    expect(attackButtonIntroOpacity(ATTACK_BUTTON_INTRO_MS, false)).toBe(1);
    expect(attackButtonIntroOpacity(9999, false)).toBe(1);
    // 流光周期：半周期走到 0.5，整周期回 0。
    expect(attackButtonFlowPhase(0, false)).toBe(0);
    expect(attackButtonFlowPhase(ATTACK_BUTTON_NEON_FLOW_MS / 2, false)).toBeCloseTo(0.5, 9);
    expect(attackButtonFlowPhase(ATTACK_BUTTON_NEON_FLOW_MS, false)).toBeCloseTo(0, 9);
  });
});

describe('攻击键 · 公共接线护栏（两套 HUD / 两个场景同一份实现）', () => {
  it('两套 HUD 都调用同一个 decorateAttackButton，不在各自文件里私画阴影/彩灯', () => {
    for (const hud of [KITCHEN_HUD, EXPLORE_HUD]) {
      expect(hud).toContain("import { decorateAttackButton } from './attack-button-fx';");
      expect(hud).toContain('decorateAttackButton(button, readState);');
      expect(hud).not.toContain('attackButtonNeonFrame(');
      expect(hud).not.toContain('attackButtonShadowLayers(');
      expect(hud).not.toContain('createLinearGradient');
      expect(hud).not.toContain('attack-fx-');
    }
  });

  it('装饰层：阴影在 body 之下、霓虹在最上且 ADD 混合；只读 appliedRect，监听销毁清理', () => {
    expect(FX).toContain('new Phaser.GameObjects.Graphics(scene)');
    expect(FX).toContain('button.addAt(shadow, 0);');
    expect(FX).toContain('button.add(glow);');
    expect(FX).toContain('button.add(neon);');
    expect(FX).toContain('glow.setBlendMode(Phaser.BlendModes.ADD);');
    expect(FX).toContain('glow.setName(ATTACK_FX_GLOW_NAME)');
    expect(FX).toContain('neon.setName(ATTACK_FX_NEON_NAME)');
    // 灯晕走 ADD，亮边/灯芯走普通混合：浅色宫苑背景上颜色不被加到发白。
    expect(FX).not.toContain('neon.setBlendMode');
    expect(FX).toContain('const rect = button.appliedRect;');
    expect(FX).toContain('attackButtonShadowLayers(width, height, radius, opacity)');
    expect(FX).toContain('attackButtonNeonFrame(geometry, phase, reduced)');
    expect(FX).toContain('resolveReducedMotion()');
    expect(FX).toContain('attackButtonFlowPhase(now - enteredAt, reduced)');
    expect(FX).toContain('button.once(Phaser.GameObjects.Events.DESTROY');
    expect(FX).toContain('scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate)');
    // 只按状态切换；不另判背袭/距离，不读 window。
    expect(FX).not.toContain('resolveEngagement');
    expect(FX).not.toContain('window.innerWidth');
    expect(FX).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(FX).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/);
    expect(PLAN).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(PLAN).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/);
    // 色值只存在主题色带文件里。
    const palette = read('src/theme/attack-neon-colors.ts');
    for (const value of ATTACK_NEON_COLORS) {
      expect(palette).toContain('0x' + value.toString(16).padStart(6, '0'));
    }
  });

  it('两场景都走 AttackOpportunityCue.sync：御膳房旧私有文字判定已收口，慈宁宫不再缺提示音', () => {
    expect(KITCHEN_SCENE).toContain("import { AttackOpportunityCue } from '../ui/attack-opportunity';");
    expect(CINING_SCENE).toContain("import { AttackOpportunityCue } from '../ui/attack-opportunity';");
    expect(KITCHEN_SCENE).toContain('private readonly backstabCue = new AttackOpportunityCue();');
    expect(CINING_SCENE).toContain('protected readonly backstabCue = new AttackOpportunityCue();');
    expect(KITCHEN_SCENE).toContain('this.backstabCue.sync(ready, this.attackState.value);');
    expect(CINING_SCENE).toContain('this.backstabCue.sync(hudReady, this.attackState.value);');
    expect(KITCHEN_SCENE).not.toContain('backstabCue.update(');
    expect(KITCHEN_SCENE).not.toContain('audioDirector.playOpportunity()');
    expect(CINING_SCENE).not.toContain('audioDirector.playOpportunity()');
    expect(KITCHEN_SCENE).toContain('this.backstabCue.reset()');
    expect(CINING_SCENE).toContain('this.backstabCue.reset()');
    // 全仓只有公共提示件调用 playOpportunity()。
    const srcFiles = [
      'src/ui/attack-opportunity.ts',
      'src/scenes/ch01-kitchen-scene.ts',
      'src/scenes/ch01-cining-scene.ts',
      'src/world/cining-enemies.ts',
      'src/scenes/ch01-dorm-scene.ts',
    ];
    for (const file of srcFiles) {
      const source = read(file);
      if (file === 'src/ui/attack-opportunity.ts') expect(source).toContain('audioDirector.playOpportunity();');
      else expect(source).not.toContain('playOpportunity(');
    }
    expect(OPPORTUNITY).toContain("import { OpportunityCue } from '../app/feedback';");
    expect(OPPORTUNITY).toContain('this.cue.update(ready, state === \'backstab\')');
  });

  it('提示音有独立资源 key / core bundle / 文件，audio-director 不再复用点击音', () => {
    expect(read('src/assets/keys.ts')).toContain("export const UI_OPPORTUNITY_KEY = 'audio.sfx.opportunity';");
    const bundles = read('src/assets/bundles.ts');
    expect(bundles).toContain("key: 'audio.sfx.opportunity'");
    expect(bundles).toContain("url: 'assets/audio/sfx/ui_opportunity.mp3'");
    expect(AUDIO_DIRECTOR).toContain('this.playSfxAt(UI_OPPORTUNITY_KEY, { volume: 0.82 })');
    const mp3 = 'public/assets/audio/sfx/ui_opportunity.mp3';
    expect(existsSync(mp3)).toBe(true);
    expect(statSync(mp3).size).toBeGreaterThan(2000);
    expect(existsSync('tools/make-opportunity-sfx.py')).toBe(true);
  });
});
