import type { ControlSettings } from '../app/settings';
import type { MapPoint } from '../map/types';
import type { QuestSafeInsets } from './quest-marker-geometry';

/** 局部坐标从操作侧边缘向内量。按钮与隐藏占位共用同一个矩形。 */
export function actionLayout(controls: ControlSettings, minHeight: number, gap: number, keyboard = false) {
  const arc = controls.layout === 'arc';
  const h = Math.max(minHeight, 80);
  const attackHeight = arc ? 168 : h + 24;
  // 桌面为 [E] / [K] 额外留宽，避免 Compose 为了排文字缩掉图标。
  const attackWidth = keyboard ? 168 : 150;
  const interactWidth = keyboard ? 232 : 224;
  const width = arc ? interactWidth + gap + attackWidth : 258;
  function slot(offset: number, top: number, w: number, height: number) {
    return { left: controls.hand === 'left' ? offset : width - offset - w, top, width: w, height };
  }
  return {
    width,
    height: h + gap + attackHeight + (arc ? 0 : gap + h + 8),
    sneak: slot(arc ? 68 : 0, 0, 206, h),
    attack: slot(0, h + gap, arc ? attackWidth : width, attackHeight),
    interact: slot(arc ? attackWidth + gap : 0, h + gap + (arc ? 22 : attackHeight + gap), arc ? interactWidth : 244, h + 8),
  };
}

/** 输入用原始按下点，只有图形向内收。边缘留 16px 给系统，帽子推满也不压动作键。 */
export function stickArea(controls: ControlSettings, width: number, height: number,
  safe: QuestSafeInsets, actionWidth: number, radius: number) {
  const left = controls.hand === 'right';
  const edge = left ? safe.left : safe.right;
  const bottom = height - safe.bottom;
  const inner = width - (left ? safe.right : safe.left) - 24 - actionWidth;
  // 双侧安全边距很大时只缩图形，输入半径及力度曲线不动。
  const rim = Math.min(radius + 44, Math.max(0, (inner - edge) / 2));
  const mirror = (x: number) => left ? x : width - x;
  const visual = (point: MapPoint) => ({
    x: mirror(Math.max(edge + rim, Math.min(inner - rim, mirror(point.x)))),
    y: Math.min(bottom - rim, point.y),
  });
  return {
    scale: rim / (radius + 44),
    home: visual({ x: mirror(edge + 152), y: bottom - 190 }),
    visual,
    accepts: ({ x, y }: MapPoint) => mirror(x) >= edge + 16 && mirror(x) < Math.min(width / 2, inner - 8)
      && y >= Math.max(safe.top + rim, bottom - 490) && y <= bottom - 16,
  };
}
