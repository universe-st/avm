import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import {
  BATTLE_ASSET_KEYS,
  BATTLE_HEAD_KEYS,
  BATTLE_PLAYER_DAGGER_KEYS,
  BATTLE_PLAYER_FORMS,
  BATTLE_PLAYER_STRIKES,
  BATTLE_MINER_ART,
  BATTLE_MINER_GUARD_ART,
  BATTLE_MINER_PATROL_ART,
  BATTLE_COOK_ATTACKS,
  BATTLE_MINER_ATTACKS,
  BATTLE_MINER_GUARD_ATTACKS,
  BATTLE_MINER_PATROL_ATTACKS,
  BATTLE_PLAYER_ART,
  KITCHEN_CAST,
} from '../src/assets/keys';
import { collectAssets } from '../src/assets/bundles';
import { BGM_TRACKS } from '../src/audio/bgm-tracks';
import { MODULES } from '../src/app/modules';
import type { BundleId } from '../src/assets/types';

const ROOT = process.cwd();
const PUBLIC = join(ROOT, 'public');

interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly rgba: Buffer;
}

/** 只解 8bit RGBA、非隔行的 PNG（战斗静帧都是这个格式，够用且零依赖）。 */
function decodePng(buffer: Buffer): DecodedPng {
  if (buffer.toString('ascii', 1, 4) !== 'PNG') throw new Error('不是 PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`只支持 8bit RGBA 非隔行 PNG（拿到 bitDepth=${bitDepth} colorType=${colorType}）`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const source = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const line = rgba.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= bpp ? (line[x - bpp] ?? 0) : 0;
      const up = prev[x] ?? 0;
      const upLeft = x >= bpp ? (prev[x - bpp] ?? 0) : 0;
      let value = source[x] ?? 0;
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - up);
        const pc = Math.abs(estimate - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        value = (value + predictor) & 0xff;
      } else if (filter !== 0) {
        throw new Error(`未知 PNG 行过滤 ${filter}`);
      }
      line[x] = value;
    }
    prev = line;
  }
  return { width, height, rgba };
}

/** alpha ≥ 40 的内容包围盒。 */
function alphaBbox(decoded: DecodedPng): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const { width, height, rgba } = decoded;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((rgba[(y * width + x) * 4 + 3] ?? 0) < 40) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return { left, top, right, bottom };
}

function assetUrl(ids: readonly BundleId[], key: string): string {
  const assets = collectAssets(ids);
  const asset = assets.find((entry) => entry.key === key);
  expect(asset, `bundle 里没有登记 ${key}`).toBeDefined();
  return asset!.url;
}

function read(ids: readonly BundleId[], key: string): Buffer {
  const path = join(PUBLIC, assetUrl(ids, key));
  expect(existsSync(path), `文件不存在：${path}`).toBe(true);
  return readFileSync(path);
}

function pngSize(buffer: Buffer): { width: number; height: number } {
  expect(buffer.toString('ascii', 1, 4)).toBe('PNG');
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

function webpSize(buffer: Buffer): { width: number; height: number } {
  expect(buffer.toString('ascii', 0, 4)).toBe('RIFF');
  expect(buffer.toString('ascii', 8, 12)).toBe('WEBP');
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + (buffer[24]! | (buffer[25]! << 8) | (buffer[26]! << 16));
    const height = 1 + (buffer[27]! | (buffer[28]! << 8) | (buffer[29]! << 16));
    return { width, height };
  }
  if (chunk === 'VP8 ') {
    const width = buffer.readUInt16LE(26) & 0x3fff;
    const height = buffer.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  throw new Error(`未支持的 WebP 子格式：${chunk}`);
}

describe('battle v2 assets', () => {
  it('keeps the player battle frames on the shared 160×400 baseline', () => {
    const common: BundleId[] = ['battle.common'];
    expect(pngSize(read(common, BATTLE_PLAYER_ART.key))).toEqual({ width: 160, height: 400 });
    expect(pngSize(read(common, BATTLE_PLAYER_ART.guardKey))).toEqual({
      width: 160,
      height: 400,
    });
    expect(BATTLE_PLAYER_ART.frameHeight).toBe(400);
  });

  it('keeps the 12-frame attack sheet under the mobile 4096 texture limit', () => {
    const common: BundleId[] = ['battle.common'];
    const size = webpSize(read(common, BATTLE_PLAYER_ART.attackKey));
    expect(size).toEqual({ width: 3840, height: 400 });
    expect(size.width).toBeLessThan(4096);
    expect(BATTLE_PLAYER_ART.frameCount).toBe(12);
    expect(BATTLE_PLAYER_ART.frameWidth * BATTLE_PLAYER_ART.frameCount).toBe(size.width);
    expect(BATTLE_PLAYER_ART.frameHeight).toBe(size.height);
    // 起手式与突刺用同一个显示缩放，出招时人不会突然变大。
    expect(BATTLE_PLAYER_ART.displayScale).toBeCloseTo(0.458, 3);
  });

  it('ships all eight Q-chibi miner facings (320 / 272 / 448×400) on the unified 400 frame', () => {
    // 2026-12-28 用户：缩小旧素材后头身比不对，三种矿工全部按 Q 版三头身重生成。
    // 清除单元原 272 宽装不下 Q 版大头盔（276 宽会压矮），帧宽放宽到 320；高度均 400、图高 371。
    const cases: Array<{ dirs: Record<string, string>; bundle: BundleId; width: number }> = [
      { dirs: BATTLE_MINER_ART.dirs, bundle: 'battle.common', width: 320 },
      { dirs: BATTLE_MINER_PATROL_ART.dirs, bundle: 'battle.kitchen', width: 272 },
      { dirs: BATTLE_MINER_GUARD_ART.dirs, bundle: 'battle.kitchen', width: 448 },
    ];
    for (const { dirs, bundle, width } of cases) {
      for (const key of Object.values(dirs)) {
        expect(pngSize(read([bundle], key)), key).toEqual({ width, height: 400 });
      }
      expect(Object.keys(dirs)).toHaveLength(8);
    }
    for (const art of [BATTLE_MINER_ART, BATTLE_MINER_PATROL_ART, BATTLE_MINER_GUARD_ART]) {
      expect(art.figureHeight).toBe(371);
      expect(art.displayScale).toBeCloseTo(0.458, 3);
    }
  });

  it('ships one left-facing 12-frame AI sheet per miner skill, under 4096, all 340×400', () => {
    const tables: Array<{ bundle: BundleId; table: Record<string, (typeof BATTLE_MINER_ATTACKS)[string]> }> = [
      { bundle: 'battle.common', table: BATTLE_MINER_ATTACKS },
      { bundle: 'battle.kitchen', table: BATTLE_MINER_PATROL_ATTACKS },
      { bundle: 'battle.kitchen', table: BATTLE_MINER_GUARD_ATTACKS },
    ];
    let count = 0;
    for (const { bundle, table } of tables) {
      for (const [skillId, meta] of Object.entries(table)) {
        count += 1;
        const size = webpSize(read([bundle], meta.key));
        expect(meta.frameCount, skillId).toBe(12);
        expect(meta.frameWidth, skillId).toBe(340);
        expect(size, skillId).toEqual({
          width: meta.frameWidth * meta.frameCount,
          height: 400,
        });
        expect(size.width, skillId).toBeLessThan(4096);
        expect(meta.originX, skillId).toBeGreaterThan(0);
        expect(meta.originX, skillId).toBeLessThan(1);
        // AI 序列整段等比缩小后，用 scale 把首帧站立高拉回 371 基准（出招不缩小人物）。
        expect(meta.scale, skillId).toBeGreaterThan(0);
        expect(meta.scale, skillId).toBeLessThan(1.5);
      }
    }
    expect(count).toBe(6);
  });

  it('ships one left-facing 10-frame sheet per cook skill, under 4096', () => {
    const kitchen: BundleId[] = ['battle.kitchen'];
    for (const [skillId, meta] of Object.entries(BATTLE_COOK_ATTACKS)) {
      const size = webpSize(read(kitchen, meta.key));
      expect(size, skillId).toEqual({
        width: meta.frameWidth * meta.frameCount,
        height: 400,
      });
      expect(size.width, skillId).toBeLessThan(4096);
      expect(meta.frameCount, skillId).toBe(10);
      expect(meta.originX, skillId).toBeGreaterThan(0);
      expect(meta.originX, skillId).toBeLessThan(1);
    }
  });

  it('ships the kitchen battle plate and the cook facings used by the phantom', () => {
    const kitchen: BundleId[] = ['battle.kitchen'];
    expect(webpSize(read(kitchen, BATTLE_ASSET_KEYS.stage.kitchenHall))).toEqual({
      width: 720,
      height: 1280,
    });
    const cast = collectAssets(['ch01.kitchen']);
    for (const [dir, key] of Object.entries(KITCHEN_CAST.cook.still)) {
      expect(cast.some((asset) => asset.key === key), dir).toBe(true);
    }
  });

  it('binds the battle BGM and keeps it inside the shared music bundle', () => {
    const tracks = BGM_TRACKS.ch01Battle;
    expect(tracks.key).toBe(BATTLE_ASSET_KEYS.bgm.battle);
    const assets = collectAssets(['ch01.bgm']);
    expect(assets.some((asset) => asset.key === tracks.key)).toBe(true);
  });

  it('registers every battle SFX in a battle bundle', () => {
    const common = collectAssets(['battle.common']);
    const ch01 = collectAssets(['battle.ch01']);
    const all = [...common, ...ch01].map((asset) => asset.key);
    for (const key of Object.values(BATTLE_ASSET_KEYS.sfx)) {
      expect(all, key).toContain(key);
    }
  });

  it('ships one 128×128 circular head per battle closure, without cross-loading', () => {
    const common = collectAssets(['battle.common']);
    const first = collectAssets(['battle.ch01']);
    const kitchen = collectAssets(['battle.kitchen']);
    const commonIds: BundleId[] = ['battle.common'];
    const kitchenIds: BundleId[] = ['battle.kitchen'];
    expect(pngSize(read(commonIds, BATTLE_HEAD_KEYS.zhou))).toEqual({ width: 128, height: 128 });
    expect(pngSize(read(commonIds, BATTLE_HEAD_KEYS.xiaobai))).toEqual({ width: 96, height: 96 });
    expect(pngSize(read(commonIds, BATTLE_HEAD_KEYS.miner))).toEqual({ width: 128, height: 128 });
    expect(pngSize(read(kitchenIds, BATTLE_HEAD_KEYS.cook))).toEqual({ width: 128, height: 128 });

    // 周全/小白/矿工三套 → battle.common（遭遇战蚀变后御膳房/慈宁宫也会出现三种矿工）；
    // 御厨仍只在 battle.kitchen，不拖进金殿第一场。
    expect(first.some((asset) => asset.key === BATTLE_HEAD_KEYS.miner)).toBe(true);
    expect(first.some((asset) => asset.key === BATTLE_HEAD_KEYS.cook)).toBe(false);
    expect(kitchen.some((asset) => asset.key === BATTLE_HEAD_KEYS.cook)).toBe(true);
    expect(kitchen.some((asset) => asset.key === BATTLE_HEAD_KEYS.miner)).toBe(true);
    expect(common.some((asset) => asset.key === BATTLE_HEAD_KEYS.zhou)).toBe(true);
    expect(common.some((asset) => asset.key === BATTLE_HEAD_KEYS.xiaobai)).toBe(true);
  });

  it('keeps the two battle modules on separate resource closures', () => {
    const first = MODULES.battleCh01.requires;
    const kitchen = MODULES.battleKitchen.requires;
    expect(first).toContain('battle.ch01');
    expect(first).not.toContain('battle.kitchen');
    expect(kitchen).toContain('battle.kitchen');
    expect(kitchen).not.toContain('battle.ch01');
    // 第一场不该被迫加载御膳房的 14 MB 美术。
    expect(collectAssets(first).some((asset) => asset.key === 'img.map.ch01.kitchen')).toBe(false);
    // 御膳房战斗需要厨子八向。
    expect(collectAssets(kitchen).some((asset) => asset.key === 'img.char.ch01.kitchen.cook_down')).toBe(
      true,
    );
  });
});

describe('dagger battle art (mail 247)', () => {
  const kitchen: BundleId[] = ['battle.kitchen'];

  it('keeps the dagger idle/guard on the shared figure baseline', () => {
    for (const key of [BATTLE_PLAYER_DAGGER_KEYS.idleRight, BATTLE_PLAYER_DAGGER_KEYS.guardRight]) {
      const decoded = decodePng(read(kitchen, key));
      const box = alphaBbox(decoded);
      const figureH = box.bottom - box.top + 1;
      const figureW = box.right - box.left + 1;
      // 人物高 371 / 底边 394：与空手那套同一基准，换形态不会突然变大变小
      expect(figureH, `${key} 人物高`).toBeGreaterThanOrEqual(369);
      expect(figureH, `${key} 人物高`).toBeLessThanOrEqual(372);
      expect(box.bottom + 1, `${key} 底边`).toBe(394);
      // 水平中心 = 画布中心（origin 0.5 落在身体中心上）
      const center = (box.left + box.right + 1) / 2;
      expect(Math.abs(center - decoded.width / 2), `${key} 水平中心`).toBeLessThanOrEqual(4);
      // 格挡是宽架式（320 画布），待机是 160 画布；两者都不能横向顶到画布边
      expect(box.left, `${key} 左留白`).toBeGreaterThanOrEqual(1);
      expect(decoded.width - box.right - 1, `${key} 右留白`).toBeGreaterThanOrEqual(1);
      expect(figureW).toBeLessThanOrEqual(decoded.width);
    }
    expect(pngSize(read(kitchen, BATTLE_PLAYER_DAGGER_KEYS.idleRight))).toEqual({
      width: 160,
      height: 400,
    });
    // 竖刃格挡的轮廓比 160 宽，改用 320 画布保 371 身高（人物中心仍在画布中心）。
    expect(pngSize(read(kitchen, BATTLE_PLAYER_DAGGER_KEYS.guardRight))).toEqual({
      width: 320,
      height: 400,
    });
  });

  it('ships two distinct dagger strike strips, each under the 4096 texture limit', () => {
    const seen = new Set<string>();
    for (const [track, meta] of Object.entries(BATTLE_PLAYER_STRIKES)) {
      const size = webpSize(read(kitchen, meta.key));
      expect(size, track).toEqual({
        width: meta.frameWidth * meta.frameCount,
        height: meta.frameHeight,
      });
      expect(size.width, track).toBeLessThan(4096);
      expect(meta.frameHeight, track).toBe(400);
      // 身体中心不在帧中心 → 必须有 originX，否则脚底/残影会横移半个身子。
      // 空手那条的老成品本来就在帧中心（0.5），匕首两条因为刀锋前伸而偏左。
      expect(meta.originX, track).toBeGreaterThan(0.1);
      expect(meta.originX, track).toBeLessThanOrEqual(0.5);
      seen.add(meta.key);
    }
    // 空手 / 普通攻击 / 解离突刺 三条各是各的图
    expect(seen.size).toBe(Object.keys(BATTLE_PLAYER_STRIKES).length);
  });

  it('binds the dagger form to the dagger textures, not the bare ones', () => {
    expect(BATTLE_PLAYER_FORMS.dagger.idleKey).toBe(BATTLE_PLAYER_DAGGER_KEYS.idleRight);
    expect(BATTLE_PLAYER_FORMS.dagger.guardKey).toBe(BATTLE_PLAYER_DAGGER_KEYS.guardRight);
    expect(BATTLE_PLAYER_FORMS.bare.idleKey).toBe(BATTLE_PLAYER_ART.key);
    expect(BATTLE_PLAYER_FORMS.bare.guardKey).toBe(BATTLE_PLAYER_ART.guardKey);
    expect(BATTLE_PLAYER_STRIKES['bare-thrust'].key).toBe(BATTLE_PLAYER_ART.attackKey);
  });
});
