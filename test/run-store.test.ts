import { describe, expect, it } from 'vitest';
import {
  RUN_STORAGE_KEY,
  adoptRunState,
  loadRunState,
  saveRunState,
  type RunStorage,
} from '../src/app/run-store';
import { starterRun } from '../src/rpg/run-state';

function memory(): RunStorage & { readonly data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('run store', () => {
  it('round-trips current run and restores starter on empty', () => {
    const store = memory();
    expect(loadRunState(store).party[0]!.level).toBe(1);
    const base = starterRun();
    const run = {
      ...base,
      inventory: { phone: 1, bun: 2 },
      fragments: { 'emo.joy.shard': 2 },
      money: 15,
      party: [{ ...base.party[0]!, skillLevels: { 'player.jielitusi': 2 } }],
    };
    expect(saveRunState(run, { storage: store })).toBe(true);
    expect(store.data.has(RUN_STORAGE_KEY)).toBe(true);
    const loaded = loadRunState(store);
    expect(loaded.inventory.bun).toBe(2);
    expect(loaded.fragments).toEqual({ 'emo.joy.shard': 2 });
    expect(loaded.money).toBe(15);
    expect(loaded.party[0]!.skillLevels).toEqual({ 'player.jielitusi': 2 });
  });

  it('does not write in preview mode', () => {
    const store = memory();
    expect(saveRunState(starterRun(), { storage: store, preview: true })).toBe(false);
    expect(store.data.size).toBe(0);
  });

  it('adopts undefined as a fresh starter run', () => {
    const store = memory();
    const run = adoptRunState(undefined, { storage: store });
    expect(run.party[0]!.level).toBe(1);
    expect(loadRunState(store).party[0]!.hp).toBe(100);
  });
});
