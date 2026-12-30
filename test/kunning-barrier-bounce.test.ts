import { describe, expect, it } from 'vitest';
import { resolveKunningBarrierStep, KUNNING_BARRIER_GAP_PX } from '../src/map/core/kunning-barrier';
import { kunningRoom } from '../src/map/rooms/ch01-kunning';
import { canStandAt, tileCenter } from '../src/map/core/room';
import { moveWithCollision } from '../src/map/core/collision';
import { KITCHEN_PLAYER_FOOT } from '../src/map/player-foot';

describe('正殿内门心防拦截（纯函数力场，无漩涡/无振荡/横向顺滑）', () => {
  const tile = 96;
  const room = kunningRoom({ innerOpen: false, yangxinOpen: false });
  // 内门格 rows 21–22 → 门槛膜线在 row 23 顶 (23*96 = 2208)
  const membraneY = 23 * tile;
  const gateX = tileCenter(room, 32, 22).x;
  const bandHalf = 2.6 * tile;
  const gap = KUNNING_BARRIER_GAP_PX;

  it('贴近门槛前 36px 处被拦（不再隔 1.4 格空地在 row 24 撞空气），停点可站且位置收敛零振荡', () => {
    expect(canStandAt(room, { x: gateX, y: membraneY + gap }, KITCHEN_PLAYER_FOOT)).toBe(true);
    const row24y = tileCenter(room, 32, 24).y;
    // row 24 中心 y=2352 远高于 stopY=2236.8，绝不该被心防碰
    const atRow24 = resolveKunningBarrierStep(
      { x: gateX, y: row24y },
      { x: gateX, y: row24y - 2 },
      membraneY, gateX, bandHalf, gap,
    );
    expect(atRow24.blocked).toBe(false);

    // 模拟从 row 23.5 按住 W 5 秒（60Hz 300 帧）
    let pos = { x: gateX, y: membraneY + tile * 0.7 };
    const lastSecond: number[] = [];
    let blockedCount = 0;
    for (let f = 0; f < 300; f += 1) {
      const proposed = { x: pos.x, y: pos.y - 250 * (1 / 60) };
      const r = resolveKunningBarrierStep(pos, proposed, membraneY, gateX, bandHalf, gap);
      if (r.blocked) blockedCount += 1;
      pos = r.position;
      if (f >= 240) lastSecond.push(pos.y);
    }
    const expectedStop = membraneY + gap;
    expect(pos.y).toBeGreaterThanOrEqual(expectedStop - 0.01);
    expect(Math.abs(pos.y - expectedStop)).toBeLessThan(2);
    expect(Math.max(...lastSecond) - Math.min(...lastSecond)).toBeLessThan(0.01);
    // 前 ~10 帧到达 stop 后之后不再产生位移，但 blocked 只在真实往前推时为真
    expect(blockedCount).toBeGreaterThan(5);
    expect(blockedCount).toBeLessThan(300);
  });

  it('沿膜横向移动（A/D）不改 x 不把人推离走廊，保持 y 不漂移', () => {
    const startY = membraneY + gap + 4;
    let pos = { x: gateX - 120, y: startY };
    for (let i = 0; i < 60; i += 1) {
      const proposed = { x: pos.x + 4, y: pos.y - 3 }; // 斜着往东北挤
      pos = resolveKunningBarrierStep(pos, proposed, membraneY, gateX, bandHalf, gap).position;
    }
    expect(pos.x).toBeCloseTo(gateX - 120 + 240, 3);
    expect(pos.y).toBeCloseTo(membraneY + gap, 1);
    // 横向位移不被拦截
    const slide = moveWithCollision(room, pos, { x: 96, y: 0 }, KITCHEN_PLAYER_FOOT);
    expect(canStandAt(room, slide.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(slide.position.x).toBeGreaterThan(pos.x + 60);
  });

  it('离开门洞横向带宽后在庭院东西两侧自由走动不受心防影响', () => {
    const sideX = gateX + 6 * tile;
    const from = { x: sideX, y: membraneY + 40 };
    const r = resolveKunningBarrierStep(from, { x: sideX, y: membraneY + 10 }, membraneY, gateX, bandHalf, gap);
    expect(r.blocked).toBe(false);
    expect(r.position.y).toBe(membraneY + 10);
  });
});
