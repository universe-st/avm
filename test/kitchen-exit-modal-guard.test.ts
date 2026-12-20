import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SOURCE = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');

function sliceFromTo(start: string, end: string): string {
  const from = SOURCE.indexOf(start);
  const to = SOURCE.indexOf(end, from + start.length);
  expect(from, start).toBeGreaterThanOrEqual(0);
  expect(to, `${start} → ${end}`).toBeGreaterThan(from);
  return SOURCE.slice(from, to);
}

describe('御膳房退出确认与模态输入隔离', () => {
  it('退出确认窗打开时世界暂停，摇杆/任务/拾取/存档入口全部拦住', () => {
    const updatePause = sliceFromTo(
      '  override update(time: number, delta: number): void {',
      '  protected content(): void {',
    );
    expect(updatePause).toContain('this.exitModal?.open === true');
    const control = sliceFromTo('  private restoreControl(): void {', '  private cancelAutoAdvance(): void {');
    expect(control).toContain('this.exitModal?.open === true');
    const quests = sliceFromTo('  private canOpenQuests(): boolean {', '  private openQuests(');
    expect(quests).toContain('this.exitModal?.open !== true');
    const pickup = sliceFromTo('  private pickupAvailable(): boolean {', '  private pickUpGroundDrop(');
    expect(pickup).toContain('this.exitModal?.open !== true');
    const save = sliceFromTo('  private saveAvailability(): SaveAvailability {', '  private openMap(');
    expect(save).toContain('this.exitModal?.open === true');
  });

  it('四个世界快捷键与交互/攻击/对话推进都先检查 Compose 模态', () => {
    for (const [start, end] of [
      ['  private onInteractKey(event: KeyboardEvent): void {', '  private onBackstabKey'],
      ['  private onBackstabKey(event: KeyboardEvent): void {', '  private onSneakKey'],
      ['  private onSneakKey(event: KeyboardEvent): void {', '  private onAdvanceKey'],
      ['  private onAdvanceKey(event: KeyboardEvent): void {', '  private onScenePointerDown'],
    ] as const) {
      const body = sliceFromTo(start, end);
      expect(body, start).toContain('if (this.mvvm.modal.top !== null) return;');
    }
    const interact = sliceFromTo('  private interact(): void {', '  private handleInteractable(');
    expect(interact).toContain('this.exitModal?.open === true');
    expect(interact).toContain('this.answerModal?.open === true');
    expect(interact).toContain('this.flightModal?.open === true');
    const attack = sliceFromTo('  private onAttack(): void {', '    const target = this.attackTarget;');
    expect(attack).toContain('this.mvvm.modal.top !== null');
    expect(attack).toContain('this.exitModal?.open === true');
    const advance = sliceFromTo('  private advanceDialogue(): void {', '  private skipDialogue(): void {');
    expect(advance).toContain('this.mvvm.modal.top !== null');
    expect(advance).toContain('this.exitModal?.open === true');
  });
});
