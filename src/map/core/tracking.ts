/**
 * 梦域探索「跟踪」规则（纯逻辑，无 Phaser）。
 *
 * 邮件 uid=292：在梦境地图中新增「跟踪」操作。距离怪一定范围内且在其背面时可点击「跟踪」；
 * 「跟踪」开启时角色走到该怪身后，并始终和该怪保持可偷袭的距离；跟踪中仍可能被别的怪发现；
 * 目标转身时跟踪丢失，若转身后玩家落在其视野内则直接被其发现（感叹号状态）；跟踪中可取消。
 *
 * 这里只放规则与几何：
 * - 可跟踪目标筛选（背后 120° + 激活距离 + 视线 + 路径可达）；
 * - 身后跟随点搜索（首选正后方 1.0 格，被墙挡住时在背后扇区里退让到 0.65–1.1 格）；
 * - 小网格 BFS 寻路（四邻、按玩家脚盒判可站，绕墙/障碍，带路径缓存）；
 * - 朝跟随点/下一路径格点迈步（复用 `moveWithCollision`，不穿墙、不跳格）；
 * - 目标转身后的发现判定（与该地图原视野锥/射程/视线遮挡同一口径）。
 *
 * 场景层只负责把结果交给 `applyMovementGuard` / `player.moveTo`，并在安全状态切换时取消跟踪。
 */
import type { FootBox, MapPoint, RoomDef } from '../types';
import {
  BACKSTAB_ALERT_MAX,
  BACKSTAB_RANGE_TILES,
  canBackstab,
  gradeAmbush,
  type PatrolPhaseName,
} from './ambush';
import { moveWithCollision } from './collision';
import { WALK_SPEED } from './kitchen-movement';
import { canStandAt, isWalkableTile, tileCenter, worldToTile } from './room';
import { angleOf, hasLineOfSight, isAngleInCone } from './vision';

/** 可点「跟踪」的最大距离（格）：4 格＝约半屏，够玩家看见敌人背后的窗口 */
export const TRACK_ACTIVATE_TILES = 4;
/** 跟踪时停在怪身后的期望距离（格）：1.0 格，落在可偷袭距离 1.2 格内留 0.2 格余量 */
export const TRACK_FOLLOW_TILES = 1.0;
/** 跟踪途中与目标距离超过该值（格）视为跟丢（目标被瞬移/隔墙太久） */
export const TRACK_LOSE_TILES = 6;
/** 跟踪自动行走速度（px/s）：与玩家正常步行一致（WALK_SPEED = 250），不瞬移、不冲刺 */
export const TRACK_SPEED = WALK_SPEED;
/** 已抵达跟随点的像素阈值（极小；跟随时每帧按剩余距离收敛，不来回抖） */
export const TRACK_ARRIVE_PX = 0.5;
/** 连续无法前进超过该时长（ms）视为卡住，自动取消跟踪 */
export const TRACK_STUCK_CANCEL_MS = 800;
/** 跟随点方位偏移（度）：以正后方为 0，左右交替；最大 ±55°，仍在背后 120°（±60°）内 */
export const TRACK_FOLLOW_OFFSETS_DEG: readonly number[] = [0, 12, -12, 24, -24, 36, -36, 48, -48, 55, -55];
/** 跟随点距离候选（格）：首选 1.0，被挡时在 0.65–1.1 格内退让（仍 ≤ 1.2 可偷袭距离） */
export const TRACK_FOLLOW_DISTANCES_TILES: readonly number[] = [1.0, 1.05, 0.95, 1.1, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65];

/** 可跟踪敌人的只读视图（各控制器把巡逻单元映射成它）。 */
export interface TrackEnemyView {
  readonly id: string;
  readonly position: MapPoint;
  readonly facingRad: number;
  readonly phase: PatrolPhaseName;
  readonly alert: number;
  readonly caught?: boolean;
  /** 该敌视野锥总角度（度）与原巡逻视距（格），用于转身后的「入视野」判定 */
  readonly fovDeg: number;
  readonly rangeTiles: number;
}

/** 一次跟踪判定的场景几何上下文。 */
export interface TrackContext {
  readonly room: RoomDef;
  readonly foot: FootBox;
  readonly player: MapPoint;
  readonly tileSize: number;
  /** 该地图原有「看不见玩家」的状态（伪装/藏身/返场保护/姿态 0） */
  readonly playerHidden: boolean;
}

export interface TileCoord {
  readonly col: number;
  readonly row: number;
}

export interface TrackFollowPlan {
  readonly targetId: string;
  /** 玩家应站到的身后点（在世界坐标，固定距离/偏移；目标移动时随之平移） */
  readonly followPoint: MapPoint;
  /** 跟随点所在（或最近可站）的 tile；BFS 目标 */
  readonly goalTile: TileCoord;
  /** 从玩家当时所在 tile 到 goalTile 的 4 邻 BFS 路径（含两端；不可达为 null） */
  readonly path: readonly TileCoord[] | null;
}

export interface TrackStepResult {
  /** 未经 `applyMovementGuard` 的碰撞解算位置 */
  readonly next: MapPoint;
  /** 本步实际位移（px） */
  readonly moved: number;
  /** 玩家应面向的弧度（移动方向；已站定时面向目标） */
  readonly facingRad: number;
  readonly arrived: boolean;
  /** 直走与沿路径都走不动（被墙/护栏挡住） */
  readonly blocked: boolean;
}

export interface TrackTargetChoice {
  readonly enemy: TrackEnemyView;
  readonly plan: TrackFollowPlan;
}

const PATH_CACHE_LIMIT = 64;
const BFS_MAX_NODES = 8192;
const NEIGHBORS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * 可跟踪的敌人：存活、当前可背刺的普通敌人。
 * 与背刺唯一真值 `canBackstab()` 的 phase/alert 门槛同源：
 * - `patrol`：正常巡逻；
 * - `suspicious` 且警戒 < BACKSTAB_ALERT_MAX：仍可被背刺的起疑态；
 * - `return` / `chase` / `search` / 已被抓 = 不可背刺，也不提供「跟踪」
 *   （`return` 曾允许跟踪，但它不满足 `canBackstab()`，跟到背后按攻击仍会落进普通战斗）。
 */
export function isTrackableEnemy(enemy: TrackEnemyView): boolean {
  if (enemy.caught === true) return false;
  if (enemy.phase === 'patrol') return true;
  return enemy.phase === 'suspicious' && enemy.alert < BACKSTAB_ALERT_MAX;
}

/**
 * 跟踪状态下的「这一下能不能出背刺」：目标当前仍满足 `canBackstab()` 的全部条件
 * （背后 120°、≤1.2 格、`patrol`/`suspicious` 且 alert < 0.6）。
 *
 * `ExploreScene.attack()` 用它做闸门：跟踪中按攻击键只出跟踪目标的背刺；
 * 还没走到可偷袭的位置（或目标状态已经变化）时不出手、不进战斗，继续跟随。
 */
export function canBackstabTracked(enemy: TrackEnemyView, player: MapPoint, tileSize: number): boolean {
  return canBackstab({
    enemy: enemy.position,
    enemyFacingRad: enemy.facingRad,
    player,
    alert: enemy.alert,
    phase: enemy.phase,
    tileSize,
  });
}

/** 跟踪中尚未进入背刺位置时按攻击键的提示（不进入战斗，继续跟随）。 */
export const TRACK_ATTACK_NOT_READY_NOTICE = '还差半步——贴到背后再动手。';

/**
 * 该地图原口径的「敌人此刻看得见玩家」：未藏身 + 距离 ≤ rangeTiles 格 + 在视野锥内 + 视线不被墙挡。
 * 与各敌人控制器的 `visible` 判定同源（`isAngleInCone` + `hasLineOfSight`）。
 */
export function enemySeesPlayerAt(
  enemy: TrackEnemyView,
  player: MapPoint,
  room: RoomDef,
  tileSize: number,
  playerHidden: boolean,
): boolean {
  if (playerHidden) return false;
  const dx = player.x - enemy.position.x;
  const dy = player.y - enemy.position.y;
  const distance = Math.hypot(dx, dy);
  if (distance > enemy.rangeTiles * tileSize) return false;
  if (!isAngleInCone(angleOf(dx, dy), enemy.facingRad, enemy.fovDeg)) return false;
  return hasLineOfSight(room, enemy.position, player);
}

/** 目标当前是否处于「背后」扇区（复用背刺同一判定：背后 120°，cos ≤ -0.5）。 */
export function isBehindTarget(enemy: TrackEnemyView, player: MapPoint, tileSize: number): boolean {
  return gradeAmbush({
    enemy: enemy.position,
    enemyFacingRad: enemy.facingRad,
    player,
    alert: enemy.alert,
    phase: enemy.phase,
    tileSize,
  }) === 'back';
}

/**
 * 玩家相对目标的「背后可偷袭距离」检查：1.0 格终点 ≤ BACKSTAB_RANGE_TILES（1.2）。
 * 导出给测试与验收读数使用。
 */
export function isWithinBackstabReach(enemy: TrackEnemyView, player: MapPoint, tileSize: number): boolean {
  const distance = Math.hypot(player.x - enemy.position.x, player.y - enemy.position.y);
  return distance <= BACKSTAB_RANGE_TILES * tileSize + 1e-6 && isBehindTarget(enemy, player, tileSize);
}

/**
 * 目标身后候选落点（有序）：先正后方、再左右小角度偏移；距离首选 1.0 格，再微调。
 * 所有候选都在背后 120° 扇区（|off| ≤ 55° → 与朝向夹角 ≥ 125°，cos ≤ -0.57）且 ≤ 1.1 格。
 */
export function followPointCandidates(enemy: TrackEnemyView, tileSize: number): MapPoint[] {
  const out: MapPoint[] = [];
  const behind = enemy.facingRad + Math.PI;
  for (const offsetDeg of TRACK_FOLLOW_OFFSETS_DEG) {
    const angle = behind + (offsetDeg * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const tiles of TRACK_FOLLOW_DISTANCES_TILES) {
      out.push({
        x: enemy.position.x + cos * tiles * tileSize,
        y: enemy.position.y + sin * tiles * tileSize,
      });
    }
  }
  return out;
}

/**
 * 跟踪规划器：缓存 BFS 路径（按房间引用 + 脚盒失效），并对外提供
 * `findTarget` / `planFollow` / `step`。每个探索场景持有一个实例即可（纯对象，无 Phaser）。
 */
export class TrackingPlanner {
  private roomRef: RoomDef | null = null;
  private footRef: FootBox | null = null;
  private readonly pathCache = new Map<string, readonly TileCoord[] | null>();

  reset(): void {
    this.roomRef = null;
    this.footRef = null;
    this.pathCache.clear();
  }

  private cacheFor(room: RoomDef, foot: FootBox): Map<string, readonly TileCoord[] | null> {
    if (this.roomRef !== room || this.footRef !== foot) {
      this.roomRef = room;
      this.footRef = foot;
      this.pathCache.clear();
    }
    return this.pathCache;
  }

  /** 找当前可跟踪目标（最近的一只，距离相同按 id 字典序稳定）。 */
  findTarget(enemies: readonly TrackEnemyView[], ctx: TrackContext): TrackTargetChoice | null {
    let best: TrackTargetChoice | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    const maxDistance = TRACK_ACTIVATE_TILES * ctx.tileSize;
    for (const enemy of enemies) {
      if (!isTrackableEnemy(enemy)) continue;
      const distance = Math.hypot(ctx.player.x - enemy.position.x, ctx.player.y - enemy.position.y);
      if (distance > maxDistance) continue;
      if (!isBehindTarget(enemy, ctx.player, ctx.tileSize)) continue;
      if (!hasLineOfSight(ctx.room, enemy.position, ctx.player)) continue;
      const plan = this.planFollow(enemy, ctx);
      if (!plan) continue;
      const better = distance < bestDistance - 1e-6
        || (Math.abs(distance - bestDistance) <= 1e-6 && best !== null && enemy.id < best.enemy.id);
      if (better) {
        best = { enemy, plan };
        bestDistance = distance;
      }
    }
    return best;
  }

  /**
   * 给目标找一个「站得住 + 走得到」的身后跟随点。
   * 候选按偏好顺序（正后方 1.0 格优先），逐个查可站 + BFS 可达；全不行返回 null。
   */
  planFollow(enemy: TrackEnemyView, ctx: TrackContext): TrackFollowPlan | null {
    const start = worldToTile(ctx.room, ctx.player);
    if (!start) return null;
    for (const point of followPointCandidates(enemy, ctx.tileSize)) {
      if (!canStandAt(ctx.room, point, ctx.foot)) continue;
      const goalTile = this.goalTileFor(ctx.room, ctx.foot, point);
      if (!goalTile) continue;
      const path = this.path(ctx, start, goalTile);
      if (!path) continue;
      return { targetId: enemy.id, followPoint: point, goalTile, path };
    }
    return null;
  }

  /**
   * 沿跟随点迈一步（dtMs 内最多走 TRACK_SPEED * dt）：
   * 1. 先朝跟随点直走（`moveWithCollision` 分轴解算，不穿墙）；
   * 2. 直走被挡或几乎没动时，改朝 BFS 路径的下一格中心走；取走得更多的一边；
   * 3. 每帧步长 ≤ 剩余距离，抵达后停在原地并面向目标。
   */
  step(
    plan: TrackFollowPlan,
    enemy: TrackEnemyView,
    ctx: TrackContext,
    dtMs: number,
  ): TrackStepResult {
    const from = ctx.player;
    const enemyFacing = angleOf(enemy.position.x - from.x, enemy.position.y - from.y);
    const dx = plan.followPoint.x - from.x;
    const dy = plan.followPoint.y - from.y;
    const remaining = Math.hypot(dx, dy);
    const maxStep = TRACK_SPEED * Math.max(0, Math.min(100, dtMs)) / 1000;
    if (remaining <= TRACK_ARRIVE_PX) {
      return { next: from, moved: 0, facingRad: enemyFacing, arrived: true, blocked: false };
    }
    if (maxStep <= 0) {
      return { next: from, moved: 0, facingRad: enemyFacing, arrived: false, blocked: false };
    }

    const stepLen = Math.min(maxStep, remaining);
    const directDir = { x: dx / remaining, y: dy / remaining };
    const direct = moveWithCollision(ctx.room, from, { x: directDir.x * stepLen, y: directDir.y * stepLen }, ctx.foot);
    let bestNext = direct.position;
    let bestMoved = Math.hypot(direct.position.x - from.x, direct.position.y - from.y);

    // 直走被挡 / 几乎没前进 → 沿 BFS 路径下一格走。
    if (direct.blocked || bestMoved < stepLen * 0.5) {
      const waypoint = this.nextWaypoint(plan, ctx);
      if (waypoint) {
        const wx = waypoint.x - from.x;
        const wy = waypoint.y - from.y;
        const wDist = Math.hypot(wx, wy);
        if (wDist > 0.001) {
          const wStep = Math.min(maxStep, wDist);
          const viaPath = moveWithCollision(
            ctx.room,
            from,
            { x: (wx / wDist) * wStep, y: (wy / wDist) * wStep },
            ctx.foot,
          );
          const pathMoved = Math.hypot(viaPath.position.x - from.x, viaPath.position.y - from.y);
          // 直走被挡时以 BFS 下一格为准：哪怕直走沿墙滑了一点（比如被墙推着往上），
          // 只要路径方向能走（哪怕慢一点）就改走路径，避免在墙角来回抖/卡死。
          if (pathMoved > 0.01) {
            bestNext = viaPath.position;
            bestMoved = pathMoved;
          }
        }
      }
    }

    const movedDir = bestMoved > 0.01
      ? angleOf(bestNext.x - from.x, bestNext.y - from.y)
      : enemyFacing;
    return {
      next: bestNext,
      moved: bestMoved,
      facingRad: movedDir,
      arrived: false,
      blocked: bestMoved <= 0.01,
    };
  }

  /** 路径里玩家当前 tile 的下一格中心；玩家已离开路径时退回 null（交给直走）。 */
  private nextWaypoint(plan: TrackFollowPlan, ctx: TrackContext): MapPoint | null {
    const path = plan.path;
    if (!path || path.length < 2) return null;
    const here = worldToTile(ctx.room, ctx.player);
    if (!here) return null;
    let index = -1;
    for (let i = 0; i < path.length; i += 1) {
      const tile = path[i];
      if (tile && tile.col === here.col && tile.row === here.row) {
        index = i;
        break;
      }
    }
    const nextTile = index >= 0 ? path[index + 1] : undefined;
    if (!nextTile) return null;
    return tileCenter(ctx.room, nextTile.col, nextTile.row);
  }

  /** 跟随点所在 tile 的「可站」目标格；该格中心站不住时在 2 格内找最近的可站格。 */
  private goalTileFor(room: RoomDef, foot: FootBox, point: MapPoint): TileCoord | null {
    const origin = worldToTile(room, point);
    if (!origin) return null;
    const open = (col: number, row: number): boolean =>
      isWalkableTile(room, col, row) && canStandAt(room, tileCenter(room, col, row), foot);
    if (open(origin.col, origin.row)) return origin;
    let best: TileCoord | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let dr = -2; dr <= 2; dr += 1) {
      for (let dc = -2; dc <= 2; dc += 1) {
        if (dc === 0 && dr === 0) continue;
        const col = origin.col + dc;
        const row = origin.row + dr;
        if (!open(col, row)) continue;
        const center = tileCenter(room, col, row);
        const d = Math.hypot(center.x - point.x, center.y - point.y);
        if (d < bestDistance) {
          bestDistance = d;
          best = { col, row };
        }
      }
    }
    return best;
  }

  /** 4 邻 BFS（节点 = 玩家脚盒能站在格中心的可走格），带缓存。 */
  private path(ctx: TrackContext, start: TileCoord, goal: TileCoord): readonly TileCoord[] | null {
    const room = ctx.room;
    const foot = ctx.foot;
    const cache = this.cacheFor(room, foot);
    const key = `${start.col},${start.row}>${goal.col},${goal.row}`;
    if (cache.has(key)) return cache.get(key) ?? null;
    const result = this.bfs(room, foot, start, goal);
    if (cache.size >= PATH_CACHE_LIMIT) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(key, result);
    return result;
  }

  private bfs(
    room: RoomDef,
    foot: FootBox,
    start: TileCoord,
    goal: TileCoord,
  ): readonly TileCoord[] | null {
    const width = room.size[0];
    const height = room.size[1];
    if (width <= 0 || height <= 0) return null;
    if (
      start.col < 0 || start.row < 0 || start.col >= width || start.row >= height
      || goal.col < 0 || goal.row < 0 || goal.col >= width || goal.row >= height
    ) {
      return null;
    }
    if (start.col === goal.col && start.row === goal.row) return [start];

    // 0 = 未判，1 = 可站，2 = 不可站
    const openMemo = new Uint8Array(width * height);
    const isOpen = (col: number, row: number): boolean => {
      const index = row * width + col;
      const memo = openMemo[index];
      if (memo !== 0) return memo === 1;
      const ok = isWalkableTile(room, col, row) && canStandAt(room, tileCenter(room, col, row), foot);
      openMemo[index] = ok ? 1 : 2;
      return ok;
    };
    if (!isOpen(goal.col, goal.row)) return null;

    const startIndex = start.row * width + start.col;
    const goalIndex = goal.row * width + goal.col;
    const parent = new Int32Array(width * height).fill(-1);
    parent[startIndex] = startIndex;
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;
    queue[tail++] = startIndex;
    let expanded = 0;
    while (head < tail) {
      const current = queue[head++] as number;
      if (current === goalIndex) break;
      if (++expanded > BFS_MAX_NODES) break;
      const col = current % width;
      const row = (current - col) / width;
      for (const [dc, dr] of NEIGHBORS) {
        const nc = col + dc;
        const nr = row + dr;
        if (nc < 0 || nr < 0 || nc >= width || nr >= height) continue;
        const nextIndex = nr * width + nc;
        if (parent[nextIndex] !== -1) continue;
        if (!isOpen(nc, nr)) continue;
        parent[nextIndex] = current;
        queue[tail++] = nextIndex;
      }
    }
    if (parent[goalIndex] === -1) return null;

    const reversed: TileCoord[] = [];
    let cursor = goalIndex;
    for (let guard = 0; guard <= width * height; guard += 1) {
      const col = cursor % width;
      reversed.push({ col, row: (cursor - col) / width });
      if (cursor === startIndex) break;
      cursor = parent[cursor] as number;
    }
    reversed.reverse();
    return reversed;
  }
}
