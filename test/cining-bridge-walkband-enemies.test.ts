import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ciningBridgeFootBand,
  ciningBridgeGeometry,
} from '../src/map/core/cining-bridge-geometry';
import { ciningBridgeSpan } from '../src/map/core/cining-puzzle';
import { blockerAtPoint, canStandAt, tileCenter } from '../src/map/core/room';
import { moveWithCollision } from '../src/map/core/collision';
import {
  enemyCanOccupy,
  enemyWaypoint,
  nextEnemyWalkTile,
} from '../src/map/core/enemy-motion';
import { CHASE_MIN_SPEED, PatrolUnit, type PatrolPhase } from '../src/map/core/patrol';
import { CiningEchoWalker } from '../src/map/core/cining-enemy-echo';
import {
  CINING_ENEMY_FOOT,
  ENEMY_FOOT,
  KITCHEN_PLAYER_FOOT,
} from '../src/map/player-foot';
import {
  CINING_GATES,
  CINING_ROOM,
  ciningPatrol,
  ciningRoom,
  type CiningRoomState,
} from '../src/map/rooms/ch01-cining';
import { newCiningState, type CiningState } from '../src/app/cining-state';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import type { MapPoint, PatrolDef, RoomDef } from '../src/map/types';

/**
 * 邮件 uid=267 追加（用户原话：「267：敌人也需要约束。」）。
 *
 * 慈宁宫全部敌人（巡逻 / 追击 / 搜寻 / 回岗 / 被挑衅助战 / 掌花太监与重映影 `CiningEchoWalker`）
 * 都经过同一份 `RoomDef.footBlockers` + `cining-bridge-geometry.ts` 几何：
 * 敌人脚盒 `CINING_ENEMY_FOOT`（66×24 + padding 6，与主角同尺寸）压进半桥两侧石栏即被挡住；
 * 敌人仍能沿桥面安全带（脚底 y∈[4131,4248]，row 43 中心 4176）过桥，不被卡死；
 * 非桥面/其它地图（御膳房等没有 `footBlockers` 的房间）行为逐帧不变。
 */

const TILE = 96;
const ORIGIN = { x: 0, y: 0 };
const WEST_SPAN = ciningBridgeSpan(CINING_GATES.westBridge)!;
const EAST_SPAN = ciningBridgeSpan(CINING_GATES.eastBridge)!;
const WEST_GEOM = ciningBridgeGeometry(WEST_SPAN, TILE, ORIGIN);
const EAST_GEOM = ciningBridgeGeometry(EAST_SPAN, TILE, ORIGIN);
const ENEMY_BAND = ciningBridgeFootBand(WEST_GEOM, CINING_ENEMY_FOOT);
const BAND_MIN = ENEMY_BAND.minFeetY;
const BAND_MAX = ENEMY_BAND.maxFeetY;

function openBoth(): CiningState {
  const state = newCiningState();
  state.westDoor = true;
  state.eastDoor = true;
  state.westBridge = true;
  state.eastBridge = true;
  return state;
}

const CLOSED_STATE: CiningRoomState = {
  westDoor: false,
  eastDoor: false,
  westBridge: false,
  eastBridge: false,
  northOpen: false,
  lions: [...newCiningState().lions],
};

const ROOM_OPEN = ciningRoom(openBoth());
const ROOM_CLOSED = ciningRoom(CLOSED_STATE);
const PLAIN_ROOM: RoomDef = {
  id: 'plain-no-foot-blockers',
  chapter: 'ch01',
  title: '无栏杆普通房间',
  size: [12, 10],
  tileSize: TILE,
  origin: ORIGIN,
  ascii: Array.from({ length: 10 }, (_, row) => (row === 0 || row === 9 ? '############' : `#${'.'.repeat(10)}#`)),
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

function makeDef(overrides: Partial<PatrolDef> & { readonly path: readonly (readonly [number, number])[] }): PatrolDef {
  return {
    id: 'test.bridge',
    kind: 'phantom',
    label: '测试太监',
    speed: 220,
    pauseMs: 0,
    scanDeg: 0,
    vision: { fovDeg: 100, rangeTiles: 4.5 },
    ...overrides,
  };
}

/** 敌人脚盒此刻不得压栏杆（也用主角的完整 canStandAt 复核安全带上确实站得住）。 */
function expectEnemySafe(room: RoomDef, point: MapPoint, label: string): void {
  expect(blockerAtPoint(room, point, CINING_ENEMY_FOOT), `${label} 脚盒压到栏杆 @(${point.x.toFixed(2)},${point.y.toFixed(2)})`).toBeNull();
  expect(canStandAt(room, point, CINING_ENEMY_FOOT), `${label} 脚盒应完整站在可走地面 @(${point.x.toFixed(2)},${point.y.toFixed(2)})`).toBe(true);
}

/** 敌人脚底中心位于任一桥贴图的水平范围内时，脚底 y 必须在安全带内。 */
function expectBandWhenOverBridge(point: MapPoint, label: string): void {
  for (const [name, geom] of [['西桥', WEST_GEOM], ['东桥', EAST_GEOM]] as const) {
    if (
      point.x > geom.image.left && point.x < geom.image.right
      && point.y >= geom.image.top && point.y <= geom.image.bottom
    ) {
      expect(point.y, `${label} 在${name}上脚底 y=${point.y.toFixed(2)} 应在安全带 [${BAND_MIN},${BAND_MAX}]`)
        .toBeGreaterThanOrEqual(BAND_MIN);
      expect(point.y, `${label} 在${name}上脚底 y=${point.y.toFixed(2)} 应在安全带 [${BAND_MIN},${BAND_MAX}]`)
        .toBeLessThanOrEqual(BAND_MAX);
    }
  }
}

function stepUnit(
  unit: PatrolUnit,
  player: MapPoint,
  frames: number,
  opts: { readonly visible?: boolean; readonly dtMs?: number } = {},
): MapPoint[] {
  const positions: MapPoint[] = [];
  for (let i = 0; i < frames; i += 1) {
    unit.update({
      player,
      playerVisible: opts.visible === true,
      playerPosture: 1,
      dtMs: opts.dtMs ?? 16,
    });
    positions.push(unit.position);
  }
  return positions;
}

function runEcho(
  walker: CiningEchoWalker,
  ms: number,
  dt = 16,
  onStep?: (position: MapPoint) => void,
): void {
  let elapsed = 0;
  while (elapsed < ms) {
    const step = Math.min(dt, ms - elapsed);
    walker.update(step);
    elapsed += step;
    onStep?.(walker.position);
  }
}

describe('慈宁宫敌人半桥约束 · 统一脚盒与几何真值', () => {
  it('敌人脚盒常量声明：CINING_ENEMY_FOOT 与 ENEMY_FOOT 同一真值、与主角同尺寸；两桥安全带一致', () => {
    expect(ENEMY_FOOT).toEqual({ width: 66, height: 24, padding: 6 });
    expect(CINING_ENEMY_FOOT).toBe(ENEMY_FOOT);
    expect(CINING_ENEMY_FOOT).toEqual(KITCHEN_PLAYER_FOOT);
    // 66+2×6=78 < 96 一格；半桥两栏间 153px，上探 30 / 下探 6 → [4131,4248]。
    expect(ENEMY_BAND).toEqual({ minFeetY: 4131, maxFeetY: 4248 });
    expect(ciningBridgeFootBand(WEST_GEOM, ENEMY_FOOT)).toEqual(ENEMY_BAND);
    expect(ciningBridgeFootBand(EAST_GEOM, CINING_ENEMY_FOOT)).toEqual(ENEMY_BAND);
  });

  it('blockerAtPoint / enemyCanOccupy / enemyWaypoint：桥上安全、栏杆被挡、落栏杆的路点被推回安全带', () => {
    // 桥中央可行。
    expect(blockerAtPoint(ROOM_OPEN, WEST_GEOM.center, CINING_ENEMY_FOOT)).toBeNull();
    expect(enemyCanOccupy(ROOM_OPEN, WEST_GEOM.center, CINING_ENEMY_FOOT)).toBe(true);
    expect(blockerAtPoint(ROOM_OPEN, EAST_GEOM.center, CINING_ENEMY_FOOT)).toBeNull();
    // 上下栏杆带被挡（含 0.1px 压线）。
    expect(blockerAtPoint(ROOM_OPEN, { x: WEST_GEOM.center.x, y: BAND_MIN - 0.1 }, CINING_ENEMY_FOOT)).not.toBeNull();
    expect(blockerAtPoint(ROOM_OPEN, { x: WEST_GEOM.center.x, y: BAND_MAX + 0.1 }, CINING_ENEMY_FOOT)).not.toBeNull();
    expect(enemyCanOccupy(ROOM_OPEN, { x: EAST_GEOM.center.x, y: BAND_MIN - 1 }, CINING_ENEMY_FOOT)).toBe(false);
    expect(enemyCanOccupy(ROOM_OPEN, { x: EAST_GEOM.center.x, y: BAND_MAX + 1 }, CINING_ENEMY_FOOT)).toBe(false);
    // 边界相接不算压入。
    expect(enemyCanOccupy(ROOM_OPEN, { x: WEST_GEOM.center.x, y: BAND_MIN }, CINING_ENEMY_FOOT)).toBe(true);
    expect(enemyCanOccupy(ROOM_OPEN, { x: WEST_GEOM.center.x, y: BAND_MAX }, CINING_ENEMY_FOOT)).toBe(true);

    // 若路点在 row42/44 栏杆带（格心 4080/4272），会被推回安全带内沿；非栏杆路点原样不动。
    expect(enemyWaypoint(ROOM_OPEN, tileCenter(ROOM_OPEN, 19, 42), CINING_ENEMY_FOOT)).toEqual({ x: 1872, y: BAND_MIN });
    expect(enemyWaypoint(ROOM_OPEN, tileCenter(ROOM_OPEN, 29, 44), CINING_ENEMY_FOOT)).toEqual({ x: 2832, y: BAND_MAX });
    expect(enemyWaypoint(ROOM_OPEN, tileCenter(ROOM_OPEN, 19, 43), CINING_ENEMY_FOOT)).toEqual(tileCenter(ROOM_OPEN, 19, 43));
    expect(enemyWaypoint(ROOM_OPEN, tileCenter(ROOM_OPEN, 15, 42), CINING_ENEMY_FOOT)).toEqual(tileCenter(ROOM_OPEN, 15, 42));
    // 无 footBlockers 的房间不做任何推动。
    expect(enemyWaypoint(ROOM_CLOSED, tileCenter(ROOM_CLOSED, 19, 42), CINING_ENEMY_FOOT)).toEqual(tileCenter(ROOM_CLOSED, 19, 42));
  });

  it('现有 9 个慈宁宫巡逻配置都不在栏杆带上：路点/整段/生成位置/模拟轨迹全部安全', () => {
    const patrols = CINING_ROOM.patrols ?? [];
    expect(patrols).toHaveLength(9);
    for (const def of patrols) {
      // 路点不在桥栏带。
      for (const [col, row] of def.path) {
        const center = tileCenter(ROOM_OPEN, col, row);
        expectEnemySafe(ROOM_OPEN, center, `${def.id} 路点 ${col},${row}`);
      }
      // 路径段上每 4px 采样都不得压栏杆。
      for (let i = 0; i < def.path.length; i += 1) {
        const a = def.path[i]!;
        const b = def.path[(i + 1) % def.path.length]!;
        const pa = tileCenter(ROOM_OPEN, a[0], a[1]);
        const pb = tileCenter(ROOM_OPEN, b[0], b[1]);
        const steps = Math.max(1, Math.ceil(Math.hypot(pb.x - pa.x, pb.y - pa.y) / 4));
        for (let s = 0; s <= steps; s += 1) {
          const point = { x: pa.x + ((pb.x - pa.x) * s) / steps, y: pa.y + ((pb.y - pa.y) * s) / steps };
          expect(blockerAtPoint(ROOM_OPEN, point, CINING_ENEMY_FOOT), `${def.id} 段 ${i} 采样`).toBeNull();
        }
      }
      // 生成位置不在栏杆上；跑 24s 巡逻每帧都不压栏杆。
      const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
      expectEnemySafe(ROOM_OPEN, unit.position, `${def.id} 生成位置`);
      for (const point of stepUnit(unit, { x: -99999, y: -99999 }, 1500, { dtMs: 16 })) {
        expect(blockerAtPoint(ROOM_OPEN, point, CINING_ENEMY_FOOT), `${def.id} 巡逻轨迹`).toBeNull();
      }
      // reset() 后仍回原生成路点（不会回到栏杆上）。
      unit.reset();
      expectEnemySafe(ROOM_OPEN, unit.position, `${def.id} reset 位置`);
    }
    // 重映用掌花太监路线，生成位置同样安全。
    const flower = ciningPatrol('flower');
    const walker = new CiningEchoWalker(ROOM_OPEN, flower, { foot: CINING_ENEMY_FOOT });
    expectEnemySafe(ROOM_OPEN, walker.position, 'echo flower 生成位置');
    runEcho(walker, 12_000, 16, (point) => {
      expect(blockerAtPoint(ROOM_OPEN, point, CINING_ENEMY_FOOT), 'echo flower 轨迹').toBeNull();
    });
  });

  it('非桥面/其它地图不变：9 个巡逻与重映在开桥/闭桥房间中逐帧位置完全一致（无 footBlockers 不改变原路径）', () => {
    for (const def of CINING_ROOM.patrols ?? []) {
      const a = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
      const b = new PatrolUnit(ROOM_CLOSED, def, ENEMY_FOOT);
      for (let i = 0; i < 500; i += 1) {
        a.update({ player: { x: -99999, y: -99999 }, playerVisible: false, playerPosture: 1, dtMs: 32 });
        b.update({ player: { x: -99999, y: -99999 }, playerVisible: false, playerPosture: 1, dtMs: 32 });
        expect(a.position, `${def.id} 第 ${i} 帧非桥面路径`).toEqual(b.position);
      }
    }
    const flower = ciningPatrol('flower');
    const ea = new CiningEchoWalker(ROOM_OPEN, flower, { foot: CINING_ENEMY_FOOT });
    const eb = new CiningEchoWalker(ROOM_CLOSED, flower, { foot: ENEMY_FOOT });
    for (let i = 0; i < 400; i += 1) {
      ea.update(32);
      eb.update(32);
      expect(ea.position, `echo flower 第 ${i} 帧非桥面路径`).toEqual(eb.position);
      expect(ea.facingRad).toBe(eb.facingRad);
    }
    // 没有 footBlockers 的地图（御膳房/普通房间）：PatrolUnit 追击数值与旧实现完全一致（直线朝目标，不被拉扯）。
    expect(CH01_KITCHEN_ROOM.footBlockers).toBeUndefined();
    expect(PLAIN_ROOM.footBlockers).toBeUndefined();
    const def = makeDef({ id: 'kitchen.test', path: [[3, 3]], speed: 100 });
    const unit = new PatrolUnit(PLAIN_ROOM, def);
    const start = unit.position;
    const target = { x: start.x + 200, y: start.y };
    unit.provoke(target);
    const dt = 0.05; // 100ms 封顶内
    unit.update({ player: target, playerVisible: false, playerPosture: 1, dtMs: dt * 1000 });
    const expectedStep = Math.max(100 * 1.7, CHASE_MIN_SPEED) * dt;
    expect(unit.position.x).toBeCloseTo(start.x + expectedStep, 8);
    expect(unit.position.y).toBe(start.y);
  });
});

describe('慈宁宫敌人半桥约束 · PatrolUnit 巡逻 / 追击 / 搜寻 / 回岗', () => {
  it('巡逻：沿 row43 安全带从西桥座走过西桥到池心台，全程不压栏杆', () => {
    const def = makeDef({ id: 'patrol.bridge', path: [[15, 43], [24, 43]], speed: 250 });
    const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
    let sawWestMid = false;
    let maxX = unit.position.x;
    for (const point of stepUnit(unit, { x: -99999, y: -99999 }, 450, { dtMs: 16 })) {
      expectEnemySafe(ROOM_OPEN, point, '巡逻过桥');
      expectBandWhenOverBridge(point, '巡逻过桥');
      if (Math.abs(point.x - WEST_GEOM.center.x) < 8 && Math.abs(point.y - 4176) < 1) sawWestMid = true;
      maxX = Math.max(maxX, point.x);
    }
    expect(sawWestMid).toBe(true);
    expect(maxX).toBeGreaterThanOrEqual(tileCenter(ROOM_OPEN, 24, 43).x - 6);
  });

  it('巡逻：路点落在 row42/44 栏杆带时被推到安全带内，仍可沿带过桥（不改原路点外的地面路径）', () => {
    // 起点 [15,42] 是桥座普通石面（不受影响）；跨桥段的路点 cols16–22 × row42 在栏杆带上，
    // 构造时被 enemyWaypoint 推到 y=4131（安全带内沿），整段仍能走到池心台 [23,42]。
    const def = makeDef({ id: 'patrol.rail-waypoint', path: [[15, 42], [23, 42]], speed: 250 });
    const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
    expect(unit.position).toEqual(tileCenter(ROOM_OPEN, 15, 42));
    let sawBridgeSafe = false;
    let maxX = unit.position.x;
    for (const point of stepUnit(unit, { x: -99999, y: -99999 }, 600, { dtMs: 16 })) {
      expectEnemySafe(ROOM_OPEN, point, '栏杆路点巡逻');
      expectBandWhenOverBridge(point, '栏杆路点巡逻');
      if (point.x > WEST_GEOM.image.left && point.x < WEST_GEOM.image.right) sawBridgeSafe = true;
      maxX = Math.max(maxX, point.x);
    }
    expect(sawBridgeSafe).toBe(true);
    expect(maxX).toBeGreaterThanOrEqual(tileCenter(ROOM_OPEN, 23, 42).x - 6);
  });

  it('被挑衅/追击：从西桥座跨两座半桥沿安全带追到东桥座并追上（provoke → advanceChase）', () => {
    const def = makeDef({ id: 'chase.bridge', path: [[15, 43]], speed: 100 });
    const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
    const target = tileCenter(ROOM_OPEN, 34, 43);
    unit.provoke(target);
    let sawWestMid = false;
    let sawCenterPath = false;
    let sawEastMid = false;
    let caughtAt = -1;
    for (let i = 0; i < 650; i += 1) {
      unit.update({ player: target, playerVisible: true, playerPosture: 1, dtMs: 16 });
      const point = unit.position;
      expectEnemySafe(ROOM_OPEN, point, '过桥追击');
      expectBandWhenOverBridge(point, '过桥追击');
      if (Math.abs(point.x - WEST_GEOM.center.x) < 10 && Math.abs(point.y - 4176) < 1) sawWestMid = true;
      if (point.x > 2208 && point.x < 2496 && Math.abs(point.y - 4176) < 1) sawCenterPath = true;
      if (Math.abs(point.x - EAST_GEOM.center.x) < 10 && Math.abs(point.y - 4176) < 1) sawEastMid = true;
      if (unit.caught) {
        caughtAt = i;
        break;
      }
    }
    expect(sawWestMid, '应经过西桥中央').toBe(true);
    expect(sawCenterPath, '应经过池心台').toBe(true);
    expect(sawEastMid, '应经过东桥中央').toBe(true);
    expect(unit.phase).toBe('chase');
    expect(caughtAt).toBeGreaterThan(0);
    expect(unit.caught).toBe(true);
    expect(Math.hypot(unit.position.x - target.x, unit.position.y - target.y)).toBeLessThan(40);
  });

  it('追击被栏杆挡时自动滑向安全带：目标在对岸桥座 row42 也能绕下安全带过两桥追上（advanceGreedy）', () => {
    // 敌人在西桥座 row42（普通石面 y4080），玩家在东桥座 row42（y4080）；直线水平追会撞上
    // 两座桥的上侧石栏带。约束后应先下到 row43 安全带，过桥后再回到 row42 目标。
    const def = makeDef({ id: 'chase.row42', path: [[15, 42]], speed: 100 });
    const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
    const target = tileCenter(ROOM_OPEN, 33, 42);
    unit.provoke(target);
    let sawWestOverBridge = false;
    let sawEastOverBridge = false;
    let caughtAt = -1;
    for (let i = 0; i < 900; i += 1) {
      unit.update({ player: target, playerVisible: true, playerPosture: 1, dtMs: 16 });
      const point = unit.position;
      expectEnemySafe(ROOM_OPEN, point, 'row42 追击绕栏杆');
      expectBandWhenOverBridge(point, 'row42 追击绕栏杆');
      if (point.x > WEST_GEOM.image.left && point.x < WEST_GEOM.image.right) sawWestOverBridge = true;
      if (point.x > EAST_GEOM.image.left && point.x < EAST_GEOM.image.right) sawEastOverBridge = true;
      if (unit.caught) {
        caughtAt = i;
        break;
      }
    }
    expect(sawWestOverBridge, '应经西桥安全带过桥').toBe(true);
    expect(sawEastOverBridge, '应经东桥安全带过桥').toBe(true);
    expect(caughtAt).toBeGreaterThan(0);
    expect(unit.caught).toBe(true);
    expect(Math.hypot(unit.position.x - target.x, unit.position.y - target.y)).toBeLessThan(40);
  });

  it('搜寻：丢失目标后进入 search，advanceGreedy 沿安全带继续追到最后目击点（跨栏杆带不压线）', () => {
    const def = makeDef({ id: 'search.bridge', path: [[15, 43]], speed: 220 });
    const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
    const target = tileCenter(ROOM_OPEN, 24, 42); // 池心台 row42：从西桥座斜穿需绕栏杆
    unit.provoke(target);
    let sawSearch = false;
    let sawReturn = false;
    let minSearchDistance = Number.POSITIVE_INFINITY;
    let searchBridgePoints = 0;
    for (let i = 0; i < 500; i += 1) {
      unit.update({ player: target, playerVisible: false, playerPosture: 1, dtMs: 16 });
      const point = unit.position;
      expectEnemySafe(ROOM_OPEN, point, '搜寻');
      expectBandWhenOverBridge(point, '搜寻');
      if (unit.phase === 'search') {
        sawSearch = true;
        minSearchDistance = Math.min(minSearchDistance, Math.hypot(point.x - target.x, point.y - target.y));
        if (point.x > WEST_GEOM.image.left && point.x < WEST_GEOM.image.right) searchBridgePoints += 1;
      }
      if (unit.phase === 'return') {
        sawReturn = true;
        break;
      }
    }
    expect(sawSearch).toBe(true);
    expect(sawReturn).toBe(true);
    expect(searchBridgePoints).toBeGreaterThan(0);
    expect(minSearchDistance).toBeLessThan(12); // 搜寻确实走到最后目击点
  });

  it('回岗：search 结束后 return 的 advanceWalk 用 BFS 绕过 row42 栏杆带，从池心台沿安全带回到西桥座岗位', () => {
    // 单路点岗位在西桥座 [15,42]（row42 普通石面）。被引到池心台 row42 后，直线回岗会撞上
    // 西桥上侧石栏；advanceWalk 的 BFS 必须跳过 row42/44 的桥格中心，改走 row43 安全带回岗。
    const def = makeDef({ id: 'return.bridge', path: [[15, 42]], speed: 0 });
    const unit = new PatrolUnit(ROOM_OPEN, def, CINING_ENEMY_FOOT);
    const target = tileCenter(ROOM_OPEN, 23, 42);
    unit.provoke(target);
    let sawSearch = false;
    let sawReturn = false;
    let sawReturnPatrol = false;
    let returnBridgePoints = 0;
    const phases: PatrolPhase[] = [];
    for (let i = 0; i < 900; i += 1) {
      unit.update({ player: target, playerVisible: false, playerPosture: 1, dtMs: 16 });
      const point = unit.position;
      expectEnemySafe(ROOM_OPEN, point, '回岗');
      expectBandWhenOverBridge(point, '回岗');
      if (phases.at(-1) !== unit.phase) phases.push(unit.phase);
      if (unit.phase === 'search') sawSearch = true;
      if (unit.phase === 'return') {
        sawReturn = true;
        if (point.x > WEST_GEOM.image.left && point.x < WEST_GEOM.image.right) returnBridgePoints += 1;
      }
      if (sawReturn && unit.phase === 'patrol') {
        sawReturnPatrol = true;
        break;
      }
    }
    expect(sawSearch).toBe(true);
    expect(sawReturn).toBe(true);
    expect(returnBridgePoints, '回岗应沿桥面安全带经过西桥').toBeGreaterThan(0);
    expect(sawReturnPatrol).toBe(true);
    const home = tileCenter(ROOM_OPEN, 15, 42);
    expect(Math.hypot(unit.position.x - home.x, unit.position.y - home.y)).toBeLessThan(1);
    expect(phases).toContain('chase');
    expect(phases).toContain('search');
    expect(phases).toContain('return');
    expect(phases.at(-1)).toBe('patrol');
  });

  it('advanceWalk 的 BFS 只把「放得下敌人脚盒」的格子当可走节点：row42/44 桥格被绕开，row43 可过桥', () => {
    const from = { col: 23, row: 42 }; // 池心台 row42
    const goal = { col: 15, row: 42 }; // 西桥座 row42
    // 第一跳必须是下到池心台 row43（row42 桥格中心都压上栏，不能当 BFS 节点）。
    const first = nextEnemyWalkTile(ROOM_OPEN, from, goal, CINING_ENEMY_FOOT);
    expect(first).toEqual({ col: 23, row: 43 });
    // 走一帧真实 BFS 步进：不会直接朝 row42 桥面走，也不会踩进任何 footBlocker。
    for (let col = 16; col <= 22; col += 1) {
      expect(enemyCanOccupy(ROOM_OPEN, tileCenter(ROOM_OPEN, col, 42), CINING_ENEMY_FOOT)).toBe(false);
      expect(enemyCanOccupy(ROOM_OPEN, tileCenter(ROOM_OPEN, col, 44), CINING_ENEMY_FOOT)).toBe(false);
      expect(enemyCanOccupy(ROOM_OPEN, tileCenter(ROOM_OPEN, col, 43), CINING_ENEMY_FOOT)).toBe(true);
    }
    // 闭桥房间桥格是水 o：BFS 应无路可走（不会因为约束把水当成可走）。
    expect(nextEnemyWalkTile(ROOM_CLOSED, from, goal, CINING_ENEMY_FOOT)).toBeNull();
    // 跨过西桥的下一步沿 row43 横移。
    expect(nextEnemyWalkTile(ROOM_OPEN, { col: 16, row: 43 }, goal, CINING_ENEMY_FOOT)).toEqual({ col: 15, row: 43 });
  });
});

describe('慈宁宫敌人半桥约束 · CiningEchoWalker 重映影', () => {
  it('映影沿 row43 安全带跨两桥走完全程（不压栏杆）', () => {
    const def = makeDef({ id: 'echo.bridge', path: [[19, 43], [29, 43]], speed: 240 });
    const walker = new CiningEchoWalker(ROOM_OPEN, def, { foot: CINING_ENEMY_FOOT });
    let sawWest = false;
    let sawEast = false;
    // 两点巡逻的一圈 = A→B→A（总长 20 格 / 240px/s ≈ 8s），不是到 B 就结束。
    runEcho(walker, 9000, 16, (point) => {
      expectEnemySafe(ROOM_OPEN, point, 'echo 过桥');
      expectBandWhenOverBridge(point, 'echo 过桥');
      if (Math.abs(point.x - WEST_GEOM.center.x) < 60 && point.y >= BAND_MIN && point.y <= BAND_MAX) sawWest = true;
      if (Math.abs(point.x - EAST_GEOM.center.x) < 60 && point.y >= BAND_MIN && point.y <= BAND_MAX) sawEast = true;
    });
    expect(sawWest).toBe(true);
    expect(sawEast).toBe(true);
    expect(walker.finished).toBe(true);
    expect(walker.legs).toBe(2);
  });

  it('映影原路经过 row42 栏杆带时会下到安全带绕行并到达对岸路点，不压栏杆不被卡死', () => {
    const def = makeDef({ id: 'echo.row42', path: [[15, 42], [23, 42]], speed: 240 });
    const walker = new CiningEchoWalker(ROOM_OPEN, def, { foot: CINING_ENEMY_FOOT });
    let sawBridgeSafe = false;
    let reachedCenterPath = false;
    runEcho(walker, 11_000, 16, (point) => {
      expectEnemySafe(ROOM_OPEN, point, 'echo row42 绕栏杆');
      expectBandWhenOverBridge(point, 'echo row42 绕栏杆');
      if (point.x > WEST_GEOM.image.left && point.x < WEST_GEOM.image.right) sawBridgeSafe = true;
      if (Math.hypot(point.x - tileCenter(ROOM_OPEN, 23, 42).x, point.y - tileCenter(ROOM_OPEN, 23, 42).y) < 8) {
        reachedCenterPath = true;
      }
    });
    expect(sawBridgeSafe).toBe(true);
    expect(reachedCenterPath).toBe(true);
    expect(walker.finished).toBe(true);
    expect(walker.legs).toBe(2);
  });

  it('映影路点落在 row44 栏杆带时被推到安全带内沿，垂直段仍在带内往返', () => {
    const def = makeDef({ id: 'echo.rail-point', path: [[19, 42], [19, 44]], speed: 200 });
    const walker = new CiningEchoWalker(ROOM_OPEN, def, { foot: CINING_ENEMY_FOOT });
    expect(walker.position).toEqual({ x: 1872, y: BAND_MIN });
    runEcho(walker, 3000, 16, (point) => {
      expectEnemySafe(ROOM_OPEN, point, 'echo 栏杆路点');
      expect(point.y).toBeGreaterThanOrEqual(BAND_MIN);
      expect(point.y).toBeLessThanOrEqual(BAND_MAX);
    });
    expect(walker.finished).toBe(true);
    expect(walker.legs).toBe(2);
  });
});

describe('慈宁宫敌人半桥约束 · 主角不回归 / 源码护栏', () => {
  it('主角行为不回归：同一房间 KITCHEN_PLAYER_FOOT 仍可站桥中、被上下栏杆钳在 [4131,4248]', () => {
    expect(canStandAt(ROOM_OPEN, WEST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(ROOM_OPEN, tileCenter(ROOM_OPEN, 19, 43), KITCHEN_PLAYER_FOOT)).toBe(true);
    let up = WEST_GEOM.center;
    for (let i = 0; i < 120; i += 1) {
      up = moveWithCollision(ROOM_OPEN, up, { x: 0, y: -1 }, KITCHEN_PLAYER_FOOT).position;
    }
    expect(up.y).toBe(BAND_MIN);
    let down = WEST_GEOM.center;
    for (let i = 0; i < 120; i += 1) {
      down = moveWithCollision(ROOM_OPEN, down, { x: 0, y: 1 }, KITCHEN_PLAYER_FOOT).position;
    }
    expect(down.y).toBe(BAND_MAX);
  });

  it('敌人所有移动都走同一份约束真值：patrol/echo 不复制栏杆常数，场景所有 PatrolUnit/Echo 都传 CINING_ENEMY_FOOT', () => {
    const patrol = readFileSync('src/map/core/patrol.ts', 'utf8');
    expect(patrol).toContain("from './enemy-motion'");
    expect(patrol).toContain('enemyWaypoint(');
    expect(patrol).toContain('enemyCanOccupy(');
    expect(patrol).toContain('nextEnemyWalkTile(');
    expect(patrol).toContain('slideAroundFootBlockers(');
    expect(patrol).toContain('blockerAtPoint(');
    expect(patrol).toContain("from '../player-foot'");
    // 禁止把桥贴图像素/世界坐标常数复制进敌人移动模块。
    for (const forbidden of ['railTopSourceY', 'railBottomSourceY', '4131', '4248', '4101', '4254', '4032', '4320']) {
      expect(patrol, `patrol.ts 不应硬编码 ${forbidden}`).not.toContain(forbidden);
    }

    const echo = readFileSync('src/map/core/cining-enemy-echo.ts', 'utf8');
    expect(echo).toContain("from './enemy-motion'");
    expect(echo).toContain('enemyWaypoint(');
    expect(echo).toContain('nextEnemyWalkTile(');
    expect(echo).toContain('slideAroundFootBlockers(');
    expect(echo).toContain('blockerAtPoint(');
    expect(echo).toContain('readonly foot?: FootBox');
    for (const forbidden of ['railTopSourceY', 'railBottomSourceY', '4131', '4248', '4101', '4254', '4032', '4320']) {
      expect(echo, `cining-enemy-echo.ts 不应硬编码 ${forbidden}`).not.toContain(forbidden);
    }

    const motion = readFileSync('src/map/core/enemy-motion.ts', 'utf8');
    expect(motion).toContain('blockerAtPoint');
    expect(motion).toContain("from './room'");
    for (const forbidden of ['railTopSourceY', 'railBottomSourceY', '4131', '4248', '4101', '4254', '4032', '4320']) {
      expect(motion, `enemy-motion.ts 不应硬编码 ${forbidden}`).not.toContain(forbidden);
    }

    const room = readFileSync('src/map/core/room.ts', 'utf8');
    expect(room).toContain('export function blockerAtPoint(');
    expect(room).toContain('return blockerAtPoint(room, feet, foot) === null;');

    const world = readFileSync('src/explore/features/enemies/field-enemies.ts', 'utf8');
    expect(world).toContain("import { CINING_ENEMY_FOOT } from '../../../map/player-foot';");
    const unitCalls = world.match(/new PatrolUnit\(/g) ?? [];
    expect(unitCalls).toHaveLength(3);
    expect(world.match(/new PatrolUnit\([^)]*CINING_ENEMY_FOOT\)/g) ?? []).toHaveLength(3);
    expect(world).toContain('new CiningEchoWalker(this.ctx.room, flower.def, { foot: CINING_ENEMY_FOOT })');

    const foot = readFileSync('src/map/player-foot.ts', 'utf8');
    expect(foot).toContain('export const ENEMY_FOOT: FootBox = { width: 66, height: 24, padding: 6 };');
    expect(foot).toContain('export const CINING_ENEMY_FOOT: FootBox = ENEMY_FOOT;');
  });
});
