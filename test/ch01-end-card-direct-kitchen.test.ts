import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * 邮件 uid=238（2026-12-05「avm-窗口删除」）的结构护栏。
 *
 * 需求：正式流程走到本节收尾**不再弹「第一节完成」结束卡**，剧情结束后直接进第二节
 * 《御膳房》；只有预览（`preview === true`）仍弹原卡，避免舞台验收被强制切场。
 * `ch01.complete` 检查点必须在切场之前写，标题「继续游戏」的语义不能丢。
 *
 * 这些是「少一行/多一行」型回归（最容易返祖成「又弹一张要点按钮的卡」），
 * 静态断言足够拦住；真正切场景要跑实机证据脚本。
 */
const SCENE_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/scenes/ch01-dorm-scene.ts'),
  'utf8',
);
const MODAL_SOURCE = readFileSync(resolve(process.cwd(), 'src/ui/ch01-modals.ts'), 'utf8');
const STORY_SOURCE = readFileSync(resolve(process.cwd(), 'src/story/ch01-dorm.ts'), 'utf8');

function blockOf(startPattern: string, endPattern: string): string {
  const start = SCENE_SOURCE.indexOf(startPattern);
  expect(start, `找不到：${startPattern}`).toBeGreaterThanOrEqual(0);
  const end = SCENE_SOURCE.indexOf(endPattern, start);
  expect(end, `找不到：${endPattern}`).toBeGreaterThan(start);
  return SCENE_SOURCE.slice(start, end);
}

describe('寝室收尾：正式流程直进御膳房', () => {
  const showEndCard = blockOf(
    '  private showEndCard(): void {',
    '  private enterKitchenDirectly(): void {',
  );
  const direct = blockOf(
    '  private enterKitchenDirectly(): void {',
    '  private openPreviewEndCard(): void {',
  );
  const preview = blockOf('  private openPreviewEndCard(): void {', '  // ---------------------------------------------------------------- 菜单 / 存档');

  it('正式流程 showEndCard 不再 openCh01EndCard', () => {
    expect(showEndCard).not.toMatch(/openCh01EndCard\s*\(/);
    expect(showEndCard).toMatch(/this\.enterKitchenDirectly\(\)/);
  });

  it('preview === true 仍走原结束卡', () => {
    expect(showEndCard).toMatch(
      /if \(this\.preview\) \{\s*this\.openPreviewEndCard\(\);\s*return;\s*\}/,
    );
    expect(preview).toMatch(/openCh01EndCard\(this\.mvvm/);
    // 「重看本节 / 返回标题」只留给预览分支。
    expect(preview).toMatch(/onRestart:/);
    expect(preview).toMatch(/onTitle:/);
  });

  it('ch01.complete 在切场之前写（标题「继续游戏」直达御膳房）', () => {
    const saveAt = showEndCard.indexOf("saveProgress('ch01.complete'");
    const switchAt = showEndCard.indexOf('this.enterKitchenDirectly()');
    expect(saveAt).toBeGreaterThanOrEqual(0);
    expect(switchAt).toBeGreaterThan(saveAt);
  });

  it('直切只走 enterModule(ch01Kitchen)，不再自己弹卡/写计时器撤罩', () => {
    expect(direct).toMatch(/enterModule\(this, 'ch01Kitchen'/);
    expect(direct).not.toMatch(/openCh01EndCard\s*\(/);
    expect(direct).not.toMatch(/scene\.start\s*\(/);
    expect(direct).toMatch(/this\.transitioning = true/);
    // 切场失败要退回结束卡，不能停在无界面的死局。
    expect(direct).toMatch(/openPreviewEndCard\(\)/);
  });

  it('收尾状态自洽：ended / cardActive 同时置位，重进场景会复位', () => {
    expect(showEndCard).toMatch(/this\.ended = true/);
    expect(showEndCard).toMatch(/this\.cardActive\.value = true/);
    const reset = blockOf('  private resetState(): void {', '  private createWorld(): void {');
    expect(reset).toMatch(/this\.ended = false/);
    expect(reset).toMatch(/this\.cardActive\.value = false/);
  });

  it('预览结束卡文案还在（CH01_END_CARD 没被删空）', () => {
    expect(STORY_SOURCE).toMatch(/CH01_END_CARD/);
    expect(MODAL_SOURCE).toMatch(/CH01_END_CARD\.title/);
    expect(MODAL_SOURCE).toMatch(/CH01_END_CARD\.subtitle/);
  });
});