import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BATTLE_ASSET_KEYS,
  BATTLE_COOK_ATTACKS,
  BATTLE_EUNUCH_ATTACKS,
  BATTLE_GUARD_ATTACKS,
  BATTLE_MINER_ATTACKS,
  enemyAttackStripFor,
} from '../src/assets/keys';
import { collectAssets } from '../src/assets/bundles';
import { EUNUCH_SKILLS, GUARD_SKILLS } from '../src/battle/data/skills';
import { CINING_ENEMY_TEMPLATES } from '../src/battle/data/cining-battle';
import type { BundleId } from '../src/assets/types';
import type { EnemyArtId } from '../src/battle/types';

const ROOT = process.cwd();
const PUBLIC = join(ROOT, 'public');
const MANIFEST = join(ROOT, 'assets-src/character/battle/eunuch-guard-attack-manifest.json');
const SCENE_SRC = readFileSync(join(ROOT, 'src/scenes/battle-ch01-scene.ts'), 'utf8');
const TOOL_SRC = readFileSync(join(ROOT, 'tools/make-eunuch-guard-attack.py'), 'utf8');

function webpSize(buffer: Buffer): { width: number; height: number } {
  expect(buffer.toString('ascii', 0, 4)).toBe('RIFF');
  expect(buffer.toString('ascii', 8, 12)).toBe('WEBP');
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      width: 1 + (buffer[24]! | (buffer[25]! << 8) | (buffer[26]! << 16)),
      height: 1 + (buffer[27]! | (buffer[28]! << 8) | (buffer[29]! << 16)),
    };
  }
  if (chunk === 'VP8 ') {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`未支持的 WebP 子格式：${chunk}`);
}

function asset(ids: readonly BundleId[], key: string) {
  return collectAssets(ids).find((entry) => entry.key === key);
}

function bytesFrom(bundle: BundleId, key: string): Buffer {
  const entry = asset([bundle], key);
  expect(entry, `${bundle} 缺少 ${key}`).toBeTruthy();
  const file = join(PUBLIC, entry!.url);
  expect(existsSync(file), file).toBe(true);
  return readFileSync(file);
}

interface ManifestAnimation {
  readonly skill: string;
  readonly jobId: string;
  readonly file: string;
  readonly frameCount: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameMs: number;
  readonly hitFrame: number;
  readonly originX: number;
}

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as { animations: ManifestAnimation[] };

describe('慈宁宫太监/金吾卫四技能攻击帧（邮件 260）', () => {
  it('四张成品都是 10×400×400 = 4000×400 的 WebP，小于 4096 且元数据与 manifest 一致', () => {
    expect(manifest.animations.map((a) => a.skill)).toEqual([
      'eunuch.sweep',
      'eunuch.oil',
      'guard.sweep',
      'guard.oil',
    ]);
    for (const part of manifest.animations) {
      const meta = enemyAttackStripFor(part.skill.split('.')[0] as EnemyArtId, part.skill);
      expect(meta, part.skill).toBeTruthy();
      expect(meta!.frameCount).toBe(part.frameCount);
      expect(meta!.frameWidth).toBe(part.frameWidth);
      expect(meta!.frameHeight).toBe(part.frameHeight);
      expect(meta!.frameMs).toBe(part.frameMs);
      expect(meta!.hitFrame).toBe(part.hitFrame);
      expect(meta!.originX).toBe(part.originX);
      expect(meta!.frameCount).toBe(10);
      expect(meta!.frameWidth).toBe(400);
      expect(meta!.frameHeight).toBe(400);
      expect(meta!.frameMs).toBe(55);
      expect(meta!.hitFrame).toBeGreaterThanOrEqual(0);
      expect(meta!.hitFrame).toBeLessThan(meta!.frameCount);
      expect(meta!.originX).toBeGreaterThan(0.25);
      expect(meta!.originX).toBeLessThan(0.75);
      const buffer = bytesFrom('battle.kitchen', meta!.key);
      const size = webpSize(buffer);
      expect(size, part.skill).toEqual({ width: 4000, height: 400 });
      expect(size.width, part.skill).toBe(meta!.frameCount * meta!.frameWidth);
      expect(size.width, part.skill).toBeLessThan(4096);
      expect(part.file).toBe(`public/assets/img/character/battle/${part.skill.replace('.', '_attack_')}.webp`);
    }
    // 四条 job 可追溯；前两条为一次授权重跑后的最终版本，旧 job 只记在文档里。
    expect(manifest.animations.map((a) => a.jobId)).toEqual([
      'smxv6lweg78d28c',
      'smxv6lweo1445cc',
      'smxv6hlvc00d706',
      'smxv6hlvlcf5bc5',
    ]);
  });

  it('慈宁宫两种敌人的每个技能都有独立 strip；御膳房同 art 共用同一份', () => {
    expect(CINING_ENEMY_TEMPLATES.eunuch.art).toBe('eunuch');
    expect(CINING_ENEMY_TEMPLATES.guard.art).toBe('guard');
    expect([...CINING_ENEMY_TEMPLATES.eunuch.skills]).toEqual([...EUNUCH_SKILLS]);
    expect([...CINING_ENEMY_TEMPLATES.guard.skills]).toEqual([...GUARD_SKILLS]);
    for (const skillId of EUNUCH_SKILLS) {
      expect(BATTLE_EUNUCH_ATTACKS[skillId], skillId).toBeTruthy();
      expect(enemyAttackStripFor('eunuch', skillId)).toBe(BATTLE_EUNUCH_ATTACKS[skillId]);
    }
    for (const skillId of GUARD_SKILLS) {
      expect(BATTLE_GUARD_ATTACKS[skillId], skillId).toBeTruthy();
      expect(enemyAttackStripFor('guard', skillId)).toBe(BATTLE_GUARD_ATTACKS[skillId]);
    }
    // 四个技能 keys 各不同，不互相借条。
    const keys = [...Object.values(BATTLE_EUNUCH_ATTACKS), ...Object.values(BATTLE_GUARD_ATTACKS)].map((m) => m.key);
    expect(new Set(keys).size).toBe(4);
    expect(keys.sort()).toEqual([
      BATTLE_ASSET_KEYS.monsterAttacks.eunuchOil,
      BATTLE_ASSET_KEYS.monsterAttacks.eunuchSweep,
      BATTLE_ASSET_KEYS.monsterAttacks.guardOil,
      BATTLE_ASSET_KEYS.monsterAttacks.guardSweep,
    ].sort());
  });

  it('公共纯查表：已知 art 正确；未知技能 / 未知 art / 空 art / 原型键都返回 undefined', () => {
    expect(enemyAttackStripFor('eunuch', 'eunuch.oil')).toBe(BATTLE_EUNUCH_ATTACKS['eunuch.oil']);
    expect(enemyAttackStripFor('guard', 'guard.oil')).toBe(BATTLE_GUARD_ATTACKS['guard.oil']);
    expect(enemyAttackStripFor('miner', 'miner.sweep')).toBe(BATTLE_MINER_ATTACKS['miner.sweep']);
    expect(enemyAttackStripFor('cook', 'cook.sweep')).toBe(BATTLE_COOK_ATTACKS['cook.sweep']);
    expect(enemyAttackStripFor('helper', 'cook.quake')).toBe(BATTLE_COOK_ATTACKS['cook.quake']);
    expect(enemyAttackStripFor('eunuch', 'eunuch.quake')).toBeUndefined();
    expect(enemyAttackStripFor('guard', 'eunuch.sweep')).toBeUndefined();
    expect(enemyAttackStripFor('eunuch', 'toString')).toBeUndefined();
    expect(enemyAttackStripFor('unknown' as EnemyArtId, 'eunuch.sweep')).toBeUndefined();
    expect(enemyAttackStripFor(undefined, 'eunuch.sweep')).toBeUndefined();
  });

  it('4 条资源只进 battle.kitchen：battleKitchen/battleCining 闭包都有，金殿与 battle.common 不带', () => {
    const keys = [...Object.values(BATTLE_EUNUCH_ATTACKS), ...Object.values(BATTLE_GUARD_ATTACKS)].map((m) => m.key);
    for (const key of keys) {
      expect(asset(['battle.kitchen'], key)?.required, key).toBe(false);
      expect(asset(['battle.cining'], key), `battle.cining 闭包缺 ${key}`).toBeTruthy();
      expect(asset(['battle.ch01'], key), `金殿不该加载 ${key}`).toBeUndefined();
      expect(asset(['battle.common'], key), `公共包不该带 ${key}`).toBeUndefined();
    }
  });

  it('成品像素复验：边框 alpha=0、留白≥1px、站定高≈371、manifest 范围一致、绿边 despill 干净', () => {
    const output = execFileSync(
      'python3',
      ['tools/make-eunuch-guard-attack.py', 'verify', '--manifest', MANIFEST],
      { cwd: ROOT, encoding: 'utf8', timeout: 30_000, maxBuffer: 4 * 1024 * 1024 },
    );
    const verified = JSON.parse(output) as {
      ok: boolean;
      failures: string[];
      animations: Array<{
        skill: string;
        format: string;
        mode: string;
        frames: number;
        sheet: [number, number];
        frameSize: [number, number];
        standingHeight: number;
        figureHeightRange: [number, number];
        bottomRange: [number, number];
        widthRange: [number, number];
        minFrameMarginPx: number;
        outerBorderAlphaMax: number;
        semiAlphaGreenP95: number;
        semiAlphaGreenMax: number;
        semiGreenHotFraction: number;
        manifestRangesMatchSavedWebp: boolean;
      }>;
    };
    expect(verified.failures).toEqual([]);
    expect(verified.ok).toBe(true);
    expect(verified.animations).toHaveLength(4);
    for (const a of verified.animations) {
      expect(a.format, a.skill).toBe('WEBP');
      expect(a.mode, a.skill).toBe('RGBA');
      expect(a.frames, a.skill).toBe(10);
      expect(a.sheet, a.skill).toEqual([4000, 400]);
      expect(a.frameSize, a.skill).toEqual([400, 400]);
      expect(a.standingHeight, a.skill).toBeGreaterThanOrEqual(369);
      expect(a.standingHeight, a.skill).toBeLessThanOrEqual(373);
      expect(a.figureHeightRange[1], a.skill).toBeLessThanOrEqual(373);
      expect(a.figureHeightRange[0], a.skill).toBeGreaterThanOrEqual(330);
      expect(a.minFrameMarginPx, a.skill).toBeGreaterThanOrEqual(1);
      expect(a.outerBorderAlphaMax, a.skill).toBe(0);
      expect(a.semiAlphaGreenP95, a.skill).toBeLessThanOrEqual(25);
      expect(a.semiGreenHotFraction, a.skill).toBeLessThanOrEqual(0.002);
      expect(a.manifestRangesMatchSavedWebp, a.skill).toBe(true);
      expect(a.bottomRange[1], a.skill).toBe(394);
    }
    // q92 在写作脚本里，不是无损/q100。
    expect(TOOL_SRC).toContain('sheet.save(out, "WEBP", quality=92, method=6)');
    expect(TOOL_SRC).toContain('tools/make-zhou-sit-standup.py');
  });

  it('战斗场景接线：enemyArt 挂两套表，enemyStrikeStrip 只调公共查表，保留缺条回落', () => {
    expect(SCENE_SRC).toContain("enemy.art === 'eunuch'");
    expect(SCENE_SRC).toContain('? BATTLE_EUNUCH_ATTACKS');
    expect(SCENE_SRC).toContain('? BATTLE_GUARD_ATTACKS');
    expect(SCENE_SRC).toContain('return enemyAttackStripFor(art, skillId);');
    expect(SCENE_SRC).toContain('if (actor && strip && this.textures.exists(strip.key))');
    // 兜底分支仍在：未知技能/素材缺失走 playStrike 程序化斩击弧，不阻断回合。
    expect(SCENE_SRC).toContain('// 缺帧动画时的程序化兜底也要冲过去再砍，站位和正式素材一致。');
  });
});
