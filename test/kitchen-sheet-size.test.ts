import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CH01_KITCHEN_WALK_FRAME_COUNT,
  CH01_Q_BACKSTAB,
  CH01_Q_CROUCH_FRAME,
  CH01_Q_CROUCH_FRAME_COUNT,
  CH01_Q_FRAME,
  KITCHEN_CAST,
} from '../src/assets/keys';

/**
 * 行走 sheet 的整张宽度必须小于 GPU 的 MAX_TEXTURE_SIZE。
 *
 * 手机常见上限是 **4096**（桌面 16384，所以本地永远测不出来）。
 * 一旦超了，WebGL 纹理创建失败，角色会渲染成一块纯黑矩形——2026-11-02 真机复现过：
 * 帧宽 224 × 20 帧 = 4480 > 4096，御厨走路时变成黑块。
 */

const KITCHEN_DIR = 'public/assets/img/character/ch01/kitchen';
const MAX_TEXTURE_SIZE = 4096;

/**
 * 目录名（`old_mai`）→ 帧宽。
 *
 * 帧宽**按角色声明**（`KitchenCastKeys.walkFrameWidth`）：老麦是 200，其余 192。
 * 2026-12-08 邮件 251：老麦东北向的并集 184 宽，放大到静态图的 371 高要 193px，
 * 192 装不下 → 只能停在 354（走起来比站着矮 4.6%）。其它角色没这个宽高比，保持 192。
 */
function walkFrameWidthBySlug(): Map<string, number> {
  const map = new Map<string, number>();
  for (const cast of Object.values(KITCHEN_CAST)) {
    const slug = cast.walk.down.replace('img.char.ch01.kitchen.', '').replace('_walk_down', '');
    map.set(slug, cast.walkFrameWidth);
  }
  return map;
}

/** 读 WebP 头拿宽高（VP8 / VP8L / VP8X 三种格式）。 */
function webpSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + (buffer.readUIntLE(24, 3) & 0xffffff);
    const height = 1 + (buffer.readUIntLE(27, 3) & 0xffffff);
    return { width, height };
  }
  if (chunk === 'VP8 ') {
    const width = buffer.readUInt16LE(26) & 0x3fff;
    const height = buffer.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

describe('御膳房行走 sheet 尺寸', () => {
  const casts = readdirSync(KITCHEN_DIR).filter((name) =>
    statSync(join(KITCHEN_DIR, name)).isDirectory(),
  );

  it('能找到角色目录', () => {
    expect(casts.length).toBeGreaterThanOrEqual(5);
  });

  it('每张行走 sheet 的宽度都低于 GPU 纹理上限', () => {
    const offenders: string[] = [];
    for (const cast of casts) {
      const dir = join(KITCHEN_DIR, cast);
      for (const file of readdirSync(dir)) {
        if (!file.includes('_walk_') || !file.endsWith('.webp')) continue;
        const size = webpSize(readFileSync(join(dir, file)));
        expect(size, `${file} 不是合法 WebP`).not.toBeNull();
        if (size === null) continue;
        if (size.width > MAX_TEXTURE_SIZE) {
          offenders.push(`${cast}/${file} 宽 ${size.width}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('每张 sheet 的宽度 = 该角色的帧宽 × 帧数（帧宽按角色声明）', () => {
    const widths = walkFrameWidthBySlug();
    expect([...widths.keys()].sort()).toEqual([...casts].sort());
    const offenders: string[] = [];
    for (const [slug, frameWidth] of widths) {
      const dir = join(KITCHEN_DIR, slug);
      for (const file of readdirSync(dir)) {
        if (!file.includes('_walk_') || !file.endsWith('.webp')) continue;
        const size = webpSize(readFileSync(join(dir, file)));
        const expected = frameWidth * CH01_KITCHEN_WALK_FRAME_COUNT;
        if (size?.width !== expected) offenders.push(`${slug}/${file}: ${size?.width} ≠ ${expected}`);
      }
    }
    expect(offenders).toEqual([]);
    // 老麦 20×200 = 4000：装得下 371 高的东北向，又没顶到 4096。
    expect(widths.get('old_mai')).toBe(200);
    expect(200 * CH01_KITCHEN_WALK_FRAME_COUNT).toBeLessThan(MAX_TEXTURE_SIZE);
  });
});

describe('潜行/偷袭 sheet 尺寸（2026-11-29）', () => {
  it('下蹲潜行步 8 帧 × 240 宽 = 1920 < 4096', () => {
    const width = CH01_Q_CROUCH_FRAME_COUNT * CH01_Q_CROUCH_FRAME.width;
    expect(width).toBeLessThan(MAX_TEXTURE_SIZE);
    expect(CH01_Q_CROUCH_FRAME_COUNT).toBe(8);
  });

  it('偷袭突刺 8 帧 × 320 宽 = 2560 < 4096', () => {
    const width = CH01_Q_BACKSTAB.frameCount * CH01_Q_BACKSTAB.frameWidth;
    expect(width).toBeLessThan(MAX_TEXTURE_SIZE);
    // 帧高与站立 Q 版画布一致，换图不用改 origin/缩放。
    expect(CH01_Q_BACKSTAB.frameHeight).toBe(CH01_Q_FRAME.height);
  });
});
