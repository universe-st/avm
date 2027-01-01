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
 * 引导阶段目标句唯一真值（供 `kunning-guide-plan.ts` 各阶段直接引用）。
 * 只说「去哪儿、为什么」，不写解法与机关答案；HUD、任务列表与追踪箭头同源。
 */
export const KUNNING_GUIDE_OBJECTIVES = {
  goYangxin: '去东北边的养心殿偏门看看',
  borrowDisguise: '弄一身太监行头，好混到偏门前',
  goYangxinDisguised: '趁行头未散，赶往养心殿偏门',
  toInnerGate: '去坤宁宫找蒋妃娘娘',
  findClue: '在坤宁宫里找找打开内门的法子',
  toEdictPile: '去东边墙外翻翻那些废纸',
  solveLions: '回前庭莲池，瞧瞧那四尊石狮',
  faceBoss: '四狮引水已成，去正殿内门',
  transformPending: '接过蒋妃的样貌，稳住这身化身',
  passYangxin: '以蒋妃的模样去养心殿偏门',
  completed: '养心殿待续，可继续探索坤宁宫',
} as const;

/**
 * 旧版 8 段粗粒度阶段兼容表：全部从 `KUNNING_GUIDE_OBJECTIVES` 派生（不再维护第二套句子）。
 * 正式 HUD / 任务列表 / 追踪箭头仍走 `kunning-guide-plan.ts` 的 `kunningGuidePlan()`。
 */
export const KUNNING_OBJECTIVES: Readonly<Record<KunningPuzzleStage, string>> = {
  findClue: KUNNING_GUIDE_OBJECTIVES.goYangxin,
  edict: KUNNING_GUIDE_OBJECTIVES.toEdictPile,
  fountain: KUNNING_GUIDE_OBJECTIVES.solveLions,
  barrier: KUNNING_GUIDE_OBJECTIVES.faceBoss,
  boss: KUNNING_GUIDE_OBJECTIVES.faceBoss,
  form: KUNNING_GUIDE_OBJECTIVES.transformPending,
  gate: KUNNING_GUIDE_OBJECTIVES.passYangxin,
  done: KUNNING_GUIDE_OBJECTIVES.completed,
} as const;

export function kunningObjectiveFor(stage: KunningPuzzleStage): string {
  return KUNNING_OBJECTIVES[stage];
}

/** 底部交互键的动作名（不含键位差异）。 */
export const KUNNING_ACTIONS = {
  rotateLion: '转动石狮',
  readEdict: '翻看废谕',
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
  /** 未拿到手谕残页图样时转石狮：底座刻着「奉谕引泉」，水口认谕不认人。 */
  lionNoClue: '石狮底座刻着「奉谕引泉」四字，水口像是认谕不认人。',
  lionMisaligned: '水柱洒在岸边青砖上，没能流进莲池。',
  lionAligned: '水柱稳稳注进莲池，这一道引对了。',
  lionLocked: '四狮引水已定住，莲池清波不息。',
  lionsSolved: '四股清流齐汇莲池，水脉贯通！',
  barrierShort: '一道无形的心防挡住了去路。',
  barrierDagger: '白光被硬生生弹回，光膜只荡起细碎火星。',
  eavesdropDone: '墙里的私语听了个真切。',
  draftEmpty: '这张废稿刚才已经翻过了。',
  draftRead: '翻过一张写了一半的废稿。',
  clueFound: '手谕背面画着两方莲池与四枚朱圈，圈旁朱箭头各自指明朝向。',
  gateUnmasked: '两名金吾卫横枪拦住了去路。',
  gateWarn: '养心殿偏门只凭皇上手谕放行。',
  gateBreakoutManual: '金吾卫已认得你——再主动交互将强行突围，也可先去别处。',
  gateRejected: '既无手谕，也不是蒋妃的模样。',
  gatePassed: '养心殿偏门已通过。',
  jiangfeiYield: '巡逻幻影停步垂首，恭敬让开了路。',
  chestOpened: '宝箱已开启。',
  chestFailed: '开箱保存失败，请重试',
  returnCining: '回到慈宁宫北门。',
  completedStillExplore: '坤宁宫仍可自由探索；前方养心殿待续。',
  /** 未借到太监行头靠近偏门。 */
  yangxinNeedDisguise: '门岗盘查极严，先借一身太监行头再靠近偏门。',
  /** 门禁前（还没在偏门听过守卫说放行规则）：正殿内门推不开，不感兴趣、不推进剧情。 */
  preGateInnerGate: '正殿大门推不开，先去养心殿偏门看看。',
  /** 已听过 1-B 门岗拦路后再空手靠近偏门：不重播整段对话，只给一句轻提示。 */
  gateWarnRevisit: '门岗盘查极严，穿成这样可过不去。',
  /** 门岗受阻后仍靠近未开的偏门。 */
  yangxinStillClosed: '偏门紧闭，再凑近只会招来守卫。',
  /** 通关后继续探索时点「查看去向」（viewExit）。 */
  yangxinNextChapterPending:
    '养心殿尚未开放——第一章后续内容待续，当前可在坤宁宫继续探索或返回慈宁宫。',
  saveDenied: '进度保存失败，请稍后再试。',
  bossRetry: '蒋妃仍在殿内守候，整顿好随时可以再战。',
  bossWon: '蒋妃退散了，上前接过她的样貌。',
} as const;

export type KunningNoticeId = keyof typeof KUNNING_NOTICES;
