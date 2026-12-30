import type Phaser from 'phaser';
import { distance, tileCenter } from '../../../map/core/room';
import { tileKey } from '../../../map/core/vision';
import type { MapPoint, RoomDef } from '../../../map/types';
import type { ChestResult } from '../../../rpg/chest-rewards';
import { characterDepth } from '../../../render/layers';
import { ChestView } from '../../../world/chest-view';
import {
  FIELD_CHEST_EXPLORED_ALPHA,
  FIELD_CHEST_RADIUS,
  canReachFieldChest,
  chestFeetY,
  fieldChestVisible,
} from './chest-field';

/**
 * 通用宝箱场景层（宝箱精灵 + 视野三态 + 最近可达交互 + 原子开箱后的表现）。
 *
 * 现有 `CiningChests` / `KunningChests` 都是它的薄包装，只注入各自的 defs、上下文与 bag 开箱函数：
 * - 构建 `ChestView`（脚底锚点 + `characterDepth(feetY, maxFeetY)` + 初始已开态）；
 * - `syncState`：当前视野全亮、探索记忆里仅已开箱半透明保留、未知不画；
 * - `action()`：当前视野内未开 + 120px 内 + 视线畅通，多箱取最近；默认文案「打开宝箱」/ 优先级 30；
 * - `open`：成功才 `playOpen(rewards, { reduced })` + `changed()` + `sync()`；失败仅 `notify`。
 */

/** 宝箱定义的最小契约（地图数据可带额外字段，用 `idOf` / `atOf` 读取）。 */
export interface FieldChestDef {
  readonly id: string;
  readonly at: readonly [number, number];
}

/** 只依赖位置读取的玩家契约（`PlayerActor` 结构兼容）。 */
export interface FieldChestPlayer {
  readonly position: { readonly x: number; readonly y: number };
}

export interface FieldChestView<Chest extends object = FieldChestDef> {
  readonly def: Chest;
  /** 世界设计像素：宝箱中心。 */
  readonly center: MapPoint;
  readonly tileKey: string;
  readonly view: ChestView;
  readonly image: Phaser.GameObjects.Image;
}

/** 与慈宁宫 `CiningAction` / 坤宁宫 `KunningAction` 结构兼容。 */
export interface FieldChestAction {
  readonly label: string;
  readonly at: MapPoint;
  readonly priority: number;
  readonly run: () => void;
}

export interface FieldChestsOptions<Chest extends object> {
  readonly defs: readonly Chest[];
  readonly scene: Phaser.Scene;
  /** 当前房间；传函数则在构造与每次 `action()` 时读取最新房间（动态开关房间）。 */
  readonly room: RoomDef | (() => RoomDef);
  /** 初始已开集合（通常来自周目）。 */
  readonly initialOpened?: Iterable<string>;
  /** 当前视野格键读取（场景每 100ms 更新，模块只读）。 */
  readonly visible: () => ReadonlySet<string>;
  /** 探索记忆格键读取。 */
  readonly explored: () => ReadonlySet<string>;
  /** 玩家位置读取；传函数每次 `action()` 取当前玩家/位置。 */
  readonly player:
    | FieldChestPlayer
    | null
    | undefined
    | (() => FieldChestPlayer | null | undefined);
  readonly reduced: boolean;
  /** 周目真值：该箱是否已领取（`open` 时防重复提交）。 */
  readonly isOpened: (id: string) => boolean;
  /** 原子提交开箱（如 `bag.openCiningChest(id, CINING_CHESTS)`），返回 `ChestResult`。 */
  readonly open: (id: string) => ChestResult;
  readonly notify: (text: string) => void;
  readonly changed: () => void;
  /** 脚底排序用：地图总高度（设计 px）。 */
  readonly maxFeetY: number;
  /** 交互动作标签；默认 `'打开宝箱'`。 */
  readonly label?: string;
  /** 交互优先级（数字小的先）；默认 `30`。 */
  readonly priority?: number;
  /** 交互半径；默认 `FIELD_CHEST_RADIUS`（120）。 */
  readonly radius?: number;
  /** 探索记忆里已开箱的透明度；默认 `FIELD_CHEST_EXPLORED_ALPHA`（0.55）。 */
  readonly exploredAlpha?: number;
  /** 稳定 id 读取；默认 `def.id`。 */
  readonly idOf?: (def: Chest) => string;
  /** 格坐标读取；默认 `def.at`。 */
  readonly atOf?: (def: Chest) => readonly [number, number];
}

export class FieldChests<Chest extends object = FieldChestDef> {
  private readonly views: FieldChestView<Chest>[] = [];
  private readonly opened: Set<string>;
  private readonly label: string;
  private readonly priority: number;
  private readonly radius: number;
  private readonly exploredAlpha: number;
  private readonly idOf: (def: Chest) => string;
  private readonly atOf: (def: Chest) => readonly [number, number];
  private destroyed = false;

  constructor(private readonly options: FieldChestsOptions<Chest>) {
    this.opened = new Set(options.initialOpened ?? []);
    this.label = options.label ?? '打开宝箱';
    this.priority = options.priority ?? 30;
    this.radius = options.radius ?? FIELD_CHEST_RADIUS;
    this.exploredAlpha = options.exploredAlpha ?? FIELD_CHEST_EXPLORED_ALPHA;
    this.idOf = options.idOf ?? ((def) => (def as FieldChestDef).id);
    this.atOf = options.atOf ?? ((def) => (def as FieldChestDef).at);
    const room = this.room();
    for (const def of options.defs) {
      const id = this.idOf(def);
      const at = this.atOf(def);
      const center = tileCenter(room, at[0], at[1]);
      const feetY = chestFeetY(center.y, room.tileSize);
      const view = new ChestView({
        scene: options.scene,
        x: center.x,
        y: feetY,
        depth: characterDepth(feetY, options.maxFeetY),
        opened: this.opened.has(id),
        reduced: options.reduced,
        id,
      });
      this.views.push({
        def,
        center,
        tileKey: tileKey(at[0], at[1]),
        view,
        image: view.image,
      });
    }
    this.sync();
  }

  /** 每帧：按可见/已探索/已开状态收敛贴图与显隐。幂等、廉价。 */
  update(): void {
    if (this.destroyed) return;
    this.sync();
  }

  private sync(): void {
    const visible = this.options.visible();
    const explored = this.options.explored();
    for (const view of this.views) {
      const id = this.idOf(view.def);
      const opened = this.opened.has(id);
      const show = fieldChestVisible(view.tileKey, opened, visible, explored);
      // 当前视野：全亮；只在探索记忆里（已开箱）：半透明压亮。
      // 动画进行中由 ChestView 保持连续帧；`syncState` 不会用 open 静帧覆盖它。
      view.view.syncState(opened, {
        visible: show,
        alpha: visible.has(view.tileKey) ? 1 : this.exploredAlpha,
        tint: null,
      });
    }
  }

  /**
   * 当前可开的宝箱动作（半径内、视线无遮挡、当前视野内、未打开）。
   * 多个同时满足时取最近的；默认优先级 30（机关 10 / 地面钥匙 20 先于开箱）。
   */
  action(): FieldChestAction | null {
    if (this.destroyed) return null;
    const player = this.player();
    if (!player) return null;
    const feet = player.position;
    const room = this.room();
    const visible = this.options.visible();
    let best: FieldChestView<Chest> | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const view of this.views) {
      const id = this.idOf(view.def);
      if (this.opened.has(id)) continue;
      if (!visible.has(view.tileKey)) continue;
      if (!canReachFieldChest(room, feet, view.center, this.radius)) continue;
      const d = distance(feet, view.center);
      if (d < bestDistance) {
        best = view;
        bestDistance = d;
      }
    }
    if (!best) return null;
    const target = best;
    return {
      label: this.label,
      at: target.center,
      priority: this.priority,
      run: () => this.open(target),
    };
  }

  /** 真正开箱：单次提交；失败（重复/超 99/写盘失败）整箱保持未开，只提示。 */
  private open(view: FieldChestView<Chest>): void {
    if (this.destroyed) return;
    const id = this.idOf(view.def);
    if (this.opened.has(id) || this.options.isOpened(id)) return;
    const result = this.options.open(id);
    this.options.notify(result.message);
    if (!result.ok) return;
    this.opened.add(id);
    // 提交成功后才有表现：连续开盖 + 光效 + 开箱音 + 寝室同款「获得物品」卡片（多件排队）。
    view.view.playOpen(result.rewards, { reduced: this.options.reduced });
    // 雾/房间/存档一起刷新（预览模式 FieldBag 只写内存样本）。
    this.options.changed();
    this.sync();
  }

  /** 只读：已打开的箱子 id（调试/验收用）。 */
  openedIds(): readonly string[] {
    return [...this.opened];
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const view of this.views) view.view.destroy();
    this.views.length = 0;
  }

  private room(): RoomDef {
    const room = this.options.room;
    return typeof room === 'function' ? room() : room;
  }

  private player(): FieldChestPlayer | null {
    const player = this.options.player;
    const resolved = typeof player === 'function' ? player() : player;
    return resolved ?? null;
  }
}
