import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('phaser', () => ({ default: { BlendModes: { ADD: 1 } } }));
import {
  KUNNING_CHESTS,
  KUNNING_COLS,
  KUNNING_PAPER_PILES,
  KUNNING_PATROLS,
  KUNNING_POINTS,
  KUNNING_ROOM_ASCII,
  KUNNING_ROWS,
  KUNNING_TERRAIN,
  kunningRoom,
} from '../src/map/rooms/ch01-kunning';
import { isWalkableTile, reachableTiles } from '../src/map/core/room';
import { moveWithCollision } from '../src/map/core/collision';
import { KITCHEN_PLAYER_FOOT } from '../src/map/player-foot';
import { KUNNING_MAP_STANDEES } from '../src/world/kunning-map.gen';
import {
  CINING_ACTOR_BODY_DEFAULT,
  ciningActorBodyRect,
  ciningTreeOccludesActor,
} from '../src/world/cining-tree-occlusion';

const ROOT = process.cwd();
const TILE = 96;
const HALL_INTERIOR = new Set<string>();
for (let r = 16; r <= 20; r += 1) for (let c = 29; c <= 35; c += 1) HALL_INTERIOR.add(`${c},${r}`);
const DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

interface BaseProbeAuditEntry {
  name: string;
  baseProbes: Array<{ col: number; row: number; weight: number; interFrac: number; boxSolid: number; isCenter: boolean }>;
}

function readManifest(): {
  baseProbeCells: Array<[number, number]>;
  baseProbeAudit: BaseProbeAuditEntry[];
  checks: Record<string, number>;
} {
  return JSON.parse(readFileSync(join(ROOT, '.evidence/kunning-map/map-manifest.json'), 'utf8'));
}

function patrolCells(): Set<string> {
  const out = new Set<string>();
  for (const p of KUNNING_PATROLS) {
    for (let i = 0; i < p.path.length; i += 1) {
      const [c, r] = p.path[i]!;
      out.add(`${c},${r}`);
      if (i === 0) continue;
      const [pc, pr] = p.path[i - 1]!;
      const dc = pc === c ? 0 : c > pc ? 1 : -1;
      const dr = pr === r ? 0 : r > pr ? 1 : -1;
      let cc = pc;
      let rr = pr;
      while (cc !== c || rr !== r) {
        cc += dc;
        rr += dr;
        out.add(`${cc},${rr}`);
      }
    }
  }
  return out;
}

/** 用真实 moveWithCollision + KITCHEN_PLAYER_FOOT 沿主轴持续推 250px/s 模拟行走，返回主轴位移。 */
function simulateWalk(room: ReturnType<typeof kunningRoom>, startCol: number, startRow: number, dx: number, dy: number, seconds = 1.3): number {
  const speed = 250;
  const dt = 1 / 60;
  let pos = { x: (startCol + 0.5) * TILE, y: (startRow + 0.5) * TILE };
  const startX = pos.x;
  const startY = pos.y;
  const frames = Math.round(seconds / dt);
  for (let i = 0; i < frames; i += 1) {
    const next = moveWithCollision(room, pos, { x: dx * speed * dt, y: dy * speed * dt }, KITCHEN_PLAYER_FOOT);
    pos = { x: next.position.x, y: next.position.y };
  }
  return dx !== 0 ? (pos.x - startX) * Math.sign(dx) : (pos.y - startY) * Math.sign(dy);
}

describe('坤宁宫空气墙 / 碰撞与可达性硬回归（真碰撞与全图 BFS）', () => {
  const openRoom = kunningRoom({ innerOpen: true, yangxinOpen: true });
  const closedRoom = kunningRoom({ innerOpen: false, yangxinOpen: false });

  it('1) 所有 terrain=g 花圃格不可站且 ASCII 全为 o（无 ./o 混排）；22 宝箱在可站可达格、不压底座探针/g 且有合法邻格', () => {
    const baseProbes = new Set(readManifest().baseProbeCells.map(([c, r]) => `${c},${r}`));
    const openReach = reachableTiles(openRoom);
    const closedReach = reachableTiles(closedRoom);
    expect(closedReach.size).toBeGreaterThan(0);

    let grassCount = 0;
    for (let r = 0; r < KUNNING_ROWS; r += 1) {
      for (let c = 0; c < KUNNING_COLS; c += 1) {
        if (KUNNING_TERRAIN[r]![c] !== 'g') continue;
        grassCount += 1;
        expect(KUNNING_ROOM_ASCII[r]![c]).toBe('o');
        expect(isWalkableTile(openRoom, c, r)).toBe(false);
        expect(isWalkableTile(closedRoom, c, r)).toBe(false);
      }
    }
    expect(grassCount).toBe(130);

    expect(KUNNING_CHESTS).toHaveLength(22);
    for (const chest of KUNNING_CHESTS) {
      const [c, r] = chest.at;
      expect(isWalkableTile(closedRoom, c, r)).toBe(true);
      expect(closedReach.has(`${c},${r}`)).toBe(true);
      expect(openReach.has(`${c},${r}`)).toBe(true);
      expect(KUNNING_TERRAIN[r]![c]).not.toBe('g');
      expect(baseProbes.has(`${c},${r}`)).toBe(false);
      const legalNeighbors = DIRS.filter(([dc, dr]) => isWalkableTile(closedRoom, c + dc, r + dr));
      expect(legalNeighbors.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('2) 不存在底座覆盖 <15% 且非底座中心的伪 o 探针；底座探针格全为 o 且不压巡逻；s 御路与 m 回廊无 o 卡点', () => {
    const manifest = readManifest();
    // 2026-12-31 批次 C：立物 72 → 75，底座探针格 84 → 87。
    // 2027-01-01 两宫补景轮：立物 75 → 127（第一阶段）→ 147（第二阶段 +20），底座探针格 87 → 139 → 159。
    expect(manifest.baseProbeCells).toHaveLength(159);
    expect(manifest.baseProbeAudit).toHaveLength(147);

    const patrolSet = patrolCells();
    for (const entry of manifest.baseProbeAudit) {
      for (const bp of entry.baseProbes) {
        if (!bp.isCenter) expect(bp.boxSolid).toBeGreaterThanOrEqual(0.15);
        expect(KUNNING_ROOM_ASCII[bp.row]![bp.col]).toBe('o');
        expect(patrolSet.has(`${bp.col},${bp.row}`)).toBe(false);
      }
    }

    let sO = 0;
    let mO = 0;
    for (let r = 0; r < KUNNING_ROWS; r += 1) {
      for (let c = 0; c < KUNNING_COLS; c += 1) {
        if (KUNNING_ROOM_ASCII[r]![c] !== 'o') continue;
        const t = KUNNING_TERRAIN[r]![c];
        if (t === 's') sO += 1;
        if (t === 'm') mO += 1;
      }
    }
    expect(sO).toBe(0);
    expect(mO).toBe(0);
  });

  it('3) 真 moveWithCollision + KITCHEN_PLAYER_FOOT：御路 s 各纵向主轴走 3 格不卡死；原卡死点 [30,83]→[30,85]、[34,83]→[34,85]、[47,41] 邻格通行顺畅', () => {
    // 原卡死路线实测（步速 250px/s，1.3s 理论位移 325px = 3.39 格；至少应走过 2 格到 [30,85]/[34,85] 并继续前进满 3 格）
    for (const col of [30, 34]) {
      const movedTo85 = simulateWalk(openRoom, col, 83, 0, 1, 0.82);
      expect(movedTo85).toBeGreaterThanOrEqual(2 * TILE - 4);
      const moved3 = simulateWalk(openRoom, col, 83, 0, 1, 1.3);
      expect(moved3).toBeGreaterThanOrEqual(3 * TILE - 4);
      // 北向同样通畅
      expect(simulateWalk(openRoom, col, 86, 0, -1, 1.3)).toBeGreaterThanOrEqual(3 * TILE - 4);
    }

    // [47,41]（draft.1 纸堆旁可站格）沿南北通道纵向走 3 格不再卡死
    expect(isWalkableTile(openRoom, 47, 41)).toBe(true);
    expect(simulateWalk(openRoom, 47, 39, 0, 1, 1.3)).toBeGreaterThanOrEqual(3 * TILE - 4);
    expect(simulateWalk(openRoom, 47, 43, 0, -1, 1.3)).toBeGreaterThanOrEqual(3 * TILE - 4);

    // 所有 s 御路纵向段内部节点沿主轴走 3 格无停滞（仅统计前 3 格本身可走的主轴段，避开真实门/墙端点）
    let tested = 0;
    for (let c = 0; c < KUNNING_COLS; c += 1) {
      for (let r = 0; r < KUNNING_ROWS - 3; r += 1) {
        if (KUNNING_TERRAIN[r]![c] !== 's' || KUNNING_TERRAIN[r + 1]![c] !== 's') continue;
        if (KUNNING_TERRAIN[r + 2]![c] !== 's' || KUNNING_TERRAIN[r + 3]![c] !== 's') continue;
        expect(isWalkableTile(openRoom, c, r)).toBe(true);
        const moved = simulateWalk(openRoom, c, r, 0, 1, 1.3);
        expect(moved, `s road node (${c},${r}) southward stalled at ${moved}px`).toBeGreaterThanOrEqual(3 * TILE - 4);
        tested += 1;
      }
    }
    expect(tested).toBeGreaterThan(30);
  });

  it('4) 开门全图可站格 BFS 连通率 100%，关门基线仅正殿内殿 35 格不可达；6 纸堆 standAt 可站且各自最近邻 pileAt 为自身', () => {
    const openWalk = [];
    for (let r = 0; r < KUNNING_ROWS; r += 1) for (let c = 0; c < KUNNING_COLS; c += 1) if (isWalkableTile(openRoom, c, r)) openWalk.push(`${c},${r}`);
    const openReach = reachableTiles(openRoom);
    expect(openReach.size).toBe(openWalk.length);
    for (const k of openWalk) expect(openReach.has(k)).toBe(true);

    const closedWalk = [];
    for (let r = 0; r < KUNNING_ROWS; r += 1) for (let c = 0; c < KUNNING_COLS; c += 1) if (isWalkableTile(closedRoom, c, r)) closedWalk.push(`${c},${r}`);
    const closedReach = reachableTiles(closedRoom);
    const unreachable = closedWalk.filter((k) => !closedReach.has(k));
    expect(unreachable.length).toBe(35);
    for (const k of unreachable) expect(HALL_INTERIOR.has(k)).toBe(true);

    expect(KUNNING_PAPER_PILES).toHaveLength(6);
    for (const pile of KUNNING_PAPER_PILES) {
      const [sc, sr] = pile.standAt;
      expect(isWalkableTile(openRoom, sc, sr)).toBe(true);
      expect(isWalkableTile(closedRoom, sc, sr)).toBe(true);
      for (const other of KUNNING_PAPER_PILES) {
        const dSelf = Math.hypot(sc - pile.pileAt[0], sr - pile.pileAt[1]);
        const dOther = Math.hypot(sc - other.pileAt[0], sr - other.pileAt[1]);
        if (other.id === pile.id) expect(dSelf).toBeLessThanOrEqual(dOther);
        else expect(dSelf).toBeLessThan(dOther);
      }
    }
  });

  it('5) 出生点 room.spawn.at=[32,84] 距 ciningReturn 中心 2.0 格 > 1.5 格交互半径，且 ASCII [32,86] 仍保留 P', () => {
    const room = kunningRoom({ innerOpen: false, yangxinOpen: false });
    expect(room.spawn.at).toEqual([32, 84]);
    expect(KUNNING_POINTS.spawn).toEqual([32, 84]);
    expect(KUNNING_POINTS.ciningReturn).toEqual([32, 86]);
    expect(KUNNING_ROOM_ASCII[86]![32]).toBe('P');
    const dx = (room.spawn.at[0] - KUNNING_POINTS.ciningReturn[0]) * TILE;
    const dy = (room.spawn.at[1] - KUNNING_POINTS.ciningReturn[1]) * TILE;
    expect(Math.hypot(dx, dy) / TILE).toBe(2.0);
    expect(Math.hypot(dx, dy)).toBeGreaterThan(1.5 * TILE);
  });

  it('附：方案 A 下 5 棵树树冠 probes 仍可找到真实遮挡点（ciningTreeOccludesActor 判定通过，等价保护树遮挡单测核心）', () => {
    const mapHeight = KUNNING_ROWS * TILE;
    const trees = KUNNING_MAP_STANDEES.filter((s) => s.name === 'tree-bloom' || s.name === 'tree-bare');
    expect(trees).toHaveLength(5);
    for (const meta of trees) {
      let found = false;
      for (let dr = -5; dr <= 1 && !found; dr += 0.5) {
        for (let dc = -3; dc <= 3 && !found; dc += 0.5) {
          const pos = { x: meta.x + dc * TILE, y: meta.y + dr * TILE };
          const body = ciningActorBodyRect(pos, CINING_ACTOR_BODY_DEFAULT);
          if (ciningTreeOccludesActor({
            treeBaseY: meta.y,
            actorFeetY: pos.y,
            actorBody: body,
            probes: meta.probes,
            tileSize: TILE,
            mapHeight,
          })) found = true;
        }
      }
      expect(found, `tree ${meta.name}@${meta.col},${meta.row} must have an occluding spot`).toBe(true);
    }
  });
});
