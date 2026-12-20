import type Phaser from 'phaser';
import { AVM_THEME } from '../theme/theme';
import {
  CINING_FLOWER_MARKER,
  CINING_ROLE_MARKER_COLORS,
  ciningFlowerMarkerPetals,
  ciningPetalOutline,
} from '../map/core/cining-role-marker';

/**
 * 身份目标「身上记号」的画法（Phaser 表现层，两处共用）：
 * - `CiningEnemyActor`：场上的掌花太监 / 持钥金吾卫；
 * - `CiningDisguiseBody`：善变后顶在玩家脚底的替身（冒充掌花太监时也挂同一枚坠子）。
 *
 * 几何/配色唯一真值在 `map/core/cining-role-marker.ts`；这里只负责画。
 * 都是程序 Graphics，不新增素材、不改角色 sheet。
 */
export type CiningMarkerRole = 'flower' | 'key' | 'sentry' | 'patrol';

export function drawCiningRoleMarker(
  graphics: Phaser.GameObjects.Graphics,
  role: CiningMarkerRole,
  ghost = false,
): void {
  graphics.clear();
  if (ghost) return;
  if (role === 'key') {
    drawKey(graphics);
    return;
  }
  if (role === 'flower') drawFlowerHatPin(graphics);
}

/** 掌花太监：帽上「缺右上角一瓣」的金花簪饰（别针 + 深底金环 + 四瓣金花 + 空瓣轮廓 + 红穗）。 */
function drawFlowerHatPin(graphics: Phaser.GameObjects.Graphics): void {
  const M = CINING_FLOWER_MARKER;
  const C = CINING_ROLE_MARKER_COLORS;
  const x = M.x;
  const y = M.y;

  // 别针头：从圆底顶上伸进帽冠，读作「别在帽上的一枚金花」。
  graphics.lineStyle(2.2, C.goldDeep, 0.95);
  graphics.beginPath();
  graphics.moveTo(x - 4, y - M.backingRadius - M.pinLength);
  graphics.lineTo(x + 2, y - M.backingRadius + 3);
  graphics.strokePath();

  // 深色圆底盘 + 金色外圈（一圈柔光 + 一圈实线）：蓝袍上也读得清。
  graphics.fillStyle(C.backing, 0.88);
  graphics.fillCircle(x, y, M.backingRadius);
  graphics.lineStyle(5, C.gold, 0.2);
  graphics.strokeCircle(x, y, M.backingRadius + 2.5);
  graphics.lineStyle(1.8, C.gold, 0.95);
  graphics.strokeCircle(x, y, M.backingRadius);

  // 五瓣：右上那一瓣（与花门铜镜同一个角度、同一个缺口）只留淡轮廓，其余四瓣填亮金。
  for (const petal of ciningFlowerMarkerPetals()) {
    const outline = ciningPetalOutline(
      petal.x,
      petal.y,
      petal.angle,
      M.petalHalfWidth,
      M.petalHalfHeight,
    );
    if (petal.missing) {
      graphics.fillStyle(C.backing, 0.55);
      tracePolygon(graphics, outline);
      graphics.fillPath();
      graphics.lineStyle(1.4, C.gold, 0.52);
      graphics.strokePath();
      continue;
    }
    graphics.fillStyle(C.petal, 0.98);
    tracePolygon(graphics, outline);
    graphics.fillPath();
    graphics.lineStyle(1.6, C.gold, 0.95);
    graphics.strokePath();
    graphics.fillStyle(C.petalHilite, 0.9);
    graphics.fillCircle(petal.x - 1.2, petal.y - 1.6, 1.4);
  }

  // 花心（朱红）。
  graphics.fillStyle(C.center, 1);
  graphics.fillCircle(x, y, M.centerRadius);
  graphics.lineStyle(1.6, C.gold, 0.95);
  graphics.strokeCircle(x, y, M.centerRadius);

  // 金结 + 三缕红穗。
  graphics.fillStyle(C.goldDeep, 1);
  graphics.fillCircle(x, y + M.backingRadius + 2, 3.2);
  graphics.lineStyle(2.6, C.tassel, 0.96);
  graphics.beginPath();
  for (const dx of [-M.tasselSpread, 0, M.tasselSpread]) {
    graphics.moveTo(x + dx * 0.2, y + M.backingRadius + 4);
    graphics.lineTo(x + dx, y + M.backingRadius + M.tasselLength);
  }
  graphics.strokePath();
}

/** 把闭合多边形轨迹写进 Graphics 当前路径（fillPath / strokePath 之前调用）。 */
function tracePolygon(
  graphics: Phaser.GameObjects.Graphics,
  points: readonly { readonly x: number; readonly y: number }[],
): void {
  if (points.length === 0) return;
  graphics.beginPath();
  graphics.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i += 1) graphics.lineTo(points[i]!.x, points[i]!.y);
  graphics.closePath();
}

/** 持钥金吾卫：环 + 柄 + 两个齿（保持旧版观感）。 */
function drawKey(graphics: Phaser.GameObjects.Graphics): void {
  const gold = AVM_THEME.colors.focusRing;
  const x = 34;
  const y = -118;
  graphics.lineStyle(3, gold, 0.95);
  graphics.strokeCircle(x, y - 10, 6);
  graphics.beginPath();
  graphics.moveTo(x, y - 4);
  graphics.lineTo(x, y + 14);
  graphics.moveTo(x, y + 14);
  graphics.lineTo(x - 8, y + 14);
  graphics.moveTo(x, y + 8);
  graphics.lineTo(x - 6, y + 8);
  graphics.strokePath();
  graphics.fillStyle(gold, 0.18).fillCircle(x, y + 2, 16);
}
