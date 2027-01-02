/**
 * 探索地图通用框架的数据契约（Phase 0）。
 *
 * 这里是纯 TypeScript 类型，**不 import 任何 Phaser / 浏览器运行时代码**
 * （只对现有纯模块做 `import type`），Node 单测可以直接 import。
 *
 * 设计口径（docs/PLAN-EXPLORE-FRAMEWORK.md §4）：
 * - 地图数据只描述「有什么、在哪、满足什么条件时干什么」，不写流程控制语句；
 * - 新逻辑/新界面只能以 feature 形式新增并注册进 FEATURE_CATALOG / UI_REGISTRY；
 * - 阶段表（guide.stages）是 HUD 黄字 / 任务面板 / 追踪箭头的唯一真值。
 */

import type { SceneKey } from '../app/scene-keys';
import type { SaveModule } from '../app/save/schema';
import type { CheckpointId } from '../app/progress';
import type { BgmId } from '../audio/bgm-tracks';
import type { RoomDef, MapPoint } from '../map/types';
import type { DialogueLine } from '../story/dialogue';
import type { ModuleId } from '../app/modules';
import type { UIScene } from '@phaser-mvvm/phaser';
import type { PlayerActor } from '../actors/player-actor';
import type { FieldGardenDef } from './features/garden/garden-types';

// ---------------------------------------------------------------------------
// 声明式条件表达式
// ---------------------------------------------------------------------------

/** 比较运算符：相等 / 不等 / 属于枚举集合 / 真值（`truthy: false` 表示假值）。 */
export type ConditionOperator = 'eq' | 'ne' | 'in' | 'truthy';

/** 条件可比较的标量值。 */
export type ConditionScalar = string | number | boolean | null;

/** `eq` / `ne` / `in` / `truthy` 四种比较的公共形状（field / computed 共用）。 */
export interface ConditionComparison {
  readonly eq?: ConditionScalar;
  readonly ne?: ConditionScalar;
  readonly in?: readonly ConditionScalar[];
  readonly truthy?: boolean;
}

/** 读取状态字段（支持点路径，如 `flags.edictClue` / `lions`）。 */
export interface FieldCondition extends ConditionComparison {
  readonly field: string;
}

/** 读取由代码/feature 计算出的派生值（如 `lionsAligned`）。 */
export interface ComputedCondition extends ConditionComparison {
  readonly computed: string;
}

/** 逻辑组合。 */
export interface AllCondition {
  readonly all: readonly ConditionExpr[];
}
export interface AnyCondition {
  readonly any: readonly ConditionExpr[];
}
export interface NotCondition {
  readonly not: ConditionExpr;
}

/**
 * 声明式条件表达式。
 *
 * 示例：
 * `{ all: [ { field: 'edictClue', eq: true }, { computed: 'lionsAligned', eq: true } ] }`
 */
export type ConditionExpr =
  | FieldCondition
  | ComputedCondition
  | AllCondition
  | AnyCondition
  | NotCondition;

// ---------------------------------------------------------------------------
// 阶段表 / 任务（guide.stages）
// ---------------------------------------------------------------------------

/** 追踪目标：一个命名点位，或一个命名演员/NPC。 */
export interface StageTargetPoint {
  readonly point: string;
}
export interface StageTargetActor {
  readonly actor: string;
}
export type StageTarget = StageTargetPoint | StageTargetActor;

/** 阶段内任务清单的一行（可带完成条件，供任务面板打勾）。 */
export interface StageTaskDef {
  readonly id?: string;
  readonly label: string;
  readonly when?: ConditionExpr;
}

/**
 * 引导阶段：按顺序匹配，第一条 `when` 为真的阶段就是当前阶段；
 * HUD 黄字（objective）、任务面板（questId / questTitle / tasks）、追踪（target / targetLabel）
 * 全部消费同一结果。
 */
export interface StageDef {
  readonly id: string;
  readonly when: ConditionExpr;
  /** HUD 顶部目标黄字。 */
  readonly objective: string;
  /** 任务面板分组稳定 id（同一张地图内不重复）。 */
  readonly questId: string;
  /** 任务面板分组标题。 */
  readonly questTitle: string;
  /** 可选：阶段标题（面板展示用；缺省用 questTitle）。 */
  readonly title?: string;
  readonly target: StageTarget;
  readonly targetLabel: string;
  /** 可选：任务面板里该阶段下的条目。 */
  readonly tasks?: readonly StageTaskDef[];
}

export interface GuideDef {
  readonly stages: readonly StageDef[];
  /** 所有阶段都不匹配时显示的兜底目标。 */
  readonly fallbackObjective?: string;
  /** 整张地图的完成条件。 */
  readonly completed?: ConditionExpr;
}

// ---------------------------------------------------------------------------
// 剧本 / 演出拍 / 触发器
// ---------------------------------------------------------------------------

/** 一行台词拍（`line` 走对话系统）。 */
export interface LineBeatDef {
  readonly id: string;
  readonly line: DialogueLine;
}

/** 一记参数化演出拍（`cue` 处理函数来自共享 cue 库）。 */
export interface CueBeatDef {
  readonly id: string;
  readonly cue: string;
  readonly params?: Readonly<Record<string, unknown>>;
}

/** 一拍纯等待（毫秒）。 */
export interface WaitBeatDef {
  readonly id: string;
  readonly waitMs: number;
}

/** 剧本拍：台词 / 演出 cue / 等待，三者按数组顺序混排。 */
export type BeatDef = LineBeatDef | CueBeatDef | WaitBeatDef;

export interface ScriptDef {
  readonly id: string;
  readonly beats: readonly BeatDef[];
  /** 是否整段只播一次（默认由触发器 `once` 决定，这里可作额外声明）。 */
  readonly once?: boolean;
  /** 是否允许玩家跳过（默认 true）。 */
  readonly skippable?: boolean;
}

/** 触发动作（声明式，不写流程控制）。 */
export type TriggerActionDef =
  | { readonly type: 'play-script'; readonly script: string; readonly waitForEnd?: boolean }
  | { readonly type: 'set-state'; readonly key: string; readonly value: unknown }
  | { readonly type: 'battle'; readonly battleId: string; readonly returnPoint?: string }
  | { readonly type: 'teleport'; readonly point: string }
  | { readonly type: 'notify'; readonly text: string }
  | { readonly type: 'ending-card'; readonly id: string };

/**
 * 触发规则：条件成立时执行一个或多个动作。
 * `when` 用同一套 ConditionExpr（可用 `field: 'event'` / `field: 'area'` 等命名字段）。
 */
export interface TriggerRuleDef {
  readonly id: string;
  readonly when: ConditionExpr;
  readonly do: TriggerActionDef | readonly TriggerActionDef[];
  /** 只触发一次（写入状态标记）。 */
  readonly once?: boolean;
  readonly priority?: number;
  readonly cooldownMs?: number;
}

export interface MapStoryDef {
  /** key 即剧本 id（`ScriptDef.id` 必须与 key 一致）。 */
  readonly scripts: Readonly<Record<string, ScriptDef>>;
  readonly triggers: readonly TriggerRuleDef[];
}

// ---------------------------------------------------------------------------
// 宫苑表现数据（底图块 / overhead / 立物 / 水面 / 锦鲤 / 树冠 / 莲簇 / 宫灯）
// ---------------------------------------------------------------------------

/** 底图分块贴图（慈宁宫 8 块、坤宁宫、御膳房整张图都走这一项）。 */
export interface GardenTileSetDef {
  readonly key: string;
  readonly cols: number;
  readonly rows: number;
  /** 设计 px / 格（慈宁宫/坤宁宫 96，御膳房 64）。 */
  readonly tileSize: number;
  readonly origin?: MapPoint;
}

/** 高处屋檐 / 墙体段：运行时按底缘 y 走 characterDepth 纵深，不再写魔法 depth。 */
export interface GardenOverheadDef {
  readonly id?: string;
  readonly col: number;
  readonly row: number;
  readonly cols: number;
  readonly rows: number;
  /** 可选：裁帧来源贴图 key；省略时从底图块裁。 */
  readonly texture?: string;
}

/** 立物/树/花圃/摆件；`at` 为 tile 坐标。 */
export interface GardenPropDef {
  readonly id: string;
  /** 立物种类（树/石狮/花缸/纸堆之类，由 garden feature 解释）。 */
  readonly kind: string;
  /** 贴图/图集资源 key（只能取 src/assets/keys.ts 的分组）。 */
  readonly asset: string;
  readonly at: readonly [number, number];
  readonly scale?: number;
  readonly depthOffset?: number;
  /** 占用的不可走格（缺省时由 room 碰撞决定）。 */
  readonly footprint?: readonly (readonly [number, number])[];
  /** 树冠覆盖格：角色进入时树冠半透明。 */
  readonly canopyTiles?: readonly (readonly [number, number])[];
  readonly facing?: 'north' | 'east' | 'south' | 'west';
  readonly variant?: string;
  readonly label?: string;
}

/** 水面/池/水渠/水槽（矩形为格坐标闭区间 `[c0,r0,c1,r1]`）。 */
export interface GardenWaterDef {
  readonly id?: string;
  readonly kind?: 'pool' | 'stream' | 'channel' | 'basin' | string;
  readonly rect: readonly [number, number, number, number];
  readonly texture?: string;
  readonly surfaceAlpha?: number;
  readonly animated?: boolean;
  /** 与石狮/水槽的联动 id（lion-waterway feature 消费）。 */
  readonly link?: string;
}

export interface GardenKoiDef {
  readonly id?: string;
  /** 所属水面 id（GardenWaterDef.id）；省略时用 rect 限定。 */
  readonly waterId?: string;
  readonly rect?: readonly [number, number, number, number];
  /** 游动帧图集 key。 */
  readonly asset: string;
  readonly frames?: number;
  readonly frameMs?: number;
  readonly count?: number;
  readonly seed?: number;
}

/** 树冠遮挡：角色进入这些格时树冠淡到 `fadeAlpha`。 */
export interface GardenCanopyDef {
  readonly id?: string;
  readonly propId?: string;
  readonly tiles: readonly (readonly [number, number])[];
  readonly fadeAlpha?: number;
  readonly fadeInMs?: number;
  readonly fadeOutMs?: number;
}

/** 莲簇（坤宁宫莲池）；可选配置项。 */
export interface GardenLotusDef {
  readonly id?: string;
  readonly rect: readonly [number, number, number, number];
  readonly asset: string;
  readonly count?: number;
  readonly sizeRange?: readonly [number, number];
  readonly seed?: number;
}

/** 宫灯晕（坤宁宫）；可选配置项。 */
export interface GardenLanternDef {
  readonly id?: string;
  readonly at: readonly [number, number];
  readonly asset?: string;
  readonly peakAlpha?: number;
  readonly pulse?: boolean;
}

export interface GardenDef {
  readonly field?: Omit<FieldGardenDef, 'runtime' | 'terrain'>;
  readonly fogMode?: 'palace-tristate';
  /** 底图分块；空数组 = 该地图暂为元数据占位（Phase 0）。 */
  readonly tiles: readonly GardenTileSetDef[];
  readonly overhead: readonly GardenOverheadDef[];
  readonly props: readonly GardenPropDef[];
  readonly water?: readonly GardenWaterDef[];
  readonly koi?: readonly GardenKoiDef[];
  readonly canopies?: readonly GardenCanopyDef[];
  readonly lotus?: readonly GardenLotusDef[];
  readonly lanterns?: readonly GardenLanternDef[];
}

// ---------------------------------------------------------------------------
// 敌人配置（巡逻 + 角色能力）
// ---------------------------------------------------------------------------

export type EnemyUnitKind = 'phantom' | 'guard' | 'eunuch' | (string & {});

/** 敌人能力标识（由通用 enemies feature 解释，地图只配开关与参数）。 */
export type EnemyAbilityKind =
  | 'disguise'
  | 'respawn'
  | 'yield'
  | 'key-carrier'
  | 'flower-identity'
  | 'echo'
  | 'story-guards'
  | (string & {});

export interface EnemyAbilityDef {
  readonly kind: EnemyAbilityKind;
  readonly config?: Readonly<Record<string, unknown>>;
}

/** 一条巡逻/站桩/剧情守卫。字段对齐 `map/types.ts` 的 PatrolDef 并扩展能力字段。 */
export interface EnemyUnitDef {
  readonly id: string;
  readonly kind: EnemyUnitKind;
  /** 角色（如 flower / key / sentry / patrol 等，由地图数据解释）。 */
  readonly role?: string;
  readonly path?: readonly (readonly [number, number])[];
  /** 站桩点位（path 省略时必填）。 */
  readonly at?: readonly [number, number];
  readonly speed?: number;
  readonly chaseSpeed?: number;
  readonly pauseMs?: number;
  readonly scanDeg?: number;
  readonly vision?: { readonly fovDeg: number; readonly rangeTiles: number };
  readonly label?: string;
  readonly facing?: 'up' | 'upRight' | 'right' | 'downRight' | 'down' | 'downLeft' | 'left' | 'upLeft';
  /** 伪装后显示名 / 持续时间。 */
  readonly disguise?: {
    readonly id?: string;
    readonly label?: string;
    readonly durationMs?: number;
    readonly maskAsset?: string;
  };
  /** 清除后重刷等待（毫秒）。 */
  readonly respawnMs?: number;
  /** 让路对象（坤宁宫蒋妃等）。 */
  readonly yieldTo?: readonly string[];
  /** 所属遭遇战分组 id。 */
  readonly battleGroup?: string;
  readonly battleId?: string;
  /** 附加能力（disguise / respawn / key-carrier / echo / ...）。 */
  readonly abilities?: readonly EnemyAbilityDef[];
  readonly codex?: string;
}

export interface EnemyBattleGroupDef {
  readonly id: string;
  readonly battleId: string;
  readonly unitIds: readonly string[];
  readonly initiative?: 'party' | 'enemy';
  readonly returnPoint?: string;
  readonly retryPoint?: string;
}

export interface EnemyFieldDef {
  readonly patrols: readonly EnemyUnitDef[];
  /** 默认重刷时长（慈宁宫掌花太监 30s、坤宁宫巡逻 30s）。 */
  readonly respawn?: {
    readonly defaultMs?: number;
    readonly flowerMs?: number;
    readonly clockMs?: number;
  };
  /** 身份敌人：掌花太监 / 持钥者等。 */
  readonly identity?: {
    readonly flowerId?: string;
    readonly keyId?: string;
    readonly keyDropPoint?: string;
  };
  readonly disguises?: readonly {
    readonly id: string;
    readonly unitId?: string;
    readonly label: string;
    readonly durationMs: number;
    readonly maskAsset?: string;
  }[];
  readonly battleGroups?: readonly EnemyBattleGroupDef[];
  readonly abilities?: readonly EnemyAbilityDef[];
}

// ---------------------------------------------------------------------------
// 状态字段 schema（run.maps[id] 的字段约束）
// ---------------------------------------------------------------------------

export type StateFieldType =
  | 'boolean'
  | 'number'
  | 'string'
  | 'string[]'
  | 'number[]'
  | 'point'
  | 'record'
  | 'flags';

export interface StateFieldSchema {
  readonly type: StateFieldType;
  readonly default?: unknown;
  readonly min?: number;
  readonly max?: number;
  readonly maxLength?: number;
  readonly pattern?: string;
  readonly enum?: readonly (string | number)[];
  /** 数组元素类型（`string[]` / `number[]`）。 */
  readonly itemType?: StateFieldType;
  readonly nullable?: boolean;
  readonly label?: string;
}

/**
 * 通用地图状态 schema：`src/explore/state.ts` 的 sanitize 与通用快照共用。
 * `explored` / `cleared` / `chests` / `respawnMs` 等通用字段由框架兜底，
 * 地图专属字段（如某图的石狮状态、手谕线索标记）在此声明。
 */
export interface StateSchema {
  readonly fields: Readonly<Record<string, StateFieldSchema>>;
  readonly maxExplored?: number;
  readonly maxCleared?: number;
  readonly maxChests?: number;
  readonly chestIdPattern?: string;
  readonly exploredKeyPattern?: string;
}

// ---------------------------------------------------------------------------
// UI 描述（feature 槽位 / extraActions）
// ---------------------------------------------------------------------------

/** 底部操作条槽位 id（`attack`/`sneak`/`interact` 为现有三键，其余为 feature 扩展槽）。 */
export type UiSlotId = string;

export interface UiSlotDef {
  readonly id: UiSlotId;
  readonly kind: 'button' | 'panel' | 'modal' | 'hud' | 'overlay';
  readonly order?: number;
  readonly visible?: ConditionExpr;
}

/** 底部操作条的额外动作（由 feature 声明，HUD 只按槽位渲染）。 */
export interface UiExtraActionDef {
  readonly id: string;
  readonly slot: UiSlotId;
  readonly label: string;
  /** UI_ICON_KEYS 的分组 key（可选）。 */
  readonly icon?: string;
  readonly order?: number;
  readonly visibleWhen?: ConditionExpr;
  readonly enabledWhen?: ConditionExpr;
  /** 由 feature 提供的动作 id（在 FeatureRuntime.actions() 里同名）。 */
  readonly actionId?: string;
  /** 打开某个通用弹窗 id。 */
  readonly modalId?: string;
  /** 强调档位。 */
  readonly variant?: 'primary' | 'secondary';
}

/** 通用弹窗/浮层描述（文案与图 key 由地图数据给，组件走 explore-modals）。 */
export interface UiModalDef {
  readonly id: string;
  readonly kind: 'confirm' | 'card' | 'image' | 'notice';
  readonly title?: string;
  readonly body?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly imageKey?: string;
  readonly visibleWhen?: ConditionExpr;
}

/** 地图级 HUD 模型描述（地点/章节/额外槽位/弹窗）。 */
export interface MapUiDef {
  readonly location?: string;
  readonly chapter?: string;
  readonly slots?: readonly UiSlotDef[];
  readonly extraActions?: readonly UiExtraActionDef[];
  readonly modals?: readonly UiModalDef[];
}

/** 可注册的 UI feature（UI_REGISTRY）。 */
export interface UiFeatureDef {
  readonly id: string;
  readonly title?: string;
  /** 该 UI feature 占用的槽位。 */
  readonly slots: readonly UiSlotDef[];
  readonly extraActions?: readonly UiExtraActionDef[];
  readonly modals?: readonly UiModalDef[];
  /** 可选配置解析（缺省接受任意对象）。 */
  readonly parseConfig?: (raw: unknown) => unknown;
}

// ---------------------------------------------------------------------------
// Feature 契约
// ---------------------------------------------------------------------------

export interface FeatureStateAccess {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  has(key: string): boolean;
}

export interface FeatureWorldAccess {
  leave?(module: ModuleId, payload?: Readonly<Record<string, unknown>>): void;
  playScript(scriptId: string): void;
  notify(text: string): void;
  requestBattle(battleId: string, returnPoint?: string): void;
  teleport(pointId: string): void;
  setFlag(key: string, value: boolean | number | string): void;
}

/** 演出宿主仅由可视场景提供。Node 下仍能纯解析、装配、销毁所有 feature。 */
export interface FeatureStage {
  readonly scene: UIScene;
  readonly mvvm: UIScene['mvvm'];
  readonly player: PlayerActor;
  readonly room: RoomDef;
  readonly reduced: boolean;
  readonly preview: boolean;
  readonly previewPhase: string;
  readonly visible: ReadonlySet<string>;
  readonly explored: ReadonlySet<string>;
  readonly presentSequence: typeof import('./features/story-sequence/presentation').presentSequence;
  bindScrutiny(config: import('./features/enemies/scrutiny').ScrutinyConfig, onCaught: () => void): void;
  signal(id: string): boolean;
  busy(): boolean;
  lock(active: boolean): void;
  dialogue(lines: readonly DialogueLine[], done: (skipped: boolean) => void, onLine?: (index: number) => void): boolean;
  setForm(active: boolean): void;
  setFogVisible(visible: boolean): void;
  isAlive(): boolean;
}

export interface FeatureContext {
  readonly stage?: FeatureStage;
  readonly mapId: string;
  readonly sceneKey: SceneKey;
  readonly state: FeatureStateAccess;
  /** 命名点位表（与 ExploreMapDef.points 同源）。 */
  readonly points: Readonly<Record<string, MapPoint>>;
  /** 当前演员/NPC 位置（世界设计坐标）。 */
  readonly actors: Readonly<Record<string, MapPoint>>;
  readonly world: FeatureWorldAccess;
}

/** feature 运行时的可选钩子。 */
export interface FeatureRuntime {
  signal?(id: string): boolean;
  update?(dtMs: number): void;
  destroy?(): void;
  /** 交互键 / 金圈 / 触发半径等动作。 */
  actions?(): readonly MapAction[];
  /** 仅地图/世界层需求（小地图标记 / 追踪箭头 / 目标点），不碰 UI 实现。 */
  markers?(): readonly MapMarker[];
  debug?(): unknown;
}

export type MapActionKind = 'interact' | 'attack' | 'movement' | 'trigger' | 'custom' | (string & {});

/** feature 暴露的一个可交互动作。 */
export interface MapAction {
  readonly id: string;
  readonly label: string;
  readonly kind?: MapActionKind;
  /** 命名点位（ExploreMapDef.points 的 key）。 */
  readonly point?: string;
  /** 世界设计坐标。 */
  readonly at?: MapPoint;
  /** tile 坐标。 */
  readonly tile?: readonly [number, number];
  /** 触发/交互半径（设计 px）。 */
  readonly radius?: number;
  readonly available?: boolean;
  readonly visible?: boolean;
  readonly priority?: number;
  readonly disabledReason?: string;
  readonly slot?: UiSlotId;
  /** 激活回调。 */
  readonly invoke: () => void;
}

export type MapMarkerKind = 'point' | 'arrow' | 'area' | 'actor' | 'map-pin' | 'exit' | (string & {});

/** feature 暴露的一个地图/世界层标记。 */
export interface MapMarker {
  readonly id: string;
  readonly kind: MapMarkerKind;
  readonly at?: MapPoint;
  /** 区域格坐标闭区间 `[c0,r0,c1,r1]`。 */
  readonly rect?: readonly [number, number, number, number];
  readonly target?: string;
  readonly label?: string;
  readonly visible?: boolean;
  readonly color?: number;
  /** 渲染归属（world=世界层、screen=屏幕层、area-map=区域地图）。 */
  readonly layer?: 'world' | 'screen' | 'area-map' | (string & {});
  readonly depthOffset?: number;
}

/** 一个可复用能力（feature）的定义。 */
export interface ExploreFeature<Config = unknown> {
  readonly id: string;
  readonly title?: string;
  /** 解析/校验配置；非法时**抛错**（validate-map-def 捕获后转结构化错误）。 */
  parseConfig(raw: unknown): Config;
  /** 创建运行时。 */
  create(ctx: FeatureContext, cfg: Config): FeatureRuntime;
  /** 可选：该 feature 声明的 UI 槽位/按钮。 */
  readonly ui?: UiFeatureDef;
}

/** 地图数据里的一项 feature 实例。 */
export interface MapFeatureEntry {
  readonly feature: string;
  readonly config: unknown;
  /** 同一 feature 多实例时用 id 区分（可选）。 */
  readonly id?: string;
}

// ---------------------------------------------------------------------------
// 地图级定义
// ---------------------------------------------------------------------------

export interface MapAssetsDef {
  /** 该地图关卡资源 bundle id（bundles.ts 的 key）。 */
  readonly bundle: string;
  /** 舞台 requires 列表（与 stage-catalog.ts 的 requires 同源）。 */
  readonly stageRequires: readonly string[];
  /** 遭遇战/Boss 战所需额外 bundle。 */
  readonly battleBundles?: readonly string[];
}

export interface MapBattleDef {
  readonly module?: ModuleId;
  readonly id: string;
  readonly battleId: string;
  readonly when?: ConditionExpr;
  readonly returnPoint?: string;
  readonly retryPoint?: string;
  readonly initiative?: 'party' | 'enemy';
}

export interface MapEntryDef {
  readonly previewSpots?: Readonly<Record<string, string>>;
  readonly previewOpening?: { readonly field: string; readonly phase: string };
  /** 默认进入落点（命名点位）。 */
  readonly point?: string;
  /** 舞台预览用的定位名（`?spot=`）。 */
  readonly spot?: string;
}

/**
 * 一张探索地图的完整数据包定义。
 *
 * Phase 0 内置登记的三张地图是 `status: 'metadata'` 的最小合法占位：
 * 元数据（id/sceneKey/title/checkpoint/saveModule/assets/bgm/tags）是真实值，
 * room/garden/enemies/story/guide 为空骨架，待 Phase 1–3 迁移时替换为真实数据。
 */
export interface ExploreMapDef {
  readonly id: string;
  readonly sceneKey: SceneKey;
  readonly title: string;
  readonly checkpoint: CheckpointId;
  readonly saveModule: SaveModule;
  readonly assets: MapAssetsDef;
  readonly bgm: BgmId;
  readonly tags: readonly string[];
  readonly description?: string;
  /** `metadata` = Phase 0 占位骨架；`ready` = 完整数据包。缺省按 `ready` 处理。 */
  readonly status?: 'metadata' | 'ready';
  /** 命名点位表（StageDef.target.point / teleport 引用）。 */
  readonly points?: Readonly<Record<string, MapPoint>>;
  readonly room: RoomDef;
  readonly garden: GardenDef;
  readonly enemies: EnemyFieldDef;
  readonly features: readonly MapFeatureEntry[];
  readonly story: MapStoryDef;
  readonly guide: GuideDef;
  readonly state?: StateSchema;
  readonly ui?: MapUiDef;
  readonly battles?: readonly MapBattleDef[];
  readonly entry?: MapEntryDef;
}

/**
 * 地图注册项。Phase 0 的 MAP_REGISTRY 直接存 ExploreMapDef；
 * 该别名留给后续「元数据 + 完整数据包」分离时过渡使用。
 */
export type MapRegistration = ExploreMapDef;
