export const battleGuideText = {
  order: '头像从左到右是行动顺序。速度越快，跑条越快。点这里继续。',
  will: '意志用来放技能。移动、防御或待机可回 1 点。点状态栏继续。',
  move: '点「移动」，看看能走到哪里。',
  approach: '只能攻击相邻的敌人。点「移动」靠近对手。',
  slot: '点一个空心蓝环，移动到那里。',
  guard: '点「防御」，减少接下来受到的伤害。',
  attack: '敌人就在旁边。点「攻击」选招。',
  skill: '点一招试试。普通攻击不耗意志。',
  enemy: '点亮框里的敌人，选定这次攻击的目标。',
  confirm: '点「确认攻击」出招，或点「取消」重新选招。',
  landing: '点箭头选落点，也可以点「留在原地」。',
} as const;

export type BattleLesson = 'battle.order' | 'battle.will' | 'battle.guard' | 'battle.move' | 'battle.attack' | 'battle.landing';

/** 只在回合可操作时调用。金殿的攻击键触发剧情，不是可用技能。 */
export function nextBattleGuide(
  state: { kitchen: boolean; pending: boolean; will: boolean; attack: boolean; move: boolean; guard: boolean },
  learned: (lesson: BattleLesson) => boolean,
): BattleLesson | null {
  if (state.pending) return learned('battle.landing') ? null : 'battle.landing';
  if (!learned('battle.order')) return 'battle.order';
  if (state.kitchen) {
    if (state.will && !learned('battle.will')) return 'battle.will';
    if (state.attack && !learned('battle.attack')) return 'battle.attack';
  }
  if ((!state.kitchen || !state.attack) && state.move && !learned('battle.move')) return 'battle.move';
  if (state.guard && !learned('battle.guard')) return 'battle.guard';
  return null;
}
