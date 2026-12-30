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
const SCENE_RAW = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const HUD_RAW = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');

/** 去掉注释后的源码：断言「代码里没有 X」不能被注释里提到的 X 骗过。 */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const SCENE = code(SCENE_RAW);
const BASE = code(readFileSync('src/explore/explore-scene.ts', 'utf8'));
const HIDE_RUNTIME = code(readFileSync('src/explore/features/kitchen/hide-spot-runtime.ts', 'utf8'));
const HIDE_LOGIC = code(readFileSync('src/explore/features/kitchen/hide-spot.ts', 'utf8'));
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
    const near = block('protected override updateNear(): void {', 'private syncHideMarker(');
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
    const marker = block('private syncHideMarker(): void {', 'private showInteractRing(') + HIDE_RUNTIME;
    expect(marker).toContain('KITCHEN_HIDE_SCREEN_MARKER');
    expect(marker).toContain('KITCHEN_FETCH_FOOD_MARKER');
    expect(marker).toContain('this.hideMarkerText');
    expect(marker).toContain('this.hideMarkerRing');
    // 常驻标记不是「靠近才显示」的交互提示：它不依赖 showInteractRing。
    expect(marker).not.toContain('showInteractRing');
  });

  it('连续按键不重复触发：系统 repeat 早退 + 进藏 450ms 保护期 + 对话/卡面/结束闸门', () => {
    const baseKeyStart = BASE.indexOf('private onInteractKey(event: KeyboardEvent)');
    expect(baseKeyStart).toBeGreaterThan(-1);
    const interactKey = BASE.slice(baseKeyStart, BASE.indexOf('private onAttackKey(', baseKeyStart));
    expect(interactKey.indexOf('if (event.repeat) return;')).toBeGreaterThan(-1);
    expect(interactKey.indexOf('if (event.repeat) return;')).toBeLessThan(interactKey.indexOf('this.interact();'));

    const interact = block('protected override interact(): void {', 'private handleInteractable(');
    expect(interact).toContain('if (this.ended || this.dialogue || this.cardVisible) return;');
    expect(interact).toContain('this.hideSpotRuntime?.canExit(this.time.now)');
    expect(interact).toContain('this.exitHide();');

    const enterHide = block('private enterHide(id: string)', 'private exitHide(');
    expect(enterHide).toContain('runtime.enter(id');
    expect(HIDE_LOGIC).toContain('HIDE_EXIT_COOLDOWN_MS = 450');
    expect(HIDE_RUNTIME).toContain('this.hideCooldownUntil = this.scene.time.now + HIDE_EXIT_COOLDOWN_MS;');
  });

  it('不活跃的幕把按钮文案复位成「交互」，不残留上一幕的动作名', () => {
    const near = block('protected override updateNear(): void {', 'private syncHideMarker(');
    const inactive = near.slice(0, near.indexOf("if (this.hidden)"));
    expect(inactive).toContain("this.interactLabel.value = interactHint('交互');");
  });
});
