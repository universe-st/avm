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

  it('round-trips fragments / money / skillLevels inside the v1 run', () => {
    const base = starterRun();
    const run = {
      ...base,
      fragments: { 'emo.joy.shard': 3, 'virtue.brave.crystal': 1 },
      money: 25,
      party: [{ ...base.party[0]!, skillLevels: { 'player.jielitusi': 3 } }],
    };
    const parsed = parseSave(serializeSave(createSaveData({ ...baseInput(), run })), 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.run?.fragments).toEqual({ 'emo.joy.shard': 3, 'virtue.brave.crystal': 1 });
    expect(parsed.save.run?.money).toBe(25);
    expect(parsed.save.run?.party[0]!.skillLevels).toEqual({ 'player.jielitusi': 3 });
  });

  it('a run with a future version is reported as incompatible, not silently dropped', () => {
    const save = createSaveData({ ...baseInput(), run: starterRun() });
    const raw = JSON.parse(serializeSave(save)) as Record<string, unknown>;
    raw.run = { ...(raw.run as Record<string, unknown>), version: 99 };
    const parsed = parseSave(JSON.stringify(raw), 1);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.reason).toBe('version');
  });

  it('a malformed run is reported as a shape error', () => {
    const save = createSaveData({ ...baseInput(), run: starterRun() });
    const raw = JSON.parse(serializeSave(save)) as Record<string, unknown>;
    raw.run = { version: 1, party: [] };
    const parsed = parseSave(JSON.stringify(raw), 1);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.reason).toBe('shape');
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
