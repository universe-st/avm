import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldBag } from '../src/app/field-bag';
import { adoptRunState, loadRunState, resetRunState, saveRunState } from '../src/app/run-store';
import {
  addItem, grantPrepLoot, isNewItem, markItemSeen, normalizeRunState, previewRun,
  removeItem, settleBattle, starterRun, useFieldItem,
} from '../src/rpg/run-state';
import { itemRoute, itemRows, itemSelection, itemUseState } from '../src/ui/rpg-menu-model';

afterEach(() => vi.unstubAllGlobals());

describe('C03 backpack', () => {
  it('only lists owned items, with no fallback detail in an empty category', () => {
    const run = { ...starterRun(), inventory: { phone: 1, bun: 0, flour: -2 } };
    expect(itemRows(run, 'all').map(row => row.id)).toEqual(['phone']);
    expect(itemRows(run, 'consumable')).toEqual([]);
    expect(itemSelection(run, 'consumable', 'phone')).toBeNull();
    expect(itemSelection(null, 'all', 'spicy')).toBeNull();
  });

  it('keeps a valid selection, then prefers the same index, then the preceding item', () => {
    const run = previewRun();
    expect(itemSelection(run, 'consumable', 'flour')).toBe('flour');
    const next = removeItem(run, 'spicy');
    expect(itemSelection(next, 'all', 'spicy', run)).toBe('bun');
    expect(itemSelection(next, 'consumable', 'spicy', run)).toBe('bun');
    expect(itemSelection(removeItem(next, 'flour', 3), 'consumable', 'flour', next)).toBe('bun');
    expect(itemSelection(starterRun(), 'consumable', 'spicy', run)).toBeNull();
  });

  it('marks actual grants once, clears individually, and relights only after a positive increase', () => {
    const run = grantPrepLoot(grantPrepLoot(starterRun(), 'bed'), 'desk');
    expect(itemRows(run, 'all').filter(r => isNewItem(run, r.id)).map(r => r.id)).toEqual(['spicy', 'bun', 'flour']);
    const seen = markItemSeen(run, 'bun');
    expect(grantPrepLoot(seen, 'desk')).toBe(seen);
    expect(isNewItem(seen, 'bun')).toBe(false);
    expect(isNewItem(seen, 'flour')).toBe(true);
    expect(isNewItem(addItem(seen, 'bun'), 'bun')).toBe(true);
    const full = markItemSeen(addItem(seen, 'bun', 100), 'bun');
    expect(addItem(full, 'bun')).toBe(full);
    expect(addItem(seen, 'bun', 0.5)).toBe(seen);
  });

  it('field use and battle settlement clear only successfully consumed badges', () => {
    const run = grantPrepLoot(grantPrepLoot(starterRun(), 'bed'), 'desk');
    const used = useFieldItem(run, 'spicy');
    if (!used.ok) throw Error('field use failed');
    expect(isNewItem(used.run, 'spicy')).toBe(false);
    expect(grantPrepLoot(used.run, 'bed')).toBe(used.run);
    const settled = settleBattle(used.run, { victory: false, party: [], enemies: [], itemsUsed: { bun: 1, flour: 0 } }).run;
    expect(isNewItem(settled, 'bun')).toBe(false);
    expect(isNewItem(settled, 'flour')).toBe(true);
    expect(settled.inventory.bun).toBe(9);
  });

  it('isolates preview, current run, restored snapshot and old v1 inventories', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) });
    const snapshot = grantPrepLoot(starterRun(), 'bed');
    saveRunState(snapshot);
    const preview = new FieldBag(true);
    preview.write(grantPrepLoot(starterRun(), 'desk'));
    preview.view('bun');
    expect(isNewItem(preview.read(), 'bun')).toBe(false);
    expect(isNewItem(preview.read(), 'flour')).toBe(true);
    expect(new FieldBag(true).read()).toEqual(previewRun());
    expect(loadRunState()).toEqual(snapshot);
    const bag = new FieldBag(false);
    bag.view('spicy');
    expect(isNewItem(loadRunState(), 'spicy')).toBe(false);
    expect(bag.use('spicy').message).toContain('剩余 ×2');
    expect(bag.use('spicy').ok).toBe(false);
    expect(loadRunState().inventory.spicy).toBe(2);
    resetRunState();
    expect(loadRunState()).toEqual({ ...starterRun(), chestSeed: expect.any(Number) });
    adoptRunState(snapshot);
    expect(loadRunState()).toEqual(snapshot);
    expect(adoptRunState(undefined)).toEqual(starterRun());
    const old = normalizeRunState({ ...snapshot, flags: undefined })!;
    expect(old.version).toBe(1);
    expect(isNewItem(old, 'spicy')).toBe(false);
  });

  it('describes the real routes and respects battle read-only mode', () => {
    expect(itemRoute('flour')).toContain('攻击 → 技能窗「攻击道具」区');
    expect(itemRoute('bun')).toContain('底部「物品」');
    expect(itemRoute('spicy')).toContain('探索');
    expect(itemRoute('phone')).toContain('查看');
    const run = previewRun();
    for (const row of itemRows(run, 'all')) expect(itemUseState(run, row.id, false).enabled).toBe(false);
  });
});
