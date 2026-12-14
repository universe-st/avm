import { ITEM_DEFS, ITEM_ORDER, type ItemId } from '../rpg/items';
import { isNewItem, itemCount, type RunStateV1 } from '../rpg/run-state';

/** 说明卡仍供回看，短提示分别记已学，沿用任务和准备阶段的旧 id。 */
export const DORM_STEPS = ['dorm.move', 'dorm.quests', 'dorm.zheng', 'dorm.menu', 'dorm.loot', 'dorm.inspect'] as const;
export type DormStep = typeof DORM_STEPS[number];
export type DormHint = Exclude<DormStep, 'dorm.inspect'>;

export function dormHint(step: DormHint | null, touch: boolean): string {
  switch (step) {
    case 'dorm.move': return touch ? '按住摇杆，向外拖动' : '方向键或 WASD 移动';
    case 'dorm.quests': return '左上角「任务」可追踪目标';
    case 'dorm.zheng': return touch ? '点亮起的按钮叫醒郑卿' : '按 E 叫醒郑卿';
    case 'dorm.menu': return '继续探索，或找小白出发\n菜单里可查看角色和物品';
    case 'dorm.loot': return '右上角菜单 → 物品';
    default: return '';
  }
}

/** 只从真正增加且尚未查看的行中选一件。读档没有本次差量时保留新标记作为依据。 */
export function guideItem(run: RunStateV1, before?: RunStateV1): ItemId | undefined {
  return ITEM_ORDER.find(id => isNewItem(run, id) && (!before || itemCount(run, id) > itemCount(before, id)));
}

export function inspectHint(id: ItemId): string {
  return `选中「${ITEM_DEFS[id].name}」查看刚获得的物品`;
}

/** 只在可操作帧调用。高优先级的实际目标替换旧提示，离开目标立即撤掉。 */
export class DormGuide {
  private current: DormHint | null = null;
  private remaining = 0;
  private moved = false;
  private latest: ItemId | undefined;
  private acquired = false;

  constructor(private readonly seen: (id: DormStep) => boolean, private readonly learn: (id: DormStep) => void) {}

  dismiss(): void { this.current = null; }

  move(): void { this.moved = true; }

  loot(run: RunStateV1, before?: RunStateV1): void {
    this.latest = guideItem(run, before);
    this.acquired = !!this.latest;
  }

  item(run: RunStateV1): ItemId | undefined {
    if (this.seen('dorm.inspect')) return;
    return this.latest && isNewItem(run, this.latest) ? this.latest : guideItem(run);
  }

  inspect(run: RunStateV1): string {
    const id = this.item(run);
    if (!id) return '';
    this.learn('dorm.inspect');
    this.current = null;
    this.acquired = false;
    return inspectHint(id);
  }

  tick(ms: number, prep: boolean, zheng: boolean): DormHint | null {
    this.remaining -= ms;
    if (this.remaining <= 0 || (this.current === 'dorm.move' && this.moved) ||
      (this.current === 'dorm.zheng' && !zheng)) this.current = null;
    const next = prep ? this.acquired ? 'dorm.loot' : 'dorm.menu'
      : zheng ? 'dorm.zheng' : this.moved ? 'dorm.quests' : 'dorm.move';
    if (!this.seen(next)) {
      this.learn(next);
      this.current = next;
      this.remaining = next === 'dorm.menu' ? 8000 : 5600;
    }
    return this.current;
  }
}
