import {
  CH01_BATTLE_ID,
  CH01_CHAPTER_CARD,
  CH01_INTERACTABLE_NODES,
  CH01_NODES,
  CH01_OBJECTIVES,
  dormNodeLines,
  type Ch01InteractableId,
  type Ch01Node,
  type Ch01NodeId,
} from './ch01-dorm';
import type { DialogueLine } from './dialogue';
import { YANGXIN_DORM_CARD } from './ch01-dorm-yangxin';

/**
 * 第一章第一节的纯状态机。
 *
 * 场景只消费事件；这里不 import Phaser，也不碰输入/渲染。
 * 目标顺序：章节卡 → 叫醒郑卿 → 找手机 → 小白说明 → 战斗 → 战后征召 → 准备（自由活动）→ 结束。
 */

export const CH01_PHASES = [
  'intro',
  'explore',
  'dream',
  'battle',
  'after',
  'prep',
  'afterYangxin',
  'yangxinDone',
  'complete',
] as const;

export type Ch01Phase = (typeof CH01_PHASES)[number];

export interface Ch01FlowState {
  readonly phase: Ch01Phase;
  readonly objective: string;
  readonly talkedZheng: boolean;
  readonly phoneFound: boolean;
  readonly currentNode: Ch01NodeId | null;
}

/**
 * 可序列化的流程快照（存档用）。
 *
 * 不含 `currentNode`：能存档的时刻一定没有正在进行的对话节点（`save-availability.ts`
 * 的 `dialogue` 规则），所以「中场节点」不该被恢复；带上它反而会读回一段半截演出。
 */
export interface Ch01FlowSnapshot {
  readonly phase: Ch01Phase;
  readonly objective: string;
  readonly talkedZheng: boolean;
  readonly phoneFound: boolean;
}

function snapshotPhase(value: unknown): Ch01Phase | null {
  return typeof value === 'string' && (CH01_PHASES as readonly string[]).includes(value)
    ? (value as Ch01Phase)
    : null;
}

/** 把不可信的存档/外部数据规整成快照；不合法返回 null（调用方回退普通开场）。 */
export function normalizeCh01FlowSnapshot(value: unknown): Ch01FlowSnapshot | null {
  if (value === null || typeof value !== 'object') return null;
  const candidate = value as Partial<Ch01FlowSnapshot>;
  const phase = snapshotPhase(candidate.phase);
  if (phase === null) return null;
  if (typeof candidate.objective !== 'string') return null;
  return {
    phase,
    objective: candidate.objective,
    talkedZheng: candidate.talkedZheng === true,
    phoneFound: candidate.phoneFound === true,
  };
}

export type Ch01Event =
  | { readonly type: 'chapter-card'; readonly lines: readonly string[] }
  | { readonly type: 'objective'; readonly text: string }
  | {
      readonly type: 'dialogue';
      readonly nodeId: Ch01NodeId;
      readonly lines: readonly DialogueLine[];
    }
  | { readonly type: 'battle'; readonly battleId: string }
  | { readonly type: 'complete' };

export interface Ch01FlowOptions {
  /**
   * 从哪一段继续：
   * - `start`：章节卡 + 开场（默认）；
   * - `afterBattle`：战后征召；
   * - `explore`：标题「继续游戏」回到寝室自由探索；
   * - `complete`：直接结束卡。
   */
  readonly resume?: 'start' | Ch01ResumeData['resume'];
  /** 舞台预览的 phase 参数；未知值回退 opening。 */
  readonly previewPhase?: string;
  /**
   * 从一份存档快照继续（读档）。
   *
   * 与 `resume` 的分工：`resume` 是「继续游戏」这种**粗粒度检查点**（只认段），
   * `snapshot` 是正式存档的**细粒度状态**（目标、叫醒没叫醒、手机找到没找到）。
   * 两者同时给时 `snapshot` 优先——它更具体，且来自玩家真正写盘的那一刻。
   */
  readonly snapshot?: Ch01FlowSnapshot;
}

export const CH01_PREVIEW_PHASES = [
  'opening',
  'explore',
  'after',
  'dark',
  'naming',
  'afterYangxin',
  'complete',
] as const;
export type Ch01PreviewPhase = (typeof CH01_PREVIEW_PHASES)[number];

/**
 * `phase=dark` 是「战后黑场胁迫」的单点预览、`phase=naming` 是「命名段」的单点预览：
 * 流程仍从 after 节点进（见 `scene` 的 `previewDark` / `previewNaming`），只是场景把对话
 * 切片直接跳到那一拍。归一成 `after` 是有意的：「从战后回来」的全部流程语义
 * （坐姿/存档检查点/准备阶段）都复用 after，不需要第二套节点。
 */
export function normalizeCh01PreviewPhase(value: string | undefined): Ch01PreviewPhase {
  if (value === 'afterYangxin') return value;
  if (value === 'explore' || value === 'after' || value === 'complete') return value;
  if (value === 'dark' || value === 'naming') return 'after';
  return 'opening';
}

export class Ch01Flow {
  private phase: Ch01Phase = 'intro';
  private objectiveValue: string = CH01_OBJECTIVES.wakeZheng;
  private talkedZheng = false;
  private phoneFound = false;
  private currentNodeId: Ch01NodeId | null = null;
  private started = false;
  private readonly initialPhase: Ch01PreviewPhase | 'yangxinDone';
  /** 读档快照；非空时 `start()` 走快照分支，忽略 `initialPhase` 的默认目标。 */
  private readonly resumeSnapshot: Ch01FlowSnapshot | null;

  constructor(options: Ch01FlowOptions = {}) {
    this.resumeSnapshot = normalizeCh01FlowSnapshot(options.snapshot);
    if (this.resumeSnapshot) {
      // 只用来挑「开场该长什么样」的兜底值；真正的状态由 `startFromSnapshot()` 填。
      this.initialPhase =
        this.resumeSnapshot.phase === 'after'
          ? 'after'
          : this.resumeSnapshot.phase === 'complete'
            ? 'complete'
            : 'explore';
    } else if (options.resume === 'afterYangxin' || options.resume === 'yangxinDone') {
      this.initialPhase = options.resume;
    } else if (options.resume === 'afterBattle') {
      this.initialPhase = 'after';
    } else if (options.resume === 'explore') {
      this.initialPhase = 'explore';
    } else if (options.resume === 'complete') {
      this.initialPhase = 'complete';
    } else {
      this.initialPhase = normalizeCh01PreviewPhase(options.previewPhase);
    }
  }

  get state(): Ch01FlowState {
    return {
      phase: this.phase,
      objective: this.objectiveValue,
      talkedZheng: this.talkedZheng,
      phoneFound: this.phoneFound,
      currentNode: this.currentNodeId,
    };
  }

  /**
   * 当前流程的可序列化快照（写存档用）。
   *
   * 只含「读档后能重建自由探索局面」的字段；`currentNode` 故意不导出
   * （见 `Ch01FlowSnapshot` 的注释）。
   */
  snapshot(): Ch01FlowSnapshot {
    return {
      phase: this.phase,
      objective: this.objectiveValue,
      talkedZheng: this.talkedZheng,
      phoneFound: this.phoneFound,
    };
  }

  /**
   * 读档开场：把快照里的状态原样装回去，只发「目标」事件。
   *
   * 不发章节卡/不发对话——玩家在存档那一刻就在自由探索，读档后应该直接能动。
   * 快照里出现 `dream`/`battle` 这类不可存阶段（手工改过的档/未来版本）时按探索处理，
   * 保证一定能落到一个可玩局面。
   */
  private startFromSnapshot(snapshot: Ch01FlowSnapshot): Ch01Event[] {
    if (snapshot.phase === 'yangxinDone') return this.enterEvening('yangxinDone');
    this.talkedZheng = snapshot.talkedZheng;
    this.phoneFound = snapshot.phoneFound;
    this.objectiveValue = snapshot.objective;

    if (snapshot.phase === 'complete') {
      this.phase = 'complete';
      this.objectiveValue = CH01_OBJECTIVES.complete;
      return [{ type: 'complete' }];
    }
    // `prep` = 命名完了、还没跟小白开口的自由活动；2026-11-27 起可存档，
    // 读回来直接落在准备阶段（`layoutPrep` 会把小白放回玩家身边）。
    if (snapshot.phase === 'prep') {
      this.phase = 'prep';
      this.currentNodeId = null;
      this.objectiveValue = snapshot.objective || CH01_OBJECTIVES.prepare;
      return [{ type: 'objective', text: this.objectiveValue }];
    }
    if (snapshot.phase === 'after') {
      this.phase = 'after';
      return this.enterNode('after');
    }
    this.phase = 'explore';
    return [{ type: 'objective', text: this.objectiveValue }];
  }

  start(): Ch01Event[] {
    if (this.started) return [];
    this.started = true;

    if (this.resumeSnapshot) return this.startFromSnapshot(this.resumeSnapshot);
    if (this.initialPhase === 'afterYangxin' || this.initialPhase === 'yangxinDone') {
      return this.enterEvening(this.initialPhase);
    }

    if (this.initialPhase === 'complete') {
      this.phase = 'complete';
      this.objectiveValue = CH01_OBJECTIVES.complete;
      return [{ type: 'complete' }];
    }

    if (this.initialPhase === 'after') {
      this.phase = 'after';
      return this.enterNode('after');
    }

    if (this.initialPhase === 'explore') {
      this.phase = 'explore';
      this.objectiveValue = CH01_OBJECTIVES.wakeZheng;
      return [{ type: 'objective', text: this.objectiveValue }];
    }

    this.phase = 'intro';
    this.objectiveValue = CH01_OBJECTIVES.wakeZheng;
    return [
      { type: 'chapter-card', lines: CH01_CHAPTER_CARD },
      { type: 'objective', text: this.objectiveValue },
      ...this.enterNode('intro'),
    ];
  }

  /** 自由探索时与地图对象交互；对话中/非探索阶段一律忽略。 */
  interact(objectId: string): Ch01Event[] {
    // 准备阶段（命名完的自由活动）跟小白开口只是进入「出发前枢纽」，由场景播开场句与四选项；
    // 只有选「准备好了。」并播完出发句后才显式调用 `finishPrep()`，纯状态机不能再留一条直接完成捷径。
    if (this.phase === 'prep') return [];
    if (this.phase !== 'explore' || this.currentNodeId !== null) return [];
    if (!(objectId in CH01_INTERACTABLE_NODES)) return [];

    const id = objectId as Ch01InteractableId;

    if (id === 'zheng') {
      if (this.talkedZheng) return this.enterNode('zheng-repeat');
      this.talkedZheng = true;
      return this.enterNode('zheng');
    }

    if (id === 'phone') {
      if (!this.talkedZheng) return this.enterNode('phone-locked');
      this.phoneFound = true;
      return this.enterNode('phone');
    }

    return this.enterNode(CH01_INTERACTABLE_NODES[id]);
  }

  /** 当前对话最后一句确认后调用。 */
  nodeCompleted(): Ch01Event[] {
    if (this.currentNodeId === null) return [];
    const node: Ch01Node = CH01_NODES[this.currentNodeId];
    this.currentNodeId = null;

    if (node.id === 'afterYangxin') return this.enterEvening('yangxinDone');

    const events: Ch01Event[] = [];
    if (node.objective !== undefined) {
      this.objectiveValue = node.objective;
      events.push({ type: 'objective', text: this.objectiveValue });
    }

    if (node.battle !== undefined) {
      this.phase = 'battle';
      this.objectiveValue = CH01_OBJECTIVES.survive;
      events.push({ type: 'objective', text: this.objectiveValue });
      events.push({ type: 'battle', battleId: node.battle });
      return events;
    }

    if (node.next !== undefined) {
      return [...events, ...this.enterNode(node.next)];
    }

    if (node.id === 'intro' || node.id === 'zheng') {
      this.phase = 'explore';
      if (node.id === 'intro') {
        this.objectiveValue = CH01_OBJECTIVES.wakeZheng;
        events.push({ type: 'objective', text: this.objectiveValue });
      }
    }

    return events;
  }

  /**
   * 战后征召段（含命名）播完 → 回到自由活动，让玩家自己走到小白身边开口。
   *
   * 2026-11-26 用户新稿最后一句是「准备完成之后，在这里跟我对话」，
   * 所以这里不能直接 `nodeCompleted()` 进结束卡；`prep` 是自由活动阶段（2026-11-27 起可存档，
   * 见 `FREE_ROAM_PHASES`），玩家点小白才 `finishPrep()`。
   */
  beginPrep(): Ch01Event[] {
    if (this.phase !== 'after') return [];
    this.currentNodeId = null;
    this.phase = 'prep';
    this.objectiveValue = CH01_OBJECTIVES.prepare;
    return [{ type: 'objective', text: this.objectiveValue }];
  }

  /** 玩家在准备阶段跟小白开口：交棒给第二节（结束卡）。 */
  finishPrep(): Ch01Event[] {
    if (this.phase !== 'prep') return [];
    this.phase = 'complete';
    this.objectiveValue = CH01_OBJECTIVES.complete;
    return [{ type: 'complete' }];
  }

  /** 剧情战失败后回寝室。 */
  onBattleDefeat(): Ch01Event[] {
    if (this.phase !== 'battle') return [];
    this.phase = 'after';
    this.objectiveValue = CH01_OBJECTIVES.afterBattle;
    return this.enterNode('after');
  }

  /** 读档、继续、正常播完与跳过共享暮色寝室；不重新开放首节交互。 */
  private enterEvening(phase: 'afterYangxin' | 'yangxinDone'): Ch01Event[] {
    this.phase = phase;
    this.talkedZheng = true;
    this.phoneFound = true;
    this.objectiveValue = phase === 'afterYangxin' ? YANGXIN_DORM_CARD.review : YANGXIN_DORM_CARD.rest;
    const events: Ch01Event[] = [{ type: 'objective', text: this.objectiveValue }];
    if (phase === 'afterYangxin') events.push(...this.enterNode('afterYangxin'));
    return events;
  }

  private enterNode(nodeId: Ch01NodeId): Ch01Event[] {
    const node = CH01_NODES[nodeId];
    this.currentNodeId = nodeId;

    if (nodeId === 'complete') {
      this.phase = 'complete';
      this.objectiveValue = CH01_OBJECTIVES.complete;
      return [{ type: 'complete' }];
    }

    if (nodeId === 'dream') this.phase = 'dream';
    else if (nodeId === 'after') this.phase = 'after';

    const events: Ch01Event[] = [];
    if (node.objective !== undefined) {
      this.objectiveValue = node.objective;
      events.push({ type: 'objective', text: this.objectiveValue });
    }
    // 选行按**进入节点这一刻**的流程状态走（例如窗户在 talkedZheng=false 时不播「救护车」收尾）。
    // 唯一真值 `dormNodeLines()` 在 `src/story/ch01-dorm.ts`，场景只消费事件里的 lines。
    events.push({ type: 'dialogue', nodeId, lines: dormNodeLines(nodeId, this.state) });
    return events;
  }
}

/** 战斗/继续游戏通过 payload 回来时使用。 */
export type Ch01ResumeData = { readonly resume: 'afterBattle' | 'explore' | 'complete' | 'afterYangxin' | 'yangxinDone' };

export function isCh01ResumeData(value: unknown): value is Ch01ResumeData {
  return (
    value !== null &&
    typeof value === 'object' &&
    ['afterBattle', 'explore', 'complete', 'afterYangxin', 'yangxinDone'].includes(
      String((value as { resume?: unknown }).resume),
    )
  );
}

/**
 * 「重看本节」restart 时传给场景的干净 data。
 *
 * Phaser 的 `ScenePlugin.restart(data?)` 在不传 data 时会**沿用上一次启动的 data**：
 * 从标题「继续游戏」进 `ch01.complete` 检查点时 data 是 `{ resume: 'complete' }`，
 * 点「重看本节」后 `init(data)` 又收到同一个 `{ resume: 'complete' }` → 又进结束状态 → 死循环。
 *
 * 这里显式给出 `resume: 'start'`（`isCh01ResumeData` 只认 afterBattle/explore/complete，
 * 所以场景会解析成 `resumeMode = 'start'`，从章节卡/开场整段重演）。
 *
 * - `preview`：预览会话 restart 后必须还认得自己，否则会写进真实进度；正式流程不能带这个键。
 * - `seed`：保住同一 seed 的确定性（预览选过的种子不该被 restart 换成默认值）。
 */
export interface Ch01EndCardRestartData {
  readonly resume: 'start';
  readonly preview?: true;
  readonly seed?: number;
}

export function endCardRestartData(
  options: { readonly preview?: boolean; readonly seed?: number } = {},
): Ch01EndCardRestartData {
  const seed = options.seed;
  return {
    resume: 'start',
    ...(options.preview === true ? { preview: true as const } : {}),
    ...(typeof seed === 'number' && Number.isFinite(seed) ? { seed } : {}),
  };
}

export { CH01_BATTLE_ID };
