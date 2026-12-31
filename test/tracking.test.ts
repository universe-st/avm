import { describe, expect, it } from 'vitest';
import {
  canBackstabTracked,
  enemySeesPlayerAt,
  followPointCandidates,
  isBehindTarget,
  isTrackableEnemy,
  isWithinBackstabReach,
  TrackingPlanner,
  TRACK_ACTIVATE_TILES,
  TRACK_FOLLOW_DISTANCES_TILES,
  TRACK_FOLLOW_OFFSETS_DEG,
  TRACK_FOLLOW_TILES,
  TRACK_SPEED,
  type TrackContext,
  type TrackEnemyView,
} from '../src/map/core/tracking';
import { BACKSTAB_RANGE_TILES, gradeAmbush } from '../src/map/core/ambush';
import { PatrolUnit } from '../src/map/core/patrol';
import { canStandAt, tileCenter } from '../src/map/core/room';
import { trackingActionLabel, trackingActionVisible, TRACK_ACTION_KEY, TRACK_ACTION_WIDTH } from '../src/ui/tracking-action';
import type { FootBox, MapPoint, PatrolDef, RoomDef } from '../src/map/types';

const TILE = 96;
const FOOT: FootBox = { width: 66, height: 24, padding: 6 };

function makeRoom(rows: readonly string[]): RoomDef {
  const width = Math.max(...rows.map((row) => row.length));
  return {
    id: 'test-room',
    chapter: 'ch01',
    title: '测试房间',
    size: [width, rows.length],
    tileSize: TILE,
    origin: { x: 0, y: 0 },
    ascii: rows.map((row) => row.padEnd(width, '#')),
    spawn: { at: [1, 1], facing: 'down' },
    interactables: [],
  };
}

function openRoom(cols = 16, rows = 9): RoomDef {
  return makeRoom(Array.from({ length: rows }, () => '.'.repeat(cols)));
}

function enemyAt(
  room: RoomDef,
  id: string,
  col: number,
  row: number,
  facingRad: number,
  extra: Partial<TrackEnemyView> = {},
): TrackEnemyView {
  return {
    id,
    position: tileCenter(room, col, row),
    facingRad,
    phase: 'patrol',
    alert: 0,
    fovDeg: 120,
    rangeTiles: 6,
    ...extra,
  };
}

function ctxOf(room: RoomDef, player: MapPoint, playerHidden = false): TrackContext {
  return { room, foot: FOOT, player, tileSize: room.tileSize, playerHidden };
}

function distTiles(a: MapPoint, b: MapPoint, tile = TILE): number {
  return Math.hypot(a.x - b.x, a.y - b.y) / tile;
}

describe('跟踪（邮件 uid=292）：常量与可跟踪目标', () => {
  it('常量与背刺口径一致：激活 3–4 格、跟随 1.0 格、所有候选都在背后 120° 且 ≤ 1.2 格', () => {
    expect(TRACK_ACTIVATE_TILES).toBeGreaterThanOrEqual(3);
    expect(TRACK_ACTIVATE_TILES).toBeLessThanOrEqual(4);
    expect(TRACK_FOLLOW_TILES).toBeGreaterThanOrEqual(0.9);
    expect(TRACK_FOLLOW_TILES).toBeLessThanOrEqual(1.1);
    expect(TRACK_FOLLOW_TILES).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES);
    expect(TRACK_SPEED).toBe(250);
    expect(Math.max(...TRACK_FOLLOW_DISTANCES_TILES)).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES);
    expect(Math.max(...TRACK_FOLLOW_OFFSETS_DEG.map(Math.abs))).toBeLessThan(60);

    const room = openRoom();
    const target = enemyAt(room, 'e1', 8, 4, 0);
    const candidates = followPointCandidates(target, TILE);
    expect(candidates[0]).toEqual({ x: tileCenter(room, 7, 4).x, y: tileCenter(room, 7, 4).y });
    for (const point of candidates) {
      expect(distTiles(point, target.position)).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES + 1e-9);
      expect(gradeAmbush({
        enemy: target.position,
        enemyFacingRad: target.facingRad,
        player: point,
        alert: 0,
        phase: 'patrol',
        tileSize: TILE,
      })).toBe('back');
      expect(isWithinBackstabReach(target, point, TILE)).toBe(true);
    }
  });

  it('只有存活、当前可背刺的普通敌人才可跟踪（与 canBackstab 的 phase/alert 门槛同源）', () => {
    const room = openRoom();
    const base = enemyAt(room, 'e1', 8, 4, 0);
    expect(isTrackableEnemy({ ...base, phase: 'patrol' })).toBe(true);
    // return 不满足 canBackstab（不可背刺）：跟到背后按攻击会落进普通战斗，所以不提供跟踪
    expect(isTrackableEnemy({ ...base, phase: 'return' })).toBe(false);
    expect(isTrackableEnemy({ ...base, phase: 'suspicious', alert: 0.4 })).toBe(true);
    expect(isTrackableEnemy({ ...base, phase: 'suspicious', alert: 0.6 })).toBe(false);
    expect(isTrackableEnemy({ ...base, phase: 'chase' })).toBe(false);
    expect(isTrackableEnemy({ ...base, phase: 'search' })).toBe(false);
    expect(isTrackableEnemy({ ...base, phase: 'patrol', caught: true })).toBe(false);
  });

  it('跟踪中按攻击键的闸门 canBackstabTracked：只有到达 1.2 格背后且可背刺状态才出背刺', () => {
    const room = openRoom(18, 9);
    const target = enemyAt(room, 'e1', 10, 4, 0);
    const behind = tileCenter(room, 9, 4);
    expect(canBackstabTracked(target, behind, TILE)).toBe(true);
    // 还在走近（>1.2 格）：不出手、不进战斗，继续跟随
    expect(canBackstabTracked(target, tileCenter(room, 8, 4), TILE)).toBe(false);
    // 不在背后扇区：不出背刺
    expect(canBackstabTracked(target, tileCenter(room, 11, 4), TILE)).toBe(false);
    expect(canBackstabTracked(target, { x: target.position.x, y: target.position.y + TILE }, TILE)).toBe(false);
    // 目标已不满足背刺状态（警觉 ≥0.6 / 追击 / 归位）
    expect(canBackstabTracked({ ...target, alert: 0.6 }, behind, TILE)).toBe(false);
    expect(canBackstabTracked({ ...target, phase: 'chase' }, behind, TILE)).toBe(false);
    expect(canBackstabTracked({ ...target, phase: 'return' }, behind, TILE)).toBe(false);
    expect(canBackstabTracked({ ...target, phase: 'suspicious', alert: 0.5 }, behind, TILE)).toBe(true);
  });

  it('触发条件：背后 + 4 格内 + 视线可达 + 路径可达 + 可跟踪目标', () => {
    const room = openRoom(18, 9);
    const planner = new TrackingPlanner();
    const target = enemyAt(room, 'e1', 10, 4, 0); // 朝右，背后 = 左侧
    const behind = tileCenter(room, 6, 4); // 4.0 格
    const choice = planner.findTarget([target], ctxOf(room, behind));
    expect(choice).not.toBeNull();
    expect(choice?.enemy.id).toBe('e1');
    expect(choice?.plan.followPoint).toEqual(tileCenter(room, 9, 4));
    expect(choice?.plan.path?.length).toBeGreaterThan(0);

    // 超过 4 格：不显示
    expect(planner.findTarget([target], ctxOf(room, tileCenter(room, 5, 4)))).toBeNull();
    // 侧面 / 正面：不显示
    expect(planner.findTarget([target], ctxOf(room, { x: target.position.x, y: target.position.y + 2 * TILE }))).toBeNull();
    expect(planner.findTarget([target], ctxOf(room, tileCenter(room, 14, 4)))).toBeNull();
    // 目标处于追击/警戒 ≥0.6/被抓：不显示
    expect(planner.findTarget([{ ...target, phase: 'chase' }], ctxOf(room, behind))).toBeNull();
    expect(planner.findTarget([{ ...target, phase: 'suspicious', alert: 0.7 }], ctxOf(room, behind))).toBeNull();
    expect(planner.findTarget([{ ...target, caught: true }], ctxOf(room, behind))).toBeNull();
  });

  it('两只都可跟踪时选最近的一只（距离相同按 id 稳定）', () => {
    const room = openRoom(20, 9);
    const planner = new TrackingPlanner();
    const far = enemyAt(room, 'a', 12, 2, 0);
    const near = enemyAt(room, 'b', 8, 6, Math.PI / 2); // 朝下，背后 = 上方
    const player = tileCenter(room, 8, 4); // 在 b 正上方 2 格、也在 a 左后方 4 格
    const choice = planner.findTarget([far, near], ctxOf(room, player));
    expect(choice?.enemy.id).toBe('b');
  });
});

describe('跟踪（邮件 uid=292）：视线/视野与目标转身', () => {
  it('转身后「是否在视野内」沿用原有 视野锥 + 射程 + 视线遮挡 + 藏身口径', () => {
    const room = openRoom(16, 9);
    const target = enemyAt(room, 'e1', 8, 4, 0);
    const behind = tileCenter(room, 7, 4); // 正后方 1 格

    // 目标原地转身 180°：玩家正在它正面 1 格 → 立即入视野
    expect(isBehindTarget(target, behind, TILE)).toBe(true);
    const turned = { ...target, facingRad: Math.PI };
    expect(isBehindTarget(turned, behind, TILE)).toBe(false);
    expect(enemySeesPlayerAt(turned, behind, room, TILE, false)).toBe(true);
    // 玩家处于藏身/伪装/保护态：不被发现（仍按原口径）
    expect(enemySeesPlayerAt(turned, behind, room, TILE, true)).toBe(false);

    // 转 90°（朝下）：玩家在左侧 → 既不在背后也不在 120° 视野锥内 → 只丢失跟踪，不发现
    const quarter = { ...target, facingRad: Math.PI / 2 };
    expect(isBehindTarget(quarter, behind, TILE)).toBe(false);
    expect(enemySeesPlayerAt(quarter, behind, room, TILE, false)).toBe(false);

    // 背对玩家：不在视野内
    expect(enemySeesPlayerAt(target, behind, room, TILE, false)).toBe(false);

    // 正面但超出射程：不发现
    const far = tileCenter(room, 1, 4);
    expect(enemySeesPlayerAt(turned, far, room, TILE, false)).toBe(false);

    // 正面近距离但中间隔墙：不发现（LOS 遮挡）
    const blockedRows = Array.from({ length: 9 }, () => '.'.repeat(16));
    blockedRows[4] = `${'.'.repeat(7)}#${'.'.repeat(8)}`;
    const blocked = makeRoom(blockedRows);
    const blockedTarget = enemyAt(blocked, 'e1', 8, 4, Math.PI);
    expect(enemySeesPlayerAt(blockedTarget, tileCenter(blocked, 6, 4), blocked, TILE, false)).toBe(false);
  });
});

describe('跟踪（邮件 uid=292）：跟随点、绕障与路径', () => {
  it('正后方被障碍挡住时在背后扇区内退让到可站落点（仍在 1.2 格可偷袭距离内）', () => {
    const rows = Array.from({ length: 9 }, () => '.'.repeat(16));
    rows[4] = `${'.'.repeat(7)}o${'.'.repeat(8)}`; // [7,4] 挡路但不挡视线
    const room = makeRoom(rows);
    const planner = new TrackingPlanner();
    const target = enemyAt(room, 'e1', 8, 4, 0);
    const player = tileCenter(room, 4, 4);
    expect(canStandAt(room, tileCenter(room, 7, 4), FOOT)).toBe(false);

    const plan = planner.planFollow(target, ctxOf(room, player));
    expect(plan).not.toBeNull();
    expect(plan!.followPoint).not.toEqual(tileCenter(room, 7, 4));
    expect(canStandAt(room, plan!.followPoint, FOOT)).toBe(true);
    expect(isWithinBackstabReach(target, plan!.followPoint, TILE)).toBe(true);
    expect(distTiles(plan!.followPoint, target.position)).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES + 1e-9);
  });

  it('目标被障碍挡住但视线可达时：BFS 绕路，不穿墙、不踩障碍，最终走到可偷袭位置', () => {
    const rows = Array.from({ length: 11 }, () => '.'.repeat(16));
    // 第 7 列 rows 3..7 是一道 'o' 障碍（挡路不挡视线），上下留通道
    for (let row = 3; row <= 7; row += 1) {
      rows[row] = `${'.'.repeat(7)}o${'.'.repeat(8)}`;
    }
    const room = makeRoom(rows);
    const planner = new TrackingPlanner();
    let target = enemyAt(room, 'e1', 9, 5, 0);
    let player = tileCenter(room, 5, 5);

    const choice = planner.findTarget([target], ctxOf(room, player));
    expect(choice).not.toBeNull();
    // 直线 3 格；绕路 > 3 步
    expect((choice!.plan.path?.length ?? 0) - 1).toBeGreaterThan(3);

    let arrived = false;
    for (let frame = 0; frame < 900; frame += 1) {
      const ctx = ctxOf(room, player);
      const plan = planner.planFollow(target, ctx);
      expect(plan).not.toBeNull();
      const step = planner.step(plan!, target, ctx, 16);
      const moved = distTiles(player, step.next) * TILE;
      expect(moved).toBeLessThanOrEqual((TRACK_SPEED * 16) / 1000 + 1e-6);
      expect(canStandAt(room, step.next, FOOT)).toBe(true);
      player = step.next;
      if (step.arrived) {
        arrived = true;
        break;
      }
    }
    expect(arrived).toBe(true);
    expect(isBehindTarget(target, player, TILE)).toBe(true);
    expect(distTiles(player, target.position)).toBeGreaterThanOrEqual(0.9);
    expect(distTiles(player, target.position)).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES);
  });

  it('玩家被障碍完全围住（路径不可达）时不给可跟踪目标', () => {
    const rows = Array.from({ length: 9 }, () => '.'.repeat(16));
    // 玩家在 (3,4)，四面被 'o' 围住（'o' 挡路但不挡视线）
    rows[3] = `...o............`;
    rows[4] = `..o.o...........`;
    rows[5] = `...o............`;
    const room = makeRoom(rows);
    const planner = new TrackingPlanner();
    const target = enemyAt(room, 'e1', 8, 4, 0);
    const player = tileCenter(room, 3, 4); // LOS 穿过 'o'（不挡视线），但走不出去
    expect(planner.planFollow(target, ctxOf(room, player))).toBeNull();
    expect(planner.findTarget([target], ctxOf(room, player))).toBeNull();
  });

  it('多帧模拟：目标边巡逻边走，玩家按正常步速自动跟随并保持 0.9–1.2 格；停下后停在约 1.0 格身后', () => {
    const room = openRoom(30, 11);
    const planner = new TrackingPlanner();
    let target = enemyAt(room, 'e1', 10, 5, 0); // 朝右，往右走
    let player = tileCenter(room, 7, 5); // 3 格后方
    const speed = 100; // 巡逻速度（地图里 80–110）
    let maxFrameMove = 0;
    let following = 0;

    for (let frame = 0; frame < 240; frame += 1) {
      // 目标匀速向右巡逻（不拐弯）
      target = { ...target, position: { x: target.position.x + (speed * 16) / 1000, y: target.position.y } };
      const ctx = ctxOf(room, player);
      const plan = planner.planFollow(target, ctx);
      expect(plan).not.toBeNull();
      const step = planner.step(plan!, target, ctx, 16);
      const moved = Math.hypot(step.next.x - player.x, step.next.y - player.y);
      maxFrameMove = Math.max(maxFrameMove, moved);
      player = step.next;
      if (frame > 120) {
        expect(distTiles(player, target.position)).toBeLessThanOrEqual(1.05);
        expect(isBehindTarget(target, player, TILE)).toBe(true);
        expect(distTiles(player, target.position)).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES);
        following += 1;
      }
    }
    expect(following).toBeGreaterThan(100);
    // 每帧位移 ≤ 250px/s * 16ms（不瞬移）
    expect(maxFrameMove).toBeLessThanOrEqual((TRACK_SPEED * 16) / 1000 + 1e-6);
    // 一直跟着，没有掉队超过 1.2 格
    expect(distTiles(player, target.position)).toBeGreaterThanOrEqual(0.9);
    expect(distTiles(player, target.position)).toBeLessThanOrEqual(1.2);

    // 目标停下：玩家继续收敛到约 1.0 格正后方并原地站定
    for (let frame = 0; frame < 60; frame += 1) {
      const ctx = ctxOf(room, player);
      const plan = planner.planFollow(target, ctx);
      const step = planner.step(plan!, target, ctx, 16);
      player = step.next;
    }
    const rest = planner.step(planner.planFollow(target, ctxOf(room, player))!, target, ctxOf(room, player), 16);
    expect(rest.arrived).toBe(true);
    expect(rest.moved).toBe(0);
    expect(distTiles(player, target.position)).toBeCloseTo(TRACK_FOLLOW_TILES, 2);
    expect(isBehindTarget(target, player, TILE)).toBe(true);
  });

  it('目标原地扫视（慢速转向）：玩家跟着后方落点小幅绕行，不会被判离背后', () => {
    const room = openRoom(20, 11);
    const planner = new TrackingPlanner();
    const center = tileCenter(room, 10, 5);
    let player = tileCenter(room, 9, 5);
    let base = 0;
    for (let frame = 0; frame < 180; frame += 1) {
      const t = (frame * 16) / 1000;
      const facing = base + Math.sin(t * 2.2) * ((60 * Math.PI) / 180);
      const target = enemyAt(room, 'e1', 10, 5, facing, { position: center });
      const ctx = ctxOf(room, player);
      const plan = planner.planFollow(target, ctx);
      expect(plan).not.toBeNull();
      expect(isBehindTarget(target, player, TILE)).toBe(true);
      const step = planner.step(plan!, target, ctx, 16);
      player = step.next;
    }
    expect(distTiles(player, center)).toBeLessThanOrEqual(BACKSTAB_RANGE_TILES);
  });
});

describe('跟踪（邮件 uid=292）：巡逻单元立即进入感叹号状态', () => {
  const def: PatrolDef = {
    id: 't1',
    kind: 'phantom',
    path: [[2, 2], [8, 2]],
    speed: 100,
    pauseMs: 500,
    scanDeg: 60,
    vision: { fovDeg: 120, rangeTiles: 5 },
  };

  it('discoverPlayer 立刻置为 chase + alert=1（与连续看见累积到 CHASE_AT 的终态一致），不直接抓人', () => {
    const room = openRoom(12, 6);
    const unit = new PatrolUnit(room, def);
    expect(unit.phase).toBe('patrol');
    expect(unit.alert).toBe(0);
    unit.discoverPlayer({ x: 300, y: 400 });
    expect(unit.phase).toBe('chase');
    expect(unit.alert).toBe(1);
    expect(unit.caught).toBe(false);
    // 同一帧再 update（玩家在视野里）仍保持 chase；不会直接 caught（还需原有近身 300ms 判定）
    unit.update({ player: { x: 300, y: 400 }, playerVisible: true, playerPosture: 1, dtMs: 16 });
    expect(unit.phase).toBe('chase');
    expect(unit.caught).toBe(false);
  });

  it('provoke 与 discoverPlayer 行为一致（喊话/直接发现同一终态）', () => {
    const room = openRoom(12, 6);
    const a = new PatrolUnit(room, def);
    const b = new PatrolUnit(room, def);
    a.provoke({ x: 300, y: 400 });
    b.discoverPlayer({ x: 300, y: 400 });
    expect(a.phase).toBe(b.phase);
    expect(a.alert).toBe(b.alert);
    expect(a.facingRad).toBeCloseTo(b.facingRad, 6);
  });
});

describe('跟踪（邮件 uid=292）：HUD 键文案/显隐（唯一真值）', () => {
  it('跟踪中始终显示「取消跟踪」，未跟踪时只在有可跟踪目标时显示「跟踪」', () => {
    expect(trackingActionVisible(true, false)).toBe(true);
    expect(trackingActionVisible(true, true)).toBe(true);
    expect(trackingActionVisible(false, true)).toBe(true);
    expect(trackingActionVisible(false, false)).toBe(false);
    expect(trackingActionLabel(false, true)).toBe('跟踪');
    expect(trackingActionLabel(true, true)).toBe('取消跟踪');
    expect(trackingActionLabel(false, false)).toBe(`[${TRACK_ACTION_KEY}] 跟踪`);
    expect(trackingActionLabel(true, false)).toBe(`[${TRACK_ACTION_KEY}] 取消跟踪`);
    expect(TRACK_ACTION_KEY).toBe('T');
    expect(TRACK_ACTION_WIDTH).toBeGreaterThanOrEqual(200);
  });
});
