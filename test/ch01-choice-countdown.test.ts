import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHOICE_COUNTDOWN_WARN_RATIO,
  choiceCountdownRatio,
  choiceCountdownText,
  choiceCountdownTone,
  clampChoiceRemaining,
} from '../src/ui/choice-countdown';
import {
  FLIGHT_SECOND_WINDOW_MS,
  FLIGHT_WINDOW_MS,
  FOLLOW_ANSWER_WINDOW_MS,
} from '../src/story/ch01-kitchen-follow';

/**
 * A04 · 限时选项窗的倒计时显示。
 *
 * 演出（真实窗口 / 截图）只能实机验；这里守的是会悄悄退化的部分：
 * - 比例与边界（0、负数、超界、NaN、总时长非法）不会画出空条 / 溢出条；
 * - 文案用 `ceil` 到 0.1 秒：还剩几十毫秒时不会假装已经 0.0；
 * - 警示阈值的「进入最后一段」只在阈值内亮；
 * - **普通无时限选项一个计时节点都不建**（寝室 prep / 提问菜单不传 `timeLimit`）；
 * - 显示与实际超时同源：读数来自真正触发超时的 `TimerEvent.getRemaining()`，
 *   场景里没有第二条 `windowMs - elapsed` 的平行线；
 * - 场景关闭 / 复用时把读数与计时器一起清掉，没有旧计时残留。
 */

const read = (path: string): string => readFileSync(path, 'utf8');
const count = (source: string, needle: string): number => source.split(needle).length - 1;

const CHOICE = read('src/ui/story-choice.ts');
const COUNTDOWN = read('src/ui/choice-countdown.ts');
const KITCHEN = (read('src/scenes/ch01-kitchen-scene.ts') + '\n' + read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const TIMED_RUNTIME = read('src/explore/features/kitchen/timed-response-runtime.ts');
const TIMED_LOGIC = read('src/explore/features/kitchen/timed-response.ts');
const DORM = read('src/scenes/ch01-dorm-scene.ts');

/* ------------------------------------------------------------------ *
 * 1. 比例 / 边界
 * ------------------------------------------------------------------ */

describe('A04 · 倒计时比例与边界', () => {
  it('满格 / 一半 / 见底', () => {
    expect(choiceCountdownRatio(2500, 2500)).toBe(1);
    expect(choiceCountdownRatio(1250, 2500)).toBe(0.5);
    expect(choiceCountdownRatio(0, 2500)).toBe(0);
  });

  it('负数 / NaN 落 0，超界落满格（时钟抖动读回整个 delay 不会画出溢出条）', () => {
    expect(clampChoiceRemaining(-1, 2500)).toBe(0);
    expect(clampChoiceRemaining(Number.NaN, 2500)).toBe(0);
    expect(clampChoiceRemaining(Number.NEGATIVE_INFINITY, 2500)).toBe(0);
    expect(clampChoiceRemaining(2600, 2500)).toBe(2500);
    expect(choiceCountdownRatio(2600, 2500)).toBe(1);
  });

  it('总时长非法时按 1ms 处理：进度只可能是 0 或 1，不会除出 NaN', () => {
    for (const total of [0, -2500, Number.NaN, Number.POSITIVE_INFINITY]) {
      const ratio = choiceCountdownRatio(1200, total);
      expect(Number.isFinite(ratio), `total=${total}`).toBe(true);
      expect(ratio >= 0 && ratio <= 1, `total=${total}`).toBe(true);
    }
    expect(choiceCountdownRatio(0, 0)).toBe(0);
    expect(choiceCountdownRatio(5, 0)).toBe(1);
  });

  it('读数单调递减：从满格走到 0 的整条曲线都在 0..1', () => {
    let previous = Number.POSITIVE_INFINITY;
    for (let remaining = 2500; remaining >= 0; remaining -= 50) {
      const ratio = choiceCountdownRatio(remaining, 2500);
      expect(ratio).toBeLessThanOrEqual(previous);
      expect(ratio).toBeGreaterThanOrEqual(0);
      expect(ratio).toBeLessThanOrEqual(1);
      previous = ratio;
    }
    expect(previous).toBe(0);
  });
});

/* ------------------------------------------------------------------ *
 * 2. 文案 / 警示色
 * ------------------------------------------------------------------ */

describe('A04 · 倒计时文案与警示色', () => {
  it('两个现有窗口的读数格式', () => {
    expect(choiceCountdownText(FOLLOW_ANSWER_WINDOW_MS, FOLLOW_ANSWER_WINDOW_MS)).toBe('2.5 秒');
    expect(choiceCountdownText(FLIGHT_WINDOW_MS, FLIGHT_WINDOW_MS)).toBe('5.0 秒');
    expect(choiceCountdownText(FLIGHT_SECOND_WINDOW_MS, FLIGHT_SECOND_WINDOW_MS)).toBe('3.0 秒');
  });

  it('还剩几十毫秒时显示 0.1，不提前显示 0.0（超时判定才是唯一到点）', () => {
    expect(choiceCountdownText(40, 2500)).toBe('0.1 秒');
    expect(choiceCountdownText(100, 2500)).toBe('0.1 秒');
    expect(choiceCountdownText(120, 2500)).toBe('0.2 秒');
    expect(choiceCountdownText(0, 2500)).toBe('0.0 秒');
    expect(choiceCountdownText(-20, 2500)).toBe('0.0 秒');
  });

  it('缺省警示阈值 = 总时长 × 0.3，正好落在阈值上算警示', () => {
    const warn = FOLLOW_ANSWER_WINDOW_MS * CHOICE_COUNTDOWN_WARN_RATIO;
    expect(choiceCountdownTone(warn + 1, FOLLOW_ANSWER_WINDOW_MS)).toBe('default');
    expect(choiceCountdownTone(warn, FOLLOW_ANSWER_WINDOW_MS)).toBe('danger');
    expect(choiceCountdownTone(0, FOLLOW_ANSWER_WINDOW_MS)).toBe('danger');
  });

  it('自定义阈值按毫秒判，非法阈值回落缺省比例', () => {
    expect(choiceCountdownTone(1001, 5000, 1000)).toBe('default');
    expect(choiceCountdownTone(1000, 5000, 1000)).toBe('danger');
    expect(choiceCountdownTone(1600, 5000, Number.NaN)).toBe('default');
    expect(choiceCountdownTone(1600, 5000, Number.NaN)).toBe(
      choiceCountdownTone(1600, 5000),
    );
  });
});

/* ------------------------------------------------------------------ *
 * 3. 普通无时限选项不变
 * ------------------------------------------------------------------ */

describe('A04 · 普通选项不显示计时', () => {
  it('只有御膳房两个限时窗传 timeLimit（2 处），寝室 prep / 提问菜单一处都不传', () => {
    // 御膳房两个限时窗都走 TimedResponseRuntime（场景只开窗两次；timeLimit 组装只在 runtime 一处）。
    expect(count(KITCHEN, 'this.timedResponse.open(')).toBe(2);
    expect(count(KITCHEN, 'timeLimit:')).toBe(0);
    expect(count(TIMED_RUNTIME, 'timeLimit:')).toBe(1);
    expect(count(DORM, 'openStoryChoice(')).toBe(2);
    expect(DORM).not.toContain('timeLimit');
  });

  it('选项层只在传了 timeLimit 时建计时块（普通选项一个节点都不建）', () => {
    expect(CHOICE).toContain('const timeLimit = options.timeLimit;');
    expect(CHOICE).toContain('if (timeLimit) {');
    // 计时块在 `Divider` 之前；标题 / 按钮 / hint 的结构原样保留。
    const guard = CHOICE.indexOf('if (timeLimit) {');
    expect(guard).toBeGreaterThan(CHOICE.indexOf('Text(options.title'));
    expect(guard).toBeLessThan(CHOICE.indexOf('Divider({})'));
    expect(CHOICE).toContain('Button(item.label, {');
    expect(CHOICE).toContain('if (options.hint) {');
  });

  it('没有动自动聚焦 / 遮挡 / 可关闭语义（规则 38：限时应答必须自动聚焦）', () => {
    expect(CHOICE).toContain('...(options.autoFocus === false ? MODAL_NO_AUTOFOCUS : {})');
    expect(CHOICE).toContain('dismissible: false');
    expect(CHOICE).toContain('scrim: 0.22');
    expect(CHOICE).toContain('modal.widget.setScrollFactor(0)');
    // 计时块不新增按钮：选项按钮仍然只有 items 循环这一处。
    expect(count(CHOICE, 'Button(item.label')).toBe(1);
    expect(count(CHOICE, 'Button(')).toBe(1);
  });
});

/* ------------------------------------------------------------------ *
 * 4. 同源 / 清理
 * ------------------------------------------------------------------ */

describe('A04 · 显示与实际超时同源', () => {
  it('读数来自真正触发超时的 TimerEvent，不是第二条 windowMs - elapsed', () => {
    expect(TIMED_LOGIC).toContain('timer.getRemaining()');
    expect(TIMED_RUNTIME).toContain('syncCountdown(): void {');
    // 两个限时窗共用「同一个 runtime 的同一个计时器」的读数（组装只在 runtime 一处）。
    expect(count(TIMED_RUNTIME, 'remainingMs: () => this.remainingMs.value')).toBe(1);
    expect(count(KITCHEN, 'this.timedResponse.open(')).toBe(2);
    expect(KITCHEN).not.toContain('choiceElapsed');
    expect(COUNTDOWN).not.toContain('Date.now');
  });

  it('进度条分母与 delayedCall 的时限是同一个常量 / 入参', () => {
    // 场景两次开窗各传自己的时限；runtime 把同一个 windowMs 同时喂给进度分母与 delayedCall。
    expect(KITCHEN).toContain('windowMs: FOLLOW_ANSWER_WINDOW_MS');
    expect(KITCHEN).toContain('windowMs,');
    expect(TIMED_RUNTIME).toContain('totalMs: request.windowMs');
    expect(TIMED_RUNTIME).toContain('this.scene.time.delayedCall(request.windowMs');
  });

  it('读数每帧收敛，且在所有提前 return 之前（计时器不会因教程 / 面板而暂停）', () => {
    const update = KITCHEN.slice(KITCHEN.indexOf('override update('));
    const syncAt = update.indexOf('this.timedResponse.syncCountdown();');
    expect(syncAt).toBeGreaterThan(update.indexOf('this.syncQuestMarkers();'));
    expect(syncAt).toBeLessThan(update.indexOf('if (this.tutorial?.active === true)'));
    // 所有世界/模态早退（基类 hardPaused 分支）都在读数收敛之后。
    expect(syncAt).toBeLessThan(update.indexOf('super.update(time, delta);'));
    // 超时由同一个 TimerEvent 的 delayedCall 触发。
    expect(TIMED_RUNTIME).toContain('this.timer = this.scene.time.delayedCall(request.windowMs, () => {');
  });

  it('场景复用 / 关闭时清掉读数与计时器，没有旧计时残留', () => {
    // 场景 resetState / destroyMapModules 统一委托 runtime.reset / destroy。
    expect(KITCHEN).toContain('this.timedResponse.reset();');
    expect(KITCHEN).toContain('this.timedResponse.destroy();');
    // runtime.reset 关窗 + 归零读数；close 先 removeTimer 再关模态。
    const reset = TIMED_RUNTIME.slice(TIMED_RUNTIME.indexOf('  reset(): void {'));
    expect(reset.slice(0, 220)).toContain('this.close();');
    expect(reset.slice(0, 220)).toContain('this.remainingMs.value = 0;');
    const close = TIMED_RUNTIME.slice(TIMED_RUNTIME.indexOf('  close(): void {'), TIMED_RUNTIME.indexOf('  /** 每帧读数收敛'));
    expect(close.indexOf('this.removeTimer();')).toBeGreaterThan(-1);
    expect(close.indexOf('this.removeTimer();')).toBeLessThan(close.indexOf('this.modal.close()'));
    expect(close).toContain('this.modal = null;');
    const removeTimer = TIMED_RUNTIME.slice(TIMED_RUNTIME.indexOf('  private removeTimer(): void {'));
    expect(removeTimer).toContain('this.timer?.remove();');
    expect(removeTimer).toContain('this.timer = null;');
  });

  it('选项层自己不建计时器（计时器只在场景里，由同一模态分支驱动）', () => {
    expect(CHOICE).not.toContain('delayedCall');
    expect(CHOICE).not.toContain('tweens.add');
    expect(CHOICE).not.toContain('addEvent');
    expect(CHOICE).not.toContain('setInterval');
  });
});
