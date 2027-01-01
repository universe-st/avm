import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  KUNNING_CHESTS,
  KUNNING_COLS,
  KUNNING_GATES,
  KUNNING_PATROLS,
  KUNNING_PAPER_PILES,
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
import { KUNNING_LION_COUNT, KUNNING_LION_INITIAL, KUNNING_LION_ORDER, KUNNING_LION_TARGET } from '../src/map/core/kunning-puzzle';
import { KUNNING_LION_BOWLS_TILE, kunningFeederChannels, kunningWaterworksLayout } from '../src/world/kunning-waterworks';
import { KUNNING_ASSET_KEYS } from '../src/assets/keys';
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
import { kunningOverheadChunks, kunningOverheadDepth, kunningOverheadReveal } from '../src/world/kunning-overhead';
import { characterDepth } from '../src/render/layers';
import { newKunningState } from '../src/app/kunning-state';
import { kunningAreaMapDrawSpec, KUNNING_MAP_TILE as KUNNING_SCREEN_MAP_TILE } from '../src/ui/kunning-map';

const ROOT = process.cwd();
const W = 64;
const H = 88;

const key = (c: number, r: number): string => `${c},${r}`;
const walk = (room: ReturnType<typeof kunningRoom>, c: number, r: number): boolean => isWalkableTile(room, c, r);
const reach = (state: KunningRoomState): ReadonlySet<string> => reachableTiles(kunningRoom(state));
const inRect = (c: number, r: number, rect: readonly number[]): boolean =>
  c >= rect[0]! && r >= rect[1]! && c <= rect[2]! && r <= rect[3]!;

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

const CONTRACT_PROP_NAMES = [
  'rockery', 'flowerpot', 'hedge', 'lantern', 'edict-pile',
  'tree-bloom', 'tree-bare', 'censer', 'crane', 'reeds', 'peony', 'peony-white', 'peony-pink', 'hosta',
  'stone-bench', 'well',
  'flower-cluster-pink', 'flower-cluster-iris', 'stone-table', 'bronze-vat', 'stone-spire',
] as const;
type ContractPropName = (typeof CONTRACT_PROP_NAMES)[number];

const CONTRACT_PROP_KEY: Record<ContractPropName, string> = {
  rockery: KUNNING_ASSET_KEYS.map.standees.rockery,
  hedge: KUNNING_ASSET_KEYS.map.standees.hedge,
  lantern: KUNNING_ASSET_KEYS.map.standees.lantern,
  'tree-bloom': KUNNING_ASSET_KEYS.map.standees.treeBloom,
  'tree-bare': KUNNING_ASSET_KEYS.map.standees.treeBare,
  reeds: KUNNING_ASSET_KEYS.map.standees.reeds,
  peony: KUNNING_ASSET_KEYS.map.standees.peony,
  'peony-white': KUNNING_ASSET_KEYS.map.standees.peonyWhite,
  'peony-pink': KUNNING_ASSET_KEYS.map.standees.peonyPink,
  hosta: KUNNING_ASSET_KEYS.map.standees.hosta,
  flowerpot: KUNNING_ASSET_KEYS.map.standees.flowerpot,
  censer: KUNNING_ASSET_KEYS.map.standees.censer,
  crane: KUNNING_ASSET_KEYS.map.standees.crane,
  'edict-pile': KUNNING_ASSET_KEYS.map.standees.edictPile,
  'stone-bench': KUNNING_ASSET_KEYS.map.standees.stoneBench,
  well: KUNNING_ASSET_KEYS.map.standees.well,
  'flower-cluster-pink': KUNNING_ASSET_KEYS.map.standees.flowerClusterPink,
  'flower-cluster-iris': KUNNING_ASSET_KEYS.map.standees.flowerClusterIris,
  'stone-table': KUNNING_ASSET_KEYS.map.standees.stoneTable,
  'bronze-vat': KUNNING_ASSET_KEYS.map.standees.bronzeVat,
  'stone-spire': KUNNING_ASSET_KEYS.map.standees.stoneSpire,
};

const CONTRACT_SOURCE_FILE: Record<ContractPropName, string> = {
  rockery: 'public/assets/img/map/ch01/cining/standees/rockery.webp',
  hedge: 'public/assets/img/map/ch01/kunning/standees/hedge.webp',
  lantern: 'public/assets/img/map/ch01/cining/standees/lantern.webp',
  'tree-bloom': 'public/assets/img/map/ch01/cining/standees/tree-bloom.webp',
  'tree-bare': 'public/assets/img/map/ch01/cining/standees/tree-bare.webp',
  reeds: 'public/assets/img/map/ch01/cining/standees/reeds.webp',
  peony: 'public/assets/img/map/ch01/cining/standees/peony-main.webp',
  'peony-white': 'public/assets/img/map/ch01/cining/standees/peony-white.webp',
  'peony-pink': 'public/assets/img/map/ch01/cining/standees/peony-pink.webp',
  hosta: 'public/assets/img/map/ch01/cining/standees/hosta.webp',
  flowerpot: 'public/assets/img/map/ch01/kunning/standees/flowerpot.webp',
  censer: 'public/assets/img/map/ch01/kunning/standees/censer.webp',
  crane: 'public/assets/img/map/ch01/kunning/standees/crane.webp',
  'edict-pile': 'public/assets/img/map/ch01/kunning/standees/edict-pile.webp',
  'stone-bench': 'public/assets/img/map/ch01/kunning/standees/stone-bench.webp',
  well: 'public/assets/img/map/ch01/kunning/standees/well.webp',
  'flower-cluster-pink': 'public/assets/img/map/ch01/cining/standees/flower-cluster-pink.webp',
  'flower-cluster-iris': 'public/assets/img/map/ch01/cining/standees/flower-cluster-iris.webp',
  'stone-table': 'public/assets/img/map/ch01/cining/standees/stone-table.webp',
  'bronze-vat': 'public/assets/img/map/ch01/cining/standees/bronze-vat.webp',
  'stone-spire': 'public/assets/img/map/ch01/cining/standees/stone-spire.webp',
};

const HALL_INTERIOR = new Set<string>();
for (let r = 16; r <= 20; r += 1) {
  for (let c = 29; c <= 35; c += 1) HALL_INTERIOR.add(key(c, r));
}
const DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function patrolSegmentCells(path: readonly (readonly [number, number])[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < path.length; i += 1) {
    const pt = path[i]!;
    out.push([pt[0], pt[1]]);
    if (i === 0) continue;
    const prev = path[i - 1]!;
    if (prev[0] === pt[0] && prev[1] === pt[1]) continue;
    const dc = prev[0] === pt[0] ? 0 : pt[0] > prev[0] ? 1 : -1;
    const dr = prev[1] === pt[1] ? 0 : pt[1] > prev[1] ? 1 : -1;
    let c = prev[0];
    let r = prev[1];
    while (c !== pt[0] || r !== pt[1]) {
      c += dc;
      r += dr;
      out.push([c, r]);
    }
  }
  return out;
}

describe('坤宁宫宫阙地图：契约点位、门格与地形', () => {
  it('尺寸、门格与全部固定契约点位与 CONTRACT §1 完全一致', () => {
    expect(KUNNING_COLS).toBe(64);
    expect(KUNNING_ROWS).toBe(88);
    expect(KUNNING_ROOM_ASCII).toHaveLength(88);
    for (const line of KUNNING_ROOM_ASCII) expect(line).toHaveLength(64);
    expect(validateKunningData()).toEqual([]);
    // 契约把出生点从 P 北移至 [32,84]、ASCII P 留在返回慈宁宫门洞标记格 [32,86]；通用 validateRoom 假定 spawn 必在 P 上，
    // 故只豁免这一条 spawn-at-P 约定，其余通用校验必须零错误（本房间专属 validateKunningData 已零错误）。
    expect(validateRoom(KUNNING_ROOM).filter((e) => !e.includes('必须落在 P 上'))).toEqual([]);

    expect(KUNNING_POINTS.spawn).toEqual([32, 84]);
    expect(KUNNING_ROOM.spawn.at).toEqual([32, 84]);
    expect(KUNNING_ROOM.spawn.at).not.toEqual(KUNNING_POINTS.ciningReturn);
    expect(KUNNING_POINTS.ciningReturn).toEqual([32, 86]);
    expect(KUNNING_POINTS.frontPoolCenter).toEqual([32, 44]);
    expect(KUNNING_POINTS.innerGate).toEqual([32, 22]);
    expect(KUNNING_POINTS.yangxinGate).toEqual([56, 20]);
    expect(KUNNING_POINTS.eavesdrop).toEqual([12, 51]);
    expect(KUNNING_POINTS.eavesdropWall).toEqual([14, 51]);
    expect(KUNNING_POINTS.wastePile).toEqual([56, 47]);
    expect(KUNNING_POINTS.drafts).toEqual([[47, 41], [51, 45], [59, 49], [50, 56], [55, 56]]);
    expect(KUNNING_POINTS.southWestSafe).toEqual([10, 80]);
    expect(KUNNING_POINTS.bossDefeatRespawn).toEqual([32, 50]);
    expect(KUNNING_POINTS.lions).toEqual([[29, 37], [35, 37], [35, 51], [29, 51]]);

    const gateList = (cells: readonly (readonly [number, number])[]) =>
      cells.map(([c, r]) => `${c},${r}`).sort();
    const rangeCells = (c0: number, r0: number, c1: number, r1: number) => {
      const out: Array<[number, number]> = [];
      for (let r = r0; r <= r1; r += 1) for (let c = c0; c <= c1; c += 1) out.push([c, r]);
      return out;
    };
    expect(gateList(KUNNING_GATES.inner)).toEqual(gateList(rangeCells(30, 21, 34, 22)));
    expect(gateList(KUNNING_GATES.yangxin)).toEqual(gateList([[55, 18], [56, 18], [57, 18]]));
    expect(gateList(KUNNING_GATES.ciningDoor)).toEqual(gateList([[31, 87], [32, 87], [33, 87]]));
    expect(gateList(KUNNING_GATES.moonWest)).toEqual(gateList(rangeCells(19, 39, 20, 41)));
    expect(gateList(KUNNING_GATES.moonEast)).toEqual(gateList(rangeCells(44, 39, 45, 41)));
    expect(gateList(KUNNING_GATES.outerGate)).toEqual(gateList([[31, 61], [32, 61], [33, 61]]));

    for (const cells of Object.values(KUNNING_GATES)) {
      for (const [c, r] of cells) {
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('=');
        expect(KUNNING_TERRAIN[r]![c]).toBe('d');
      }
    }
    const openRoom = kunningRoom({ innerOpen: true, yangxinOpen: true });
    for (const cells of Object.values(KUNNING_GATES)) {
      for (const [c, r] of cells) expect(walk(openRoom, c, r)).toBe(true);
    }
  });

  it('地形字符约束：墙 x、水 w（88 格且 ASCII 为 o）、门 d，草土 g 不压墙/水/门且 f 不用', () => {
    let waterCount = 0;
    let fCount = 0;
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        const a = KUNNING_ROOM_ASCII[r]![c]!;
        const t = KUNNING_TERRAIN[r]![c]!;
        if (a === '#') expect(t).toBe('x');
        if (t === 'w') {
          waterCount += 1;
          expect(a).toBe('o');
        }
        if (a === '=') expect(t).toBe('d');
        if (a === '.' || a === '~' || a === 'P') {
          expect(t).not.toBe('x');
          expect(t).not.toBe('w');
        }
        if (t === 'g') expect(a).toBe('o');
        if (t === 'f') fCount += 1;
      }
    }
    expect(waterCount).toBe(88);
    expect(fCount).toBe(0);

    // 两池精确范围与御桥
    for (let r = 39; r <= 49; r += 1) {
      for (const c of [27, 28, 29, 30, 34, 35, 36, 37]) {
        expect(KUNNING_TERRAIN[r]![c]).toBe('w');
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('o');
      }
    }
    for (let r = 38; r <= 50; r += 1) {
      for (const c of [31, 32, 33]) {
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('.');
        expect(KUNNING_TERRAIN[r]![c]).toBe('b');
      }
    }
    expect(KUNNING_ROOM_ASCII[86]![32]).toBe('P');
    expect(KUNNING_TERRAIN[44]![32]).toBe('b');
  });

  it('10 分区 id 不变，poolCore 改题「前庭核心 · 四狮莲池」，gen 分区同步', () => {
    const ids = KUNNING_ZONES.map((z) => z.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    expect([...ids].sort()).toEqual([
      'backlane', 'edictCourt', 'forecourt', 'hydrangeaCourt', 'innerGate',
      'poolCore', 'southEntrance', 'southStreet', 'westAlley', 'yangxinAlley',
    ]);
    expect(KUNNING_ZONES.find((z) => z.id === 'poolCore')?.title).toBe('前庭核心 · 四狮莲池');
    expect(KUNNING_MAP_ZONES).toHaveLength(10);
    for (const z of KUNNING_ZONES) {
      const [c0, r0, c1, r1] = z.rect;
      expect(c0).toBeGreaterThanOrEqual(0);
      expect(c1).toBeLessThan(W);
      expect(r0).toBeGreaterThanOrEqual(0);
      expect(r1).toBeLessThan(H);
      expect(c1).toBeGreaterThanOrEqual(c0);
      expect(r1).toBeGreaterThanOrEqual(r0);
      const m = KUNNING_MAP_ZONES.find((mz) => mz.id === z.id)!;
      expect(m.title).toBe(z.title);
      expect(m.rect).toEqual([c0 * 96, r0 * 96, (c1 + 1) * 96, (r1 + 1) * 96]);
    }
    // poolCore 覆盖 4 狮与 4 条入池石槽干岸段
    const pool = KUNNING_ZONES.find((z) => z.id === 'poolCore')!.rect;
    for (const [c, r] of KUNNING_POINTS.lions) expect(inRect(c, r, pool)).toBe(true);
    for (const [c, r] of ([[29, 38], [35, 38], [35, 50], [29, 50]] as Array<[number, number]>)) expect(inRect(c, r, pool)).toBe(true);
  });
});

describe('坤宁宫四狮：4 狮座、4 邻格、御桥与四渠四碗干砖保障', () => {
  const closedRoom = kunningRoom({ innerOpen: false, yangxinOpen: false });

  it('4 座石狮座为 o，各自上下左右 4 邻格全关基准可站', () => {
    expect(KUNNING_LION_COUNT).toBe(4);
    expect(KUNNING_LION_ORDER).toEqual(['northWest', 'northEast', 'southEast', 'southWest']);
    expect(KUNNING_LION_TARGET).toEqual([2, 2, 0, 0]);
    expect(KUNNING_LION_INITIAL).toEqual([1, 0, 3, 2]);
    expect(KUNNING_POINTS.lions).toHaveLength(4);
    for (const [c, r] of KUNNING_POINTS.lions) {
      expect(KUNNING_ROOM_ASCII[r]![c]).toBe('o');
      expect(KUNNING_TERRAIN[r]![c]).not.toBe('w');
      for (const [dc, dr] of DIRS) {
        expect(walk(closedRoom, c + dc, r + dr)).toBe(true);
        expect(KUNNING_ROOM_ASCII[r + dr]![c + dc]).not.toBe('o');
      }
    }
  });

  it('废弃四碗与溢流外框（bowls/spillPaths 恒空），4 条 kunningFeederChannels 干岸起止、落水点在对应池 w 内', () => {
    expect(KUNNING_LION_BOWLS_TILE).toEqual([]);
    const layout = kunningWaterworksLayout(closedRoom, 96);
    expect(layout.bowls).toEqual([]);
    expect(layout.spillPaths).toEqual([]);
    expect(layout.feeders).toHaveLength(4);

    const feeders = kunningFeederChannels(closedRoom, 96);
    expect(feeders).toHaveLength(4);
    const expectedPond = [0, 1, 1, 0]; // NW/SW → 西池 0；NE/SE → 东池 1
    for (let i = 0; i < 4; i += 1) {
      const f = feeders[i]!;
      expect(f.lionIndex).toBe(i);
      expect(f.dir).toBe(KUNNING_LION_TARGET[i]);
      expect(f.pondIndex).toBe(expectedPond[i]);
      expect(f.cells.length).toBeGreaterThan(0);
      // start / end / 石槽覆盖格全在干岸（非水 w、非 o 障碍、可走）
      for (const pt of [f.start, f.end]) {
        const c = Math.floor(pt.x / 96);
        const r = Math.floor(pt.y / 96);
        expect(KUNNING_TERRAIN[r]![c]).not.toBe('w');
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('.');
        expect(walk(closedRoom, c, r)).toBe(true);
      }
      for (const [c, r] of f.cells) {
        expect(KUNNING_TERRAIN[r]![c]).not.toBe('w');
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('.');
        expect(walk(closedRoom, c, r)).toBe(true);
      }
      // poolPoint 落在对应莲池水面 w 内且在 pondRects[f.pondIndex] 矩形内
      const pc = Math.floor(f.poolPoint.x / 96);
      const pr = Math.floor(f.poolPoint.y / 96);
      expect(KUNNING_TERRAIN[pr]![pc]).toBe('w');
      expect((pc < 32 ? 0 : 1)).toBe(f.pondIndex);
      const prRect = layout.pondRects[f.pondIndex]!;
      expect(f.poolPoint.x).toBeGreaterThanOrEqual(prRect.x);
      expect(f.poolPoint.x).toBeLessThan(prRect.x + prRect.width);
      expect(f.poolPoint.y).toBeGreaterThanOrEqual(prRect.y);
      expect(f.poolPoint.y).toBeLessThan(prRect.y + prRect.height);
      // 石槽不跨御桥、不占狮座格
      for (const [c, r] of f.cells) expect(KUNNING_TERRAIN[r]![c]).not.toBe('b');
    }
  });
});

describe('坤宁宫 21 种立物与探针防空气墙硬护栏', () => {
  it('立物表为契约 21 种（去 flowerbed/stall），数量 147，专属成对数量合规', () => {
    const names = new Set(KUNNING_PROPS.map((p) => p.name));
    for (const n of CONTRACT_PROP_NAMES) expect(names.has(n)).toBe(true);
    expect(names.has('flowerbed' as never)).toBe(false);
    expect(names.has('stall' as never)).toBe(false);
    // 2026-12-30 用户反馈：石碑让人联想到死人、放大宝箱违和——两者都不再出现在坤宁宫立物表。
    expect(names.has('stele' as never)).toBe(false);
    expect(names.has('draft-box' as never)).toBe(false);
    // 2027-01-01 两宫补景轮：75 → 127（第一阶段花坛加密 +27 株 + 补空 +25 件）→ 147（第二阶段花丛 10 + 石桌 3 + 配凳 2 + 铜缸 2 + 石笋 3）。
    expect(KUNNING_PROPS.length).toBe(147);
    const count = (n: string) => KUNNING_PROPS.filter((p) => p.name === n).length;
    expect(count('flowerpot')).toBeGreaterThanOrEqual(4);
    expect(count('censer')).toBe(2);
    expect(count('crane')).toBe(2);
    // 1 处御笔废谕堆 + 5 处可翻看/装饰的废稿纸堆（同一 edict-pile 纸堆贴图，w/h 144×94）。
    expect(count('edict-pile')).toBe(6);
    // 2026-12-31 批次 C：南横街补空——石凳 2 + 八角井栏 1（源图按 2× 显示尺寸存）。
    // 2027-01-01 补景轮：石凳 +7（第一阶段）+ 2（第二阶段南横街石桌两侧配凳）→ 11。
    expect(count('stone-bench')).toBe(11);
    expect(count('well')).toBe(1);
    // 第一阶段新增立物分类计数：花缸 10 → 22、宫灯 12 → 18、粉牡丹 0 → 10、hosta 2 → 5。
    expect(count('flowerpot')).toBe(22);
    expect(count('lantern')).toBe(18);
    expect(count('peony-pink')).toBe(10);
    expect(count('hosta')).toBe(5);
    // 第二阶段新立物分类计数：低矮花丛粉/鸢尾各 5（10 床交替各 1 丛）、石桌 3、铜缸 2、石笋 3。
    expect(count('flower-cluster-pink')).toBe(5);
    expect(count('flower-cluster-iris')).toBe(5);
    expect(count('stone-table')).toBe(3);
    expect(count('bronze-vat')).toBe(2);
    expect(count('stone-spire')).toBe(3);
    // 主会话拍板再收一档：石凳 192×88→160×73、井栏 144×112→128×100（源图 320×146 / 256×200）。
    for (const p of KUNNING_PROPS.filter((x) => x.name === 'stone-bench')) expect([p.w, p.h]).toEqual([160, 73]);
    for (const p of KUNNING_PROPS.filter((x) => x.name === 'well')) expect([p.w, p.h]).toEqual([128, 100]);
    // 批次 C 尺度收敛：装饰立物一律不超过主角（约 170 设计 px）——香炉 160×167 / 瑞鹤 120×163 / 花缸 160×146。
    for (const p of KUNNING_PROPS) {
      if (p.name === 'censer') expect([p.w, p.h]).toEqual([160, 167]);
      if (p.name === 'crane') expect([p.w, p.h]).toEqual([120, 163]);
      if (p.name === 'flowerpot') expect([p.w, p.h]).toEqual([160, 146]);
      if (p.name === 'peony-pink') expect([p.w, p.h]).toEqual([124, 106]);
      if (p.name === 'flower-cluster-pink') expect([p.w, p.h]).toEqual([128, 100]);
      if (p.name === 'flower-cluster-iris') expect([p.w, p.h]).toEqual([116, 92]);
      if (p.name === 'stone-table') expect([p.w, p.h]).toEqual([144, 108]);
      if (p.name === 'bronze-vat') expect([p.w, p.h]).toEqual([156, 156]);
      if (p.name === 'stone-spire') expect([p.w, p.h]).toEqual([92, 136]);
    }
    expect(count('stele')).toBe(0);
    expect(count('tree-bare')).toBeLessThanOrEqual(1);
    expect(count('tree-bloom')).toBeGreaterThanOrEqual(3);
    // 固定废谕堆
    expect(KUNNING_PROPS.find((p) => p.name === 'edict-pile')?.at).toEqual([55, 46]);
    for (const p of KUNNING_PROPS.filter((p) => p.name === 'edict-pile')) expect([p.w, p.h]).toEqual([144, 94]);
    expect(KUNNING_ROOM_ASCII[46]![55]).toBe('o');
    // 海棠盛花不少于枯枝点缀
    expect(count('tree-bloom')).toBeGreaterThan(count('tree-bare'));
  });

  it('每个立物 w/h 与契约源图宽高比一致（照抄慈宁宫比例或精确等比），key 指向契约资源键', () => {
    for (const p of KUNNING_PROPS) {
      const name = p.name as ContractPropName;
      expect(CONTRACT_PROP_NAMES).toContain(name);
      expect(p.w).toBeGreaterThan(0);
      expect(p.h).toBeGreaterThan(0);
      const rel = CONTRACT_SOURCE_FILE[name];
      const abs = join(ROOT, rel);
      expect(existsSync(abs), `missing source ${rel}`).toBe(true);
      const dims = webpDims(readFileSync(abs));
      expect(dims).not.toBeNull();
      const arProp = p.w / p.h;
      const arSrc = dims!.width / dims!.height;
      expect(Math.abs(arProp - arSrc) / arSrc).toBeLessThan(0.03);
    }
    for (let i = 0; i < KUNNING_PROPS.length; i += 1) {
      const p = KUNNING_PROPS[i]!;
      const meta = KUNNING_MAP_STANDEES[i]!;
      expect(meta.name).toBe(p.name);
      expect(meta.key).toBe(CONTRACT_PROP_KEY[p.name as ContractPropName]);
      // 复用慈宁宫立物直接指 img.map.ch01.cining.standee.*，运行时从 ch01.cining 纹理取
      // 2026-12-31 绿篱返工：hedge 改坤宁宫专属正俯视贴图，不再复用慈宁宫 hedgeH。
      if (['rockery', 'lantern', 'tree-bloom', 'tree-bare', 'reeds', 'peony', 'peony-white', 'peony-pink', 'hosta',
        'flower-cluster-pink', 'flower-cluster-iris', 'stone-table', 'bronze-vat', 'stone-spire'].includes(p.name)) {
        expect(meta.key.startsWith('img.map.ch01.cining.standee.')).toBe(true);
      }
    }
  });

  it('2027-01-01 两宫补景轮：10 块花坛每床株数（合计 56，含 10 丛低矮花丛）与铺满整坛', () => {
    const beds: ReadonlyArray<{ rect: readonly [number, number, number, number]; count: number }> = [
      { rect: [24, 32, 27, 34], count: 6 },   // bed1
      { rect: [37, 32, 40, 34], count: 6 },   // bed2
      { rect: [7, 35, 9, 39], count: 6 },     // bed3
      { rect: [7, 45, 9, 48], count: 5 },     // bed4
      { rect: [7, 52, 9, 54], count: 5 },     // bed5
      { rect: [16, 59, 17, 61], count: 4 },   // bed6
      { rect: [48, 63, 50, 66], count: 5 },   // bed7
      { rect: [15, 68, 18, 72], count: 7 },   // bed8
      { rect: [7, 69, 10, 72], count: 6 },    // bed9
      { rect: [8, 76, 11, 79], count: 6 },    // bed10
    ];
    const flowerNames = new Set(['peony', 'peony-white', 'peony-pink', 'hosta', 'flower-cluster-pink', 'flower-cluster-iris']);
    const flowers = KUNNING_PROPS.filter((p) => flowerNames.has(p.name));
    expect(flowers).toHaveLength(56);
    for (const bed of beds) {
      const [c0, r0, c1, r1] = bed.rect;
      const inside = flowers.filter((p) => p.at[0] >= c0 && p.at[0] <= c1 && p.at[1] >= r0 && p.at[1] <= r1);
      expect(inside.length, `bed ${c0},${r0}-${c1},${r1}`).toBe(bed.count);
      for (const p of inside) {
        expect(KUNNING_TERRAIN[p.at[1]]![p.at[0]]).toBe('g');
        expect(KUNNING_ROOM_ASCII[p.at[1]]![p.at[0]]).toBe('o');
      }
    }
    // 每株花都落在花圃 g 上，不占主路/回廊/其他地表
    for (const p of flowers) {
      expect(KUNNING_TERRAIN[p.at[1]]![p.at[0]], `${p.name}@${p.at}`).toBe('g');
    }
  });

  it('方案 A 探针契约：非树 probes=底座探针全在 o 且不压巡逻；树 probes 供树冠遮挡不入碰撞 o；o 与水/g/狮座/底座一一对应', () => {
    const manifest = JSON.parse(
      readFileSync(join(ROOT, '.evidence/kunning-map/map-manifest.json'), 'utf8'),
    ) as { baseProbeCells: Array<[number, number]> };
    const baseProbeSet = new Set(manifest.baseProbeCells.map(([c, r]) => key(c, r)));
    // 72 → 75 → 127 → 147 件，底座探针 84 → 87 → 139 → 159（花坛加密 +27 株、补空 +25 件、第二阶段干地立物 +10 件各 1 格；花丛 10 丛落在既有的 g 格）。
    expect(baseProbeSet.size).toBe(159);

    const nonTreeProbeSet = new Set<string>();
    const patrolCells = new Set<string>();
    for (const p of KUNNING_PATROLS) for (const [c, r] of patrolSegmentCells(p.path)) patrolCells.add(key(c, r));

    for (let i = 0; i < KUNNING_MAP_STANDEES.length; i += 1) {
      const s = KUNNING_MAP_STANDEES[i]!;
      const prop = KUNNING_PROPS[i]!;
      expect(s.probes.length).toBeGreaterThan(0);
      // 贴图 x = 锚格中心 + offsetX（绿篱居中到 2 格底座的中线；其余立物缺省 0）
      expect(s.x).toBe((s.col + 0.5) * 96 + (prop.offsetX ?? 0));
      expect(s.y).toBe((s.row + 1) * 96);
      const isTree = s.name === 'tree-bloom' || s.name === 'tree-bare';
      for (const pr of s.probes) {
        expect(pr.col).toBeGreaterThanOrEqual(0);
        expect(pr.col).toBeLessThan(W);
        expect(pr.row).toBeGreaterThanOrEqual(0);
        expect(pr.row).toBeLessThan(H);
        if (!isTree) {
          expect(KUNNING_ROOM_ASCII[pr.row]![pr.col]).toBe('o');
          expect(patrolCells.has(key(pr.col, pr.row))).toBe(false);
          nonTreeProbeSet.add(key(pr.col, pr.row));
        }
      }
    }

    // 全部底座探针（含树根底座）都在 ASCII 'o' 且不占巡逻路径
    for (const [c, r] of manifest.baseProbeCells) {
      expect(KUNNING_ROOM_ASCII[r]![c]).toBe('o');
      expect(patrolCells.has(key(c, r))).toBe(false);
    }

    const waterSet = new Set<string>();
    const grassSet = new Set<string>();
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        if (KUNNING_TERRAIN[r]![c] === 'w') waterSet.add(key(c, r));
        if (KUNNING_TERRAIN[r]![c] === 'g') grassSet.add(key(c, r));
      }
    }
    const lionSet = new Set(KUNNING_POINTS.lions.map(([c, r]) => key(c, r)));
    const nonWaterGrassLionO = new Set<string>();
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) {
        if (KUNNING_ROOM_ASCII[r]![c] !== 'o') continue;
        const k = key(c, r);
        if (waterSet.has(k) || grassSet.has(k) || lionSet.has(k)) {
          // 水 w、花圃 g（全为 o）、狮座本身即合法 o 来源；其余 o 必须来自接地底座探针
          continue;
        }
        nonWaterGrassLionO.add(k);
        expect(baseProbeSet.has(k)).toBe(true);
      }
    }
    // 底座探针落在非水非 g 非狮区域的并集与这些 o 完全相等（不漏造、不多造）
    const dryBaseProbeSet = new Set<string>();
    for (const k of baseProbeSet) if (!waterSet.has(k) && !grassSet.has(k) && !lionSet.has(k)) dryBaseProbeSet.add(k);
    expect([...dryBaseProbeSet].sort()).toEqual([...nonWaterGrassLionO].sort());

    // 非树碰撞底座探针不落在狮座 4 邻格
    for (const [lc, lr] of KUNNING_POINTS.lions) {
      for (const [dc, dr] of DIRS) {
        expect(nonTreeProbeSet.has(key(lc + dc, lr + dr))).toBe(false);
        expect(baseProbeSet.has(key(lc + dc, lr + dr))).toBe(false);
      }
    }
  });

  it('KUNNING_PAPER_PILES 6 项与立物/points.drafts 对齐，各 standAt 可站且最近邻纸堆是自身', () => {
    const closedRoom = kunningRoom({ innerOpen: false, yangxinOpen: false });
    expect(KUNNING_PAPER_PILES).toHaveLength(6);
    expect(KUNNING_PAPER_PILES.map((p) => p.id)).toEqual(['waste', 'draft.1', 'draft.2', 'draft.3', 'draft.4', 'draft.5']);
    expect(KUNNING_PAPER_PILES.map((p) => p.draftIndex)).toEqual([null, 0, 1, 2, 3, 4]);
    for (const pile of KUNNING_PAPER_PILES) {
      const prop = KUNNING_PROPS[pile.propIndex]!;
      expect(prop.name).toBe('edict-pile');
      expect([prop.w, prop.h]).toEqual([144, 94]);
      expect(prop.at).toEqual([...pile.pileAt]);
      expect(pile.standAt).not.toEqual(pile.pileAt);
      const [sc, sr] = pile.standAt;
      expect(KUNNING_ROOM_ASCII[sr]![sc]).toBe('.');
      expect(walk(closedRoom, sc, sr)).toBe(true);
      // standAt 到自身 pileAt 的距离是所有纸堆 pileAt 中最近的
      const dists = KUNNING_PAPER_PILES.map((other) => Math.hypot(sc - other.pileAt[0], sr - other.pileAt[1]));
      const selfDist = Math.hypot(sc - pile.pileAt[0], sr - pile.pileAt[1]);
      expect(selfDist).toBeLessThan(Math.min(...dists.filter((d) => d > selfDist)));
      for (const d of dists) expect(selfDist).toBeLessThanOrEqual(d);
      if (pile.draftIndex !== null) {
        expect(KUNNING_POINTS.drafts[pile.draftIndex]).toEqual([...pile.standAt]);
        expect(KUNNING_ROOM_ASCII[sr]![sc]).toBe('.');
      }
    }
    const mainPile = KUNNING_PAPER_PILES[0]!;
    expect(mainPile.kind).toBe('edict');
    expect(mainPile.pileAt).toEqual([55, 46]);
    expect(KUNNING_PAPER_PILES.slice(1).every((p) => p.kind === 'draft')).toBe(true);
  });

  it('2026-12-30 再修护栏：石碑彻底退场、5 个放大宝箱改废稿纸堆、西南花圃补角且旧占位格全开放', () => {
    // 石碑运行时资源/键/立物表全部撤除（不再让人联想到墓碑）
    expect(existsSync(join(ROOT, 'public/assets/img/map/ch01/kunning/standees/stele.webp'))).toBe(false);
    expect('stele' in KUNNING_ASSET_KEYS.map.standees).toBe(false);
    expect(KUNNING_PROPS.some((p) => (p.name as string) === 'stele')).toBe(false);
    // 废稿匣不再借用宝箱贴图（draftBox 键删除）；5 处改为 144×94 的纸堆（与 288×188 源图严格等比）
    expect('draftBox' in KUNNING_ASSET_KEYS.map.standees).toBe(false);
    expect(existsSync(join(ROOT, 'public/assets/img/ui/ch01/kitchen/chest_closed.png'))).toBe(true);
    const piles = KUNNING_PROPS.filter((p) => p.name === 'edict-pile' && !(p.at[0] === 55 && p.at[1] === 46));
    expect(piles).toHaveLength(5);
    for (const pile of piles) {
      expect(pile.w / pile.h).toBeCloseTo(288 / 188, 6);
      expect(pile.w).toBeLessThan(188);
    }
    // 石碑/旧宝箱/纸堆腾出的非碰撞格必须全开放为可走，不留空气墙
    const room = kunningRoom({ innerOpen: false, yangxinOpen: false });
    const freed: readonly (readonly [number, number])[] = [
      [50, 43], [51, 43], [47, 40], [48, 40], [49, 54], [50, 54], [55, 54], [56, 54], [59, 47], [60, 47],
      [23, 80], [23, 81], [22, 82], [23, 82], [24, 82],
    ];
    for (const [c, r] of freed) {
      expect(walk(room, c, r), `旧占位格 ${c},${r} 应可走`).toBe(true);
      expect(KUNNING_ROOM_ASCII[r]![c]).toBe('.');
    }
    // 西南花圃 4×4 补齐：[8..11]×[76..79] 全为 g（旧 [10,79] 的 o 缺口已填平）
    for (let r = 76; r <= 79; r += 1) {
      for (let c = 8; c <= 11; c += 1) expect(KUNNING_TERRAIN[r]![c], `花圃 ${c},${r}`).toBe('g');
    }
  });
});

describe('坤宁宫可达性与连通性（全关基准 / 动态门）', () => {
  const closedState = { innerOpen: false, yangxinOpen: false };
  const closedRoom = kunningRoom(closedState);
  const closedReach = reach(closedState);

  it('全关基准：除内门后的正殿内殿 35 格外，所有可走格同属一个连通域且全部契约点可达', () => {
    const allClosedWalk: string[] = [];
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) if (walk(closedRoom, c, r)) allClosedWalk.push(key(c, r));
    }
    const unreachable = allClosedWalk.filter((k) => !closedReach.has(k));
    expect(unreachable.length).toBe(35);
    for (const k of unreachable) expect(HALL_INTERIOR.has(k)).toBe(true);

    const requiredPoints: Array<readonly [number, number]> = [
      KUNNING_POINTS.spawn,
      KUNNING_POINTS.ciningReturn,
      KUNNING_POINTS.frontPoolCenter,
      KUNNING_POINTS.yangxinGate,
      KUNNING_POINTS.eavesdrop,
      KUNNING_POINTS.wastePile,
      ...KUNNING_POINTS.drafts,
      KUNNING_POINTS.southWestSafe,
      KUNNING_POINTS.bossDefeatRespawn,
    ];
    for (const [c, r] of requiredPoints) expect(closedReach.has(key(c, r)), `unreachable ${c},${r}`).toBe(true);
    for (const g of KUNNING_STORY_GUARDS) expect(closedReach.has(key(g.at[0], g.at[1]))).toBe(true);
    for (const [lc, lr] of KUNNING_POINTS.lions) {
      for (const [dc, dr] of DIRS) {
        expect(closedReach.has(key(lc + dc, lr + dr))).toBe(true);
      }
    }
    // 偷听墙 [14,51] 为 #，墙内 cols 15–18 × rows 49–53 全部是可走 '.' 且可达
    expect(KUNNING_ROOM_ASCII[51]![14]).toBe('#');
    for (let r = 49; r <= 53; r += 1) {
      for (let c = 15; c <= 18; c += 1) {
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('.');
        expect(closedReach.has(key(c, r))).toBe(true);
      }
    }
    // 正殿 [32,23] [32,24] 与中轴御桥可达
    expect(closedReach.has(key(32, 23))).toBe(true);
    expect(closedReach.has(key(32, 24))).toBe(true);
  });

  it('开内门后正殿内殿 35 格与内门格可达；开偏门后偏门格可达', () => {
    const openBoth = reach({ innerOpen: true, yangxinOpen: true });
    for (const k of HALL_INTERIOR) expect(openBoth.has(k)).toBe(true);
    for (const [c, r] of KUNNING_GATES.inner) expect(openBoth.has(key(c, r))).toBe(true);
    for (const [c, r] of KUNNING_GATES.yangxin) expect(openBoth.has(key(c, r))).toBe(true);
  });

  it('10 分区可达分布：innerGate 区全关锁定，其余 9 区均有全关可达格', () => {
    for (const z of KUNNING_ZONES) {
      const cells: string[] = [];
      for (let r = z.rect[1]; r <= z.rect[3]; r += 1) {
        for (let c = z.rect[0]; c <= z.rect[2]; c += 1) if (walk(closedRoom, c, r)) cells.push(key(c, r));
      }
      if (z.id === 'innerGate') {
        expect(cells.some((k) => closedReach.has(k))).toBe(false);
      } else {
        expect(cells.some((k) => closedReach.has(k)), `zone ${z.id} must have reachable cells`).toBe(true);
      }
    }
  });
});

describe('坤宁宫 22 宝箱与 13 巡逻硬护栏', () => {
  const closedReach = reach({ innerOpen: false, yangxinOpen: false });
  const manifest = JSON.parse(
    readFileSync(join(ROOT, '.evidence/kunning-map/map-manifest.json'), 'utf8'),
  ) as { baseProbeCells: Array<[number, number]> };
  const probeSet = new Set<string>(manifest.baseProbeCells.map(([c, r]) => key(c, r)));

  it('22 箱 id 不变、全关可站可达、两两欧氏距离 ≥5、不压立物/不邻狮座、尽量贴墙/立物', () => {
    expect(KUNNING_CHESTS).toHaveLength(22);
    const ids = KUNNING_CHESTS.map((c) => c.id);
    expect(new Set(ids).size).toBe(22);
    for (let i = 0; i < 22; i += 1) {
      expect(KUNNING_CHESTS[i]!.id).toBe(`ch01.kunning.${String(i + 1).padStart(2, '0')}`);
    }
    const lionNeighbors = new Set<string>();
    for (const [lc, lr] of KUNNING_POINTS.lions) {
      for (const [dc, dr] of DIRS) lionNeighbors.add(key(lc + dc, lr + dr));
    }
    for (let i = 0; i < KUNNING_CHESTS.length; i += 1) {
      const c = KUNNING_CHESTS[i]!;
      const [x, y] = c.at;
      expect(KUNNING_ROOM_ASCII[y]![x]).toBe('.');
      expect(isWalkableTile(KUNNING_ROOM, x, y)).toBe(true);
      expect(closedReach.has(key(x, y))).toBe(true);
      expect(probeSet.has(key(x, y))).toBe(false);
      expect(lionNeighbors.has(key(x, y))).toBe(false);
      expect(c.chips).toBeGreaterThan(0);
      let blockedSides = 0;
      for (const [dc, dr] of DIRS) {
        const ch = KUNNING_ROOM_ASCII[y + dr]![x + dc];
        if (ch === '#' || ch === 'o') blockedSides += 1;
      }
      expect(blockedSides).toBeGreaterThanOrEqual(1);
      for (let j = i + 1; j < KUNNING_CHESTS.length; j += 1) {
        const d = KUNNING_CHESTS[j]!;
        expect(Math.hypot(x - d.at[0], y - d.at[1])).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('13 巡逻 id/kind/label 不变，路径轴对齐且全关基准可走、不穿墙/立物/水池/御桥/狮座、不进泉池区', () => {
    expect(KUNNING_PATROLS).toHaveLength(13);
    const expectedIds = [
      'south.0', 'south.1', 'south.2', 'hydrangea', 'west.alley', 'backlane.guard',
      'edict.eunuch', 'edict.guard.0', 'edict.guard.1', 'court.eunuch', 'court.guard.0', 'court.guard.1',
      'yangxin.eunuch',
    ];
    expect(KUNNING_PATROLS.map((p) => p.id)).toEqual(expectedIds);
    expect(KUNNING_PATROLS.filter((p) => p.kind === 'phantom')).toHaveLength(8);
    expect(KUNNING_PATROLS.filter((p) => p.kind === 'guard')).toHaveLength(5);
    const poolZone = KUNNING_ZONES.find((z) => z.id === 'poolCore')!.rect;
    const forbiddenPoints = new Set<string>([
      key(...KUNNING_POINTS.eavesdrop),
      key(...KUNNING_POINTS.wastePile),
      ...KUNNING_POINTS.drafts.map(([c, r]) => key(c, r)),
      ...KUNNING_POINTS.lions.map(([c, r]) => key(c, r)),
    ]);
    const eaves = KUNNING_POINTS.eavesdrop;
    for (const p of KUNNING_PATROLS) {
      expect(p.path.length).toBeGreaterThanOrEqual(2);
      expect(p.label).toBe(p.kind === 'guard' ? '金吾卫' : '太监·幻影');
      const cells = patrolSegmentCells(p.path);
      for (const [c, r] of cells) {
        expect(KUNNING_ROOM.ascii[r]![c]).not.toBe('#');
        expect(KUNNING_ROOM.ascii[r]![c]).not.toBe('o');
        expect(KUNNING_ROOM.ascii[r]![c]).not.toBe('=');
        expect(isWalkableTile(KUNNING_ROOM, c, r)).toBe(true);
        expect(KUNNING_TERRAIN[r]![c]).not.toBe('w');
        expect(KUNNING_TERRAIN[r]![c]).not.toBe('b');
        expect(inRect(c, r, poolZone)).toBe(false);
        expect(forbiddenPoints.has(key(c, r))).toBe(false);
      }
      if (p.id === 'yangxin.eunuch') {
        expect(p.path).toEqual([[58, 26], [59, 26]]);
        expect(p.speed).toBe(85);
        expect(p.pauseMs).toBe(1500);
        // 巡逻点位于偏门 2.4 格交互触发圈之外，不会把玩家堵死在偏门口
        for (const [pc, pr] of p.path) {
          expect(Math.hypot(pc - KUNNING_POINTS.yangxinGate[0], pr - KUNNING_POINTS.yangxinGate[1])).toBeGreaterThan(4);
        }
      }
      if (p.id === 'west.alley') {
        for (const [c, r] of cells) {
          expect(Math.hypot(c - eaves[0], r - eaves[1])).toBeGreaterThanOrEqual(5);
        }
      }
    }
  });
});

describe('坤宁宫底图块、overhead 与运行时资源契约', () => {
  it('20 块 webp 存在且精确为 768×864 源 px（16×18 格 × 48px），gen 块元数据一致', () => {
    expect(KUNNING_MAP_BLOCKS).toHaveLength(20);
    expect(KUNNING_MAP_TILE).toBe(96);
    expect(KUNNING_MAP_COLS).toBe(64);
    expect(KUNNING_MAP_ROWS).toBe(88);
    for (const b of KUNNING_MAP_BLOCKS) {
      expect(b.cols).toBe(16);
      expect(b.rows).toBe(18);
      expect(b.w).toBe(1536);
      expect(b.h).toBe(1728);
      const p = join(ROOT, 'public', b.url);
      expect(existsSync(p)).toBe(true);
      expect(webpDims(readFileSync(p))).toEqual({ width: 768, height: 864 });
    }
  });

  it('KUNNING_MAP_WATER_RECTS 精确为东西两池水面矩形（供波纹/锦鲤/荷叶）', () => {
    expect(KUNNING_MAP_WATER_RECTS).toEqual([[27, 39, 31, 50], [34, 39, 38, 50]]);
  });

  it('overhead 覆盖全部 # 墙格且不覆盖可走格，源裁切矩形落在所属块内，四态显隐正确', () => {
    expect(KUNNING_MAP_OVERHEAD.length).toBeGreaterThan(0);
    const wallSet = new Set<string>();
    for (let r = 0; r < H; r += 1) {
      for (let c = 0; c < W; c += 1) if (KUNNING_ROOM_ASCII[r]![c] === '#') wallSet.add(key(c, r));
    }
    const covered = new Set<string>();
    for (const o of KUNNING_MAP_OVERHEAD) {
      expect(o.x).toBe(o.col * 96);
      expect(o.y).toBe(o.row * 96);
      expect(o.w).toBe(o.cols * 96);
      expect(o.h).toBe(o.rows * 96);
      expect(o.bottomY).toBe((o.row + o.rows) * 96);
      expect(o.sx).toBeGreaterThanOrEqual(0);
      expect(o.sy).toBeGreaterThanOrEqual(0);
      expect(o.sx + o.sw).toBeLessThanOrEqual(16 * 48);
      expect(o.sy + o.sh).toBeLessThanOrEqual(18 * 48);
      for (let r = o.row; r < o.row + o.rows; r += 1) {
        for (let c = o.col; c < o.col + o.cols; c += 1) {
          expect(KUNNING_ROOM_ASCII[r]![c]).toBe('#');
          covered.add(key(c, r));
        }
      }
    }
    expect(covered.size).toBe(wallSet.size);
    for (const k of wallSet) expect(covered.has(k)).toBe(true);

    const chunks = kunningOverheadChunks();
    expect(chunks.length).toBeGreaterThanOrEqual(KUNNING_MAP_OVERHEAD.length);
    const framesByTexture = new Map<string, Set<string>>();
    for (const ch of chunks) {
      expect(ch.cells.length).toBeGreaterThan(0);
      expect(ch.cells.length).toBeLessThanOrEqual(16);
      expect(ch.bottomY).toBeCloseTo((ch.y + ch.h), 4);
      expect(kunningOverheadDepth(ch.bottomY)).toBe(characterDepth(ch.bottomY, KUNNING_MAP_ROWS * KUNNING_MAP_TILE));
      if (!framesByTexture.has(ch.key)) framesByTexture.set(ch.key, new Set());
      const set = framesByTexture.get(ch.key)!;
      expect(set.has(ch.frame), `duplicate overhead frame ${ch.frame} on ${ch.key}`).toBe(false);
      set.add(ch.frame);
    }
    const sample = chunks[0]!.cells;
    expect(kunningOverheadReveal(sample, new Set(), new Set())).toBe('hidden');
    expect(kunningOverheadReveal(sample, new Set(), new Set([sample[0]!]))).toBe('explored');
    expect(kunningOverheadReveal(sample, new Set([sample[0]!]), new Set())).toBe('full');
  });

  it('garden 运行时已接树冠遮挡/锦鲤/荷叶且清除未探索金框剪影；bundle 与 compose 契约齐备', () => {
    const garden = readFileSync(join(ROOT, 'src/world/kunning-garden.ts'), 'utf8');
    const fieldGarden = readFileSync(join(ROOT, 'src/explore/features/garden/field-garden.ts'), 'utf8');
    expect(fieldGarden).toContain('syncTreeOcclusion');
    expect(fieldGarden).toContain('ciningTreeOccludesActor');
    expect(fieldGarden).toContain('ciningTreeAlphaWithOcclusion');
    expect(fieldGarden).toContain('def.pose(');
    expect(fieldGarden).toContain('private buildLotus');
    expect(garden).toContain('ciningKoiPose');
    expect(garden).toContain('lotusCluster');
    expect(garden).not.toContain('silhouetteGraphics');
    expect(garden).not.toContain('buildSilhouettes');
    expect(garden).not.toContain('refreshSilhouettes');
    expect(garden).not.toMatch(/silhouettes:\s*\{/);
    expect(garden).toContain('meta.y - meta.h * 0.66');

    expect(KUNNING_ASSET_KEYS.map.lotusCluster).toBe('img.map.ch01.kunning.lotusCluster');
    const modules = readFileSync(join(ROOT, 'src/app/modules.ts'), 'utf8');
    expect(modules).toMatch(/ch01Kunning:\s*\{[\s\S]*?requires:\s*\[[\s\S]*?'ch01\.cining'/);

    const compose = readFileSync(join(ROOT, 'tools/compose-kunning-map.py'), 'utf8');
    expect(compose).toContain('def standee_image(name: str)');
    expect(compose).toContain('def draw_courtyard_walls(');
    expect(compose).toContain('def draw_kunning_main_hall(');
    expect(compose).toContain('STANDEE_KEY');
    expect(compose).toContain('img.map.ch01.cining.standee.');
    expect(compose).not.toContain('"flowerbed"');
    expect(compose).not.toContain("'flowerbed'");

    const manifest = JSON.parse(
      readFileSync(join(ROOT, '.evidence/kunning-map/map-manifest.json'), 'utf8'),
    ) as { standeeCount: number; waterCells: number; checks: Record<string, number> };
    expect(manifest.standeeCount).toBe(KUNNING_PROPS.length);
    expect(manifest.waterCells).toBe(88);
    expect(manifest.checks['uncoveredOCells']).toBe(0);
    expect(manifest.checks['standeeProbesOnWalkable']).toBe(0);
  });
});

describe('坤宁宫屏幕地图绘制数据（区域地图）', () => {
  it('分区直接取 KUNNING_ZONES 的格坐标（绝不乘 96 像素），全部落在地图网格内', () => {
    const view = {
      room: kunningRoom({ innerOpen: false, yangxinOpen: false }),
      state: newKunningState(),
      explored: new Set<string>(),
      visible: new Set<string>(),
      player: { x: 32 * KUNNING_MAP_TILE, y: 84 * KUNNING_MAP_TILE },
      facing: 'up' as const,
    };
    const spec = kunningAreaMapDrawSpec(view);
    expect(spec.tile).toBe(KUNNING_SCREEN_MAP_TILE);
    expect(spec.zones).toHaveLength(KUNNING_ZONES.length);
    spec.zones!.forEach((zone, index) => {
      const truth = KUNNING_ZONES[index]!;
      expect(zone.title).toBe(truth.title);
      expect(zone.rect).toEqual(truth.rect);
      const [c0, r0, c1, r1] = zone.rect;
      expect(c0).toBeGreaterThanOrEqual(0);
      expect(r0).toBeGreaterThanOrEqual(0);
      expect(c1).toBeLessThan(KUNNING_COLS);
      expect(r1).toBeLessThan(KUNNING_ROWS);
    });
  });
});
