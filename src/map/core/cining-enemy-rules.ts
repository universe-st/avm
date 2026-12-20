import type { FootBox, MapPoint, RoomDef } from '../types';
import { KITCHEN_PLAYER_FOOT } from '../player-foot';
import { canStandAt, tileCenter, worldToTile } from './room';
import { hasLineOfSight } from './vision';
import { STEALTH_DISGUISE_MS } from './stealth';
import type { CiningEnemyKind } from './cining-enemy-roles';

/**
 * 慈宁宫潜入的纯规则（无 Phaser）。
 *
 * 这里只放**可以在单测里跑**的判定：多久算「近身」、善变剩几秒、
 * 重映什么时候可再开、钥匙掉在哪、曝光满之后给多久宽限。
 * 场景、演员和世界模块都只消费这些函数，不许在别处再写一份。
 */

/** 背刺善变时长：10 秒（与御膳房同源，`map/core/stealth.ts`）。 */
export const CINING_DISGUISE_MS = STEALTH_DISGUISE_MS;

/**
 * 曝光满格被送回入口后的宽限期（毫秒）。
 *
 * 与御膳房 2.5s 一致：这段时间里敌人的目光不涨警觉，
 * 玩家来得及从入口走开，不会在入口原地被连续吐出去。
 */
export const CINING_EXPOSURE_GRACE_MS = 2_500;

/**
 * 未知区里「保留淡剪影 + ?/!」的距离（格）。
 *
 * `PLAN-CINING-PALACE.md` §4.3：「敌人距离玩家约 4 格以内时保留淡剪影和 ? / ! 状态，
 * 避免敌人贴脸才突然出现」。超过这个距离、又不在当前视野里的怪一律不画（非可视不得露怪）。
 */
export const CINING_SILHOUETTE_TILES = 4;

/** 重映射影的剪影距离（格）：略宽一点，因为玩家是主动触发、站在漏窗边看它走。 */
export const CINING_ECHO_SILHOUETTE_TILES = 6;

/** 主动拾取半径（格）：钥匙/掉落都要玩家自己走过去按交互。 */
export const CINING_PICKUP_TILES = 1.15;

/** 一格设计像素（C1 定 96）；只给不知道 `room.tileSize` 的纯函数兜底。 */
export const CINING_TILE_SIZE = 96;

/** 映影最多播放多久（毫秒）；防止异常数据让它永远不结束。 */
export const CINING_ECHO_MAX_MS = 36_000;

/** 映影走完一圈后多久才能再次触发（毫秒）。 */
export const CINING_ECHO_COOLDOWN_MS = 900;

/** 攻击键位（与御膳房同一颗键）；文案由 `interactHint()` 拼。 */
export const CINING_ATTACK_KEY = 'K';

/* ------------------------------------------------------------------ 视野显现 */

/**
 * 敌人在这一帧该被画成什么：
 * - `full`：当前视野内（`ctx.visible` 含它脚下格）→ 本体 + 视锥 + 名字；
 * - `silhouette`：不在当前视野、但有视线且足够近 → 淡剪影 + `?`/`!`（不画视锥）；
 * - `hidden`：其余（未探索或看不见）→ 一个像素都不画。
 */
export type CiningReveal = 'full' | 'silhouette' | 'hidden';

export interface CiningRevealInput {
  /** 它脚下这一格在玩家当前视野里（场景的 `ctx.visible`）。 */
  readonly inVisibleTile: boolean;
  /** 玩家到它之间没有墙（`hasLineOfSight`）。 */
  readonly lineOfSight: boolean;
  readonly distanceTiles: number;
  /** 剪影距离；省略 4 格。 */
  readonly silhouetteTiles?: number;
}

export function ciningReveal(input: CiningRevealInput): CiningReveal {
  if (input.inVisibleTile) return 'full';
  const limit = Math.max(0, input.silhouetteTiles ?? CINING_SILHOUETTE_TILES);
  if (input.lineOfSight && input.distanceTiles <= limit) return 'silhouette';
  return 'hidden';
}

/* ------------------------------------------------------------------ 善变伪装 */

export interface CiningDisguiseState {
  /** 被冒充的那只巡逻的稳定 id；不在伪装时为 null。 */
  readonly enemyId: string | null;
  readonly kind: CiningEnemyKind | null;
  readonly remainingMs: number;
}

export function noDisguise(): CiningDisguiseState {
  return { enemyId: null, kind: null, remainingMs: 0 };
}

export function startDisguise(enemyId: string, kind: CiningEnemyKind): CiningDisguiseState {
  return { enemyId, kind, remainingMs: CINING_DISGUISE_MS };
}

/**
 * 推进倒计时。**只随世界推进走**：调用方在对话/菜单/转场里不调 `update()`，
 * 秒数天然暂停（与御膳房同一条口径）。
 */
export function tickDisguise(
  state: CiningDisguiseState,
  dtMs: number,
): CiningDisguiseState {
  if (state.enemyId === null) return state;
  const dt = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;
  if (dt <= 0) return state;
  const remainingMs = Math.max(0, state.remainingMs - dt);
  if (remainingMs <= 0) return noDisguise();
  return { enemyId: state.enemyId, kind: state.kind, remainingMs };
}

export function disguiseActive(state: CiningDisguiseState): boolean {
  return state.enemyId !== null && state.remainingMs > 0;
}

/** 铜镜身份判定：伪装成「掌花太监」这一只才算，换皮成别的太监/金吾卫一律不算。 */
export function disguiseIsFlower(
  state: CiningDisguiseState,
  flowerId = 'flower',
): boolean {
  return disguiseActive(state) && state.enemyId === flowerId;
}

/* ------------------------------------------------------------------ 掌花太监重刷 */

/**
 * 掌花太监被清除（背刺 / 战斗胜利）后多久重新刷出来（毫秒）。
 *
 * 只在游戏世界推进时扣（菜单 / 地图 / 暂停 / 对话 / 出招与战斗交接不扣），
 * 与善变 10 秒同一条口径。玩家正在冒充他（或映影还在走）时到点先等着，
 * 不会出现「两个掌花太监同时在场」。
 */
export const CINING_FLOWER_RESPAWN_MS = 30_000;

/** `flowerRespawnMs` 的哨兵：掌花太监在场，无需重刷。 */
export const CINING_FLOWER_PRESENT_MS = -1;

/**
 * 重刷时钟的规整 / 启动（`CiningState.flowerRespawnMs` 的唯一口径）：
 * - 掌花太监在场（`cleared` 不含 flower）→ `-1`；
 * - 已清除但时钟缺失/非法/为 `-1`（旧档、战斗返场首帧、背刺后首帧）→ 从 30 秒整开始；
 * - 已清除且有合法剩余值 → 原样保留（夹在 0..30000），暂停/存档不会把倒计时清零。
 */
export function ensureFlowerRespawnClock(cleared: boolean, remainingMs: number): number {
  if (!cleared) return CINING_FLOWER_PRESENT_MS;
  if (!Number.isFinite(remainingMs) || remainingMs < 0) return CINING_FLOWER_RESPAWN_MS;
  return Math.min(Math.floor(remainingMs), CINING_FLOWER_RESPAWN_MS);
}

/** 推进重刷时钟一帧：只在世界推进段调用；`dtMs` 非法/负数按 0 处理，不会扣成负数。 */
export function tickFlowerRespawn(cleared: boolean, remainingMs: number, dtMs: number): number {
  if (!cleared) return CINING_FLOWER_PRESENT_MS;
  const current = ensureFlowerRespawnClock(true, remainingMs);
  const dt = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;
  return Math.max(0, current - dt);
}

/** 这一刻能不能把本体刷回场上：已清除 + 倒计时到 0 + 玩家不在冒充他（映影由调用方先收掉）。 */
export function isFlowerRespawnReady(
  cleared: boolean,
  remainingMs: number,
  disguisedAsFlower: boolean,
): boolean {
  return cleared && remainingMs === 0 && !disguisedAsFlower;
}

/** 掌花太监重刷回场时的短提示（`ctx.notify` 一行说完，不占对话框）。 */
export const CINING_FLOWER_RESPAWN_NOTICE = '掌花太监又出现在了西花院。';

/* ------------------------------------------------------------------ 重映 */

/** 重映为什么开不了。 */
export type CiningEchoBlock = 'alive' | 'door-open' | 'running' | 'disguised';

export interface CiningEchoAvailability {
  readonly available: boolean;
  readonly reason: CiningEchoBlock | null;
}

export interface CiningEchoAvailabilityInput {
  /** 掌花太监已经被清除（记录在 `state.cleared`）。 */
  readonly flowerCleared: boolean;
  /** 花门（西身份门）是否已开。 */
  readonly westDoorOpen: boolean;
  /** 当前有一段映影在播。 */
  readonly echoRunning: boolean;
  /** 当前处于善变伪装期。 */
  readonly disguised: boolean;
}

/**
 * 「错过了也能再试」（`PLAN-CINING-PALACE.md` §3 西线）。
 *
 * 可用条件：掌花太监已清除 + 花门还没开 + 没有映影在播 + 不在伪装期。
 * 花门一开重映点就熄灭；读档/被逐/正面战胜之后都按同一条件恢复。
 */
export function ciningEchoAvailability(
  input: CiningEchoAvailabilityInput,
): CiningEchoAvailability {
  if (!input.flowerCleared) return { available: false, reason: 'alive' };
  if (input.westDoorOpen) return { available: false, reason: 'door-open' };
  if (input.echoRunning) return { available: false, reason: 'running' };
  if (input.disguised) return { available: false, reason: 'disguised' };
  return { available: true, reason: null };
}

/** 映影这一段为什么结束（只给提示文案/验收用，不参与判定）。 */
export type CiningEchoEndReason = 'finished' | 'spotted' | 'backstabbed';

export const CINING_ECHO_END_TEXT: Readonly<Record<CiningEchoEndReason, string>> = {
  finished: '映影走完了这一圈，漏窗又暗了下去。',
  spotted: '映影停下来看了你一眼，散在了墙影里。',
  backstabbed: '映影从背后被捅散——这一次，你成了他的样子。',
};

/** 映影被「正面看见」的距离/角度判定参数（视锥在重映期间略放大，提醒玩家先观察）。 */
export const CINING_ECHO_VISION_SCALE = 1.15;

/* ------------------------------------------------------------------ 钥匙落点 / 拾取 */

export interface CiningKeyDropPlan {
  readonly position: MapPoint;
  /** true = 原落点不可站（改了地图/压进墙里），用了东院固定回退点。 */
  readonly fallback: boolean;
}

/**
 * 背刺持钥者后钥匙掉在哪：优先脚边，站不住就找一圈最近的能站格，最后回固定点。
 *
 * 钥匙是机关状态，不是普通掉落——落点必须永远可站、可走回去。
 */
/**
 * 找「真实可站」的锚点：给定点本身站得住就直接用；否则在它所在格 ±2 圈里找最近的可站格中心。
 *
 * 用真实脚盒 `canStandAt`（玩家在场景里用的就是 `KITCHEN_PLAYER_FOOT`），
 * 不是只判「这格是不是地板」。一个都找不到时退回它所在格中心（仍保证有限像素坐标）。
 */
export function ciningStandableAnchor(
  room: RoomDef,
  point: MapPoint,
  foot: FootBox = KITCHEN_PLAYER_FOOT,
): MapPoint {
  if (canStandAt(room, point, foot)) return { x: point.x, y: point.y };
  const origin = worldToTile(room, point);
  if (origin) {
    for (let radius = 1; radius <= 2; radius += 1) {
      let best: MapPoint | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let row = origin.row - radius; row <= origin.row + radius; row += 1) {
        for (let col = origin.col - radius; col <= origin.col + radius; col += 1) {
          if (Math.max(Math.abs(col - origin.col), Math.abs(row - origin.row)) !== radius) continue;
          const center = tileCenter(room, col, row);
          if (!canStandAt(room, center, foot)) continue;
          const distance = Math.hypot(center.x - point.x, center.y - point.y);
          if (distance < bestDistance) {
            best = center;
            bestDistance = distance;
          }
        }
      }
      if (best) return best;
    }
    return tileCenter(room, origin.col, origin.row);
  }
  return { x: point.x, y: point.y };
}

/**
 * 从 `from` 出发、只踩**真实可站**格（`canStandAt` + 脚盒）的 4 邻域 BFS，返回连通的格键集合（`col,row`）。
 *
 * 地面铜钥的落点必须与东院固定回退点（`CINING_POINTS.keyFallback`）在同一连通区——
 * 否则怪死在墙/水/闭门另一侧的格子上时，钥匙会落在玩家走不到的孤岛里（`P1 复核：不可达`）。
 * 起点用 `ciningStandableAnchor(room, from, foot)` 归一，非法起点返回空集。
 */
export function ciningReachableTiles(
  room: RoomDef,
  from: MapPoint,
  foot: FootBox = KITCHEN_PLAYER_FOOT,
): Set<string> {
  const out = new Set<string>();
  const anchor = ciningStandableAnchor(room, from, foot);
  const seed = worldToTile(room, anchor);
  if (!seed || !canStandAt(room, anchor, foot)) return out;
  const startKey = `${seed.col},${seed.row}`;
  // 锚点如果不是格中心（比如本来就站着的像素点），BFS 仍以它所在格为起点；格中心必须也可站。
  if (!canStandAt(room, tileCenter(room, seed.col, seed.row), foot)) return out;
  out.add(startKey);
  const queue: { col: number; row: number }[] = [seed];
  let cursor = 0;
  while (cursor < queue.length) {
    const cur = queue[cursor];
    cursor += 1;
    if (!cur) continue;
    const neighbours: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dc, dr] of neighbours) {
      const col = cur.col + dc;
      const row = cur.row + dr;
      if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) continue;
      const key = `${col},${row}`;
      if (out.has(key)) continue;
      if (!canStandAt(room, tileCenter(room, col, row), foot)) continue;
      out.add(key);
      queue.push({ col, row });
    }
  }
  return out;
}

/** 某个世界像素点是否落在「与 `from` 连通且真实可站」的区域里。 */
export function ciningIsReachableFrom(
  room: RoomDef,
  from: MapPoint,
  at: MapPoint,
  foot: FootBox = KITCHEN_PLAYER_FOOT,
): boolean {
  const tile = worldToTile(room, at);
  if (!tile || !canStandAt(room, at, foot)) return false;
  return ciningReachableTiles(room, from, foot).has(`${tile.col},${tile.row}`);
}

/**
 * 背刺持钥者后钥匙掉在哪：**真实可站** + **与东院固定回退点连通**，否则回退到东院固定点。
 *
 * 1. 脚边像素自己站得住（`canStandAt(..., foot)`）且所在格与 `fallback` 连通 → 掉在脚边；
 * 2. 否则退到所在格中心（同样要可站 + 连通）；
 * 3. 否则在所在格 ±2 圈里找最近的可站且连通格；
 * 4. 都不行 → `ciningStandableAnchor(room, fallback, foot)`（东院固定可达点，`fallback:true`）。
 *
 * 这样怪死在墙/水/闭门另一侧也不会把钥匙落进孤岛；读档/返场时用同一个函数重算 → 结果一致。
 */
export function ciningKeyDropPoint(
  room: RoomDef,
  at: MapPoint,
  fallback: MapPoint,
  foot: FootBox = KITCHEN_PLAYER_FOOT,
): CiningKeyDropPlan {
  const anchor = ciningStandableAnchor(room, fallback, foot);
  const reachable = ciningReachableTiles(room, anchor, foot);
  const withinReachable = (point: MapPoint): boolean => {
    const tile = worldToTile(room, point);
    return tile !== null && reachable.has(`${tile.col},${tile.row}`) && canStandAt(room, point, foot);
  };
  if (withinReachable(at)) return { position: { x: at.x, y: at.y }, fallback: false };
  const origin = worldToTile(room, at);
  if (origin && reachable.size > 0) {
    const originCenter = tileCenter(room, origin.col, origin.row);
    if (withinReachable(originCenter)) return { position: originCenter, fallback: false };
    for (let radius = 1; radius <= 2; radius += 1) {
      let best: MapPoint | null = null;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let row = origin.row - radius; row <= origin.row + radius; row += 1) {
        for (let col = origin.col - radius; col <= origin.col + radius; col += 1) {
          if (Math.max(Math.abs(col - origin.col), Math.abs(row - origin.row)) !== radius) continue;
          const center = tileCenter(room, col, row);
          if (!reachable.has(`${col},${row}`)) continue;
          if (!canStandAt(room, center, foot)) continue;
          const distance = Math.hypot(center.x - at.x, center.y - at.y);
          if (distance < bestDistance) {
            best = center;
            bestDistance = distance;
          }
        }
      }
      if (best) return { position: best, fallback: false };
    }
  }
  return { position: anchor, fallback: true };
}

/** 地面可拾取物：关键物（铜钥）优先于普通战利品。 */
export type CiningPickupKind = 'key' | 'loot';

export interface CiningPickupTarget<T> {
  readonly kind: CiningPickupKind;
  readonly at: MapPoint;
  readonly ref: T;
  readonly distanceTiles: number;
}

const PICKUP_RANK: Readonly<Record<CiningPickupKind, number>> = { key: 0, loot: 1 };

/**
 * 玩家脚下能拾取哪一件：先关键物、再普通掉落，同类按距离。
 *
 * 只返回半径内的；场景把「机关交互」排在它前面（契约优先级 10 < 20）。
 */
export function pickCiningPickup<T>(
  candidates: readonly Omit<CiningPickupTarget<T>, 'distanceTiles'>[],
  player: MapPoint,
  tileSize: number,
  rangeTiles = CINING_PICKUP_TILES,
  room?: RoomDef,
): CiningPickupTarget<T> | null {
  const tile = Math.max(1, tileSize);
  const limit = Math.max(0, rangeTiles) * tile;
  let best: CiningPickupTarget<T> | null = null;
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.at.x - player.x, candidate.at.y - player.y);
    if (distance > limit) continue;
    // 隔墙不能拿：给了房间时，玩家与地面物之间必须无遮挡（与视野/视锥同一个 `hasLineOfSight`）。
    if (room && !hasLineOfSight(room, player, candidate.at)) continue;
    const ranked: CiningPickupTarget<T> = {
      ...candidate,
      distanceTiles: distance / tile,
    };
    if (
      best === null ||
      PICKUP_RANK[ranked.kind] < PICKUP_RANK[best.kind] ||
      (PICKUP_RANK[ranked.kind] === PICKUP_RANK[best.kind] && distance < best.distanceTiles * tile)
    ) {
      best = ranked;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ 战斗返场（清怪真值对齐） */

/**
 * 把「这次已确认清掉」的 id 并进 `cleared`（去重、保序）。
 *
 * 战斗/背刺两条路都走它；`state.cleared` 是唯一清怪真值（C5 契约），
 * 重映射影 id 永远不进这个数组。
 */
export function mergeCiningCleared(
  cleared: readonly string[],
  added: readonly string[],
): string[] {
  const merged = [...cleared];
  const seen = new Set(merged);
  for (const id of added) {
    if (typeof id !== 'string' || id.length === 0) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged;
}

/** 便利：这只怪在不在已清名单里。 */
export function isCiningCleared(cleared: readonly string[], id: string): boolean {
  return cleared.includes(id);
}
