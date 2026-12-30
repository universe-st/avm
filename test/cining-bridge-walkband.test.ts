import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CINING_BRIDGE_ART,
  ciningBridgeFootBand,
  ciningBridgeFootBlockers,
  ciningBridgeGeometry,
  footBoxIntersectsRect,
} from '../src/map/core/cining-bridge-geometry';
import { ciningBridgeSpan } from '../src/map/core/cining-puzzle';
import { moveWithCollision } from '../src/map/core/collision';
import { canStandAt, isWalkableTile, tileCenter } from '../src/map/core/room';
import { KITCHEN_PLAYER_FOOT } from '../src/map/player-foot';
import { CINING_GATES, ciningRoom } from '../src/map/rooms/ch01-cining';
import { newCiningState, type CiningState } from '../src/app/cining-state';
import type { MapPoint, RoomDef } from '../src/map/types';

/**
 * 慈宁宫半桥栏杆碰撞护栏（2026-12-20 邮件 uid=267）。
 *
 * 用户原话：「修改主角在桥上可行走的区域判定，让主角的脚不能站在桥两边的栏杆上。」
 * 贴图 1344×576 = 7×3 格（rows 42–44）的 2×；两座半桥共用一张图，石栏烘焙在图内：
 * - 上侧石栏源图 y∈[0,138)，桥面从 y=138（设计 69px）起；
 * - 下侧石栏源图 y∈[444,576)，望柱顶最高在 y≈446，桥面到 y=444（设计 222px）止。
 * 纯几何唯一真值 `cining-bridge-geometry.ts` 同时喂给 `ciningRoom().footBlockers`（碰撞）
 * 与 `CiningBridgeVisual`（摆放/渲染）。
 */

const TILE = 96;
const ORIGIN = { x: 0, y: 0 };
const WEST_SPAN = ciningBridgeSpan(CINING_GATES.westBridge)!;
const EAST_SPAN = ciningBridgeSpan(CINING_GATES.eastBridge)!;
const WEST_GEOM = ciningBridgeGeometry(WEST_SPAN, TILE, ORIGIN);
const EAST_GEOM = ciningBridgeGeometry(EAST_SPAN, TILE, ORIGIN);
const WEST_BAND = ciningBridgeFootBand(WEST_GEOM, KITCHEN_PLAYER_FOOT);
const EAST_BAND = ciningBridgeFootBand(EAST_GEOM, KITCHEN_PLAYER_FOOT);

function openBoth(): CiningState {
  const state = newCiningState();
  state.westDoor = true;
  state.eastDoor = true;
  state.westBridge = true;
  state.eastBridge = true;
  return state;
}

function openWestOnly(): CiningState {
  const state = newCiningState();
  state.westDoor = true;
  state.westBridge = true;
  return state;
}

function openEastOnly(): CiningState {
  const state = newCiningState();
  state.eastDoor = true;
  state.eastBridge = true;
  return state;
}

/** 从 start 沿单轴每步 ±step 走多次，返回最终脚底位置与是否曾被挡。 */
function pushAxis(
  room: RoomDef,
  start: MapPoint,
  axis: 'x' | 'y',
  delta: number,
  times: number,
): { position: MapPoint; blocked: boolean; blockedSteps: number } {
  let position = start;
  let blocked = false;
  let blockedSteps = 0;
  for (let i = 0; i < times; i += 1) {
    const result = moveWithCollision(
      room,
      position,
      axis === 'x' ? { x: delta, y: 0 } : { x: 0, y: delta },
      KITCHEN_PLAYER_FOOT,
    );
    position = result.position;
    if (result.blocked) {
      blocked = true;
      blockedSteps += 1;
    }
  }
  return { position, blocked, blockedSteps };
}

const OTHER_ROOM: RoomDef = {
  id: 'test-other-map',
  chapter: 'ch01',
  title: '其它地图',
  size: [8, 5],
  tileSize: TILE,
  origin: ORIGIN,
  ascii: [
    '########',
    '#......#',
    '#......#',
    '#......#',
    '########',
  ],
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

describe('慈宁宫半桥可行走带 · 纯几何唯一真值', () => {
  it('两座桥的贴图矩形/桥面矩形与 7×3 格及源图栏杆内沿一致', () => {
    expect(CINING_BRIDGE_ART).toMatchObject({
      sourceWidth: 1344,
      sourceHeight: 576,
      tileCols: 7,
      tileRows: 3,
      railTopSourceY: 138,
      railBottomSourceY: 444,
    });
    // 西桥 cols 16–22 × rows 42–44 → 1536..2208 × 4032..4320；东桥 cols 26–32 → 2496..3168。
    expect(WEST_GEOM.image).toEqual({ left: 1536, top: 4032, right: 2208, bottom: 4320 });
    expect(EAST_GEOM.image).toEqual({ left: 2496, top: 4032, right: 3168, bottom: 4320 });
    expect(WEST_GEOM.length).toBe(672);
    expect(WEST_GEOM.height).toBe(288);
    expect(WEST_GEOM.center).toEqual({ x: 1872, y: 4176 });
    expect(EAST_GEOM.center).toEqual({ x: 2832, y: 4176 });
    // 源图 y=138/444 × 设计缩放 0.5 → 设计 69 / 222px。
    expect(WEST_GEOM.railTopRatio).toBeCloseTo(138 / 576, 10);
    expect(WEST_GEOM.railBottomRatio).toBeCloseTo(444 / 576, 10);
    expect(WEST_GEOM.deck.top).toBe(4101);
    expect(WEST_GEOM.deck.bottom).toBe(4254);
    expect(WEST_GEOM.deck.top - WEST_GEOM.image.top).toBe(69);
    expect(WEST_GEOM.image.bottom - WEST_GEOM.deck.bottom).toBe(66);
    expect(EAST_GEOM.deck.top).toBe(WEST_GEOM.deck.top);
    expect(EAST_GEOM.deck.bottom).toBe(WEST_GEOM.deck.bottom);
    expect(WEST_GEOM.railTop).toEqual({ left: 1536, top: 4032, right: 2208, bottom: 4101 });
    expect(WEST_GEOM.railBottom).toEqual({ left: 1536, top: 4254, right: 2208, bottom: 4320 });
  });

  it('脚盒安全带：KITCHEN_PLAYER_FOOT（66×24 + padding 6）西/东桥一致，脚底 y∈[4131,4248]', () => {
    expect(KITCHEN_PLAYER_FOOT).toEqual({ width: 66, height: 24, padding: 6 });
    expect(WEST_BAND).toEqual({ minFeetY: 4131, maxFeetY: 4248 });
    expect(EAST_BAND).toEqual(WEST_BAND);
    // 安全带宽度 = 桥面 153px − 脚盒上探（height+pad=30）− 下探（pad=6）。
    expect(WEST_BAND.maxFeetY - WEST_BAND.minFeetY).toBe(117);
    expect(WEST_BAND.minFeetY - 30).toBe(WEST_GEOM.deck.top);
    expect(WEST_BAND.maxFeetY + 6).toBe(WEST_GEOM.deck.bottom);
  });

  it('脚盒/栏杆矩形相交是 AABB（含 padding），边界相接不算压入', () => {
    const railTop = WEST_GEOM.railTop;
    // 脚底 4131：脚盒（含 padding）上沿 4131-30=4101 == 上栏内沿，相接可站。
    expect(footBoxIntersectsRect({ x: 1872, y: 4131 }, KITCHEN_PLAYER_FOOT, railTop)).toBe(false);
    expect(footBoxIntersectsRect({ x: 1872, y: 4130.9 }, KITCHEN_PLAYER_FOOT, railTop)).toBe(true);
    // 脚底 4248：脚盒下沿 4248+6=4254 == 下栏内沿，相接可站；再下 0.1px 即压入。
    const railBottom = WEST_GEOM.railBottom;
    expect(footBoxIntersectsRect({ x: 1872, y: 4248 }, KITCHEN_PLAYER_FOOT, railBottom)).toBe(false);
    expect(footBoxIntersectsRect({ x: 1872, y: 4248.1 }, KITCHEN_PLAYER_FOOT, railBottom)).toBe(true);
  });
});

describe('慈宁宫半桥可行走带 · 碰撞判定（ciningRoom footBlockers + canStandAt + moveWithCollision）', () => {
  it('站在桥中间可行：两桥 row 43 的 7 格中心与桥面中心都可站', () => {
    const room = ciningRoom(openBoth());
    expect(room.footBlockers).toHaveLength(4); // 每桥 2 条石栏
    for (const cols of [[16, 17, 18, 19, 20, 21, 22], [26, 27, 28, 29, 30, 31, 32]] as const) {
      for (const col of cols) {
        const center = tileCenter(room, col, 43);
        expect(canStandAt(room, center, KITCHEN_PLAYER_FOOT), `桥中格 ${col},43`).toBe(true);
      }
    }
    expect(canStandAt(room, WEST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(room, EAST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(true);
    // 桥面安全带内靠近上/下内沿（但仍不压栏杆）也可站。
    expect(canStandAt(room, { x: WEST_GEOM.center.x, y: WEST_BAND.minFeetY }, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(room, { x: WEST_GEOM.center.x, y: WEST_BAND.maxFeetY }, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(room, { x: EAST_GEOM.center.x, y: EAST_BAND.minFeetY }, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(room, { x: EAST_GEOM.center.x, y: EAST_BAND.maxFeetY }, KITCHEN_PLAYER_FOOT)).toBe(true);
    // rows 42 / 44 的格心正压在上下石栏上：不再可站。
    expect(canStandAt(room, tileCenter(room, 19, 42), KITCHEN_PLAYER_FOOT)).toBe(false);
    expect(canStandAt(room, tileCenter(room, 19, 44), KITCHEN_PLAYER_FOOT)).toBe(false);
    expect(canStandAt(room, tileCenter(room, 29, 42), KITCHEN_PLAYER_FOOT)).toBe(false);
    expect(canStandAt(room, tileCenter(room, 29, 44), KITCHEN_PLAYER_FOOT)).toBe(false);
  });

  it.each([
    ['西半桥', WEST_GEOM, WEST_BAND],
    ['东半桥', EAST_GEOM, EAST_BAND],
  ] as const)('%s：向上/下靠栏杆被真正挡住，脚底 y 被钳在安全带内（脚不压栏杆）', (_name, geom, band) => {
    const room = ciningRoom(openBoth());
    const center = geom.center;
    const up = pushAxis(room, center, 'y', -1, 260);
    expect(up.blocked).toBe(true);
    expect(up.position.y).toBe(band.minFeetY);
    expect(canStandAt(room, up.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(room, { x: center.x, y: up.position.y - 0.1 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    // 脚盒上沿（含 padding）没有越过上栏底沿。
    expect(up.position.y - KITCHEN_PLAYER_FOOT.height - (KITCHEN_PLAYER_FOOT.padding ?? 0)).toBeGreaterThanOrEqual(geom.deck.top);

    const down = pushAxis(room, center, 'y', 1, 260);
    expect(down.blocked).toBe(true);
    expect(down.position.y).toBe(band.maxFeetY);
    expect(canStandAt(room, down.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(room, { x: center.x, y: down.position.y + 0.1 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    // 脚盒下沿（含 padding）没有越过下栏顶沿。
    expect(down.position.y + (KITCHEN_PLAYER_FOOT.padding ?? 0)).toBeLessThanOrEqual(geom.deck.bottom);
    // 斜向蹭栏杆也一样：x 可以滑，y 不能过线。
    let diag = center;
    for (let i = 0; i < 240; i += 1) {
      diag = moveWithCollision(room, diag, { x: -1, y: -1 }, KITCHEN_PLAYER_FOOT).position;
    }
    expect(diag.y).toBeGreaterThanOrEqual(band.minFeetY);
    expect(diag.x).toBeGreaterThanOrEqual(geom.image.left + 39);
    expect(canStandAt(room, diag, KITCHEN_PLAYER_FOOT)).toBe(true);
  });

  it('两桥都生效：仅西桥 / 仅东桥各自只挡自己的栏杆；两桥都开时两桥都挡', () => {
    const west = ciningRoom(openWestOnly());
    expect(west.footBlockers).toEqual(ciningBridgeFootBlockers(WEST_SPAN, TILE, ORIGIN));
    expect(canStandAt(west, WEST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(west, { x: WEST_GEOM.center.x, y: 4080 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    expect(canStandAt(west, { x: WEST_GEOM.center.x, y: 4290 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    // 东桥没升起（水）：连桥中也不可站。
    expect(canStandAt(west, EAST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(false);

    const east = ciningRoom(openEastOnly());
    expect(east.footBlockers).toEqual(ciningBridgeFootBlockers(EAST_SPAN, TILE, ORIGIN));
    expect(canStandAt(east, EAST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(east, { x: EAST_GEOM.center.x, y: 4080 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    expect(canStandAt(east, { x: EAST_GEOM.center.x, y: 4290 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    expect(canStandAt(east, WEST_GEOM.center, KITCHEN_PLAYER_FOOT)).toBe(false);

    const both = ciningRoom(openBoth());
    expect(both.footBlockers).toEqual([
      ...ciningBridgeFootBlockers(WEST_SPAN, TILE, ORIGIN),
      ...ciningBridgeFootBlockers(EAST_SPAN, TILE, ORIGIN),
    ]);
    for (const geom of [WEST_GEOM, EAST_GEOM]) {
      expect(canStandAt(both, geom.center, KITCHEN_PLAYER_FOOT)).toBe(true);
      expect(canStandAt(both, { x: geom.center.x, y: 4080 }, KITCHEN_PLAYER_FOOT)).toBe(false);
      expect(canStandAt(both, { x: geom.center.x, y: 4290 }, KITCHEN_PLAYER_FOOT)).toBe(false);
    }
  });

  it('桥降下（未升起）或门未开时仍是水 o：整座桥 21 格不可走、也站不上去', () => {
    for (const [label, tiles, make, geom] of [
      ['西桥', CINING_GATES.westBridge, () => { const s = newCiningState(); s.westDoor = true; return s; }, WEST_GEOM],
      ['东桥', CINING_GATES.eastBridge, () => { const s = newCiningState(); s.eastDoor = true; return s; }, EAST_GEOM],
    ] as const) {
      const state = make();
      const room = ciningRoom(state);
      expect(room.footBlockers).toEqual([]);
      for (const [col, row] of tiles) {
        expect(isWalkableTile(room, col, row), `${label} ${col},${row} 应为水`).toBe(false);
        expect(room.ascii[row]?.[col], `${label} ${col},${row} 字符`).toBe('o');
      }
      expect(canStandAt(room, geom.center, KITCHEN_PLAYER_FOOT)).toBe(false);
      // 桥升了但门没开也不算数：仍为水 o。
      state.westBridge = true;
      state.eastBridge = true;
      const forged = ciningRoom(state);
      if (label === '西桥' && !state.westDoor) {
        expect(isWalkableTile(forged, 19, 43)).toBe(false);
        expect(canStandAt(forged, geom.center, KITCHEN_PLAYER_FOOT)).toBe(false);
      }
      if (label === '东桥' && !state.eastDoor) {
        expect(isWalkableTile(forged, 29, 43)).toBe(false);
        expect(canStandAt(forged, geom.center, KITCHEN_PLAYER_FOOT)).toBe(false);
      }
    }
  });

  it('其它地图/其它地面不受影响：无 footBlockers 的房间自由行走；桥外石面/池心台照常可走', () => {
    // 其它地图：同尺寸脚盒可在 3 行开阔地自由上下左右走，不出现「贴栏杆」误挡。
    expect(OTHER_ROOM.footBlockers).toBeUndefined();
    const otherCenter = tileCenter(OTHER_ROOM, 4, 2);
    expect(canStandAt(OTHER_ROOM, otherCenter, KITCHEN_PLAYER_FOOT)).toBe(true);
    const up = pushAxis(OTHER_ROOM, otherCenter, 'y', -4, 40);
    const down = pushAxis(OTHER_ROOM, otherCenter, 'y', 4, 40);
    // 只在普通墙边被挡（脚盒上沿贴 row1 顶边 96+30、下沿贴 row3 底边 384-6），没有桥栏式额外限制。
    expect(up.position.y).toBe(128);
    expect(down.position.y).toBe(376);
    expect(canStandAt(OTHER_ROOM, up.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(canStandAt(OTHER_ROOM, down.position, KITCHEN_PLAYER_FOOT)).toBe(true);

    const room = ciningRoom(openBoth());
    // 桥两端桥座/池心台/南岸等普通石面仍可站可走。
    for (const [col, row] of [
      [15, 42], [15, 43], [15, 44],
      [23, 42], [23, 43], [23, 44],
      [33, 42], [33, 43], [33, 44],
      [24, 43], [24, 53], [19, 48], [29, 48],
    ] as const) {
      expect(canStandAt(room, tileCenter(room, col, row), KITCHEN_PLAYER_FOOT), `普通地面 ${col},${row}`).toBe(true);
    }
    // 去掉 footBlockers 后同一桥面 row42 格心又能站——证明挡住它的是栏杆禁区而非其它规则。
    expect(canStandAt({ ...room, footBlockers: undefined }, tileCenter(room, 19, 42), KITCHEN_PLAYER_FOOT)).toBe(true);
  });

  it('过桥路线：桥端 → 桥中央 → 池心台 → 东桥 → 东桥座，全程顺畅；也从 rows 42 被挡后能下到安全带再过桥', () => {
    const room = ciningRoom(openBoth());
    // 1) row 43 正中横穿两桥，每步都能走且不被挡。
    let position: MapPoint = tileCenter(room, 15, 43);
    const target: MapPoint = tileCenter(room, 34, 43);
    const visited = { westMid: false, centerPath: false, eastMid: false };
    let blockedSteps = 0;
    let guard = 0;
    while (position.x < target.x && guard < 1000) {
      guard += 1;
      const step = Math.min(4, target.x - position.x);
      const result = moveWithCollision(room, position, { x: step, y: 0 }, KITCHEN_PLAYER_FOOT);
      if (result.blocked) blockedSteps += 1;
      position = result.position;
      if (Math.abs(position.x - WEST_GEOM.center.x) <= 2) visited.westMid = true;
      if (Math.abs(position.x - tileCenter(room, 24, 43).x) <= 2) visited.centerPath = true;
      if (Math.abs(position.x - EAST_GEOM.center.x) <= 2) visited.eastMid = true;
    }
    expect(blockedSteps).toBe(0);
    expect(position.x).toBe(target.x);
    expect(visited).toEqual({ westMid: true, centerPath: true, eastMid: true });
    expect(canStandAt(room, position, KITCHEN_PLAYER_FOOT)).toBe(true);

    // 2) 从西桥座 row 42 直冲桥面会在栏杆前被挡（不能踩上栏杆），
    //    下移到 row 43 安全带后即可正常走上桥并到桥中央。
    const fromRow42 = tileCenter(room, 15, 42);
    const pushedRight = pushAxis(room, fromRow42, 'x', 1, 200);
    expect(pushedRight.blocked).toBe(true);
    expect(pushedRight.position.x).toBeLessThanOrEqual(WEST_GEOM.image.left - 39);
    expect(pushedRight.position.x).toBe(WEST_GEOM.image.left - 39); // 1497：脚盒右沿贴住桥左端，未压上栏杆
    const downToBand = pushAxis(room, pushedRight.position, 'y', 1, 96); // 4080 → 4176
    expect(downToBand.position.y).toBe(4176); // row 43 中心
    expect(canStandAt(room, downToBand.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    const ontoBridge = pushAxis(room, downToBand.position, 'x', 4, 140);
    expect(ontoBridge.blocked).toBe(false);
    expect(ontoBridge.position.x).toBeGreaterThan(WEST_GEOM.center.x);
    expect(ontoBridge.position.x).toBeLessThanOrEqual(tileCenter(room, 24, 43).x);
  });
});

describe('慈宁宫半桥可行走带 · 像素/源码护栏（美术与判定同源）', () => {
  it('bridge.webp 实测栏杆内沿与 CINING_BRIDGE_ART 同量级（改图必须同步几何）', () => {
    const out = execFileSync('python3', [join(process.cwd(), 'tools/check-cining-bridge-band.py'), '--json'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    });
    const report = JSON.parse(out.trim().split('\n').at(-1) ?? '{}') as {
      ok: boolean;
      width: number;
      height: number;
      topSeamRow: number;
      finialTopRow: number;
      failures: string[];
    };
    expect(report.failures).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.width).toBe(CINING_BRIDGE_ART.sourceWidth);
    expect(report.height).toBe(CINING_BRIDGE_ART.sourceHeight);
    // 上栏底沿暗缝（实测 y≈133）之后才是桥面；常量取 138（暗缝下 2–8px 的安全余量），不早于暗缝。
    expect(CINING_BRIDGE_ART.railTopSourceY).toBeGreaterThan(report.topSeamRow);
    expect(CINING_BRIDGE_ART.railTopSourceY).toBeLessThanOrEqual(report.topSeamRow + 12);
    // 下栏望柱最高点（实测 y≈446）；常量取 444（比最高望柱再高 2px 的安全余量）。
    expect(CINING_BRIDGE_ART.railBottomSourceY).toBeLessThanOrEqual(report.finialTopRow);
    expect(CINING_BRIDGE_ART.railBottomSourceY).toBeGreaterThanOrEqual(report.finialTopRow - 8);
    // 安全带在两条栏杆之间（不重叠、不越界）。
    expect(CINING_BRIDGE_ART.railTopSourceY).toBeLessThan(CINING_BRIDGE_ART.railBottomSourceY);
    expect(CINING_BRIDGE_ART.railBottomSourceY).toBeLessThan(CINING_BRIDGE_ART.sourceHeight);
  });

  it('美术摆放与碰撞禁区都读 cining-bridge-geometry：CiningBridgeVisual 不再自算贴图矩形', () => {
    // 通用半桥视觉已迁到 explore/features/puzzles/bridge-seat-visual.ts（同一唯一实现）。
    const art = readFileSync('src/explore/features/puzzles/bridge-seat-visual.ts', 'utf8');
    const start = art.indexOf('export class BridgeVisual');
    const end = art.indexOf('export class DoubleBoltsVisual', start);
    const body = art.slice(start, end);
    expect(body).toContain('bridgeGeometry(bridge, tileSize, origin');
    expect(body).toContain('setDisplaySize(length, deckH)');
    expect(body).not.toContain('bridge.from[0]');
    expect(body).not.toContain('bridge.to[0]');

    const cining = readFileSync('src/map/rooms/ch01-cining.ts', 'utf8');
    expect(cining).toContain("from '../core/cining-bridge-geometry'");
    expect(cining).toContain('ciningBridgeFootBlockers(span, CINING_ROOM.tileSize, CINING_ROOM.origin)');
    expect(cining).toContain('footBlockers: ciningBridgeBlockers(westDeck, eastDeck)');

    const room = readFileSync('src/map/core/room.ts', 'utf8');
    expect(room).toContain('room.footBlockers');
    expect(room).toContain('right > blocker.left && left < blocker.right && bottom > blocker.top && top < blocker.bottom');

    // 既有护栏仍要求资源 key 走 keys.ts、贴图按 7×3 整格显示；这里同时锁定源图尺寸与几何常量一致。
    const main = readFileSync('test/cining-puzzle-art-assets.test.ts', 'utf8');
    expect(main).toContain('1344×576');
    // 常量唯一真值在 gate-geometry.ts；旧文件保留导出别名。
    const geometry =
      readFileSync('src/map/core/cining-bridge-geometry.ts', 'utf8') +
      readFileSync('src/explore/features/puzzles/gate-geometry.ts', 'utf8');
    expect(geometry).toContain('sourceWidth: 1344');
    expect(geometry).toContain('sourceHeight: 576');
    expect(geometry).toContain('tileCols: 7');
    expect(geometry).toContain('tileRows: 3');
  });
});
