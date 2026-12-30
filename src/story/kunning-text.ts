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

/**
 * 顶部目标行兼容表：按 `kunningPuzzleStage()` 的 8 个阶段一一对应。
 *
 * 注意：正式 HUD / 任务列表 / 追踪箭头的唯一真值是 `kunning-guide-plan.ts` 的
 * `kunningGuidePlan()`（它在本表基础上使用更精确的 10 分支句子），本表保留给
 * 旧调用与 `kunningObjectiveFor()` 兼容。
 */
export const KUNNING_OBJECTIVES: Readonly<Record<KunningPuzzleStage, string>> = {
  findClue: '前往养心殿偏门外巷偷袭落单太监借行头，再去偏门探查门禁',
  edict: '前往东宫墙外巷的废谕堆翻看手谕',
  fountain: '回前庭莲池，按手谕上的朱线箭头转动四尊石狮引水入池',
  barrier: '查看正殿内门的心防',
  boss: '前往正殿内门迎战蒋妃',
  form: '接过蒋妃的样貌，稳住这具化身',
  gate: '以蒋妃身份前往东北方向的养心殿偏门',
  done: '坤宁宫已探索完成，仍可回走，也可返回慈宁宫。',
} as const;

export function kunningObjectiveFor(stage: KunningPuzzleStage): string {
  return KUNNING_OBJECTIVES[stage];
}

/** 底部交互键的动作名（不含键位差异）。 */
export const KUNNING_ACTIONS = {
  rotateLion: '转动石狮',
  readEdict: '翻看废谕',
  listenWall: '倾听墙内',
  readMainEdict: '翻找手谕',
  readDraft: '翻看废稿',
  viewEdict: '查看手谕',
  viewExit: '查看去向',
  returnCining: '返回慈宁宫',
  enterInnerGate: '查看正殿内门',
  approachYangxin: '前往养心殿偏门',
  reReadDraft: '重看废稿',
  retryBoss: '挑战蒋妃',
} as const;

export type KunningActionId = keyof typeof KUNNING_ACTIONS;

export function kunningActionLabel(id: KunningActionId): string {
  return KUNNING_ACTIONS[id];
}

/** 短反馈（`ctx.notify`）。一行说完，不带键位。 */
export const KUNNING_NOTICES = {
  /** 未拿到手谕残页图样时转石狮：石榫被心防锁着，转不动。 */
  lionNoClue: '石狮纹丝不动，像是被无形的东西锁着。',
  lionMisaligned: '狮口的水洒在岸边青砖上，没有流进莲池。',
  lionAligned: '水柱稳稳注进莲池，这道水引对了。',
  lionLocked: '四狮引水已定住，莲池清波不息。',
  lionsSolved: '四股水都引进莲池了，水脉贯通！',
  barrierShort: '无形的心防挡住了去路。',
  barrierDagger: '光刃弹回，光膜只荡起细碎火星。',
  eavesdropDone: '墙内的谈话听得真切。',
  draftEmpty: '这张废稿已经翻过了。',
  draftRead: '翻过一张写废的手谕。',
  clueFound: '手谕背面画着两方莲池和四个小朱圈，圈旁朱箭头指向四方。',
  gateUnmasked: '金吾卫举枪拦住了去路。',
  gateWarn: '养心殿偏门只凭皇上手谕放行。',
  gateBreakoutManual: '金吾卫认得你——主动按交互可强行突围，或先去别处。',
  gateRejected: '没有手谕，也没能变成蒋妃的样子。',
  gatePassed: '养心殿偏门已通过。',
  jiangfeiYield: '巡逻幻影停步垂首，让开了路。',
  chestOpened: '宝箱已开启。',
  chestFailed: '开箱保存失败，请重试',
  returnCining: '回到慈宁宫北门。',
  completedStillExplore: '坤宁宫仍可自由探索；前方养心殿待续。',
  /** 未偷听就翻废稿堆：给明确指引而不是静默 return。 */
  needEavesdropFirst: '现在乱翻这些废纸也没用，先去西墙附近探探宫里的口风。',
  /** 未借到太监行头靠近偏门。 */
  yangxinNeedDisguise: '门岗盘查极严，先借一身太监行头再靠近偏门。',
  /** 门岗受阻后仍靠近未开的偏门。 */
  yangxinStillClosed: '偏门不开，再靠近也只会招来守卫。',
  /** 通关后继续探索时点「查看去向」（viewExit）。 */
  yangxinNextChapterPending:
    '养心殿尚未开放——第一章后续内容待续，当前可在坤宁宫继续探索或返回慈宁宫。',
  saveDenied: '进度保存失败，请稍后再试。',
  bossRetry: '蒋妃仍在殿内，随时可以再战。',
  bossWon: '蒋妃倒下了，上前接过她的样貌。',
} as const;

export type KunningNoticeId = keyof typeof KUNNING_NOTICES;
