/**
 * 御膳房「已探索」的跨场景记忆（2026-11-29 用户要求）。
 *
 * 为什么需要它：迷雾/暗幕是**场景实例**里的状态（`explored` 集合 + 一张遮罩 canvas），
 * 战斗会换场景、回来时场景重建 → 探索过的区域又黑回去。用户要的是
 * 「已经探索过的地方的阴影消失状态应该保持，即便战斗胜利之后返回场景」。
 *
 * 做法：房间级的模块级存储——
 * - `tiles`：`col,row` 集合，地图面板直接用它判断哪格是黑的；
 * - `mask`：探索遮罩的 ImageData（八分之一分辨率的累计白度），重建场景时**原样贴回去**，
 *   比按格重画柔边圆更准也更快（一次 putImageData）。
 *
 * 生命周期：
 * - 同一次运行内：进入御膳房（非「战斗回来 / 读档」）时清空；战斗返场/返回场景保留；
 * - 跨进程：已探索格（不存像素）随正式存档 v1 的可选字段 `kitchenExplored` 持久化
 *   （2026-12-26 邮件 uid=279），读档由 `adoptKitchenFogMemory()` 清旧记忆后并入存档格，
 *   暗幕按格补柔边圆重画；开新游戏/新周目时由 `clearAllFogMemory()` 清空；
 *   预览不写盘，且在进入/离开预览时清掉自己的房间记忆。
 */

export interface KitchenFogMemory {
  /** `col,row` 集合；场景拿到的就是这一份引用，`add` 即持久化。 */
  readonly tiles: Set<string>;
  /** 遮罩像素（`exploredCanvas` 的 ImageData）；没有则按格重画柔边圆兜底。 */
  mask: ImageData | null;
}

/**
 * 房间级雾记忆按「存档代次」隔离：
 * - 同一周目内跨战斗/跨地图返回时保留（代次不变）；
 * - 成功读档/开新周目时换新代次，旧周目的已探索集合与遮罩像素不会带进新周目；
 * - 读档事务开始前开一个隔离代次，目标场景创建/首帧期间写入的新代次记忆
 *   在事务失败时随旧代次 Map 一起整体回滚。
 */
let store = new Map<string, KitchenFogMemory>();
let generation = 0;

export function fogMemoryGeneration(): number {
  return generation;
}

export interface FogMemoryTransaction {
  readonly previousStore: ReadonlyMap<string, KitchenFogMemory>;
  readonly previousGeneration: number;
  active: boolean;
}

let activeTransaction: FogMemoryTransaction | null = null;

/** 读档/新周目事务开始时切换到空的新代次，并返回失败时恢复旧代次的凭据。 */
export function beginFogMemoryTransaction(): FogMemoryTransaction {
  if (activeTransaction !== null) {
    throw new Error('雾记忆事务不可重入：上一个读档/新游戏事务尚未提交或回滚');
  }
  const token: FogMemoryTransaction = {
    previousStore: store,
    previousGeneration: generation,
    active: true,
  };
  generation += 1;
  store = new Map();
  activeTransaction = token;
  return token;
}

/** 事务成功：保留场景期间写入的新代次记忆，丢弃旧代次。 */
export function commitFogMemoryTransaction(token: FogMemoryTransaction): void {
  if (!token.active) return;
  token.active = false;
  if (activeTransaction === token) activeTransaction = null;
}

/** 事务失败：恢复旧代次与旧 Map 引用，场景期间新建的雾记忆一并丢弃。 */
export function rollbackFogMemoryTransaction(token: FogMemoryTransaction): void {
  if (!token.active) return;
  token.active = false;
  store = token.previousStore as Map<string, KitchenFogMemory>;
  generation = token.previousGeneration;
  if (activeTransaction === token) activeTransaction = null;
}

/** 取（或创建）某个房间的探索记忆。同一个房间永远返回同一个 `tiles` 引用。 */
export function fogMemoryFor(roomId: string): KitchenFogMemory {
  const existing = store.get(roomId);
  if (existing) return existing;
  const created: KitchenFogMemory = { tiles: new Set<string>(), mask: null };
  store.set(roomId, created);
  return created;
}

/** 只读快照（地图面板/测试用），不暴露可变引用。 */
export function exploredTilesFor(roomId: string): ReadonlySet<string> {
  return fogMemoryFor(roomId).tiles;
}

/** 重新进入房间（不是战斗回来/读档）时清空。 */
export function clearFogMemory(roomId: string): void {
  const memory = fogMemoryFor(roomId);
  memory.tiles.clear();
  memory.mask = null;
}

/** 新游戏 / 新周目：清掉所有房间（御膳房、慈宁宫）的模块级探索记忆与遮罩像素。 */
export function clearAllFogMemory(): void {
  // 换新代次，旧代次条目整体作废（即使调用方还持有旧 memory 引用也不再生效）。
  generation += 1;
  store = new Map();
}

/** 存遮罩像素；尺寸由调用方保证（同一房间的暗幕分辨率固定）。 */
export function rememberFogMask(roomId: string, mask: ImageData | null): void {
  const memory = fogMemoryFor(roomId);
  memory.mask = mask;
}
