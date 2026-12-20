import {
  DEFAULT_INTERACT_RADIUS,
  type FootBlockerRect,
  type FootBox,
  type InteractableDef,
  type MapPoint,
  type RoomDef,
  type RoomTile,
  type TileChar,
} from '../types';

const VALID_TILES = new Set<string>(['#', '.', '~', 'P', '=', 'o']);
const WALKABLE = new Set<string>(['.', '~', 'P', '=']);

export function tileAt(room: RoomDef, col: number, row: number): RoomTile | null {
  if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) return null;
  const line = room.ascii[row];
  const char = line?.[col];
  if (char === undefined || !VALID_TILES.has(char)) return null;
  return { col, row, char: char as TileChar };
}

export function isWalkableTile(room: RoomDef, col: number, row: number): boolean {
  const tile = tileAt(room, col, row);
  return tile !== null && WALKABLE.has(tile.char);
}

/** 设计坐标 → tile 坐标；越界返回 null。 */
export function worldToTile(room: RoomDef, point: MapPoint): { col: number; row: number } | null {
  const col = Math.floor((point.x - room.origin.x) / room.tileSize);
  const row = Math.floor((point.y - room.origin.y) / room.tileSize);
  if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) return null;
  return { col, row };
}

/** tile 中心的设计坐标。 */
export function tileCenter(room: RoomDef, col: number, row: number): MapPoint {
  return {
    x: room.origin.x + col * room.tileSize + room.tileSize / 2,
    y: room.origin.y + row * room.tileSize + room.tileSize / 2,
  };
}

export function isWalkableAt(room: RoomDef, point: MapPoint): boolean {
  const tile = worldToTile(room, point);
  return tile !== null && isWalkableTile(room, tile.col, tile.row);
}

/**
 * 脚盒（含 padding）压进的第一块 `room.footBlockers` 矩形；没有返回 null。
 *
 * 与 `canStandAt()`、敌人移动（`enemy-motion.ts`）共用这一份 AABB 判定：
 * 慈宁宫半桥两侧石栏的禁区来自 `cining-bridge-geometry.ts`，判定与美术摆放同源。
 */
export function blockerAtPoint(
  room: RoomDef,
  feet: MapPoint,
  foot: FootBox,
): FootBlockerRect | null {
  const blockers = room.footBlockers;
  if (!blockers || blockers.length === 0) return null;
  const pad = foot.padding ?? 0;
  const half = foot.width / 2;
  const left = feet.x - half - pad;
  const right = feet.x + half + pad;
  const top = feet.y - foot.height - pad;
  const bottom = feet.y + pad;
  for (const blocker of blockers) {
    if (right > blocker.left && left < blocker.right && bottom > blocker.top && top < blocker.bottom) {
      return blocker;
    }
  }
  return null;
}

/** 四角 + 底边中点；脚底盒完全落在可走格上才算站得住。 */
export function canStandAt(room: RoomDef, feet: MapPoint, foot: FootBox): boolean {
  const pad = foot.padding ?? 0;
  const half = foot.width / 2;
  const left = feet.x - half - pad;
  const right = feet.x + half + pad;
  const top = feet.y - foot.height - pad;
  const bottom = feet.y + pad;

  const probes: readonly MapPoint[] = [
    { x: left, y: top },
    { x: right, y: top },
    { x: left, y: bottom },
    { x: right, y: bottom },
    { x: feet.x, y: bottom },
  ];
  for (const probe of probes) {
    if (!isWalkableAt(room, probe)) return false;
  }
  // 格子可走但地面有不可踩的视觉结构（慈宁宫半桥两侧石栏）：整个脚盒（含 padding）不得压入。
  return blockerAtPoint(room, feet, foot) === null;
}

export function interactableCenter(room: RoomDef, item: InteractableDef): MapPoint {
  return tileCenter(room, item.at[0], item.at[1]);
}

export function distance(a: MapPoint, b: MapPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 最近的可交互物；没有进入半径的返回 null。 */
export function findInteractableNear(
  room: RoomDef,
  feet: MapPoint,
  radiusOverride?: number,
): InteractableDef | null {
  let best: InteractableDef | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of room.interactables) {
    const radius = radiusOverride ?? item.radius ?? DEFAULT_INTERACT_RADIUS;
    const dist = distance(feet, interactableCenter(room, item));
    if (dist <= radius && dist < bestDistance) {
      best = item;
      bestDistance = dist;
    }
  }
  return best;
}

/**
 * 带「当前目标优先」的交互点选择（寝室探索用）。
 *
 * 目标交互点在自身半径内就优先于更近的风味交互（例如找手机阶段站在书桌前，
 * 手机比小说远一点但仍该命中手机）。**但这依赖数据上目标半径不覆盖其它交互点的
 * 有效站位**：半径写大了会把整片书桌/窗前沿都抢走（2026-12-16 用户实机报的
 * 「叫醒郑卿判定范围太大，上面的交互点都无法交互」）。改动半径必须跑
 * `test/map-room.test.ts` 的「目标优先不抢书桌/窗前沿」护栏。
 */
export function pickInteractableNear(
  room: RoomDef,
  feet: MapPoint,
  targetId?: string | null,
): InteractableDef | null {
  const base = findInteractableNear(room, feet);
  if (!targetId) return base;
  const target = room.interactables.find((item) => item.id === targetId);
  if (!target) return base;
  const at = interactableCenter(room, target);
  const radius = target.radius ?? DEFAULT_INTERACT_RADIUS;
  return distance(feet, at) <= radius ? target : base;
}

function walkableNeighbors(room: RoomDef, col: number, row: number): boolean {
  return (
    isWalkableTile(room, col - 1, row) ||
    isWalkableTile(room, col + 1, row) ||
    isWalkableTile(room, col, row - 1) ||
    isWalkableTile(room, col, row + 1)
  );
}

/** 从出生点做 BFS，返回可达的可走格集合（key = `col,row`）。 */
export function reachableTiles(room: RoomDef): ReadonlySet<string> {
  const start = room.spawn.at;
  if (!isWalkableTile(room, start[0], start[1])) return new Set<string>();

  const seen = new Set<string>();
  const queue: [number, number][] = [[start[0], start[1]]];
  seen.add(`${start[0]},${start[1]}`);

  while (queue.length > 0) {
    const next = queue.shift();
    if (!next) break;
    const [col, row] = next;
    const candidates: readonly [number, number][] = [
      [col - 1, row],
      [col + 1, row],
      [col, row - 1],
      [col, row + 1],
    ];
    for (const [c, r] of candidates) {
      const key = `${c},${r}`;
      if (seen.has(key) || !isWalkableTile(room, c, r)) continue;
      seen.add(key);
      queue.push([c, r]);
    }
  }
  return seen;
}

/** 交互点是否至少在相邻一格可站；用于「床/柜子本体不可走」的房间。 */
export function interactableReachable(room: RoomDef, item: InteractableDef): boolean {
  const [col, row] = item.at;
  if (isWalkableTile(room, col, row)) return true;
  return walkableNeighbors(room, col, row);
}

/**
 * 构建期 / 单测校验。返回空数组表示通过。
 * 规则只覆盖本期数据需要的最小集合，后续接多房间时再扩展。
 */
export function validateRoom(room: RoomDef): string[] {
  const errors: string[] = [];
  const [cols, rows] = room.size;

  if (cols <= 0 || rows <= 0) errors.push('size 必须为正整数');
  if (room.tileSize <= 0) errors.push('tileSize 必须为正整数');
  if (room.ascii.length !== rows) {
    errors.push(`ascii 行数 ${room.ascii.length} 与 size[1]=${rows} 不一致`);
  }

  let spawnCount = 0;
  for (let row = 0; row < room.ascii.length; row += 1) {
    const line = room.ascii[row] ?? '';
    if (line.length !== cols) {
      errors.push(`第 ${row} 行长度 ${line.length} 与 size[0]=${cols} 不一致`);
    }
    for (let col = 0; col < line.length; col += 1) {
      const char = line[col] ?? '';
      if (!VALID_TILES.has(char)) {
        errors.push(`(${col},${row}) 非法字符：${JSON.stringify(char)}`);
      }
      if (char === 'P') spawnCount += 1;
      if (row === 0 || row === rows - 1 || col === 0 || col === cols - 1) {
        if (char !== '#' && char !== '=') {
          errors.push(`(${col},${row}) 边界必须是 # 或 =，当前为 ${JSON.stringify(char)}`);
        }
      }
    }
  }

  if (spawnCount !== 1) errors.push(`P 出生点必须恰好一个，当前 ${spawnCount} 个`);
  const [spawnCol, spawnRow] = room.spawn.at;
  if (tileAt(room, spawnCol, spawnRow)?.char !== 'P') {
    errors.push(`spawn.at=(${spawnCol},${spawnRow}) 必须落在 P 上`);
  }
  if (!isWalkableTile(room, spawnCol, spawnRow)) errors.push('出生点必须可走');

  const ids = new Set<string>();
  for (const item of room.interactables) {
    if (ids.has(item.id)) errors.push(`交互点 id 重复：${item.id}`);
    ids.add(item.id);
    const [col, row] = item.at;
    if (col < 0 || row < 0 || col >= cols || row >= rows) {
      errors.push(`交互点 ${item.id} 越界：(${col},${row})`);
      continue;
    }
    if (!interactableReachable(room, item)) {
      errors.push(`交互点 ${item.id} 周围没有可走格`);
    }
  }

  const reachable = reachableTiles(room);
  for (const item of room.interactables) {
    const [col, row] = item.at;
    const neighbors: readonly [number, number][] = [
      [col, row],
      [col - 1, row],
      [col + 1, row],
      [col, row - 1],
      [col, row + 1],
    ];
    if (!neighbors.some(([c, r]) => reachable.has(`${c},${r}`))) {
      errors.push(`交互点 ${item.id} 从出生点不可达`);
    }
  }

  validatePatrols(room, reachable, errors);
  validateHides(room, reachable, errors);
  validateTriggers(room, errors);

  return errors;
}

function validatePatrols(
  room: RoomDef,
  reachable: ReadonlySet<string>,
  errors: string[],
): void {
  const ids = new Set<string>();
  for (const patrol of room.patrols ?? []) {
    if (ids.has(patrol.id)) errors.push(`巡逻 id 重复：${patrol.id}`);
    ids.add(patrol.id);

    if (patrol.path.length === 0) {
      errors.push(`巡逻 ${patrol.id} 路径为空`);
      continue;
    }
    if (patrol.speed < 0) errors.push(`巡逻 ${patrol.id} 速度不能为负`);
    if (patrol.vision.fovDeg <= 0 || patrol.vision.fovDeg > 360) {
      errors.push(`巡逻 ${patrol.id} 视野角度越界：${patrol.vision.fovDeg}`);
    }
    if (patrol.vision.rangeTiles <= 0) {
      errors.push(`巡逻 ${patrol.id} 视野距离必须为正`);
    }

    for (const [col, row] of patrol.path) {
      if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) {
        errors.push(`巡逻 ${patrol.id} 路径点越界：(${col},${row})`);
        continue;
      }
      if (!isWalkableTile(room, col, row)) {
        errors.push(`巡逻 ${patrol.id} 路径点不可走：(${col},${row})`);
      }
      if (!reachable.has(`${col},${row}`)) {
        errors.push(`巡逻 ${patrol.id} 路径点从出生点不可达：(${col},${row})`);
      }
    }

    if (patrol.path.length === 1) continue;
    for (let index = 0; index < patrol.path.length; index += 1) {
      const from = patrol.path[index];
      const to = patrol.path[(index + 1) % patrol.path.length];
      if (!from || !to) continue;
      if (from[0] !== to[0] && from[1] !== to[1]) {
        errors.push(`巡逻 ${patrol.id} 路径段必须横/竖：(${from[0]},${from[1]})→(${to[0]},${to[1]})`);
        continue;
      }
      const stepCol = Math.sign(to[0] - from[0]);
      const stepRow = Math.sign(to[1] - from[1]);
      let col = from[0];
      let row = from[1];
      while (col !== to[0] || row !== to[1]) {
        col += stepCol;
        row += stepRow;
        if (!isWalkableTile(room, col, row)) {
          errors.push(`巡逻 ${patrol.id} 路径段穿过障碍：(${col},${row})`);
          break;
        }
      }
    }
  }
}

function validateHides(
  room: RoomDef,
  reachable: ReadonlySet<string>,
  errors: string[],
): void {
  const ids = new Set<string>();
  for (const hide of room.hides ?? []) {
    if (ids.has(hide.id)) errors.push(`躲藏点 id 重复：${hide.id}`);
    ids.add(hide.id);
    const [col, row] = hide.at;
    if (col < 0 || row < 0 || col >= room.size[0] || row >= room.size[1]) {
      errors.push(`躲藏点 ${hide.id} 越界：(${col},${row})`);
      continue;
    }
    if (!isWalkableTile(room, col, row)) {
      errors.push(`躲藏点 ${hide.id} 的站位格不可走：(${col},${row})`);
    }
    if (!reachable.has(`${col},${row}`)) {
      errors.push(`躲藏点 ${hide.id} 从出生点不可达`);
    }
    if (hide.enterMs < 0 || hide.exitMs < 0) {
      errors.push(`躲藏点 ${hide.id} 的进入/退出时间不能为负`);
    }
  }
}

function validateTriggers(room: RoomDef, errors: string[]): void {
  const ids = new Set<string>();
  for (const trigger of room.triggers ?? []) {
    if (ids.has(trigger.id)) errors.push(`触发区 id 重复：${trigger.id}`);
    ids.add(trigger.id);
    const [c0, r0, c1, r1] = trigger.rect;
    if (c0 > c1 || r0 > r1) {
      errors.push(`触发区 ${trigger.id} 的 rect 必须 c0<=c1、r0<=r1`);
      continue;
    }
    if (c0 < 0 || r0 < 0 || c1 >= room.size[0] || r1 >= room.size[1]) {
      errors.push(`触发区 ${trigger.id} 越界：(${c0},${r0},${c1},${r1})`);
    }
  }
}
