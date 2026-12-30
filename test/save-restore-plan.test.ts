import { describe, expect, it } from 'vitest';
import { evaluateSaveAvailability } from '../src/app/save/save-availability';
import {
  flowSnapshotFromSave,
  planBgmRestore,
  resolvePlayerRestore,
  saveLoadRoute,
} from '../src/app/save/restore-plan';
import { createSaveData, type SaveDataV1 } from '../src/app/save/schema';
import { canStandAt, tileCenter, worldToTile } from '../src/map/core/room';
import { KITCHEN_PLAYER_FOOT, PLAYER_FOOT } from '../src/map/player-foot';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import type { RoomDef } from '../src/map/types';

function save(overrides: Partial<SaveDataV1> = {}): SaveDataV1 {
  return createSaveData({
    slot: 1,
    module: 'ch01Dorm',
    objective: '叫醒郑卿',
    bgmId: 'ch01Dorm',
    player: { x: 100, y: 200, facing: 'down' },
    dorm: { talkedZheng: false, phoneFound: false },
    now: 1_000,
    ...overrides,
  });
}

/** 找一个不可走格的中心（用来验证「坐标在屋里但站不住」）。 */
function blockedPoint(room: RoomDef): { x: number; y: number } | null {
  for (let row = 0; row < room.size[1]; row += 1) {
    for (let col = 0; col < room.size[0]; col += 1) {
      const char = room.ascii[row]?.[col];
      if (char === '#') {
        const center = tileCenter(room, col, row);
        return { x: center.x - room.origin.x, y: center.y - room.origin.y };
      }
    }
  }
  return null;
}

/** 合成测试房间：tileSize 96（≥ KITCHEN_PLAYER_FOOT 含 padding 横向宽 78），origin 非零。 */
function makeTestRoom(rows: readonly string[], spawnAt: readonly [number, number]): RoomDef {
  return {
    id: 'test-restore-room',
    chapter: 'ch01',
    title: '测试房间',
    size: [rows[0]?.length ?? 0, rows.length],
    tileSize: 96,
    origin: { x: 1000, y: 2000 },
    ascii: rows,
    spawn: { at: [spawnAt[0], spawnAt[1]], facing: 'down' },
    interactables: [],
  };
}

function openGrid(width: number, height: number): string[][] {
  return Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, c) => (r === 0 || c === 0 || r === height - 1 || c === width - 1 ? '#' : '.')),
  );
}

function gridToRoomRows(grid: string[][]): string[] {
  return grid.map((row) => row.join(''));
}

describe('读档落点 · 玩家位置/朝向', () => {
  it('合法坐标精确落地', () => {
    const spawn = tileCenter(CH01_DORM_ROOM, 16, 26);
    const plan = resolvePlayerRestore(CH01_DORM_ROOM, PLAYER_FOOT, {
      x: spawn.x - CH01_DORM_ROOM.origin.x,
      y: spawn.y - CH01_DORM_ROOM.origin.y,
      facing: 'upLeft',
    });
    expect(plan.exact).toBe(true);
    expect(plan.reason).toBe('exact');
    expect(plan.facing).toBe('upLeft');
    expect(plan.position.x).toBeCloseTo(spawn.x, 5);
    expect(plan.position.y).toBeCloseTo(spawn.y, 5);
  });

  it('房间局部坐标会加回 origin（换视口不漂移的根据）', () => {
    const center = tileCenter(CH01_DORM_ROOM, 16, 26);
    const local = { x: center.x - CH01_DORM_ROOM.origin.x, y: center.y - CH01_DORM_ROOM.origin.y };
    const plan = resolvePlayerRestore(CH01_DORM_ROOM, PLAYER_FOOT, { ...local, facing: 'down' });
    expect(plan.exact).toBe(true);
    expect(plan.position.x).toBeCloseTo(local.x + CH01_DORM_ROOM.origin.x, 5);
    expect(plan.position.y).toBeCloseTo(local.y + CH01_DORM_ROOM.origin.y, 5);
    // 存档里存的是局部坐标（不含 origin），恢复时才加回去
    expect(CH01_DORM_ROOM.origin.y).toBeGreaterThan(0);
  });

  it('越界/非有限数回退出生点', () => {
    for (const player of [
      { x: 999_999, y: 0, facing: 'down' as const },
      { x: 0, y: -10, facing: 'down' as const },
      { x: Number.NaN, y: 10, facing: 'down' as const },
    ]) {
      const plan = resolvePlayerRestore(CH01_DORM_ROOM, PLAYER_FOOT, player);
      expect(plan.exact).toBe(false);
      expect(plan.reason).toBe('invalid');
      const spawn = tileCenter(CH01_DORM_ROOM, CH01_DORM_ROOM.spawn.at[0], CH01_DORM_ROOM.spawn.at[1]);
      expect(plan.position).toEqual(spawn);
      expect(plan.facing).toBe(CH01_DORM_ROOM.spawn.facing);
    }
  });

  it('坐标在屋里但压在墙上 → 标记 blocked，落到站得住的位置（不再直接扔回出生点）', () => {
    const blockedLocal = blockedPoint(CH01_DORM_ROOM);
    expect(blockedLocal).not.toBeNull();
    if (!blockedLocal) return;
    const world = {
      x: CH01_DORM_ROOM.origin.x + blockedLocal.x,
      y: CH01_DORM_ROOM.origin.y + blockedLocal.y,
    };
    const plan = resolvePlayerRestore(CH01_DORM_ROOM, PLAYER_FOOT, {
      ...blockedLocal,
      facing: 'right',
    });
    expect(plan.exact).toBe(false);
    expect(plan.reason).toBe('blocked');
    expect(worldToTile(CH01_DORM_ROOM, plan.position)).not.toBeNull();
    expect(canStandAt(CH01_DORM_ROOM, plan.position, PLAYER_FOOT)).toBe(true);
    const spawnWorld = tileCenter(
      CH01_DORM_ROOM,
      CH01_DORM_ROOM.spawn.at[0],
      CH01_DORM_ROOM.spawn.at[1],
    );
    if (plan.usedFallback === 'nearest') {
      // 就近恢复点必须比 room.spawn 离原存档点近得多。
      expect(Math.hypot(plan.position.x - world.x, plan.position.y - world.y)).toBeLessThan(
        Math.hypot(spawnWorld.x - world.x, spawnWorld.y - world.y),
      );
    } else {
      expect(plan.usedFallback).toBe('spawn');
    }
  });

  it('旧档目标格变成水面/立物格（blocked）→ 落在 1–2 格内最近可站格而非 room.spawn', () => {
    // 15×15 空地，出生点放最北西角 [2,2]；在 [11,11] 放一块 3×3 立物/水池格（'o' / '#'）。
    const grid = openGrid(16, 16);
    for (let r = 10; r <= 12; r += 1) {
      for (let c = 10; c <= 12; c += 1) grid[r]![c] = r === 11 && c === 11 ? '#' : 'o';
    }
    const room = makeTestRoom(gridToRoomRows(grid), [2, 2]);
    // 存档落在中心障碍格 [11,11] 中心：离最近可站格边界 1 步 BFS 外（3×3 实心，中心出去要 2 步到对角外？正交 2 步）。
    const blockedCenter = tileCenter(room, 11, 11);
    const local = {
      x: blockedCenter.x - room.origin.x,
      y: blockedCenter.y - room.origin.y,
    };
    const plan = resolvePlayerRestore(room, KITCHEN_PLAYER_FOOT, { ...local, facing: 'up' });
    expect(plan.reason).toBe('blocked');
    expect(plan.exact).toBe(false);
    expect(plan.usedFallback).toBe('nearest');
    expect(plan.facing).toBe('up');
    expect(canStandAt(room, plan.position, KITCHEN_PLAYER_FOOT)).toBe(true);

    const landedTile = worldToTile(room, plan.position)!;
    const manhattan = Math.abs(landedTile.col - 11) + Math.abs(landedTile.row - 11);
    expect(manhattan).toBeLessThanOrEqual(2);
    // 距 room.spawn（[2,2]）有很远距离，证明不是回出生点。
    const spawnCenter = tileCenter(room, 2, 2);
    expect(Math.hypot(plan.position.x - spawnCenter.x, plan.position.y - spawnCenter.y)).toBeGreaterThan(
      6 * room.tileSize,
    );
  });

  it('真实御膳房地图：远离出生点的墙格旧档落点就近恢复到 ≤2 格内可站位置', () => {
    // 找一个离出生点超过 5 格、且正交 1 格内有可站中心的 '#' 格。
    let target: { col: number; row: number } | null = null;
    for (let row = 1; row < CH01_KITCHEN_ROOM.size[1] - 1 && !target; row += 1) {
      for (let col = 1; col < CH01_KITCHEN_ROOM.size[0] - 1 && !target; col += 1) {
        if (CH01_KITCHEN_ROOM.ascii[row]?.[col] !== '#') continue;
        const center = tileCenter(CH01_KITCHEN_ROOM, col, row);
        const spawnCenter = tileCenter(CH01_KITCHEN_ROOM, ...CH01_KITCHEN_ROOM.spawn.at);
        if (Math.hypot(center.x - spawnCenter.x, center.y - spawnCenter.y) < 6 * CH01_KITCHEN_ROOM.tileSize) {
          continue;
        }
        const nearOpen = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) =>
          canStandAt(CH01_KITCHEN_ROOM, tileCenter(CH01_KITCHEN_ROOM, col + dc!, row + dr!), KITCHEN_PLAYER_FOOT),
        );
        if (nearOpen) target = { col, row };
      }
    }
    expect(target).not.toBeNull();
    if (!target) return;
    const center = tileCenter(CH01_KITCHEN_ROOM, target.col, target.row);
    const plan = resolvePlayerRestore(CH01_KITCHEN_ROOM, KITCHEN_PLAYER_FOOT, {
      x: center.x - CH01_KITCHEN_ROOM.origin.x,
      y: center.y - CH01_KITCHEN_ROOM.origin.y,
      facing: 'down',
    });
    expect(plan.reason).toBe('blocked');
    expect(plan.usedFallback).toBe('nearest');
    expect(canStandAt(CH01_KITCHEN_ROOM, plan.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    const landed = worldToTile(CH01_KITCHEN_ROOM, plan.position)!;
    const manhattan = Math.abs(landed.col - target.col) + Math.abs(landed.row - target.row);
    expect(manhattan).toBeLessThanOrEqual(2);
  });

  it('blocked 位置 8 格内没有任何可站格 → 才回退 room.spawn（usedFallback: spawn）', () => {
    // 30×30 实心墙，只留出生点 [2,2] 与远端 [25,25] 两块孤格；目标 [15,15] 离两者都远超 8 步。
    const grid = Array.from({ length: 30 }, () => Array.from({ length: 30 }, () => '#'));
    grid[2]![2] = '.';
    grid[25]![25] = '.';
    const room = makeTestRoom(gridToRoomRows(grid), [2, 2]);
    const center = tileCenter(room, 15, 15);
    const plan = resolvePlayerRestore(room, KITCHEN_PLAYER_FOOT, {
      x: center.x - room.origin.x,
      y: center.y - room.origin.y,
      facing: 'left',
    });
    expect(plan.reason).toBe('blocked');
    expect(plan.exact).toBe(false);
    expect(plan.usedFallback).toBe('spawn');
    expect(plan.position).toEqual(tileCenter(room, 2, 2));
  });

  it('御膳房用自己的脚盒（格子更大，脚盒不能串用）', () => {
    const spawn = tileCenter(CH01_KITCHEN_ROOM, 6, 55);
    const good = resolvePlayerRestore(CH01_KITCHEN_ROOM, KITCHEN_PLAYER_FOOT, {
      x: spawn.x,
      y: spawn.y,
      facing: 'up',
    });
    expect(good.exact).toBe(true);
    const blockedLocal = blockedPoint(CH01_KITCHEN_ROOM);
    if (blockedLocal) {
      const blocked = resolvePlayerRestore(CH01_KITCHEN_ROOM, KITCHEN_PLAYER_FOOT, {
        ...blockedLocal,
        facing: 'up',
      });
      expect(blocked.exact).toBe(false);
      expect(blocked.reason).toBe('blocked');
    }
  });
});

describe('读档恢复 · BGM 状态型 cue', () => {
  it('没存 BGM 时不动', () => {
    expect(planBgmRestore({ saved: null, currentId: 'ch01Dorm', playing: true })).toEqual({
      action: 'none',
      reason: 'no-saved-bgm',
    });
  });

  it('已经是同一首且在播 → 不重播（保住实例与进度）', () => {
    expect(planBgmRestore({ saved: 'ch01Dorm', currentId: 'ch01Dorm', playing: true })).toEqual({
      action: 'none',
      reason: 'already-current',
    });
  });

  it('存档是另一首 → 必须显式 play（场景绑定表只知道默认曲）', () => {
    expect(planBgmRestore({ saved: 'ch01Crisis', currentId: 'ch01Dorm', playing: true })).toEqual({
      action: 'play',
      id: 'ch01Crisis',
      reason: 'requested',
    });
  });

  it('同 id 但实例已停 → 也要 play（否则读档后静音）', () => {
    expect(planBgmRestore({ saved: 'ch01Dream', currentId: 'ch01Dream', playing: false })).toEqual({
      action: 'play',
      id: 'ch01Dream',
      reason: 'requested',
    });
  });

  it('空场（当前没有曲目）→ play 存档曲', () => {
    expect(planBgmRestore({ saved: 'ch01Crisis', currentId: null, playing: false })).toEqual({
      action: 'play',
      id: 'ch01Crisis',
      reason: 'requested',
    });
  });
});

describe('读档恢复 · 寝室流程快照', () => {
  it('寝室档生成 explore 快照（目标/叫醒/手机原样）', () => {
    const snapshot = flowSnapshotFromSave(
      save({
        objective: '找到手机',
        dorm: { talkedZheng: true, phoneFound: false },
      }),
    );
    expect(snapshot).toEqual({
      phase: 'explore',
      objective: '找到手机',
      talkedZheng: true,
      phoneFound: false,
    });
  });

  it('寝室准备阶段（flags.prep）恢复成 prep，而不是回到寝室开头', () => {
    const snapshot = flowSnapshotFromSave(
      save({
        objective: '准备好后，跟小白对话',
        dorm: { talkedZheng: true, phoneFound: true },
        flags: { prep: true },
      }),
    );
    expect(snapshot).toEqual({
      phase: 'prep',
      objective: '准备好后，跟小白对话',
      talkedZheng: true,
      phoneFound: true,
    });
  });

  it('御膳房档不恢复寝室流程', () => {
    expect(
      flowSnapshotFromSave(
        save({ module: 'ch01Kitchen', dorm: { talkedZheng: true, phoneFound: true } }),
      ),
    ).toBeNull();
  });
});

describe('标题读档路由', () => {
  it('寝室档 → ch01Dorm + { restore }', () => {
    const data = save();
    const route = saveLoadRoute(data);
    expect(route?.module).toBe('ch01Dorm');
    expect(route?.data.restore).toBe(data);
  });

  it('御膳房档 → ch01Kitchen + { restore }', () => {
    const data = save({ module: 'ch01Kitchen', checkpoint: 'kitchen.explore' });
    expect(saveLoadRoute(data)?.module).toBe('ch01Kitchen');
  });

  it('不可读档的模块返回 null（防御性，不该出现）', () => {
    const broken = { ...save(), module: 'ch01Palace' } as unknown as SaveDataV1;
    expect(saveLoadRoute(broken)).toBeNull();
  });

  it('路由与存档判定一致：读档目标一定是「允许自由活动」的模块', () => {
    for (const module of ['ch01Dorm', 'ch01Kitchen'] as const) {
      const route = saveLoadRoute(save({ module }));
      expect(route).not.toBeNull();
      const availability = evaluateSaveAvailability({
        preview: false,
        module: route?.module ?? 'other',
        phase: 'explore',
      });
      expect(availability.allowed, module).toBe(true);
    }
  });
});
