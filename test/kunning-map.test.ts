import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  KUNNING_CHESTS,
  KUNNING_COLS,
  KUNNING_GATES,
  KUNNING_PATROLS,
  KUNNING_POINTS,
  KUNNING_PROPS,
  KUNNING_ROOM,
  KUNNING_ROOM_ASCII,
  KUNNING_ROWS,
  KUNNING_STORY_GUARDS,
  KUNNING_TERRAIN,
  KUNNING_ZONES,
  kunningRoom,
  validateKunningData,
  type KunningRoomState,
} from '../src/map/rooms/ch01-kunning';
import { isWalkableTile, reachableTiles, validateRoom } from '../src/map/core/room';
import {
  KUNNING_MAP_BLOCKS,
  KUNNING_MAP_COLS,
  KUNNING_MAP_OVERHEAD,
  KUNNING_MAP_ROWS,
  KUNNING_MAP_STANDEES,
  KUNNING_MAP_TILE,
  KUNNING_MAP_WATER_RECTS,
  KUNNING_MAP_ZONES,
} from '../src/world/kunning-map.gen';
import type { RoomDef } from '../src/map/types';

const ROOT = process.cwd();
const W = 64;
const H = 88;
const POOL_ZONE = [24, 36, 40, 52] as const;

const key = (c: number, r: number): string => `${c},${r}`;
const walk = (room: RoomDef, c: number, r: number): boolean => isWalkableTile(room, c, r);
const reach = (state: KunningRoomState): ReadonlySet<string> => reachableTiles(kunningRoom(state));
const inRect = (c: number, r: number, rect: readonly [number, number, number, number]): boolean =>
  c >= rect[0] && r >= rect[1] && c <= rect[2] && r <= rect[3];
const manhattan = (a: readonly [number, number], b: readonly [number, number]): number =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

/** 读 WebP 真实磁盘尺寸（VP8 / VP8L / VP8X）。 */
function webpDims(buf: Buffer): { width: number; height: number } | null {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') {
    return {
      width: 1 + (buf.readUIntLE(24, 3) & 0xffffff),
      height: 1 + (buf.readUIntLE(27, 3) & 0xffffff),
    };
  }
  if (chunk === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  return null;
}

// 2026-12-29 用户反馈：stall 移除；8 种立物改为游戏素材大师生成；draft-box 复用旧地图宝箱素材。
const STANDEE_NAMES = ['rockery', 'flowerbed', 'stele', 'hedge', 'lantern', 'edict-pile', 'draft-box', 'tree-bloom', 'tree-bare'] as const;
const STANDEE_KEY: Record<string, string> = {
  rockery: 'img.map.ch01.kunning.standee.rockery',
  flowerbed: 'img.map.ch01.kunning.standee.flowerbed',
  stele: 'img.map.ch01.kunning.standee.stele',
  hedge: 'img.map.ch01.kunning.standee.hedge',
  lantern: 'img.map.ch01.kunning.standee.lantern',
  'edict-pile': 'img.map.ch01.kunning.standee.edictPile',
  'draft-box': 'img.ui.ch01.kitchen.chest.closed',
  'tree-bloom': 'img.map.ch01.kunning.standee.treeBloom',
  'tree-bare': 'img.map.ch01.kunning.standee.treeBare',
};

describe('坤宁宫地图：结构与契约', () => {
  it('64×88 / 96px 一格 / 原点 (0,0) / 单一出生点 (32,86) 朝上', () => {
    expect(KUNNING_COLS).toBe(64);
    expect(KUNNING_ROWS).toBe(88);
    expect(KUNNING_ROOM.id).toBe('ch01.kunning');
    expect(KUNNING_ROOM.chapter).toBe('ch01');
    expect(KUNNING_ROOM.title).toBe('坤宁宫');
    expect(KUNNING_ROOM.size).toEqual([64, 88]);
    expect(KUNNING_ROOM.tileSize).toBe(96);
    expect(KUNNING_ROOM.origin).toEqual({ x: 0, y: 0 });
    expect(KUNNING_ROOM.spawn).toEqual({ at: [32, 86], facing: 'up' });
    expect(KUNNING_ROOM.sightBlockers).toEqual(['#']);
    expect(KUNNING_ROOM.patrols).toBe(KUNNING_PATROLS);
    expect(KUNNING_ROOM.interactables).toEqual([]);
  });

  it('88 行 × 64 字符、字符合法、单一 P；通过 validateRoom 与 validateKunningData', () => {
    expect(KUNNING_ROOM_ASCII).toHaveLength(88);
    for (const line of KUNNING_ROOM_ASCII) {
      expect(line).toHaveLength(64);
      expect(line).toMatch(/^[#.~o=P]+$/);
    }
    const flat = KUNNING_ROOM_ASCII.join('');
    expect((flat.match(/P/g) ?? []).length).toBe(1);
    expect(KUNNING_ROOM_ASCII[86]?.[32]).toBe('P');
    expect(validateRoom(KUNNING_ROOM)).toEqual([]);
    expect(validateKunningData()).toEqual([]);
  });

  it('地形 88 行 × 64 字符、合法码、与 ASCII 逐格对拍（墙 x / 水 w / 门 d / 可走非 xw）', () => {
    expect(KUNNING_TERRAIN).toHaveLength(88);
    const valid = new Set(['x', 's', 'o', 'g', 'f', 'w', 'b', 'd', 't', 'm']);
    for (let r = 0; r < H; r += 1) {
      const t = KUNNING_TERRAIN[r] ?? '';
      expect(t).toHaveLength(64);
      for (const ch of t) expect(valid.has(ch), `terrain bad char ${ch} @row ${r}`).toBe(true);
      for (let c = 0; c < W; c += 1) {
        const a = KUNNING_ROOM_ASCII[r]?.[c];
        const tt = t[c];
        if (a === '#') expect(tt, `wall ${c},${r}`).toBe('x');
        else if (a === '=') expect(tt, `gate ${c},${r}`).toBe('d');
        else if (a === 'o' && tt === 'w') expect(a, `water ${c},${r}`).toBe('o');
        else if (a === '.' || a === '~' || a === 'P') {
          expect(tt, `walk ${c},${r}`).not.toBe('x');
          expect(tt, `walk ${c},${r}`).not.toBe('w');
        }
      }
    }
    const waterCount = KUNNING_TERRAIN.join('').split('').filter((ch) => ch === 'w').length;
    expect(waterCount).toBe(54);
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        if (KUNNING_TERRAIN[r]?.[c] === 'w') expect(KUNNING_ROOM_ASCII[r]?.[c]).toBe('o');
      }
    }
  });

  it('KUNNING_ROOM 为全关基准；kunningRoom(state) 只切换 inner / yangxin 门格', () => {
    expect(KUNNING_ROOM.ascii).not.toBe(KUNNING_ROOM_ASCII);
    expect(kunningRoom({ innerOpen: false, yangxinOpen: false }).ascii).toEqual(KUNNING_ROOM.ascii);
    const inner = new Set(KUNNING_GATES.inner.map(([c, r]) => key(c, r)));
    const yangxin = new Set(KUNNING_GATES.yangxin.map(([c, r]) => key(c, r)));
    expect(inner.size).toBe(10);
    expect(yangxin.size).toBe(3);
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        const canonical = KUNNING_ROOM_ASCII[r]?.[c];
        if (inner.has(key(c, r))) {
          expect(canonical, `inner canonical ${c},${r}`).toBe('=');
          expect(KUNNING_ROOM.ascii[r]?.[c], `inner closed ${c},${r}`).toBe('#');
        } else if (yangxin.has(key(c, r))) {
          expect(canonical, `yangxin canonical ${c},${r}`).toBe('=');
          expect(KUNNING_ROOM.ascii[r]?.[c], `yangxin closed ${c},${r}`).toBe('#');
        } else {
          expect(KUNNING_ROOM.ascii[r]?.[c], `base copy ${c},${r}`).toBe(canonical);
        }
      }
    }
    // 全状态矩阵：仅门格随开关变化，其余字符逐格照搬
    for (const innerOpen of [false, true]) {
      for (const yangxinOpen of [undefined, false, true]) {
        const room = kunningRoom({ innerOpen, yangxinOpen });
        expect(room).not.toBe(KUNNING_ROOM);
        expect(room.ascii).toHaveLength(88);
        for (let r = 0; r < H; r += 1) {
          expect(room.ascii[r]).toHaveLength(64);
          for (let c = 0; c < W; c += 1) {
            const expected = inner.has(key(c, r))
              ? (innerOpen ? '=' : '#')
              : yangxin.has(key(c, r))
                ? (yangxinOpen === true ? '=' : '#')
                : KUNNING_ROOM_ASCII[r]?.[c];
            expect(room.ascii[r]?.[c], `state ${innerOpen}/${yangxinOpen} @${c},${r}`).toBe(expected);
          }
        }
      }
    }
    // 不改基准
    expect(KUNNING_ROOM.ascii[22]?.[32]).toBe('#');
    expect(KUNNING_ROOM_ASCII[22]?.[32]).toBe('=');
  });

  it('点位 / 门格 / 分区 / 宝箱 / 巡逻 / 哨兵 契约字段齐全', () => {
    expect(KUNNING_POINTS.spawn).toEqual([32, 86]);
    expect(KUNNING_POINTS.ciningReturn).toEqual([32, 86]);
    expect(KUNNING_POINTS.frontPoolCenter).toEqual([32, 44]);
    expect(KUNNING_POINTS.innerGate).toEqual([32, 22]);
    expect(KUNNING_POINTS.innerGateDoor).toEqual(KUNNING_GATES.inner);
    expect(KUNNING_POINTS.yangxinGate).toEqual([56, 20]);
    expect(KUNNING_POINTS.yangxinDoor).toEqual(KUNNING_GATES.yangxin);
    expect(KUNNING_POINTS.eavesdrop).toEqual([12, 51]);
    expect(KUNNING_POINTS.eavesdropWall).toEqual([14, 51]);
    expect(KUNNING_POINTS.wastePile).toEqual([56, 47]);
    expect(KUNNING_POINTS.drafts).toHaveLength(3);
    expect(KUNNING_POINTS.southWestSafe).toEqual([10, 79]);
    expect(KUNNING_POINTS.bossDefeatRespawn).toEqual([32, 50]);
    expect(KUNNING_POINTS.lions).toEqual([[29, 39], [35, 39], [29, 44], [35, 44], [29, 49], [35, 49]]);
    // 石狮 2 列 × 3 行、两两至少隔 2 格
    for (let i = 0; i < 6; i += 1) {
      for (let j = i + 1; j < 6; j += 1) {
        expect(manhattan(KUNNING_POINTS.lions[i]!, KUNNING_POINTS.lions[j]!) >= 2).toBe(true);
      }
    }
    expect(KUNNING_GATES.inner).toEqual([
      [30, 21], [31, 21], [32, 21], [33, 21], [34, 21],
      [30, 22], [31, 22], [32, 22], [33, 22], [34, 22],
    ]);
    expect(KUNNING_GATES.yangxin).toEqual([[55, 18], [56, 18], [57, 18]]);
    expect(KUNNING_GATES.ciningDoor).toEqual([[31, 87], [32, 87], [33, 87]]);
    for (const [c, r] of KUNNING_GATES.ciningDoor) expect(KUNNING_ROOM.ascii[r]?.[c]).toBe('=');
    // eavesdropWall 是墙，其它点位都在全开基准可站
    expect(KUNNING_ROOM_ASCII[51]?.[14]).toBe('#');
    for (const p of [
      KUNNING_POINTS.spawn, KUNNING_POINTS.ciningReturn, KUNNING_POINTS.frontPoolCenter,
      KUNNING_POINTS.yangxinGate, KUNNING_POINTS.eavesdrop, KUNNING_POINTS.wastePile,
      KUNNING_POINTS.southWestSafe, KUNNING_POINTS.bossDefeatRespawn, ...KUNNING_POINTS.drafts,
    ] as const) {
      expect(['.', '~', 'P', '='], `point ${p[0]},${p[1]}`).toContain(KUNNING_ROOM_ASCII[p[1]]?.[p[0]]);
    }
    // 12 巡逻 = 6 太监 + 6 金吾卫
    const wantPatrolIds = [
      'south.0', 'south.1', 'south.2', 'hydrangea', 'west.alley', 'backlane.guard',
      'edict.eunuch', 'edict.guard.0', 'edict.guard.1', 'court.eunuch', 'court.guard.0', 'court.guard.1',
    ];
    expect(KUNNING_PATROLS).toHaveLength(12);
    expect(KUNNING_PATROLS.map((p) => p.id)).toEqual(wantPatrolIds);
    expect(KUNNING_PATROLS.filter((p) => p.kind === 'phantom')).toHaveLength(7);
    expect(KUNNING_PATROLS.filter((p) => p.kind === 'guard')).toHaveLength(5);
    for (const p of KUNNING_PATROLS) {
      expect(p.label).toBe(p.kind === 'phantom' ? '太监·幻影' : '金吾卫');
      expect(p.speed).toBeGreaterThan(0);
      expect(p.pauseMs).toBeGreaterThanOrEqual(0);
      expect(p.vision.rangeTiles).toBeGreaterThan(0);
      expect(p.vision.fovDeg).toBeGreaterThan(0);
    }
    expect(KUNNING_STORY_GUARDS).toHaveLength(2);
    expect(KUNNING_STORY_GUARDS.map((g) => g.at)).toEqual([[54, 20], [58, 20]]);
    expect(KUNNING_STORY_GUARDS.map((g) => g.facing)).toEqual(['right', 'left']);
    for (const g of KUNNING_STORY_GUARDS) {
      expect(KUNNING_PATROLS.some((p) => p.id === g.id)).toBe(false);
    }
    // 10 分区（title + rect 与方案一致）
    expect(KUNNING_ZONES).toHaveLength(10);
    expect(new Set(KUNNING_ZONES.map((z) => z.id)).size).toBe(10);
    const wantRects: Record<string, readonly [number, number, number, number]> = {
      southEntrance: [28, 84, 36, 87],
      southStreet: [6, 74, 58, 83],
      hydrangeaCourt: [6, 56, 20, 72],
      westAlley: [10, 34, 19, 56],
      backlane: [44, 60, 58, 73],
      edictCourt: [44, 36, 62, 58],
      yangxinAlley: [50, 18, 63, 34],
      forecourt: [20, 22, 44, 61],
      poolCore: [24, 36, 40, 52],
      innerGate: [28, 16, 36, 22],
    };
    for (const z of KUNNING_ZONES) expect(z.rect, z.id).toEqual(wantRects[z.id]);
    // 22 宝箱
    expect(KUNNING_CHESTS).toHaveLength(22);
    expect(KUNNING_CHESTS.map((c) => c.id)).toEqual(
      Array.from({ length: 22 }, (_, i) => `ch01.kunning.${String(i + 1).padStart(2, '0')}`),
    );
    for (const c of KUNNING_CHESTS) expect(c.chips >= 1 && c.chips <= 3 && Number.isInteger(c.chips)).toBe(true);
    // 56 件立物、9 种名称全覆盖（stall 摊棚已移除）
    expect(KUNNING_PROPS).toHaveLength(56);
    expect(KUNNING_PROPS.some((p) => (p.name as string) === 'stall'), 'stall 不得回归').toBe(false);
    for (const name of STANDEE_NAMES) {
      expect(KUNNING_PROPS.some((p) => p.name === name), `prop ${name}`).toBe(true);
    }
    for (const p of KUNNING_PROPS) {
      expect(STANDEE_NAMES).toContain(p.name);
      expect(p.w).toBeGreaterThan(0);
      expect(p.h).toBeGreaterThan(0);
    }
  });
});

describe('坤宁宫地图：连通性与门禁', () => {
  const closed = reach({ innerOpen: false, yangxinOpen: false });

  it('全关基准下：spawn 可达 10 区中的 9 区（1–9 区）、22 箱、偷听点、废谕堆、3 份废稿、6 狮站位、养心殿偏门', () => {
    // 1–9 区各有可达格；第 10 区（正殿内门）全关时不可达
    for (const zone of KUNNING_ZONES) {
      const cells: string[] = [];
      for (let r = zone.rect[1]; r <= zone.rect[3]; r += 1) {
        for (let c = zone.rect[0]; c <= zone.rect[2]; c += 1) {
          if (KUNNING_ROOM_ASCII[r]?.[c] && ['.', '~', 'P', '='].includes(KUNNING_ROOM_ASCII[r]![c]!)) {
            cells.push(key(c, r));
          }
        }
      }
      expect(cells.length, `zone ${zone.id} walkable cells`).toBeGreaterThan(0);
      if (zone.id === 'innerGate') {
        expect(cells.some((k) => closed.has(k)), 'innerGate zone must stay locked closed').toBe(false);
      } else {
        expect(cells.some((k) => closed.has(k)), `zone ${zone.id} reachable`).toBe(true);
      }
      // 每个开放分区至少一半可站格可达（防孤岛；第 10 区闭门时整区不可达，另测）
      if (zone.id !== 'innerGate') {
        expect(cells.filter((k) => closed.has(k)).length, `zone ${zone.id} reach ratio`).toBeGreaterThanOrEqual(Math.ceil(cells.length * 0.5));
      }
    }
    for (const p of [
      KUNNING_POINTS.spawn, KUNNING_POINTS.ciningReturn, KUNNING_POINTS.frontPoolCenter,
      KUNNING_POINTS.yangxinGate, KUNNING_POINTS.eavesdrop, KUNNING_POINTS.wastePile,
      KUNNING_POINTS.southWestSafe, KUNNING_POINTS.bossDefeatRespawn, ...KUNNING_POINTS.drafts,
    ] as const) {
      expect(closed.has(key(p[0], p[1])), `reach ${p[0]},${p[1]}`).toBe(true);
    }
    for (const c of KUNNING_CHESTS) expect(closed.has(key(c.at[0], c.at[1])), c.id).toBe(true);
    // 6 尊石狮：每尊至少一个相邻可站格可达
    for (const [c, r] of KUNNING_POINTS.lions) {
      expect(KUNNING_ROOM_ASCII[r]?.[c]).toBe('o');
      const adj = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([dc, dr]) => [c + dc, r + dr] as const);
      expect(adj.some(([ac, ar]) => closed.has(key(ac, ar))), `lion ${c},${r} stand`).toBe(true);
      for (const [ac, ar] of adj) expect(walk(kunningRoom({ innerOpen: false }), ac, ar), `lion neighbor ${ac},${ar}`).toBe(true);
    }
    // 养心殿偏门：yangxinGate 在门前可站、闭门时门格不可踩
    expect(walk(kunningRoom({ innerOpen: false, yangxinOpen: false }), 56, 20)).toBe(true);
    for (const [c, r] of KUNNING_GATES.yangxin) {
      expect(walk(kunningRoom({ innerOpen: false, yangxinOpen: false }), c, r)).toBe(false);
      expect(closed.has(key(c, r))).toBe(false);
    }
    // 内门关：正殿内殿（rows 16–20 cols 29–35）与门格均不可达
    const openInner = reach({ innerOpen: false, yangxinOpen: true });
    for (let r = 16; r <= 20; r += 1) {
      for (let c = 29; c <= 35; c += 1) expect(openInner.has(key(c, r)), `hall ${c},${r} reachable while closed`).toBe(false);
    }
    for (const [c, r] of KUNNING_GATES.inner) expect(openInner.has(key(c, r)), `inner gate ${c},${r} while closed`).toBe(false);
    // 南端返回慈宁宫门洞 ciningDoor 恒开可达
    for (const [c, r] of KUNNING_GATES.ciningDoor) expect(closed.has(key(c, r)), `ciningDoor ${c},${r}`).toBe(true);
    // 石门狮未对齐（= 内门未开）时，[32,23] 可达但 [32,22] 不可踩
    expect(closed.has(key(32, 23))).toBe(true);
    expect(closed.has(key(32, 22))).toBe(false);
  });

  it('innerOpen=true 后正殿内门与殿内全部可达；与 yangxinOpen 相互独立', () => {
    const innerOnly = reach({ innerOpen: true, yangxinOpen: false });
    for (const [c, r] of KUNNING_GATES.inner) expect(innerOnly.has(key(c, r)), `inner gate ${c},${r} open`).toBe(true);
    for (let r = 16; r <= 20; r += 1) {
      for (let c = 29; c <= 35; c += 1) expect(innerOnly.has(key(c, r)), `hall ${c},${r} open`).toBe(true);
    }
    expect(innerOnly.has(key(32, 22))).toBe(true);
    // 只开内门不会开养心殿偏门
    for (const [c, r] of KUNNING_GATES.yangxin) expect(innerOnly.has(key(c, r))).toBe(false);
    // 只开偏门不会开内门
    const yangxinOnly = reach({ innerOpen: false, yangxinOpen: true });
    for (let r = 16; r <= 22; r += 1) {
      for (let c = 29; c <= 35; c += 1) {
        if (KUNNING_ROOM_ASCII[r]?.[c] === '.' || KUNNING_ROOM_ASCII[r]?.[c] === '~') {
          expect(yangxinOnly.has(key(c, r)), `inner locked ${c},${r}`).toBe(false);
        }
      }
    }
    for (const [c, r] of KUNNING_GATES.inner) expect(yangxinOnly.has(key(c, r))).toBe(false);
    // 两门都开：门格都可踩，内殿可达
    const both = reach({ innerOpen: true, yangxinOpen: true });
    for (const [c, r] of [...KUNNING_GATES.inner, ...KUNNING_GATES.yangxin]) expect(both.has(key(c, r))).toBe(true);
    // 走道与门格在真实 room 上均 isWalkableTile
    const innerRoom = kunningRoom({ innerOpen: true, yangxinOpen: false });
    for (const [c, r] of KUNNING_GATES.inner) expect(walk(innerRoom, c, r)).toBe(true);
    for (let r = 16; r <= 20; r += 1) for (let c = 29; c <= 35; c += 1) expect(walk(innerRoom, c, r)).toBe(true);
  });

  it('所有可站格在门全关基准下属于同一连通域（除内门后的 48 格）', () => {
    const room = kunningRoom({ innerOpen: false, yangxinOpen: false });
    const all: string[] = [];
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) if (walk(room, c, r)) all.push(key(c, r));
    }
    // 全关基准：全开 2271 格 − 内门 10 格 − 偏门 3 格 = 2258 格可站；其中只有正殿内殿 35 格不可达
    // （2026-12-29 移除 5 座 stall、8 种 AI 立物轮廓变化释放部分 o 格后重新实测 2258 / 2223）。
    expect(all.length).toBe(2258);
    expect(closed.size).toBe(2223);
    const unreachable = all.filter((k) => !closed.has(k));
    expect(unreachable).toHaveLength(35);
    for (const k of unreachable) {
      const [c, r] = k.split(',').map(Number) as [number, number];
      expect(r >= 16 && r <= 20 && c >= 29 && c <= 35, `unreachable cell outside hall interior: ${k}`).toBe(true);
    }
  });
});

describe('坤宁宫地图：巡逻、宝箱与分区', () => {
  const closedRoom = kunningRoom({ innerOpen: false, yangxinOpen: false });
  const closed = reachableTiles(closedRoom);
  const canonical = kunningRoom({ innerOpen: true, yangxinOpen: true });

  it('12 条巡逻路径全部轴对齐、逐格可走、不跨墙、不进泉池安全区', () => {
    for (const p of KUNNING_PATROLS) {
      expect(p.path.length).toBeGreaterThanOrEqual(2);
      const samples = new Set<string>();
      for (let i = 0; i < p.path.length; i += 1) {
        const [c, r] = p.path[i]!;
        expect(closedRoom.ascii[r]?.[c], `${p.id} point ${c},${r}`).toMatch(/^[.~P=]$/);
        expect(walk(closedRoom, c, r), `${p.id} walk ${c},${r}`).toBe(true);
        expect(walk(canonical, c, r), `${p.id} canonical walk ${c},${r}`).toBe(true);
        expect(inRect(c, r, POOL_ZONE), `${p.id} in pool zone ${c},${r}`).toBe(false);
        if (i > 0) {
          const [pc, pr] = p.path[i - 1]!;
          expect(pc === c || pr === r, `${p.id} diagonal ${pc},${pr}->${c},${r}`).toBe(true);
          const dc = Math.sign(c - pc);
          const dr = Math.sign(r - pr);
          let cc = pc;
          let rr = pr;
          while (cc !== c || rr !== r) {
            cc += dc;
            rr += dr;
            expect(walk(closedRoom, cc, rr), `${p.id} segment cell ${cc},${rr}`).toBe(true);
            expect(inRect(cc, rr, POOL_ZONE), `${p.id} segment in pool zone ${cc},${rr}`).toBe(false);
            samples.add(key(cc, rr));
          }
        }
        samples.add(key(c, r));
      }
      for (const k of samples) {
        const [c, r] = k.split(',').map(Number) as [number, number];
        expect(KUNNING_TERRAIN[r]?.[c], `${p.id} water ${k}`).not.toBe('w');
        expect(KUNNING_ROOM_ASCII[r]?.[c], `${p.id} obstacle ${k}`).not.toBe('o');
        expect(KUNNING_GATES.inner.some(([gc, gr]) => gc === c && gr === r)).toBe(false);
        expect(KUNNING_GATES.yangxin.some(([gc, gr]) => gc === c && gr === r)).toBe(false);
      }
    }
  });

  it('巡逻区域归属：每条巡逻的全部采样格落在指定分区（南横街 3 / 影壁院 / 西巷 / 后巷 / 废谕院 3 / 前庭 3）', () => {
    const zoneOf = (id: string): readonly [number, number, number, number] => KUNNING_ZONES.find((z) => z.id === id)!.rect;
    const expectation: Record<string, string> = {
      'south.0': 'southStreet', 'south.1': 'southStreet', 'south.2': 'southStreet',
      hydrangea: 'hydrangeaCourt', 'west.alley': 'westAlley', 'backlane.guard': 'backlane',
      'edict.eunuch': 'edictCourt', 'edict.guard.0': 'edictCourt', 'edict.guard.1': 'edictCourt',
      'court.eunuch': 'forecourt', 'court.guard.0': 'forecourt', 'court.guard.1': 'forecourt',
    };
    for (const p of KUNNING_PATROLS) {
      const rect = zoneOf(expectation[p.id]!);
      for (let i = 0; i < p.path.length; i += 1) {
        const [c0, r0] = p.path[i]!;
        if (i > 0) {
          const [pc, pr] = p.path[i - 1]!;
          const steps = Math.max(Math.abs(c0 - pc), Math.abs(r0 - pr));
          for (let s = 1; s <= steps; s += 1) {
            const c = pc + Math.sign(c0 - pc) * s;
            const r = pr + Math.sign(r0 - pr) * s;
            expect(inRect(c, r, rect), `${p.id} sample ${c},${r} outside ${expectation[p.id]}`).toBe(true);
          }
        }
        expect(inRect(c0, r0, rect), `${p.id} node ${c0},${r0} outside ${expectation[p.id]}`).toBe(true);
      }
    }
  });

  it('22 宝箱：可站可达、两两 ≥5 格、chips 1–3、每箱至少两面贴墙/水/立物、分区数量 4/3/3/2/4/4/2', () => {
    const groups: Record<string, readonly string[]> = {
      south: ['01', '02', '03', '04'],
      hydrangea: ['05', '06', '07'],
      westAlley: ['08', '09', '10'],
      backlane: ['11', '12'],
      edict: ['13', '14', '15', '16'],
      forecourt: ['17', '18', '19', '20'],
      branch: ['21', '22'],
    };
    const byId = new Map(KUNNING_CHESTS.map((c) => [c.id.slice(-2), c]));
    for (const [grp, ids] of Object.entries(groups)) {
      for (const id of ids) {
        const chest = byId.get(id);
        expect(chest, `${grp} chest ${id}`).toBeDefined();
        const [c, r] = chest!.at;
        expect(closedRoom.ascii[r]?.[c], `chest ${chest!.id} tile`).toBe('.');
        expect(walk(closedRoom, c, r)).toBe(true);
        expect(closed.has(key(c, r)), `chest ${chest!.id} reach`).toBe(true);
        // 至少两面被墙/立物/水挡住
        const blocked = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dc, dr]) => {
          const ch = KUNNING_ROOM_ASCII[r + dr]?.[c + dc];
          return ch === '#' || ch === 'o';
        }).length;
        expect(blocked, `chest ${chest!.id} @${c},${r} blocked sides`).toBeGreaterThanOrEqual(2);
        // 且不压在任何交互点 / 巡逻路径 / 门格上
        for (const p of [
          KUNNING_POINTS.spawn, KUNNING_POINTS.frontPoolCenter, KUNNING_POINTS.eavesdrop,
          KUNNING_POINTS.wastePile, KUNNING_POINTS.southWestSafe, KUNNING_POINTS.bossDefeatRespawn,
          ...KUNNING_POINTS.drafts,
        ] as const) {
          expect(key(c, r)).not.toBe(key(p[0], p[1]));
        }
        for (const [gc, gr] of [...KUNNING_GATES.inner, ...KUNNING_GATES.yangxin, ...KUNNING_GATES.ciningDoor]) {
          expect(key(c, r)).not.toBe(key(gc, gr));
        }
      }
    }
    // 两两距离（欧氏）≥ 5
    for (let i = 0; i < KUNNING_CHESTS.length; i += 1) {
      for (let j = i + 1; j < KUNNING_CHESTS.length; j += 1) {
        const [c1, r1] = KUNNING_CHESTS[i]!.at;
        const [c2, r2] = KUNNING_CHESTS[j]!.at;
        const d = Math.hypot(c1 - c2, r1 - r2);
        expect(d, `${KUNNING_CHESTS[i]!.id} vs ${KUNNING_CHESTS[j]!.id} = ${d.toFixed(1)}`).toBeGreaterThanOrEqual(5);
      }
    }
    // 大致所属分区：01–04 南横街、05–07 影壁院、08–10 西巷、11–12 后巷、13–16 废谕院、17–20 前庭、21 前庭西回廊、22 中轴支巷（未列分区）
    const rectOf = (id: string): readonly [number, number, number, number] => KUNNING_ZONES.find((z) => z.id === id)!.rect;
    for (const id of groups.south!) expect(inRect(byId.get(id)!.at[0], byId.get(id)!.at[1], rectOf('southStreet'))).toBe(true);
    for (const id of groups.hydrangea!) expect(inRect(byId.get(id)!.at[0], byId.get(id)!.at[1], rectOf('hydrangeaCourt'))).toBe(true);
    for (const id of groups.westAlley!) expect(inRect(byId.get(id)!.at[0], byId.get(id)!.at[1], rectOf('westAlley'))).toBe(true);
    for (const id of groups.backlane!) expect(inRect(byId.get(id)!.at[0], byId.get(id)!.at[1], rectOf('backlane'))).toBe(true);
    for (const id of groups.edict!) expect(inRect(byId.get(id)!.at[0], byId.get(id)!.at[1], rectOf('edictCourt'))).toBe(true);
    for (const id of groups.forecourt!) expect(inRect(byId.get(id)!.at[0], byId.get(id)!.at[1], rectOf('forecourt'))).toBe(true);
    expect(inRect(byId.get('21')!.at[0], byId.get('21')!.at[1], rectOf('forecourt'))).toBe(true);
    for (const z of KUNNING_ZONES) {
      const c21 = byId.get('22')!.at;
      if (z.id !== 'southEntrance') expect(inRect(c21[0], c21[1], z.rect), 'branch chest 22 is in the axis branch alley').toBe(false);
    }
    // 6 狮站位不与宝箱/废稿/废谕堆重合
    for (const [lc, lr] of KUNNING_POINTS.lions) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const k = key(lc + dc, lr + dr);
        expect(KUNNING_CHESTS.some((c) => key(c.at[0], c.at[1]) === k)).toBe(false);
        expect(KUNNING_POINTS.drafts.some((d) => key(d[0], d[1]) === k)).toBe(false);
        expect(key(KUNNING_POINTS.wastePile[0], KUNNING_POINTS.wastePile[1])).not.toBe(k);
      }
    }
  });

  it('剧情哨兵与偏门：哨兵立于门前两侧、可站；yangxin 门格在 KUNNING_STORY_GUARDS 之间', () => {
    for (const g of KUNNING_STORY_GUARDS) {
      expect(walk(closedRoom, g.at[0], g.at[1]), `story guard ${g.id} standable`).toBe(true);
      expect(closedRoom.ascii[g.at[1]]?.[g.at[0]]).toBe('.');
      expect(closed.has(key(g.at[0], g.at[1]))).toBe(true);
      expect(g.kind).toBe('guard');
      expect(g.label).toBe('金吾卫');
    }
    const [g0, g1] = KUNNING_STORY_GUARDS;
    expect(g0!.at[1]).toBe(g1!.at[1]);
    const gateCols = KUNNING_GATES.yangxin.map(([c]) => c);
    expect(g0!.at[0] < Math.min(...gateCols)).toBe(true);
    expect(g1!.at[0] > Math.max(...gateCols)).toBe(true);
    expect(key(KUNNING_POINTS.yangxinGate[0], KUNNING_POINTS.yangxinGate[1])).toBe(key(g0!.at[0] + 2, g0!.at[1]));
  });
});

describe('坤宁宫地图：gen 元数据、视觉格与防空气墙', () => {
  it('gen 常量与 20 块底图元数据/URL/磁盘文件/真实尺寸（768×864 源 px）', () => {
    expect(KUNNING_MAP_TILE).toBe(96);
    expect(KUNNING_MAP_COLS).toBe(64);
    expect(KUNNING_MAP_ROWS).toBe(88);
    expect(KUNNING_MAP_BLOCKS).toHaveLength(20);
    const seen = new Set<number>();
    for (let i = 0; i < KUNNING_MAP_BLOCKS.length; i += 1) {
      const b = KUNNING_MAP_BLOCKS[i]!;
      expect(b.index).toBe(i);
      expect(seen.has(i)).toBe(false);
      seen.add(i);
      expect(b.key).toBe(`img.map.ch01.kunning.terrain${i}`);
      expect(b.url).toBe(`assets/img/map/ch01/kunning/terrain-${i}.webp`);
      expect(b.cols).toBe(16);
      expect(b.rows).toBe(18);
      expect(b.col % 16).toBe(0);
      expect(b.row % 18).toBe(0);
      expect(b.col / 16).toBe(i % 4);
      expect(b.row / 18).toBe(Math.floor(i / 4));
      expect(b.w).toBe(16 * 96);
      expect(b.h).toBe(18 * 96);
      const file = join(ROOT, 'public', b.url);
      expect(existsSync(file), `block file ${b.url}`).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1024);
      const buf = readFileSync(file);
      expect(webpDims(buf), `block ${i} webp dims`).toEqual({ width: 768, height: 864 });
    }
    // 4 列 × 5 行覆盖 64×90 格
    expect(Math.max(...KUNNING_MAP_BLOCKS.map((b) => b.col + b.cols))).toBe(64);
    expect(Math.max(...KUNNING_MAP_BLOCKS.map((b) => b.row + b.rows))).toBe(90);
  });

  it('9 种立物：8 张 AI 生成立物（webp）+ draft-box 复用旧地图宝箱；stall 素材已移除', () => {
    expect(KUNNING_MAP_STANDEES).toHaveLength(KUNNING_PROPS.length);
    expect(KUNNING_MAP_STANDEES).toHaveLength(56);
    const dir = join(ROOT, 'public', 'assets', 'img', 'map', 'ch01', 'kunning', 'standees');
    expect(existsSync(join(dir, 'stall.webp')), 'stall.webp 应已删除').toBe(false);
    expect(existsSync(join(dir, 'draft-box.webp')), 'draft-box.webp 应已删除（改用宝箱素材）').toBe(false);
    expect(existsSync(join(ROOT, 'public', 'assets', 'img', 'ui', 'ch01', 'kitchen', 'chest_closed.png'))).toBe(true);
    for (const name of STANDEE_NAMES) {
      const metas = KUNNING_MAP_STANDEES.filter((s) => s.name === name);
      expect(metas.length, `standee ${name} used`).toBeGreaterThan(0);
      if (name === 'draft-box') {
        // 旧地图宝箱资产 112×112，立物格按 188×184 设计 px 复用同一张图；不再有独立 webp。
        for (const s of metas) {
          expect(s.key).toBe(STANDEE_KEY[name]);
          expect([s.w, s.h]).toEqual([188, 184]);
          expect(s.probes.length).toBeGreaterThan(0);
        }
      } else {
        const file = join(dir, `${name}.webp`);
        expect(existsSync(file), `standee ${name}`).toBe(true);
        const buf = readFileSync(file);
        expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
        expect(buf.toString('ascii', 8, 12)).toBe('WEBP');
        expect(buf.toString('ascii', 12, 16)).toBe('VP8X'); // RGBA（带 alpha）WebP
        const dims = webpDims(buf)!;
        expect(dims, `standee ${name} dims`).not.toBeNull();
        for (const s of metas) {
          expect(s.key).toBe(STANDEE_KEY[name]);
          expect(s.w).toBe(dims.width * 2);
          expect(s.h).toBe(dims.height * 2);
          expect(s.probes.length).toBeGreaterThan(0);
        }
      }
    }
    // 立物清单与 KUNNING_PROPS 一一对应（name / col,row / w,h / flip）
    for (let i = 0; i < KUNNING_PROPS.length; i += 1) {
      const prop = KUNNING_PROPS[i]!;
      const meta = KUNNING_MAP_STANDEES[i]!;
      expect(meta.name).toBe(prop.name);
      expect([meta.col, meta.row]).toEqual(prop.at);
      expect([meta.w, meta.h]).toEqual([prop.w, prop.h]);
      expect(meta.flip).toBe(prop.flip === true);
      // 奇数格宽立物以锚定格中心为 x；偶数格宽以格簇中心（列边界）为 x
      const wt = Math.round(prop.w / 96);
      const c0 = wt === 1 ? prop.at[0] : prop.at[0] - 1;
      expect(meta.x).toBe((c0 + wt / 2) * 96);
      expect(meta.y).toBe((prop.at[1] + 1) * 96);
    }
  });

  it('探针格全部落在不可走格（# / o），没有任何可走格被立物不透明探针覆盖', () => {
    let total = 0;
    for (const s of KUNNING_MAP_STANDEES) {
      for (const p of s.probes) {
        total += 1;
        const ch = KUNNING_ROOM_ASCII[p.row]?.[p.col];
        expect(ch, `standee ${s.name}@${s.col},${s.row} probe ${p.col},${p.row}`).toMatch(/^[#o]$/);
        expect(['.', '~', 'P', '=']).not.toContain(ch);
        expect(p.weight).toBeGreaterThanOrEqual(0.05);
        expect(p.weight).toBeLessThanOrEqual(1.5);
        expect(p.col).toBeGreaterThanOrEqual(0);
        expect(p.col).toBeLessThan(64);
        expect(p.row).toBeGreaterThanOrEqual(0);
        expect(p.row).toBeLessThan(88);
      }
    }
    expect(total).toBeGreaterThan(200);
  });

  it('无空气墙：每个 o 格=水/立物探针/石狮座；每个 # 格都入 draw_walls；没有墙/水越出底图范围', () => {
    const probeSet = new Set<string>();
    for (const s of KUNNING_MAP_STANDEES) for (const p of s.probes) probeSet.add(key(p.col, p.row));
    const lionSet = new Set(KUNNING_POINTS.lions.map(([c, r]) => key(c, r)));
    let oCount = 0;
    let wallCount = 0;
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        const ch = KUNNING_ROOM_ASCII[r]?.[c];
        const t = KUNNING_TERRAIN[r]?.[c];
        if (ch === 'o') {
          oCount += 1;
          const water = t === 'w';
          expect(water || probeSet.has(key(c, r)) || lionSet.has(key(c, r)), `o cell ${c},${r} invisible`).toBe(true);
        }
        if (ch === '#') {
          wallCount += 1;
          expect(t).toBe('x');
          expect(KUNNING_ROOM.ascii[r]?.[c]).toBe('#');
        }
        if (ch === '.' || ch === '~' || ch === 'P' || ch === '=') {
          expect(['x', 'w']).not.toContain(t);
          expect(probeSet.has(key(c, r)), `walkable ${c},${r} under standee opaque probe`).toBe(false);
        }
      }
    }
    expect(oCount).toBeGreaterThan(100);
    expect(wallCount).toBeGreaterThan(1000);
    // 底图绘制范围：20 块覆盖 64×88 格（90 行里前 88 行）
    for (let r = 0; r < H; r += 4) {
      for (let c = 0; c < W; c += 4) {
        const block = KUNNING_MAP_BLOCKS.find((b) => inRect(c, r, [b.col, b.row, b.col + b.cols - 1, b.row + b.rows - 1]));
        expect(block, `cell ${c},${r} has block`).toBeDefined();
      }
    }
    // 水面在底图块内：每个水格都被某个块覆盖且有对应 water rect
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        if (KUNNING_TERRAIN[r]?.[c] !== 'w') continue;
        expect(KUNNING_MAP_WATER_RECTS.some((wr) => inRect(c, r, [wr[0], wr[1], wr[2] - 1, wr[3] - 1])), `water ${c},${r} in rect`).toBe(true);
        expect(KUNNING_ROOM_ASCII[r]?.[c]).toBe('o');
      }
    }
    // 水面矩形数量与范围
    expect(KUNNING_MAP_WATER_RECTS).toHaveLength(12);
    for (const wr of KUNNING_MAP_WATER_RECTS) {
      expect(wr[0]).toBeGreaterThanOrEqual(24);
      expect(wr[2]).toBeLessThanOrEqual(41);
      expect(wr[1]).toBeGreaterThanOrEqual(36);
      expect(wr[3]).toBeLessThanOrEqual(53);
    }
  });

  it('compose 脚本护栏：draw_walls 覆盖所有 #、立物探针/覆盖检查存在、不使用 AI/随机网络', () => {
    const compose = readFileSync(join(ROOT, 'tools/compose-kunning-map.py'), 'utf8');
    expect(compose).toContain('A.draw_walls(img, walls, S, doors=set(), deep=deep_walls');
    expect(compose).toContain('if ch == "#":');
    expect(compose).toContain('standee_warning');
    expect(compose).toContain('uncovered');
    // 2026-12-29：立物改为游戏素材大师生成的只读 webp + 复用宝箱；compose 不再用 Pillow 画立物。
    expect(compose).toContain('standee_image(name)');
    expect(compose).toContain('STANDEE_SOURCE_SIZES');
    expect(compose).toContain('CHEST_CLOSED_PNG');
    expect(compose).not.toContain('KA.standee(name)');
    expect(compose).not.toContain('stall');
    expect(compose).toContain('KUNNING_MAP_STANDEES');
    expect(compose).toContain('KUNNING_MAP_OVERHEAD');
    expect(compose).toContain('KUNNING_MAP_WATER_RECTS');
    expect(compose).toMatch(/rng_for\(20261229, 1\)/);
    expect(compose).not.toMatch(/requests\.|urllib|http/);
    const art = readFileSync(join(ROOT, 'tools/kunning_art.py'), 'utf8');
    expect(art).toContain('游戏素材大师');
    expect(art).not.toContain('def draw_');
    expect(art).not.toContain('STANDEE_SIZES');
    // 证据文件
    const evidence = join(ROOT, '.evidence/kunning-map');
    for (const f of ['kunning-full.png', 'map-manifest.json', 'kunning-zoom-pool.png']) {
      expect(existsSync(join(evidence, f)), `evidence ${f}`).toBe(true);
    }
  });

  it('overhead 墙格段与 overhead 几何一致：每段都落在底图块内且逐格是 #，y-sort 底缘 = (row+1)*96', () => {
    expect(KUNNING_MAP_OVERHEAD.length).toBeGreaterThan(40);
    for (const o of KUNNING_MAP_OVERHEAD) {
      expect(o.key).toBe(`img.map.ch01.kunning.terrain${o.index}`);
      expect(o.index).toBeGreaterThanOrEqual(0);
      expect(o.index).toBeLessThan(20);
      const blk = KUNNING_MAP_BLOCKS[o.index]!;
      expect(o.sx).toBeGreaterThanOrEqual(0);
      expect(o.sy).toBeGreaterThanOrEqual(0);
      expect(o.sx + o.sw).toBeLessThanOrEqual(blk.cols * 48);
      expect(o.sy + o.sh).toBeLessThanOrEqual(blk.rows * 48);
      expect(o.x).toBe(o.col * 96);
      expect(o.y).toBe(o.row * 96);
      expect(o.w).toBe(o.cols * 96);
      const rowsSpanned = Math.round(o.sh / 48);
      expect(o.rows).toBe(rowsSpanned);
      expect(o.sw).toBe(o.cols * 48);
      expect(o.bottomY).toBe((o.row + rowsSpanned) * 96);
      expect(rowsSpanned).toBeGreaterThanOrEqual(1);
      for (let r = o.row; r < o.row + rowsSpanned; r += 1) {
        for (let c = o.col; c < o.col + o.cols; c += 1) {
          expect(KUNNING_ROOM_ASCII[r]?.[c], `overhead cell ${c},${r}`).toBe('#');
        }
      }
    }
  });

  it('gen 分区世界矩形与 KUNNING_ZONES 一致（×96）', () => {
    expect(KUNNING_MAP_ZONES).toHaveLength(10);
    for (let i = 0; i < 10; i += 1) {
      const z = KUNNING_ZONES[i]!;
      const m = KUNNING_MAP_ZONES[i]!;
      expect(m.id).toBe(z.id);
      expect(m.title).toBe(z.title);
      expect(m.rect).toEqual([z.rect[0] * 96, z.rect[1] * 96, (z.rect[2] + 1) * 96, (z.rect[3] + 1) * 96]);
    }
  });
});
