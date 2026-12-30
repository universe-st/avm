/**
 * 兼容旧路径的 re-export：唯一实现在 `src/explore/features/chests/chest-field.ts`。
 *
 * 这里不得再留第二份实现；新代码请直接 import features 目录。
 */
export {
  FIELD_CHEST_EXPLORED_ALPHA,
  FIELD_CHEST_RADIUS,
  canReachFieldChest,
  chestFeetY,
  fieldChestVisible,
} from '../explore/features/chests/chest-field';
