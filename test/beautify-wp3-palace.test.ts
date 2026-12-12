import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PALACE_ACTOR_SCALE, palaceShadowFor } from '../src/scenes/ch01-palace-shadow';
import { PALACE_TEXTURES } from '../src/story/ch01-palace';

/**
 * WP3（梦域金殿过场）的**源码级护栏**（2026-12-12「全面美化」）。
 *
 * 三件事：
 * ① **字卡**：`stamp` 不再走 `CinematicDirector.stamp`（描边大字压在龙椅上），改成场景自己的字卡，
 *   屏幕层 `SCREEN_LAYERS.stamp`、不随镜头推拉、展示字体；
 * ② **角色光影**：接触阴影 + 边缘光都来自 `fx-kit`，尺寸/位置仍按 `ch01-palace-shadow.ts` 那张
 *   alpha 轮廓表（表一个数没动），并且垫在所有角色贴图之下（Phaser 4 的 Container 按加入顺序渲染）；
 * ③ **构图**：下半屏空红毯只靠「房间整体下挪 + 推拉系数」补，**只缩放 `worldRoot`**，
 *   `cameras.main.zoom` 一个像素都不许动（动了会把 Compose 对话框一起放大）。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const scene = read('src/scenes/ch01-palace-scene.ts');

describe('① 字卡', () => {
  it('stamp 走场景自己的 showNameCard，不再调 director.stamp', () => {
    expect(scene).toContain("this.showNameCard(action.text, action.tone ?? 'gold', action.ms ?? 900);");
    expect(scene).not.toContain('this.director?.stamp(');
  });

  it('字卡是屏幕层（SCREEN_LAYERS.stamp + scrollFactor 0），展示字体，reduced 下不位移', () => {
    const card = scene.slice(scene.indexOf('private showNameCard('), scene.indexOf('private showEmotionBubble('));
    expect(card).toContain('SCREEN_LAYERS.stamp');
    expect(card).toContain('setScrollFactor(0)');
    expect(card).toContain('displayFontStyle(fontSize, text)');
    expect(card).toContain('if (!this.reduced) card.setY(y + 14);');
    expect(card).toContain('y: this.reduced ? y : y - 8');
    // 落在对话面板上方的红毯上，不压龙椅。
    expect(card).toContain('NAME_CARD.liftFromBottom');
  });
});

describe('② 角色光影', () => {
  it('接触阴影与边缘光都来自 fx-kit，且都传 reduced', () => {
    const create = scene.slice(scene.indexOf('private createActors(): void {'), scene.indexOf('private syncRim('));
    expect(create).toContain('addContactShadow(this, {');
    expect(create).toContain('addSoftGlow(this, {');
    expect(create.match(/reduced: this\.reduced,/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    // 软边半影跟着同一张 alpha 轮廓表走，不另算一套。
    expect(create).toContain('palaceShadowFor(texture, { scale: ACTOR_SCALE })');
    expect(create).toContain('params.width * CONTACT_SHADOW.scaleX');
  });

  it('alpha 轮廓表没被动：站姿仍是 118×24 / 0.28 / +3', () => {
    const stand = palaceShadowFor(PALACE_TEXTURES.zhengDown, { scale: PALACE_ACTOR_SCALE });
    expect([stand.width, stand.height, stand.alpha]).toEqual([118, 24, 0.28]);
    expect(stand.offsetY).toBeCloseTo(3, 5);
    expect(scene).toContain('const ACTOR_SCALE = PALACE_ACTOR_SCALE;');
  });

  it('光影三件套垫在所有角色贴图之下（Container 按加入顺序渲染）', () => {
    expect(scene).toContain('this.worldRoot?.add([...contacts, ...rims, ...ellipses, ...images]);');
  });

  it('换姿势 / 翻面 / 走位 / 出场 / 隐藏都同步光影', () => {
    const sync = scene.slice(scene.indexOf('private syncShadow('), scene.indexOf('private toPixel('));
    expect(sync).toContain('this.contactShadows.get(id)');
    expect(sync).toContain('this.syncRim(id)');
    const follow = scene.slice(scene.indexOf('private followShadow('), scene.indexOf('private toPixel('));
    expect(follow).toContain('this.contactShadows.get(id)?.setPosition');
    expect(follow).toContain('this.rimLights.get(id)?.setPosition');
    const run = scene.slice(scene.indexOf('private runAction('), scene.indexOf('private showNameCard('));
    expect(run).toMatch(/case 'spawn':[\s\S]*?this\.contactShadows\.get\(action\.actor\)\?\.setVisible\(true\)/);
    expect(run).toMatch(/case 'hide':[\s\S]*?this\.rimLights\.get\(action\.actor\)\?\.setVisible\(false\)/);
  });

  it('边缘光（屏幕层）压在世界之上、立绘 / 遮幅 / 字卡之下', () => {
    const ambience = scene.slice(scene.indexOf('private addPalaceAmbience('), scene.indexOf('private createActors('));
    expect(ambience.match(/addEdgeLight\(this, \{/g)?.length ?? 0).toBe(3);
    expect(ambience).not.toContain('SCREEN_LAYERS.stamp');
  });
});

describe('③ 构图（只缩放 worldRoot）', () => {
  it('房间整体下挪 + 推拉系数只有一份真值', () => {
    expect(scene).toMatch(/const PALACE_COMPOSITION = \{[\s\S]*?shiftY: \d+,[\s\S]*?zoomBias: [\d.]+,/);
    expect(scene).toContain('+ PALACE_COMPOSITION.shiftY');
    expect(scene).toContain('action.zoom * PALACE_COMPOSITION.zoomBias');
  });

  it('相机 zoom 一个像素都不动：推拉只交给 CinematicDirector.zoomTo（它缩放 worldRoot）', () => {
    expect(scene).not.toMatch(/cameras\.main\.(setZoom|zoomTo)/);
    expect(scene).not.toMatch(/cameras\.main\.zoom\s*=/);
    // 时间线里的镜头数值不改（`src/story/ch01-palace.ts` 不在本包内），只在场景这一层乘系数。
    expect(scene).toContain("this.director?.zoomTo(action.zoom * PALACE_COMPOSITION.zoomBias, action.ms);");
  });
});
