import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { CH01_PREP_LOOT_LINES } from '../src/story/ch01-dorm';
import { grantPrepLoot, itemCount, starterRun } from '../src/rpg/run-state';

describe('prep loot', () => {
  it('has a bed interactable for the player and prep dialogue lines', () => {
    expect(CH01_DORM_ROOM.interactables.some((item) => item.id === 'bed')).toBe(true);
    expect(CH01_PREP_LOOT_LINES.bed.length).toBeGreaterThan(0);
    expect(CH01_PREP_LOOT_LINES.desk.length).toBeGreaterThan(0);
  });

  it('bed / desk grant once', () => {
    let run = grantPrepLoot(starterRun(), 'bed');
    run = grantPrepLoot(run, 'bed');
    expect(itemCount(run, 'spicy')).toBe(3);
    run = grantPrepLoot(run, 'desk');
    run = grantPrepLoot(run, 'desk');
    expect(itemCount(run, 'bun')).toBe(10);
    expect(itemCount(run, 'flour')).toBe(10);
  });
});
