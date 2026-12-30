import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { buttonAction, cueAction, OpportunityCue, pulse, type ActionCue } from '../src/app/feedback';
import { parseSettings, resetSettings, settings, usePreviewSettings } from '../src/app/settings';
import { pickupCount } from '../src/ui/dorm-feedback-model';

const source = (path: string) => readFileSync(path, 'utf8');

describe('D06 · 同步按钮反馈', () => {
  afterEach(() => { usePreviewSettings(false); settings.haptics = false; vi.unstubAllGlobals(); });

  it('多处点击只发一次，交互、失败、业务音覆盖默认点击，相邻两次不互吞', () => {
    const calls: ActionCue[] = [];
    const emit = (cue: ActionCue) => calls.push(cue);
    for (const cue of ['click', 'interact', 'reject', 'custom'] as const) {
      buttonAction(() => {
        cueAction('click', emit);
        cueAction(cue, emit);
        cueAction('click', emit);
      }, emit);
    }
    cueAction('interact', emit);
    expect(calls).toEqual(['click', 'interact', 'reject', 'custom', 'interact']);
  });

  it('异常不漏发成功音，也不吞下次键盘交互', () => {
    const emit = vi.fn();
    expect(() => buttonAction(() => { throw Error('stop'); }, emit)).toThrow('stop');
    cueAction('reject', emit);
    expect(emit.mock.calls).toEqual([['reject']]);
  });

  it('旧设备默认关闭，预览启用与重置隔离，振动不可用时不阻塞', () => {
    expect(parseSettings('{"haptics":"yes"}').haptics).toBe(false);
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    pulse(10);
    expect(vibrate).not.toHaveBeenCalled();
    usePreviewSettings(true);
    settings.haptics = true;
    pulse(18);
    expect(vibrate.mock.calls).toEqual([[18]]);
    vibrate.mockImplementation(() => { throw Error('denied'); });
    expect(() => pulse(10)).not.toThrow();
    vi.stubGlobal('navigator', {});
    expect(() => pulse(10)).not.toThrow();
    usePreviewSettings(false);
    expect(settings.haptics).toBe(false);
    usePreviewSettings(true);
    resetSettings(true);
    expect(settings.haptics).toBe(false);
    expect(source('cordova/config.xml')).toContain('android.permission.VIBRATE');
  });

  it('落卡后只增长到入包增量，减弱直接给终值', () => {
    expect([360, 570, 780, 1400].map(ms => pickupCount(10, ms, false))).toEqual([0, 5, 10, 10]);
    expect(pickupCount(3, 0, true)).toBe(3);
  });

  it('菜单、教程、对话遮挡不消耗也不重置偷袭提示，真正离开再进才提示', () => {
    const cue = new OpportunityCue();
    const frames = [[false, true], [true, true], [true, true], [false, false], [true, true],
      [true, false], [true, true]] as const;
    expect(frames.map(([ready, available]) => cue.update(ready, available)))
      .toEqual([false, true, false, false, false, false, true]);
    cue.reset();
    expect(cue.update(true, true)).toBe(true);
  });

  it('提示只读可操作快照，任务完成星与音同步，命中方向从事件原格取', () => {
    const kitchen = source('src/scenes/ch01-kitchen-scene.ts') + '\n' + source('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable(');
    expect(kitchen).toContain('this.backstabCue.sync(ready, this.attackState.value);');
    const quest = source('src/ui/quest-feedback.ts');
    expect(quest).toMatch(/if \(progress.completed\) \{[^]*quest-complete-star[^]*audio.namingConfirm/);
    const battle = source('src/scenes/battle-ch01-scene.ts');
    expect(battle).toMatch(/if \(event.hit\) \{[^]*const origin = this.layout.slots\[event.from\][^]*hit-direction/);
    expect(source('src/ui/battle-ch01-modals.ts')).toContain("setName('will-shortage')");
  });
});
