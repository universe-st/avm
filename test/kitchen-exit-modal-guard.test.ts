import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SOURCE = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const BASE = readFileSync('src/explore/explore-scene.ts', 'utf8');

function sliceFromTo(start: string, end: string, source = SOURCE): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  expect(from, start).toBeGreaterThanOrEqual(0);
  expect(to, `${start} → ${end}`).toBeGreaterThan(from);
  return source.slice(from, to);
}

describe('御膳房退出确认与模态输入隔离', () => {
  it('退出确认窗打开时世界暂停，摇杆/任务/拾取/存档入口全部拦住', () => {
    const updatePause = sliceFromTo(
      '  override update(time: number, delta: number): void {',
      '  protected content(): void {',
    );
    // 退出确认窗在基类 hardPaused() 里冻结世界；子类 update 只问 hardPaused()。
    const basePaused = sliceFromTo('  protected hardPaused(): boolean {', '  // ------------------------------------------------------------------ 移动 / 视野', BASE);
    expect(basePaused).toContain('this.exitModal?.open === true');
    expect(updatePause).toContain('this.hardPaused()');
    const control = sliceFromTo('  private restoreControl(): void {', '  private failSpotted(');
    expect(control).toContain('this.hardPaused()');
    expect(sliceFromTo('  protected override hardPaused(): boolean {', '  protected override get worldBusy()')).toContain('super.hardPaused()');
    const quests = sliceFromTo('  private kitchenCanOpenQuests(): boolean {', '  protected override openQuests(');
    expect(quests).toContain('this.exitModal?.open !== true');
    const pickup = sliceFromTo('  private pickupAvailable(): boolean {', '  private pickUpGroundDrop(');
    expect(pickup).toContain('this.exitModal?.open !== true');
    const save = sliceFromTo('  private kitchenSaveAvailability(): SaveAvailability {', '  protected override openMenu(): void {');
    expect(save).toContain('this.exitModal?.open === true');
  });

  it('四个世界快捷键与交互/攻击/对话推进都先检查 Compose 模态', () => {
    // 键盘处理器迁到基类：四个入口都先查 Compose 模态，且 hardPaused() 已含 exitModal。
    for (const [start, end] of [
      ['  private onInteractKey(event: KeyboardEvent): void {', '  private onAttackKey('],
      ['  private onAttackKey(event: KeyboardEvent): void {', '  private onSneakKey'],
      ['  private onSneakKey(event: KeyboardEvent): void {', '  private onAdvanceKey'],
      ['  private onAdvanceKey(event: KeyboardEvent): void {', '  private onScenePointerDown'],
    ] as const) {
      const body = sliceFromTo(start, end, BASE);
      expect(body, start).toContain('this.mvvm.modal.top !== null');
    }
    const interact = sliceFromTo('  protected override interact(): void {', '  private handleInteractable(');
    expect(interact).toContain('this.exitModal?.open === true');
    expect(interact).toContain('this.timedResponse.isOpen()');
    const attackKey = sliceFromTo('  private onAttackKey(event: KeyboardEvent): void {', '  private onSneakKey', BASE);
    expect(attackKey).toContain('this.mvvm.modal.top !== null');
    expect(attackKey).toContain('this.hardPaused()');
    const advance = sliceFromTo('  private onAdvanceKey(event: KeyboardEvent): void {', '  private onScenePointerDown', BASE);
    expect(advance).toContain('this.mvvm.modal.top !== null');
    expect(advance).toContain('this.hardPaused()');
  });
});
