import type Phaser from 'phaser';
import type { PlayerActor } from '../../../actors/player-actor';
import type { FieldBag } from '../../../app/field-bag';
import type { CiningEnemyActor } from '../../../actors/cining-enemy';
import type { CiningEnemySpec } from '../../../map/core/cining-enemy-roles';
import type { PatrolUnit } from '../../../map/core/patrol';
import type { MapPoint, RoomDef } from '../../../map/types';

/**
 * 通用探索敌人控制器共享状态视图。
 *
 * 两图的状态真值分别是 `CiningState` / `KunningState`；`FieldEnemies` 按能力开关只读取
 * 对应字段（未开启的能力不会访问缺失字段），wrapper 传参时做一次结构收敛。
 */
export interface FieldEnemiesState {
  cleared: string[];
  hasKey: boolean;
  keyDrop: MapPoint | null;
  flowerRespawnMs: number;
  respawnMs: Record<string, number>;
  jiangfeiForm: boolean;
}

export interface FieldEnemiesContext<R> {
  readonly scene: Phaser.Scene;
  room: RoomDef;
  readonly state: FieldEnemiesState;
  readonly bag: FieldBag;
  readonly player: PlayerActor;
  readonly preview: boolean;
  readonly reduced: boolean;
  visible: Set<string>;
  readonly explored?: Set<string>;
  notify(text: string): void;
  changed(): void;
  battle(request: R): boolean;
  isWorldPaused(): boolean;
  now(): number;
  readonly safeAreaTop?: () => number;
  /** 场景视野版本号（`ExploreScene.updateVision` 在 visible 集合变化时 +1）；提供时敌人雾态可见性可缓存。 */
  readonly visionRevision?: number;
}

/** 与 `CiningAction` / `KunningAction` 结构兼容的交互动作。 */
export interface FieldEnemyAction {
  readonly label: string;
  readonly at: MapPoint;
  readonly run: () => void;
  readonly priority?: number;
}

/** 进战斗请求的中间草稿；由地图 battle adapter 转成各自的请求类型。 */
export interface FieldBattleDraft {
  readonly mode?: 'normal';
  readonly chasers: number;
  readonly kinds: readonly ('eunuch' | 'guard')[];
  readonly initiative: 'party' | 'enemy' | null;
  readonly chase: boolean;
  readonly keyHolder?: boolean;
  readonly clearedIds: readonly string[];
  readonly point: { readonly x: number; readonly y: number; readonly heading?: number };
}

export type FieldEnemyEvent<R> =
  | { readonly type: 'expel' }
  | { readonly type: 'battle'; readonly request: R; readonly normal?: Record<string, unknown> };

export interface FieldLiveEnemy {
  readonly spec: CiningEnemySpec;
  readonly unit: PatrolUnit;
  readonly actor: CiningEnemyActor;
  mark?: Phaser.GameObjects.Text | null;
}
