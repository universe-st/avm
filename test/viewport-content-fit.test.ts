import { describe, expect, it } from 'vitest';
import {
  DESIGN_WIDTH,
  MAX_DESIGN_HEIGHT,
  MIN_DESIGN_HEIGHT,
  ROOM_FRAME_MARGIN,
  planViewport,
} from '../src/app/viewport';
import { FIXED_CAMERA_ROOMS } from '../src/map/rooms/fixed-camera';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';

/**
 * 设计框的**内容下限**护栏（2026-11-29「网页端地图显示不全」）。
 *
 * 固定镜头房间没有相机跟随：设计框比房间矮，地图就被屏幕边缘切掉。
 * 寝室是 33×54、tile 720/33、顶边 96 → 底边 1274.18；旧下限 1100 会把南墙和门切掉
 * （用户 1349×732 窗口实测：两张下铺被切一半、门看不见）。
 *
 * 这里守住三件事，任何一条红都说明「地图会被切」：
 * 1. 内容下限确实装得下每一张固定镜头房间（含舞台框角标余量）；
 * 2. 常见视口算出来的设计高度都 ≥ 房间底边（不是只有某几个尺寸碰巧够）；
 * 3. 目标竖屏（390×844 / 430×932）不被下限拖累，设计高度仍是按比例算出来的理想值。
 */

/** 房间在 720 宽设计框里的底边（设计 px）。 */
function roomBottom(room: (typeof FIXED_CAMERA_ROOMS)[number]): number {
  return room.origin.y + room.size[1] * room.tileSize;
}

describe('viewport content fit', () => {
  it('内容下限装得下每一张固定镜头房间', () => {
    expect(FIXED_CAMERA_ROOMS.length).toBeGreaterThan(0);
    for (const room of FIXED_CAMERA_ROOMS) {
      // 房间宽度必须正好铺满设计宽（否则「地图显示不全」会换成横向）
      expect(room.size[0] * room.tileSize, room.id).toBeCloseTo(DESIGN_WIDTH, 6);
      expect(roomBottom(room), room.id).toBeLessThanOrEqual(MIN_DESIGN_HEIGHT - ROOM_FRAME_MARGIN);
    }
  });

  it('寝室（33×54）整张落在设计框里，南墙和门不会被切', () => {
    const bottom = roomBottom(CH01_DORM_ROOM);
    expect(bottom).toBeGreaterThan(1100); // 旧比例下限确实装不下
    expect(MIN_DESIGN_HEIGHT).toBeGreaterThanOrEqual(bottom + ROOM_FRAME_MARGIN);
    expect(MIN_DESIGN_HEIGHT).toBeLessThanOrEqual(MAX_DESIGN_HEIGHT);
  });

  it('内容下限跟着房间数据走，不是手抄的数字', () => {
    const needed = Math.max(...FIXED_CAMERA_ROOMS.map((room) => roomBottom(room))) + ROOM_FRAME_MARGIN;
    // 内容下限（1309）高于比例下限（1100），所以这里能直接对表；
    // 房间再长高时这条会先红，提示「设计框要跟着抬」。
    expect(MIN_DESIGN_HEIGHT).toBe(Math.ceil(needed));
    expect(needed).toBeGreaterThan(1100);
  });

  it('常见视口的设计高度都装得下固定镜头房间', () => {
    const viewports = [
      { label: '网页 1349×732（用户实测窗口）', cssWidth: 1349, cssHeight: 732 },
      { label: '横屏 1200×648', cssWidth: 1200, cssHeight: 648 },
      { label: '4:3 平板 768×1024', cssWidth: 768, cssHeight: 1024 },
      { label: '16:9 竖屏 360×640', cssWidth: 360, cssHeight: 640 },
      { label: '390×844', cssWidth: 390, cssHeight: 844 },
      { label: '430×932', cssWidth: 430, cssHeight: 932 },
    ] as const;

    for (const room of FIXED_CAMERA_ROOMS) {
      for (const { label, cssWidth, cssHeight } of viewports) {
        const plan = planViewport(cssWidth, cssHeight, 1);
        expect(plan.designHeight, `${label} / ${room.id}`).toBeGreaterThanOrEqual(
          roomBottom(room) + ROOM_FRAME_MARGIN,
        );
      }
    }
  });

  it('目标竖屏尺寸不被内容下限拖累（仍按比例铺满）', () => {
    const viewports = [
      { label: '390×844', cssWidth: 390, cssHeight: 844, ideal: 1558 },
      { label: '430×932', cssWidth: 430, cssHeight: 932, ideal: 1561 },
    ] as const;
    for (const { label, cssWidth, cssHeight, ideal } of viewports) {
      const plan = planViewport(cssWidth, cssHeight, 1);
      expect(plan.designHeight, label).toBe(ideal);
      expect(plan.designHeight, label).toBeGreaterThan(MIN_DESIGN_HEIGHT);
    }
  });
});