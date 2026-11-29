import { describe, expect, it } from 'vitest';
import type { PatrolDef, RoomDef } from '../src/map/types';
import { CHASE_MIN_SPEED, PatrolUnit } from '../src/map/core/patrol';
import { tileCenter } from '../src/map/core/room';

const TILE = 64;
const ROOM: RoomDef = {
  id: 'test.patrol-chase',
  chapter: 'test',
  title: '测试房',
  size: [14, 14],
  tileSize: TILE,
  origin: { x: 0, y: 0 },
  ascii: [
    '##############',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '##############',
  ],
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

const at = (col: number, row: number) => tileCenter(ROOM, col, row);

const patrol = (patch: Partial<PatrolDef> = {}): PatrolDef => ({
  id: 'patrol.test',
  kind: 'phantom',
  path: [[2, 2], [11, 2], [11, 11], [2, 11]],
  speed: 100,
  pauseMs: 1000,
  scanDeg: 120,
  vision: { fovDeg: 100, rangeTiles: 4.5 },
  ...patch,
});

function run(unit: PatrolUnit, player: { x: number; y: number }, ticks: number, visible = true): void {
  for (let i = 0; i < ticks; i += 1) {
    unit.update({ player, playerVisible: visible, playerPosture: 1, dtMs: 100 });
  }
}

describe('追击速度', () => {
  it('巡逻怪的追击速度高于玩家走路（走不掉、跑得掉）', () => {
    const unit = new PatrolUnit(ROOM, patrol({ speed: 100 }));
    // 玩家走路 250、跑 380。
    expect(unit.chaseSpeed).toBeGreaterThan(250);
    expect(unit.chaseSpeed).toBeLessThan(380);
  });

  it('站桩怪（speed 0）追击速度有下限，不再原地踏步', () => {
    const post = at(2, 2);
    const unit = new PatrolUnit(ROOM, patrol({ path: [[2, 2]], speed: 0 }));
    const player = { x: post.x + 150, y: post.y };
    run(unit, player, 40);
    expect(unit.phase).toBe('chase');
    expect(unit.chaseSpeed).toBe(CHASE_MIN_SPEED);
    // 起点到玩家 150px，跑 2s 应该已经贴上（CATCH_DISTANCE 40）。
    const distance = Math.hypot(unit.position.x - player.x, unit.position.y - player.y);
    expect(distance).toBeLessThan(150);
  });

  it('站桩怪也能真的抓到人（旧 bug 的回归护栏）', () => {
    const post = at(2, 2);
    const unit = new PatrolUnit(ROOM, patrol({ path: [[2, 2]], speed: 0 }));
    const player = { x: post.x + 200, y: post.y };
    run(unit, player, 60);
    expect(unit.caught).toBe(true);
  });

  it('chaseSpeed 显式配置优先于默认公式', () => {
    const unit = new PatrolUnit(ROOM, patrol({ speed: 0, chaseSpeed: 300 }));
    expect(unit.chaseSpeed).toBe(300);
  });
});

describe('被喊到（provoke）', () => {
  it('站桩怪被同伴吼一声就进入追击，并朝喊话位置跑', () => {
    const post = at(8, 8);
    const unit = new PatrolUnit(ROOM, patrol({ path: [[8, 8]], speed: 0 }));
    const target = { x: post.x - 200, y: post.y };
    unit.provoke(target);
    expect(unit.phase).toBe('chase');
    expect(unit.alert).toBe(1);
    run(unit, target, 10, false);
    expect(unit.position.x).toBeLessThan(post.x);
  });

  it('已经被抓住的单位不再接受召唤', () => {
    const post = at(2, 2);
    const unit = new PatrolUnit(ROOM, patrol({ path: [[2, 2]], speed: 0 }));
    run(unit, post, 40);
    expect(unit.caught).toBe(true);
    unit.provoke({ x: post.x + 100, y: post.y });
    expect(unit.caught).toBe(true);
  });

  it('reset() 后回到巡逻、警戒清零（重进梦域要用）', () => {
    const post = at(2, 2);
    const unit = new PatrolUnit(ROOM, patrol({ path: [[2, 2]], speed: 0 }));
    unit.provoke({ x: post.x + 100, y: post.y });
    unit.reset();
    expect(unit.phase).toBe('patrol');
    expect(unit.alert).toBe(0);
    expect(unit.position).toEqual(post);
  });
});