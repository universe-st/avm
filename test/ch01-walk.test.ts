import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CROUCH_CYCLE, WALK_CYCLE, gaitDistance, gaitFrame } from '../src/actors/gait';
import { initialPose, poseAfterMove, walkFrameIndex } from '../src/actors/player-pose';
import { CH01_Q_WALK_FRAME, CH01_Q_WALK_FRAME_COUNT } from '../src/assets/keys';

describe('第一章行走按实际脚底位移推进', () => {
  it('顶墙滤掉触屏舍入余量，沿墙仍走，斜向只计实际路程', () => {
    const start = { x: 300, y: 405 };
    expect(gaitDistance(start, { x: 300.00000017, y: 405 })).toBe(0);
    expect(gaitDistance(start, { x: 302, y: 405 })).toBe(2);
    expect(gaitDistance(start, { x: 303, y: 409 })).toBe(5);
  });

  it('变速和慢帧保留余量，同距离同相位，停止再起步从头开始', () => {
    const advance = (distances: number[]) => distances.reduce(
      (pose, distance) => poseAfterMove(pose, distance > 0, distance), initialPose(),
    );
    for (const parts of [[99], [4, 15, 20, 60], Array(99).fill(1)]) {
      expect(walkFrameIndex(advance(parts), WALK_CYCLE, 20)).toBe(11);
    }
    expect(walkFrameIndex(advance([90, 0, 4]), WALK_CYCLE, 20)).toBe(0);
    expect(gaitFrame(180, 20)).toBe(0);
    expect(gaitFrame(380 * 0.05, 20)).toBe(2);
    expect(gaitFrame(50, 8, CROUCH_CYCLE)).toBe(4);
  });

  it('替身和两位剧情角色均在本帧位移解算后同步', () => {
    const src = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
    const base = readFileSync('src/explore/explore-scene.ts', 'utf8');
    // 位移在基类 `update()` 里先解算，再调用子类 `updateActorModules(dt)`（御膳房在这里同步替身/剧情角色）。
    const update = base.slice(base.indexOf('override update('), base.indexOf('protected syncNotice('));
    expect(update.indexOf('this.updateMovement(')).toBeGreaterThan(-1);
    expect(update.indexOf('this.updateMovement(')).toBeLessThan(update.indexOf('this.updateActorModules('));
    expect(src).toMatch(/protected override updateActorModules\(dt: number\)[\s\S]*?this\.syncDisguiseBody\(dt\)/);
    for (const who of ['pairKen', 'pairMai']) {
      const start = src.indexOf(`this.${who}?.update(dt)`);
      expect(start).toBeGreaterThan(0);
      expect(src.indexOf(`this.${who}?.updateAnimation(dt)`)).toBeGreaterThan(start);
    }
  });
});

interface Metrics {
  size: number[];
  height: [number, number];
  margin: number;
  soles: number[];
  seam: number;
  shoeSpan: number[];
  face: number;
  offset: number;
}

it('直接解码周全八向成品，守住鞋底、留边、角度和每轮两次侧向跨步', () => {
  const data: Record<string, Metrics> = JSON.parse(execFileSync('python3', ['tools/check-zhou-walk.py'], { encoding: 'utf8' }));
  const width = CH01_Q_WALK_FRAME.width * CH01_Q_WALK_FRAME_COUNT;
  expect(width).toBeLessThanOrEqual(4096);
  expect(Object.keys(data)).toHaveLength(8);
  for (const [dir, m] of Object.entries(data)) {
    expect(m.size, dir).toEqual([width, 400]);
    expect(m.soles, dir).toEqual([394]);
    expect(m.margin, dir).toBeGreaterThanOrEqual(1);
    expect(m.height[0], dir).toBeGreaterThanOrEqual(364);
    expect(m.height[1], dir).toBeLessThanOrEqual(378);
    expect(m.seam, dir).toBeLessThanOrEqual(1);
    if (dir.endsWith('left')) expect(m.offset, dir).toBeLessThan(-4);
    if (dir.endsWith('right')) expect(m.offset, dir).toBeGreaterThan(4);
  }
  for (const side of ['left', 'right']) {
    const levels = ['down', `down_${side}`, side, `up_${side}`, 'up'].map(dir => data[dir]!.face);
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
    const span = data[side]!.shoeSpan;
    // 周期从哪一帧开始不影响步数。数并脚到跨开的上穿次数，能拦住旧左向只有一次跨步的循环。
    expect(Math.min(...span)).toBeLessThan(90);
    expect(Math.max(...span)).toBeGreaterThan(130);
    const crossings = span.filter((width, index) => width > 115 && span.at(index - 1)! <= 115);
    expect(crossings, side).toHaveLength(2);
  }
});
