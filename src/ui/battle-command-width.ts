// 四字 + 字形留白 + 图标 + 间距 + 两侧内缩。其余四键均分安全宽度。
const WIDE_ACTION = 166;

/** 取消移动 / 留在原地时攻击已禁用，互换宽度，不重建按钮或打断键盘焦点。 */
export function commandWidth(moveLabel: string, action: 'attack' | 'move'): number | 'fill' {
  const wide = moveLabel.length > 2 ? 'move' : 'attack';
  return action === wide ? WIDE_ACTION : 'fill';
}
