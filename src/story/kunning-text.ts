import type { KunningPuzzleStage } from '../map/core/kunning-puzzle';

/**
 * 坤宁宫文案唯一真值（HUD 目标行 / 交互动作名 / 短通知）。
 *
 * 单独拆成纯数据文件（不依赖 Phaser、不依赖 `ch01-kunning.ts` 的节拍结构），
 * 这样 `src/map/core/kunning-puzzle.ts` 的 `kunningAutoObjective()` 可以直接取目标行，
 * 不会和剧本模块形成运行时循环依赖；`src/story/ch01-kunning.ts` 再把它们原样再导出。
 *
 * 口径：
 * - 目标行只描述「眼前这一步」，不剧透尚未触发的机关和敌人；
 * - 动作名不含键位/触屏差异（由场景的 `interactHint()` 补 `[E]` 或纯动作名）；
 * - 短通知走 `ctx.notify()`，不占对话框。
 */

/** 顶部目标行：按 `kunningPuzzleStage()` 的 8 个阶段一一对应。 */
export const KUNNING_OBJECTIVES: Readonly<Record<KunningPuzzleStage, string>> = {
  findClue: '先在宫外横街偷袭太监取得伪装，再前往东北方向的养心殿偏门',
  edict: '前往东宫墙外巷的废谕堆翻看写废的手谕',
  fountain: '回前庭莲池，按手谕背面的朱笔图样转动四尊石狮引水入渠',
  barrier: '到坤宁宫正殿内门，破开心防',
  boss: '过心防，迎战蒋妃',
  form: '完成变身，取得蒋妃的样貌',
  gate: '以蒋妃身份前往养心殿偏门',
  done: '坤宁宫已探索完成，仍可回走',
} as const;

export function kunningObjectiveFor(stage: KunningPuzzleStage): string {
  return KUNNING_OBJECTIVES[stage];
}

/** 底部交互键的动作名（不含键位差异）。 */
export const KUNNING_ACTIONS = {
  rotateLion: '转动石狮',
  readEdict: '翻看废谕',
  listenWall: '倾听墙内',
  viewEdict: '查看手谕',
  viewExit: '查看去向',
  returnCining: '返回慈宁宫',
  enterInnerGate: '查看正殿内门',
  approachYangxin: '前往养心殿偏门',
} as const;

export type KunningActionId = keyof typeof KUNNING_ACTIONS;

export function kunningActionLabel(id: KunningActionId): string {
  return KUNNING_ACTIONS[id];
}

/** 短反馈（`ctx.notify`）。一行说完，不带键位。 */
export const KUNNING_NOTICES = {
  /** 未拿到手谕残页图样时转石狮：石榫被心防锁着，转不动。 */
  lionNoClue: '石狮纹丝不动，像是被无形的东西锁着。',
  lionMisaligned: '狮口的水洒在渠外，石渠仍是干的。',
  lionAligned: '水头落进石渠，一路流进石莲盂里。',
  lionLocked: '四狮引水已定住，石渠长流不息。',
  lionsSolved: '四条石渠同时通水、莲池水满，心防碎了，正殿朱门开了。',
  barrierShort: '无形的心防挡住了去路。',
  barrierDagger: '光刃弹回，光膜只荡起细碎火星。',
  eavesdropDone: '墙内的谈话听得真切。',
  draftEmpty: '翻过一张写废的手谕，没找到有用的。',
  draftRead: '翻过一张写废的手谕。',
  clueFound: '废谕背面画着方池和四个朱圈，圈外朱线指向四方。',
  gateUnmasked: '金吾卫举枪拦住了去路。',
  gateWarn: '养心殿偏门只凭皇上手谕放行。',
  gateRejected: '没有手谕，也没能变成蒋妃的样子。',
  gatePassed: '养心殿偏门已通过。',
  jiangfeiYield: '巡逻幻影停步垂首，让开了路。',
  chestOpened: '宝箱已开启。',
  chestFailed: '开箱保存失败，请重试',
  returnCining: '回到慈宁宫北门。',
  completedStillExplore: '坤宁宫已探索完成，仍可回走。',
} as const;

export type KunningNoticeId = keyof typeof KUNNING_NOTICES;
