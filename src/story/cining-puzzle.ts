/**
 * 慈宁宫 C4 机关文案唯一真值（目标行 / 交互动作名 / 短反馈）。
 *
 * 规则与项目其它场景一致：场景与 `src/world/cining-puzzles.ts` 不写死中文，
 * 只按机关状态取这里的一条；短反馈走 `ctx.notify()`，不占对话框。
 * 文案只解释「为什么开了/为什么没开」，机关本身必须能被画面读懂（缺瓣镜、
 * 双齿锁孔、水槽与石钵），不能靠长句替代动作反馈。
 */
import {
  areCiningLionsAligned,
  ciningPuzzleStage,
  type CiningLionName,
  type CiningPuzzleActionId,
  type CiningPuzzleStage,
  type CiningPuzzleState,
} from '../map/core/cining-puzzle';
import type { QuestDef, QuestId, QuestRow } from './quests';

/** 顶部目标行的当前已知目标。 */
export const CINING_PUZZLE_OBJECTIVES: Readonly<Record<CiningPuzzleStage, string>> = {
  westDoor: '到西花院，照镜验身开西侧花门',
  westBridge: '按下西岸石花，让西半桥浮出',
  eastDoor: '取得双齿铜钥，打开东院铃门',
  eastBridge: '到东岸摇铃，让东半桥浮出',
  lions: '转动四尊石狮，让水绕庭一周',
  exit: '从北拱门前往坤宁宫',
  done: '慈宁宫已探索完成，仍可回走',
} as const;

export function ciningPuzzleObjective(stage: CiningPuzzleStage): string {
  return CINING_PUZZLE_OBJECTIVES[stage];
}

/** 底部交互键的动作名（不含键位/触屏差异，由场景的 `interactHint()` 补）。 */
export const CINING_PUZZLE_ACTION_LABELS: Readonly<Record<CiningPuzzleActionId, string>> = {
  mirror: '照镜验身',
  echo: '重映',
  lock: '开锁',
  westBridge: '按下石花',
  eastBridge: '摇铃',
  exit: '查看去向',
  lion0: '转动石狮',
  lion1: '转动石狮',
  lion2: '转动石狮',
  lion3: '转动石狮',
} as const;

export function ciningPuzzleActionLabel(id: CiningPuzzleActionId): string {
  return CINING_PUZZLE_ACTION_LABELS[id];
}

/** 北出口在 G8 已播完、再次互动时的动作名（前往下一节坤宁宫）。 */
export const CINING_EXIT_LEAVE_LABEL = '前往坤宁宫';

/** 短反馈（`ctx.notify`）。一行说完，不带键位。 */
export const CINING_PUZZLE_NOTICES = {
  mirrorOpened: '镜中缺瓣归位，花门开了。',
  mirrorNotDisguised: '镜里映出的不是掌花太监。',
  mirrorWrongDisguise: '帽上金花不缺角，镜纹对不上。',
  echoStarted: '漏窗里又映出他走过的最后几步。',
  echoUnavailable: '漏窗里没有映出什么。',
  lockNoKey: '锁孔有两道齿，身上没有铜钥。',
  lockKeyOnGround: '铜钥还躺在东院地上。',
  lockOpened: '双齿对上了锁芯，铃门开了。',
  westBridgeRaised: '石花归位，西侧桥面从水里浮起。',
  eastBridgeRaised: '铜铃归位，东侧桥面从水里浮起。',
  westBridgeDoorClosed: '桥座还在花门后。',
  eastBridgeDoorClosed: '桥座还在铃门后。',
  bothBridges: '两半桥相接，双闩缩回。',
  lionMisaligned: '水从兽口滴在断槽上，停了。',
  lionLocked: '四狮已定住，水纹不再动。',
  lionsSolved: '四段水路首尾相接，北拱门机括松开。',
  northArchOpened: '北拱门开了，殿后夹道通向坤宁宫。',
  exitCompleted: '慈宁宫已探索完成。穿过北面的宫门，便进入坤宁宫。',
  exitRepeat: '北面的宫门通向坤宁宫，可随时前往。',
} as const;

const LION_PLACE_LABELS: Readonly<Record<CiningLionName, string>> = {
  northWest: '西北',
  northEast: '东北',
  southEast: '东南',
  southWest: '西南',
};

const LION_ORDER: readonly CiningLionName[] = [
  'northWest',
  'northEast',
  'southEast',
  'southWest',
];

/** 这一尊转对之后，水实际流到了哪一尊脚下（下一尊 = 数组下一项，末尾绕回西北）。 */
export function ciningLionWaterNotice(index: number): string {
  const source = LION_ORDER[index];
  const next = LION_ORDER[(index + 1) % LION_ORDER.length];
  if (!source || !next) return CINING_PUZZLE_NOTICES.lionsSolved;
  return `${LION_PLACE_LABELS[source]}狮口的水，流进了${LION_PLACE_LABELS[next]}狮脚下的石钵。`;
}

/* ------------------------------------------------------------------ *
 * 任务面板 / 追踪（`src/ui/quest-panel.ts` + `src/story/quests.ts`）
 * ------------------------------------------------------------------ */

/**
 * 慈宁宫任务 id。与机关阶段同名（`westDoor` … `exit`），另加终态 `done`。
 * 任务只列「已完成 + 当前已知目标」，不预告没走过的机关和没见过的敌人。
 */
export const CINING_QUEST_IDS = {
  westDoor: 'q.cining.westDoor',
  westBridge: 'q.cining.westBridge',
  eastDoor: 'q.cining.eastDoor',
  eastBridge: 'q.cining.eastBridge',
  lions: 'q.cining.lions',
  exit: 'q.cining.exit',
  done: 'q.cining.done',
} as const satisfies Readonly<Record<string, QuestId>>;

export type CiningQuestId = (typeof CINING_QUEST_IDS)[keyof typeof CINING_QUEST_IDS];

/** 任务文案唯一真值：只说眼前这一步该怎么做，不透露雾外敌人/巡逻。 */
export const CINING_QUEST_DEFS: Readonly<Record<CiningQuestId, QuestDef>> = {
  [CINING_QUEST_IDS.westDoor]: {
    id: CINING_QUEST_IDS.westDoor,
    title: '照镜开西侧花门',
    detail: '西花院的花门旁有一面缺瓣铜镜，门上认的是照镜时的身份。到镜前照一照，对得上就能开门。',
    targetLabel: '慈宁宫·西花门',
    targetRef: 'cining.westGate',
  },
  [CINING_QUEST_IDS.westBridge]: {
    id: CINING_QUEST_IDS.westBridge,
    title: '按下西岸石花',
    detail: '花门后是石花桥座。按下石花，西半桥会从水里浮出来，接回池心石台。',
    targetLabel: '慈宁宫·石花桥座',
    targetRef: 'cining.westBridge',
  },
  [CINING_QUEST_IDS.eastDoor]: {
    id: CINING_QUEST_IDS.eastDoor,
    title: '打开东院铃门',
    detail: '东石院的铃门锁孔有两道齿。找到能对上锁芯的双齿铜钥，再到锁前开锁。',
    targetLabel: '慈宁宫·铃门',
    targetRef: 'cining.eastGate',
  },
  [CINING_QUEST_IDS.eastBridge]: {
    id: CINING_QUEST_IDS.eastBridge,
    title: '到东岸摇铃',
    detail: '铃门后是铜铃桥座。摇响铜铃，东半桥会从水里浮出来，接回池心石台。',
    targetLabel: '慈宁宫·铜铃桥座',
    targetRef: 'cining.eastBridge',
  },
  [CINING_QUEST_IDS.lions]: {
    id: CINING_QUEST_IDS.lions,
    title: '转动四尊石狮',
    detail: '石狮每次顺时针转九十度。让四段水路首尾相接、绕庭一周，北拱门的机括就会松开。',
    targetLabel: '慈宁宫·四狮水庭',
    targetRef: 'cining.lions',
  },
  [CINING_QUEST_IDS.exit]: {
    id: CINING_QUEST_IDS.exit,
    title: '从北拱门前往坤宁宫',
    detail: '四段水路已通，北拱门开了。去殿后夹道看看出口；看过仍可折返。',
    targetLabel: '慈宁宫·北拱门',
    targetRef: 'cining.exit',
  },
  [CINING_QUEST_IDS.done]: {
    id: CINING_QUEST_IDS.done,
    title: '慈宁宫已探索完成',
    detail: '穿过北面的宫门，前往坤宁宫；仍可在宫苑里回走、找齐宝箱。',
    targetLabel: null,
  },
};

const CINING_QUEST_LADDER: readonly Exclude<CiningQuestId, typeof CINING_QUEST_IDS.done>[] = [
  CINING_QUEST_IDS.westDoor,
  CINING_QUEST_IDS.westBridge,
  CINING_QUEST_IDS.eastDoor,
  CINING_QUEST_IDS.eastBridge,
  CINING_QUEST_IDS.lions,
  CINING_QUEST_IDS.exit,
];

/** 某个机关阶段对应的任务 id（`done` → 完成条）。 */
export function ciningQuestIdForStage(stage: CiningPuzzleStage): CiningQuestId {
  return CINING_QUEST_IDS[stage];
}

/**
 * 当前该展示的任务行：**只列已经完成的步骤 + 当前正在做的一条**（菜单里可回看已完成，不剧透后续）。
 *
 * 顺序跟玩家实际推进一致：东院先开时，先列铃门完成 → 东桥进行中；东桥升起后再把西线作为
 * 当前目标接上。四狮全对齐后，离开出口阶段前不再显示「四狮」为进行中。
 */
export function ciningQuestRows(state: CiningPuzzleState): readonly QuestRow<CiningQuestId>[] {
  if (state.completed) {
    return [
      ...CINING_QUEST_LADDER.map((id): QuestRow<CiningQuestId> => ({ id, status: 'done' })),
      { id: CINING_QUEST_IDS.done, status: 'active' },
    ];
  }
  const rows: QuestRow<CiningQuestId>[] = [];
  const done = (id: CiningQuestId): void => { rows.push({ id, status: 'done' }); };
  const eastFirst = !state.westDoor && (state.eastDoor || state.eastBridge);
  if (eastFirst) {
    if (state.eastDoor) done(CINING_QUEST_IDS.eastDoor);
    if (state.eastBridge) done(CINING_QUEST_IDS.eastBridge);
  } else {
    if (state.westDoor) done(CINING_QUEST_IDS.westDoor);
    if (state.westBridge) done(CINING_QUEST_IDS.westBridge);
    if (state.eastDoor) done(CINING_QUEST_IDS.eastDoor);
    if (state.eastBridge) done(CINING_QUEST_IDS.eastBridge);
  }
  const bridgesOpen = state.westDoor && state.westBridge && state.eastDoor && state.eastBridge;
  if (bridgesOpen && areCiningLionsAligned(state.lions)) done(CINING_QUEST_IDS.lions);
  const activeId = ciningQuestIdForStage(ciningPuzzleStage(state));
  if (!rows.some((row) => row.id === activeId)) rows.push({ id: activeId, status: 'active' });
  return rows;
}
