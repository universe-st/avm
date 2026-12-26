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

const store = new Map<string, KitchenFogMemory>();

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
  for (const memory of store.values()) {
    memory.tiles.clear();
    memory.mask = null;
  }
}

/** 存遮罩像素；尺寸由调用方保证（同一房间的暗幕分辨率固定）。 */
export function rememberFogMask(roomId: string, mask: ImageData | null): void {
  const memory = fogMemoryFor(roomId);
  memory.mask = mask;
}
