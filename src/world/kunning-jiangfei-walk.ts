/**
 * 坤宁宫 4-B「蒋妃从正殿内门走到玩家面前」步行动线（纯逻辑，无 Phaser）。
 *
 * 邮件 uid=296：用户「这里蒋妃不要突然闪现过来，而是从门口走过来。」
 * 旧实现把 4-B 拆成两段——A 段从内门门槛往下 tween 1.8 格，B 段把 `jiangfeiNpcPos`
 * 直接瞬移到落点正上方 2.2 格再 tween 到落点，视觉上就是「突然闪现」。
 *
 * 这里把整条动线收成一份可校验的纯数据：
 * - 起点 = 正殿内门门口（`KUNNING_POINTS.innerGate` 格中心，`=` 门槛可站）；
 * - 终点 = 4-B 落点（`pickJiangfeiMeetPoint()` 选出的可站格中心）；
 * - 中间按真实碰撞格（`canStandAt(tileCenter, foot)` / `KITCHEN_PLAYER_FOOT`）做 4 邻 BFS，
 *   再用「采样步进的全脚盒可站校验」把折线拉直（string-pull），保证每段直线都不压墙/池/立物；
 * - `sampleJiangfeiWalk()` 按时间给出脚底坐标，步速 = 总路程 / 拍时长（时长由
 *   `jiangfeiWalkDurationForHold()` 从 `KUNNING_CUE_TIMING[jiangfeiRun].holdMs` 派生，
 *   保证 `jiangfeiRun` 拍内必走完、绝不因超时而瞬移落位）。
 */

import { canStandAt, isWalkableAt, tileCenter, worldToTile } from '../map/core/room';
import type { FootBox, MapPoint, RoomDef } from '../map/types';

export type WalkTile = readonly [number, number];

/**
 * 门口起步点相对内门格中心的南移量（52px ≈ 0.54 格，旧 A 段同款起点）。
 *
 * 不能站在门格正中心（y = 门槛线 2208 以北 48px）：宫门容器 depth 按门槛 Y=(maxR+1)*tile 计算，
 * 站在门洞里的角色 depth 小于门框会被整扇门挡没（拍头对门时看不到人）。南移 52px 后
 * 脚底略过门槛线、depth 高于宫门容器，视觉上正是「从敞开的门里迈步走出来」。
 */
export const JIANGFEI_DOOR_STEP_OFFSET = 52;

export interface JiangfeiWalkPlan {
  /** 世界坐标折线：起点（内门门槛）→ 拉直后的拐点 → 终点（落点）。 */
  readonly points: readonly MapPoint[];
  /** 实际经过的可站格（4 邻 BFS 原始路径，起点 → 相邻格 → 终点）。 */
  readonly tiles: readonly WalkTile[];
  /** 总路程（设计 px）。 */
  readonly length: number;
  /** 从起步到停稳的时长（ms，不含 `startDelayMs`）。 */
  readonly durationMs: number;
  /** 起步前在门口停顿的时长（ms），让镜头先对门再出发。 */
  readonly startDelayMs: number;
}

export interface JiangfeiWalkSample {
  readonly x: number;
  readonly y: number;
  /** 已走距离（设计 px）。 */
  readonly distance: number;
  /** 0..1 的进度（到达时恰好 1）。 */
  readonly progress: number;
  /** 是否已到终点。 */
  readonly arrived: boolean;
  /** 当前是否正在位移（开场停顿与到达停稳时为 false）。 */
  readonly moving: boolean;
}

/** 起步前先让镜头对门（与 `panCameraTo` 同长）。 */
export const JIANGFEI_WALK_START_DELAY_MS = 300;
/** 拍尾余量：到达 / 停稳 / 面向玩家必须在 `jiangfeiRun` 拍结束前完成。 */
export const JIANGFEI_WALK_ARRIVAL_BUFFER_MS = 120;
/** 拉直折线时按此步长采样全脚盒（小于一格 96px，薄障碍不会漏检）。 */
const SEGMENT_SAMPLE_STEP = 8;

/** 4-B 落点候选偏移（相对玩家所在格中心的格数，顺序即优先级）。 */
export const JIANGFEI_MEET_OFFSETS: readonly (readonly [number, number])[] = [
  [0, -1.75], [0.9, -1.6], [-0.9, -1.6], [1.5, -0.9], [-1.5, -0.9], [0, 1.7], [1.4, 1.3], [-1.4, 1.3],
];

/** 由拍停留时长算「纯走路时长」（不含起步停顿与拍尾余量）。 */
export function jiangfeiWalkDurationForHold(holdMs: number): number {
  return Math.max(1, holdMs - JIANGFEI_WALK_START_DELAY_MS - JIANGFEI_WALK_ARRIVAL_BUFFER_MS);
}

/** 从 (col,row) 出发按 4 邻 BFS 找最近的可站格（`canStandAt(tileCenter, foot)`），与场景 `nearestStandable` 同口径。 */
export function nearestStandableTile(
  room: RoomDef,
  col: number,
  row: number,
  foot: FootBox,
): WalkTile {
  const start: WalkTile = [col, row];
  const seen = new Set<string>([`${col},${row}`]);
  const queue: WalkTile[] = [start];
  while (queue.length > 0) {
    const next = queue.shift() as WalkTile;
    if (next[0] >= 0 && next[1] >= 0 && next[0] < room.size[0] && next[1] < room.size[1]
      && canStandAt(room, tileCenter(room, next[0], next[1]), foot)) {
      return next;
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const c = next[0] + dc;
      const r = next[1] + dr;
      if (c < 0 || r < 0 || c >= room.size[0] || r >= room.size[1]) continue;
      const key = `${c},${r}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([c, r]);
    }
  }
  return room.spawn.at;
}

/**
 * 选一个离玩家 1.2–2.5 格、可站立的相对格中心作为蒋妃停稳点（优先玩家北侧上方御道）。
 * 与旧场景 `computeJiangfeiMeetPoint()` 同口径；末尾兜底也吸附到可站格中心，保证落点永远可站。
 */
export function pickJiangfeiMeetPoint(room: RoomDef, playerPos: MapPoint, foot: FootBox): MapPoint {
  const tile = room.tileSize;
  const p = playerPos;
  for (const [ox, oy] of JIANGFEI_MEET_OFFSETS) {
    const col = Math.round(p.x / tile - 0.5 + ox);
    const row = Math.round(p.y / tile - 0.5 + oy);
    const near = nearestStandableTile(room, col, row, foot);
    const pos = tileCenter(room, near[0], near[1]);
    const distTiles = Math.hypot(pos.x - p.x, pos.y - p.y) / tile;
    if (distTiles >= 1.2 && distTiles <= 2.5) return pos;
  }
  const fallbackCol = Math.floor((p.x - room.origin.x) / tile);
  const fallbackRow = Math.floor((p.y - tile * 1.7 - room.origin.y) / tile);
  const near = nearestStandableTile(room, fallbackCol, fallbackRow, foot);
  return tileCenter(room, near[0], near[1]);
}

/** 两点间直线段是否全程可站：按 8px 步长检查里程碑点 + 逐点 `canStandAt`（全脚盒不压障碍）。 */
export function walkSegmentClear(room: RoomDef, from: MapPoint, to: MapPoint, foot: FootBox): boolean {
  if (!canStandAt(room, from, foot) || !canStandAt(room, to, foot)) return false;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len <= 0.0001) return true;
  const steps = Math.max(1, Math.ceil(len / SEGMENT_SAMPLE_STEP));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = from.x + dx * t;
    const y = from.y + dy * t;
    if (!isWalkableAt(room, { x, y }) || !canStandAt(room, { x, y }, foot)) return false;
  }
  return true;
}

/** 4 邻 BFS（可站格中心），返回从 `from` 到 `to` 的格列表；不可达返回 null。 */
export function findStandableTilePath(
  room: RoomDef,
  from: WalkTile,
  to: WalkTile,
  foot: FootBox,
): WalkTile[] | null {
  const standable = (t: WalkTile): boolean =>
    t[0] >= 0 && t[1] >= 0 && t[0] < room.size[0] && t[1] < room.size[1]
    && canStandAt(room, tileCenter(room, t[0], t[1]), foot);
  if (!standable(from) || !standable(to)) return null;
  const keyOf = (t: WalkTile): string => `${t[0]},${t[1]}`;
  const targetKey = keyOf(to);
  const startKey = keyOf(from);
  if (startKey === targetKey) return [from];
  const prev = new Map<string, string | null>([[startKey, null]]);
  const nodes = new Map<string, WalkTile>([[startKey, from]]);
  const queue: WalkTile[] = [from];
  // 先向下（内门 → 前庭御道主轴），再左右，最后向上：同长度路径优先沿轴线直下。
  const DIRS: readonly (readonly [number, number])[] = [[0, 1], [-1, 0], [1, 0], [0, -1]];
  let found = false;
  while (queue.length > 0 && !found) {
    const cur = queue.shift() as WalkTile;
    for (const [dc, dr] of DIRS) {
      const next: WalkTile = [cur[0] + dc, cur[1] + dr];
      const key = keyOf(next);
      if (prev.has(key)) continue;
      if (!standable(next)) continue;
      prev.set(key, keyOf(cur));
      nodes.set(key, next);
      if (key === targetKey) {
        found = true;
        break;
      }
      queue.push(next);
    }
  }
  if (!prev.has(targetKey)) return null;
  const path: WalkTile[] = [];
  let cursor: string | null = targetKey;
  while (cursor !== null) {
    const tile = nodes.get(cursor);
    if (tile) path.unshift(tile);
    cursor = prev.get(cursor) ?? null;
  }
  return path;
}

/**
 * 规划 4-B 步行全程：内门门槛 → 落点，连续可走、不穿墙/池/立物。
 * 无法生成路径（门未开/落点不可站）时返回 null，由场景降级为直接落位（不产生半路瞬移）。
 */
export function planJiangfeiWalk(
  room: RoomDef,
  options: {
    readonly fromTile: WalkTile;
    /** 精确世界起点（缺省 = fromTile 的可站格中心）；必须可站，否则回退格中心。 */
    readonly from?: MapPoint;
    readonly to: MapPoint;
    readonly foot: FootBox;
    readonly durationMs: number;
    readonly startDelayMs?: number;
  },
): JiangfeiWalkPlan | null {
  const { foot, to } = options;
  const startTile = nearestStandableTile(room, options.fromTile[0], options.fromTile[1], foot);
  const startPoint = options.from && canStandAt(room, options.from, foot)
    ? options.from
    : tileCenter(room, startTile[0], startTile[1]);
  const destTileRaw = worldToTile(room, to);
  if (!destTileRaw) return null;
  const destTile = nearestStandableTile(room, destTileRaw.col, destTileRaw.row, foot);
  const destCenter = tileCenter(room, destTile[0], destTile[1]);
  const endPoint: MapPoint = canStandAt(room, to, foot) ? to : destCenter;
  const tiles = findStandableTilePath(room, startTile, destTile, foot);
  if (!tiles) return null;

  // 原始折线 = 精确起点 + 可站格中心序列（末点换成精确落点，若落在同一格且可站）。
  const raw: MapPoint[] = [startPoint, ...tiles.map((t) => tileCenter(room, t[0], t[1]))];
  if (canStandAt(room, endPoint, foot) && walkSegmentClear(room, raw[raw.length - 1] as MapPoint, endPoint, foot)) {
    raw[raw.length - 1] = endPoint;
  }
  // string-pull：贪心找最远「直线段全脚盒可站」的后续点，消除阶梯折线；每段仍逐点校验。
  const points: MapPoint[] = [raw[0] as MapPoint];
  let cursor = 0;
  while (cursor < raw.length - 1) {
    let next = cursor + 1;
    for (let j = raw.length - 1; j > cursor + 1; j -= 1) {
      if (walkSegmentClear(room, raw[cursor] as MapPoint, raw[j] as MapPoint, foot)) {
        next = j;
        break;
      }
    }
    points.push(raw[next] as MapPoint);
    cursor = next;
  }
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as MapPoint;
    const b = points[i] as MapPoint;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return {
    points,
    tiles,
    length,
    durationMs: Math.max(1, options.durationMs),
    startDelayMs: Math.max(0, options.startDelayMs ?? 0),
  };
}

/** 按已播放时长采样蒋妃脚底坐标（起点停顿 → 匀速走折线 → 停稳在终点）。 */
export function sampleJiangfeiWalk(plan: JiangfeiWalkPlan, elapsedMs: number): JiangfeiWalkSample {
  const first = plan.points[0] ?? { x: 0, y: 0 };
  const last = plan.points[plan.points.length - 1] ?? first;
  if (plan.length <= 0.0001) {
    return { x: last.x, y: last.y, distance: 0, progress: 1, arrived: true, moving: false };
  }
  const local = elapsedMs - plan.startDelayMs;
  if (!(local > 0)) {
    return { x: first.x, y: first.y, distance: 0, progress: 0, arrived: false, moving: false };
  }
  const t = Math.min(1, local / plan.durationMs);
  const distance = t * plan.length;
  const arrived = t >= 1;
  if (arrived) {
    return { x: last.x, y: last.y, distance: plan.length, progress: 1, arrived: true, moving: false };
  }
  let walked = 0;
  for (let i = 1; i < plan.points.length; i += 1) {
    const a = plan.points[i - 1] as MapPoint;
    const b = plan.points[i] as MapPoint;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg <= 0.0001) continue;
    if (distance <= walked + seg || i === plan.points.length - 1) {
      const k = Math.min(1, Math.max(0, (distance - walked) / seg));
      return {
        x: a.x + (b.x - a.x) * k,
        y: a.y + (b.y - a.y) * k,
        distance,
        progress: t,
        arrived: false,
        moving: true,
      };
    }
    walked += seg;
  }
  return { x: last.x, y: last.y, distance: plan.length, progress: 1, arrived: true, moving: false };
}
