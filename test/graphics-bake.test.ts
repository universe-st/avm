import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Textures: { FilterMode: { LINEAR: 1, NEAREST: 0 } } },
}));

import {
  GRAPHICS_BAKE_MAX_PIXELS,
  graphicsCommandBounds,
} from '../src/render/graphics-bake';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('静态 Graphics 烘焙：包围盒解析（纯函数）', () => {
  it('矩形/三角形/路径点都计入包围盒，并按最大线宽的一半外扩', () => {
    // lineStyle(10) → 外扩 5；fillRect(20,30,40,50) → 20..60 / 30..80
    const cb = [6, 10, 0xffffff, 1, 3, 20, 30, 40, 50];
    const b = graphicsCommandBounds(cb);
    expect(b).toEqual({ x: 15, y: 25, width: 50, height: 60 });
    // 三角形顶点
    const tri = graphicsCommandBounds([10, 0, 0, 100, 0, 50, 100]);
    expect(tri).toEqual({ x: -1, y: -1, width: 102, height: 102 });
  });

  it('SAVE/TRANSLATE/SCALE/ROTATE 进入包围盒计算', () => {
    // save, translate(100,50), scale(2,2), fillRect(0,0,10,10), restore
    const cb = [14, 16, 100, 50, 17, 2, 2, 3, 0, 0, 10, 10, 15];
    const b = graphicsCommandBounds(cb);
    expect(b).toEqual({ x: 99, y: 49, width: 22, height: 22 });
    // rotate 90°：rect(0,0,10,20) → 旋转后 x∈[-20,0], y∈[0,10]
    const rot = graphicsCommandBounds([18, Math.PI / 2, 3, 0, 0, 10, 20]);
    expect(rot?.x).toBe(-21);
    expect(rot?.y).toBe(-1);
    expect(rot?.width).toBe(22);
    expect(rot?.height).toBe(12);
  });

  it('ARC 用圆外包盒，未知指令回退 null（不冒险裁边）', () => {
    const arc = graphicsCommandBounds([0, 100, 100, 30, 0, Math.PI * 2, 0, 0]);
    expect(arc).toEqual({ x: 69, y: 69, width: 62, height: 62 });
    expect(graphicsCommandBounds([1, 99, 123])).toBeNull();
    expect(graphicsCommandBounds([])).toBeNull();
  });

  it('超出移动端纹理上限/像素预算时回退 Graphics（不创建超大贴图）', () => {
    expect(GRAPHICS_BAKE_MAX_PIXELS).toBeLessThanOrEqual(4096 * 4096);
    const source = read('src/render/graphics-bake.ts');
    expect(source).toContain('if (width > GRAPHICS_BAKE_MAX_DIM || height > GRAPHICS_BAKE_MAX_DIM) return null;');
    expect(source).toContain('if (width * height > GRAPHICS_BAKE_MAX_PIXELS) return null;');
  });
});

describe('静态 Graphics 烘焙：接线护栏', () => {
  it('四狮水槽 / 门框 / 双闩槽 / 坤宁宫门框与导水槽走烘焙并随 destroy 清理', () => {
    const gate = read('src/explore/features/puzzles/gate-visual.ts');
    expect(gate).toContain('bakeGraphics(scene, this.frame, nextGraphicsBakeKey(\'gate-frame\'))');
    expect(gate).toContain('destroyBakedGraphics(this.scene, this.frameBaked);');
    const waterway = read('src/explore/features/puzzles/waterway-visual.ts');
    expect(waterway).toContain('private bakeChannels(): void {');
    expect(waterway).toContain('destroyBakedGraphics(this.scene, this.channelsBaked);');
    // 状态变化重烘同一张纹理，不再退回每帧三角化
    expect(waterway).toContain('bakeGraphics(this.scene, this.channels, this.channelsKey, this.channelsBaked.image)');
    // 烘焙不可用（假场景 / 超尺寸）保留原 Graphics
    expect(waterway).toContain('this.channels.setVisible(true);');
    const bridge = read('src/explore/features/puzzles/bridge-seat-visual.ts');
    expect(bridge).toContain('bakeGraphics(scene, this.sockets, nextGraphicsBakeKey(\'bolt-sockets\'))');
    expect(bridge).toContain('destroyBakedGraphics(this.scene, this.socketsBaked);');
    const kunning = read('src/world/kunning-puzzles.ts');
    expect(kunning).toContain('bakeGraphics(this.scene, this.feederStone, nextGraphicsBakeKey(\'kunning-feeder-stone\'))');
    expect(kunning).toContain('bakeGraphics(this.scene, frame, nextGraphicsBakeKey(\'kunning-gate-frame\'))');
    expect(kunning).toContain('frameBaked ? frameBaked.image : frame');
    expect(kunning).toContain('for (const baked of this.gateFrameBaked) destroyBakedGraphics(this.scene, baked);');
  });
});
