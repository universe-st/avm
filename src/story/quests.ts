import type { MapPoint } from '../map/types';

/**
 * 「任务追踪」的纯逻辑（2026-12-11 邮件 uid=255 第 3 条）。
 *
 * 用户原话：「新增“任务追踪”功能。左上角任务点击后，弹出任务列表窗口，显示任务详情。
 * 任务详情界面有追踪按钮，追踪按钮点击后亮起，再点熄灭。亮起时表示此时处于该任务的追踪状态。
 * 此时角色脚下蓝圈箭头出现，指向目标位置。同一时刻只能追踪一个任务。如果当前地图里没有该任务
 * 目标点，或者任务没有明确的目标点（如寻找出口、收集物资等），则无法进入追踪。之前的蓝圈箭头
 * 逻辑并入此逻辑。之前宿舍地图的剧情也如此处理。」
 *
 * 这个文件只放**规则**（无 Phaser、无场景）：任务长什么样、哪条能追踪、
 * 「同一时刻只能追一条」怎么翻、换幕之后自动追踪回到哪一条。
 * 文案与每一幕的状态表在 `ch01-dorm.ts` / `ch01-kitchen.ts`（`src/story/` 是文案唯一真值）；
 * 目标点从「格坐标 / 动态角色」换成世界坐标是场景的事（它才知道人走到哪了）。
 *
 * 两条设计判断（报告里也写了）：
 * - **不可追踪 ≠ 暂时不可用**：`targetLabel === null` 表示「这条任务本来就没有目标位置」
 *   （在梦里活下来 / 第一节完成），按钮置灰；而 `target === null` 只表示「这一刻解析不到目标」
 *   （老肯还没出场、小白不在画面里），追踪状态保留、脚下的盘先收起来，目标回来就重新出现。
 * - **自动追踪只在换幕时接管**：同一幕里玩家点过「停止追踪」就一直是停的，
 *   不会被下一帧的自动追踪又点亮（`TrackingState.manual`）。
 */

/** 任务 id：`q.<场景>.<动作>`，真值在各章任务表里（`q.kitchen.follow` 这种）。 */
export type QuestId = `q.${string}`;

/** 任务状态：只有「进行中 / 已完成」两档——这一节的任务都是主线，没有失败/放弃。 */
export type QuestStatus = 'active' | 'done';

/** 动态目标：会走/会浮的角色，坐标每帧从场景取。 */
export type QuestTargetActor = 'xiaobai' | 'zheng' | 'ken' | 'mai';

/**
 * 任务表里的一行（静态部分）。
 *
 * `targetTile` / `targetActor` 都省略 = 这条任务没有位置目标，追踪按钮置灰
 * （「在梦里活下来」「第一节完成」这类）。
 */
export interface QuestDef {
  readonly id: QuestId;
  readonly title: string;
  readonly detail: string;
  /** 「目标：御膳房·传膳门」里冒号后面那一段；`null` = 没有明确目标点，不可追踪。 */
  readonly targetLabel: string | null;
  /** 静态目标的格坐标 `[列, 行]`（与 `src/map/rooms/` 同一套 tile 坐标）。 */
  readonly targetTile?: readonly [number, number];
  /** 动态目标角色；与 `targetTile` 二选一。 */
  readonly targetActor?: QuestTargetActor;
  /**
   * 地图里的目标物 id（`stove.tray` / `hide.hay` 这种），由场景按当前房间解析成坐标。
   *
   * 躲藏点/交互点的坐标属于 `src/map/rooms/`，不要在剧情里抄第二份：
   * 地图挪了位置，指引盘会自己跟上。
   */
  readonly targetRef?: string;
}

/** 界面直接消费的任务快照：文案 + 状态 + 已经换成世界坐标的目标。 */
export interface QuestView {
  readonly id: QuestId;
  readonly title: string;
  readonly detail: string;
  readonly status: QuestStatus;
  /** 目标点的世界坐标；这一刻解析不到就是 null（目标本身仍然存在）。 */
  readonly target: MapPoint | null;
  /** 目标点名；`null` = 这条任务没有明确目标点，不能追踪。 */
  readonly targetLabel: string | null;
}

/**
 * 任务表里「这一幕这条任务是什么状态」。
 *
 * 带泛型是为了让各章的行表保持自己的 id 联合：场景可以拿 `row.id` 直接索引本章任务表，
 * 不需要 `as` 断言。
 */
export interface QuestRow<Id extends QuestId = QuestId> {
  readonly id: Id;
  readonly status: QuestStatus;
}

/**
 * 这条任务能不能进入追踪（邮件第 3 条：没有明确目标点的不行）。
 *
 * 只看 `targetLabel`，不看 `target`：老肯走到画面外只是「这一刻没坐标」，
 * 不该把追踪按钮灰掉——玩家正在跟的就是他。
 */
export function canTrackQuest(quest: Pick<QuestView, 'targetLabel'>): boolean {
  return quest.targetLabel !== null;
}

/** 任务表 + 状态 + 世界坐标 → 界面用的快照。 */
export function questView(
  def: QuestDef,
  status: QuestStatus,
  target: MapPoint | null,
): QuestView {
  return {
    id: def.id,
    title: def.title,
    detail: def.detail,
    status,
    target,
    targetLabel: def.targetLabel,
  };
}

/**
 * 点一下「追踪 / 停止追踪」之后的追踪 id。
 *
 * 同一时刻只能追一条：点别的任务就直接换过去（旧的那条自然熄灭），
 * 再点自己就是取消（返回 `null`）。不可追踪的任务不改变现状。
 */
export function toggleTracked(
  trackedId: QuestId | null,
  quest: Pick<QuestView, 'id' | 'targetLabel'>,
): QuestId | null {
  if (!canTrackQuest(quest)) return trackedId;
  return trackedId === quest.id ? null : quest.id;
}

/**
 * 指针朝向（弧度）：从脚下指向目标。
 *
 * 与 `ch01-kitchen-guide.ts` 的 `kitchenGuideBearing()` 同一个算式；
 * 单独留在这里，是因为指引盘现在由任务系统驱动，不该再依赖「剧情自动指路」那个模块。
 */
export function questBearing(from: MapPoint, to: MapPoint): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** 自动追踪的默认目标：列表里**第一条「进行中且可追踪」**的任务。 */
export function primaryQuestId(quests: readonly QuestView[]): QuestId | null {
  for (const quest of quests) {
    if (quest.status === 'active' && canTrackQuest(quest)) return quest.id;
  }
  return null;
}

/**
 * 追踪状态机（场景里每帧收敛一次）。
 *
 * - `phaseKey`：当前幕的字符串（寝室的 `Ch01Phase` / 御膳房的 `KitchenPhase`）；
 * - `trackedId`：正在追踪的任务；
 * - `manual`：这一幕玩家自己点过追踪按钮。
 */
export interface TrackingState {
  readonly phaseKey: string;
  readonly trackedId: QuestId | null;
  readonly manual: boolean;
}

export const NO_TRACKING: TrackingState = {
  phaseKey: '',
  trackedId: null,
  manual: false,
};

/**
 * 每帧收敛追踪状态。
 *
 * 规则（对应邮件第 3 条「同一时刻只能追踪一个任务」+ 报告里的「自动追踪与手动停止的优先级」）：
 * 1. **换幕就回到自动追踪**：`trackedId = autoId`。哪怕上一幕玩家手动选过别的，
 *    下一幕也重新按主任务来——剧情推进了，还吊着上一幕的目标没有意义。
 * 2. 同一幕里手动选过（`manual`）就完全听玩家的：包括「停止追踪」（`trackedId === null`）。
 * 3. 手动追的那条如果不在列表里了（走到了别的幕但 phaseKey 没变，例如 `return` 幕里的子状态），
 *    或者它自己变成了不可追踪，就退回自动追踪。
 * 4. 自动模式下每帧跟着 `autoId` 走：躲进草堆之后 `q.kitchen.hay` 变成已完成，
 *    自动追踪自然收回（旧「剧情自动指路」的「躲好就不再指」由这条覆盖）。
 */
export function reconcileTracking(
  state: TrackingState,
  phaseKey: string,
  quests: readonly QuestView[],
  autoId: QuestId | null,
): TrackingState {
  if (phaseKey !== state.phaseKey) {
    return { phaseKey, trackedId: autoId, manual: false };
  }
  if (state.manual) {
    if (state.trackedId === null) return state;
    const tracked = quests.find((quest) => quest.id === state.trackedId) ?? null;
    if (tracked !== null && canTrackQuest(tracked)) return state;
    return { phaseKey, trackedId: autoId, manual: false };
  }
  if (state.trackedId === autoId) return state;
  return { phaseKey, trackedId: autoId, manual: false };
}

/**
 * 玩家在任务面板里点了「追踪 / 停止追踪」。
 *
 * 返回新状态；场景把它写回字段即可（`trackedId` 的变化会让脚下指引盘立刻跟上）。
 */
export function withManualToggle(state: TrackingState, quest: QuestView): TrackingState {
  if (!canTrackQuest(quest)) return state;
  return {
    phaseKey: state.phaseKey,
    trackedId: toggleTracked(state.trackedId, quest),
    manual: true,
  };
}

/** 追踪中的那条任务（不在列表里 = null）。 */
export function trackedQuest(
  quests: readonly QuestView[],
  trackedId: QuestId | null,
): QuestView | null {
  if (trackedId === null) return null;
  return quests.find((quest) => quest.id === trackedId) ?? null;
}