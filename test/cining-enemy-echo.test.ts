import { describe, expect, it } from 'vitest';
import type { PatrolDef, RoomDef } from '../src/map/types';
import { tileCenter } from '../src/map/core/room';
import { CiningEchoWalker } from '../src/map/core/cining-enemy-echo';

const ROOM: RoomDef = {
  id: 'echo-room',
  chapter: 'ch01',
  title: '重映测试',
  size: [12, 10],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: Array.from({ length: 10 }, (_, row) =>
    row === 0 || row === 9 ? '############' : `#${'.'.repeat(10)}#`,
  ),
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

const FLOWER: PatrolDef = {
  id: 'flower',
  kind: 'phantom',
  path: [[2, 2], [2, 4], [5, 4]],
  speed: 96,
  pauseMs: 100,
  scanDeg: 0,
  vision: { fovDeg: 100, rangeTiles: 4 },
  label: '掌花太监',
};

function run(walker: CiningEchoWalker, ms: number, dt = 16): void {
  let elapsed = 0;
  while (elapsed < ms) {
    const step = Math.min(dt, ms - elapsed);
    walker.update(step);
    elapsed += step;
  }
}

describe('重映射影走位（CiningEchoWalker）', () => {
  it('沿掌花太监原路走一圈：三个路点依次到达，最后回到起点并结束', () => {
    const walker = new CiningEchoWalker(ROOM, FLOWER);
    expect(walker.finished).toBe(false);
    expect(walker.position).toEqual(tileCenter(ROOM, 2, 2));

    // 第一段 2 格 = 192px / 96px/s = 2s（+ 停顿 100ms）。
    run(walker, 1990);
    expect(walker.finished).toBe(false);
    expect(walker.legs).toBe(0);
    run(walker, 20); // 2010ms：刚到点，进入停顿
    expect(walker.legs).toBe(1);
    expect(walker.position).toEqual(tileCenter(ROOM, 2, 4));

    // 停顿结束后转向第二段（向东 3 格）。
    run(walker, 100);
    run(walker, 500);
    expect(walker.facingRad).toBeCloseTo(0, 3);
    expect(walker.position.y).toBeCloseTo(tileCenter(ROOM, 2, 4).y, 3);

    // 总路程 2+3+2=7 格 = 7s，三次停顿 0.3s。
    run(walker, 8000);
    expect(walker.finished).toBe(true);
    expect(walker.legs).toBe(3);
    expect(walker.position).toEqual(tileCenter(ROOM, 2, 2));
  });

  it('对外永远报巡逻态、零警觉：它不会起疑也不会追人', () => {
    const walker = new CiningEchoWalker(ROOM, FLOWER);
    for (let i = 0; i < 600; i += 1) {
      walker.update(16);
      expect(walker.phase).toBe('patrol');
      expect(walker.alert).toBe(0);
    }
  });

  it('结束后停住不动；reset() 从起点重走', () => {
    const walker = new CiningEchoWalker(ROOM, FLOWER);
    run(walker, 9000);
    expect(walker.finished).toBe(true);
    const parked = walker.position;
    run(walker, 2000);
    expect(walker.position).toEqual(parked);

    walker.reset();
    expect(walker.finished).toBe(false);
    expect(walker.legs).toBe(0);
    expect(walker.position).toEqual(tileCenter(ROOM, 2, 2));
    run(walker, 2100);
    expect(walker.legs).toBeGreaterThanOrEqual(1);
  });

  it('单点路径：原地停顿后自然结束（不原地打转）', () => {
    const walker = new CiningEchoWalker(ROOM, { ...FLOWER, path: [[3, 3]], pauseMs: 200 });
    run(walker, 50);
    expect(walker.finished).toBe(false);
    run(walker, 400);
    expect(walker.finished).toBe(true);
    expect(walker.position).toEqual(tileCenter(ROOM, 3, 3));
  });

  it('速度倍率可调，但不接受 0/负数（不会走成瞬移或永不动）', () => {
    const slow = new CiningEchoWalker(ROOM, FLOWER, { speedScale: 0.5 });
    run(slow, 4000);
    expect(slow.legs).toBe(1);
    const zero = new CiningEchoWalker(ROOM, FLOWER, { speedScale: 0 });
    run(zero, 1000);
    expect(zero.legs).toBe(0);
    expect(zero.finished).toBe(false);
  });

  it('dt 非法/为 0 不推进', () => {
    const walker = new CiningEchoWalker(ROOM, FLOWER);
    const start = walker.position;
    walker.update(0);
    walker.update(-16);
    walker.update(Number.NaN);
    expect(walker.position).toEqual(start);
  });

  it('pauseMs=0 的多路点：到达当帧就转向下一个路点，走满一圈后才结束（不会半路误判完成）', () => {
    const walker = new CiningEchoWalker(ROOM, { ...FLOWER, pauseMs: 0 });
    // 依次经过 points[1] → points[2] → points[0]（总长 2+3+2=7 格 = 672px / 96 = 7s）。
    run(walker, 2000);
    expect(walker.position).toEqual(tileCenter(ROOM, 2, 4));
    expect(walker.legs).toBe(1);
    expect(walker.finished).toBe(false);
    run(walker, 3000);
    expect(walker.position).toEqual(tileCenter(ROOM, 5, 4));
    expect(walker.legs).toBe(2);
    expect(walker.finished).toBe(false);
    run(walker, 4000);
    expect(walker.finished).toBe(true);
    expect(walker.legs).toBe(3);
    expect(walker.position).toEqual(tileCenter(ROOM, 2, 2));
  });
});
