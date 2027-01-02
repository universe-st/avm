/**
 * 通用 `ExploreScene` 的共享类型与小常量。
 *
 * 纯类型 + 数值常量：不 import 任何地图专属模块，也不含地图字面量。
 */

import type { BgmId } from '../audio/bgm-tracks';
import type { TrackEnemyView } from '../map/core/tracking';
import type { VisionPolygon } from '../map/core/vision';
import type { Facing, MapPoint, RoomDef } from '../map/types';
import type { RunStateV1 } from '../rpg/run-state';
import type { AttackFeedbackState } from '../ui/attack-target';

/** 进入战斗/遇敌后返场的宽限（毫秒）：这段时间目光不涨警觉。 */
export const REENTRY_GRACE_MS = 2500;
/** 探索记忆写盘的防抖（ms）：不必每 100ms 写一次 localStorage。 */
export const EXPLORE_SAVE_DEBOUNCE_MS = 1200;
/** 短提示停留时长（ms）。 */
export const NOTICE_MS = 2600;
/** 潜行提示停留时长（ms）。 */
export const SNEAK_HINT_MS = 1500;
/** 交互动作的最大有效站距（设计 px）；各模块已按自身半径判过一次，这里只兜底。 */
export const ACTION_REACH = 195;
/** 主角行走立绘的缩放与头部偏移（三张探索地图共用同一套角色素材）。 */
export const EXPLORE_PLAYER_SCALE = 0.6138;
export const EXPLORE_PLAYER_HEAD_OFFSET = 232;
/** 背刺/攻击键位（桌面）。 */
export const BACKSTAB_KEY = 'K';

/** 一次可交互动作（机关 / 拾取 / 宝箱 / 出口）。 */
export interface ExploreActionEntry {
  /** 底部交互键的动作名（不含键位；桌面键位由 `interactHint()` 补）。 */
  readonly label: string;
  /** 动作锚点（世界设计像素）；场景据此算「够不够近」与金圈位置。 */
  readonly at: MapPoint;
  /** 执行动作。场景只在玩家真的按下交互/攻击键时调用。 */
  readonly run: () => void;
  /** 同帧多个动作都在半径内时的优先级：数字小的先（省略按 100 处理）。 */
  readonly priority?: number;
}

/** `pickAction()` 的返回值：动作 + 来源标签（调试快照/验收用）。 */
export interface PickedExploreAction<Source extends string = string> {
  readonly action: ExploreActionEntry;
  readonly source: Source;
}

/** 场景每帧用来同步 HUD 的敌人/伪装读数（只读；不同地图的敌人模块结构等价）。 */
export interface ExploreEnemyHudView {
  readonly attackState: AttackFeedbackState;
  readonly attackLabel: string | null;
  /** 让路形态（YieldConfig）下攻击键整键隐藏（不占位、不参与偷袭反馈）。 */
  readonly attackHidden?: boolean;
  readonly busy: boolean;
  readonly disguiseId: string | null;
  readonly disguiseLabel?: string | null;
  readonly disguiseRemainingMs: number;
  readonly exposure: number;
  /** 跟踪（邮件 uid=292）：当前存活的普通巡逻敌人快照；返回 null = 此时整图不提供跟踪。 */
  readonly trackEnemies?: () => readonly TrackEnemyView[] | null;
  /** 该地图原有「看不见玩家」状态（伪装/藏身/返场保护/姿态 0）：转身入视野判定与之同口径。 */
  readonly trackPlayerHidden?: boolean;
  /** 跟踪目标转身后玩家落在其视野内：立刻让它进入 `!` 追击态。 */
  readonly forceDiscoverTrackTarget?: (id: string, player: MapPoint) => boolean;
  /** 跟踪目标变化时同步（null = 当前不在跟踪）：攻击锁定反馈与攻击结算优先锁定跟踪目标。 */
  readonly setTrackTarget?: (id: string | null) => void;
}

/**
 * 可交互金圈（三张探索地图唯一规格）。
 *
 * 2026-12-31 统一：此前御膳房把公共环改成 180×78 / 2px 金线 0.75 / markers+10，
 * 慈宁宫与坤宁宫沿用公共缺省 72×36 / 3px / markers+8，坤宁宫又把 depth 提到 effects+2，
 * 同一「当前可交互对象」在各地图长得不一样。现在规格收在这里，场景只负责定位与显隐。
 */
export const EXPLORE_HIGHLIGHT_RING = {
  width: 180,
  height: 78,
  stroke: 2,
  color: 0xd8b76a,
  alpha: 0.75,
} as const;

/** 通用雾渲染接口（地图 fog 模块结构等价；场景算几何，雾只负责画）。 */
export interface ExploreFogView {
  readonly polygon: VisionPolygon;
  readonly visible: ReadonlySet<string>;
  readonly explored: ReadonlySet<string>;
  readonly at: MapPoint;
  readonly facing: Facing;
  readonly heading: number;
}

export interface ExploreFogLike {
  setVisible?(visible: boolean): void;
  update(view: ExploreFogView): void;
  rebuild(room?: RoomDef): void;
  destroy(): void;
  readonly revision?: number;
}

/** 地图共享上下文的最小约束（场景只依赖 room / visionRevision 两个通用字段）。 */
export interface ExploreContextBase {
  room?: RoomDef;
  visionRevision?: number;
}

/** 战斗/失败返回探索场景的 payload 最小形状。 */
export interface ExploreReturnPayload {
  readonly preview?: boolean;
  readonly carry?: unknown;
}

/** 写档时由基类拼好的通用 payload（地图只负责把同一份交给自己的 save 模块）。 */
export interface ExploreSaveSlotPayload {
  readonly objective: string;
  readonly bgmId: BgmId | null;
  readonly player: { readonly x: number; readonly y: number; readonly facing: Facing };
  readonly run: RunStateV1;
}

/** 底部操作区槽位（`exploreSlots()` / `actionLayout()` 的结构等价类型）。 */
export interface ExploreActionSlotBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ExploreActionSlots {
  readonly width: number;
  readonly height: number;
  readonly sneak: ExploreActionSlotBox;
  readonly attack: ExploreActionSlotBox;
  readonly interact: ExploreActionSlotBox;
}

/** 一帧移动采样结果（由地图注入的 movement 实现给出；基类不绑定具体实现）。 */
export interface ExploreMovementSample {
  readonly direction: MapPoint;
  readonly moving: boolean;
  readonly running: boolean;
  readonly speedScale: number;
  readonly stickRunning: boolean;
}

export type ExploreLookSide = 'left' | 'right' | 'both';

/** 观察手势控制器的最小接口（具体实现由地图注入；基类不绑定实现）。 */
export interface ExploreLookController {
  begin(pointer: MapPoint & { id: number }, width: number, side: ExploreLookSide): void;
  move(pointer: MapPoint & { id: number }): void;
  release(id: number, cancelled?: boolean): void;
  sample(moving: boolean, side: ExploreLookSide): MapPoint | null;
  reset(): void;
}
