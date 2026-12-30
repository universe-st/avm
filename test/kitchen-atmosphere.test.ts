import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KITCHEN_ATMOSPHERE_DEPTH,
  KITCHEN_HEARTHS,
  KITCHEN_LANTERN,
  KITCHEN_MOTES,
  kitchenGlowPulse,
  kitchenMoteAt,
  kitchenMotePose,
  kitchenMoteSpecs,
} from '../src/world/kitchen-atmosphere-plan';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { LAYERS } from '../src/render/layers';

const source = readFileSync(new URL('../src/world/kitchen-atmosphere.ts', import.meta.url), 'utf8');
const planSource = readFileSync(new URL('../src/world/kitchen-atmosphere-plan.ts', import.meta.url), 'utf8');
const sceneSource = readFileSync(new URL('../src/scenes/ch01-kitchen-scene.ts', import.meta.url), 'utf8')
  + '\n' + readFileSync(new URL('../src/explore/features/kitchen/kitchen-core.ts', import.meta.url), 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable(');

describe('御膳房环境层：暗幕之下的暖光 / 提灯 / 浮尘（2026-12-24）', () => {
  it('所有环境层深度都在暗幕(fog)之下、角色(characters)之下：不会向未探索区漏光', () => {
    expect(KITCHEN_ATMOSPHERE_DEPTH.hearth).toBe(LAYERS.fog - 1);
    expect(KITCHEN_ATMOSPHERE_DEPTH.hearth).toBeLessThan(KITCHEN_ATMOSPHERE_DEPTH.lantern);
    expect(KITCHEN_ATMOSPHERE_DEPTH.lantern).toBeLessThan(KITCHEN_ATMOSPHERE_DEPTH.mote);
    expect(KITCHEN_ATMOSPHERE_DEPTH.mote).toBeLessThan(LAYERS.fog);
    expect(LAYERS.fog).toBeLessThan(LAYERS.characters);
    expect(KITCHEN_LANTERN.depth).toBe(LAYERS.fog - 1);
    expect(KITCHEN_MOTES.depth).toBe(KITCHEN_ATMOSPHERE_DEPTH.mote);
  });

  it('地标暖光：9 处（6 壁灯 + 灶台 + 传膳门 + 干草堆），id 唯一、都落在房间内、强度克制', () => {
    expect(KITCHEN_HEARTHS).toHaveLength(9);
    expect(new Set(KITCHEN_HEARTHS.map((h) => h.id)).size).toBe(9);
    for (const hearth of KITCHEN_HEARTHS) {
      expect(hearth.tile[0]).toBeGreaterThanOrEqual(0);
      expect(hearth.tile[0]).toBeLessThan(CH01_KITCHEN_ROOM.size[0]);
      expect(hearth.tile[1]).toBeGreaterThanOrEqual(0);
      expect(hearth.tile[1]).toBeLessThan(CH01_KITCHEN_ROOM.size[1]);
      expect(hearth.radius).toBeGreaterThanOrEqual(100);
      expect(hearth.radius).toBeLessThanOrEqual(240);
      expect(hearth.alpha).toBeGreaterThan(0);
      expect(hearth.alpha).toBeLessThanOrEqual(0.5);
      expect(hearth.breatheMs).toBeGreaterThanOrEqual(1200);
    }
    const ids = KITCHEN_HEARTHS.map((h) => h.id);
    expect(ids.filter((id) => id.startsWith('lamp-'))).toHaveLength(6);
    expect(ids).toEqual(expect.arrayContaining(['gate', 'stove', 'hay']));
  });

  it('提灯暖光：只补可见区的温度与亮度，alpha 上限不超过 0.5', () => {
    expect(KITCHEN_LANTERN.alpha).toBeGreaterThan(0.2);
    expect(KITCHEN_LANTERN.alpha).toBeLessThanOrEqual(0.5);
    expect(KITCHEN_LANTERN.radius).toBeGreaterThan(2.5 * CH01_KITCHEN_ROOM.tileSize);
    expect(KITCHEN_LANTERN.falloff).toBeLessThan(2);
  });

  it('浮尘规格确定性：同 seed 同结果、数量 14、无 Math.random', () => {
    const a = kitchenMoteSpecs();
    const b = kitchenMoteSpecs();
    expect(a).toEqual(b);
    expect(a).toHaveLength(KITCHEN_MOTES.count);
    expect(a).toHaveLength(14);
    expect(new Set(a.map((m) => m.dx.toFixed(3))).size).toBe(14);
    for (const m of a) {
      expect(m.size).toBeGreaterThanOrEqual(KITCHEN_MOTES.sizeMin);
      expect(m.size).toBeLessThanOrEqual(KITCHEN_MOTES.sizeMax);
      expect(m.alpha).toBeGreaterThan(0.2);
      expect(m.alpha).toBeLessThanOrEqual(0.7);
      expect(Math.abs(m.dx)).toBeLessThanOrEqual(KITCHEN_MOTES.xSpread);
      expect(m.riseSeconds).toBeGreaterThanOrEqual(9);
      expect(m.riseSeconds).toBeLessThanOrEqual(18);
    }
    expect(kitchenMoteSpecs(5, 123)).toEqual(kitchenMoteSpecs(5, 123));
    expect(kitchenMoteSpecs(5, 123)).not.toEqual(kitchenMoteSpecs(5, 124));
    expect(planSource).not.toContain('Math.random');
    expect(source).not.toContain('Math.random');
  });

  it('浮尘运动：沿 380px 竖带缓慢上升、首尾 alpha→0（循环接缝不跳变）、周期一致、有界', () => {
    const specs = kitchenMoteSpecs();
    for (const spec of specs) {
      expect(spec.alpha).toBeLessThanOrEqual(0.64 + 1e-9);
      // 一个上升周期后回到同一纵向位置（u 相同）；横向摆动与闪烁各自独立，不需要同相。
      const p0 = kitchenMotePose(spec, 1234);
      const p1 = kitchenMotePose(spec, 1234 + spec.riseSeconds * 1000);
      expect(p1.dy).toBeCloseTo(p0.dy, 6);
      expect(p1.alpha).toBeGreaterThanOrEqual(0);
      expect(p1.alpha).toBeLessThanOrEqual(0.66);
      // 循环接缝：u→0 时 alpha→0；u→0.5 时接近峰值、高度居中。
      const seamMs = ((1 - spec.phase) % 1) * spec.riseSeconds * 1000;
      expect(Math.abs(kitchenMotePose(spec, seamMs + 1).alpha)).toBeLessThan(0.03);
      expect(Math.abs(kitchenMotePose(spec, seamMs - 1).alpha)).toBeLessThan(0.03);
      const mid = kitchenMotePose(spec, seamMs + spec.riseSeconds * 500);
      expect(mid.alpha).toBeGreaterThan(spec.alpha * 0.4);
      expect(Math.abs(mid.dy)).toBeLessThan(12);
    }
    // 全程有界：dy ∈ [-190, 190]，alpha ∈ [0, 0.64]。
    const out = { dx: 0, dy: 0, alpha: 0 };
    for (const spec of specs) {
      for (let t = 0; t < 40_000; t += 137) {
        kitchenMoteAt(spec, t, out);
        expect(out.dy).toBeGreaterThanOrEqual(-KITCHEN_MOTES.spanY / 2 - 1e-9);
        expect(out.dy).toBeLessThanOrEqual(KITCHEN_MOTES.spanY / 2 + 1e-9);
        expect(out.alpha).toBeGreaterThanOrEqual(0);
        expect(out.alpha).toBeLessThanOrEqual(0.66);
        expect(Number.isFinite(out.dx)).toBe(true);
      }
    }
    // 写入复用对象：返回的就是传入的 out，不分配。
    expect(kitchenMoteAt(specs[0]!, 500, out)).toBe(out);
    // NaN 时间按 0 处理。
    expect(Number.isFinite(kitchenMotePose(specs[0]!, Number.NaN).alpha)).toBe(true);
  });

  it('呼吸系数落在 0.55–1 之间（有呼吸但不闪）', () => {
    for (let t = 0; t < 5000; t += 61) {
      const v = kitchenGlowPulse(t, 1700, 0.4);
      expect(v).toBeGreaterThanOrEqual(0.549);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('接线：只走 addSoftGlow（SCREEN），reduced 不建浮尘、不写 Math.random；场景 update 复用 pose、shutdown 销毁', () => {
    expect(source).toContain('addSoftGlow(scene');
    expect(source).toContain('Phaser.BlendModes.SCREEN');
    expect(source).toContain('this.moteSpecs = reduced ? [] : kitchenMoteSpecs();');
    expect(source).toContain('kitchenMoteAt(spec, tMs, this.pose)');
    expect(source).not.toMatch(/new Phaser\.GameObjects|scene\.add\.circle|scene\.add\.ellipse/);
    // 场景接线：建、每帧更新、shutdown 销毁。
    expect(sceneSource).toContain("import { KitchenAtmosphere } from '../world/kitchen-atmosphere';");
    expect(sceneSource).toContain('this.atmosphere = new KitchenAtmosphere(this, this.room, this.reduced);');
    expect(sceneSource).toContain('this.atmosphere?.update(time, this.player?.position ?? null);');
    expect(sceneSource).toMatch(/this\.atmosphere\?\.destroy\(\);\s*\n\s*this\.atmosphere = null;/);
    // 不再改写暗幕几何：环境层不碰 paintVision / EXPLORED_DIM。
    expect(source).not.toContain('EXPLORED_DIM');
    expect(source).not.toContain('paintVision');
  });
});
