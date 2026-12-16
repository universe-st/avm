import { describe, expect, it } from 'vitest';
import { GROWTH_UI_ASSET_KEYS, UI_ICON_KEYS } from '../src/assets/keys';
import type { DropBundle, DropLine } from '../src/rpg/drops';
import { EMOTION_FRAGMENT_KINDS, VIRTUE_FRAGMENT_KINDS } from '../src/rpg/fragments';
import {
  dropBundleTint,
  dropIconFor,
  fragmentColor,
  skillIconKey,
  skillIconTintable,
  skillLevelPips,
  skillUnlockNote,
} from '../src/ui/growth-icons';
import {
  CHIP_GEM_COLOR,
  EMOTION_FRAGMENT_COLORS,
  VIRTUE_FRAGMENT_COLORS,
} from '../src/theme/fragment-colors';

/**
 * 成长界面的图标 / 颜色映射（2026-12-16 美化）。
 *
 * 三处共用同一份真值：技能页（图标 + 消耗宝石）、结算掉落块、御膳房地面掉落。
 * 这里把「哪个技能用哪张图」「哪件碎片是什么色」钉死，UI 才不会各画各的。
 */

const line = (overrides: Partial<DropLine>): DropLine => ({
  id: 'emo.joy.shard',
  name: '欢欣的残片',
  count: 1,
  kind: 'fragment',
  text: '欢欣的残片 ×1',
  ...overrides,
});

describe('技能图标映射', () => {
  it('普通攻击 / 解离突刺 / 破釜突刺 各用各的图标，未知技能回落突刺', () => {
    expect(skillIconKey('player.basic')).toBe(UI_ICON_KEYS.attack);
    expect(skillIconKey('player.jielitusi')).toBe(UI_ICON_KEYS.thrust);
    expect(skillIconKey('player.pofu')).toBe(GROWTH_UI_ASSET_KEYS.pofu);
    expect(skillIconKey('nobody.knows')).toBe(UI_ICON_KEYS.thrust);
  });

  it('只有纯白线稿需要染色：icon_pofu 本身是鎏金成品图', () => {
    expect(skillIconTintable('player.basic')).toBe(true);
    expect(skillIconTintable('player.jielitusi')).toBe(true);
    expect(skillIconTintable('player.pofu')).toBe(false);
  });

  it('等级刻痕 5 档，点亮到当前 Lv，越界自动夹住', () => {
    expect(skillLevelPips(1, 5)).toEqual([true, false, false, false, false]);
    expect(skillLevelPips(3, 5)).toEqual([true, true, true, false, false]);
    expect(skillLevelPips(5, 5)).toEqual([true, true, true, true, true]);
    expect(skillLevelPips(9, 5)).toEqual([true, true, true, true, true]);
    expect(skillLevelPips(0, 5)).toEqual([false, false, false, false, false]);
  });

  it('破釜突刺标注心图出处；普通攻击与解离突刺没有出处', () => {
    expect(skillUnlockNote('player.pofu')).toBe('心图 · 勇敢瑰宝解锁');
    expect(skillUnlockNote('player.basic')).toBeNull();
    expect(skillUnlockNote('player.jielitusi')).toBeNull();
  });
});

describe('碎片色表', () => {
  it('7 情绪 + 7 品格全部有颜色，且同族内互不相同', () => {
    expect(Object.keys(EMOTION_FRAGMENT_COLORS)).toHaveLength(EMOTION_FRAGMENT_KINDS.length);
    expect(Object.keys(VIRTUE_FRAGMENT_COLORS)).toHaveLength(VIRTUE_FRAGMENT_KINDS.length);
    const emotion = new Set(
      EMOTION_FRAGMENT_KINDS.map((kind) => fragmentColor(`emo.${kind.key}.shard`)),
    );
    const virtue = new Set(
      VIRTUE_FRAGMENT_KINDS.map((kind) => fragmentColor(`virtue.${kind.key}.shard`)),
    );
    expect(emotion.size).toBe(EMOTION_FRAGMENT_KINDS.length);
    expect(virtue.size).toBe(VIRTUE_FRAGMENT_KINDS.length);
  });

  it('颜色都是合法的 24 位色值，且不与晶片金撞色', () => {
    const all: number[] = [
      ...Object.values(EMOTION_FRAGMENT_COLORS),
      ...Object.values(VIRTUE_FRAGMENT_COLORS),
    ];
    for (const value of all) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(0xffffff);
    }
    expect(all.every((value) => value !== CHIP_GEM_COLOR)).toBe(true);
  });

  it('碎片 id → 颜色：情绪走情绪色、品格走品格色、坏 id 回落晶片金', () => {
    expect(fragmentColor('emo.joy.shard')).toBe(EMOTION_FRAGMENT_COLORS.joy);
    expect(fragmentColor('emo.calm.treasure')).toBe(EMOTION_FRAGMENT_COLORS.calm);
    expect(fragmentColor('virtue.brave.treasure')).toBe(VIRTUE_FRAGMENT_COLORS.brave);
    expect(fragmentColor('nope')).toBe(CHIP_GEM_COLOR);
  });
});

describe('掉落图标 / 地面掉落颜色', () => {
  it('碎片行用碎片宝石 + 情绪色；结算晶片行用宝石 + 晶片金', () => {
    expect(dropIconFor(line({ id: 'emo.angry.shard' }))).toEqual({
      texture: GROWTH_UI_ASSET_KEYS.fragmentGem,
      tint: EMOTION_FRAGMENT_COLORS.angry,
    });
    expect(dropIconFor(line({ id: 'chip', name: '梦域结算晶片', kind: 'item' }))).toEqual({
      texture: GROWTH_UI_ASSET_KEYS.fragmentGem,
      tint: CHIP_GEM_COLOR,
    });
  });

  it('地面掉落取第一件碎片的颜色；只有晶片时是金色', () => {
    const withFragment: DropBundle = {
      fragments: { 'emo.calm.shard': 1 },
      items: { chip: 1 },
    };
    expect(dropBundleTint(withFragment)).toBe(EMOTION_FRAGMENT_COLORS.calm);
    const chipOnly: DropBundle = { fragments: {}, items: { chip: 1 } };
    expect(dropBundleTint(chipOnly)).toBe(CHIP_GEM_COLOR);
    expect(dropBundleTint({ fragments: {}, items: {} })).toBe(CHIP_GEM_COLOR);
  });
});
