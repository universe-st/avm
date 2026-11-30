import { describe, expect, it } from 'vitest';
import { createSaveData, parseSave, serializeSave } from '../src/app/save/schema';
import { starterRun } from '../src/rpg/run-state';

function baseInput() {
  return {
    slot: 1 as const,
    module: 'ch01Dorm' as const,
    objective: '测试',
    bgmId: null,
    player: { x: 100, y: 200, facing: 'down' as const },
    dorm: { talkedZheng: false, phoneFound: false },
  };
}

describe('save run state compatibility', () => {
  it('round-trips optional run without bumping version', () => {
    const run = starterRun();
    const save = createSaveData({ ...baseInput(), run });
    const raw = serializeSave(save);
    const parsed = parseSave(raw, 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.version).toBe(1);
    expect(parsed.save.run?.party[0]).toMatchObject({ level: 1, hp: 100 });
  });

  it('old v1 save without run still parses (defaults handled by loader)', () => {
    const save = createSaveData(baseInput());
    const raw = serializeSave(save);
    const parsed = parseSave(raw, 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.version).toBe(1);
    expect(parsed.save.run).toBeUndefined();
  });
});
