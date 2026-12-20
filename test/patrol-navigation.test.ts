import { describe, expect, it } from 'vitest';
import type { PatrolDef, RoomDef } from '../src/map/types';
import { PatrolUnit } from '../src/map/core/patrol';
import { isWalkableAt, tileCenter } from '../src/map/core/room';

const TILE = 64;
const WALL_ROOM: RoomDef = {
  id: 'test.patrol.wall',
  chapter: 'test',
  title: '隔墙测试房',
  size: [16, 10],
  tileSize: TILE,
  origin: { x: 0, y: 0 },
  ascii: [
    '################',
    '#....#.........#',
    '#....#.........#',
    '#....#.........#',
    '#....#.........#',
    '#..............#',
    '#....#.........#',
    '#....#.........#',
    '#....#.........#',
    '################',
  ],
  spawn: { at: [2, 2], facing: 'down' },
  interactables: [],
};

const OPEN_ROOM: RoomDef = {
  ...WALL_ROOM,
  id: 'test.patrol.open',
  size: [10, 8],
  ascii: [
    '##########',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '#........#',
    '##########',
  ],
};

const PATROL: PatrolDef = {
  id: 'patrol.test',
  kind: 'phantom',
  path: [[2, 2], [2, 7]],
  speed: 100,
  pauseMs: 1000,
  scanDeg: 120,
  vision: { fovDeg: 360, rangeTiles: 20 },
  // 放慢追击，保证可见 4 秒内先触发丢失→search，而不是已经追上玩家。
  chaseSpeed: 100,
};

function tick(unit: PatrolUnit, player: { x: number; y: number }, visible: boolean, count: number): void {
  for (let index = 0; index < count; index += 1) {
    unit.update({ player, playerVisible: visible, playerPosture: 1, dtMs: 100 });
  }
}

describe('巡逻搜索与回岗不穿墙', () => {
  it('chase → search → return 全程每个 tick 都在可走格，并且能绕过隔墙回到岗位', () => {
    const unit = new PatrolUnit(WALL_ROOM, PATROL);
    const player = tileCenter(WALL_ROOM, 12, 5);
    let sawSearch = false;
    let sawReturn = false;
    let returned = false;
    for (let step = 0; step < 400; step += 1) {
      const visible = step < 40;
      const wasReturn = unit.phase === 'return';
      unit.update({ player, playerVisible: visible, playerPosture: 1, dtMs: 100 });
      const phase = unit.phase;
      expect(isWalkableAt(WALL_ROOM, unit.position), `tick ${step} phase ${phase}`).toBe(true);
      if (phase === 'search') sawSearch = true;
      if (phase === 'return') sawReturn = true;
      if (wasReturn && phase === 'patrol') {
        returned = true;
        break;
      }
    }
    expect(sawSearch).toBe(true);
    expect(sawReturn).toBe(true);
    expect(returned).toBe(true);
    expect(unit.phase).toBe('patrol');
    expect([tileCenter(WALL_ROOM, 2, 2), tileCenter(WALL_ROOM, 2, 7)]).toContainEqual(unit.position);
  });

  it('站桩守卫（speed 0）被引走后能回到岗位', () => {
    const setup: PatrolDef = { ...PATROL, path: [[2, 2]], speed: 0, pauseMs: 60000 };
    const unit = new PatrolUnit(WALL_ROOM, setup);
    const home = tileCenter(WALL_ROOM, 2, 2);
    const player = tileCenter(WALL_ROOM, 12, 5);
    unit.provoke(player);
    tick(unit, player, false, 16);
    expect(unit.phase).toBe('search');
    tick(unit, player, false, 45);
    expect(['return', 'patrol']).toContain(unit.phase);
    tick(unit, player, false, 120);
    expect(unit.phase).toBe('patrol');
    expect(unit.position).toEqual(home);
    expect(unit.alert).toBe(0);
  });

  it('pauseMs=0 的多路点巡逻会继续走到下一个路点并循环', () => {
    const setup: PatrolDef = { ...PATROL, path: [[1, 2], [8, 2]], pauseMs: 0, speed: 100 };
    const unit = new PatrolUnit(OPEN_ROOM, setup);
    const player = tileCenter(OPEN_ROOM, 5, 6);
    let reachedSecond = false;
    let reachedFirstAgain = false;
    for (let step = 0; step < 120; step += 1) {
      tick(unit, player, false, 1);
      expect(isWalkableAt(OPEN_ROOM, unit.position)).toBe(true);
      if (Math.hypot(unit.position.x - tileCenter(OPEN_ROOM, 8, 2).x, unit.position.y - tileCenter(OPEN_ROOM, 8, 2).y) <= 6) {
        reachedSecond = true;
      }
      if (reachedSecond && Math.hypot(unit.position.x - tileCenter(OPEN_ROOM, 1, 2).x, unit.position.y - tileCenter(OPEN_ROOM, 1, 2).y) <= 6) {
        reachedFirstAgain = true;
      }
    }
    expect(reachedSecond).toBe(true);
    expect(reachedFirstAgain).toBe(true);
    // 两个路点都到过、已经重新朝第二个路点走（不再卡在起点只走第一段）。
    expect(unit.waypoint).toBe(1);
    expect(unit.position.x).toBeGreaterThan(tileCenter(OPEN_ROOM, 1, 2).x);
  });
});
