import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLES } from '../src/assets/bundles';
import { UI_CONFIRM_KEY } from '../src/assets/keys';

/**
 * 2026-12-25「美术·动效·音效精修轮」音效专项护栏。
 *
 * 修掉的三类真实缺陷：
 * 1. 成长 / 存档成功完全静音（`action('custom')` 吃掉默认点击音后没有替代音）；
 * 2. ch01_dorm BGM 只切到源曲 80s → 末尾 12s 数字静音 + 首样本 0.437 硬起音；
 * 3. 御膳房环境音/门闩/门/命名确认等静音头 / 响度离群，以及 palace 一批 atrim 硬切 + 削波。
 *
 * 这里只做源码与文件层面的白盒护栏；音频客观读数由 `tools/polish-audio.py --check` 复核。
 */

const ROOT = process.cwd();
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const catalog = JSON.parse(read('src/assets/catalog.gen.json')) as Record<string, { bytes: number }>;

describe('音频精修 2026-12-25', () => {
  it('成功确认音复用 core 常驻的命名确认音（不新增资源 key）', () => {
    expect(UI_CONFIRM_KEY).toBe('audio.sfx.ch01_naming_confirm');
    const core = BUNDLES.core.assets.find((asset) => asset.key === UI_CONFIRM_KEY);
    expect(core?.url).toBe('assets/audio/sfx/ch01_naming_confirm.mp3');
    expect(core?.required).toBe(false);

    const director = read('src/audio/audio-director.ts');
    const fn = director.slice(director.indexOf('playConfirm(): void'));
    expect(fn).toContain('UI_CONFIRM_KEY');
    expect(fn).toContain('volume: 0.62');
    expect(fn).toContain('rate: 1.25');
    expect(fn).toContain('settings.muted');
    expect(fn).toContain('settings.sfx > 0');
  });

  it('技能升级 / 心图点亮 / 存档成功都接上 playConfirm，失败仍是 reject', () => {
    const menu = read('src/ui/game-menu.ts');
    expect(menu).toContain('audioDirector.playConfirm();');
    // 三处成功分支：commitSave、onUpgradeSkill、onUnlockHeartNode
    expect((menu.match(/audioDirector\.playConfirm\(\)/g) ?? []).length).toBe(3);
    expect((menu.match(/audioDirector\.action\('custom'\)/g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(menu).toContain("audioDirector.action('reject')");
  });

  it('后处理脚本与原件备份都在仓库里，可重复生成', () => {
    const script = read('tools/polish-audio.py');
    for (const needle of [
      'assets-src/audio/polish-2026-12-25',
      'assets-src/audio/ch01/ch01_campus_source.m4a',
      'def loopify(',
      'def limiter(',
      'def boost_to_lufs(',
      'def trim_edges(',
      'LEAD_THR_DB = -55.0',
    ]) {
      expect(script).toContain(needle);
    }
    expect(existsSync(join(ROOT, 'assets-src/audio/polish-2026-12-25/bgm/ch01_dorm.mp3'))).toBe(true);
    const backups = readdirSync(join(ROOT, 'assets-src/audio/polish-2026-12-25/sfx')).filter((f) => f.endsWith('.mp3'));
    expect(backups.length).toBeGreaterThanOrEqual(30);
  });

  it('被重写的音频文件与 catalog.gen.json 字节数一致', () => {
    const targets = [
      ...readdirSync(join(ROOT, 'assets-src/audio/polish-2026-12-25/sfx'))
        .filter((f) => f.endsWith('.mp3'))
        .map((f) => `assets/audio/sfx/${f}`),
      'assets/audio/bgm/ch01_dorm.mp3',
    ];
    for (const rel of targets) {
      const actual = statSync(join(ROOT, 'public', rel)).size;
      expect(catalog[rel]?.bytes, rel).toBe(actual);
    }
  });

  it('循环环境音 / 压迫底噪 / 寝室 BGM 的循环规格已登记在文档里', () => {
    const spec = read('docs/RESOURCE-SPEC.md');
    expect(spec).toContain('polish-audio.py');
    expect(spec).toContain('2026-12-25');
    const audioDoc = read('docs/AUDIO-BGM.md');
    expect(audioDoc).toContain('12–92s');
    expect(audioDoc).toContain('ch01_kitchen_ambience');
    const credits = read('docs/ASSET-CREDITS.md');
    expect(credits).toContain('polish-2026-12-25');
  });
});
