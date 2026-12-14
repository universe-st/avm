import type { MapPoint } from '../map/types';
import { NO_QUEST_SAFE_INSETS } from './quest-marker-geometry';
import type { EmotionIcon } from './emotion-bubble-model';

/** 搜索沿用巡逻的 search 窗口，省略号表示敌人暂时丢失了目标。 */
export const SEARCH_ICON: EmotionIcon = {
  color: '#80faff',
  shapes: [-10, 0, 10].map(cx => ({ kind: 'fillCircle', cx, cy: -5, radius: 3 })),
};

/** 箭头方向取玩家到追兵的真实向量。避开页眉、警觉条和左右手控制区。 */
export function chasePointer(player: MapPoint, enemy: MapPoint, width: number, height: number, safe = NO_QUEST_SAFE_INSETS) {
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  if (!dx && !dy) return null;
  const left = 36 + safe.left, right = width - 36 - safe.right;
  const top = 258 + safe.top, bottom = height - 380 - safe.bottom;
  if (left >= right || top >= bottom) return null;
  const x = Math.max(left, Math.min(right, player.x));
  const y = Math.max(top, Math.min(bottom, player.y));
  const t = Math.min(
    dx ? ((dx > 0 ? right : left) - x) / dx : Infinity,
    dy ? ((dy > 0 ? bottom : top) - y) / dy : Infinity,
  );
  return { x: x + dx * t, y: y + dy * t, angle: Math.atan2(dy, dx) };
}
