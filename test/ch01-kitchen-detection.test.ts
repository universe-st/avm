import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  KITCHEN_TRACKING_PHASES,
  TRACKING_CHECKPOINTS,
  TRACKING_SPOT_LINES,
  isTrackingPhase,
  trackingCheckpointFor,
  trackingSpotLine,
  trackingSpotterForKind,
  trackingSpotterForPair,
} from '../src/story/ch01-kitchen-detection';

/**
 * 追踪剧情「被发现 = 任务失败」的纯逻辑护栏（2026-12-11 邮件 uid=255 第 6 条）。
 *
 * 用户原文给了三句话：老肯/老麦「你是什么人？」、太监「大胆贼子，给咱家拿下！」、
 * 御厨「呔，哪里来的小偷！」。禁军/帮厨没有专属句，按最接近的角色归类：
 * 禁军 → 太监那句，帮厨 → 御厨那句（归类理由写在 `ch01-kitchen-detection.ts` 的注释里）。
 */
describe('追踪剧情：幕 → 重开点', () => {
  it('只有 pair / haystack / return / follow 算追踪剧情', () => {
    expect([...KITCHEN_TRACKING_PHASES]).toEqual(['pair', 'haystack', 'return', 'follow']);
    for (const phase of ['pair', 'haystack', 'return', 'follow']) {
      expect(isTrackingPhase(phase)).toBe(true);
    }
    for (const phase of ['explore', 'gate', 'hide', 'flight', 'expelled', 'done', 'failed']) {
      expect(isTrackingPhase(phase), `${phase} 不该算追踪剧情`).toBe(false);
    }
  });

  it('失败后回「原来的点」：pair→pair、haystack/return→stove、follow→follow', () => {
    expect(trackingCheckpointFor('pair')).toBe('pair');
    expect(trackingCheckpointFor('haystack')).toBe('stove');
    expect(trackingCheckpointFor('return')).toBe('stove');
    expect(trackingCheckpointFor('follow')).toBe('follow');
    expect(TRACKING_CHECKPOINTS).toEqual({
      pair: 'pair',
      haystack: 'stove',
      return: 'stove',
      follow: 'follow',
    });
  });
});

describe('追踪剧情：发现者 → 台词', () => {
  it('巡逻种类映射（含禁军/帮厨的归类）', () => {
    expect(trackingSpotterForKind('cook')).toBe('cook');
    expect(trackingSpotterForKind('eunuch')).toBe('eunuch');
    expect(trackingSpotterForKind('guard')).toBe('guard');
    expect(trackingSpotterForKind('helper')).toBe('helper');
    expect(trackingSpotterForPair('mai')).toBe('oldMai');
    expect(trackingSpotterForPair('ken')).toBe('oldKen');
  });

  it('三句原话逐字保留', () => {
    expect(trackingSpotLine('oldKen')).toEqual({ speaker: '老肯', text: '你是什么人？' });
    expect(trackingSpotLine('oldMai')).toEqual({ speaker: '老麦', text: '你是什么人？' });
    expect(trackingSpotLine('eunuch')).toEqual({
      speaker: '太监',
      text: '大胆贼子，给咱家拿下！',
    });
    expect(trackingSpotLine('cook')).toEqual({ speaker: '御厨', text: '呔，哪里来的小偷！' });
  });

  it('禁军跟太监同一句、帮厨跟御厨同一句（没有专属句时的归类）', () => {
    expect(TRACKING_SPOT_LINES.guard.text).toBe(TRACKING_SPOT_LINES.eunuch.text);
    expect(TRACKING_SPOT_LINES.helper.text).toBe(TRACKING_SPOT_LINES.cook.text);
    // 说话人仍然按各自身份显示（不是冒充太监/御厨本人）。
    expect(TRACKING_SPOT_LINES.guard.speaker).toBe('禁军');
    expect(TRACKING_SPOT_LINES.helper.speaker).toBe('帮厨');
  });
});

describe('场景接线（源码级）', () => {
  const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));

  it('追踪幕优先判负：被看见走 failSpotted，不调 beginEncounter', () => {
    const patrols = scene.slice(
      scene.indexOf('  private updatePatrols(dt: number): void {'),
      scene.indexOf('  /** 喊人：'),
    );
    expect(patrols).toMatch(/this\.isTrackingAct/);
    expect(patrols).toMatch(/this\.failSpotted\(trackingSpotterForKind\(enemy\.battleKind\)\)/);
    // 判负分支一定在 caught→beginEncounter 之前（先 return）。
    expect(patrols.indexOf('this.failSpotted(')).toBeLessThan(
      patrols.indexOf('initiative: \'enemy\''),
    );
  });

  it('老麦/老肯本人看见你用同一张台词表，不是裸 fail()', () => {
    const pair = scene.slice(
      scene.indexOf('  private pairSpotsPlayer(dt: number): void {'),
      scene.indexOf('  private pairOvertookPlayer(dt: number): void {'),
    );
    expect(pair).toMatch(/this\.failSpotted\(trackingSpotterForPair/);
    expect(pair).not.toMatch(/this\.fail\('老肯认出了你/);
  });

  it('failSpotted 播完台词再弹失败卡，且不进战斗', () => {
    const failSpotted = scene.slice(
      scene.indexOf('  private failSpotted(spotter: TrackingSpotter): void {'),
      scene.indexOf('  private fail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void {'),
    );
    expect(failSpotted).toMatch(/trackingCheckpointFor\(phase\)/);
    expect(failSpotted).toMatch(/this\.startDialogue\(\[line\]/);
    expect(failSpotted).toMatch(/this\.fail\(\{ spotter \}, checkpoint\)/);
    expect(failSpotted).not.toMatch(/beginEncounter/);
  });

  it('doTakedown 之后（伪装态）haystack/return 不再被自家人判负', () => {
    const pair = scene.slice(
      scene.indexOf('  private pairSpotsPlayer(dt: number): void {'),
      scene.indexOf('  private pairOvertookPlayer(dt: number): void {'),
    );
    // 伪装态早退：顶着老肯/老麦的脸，本人看见的是「自己人」。
    expect(pair).toMatch(
      /if \(!player \|\| this\.hidden \|\| this\.disguised \|\| this\.ended \|\| this\.encountering\) return;/,
    );
    // 偷袭之前照旧判：生效幕表里仍然有 haystack/return。
    expect(pair).toMatch(/if \(!PAIR_SELF_SPOT_PHASES\.has\(this\.phase\)\) return;/);
    const spotPhases = scene.slice(
      scene.indexOf('const PAIR_SELF_SPOT_PHASES'),
      scene.indexOf('const PAIR_CONE_COLOR'),
    );
    expect(spotPhases).toContain("'pair'");
    expect(spotPhases).toContain("'haystack'");
    expect(spotPhases).toContain("'return'");

    // 伪装态的起点是 doTakedown()：清掉 hidden、点亮 disguised，然后才让老麦走过来。
    const takedown = scene.slice(
      scene.indexOf('  private doTakedown(): void {'),
      scene.indexOf('  private walkMaiToHay(): void {'),
    );
    expect(takedown).toMatch(/this\.hidden = null;/);
    expect(takedown).toMatch(/this\.disguised = true;/);
    expect(takedown).toMatch(/\(\) => this\.walkMaiToHay\(\)/);
  });
});
