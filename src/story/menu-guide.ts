import { ITEM_DEFS, type ItemId } from '../rpg/items';

export const MENU_GUIDE = {
  character: '打开「角色」，查看出发前的状态。',
  items: '打开「物品」，看看刚拿到的东西。',
  pick: (id: ItemId) => `点「${ITEM_DEFS[id].name}」，在右侧查看用途。`,
  hp: '点生命属性，看看当前生命和上限。',
  detail: '展开详细规则，了解属性如何计算。',
  level: (name: string) => `「${name}」可以升级了。点这里看等级和情绪。`,
  costs: '核对威力和碎片（持有 / 需要）。点此不会升级。',
  node: '点一颗星，查看这个节点的加成。',
  bonus: '点此核对品格碎片用量。按「点亮」才会消耗。',
};
