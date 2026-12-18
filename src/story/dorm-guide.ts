import { ITEM_ORDER, type ItemId } from '../rpg/items';
import { isNewItem, itemCount, type RunStateV1 } from '../rpg/run-state';

/** 卷宗的三个画面是一项操作，只有读完详情并关闭才算完成。物品行由菜单记录。 */
export const DORM_STEPS = ['dorm.move', 'dorm.quests', 'dorm.zheng', 'dorm.menu', 'dorm.loot', 'dorm.inspect'] as const;
export type DormStep = typeof DORM_STEPS[number];
export type DormHint = Exclude<DormStep, 'dorm.inspect'> | 'quest.list' | 'quest.detail';

export function dormHint(step: DormHint, touch: boolean, tracked = true): string {
  switch (step) {
    case 'dorm.move': return touch ? '按住摇杆，向外拖动一步。' : '用方向键或 WASD 移动一步。';
    case 'dorm.quests': return '打开「任务」，看看接下来要做什么。';
    case 'quest.list': return '点开进行中的任务，查看目标。';
    case 'quest.detail': return tracked ? '已自动追踪。关闭卷宗，跟着金星找目标。' : '星标可切换追踪。先关闭卷宗。';
    case 'dorm.zheng': return touch ? '点亮起的交互按钮，叫醒郑卿。' : '按 E 叫醒郑卿。';
    case 'dorm.menu': return '出发前，打开菜单查看角色。';
    case 'dorm.loot': return '捡到了新物品，打开菜单查看。';
  }
}

/** 只从真正增加且尚未查看的行中选一件。读档没有本次差量时保留新标记作为依据。 */
export function guideItem(run: RunStateV1, before?: RunStateV1): ItemId | undefined {
  return ITEM_ORDER.find(id => isNewItem(run, id) && (!before || itemCount(run, id) > itemCount(before, id)));
}

export class DormGuide {
  private latest: ItemId | undefined;

  constructor(private readonly seen: (id: DormStep) => boolean, private readonly learn: (id: DormStep) => void) {}

  move(): void {
    if (!this.seen('dorm.move')) this.learn('dorm.move');
  }

  loot(run: RunStateV1, before?: RunStateV1): void {
    this.latest = guideItem(run, before);
  }

  item(run: RunStateV1): ItemId | undefined {
    if (!this.seen('dorm.inspect') && this.latest && isNewItem(run, this.latest)) return this.latest;
    return undefined;
  }

  /** 询问下一步不写已学；中断后从未完成的动作继续。 */
  next(prep: boolean, zheng: boolean): DormHint | null {
    if (prep) {
      if (this.latest && !this.seen('dorm.loot') && !this.seen('dorm.inspect')) return 'dorm.loot';
      return this.seen('dorm.menu') ? null : 'dorm.menu';
    }
    if (!this.seen('dorm.move')) return 'dorm.move';
    if (!this.seen('dorm.quests')) return 'dorm.quests';
    return zheng && !this.seen('dorm.zheng') ? 'dorm.zheng' : null;
  }

  complete(step: 'quest.detail' | 'dorm.zheng' | 'dorm.menu' | 'dorm.loot'): void {
    if (step === 'dorm.loot' && !this.seen('dorm.menu')) this.learn('dorm.menu');
    this.learn(step === 'quest.detail' ? 'dorm.quests' : step);
  }
}
