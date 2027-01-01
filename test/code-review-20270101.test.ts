import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { setDepthIfChanged } from '../src/render/layers';
import { settleBattleRetreat } from '../src/battle/core/retreat-settlement';
import { maxHpForCharacter, starterRun, type RunStateV1 } from '../src/rpg/run-state';
import {
  KUNNING_JIANGFEI_RUN_TIMING,
  kunningCueTiming,
} from '../src/world/kunning-beat-timeline';
import { KUNNING_CUES } from '../src/story/ch01-kunning';
import type { BattleState } from '../src/battle/types';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('2027-01-01 代码审查轮 · 优化护栏', () => {
  it('setDepthIfChanged：depth 相同不调用 setDepth（不触发 Phaser 全表深度排序），变化才写入', () => {
    const target = { depth: 1200, setDepth: vi.fn((value: number) => { target.depth = value; }) };
    expect(setDepthIfChanged(target, 1200)).toBe(false);
    expect(target.setDepth).not.toHaveBeenCalled();
    expect(setDepthIfChanged(target, 1203)).toBe(true);
    expect(target.setDepth).toHaveBeenCalledWith(1203);
    expect(target.depth).toBe(1203);
    // 浮点/NaN 比较仍按严格相等走：不同值必写，保证真实移动帧照常排序。
    expect(setDepthIfChanged(target, 1203.5)).toBe(true);
  });

  it('角色/敌人每帧 sync 的 depth 写入都走 setDepthIfChanged（不再每帧无条件 queueDepthSort）', () => {
    // 剩余的裸 `.setDepth(characterDepth(...))` 只允许出现在构造期（创建对象时一次），
    // 每帧 sync/update 一律走 setDepthIfChanged；
    const files: ReadonlyArray<readonly [string, number]> = [
      ['src/actors/player-actor.ts', 1],
      ['src/actors/cining-enemy.ts', 1],
      ['src/actors/kitchen-enemy.ts', 1],
      ['src/actors/cining-disguise.ts', 2],
      ['src/actors/kunning-jiangfei.ts', 2],
      ['src/actors/pair-actor.ts', 1],
      ['src/actors/battle-actor.ts', 1],
    ];
    for (const [file, constructionCalls] of files) {
      const src = read(file);
      expect(src, `${file} 应使用 setDepthIfChanged`).toContain('setDepthIfChanged(');
      const raw = src.match(/\.setDepth\(characterDepth\(/g) ?? [];
      expect(raw.length, `${file} 只允许构造期裸写 setDepth(characterDepth(...))`).toBe(constructionCalls);
    }
    const layers = read('src/render/layers.ts');
    expect(layers).toContain('export function setDepthIfChanged(');
  });

  it('撤退结算：战斗队里找不到同 id 角色时保持该角色原 HP，不把 0 号位 HP 写给别人', () => {
    const run: RunStateV1 = {
      ...starterRun(),
      party: starterRun().party.map((c) => ({ ...c, hp: 17 })),
    };
    const missing = {
      party: [{ id: 'not-in-party', hp: 2 }],
      itemsUsed: {},
    } as unknown as Pick<BattleState, 'party' | 'itemsUsed'>;
    const next = settleBattleRetreat(run, missing);
    expect(next.party.map((c) => c.hp)).toEqual(run.party.map((c) => c.hp));

    const matched = {
      party: [{ id: run.party[0]!.id, hp: 999 }],
      itemsUsed: {},
    } as unknown as Pick<BattleState, 'party' | 'itemsUsed'>;
    const ok = settleBattleRetreat(run, matched);
    const maxHp = maxHpForCharacter(run, run.party[0]!);
    expect(ok.party[0]!.hp).toBe(Math.min(maxHp, 999));
    expect(ok.party.slice(1).map((c) => c.hp)).toEqual(run.party.slice(1).map((c) => c.hp));
  });

  it('蒋妃步行拍时长单一真值：KUNNING_JIANGFEI_RUN_TIMING 与 kunningCueTiming 一致', () => {
    expect(KUNNING_JIANGFEI_RUN_TIMING).toEqual({ holdMs: 4800, reducedHoldMs: 350 });
    expect(kunningCueTiming(KUNNING_CUES.jiangfeiRun)).toBe(KUNNING_JIANGFEI_RUN_TIMING);
    const core = read('src/world/kunning-scene-core.ts');
    expect(core).toContain('kunningCueTiming(KUNNING_CUES.jiangfeiRun)');
    expect(core).not.toContain('{ holdMs: 4800, reducedHoldMs: 350 }');
  });

  it('carry 周目必须经 normalizeRunState 白名单规整（禁止 version 数字断言直通 FieldBag）', () => {
    const kunning = read('src/world/kunning-scene-core.ts');
    expect(kunning).toContain('return isRecord(run) ? normalizeRunState(run) : null;');
    expect(kunning).not.toContain('as unknown as RunStateV1');
    const cining = read('src/scenes/ch01-cining-scene.ts');
    expect(cining).toContain('const run = normalizeRunState(this.carry.run);');
  });

  it('生命周期的派生资源/定时器释放接线存在', () => {
    const portrait = read('src/ui/portrait-layer.ts');
    expect(portrait).toContain('retainFadedTexture(');
    expect(portrait).toContain('releaseFadedTexture(this.scene, derived)');
    const cutscene = read('src/ui/cutscene-video.ts');
    expect(cutscene).toContain('stallTimer?.remove()');
    const audio = read('src/audio/audio-director.ts');
    expect(audio).toContain('this.scene = null;');
    const sound = read('src/audio/cining-sound.ts');
    expect(sound).toContain('this.bedStopTimers.add(timer)');
    expect(sound).toContain('clearTimeout(timer)');
  });

  it('攻击键装饰层对相同绘制输入跳过重画（reduced 静态灯带不再逐帧重绘）', () => {
    const src = read('src/ui/attack-button-fx.ts');
    expect(src).toContain('lastDrawKey');
    expect(src).toContain('if (drawKey === lastDrawKey) return;');
  });
});
