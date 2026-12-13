import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A07 · 御膳房交互提示去重（2026-12-14）。
 *
 * 用户原始分析（《游戏界面与操作优化分析》A07「御膳房交互提示去重」）：
 * 寝室已经完成了交互提示去重，御膳房仍然同时有「场景中的交互文字 / 交互金圈 /
 * 右下角操作按钮 / 任务星标 / 顶部任务目标」五处在表达同一个动作。
 * 职责应分成：顶部任务=要做什么、场景星标=目标在哪里、物体金圈=正在和哪个对象交互、
 * 右下按钮=按下之后会发生什么、临时提示=为什么现在不能操作。
 * 原始例子：靠近传膳门时门口金圈亮起、右下按钮显示「查看传膳门」，
 * 场景里不再额外重复一行「查看传膳门」；但远距离指引（屏风 / 端菜案台）必须保留。
 *
 * 场景会拉起 Phaser，Node 里 import 不了，所以这组护栏按源码断言——
 * 和 `test/ch01-kitchen-fetch-food.test.ts` / `test/beautify-wp2-hud.test.ts` 同一套做法。
 * 真实画面与连续触发在 `.evidence/docs/screenshots/ui-20261213/A07/` 的 Chromium 取证里。
 */
const SCENE_RAW = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
const HUD_RAW = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');

/** 去掉注释后的源码：断言「代码里没有 X」不能被注释里提到的 X 骗过。 */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const SCENE = code(SCENE_RAW);
const HUD = code(HUD_RAW);

function block(start: string, end: string): string {
  const from = SCENE.indexOf(start);
  expect(from, `找不到 ${start}`).toBeGreaterThan(-1);
  const to = SCENE.indexOf(end, from + start.length);
  expect(to, `找不到 ${end}`).toBeGreaterThan(from);
  return SCENE.slice(from, to);
}

describe('A07 · 御膳房交互提示去重', () => {
  it('世界层不再有交互提示文字对象：同名提示只留右下按钮', () => {
    expect(SCENE).not.toContain('promptText');
    expect(SCENE).not.toContain('showPrompt');
  });

  it('靠近目标时世界里只定位金圈，不再画一行同名文字', () => {
    const ring = block('private showInteractRing(at: MapPoint)', 'private findNearHide()');
    expect(ring).toContain('this.highlightRing');
    expect(ring).toContain('.setPosition(at.x, at.y + 16)');
    expect(ring).toContain('.setVisible(true)');
    expect(ring).not.toContain('.setText(');
  });

  it('右下交互按钮是动作名 + 键位的唯一出口（桌面 [E]、触屏只动作名）', () => {
    const near = block('private updateNear(): void {', 'private syncHideMarker(');
    // 交互物 / 躲藏点 / 没有目标 / 隐藏中 / 不活跃的幕，五条路径都走 interactHint。
    expect(near).toContain('this.interactLabel.value = interactHint(label);');
    expect(near).toContain("this.interactLabel.value = interactHint('交互');");
    expect(near).toContain("this.interactLabel.value = interactHint('离开');");
    expect(near).toContain('this.showInteractRing(at);');
    // 场景里不再手写 [E]；按钮文案由 HUD 原样渲染，HUD 不自己判设备。
    expect(SCENE).not.toContain("'[E]");
    expect(SCENE).not.toContain('[E] ');
    expect(HUD).toContain('() => model.interactLabel.value');
    expect(HUD).not.toContain('interactHint(');
  });

  it('远距离指引保留：屏风 / 端菜案台的「◆ …」标记与金圈没有被去重删掉', () => {
    const marker = block('private syncHideMarker(): void {', 'private pulseHideMarker(');
    expect(marker).toContain('KITCHEN_HIDE_SCREEN_MARKER');
    expect(marker).toContain('KITCHEN_FETCH_FOOD_MARKER');
    expect(marker).toContain('this.hideMarkerText');
    expect(marker).toContain('this.hideMarkerRing');
    // 常驻标记不是「靠近才显示」的交互提示：它不依赖 showInteractRing。
    expect(marker).not.toContain('showInteractRing');
  });

  it('连续按键不重复触发：系统 repeat 早退 + 进藏 450ms 保护期 + 对话/卡面/结束闸门', () => {
    const interactKey = block('private onInteractKey(event: KeyboardEvent)', 'private onBackstabKey(');
    expect(interactKey.indexOf('if (event.repeat) return;')).toBeGreaterThan(-1);
    expect(interactKey.indexOf('if (event.repeat) return;')).toBeLessThan(interactKey.indexOf('this.interact();'));

    const interact = block('private interact(): void {', 'private handleInteractable(');
    expect(interact).toContain('if (this.ended || this.dialogue || this.cardVisible) return;');
    expect(interact).toContain('if (this.time.now < this.hideCooldownUntil) return;');
    expect(interact).toContain('this.exitHide();');

    const enterHide = block('private enterHide(id: string)', 'private exitHide(');
    expect(enterHide).toContain('this.hideCooldownUntil = this.time.now + 450;');
  });

  it('不活跃的幕把按钮文案复位成「交互」，不残留上一幕的动作名', () => {
    const near = block('private updateNear(): void {', 'private syncHideMarker(');
    const inactive = near.slice(0, near.indexOf("if (this.hidden)"));
    expect(inactive).toContain("this.interactLabel.value = interactHint('交互');");
  });
});
