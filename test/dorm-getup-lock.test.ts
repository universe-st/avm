import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SOURCE = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');

function slice(start: string, end: string): string {
  const from = SOURCE.indexOf(start);
  const to = SOURCE.indexOf(end, from + start.length);
  expect(from, start).toBeGreaterThanOrEqual(0);
  expect(to, `${start} → ${end}`).toBeGreaterThan(from);
  return SOURCE.slice(from, to);
}

describe('起身 90ms 窗口锁住对话推进', () => {
  it('startGetUp 在计时前上锁，并在表演结束/失效时解锁', () => {
    const body = slice('  private startGetUp(): void {', '  /** 梦域这一段先在金殿里演完');
    expect(body).toContain('if (!player || this.performing || this.getUpLock) return;');
    expect(body).toContain('this.getUpLock = true;');
    expect(body).toContain('this.getUpTimer = this.time.delayedCall(brace, () => {');
    expect(body).toContain('this.getUpLock = false;');
    expect(body).toContain('if (!this.performing) this.getUpLock = false;');
  });

  it('advanceDialogue 在锁期间拒绝推进；跳过/重置/关停都清掉计时器', () => {
    const advance = slice('  private advanceDialogue(): void {', '  private finishDialogue(): void {');
    expect(advance).toContain('if (!this.dialogue || this.performing || this.getUpLock) return;');
    const clear = slice('  private clearPronePose(): void {', '  /**\n   * 从趴地撑起来');
    expect(clear).toContain('this.getUpTimer?.remove();');
    expect(clear).toContain('this.getUpLock = false;');
    const reset = slice('  private resetState(): void {', '    // 注意：不要清 `previewDark`');
    expect(reset).toContain('this.getUpTimer?.remove();');
    expect(reset).toContain('this.getUpLock = false;');
    expect(SOURCE.match(/this\.getUpTimer\?\.remove\(\);/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});
