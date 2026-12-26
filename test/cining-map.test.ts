import { describe, expect, it } from 'vitest';
import {
  CINING_CHESTS,
  CINING_GATES,
  CINING_LION_TARGET,
  CINING_PATROL_IDS,
  CINING_POINTS,
  CINING_PROPS,
  CINING_ROOM,
  CINING_ROOM_ASCII,
  CINING_TERRAIN,
  CINING_TREES,
  CINING_WATERWORKS,
  CINING_ZONES,
  ciningPatrol,
  ciningRoom,
  validateCiningData,
  type CiningRoomState,
} from '../src/map/rooms/ch01-cining';
import { canBackstab } from '../src/map/core/ambush';
import {
  areCiningLionsAligned,
  CINING_LION_INITIAL,
  CINING_LION_TARGET as PUZZLE_LION_TARGET,
} from '../src/map/core/cining-puzzle';
import { CHASE_MIN_SPEED, PatrolUnit } from '../src/map/core/patrol';
import {
  isWalkableTile,
  reachableTiles,
  tileAt,
  tileCenter,
  validateRoom,
} from '../src/map/core/room';
import { WALK_SPEED, SNEAK_SPEED } from '../src/map/core/kitchen-movement';
import {
  angleOf,
  hasLineOfSight,
  isAngleInCone,
  tileKey,
} from '../src/map/core/vision';
import type { MapPoint, PatrolDef, RoomDef } from '../src/map/types';

/* ------------------------------------------------------------------ *
 * 工具
 * ------------------------------------------------------------------ */

const W = 48;
const H = 72;
const SOLVED = [...PUZZLE_LION_TARGET];
const UNSOLVED = [...CINING_LION_INITIAL];

function stateOf(mask: number, solved: boolean): CiningRoomState & { lions: readonly number[] } {
  return {
    westDoor: Boolean(mask & 1),
    eastDoor: Boolean(mask & 2),
    westBridge: Boolean(mask & 4),
    eastBridge: Boolean(mask & 8),
    northOpen: Boolean(mask & 16),
    lions: solved ? SOLVED : UNSOLVED,
  };
}

const ALL_OPEN_SOLVED: CiningRoomState & { lions: readonly number[] } = {
  westDoor: true,
  eastDoor: true,
  westBridge: true,
  eastBridge: true,
  northOpen: true,
  lions: SOLVED,
};

const CLOSED: CiningRoomState & { lions: readonly number[] } = {
  westDoor: false,
  eastDoor: false,
  westBridge: false,
  eastBridge: false,
  northOpen: false,
  lions: UNSOLVED,
};

const isFloorChar = (ch: string | undefined): boolean => ch === '.' || ch === '~' || ch === 'P';
const tc = (room: RoomDef, c: number, r: number): MapPoint => tileCenter(room, c, r);

interface SweepSample {
  readonly x: number;
  readonly y: number;
  readonly facing: number;
  readonly phase: string;
}

/** 让一只巡逻按 PatrolUnit 真实规则跑一段时长，按位置/朝向去重后采样。 */
function sweepPatrol(room: RoomDef, def: PatrolDef, durationMs: number, dtMs = 100): SweepSample[] {
  const unit = new PatrolUnit(room, def);
  const samples: SweepSample[] = [];
  const seen = new Set<string>();
  const push = (): void => {
    const s = unit.snapshot;
    const key = `${Math.round(s.position.x / 8)}|${Math.round(s.position.y / 8)}|${Math.round(s.facingRad * 30)}`;
    if (seen.has(key)) return;
    seen.add(key);
    samples.push({ x: s.position.x, y: s.position.y, facing: s.facingRad, phase: s.phase });
  };
  push();
  const steps = Math.ceil(durationMs / dtMs);
  for (let i = 0; i < steps; i += 1) {
    unit.update({ player: { x: -999999, y: -999999 }, playerVisible: false, playerPosture: 0, dtMs });
    push();
  }
  return samples;
}

/** 一组巡逻里，某格是否在某采样时刻被某只巡逻的视锥真正看见（角度 + 射程 + 视线）。 */
function visibleFromSample(room: RoomDef, sample: SweepSample, def: PatrolDef, cell: readonly [number, number]): boolean {
  const center = tc(room, cell[0], cell[1]);
  const rangePx = def.vision.rangeTiles * room.tileSize;
  const dist = Math.hypot(center.x - sample.x, center.y - sample.y);
  if (dist > rangePx) return false;
  if (dist <= 0.001) return true;
  const angle = angleOf(center.x - sample.x, center.y - sample.y);
  if (!isAngleInCone(angle, sample.facing, def.vision.fovDeg)) return false;
  return hasLineOfSight(room, { x: sample.x, y: sample.y }, center);
}

/** 全图巡逻扫掠：每格是否曾在任意时刻落在任何巡逻视锥内（“会被看见”）。 */
let cachedDanger: { room: RoomDef; danger: ReadonlySet<string>; samplesByPatrol: Map<string, SweepSample[]> } | null = null;

function patrolDanger(): { room: RoomDef; danger: ReadonlySet<string>; samplesByPatrol: Map<string, SweepSample[]> } {
  if (cachedDanger) return cachedDanger;
  const room = ciningRoom(ALL_OPEN_SOLVED);
  const danger = new Set<string>();
  const samplesByPatrol = new Map<string, SweepSample[]>();
  const patrols = CINING_ROOM.patrols ?? [];
  for (const def of patrols) {
    const samples = sweepPatrol(room, def, 140_000, 100);
    samplesByPatrol.set(def.id, samples);
    const rangePx = def.vision.rangeTiles * room.tileSize;
    const reachTiles = Math.ceil(def.vision.rangeTiles) + 1;
    for (const s of samples) {
      const pc = Math.floor(s.x / room.tileSize);
      const pr = Math.floor(s.y / room.tileSize);
      for (let r = Math.max(0, pr - reachTiles); r <= Math.min(H - 1, pr + reachTiles); r += 1) {
        for (let c = Math.max(0, pc - reachTiles); c <= Math.min(W - 1, pc + reachTiles); c += 1) {
          if (!isWalkableTile(room, c, r)) continue;
          const key = tileKey(c, r);
          if (danger.has(key)) continue;
          const center = { x: c * room.tileSize + room.tileSize / 2, y: r * room.tileSize + room.tileSize / 2 };
          const dist = Math.hypot(center.x - s.x, center.y - s.y);
          if (dist > rangePx) continue;
          if (dist > 0.001 && !isAngleInCone(angleOf(center.x - s.x, center.y - s.y), s.facing, def.vision.fovDeg)) continue;
          if (!hasLineOfSight(room, { x: s.x, y: s.y }, center)) continue;
          danger.add(key);
        }
      }
    }
  }
  cachedDanger = { room, danger, samplesByPatrol };
  return cachedDanger;
}

/* ------------------------------------------------------------------ *
 * 1) 结构与数据契约
 * ------------------------------------------------------------------ */

describe('C1 慈宁宫地图：结构与契约', () => {
  it('48×72 / 96px 一格 / 原点 (0,0) / 单一出生点朝上', () => {
    expect(CINING_ROOM.id).toBe('ch01.cining');
    expect(CINING_ROOM.title).toBe('慈宁宫');
    expect(CINING_ROOM.size).toEqual([48, 72]);
    expect(CINING_ROOM.tileSize).toBe(96);
    expect(CINING_ROOM.origin).toEqual({ x: 0, y: 0 });
    // 邮件 uid=266：进入慈宁宫的初始站位改到南夹道最南端通御膳房的三格门洞中央格 [24,70]，朝上。
    expect(CINING_ROOM.spawn).toEqual({ at: [24, 70], facing: 'up' });
    expect(CINING_ROOM.ascii).toBe(CINING_ROOM_ASCII);
    expect(CINING_ROOM_ASCII).toHaveLength(72);
    for (const line of CINING_ROOM_ASCII) expect(line).toHaveLength(48);
    expect(CINING_ROOM_ASCII.join('').replace(/[^P]/g, '')).toHaveLength(1);
    expect(CINING_ROOM_ASCII[70]![24]).toBe('P');
    expect(CINING_ROOM_ASCII[69]![24]).toBe('.');
    expect(CINING_ROOM_ASCII[66]![24]).toBe('.');
    expect(CINING_ROOM.spawn.facing).toBe('up');
  });

  it('通过通用 validateRoom 与本文件 validateCiningData', () => {
    expect(validateRoom(CINING_ROOM)).toEqual([]);
    expect(validateCiningData()).toEqual([]);
  });

  it('墙 / 门 / 桥 / 水的地表与 ascii 逐格对拍', () => {
    expect(CINING_TERRAIN).toHaveLength(72);
    const valid = new Set(['x', 's', 'o', 'g', 'f', 'w', 'b', 'd', 't', 'm']);
    const allowedTile = new Set(['#', '.', '~', 'P', '=', 'o']);
    const bridgeKeys = new Set([...CINING_GATES.westBridge, ...CINING_GATES.eastBridge].map(([c, r]) => tileKey(c, r)));
    const doorKeys = new Set(
      [...CINING_GATES.westDoor, ...CINING_GATES.eastDoor, ...CINING_GATES.latch, ...CINING_GATES.northArch].map(([c, r]) => tileKey(c, r)),
    );
    for (let r = 0; r < H; r += 1) {
      const tline = CINING_TERRAIN[r]!;
      expect(tline).toHaveLength(W);
      for (let c = 0; c < W; c += 1) {
        const ch = CINING_ROOM_ASCII[r]![c]!;
        const t = tline[c]!;
        expect(allowedTile.has(ch), `ascii ${c},${r}=${ch}`).toBe(true);
        expect(valid.has(t), `terrain ${c},${r}=${t}`).toBe(true);
        const key = tileKey(c, r);
        if (ch === '#') {
          expect(t, `wall ${c},${r}`).toBe('x');
          if (r === 0 || c === 0 || r === H - 1 || c === W - 1) expect(ch).toBe('#');
        } else {
          expect(t, `walkable-not-x ${c},${r}`).not.toBe('x');
        }
        if (bridgeKeys.has(key)) {
          expect(ch, `bridge canonical ${c},${r}`).toBe('.');
          expect(t, `bridge terrain ${c},${r}`).toBe('b');
        }
        if (doorKeys.has(key)) {
          expect(ch, `door canonical ${c},${r}`).toBe('=');
          expect(t, `door terrain ${c},${r}`).toBe('d');
        }
      }
    }
    // 水：断桥池 + 庭心水池都是 terrain w（桥面地基除外）
    for (let r = 39; r <= 47; r += 1) {
      for (let c = 16; c <= 32; c += 1) {
        if (c >= 23 && c <= 25) continue;
        const t = CINING_TERRAIN[r]![c];
        expect(t, `断桥池 ${c},${r}`).toBe(bridgeKeys.has(tileKey(c, r)) ? 'b' : 'w');
      }
    }
    for (let r = 22; r <= 25; r += 1) for (let c = 21; c <= 27; c += 1) {
      expect(CINING_TERRAIN[r]![c], `庭心池 ${c},${r}`).toBe('w');
      expect(CINING_ROOM_ASCII[r]![c], `庭心池 ascii ${c},${r}`).toBe('o');
    }
  });

  it('参考坐标全部落在计划的格上', () => {
    const floor = (c: number, r: number): boolean => isFloorChar(CINING_ROOM_ASCII[r]![c]);
    expect(floor(24, 66)).toBe(true); // 南夹道中段
    expect(floor(24, 70)).toBe(true); // 南入口门洞中央 P（通御膳房，邮件 uid=266）
    expect(floor(24, 53)).toBe(true); // 三岔
    expect(floor(24, 43)).toBe(true); // 池心台 B
    expect(floor(15, 43)).toBe(true); // W 石花桥座
    expect(floor(33, 43)).toBe(true); // E 铜铃桥座
    expect(CINING_ROOM_ASCII[38]![24]).toBe('='); // N 双闩门
    expect(CINING_ROOM_ASCII[14]![24]).toBe('='); // L 北拱门
    expect(floor(28, 4)).toBe(true); // X 出口格
    expect(floor(28, 5)).toBe(true); // 出口可站格
    expect(floor(24, 39)).toBe(true); // 双闩门前可站格
    expect(floor(12, 48)).toBe(true); // 镜前
    expect(floor(8, 49)).toBe(true); // 漏窗
    expect(floor(36, 48)).toBe(true); // 铃门锁位
    // 四狮基座（不可站，`o`）
    for (const [c, r] of [[20, 19], [28, 19], [28, 27], [20, 27]] as const) {
      expect(CINING_ROOM_ASCII[r]![c]).toBe('o');
    }
    // sightBlockers 只有 #（o 是挡路不挡视线）
    expect(CINING_ROOM.sightBlockers).toEqual(['#']);
  });
});

/* ------------------------------------------------------------------ *
 * 2) CINING_POINTS / CINING_GATES / 树 / 水槽 / 分区
 * ------------------------------------------------------------------ */

describe('C1 慈宁宫地图：点位、门格与机关数据', () => {
  it('CINING_POINTS 坐标与契约一致（裸 [col,row]）', () => {
    expect(CINING_POINTS.mirror).toEqual([12, 48]);
    expect(CINING_POINTS.echo).toEqual([8, 49]);
    expect(CINING_POINTS.lock).toEqual([36, 48]);
    expect(CINING_POINTS.westBridge).toEqual([15, 43]);
    expect(CINING_POINTS.eastBridge).toEqual([33, 43]);
    expect(CINING_POINTS.northGate).toEqual([24, 39]);
    expect(CINING_POINTS.exit).toEqual([28, 5]);
    expect(CINING_POINTS.keyFallback).toEqual([36, 49]);
    expect(CINING_POINTS.kitchenReturn).toEqual([24, 70]);
    expect(CINING_POINTS.lions).toEqual([[20, 19], [28, 19], [28, 27], [20, 27]]);
    for (const key of ['mirror', 'echo', 'lock', 'westBridge', 'eastBridge', 'northGate', 'exit', 'keyFallback', 'kitchenReturn'] as const) {
      const [c, r] = CINING_POINTS[key];
      expect(isWalkableTile(CINING_ROOM, c, r), `${key} 可站`).toBe(true);
    }
    for (const [c, r] of CINING_POINTS.lions) {
      expect(tileAt(CINING_ROOM, c, r)?.char).toBe('o');
    }
  });

  it('CINING_GATES 各集合逐格精确（门/桥/双闩/北拱门/倒影）', () => {
    const rect = (c0: number, r0: number, c1: number, r1: number): [number, number][] => {
      const out: [number, number][] = [];
      for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) out.push([c, r]);
      return out;
    };
    const norm = (cells: readonly (readonly [number, number])[]): string[] =>
      cells.map(([c, r]) => `${c},${r}`).sort();
    expect(norm(CINING_GATES.westDoor)).toEqual(norm(rect(11, 47, 13, 47)));
    expect(norm(CINING_GATES.eastDoor)).toEqual(norm(rect(35, 47, 37, 47)));
    expect(norm(CINING_GATES.westBridge)).toEqual(norm(rect(16, 42, 22, 44)));
    expect(norm(CINING_GATES.eastBridge)).toEqual(norm(rect(26, 42, 32, 44)));
    expect(norm(CINING_GATES.latch)).toEqual(norm(rect(23, 36, 25, 38)));
    expect(norm(CINING_GATES.northGate)).toEqual(norm(rect(23, 36, 25, 38))); // C4 bolts / C2 map
    expect(norm(CINING_GATES.northArch)).toEqual(norm(rect(23, 14, 25, 14)));
    expect(norm(CINING_GATES.reflection)).toEqual(norm([...rect(16, 42, 22, 44), ...rect(26, 42, 32, 44)]));
    expect(CINING_GATES.westBridge).toHaveLength(21);
    expect(CINING_GATES.eastBridge).toHaveLength(21);
    expect(CINING_GATES.latch).toHaveLength(9);
    expect(CINING_GATES.northArch).toHaveLength(3);
    // 桥面宽度 3 行（rows 42–44），两侧对称等距于石堤 cols23–25
    for (const r of [42, 43, 44]) {
      expect(CINING_ROOM_ASCII[r]![22]).toBe('.');
      expect(CINING_ROOM_ASCII[r]![23]).toBe('.');
      expect(CINING_ROOM_ASCII[r]![25]).toBe('.');
      expect(CINING_ROOM_ASCII[r]![26]).toBe('.');
      expect(CINING_ROOM_ASCII[r]![15]).toBe('.');
      expect(CINING_ROOM_ASCII[r]![33]).toBe('.');
    }
  });

  it('只有西 bloom、东 bare 两株海棠（北庭无树）/ 定向水槽 / 分区', () => {
    expect(CINING_TREES.map((t) => [t.id, t.state])).toEqual([
      ['tree.west', 'bloom'],
      ['tree.east', 'bare'],
    ]);
    expect(CINING_TREES[0]!.at).toEqual([8, 54]);
    expect(CINING_TREES[1]!.at).toEqual([43, 56]);
    expect(CINING_TREES).toHaveLength(2);
    expect(CINING_TREES.some((t) => (t.id as string) === 'tree.north' || (t.state as string) === 'reflection')).toBe(false);
    // 两株都是实体树：树座在花圃 `o` 里；不得再出现北池倒影状态。
    for (const t of CINING_TREES) {
      expect(tileAt(CINING_ROOM, t.at[0], t.at[1])?.char).toBe('o');
    }

    expect(CINING_WATERWORKS.map((w) => [w.from, w.to])).toEqual([[0, 1], [1, 2], [2, 3], [3, 0]]);
    const all = new Set<string>();
    for (const w of CINING_WATERWORKS) {
      expect(w.tiles.length).toBeGreaterThanOrEqual(4);
      for (const [c, r] of w.tiles) {
        expect(isFloorChar(CINING_ROOM_ASCII[r]![c]), `水槽 ${c},${r}`).toBe(true);
        expect(all.has(`${c},${r}`), `水槽重复 ${c},${r}`).toBe(false);
        all.add(`${c},${r}`);
        expect(CINING_POINTS.lions.some(([lc, lr]) => lc === c && lr === r)).toBe(false);
      }
    }
    // 每段水槽方向 = 该狮的正解朝向（NW→E, NE→S, SE→W, SW→N）
    expect(CINING_LION_TARGET).toEqual([1, 2, 3, 0]);
    expect(CINING_LION_TARGET).toEqual([...PUZZLE_LION_TARGET]);

    expect(CINING_ZONES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CINING_ZONES.map((z) => z.id)).size).toBe(CINING_ZONES.length);
    for (const z of CINING_ZONES) {
      const [c0, r0, c1, r1] = z.rect;
      expect(c0).toBeGreaterThanOrEqual(0);
      expect(r0).toBeGreaterThanOrEqual(0);
      expect(c1).toBeLessThan(W);
      expect(r1).toBeLessThan(H);
      expect(c0).toBeLessThanOrEqual(c1);
      expect(r0).toBeLessThanOrEqual(r1);
      expect(z.title.length).toBeGreaterThan(0);
    }
    // 关键地标落在对应分区
    const zoneOf = (c: number, r: number): string | undefined =>
      CINING_ZONES.find((z) => c >= z.rect[0] && c <= z.rect[2] && r >= z.rect[1] && r <= z.rect[3])?.id;
    expect(zoneOf(24, 66)).toBe('southAlley');
    expect(zoneOf(24, 53)).toBe('southBank');
    expect(zoneOf(24, 43)).toBe('brokenPool');
    expect(zoneOf(12, 48)).toBe('westGarden');
    expect(zoneOf(36, 48)).toBe('eastGarden');
    expect(zoneOf(24, 33)).toBe('forecourt');
    expect(zoneOf(20, 19)).toBe('lionCourt');
    expect(zoneOf(28, 4)).toBe('exit');
  });
});

/* ------------------------------------------------------------------ *
 * 3) 全状态矩阵：门 / 桥 / 双闩 / 北拱门 逐格 BFS
 * ------------------------------------------------------------------ */

describe('C1 慈宁宫地图：ciningRoom(state) 全状态矩阵与 BFS', () => {
  it('全开+四狮对齐时等于全开基准 ASCII；不修改基准对象', () => {
    const before = [...CINING_ROOM_ASCII];
    const room = ciningRoom(ALL_OPEN_SOLVED);
    expect(room.ascii).toEqual(before);
    expect(room).not.toBe(CINING_ROOM);
    expect(room.id).toBe('ch01.cining');
    expect(room.patrols).toBe(CINING_ROOM.patrols);
    expect(CINING_ROOM_ASCII).toEqual(before);
    // 新对象、ascii 数组独立
    const closed = ciningRoom(CLOSED);
    expect(closed.ascii).not.toBe(CINING_ROOM_ASCII);
    expect(ciningRoom(CLOSED).ascii).not.toBe(closed.ascii);
  });

  it('32 种布尔组合 × 四狮未解/已解：门格、桥格、双闩、北拱门与可达性全部符合定义', () => {
    const spawnReachAlways: readonly [number, number][] = [
      [24, 66], [24, 53], [24, 43], [22, 50], [30, 48], [18, 56],
      [12, 48], [8, 49], [15, 49], [10, 48], [4, 57], [11, 56], [12, 51],
      [36, 48], [36, 49], [35, 52], [43, 50], [40, 48], [42, 57], [43, 53],
    ];
    const gateKeys = new Set([
      ...CINING_GATES.westDoor, ...CINING_GATES.eastDoor, ...CINING_GATES.westBridge,
      ...CINING_GATES.eastBridge, ...CINING_GATES.latch, ...CINING_GATES.northArch,
    ].map(([c, r]) => tileKey(c, r)));
    const issues: string[] = [];
    const check = (ok: boolean, message: string): void => { if (!ok) issues.push(message); };
    for (let mask = 0; mask < 32; mask += 1) {
      for (const solved of [false, true]) {
        const st = stateOf(mask, solved);
        const room = ciningRoom(st);
        const westDeck = st.westBridge && st.westDoor;
        const eastDeck = st.eastBridge && st.eastDoor;
        const latch = westDeck && eastDeck;
        const arch = latch && solved;
        const reach = reachableTiles(room);
        const at = (c: number, r: number): boolean => reach.has(tileKey(c, r));
        const label = `mask=${mask} solved=${solved}`;

        for (const [c, r] of CINING_GATES.westDoor) {
          check(tileAt(room, c, r)?.char === (st.westDoor ? '=' : '#'), `${label} westDoor char ${c},${r}`);
          check(isWalkableTile(room, c, r) === st.westDoor, `${label} westDoor walk ${c},${r}`);
        }
        for (const [c, r] of CINING_GATES.eastDoor) {
          check(tileAt(room, c, r)?.char === (st.eastDoor ? '=' : '#'), `${label} eastDoor char ${c},${r}`);
          check(isWalkableTile(room, c, r) === st.eastDoor, `${label} eastDoor walk ${c},${r}`);
        }
        for (const [c, r] of CINING_GATES.westBridge) {
          check(tileAt(room, c, r)?.char === (westDeck ? '.' : 'o'), `${label} westBridge char ${c},${r}`);
          check(isWalkableTile(room, c, r) === westDeck, `${label} westBridge walk ${c},${r}`);
        }
        for (const [c, r] of CINING_GATES.eastBridge) {
          check(tileAt(room, c, r)?.char === (eastDeck ? '.' : 'o'), `${label} eastBridge char ${c},${r}`);
          check(isWalkableTile(room, c, r) === eastDeck, `${label} eastBridge walk ${c},${r}`);
        }
        for (const [c, r] of CINING_GATES.latch) {
          check(tileAt(room, c, r)?.char === (latch ? '=' : '#'), `${label} latch char ${c},${r}`);
          check(isWalkableTile(room, c, r) === latch, `${label} latch walk ${c},${r}`);
        }
        for (const [c, r] of CINING_GATES.northArch) {
          check(tileAt(room, c, r)?.char === (arch ? '=' : '#'), `${label} arch char ${c},${r}`);
          check(isWalkableTile(room, c, r) === arch, `${label} arch walk ${c},${r}`);
        }
        for (let r = 0; r < H; r += 1) {
          for (let c = 0; c < W; c += 1) {
            if (gateKeys.has(tileKey(c, r))) continue;
            if (room.ascii[r]![c] !== CINING_ROOM_ASCII[r]![c]) issues.push(`${label} static ${c},${r}`);
          }
        }
        for (const [c, r] of spawnReachAlways) check(at(c, r), `${label} 常可达 ${c},${r}`);
        check(at(15, 43) === st.westDoor, `${label} 西桥座`);
        check(at(33, 43) === st.eastDoor, `${label} 东桥座`);
        check(at(24, 35) === latch, `${label} 前庭`);
        check(at(24, 20) === latch, `${label} 狮庭`);
        check(at(24, 12) === arch, `${label} 北夹道`);
        check(at(28, 5) === arch, `${label} 出口可站`);
        check(at(28, 4) === arch, `${label} 出口格`);
        check(at(28, 6) === arch, `${label} 殿后夹道`);
        if (!latch) {
          const leaked = [...reach].filter((k) => {
            const [c, r] = k.split(',').map(Number) as [number, number];
            return r >= 4 && r <= 35 && c >= 4 && c <= 43;
          });
          check(leaked.length === 0, `${label} 北庭泄漏 ${leaked.slice(0, 4).join(' ')}`);
        }
        if (latch && !arch) {
          const leaked = [...reach].filter((k) => {
            const [, r] = k.split(',').map(Number) as [number, number];
            return r >= 4 && r <= 13;
          });
          check(leaked.length === 0, `${label} 北夹道泄漏 ${leaked.slice(0, 4).join(' ')}`);
        }
        for (const [c, r] of [[21, 19], [27, 19], [27, 27], [21, 27]] as const) {
          check(at(c, r) === latch, `${label} 狮位 ${c},${r}`);
        }
        if (westDeck) check(at(22, 43), `${label} 西桥面`);
        if (eastDeck) check(at(26, 43), `${label} 东桥面`);
      }
    }
    expect(issues).toEqual([]);
  }, 30000);

  it('“单侧不能到北庭”：只完成西线或只完成东线时双闩仍关，且过不了对侧', () => {
    // 只完成西线：西门开 + 西桥升
    const westOnly = ciningRoom({ westDoor: true, eastDoor: false, westBridge: true, eastBridge: false, northOpen: false, lions: SOLVED });
    const rw = reachableTiles(westOnly);
    expect(rw.has(tileKey(24, 43))).toBe(true); // 池心台本来可从石堤到达
    expect(rw.has(tileKey(22, 43))).toBe(true); // 西桥面
    expect(rw.has(tileKey(15, 43))).toBe(true); // 西桥座
    expect(rw.has(tileKey(26, 43))).toBe(false); // 东桥面（水）
    expect(rw.has(tileKey(33, 43))).toBe(false); // 东桥座（铃门未开）
    expect(rw.has(tileKey(24, 38))).toBe(false); // 双闩门
    expect(rw.has(tileKey(24, 35))).toBe(false); // 前庭
    expect([...rw].some((k) => Number(k.split(',')[1]) <= 35)).toBe(false);
    // 只完成东线
    const eastOnly = ciningRoom({ westDoor: false, eastDoor: true, westBridge: false, eastBridge: true, northOpen: false, lions: SOLVED });
    const re = reachableTiles(eastOnly);
    expect(re.has(tileKey(26, 43))).toBe(true);
    expect(re.has(tileKey(33, 43))).toBe(true);
    expect(re.has(tileKey(22, 43))).toBe(false);
    expect(re.has(tileKey(15, 43))).toBe(false);
    expect(re.has(tileKey(24, 35))).toBe(false);
    // “升桥不可绕”：即使两个桥布尔都是 true，只要有一扇门没开也不算数
    const forged = ciningRoom({ westDoor: false, eastDoor: true, westBridge: true, eastBridge: true, northOpen: true, lions: SOLVED });
    const rf = reachableTiles(forged);
    expect(rf.has(tileKey(22, 43))).toBe(false);
    expect(rf.has(tileKey(24, 35))).toBe(false);
    expect(rf.has(tileKey(28, 5))).toBe(false);
    // 北拱门开了（northOpen=true）但两桥没开也进不了北庭
    const archOnly = ciningRoom({ westDoor: true, eastDoor: true, westBridge: false, eastBridge: false, northOpen: true, lions: SOLVED });
    expect(reachableTiles(archOnly).has(tileKey(24, 14))).toBe(false);
    expect(reachableTiles(archOnly).has(tileKey(24, 13))).toBe(false);
  });

  it('northOpen 只代表两桥接通的双闩；无 lions 一律按四狮未解，北拱门必须双闩 + 四狮全对齐', () => {
    const base = { westDoor: true, eastDoor: true, westBridge: true, eastBridge: true };
    // 无 lions：northOpen=true 也不再被当作「四狮已解」——只开双闩，北拱门保持关闭
    const noLionsTrue = ciningRoom({ ...base, northOpen: true });
    const r1 = reachableTiles(noLionsTrue);
    expect(r1.has(tileKey(24, 35))).toBe(true); // 双闩按两桥与开
    expect(noLionsTrue.ascii[14]![24]).toBe('#');
    expect(r1.has(tileKey(24, 13))).toBe(false);
    expect(r1.has(tileKey(28, 5))).toBe(false);
    // 无 lions：northOpen=false 同样只开双闩、不开北拱门
    const noLionsFalse = ciningRoom({ ...base, northOpen: false });
    const r2 = reachableTiles(noLionsFalse);
    expect(r2.has(tileKey(24, 35))).toBe(true);
    expect(r2.has(tileKey(24, 13))).toBe(false);
    expect(r2.has(tileKey(28, 5))).toBe(false);
    // lions 为空/长度不足/未对齐 → 四狮未解，北拱门关（northOpen 即使为 true 也没用）
    for (const badLions of [[], [1, 2, 3], [1, 2, 3, 1], UNSOLVED] as const) {
      const room = ciningRoom({ ...base, northOpen: true, lions: badLions });
      expect(room.ascii[14]![24], `lions=${JSON.stringify(badLions)}`).toBe('#');
      expect(reachableTiles(room).has(tileKey(28, 5))).toBe(false);
    }
    // 四狮全对齐：northOpen 缓存即便为 false，双闩（两桥与）与北拱门（四狮已解）都照常
    const solvedCacheFalse = ciningRoom({ ...base, northOpen: false, lions: SOLVED });
    const r3 = reachableTiles(solvedCacheFalse);
    expect(r3.has(tileKey(24, 35))).toBe(true);
    expect(r3.has(tileKey(28, 5))).toBe(true);
    expect(solvedCacheFalse.ascii[14]![24]).toBe('=');
    // 四狮已解但双闩未开（仅一门一桥）：北拱门仍关
    const half = ciningRoom({ westDoor: true, eastDoor: false, westBridge: true, eastBridge: false, northOpen: true, lions: SOLVED });
    expect(half.ascii[14]![24]).toBe('#');
    expect(reachableTiles(half).has(tileKey(24, 13))).toBe(false);
    // 与 C4 的 areCiningLionsAligned 同源
    expect(areCiningLionsAligned(SOLVED)).toBe(true);
    expect(areCiningLionsAligned(UNSOLVED)).toBe(false);
    expect(ciningRoom({ ...base, northOpen: true, lions: [1, 2, 3, 1] }).ascii[14]![24]).toBe('#');
    // C4 的逐尊解法（初始 [0,3,1,2] 顺时针转 1/3/2/2 次）只动对应下标
    const turned = [...UNSOLVED];
    [1, 3, 2, 2].forEach((presses, i) => { turned[i] = (turned[i]! + presses) % 4; });
    expect(turned).toEqual(SOLVED);
  });
});

/* ------------------------------------------------------------------ *
 * 4) 西院 7 格验身 + 守卫视线错开
 * ------------------------------------------------------------------ */

describe('C1 慈宁宫地图：西院 7 格验身与守卫视线', () => {
  const route: readonly [number, number][] = [
    [8, 51], [8, 50], [8, 49], [9, 49], [10, 49], [11, 49], [12, 49], [12, 48],
  ];

  it('偷袭后脚位 (8,51) → 镜前 (12,48) 恰好 7 格，每步可站且全状态可走', () => {
    expect(route).toHaveLength(8);
    expect(route[0]).toEqual([8, 51]);
    expect(route[7]).toEqual(CINING_POINTS.mirror);
    for (let i = 1; i < route.length; i += 1) {
      const [c0, r0] = route[i - 1]!;
      const [c1, r1] = route[i]!;
      expect(Math.abs(c1 - c0) + Math.abs(r1 - r0), `step ${i}`).toBe(1);
    }
    for (const st of [CLOSED, ALL_OPEN_SOLVED]) {
      const room = ciningRoom(st);
      for (const [c, r] of route) expect(isWalkableTile(room, c, r), `${c},${r}`).toBe(true);
    }
    // 全程 7 格：步行 2.7s、潜行 5.2s（plan §3 建议值），都远小于 10s 善变
    const px = 7 * CINING_ROOM.tileSize;
    expect(px / WALK_SPEED).toBeCloseTo(2.688, 2);
    expect(px / SNEAK_SPEED).toBeCloseTo(5.169, 2);
    expect(px / WALK_SPEED).toBeLessThan(10);
  });

  it('镜前与漏窗是不同格；漏窗在花墙上、花墙不挡视线', () => {
    expect(CINING_POINTS.mirror).not.toEqual(CINING_POINTS.echo);
    // 花墙只剩 (7,49) 一格 o（挡路不挡视线）；(7,48) 按邮件 uid=281 改为可走 `.`（原空气墙：贴图锚在下方，
    // row 48 的行走带上没有可见遮挡）。(8,49) → (12,48) 附近视线不被花墙挡
    expect(CINING_ROOM_ASCII[48]![7]).toBe('.');
    expect(CINING_ROOM_ASCII[49]![7]).toBe('o');
    expect(hasLineOfSight(CINING_ROOM, tc(CINING_ROOM, 8, 49), tc(CINING_ROOM, 5, 50))).toBe(true);
  });

  it('邮件 uid=281：西花院北侧 row 48 走廊连通 (8,48) → (4,48)，花障只在 (7,49) 挡路', () => {
    const room = ciningRoom(CLOSED);
    // 北侧靠墙一列从镜前/石灯一带一直到西北角木箱全可走；修复前 (7,48) 是 o，按 ← 从 (8,48) 只挪得动 8px
    for (let c = 4; c <= 15; c += 1) {
      expect(isWalkableTile(room, c, 48), `row48 ${c}`).toBe(true);
    }
    const reached = reachableTiles(room);
    expect(reached.has(tileKey(4, 48))).toBe(true);
    expect(reached.has(tileKey(6, 48))).toBe(true);
    expect(reached.has(tileKey(7, 48))).toBe(true);
    // 绿篱本体所在的 row 49 仍挡路（不能从北侧走廊斜穿花障）
    expect(isWalkableTile(room, 7, 49)).toBe(false);
    expect(CINING_PROPS.some((p) => p.kind === 'lowwall' && p.at[0] === 7 && p.at[1] === 48)).toBe(false);
    expect(CINING_PROPS.some((p) => p.kind === 'lowwall' && p.at[0] === 7 && p.at[1] === 49)).toBe(true);
  });

  it('掌花太监在落花砖 (8,50) 停步朝北（背对巷口 (8,51)），时窗内可背刺', () => {
    const flower = ciningPatrol('flower');
    expect(flower.id).toBe('flower');
    expect(flower.kind).toBe('phantom');
    expect(flower.path[0]).toEqual([8, 50]);
    expect(flower.pauseMs).toBe(3000);
    const room = ciningRoom(CLOSED);
    const unit = new PatrolUnit(room, flower);
    const dt = 100;
    let found = 0;
    let backstabOk = 0;
    let scannedBack = 0;
    for (let t = 0; t < 60_000; t += dt) {
      unit.update({ player: { x: -999999, y: -999999 }, playerVisible: false, playerPosture: 0, dtMs: dt });
      const s = unit.snapshot;
      const stop = tc(room, 8, 50);
      const atStop = Math.hypot(s.position.x - stop.x, s.position.y - stop.y) <= 0.01;
      if (!atStop || s.waitMs <= 0) continue;
      found += 1;
      // 到达朝向 = 北（-π/2）；扫描幅度 ±scanDeg/2 = ±15°
      const off = Math.abs(Math.atan2(Math.sin(s.facingRad + Math.PI / 2), Math.cos(s.facingRad + Math.PI / 2)));
      expect(off, '朝北偏差').toBeLessThanOrEqual(((flower.scanDeg / 2) * Math.PI) / 180 + 1e-6);
      const player = tc(room, 8, 51);
      const ok = canBackstab({
        enemy: s.position, enemyFacingRad: s.facingRad, player, alert: s.alert, phase: s.phase, tileSize: room.tileSize,
      });
      if (ok) backstabOk += 1; else scannedBack += 1;
    }
    expect(found).toBeGreaterThan(0);
    // 停步窗口至少 3 秒；绝大多数时刻玩家在 (8,51) 处于背后 120° 内
    expect(backstabOk).toBeGreaterThan(scannedBack);
    expect(backstabOk * dt).toBeGreaterThanOrEqual(2000);
  });

  it('花门门卫 (14,48) 面西盯住镜前一带；漏窗/巷口 (8,51) 不在其视锥内（视线错开）', () => {
    const guard = ciningPatrol('guard.west');
    expect(guard.kind).toBe('guard');
    expect(guard.speed).toBe(0);
    expect(guard.path[0]).toEqual([14, 48]);
    const room = ciningRoom(CLOSED);
    const unit = new PatrolUnit(room, guard);
    unit.update({ player: { x: -999999, y: -999999 }, playerVisible: false, playerPosture: 0, dtMs: 100 });
    const pos = unit.snapshot.position;
    expect(pos).toEqual(tc(room, 14, 48));
    const facing = unit.snapshot.facingRad;
    expect(Math.abs(facing - Math.PI)).toBeLessThan(0.01); // 面西
    const range = guard.vision.rangeTiles * room.tileSize;
    const seen = (c: number, r: number): boolean => {
      const t = tc(room, c, r);
      const d = Math.hypot(t.x - pos.x, t.y - pos.y);
      return d <= range && isAngleInCone(angleOf(t.x - pos.x, t.y - pos.y), facing, guard.vision.fovDeg) && hasLineOfSight(room, pos, t);
    };
    expect(seen(12, 48)).toBe(true); // 镜前被门卫盯着
    expect(seen(12, 49)).toBe(true); // 镜前南一步也在锥内
    expect(seen(8, 51)).toBe(false); // 偷袭脚位不在锥内（距离/角度错开）
    expect(seen(8, 49)).toBe(false); // 漏窗观察位不在锥内
    expect(seen(8, 50)).toBe(false); // 落花砖不在锥内
    // 门卫站桩不漂移
    for (let i = 0; i < 100; i += 1) unit.update({ player: { x: -999999, y: -999999 }, playerVisible: false, playerPosture: 0, dtMs: 100 });
    expect(unit.snapshot.position).toEqual(pos);
  });

  it('铃门哨卫 (34,48) 面东盯住锁位；铃门锁位与 keyFallback 为其视距内、观察背位在其外', () => {
    const guard = ciningPatrol('guard.east');
    expect(guard.kind).toBe('guard');
    expect(guard.speed).toBe(0);
    const room = ciningRoom(CLOSED);
    const unit = new PatrolUnit(room, guard);
    unit.update({ player: { x: -999999, y: -999999 }, playerVisible: false, playerPosture: 0, dtMs: 100 });
    const pos = unit.snapshot.position;
    const facing = unit.snapshot.facingRad;
    expect(pos).toEqual(tc(room, 34, 48));
    expect(Math.abs(facing)).toBeLessThan(0.01); // 面东
    const range = guard.vision.rangeTiles * room.tileSize;
    const seen = (c: number, r: number): boolean => {
      const t = tc(room, c, r);
      const d = Math.hypot(t.x - pos.x, t.y - pos.y);
      return d <= range && isAngleInCone(angleOf(t.x - pos.x, t.y - pos.y), facing, guard.vision.fovDeg) && hasLineOfSight(room, pos, t);
    };
    expect(seen(36, 48)).toBe(true); // 铃门锁位
    expect(seen(36, 49)).toBe(true); // keyFallback
    expect(seen(43, 50)).toBe(false); // 九曲廊东端在射程外
    expect(seen(33, 57)).toBe(false);
  });
});

/* ------------------------------------------------------------------ *
 * 5) 九怪编制 / 巡逻路线 / 追兵折墙 / 狮庭安静
 * ------------------------------------------------------------------ */

describe('C1 慈宁宫地图：九怪编制、巡逻与视线', () => {
  it('9 怪 = 5 太监·幻影 + 4 金吾卫；ID 稳定唯一，掌花/持钥各一', () => {
    const patrols = CINING_ROOM.patrols ?? [];
    expect(patrols).toHaveLength(9);
    expect(patrols.map((p) => p.id)).toEqual([...CINING_PATROL_IDS]);
    expect(new Set(patrols.map((p) => p.id)).size).toBe(9);
    expect(patrols.filter((p) => p.kind === 'phantom')).toHaveLength(5);
    expect(patrols.filter((p) => p.kind === 'guard')).toHaveLength(4);
    expect(patrols.filter((p) => p.id === 'flower')).toHaveLength(1);
    expect(patrols.filter((p) => p.id === 'key')).toHaveLength(1);
    expect(ciningPatrol('flower').kind).toBe('phantom');
    expect(ciningPatrol('key').kind).toBe('guard');
    // 每条巡逻：视野为正、速度非负、路径闭合段合法（validateRoom 已查轴对齐/可走/可达）
    for (const p of patrols) {
      expect(p.vision.fovDeg).toBeGreaterThan(0);
      expect(p.vision.rangeTiles).toBeLessThanOrEqual(4.5);
      expect(p.speed).toBeGreaterThanOrEqual(0);
      expect(p.path.length).toBeGreaterThanOrEqual(1);
      // 站桩怪追速仍 >= CHASE_MIN_SPEED（PatrolUnit 默认公式；不显式写 chaseSpeed 才不会变 0）
      expect(p.chaseSpeed).toBeUndefined();
      const unit = new PatrolUnit(CINING_ROOM, p);
      expect(unit.chaseSpeed).toBeGreaterThanOrEqual(CHASE_MIN_SPEED);
    }
    // 区域分布：南夹道 1 太监；西院 2 太监+1 金吾卫；东院 1 太监+2 金吾卫；北院 1 太监+1 金吾卫
    const inRect = (p: PatrolDef, c0: number, r0: number, c1: number, r1: number): boolean =>
      p.path.every(([c, r]) => c >= c0 && c <= c1 && r >= r0 && r <= r1);
    const south = patrols.filter((p) => inRect(p, 8, 60, 40, 69));
    const west = patrols.filter((p) => inRect(p, 4, 48, 15, 57));
    const east = patrols.filter((p) => inRect(p, 33, 48, 43, 57));
    const north = patrols.filter((p) => inRect(p, 4, 17, 43, 35));
    expect(south.map((p) => p.kind)).toEqual(['phantom']);
    expect(west.filter((p) => p.kind === 'phantom')).toHaveLength(2);
    expect(west.filter((p) => p.kind === 'guard')).toHaveLength(1);
    expect(east.filter((p) => p.kind === 'phantom')).toHaveLength(1);
    expect(east.filter((p) => p.kind === 'guard')).toHaveLength(2);
    expect(north.filter((p) => p.kind === 'phantom')).toHaveLength(1);
    expect(north.filter((p) => p.kind === 'guard')).toHaveLength(1);
    expect(south.length + west.length + east.length + north.length).toBe(9);
  });

  it('东院持钥者在枯海棠 (42,56) 旁换向；两条路线分别绕过假山东西侧', () => {
    const key = ciningPatrol('key');
    expect(key.path).toContainEqual([42, 56]);
    // 枯海棠 (43,56) 紧邻换向点
    expect(CINING_TREES[1]!.at).toEqual([43, 56]);
    expect(Math.abs(key.path[2]![0] - CINING_TREES[1]!.at[0]) + Math.abs(key.path[2]![1] - CINING_TREES[1]!.at[1])).toBe(1);
    // 假山 cols37–39 rows50–53：key 走东侧 col42 / 南侧 row54；east.patrol 走西侧 col34 / 东侧 col41
    const rockBlocked = new Set<string>();
    for (let r = 50; r <= 53; r += 1) for (let c = 37; c <= 39; c += 1) rockBlocked.add(tileKey(c, r));
    for (const p of [key, ciningPatrol('east.patrol')]) {
      for (const [c, r] of p.path) expect(rockBlocked.has(tileKey(c, r)), `${p.id} 路径点穿假山 ${c},${r}`).toBe(false);
    }
    // 换向后两步 (42,56) → (40,56) → (40,54) 的最后一脚恰好是枯树正西侧
    expect(key.path[2]).toEqual([42, 56]);
    expect(key.path[3]).toEqual([40, 56]);
    expect(key.path[4]).toEqual([40, 54]);
  });

  it('巡逻采样：不进入四狮水庭内部，也看不到任何狮座/狮位（解谜区安静）', () => {
    const { room, samplesByPatrol } = patrolDanger();
    const court = (c: number, r: number): boolean => c >= 17 && c <= 31 && r >= 17 && r <= 28;
    const puzzleCells: readonly (readonly [number, number])[] = [
      ...CINING_POINTS.lions,
      [21, 19], [27, 19], [27, 27], [21, 27],
      [24, 23], // 池心倒影树
    ];
    for (const def of CINING_ROOM.patrols ?? []) {
      const samples = samplesByPatrol.get(def.id)!;
      expect(samples.length, `${def.id} samples`).toBeGreaterThan(0);
      for (const s of samples) {
        const c = Math.floor(s.x / room.tileSize);
        const r = Math.floor(s.y / room.tileSize);
        expect(court(c, r), `${def.id} 站进狮庭 (${c},${r})`).toBe(false);
        for (const cell of puzzleCells) {
          expect(visibleFromSample(room, s, def, cell), `${def.id} @${c},${r} 看到 ${cell}`).toBe(false);
        }
      }
      // 巡逻相态始终是 patrol（模拟时玩家在无穷远）
      expect(samples.every((s) => s.phase === 'patrol')).toBe(true);
    }
  });

  it('入口折墙：南露台任何可站格都看不到任何狮座/狮位（射程内无视线；射程外自然看不到）', () => {
    const room = ciningRoom(ALL_OPEN_SOLVED);
    const targets: readonly (readonly [number, number])[] = [
      ...CINING_POINTS.lions,
      [21, 19], [27, 19], [27, 27], [21, 27],
    ];
    const maxRange = Math.max(...(CINING_ROOM.patrols ?? []).map((p) => p.vision.rangeTiles)) * room.tileSize;
    let checked = 0;
    for (let r = 31; r <= 35; r += 1) {
      for (let c = 4; c <= 43; c += 1) {
        if (!isWalkableTile(room, c, r)) continue;
        const from = tc(room, c, r);
        for (const [tc2, tr2] of targets) {
          const to = tc(room, tc2, tr2);
          const d = Math.hypot(to.x - from.x, to.y - from.y);
          if (d > maxRange) continue;
          checked += 1;
          expect(hasLineOfSight(room, from, to), `前庭 (${c},${r}) 直线看到 (${tc2},${tr2}) 距离 ${(d / room.tileSize).toFixed(2)} 格`).toBe(false);
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    // 折墙通道本身仍可走：前庭 → 台阶 → 庭内
    const reach = reachableTiles(room);
    for (const [c, r] of [[25, 30], [25, 29], [23, 29], [23, 28], [23, 27], [23, 26], [23, 21], [24, 21]] as const) {
      expect(reach.has(tileKey(c, r)), `入口通道 ${c},${r}`).toBe(true);
    }
    // 但直线穿不过折墙：从 (25,31) 看不到墙后的狮庭地面 (25,27)
    expect(hasLineOfSight(room, tc(room, 25, 31), tc(room, 25, 27))).toBe(false);
    expect(hasLineOfSight(room, tc(room, 26, 31), tc(room, 26, 26))).toBe(false);
    expect(hasLineOfSight(room, tc(room, 24, 31), tc(room, 24, 26))).toBe(false);
  });

  it('追兵被折墙挡在露台外：在 (24,31) 被激怒后追向狮庭内的目标，3 秒内进不了狮庭', () => {
    const room = ciningRoom(ALL_OPEN_SOLVED);
    const def = ciningPatrol('north.patrol');
    const unit = new PatrolUnit(room, def);
    const target = tc(room, 22, 26); // 狮庭内部西侧（玩家躲进折墙后）
    unit.provoke(target);
    const gate = tc(room, 25, 30);
    let minRow = 99;
    for (let i = 0; i < 60; i += 1) {
      unit.update({ player: target, playerVisible: false, playerPosture: 0, dtMs: 50 });
      const r = Math.floor(unit.snapshot.position.y / room.tileSize);
      if (r < minRow) minRow = r;
    }
    // 从 (9,32) 被激怒：直线追向 (22,26) 会先顶在墙/折墙上，不会穿透到狮庭
    const end = unit.snapshot.position;
    const endRow = Math.floor(end.y / room.tileSize);
    expect(endRow).toBeGreaterThanOrEqual(29);
    expect(minRow).toBeGreaterThanOrEqual(29);
    expect(Math.hypot(end.x - target.x, end.y - target.y)).toBeGreaterThan(2 * room.tileSize);
    expect(gate.x).toBeGreaterThan(0);
    // 被激怒后会真的动（站桩/巡逻都能追）
    expect(unit.snapshot.phase === 'chase' || unit.snapshot.phase === 'search').toBe(true);
  });

  it('追兵从南露台 (24,31) 逼近折墙：进入口前会被挡在 29 行以南', () => {
    const room = ciningRoom(ALL_OPEN_SOLVED);
    const def = ciningPatrol('north.patrol');
    // 把单位直接摆到入口正南（模拟追到露台）——通过 provoke + 位置不可写，用带短路径的新定义验证 advanceChase
    const custom: PatrolDef = { ...def, path: [[24, 31]], speed: 0, pauseMs: 60000 };
    const chaser = new PatrolUnit(room, custom);
    const target = tc(room, 24, 21); // 狮庭里靠北
    chaser.provoke(target);
    for (let i = 0; i < 80; i += 1) {
      chaser.update({ player: target, playerVisible: false, playerPosture: 0, dtMs: 50 });
    }
    const end = chaser.snapshot.position;
    const endTile = { c: Math.floor(end.x / room.tileSize), r: Math.floor(end.y / room.tileSize) };
    // 不穿进折墙/狮庭（row<=28 且不是入口可走格），人仍在露台一侧
    expect(endTile.r).toBeGreaterThanOrEqual(29);
  });
});

/* ------------------------------------------------------------------ *
 * 6) 20 宝箱：固定 ID / 分布 / 可达 / 绕开敌人 / 点位冲突
 * ------------------------------------------------------------------ */

describe('C1 慈宁宫地图：20 宝箱与点位冲突', () => {
  it('20 箱、固定 ID 两位补零、chips 为正整数', () => {
    expect(CINING_CHESTS).toHaveLength(20);
    CINING_CHESTS.forEach((chest, i) => {
      expect(chest.id).toBe(`ch01.cining.${String(i + 1).padStart(2, '0')}`);
      expect(Number.isInteger(chest.chips)).toBe(true);
      expect(chest.chips).toBeGreaterThan(0);
      expect(chest.at).toHaveLength(2);
    });
    expect(new Set(CINING_CHESTS.map((c) => c.id)).size).toBe(20);
    expect(new Set(CINING_CHESTS.map((c) => c.at.join(','))).size).toBe(20);
    // 顺序/位置稳定：这份表就是存档 ID 的真值
    expect(CINING_CHESTS.map((c) => c.at.join(','))).toEqual([
      '8,60', '40,69', '8,69', '18,48', '25,39',
      '4,48', '15,57', '11,41', '43,48', '33,57',
      '37,41', '4,35', '43,35', '4,17', '43,17',
      '31,17', '14,11', '34,11', '8,4', '40,9',
    ]);
  });

  it('摆放：13 分区全覆盖、每区 1–3 箱、任意两箱 ≥6 格、全部两面靠墙/水/门边', () => {
    // 殿后夹道 row4 的两处死巷壁龛在 CINING_ZONES 的分区矩形之外，归属仍算殿后夹道。
    const zoneOf = (c: number, r: number): string | undefined => {
      const hit = CINING_ZONES.find(
        (z) => c >= z.rect[0] && c <= z.rect[2] && r >= z.rect[1] && r <= z.rect[3],
      );
      if (hit) return hit.id;
      if (r === 4 && ((c >= 8 && c <= 10) || (c >= 37 && c <= 39))) return 'backLane';
      return undefined;
    };
    const counts = new Map<string, number>();
    for (const chest of CINING_CHESTS) {
      const id = zoneOf(chest.at[0], chest.at[1]);
      expect(id, `${chest.id} 未归入任何分区`).toBeDefined();
      counts.set(id!, (counts.get(id!) ?? 0) + 1);
    }
    // 除坤宁宫出口外，每个分区都至少有一箱、且任何分区不超过 3 箱
    for (const zone of CINING_ZONES) {
      if (zone.id === 'exit') continue;
      expect(counts.get(zone.id), `${zone.id} 缺宝箱`).toBeGreaterThanOrEqual(1);
      expect(counts.get(zone.id), `${zone.id} 宝箱过密`).toBeLessThanOrEqual(3);
    }
    expect(counts.has('exit')).toBe(false);
    // 任意两箱直线距离至少 6 格，不再出现三四箱挤在一处
    for (let i = 0; i < CINING_CHESTS.length; i += 1) {
      for (let j = i + 1; j < CINING_CHESTS.length; j += 1) {
        const a = CINING_CHESTS[i]!;
        const b = CINING_CHESTS[j]!;
        const dist = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
        expect(dist, `${a.id} 与 ${b.id} 过近`).toBeGreaterThanOrEqual(6);
      }
    }
    // 每箱至少两面（正交邻格）是墙 / 水 / 门格：全部靠墙角、水边或门边，不摆在开阔地中央
    for (const chest of CINING_CHESTS) {
      const [c, r] = chest.at;
      const blocked = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dc, dr]) =>
        ['#', 'o', '='].includes(CINING_ROOM_ASCII[r + dr]?.[c + dc] ?? '#'),
      ).length;
      expect(blocked, `${chest.id} 应贴墙角/水边/门边`).toBeGreaterThanOrEqual(2);
    }
    // 入口第一箱不挡传膳门落点：与出生点距离 >= 3 格
    const first = CINING_CHESTS[0]!;
    const d = Math.hypot(first.at[0] - 24, first.at[1] - 66);
    expect(d).toBeGreaterThanOrEqual(3);
  });

  it('所有机关状态下 20 箱格都保持可站；按门/双闩/北拱门分阶段可达', () => {
    const full = ciningRoom(ALL_OPEN_SOLVED);
    const reach = reachableTiles(full);
    for (const chest of CINING_CHESTS) {
      expect(reach.has(tileKey(chest.at[0], chest.at[1])), `${chest.id} 可达`).toBe(true);
    }
    for (let mask = 0; mask < 32; mask += 1) {
      for (const solved of [false, true]) {
        const room = ciningRoom(stateOf(mask, solved));
        for (const chest of CINING_CHESTS) {
          const [c, r] = chest.at;
          expect(isFloorChar(room.ascii[r]![c]), `${chest.id} mask=${mask} solved=${solved}`).toBe(true);
        }
      }
    }
    const reachableIds = (state: CiningRoomState & { lions: readonly number[] }): string[] => {
      const tiles = reachableTiles(ciningRoom(state));
      return CINING_CHESTS.filter((ch) => tiles.has(tileKey(ch.at[0], ch.at[1]))).map((ch) => ch.id);
    };
    const ids = (from: number, to: number): string[] =>
      CINING_CHESTS.slice(from, to).map((ch) => ch.id);
    // 初始（门未开）：南夹道 01–03、南岸 04、石堤 05、西花院 06–07、东石院 09–10 共 9 箱可达
    expect(reachableIds(CLOSED)).toEqual([...ids(0, 7), ...ids(8, 10)]);
    // 两门打开、半桥未升：两处桥座室内 08 / 11 加入，共 11 箱；北庭仍不可达
    expect(
      reachableIds({ westDoor: true, eastDoor: true, westBridge: false, eastBridge: false, northOpen: false, lions: UNSOLVED }),
    ).toEqual(ids(0, 11));
    // 两桥与门都开（双闩开、四狮未解）：南露台 12–13、两廊 14–15、四狮水庭 16 加入，共 16 箱
    expect(
      reachableIds({ westDoor: true, eastDoor: true, westBridge: true, eastBridge: true, northOpen: true, lions: UNSOLVED }),
    ).toEqual(ids(0, 16));
    // 四狮对齐 + 双闩开：北拱门后的北夹道 17–18、殿后夹道 19–20 加入，20 箱全可达
    expect(reachableIds(ALL_OPEN_SOLVED)).toEqual(ids(0, 20));
  });

  it('20 箱每一只都有从开局起、按真实巡逻时序绕开全部视锥的可达路线', () => {
    // 时空可达：每 300ms 一步（可等、可走一格），任何时刻不得踏入任意巡逻的视锥（角度+射程+视线）。
    // 这是「至少有一条绕开敌人的路线」的严格版：不是要求所有时刻都安全，而是存在一条安全时序。
    const room = ciningRoom(ALL_OPEN_SOLVED);
    const patrols = CINING_ROOM.patrols ?? [];
    const units = patrols.map((def) => ({ def, unit: new PatrolUnit(room, def) }));
    const DT = 300;
    const STEPS = 260; // 78s，覆盖最慢的 south/north 回环
    const start = room.spawn.at;
    let frontier = new Set<string>([tileKey(start[0], start[1])]);
    const union = new Set<string>(frontier);
    const firstSeenAt = new Map<string, number>();
    firstSeenAt.set(tileKey(start[0], start[1]), 0);
    for (let step = 1; step <= STEPS; step += 1) {
      for (const { unit } of units) {
        unit.update({ player: { x: -999999, y: -999999 }, playerVisible: false, playerPosture: 0, dtMs: DT });
      }
      const visible = new Set<string>();
      for (const { def, unit } of units) {
        const s = unit.snapshot;
        const rangePx = def.vision.rangeTiles * room.tileSize;
        const span = Math.ceil(def.vision.rangeTiles) + 1;
        const pc = Math.floor(s.position.x / room.tileSize);
        const pr = Math.floor(s.position.y / room.tileSize);
        for (let r = Math.max(0, pr - span); r <= Math.min(H - 1, pr + span); r += 1) {
          for (let c = Math.max(0, pc - span); c <= Math.min(W - 1, pc + span); c += 1) {
            const key = tileKey(c, r);
            if (visible.has(key) || !isWalkableTile(room, c, r)) continue;
            const center = tc(room, c, r);
            const d = Math.hypot(center.x - s.position.x, center.y - s.position.y);
            if (d > rangePx) continue;
            if (d > 0.001 && !isAngleInCone(angleOf(center.x - s.position.x, center.y - s.position.y), s.facingRad, def.vision.fovDeg)) continue;
            if (!hasLineOfSight(room, s.position, center)) continue;
            visible.add(key);
          }
        }
      }
      const next = new Set<string>();
      for (const key of frontier) {
        const [c, r] = key.split(',').map(Number) as [number, number];
        for (const [nc, nr] of [[c, r], [c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) {
          const nk = tileKey(nc, nr);
          if (visible.has(nk) || !isWalkableTile(room, nc, nr)) continue;
          next.add(nk);
        }
      }
      for (const k of next) {
        if (!union.has(k)) firstSeenAt.set(k, step);
        union.add(k);
      }
      frontier = next;
      if (frontier.size === 0) break;
    }
    expect(union.has(tileKey(start[0], start[1]))).toBe(true);
    expect(union.size).toBeGreaterThan(50);
    const unresolved: string[] = [];
    const reachAt: Record<string, number> = {};
    for (const chest of CINING_CHESTS) {
      const [cc, cr] = chest.at;
      const box = tc(room, cc, cr);
      const goals: [number, number][] = [[cc, cr], [cc + 1, cr], [cc - 1, cr], [cc, cr + 1], [cc, cr - 1]];
      let best = Number.POSITIVE_INFINITY;
      for (const [c, r] of goals) {
        if (!isWalkableTile(room, c, r)) continue;
        const key = tileKey(c, r);
        if (!union.has(key)) continue;
        const feet = tc(room, c, r);
        const dist = Math.hypot(feet.x - box.x, feet.y - box.y);
        if (dist > 120 || !hasLineOfSight(room, feet, box)) continue;
        best = Math.min(best, firstSeenAt.get(key) ?? Number.POSITIVE_INFINITY);
      }
      if (!Number.isFinite(best)) unresolved.push(chest.id);
      else reachAt[chest.id] = best;
    }
    expect(unresolved).toEqual([]);
    // 每条路线都能在 78 秒内到达
    expect(Math.max(...Object.values(reachAt))).toBeLessThanOrEqual(STEPS);
  }, 40000);

  it('点位冲突：宝箱 / 交互点 / 狮座 / 树 / 水槽 / 门桥 / 巡逻路径互不踩格', () => {
    const chestKeys = new Set(CINING_CHESTS.map((c) => tileKey(c.at[0], c.at[1])));
    const pointKeys = new Set(
      (['mirror', 'echo', 'lock', 'westBridge', 'eastBridge', 'northGate', 'exit', 'keyFallback', 'kitchenReturn'] as const).map(
        (k) => tileKey(CINING_POINTS[k][0], CINING_POINTS[k][1]),
      ),
    );
    const lionKeys = new Set(CINING_POINTS.lions.map(([c, r]) => tileKey(c, r)));
    const treeKeys = new Set(CINING_TREES.map((t) => tileKey(t.at[0], t.at[1])));
    const gateKeys = new Set(
      (['westDoor', 'eastDoor', 'westBridge', 'eastBridge', 'latch', 'northArch'] as const).flatMap(
        (k) => CINING_GATES[k].map(([c, r]) => tileKey(c, r)),
      ),
    );
    const patrolWaypoints = new Set<string>();
    for (const p of CINING_ROOM.patrols ?? []) {
      for (const [c, r] of p.path) patrolWaypoints.add(tileKey(c, r));
    }
    // 1) 交互点两两不同
    expect(pointKeys.size).toBe(9);
    expect(lionKeys.size).toBe(4);
    // 2) 宝箱不踩交互点/狮座/树/门桥
    for (const key of chestKeys) {
      expect(pointKeys.has(key), `宝箱踩交互点 ${key}`).toBe(false);
      expect(lionKeys.has(key), `宝箱踩狮座 ${key}`).toBe(false);
      expect(treeKeys.has(key), `宝箱踩树 ${key}`).toBe(false);
      expect(gateKeys.has(key), `宝箱踩门桥 ${key}`).toBe(false);
      expect(patrolWaypoints.has(key), `宝箱踩巡逻路径点 ${key}`).toBe(false);
    }
    // 3) 交互点不踩门桥/树/狮座/巡逻路径点
    for (const key of pointKeys) {
      expect(gateKeys.has(key), `交互点踩门桥 ${key}`).toBe(false);
      expect(treeKeys.has(key), `交互点踩树 ${key}`).toBe(false);
      expect(lionKeys.has(key), `交互点踩狮座 ${key}`).toBe(false);
      expect(patrolWaypoints.has(key), `交互点踩巡逻路径点 ${key}`).toBe(false);
    }
    // 4) 交互点几何关系：镜前在花门正南一格、锁位在铃门正南一格、双闩前可站在门正南、出口可站在出口格正南
    const [wc, wr] = CINING_GATES.westDoor[1]!; // [12,47]
    expect(CINING_POINTS.mirror).toEqual([wc, wr + 1]);
    const [ec, er] = CINING_GATES.eastDoor[1]!; // [36,47]
    expect(CINING_POINTS.lock).toEqual([ec, er + 1]);
    expect(CINING_POINTS.northGate).toEqual([24, 39]);
    expect(CINING_GATES.latch).toContainEqual([24, 38]);
    expect(CINING_POINTS.exit).toEqual([28, 5]);
    expect(CINING_ROOM_ASCII[4]![28]).toBe('.');
    // 桥座点在各自桥座室内、与桥面第一格相邻
    expect(CINING_GATES.westBridge).toContainEqual([16, 43]);
    expect(CINING_GATES.eastBridge).toContainEqual([32, 43]);
    expect(CINING_POINTS.westBridge).toEqual([15, 43]);
    expect(CINING_POINTS.eastBridge).toEqual([33, 43]);
    // 5) 水槽不踩宝箱/交互点/狮座
    for (const w of CINING_WATERWORKS) for (const [c, r] of w.tiles) {
      const key = tileKey(c, r);
      expect(chestKeys.has(key), `水槽踩宝箱 ${key}`).toBe(false);
      expect(pointKeys.has(key), `水槽踩交互点 ${key}`).toBe(false);
      expect(lionKeys.has(key), `水槽踩狮座 ${key}`).toBe(false);
    }
    // 6) 树不与交互点/宝箱重合
    for (const key of treeKeys) {
      expect(pointKeys.has(key)).toBe(false);
      expect(chestKeys.has(key)).toBe(false);
    }
    // 7) CINING_PROPS 逐格无重复、逐格与 ascii 对拍（o 或叠石 #）
    const propKeys = new Set<string>();
    for (const p of CINING_PROPS) {
      const key = tileKey(p.at[0], p.at[1]);
      expect(propKeys.has(key), `prop dup ${key}`).toBe(false);
      propKeys.add(key);
      const ch = CINING_ROOM_ASCII[p.at[1]]![p.at[0]];
      if (p.kind === 'rock') expect(ch, `rock ${key}`).toBe('#');
      else expect(ch, `prop ${p.kind} ${key}`).toBe('o');
    }
  });

  it('所有巡逻路径（含站桩定向锚）在初始状态房间也可走，且不落在不可站格上', () => {
    const closed = ciningRoom(CLOSED);
    for (const p of CINING_ROOM.patrols ?? []) {
      for (const [c, r] of p.path) {
        const ch = closed.ascii[r]?.[c];
        expect(isFloorChar(ch) || ch === '=', `${p.id} ${c},${r}=${ch}`).toBe(true);
      }
    }
  });
});
