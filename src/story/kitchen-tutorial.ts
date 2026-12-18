import type { AttackFeedbackState } from '../ui/attack-target';

export type KitchenStep = 'kitchen.map' | 'kitchen.look' | 'kitchen.sneak' | 'kitchen.backstab' | 'kitchen.attack';

/** 只消费 HUD 已判定的机会。危险中不插入地图、观察或潜行练习。 */
export function kitchenLesson(
  state: { opening: boolean; moved: boolean; nearWall: boolean; attack: AttackFeedbackState; chasing: boolean },
  seen: (id: KitchenStep) => boolean,
): KitchenStep | null {
  if (state.attack !== 'none') {
    const id = state.attack === 'backstab' ? 'kitchen.backstab' : 'kitchen.attack';
    return seen(id) ? null : id;
  }
  if (state.chasing) return null;
  if (state.opening && !seen('kitchen.map')) return 'kitchen.map';
  if (state.moved && !seen('kitchen.look')) return 'kitchen.look';
  if (state.nearWall && !seen('kitchen.sneak')) return 'kitchen.sneak';
  return null;
}

export const MAP_LOCATE = '深色处尚未探索。点自己的金色圆点返回。';

export function kitchenInstruction(id: KitchenStep, touch: boolean, side: 'left' | 'right' | 'both'): string {
  switch (id) {
    case 'kitchen.map': return '点「地图」，看看已经探索过的地方。';
    case 'kitchen.look': {
      const area = side === 'both' ? '任一侧' : side === 'left' ? '左侧' : '右侧';
      return `在${area}亮区${touch ? '滑动' : '拖动鼠标'}转向，墙会挡住视线。${touch ? '推满摇杆' : '移动时按住 R'}可跑步。`;
    }
    case 'kitchen.sneak': return `贴墙${touch ? '点「潜行」' : '按 Shift 或点「潜行」'}，走得更慢、更隐蔽。离墙后自动起身。`;
    case 'kitchen.backstab': return '点「偷袭」了解，本次不出手。背后偷袭不进战斗，能变身 10 秒。';
    case 'kitchen.attack': return '点「攻击」了解，本次不出手。「?」时我方先手，「!」时按速度行动。';
  }
}
