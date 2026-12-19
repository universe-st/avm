import { describe, expect, it } from 'vitest';
import type { MapPoint, PatrolDef, RoomDef } from '../src/map/types';
import { PatrolUnit } from '../src/map/core/patrol';
import { CiningEchoWalker } from '../src/map/core/cining-enemy-echo';
import {
  CINING_FLOWER_ID,
  CINING_KEY_ID,
  ciningSpecFor,
  ciningSpecsFrom,
  type CiningEnemySpec,
} from '../src/map/core/cining-enemy-roles';
import {
  ciningLiveIdsAfterReconcile,
  planCiningRoomReconcile,
} from '../src/map/core/cining-enemy-reconcile';
import { tileCenter } from '../src/map/core/room';
import { CINING_ROOM, ciningPatrol, ciningRoom } from '../src/map/rooms/ch01-cining';
import { newCiningState } from '../src/app/cining-state';

/**
 * P1 复核整改的行为单测：动态换房（开门/升桥）不重建巡逻、追兵保持追击；
 * 映影换房保留进度不孤儿；阵容归约正确维护「存活 / 清除」集合。
 */

function advance(unit: PatrolUnit, player: MapPoint, ms: number, visible = true, dt = 16): void {
  let elapsed = 0;
  while (elapsed < ms) {
    const step = Math.min(dt, ms - elapsed);
    unit.update({ player, playerVisible: visible, playerPosture: 1, dtMs: step });
    elapsed += step;
  }
}

const fullOpen = () => ciningRoom({
  ...newCiningState(),
  westDoor: true,
  eastDoor: true,
  westBridge: true,
  eastBridge: true,
  lions: [1, 2, 3, 0],
});

describe('PatrolUnit.rebindRoom —— 换房只换 room 引用，保留位置/阶段/警觉/朝向', () => {
  it('真实地图开门：guard.west 追击中 rebind → 仍是同一场追击、继续朝目标移动', () => {
    const closed = ciningRoom(newCiningState());
    const open = ciningRoom({ ...newCiningState(), westDoor: true, westBridge: true });
    const def = ciningPatrol('guard.west');
    const unit = new PatrolUnit(closed, def);
    const start = unit.position;
    const target = tileCenter(closed, 12, 48);
    unit.provoke(target);
    advance(unit, target, 352, true);

    const before = unit.snapshot;
    expect(before.phase).toBe('chase');
    expect(before.alert).toBe(1);
    expect(before.position.x).toBeLessThan(start.x - 20); // 已离开锚点、正在逼近
    expect(before.facingRad).toBeCloseTo(Math.PI, 2); // 朝西
    expect(before.lostMs).toBe(0);

    unit.rebindRoom(open);

    const after = unit.snapshot;
    expect(after.phase).toBe('chase');
    expect(after.alert).toBe(1);
    expect(after.position).toEqual(before.position); // 不回到 path[0]
    expect(after.facingRad).toBe(before.facingRad);
    expect(after.waypoint).toBe(before.waypoint);
    expect(after.waitMs).toBe(before.waitMs);
    expect(after.lostMs).toBe(before.lostMs);
    expect(after.searchMs).toBe(before.searchMs);
    expect(after.caught).toBe(false);

    advance(unit, target, 300, true);
    expect(unit.phase).toBe('chase');
    expect(unit.alert).toBe(1);
    expect(unit.position.x).toBeLessThan(before.position.x - 20); // 换房后继续追
  });

  it('rebind 后碰撞/寻路读新房间：闭门被挡住的追兵，开门后可穿过门格', () => {
    const mk = (open: boolean): RoomDef => ({
      id: 'door-room',
      chapter: 'test',
      title: '门测试',
      size: [8, 5],
      tileSize: 96,
      origin: { x: 0, y: 0 },
      ascii: [
        '########',
        '#......#',
        open ? '#......#' : '#..#...#',
        '#......#',
        '########',
      ],
      spawn: { at: [1, 1], facing: 'right' },
      interactables: [],
    });
    const def: PatrolDef = {
      id: 'door-guard',
      kind: 'guard',
      path: [[1, 2]],
      speed: 0,
      pauseMs: 0,
      scanDeg: 0,
      vision: { fovDeg: 100, rangeTiles: 6 },
    };
    const closed = mk(false);
    const open = mk(true);
    const unit = new PatrolUnit(closed, def);
    const target = tileCenter(closed, 6, 2);
    unit.provoke(target);
    advance(unit, target, 1200, true);

    // 墙格 (3,2) 挡路：停在它左边界之前（x≈288），不穿墙。
    expect(unit.phase).toBe('chase');
    expect(unit.position.x).toBeGreaterThan(270);
    expect(unit.position.x).toBeLessThan(288.5);
    expect(unit.facingRad).toBeCloseTo(0, 2);

    unit.rebindRoom(open);
    expect(unit.position.x).toBeLessThan(288.5); // 位置不跳
    advance(unit, target, 720, true);
    expect(unit.phase).toBe('chase');
    expect(unit.position.x).toBeGreaterThan(400); // 已穿过原来那扇门
  });

  it('追击 → 丢失计时的中间态跨 rebind 保留（lostMs 接着累加到 search，不归零）', () => {
    const closed = ciningRoom(newCiningState());
    const open = ciningRoom({ ...newCiningState(), eastDoor: true });
    const unit = new PatrolUnit(closed, ciningPatrol('guard.west'));
    // 目标放远（(5,48)）：这段时间里追不到 40px 内（否则会触发 caught 冻结计时）。
    const target = tileCenter(closed, 5, 48);
    unit.provoke(target);
    advance(unit, target, 640, false); // 看不见了：lostMs 累加 ~640ms
    const before = unit.snapshot;
    expect(before.phase).toBe('chase');
    expect(before.lostMs).toBeGreaterThan(600);
    expect(before.lostMs).toBeLessThan(700);

    unit.rebindRoom(open);
    expect(unit.snapshot.lostMs).toBe(before.lostMs);
    expect(unit.phase).toBe('chase');

    advance(unit, target, 1000, false);
    expect(unit.phase).toBe('search'); // 1.5s 阈值接着算（没有因换房清零）
    // 约在第二次 advance 的 860ms 处进入 search，剩下 ~140ms 开始累计 searchMs
    expect(unit.snapshot.searchMs).toBeGreaterThan(0);
    expect(unit.snapshot.searchMs).toBeLessThan(300);
  });

  it('rebindRoom 传入同一个 room 引用是空操作；追踪状态原样', () => {
    const room = ciningRoom(newCiningState());
    const unit = new PatrolUnit(room, ciningPatrol('flower'));
    advance(unit, tileCenter(room, 8, 51), 500, false);
    const before = unit.snapshot;
    unit.rebindRoom(room);
    expect(unit.snapshot).toEqual(before);
  });

  it('依据：真实地图关门态 vs 全开态，9 条巡逻的路径格中心逐点相同（换房只改 ascii 通行格）', () => {
    const closed = CINING_ROOM;
    const open = fullOpen();
    const patrols = closed.patrols ?? [];
    expect(patrols.length).toBe(9);
    for (const def of patrols) {
      for (const [col, row] of def.path) {
        expect(tileCenter(open, col, row)).toEqual(tileCenter(closed, col, row));
      }
    }
  });
});

describe('CiningEchoWalker.rebindRoom —— 映影换房不重走、不冻结、不孤儿', () => {
  it('走了一半换房：位置/朝向/进度保留，之后照常走完一圈', () => {
    const closed = ciningRoom(newCiningState());
    const open = ciningRoom({ ...newCiningState(), westDoor: true });
    const walker = new CiningEchoWalker(closed, ciningPatrol(CINING_FLOWER_ID));
    let elapsed = 0;
    while (elapsed < 4000) { walker.update(16); elapsed += 16; }
    const before = { pos: walker.position, facing: walker.facingRad, legs: walker.legs };
    expect(before.legs).toBeGreaterThanOrEqual(1);
    expect(walker.finished).toBe(false);

    walker.rebindRoom(open);
    expect(walker.position).toEqual(before.pos);
    expect(walker.facingRad).toBe(before.facing);
    expect(walker.legs).toBe(before.legs);
    expect(walker.finished).toBe(false);

    let rest = 0;
    while (rest < 30000 && !walker.finished) { walker.update(16); rest += 16; }
    expect(walker.finished).toBe(true);
    // 掌花太监原路 4 个路点：走满一圈（回到起点）结束
    expect(walker.legs).toBe(ciningPatrol(CINING_FLOWER_ID).path.length);
    expect(walker.position).toEqual(tileCenter(open, 8, 50));
  });

  it('rebindRoom 传同一个 room 引用是空操作', () => {
    const room = ciningRoom(newCiningState());
    const walker = new CiningEchoWalker(room, ciningPatrol(CINING_FLOWER_ID));
    walker.update(16);
    const before = { pos: walker.position, facing: walker.facingRad, legs: walker.legs };
    walker.rebindRoom(room);
    expect({ pos: walker.position, facing: walker.facingRad, legs: walker.legs }).toEqual(before);
  });
});

describe('planCiningRoomReconcile —— 换房阵容归约（存活 / 清除集合）', () => {
  const closed = ciningRoom(newCiningState());
  const specs = ciningSpecsFrom(CINING_ROOM.patrols);

  function liveOf(list: readonly CiningEnemySpec[]) {
    return list.map((spec) => ({
      spec,
      unit: new PatrolUnit(closed, spec.def),
      actorTag: `actor:${spec.id}`,
    }));
  }

  it('开门/升桥（巡逻定义不变）：9 只全部 keep —— 同一批单位与演员，零 rebuild/add/remove', () => {
    const live = liveOf(specs);
    const openSpecs = ciningSpecsFrom(fullOpen().patrols);
    const plan = planCiningRoomReconcile(live, openSpecs, [], new Set(['guard.west', 'south']));

    expect(plan.keep.map((k) => k.entry.spec.id)).toEqual(live.map((e) => e.spec.id));
    for (const item of plan.keep) {
      const original = live.find((e) => e.spec.id === item.entry.spec.id);
      expect(item.entry).toBe(original); // 同一个 entry → 同一个 unit + 同一个 actor
      expect(item.entry.unit).toBe(original?.unit);
      expect(item.entry.actorTag).toBe(`actor:${item.entry.spec.id}`);
    }
    expect(plan.rebuild).toEqual([]);
    expect(plan.remove).toEqual([]);
    expect(plan.add).toEqual([]);
    expect([...plan.provokedKeep].sort()).toEqual(['guard.west', 'south']);
    expect(ciningLiveIdsAfterReconcile(live, plan)).toEqual(live.map((e) => e.spec.id));
  });

  it('已清除的 id 不进 keep / add（不复活），并从 provoked 里放掉；其余 8 只原样保留', () => {
    const live = liveOf(specs);
    const plan = planCiningRoomReconcile(live, specs, [CINING_FLOWER_ID], new Set(['flower', 'guard.west']));
    expect(plan.keep.map((k) => k.spec.id)).not.toContain(CINING_FLOWER_ID);
    expect(plan.keep.length).toBe(8);
    expect(plan.remove).toEqual([CINING_FLOWER_ID]);
    expect(plan.add).toEqual([]);
    expect(plan.rebuild).toEqual([]);
    expect(plan.provokedKeep).toEqual(['guard.west']);
    const alive = ciningLiveIdsAfterReconcile(live, plan);
    expect(alive.length).toBe(8);
    expect(alive).not.toContain(CINING_FLOWER_ID);
    expect(alive).toContain(CINING_KEY_ID);
  });

  it('巡逻表变化：被移除→remove；新出现→add；定义变了→rebuild + add（重建）', () => {
    const live = liveOf(specs);
    const extra: CiningEnemySpec = ciningSpecFor({
      id: 'extra.patrol',
      kind: 'phantom',
      path: [[12, 61], [14, 61]],
      speed: 100,
      pauseMs: 500,
      scanDeg: 0,
      vision: { fovDeg: 100, rangeTiles: 4 },
    });
    const changedGuard: CiningEnemySpec = ciningSpecFor({
      ...ciningPatrol('guard.north'),
      vision: { fovDeg: 120, rangeTiles: 5 },
    });
    const nextSpecs = specs
      .filter((spec) => spec.id !== 'north.patrol')
      .map((spec) => (spec.id === 'guard.north' ? changedGuard : spec))
      .concat([extra]);
    const plan = planCiningRoomReconcile(
      live,
      nextSpecs,
      [CINING_FLOWER_ID],
      new Set(['flower', 'north.patrol', 'guard.north', 'south']),
    );
    expect([...plan.remove].sort()).toEqual(['flower', 'north.patrol'].sort());
    expect(plan.rebuild).toEqual(['guard.north']);
    const keepIds = plan.keep.map((k) => k.spec.id);
    expect(keepIds.length).toBe(6);
    expect(keepIds).not.toContain('guard.north');
    expect(keepIds).not.toContain('north.patrol');
    expect(keepIds).not.toContain(CINING_FLOWER_ID);
    const addIds = plan.add.map((s) => s.id).sort();
    expect(addIds).toEqual(['extra.patrol', 'guard.north']);
    expect(plan.add.every((s) => s.id !== CINING_FLOWER_ID)).toBe(true);
    // provoked：只保留仍被 keep 的 id（被移除/被清/被重建的都放掉）
    expect(plan.provokedKeep).toEqual(['south']);
    // 存活集合 = 6 kept + guard.north(重建) + extra.patrol = 8
    const alive = ciningLiveIdsAfterReconcile(live, plan);
    expect(alive.length).toBe(8);
    expect(alive).toContain('guard.north');
    expect(alive).toContain('extra.patrol');
    expect(alive).not.toContain('north.patrol');
    expect(alive).not.toContain(CINING_FLOWER_ID);
  });

  it('规格缓存只增不减时（更早清掉的 flower 不在新表里）也不复活：cleared 优先于 add', () => {
    const live = liveOf(specs);
    const nextWithoutFlower = specs.filter((s) => s.id !== CINING_FLOWER_ID);
    const plan = planCiningRoomReconcile(live, nextWithoutFlower, [CINING_FLOWER_ID], new Set());
    expect(plan.remove).toEqual([CINING_FLOWER_ID]);
    expect(plan.add).toEqual([]);
    expect(plan.keep.length).toBe(8);
    expect(ciningLiveIdsAfterReconcile(live, plan)).not.toContain(CINING_FLOWER_ID);
  });
});

describe('换房全流程模拟：开门不抹追兵、不复活已清怪、阵容 = 存活 − 清除', () => {
  it('真实单位：guard.west 追击中开门 → 留在 keep 且同一 unit 继续追；已清 flower 被移除不回来', () => {
    const closed = ciningRoom(newCiningState());
    const open = fullOpen();
    const specs = ciningSpecsFrom(CINING_ROOM.patrols);
    const live = specs.map((spec) => ({
      spec,
      unit: new PatrolUnit(closed, spec.def),
      actor: { id: spec.id, destroyed: false, destroy(): void { this.destroyed = true; } },
    }));
    const guard = live.find((e) => e.spec.id === 'guard.west');
    if (!guard) throw new Error('guard.west missing');
    const start = guard.unit.position;
    const target = tileCenter(closed, 12, 48);
    guard.unit.provoke(target);
    advance(guard.unit, target, 352, true);
    const chaseBefore = guard.unit.snapshot;
    expect(chaseBefore.phase).toBe('chase');

    const cleared = [CINING_FLOWER_ID];
    const provoked = new Set(['guard.west', 'flower']);
    const plan = planCiningRoomReconcile(live, ciningSpecsFrom(open.patrols), cleared, provoked);

    // 应用计划（等价于 CiningEnemies.reconcileLive 的纯逻辑面）：keep → rebind；remove/rebuild → 旧演员销毁
    const kept = plan.keep.map(({ entry, spec }) => {
      entry.unit.rebindRoom(open);
      return { spec, unit: entry.unit, actor: entry.actor };
    });
    const keptIds = new Set(kept.map((e) => e.spec.id));
    const destroyed: string[] = [];
    for (const entry of live) {
      if (keptIds.has(entry.spec.id)) continue;
      entry.actor.destroy();
      destroyed.push(entry.actor.id);
    }
    expect(destroyed).toEqual([CINING_FLOWER_ID]); // 只有被清的 flower 被销毁；没有整批重建
    expect(plan.add).toEqual([]);
    expect(plan.rebuild).toEqual([]);
    const aliveIds = kept.map((e) => e.spec.id);
    expect(aliveIds.length).toBe(8);
    expect(aliveIds).not.toContain(CINING_FLOWER_ID);
    // 是同一个 unit 对象（没被 new 过）
    expect(kept.find((e) => e.spec.id === 'guard.west')?.unit).toBe(guard.unit);
    // 追击状态完好，且开门后继续逼近
    expect(guard.unit.phase).toBe('chase');
    expect(guard.unit.alert).toBe(1);
    expect(guard.unit.position).toEqual(chaseBefore.position);
    expect(guard.unit.position.x).toBeLessThan(start.x);
    advance(guard.unit, target, 200, true);
    expect(guard.unit.phase).toBe('chase');
    expect(guard.unit.position.x).toBeLessThan(chaseBefore.position.x);
    // provoked 只留在场且保留原状态的 id
    expect(plan.provokedKeep).toEqual(['guard.west']);
  });
});
