import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLES, collectAssets } from '../src/assets/bundles';
import { CONTENT_SCENE_KEYS, SCENE_KEYS, isContentSceneKey } from '../src/app/scene-keys';
import { MODULES } from '../src/app/modules';
import { STAGE_CATALOG } from '../src/dev/stage-catalog';
import { BGM_TRACKS, resolveSceneTrack, sceneTrack } from '../src/audio/bgm-tracks';
import { FLIGHT_EXIT_LINES } from '../src/story/ch01-kitchen-follow';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const kitchenScene = read('src/scenes/ch01-kitchen-scene.ts');
const ciningScene = read('src/scenes/ch01-cining-scene.ts');
const stageDoc = read('docs/STAGE-PREVIEW.md');

const stageOf = (id: string) => STAGE_CATALOG.find((stage) => stage.id === id);

describe('慈宁宫接入注册（C2）', () => {
  it('场景 key `ch01-cining` 已登记为内容场景', () => {
    expect(SCENE_KEYS.ch01Cining).toBe('ch01-cining');
    expect(CONTENT_SCENE_KEYS).toContain(SCENE_KEYS.ch01Cining);
    expect(isContentSceneKey(SCENE_KEYS.ch01Cining)).toBe(true);
  });

  it('模块 `ch01Cining`：探索场景、资源闭包含宫苑/主角/太监与潜行素材', () => {
    const module = MODULES.ch01Cining;
    expect(module.id).toBe('ch01Cining');
    expect(module.kind).toBe('scene');
    expect(module.sceneKey).toBe(SCENE_KEYS.ch01Cining);
    expect(module.requires).toContain('ch01.cining');
    expect(module.requires).toContain('ch01.char');
    expect(module.requires).toContain('ch01.kitchen');
    expect(module.requires).toContain('ch01.stealth');
    expect(module.requires).toContain('ch01.outdoor');
    // 每首 requires 里的音频都真实存在（占位包不能塞不存在的 key）。
    const keys = collectAssets(module.requires).map((asset) => asset.key);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys).toContain(BGM_TRACKS.ch01Outdoor.key);
  });

  it('慈宁宫绑宫苑探索曲《梁上君子 · 变调》（四态显式表态）', () => {
    expect(resolveSceneTrack(SCENE_KEYS.ch01Cining)).toEqual(sceneTrack('ch01Outdoor'));
  });

  it('舞台目录有探索与战斗两条，且资源列表覆盖绑定曲目', () => {
    const sceneStage = stageOf('scene.ch01.cining');
    expect(sceneStage?.kind).toBe('scene');
    expect(sceneStage?.status).toBe('ready');
    if (sceneStage?.kind === 'scene') {
      expect(sceneStage.sceneKey).toBe(SCENE_KEYS.ch01Cining);
      expect(sceneStage.requires).toContain('ch01.cining');
      const options = sceneStage.options?.map((option) => option.name) ?? [];
      expect(options).toContain('spot');
      expect(options).toContain('debug');
    }
    const battleStage = stageOf('battle.ch01.cining');
    expect(battleStage?.kind).toBe('battle');
    expect(battleStage?.status).toBe('ready');
    expect(battleStage?.requires).toContain('battle.cining');
    const sceneKeys = collectAssets(sceneStage?.requires ?? []).map((asset) => asset.key);
    expect(sceneKeys).toContain(BGM_TRACKS.ch01Outdoor.key);
    // 战斗舞台绑定的是第一章战斗曲（与 battle.ch01.kitchen 同曲），不绑潜入曲。
    expect(resolveSceneTrack(SCENE_KEYS.battleCh01)).toEqual(sceneTrack('ch01Battle'));
    const battleKeys = collectAssets(battleStage?.requires ?? []).map((asset) => asset.key);
    expect(battleKeys).toContain(BGM_TRACKS.ch01Battle.key);
  });

  it('battleCining 模块复用战斗场景，资源闭包含庭院底图', () => {
    const module = MODULES.battleCining;
    expect(module.kind).toBe('battle');
    expect(module.sceneKey).toBe(SCENE_KEYS.battleCh01);
    expect(module.requires).toContain('battle.cining');
    expect(BUNDLES['battle.cining']).toBeDefined();
  });
});

describe('御膳房正式完成 → 慈宁宫（预览保留结束卡）', () => {
  it('正式流程在结束卡之前白闪并直接进慈宁宫', () => {
    const finish = kitchenScene.slice(
      kitchenScene.indexOf('private finishKitchen()'),
      kitchenScene.indexOf('private beginFollowRetry()'),
    );
    expect(finish).toContain('cameras.main.flash');
    expect(finish).toContain('this.showDone()');
    const done = kitchenScene.slice(kitchenScene.indexOf('private showDone()'));
    expect(done).toContain("void enterModule(this, 'ch01Cining', { resume: 'explore' })");
    // 沿用 finishKitchen 的白闪，showDone 不再二次白闪或额外延时。
    expect(done.slice(0, done.indexOf('openKitchenEndCard('))).not.toContain('cameras.main.flash');
    expect(done.slice(0, done.indexOf('openKitchenEndCard('))).not.toContain('delayedCall');
  });

  it('预览分支仍然打开原结束卡（「养心殿待续」只在预览里）', () => {
    const done = kitchenScene.slice(kitchenScene.indexOf('private showDone()'));
    expect(done).toContain('if (!this.preview) {');
    expect(done).toContain('openKitchenEndCard(');
    // 正式分支提前 return，结束卡只在预览之后。
    expect(done.indexOf('if (!this.preview) {')).toBeLessThan(done.indexOf('openKitchenEndCard('));
  });

  it('检查点 kitchen.done 在跳转前写好（旧档继续仍能直达）', () => {
    const done = kitchenScene.slice(kitchenScene.indexOf('private showDone()'));
    const save = done.indexOf("saveProgress('kitchen.done'");
    const jump = done.indexOf("enterModule(this, 'ch01Cining'");
    expect(save).toBeGreaterThanOrEqual(0);
    expect(jump).toBeGreaterThan(save);
  });

  it('出门指路改成慈宁宫，不再把玩家指向这一章不存在的养心殿', () => {
    const texts = FLIGHT_EXIT_LINES.map((line) => line.text).join('\n');
    expect(texts).toContain('下一站：慈宁宫');
    expect(texts).not.toContain('下一站：养心殿');
  });

  it('预览结束卡的旧文案没有被误改（卡面仍是「养心殿待续」）', () => {
    const story = read('src/story/ch01-kitchen.ts');
    expect(story).toContain('养心殿 待续');
  });

  it('STAGE-PREVIEW 登记了两条舞台与预览 URL', () => {
    expect(stageDoc).toContain('scene.ch01.cining');
    expect(stageDoc).toContain('battle.ch01.cining');
    expect(stageDoc).toContain('?stage=scene.ch01.cining');
  });

  it('进入慈宁宫自由探索即写 cining.explore（预览由 saveProgress 自己挡住）', () => {
    expect(ciningScene).toContain("saveProgress('cining.explore'");
    expect(ciningScene).toContain("{ preview: this.preview }");
  });
});
