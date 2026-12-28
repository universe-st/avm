import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BATTLE_ASSET_KEYS } from '../src/assets/keys';
import { collectAssets } from '../src/assets/bundles';
import type { BundleId } from '../src/assets/types';

/**
 * 2026-12-28「幻影变成矿工时候也要有特效和音效」护栏：
 * 蚀变演出必须走专属变身音 + 两段式蚀变特效（蓄力/显形），不再用通用闪现音；
 * 音效在 battle.common 里随三场战斗加载；reduced 也触发音效但只留静态图形。
 */

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const code = (text: string): string =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const SCENE = code(read('src/scenes/battle-ch01-scene.ts'));
const FX = code(read('src/ui/miner-infil-fx.ts'));
const KEYS = code(read('src/assets/keys.ts'));

function infiltrationBody(): string {
  const at = SCENE.indexOf('private animateInfiltration(entry: MinerInfiltration, next: () => void): void {');
  const end = SCENE.indexOf('private replaceEnemyActor(enemyId: string): void {', at);
  expect(at).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(at);
  return SCENE.slice(at, end);
}

describe('幻影→矿工蚀变特效与专属音效', () => {
  it('专属音效 key/资源/bundle 三层登记且随 battle.common 加载', () => {
    expect(BATTLE_ASSET_KEYS.sfx.infiltration).toBe('audio.sfx.battle_infiltration');
    const assets = collectAssets(['battle.common'] as BundleId[]);
    const asset = assets.find((a) => a.key === BATTLE_ASSET_KEYS.sfx.infiltration);
    expect(asset).toBeDefined();
    expect(asset?.url).toBe('assets/audio/sfx/battle_infiltration.mp3');
    expect(KEYS).toContain("infiltration: 'audio.sfx.battle_infiltration'");
    const raw = readFileSync(join(ROOT, 'public/assets/audio/sfx/battle_infiltration.mp3'));
    expect(raw.length).toBeGreaterThan(10_000);
    expect(raw.subarray(0, 3).toString('latin1')).toBe('ID3');
  });

  it('animateInfiltration 使用专属蚀变音（不再用通用 blink），且 reduced 也播放', () => {
    const body = infiltrationBody();
    expect(body).toContain('this.playSfx(BATTLE_ASSET_KEYS.sfx.infiltration,');
    expect(body).not.toContain('BATTLE_ASSET_KEYS.sfx.blink');
    expect(body).toContain('revealIndex === 0 ? 0.64 : 0.5, 1.15');
    // SFX 在 reduced 判断之外（音效不因弱动效模式静音）。
    const sfxAt = body.indexOf('BATTLE_ASSET_KEYS.sfx.infiltration');
    const reduceGateAt = body.indexOf('if (this.reduced)');
    expect(sfxAt).toBeGreaterThanOrEqual(0);
    expect(reduceGateAt).toBeGreaterThan(sfxAt);
  });

  it('两段式蚀变特效：换装前蓄力（红环/故障条），replace 后显形（白/金/红环+光柱+碎屑）', () => {
    const body = infiltrationBody();
    const chargeAt = body.indexOf('playInfiltrationChargeFx(this, {');
    const replaceAt = body.indexOf('this.replaceEnemyActor(entry.enemyId);');
    const revealAt = body.indexOf('playInfiltrationRevealFx(this, {');
    expect(chargeAt).toBeGreaterThanOrEqual(0);
    expect(replaceAt).toBeGreaterThan(chargeAt);
    expect(revealAt).toBeGreaterThan(replaceAt);
    expect(FX).toContain('export function playInfiltrationChargeFx');
    expect(FX).toContain('export function playInfiltrationRevealFx');
    expect(FX).toContain('glitchBars(');
    expect(FX).toContain('revealBeam(');
    expect(FX).toContain('INFILTRATION_FX_COLORS.crimson');
    expect(FX).toContain('INFILTRATION_FX_COLORS.gold');
    expect(FX).toContain('INFILTRATION_FX_COLORS.steel');
    expect(FX).toContain('screenRumble(scene, { ms: Math.round(140 / speed), intensity: 0.006, reduced });');
    expect(FX).toContain('screenRumble(scene, { ms: Math.round(230 / speed), intensity: 0.009, reduced });');
    // 不用全屏闪白（会遮住新造型）、不用 Math.random。
    expect(FX).not.toContain('cameras.main.flash');
    expect(FX).not.toContain('Math.random');
  });

  it('新矿工显形用轻微放大→站姿倍率 + 透明度交叉，完成后恢复 baseScale 并继续下一只', () => {
    const body = infiltrationBody();
    expect(body).toContain('const baseScale = sprite.scaleX;');
    expect(body).toContain('sprite.setScale(baseScale * 1.16);');
    expect(body).toContain('sprite.setAlpha(0.28);');
    expect(body).toContain('scaleX: baseScale,');
    expect(body).toContain('scaleY: baseScale,');
    expect(body).toContain("ease: 'Cubic.easeOut',");
    // 换装后的显形、消失与下一只都走同一 next 回调。
    expect(body).toContain('onComplete: () => next(),');
  });
});
