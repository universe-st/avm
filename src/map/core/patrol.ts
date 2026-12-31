import type { FootBlockerRect, FootBox, MapPoint, PatrolDef, RoomDef } from '../types';
import { ENEMY_FOOT } from '../player-foot';
import { blockerAtPoint, isWalkableAt, tileCenter, worldToTile } from './room';
import {
  enemyCanOccupy,
  enemyWaypoint,
  nextEnemyWalkTile,
  slideAroundFootBlockers,
} from './enemy-motion';
import { angleOf, normalizeAngle } from './vision';

/**
 * 巡逻/警戒纯状态机（不 import Phaser）。
 *
 * 场景负责三件事：把玩家位置传进来、用视野模块算出 `playerVisible`、
 * 把 `position/facing/phase` 画出来。状态机只决定“走哪、停多久、警戒到哪”。
 *
 * 状态：patrol → suspicious → chase → search → return → patrol。
 */

export type PatrolPhase = 'patrol' | 'suspicious' | 'chase' | 'search' | 'return';

export interface PatrolUpdateContext {
  readonly player: MapPoint;
  /** 玩家是否在视锥 + 视线内；躲藏/伪装时由场景传 false。 */
  readonly playerVisible: boolean;
  /** 走路 1 / 潜行 0.55 / 跑 1.35 / 躲藏或伪装 0。 */
  readonly playerPosture: number;
  readonly dtMs: number;
}

export interface PatrolSnapshot {
  readonly phase: PatrolPhase;
  readonly alert: number;
  readonly position: MapPoint;
  readonly facingRad: number;
  readonly waypoint: number;
  readonly waitMs: number;
  readonly lostMs: number;
  readonly searchMs: number;
  readonly caught: boolean;
}

const SUSPICIOUS_AT = 0.35;
const CHASE_AT = 1;
const ALERT_RATE = 0.85;
const ALERT_DECAY = 0.5;
const CHASE_SPEED_MULTIPLIER = 1.7;
/**
 * 追击速度下限（设计 px/s）。
 *
 * 两个必须守住的点（2026-11-29 用户实测报的 bug）：
 * - 站桩怪 `speed: 0`，乘 1.7 还是 0 —— 视锥扫到人却原地不动，看起来像「不追」；
 * - 巡逻 100 × 1.7 = 170 < 玩家走路 210 —— 被发现了走路就能甩掉，等于没有惩罚。
 *
 * 265 略高于玩家步行 250、明显低于跑 380：走不掉、跑得掉。
 */
export const CHASE_MIN_SPEED = 265;
const LOST_BEFORE_SEARCH_MS = 1500;
const SEARCH_MS = 4000;
const CATCH_DISTANCE = 40;
const CATCH_HOLD_MS = 300;
const ARRIVE_DISTANCE = 6;

function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function moveToward(
  position: MapPoint,
  target: MapPoint,
  speed: number,
  dtSeconds: number,
): { position: MapPoint; arrived: boolean; facingRad: number | null } {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const remaining = Math.hypot(dx, dy);
  if (remaining <= 0.0001) {
    return { position, arrived: true, facingRad: null };
  }
  const facingRad = angleOf(dx, dy);
  const step = Math.max(0, speed) * dtSeconds;
  if (remaining <= Math.max(ARRIVE_DISTANCE, step)) {
    return { position: target, arrived: true, facingRad };
  }
  return {
    position: {
      x: position.x + (dx / remaining) * step,
      y: position.y + (dy / remaining) * step,
    },
    arrived: false,
    facingRad,
  };
}

export class PatrolUnit {
  readonly def: PatrolDef;
  private room: RoomDef;
  private readonly foot: FootBox;
  private pathPoints: readonly MapPoint[];
  private positionValue: MapPoint;
  private facingValue: number;
  private phaseValue: PatrolPhase = 'patrol';
  private alertValue = 0;
  private waypointValue = 0;
  private waitValue = 0;
  private scanClock = 0;
  private scanBaseFacing = 0;
  private lostMs = 0;
  private searchValue = 0;
  private caughtHoldMs = 0;
  private caughtValue = false;
  private lastSeen: MapPoint | null = null;

  constructor(room: RoomDef, def: PatrolDef, foot: FootBox = ENEMY_FOOT) {
    this.room = room;
    this.def = def;
    this.foot = foot;
    this.pathPoints = def.path.map(([col, row]) => tileCenter(room, col, row));
    this.pathPoints = this.pathPoints.map((point) => enemyWaypoint(room, point, this.foot));
    const first = this.pathPoints[0] ?? { x: 0, y: 0 };
    this.positionValue = first;
    this.waypointValue = this.pathPoints.length > 1 ? 1 : 0;
    const next = this.pathPoints[this.waypointValue] ?? first;
    const dx = next.x - first.x;
    const dy = next.y - first.y;
    this.facingValue = Math.hypot(dx, dy) > 0.0001 ? angleOf(dx, dy) : 0;
    this.scanBaseFacing = this.facingValue;
    if (this.pathPoints.length <= 1) {
      this.waitValue = Math.max(0, def.pauseMs);
    }
  }

  get position(): MapPoint {
    return this.positionValue;
  }

  get facingRad(): number {
    return this.facingValue;
  }

  get phase(): PatrolPhase {
    return this.phaseValue;
  }

  get alert(): number {
    return this.alertValue;
  }

  get caught(): boolean {
    return this.caughtValue;
  }

  get waypoint(): number {
    return this.waypointValue;
  }

  /**
   * 追击速度：`def.chaseSpeed` 优先，否则 `max(speed × 1.7, CHASE_MIN_SPEED)`。
   *
   * 站桩怪（`speed: 0`）也必须能追；巡逻怪不能比玩家走路还慢。
   */
  get chaseSpeed(): number {
    if (this.def.chaseSpeed !== undefined && Number.isFinite(this.def.chaseSpeed)) {
      return Math.max(0, this.def.chaseSpeed);
    }
    return Math.max(this.def.speed * CHASE_SPEED_MULTIPLIER, CHASE_MIN_SPEED);
  }

  /**
   * 被同伴喊到 / 被惊动：立即进入追击，目标点＝喊话时的玩家位置。
   *
   * 只有「听见喊声」这一条外部入口；视线判定仍然只走 `update()` 里的 alert 累积。
   * 已经被抓住的单位不再接受召唤（它的状态由场景消费掉）。
   */
  provoke(target: MapPoint): void {
    this.discoverPlayer(target);
  }

  /**
   * 立刻发现玩家（跟踪目标转身后玩家落在其视野内）：直接进入 `!` 追击态。
   *
   * 状态与 `update()` 里连续看见玩家把 alert 积到 CHASE_AT 的终点完全一致
   * （phase=chase、alert=1、lastSeen=玩家当前位置），只是省略了慢慢积攒的过程。
   * 不直接把玩家送进战斗：之后的追上/300ms 近身判定仍走原有追击逻辑。
   */
  discoverPlayer(target: MapPoint): void {
    if (this.caughtValue) return;
    this.phaseValue = 'chase';
    this.alertValue = 1;
    this.lastSeen = { x: target.x, y: target.y };
    this.lostMs = 0;
    this.searchValue = 0;
    this.waitValue = 0;
    this.caughtHoldMs = 0;
  }

  get snapshot(): PatrolSnapshot {
    return {
      phase: this.phaseValue,
      alert: this.alertValue,
      position: this.positionValue,
      facingRad: this.facingValue,
      waypoint: this.waypointValue,
      waitMs: this.waitValue,
      lostMs: this.lostMs,
      searchMs: this.searchValue,
      caught: this.caughtValue,
    };
  }

  /**
   * 动态换房（慈宁宫开门/升桥等只改 ascii 通行格的场景）：
   * 只把内部 `room` 引用换成新的（`advanceChase` 的 `isWalkableAt`、路径点 `tileCenter`
   * 随之读新房间），**不重置** position / phase / alert / facing / waypoint / wait /
   * scanClock / lostMs / searchValue / caughtHoldMs / caught / lastSeen。
   *
   * 只改 ascii 时重算出的路径点与旧值逐像素相同；waypoint 索引、当前朝向、追击目标原样保留。
   * 正在追击的怪换房后继续追，不会回到起点、不会清警觉（2026-12-19 P1 复核）。
   */
  rebindRoom(room: RoomDef): void {
    if (room === this.room) return;
    this.room = room;
    this.pathPoints = this.def.path.map(([col, row]) => tileCenter(room, col, row));
    this.pathPoints = this.pathPoints.map((point) => enemyWaypoint(room, point, this.foot));
  }

  /** 供失败重开/预览快照用。 */
  reset(): void {
    const first = this.pathPoints[0] ?? { x: 0, y: 0 };
    this.positionValue = first;
    this.waypointValue = this.pathPoints.length > 1 ? 1 : 0;
    this.phaseValue = 'patrol';
    this.alertValue = 0;
    this.waitValue = this.pathPoints.length <= 1 ? Math.max(0, this.def.pauseMs) : 0;
    this.scanClock = 0;
    this.lostMs = 0;
    this.searchValue = 0;
    this.caughtHoldMs = 0;
    this.caughtValue = false;
    this.lastSeen = null;
    const next = this.pathPoints[this.waypointValue] ?? first;
    this.facingValue = Math.hypot(next.x - first.x, next.y - first.y) > 0.0001
      ? angleOf(next.x - first.x, next.y - first.y)
      : 0;
    this.scanBaseFacing = this.facingValue;
  }

  update(context: PatrolUpdateContext): void {
    const dtSeconds = Math.min(100, Math.max(0, context.dtMs)) / 1000;
    if (dtSeconds <= 0 || this.caughtValue) return;

    const distanceToPlayer = distance(this.positionValue, context.player);
    const rangePx = Math.max(1, this.def.vision.rangeTiles * this.room.tileSize);
    const distanceFactor = Math.max(0.35, Math.min(1, 1 - distanceToPlayer / rangePx));
    const visible = context.playerVisible && context.playerPosture > 0;

    if (visible) {
      this.lastSeen = context.player;
      this.alertValue = Math.min(
        CHASE_AT,
        this.alertValue + ALERT_RATE * distanceFactor * context.playerPosture * dtSeconds,
      );
      this.lostMs = 0;
      if (this.alertValue >= CHASE_AT) {
        this.phaseValue = 'chase';
      } else if (this.alertValue >= SUSPICIOUS_AT && this.phaseValue === 'patrol') {
        this.phaseValue = 'suspicious';
        this.waitValue = 0;
      }
    } else if (this.phaseValue === 'chase') {
      this.lostMs += dtSeconds * 1000;
      if (this.lostMs >= LOST_BEFORE_SEARCH_MS) {
        this.phaseValue = 'search';
        this.searchValue = 0;
      }
    } else {
      this.alertValue = Math.max(0, this.alertValue - ALERT_DECAY * dtSeconds);
      if (this.phaseValue === 'suspicious' && this.alertValue < SUSPICIOUS_AT) {
        this.phaseValue = 'patrol';
        this.waypointValue = this.nearestWaypoint();
        this.waitValue = 0;
      }
    }

    switch (this.phaseValue) {
      case 'patrol':
        this.updatePatrol(dtSeconds);
        break;
      case 'suspicious':
        this.updateSuspicious();
        break;
      case 'chase':
        this.updateChase(context, dtSeconds);
        break;
      case 'search':
        this.updateSearch(dtSeconds);
        break;
      case 'return':
        this.updateReturn(dtSeconds);
        break;
    }
  }

  private nearestWaypoint(): number {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < this.pathPoints.length; index += 1) {
      const point = this.pathPoints[index];
      if (!point) continue;
      const dist = distance(this.positionValue, point);
      if (dist < bestDistance) {
        best = index;
        bestDistance = dist;
      }
    }
    return best;
  }

  private updatePatrol(dtSeconds: number): void {
    if (this.pathPoints.length === 0) return;
    if (this.pathPoints.length === 1) {
      this.waitValue = Math.max(0, this.def.pauseMs);
      this.scanAtWaypoint(dtSeconds);
      return;
    }

    const target = this.pathPoints[this.waypointValue];
    if (!target) return;
    if (this.waitValue > 0) {
      this.waitValue = Math.max(0, this.waitValue - dtSeconds * 1000);
      this.scanAtWaypoint(dtSeconds);
      if (this.waitValue <= 0) {
        this.waypointValue = (this.waypointValue + 1) % this.pathPoints.length;
        this.scanClock = 0;
      }
      return;
    }

    const result = moveToward(
      this.positionValue,
      target,
      this.def.speed,
      dtSeconds,
    );
    const next = slideAroundFootBlockers(this.room, this.positionValue, result.position, this.foot);
    const reached = result.arrived && next.x === result.position.x && next.y === result.position.y;
    this.positionValue = next;
    if (result.facingRad !== null) this.facingValue = result.facingRad;
    if (reached) {
      this.waitValue = Math.max(0, this.def.pauseMs);
      this.scanClock = 0;
      this.scanBaseFacing = this.facingValue;
      // pauseMs=0 的多路点巡逻：到达当帧就转向下一个路点，否则下一帧又盯回当前路点，
      // waitValue 始终为 0，会永远卡在第一段（`updatePatrol` 旧逻辑只在等待结束才推进）。
      if (this.waitValue <= 0) {
        this.waypointValue = (this.waypointValue + 1) % this.pathPoints.length;
      }
    }
  }

  private scanAtWaypoint(dtSeconds: number): void {
    const scanHalf = (Math.max(0, Math.min(180, this.def.scanDeg)) * Math.PI) / 360;
    if (scanHalf <= 0) return;
    this.scanClock += dtSeconds;
    const phase = Math.sin(this.scanClock * 2.2);
    this.facingValue = normalizeAngle(this.scanBaseFacing + phase * scanHalf);
  }

  private updateSuspicious(): void {
    if (!this.lastSeen) return;
    this.facingValue = angleOf(
      this.lastSeen.x - this.positionValue.x,
      this.lastSeen.y - this.positionValue.y,
    );
  }

  /**
   * 可走格步进（回岗用）：先直奔目标；直线下一步会踩墙时，用四邻域 BFS 找下一格并朝它走。
   *
   * 回岗必须回到岗位，所以允许绕路；追击/搜寻仍走 `advanceGreedy`，保留「被折墙挡住」的玩法语义。
   * 步长必须小于一格（速度上限与 100ms dt 封顶保证），因此先走一步再检查落点不会跨墙。
   */
  private advanceWalk(target: MapPoint, dtSeconds: number, speed: number): boolean {
    const dx = target.x - this.positionValue.x;
    const dy = target.y - this.positionValue.y;
    const remaining = Math.hypot(dx, dy);
    if (remaining <= ARRIVE_DISTANCE) {
      if (enemyCanOccupy(this.room, target, this.foot)) this.positionValue = target;
      return true;
    }
    const step = Math.max(0, speed) * dtSeconds;
    if (step <= 0) return false;

    const directStep = Math.min(step, remaining);
    const direct = {
      x: this.positionValue.x + (dx / remaining) * directStep,
      y: this.positionValue.y + (dy / remaining) * directStep,
    };
    if (enemyCanOccupy(this.room, direct, this.foot)) {
      this.positionValue = direct;
      this.facingValue = angleOf(dx, dy);
      return remaining <= Math.max(ARRIVE_DISTANCE, step);
    }

    // 直线被墙/家具挡住：按可走格做 BFS，只取通往目标格的下一步。
    const from = worldToTile(this.room, this.positionValue);
    const goal = worldToTile(this.room, target);
    if (!from || !goal) return false;
    const nextTile = nextEnemyWalkTile(this.room, from, goal, this.foot);
    if (!nextTile) return false;
    const waypoint = tileCenter(this.room, nextTile.col, nextTile.row);
    const wx = waypoint.x - this.positionValue.x;
    const wy = waypoint.y - this.positionValue.y;
    const toWaypoint = Math.hypot(wx, wy);
    if (toWaypoint <= 0.0001) return false;
    const tileStep = Math.min(step, toWaypoint);
    const next = {
      x: this.positionValue.x + (wx / toWaypoint) * tileStep,
      y: this.positionValue.y + (wy / toWaypoint) * tileStep,
    };
    const allowed = slideAroundFootBlockers(this.room, this.positionValue, next, this.foot);
    if (!enemyCanOccupy(this.room, allowed, this.foot)) return false;
    this.positionValue = allowed;
    this.facingValue = angleOf(wx, wy);
    return distance(this.positionValue, target) <= ARRIVE_DISTANCE;
  }

  /** 「先直奔 → 主轴绕行」的可走格步进：撞墙就停住，不做绕远路（追击/搜寻共用）。 */
  private advanceGreedy(target: MapPoint, dtSeconds: number, speed: number): boolean {
    const dx = target.x - this.positionValue.x;
    const dy = target.y - this.positionValue.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= ARRIVE_DISTANCE) return true;
    const step = Math.max(0, speed) * dtSeconds;
    if (step <= 0) return false;
    const ux = dx / distance;
    const uy = dy / distance;
    const signX = Math.sign(ux);
    const signY = Math.sign(uy);
    const candidates: readonly MapPoint[] = [
      { x: ux, y: uy },
      ...(Math.abs(ux) >= Math.abs(uy)
        ? [{ x: signX, y: 0 }, { x: 0, y: signY }]
        : [{ x: 0, y: signY }, { x: signX, y: 0 }]),
    ];
    let footBlocker: FootBlockerRect | null = null;
    const stepDirection = (direction: MapPoint): boolean => {
      if (Math.abs(direction.x) < 0.0001 && Math.abs(direction.y) < 0.0001) return false;
      const next = {
        x: this.positionValue.x + direction.x * step,
        y: this.positionValue.y + direction.y * step,
      };
      const hit = blockerAtPoint(this.room, next, this.foot);
      if (hit) {
        footBlocker ??= hit;
        return false;
      }
      if (!isWalkableAt(this.room, next)) return false;
      this.positionValue = next;
      this.facingValue = angleOf(direction.x, direction.y);
      return true;
    };
    // 按原顺序尝试「直奔 → 主轴 → 次轴」；没有 footBlockers 时与原实现逐帧一致。
    // 若「直奔/主轴」被半桥栏杆挡住（目标在桥对岸 row42/44 的桥座），先沿垂直方向滑向
    // 栏杆内侧的安全带，再试次轴，避免朝目标微调 y 的次轴步在栏杆边来回震荡。
    for (let index = 0; index < candidates.length; index += 1) {
      if (index === 2 && footBlocker) {
        if (this.stepOffFootBlocker(ux, uy, step, footBlocker)) return false;
      }
      if (stepDirection(candidates[index]!)) return false;
    }
    if (footBlocker && this.stepOffFootBlocker(ux, uy, step, footBlocker)) return false;
    return false;
  }

  /** 被半桥栏杆挡住的追击/搜寻：沿垂直于主方向的一侧滑向栏杆内沿（只踏可走地面）。 */
  private stepOffFootBlocker(
    ux: number,
    uy: number,
    step: number,
    blocker: FootBlockerRect,
  ): boolean {
    const horizontal = Math.abs(ux) >= Math.abs(uy);
    const direction: MapPoint = horizontal
      ? {
          x: 0,
          y: this.positionValue.y >= (blocker.top + blocker.bottom) / 2 ? 1 : -1,
        }
      : {
          x: this.positionValue.x >= (blocker.left + blocker.right) / 2 ? 1 : -1,
          y: 0,
        };
    const next = {
      x: this.positionValue.x + direction.x * step,
      y: this.positionValue.y + direction.y * step,
    };
    if (!enemyCanOccupy(this.room, next, this.foot)) return false;
    this.positionValue = next;
    this.facingValue = angleOf(direction.x, direction.y);
    return true;
  }

  private advanceChase(target: MapPoint, dtSeconds: number): boolean {
    return this.advanceGreedy(target, dtSeconds, this.chaseSpeed);
  }

  private updateChase(context: PatrolUpdateContext, dtSeconds: number): void {
    const target = this.lastSeen ?? context.player;
    this.advanceChase(target, dtSeconds);
    if (distance(this.positionValue, context.player) < CATCH_DISTANCE) {
      this.caughtHoldMs += dtSeconds * 1000;
      if (this.caughtHoldMs >= CATCH_HOLD_MS) this.caughtValue = true;
    } else {
      this.caughtHoldMs = 0;
    }
    if (this.lostMs >= LOST_BEFORE_SEARCH_MS) {
      this.phaseValue = 'search';
      this.searchValue = 0;
    }
  }

  private updateSearch(dtSeconds: number): void {
    this.searchValue += dtSeconds * 1000;
    if (this.lastSeen) {
      // 站桩怪 speed=0 不能原地「搜寻」：给非零速度，才能走到最后目击点而不是卡死。
      const speed = this.def.speed > 0 ? this.def.speed : this.chaseSpeed;
      if (this.advanceGreedy(this.lastSeen, dtSeconds, speed)) {
        this.scanClock += dtSeconds;
        this.facingValue = normalizeAngle(
          this.scanBaseFacing + Math.sin(this.scanClock * 2.6) * (Math.PI / 3),
        );
      }
    }
    if (this.searchValue >= SEARCH_MS) {
      this.phaseValue = 'return';
      this.searchValue = 0;
      this.waitValue = 0;
    }
  }

  private updateReturn(dtSeconds: number): void {
    if (this.pathPoints.length === 0) {
      this.phaseValue = 'patrol';
      return;
    }
    const target = this.pathPoints[this.nearestWaypoint()];
    if (!target) {
      this.phaseValue = 'patrol';
      return;
    }
    // 站桩守卫 speed=0 被引走后也必须能回岗（否则永远停在 return，不能背刺）。
    const speed = this.def.speed > 0 ? this.def.speed : this.chaseSpeed;
    if (this.advanceWalk(target, dtSeconds, speed)) {
      this.phaseValue = 'patrol';
      this.waypointValue = this.nearestWaypoint();
      this.waitValue = 0;
      this.lostMs = 0;
      this.searchValue = 0;
      this.alertValue = 0;
    }
  }
}
