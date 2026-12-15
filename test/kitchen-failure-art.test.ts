import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLES } from '../src/assets/bundles';
import { KITCHEN_FAILURE_KEYS } from '../src/assets/keys';
import { TRACKING_SPOT_LINES, type TrackingSpotter } from '../src/story/ch01-kitchen-detection';
import { kitchenFailure } from '../src/story/ch01-kitchen-failure';

describe('D08 御膳房失败分镜', () => {
  it('同一落点的直接原因与发现者进入三档帮助时仍可区分', () => {
    const causes = [
      'gate', 'ahead', 'cabinet', 'hay', 'disguise', 'missed',
      ...Object.keys(TRACKING_SPOT_LINES).map(id => ({ spotter: id as TrackingSpotter })),
    ] as const;
    for (const cause of causes) {
      for (const count of [0, 1, 2]) {
        const failure = kitchenFailure(cause, 'pair', 'pair', { challenge: 'pair', count });
        expect(failure.cause).toEqual(cause);
        const id = typeof cause === 'string' ? cause : cause.spotter;
        expect(KITCHEN_FAILURE_KEYS[id]).toBe(`img.ui.card.fail.${id}`);
      }
    }
    expect(KITCHEN_FAILURE_KEYS).not.toHaveProperty('preview');
  });

  it('十二张独立 2:1 透明 WebP 只随章节包加载，缺图不阻塞进入', () => {
    const keys = Object.values(KITCHEN_FAILURE_KEYS);
    expect(new Set(keys).size).toBe(12);
    const images = new Set<string>();
    for (const key of keys) {
      const assets = BUNDLES['ch01.kitchen'].assets.filter(a => a.key === key);
      expect(assets).toMatchObject([{ kind: 'image', required: false }]);
      const data = readFileSync(`public/${assets[0]!.url}`);
      expect(data.toString('ascii', 8, 16)).toBe('WEBPVP8X');
      expect(data[20]! & 16).toBe(16);
      expect([data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1]).toEqual([720, 360]);
      images.add(data.toString('base64'));
    }
    expect(images.size).toBe(12);
  });
});
