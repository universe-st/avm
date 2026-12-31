import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LAYERS } from '../src/render/layers';
import { CINING_MIST } from '../src/world/cining-mist';
import {
  HEADER_SCRIM_BLEED,
  HEADER_SCRIM_HEIGHT,
  HEADER_SCRIM_SOLID,
  HEADER_SCRIM_STOPS,
  headerScrimAlphaAt,
} from '../src/ui/hud-scrim-plan';

/**
 * 页眉衬底：页眉内容带内不透明、深度高于世界雾层（2026-12-31「地图」两个字颤动）。
 *
 * 现象：人物移动时右上角「地图」二字微微颤动。
 * 根因：页眉文字直接画在页眉衬底上；衬底是 0.86→0 的半透明渐变，深度 `LAYERS.fog + 1`
 * 又被世界薄雾（`fog + 1 / + 1.6` 两层全图 TileSprite，随相机滚动并逐帧漂移）盖过去，
 * 角色一走，地砖与薄雾从笔画下面滑过，字形边缘的抗锯齿像素逐帧混入不同亮度。
 * 修法：内容带内 alpha = 1 + 新层 `LAYERS.headerScrim`(502)。
 */
const HUD_KIT = readFileSync(resolve(process.cwd(), 'src/ui/hud-kit.ts'), 'utf8');

describe('页眉衬底：页眉内容带内不透明、深度高于世界雾层', () => {
  it('页眉内容带内 alpha 恒为 1（不透明），下面不再透出滚动的世界像素', () => {
    for (const offset of [0, 24, 56, 80, 120, 160, HEADER_SCRIM_SOLID]) {
      expect(headerScrimAlphaAt(offset)).toBe(1);
    }
    // 安全区上沿（负 offset）也不透明
    expect(headerScrimAlphaAt(-HEADER_SCRIM_BLEED)).toBe(1);
  });

  it('内容带以下才渐变到 0：单调不增、在 HEADER_SCRIM_HEIGHT 收完', () => {
    expect(headerScrimAlphaAt(HEADER_SCRIM_HEIGHT)).toBe(0);
    expect(headerScrimAlphaAt(HEADER_SCRIM_HEIGHT + 100)).toBe(0);
    let prev = 1;
    for (let y = HEADER_SCRIM_SOLID; y <= HEADER_SCRIM_HEIGHT; y += 1) {
      const a = headerScrimAlphaAt(y);
      expect(a).toBeLessThanOrEqual(prev + 1e-9);
      prev = a;
    }
  });

  it('STOPS 的每一个 stop 都在内容带外才降 alpha（首条与内容带内都为 1）', () => {
    expect(HEADER_SCRIM_STOPS[0]?.[1]).toBe(1);
    for (const [offset, alpha] of HEADER_SCRIM_STOPS) {
      if (offset <= HEADER_SCRIM_SOLID) expect(alpha).toBe(1);
    }
  });

  it('页眉衬底深度高于全部世界雾/薄雾层，且低于角色与任务提示层', () => {
    const mistNear = LAYERS.fog + CINING_MIST.nearDepthOffset;
    const mistFar = LAYERS.fog + CINING_MIST.farDepthOffset;
    expect(LAYERS.headerScrim).toBeGreaterThan(mistNear);
    expect(LAYERS.headerScrim).toBeGreaterThan(mistFar);
    expect(LAYERS.headerScrim).toBeLessThan(LAYERS.characters);
    expect(LAYERS.headerScrim).toBeLessThan(LAYERS.questMarker);
  });

  it('hud-kit 用 LAYERS.headerScrim + hud-scrim-plan 的常量，不再写死 fog+1 / 旧渐变', () => {
    expect(HUD_KIT).toContain('.setDepth(LAYERS.headerScrim)');
    expect(HUD_KIT).toContain("from './hud-scrim-plan'");
    expect(HUD_KIT).not.toMatch(/\.setDepth\(LAYERS\.fog \+ 1\)/);
    expect(HUD_KIT).not.toMatch(/const HEADER_SCRIM_(BLEED|HEIGHT|STOPS)\b/);
  });
});
