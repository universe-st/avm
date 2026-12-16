import { describe, expect, it } from 'vitest';
import {
  EMOTION_FRAGMENT_KINDS,
  FRAGMENT_DEFS,
  FRAGMENT_IDS,
  FRAGMENT_MERGE_RATIO,
  FRAGMENT_TIERS,
  VIRTUE_FRAGMENT_KINDS,
  addFragments,
  canMergeFragments,
  fragmentCount,
  fragmentDef,
  fragmentId,
  fragmentName,
  fragmentStacks,
  fragmentValue,
  hasFragments,
  isFragmentId,
  mergeFragments,
  nextFragmentTier,
  removeFragments,
  sanitizeFragmentInventory,
  totalFragmentValue,
} from '../src/rpg/fragments';

describe('fragments', () => {
  it('has exactly 56 pieces: 7 emotions + 7 virtues × 4 tiers', () => {
    expect(EMOTION_FRAGMENT_KINDS).toHaveLength(7);
    expect(VIRTUE_FRAGMENT_KINDS).toHaveLength(7);
    expect(FRAGMENT_DEFS).toHaveLength(56);
    expect(new Set(FRAGMENT_IDS).size).toBe(56);
  });

  it('names every piece as 「种类的档位」 and ids as emo./virtue.<key>.<tier>', () => {
    for (const def of FRAGMENT_DEFS) {
      expect(def.name).toBe(`${def.kindName}的${def.tierName}`);
      const prefix = def.family === 'emotion' ? 'emo' : 'virtue';
      expect(def.id).toBe(`${prefix}.${def.key}.${def.tier}`);
      expect(isFragmentId(def.id)).toBe(true);
    }
    expect(fragmentName('emo.happy.shard')).toBe('幸福的残片');
    expect(fragmentName('virtue.kind.crystal')).toBe('仁义的结晶');
    expect(fragmentName('virtue.diligent.bead')).toBe('勤奋的凝珠');
    expect(fragmentName('virtue.reason.treasure')).toBe('理性的瑰宝');
  });

  it('maps the four tiers to 1 / 5 / 25 / 100', () => {
    expect(FRAGMENT_TIERS.map((tier) => tier.name)).toEqual(['残片', '结晶', '凝珠', '瑰宝']);
    expect(fragmentValue('emo.joy.shard')).toBe(1);
    expect(fragmentValue('emo.joy.crystal')).toBe(5);
    expect(fragmentValue('emo.joy.bead')).toBe(25);
    expect(fragmentValue('emo.joy.treasure')).toBe(100);
    expect(nextFragmentTier('shard')).toBe('crystal');
    expect(nextFragmentTier('crystal')).toBe('bead');
    expect(nextFragmentTier('bead')).toBe('treasure');
    expect(nextFragmentTier('treasure')).toBeNull();
  });

  it('covers all seven emotions and seven virtues with their keys', () => {
    expect(EMOTION_FRAGMENT_KINDS.map((kind) => kind.key)).toEqual([
      'happy', 'sad', 'angry', 'awkward', 'worry', 'joy', 'calm',
    ]);
    expect(VIRTUE_FRAGMENT_KINDS.map((kind) => kind.key)).toEqual([
      'loyal', 'humble', 'kind', 'brave', 'temper', 'reason', 'diligent',
    ]);
    expect(fragmentDef('virtue.brave.treasure')).toMatchObject({ kindName: '勇敢', tierName: '瑰宝', value: 100 });
    expect(fragmentDef('nope')).toBeNull();
  });

  it('adds / removes within 0..99 and drops zero keys', () => {
    let inventory = addFragments({}, 'emo.joy.shard', 3);
    expect(fragmentCount(inventory, 'emo.joy.shard')).toBe(3);
    expect(hasFragments(inventory, 'emo.joy.shard', 3)).toBe(true);
    expect(hasFragments(inventory, 'emo.joy.shard', 4)).toBe(false);

    inventory = removeFragments(inventory, 'emo.joy.shard', 3);
    expect(inventory).toEqual({});
    expect(removeFragments(inventory, 'emo.joy.shard', 1)).toBe(inventory);
    expect(addFragments(inventory, 'emo.joy.shard', 0)).toBe(inventory);
    expect(addFragments(inventory, 'not-a-fragment', 5)).toBe(inventory);

    const capped = addFragments({}, 'emo.joy.shard', 500);
    expect(fragmentCount(capped, 'emo.joy.shard')).toBe(99);
  });

  it('merges 3 lower into 1 upper (3:1) and keeps the value gain', () => {
    expect(FRAGMENT_MERGE_RATIO).toBe(3);
    const start = addFragments({}, 'emo.joy.shard', 3);
    expect(totalFragmentValue(start)).toBe(3);

    const merged = mergeFragments(start, 'emo.joy.shard');
    expect(merged.ok).toBe(true);
    expect(merged.spent).toBe(3);
    expect(merged.gained).toBe(1);
    expect(merged.targetId).toBe('emo.joy.crystal');
    expect(merged.inventory).toEqual({ 'emo.joy.crystal': 1 });
    // 3 点价值的残片合出 5 点价值的结晶。
    expect(totalFragmentValue(merged.inventory)).toBe(5);
  });

  it('merges multiple times, capped by stock and the 99 ceiling', () => {
    const many = addFragments({}, 'virtue.brave.shard', 9);
    const merged = mergeFragments(many, 'virtue.brave.shard', 5);
    expect(merged.ok).toBe(true);
    expect(merged.times).toBe(3);
    expect(merged.inventory).toEqual({ 'virtue.brave.crystal': 3 });

    const nearFull = addFragments({ 'virtue.brave.crystal': 98 }, 'virtue.brave.shard', 6);
    const partial = mergeFragments(nearFull, 'virtue.brave.shard', 2);
    expect(partial.ok).toBe(true);
    expect(partial.times).toBe(1);
    expect(partial.inventory['virtue.brave.crystal']).toBe(99);
    const full = mergeFragments(partial.inventory, 'virtue.brave.shard', 1);
    expect(full).toMatchObject({ ok: false, reason: 'full' });
  });

  it('rejects unknown ids, top tier and insufficient stock without touching the inventory', () => {
    const inventory = { 'emo.joy.shard': 2 };
    expect(mergeFragments(inventory, 'nope')).toMatchObject({ ok: false, reason: 'unknown', inventory });
    expect(mergeFragments({ 'emo.joy.treasure': 9 }, 'emo.joy.treasure'))
      .toMatchObject({ ok: false, reason: 'top-tier' });
    expect(mergeFragments(inventory, 'emo.joy.shard')).toMatchObject({ ok: false, reason: 'not-enough' });
    expect(canMergeFragments(inventory, 'emo.joy.shard')).toBe(false);
    expect(canMergeFragments({ 'emo.joy.shard': 3 }, 'emo.joy.shard')).toBe(true);
  });

  it('sanitizes untrusted inventories: whitelist ids, 0..99, no zero entries', () => {
    const clean = sanitizeFragmentInventory({
      'emo.joy.shard': 3,
      'emo.joy.crystal': 0,
      'emo.joy.bead': -2,
      'emo.joy.treasure': 1000,
      'not.a.fragment': 5,
      junk: 'x',
      toString: 4,
    });
    expect(clean).toEqual({ 'emo.joy.shard': 3, 'emo.joy.treasure': 99 });
    expect(sanitizeFragmentInventory(null)).toEqual({});
    expect(sanitizeFragmentInventory([])).toEqual({});
  });

  it('lists owned stacks in table order', () => {
    const inventory = {
      'virtue.brave.shard': 2,
      'emo.joy.shard': 1,
    };
    expect(fragmentStacks(inventory).map((stack) => stack.id)).toEqual([
      'emo.joy.shard',
      'virtue.brave.shard',
    ]);
    expect(fragmentId('emotion', 'joy', 'shard')).toBe('emo.joy.shard');
  });
});