import type Phaser from 'phaser';
import type { Widget } from '@phaser-mvvm/phaser';
import type { MapPoint } from '../map/types';
import { SCREEN_LAYERS } from '../render/layers';
import { ITEM_DEFS } from '../rpg/items';
import { AVM_THEME } from '../theme/theme';
import { makeSceneText } from './cinematic';
import { pickupCount, pickupFrame, type pickupRows } from './dorm-feedback-model';
import { ITEM_ICON_KEYS } from './rpg-menu-model';

/** 页眉布局会随安全区、触屏与设置改变。只在飞入时查询已布局的按钮。 */
function menuCenter(root: Widget | null): MapPoint | null {
  if (!root?.visible) return null;
  if (root.name === 'stage-header-menu') {
    const { width, height } = root.appliedRect;
    return root.getWorldTransformMatrix().transformPoint(width / 2, height / 2);
  }
  for (const child of root.getWidgetChildren()) {
    const point = menuCenter(child);
    if (point) return point;
  }
  return null;
}

type Pickup = ReturnType<typeof pickupRows>[number] & { source: MapPoint };

/** 纯表现队列，无输入区、定时器或发奖回调。模态期间隐藏并停表。 */
export class DormPickup {
  private queue: Pickup[] = [];
  private age = 0;
  private display?: ReturnType<DormPickup['create']>;

  constructor(private scene: Phaser.Scene, private reduced: boolean) {}

  enqueue(source: MapPoint, rows: ReturnType<typeof pickupRows>): void {
    this.queue.push(...rows.map(row => ({ ...row, source })));
  }

  private create({ id, count }: Pickup) {
    const { colors } = AVM_THEME;
    const def = ITEM_DEFS[id];
    const use = def.contexts.includes('field') ? '战斗前在物品栏使用' : def.desc.split('\n')[0]!;
    const plate = this.scene.add.graphics().fillStyle(colors.surface, 0.97)
      .fillRoundedRect(-208, -72, 416, 144, 12).lineStyle(2, colors.borderStrong)
      .strokeRoundedRect(-208, -72, 416, 144, 12).fillStyle(colors.primary).fillRect(-208, -42, 5, 84);
    const quantity = makeSceneText(this.scene, -72, -3, `${def.name} ×${count}`, { size: 30, color: colors.text, bold: true, originX: 0 });
    const card = this.scene.add.container(360, 930, [plate,
      makeSceneText(this.scene, -72, -44, '获得物品', { size: 22, color: colors.primary, originX: 0 }),
      quantity,
      makeSceneText(this.scene, -72, 40, use, { size: 25, color: colors.focusRing, originX: 0 }),
    ]).setName('dorm-pickup').setDepth(SCREEN_LAYERS.stamp).setScrollFactor(0);
    const icon = this.scene.add.image(0, 0, ITEM_ICON_KEYS[id]).setName('dorm-pickup-icon')
      .setDepth(SCREEN_LAYERS.stamp + 1).setScrollFactor(0);
    return { card, icon, quantity };
  }

  sync(dt: number, available: boolean, page: Widget | null, feetY: number): void {
    const row = this.queue[0];
    if (!row) return;
    if (!available) {
      this.display?.card.setVisible(false);
      this.display?.icon.setVisible(false);
      return;
    }
    const frame = pickupFrame(this.age, this.reduced);
    if (!frame) {
      this.release();
      this.queue.shift();
      return;
    }
    this.display ??= this.create(row);
    const { card, icon, quantity } = this.display;
    if (frame.phase === 'read') {
      quantity.setText(`${ITEM_DEFS[row.id].name} ×${pickupCount(row.count, this.age, this.reduced)}`);
    }
    this.age += dt;
    // 寝室固定镜头。卡片落在下铺之间，玩家向下走到卡片前就让到上铺。
    card.y = feetY > 830 ? 440 : 930;
    const x = card.x - 139, y = card.y;
    const t = frame.progress;
    card.setVisible(frame.phase === 'read');
    icon.setVisible(true).setPosition(x, y);
    let size = 104;
    if (frame.phase === 'rise') {
      const from = row.source;
      icon.setPosition(from.x + (x - from.x) * t, from.y + (y - from.y) * t ** 3 - 84 * Math.sin(Math.PI * t));
      size *= 0.56 + 0.44 * t;
    } else if (frame.phase === 'fly') {
      const end = menuCenter(page);
      if (end) icon.setPosition(x + (end.x - x) * (2 * t - t * t), y + (end.y - y) * t);
      size *= 1 - 0.86 * t;
    }
    icon.setScale(size / Math.max(icon.width, icon.height));
  }

  private release(): void {
    this.display?.card.destroy();
    this.display?.icon.destroy();
    this.display = undefined;
    this.age = 0;
  }

  destroy(): void {
    this.release();
    this.queue = [];
  }
}
