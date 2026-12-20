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

describe('寝室菜单/退出确认不在演出计时器运行中开启', () => {
  const gate = 'if (this.performing || this.cardVisible || this.transitioning || this.cutscene !== null) return;';

  it('openMenu 在表演、章节卡、切场、视频演出期间拒绝开启', () => {
    const menu = slice('  private openMenu(): void {', '    const run = this.bag.read();');
    expect(menu).toContain(gate);
  });

  it('openExitConfirm 使用同一道门，Android 返回键也不能在表演背后叠退出窗', () => {
    const exit = slice('  private openExitConfirm(): void {', '    this.exitModal = openCh01ExitConfirm(');
    expect(exit).toContain(gate);
  });
});
