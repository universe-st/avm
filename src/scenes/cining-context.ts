import type Phaser from 'phaser';
import type { PlayerActor } from '../actors/player-actor';
import type { FieldBag } from '../app/field-bag';
import type { VisionPolygon } from '../map/core/vision';
import type { Facing, MapPoint, RoomDef } from '../map/types';

/**
 * 慈宁宫（C2 探索场景）的**共享上下文**。
 *
 * 这份文件是并行实现的唯一对接面：C1 房间数据、C3 敌人、C4 机关、C5 宝箱/周目状态、
 * C6 宫苑表现、flow 白雾全部只读同一个 `CiningContext` 实例。场景是唯一的创建者与
 * 唯一的状态提交者（`changed()`），模块不得自己缓存第二份 `CiningState`。
 *
 * 约定：
 * - 本文件的**类型**是契约，实现真值分布在各自文件里：
 *   `src/app/cining-state.ts`（C5）、`src/map/rooms/ch01-cining.ts`（C1）、
 *   `src/world/cining-*.ts`（C3/C4/C5/C6/flow）。
 * - 坐标一律「世界设计像素」（`MapPoint`）；`RoomDef` 数组坐标是零基 `[列, 行]`。
 * - 场景只在自由探索里调用 `update()`；菜单/地图/转场/战斗期间整块不推进。
 * - 预览（`preview === true`）不写存档/进度；随机走 `src/dev/random.ts` 的 seed。
 */

/**
 * 慈宁宫周目状态（可变字段）。**类型真值在 C5 的 `src/app/cining-state.ts`**，
 * 这里只做 re-export，避免两份定义漂移。字段语义见该文件与 `docs/CINING-IMPLEMENTATION.md`。
 */
import type { CiningState } from '../app/cining-state';
export type { CiningState };
import type { CiningGuideEvent } from '../story/ch01-cining-guide';
/** 解谜引导的瞬时交互事件（照镜被拒 / 无钥开锁被拒）；常驻触发由场景按状态与位置收敛。 */
export type { CiningGuideEvent };

/** 一场探索内的可交互动作（机关 / 拾取 / 宝箱都返回它）。 */
export interface CiningAction {
  /** 底部交互键的动作名（不含键位；桌面键位由 `interactHint()` 补）。 */
  readonly label: string;
  /** 动作锚点（世界设计像素）；场景据此算「够不够近」与金圈位置。 */
  readonly at: MapPoint;
  /** 执行动作。场景只在玩家真的按下交互/攻击键时调用。 */
  readonly run: () => void;
  /**
   * 同帧多个动作都在半径内时的优先级：数字小的先。
   * 契约排序是 机关 10 < 地面拾取 20 < 宝箱 30；省略按 100 处理。
   */
  readonly priority?: number;
}

/** 慈宁宫的战斗舞台 id（C3 战斗侧登记，场景只透传）。 */
export { CH01_CINING_BATTLE_ID as CINING_BATTLE_ID } from '../battle/data/cining-battle';

/**
 * 战斗往返契约的**类型真值在 C3 的战斗侧**（`src/battle/data/cining-encounter.ts`），
 * 这里只做 re-export + 组合，避免场景与战斗各写一份。
 */
export type {
  CiningBattleLaunch,
  CiningBattlePoint,
  CiningBattleReturn,
  CiningCarry,
  CiningEncounterInput,
} from '../battle/data/cining-encounter';

import type {
  CiningBattleLaunch,
  CiningBattlePoint,
  CiningBattleReturn,
  CiningCarry,
  CiningEncounterInput,
} from '../battle/data/cining-encounter';

/**
 * 模块（C3 enemies）请求进战时交给场景的战况；场景补 `encounterId / returnTo / preview / seed`。
 *
 * 等价于 `CiningBattleLaunch` 去掉由场景统一填的四个字段，再加返场落点。
 */
export type CiningBattleRequest = CiningEncounterInput & {
  readonly point?: CiningBattlePoint;
};

/** 战斗/失败返回慈宁宫时的重入 payload（= battle 侧的 `CiningBattleReturn`，含 `carry?`）。 */
export type CiningReturnData = CiningBattleReturn;

/** 场景把请求补成完整 launch（唯一映射点，别在场景里再手拼一次）。 */
export function toCiningBattleLaunch(
  request: CiningBattleRequest,
  options: { readonly preview: boolean; readonly seed: number; readonly carry?: CiningCarry },
): CiningBattleLaunch {
  return {
    encounterId: 'battle.ch01.cining',
    encounter: {
      chasers: request.chasers,
      ...(request.kinds ? { kinds: request.kinds } : {}),
      ...(request.initiative === undefined ? {} : { initiative: request.initiative }),
      ...(request.chase === undefined ? {} : { chase: request.chase }),
      ...(request.keyHolder === undefined ? {} : { keyHolder: request.keyHolder }),
      ...(request.clearedIds ? { clearedIds: request.clearedIds } : {}),
      ...(request.fieldCap === undefined ? {} : { fieldCap: request.fieldCap }),
    },
    returnTo: 'cining',
    resumeAt: 'explore',
    ...(request.point ? { point: request.point } : {}),
    preview: options.preview,
    seed: options.seed,
    ...(options.carry ? { carry: options.carry } : {}),
  };
}

/**
 * 战斗返场归约（纯函数）：把 `CiningReturnData` 合进状态，返回本次实际生效的结果。
 *
 * - **失败**（`victory !== true`）：一只都不清、钥匙不动 —— 已有 `cleared` / 机关 / 箱子原样保留；
 * - **胜利**：`cleared` 累加（去重）进 `state.cleared`；
 * - **钥匙**：只有 `victory && keyEarned` 才置 `hasKey = true` 并清掉地面掉落；
 * - 预览同样归约到内存对象（`FieldBag` 在 preview 下只写样本，不落盘）。
 */
export function applyCiningReturn(
  state: CiningState,
  ret: CiningReturnData,
): { readonly cleared: string[]; readonly keyEarned: boolean } {
  const cleared: string[] = [];
  if (ret.victory === true && Array.isArray(ret.cleared)) {
    for (const id of ret.cleared) {
      if (typeof id !== 'string' || id.length === 0) continue;
      if (cleared.includes(id)) continue;
      cleared.push(id);
      if (!state.cleared.includes(id)) state.cleared.push(id);
    }
  }
  const keyEarned = ret.victory === true && ret.keyEarned === true;
  if (keyEarned) {
    state.hasKey = true;
    state.keyDrop = null;
  }
  return { cleared, keyEarned };
}

/** 一次视野结果：场景算几何，雾只负责画。 */
export interface CiningFogView {
  readonly polygon: VisionPolygon;
  readonly visible: ReadonlySet<string>;
  readonly explored: ReadonlySet<string>;
  readonly at: MapPoint;
  readonly facing: Facing;
  readonly heading: number;
}

/**
 * 白雾渲染（flow：`src/world/cining-fog.ts`）。
 *
 * 三态：未访问 = 高密度乳白；走过但当前不可见 = 浅雾 + 压亮；当前视野 = 清楚。
 * 几何与格集合由场景统一算（`castVisionPolygon` + `tilesInPolygon`，与格判定同源），
 * 雾**不得**自己再算一套视野/墙后判定。
 */
export interface CiningFogApi {
  /** 每 100ms 或视野变化时调用一次。 */
  update(view: CiningFogView): void;
  /** 传送 / 读档落点 / 开门换图后强刷。 */
  refresh(): void;
  /** 房间 ASCII 变化（开门/升桥）后更新整张雾的底图。 */
  rebuild(): void;
  destroy(): void;
}

/** C3：巡逻、视锥、背刺善变、遭遇战入口。 */
export interface CiningEnemiesApi {
  update(dtMs: number): void;
  /** 攻击键入口；内部按 `resolveEngagement()` 决定背刺/先手/遭遇。 */
  attack(): void;
  /** 地面关键掉落（双齿铜钥）的拾取动作；没有返回 null。 */
  pickup(): CiningAction | null;
  /** 重映（C4 的漏窗交互触发）：复现掌花太监最后几步，不产生新敌人。 */
  startEcho(): void;
  /** 10 秒善变伪装中的身份名；不在伪装返回 null。 */
  /** 10 秒善变伪装中的内部身份 id（只供逻辑判定，**不要显示给玩家**）；不在伪装返回 null。 */
  readonly disguiseId: string | null;
  /** 善变 HUD 显示名：`CINING_ROOM.patrols` 的 label（重映按掌花太监）；没有标签为 null，绝不回落内部 id。 */
  readonly disguiseLabel?: string | null;
  /** 底部攻击键文案（已含键位/触屏差异）；没有可攻击目标返回 null。 */
  readonly attackLabel: string | null;
  /** 演出/转场/战斗交接期间为真，场景据此冻结世界与控制。 */
  readonly busy: boolean;
  /** 地图级警觉度 0–100（`map/core/exposure` 同源）。 */
  readonly exposure: number;
  /** 调试快照（`__avmCining()` 用）。 */
  debug(): unknown;
  destroy(): void;
}

/** C4：身份门、重映、钥匙门、双闩、四狮、北出口。 */
export interface CiningPuzzlesApi {
  update(dtMs: number): void;
  /** 当前机关交互（半径内）；没有返回 null。 */
  action(): CiningAction | null;
  /** 顶部目标行文案（当前已知目标）。 */
  objective(): string;
  destroy(): void;
}

/** C5：20 个可选宝箱。 */
export interface CiningChestsApi {
  update(): void;
  /** 当前可开的宝箱动作；没有返回 null。 */
  action(): CiningAction | null;
  destroy(): void;
}

/** C6：宫苑地景、分区、海棠三态、局部动效。 */
export interface CiningGardenApi {
  update(dtMs: number): void;
  destroy(): void;
}

/** 模块共享的同一个上下文引用。 */
export interface CiningContext {
  readonly scene: Phaser.Scene;
  /** 当前生效的房间（开关作用后的 `RoomDef`）；`changed()` 会替换它。 */
  room: RoomDef;
  readonly state: CiningState;
  readonly bag: FieldBag;
  readonly player: PlayerActor;
  /** 预览会话：不写存档/进度，随机走 seed。 */
  readonly preview: boolean;
  /** 系统减弱动效偏好。 */
  readonly reduced: boolean;
  /** 本帧当前可见格（`col,row`）；场景每 100ms 更新，模块只读。 */
  visible: Set<string>;
  /**
   * 视野版本号：场景 `updateVision()` 每次发现 visible 集合内容变化（含同大小换格）后 +1；
   * 其他模块只读，用来缓存立物雾态/遮挡，避免每帧重复计算，也不会被复用同一个 Set 的 clear/add 骗过。
   */
  visionRevision?: number;
  /** 探索记忆（只增不减）；场景与地图共用同一份。 */
  readonly explored: Set<string>;
  /** HUD 顶部/提示行短消息（不改目标行）。 */
  notify(text: string): void;
  /** 状态变更后的唯一提交口：重算动态房间、刷新雾、按需要写周目/存档。 */
  changed(): void;
  /** 请求进战斗（转场由场景负责）。返回 false 表示当前不可进（转场中/预览限制）。 */
  battle(request: CiningBattleRequest): boolean;
  /** 世界是否被菜单/地图/转场/战斗交接暂停。 */
  isWorldPaused(): boolean;
  /** 场景时间（毫秒）。 */
  now(): number;
  /**
   * 解谜引导的瞬时交互事件（照镜被拒 / 无钥开锁被拒）回调。
   * 场景据此在安全可操作时弹对应引导段；纯表现，不影响机关判定。
   */
  guideEvent?(event: CiningGuideEvent): void;
  /** 顶部安全区（设计 px，只读）：公共攻击控制器的锁定徽标避让用；省略按 0。 */
  readonly safeAreaTop?: () => number;
  /** 调试传送（仅预览/DEV 取证用；正式流程不接线）。 */
  debugTeleport?(col: number, row: number): void;
}

/**
 * 模块 constructor 的统一形状（文档用）：
 * - `new CiningEnemies(ctx)` / `new CiningChests(ctx)` / `new CiningGarden(ctx)`
 * - `new CiningPuzzles(ctx, enemies)`
 * - `new CiningFog(scene, room, options?)`
 * 场景按这个顺序创建，并保证 `ctx.room` 始终是同一份引用。
 */
export type CiningModuleFactory<T> = (ctx: CiningContext) => T;
