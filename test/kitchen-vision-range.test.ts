import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { castVisionPolygon } from '../src/map/core/vision';
import { CH01_KITCHEN_ROOM as ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileCenter } from '../src/map/core/room';

/**
 * 玩家视野射程（2026-11-30 用户要求：「不再设成无限，比屏幕的高度远一点就可以」）。
 *
 * 之前的实现取房间对角线（等价「到墙为止」），站在灶房就能点亮远处走廊；
 * 现在场景取 `getViewportPlan().designHeight * 1.2`——屏幕内仍全亮，一屏之外不再一次点亮。
 * 这里锁两件事：①场景真的不再用房间对角线；②射线真的在射程处停住（不会被误写成无限）。
 */
const SOURCE = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const T = ROOM.tileSize;

describe('玩家视野射程 = 略超一屏（2026-11-30）', () => {
  it('场景用视口设计高度推导射程，不再取房间对角线', () => {
    const at = SOURCE.indexOf('private playerVisionRange(): number {');
    expect(at).toBeGreaterThanOrEqual(0);
    const body = SOURCE.slice(at, at + 400);
    expect(body).toMatch(/getViewportPlan\(\)\.designHeight \* 1\.2/);
    expect(body).not.toMatch(/Math\.hypot/);
  });

  it('射线在射程处停住：空旷方向每个顶点都 ≤ 射程', () => {
    const designHeight = 1309;
    const range = designHeight * 1.2;
    const origin = tileCenter(ROOM, 15, 36);
    const polygon = castVisionPolygon(ROOM, origin, -Math.PI / 2, {
      fovDeg: 120,
      range,
      ambientRange: 0,
      rays: 96,
    });
    for (const point of polygon.points) {
      const distance = Math.hypot(point.x - origin.x, point.y - origin.y);
      expect(distance).toBeLessThanOrEqual(range + 1e-6);
    }
  });

  it('射程远小于「一屏 × 房间高」时的最远点：大约一屏开外就不会再被点亮', () => {
    // 射程 1.2 屏 = 1570.8；竖屏玩家居中 → 屏幕上下边各 ~654，仍在射程内。
    const designHeight = 1309;
    const range = designHeight * 1.2;
    expect(range).toBeGreaterThan(designHeight / 2);
    // 但明显小于整张御膳房（32×64 格 × 48 = 1536×3072 的对角线 3434）。
    expect(range).toBeLessThan(Math.hypot(ROOM.size[0] * T, ROOM.size[1] * T));
  });
});
