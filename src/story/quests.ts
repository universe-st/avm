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
 *   （老肯还没出场、小白不在画面里），追踪状态保留、目标标记先收起来，目标回来就重新出现。
 * - **自动追踪只在换幕时接管**：本次进场玩家点过「停止追踪」就一直是停的，
 *   不会被下一帧的自动追踪又点亮（`TrackingState.manual`）。
 *
 * 2026-12-12 邮件 256 第 3 条补了第三条：
 * - **完成一条就续追下一条**（`reconcileTracking` 里的 `trackedActive` 分支）：
 *   只要追踪还开着，当前这条变成 `done` 就自动改追它后面第一条「进行中且可追踪」的任务；
 *   没有下一条就收起来。手动点开一条**已完成**的任务回看不算「刚完成」，不会被顶走。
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
   * 地图挪了位置，星标会自己跟上。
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
  /**
   * 动态目标角色（会造成走动的目标）；静态点 / 没有目标时省略。
   *
   * 世界层星标要抬到**头顶**而不是糊在脸上，场景据此决定往上抬多少（见 `quest-marker.ts`）。
   * 这条信息来自任务表，不要在场景里按 id 再猜一遍。
   */
  readonly targetActor?: QuestTargetActor;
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
    ...(def.targetActor === undefined ? {} : { targetActor: def.targetActor }),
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
 * - `manual`：玩家手选目标或明确停追（自动完成后暂无目标不算停追）；
 * - `trackedActive`：开始追它的时候它还是「进行中」。
 *   用来区分「追踪中的任务刚刚完成 → 自动续追下一条」与「玩家点开一条已完成的
 *   任务回看」——后者不该被自动追踪顶走（2026-12-12 邮件 256 第 3 条）。
 */
export interface TrackingState {
  readonly phaseKey: string;
  readonly trackedId: QuestId | null;
  readonly manual: boolean;
  readonly trackedActive: boolean;
}

export const NO_TRACKING: TrackingState = {
  phaseKey: '',
  trackedId: null,
  manual: false,
  trackedActive: false,
};

/**
 * 列表里「当前这条之后」的下一条「进行中且可追踪」的任务；没有就是 null。
 *
 * 只看它**后面**的行：任务表是线性的，前面的都已经走过。这里刻意不回头找更早的
 * 进行中任务——那会让「完成后自动续追」跳回上一条，观感像退回去。
 */
export function nextTrackableQuest(
  quests: readonly QuestView[],
  afterId: QuestId,
): QuestId | null {
  const index = quests.findIndex((quest) => quest.id === afterId);
  if (index < 0) return null;
  for (let i = index + 1; i < quests.length; i += 1) {
    const quest = quests[i];
    if (quest && quest.status === 'active' && canTrackQuest(quest)) return quest.id;
  }
  return null;
}

/**
 * 每帧收敛追踪状态。
 *
 * 规则（邮件 255 第 3 条「同一时刻只能追踪一个任务」+ 报告里的「自动追踪与手动停止的优先级」，
 * 以及 2026-12-12 邮件 256 第 3 条「一个任务完成后自动追踪下一个任务」）：
 * 1. **主动停止直到再次点亮或重进场景；其余换幕回到自动追踪**：`trackedId = autoId`。哪怕上一幕玩家手动选过别的，
 *    下一幕也重新按主任务来——剧情推进了，还吊着上一幕的目标没有意义。
 * 2. **追踪中的任务刚刚完成 → 自动续追下一条**（`trackedActive`）：改成它后面第一条
 *    「进行中且可追踪」的任务；没有下一条就 `trackedId = null`。手动追踪同样适用
 *    （用户原话「如果追踪处于启用状态，自动追踪下一个任务」）。
 *    玩家**点开一条已完成的任务回看**时 `trackedActive` 是 false，不会被这条顶走。
 * 3. 同一幕里手动选过（`manual`）就完全听玩家的：包括「停止追踪」（`trackedId === null`）。
 *    **停止之后不会自动点亮**——自动续追只在「有一条正在追的任务完成」时发生。
 * 4. 手动追的那条如果不在列表里了（走到了别的幕但 phaseKey 没变，例如 `return` 幕里的子状态），
 *    或者它自己变成了不可追踪，就退回自动追踪。
 * 5. 自动模式下每帧跟着 `autoId` 走：躲进草堆之后 `q.kitchen.hay` 变成已完成，
 *    自动追踪自然收回（旧「剧情自动指路」的「躲好就不再指」由这条覆盖）。
 */
export function reconcileTracking(
  state: TrackingState,
  phaseKey: string,
  quests: readonly QuestView[],
  autoId: QuestId | null,
): TrackingState {
  if (state.manual && state.trackedId === null) {
    return phaseKey === state.phaseKey ? state : { ...state, phaseKey };
  }
  if (phaseKey !== state.phaseKey) {
    return { phaseKey, trackedId: autoId, manual: false, trackedActive: autoId !== null };
  }
  const tracked =
    state.trackedId === null
      ? null
      : quests.find((quest) => quest.id === state.trackedId) ?? null;
  // 「刚刚完成」：开始追它的时候它还在进行中，现在变 done 了。手动追踪也算。
  if (tracked !== null && state.trackedActive && tracked.status === 'done') {
    const next = nextTrackableQuest(quests, tracked.id);
    return { phaseKey, trackedId: next, manual: state.manual && next !== null, trackedActive: next !== null };
  }
  if (state.manual) {
    if (tracked !== null && canTrackQuest(tracked)) return state;
    return { phaseKey, trackedId: autoId, manual: false, trackedActive: autoId !== null };
  }
  if (state.trackedId === autoId) return state;
  return { phaseKey, trackedId: autoId, manual: false, trackedActive: autoId !== null };
}

/**
 * 玩家在任务面板里点了「追踪 / 停止追踪」。
 *
 * 返回新状态；场景把它写回字段即可（`trackedId` 的变化会让目标标记立刻跟上）。
 */
export function withManualToggle(state: TrackingState, quest: QuestView): TrackingState {
  if (!canTrackQuest(quest)) return state;
  const trackedId = toggleTracked(state.trackedId, quest);
  return {
    phaseKey: state.phaseKey,
    trackedId,
    manual: true,
    // 点开一条**已完成**的任务 = 回看：不能让它被当成「刚刚完成」而自动跳到下一条。
    trackedActive: trackedId !== null && quest.status === 'active',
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

/** 从相邻两次可操作快照识别向前推进。坐标移动、读档首帧、倒退和切换追踪不算。 */
export function questProgress(before: readonly QuestView[], after: readonly QuestView[]) {
  if (!before.length || after.length < before.length) return null;
  if (!before.every((row, i) => row.id === after[i]?.id &&
      (row.status !== 'done' || after[i]?.status === 'done'))) return null;
  const completed = before.find((row, i) => row.status === 'active' && after[i]?.status === 'done');
  const current = after.find(row => row.status === 'active');
  if (!completed && (!current || before.some(row => row.id === current.id))) return null;
  return { completed: completed?.title, current: current?.title };
}
