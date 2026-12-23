import type { FootBox, MapPoint, PatrolDef, RoomDef } from '../types';
import { ENEMY_FOOT } from '../player-foot';
import { blockerAtPoint, tileCenter, worldToTile } from './room';
import {
  enemyWaypoint,
  nextEnemyWalkTile,
  slideAroundFootBlockers,
} from './enemy-motion';
import { angleOf, normalizeAngle } from './vision';

/**
 * 重映射影的走位（纯逻辑，无 Phaser）。
 *
 * `PLAN-CINING-PALACE.md` §3 西线：「若已清除掌花太监但花门未开，伪装结束后，
 * 落花砖旁的漏窗会再次映出他走过的最后几步。主动「重映」即可反复练这段绕背。
 * 窗影沿原路走……它只重现动作，不产生新敌人、经验或掉落。」
 *
 * 所以映影**不是** `PatrolUnit`：它不会警戒、不会转追击、没有 `?`/`!`，
 * 只是沿原 `PatrolDef.path` 走完一圈。能不能背刺仍由 `resolveEngagement()` 判
 * （映影对外报 `phase:'patrol'`、`alert:0`）。
 */
export class CiningEchoWalker {
  private room: RoomDef;
  private readonly def: PatrolDef;
  private readonly foot: FootBox;
  private points: readonly MapPoint[];
  private readonly speedScale: number;
  private positionValue: MapPoint;
  private facingValue = 0;
  private waypointValue = 0;
  private pauseValue = 0;
  private scanClock = 0;
  private scanBaseFacing = 0;
  private arrivals = 0;
  private finishedValue = false;

  constructor(
    room: RoomDef,
    def: PatrolDef,
    options?: { readonly speedScale?: number; readonly foot?: FootBox },
  ) {
    this.room = room;
    this.def = def;
    this.foot = options?.foot ?? ENEMY_FOOT;
    this.points = def.path.map(([col, row]) => tileCenter(room, col, row));
    this.points = this.points.map((point) => enemyWaypoint(room, point, this.foot));
    this.speedScale = Math.max(0.1, options?.speedScale ?? 1);
    const first = this.points[0] ?? { x: room.origin.x, y: room.origin.y };
    this.positionValue = first;
    this.waypointValue = this.points.length > 1 ? 1 : 0;
    const next = this.points[this.waypointValue] ?? first;
    this.facingValue = this.points.length > 1
      ? angleOf(next.x - first.x, next.y - first.y)
      : 0;
    this.scanBaseFacing = this.facingValue;
    if (this.points.length <= 1) this.pauseValue = Math.max(0, def.pauseMs);
  }

  get position(): MapPoint {
    return this.positionValue;
  }

  get facingRad(): number {
    return this.facingValue;
  }

  /** 对外只报巡逻态：映影不会起疑、不会追人。 */
  readonly phase = 'patrol' as const;
  readonly alert = 0;

  get finished(): boolean {
    return this.finishedValue;
  }

  /** 已经走完的段数（0..path.length）；调试/验收用。 */
  get legs(): number {
    return this.arrivals;
  }

  /**
   * 动态换房（开门/升桥只改 ascii）：只换 room 引用并按新房间重算路径点，
   * 当前位置 / 朝向 / 路点索引 / 停顿计时 / 已走段数 / finished 全部保留——映影不重走、不冻结。
   */
  rebindRoom(room: RoomDef): void {
    if (room === this.room) return;
    this.room = room;
    this.points = this.def.path.map(([col, row]) => tileCenter(room, col, row));
    this.points = this.points.map((point) => enemyWaypoint(room, point, this.foot));
  }

  reset(): void {
    const first = this.points[0] ?? { x: this.room.origin.x, y: this.room.origin.y };
    this.positionValue = first;
    this.waypointValue = this.points.length > 1 ? 1 : 0;
    this.arrivals = 0;
    this.pauseValue = this.points.length <= 1 ? Math.max(0, this.def.pauseMs) : 0;
    this.scanClock = 0;
    this.finishedValue = false;
    const next = this.points[this.waypointValue] ?? first;
    this.facingValue = this.points.length > 1
      ? angleOf(next.x - first.x, next.y - first.y)
      : 0;
    this.scanBaseFacing = this.facingValue;
  }

  update(dtMs: number): void {
    if (this.finishedValue) return;
    const dt = Math.min(100, Math.max(0, Number.isFinite(dtMs) ? dtMs : 0)) / 1000;
    if (dt <= 0) return;

    if (this.pauseValue > 0) {
      this.pauseValue = Math.max(0, this.pauseValue - dt * 1000);
      this.scanAtStop(dt);
      if (this.pauseValue > 0) return;
      if (this.arrivals >= this.points.length) {
        this.finishedValue = true;
        return;
      }
      this.waypointValue = this.points.length > 1
        ? (this.waypointValue + 1) % this.points.length
        : 0;
      this.scanClock = 0;
      return;
    }

    const target = this.points[this.waypointValue];
    if (!target) {
      this.finishedValue = true;
      return;
    }
    const dx = target.x - this.positionValue.x;
    const dy = target.y - this.positionValue.y;
    const remaining = Math.hypot(dx, dy);
    const step = Math.max(0, this.def.speed) * this.speedScale * dt;
    if (remaining <= step + 1e-6 || remaining <= 0.0001) {
      this.positionValue = target;
      if (remaining > 0.0001) this.facingValue = angleOf(dx, dy);
      this.arrivals += 1;
      this.pauseValue = Math.max(0, this.def.pauseMs);
      this.scanClock = 0;
      this.scanBaseFacing = this.facingValue;
      if (this.pauseValue <= 0) {
        // pauseMs=0 的多路点：到达当帧就转向下一个路点，否则下一帧仍盯回当前路点，
        // 每帧累加 arrivals，几帧后就在半路误判 finished（与 PatrolUnit 同一坑）。
        this.waypointValue = this.points.length > 1
          ? (this.waypointValue + 1) % this.points.length
          : 0;
        if (this.arrivals >= this.points.length) {
          this.finishedValue = true;
        }
      }
      return;
    }
    const desired = {
      x: this.positionValue.x + (dx / remaining) * step,
      y: this.positionValue.y + (dy / remaining) * step,
    };
    if (blockerAtPoint(this.room, desired, this.foot) === null) {
      this.positionValue = desired;
      this.facingValue = angleOf(dx, dy);
      return;
    }
    // 直线下一步会压进 footBlockers（半桥两侧石栏）：按「放得下脚盒的可行格」做 BFS，
    // 先朝下一格中心走（沿桥面安全带过桥/绕开行 42/44 栏杆带），再回到原路点。
    // 没有 footBlockers 的地图不会进入这个分支，原走位逐像素不变。
    const fromTile = worldToTile(this.room, this.positionValue);
    const goalTile = worldToTile(this.room, target);
    if (fromTile && goalTile) {
      const nextTile = nextEnemyWalkTile(this.room, fromTile, goalTile, this.foot);
      if (nextTile) {
        const waypoint = tileCenter(this.room, nextTile.col, nextTile.row);
        const wx = waypoint.x - this.positionValue.x;
        const wy = waypoint.y - this.positionValue.y;
        const toWaypoint = Math.hypot(wx, wy);
        if (toWaypoint > 0.0001) {
          const routeStep = Math.min(step, toWaypoint);
          const next = {
            x: this.positionValue.x + (wx / toWaypoint) * routeStep,
            y: this.positionValue.y + (wy / toWaypoint) * routeStep,
          };
          const allowed = slideAroundFootBlockers(this.room, this.positionValue, next, this.foot);
          if (allowed.x !== this.positionValue.x || allowed.y !== this.positionValue.y) {
            const movedX = allowed.x - this.positionValue.x;
            const movedY = allowed.y - this.positionValue.y;
            this.positionValue = allowed;
            this.facingValue = angleOf(movedX, movedY);
            return;
          }
        }
      }
    }
    const slid = slideAroundFootBlockers(this.room, this.positionValue, desired, this.foot);
    if (slid.x !== this.positionValue.x || slid.y !== this.positionValue.y) {
      const movedX = slid.x - this.positionValue.x;
      const movedY = slid.y - this.positionValue.y;
      this.positionValue = slid;
      this.facingValue = angleOf(movedX, movedY);
    }
  }

  private scanAtStop(dt: number): void {
    const scanHalf = (Math.max(0, Math.min(180, this.def.scanDeg)) * Math.PI) / 360;
    if (scanHalf <= 0) return;
    this.scanClock += dt;
    this.facingValue = normalizeAngle(
      this.scanBaseFacing + Math.sin(this.scanClock * 2.2) * scanHalf,
    );
  }
}
