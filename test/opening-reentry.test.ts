import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SOURCE = readFileSync('src/scenes/ch01-opening-scene.ts', 'utf8');

function slice(start: string, end: string): string {
  const from = SOURCE.indexOf(start);
  const to = SOURCE.indexOf(end, from + start.length);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(to).toBeGreaterThan(from);
  return SOURCE.slice(from, to);
}

describe('开场动画二次进入复位', () => {
  const init = slice('  init(data?: { preview?: boolean }): void {', '  override create(): void {');

  it('init 清掉上一轮收尾、看门狗计数与音频/轻触 UI 状态', () => {
    expect(init).toContain('this.leaving = false;');
    expect(init).toContain('this.hasStarted = false;');
    expect(init).toContain('this.lastVideoTime = -1;');
    expect(init).toContain('this.stalledChecks = 0;');
    expect(init).toContain('this.resumeAttempts = 0;');
    expect(init).toContain('this.chapterShown = false;');
    expect(init).toContain('this.needsTap.value = false;');
    expect(init).toContain('this.muted.value = false;');
    expect(init).toContain("this.statusText.value = '正在载入开场动画…';");
    expect(init).toContain('this.transition?.remove();');
    expect(init).toContain('this.transition = null;');
  });

  it('收尾局部持有本轮过渡层，旧 handoff 回调不会误删新一轮的层', () => {
    const finish = slice('  private finish(reason: CgExitReason): void {', '  private afterPaint(fn: () => void): void {');
    expect(finish).toContain('const transition = mountPixelTransition(video, {');
    expect(finish).toContain('fadeOut: () => transition.fadeOut(),');
    expect(finish).toContain('if (this.transition === oldTransition) this.transition = null;');
    expect(finish).not.toContain('this.transition?.remove();');
  });
});
