import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LAYERS, SCREEN_LAYERS, UI_ROOT_DEPTH, characterDepth } from '../src/render/layers';
import { CINING_MIST } from '../src/world/cining-mist';
import { CINING_CHESTS } from '../src/map/rooms/ch01-cining';
import { chestFeetY } from '../src/explore/features/chests/chest-field';
import {
  HEADER_SCRIM_BLEED,
  HEADER_SCRIM_HEIGHT,
  HEADER_SCRIM_SOLID,
  HEADER_SCRIM_STOPS,
  HEADER_MASK_HEIGHT,
  headerScrimAlphaAt,
} from '../src/ui/hud-scrim-plan';

/**
 * 页眉衬底：页眉内容带内不透明、深度高于世界雾层（2026-12-31「地图」两个字颤动）；
 * 页眉遮罩：内容带内的不透明黑底必须压住全部世界物件（2027-01-02 邮件 uid=299 顶部黑带露出红金宝箱）。
 *
 * 现象：人物移动时右上角「地图」二字微微颤动。
 * 根因：页眉文字直接画在页眉衬底上；衬底是 0.86→0 的半透明渐变，深度 `LAYERS.fog + 1`
 * 又被世界薄雾（`fog + 1 / + 1.6` 两层全图 TileSprite，随相机滚动并逐帧漂移）盖过去，
 * 角色一走，地砖与薄雾从笔画下面滑过，字形边缘的抗锯齿像素逐帧混入不同亮度。
 * 修法：内容带内 alpha = 1 + 渐隐衬底 `LAYERS.headerScrim`(502)，只负责内容带以下的收尾渐变。
 *
 * 2027-01-02 邮件 uid=299：慈宁宫顶部黑带里露出红金宝箱。根因是宝箱/角色/立物按
 * `characterDepth()` 落在 1000–1900 带，全部高于衬底 502。修法：新增 `LAYERS.headerMask`(2400)，
 * 只铺页眉内容带不透明段（-HEADER_SCRIM_BLEED .. HEADER_SCRIM_SOLID），高于世界物件最高档 1900、
 * 低于任务星标 2600 / 屏幕层出屏箭头 6900 / Compose UI 10000；内容带以下的渐隐仍在 502 不压角色。
 */
const HUD_KIT = readFileSync(resolve(process.cwd(), 'src/ui/hud-kit.ts'), 'utf8');

describe('页眉衬底与页眉遮罩：内容带内不透明、压雾且压住全部世界物件', () => {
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

  it('渐隐衬底仍守 41n：高于全部世界雾/薄雾层，低于角色与任务提示层（不压暗内容带以下的角色/宝箱）', () => {
    const mistNear = LAYERS.fog + CINING_MIST.nearDepthOffset;
    const mistFar = LAYERS.fog + CINING_MIST.farDepthOffset;
    expect(LAYERS.headerScrim).toBeGreaterThan(mistNear);
    expect(LAYERS.headerScrim).toBeGreaterThan(mistFar);
    expect(LAYERS.headerScrim).toBeLessThan(LAYERS.characters);
    expect(LAYERS.headerScrim).toBeLessThan(LAYERS.questMarker);
  });

  it('页眉遮罩只铺不透明段：高度 = 安全区出血 + 内容带，底边正好落在 HEADER_SCRIM_SOLID', () => {
    expect(HEADER_MASK_HEIGHT).toBe(HEADER_SCRIM_BLEED + HEADER_SCRIM_SOLID);
    expect(HEADER_MASK_HEIGHT - HEADER_SCRIM_BLEED).toBe(HEADER_SCRIM_SOLID);
    expect(headerScrimAlphaAt(HEADER_SCRIM_SOLID)).toBe(1);
    expect(headerScrimAlphaAt(HEADER_SCRIM_SOLID + 1)).toBeLessThan(1);
  });

  it('页眉遮罩 depth 高于世界角色/宝箱最高 depth，且低于任务星标/屏幕箭头/Compose UI', () => {
    // characterDepth 有界映射的上限：characters(1000) + 900 = 1900
    const maxCharacter = characterDepth(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    expect(maxCharacter).toBe(LAYERS.characters + 900);
    expect(LAYERS.headerMask).toBeGreaterThan(maxCharacter);
    // 坤宁宫个别与角色同表再 +4 的世界物件（护驾小队 / 窃听气泡）也必须被盖住，留出余量
    expect(LAYERS.headerMask).toBeGreaterThan(maxCharacter + 4);
    // 慈宁宫 20 个宝箱（FieldChests → chestFeetY + characterDepth）全部在黑带之下
    for (const chest of CINING_CHESTS) {
      const tileSize = 96;
      const feetY = chestFeetY((chest.at[1] + 0.5) * tileSize, tileSize);
      const depth = characterDepth(feetY, 72 * tileSize);
      expect(LAYERS.headerMask, chest.id).toBeGreaterThan(depth);
    }
    // 黑带之上仍要能看到的层全部高于遮罩
    expect(LAYERS.headerMask).toBeLessThan(LAYERS.questMarker); // 屏内任务金星 2600
    expect(LAYERS.headerMask).toBeLessThan(SCREEN_LAYERS.questArrow); // 屏外蓝箭头 6900
    expect(LAYERS.headerMask).toBeLessThan(SCREEN_LAYERS.portrait);
    expect(LAYERS.headerMask).toBeLessThan(SCREEN_LAYERS.cut);
    expect(LAYERS.headerMask).toBeLessThan(UI_ROOT_DEPTH); // Compose HUD 10000
    expect(LAYERS.headerMask).toBeLessThan(LAYERS.effects);
    expect(LAYERS.headerMask).toBeGreaterThan(LAYERS.fog);
  });

  it('hud-kit 同时建渐隐衬底(headerScrim)与不透明遮罩(headerMask)：遮罩用 HEADER_MASK_HEIGHT、随页眉显隐、不设命中区', () => {
    expect(HUD_KIT).toContain('.setDepth(LAYERS.headerScrim)');
    expect(HUD_KIT).toContain('.setDepth(LAYERS.headerMask)');
    expect(HUD_KIT).toContain("from './hud-scrim-plan'");
    expect(HUD_KIT).toContain('HEADER_MASK_HEIGHT');
    expect(HUD_KIT).not.toMatch(/\.setDepth\(LAYERS\.fog \+ 1\)/);
    expect(HUD_KIT).not.toMatch(/const HEADER_SCRIM_(BLEED|HEIGHT|STOPS)\b/);
    const start = HUD_KIT.indexOf('function addHeaderScrim');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = HUD_KIT.indexOf('顶部信息条', start);
    expect(end).toBeGreaterThan(start);
    const block = HUD_KIT.slice(start, end);
    expect(block).toContain('.setDisplaySize(designWidth, HEADER_MASK_HEIGHT)');
    expect(block).toContain('for (const layer of layers) layer.setVisible(visible);');
    expect(block).toContain('for (const layer of layers) layer.destroy();');
    expect(block).not.toContain('setInteractive');
    expect(block).not.toContain('setDepth(LAYERS.characters)');
  });
});
