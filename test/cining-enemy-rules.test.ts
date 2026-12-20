import { describe, expect, it } from 'vitest';
import type { RoomDef } from '../src/map/types';
import { tileCenter } from '../src/map/core/room';
import {
  CINING_DISGUISE_MS,
  CINING_ECHO_SILHOUETTE_TILES,
  CINING_EXPOSURE_GRACE_MS,
  CINING_FLOWER_PRESENT_MS,
  CINING_FLOWER_RESPAWN_MS,
  CINING_SILHOUETTE_TILES,
  ciningEchoAvailability,
  ciningIsReachableFrom,
  ciningKeyDropPoint,
  ciningReachableTiles,
  ciningReveal,
  ciningStandableAnchor,
  disguiseActive,
  disguiseIsFlower,
  ensureFlowerRespawnClock,
  isFlowerRespawnReady,
  isCiningCleared,
  mergeCiningCleared,
  noDisguise,
  pickCiningPickup,
  startDisguise,
  tickDisguise,
  tickFlowerRespawn,
} from '../src/map/core/cining-enemy-rules';
import { STEALTH_DISGUISE_MS } from '../src/map/core/stealth';
import { canStandAt } from '../src/map/core/room';
import { CINING_POINTS, ciningPatrol, ciningRoom } from '../src/map/rooms/ch01-cining';
import { newCiningState } from '../src/app/cining-state';
import { KITCHEN_PLAYER_FOOT } from '../src/map/player-foot';

const ROOM: RoomDef = {
  id: 'test-room',
  chapter: 'ch01',
  title: '测试',
  size: [10, 8],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: [
    '##########',
    '#........#',
    '#........#',
    '#...##...#',
    '#........#',
    '#........#',
    '#........#',
    '##########',
  ],
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

/** 一整块实心墙：用来验证「落点压进墙里 → 最近可站格 → 固定回退点」。 */
const WALL_BLOCK_ROOM: RoomDef = {
  ...ROOM,
  id: 'wall-block',
  size: [14, 9],
  ascii: [
    '##############',
    '#............#',
    '#.##########.#',
    '#.##########.#',
    '#.##########.#',
    '#.##########.#',
    '#.##########.#',
    '#............#',
    '##############',
  ],
};

describe('慈宁宫善变伪装（10 秒，与御膳房同源）', () => {
  it('时长就是 STEALTH_DISGUISE_MS = 10 秒', () => {
    expect(CINING_DISGUISE_MS).toBe(10_000);
    expect(CINING_DISGUISE_MS).toBe(STEALTH_DISGUISE_MS);
  });

  it('开始 → 扣秒 → 归零即失效', () => {
    let state = startDisguise('flower', 'eunuch');
    expect(disguiseActive(state)).toBe(true);
    expect(state.remainingMs).toBe(10_000);

    state = tickDisguise(state, 4_000);
    expect(state.remainingMs).toBe(6_000);
    expect(state.enemyId).toBe('flower');

    state = tickDisguise(state, 5_999);
    expect(state.remainingMs).toBe(1);
    expect(disguiseActive(state)).toBe(true);

    state = tickDisguise(state, 1);
    expect(state).toEqual(noDisguise());
    expect(disguiseActive(state)).toBe(false);
  });

  it('dt 为 0/负数/NaN 不改变状态，不会把秒数倒退', () => {
    const state = startDisguise('flower', 'eunuch');
    expect(tickDisguise(state, 0)).toBe(state);
    expect(tickDisguise(state, -500)).toBe(state);
    expect(tickDisguise(state, Number.NaN)).toBe(state);
  });

  it('未伪装时 tick 原样返回（引用不变）', () => {
    const state = noDisguise();
    expect(tickDisguise(state, 1000)).toBe(state);
  });

  it('只有伪装成 flower 这一只才算掌花太监身份；换成别的太监/金吾卫都不算', () => {
    expect(disguiseIsFlower(startDisguise('flower', 'eunuch'))).toBe(true);
    expect(disguiseIsFlower(startDisguise('east-1', 'eunuch'))).toBe(false);
    expect(disguiseIsFlower(startDisguise('key', 'guard'))).toBe(false);
    expect(disguiseIsFlower(noDisguise())).toBe(false);
    // 到期后立刻不是身份
    const expired = tickDisguise(startDisguise('flower', 'eunuch'), 10_000);
    expect(disguiseIsFlower(expired)).toBe(false);
  });
});

describe('重映可用性（C4 漏窗只读这个判定）', () => {
  const base = {
    flowerCleared: true,
    westDoorOpen: false,
    echoRunning: false,
    disguised: false,
  };

  it('已清除 + 花门未开 + 不在重映 + 不在伪装期 → 可重映', () => {
    expect(ciningEchoAvailability(base)).toEqual({ available: true, reason: null });
  });

  it('未清除掌花太监 → 不可（没有可映出的人）', () => {
    expect(ciningEchoAvailability({ ...base, flowerCleared: false })).toEqual({
      available: false,
      reason: 'alive',
    });
  });

  it('花门一开 → 重映点熄灭', () => {
    expect(ciningEchoAvailability({ ...base, westDoorOpen: true })).toEqual({
      available: false,
      reason: 'door-open',
    });
  });

  it('映影正在播 / 伪装期 → 不可再触发', () => {
    expect(ciningEchoAvailability({ ...base, echoRunning: true }).reason).toBe('running');
    expect(ciningEchoAvailability({ ...base, disguised: true }).reason).toBe('disguised');
  });

  it('优先级：未清除 > 门已开 > 正在播 > 伪装期', () => {
    expect(ciningEchoAvailability({
      flowerCleared: false,
      westDoorOpen: true,
      echoRunning: true,
      disguised: true,
    }).reason).toBe('alive');
    expect(ciningEchoAvailability({
      flowerCleared: true,
      westDoorOpen: true,
      echoRunning: true,
      disguised: true,
    }).reason).toBe('door-open');
    expect(ciningEchoAvailability({
      flowerCleared: true,
      westDoorOpen: false,
      echoRunning: true,
      disguised: true,
    }).reason).toBe('running');
  });
});

describe('掌花太监 30 秒重刷时钟（纯规则）', () => {
  it('时长 = 30 秒；在场哨兵 = -1', () => {
    expect(CINING_FLOWER_RESPAWN_MS).toBe(30_000);
    expect(CINING_FLOWER_PRESENT_MS).toBe(-1);
  });

  it('在场（未清除）→ 时钟恒为 -1，不受传入值影响', () => {
    expect(ensureFlowerRespawnClock(false, 12_345)).toBe(CINING_FLOWER_PRESENT_MS);
    expect(ensureFlowerRespawnClock(false, CINING_FLOWER_PRESENT_MS)).toBe(CINING_FLOWER_PRESENT_MS);
    expect(tickFlowerRespawn(false, 12_345, 16)).toBe(CINING_FLOWER_PRESENT_MS);
  });

  it('已清除但时钟缺失/为 -1/非法 → 从 30 秒整起算（旧档、背刺首帧、战斗返场）', () => {
    expect(ensureFlowerRespawnClock(true, CINING_FLOWER_PRESENT_MS)).toBe(30_000);
    expect(ensureFlowerRespawnClock(true, Number.NaN)).toBe(30_000);
    expect(ensureFlowerRespawnClock(true, -50)).toBe(30_000);
    expect(ensureFlowerRespawnClock(true, 999_999)).toBe(30_000);
    expect(tickFlowerRespawn(true, CINING_FLOWER_PRESENT_MS, 16)).toBe(29_984);
  });

  it('合法剩余值原样保留并逐帧扣秒；1 秒 × 30 帧（约 16.67ms）正好到 0', () => {
    let ms = ensureFlowerRespawnClock(true, CINING_FLOWER_RESPAWN_MS);
    expect(ms).toBe(30_000);
    for (let i = 0; i < 1800; i += 1) ms = tickFlowerRespawn(true, ms, 1000 / 60);
    expect(ms).toBeCloseTo(0, 6);
    expect(ensureFlowerRespawnClock(true, 15_000)).toBe(15_000);
    expect(tickFlowerRespawn(true, 15_000, 250)).toBe(14_750);
  });

  it('不会扣成负数；到 0 后停住等条件（暂停/冒充期不归零重来）；非法 dt 不推进', () => {
    expect(tickFlowerRespawn(true, 100, 500)).toBe(0);
    expect(tickFlowerRespawn(true, 0, 16)).toBe(0);
    expect(tickFlowerRespawn(true, 5000, Number.NaN)).toBe(5000);
    expect(tickFlowerRespawn(true, 5000, -50)).toBe(5000);
    expect(tickFlowerRespawn(true, 5000, 0)).toBe(5000);
  });

  it('到 0 且不在冒充掌花太监时才算 ready；冒充中继续等（不会两个掌花太监同时在场）', () => {
    expect(isFlowerRespawnReady(true, 0, false)).toBe(true);
    expect(isFlowerRespawnReady(true, 0, true)).toBe(false);
    expect(isFlowerRespawnReady(true, 1, false)).toBe(false);
    expect(isFlowerRespawnReady(false, 0, false)).toBe(false);
  });
});

describe('背刺持钥者的地面钥匙落点', () => {
  it('脚边是可站地板 → 就掉在脚边（不触发回退）', () => {
    const at = tileCenter(ROOM, 2, 2);
    const fallback = tileCenter(ROOM, 1, 1);
    const plan = ciningKeyDropPoint(ROOM, at, fallback);
    expect(plan.fallback).toBe(false);
    expect(plan.position).toEqual(at);
  });

  it('落点压进墙里 → 找最近的可站格（不在墙里）', () => {
    const at = tileCenter(ROOM, 4, 3); // '#'（两格墙块左格）
    const fallback = tileCenter(ROOM, 1, 6);
    const plan = ciningKeyDropPoint(ROOM, at, fallback);
    expect(plan.fallback).toBe(false);
    expect(plan.position).not.toEqual(at);
    // 必须是相邻可站格的中心（这里是正上方那格，扫描顺序确定），且离原点 1 格。
    const snapped = tileCenter(ROOM, 4, 2);
    expect(plan.position).toEqual(snapped);
    expect(Math.hypot(plan.position.x - at.x, plan.position.y - at.y)).toBe(96);
  });

  it('两格内都没有可站格 → 回东院固定可达点', () => {
    const at = tileCenter(WALL_BLOCK_ROOM, 6, 4); // 实心墙正中
    const fallback = tileCenter(WALL_BLOCK_ROOM, 1, 1);
    const plan = ciningKeyDropPoint(WALL_BLOCK_ROOM, at, fallback);
    expect(plan.fallback).toBe(true);
    expect(plan.position).toEqual(fallback);
  });

  it('固定点本身落在不可站格 → 至少退到该格中心（不返回 null / 不写进墙里坐标）', () => {
    const at = tileCenter(WALL_BLOCK_ROOM, 6, 4);
    const fallback = tileCenter(WALL_BLOCK_ROOM, 6, 4);
    const plan = ciningKeyDropPoint(WALL_BLOCK_ROOM, at, fallback);
    expect(plan.fallback).toBe(true);
    expect(Number.isFinite(plan.position.x)).toBe(true);
    expect(Number.isFinite(plan.position.y)).toBe(true);
  });
});

describe('地面主动拾取（关键物优先，必须走到跟前）', () => {
  const player = { x: 0, y: 0 };
  const tile = 96;

  it('铜钥与普通战利品都在半径内时，先拾铜钥（即使更远）', () => {
    const pick = pickCiningPickup(
      [
        { kind: 'loot' as const, at: { x: 40, y: 0 }, ref: 'loot' },
        { kind: 'key' as const, at: { x: 90, y: 0 }, ref: 'key' },
      ],
      player,
      tile,
    );
    expect(pick?.kind).toBe('key');
    expect(pick?.ref).toBe('key');
  });

  it('半径外的东西拾不到：1.15 格之外返回 null', () => {
    const out = tile * 1.15 + 1;
    expect(pickCiningPickup(
      [{ kind: 'key' as const, at: { x: out, y: 0 }, ref: 'key' }],
      player,
      tile,
    )).toBeNull();
  });

  it('同为普通战利品时取最近的一件', () => {
    const pick = pickCiningPickup(
      [
        { kind: 'loot' as const, at: { x: 80, y: 0 }, ref: 'far' },
        { kind: 'loot' as const, at: { x: 20, y: 0 }, ref: 'near' },
      ],
      player,
      tile,
    );
    expect(pick?.ref).toBe('near');
    expect(pick?.distanceTiles).toBeCloseTo(20 / 96, 5);
  });

  it('没有候选 → null；tileSize 非法时用 1 兜底不除零', () => {
    expect(pickCiningPickup([], player, tile)).toBeNull();
    const pick = pickCiningPickup(
      [{ kind: 'loot' as const, at: { x: 0, y: 0 }, ref: 'x' }],
      player,
      0,
    );
    expect(pick?.ref).toBe('x');
  });
});

describe('清怪真值合并（战斗返场/背刺共用）', () => {
  it('累加去重、保序、跳过空 id，不改原数组', () => {
    const before = ['flower'];
    const merged = mergeCiningCleared(before, ['flower', 'key', '', 'south-1']);
    expect(merged).toEqual(['flower', 'key', 'south-1']);
    expect(before).toEqual(['flower']);
  });

  it('isCiningCleared 按 id 判断', () => {
    expect(isCiningCleared(['key'], 'key')).toBe(true);
    expect(isCiningCleared(['key'], 'flower')).toBe(false);
    expect(isCiningCleared([], 'key')).toBe(false);
  });
});

describe('非可视不得露怪：显现分级', () => {
  it('脚下格在当前视野内 → full', () => {
    expect(ciningReveal({ inVisibleTile: true, lineOfSight: false, distanceTiles: 99 })).toBe('full');
  });

  it('视野外、无遮挡、距离 4 格内 → 淡剪影（保留 ? / !）', () => {
    expect(CINING_SILHOUETTE_TILES).toBe(4);
    expect(ciningReveal({ inVisibleTile: false, lineOfSight: true, distanceTiles: 3.9 }))
      .toBe('silhouette');
    expect(ciningReveal({ inVisibleTile: false, lineOfSight: true, distanceTiles: 4 }))
      .toBe('silhouette');
  });

  it('视野外、超过 4 格 → hidden', () => {
    expect(ciningReveal({ inVisibleTile: false, lineOfSight: true, distanceTiles: 4.01 }))
      .toBe('hidden');
  });

  it('视野外、被墙挡住（无视线）→ hidden（贴墙也不能透视露怪）', () => {
    expect(ciningReveal({ inVisibleTile: false, lineOfSight: false, distanceTiles: 0.5 }))
      .toBe('hidden');
  });

  it('剪影距离可覆盖（重映射影 6 格）', () => {
    expect(CINING_ECHO_SILHOUETTE_TILES).toBe(6);
    expect(ciningReveal({
      inVisibleTile: false,
      lineOfSight: true,
      distanceTiles: 5.5,
      silhouetteTiles: CINING_ECHO_SILHOUETTE_TILES,
    })).toBe('silhouette');
  });

  it('曝光宽限是 2.5 秒（与御膳房同口径）', () => {
    expect(CINING_EXPOSURE_GRACE_MS).toBe(2_500);
  });
});

describe('地面铜钥落点：真实可站 + 与东院固定点连通（P1 复核整改）', () => {
  it('ciningStandableAnchor：站得住的点原样返回；墙里的点退到最近的可站格中心', () => {
    const onFloor = tileCenter(ROOM, 2, 2);
    expect(ciningStandableAnchor(ROOM, onFloor)).toEqual(onFloor);
    const inWall = tileCenter(ROOM, 4, 3);
    const anchor = ciningStandableAnchor(ROOM, inWall);
    expect(anchor).not.toEqual(inWall);
    expect(canStandAt(ROOM, anchor, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(Math.hypot(anchor.x - inWall.x, anchor.y - inWall.y)).toBe(96);
  });

  it('ciningReachableTiles：真实慈宁宫 —— 东院固定点可站；闭门时北庭不可达、全开后可达', () => {
    const closed = ciningRoom(newCiningState());
    const fallback = tileCenter(closed, CINING_POINTS.keyFallback[0], CINING_POINTS.keyFallback[1]);
    expect(canStandAt(closed, fallback, KITCHEN_PLAYER_FOOT)).toBe(true);
    const reach = ciningReachableTiles(closed, fallback);
    expect(reach.has('36,49')).toBe(true); // 东院固定回退点
    expect(reach.has('24,66')).toBe(true); // 南夹道出生点（中途无门）
    expect(reach.has('24,26')).toBe(false); // 狮庭（可站格）在未开双闩/北拱时不可达
    for (const [col, row] of ciningPatrol('key').path) {
      expect(reach.has(`${col},${row}`), `key 巡逻点 (${col},${row}) 必须可从东院固定点走到`).toBe(true);
    }
    for (const [col, row] of ciningPatrol('flower').path) {
      expect(reach.has(`${col},${row}`), `flower 巡逻点 (${col},${row}) 必须可达`).toBe(true);
    }
    const open = ciningRoom({
      ...newCiningState(), westDoor: true, eastDoor: true, westBridge: true, eastBridge: true,
      lions: [1, 2, 3, 0],
    });
    const reachOpen = ciningReachableTiles(open, fallback);
    expect(reachOpen.has('24,26')).toBe(true); // 全开后狮庭可达
    // 太平点（站桩面壁之类）不在可达集合里时不能当作落点
    expect(ciningIsReachableFrom(closed, fallback, fallback)).toBe(true);
    expect(ciningIsReachableFrom(closed, fallback, tileCenter(closed, 13, 43))).toBe(false); // 西桥座室（花门未开）
  });

  it('真实地图：持钥者巡逻点掉钥匙 → 落在原地（可站且连通），不回退', () => {
    const closed = ciningRoom(newCiningState());
    const fallback = tileCenter(closed, CINING_POINTS.keyFallback[0], CINING_POINTS.keyFallback[1]);
    for (const [col, row] of ciningPatrol('key').path) {
      const at = tileCenter(closed, col, row);
      const plan = ciningKeyDropPoint(closed, at, fallback);
      expect(plan.fallback, `key 巡逻点 (${col},${row}) 的落点不该回退`).toBe(false);
      expect(plan.position).toEqual(at);
    }
  });

  it('真实地图：落点若在闭门后的区域（与东院固定点不连通）→ 回退到东院固定可达点', () => {
    const closed = ciningRoom(newCiningState());
    const fallback = tileCenter(closed, CINING_POINTS.keyFallback[0], CINING_POINTS.keyFallback[1]);
    const behindClosedGate = tileCenter(closed, 13, 43); // 西桥座室：花门未开时封闭
    expect(canStandAt(closed, behindClosedGate, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(ciningIsReachableFrom(closed, fallback, behindClosedGate)).toBe(false);
    const plan = ciningKeyDropPoint(closed, behindClosedGate, fallback);
    expect(plan.fallback).toBe(true);
    expect(plan.position).toEqual(fallback);
    expect(canStandAt(closed, plan.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    // 同一位置在西门+西桥都开后就连通了 → 可以直接掉在原地
    const open = ciningRoom({ ...newCiningState(), westDoor: true, westBridge: true });
    expect(ciningIsReachableFrom(open, fallback, behindClosedGate)).toBe(true);
    const planOpen = ciningKeyDropPoint(open, behindClosedGate, fallback);
    expect(planOpen.fallback).toBe(false);
    expect(planOpen.position).toEqual(behindClosedGate);
  });

  it('真实地图：掉在墙里 → 退到所在格/相邻可站且连通的中心，永远不会给墙里的坐标', () => {
    const closed = ciningRoom(newCiningState());
    const fallback = tileCenter(closed, CINING_POINTS.keyFallback[0], CINING_POINTS.keyFallback[1]);
    const at = { x: 24 * 96 + 8, y: 40 * 96 + 8 }; // 池水(石堤外)边角
    const plan = ciningKeyDropPoint(closed, at, fallback);
    expect(canStandAt(closed, plan.position, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(ciningIsReachableFrom(closed, fallback, plan.position)).toBe(true);
  });

  it('合成房间：闭门小口袋与主区不连通时回退；开门后可落口袋', () => {
    // 两格厚墙（col 3–4）隔出的口袋（col 5–6）：±2 圈的落点扫描也够不到主区，必须回退固定点。
    const mk = (open: boolean): RoomDef => ({
      ...ROOM, id: 'pocket',
      size: [8, 5],
      ascii: [
        '########',
        open ? '#......#' : '#..##..#',
        open ? '#......#' : '#..##..#',
        open ? '#......#' : '#..##..#',
        '########',
      ],
    });
    const closed = mk(false);
    const open = mk(true);
    const fallback = tileCenter(closed, 1, 1);
    const pocket = tileCenter(closed, 5, 2);
    expect(canStandAt(closed, pocket, KITCHEN_PLAYER_FOOT)).toBe(true);
    expect(ciningKeyDropPoint(closed, pocket, fallback)).toMatchObject({ fallback: true, position: fallback });
    expect(ciningKeyDropPoint(open, pocket, fallback)).toMatchObject({ fallback: false, position: pocket });
  });
});

describe('地面拾取：hasLineOfSight 隔墙拿不到（与视野同源）', () => {
  const SIGHT_ROOM: RoomDef = {
    ...ROOM, id: 'sight', size: [6, 4], tileSize: 96,
    ascii: [
      '######',
      '#.##.#',
      '#....#',
      '######',
    ],
  };
  const player = { x: 188, y: 144 }; // 贴墙左侧（格 (1,1) 右缘）
  const throughWall = { x: 292, y: 144 }; // 墙格 (2,1) 另一侧：距离 104px=1.08 格，在拾取半径内
  const openSide = { x: 150, y: 230 }; // 同侧下方：有视线

  it('隔墙的铜钥：距离够也拾不到（不给动作）', () => {
    expect(Math.hypot(throughWall.x - player.x, throughWall.y - player.y) / 96).toBeLessThan(1.15);
    expect(pickCiningPickup(
      [{ kind: 'key', at: throughWall, ref: 'key' }], player, 96, 1.15, SIGHT_ROOM,
    )).toBeNull();
    // 不给房间（旧的纯距离口径）时能选到 —— 证明拦截确实来自 hasLineOfSight
    expect(pickCiningPickup(
      [{ kind: 'key', at: throughWall, ref: 'key' }], player, 96, 1.15,
    )?.ref).toBe('key');
  });

  it('有视线的同侧地面物：正常拾取；隔墙的被跳过不影响同侧普通掉落', () => {
    const pick = pickCiningPickup(
      [
        { kind: 'key', at: throughWall, ref: 'blocked-key' },
        { kind: 'loot', at: openSide, ref: 'open-loot' },
      ],
      player, 96, 1.15, SIGHT_ROOM,
    );
    expect(pick?.ref).toBe('open-loot');
    expect(pick?.kind).toBe('loot');
  });

  it('有视线的钥匙仍优先于普通掉落', () => {
    const pick = pickCiningPickup(
      [
        { kind: 'loot', at: openSide, ref: 'loot' },
        { kind: 'key', at: { x: 160, y: 170 }, ref: 'key' },
      ],
      player, 96, 1.15, SIGHT_ROOM,
    );
    expect(pick?.ref).toBe('key');
  });
});
