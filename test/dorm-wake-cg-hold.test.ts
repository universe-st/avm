import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CH01_ASSET_KEYS } from '../src/assets/keys';
import { CH01_AFTER_INTRO } from '../src/story/ch01-after';
import {
  initialWakeCgHold,
  reduceWakeCgHold,
  type WakeCgHoldEvent,
  type WakeCgHoldPhase,
  type WakeCgHoldStep,
} from '../src/story/ch01-wake-cg';

/**
 * 醒来 CG「停在屏幕上，直到用户点击才继续」的护栏（2026-12-03 邮件「avm-问题修复」）。
 *
 * 用户原话：「这句台词前面还有个CG画面，停留很短暂。把那张画面镜像。并且直到用户点击才继续。」
 *
 * 两段护栏：
 * ① **纯逻辑判定表**：什么时候武装停帧、什么时候才允许演坐起。这条最容易返祖的路径是
 *    「首句打完 → 直接 `startWakePerformance()`」——表演第一件事就是 `cg.hide()`，
 *    CG 立刻又只停留一下。所以这里断言 `first-line-typed` 在任何状态下都**不会**产生 `perform`。
 * ② **源码接线**：寝室场景的「打字完成」分支只 `arm`、点击分支先消费标记再演；
 *    自动播放不能绕过；跳过走 `release`；场景实例复用要复位。
 *
 * 静态护栏只能证明接线还在，真实观感靠 `.evidence/email/231/` 里的三段截图 + 5 秒不点击对照。
 */

const SCENE = readFileSync(resolve(process.cwd(), 'src/scenes/ch01-dorm-scene.ts'), 'utf8');
const CREDITS = readFileSync(resolve(process.cwd(), 'docs/ASSET-CREDITS.md'), 'utf8');
const WAKE_CG = resolve(process.cwd(), 'public/assets/img/cg/ch01/wake.webp');

const PHASES: readonly WakeCgHoldPhase[] = ['idle', 'pending', 'holding'];
const EVENTS: readonly WakeCgHoldEvent[] = ['first-line-typed', 'advance', 'skip'];

/** 完整判定表：改状态机就必须同时改这张表，改不动就说明行为被悄悄改了。 */
const TABLE: Record<WakeCgHoldPhase, Record<WakeCgHoldEvent, WakeCgHoldStep>> = {
  idle: {
    'first-line-typed': { phase: 'idle', effect: 'none' },
    advance: { phase: 'idle', effect: 'none' },
    skip: { phase: 'idle', effect: 'none' },
  },
  pending: {
    'first-line-typed': { phase: 'holding', effect: 'arm' },
    // 打字还没打完的点击只是「补全本页」，绝不能顺手把坐起演了。
    advance: { phase: 'pending', effect: 'none' },
    skip: { phase: 'idle', effect: 'release' },
  },
  holding: {
    // 已经武装后再来一次「打字完成」（分页重绘/重复事件）不该重置状态。
    'first-line-typed': { phase: 'holding', effect: 'none' },
    advance: { phase: 'idle', effect: 'perform' },
    skip: { phase: 'idle', effect: 'release' },
  },
};

function blockOf(startPattern: string, endPattern: string): string {
  const start = SCENE.indexOf(startPattern);
  expect(start, `找不到：${startPattern}`).toBeGreaterThanOrEqual(0);
  const end = SCENE.indexOf(endPattern, start);
  expect(end, `找不到：${endPattern}`).toBeGreaterThan(start);
  return SCENE.slice(start, end);
}

/** 读 WebP 头拿宽高（VP8 / VP8L / VP8X 三种格式），零依赖。 */
function webpSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
  }
  if (chunk === 'VP8 ') {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

describe('醒来 CG 停帧门（纯逻辑）', () => {
  it('只有战后回来才进「等首句打完」', () => {
    expect(initialWakeCgHold(true)).toBe('pending');
    expect(initialWakeCgHold(false)).toBe('idle');
  });

  it('判定表逐条对齐（三态 × 三事件）', () => {
    for (const phase of PHASES) {
      for (const event of EVENTS) {
        expect(reduceWakeCgHold(phase, event), `${phase} + ${event}`).toEqual(TABLE[phase][event]);
      }
    }
  });

  it('「打字完成」永远只武装，不许直接演坐起（返祖点）', () => {
    for (const phase of PHASES) {
      expect(reduceWakeCgHold(phase, 'first-line-typed').effect).not.toBe('perform');
    }
    expect(reduceWakeCgHold('pending', 'first-line-typed')).toEqual({
      phase: 'holding',
      effect: 'arm',
    });
  });

  it('打字没打完的那一下点击不放行（只补全本页）', () => {
    expect(reduceWakeCgHold('pending', 'advance')).toEqual({ phase: 'pending', effect: 'none' });
  });

  it('武装之后的第一下点击才演坐起，第二下恢复普通推进', () => {
    let phase = reduceWakeCgHold('pending', 'first-line-typed').phase;
    const first = reduceWakeCgHold(phase, 'advance');
    expect(first).toEqual({ phase: 'idle', effect: 'perform' });
    phase = first.phase;
    expect(reduceWakeCgHold(phase, 'advance')).toEqual({ phase: 'idle', effect: 'none' });
  });

  it('「跳过」在武装前后都能放掉（清标记、收 CG、回站立）', () => {
    expect(reduceWakeCgHold('pending', 'skip')).toEqual({ phase: 'idle', effect: 'release' });
    expect(reduceWakeCgHold('holding', 'skip')).toEqual({ phase: 'idle', effect: 'release' });
    // 收尾是幂等的：再走一次不再产生副作用。
    expect(reduceWakeCgHold('idle', 'skip').effect).toBe('none');
  });

  it('自动播放不是这个状态机的入口（事件只有三种）', () => {
    expect(EVENTS).toEqual(['first-line-typed', 'advance', 'skip']);
    // 自动播放推进调的也是 `advanceDialogue()`，所以它只可能在 `holding` 下被消费成 `perform`；
    // `scheduleAutoAdvance()` 本身在源码层另有早退（见下一组）。
  });
});

describe('醒来 CG 停帧门的剧本前提', () => {
  it('醒来 CG 就挂在 INTRO 首行（场景按 index 0 判定）', () => {
    expect(CH01_AFTER_INTRO[0]?.cg).toBe(CH01_ASSET_KEYS.cg.wake);
    expect(CH01_AFTER_INTRO[0]?.text).toBe('你从地板上坐起来，身上全是冷汗。');
  });

  it('成品 CG 尺寸不变（1080×1920），镜像是原地翻转不是重裁', () => {
    const buffer = readFileSync(WAKE_CG);
    expect(webpSize(buffer)).toEqual({ width: 1080, height: 1920 });
  });

  it('素材登记里写明「按用户要求镜像」', () => {
    const row = CREDITS.split('\n').find((line) => line.startsWith('| 醒来 |'));
    expect(row, 'ASSET-CREDITS 里找不到「醒来」行').toBeTruthy();
    expect(row).toContain('2026-12-03');
    expect(row).toContain('镜像');
  });
});

describe('寝室场景接线护栏（源码）', () => {
  it('「打字完成」分支只武装停帧，不再直接调 startWakePerformance', () => {
    const handler = blockOf('  private handleDialogueEvents(', '  /** 收进对话记录');
    const armAt = handler.indexOf("reduceWakeCgHold(this.wakeCgHold, 'first-line-typed')");
    expect(armAt).toBeGreaterThanOrEqual(0);
    const autoAt = handler.indexOf('if (event.done) this.scheduleAutoAdvance();');
    expect(autoAt).toBeGreaterThan(armAt);
    const armedBranch = handler.slice(armAt, autoAt);
    // 只武装 + 立刻 return：不推进台词、不排自动播放、不演坐起。
    expect(armedBranch).toContain("hold.effect === 'arm'");
    expect(armedBranch).toContain('this.cancelAutoAdvance();');
    expect(armedBranch).toContain('return;');
    expect(armedBranch).not.toContain('startWakePerformance');
    // 整段对话处理里都不许再出现表演入口（表演只由 advanceDialogue 的点击分支触发）。
    // 用 `this.` 前缀断言，避开注释里提到的裸方法名。
    expect(handler).not.toMatch(/this\.startWakePerformance\(/);
  });

  it('多页首句要等最后一页打完才武装', () => {
    const handler = blockOf('  private handleDialogueEvents(', '  /** 收进对话记录');
    const armAt = handler.indexOf("reduceWakeCgHold(this.wakeCgHold, 'first-line-typed')");
    const branch = handler.slice(handler.lastIndexOf('if (', armAt - 200), armAt);
    expect(branch).toContain('event.done');
    expect(branch).toContain('event.pageIndex === event.pageCount - 1');
  });

  it('点击分支先消费标记再演坐起，perform 时不先推进到下一句', () => {
    const advance = blockOf(
      '  private advanceDialogue(): void {',
      '  private finishDialogue(): void {',
    );
    const holdAt = advance.indexOf("reduceWakeCgHold(this.wakeCgHold, 'advance')");
    const performAt = advance.indexOf("hold.effect === 'perform'");
    const applyAt = advance.indexOf('this.wakeCgHold = hold.phase;');
    const callAt = advance.indexOf('this.startWakePerformance()');
    const requestAt = advance.lastIndexOf('this.dialogue.requestAdvance()');
    expect(holdAt).toBeGreaterThanOrEqual(0);
    expect(performAt).toBeGreaterThan(holdAt);
    expect(applyAt).toBeGreaterThan(performAt);
    expect(callAt).toBeGreaterThan(applyAt);
    // 只有「表演起不来」的兜底才允许在这一支里推进台词；正常路径的最后一次推进在整支之后。
    expect(requestAt).toBeGreaterThan(callAt);
  });

  it('自动播放不能绕过停帧（scheduleAutoAdvance 在 holding 时早退）', () => {
    const auto = blockOf('  private scheduleAutoAdvance(): void {', '  private openHistory(): void {');
    const guardAt = auto.indexOf("if (this.wakeCgHold === 'holding') return;");
    expect(guardAt).toBeGreaterThanOrEqual(0);
    // 早退必须在 `settings.autoAdvance` 判定之前：中途点「自动」也不能把停帧顶掉。
    expect(auto.indexOf('settings.autoAdvance')).toBeGreaterThan(guardAt);
  });

  it('「跳过」/收尾走 release：清标记、收 CG、坐姿回站立', () => {
    const finish = blockOf('  private finishDialogue(): void {', '  private syncControls(): void {');
    expect(finish).toContain("reduceWakeCgHold(this.wakeCgHold, 'skip')");
    expect(finish).toContain('this.wakeCgHold = wakeHold.phase;');
    expect(finish).toContain("wakeHold.effect === 'release'");
    expect(finish).toContain('this.cg?.hide()');
    expect(finish).toContain('this.player?.setSitting(false)');
  });

  it('场景实例复用：resetState() 与 SHUTDOWN 都复位停帧标记', () => {
    const reset = blockOf('  private resetState(): void {', '  private createWorld(): void {');
    expect(reset).toContain('this.wakeCgHold = initialWakeCgHold(this.isWakeStart());');
    expect(SCENE).toContain('this.wakeCgHold = initialWakeCgHold(this.isWakeStart());');
    const shutdown = SCENE.slice(SCENE.indexOf('  private onShutdown(): void {'));
    expect(shutdown).toContain("this.wakeCgHold = 'idle';");
    // 旧的一次性布尔不许复活：那套写法会把「停帧」和「演过没」两件事混在一起。
    expect(SCENE).not.toContain('wakePerformancePending');
  });
});
