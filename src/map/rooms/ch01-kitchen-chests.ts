import { distance } from '../core/room';
import { hasLineOfSight } from '../core/vision';
import type { MapPoint, RoomDef } from '../types';

/** 固定 ID 与掉落绑定，移动位置或调整数组顺序不会改变旧档里的箱子。 */
export interface KitchenChest {
  readonly id: string;
  readonly at: readonly [number, number];
  readonly chips: number;
}

export const KITCHEN_CHEST_RADIUS = 120;
export const KITCHEN_CHESTS: readonly KitchenChest[] = [
  // 柴房
  { id: 'ch01.kitchen.01', at: [5, 58], chips: 1 },
  { id: 'ch01.kitchen.02', at: [15, 61], chips: 1 },
  { id: 'ch01.kitchen.03', at: [27, 59], chips: 2 },
  { id: 'ch01.kitchen.04', at: [27, 51], chips: 1 },
  // 灶房
  { id: 'ch01.kitchen.05', at: [9, 46], chips: 1 },
  { id: 'ch01.kitchen.06', at: [27, 39], chips: 2 },
  { id: 'ch01.kitchen.07', at: [4, 33], chips: 1 },
  { id: 'ch01.kitchen.08', at: [22, 27], chips: 1 },
  // 备膳间
  { id: 'ch01.kitchen.09', at: [9, 22], chips: 1 },
  { id: 'ch01.kitchen.10', at: [4, 18], chips: 1 },
  { id: 'ch01.kitchen.11', at: [27, 18], chips: 2 },
  // 库房
  { id: 'ch01.kitchen.12', at: [4, 8], chips: 3 },
  { id: 'ch01.kitchen.13', at: [10, 4], chips: 1 },
  // 传膳廊
  { id: 'ch01.kitchen.14', at: [26, 12], chips: 1 },
  { id: 'ch01.kitchen.15', at: [27, 5], chips: 1 },
];

export function canReachKitchenChest(room: RoomDef, feet: MapPoint, box: MapPoint): boolean {
  return distance(feet, box) <= KITCHEN_CHEST_RADIUS && hasLineOfSight(room, feet, box);
}
