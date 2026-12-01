import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { interactableCenter, isWalkableAt, tileCenter } from '../src/map/core/room';
import { CH01_PREP_LOOT_LINES } from '../src/story/ch01-dorm';
import { grantPrepLoot, itemCount, starterRun } from '../src/rpg/run-state';

describe('prep loot', () => {
  it('has a bed interactable for the player and prep dialogue lines', () => {
    expect(CH01_DORM_ROOM.interactables.some((item) => item.id === 'bed')).toBe(true);
    expect(CH01_PREP_LOOT_LINES.bed.length).toBeGreaterThan(0);
    expect(CH01_PREP_LOOT_LINES.desk.length).toBeGreaterThan(0);
  });

  it('bed / desk can be reached from a walkable neighbor tile', () => {
    for (const id of ['bed', 'desk'] as const) {
      const item = CH01_DORM_ROOM.interactables.find((entry) => entry.id === id)!;
      const at = interactableCenter(CH01_DORM_ROOM, item);
      const reachable = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ].some(([dx, dy]) => {
        const spot = tileCenter(CH01_DORM_ROOM, item.at[0] + dx!, item.at[1] + dy!);
        return isWalkableAt(CH01_DORM_ROOM, spot) && Math.hypot(spot.x - at.x, spot.y - at.y) <= (item.radius ?? 100);
      });
      expect(reachable, `${id} 的判定点旁边没有可走格`).toBe(true);
    }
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
