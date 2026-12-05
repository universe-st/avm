import {
  CH01_PREP_ASK_LEAD,
  CH01_PREP_CHOICES,
  CH01_PREP_READY_LINES,
  CH01_PREP_STATUS_LINES,
  CH01_PREP_SYSTEM_NOTE,
  prepSnackLine,
  type Ch01PrepChoiceId,
  type PrepSnackCounts,
} from './ch01-prep';
import type { DialogueLine } from './dialogue';

/**
 * 准备阶段「出发前枢纽」的纯状态机（无 Phaser，可单测）。
 *
 * 与 `src/story/inquiry.ts` 是同一种用法（菜单 → 播分支 → 回菜单），但语义**刻意不同**：
 * inquiry 是「提问清单」，问过的问题从菜单里消失；这里是「出发点」，四个选项**始终都在**，
 * 玩家问多少遍都行，直到自己选「准备好了。」。
 *
 * 阶段：
 * - `menu`：四选项菜单（可反复点）；
 * - `branch`：选项 1/2 的分支在播；播完 `prepHubAfterBranch()` 回 `menu`；
 * - `roam`：选了「我再去准备一下。」——菜单关掉、控制权还回去，**不播台词、不推进流程**；
 *   下次再跟小白开口仍从 `startPrepHub()` 的开场句重来；
 * - `departing`：选项「准备好了。」的出发句在播；播完直接推进流程（`finishPrep()`），**不回菜单**。
 *
 * 场景只消费这里返回的「下一步」；台词真值全在 `src/story/ch01-prep.ts`。
 */
export type PrepHubStage = 'menu' | 'branch' | 'roam' | 'departing';

export interface PrepHubState {
  readonly stage: PrepHubStage;
}

const MENU_STATE: PrepHubState = Object.freeze({ stage: 'menu' });
const ROAM_STATE: PrepHubState = Object.freeze({ stage: 'roam' });

export function initialPrepHubState(): PrepHubState {
  return MENU_STATE;
}

export interface PrepHubMenuItem {
  readonly id: Ch01PrepChoiceId;
  readonly label: string;
}

/**
 * 菜单项：**永远是四个**（不因问过而消失、也不重新编号）。
 *
 * 特意不接收 state：这是「菜单内容与问过多少次无关」的声明，防止以后有人照着
 * `inquiryMenuItems()` 的样子给它加上「只剩没问的」语义。
 */
export function prepHubMenuItems(): readonly PrepHubMenuItem[] {
  return CH01_PREP_CHOICES;
}

/** 选项 1 的完整分支：固定 4 句 + 背包二选一的那一句 + 黄色系统行。 */
export function prepAskLines(counts: PrepSnackCounts): readonly DialogueLine[] {
  return [...CH01_PREP_ASK_LEAD, prepSnackLine(counts), CH01_PREP_SYSTEM_NOTE];
}

/** 点了一个选项之后的下一步。 */
export interface PrepHubPick {
  readonly state: PrepHubState;
  readonly lines: readonly DialogueLine[];
  /** 选的是「准备好了。」：播完就出发（`finishPrep()`），不回菜单。 */
  readonly departs: boolean;
  /** 选的是「我再去准备一下。」：直接关窗回自由活动，**没有台词可播**。 */
  readonly resumesRoam: boolean;
}

/**
 * 点一个选项 → 下一步。**只有 `menu` 阶段能推进**。
 *
 * 菜单关掉、分支在播（或白闪出发）的这段时间里，任何重复调用/连点都是 `null`：
 * 「每次只推进一次」由这里保证，场景不需要再自己加锁。
 * 不认识的 id（改稿、坏输入）同样返回 `null`，由场景重开菜单，绝不把玩家卡死。
 */
export function pickPrepChoice(
  state: PrepHubState,
  id: string,
  counts: PrepSnackCounts,
): PrepHubPick | null {
  if (state.stage !== 'menu') return null;
  if (id === 'ask') {
    return {
      state: { stage: 'branch' },
      lines: prepAskLines(counts),
      departs: false,
      resumesRoam: false,
    };
  }
  if (id === 'zheng') {
    return {
      state: { stage: 'branch' },
      lines: CH01_PREP_STATUS_LINES,
      departs: false,
      resumesRoam: false,
    };
  }
  if (id === 'later') {
    // 空台词 + `roam` 阶段：场景据此只关菜单、还控制权，不调 `startDialogue`。
    return { state: ROAM_STATE, lines: [], departs: false, resumesRoam: true };
  }
  if (id === 'ready') {
    return {
      state: { stage: 'departing' },
      lines: CH01_PREP_READY_LINES,
      departs: true,
      resumesRoam: false,
    };
  }
  return null;
}

/**
 * 分支播完（自然过完或跳过）→ 回到同一个四选项菜单。
 *
 * 出发段（`departing`）播完不回菜单：那一段的收尾是白闪 + `finishPrep()`，
 * 传进来时原样返回，避免「出发了又弹一次菜单」。
 */
export function prepHubAfterBranch(state: PrepHubState): PrepHubState {
  return state.stage === 'branch' ? MENU_STATE : state;
}
