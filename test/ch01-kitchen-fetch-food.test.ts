import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KITCHEN_FETCH_FOOD_ID,
  KITCHEN_FETCH_FOOD_MARKER,
  KITCHEN_INTERACTABLE_PROMPTS,
  KITCHEN_NODES,
  KITCHEN_OBJECTIVES,
} from '../src/story/ch01-kitchen';
import { FETCH_FOOD_LINES, FOLLOW_START_LINES } from '../src/story/ch01-kitchen-follow';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { findInteractableNear, interactableReachable, tileCenter } from '../src/map/core/room';
import { isWalkableTile } from '../src/map/core/room';

/**
 * 御膳房「回灶台端起黄金脆皮鸡」（2026-12-11 邮件 255 第 2 条）。
 *
 * 用户原话：「在被老麦要求端上鸡时，应该先有一个去灶台那边交互的步骤。不能只靠旁白描述。」
 * 这一组守三件会悄悄退化的事：
 * 1. `return` 阶段**不会**再因为「走近老麦」自动开端盘台词/进第四幕；
 * 2. 端菜这件事走的是真交互（[E] + `stove.tray`），交互之后才进 follow、才起 60 秒；
 * 3. 目标/提示/金标文案只有一份真值（`src/story/`），场景只引用常量。
 */
const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));

function block(start: string, end: string): string {
  const from = scene.indexOf(start);
  expect(from, `找不到 ${start}`).toBeGreaterThan(-1);
  const to = scene.indexOf(end, from + start.length);
  expect(to, `找不到 ${end}`).toBeGreaterThan(from);
  return scene.slice(from, to);
}

describe('邮件 255 第 2 条 · 端菜必须是一次真交互', () => {
  it('地图里登记了端菜点，且落在案台边、站得到', () => {
    const tray = CH01_KITCHEN_ROOM.interactables.find((item) => item.id === KITCHEN_FETCH_FOOD_ID);
    expect(tray, '地图里没有 stove.tray').toBeTruthy();
    expect(tray!.at).toEqual([11, 40]);
    // 案台本体是挡路的 `o`，所以交互点必须“贴着案台且够得着”。
    expect(interactableReachable(CH01_KITCHEN_ROOM, tray!)).toBe(true);
  });

  it('端菜点只在 return 这一幕活着，别的幕走到案台边还是掀锅盖', () => {
    const active = block('private interactableActive(id: string)', 'private findAttackTarget()');
    expect(active).toContain('KITCHEN_FETCH_FOOD_ID');
    expect(active).toContain("this.phase === 'return'");
    expect(active).toContain('this.foodTaken');
    const find = block('private findNearInteractable()', 'private interactableActive(');
    expect(find).toContain('this.interactableActive(item.id)');
    // 端菜分支复用的是 `stove.` 那一支（不另起一套交互入口）。
    const handle = block('private handleInteractable(id: string)', 'private enterHide(');
    expect(handle).toContain("id.startsWith('stove.')");
    expect(handle).toContain('this.takeFetchFood()');
    // 别的幕（翻找）不能被端菜分支顶掉。
    expect(handle).toContain("KITCHEN_NODES['stove-loot'].lines");
  });

  it('return 阶段不再「走近就自动端盘子」：没端之前 updateReturnToStove 直接 return', () => {
    const update = block('private updateReturnToStove()', 'private takeFetchFood()');
    const gate = update.slice(update.indexOf('if (!this.foodTaken)'));
    expect(gate).toContain('return');
    // startFollow 只允许出现在「端了鸡 + 跟上老麦」之后的那一段。
    const afterFood = update.slice(update.indexOf('if (mai.walking)'));
    expect(afterFood).toContain('this.startFollow()');
    expect(update.indexOf('this.startFollow()')).toBeGreaterThan(update.indexOf('if (!this.foodTaken)'));
  });

  it('交互 → 端盘台词（含老麦催促）→ 跟上 → FOLLOW_START_LINES，60 秒从 follow 起算', () => {
    const take = block('private takeFetchFood()', 'private startFollow()');
    expect(take).toContain('this.foodTaken = true');
    expect(take).toContain('this.startDialogue(FETCH_FOOD_LINES');
    // 端盘台词里才有「端上你的鸡」；起身那段不能再说一遍（手里已经端着）。
    expect(FETCH_FOOD_LINES.map((line) => line.text).join('')).toContain('端上你的鸡');
    expect(FOLLOW_START_LINES.map((line) => line.text).join('')).not.toContain('端上你的鸡');
    // 60 秒仍在 startFollow 里起（不是交互里起）。
    const start = block('private startFollow()', 'private ensureDisguiseBody(');
    expect(start).toContain('this.disguiseRemainingMs = FOLLOW_DISGUISE_MS');
    expect(take).not.toContain('FOLLOW_DISGUISE_MS');
  });

  it('目标/提示/金标文案来自 src/story，场景只引用常量', () => {
    expect(KITCHEN_OBJECTIVES.fetchFood).toContain('端起黄金脆皮鸡');
    // 按钮文案 5 字（底部按钮宽 168 只装得下 5 个 lg 字），全名留在目标行/金标里。
    expect(KITCHEN_INTERACTABLE_PROMPTS[KITCHEN_FETCH_FOOD_ID]).toBe('端起脆皮鸡');
    expect(KITCHEN_FETCH_FOOD_MARKER).toContain('黄金脆皮鸡');
    const ret = block('private beginReturnToStove()', 'private updateReturnToStove()');
    expect(ret).toContain('KITCHEN_OBJECTIVES.fetchFood');
    const marker = block('private syncHideMarker(): void {', 'private showInteractRing(');
    expect(marker).toContain('KITCHEN_FETCH_FOOD_MARKER');
    expect(marker).toContain('KITCHEN_FETCH_FOOD_ID');
    // 场景里不许再手写这串文案（注释里引用可以，代码里的字符串常量不行）。
    expect(scene).not.toContain("'去灶台端起黄金脆皮鸡'");
    expect(scene).not.toContain("'◆ 端起黄金脆皮鸡'");
  });

  it('等玩家交互时界面有提示：return 进 updateNear 的活跃幕 + 常驻金标', () => {
    const near = block('protected override updateNear(): void {', 'private syncHideMarker()');
    expect(near).toContain("this.phase === 'return'");
    // 常驻金标（不走近也看得见）挂在 syncHideMarker 的 fetchAct 分支里。
    const marker = block('private syncHideMarker(): void {', 'private showInteractRing(');
    expect(marker).toContain('const fetchAct');
    expect(marker).toContain("this.phase === 'return'");
    expect(marker).toContain('!this.foodTaken');
    // 不活跃的幕把按钮文案复位：第四幕底部挂着「端起黄金脆皮鸡」是实机发现的问题。
    expect(near).toContain("this.interactLabel.value = interactHint('交互')");
  });

  it('案台边不会顺手把玩家塞进草堆/屏风（end 这一幕只做端菜）', () => {
    const near = block('protected override updateNear(): void {', 'private syncHideMarker()');
    expect(near).toContain("const hide = this.phase === 'return' ? null : this.findNearHide();");
    const interact = block('protected override interact(): void {', 'private handleInteractable(');
    expect(interact).toContain("const hide = this.phase === 'return' ? null : this.findNearHide();");
  });

  it('别的幕的灶台翻找台词没有被端菜逻辑污染', () => {
    expect(KITCHEN_NODES['stove-loot'].lines.length).toBeGreaterThan(0);
    expect(KITCHEN_FETCH_FOOD_ID).toBe('stove.tray');
    // 掀锅盖的五个点仍在提示表里。
    for (const id of ['stove.west.1', 'stove.west.2', 'stove.west.3', 'stove.east.1', 'stove.east.2']) {
      expect(KITCHEN_INTERACTABLE_PROMPTS[id as keyof typeof KITCHEN_INTERACTABLE_PROMPTS]).toBe('掀锅盖');
    }
  });

  it('端菜点半径够得着案台、又不至于在走廊另一头就弹提示', () => {
    const tray = CH01_KITCHEN_ROOM.interactables.find((item) => item.id === KITCHEN_FETCH_FOOD_ID)!;
    const center = tileCenter(CH01_KITCHEN_ROOM, 11, 40);
    // 站在案台东侧一格（玩家可站）能交互。
    const beside = tileCenter(CH01_KITCHEN_ROOM, 12, 40);
    expect(isWalkableTile(CH01_KITCHEN_ROOM, 12, 40)).toBe(true);
    expect(findInteractableNear(CH01_KITCHEN_ROOM, beside)?.id).toBe(KITCHEN_FETCH_FOOD_ID);
    // 站在老麦等人的中线 (15,40) 不该已经进半径（那是「必须走过去」的意思）。
    const walkway = tileCenter(CH01_KITCHEN_ROOM, 15, 40);
    expect(Math.hypot(walkway.x - center.x, walkway.y - center.y)).toBeGreaterThan(tray.radius ?? 0);
  });
});
